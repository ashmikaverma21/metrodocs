const http = require('http');
const { config, createLogger, connectMongo, RabbitClient, Storage } = require('@metrodocs/shared');
const { createApp } = require('./app');
const { startOutboxRelay } = require('./outboxRelay');
const { startConsumers } = require('./consumers');
const { initRealtime } = require('./realtime');
const { runMigrations } = require('./migrations');

const logger = createLogger('document-service');

(async () => {
  await connectMongo(config.required('MONGO_URL'), logger);
  await runMigrations(logger);

  const rabbit = await new RabbitClient(config.required('RABBIT_URL'), logger).connect();
  await rabbit.setupTopology();

  const storage = Storage.fromEnv(config);
  await storage.ensureBucket(logger);

  const gatewaySecret = config.required('GATEWAY_SECRET');
  const app = createApp({ logger, gatewaySecret, storage, rabbit });
  const server = http.createServer(app);
  initRealtime(server, { gatewaySecret, logger });

  await startConsumers({ rabbit, logger });
  startOutboxRelay({ rabbit, logger });

  const port = Number(config.optional('DOCUMENT_PORT', 4002));
  server.listen(port, () => logger.info({ port }, 'Document service listening'));
})().catch((err) => {
  logger.fatal({ err: err.message }, 'Document service failed to start');
  process.exit(1);
});
