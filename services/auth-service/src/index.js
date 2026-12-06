const { config, createLogger, connectMongo } = require('@metrodocs/shared');
const { createApp } = require('./app');

const logger = createLogger('auth-service');

(async () => {
  await connectMongo(config.required('MONGO_URL'), logger);

  const app = createApp({
    logger,
    gatewaySecret: config.required('GATEWAY_SECRET'),
    jwtSecret: config.required('JWT_SECRET'),
    jwtExpiresIn: config.optional('JWT_EXPIRES_IN', '8h'),
  });

  const port = Number(config.optional('AUTH_PORT', 4001));
  app.listen(port, () => logger.info({ port }, 'Auth service listening'));
})().catch((err) => {
  logger.fatal({ err: err.message }, 'Auth service failed to start');
  process.exit(1);
});
