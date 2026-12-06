const { config, createLogger } = require('@metrodocs/shared');
const { createApp } = require('./app');

const logger = createLogger('gateway');

const app = createApp({
  logger,
  jwtSecret: config.required('JWT_SECRET'),
  gatewaySecret: config.required('GATEWAY_SECRET'),
  authUrl: config.optional('AUTH_SERVICE_URL', 'http://localhost:4001'),
  documentUrl: config.optional('DOCUMENT_SERVICE_URL', 'http://localhost:4002'),
  webOrigin: config.optional('WEB_ORIGIN', 'http://localhost:5173'),
  webDist: config.optional('WEB_DIST', ''),
});

// Hosting platforms give the public port in PORT; locally GATEWAY_PORT is used.
const port = Number(process.env.PORT || config.optional('GATEWAY_PORT', 4000));
const server = app.listen(port, () => logger.info({ port }, 'Gateway listening'));
server.on('upgrade', app.locals.handleUpgrade); // WebSocket connections for live updates
