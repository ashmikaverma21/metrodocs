const express = require('express');
const { fromGateway, errorHandler } = require('@metrodocs/shared');
const documentRoutes = require('./routes/documents');

function createApp({ logger, gatewaySecret, storage }) {
  const app = express();
  app.disable('x-powered-by');

  app.get('/health', (req, res) => res.json({ status: 'ok', service: 'document-service' }));

  app.use(express.json({ limit: '100kb' }));
  app.use(fromGateway(gatewaySecret));

  app.use('/documents', documentRoutes({ storage, logger }));

  app.use((req, res) => res.status(404).json({ error: 'Not found' }));
  app.use(errorHandler(logger));
  return app;
}

module.exports = { createApp };
