// Runs every backend process in one container: used where a free plan gives one
// service only. Each process is restarted if it crashes; logs are prefixed.
// In docker-compose each service runs in its own container instead.
const { spawn } = require('child_process');
const path = require('path');

const root = path.join(__dirname, '..');
const disabled = (process.env.DISABLE_PROCESSES || '').split(',').map((s) => s.trim()).filter(Boolean);
const PROCESSES = [
  ['auth', 'services/auth-service/src/index.js'],
  ['docs', 'services/document-service/src/index.js'],
  ['ocr', 'workers/ocr/src/index.js'],
  ['ai', 'workers/ai/src/index.js'],
  ['notify', 'workers/notifier/src/index.js'],
  ['email', 'workers/email-ingest/src/index.js'],
  ['gateway', 'services/gateway/src/index.js'],
].filter(([name]) => !disabled.includes(name));

// Small hosts (e.g. 512 MB for the whole container) need a heap cap per process,
// otherwise seven Node processes together can run out of memory.
const heapMb = Number(process.env.CHILD_HEAP_MB || 0);
const nodeArgs = heapMb ? [`--max-old-space-size=${heapMb}`, '--max-semi-space-size=2'] : [];

const children = new Map();
let stopping = false;

function start(name, file, delay = 0) {
  setTimeout(() => {
    const child = spawn(process.execPath, [...nodeArgs, path.join(root, file)], { cwd: root, env: process.env, stdio: ['ignore', 'pipe', 'pipe'] });
    children.set(name, child);
    const prefix = (stream, out) => stream.on('data', (buf) => buf.toString().split('\n').filter(Boolean).forEach((l) => out.write(`[${name}] ${l}\n`)));
    prefix(child.stdout, process.stdout);
    prefix(child.stderr, process.stderr);
    child.on('exit', (code) => {
      if (stopping) return;
      process.stderr.write(`[${name}] exited with code ${code}, restarting in 3s\n`);
      start(name, file, 3000);
    });
  }, delay);
}

PROCESSES.forEach(([name, file], i) => start(name, file, i * 300));

function stop() {
  stopping = true;
  for (const c of children.values()) c.kill('SIGTERM');
  setTimeout(() => process.exit(0), 5000).unref();
}
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
