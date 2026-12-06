// RabbitMQ client shared by all services.
// - Confirm channel: publish() resolves only after RabbitMQ has stored the message.
// - Persistent messages on a durable exchange survive a broker restart.
// - Reconnects automatically if the connection drops.
// Retry queues and the dead-letter queue are added in Phase 3.
const amqp = require('amqplib');
const { EXCHANGE } = require('./events');

class RabbitClient {
  constructor(url, logger) {
    this.url = url;
    this.logger = logger;
    this.connection = null;
    this.channel = null;
    this.consumers = []; // remembered so they can be re-attached after a reconnect
  }

  async connect({ retries = 10, delayMs = 3000 } = {}) {
    for (let attempt = 1; attempt <= retries; attempt++) {
      try {
        this.connection = await amqp.connect(this.url);
        this.channel = await this.connection.createConfirmChannel();
        await this.channel.assertExchange(EXCHANGE, 'topic', { durable: true });

        this.connection.on('error', (err) => this.logger.error({ err: err.message }, 'RabbitMQ error'));
        this.connection.on('close', () => {
          this.logger.warn('RabbitMQ connection closed, reconnecting');
          setTimeout(() => this.reconnect(), delayMs);
        });

        this.logger.info('Connected to RabbitMQ');
        return this;
      } catch (err) {
        this.logger.warn({ attempt, err: err.message }, 'RabbitMQ connection failed');
        if (attempt === retries) throw err;
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }
  }

  async reconnect() {
    await this.connect();
    for (const c of this.consumers) await this._attach(c);
  }

  publish(routingKey, payload, { messageId } = {}) {
    return new Promise((resolve, reject) => {
      this.channel.publish(
        EXCHANGE,
        routingKey,
        Buffer.from(JSON.stringify(payload)),
        { persistent: true, contentType: 'application/json', messageId, timestamp: Date.now() },
        (err) => (err ? reject(err) : resolve())
      );
    });
  }

  // handler(payload, rawMessage) must resolve on success; a throw nacks the message.
  async consume(queue, routingKey, handler, { prefetch = 5 } = {}) {
    const c = { queue, routingKey, handler, prefetch };
    this.consumers.push(c);
    await this._attach(c);
  }

  async _attach({ queue, routingKey, handler, prefetch }) {
    await this.channel.assertQueue(queue, { durable: true });
    await this.channel.bindQueue(queue, EXCHANGE, routingKey);
    await this.channel.prefetch(prefetch);
    await this.channel.consume(queue, async (msg) => {
      if (!msg) return;
      try {
        const payload = JSON.parse(msg.content.toString());
        await handler(payload, msg);
        this.channel.ack(msg);
      } catch (err) {
        this.logger.error({ queue, err: err.message }, 'Handler failed');
        this.channel.nack(msg, false, false); // Phase 3 routes this to retry / dead-letter
      }
    });
    this.logger.info({ queue, routingKey }, 'Consuming');
  }

  async close() {
    this.consumers = [];
    if (this.connection) {
      this.connection.removeAllListeners('close');
      await this.connection.close();
    }
  }
}

module.exports = { RabbitClient };
