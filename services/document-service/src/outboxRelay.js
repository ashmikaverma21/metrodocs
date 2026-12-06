// Publishes saved outbox events to RabbitMQ.
// Each event is claimed with a short lock (lockedUntil), so even if two copies of
// this service run, an event is never sent by both at the same time.
// Delivery is at-least-once: consumers must be idempotent.
const { models } = require('@metrodocs/shared');

const { Outbox } = models;
const LOCK_MS = 30000;
const MAX_ATTEMPTS = 10;

function startOutboxRelay({ rabbit, logger, intervalMs = 2000, batch = 50 }) {
  let running = false;

  async function claimNext() {
    const now = new Date();
    return Outbox.findOneAndUpdate(
      { published: false, attempts: { $lt: MAX_ATTEMPTS }, lockedUntil: { $lte: now } },
      { $set: { lockedUntil: new Date(now.getTime() + LOCK_MS) } },
      { sort: { createdAt: 1 }, new: true }
    );
  }

  async function tick() {
    if (running) return; // never overlap two ticks
    running = true;
    try {
      for (let i = 0; i < batch; i++) {
        const evt = await claimNext();
        if (!evt) break;
        try {
          await rabbit.publish(evt.eventType, evt.payload, { messageId: evt._id.toString() });
          await Outbox.updateOne({ _id: evt._id }, { $set: { published: true, publishedAt: new Date() } });
          logger.debug({ event: evt.eventType, documentId: evt.payload.documentId }, 'Outbox event published');
        } catch (err) {
          await Outbox.updateOne({ _id: evt._id }, { $inc: { attempts: 1 }, $set: { lastError: err.message, lockedUntil: new Date() } });
          logger.warn({ event: evt.eventType, err: err.message }, 'Outbox publish failed, will retry');
          break; // broker is probably down; try again next tick
        }
      }
    } catch (err) {
      logger.error({ err: err.message }, 'Outbox relay tick failed');
    } finally {
      running = false;
    }
  }

  const timer = setInterval(tick, intervalMs);
  logger.info({ intervalMs }, 'Outbox relay started');
  return () => clearInterval(timer);
}

module.exports = { startOutboxRelay };
