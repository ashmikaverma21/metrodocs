// The only place in the system that reads a JWT.
// After verifying it, the gateway replaces any client-sent identity headers with
// trusted ones, so a user can never pretend to be someone else by sending x-user-role.
const jwt = require('jsonwebtoken');

const TRUSTED_HEADERS = ['x-user-id', 'x-user-role', 'x-user-department', 'x-user-name', 'x-gateway-secret'];

function stripTrustedHeaders(req) {
  for (const h of TRUSTED_HEADERS) delete req.headers[h];
}

function readToken(req) {
  const header = req.headers.authorization || '';
  return header.startsWith('Bearer ') ? header.slice(7) : null;
}

function makeAuth({ jwtSecret, gatewaySecret }) {
  function attach(req, claims) {
    req.headers['x-user-id'] = claims.sub;
    req.headers['x-user-role'] = claims.role;
    if (claims.department) req.headers['x-user-department'] = claims.department;
    // Header values must be ASCII; encode the name to be safe with any characters.
    req.headers['x-user-name'] = encodeURIComponent(claims.name || '');
  }

  function verify(token) {
    return jwt.verify(token, jwtSecret, { issuer: 'metrodocs-auth' });
  }

  // Protected routes: a valid token is mandatory.
  function requireAuth(req, res, next) {
    stripTrustedHeaders(req);
    const token = readToken(req);
    if (!token) return res.status(401).json({ error: 'Login required' });
    try {
      attach(req, verify(token));
    } catch (err) {
      const msg = err.name === 'TokenExpiredError' ? 'Session expired, please log in again' : 'Invalid token';
      return res.status(401).json({ error: msg });
    }
    req.headers['x-gateway-secret'] = gatewaySecret;
    next();
  }

  // Public routes (login): identity is attached only if a valid token happens to be sent.
  function optionalAuth(req, res, next) {
    stripTrustedHeaders(req);
    const token = readToken(req);
    if (token) {
      try { attach(req, verify(token)); } catch { /* ignore: route is public */ }
    }
    req.headers['x-gateway-secret'] = gatewaySecret;
    next();
  }

  return { requireAuth, optionalAuth };
}

module.exports = { makeAuth, TRUSTED_HEADERS };
