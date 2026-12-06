// Structured JSON logs. Every log line carries the service name, and callers
// add documentId so one document's journey can be traced across services.
const pino = require('pino');

function createLogger(service) {
  const isDev = process.env.NODE_ENV !== 'production';
  return pino({
    level: process.env.LOG_LEVEL || 'info',
    base: { service },
    transport: isDev
      ? { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss' } }
      : undefined,
  });
}

module.exports = { createLogger };
