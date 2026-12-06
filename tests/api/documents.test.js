// Document service: upload rules, department isolation, review and deadline permissions.
const request = require('supertest');
const { models, EVENTS } = require('@metrodocs/shared');
const { createApp } = require('../../services/document-service/src/app');
const { startDb, clearDb, stopDb, silentLogger } = require('../helpers/db');

const { User, Department, Document, Deadline, Outbox } = models;
const GW = 'gw-secret';
const PDF = Buffer.from('%PDF-1.4\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n');
let app;
let storage;
let mnt;
let fin;
let clerk;
let mntManager;
let finManager;
let director;

const as = (user) => ({ 'x-gateway-secret': GW, 'x-user-id': user._id.toString(), 'x-user-role': user.role, ...(user.department ? { 'x-user-department': user.department.toString() } : {}) });

beforeAll(async () => {
  await startDb();
  storage = { upload: jest.fn(async () => {}), signedUrl: jest.fn(async () => 'http://files.test/signed') };
  app = createApp({ logger: silentLogger, gatewaySecret: GW, storage, rabbit: { channel: {} } });
});
afterAll(stopDb);

beforeEach(async () => {
  await clearDb();
  storage.upload.mockClear();
  [mnt, fin] = await Department.create([{ name: 'Maintenance', code: 'MNT' }, { name: 'Finance', code: 'FIN' }]);
  [clerk, mntManager, finManager, director] = await User.create([
    { name: 'Clerk', email: 'c@t.dev', role: 'clerk', department: mnt._id, passwordHash: 'x' },
    { name: 'MNT', email: 'm@t.dev', role: 'manager', department: mnt._id, passwordHash: 'x' },
    { name: 'FIN', email: 'f@t.dev', role: 'manager', department: fin._id, passwordHash: 'x' },
    { name: 'Dir', email: 'd@t.dev', role: 'director', passwordHash: 'x' },
  ]);
});

function makeDoc(extra) {
  return Document.create({
    title: 'Doc', originalName: 'd.pdf', mimeType: 'application/pdf', sizeBytes: 10, s3Key: 'k',
    fileHash: Math.random().toString(36), source: 'upload', status: 'processed', ...extra,
  });
}

describe('upload', () => {
  test('rejects missing files, wrong types and the wrong role', async () => {
    expect((await request(app).post('/documents').set(as(clerk))).status).toBe(400);
    expect((await request(app).post('/documents').set(as(clerk)).attach('file', Buffer.from('hi'), { filename: 'a.txt', contentType: 'text/plain' })).status).toBe(415);
    expect((await request(app).post('/documents').set(as(director)).attach('file', PDF, { filename: 'a.pdf', contentType: 'application/pdf' })).status).toBe(403);
  });

  test('accepts a PDF, stores it and writes the outbox event in the same transaction', async () => {
    const r = await request(app).post('/documents').set(as(clerk)).attach('file', PDF, { filename: 'notice.pdf', contentType: 'application/pdf' });
    expect(r.status).toBe(202);
    expect(r.body.document).toMatchObject({ title: 'notice', status: 'received' });
    expect(storage.upload).toHaveBeenCalledTimes(1);
    const evt = await Outbox.findOne({ 'payload.documentId': r.body.document.id });
    expect(evt.eventType).toBe(EVENTS.DOC_RECEIVED);
  });

  test('the same file twice is a 409 and is stored only once', async () => {
    await request(app).post('/documents').set(as(clerk)).attach('file', PDF, { filename: 'a.pdf', contentType: 'application/pdf' });
    const again = await request(app).post('/documents').set(as(clerk)).attach('file', PDF, { filename: 'b.pdf', contentType: 'application/pdf' });
    expect(again.status).toBe(409);
    expect(storage.upload).toHaveBeenCalledTimes(1);
    expect(await Document.countDocuments()).toBe(1);
  });
});

describe('department isolation', () => {
  test('a manager sees only processed documents of their own department', async () => {
    await makeDoc({ title: 'MNT processed', departments: [mnt._id] });
    await makeDoc({ title: 'FIN processed', departments: [fin._id] });
    await makeDoc({ title: 'MNT in review', departments: [mnt._id], status: 'needs_review' });
    const r = await request(app).get('/documents').set(as(mntManager));
    expect(r.status).toBe(200);
    expect(r.body.documents.map((d) => d.title)).toEqual(['MNT processed']);
  });

  test("opening another department's document is forbidden", async () => {
    const doc = await makeDoc({ departments: [fin._id] });
    expect((await request(app).get(`/documents/${doc._id}`).set(as(mntManager))).status).toBe(403);
    expect((await request(app).get(`/documents/${doc._id}`).set(as(finManager))).status).toBe(200);
  });

  test('the clerk sees every document', async () => {
    await makeDoc({ departments: [mnt._id] });
    await makeDoc({ departments: [fin._id], status: 'failed' });
    expect((await request(app).get('/documents').set(as(clerk))).body.total).toBe(2);
  });
});

describe('review queue', () => {
  test('confirming moves the document on and emits doc.processed; a second confirm is refused', async () => {
    const doc = await makeDoc({ status: 'needs_review', departments: [] });
    const r = await request(app).post(`/documents/${doc._id}/review`).set(as(clerk)).send({ departments: [fin._id.toString()] });
    expect(r.status).toBe(200);
    const saved = await Document.findById(doc._id);
    expect(saved.status).toBe('processed');
    expect(saved.departments.map(String)).toEqual([fin._id.toString()]);
    expect(await Outbox.countDocuments({ eventType: EVENTS.DOC_PROCESSED })).toBe(1);
    expect((await request(app).post(`/documents/${doc._id}/review`).set(as(clerk)).send({ departments: [fin._id.toString()] })).status).toBe(409);
  });

  test('managers cannot use the review queue', async () => {
    expect((await request(app).get('/documents/review').set(as(mntManager))).status).toBe(403);
  });
});

describe('deadlines', () => {
  test('only the owning department manager can mark a deadline done', async () => {
    const doc = await makeDoc({ departments: [mnt._id] });
    const d = await Deadline.create({ document: doc._id, department: mnt._id, obligation: 'Submit report', dueDate: new Date(Date.now() + 86400000) });
    expect((await request(app).patch(`/deadlines/${d._id}`).set(as(finManager)).send({ status: 'done' })).status).toBe(403);
    const ok = await request(app).patch(`/deadlines/${d._id}`).set(as(mntManager)).send({ status: 'done' });
    expect(ok.status).toBe(200);
    expect(ok.body.deadline.status).toBe('done');
  });

  test("a manager's calendar holds only their department", async () => {
    const doc = await makeDoc({ departments: [mnt._id, fin._id] });
    await Deadline.create([
      { document: doc._id, department: mnt._id, obligation: 'MNT task', dueDate: new Date(Date.now() + 86400000) },
      { document: doc._id, department: fin._id, obligation: 'FIN task', dueDate: new Date(Date.now() + 86400000) },
    ]);
    const r = await request(app).get('/deadlines').set(as(finManager));
    expect(r.body.deadlines.map((x) => x.obligation)).toEqual(['FIN task']);
  });
});
