// Express app without listen(), so tests can import it directly.
const express = require('express');
const { fromGateway, errorHandler } = require('@metrodocs/shared');
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const departmentRoutes = require('./routes/departments');

function createApp({ logger, gatewaySecret, jwtSecret, jwtExpiresIn }) {
  const app = express();
  app.disable('x-powered-by');

  app.get('/health', (req, res) => res.json({ status: 'ok', service: 'auth-service' }));

  app.use(express.json({ limit: '100kb' }));
  app.use(fromGateway(gatewaySecret));

  app.use('/auth', authRoutes({ jwtSecret, jwtExpiresIn }));
  app.use('/users', userRoutes());
  app.use('/departments', departmentRoutes());

  app.use((req, res) => res.status(404).json({ error: 'Not found' }));
  app.use(errorHandler(logger));
  return app;
}

module.exports = { createApp };
