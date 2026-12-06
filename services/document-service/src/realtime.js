// Socket.io server. Clients connect through the gateway, which verifies the JWT and
// forwards identity headers (same rule as HTTP: services never read the token).
// Rooms: user:<id>, dept:<id>, staff (clerk/director/admin), doc:<id> (on request).
const { Server } = require('socket.io');
const { models } = require('@metrodocs/shared');
const { canView, STAFF_ROLES } = require('./access');

let io = null;

function decodeName(v) { try { return decodeURIComponent(v || ''); } catch { return ''; } }

function initRealtime(httpServer, { gatewaySecret, logger }) {
  io = new Server(httpServer, { path: '/socket.io', serveClient: false });

  io.use((socket, next) => {
    const h = socket.handshake.headers;
    if (h['x-gateway-secret'] !== gatewaySecret || !h['x-user-id']) return next(new Error('unauthorized'));
    socket.data.user = { id: h['x-user-id'], role: h['x-user-role'], department: h['x-user-department'] || null, name: decodeName(h['x-user-name']) };
    next();
  });

  io.on('connection', (socket) => {
    const { user } = socket.data;
    socket.join(`user:${user.id}`);
    if (user.department) socket.join(`dept:${user.department}`);
    if (STAFF_ROLES.includes(user.role)) socket.join('staff');

    // A page showing one document asks for its live updates.
    socket.on('document:subscribe', async (documentId, ack) => {
      try {
        const doc = await models.Document.findById(documentId).select('departments').lean();
        if (!doc || !canView(user, doc)) return ack && ack({ ok: false });
        socket.join(`doc:${documentId}`);
        if (ack) ack({ ok: true });
      } catch { if (ack) ack({ ok: false }); }
    });
    socket.on('document:unsubscribe', (documentId) => socket.leave(`doc:${documentId}`));
  });

  logger.info('Socket.io ready');
  return io;
}

function emitTo(rooms, event, payload) {
  if (!io) return;
  const list = [...new Set(rooms.filter(Boolean))];
  if (list.length) io.to(list).emit(event, payload);
}

module.exports = { initRealtime, emitTo };
