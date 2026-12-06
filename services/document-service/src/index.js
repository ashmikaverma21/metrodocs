const { config, createLogger, connectMongo, RabbitClient, Storage } = require('@metrodocs/shared');
const { createApp } = require('./app');
const { startOutboxRelay } = require('./outboxRelay');
const { startConsumers } = require('./consumers');

const logger = createLogger('document-service');

(async () => {
  await connectMongo(config.required('MONGO_URL'), logger);

  const rabbit = await new RabbitClient(config.required('RABBIT_URL'), logger).connect();
  await rabbit.setupTopology();
  await startConsumers({ rabbit, logger });
  startOutboxRelay({ rabbit, logger });

  const storage = Storage.fromEnv(config);
  await storage.ensureBucket(logger);

  const app = createApp({
    logger,
    gatewaySecret: config.required('GATEWAY_SECRET'),
    storage,
  });

  const port = Number(config.optional('DOCUMENT_PORT', 4002));
  app.listen(port, () => logger.info({ port }, 'Document service listening'));
})().catch((err) => {
  logger.fatal({ err: err.message }, 'Document service failed to start');
  process.exit(1);
});
