const cron = require('node-cron');
const { config, createLogger, connectMongo, RabbitClient, QUEUES, onShutdown } = require('@metrodocs/shared');
const { createMailer } = require('./mailer');
const { createNotifier } = require('./notify');
const { createEventHandler } = require('./events');
const { runReminderJobs } = require('./reminders');

const logger = createLogger('notifier-worker');

(async () => {
  await connectMongo(config.required('MONGO_URL'), logger);
  const rabbit = await new RabbitClient(config.required('RABBIT_URL'), logger).connect();
  await rabbit.setupTopology();

  const notifier = createNotifier({
    rabbit, logger, mailer: createMailer(config, logger),
    webOrigin: config.optional('WEB_ORIGIN', 'http://localhost:5173').split(',')[0],
  });

  await rabbit.consume(QUEUES.NOTIFIER.name, createEventHandler({ notifier, logger }), { prefetch: 5 });

  const options = {
    notifier, logger,
    daysBefore: Number(config.optional('REMINDER_DAYS_BEFORE', 3)),
    escalateAfterDays: Number(config.optional('ESCALATE_AFTER_DAYS', 2)),
  };
  const schedule = config.optional('REMINDER_CRON', '0 9 * * *'); // 9:00 every day
  cron.schedule(schedule, () => runReminderJobs(options).catch((e) => logger.error({ err: e.message }, 'Reminder run crashed')),
    { timezone: 'Asia/Kolkata' });
  logger.info({ schedule, timezone: 'Asia/Kolkata' }, 'Reminder job scheduled');
  if (config.optional('RUN_REMINDERS_ON_START', 'false') === 'true') await runReminderJobs(options);

  onShutdown(logger, rabbit);
})().catch((err) => {
  logger.fatal({ err: err.message }, 'Notifier worker failed to start');
  process.exit(1);
});
