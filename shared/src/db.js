// MongoDB connection with retry. Atlas free tier is a replica set,
// which the outbox pattern needs for multi-document transactions.
const mongoose = require('mongoose');

async function connectMongo(url, logger, { retries = 5, delayMs = 3000 } = {}) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      await mongoose.connect(url, { serverSelectionTimeoutMS: 8000 });
      logger.info('Connected to MongoDB');
      return mongoose.connection;
    } catch (err) {
      logger.warn({ attempt, err: err.message }, 'MongoDB connection failed');
      if (attempt === retries) throw err;
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
}

module.exports = { connectMongo, mongoose };
