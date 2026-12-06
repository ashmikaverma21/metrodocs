// Transactional outbox: an event is saved in the SAME transaction as the data it
// describes, then a relay publishes it. So the database and RabbitMQ never disagree.
const { mongoose } = require('../db');

const OutboxSchema = new mongoose.Schema(
  {
    eventType: { type: String, required: true },
    payload: { type: mongoose.Schema.Types.Mixed, required: true },
    published: { type: Boolean, default: false },
    publishedAt: Date,
    attempts: { type: Number, default: 0 },
    lastError: String,
    lockedUntil: { type: Date, default: () => new Date(0) }, // lets several relays run safely
  },
  { timestamps: true }
);

OutboxSchema.index({ published: 1, lockedUntil: 1, createdAt: 1 });

module.exports = mongoose.models.Outbox || mongoose.model('Outbox', OutboxSchema);
