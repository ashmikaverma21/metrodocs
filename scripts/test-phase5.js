// Runs every Phase 5 check against the running system and prints a pass/fail list.
// Usage: npm run test:phase5      (npm run dev must be running in another terminal)
// The only change it makes: it marks one deadline done and then sets it back to open.
const { io } = require('socket.io-client');

const BASE = process.env.GATEWAY_URL || 'http://localhost:4000';
const PASSWORD = process.env.SEED_PASSWORD || 'Metro@1234';
const results = [];
const info = [];

function check(name, ok, detail = '') {
  results.push({ name, ok: Boolean(ok), detail });
}

async function api(method, path, token, body) {
  const res = await fetch(`${BASE}/api${path}`, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try { json = await res.json(); } catch { /* empty body */ }
  return { status: res.status, body: json };
}

async function login(email) {
  const r = await api('POST', '/auth/login', null, { email, password: PASSWORD });
  check(`Login ${email}`, r.status === 200, r.status === 200 ? '' : `status ${r.status}: ${r.body && r.body.error}`);
  return r.body && r.body.token;
}

function connectSocket(token) {
  return new Promise((resolve) => {
    const s = io(BASE, { query: { token }, transports: ['websocket'], reconnection: false, timeout: 5000 });
    s.on('connect', () => resolve(s));
    s.on('connect_error', () => resolve(null));
  });
}

(async () => {
  console.log(`Testing ${BASE} ...\n`);
  const health = await fetch(`${BASE}/health`).then((r) => r.ok).catch(() => false);
  if (!health) {
    console.log('Gateway is not reachable. Start the system first: npm run dev');
    process.exit(1);
  }

  // ---------- logins ----------
  const clerk = await login('clerk@metrodocs.dev');
  const manager = await login('mnt.manager@metrodocs.dev');
  const director = await login('director@metrodocs.dev');
  const admin = await login('admin@metrodocs.dev');
  if (!clerk || !manager || !director || !admin) return finish();

  const me = await api('GET', '/auth/me', manager);
  const mgrDept = me.body && me.body.user.department;
  info.push(`Manager under test: ${me.body.user.name}, department ${mgrDept && mgrDept.name}`);

  // ---------- clerk ----------
  const pipeline = await api('GET', '/documents?limit=50', clerk);
  check('Clerk sees the pipeline (GET /documents)', pipeline.status === 200, `${pipeline.body && pipeline.body.total} document(s)`);
  const allDocs = (pipeline.body && pipeline.body.documents) || [];
  const byStatus = allDocs.reduce((m, d) => ({ ...m, [d.status]: (m[d.status] || 0) + 1 }), {});
  info.push(`Documents by status: ${JSON.stringify(byStatus)}`);

  const review = await api('GET', '/documents/review', clerk);
  check('Clerk sees the review queue (GET /documents/review)', review.status === 200, `${review.body && review.body.documents.length} waiting`);

  // ---------- manager ----------
  const inbox = await api('GET', '/documents', manager);
  const inboxDocs = (inbox.body && inbox.body.documents) || [];
  const onlyOwnDept = inboxDocs.every((d) => d.status === 'processed' && d.departments.some((x) => x.id === mgrDept.id));
  check('Manager inbox shows only own department, processed only', inbox.status === 200 && onlyOwnDept, `${inboxDocs.length} document(s)`);

  if (inboxDocs.length) {
    const detail = await api('GET', `/documents/${inboxDocs[0].id}`, manager);
    check('Manager opens a document from the inbox', detail.status === 200,
      detail.body && detail.body.document ? `"${detail.body.document.title}", ${detail.body.document.deadlines.length} deadline(s)` : `status ${detail.status}`);
    const fileUrl = detail.body && detail.body.document && detail.body.document.fileUrl;
    const file = fileUrl ? await fetch(fileUrl).then((r) => r.status).catch(() => 0) : 0;
    check('Signed link opens the original file', file === 200, file === 200 ? '' : `status ${file}`);
  } else {
    check('Manager opens a document from the inbox', false, 'inbox is empty: upload the sample safety notice first');
  }

  const foreign = allDocs.find((d) => d.status === 'processed' && !d.departments.some((x) => x.id === mgrDept.id));
  if (foreign) {
    const r = await api('GET', `/documents/${foreign.id}`, manager);
    check("Manager blocked from another department's document", r.status === 403, `status ${r.status}`);
  } else {
    info.push("Skipped: no processed document from another department to test the 403 (upload the sample invoice to add one)");
  }

  const search = await api('GET', '/documents/search?q=brake', manager);
  check('Search works (q=brake)', search.status === 200, `${search.body && search.body.documents.length} result(s)`);

  const dls = await api('GET', '/deadlines', manager);
  const deadlines = (dls.body && dls.body.deadlines) || [];
  check('Manager sees only own department deadlines', dls.status === 200 && deadlines.every((d) => d.department.id === mgrDept.id), `${deadlines.length} deadline(s)`);

  // ---------- live update ----------
  const socket = await connectSocket(manager);
  check('Live updates connect (Socket.io through the gateway)', Boolean(socket));
  if (socket && deadlines.length) {
    const target = deadlines[0];
    const original = target.status === 'done' ? 'done' : 'open';
    const heard = new Promise((resolve) => {
      socket.on('deadline:updated', (d) => { if (d.id === target.id) resolve(true); });
      setTimeout(() => resolve(false), 4000);
    });
    const done = await api('PATCH', `/deadlines/${target.id}`, manager, { status: 'done' });
    check('Manager marks a deadline done', done.status === 200 && done.body.deadline.status === 'done', `"${target.obligation.slice(0, 50)}"`);
    check('Live event received for the deadline change', await heard);
    if (original !== 'done') await api('PATCH', `/deadlines/${target.id}`, manager, { status: 'open' }); // put it back
  } else if (socket) {
    info.push('Skipped deadline tests: this manager has no deadlines yet');
  }
  if (socket) socket.close();

  const notes = await api('GET', '/notifications', manager);
  check('Notifications endpoint works', notes.status === 200, `${notes.body && notes.body.unread} unread (filled in Phase 6)`);

  // ---------- director ----------
  const stats = await api('GET', '/stats/overview', director);
  const s = stats.body || {};
  check('Director overview stats', stats.status === 200 && Array.isArray(s.perDepartment),
    `${s.docsThisMonth} docs this month, ${s.openDeadlines} open, ${s.overdueDeadlines} overdue, avg ${s.avgProcessingSeconds}s`);

  // ---------- admin ----------
  const sys = await api('GET', '/admin/system', admin);
  check('Admin system health', sys.status === 200 && Array.isArray(sys.body.queues), sys.body ? `${sys.body.failedDocuments.length} failed document(s)` : '');
  if (sys.body && sys.body.queues) {
    info.push(`Queues: ${sys.body.queues.map((q) => `${q.name}=${q.messages}`).join(', ')}`);
  }

  // ---------- security ----------
  check('Manager cannot read director stats (403)', (await api('GET', '/stats/overview', manager)).status === 403);
  check('Clerk cannot open admin page (403)', (await api('GET', '/admin/system', clerk)).status === 403);
  check('No token is rejected (401)', (await api('GET', '/documents', null)).status === 401);

  finish();
})().catch((err) => {
  console.error('Test run crashed:', err.message);
  process.exit(1);
});

function finish() {
  for (const r of results) console.log(`${r.ok ? '✅' : '❌'} ${r.name}${r.detail ? `  (${r.detail})` : ''}`);
  if (info.length) { console.log('\nNotes:'); for (const i of info) console.log(`  - ${i}`); }
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
}
