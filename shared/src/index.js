const config = require('./config');
const { createLogger } = require('./logger');
const { connectMongo, mongoose } = require('./db');
const { EXCHANGE, EVENTS } = require('./events');
const { RabbitClient } = require('./rabbit');
const { ROLES, fromGateway, requireUser, requireRole } = require('./identity');
const { asyncHandler, HttpError, errorHandler } = require('./http');

module.exports = {
  config, createLogger, connectMongo, mongoose, EXCHANGE, EVENTS, RabbitClient,
  ROLES, fromGateway, requireUser, requireRole, asyncHandler, HttpError, errorHandler,
};
