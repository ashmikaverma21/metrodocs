// Phase 1 checkpoint: proves the shared RabbitMQ client can publish and consume.
// Run: npm run smoke   (RabbitMQ must be running: npm run infra:up)
const { config, createLogger, RabbitClient } = require('@metrodocs/shared');

const log = createLogger('smoke');
const url = config.optional('RABBIT_URL', 'amqp://metrodocs:metrodocs@localhost:5672');

(async () => {
  const rabbit = await new RabbitClient(url, log).connect({ retries: 3 });

  const received = new Promise((resolve) => {
    rabbit.consume('smoke.test', async (payload) => {
      log.info({ payload }, 'Message received back from RabbitMQ');
      resolve();
    }, { bindTo: 'smoke.ping' });
  });

  await rabbit.publish('smoke.ping', { hello: 'MetroDocs', at: new Date().toISOString() });
  log.info('Published smoke.ping (broker confirmed)');

  const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('No message within 5 s')), 5000));
  await Promise.race([received, timeout]);

  log.info('Smoke test passed: publish and consume both work');
  await rabbit.close();
  process.exit(0);
})().catch((err) => {
  log.error({ err: err.message }, 'Smoke test failed');
  process.exit(1);
});
