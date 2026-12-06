const { config, createLogger, connectMongo, RabbitClient, QUEUES, ai, onShutdown } = require('@metrodocs/shared');
const { createAiHandler } = require('./handler');

const logger = createLogger('ai-worker');

(async () => {
  await connectMongo(config.required('MONGO_URL'), logger);
  const rabbit = await new RabbitClient(config.required('RABBIT_URL'), logger).connect();
  await rabbit.setupTopology();

  const handler = createAiHandler({
    ai: ai.createAIProvider(config),
    rabbit,
    logger,
    reviewThreshold: Number(config.optional('AI_REVIEW_THRESHOLD', 0.7)),
  });

  await rabbit.consume(QUEUES.AI.name, handler, { prefetch: 2 });
  onShutdown(logger, rabbit);
})().catch((err) => {
  logger.fatal({ err: err.message }, 'AI worker failed to start');
  process.exit(1);
});
