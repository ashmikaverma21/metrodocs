// Prints live Socket.io events in the terminal, as a logged-in user would receive them.
// Usage: npm run watch:live -- clerk@metrodocs.dev      (password defaults to Metro@1234)
const { io } = require('socket.io-client');

const email = process.argv[2] || 'clerk@metrodocs.dev';
const password = process.argv[3] || 'Metro@1234';
const base = process.env.GATEWAY_URL || 'http://localhost:4000';

(async () => {
  const res = await fetch(`${base}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`Login failed: ${body.error}`);
  console.log(`Logged in as ${body.user.name} (${body.user.role}). Waiting for live events... (Ctrl + C to stop)`);

  const socket = io(base, { query: { token: body.token }, transports: ['websocket'] });
  socket.on('connect', () => console.log('Connected to live updates'));
  socket.on('connect_error', (err) => console.log('Connection failed:', err.message));
  socket.on('document:updated', (d) => console.log(`[document] ${d.title}: ${d.status}${d.lastStep ? ` (${d.lastStep.step})` : ''}`));
  socket.on('deadline:updated', (d) => console.log(`[deadline] ${d.obligation}: ${d.status}`));
  socket.on('notification:new', (n) => console.log(`[notification] ${n.title}`));
})().catch((err) => { console.error(err.message); process.exit(1); });
