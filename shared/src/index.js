const config = require('./config');
const { createLogger } = require('./logger');
const { connectMongo, mongoose } = require('./db');
const events = require('./events');
const { RabbitClient } = require('./rabbit');
const { ROLES, fromGateway, requireUser, requireRole } = require('./identity');
const { asyncHandler, HttpError, errorHandler } = require('./http');
const { Storage } = require('./storage');
const models = require('./models');
const ai = require('./ai');
const { onShutdown, todayInIndia } = require('./lifecycle');
const { ingestFile, ALLOWED_TYPES, MAX_BYTES } = require('./ingest');

module.exports = {
  config, createLogger, connectMongo, mongoose, RabbitClient, Storage, models, ai, onShutdown, todayInIndia, ingestFile, ALLOWED_TYPES, MAX_BYTES,
  ...events, // EXCHANGE, EVENTS, QUEUES, DEAD_QUEUE, RETRY_DELAY_MS, MAX_ATTEMPTS
  ROLES, fromGateway, requireUser, requireRole, asyncHandler, HttpError, errorHandler,
};
