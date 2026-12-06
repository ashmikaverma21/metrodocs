const { config, createLogger, connectMongo, RabbitClient, Storage, QUEUES, ai, onShutdown } = require('@metrodocs/shared');
const { createOcrHandler } = require('./handler');

const logger = createLogger('ocr-worker');

(async () => {
  await connectMongo(config.required('MONGO_URL'), logger);
  const rabbit = await new RabbitClient(config.required('RABBIT_URL'), logger).connect();
  await rabbit.setupTopology();

  const handler = createOcrHandler({
    storage: Storage.fromEnv(config),
    ai: ai.createAIProvider(config),
    rabbit,
    logger,
  });

  // prefetch 2: at most two documents in progress, to stay inside Gemini rate limits.
  await rabbit.consume(QUEUES.OCR.name, handler, { prefetch: 2 });
  onShutdown(logger, rabbit);
})().catch((err) => {
  logger.fatal({ err: err.message }, 'OCR worker failed to start');
  process.exit(1);
});
