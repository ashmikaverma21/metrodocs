// The only place in the system that reads a JWT.
// After verifying it, the gateway replaces any client-sent identity headers with
// trusted ones, so a user can never pretend to be someone else by sending x-user-role.
const jwt = require('jsonwebtoken');

const TRUSTED_HEADERS = ['x-user-id', 'x-user-role', 'x-user-department', 'x-user-name', 'x-gateway-secret'];

function stripTrustedHeaders(req) {
  for (const h of TRUSTED_HEADERS) delete req.headers[h];
}

function readBearer(req) {
  const header = req.headers.authorization || '';
  return header.startsWith('Bearer ') ? header.slice(7) : null;
}

// Browsers cannot set headers on a WebSocket, so Socket.io sends the token as ?token=.
// It is removed from the URL before the request goes on, so it never reaches service logs.
function takeQueryToken(req) {
  const url = new URL(req.url, 'http://gateway.local');
  const token = url.searchParams.get('token');
  if (token) {
    url.searchParams.delete('token');
    req.url = url.pathname + (url.search || '');
  }
  return token;
}

function makeAuth({ jwtSecret, gatewaySecret }) {
  function attach(req, claims) {
    req.headers['x-user-id'] = claims.sub;
    req.headers['x-user-role'] = claims.role;
    if (claims.department) req.headers['x-user-department'] = claims.department;
    // Header values must be ASCII; encode the name to be safe with any characters.
    req.headers['x-user-name'] = encodeURIComponent(claims.name || '');
  }

  const verify = (token) => jwt.verify(token, jwtSecret, { issuer: 'metrodocs-auth' });

  // Shared by HTTP and WebSocket: returns null on success, or an error message.
  function authenticate(req, token) {
    stripTrustedHeaders(req);
    if (!token) return 'Login required';
    try {
      attach(req, verify(token));
    } catch (err) {
      return err.name === 'TokenExpiredError' ? 'Session expired, please log in again' : 'Invalid token';
    }
    req.headers['x-gateway-secret'] = gatewaySecret;
    return null;
  }

  // Protected routes: a valid token is mandatory.
  function requireAuth(req, res, next) {
    const error = authenticate(req, readBearer(req));
    if (error) return res.status(401).json({ error });
    next();
  }

  // Public routes (login): identity is attached only if a valid token happens to be sent.
  function optionalAuth(req, res, next) {
    stripTrustedHeaders(req);
    const token = readBearer(req);
    if (token) {
      try { attach(req, verify(token)); } catch { /* ignore: route is public */ }
    }
    req.headers['x-gateway-secret'] = gatewaySecret;
    next();
  }

  // Socket.io long-polling requests (plain HTTP) carry the token in the query string.
  function socketAuth(req, res, next) {
    const error = authenticate(req, takeQueryToken(req) || readBearer(req));
    if (error) return res.status(401).json({ error });
    next();
  }

  // WebSocket upgrade requests never reach Express middleware, so they are checked here.
  function authenticateUpgrade(req) {
    return authenticate(req, takeQueryToken(req) || readBearer(req));
  }

  return { requireAuth, optionalAuth, socketAuth, authenticateUpgrade };
}

module.exports = { makeAuth, TRUSTED_HEADERS };
