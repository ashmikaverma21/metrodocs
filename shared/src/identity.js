// Backend services never see the JWT. The gateway verifies it once and forwards
// who the caller is in x-user-* headers, plus a shared secret proving the request
// really came through the gateway (services must not be reachable directly).
const crypto = require('crypto');

const ROLES = Object.freeze(['admin', 'clerk', 'manager', 'director']);

function decodeName(v) {
  try { return decodeURIComponent(v || ''); } catch { return ''; }
}

function safeEqual(a, b) {
  const ab = Buffer.from(a || '');
  const bb = Buffer.from(b || '');
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

// Rejects any request that did not come through the gateway, and attaches req.user.
function fromGateway(gatewaySecret) {
  return (req, res, next) => {
    if (!safeEqual(req.get('x-gateway-secret'), gatewaySecret)) {
      return res.status(401).json({ error: 'Requests must come through the API gateway' });
    }
    const id = req.get('x-user-id');
    req.user = id
      ? {
          id,
          role: req.get('x-user-role'),
          department: req.get('x-user-department') || null,
          name: decodeName(req.get('x-user-name')),
        }
      : null; // public route (only login)
    next();
  };
}

function requireUser(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Login required' });
  next();
}

function requireRole(...allowed) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Login required' });
    if (!allowed.includes(req.user.role)) {
      return res.status(403).json({ error: `Only ${allowed.join(' or ')} can do this` });
    }
    next();
  };
}

module.exports = { ROLES, fromGateway, requireUser, requireRole };
