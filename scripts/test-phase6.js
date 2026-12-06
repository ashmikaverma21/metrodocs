// Shows each role's notifications after the Phase 6 steps. Usage: npm run test:phase6
const BASE = process.env.GATEWAY_URL || 'http://localhost:4000';
const PASSWORD = process.env.SEED_PASSWORD || 'Metro@1234';
const ROLES = ['mnt.manager@metrodocs.dev', 'saf.manager@metrodocs.dev', 'fin.manager@metrodocs.dev', 'clerk@metrodocs.dev', 'director@metrodocs.dev', 'admin@metrodocs.dev'];

async function call(path, token, body) {
  const res = await fetch(`${BASE}/api${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}

(async () => {
  const counts = {};
  for (const email of ROLES) {
    const login = await call('/auth/login', null, { email, password: PASSWORD });
    if (login.status !== 200) { console.log(`❌ ${email}: login failed (${login.status})`); continue; }
    const r = await call('/notifications', login.body.token);
    const list = (r.body && r.body.notifications) || [];
    console.log(`\n${login.body.user.name} (${email}): ${list.length} notification(s), ${r.body ? r.body.unread : 0} unread`);
    for (const n of list.slice(0, 6)) {
      counts[n.type] = (counts[n.type] || 0) + 1;
      console.log(`   [${n.type}] ${n.title}`);
    }
  }
  console.log('\nBy type:', counts);
  const expect = ['new_document', 'deadline_reminder', 'overdue', 'escalation'];
  for (const t of expect) console.log(`${counts[t] ? '✅' : '⏳'} ${t}${counts[t] ? '' : ' (not seen yet: see the steps for how to trigger it)'}`);
})().catch((e) => { console.error('Gateway not reachable? Start npm run dev first.', e.message); process.exit(1); });
