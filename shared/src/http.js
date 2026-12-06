// Shared Express helpers: async error wrapping and one consistent error format.
const { ZodError } = require('zod');

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function errorHandler(logger) {
  // eslint-disable-next-line no-unused-vars
  return (err, req, res, next) => {
    if (err instanceof ZodError) {
      return res.status(400).json({
        error: 'Invalid request',
        details: err.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
      });
    }
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: err.message });
    }
    if (err && err.code === 11000) {
      return res.status(409).json({ error: 'Already exists', fields: Object.keys(err.keyValue || {}) });
    }
    logger.error({ err: err.message, stack: err.stack, path: req.path }, 'Unhandled error');
    res.status(500).json({ error: 'Something went wrong' });
  };
}

module.exports = { asyncHandler, HttpError, errorHandler };
