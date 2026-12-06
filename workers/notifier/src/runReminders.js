// Runs the daily reminder job once, now (for demos and testing): npm run reminders:now
const { config, createLogger, connectMongo, mongoose, RabbitClient } = require('@metrodocs/shared');
const { createMailer } = require('./mailer');
const { createNotifier } = require('./notify');
const { runReminderJobs } = require('./reminders');

const logger = createLogger('reminders');

(async () => {
  await connectMongo(config.required('MONGO_URL'), logger);
  const rabbit = await new RabbitClient(config.required('RABBIT_URL'), logger).connect({ retries: 3 });
  const notifier = createNotifier({
    rabbit, logger, mailer: createMailer(config, logger),
    webOrigin: config.optional('WEB_ORIGIN', 'http://localhost:5173').split(',')[0],
  });
  await runReminderJobs({
    notifier, logger,
    daysBefore: Number(config.optional('REMINDER_DAYS_BEFORE', 3)),
    escalateAfterDays: Number(config.optional('ESCALATE_AFTER_DAYS', 2)),
  });
  await rabbit.close();
  await mongoose.disconnect();
})().catch((err) => { logger.error({ err: err.message }, 'Reminder run failed'); process.exit(1); });
