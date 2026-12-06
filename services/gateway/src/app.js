const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const { createProxyMiddleware } = require('http-proxy-middleware');
const { makeAuth } = require('./auth');

function createApp({ logger, jwtSecret, gatewaySecret, authUrl, documentUrl, webOrigin, webDist }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1); // correct client IPs for rate limiting behind a load balancer

  app.use(helmet());
  app.use(cors({ origin: webOrigin.split(','), allowedHeaders: ['Content-Type', 'Authorization'] }));

  // Request id + access log: one id follows the request into every service's logs.
  app.use((req, res, next) => {
    req.headers['x-request-id'] = req.headers['x-request-id'] || crypto.randomUUID();
    const start = Date.now();
    res.on('finish', () => {
      logger.info({ reqId: req.headers['x-request-id'], method: req.method, path: req.originalUrl.split('?')[0],
        status: res.statusCode, ms: Date.now() - start }, 'request');
    });
    next();
  });

  app.get('/health', (req, res) => res.json({ status: 'ok', service: 'gateway' }));

  // Rate limits: generous for normal use, strict for login to slow down password guessing.
  app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, limit: 600, standardHeaders: 'draft-7', legacyHeaders: false }));
  app.use('/api/auth/login', rateLimit({
    windowMs: 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false,
    message: { error: 'Too many login attempts, try again in a minute' },
  }));

  const { requireAuth, optionalAuth, socketAuth, authenticateUpgrade } = makeAuth({ jwtSecret, gatewaySecret });

  const proxy = (target) => createProxyMiddleware({
    target,
    changeOrigin: true,
    xfwd: true,
    proxyTimeout: 60000,
    on: {
      error: (err, req, res) => {
        logger.error({ target, err: err.message }, 'Upstream service unreachable');
        if (res.headersSent) return;
        if (typeof res.status === 'function') res.status(502).json({ error: 'Service temporarily unavailable' });
        else res.end();
      },
    },
  });

  // Route table: public path -> service. Bodies are not parsed here, so file
  // uploads stream straight through to the document service.
  const routes = [
    { path: '/api/auth', target: `${authUrl}/auth`, isPublic: true },
    { path: '/api/users', target: `${authUrl}/users` },
    { path: '/api/departments', target: `${authUrl}/departments` },
    { path: '/api/documents', target: `${documentUrl}/documents` },
    { path: '/api/deadlines', target: `${documentUrl}/deadlines` },
    { path: '/api/notifications', target: `${documentUrl}/notifications` },
    { path: '/api/stats', target: `${documentUrl}/stats` },
    { path: '/api/admin', target: `${documentUrl}/admin` },
  ];

  for (const r of routes) {
    app.use(r.path, r.isPublic ? optionalAuth : requireAuth, proxy(r.target));
  }

  // Socket.io (live updates) goes to the document service. pathFilter keeps the full
  // /socket.io path, which both long-polling and WebSocket upgrades need.
  const socketProxy = createProxyMiddleware({
    target: documentUrl,
    changeOrigin: true,
    pathFilter: '/socket.io',
    on: { error: (err, req, res) => { logger.error({ err: err.message }, 'Socket proxy error'); if (res.destroy) res.destroy(); } },
  });
  app.use('/socket.io', socketAuth);
  app.use(socketProxy);

  // Called by index.js for WebSocket upgrade requests.
  app.locals.handleUpgrade = (req, socket, head) => {
    if (!req.url.startsWith('/socket.io')) return socket.destroy();
    const error = authenticateUpgrade(req);
    if (error) {
      socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
      return socket.destroy();
    }
    socketProxy.upgrade(req, socket, head);
  };

  // In production the gateway also serves the built React app, so the whole product
  // lives on one URL (no CORS, one deployment). Unknown non-API paths get index.html
  // so React Router can handle them.
  if (webDist && fs.existsSync(path.join(webDist, 'index.html'))) {
    app.use(express.static(webDist, { index: false, maxAge: '1h' }));
    app.get(/^\/(?!api\/|socket\.io\/).*/, (req, res) => res.sendFile(path.join(webDist, 'index.html')));
    logger.info({ webDist }, 'Serving the web app');
  }

  app.use((req, res) => res.status(404).json({ error: 'Not found' }));
  return app;
}

module.exports = { createApp };
