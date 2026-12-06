// Runs the 30-document evaluation through the real pipeline (gateway -> OCR -> AI)
// and measures classification, routing, deadline extraction and processing time.
// Usage: npm run eval:run        (npm run dev must be running; run eval:generate first)
const fs = require('fs');
const path = require('path');

const BASE = process.env.GATEWAY_URL || 'http://localhost:4000';
const PASSWORD = process.env.SEED_PASSWORD || 'Metro@1234';
const DATASET = path.join(__dirname, '..', 'eval', 'dataset');
const RESULTS = path.join(__dirname, '..', 'eval', 'results');
const TIMEOUT_MS = 20 * 60 * 1000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function call(method, url, token, body) {
  const res = await fetch(`${BASE}/api${url}`, { method, headers: { Authorization: `Bearer ${token}`, ...(body && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}) }, body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => null) };
}

const pct = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : null);
const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const p90 = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.ceil(s.length * 0.9) - 1)]; };

// Each expected date can be matched once (multiset intersection).
function matchDates(predicted, expected) {
  const left = [...expected];
  let tp = 0;
  for (const p of predicted) {
    const i = left.indexOf(p);
    if (i >= 0) { tp++; left.splice(i, 1); }
  }
  return { tp, fp: predicted.length - tp, fn: expected.length - tp };
}

(async () => {
  const labelsFile = path.join(DATASET, 'labels.json');
  if (!fs.existsSync(labelsFile)) throw new Error('Run npm run eval:generate first');
  const labels = JSON.parse(fs.readFileSync(labelsFile, 'utf8'));

  const login = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'clerk@metrodocs.dev', password: PASSWORD }) });
  if (!login.ok) throw new Error(`Login failed (${login.status}). Is npm run dev running and the database seeded?`);
  const { token } = await login.json();

  // 1. Upload every file (a 409 means it was evaluated before: reuse that document).
  console.log(`Uploading ${labels.length} documents...`);
  const ids = {};
  for (const l of labels) {
    const form = new FormData();
    form.append('file', new Blob([fs.readFileSync(path.join(DATASET, l.file))], { type: 'application/pdf' }), l.file);
    form.append('title', `EVAL ${l.id}`);
    const r = await call('POST', '/documents', token, form);
    if (r.status !== 202 && r.status !== 409) throw new Error(`Upload of ${l.file} failed: ${r.status} ${r.body && r.body.error}`);
    ids[l.id] = r.body.document.id;
    process.stdout.write(r.status === 202 ? '.' : 'r');
    await sleep(300);
  }
  console.log('\nWaiting for the pipeline to finish (this respects Gemini rate limits, so it can take a few minutes)...');

  // 2. Wait until every document is processed, needs review, or failed.
  const done = new Set(['processed', 'needs_review', 'failed']);
  const started = Date.now();
  let details = {};
  for (;;) {
    const pending = [];
    for (const l of labels) {
      if (details[l.id] && done.has(details[l.id].status)) continue;
      const r = await call('GET', `/documents/${ids[l.id]}`, token);
      if (r.status === 200) details[l.id] = r.body.document;
      if (!details[l.id] || !done.has(details[l.id].status)) pending.push(l.id);
    }
    process.stdout.write(`\r  ${labels.length - pending.length}/${labels.length} finished   `);
    if (!pending.length) break;
    if (Date.now() - started > TIMEOUT_MS) { console.log(`\nTimed out waiting for: ${pending.join(', ')}`); break; }
    await sleep(8000);
  }
  console.log('\n');

  // 3. Score.
  const rows = [];
  const totals = { tp: 0, fp: 0, fn: 0 };
  let typeOk = 0; let deptOk = 0; let deptExact = 0; let verified = 0; let predictedCount = 0; let noDeadlineDocs = 0; let noDeadlineClean = 0;
  const seconds = [];
  const statusCounts = {};
  for (const l of labels) {
    const d = details[l.id];
    if (!d) { rows.push({ id: l.id, missing: true }); continue; }
    statusCounts[d.status] = (statusCounts[d.status] || 0) + 1;
    const codes = (d.departments || []).map((x) => x.code);
    const dates = (d.deadlines || []).map((x) => String(x.dueDate).slice(0, 10)).sort();
    const m = matchDates(dates, l.deadlines);
    totals.tp += m.tp; totals.fp += m.fp; totals.fn += m.fn;
    predictedCount += dates.length;
    verified += (d.deadlines || []).filter((x) => x.verified).length;
    const t = d.docType === l.docType; if (t) typeOk++;
    const p = codes.includes(l.departments[0]); if (p) deptOk++;
    if ([...codes].sort().join() === [...l.departments].sort().join()) deptExact++;
    if (!l.deadlines.length) { noDeadlineDocs++; if (!dates.length) noDeadlineClean++; }
    if (d.processedAt && d.createdAt) seconds.push((new Date(d.processedAt) - new Date(d.createdAt)) / 1000);
    rows.push({ id: l.id, status: d.status, type: [l.docType, d.docType, t], dept: [l.departments.join('+'), codes.join('+') || '-', p], deadlines: [l.deadlines.join(' ') || '-', dates.join(' ') || '-', m] });
  }

  const precision = pct(totals.tp, totals.tp + totals.fp);
  const recall = pct(totals.tp, totals.tp + totals.fn);
  const f1 = precision && recall ? Math.round(((2 * precision * recall) / (precision + recall)) * 10) / 10 : null;
  const n = labels.length;
  const summary = {
    runAt: new Date().toISOString(), documents: n, statusCounts,
    docTypeAccuracy: pct(typeOk, n), primaryDepartmentAccuracy: pct(deptOk, n), exactDepartmentSetMatch: pct(deptExact, n),
    deadlines: { expected: totals.tp + totals.fn, predicted: predictedCount, truePositives: totals.tp, precision, recall, f1, sourceQuoteVerifiedRate: pct(verified, predictedCount) },
    noDeadlineDocuments: { count: noDeadlineDocs, correctlyEmpty: noDeadlineClean },
    processingSeconds: { median: median(seconds), p90: p90(seconds), measuredOn: seconds.length },
  };

  // 4. Report.
  const mark = (ok) => (ok ? 'ok' : 'XX');
  console.log('ID   Status        Type                         Dept                Deadlines (expected | found)');
  for (const r of rows) {
    if (r.missing) { console.log(`${r.id}  not processed`); continue; }
    const dl = r.deadlines[2];
    console.log(`${r.id}  ${r.status.padEnd(12)}  ${mark(r.type[2])} ${String(r.type[1]).padEnd(24)}  ${mark(r.dept[2])} ${r.dept[1].padEnd(15)}  ${dl.fp || dl.fn ? 'XX' : 'ok'} ${r.deadlines[0]} | ${r.deadlines[1]}`);
  }
  console.log('\nSummary');
  console.log(`  Document type accuracy:        ${summary.docTypeAccuracy}%`);
  console.log(`  Main department found:         ${summary.primaryDepartmentAccuracy}%  (exact department set: ${summary.exactDepartmentSetMatch}%)`);
  console.log(`  Deadline precision / recall:   ${precision}% / ${recall}%  (F1 ${f1}; ${totals.tp} of ${totals.tp + totals.fn} expected found, ${totals.fp} extra)`);
  console.log(`  Deadline quotes verified:      ${summary.deadlines.sourceQuoteVerifiedRate}%`);
  console.log(`  Docs without deadlines left empty: ${noDeadlineClean}/${noDeadlineDocs}`);
  console.log(`  Processing time:               median ${summary.processingSeconds.median}s, p90 ${summary.processingSeconds.p90}s`);
  console.log(`  Status: ${JSON.stringify(statusCounts)}`);

  fs.mkdirSync(RESULTS, { recursive: true });
  const stamp = summary.runAt.slice(0, 16).replace(/[:T]/g, '-');
  fs.writeFileSync(path.join(RESULTS, `results-${stamp}.json`), `${JSON.stringify({ summary, rows }, null, 2)}\n`);
  const md = [
    '# MetroDocs evaluation', '',
    `Run: ${summary.runAt}. Dataset: ${n} synthetic, fictional KMRL-style English PDFs written for this evaluation, with hand-labelled answers (eval/documents.js).`, '',
    '| Metric | Result |', '|---|---|',
    `| Document type accuracy | ${summary.docTypeAccuracy}% |`,
    `| Main department identified | ${summary.primaryDepartmentAccuracy}% |`,
    `| Exact department set | ${summary.exactDepartmentSetMatch}% |`,
    `| Deadline precision | ${precision}% |`,
    `| Deadline recall | ${recall}% |`,
    `| Deadline F1 | ${f1}% |`,
    `| Deadline quotes verified in text | ${summary.deadlines.sourceQuoteVerifiedRate}% |`,
    `| No-deadline documents left empty | ${noDeadlineClean}/${noDeadlineDocs} |`,
    `| Processing time, upload to routed | median ${summary.processingSeconds.median}s, p90 ${summary.processingSeconds.p90}s |`,
    '', `Status counts: ${JSON.stringify(statusCounts)}`, '',
    'Limits: small synthetic set, English only, digital PDFs (text layer, so no vision OCR); a date counts as correct only if it matches exactly.', '',
  ].join('\n');
  fs.writeFileSync(path.join(RESULTS, 'latest.md'), md);
  console.log(`\nSaved eval/results/latest.md and results-${stamp}.json`);
})().catch((err) => { console.error(err.message); process.exit(1); });
