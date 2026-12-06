// Auth service against a real (in-memory) MongoDB.
const request = require('supertest');
const bcrypt = require('bcryptjs');
const { models } = require('@metrodocs/shared');
const { createApp } = require('../../services/auth-service/src/app');
const { startDb, clearDb, stopDb, silentLogger } = require('../helpers/db');

const { User, Department } = models;
const GW = 'gw-secret';
let app;
let mnt;
let fin;
let admin;
let manager;

const as = (user) => ({ 'x-gateway-secret': GW, 'x-user-id': user._id.toString(), 'x-user-role': user.role, ...(user.department ? { 'x-user-department': user.department.toString() } : {}) });

beforeAll(async () => {
  await startDb();
  app = createApp({ logger: silentLogger, gatewaySecret: GW, jwtSecret: 'test', jwtExpiresIn: '1h' });
});
afterAll(stopDb);

beforeEach(async () => {
  await clearDb();
  [mnt, fin] = await Department.create([{ name: 'Maintenance', code: 'MNT' }, { name: 'Finance', code: 'FIN' }]);
  const passwordHash = await bcrypt.hash('Correct@123', 4);
  [admin, manager] = await User.create([
    { name: 'Admin', email: 'admin@test.dev', role: 'admin', passwordHash },
    { name: 'Mgr', email: 'mgr@test.dev', role: 'manager', department: mnt._id, passwordHash },
    { name: 'Fin Mgr', email: 'fin@test.dev', role: 'manager', department: fin._id, passwordHash },
    { name: 'Gone', email: 'gone@test.dev', role: 'clerk', department: mnt._id, passwordHash, isActive: false },
  ]);
});

const login = (email, password) => request(app).post('/auth/login').set('x-gateway-secret', GW).send({ email, password });

test('login returns a token and never the password hash', async () => {
  const r = await login('MGR@test.dev', 'Correct@123');
  expect(r.status).toBe(200);
  expect(r.body.token).toEqual(expect.any(String));
  expect(r.body.user).toMatchObject({ email: 'mgr@test.dev', role: 'manager', department: { code: 'MNT' } });
  expect(JSON.stringify(r.body)).not.toMatch(/passwordHash/);
});

test('wrong password and unknown email get the same answer', async () => {
  const a = await login('mgr@test.dev', 'nope');
  const b = await login('nobody@test.dev', 'nope');
  expect(a.status).toBe(401);
  expect(b.status).toBe(401);
  expect(a.body).toEqual(b.body);
});

test('disabled accounts cannot log in', async () => {
  expect((await login('gone@test.dev', 'Correct@123')).status).toBe(401);
});

test('requests that skip the gateway are refused', async () => {
  expect((await request(app).post('/auth/login').send({ email: 'mgr@test.dev', password: 'Correct@123' })).status).toBe(401);
});

test('admin creates users; managers need a department; emails are unique', async () => {
  const noDept = await request(app).post('/users').set(as(admin)).send({ name: 'New', email: 'new@test.dev', password: 'Welcome@123', role: 'manager' });
  expect(noDept.status).toBe(400);
  const ok = await request(app).post('/users').set(as(admin)).send({ name: 'New', email: 'new@test.dev', password: 'Welcome@123', role: 'manager', department: fin._id.toString() });
  expect(ok.status).toBe(201);
  const dup = await request(app).post('/users').set(as(admin)).send({ name: 'New', email: 'new@test.dev', password: 'Welcome@123', role: 'clerk', department: fin._id.toString() });
  expect(dup.status).toBe(409);
});

test('a manager cannot list users but can see their own team', async () => {
  expect((await request(app).get('/users').set(as(manager))).status).toBe(403);
  const team = await request(app).get('/users/team').set(as(manager));
  expect(team.status).toBe(200);
  expect(team.body.users.map((u) => u.email)).toEqual(['mgr@test.dev']); // inactive and other-department users excluded
});
