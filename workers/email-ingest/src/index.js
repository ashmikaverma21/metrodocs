const { config, createLogger, connectMongo, Storage, onShutdown } = require('@metrodocs/shared');
const { createPoller } = require('./poller');

const logger = createLogger('email-ingest');

(async () => {
  const user = config.optional('IMAP_USER', '');
  const pass = (config.optional('IMAP_PASS', '') || '').replace(/\s+/g, ''); // app passwords are shown with spaces
  if (!user || !pass) {
    logger.info('Email import disabled (IMAP_USER / IMAP_PASS not set)');
    setInterval(() => {}, 1 << 30); // stay up quietly so the dev runner does not complain
    return;
  }

  await connectMongo(config.required('MONGO_URL'), logger);
  const storage = Storage.fromEnv(config);
  const allowList = config.optional('EMAIL_ALLOWED_SENDERS', '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);

  const poller = createPoller({
    imap: { host: config.optional('IMAP_HOST', 'imap.gmail.com'), port: Number(config.optional('IMAP_PORT', 993)), secure: true, auth: { user, pass } },
    storage, logger, allowList,
  });

  const seconds = Number(config.optional('EMAIL_POLL_SECONDS', 60));
  logger.info({ mailbox: user, everySeconds: seconds, allowList: allowList.length ? allowList : 'anyone' }, 'Email import started');
  await poller.pollOnce();
  setInterval(() => poller.pollOnce(), seconds * 1000);
  onShutdown(logger, null);
})().catch((err) => {
  logger.fatal({ err: err.message }, 'Email import failed to start');
  process.exit(1);
});
