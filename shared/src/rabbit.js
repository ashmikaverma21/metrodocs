// RabbitMQ client shared by all services.
// - Confirm channel: publish() resolves only after RabbitMQ has stored the message.
// - Persistent messages on durable queues survive a broker restart.
// - setupTopology() declares every queue up front, so events published before a
//   worker exists wait in its queue instead of being dropped.
// - consume() retries failed messages with a delay, then parks them in q.dead.
const amqp = require('amqplib');
const { EXCHANGE, EVENTS, QUEUES, DEAD_QUEUE, RETRY_DELAY_MS, MAX_ATTEMPTS } = require('./events');

class RabbitClient {
  constructor(url, logger) {
    this.url = url;
    this.logger = logger;
    this.connection = null;
    this.channel = null;
    this.consumers = []; // re-attached after a reconnect
    this.closing = false;
  }

  async connect({ retries = 10, delayMs = 3000 } = {}) {
    for (let attempt = 1; attempt <= retries; attempt++) {
      try {
        this.connection = await amqp.connect(this.url);
        this.channel = await this.connection.createConfirmChannel();
        await this.channel.assertExchange(EXCHANGE, 'topic', { durable: true });

        this.connection.on('error', (err) => this.logger.error({ err: err.message }, 'RabbitMQ error'));
        this.connection.on('close', () => {
          if (this.closing) return;
          this.logger.warn('RabbitMQ connection closed, reconnecting');
          setTimeout(() => this.reconnect().catch((e) => this.logger.error({ err: e.message }, 'Reconnect failed')), delayMs);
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
    if (this.topologyReady) await this.setupTopology();
    for (const c of this.consumers) await this._attach(c);
  }

  // A work queue, its delayed retry queue, and the binding(s) to events.
  async assertWorkQueue(name, routingKeys) {
    await this.channel.assertQueue(name, { durable: true });
    for (const key of [].concat(routingKeys)) await this.channel.bindQueue(name, EXCHANGE, key);
    await this.channel.assertQueue(`${name}.retry`, {
      durable: true,
      arguments: {
        'x-message-ttl': RETRY_DELAY_MS,
        'x-dead-letter-exchange': '',      // default exchange routes by queue name
        'x-dead-letter-routing-key': name, // so the message returns to its own queue only
      },
    });
  }

  async setupTopology() {
    await this.channel.assertQueue(DEAD_QUEUE, { durable: true });
    for (const q of Object.values(QUEUES)) await this.assertWorkQueue(q.name, q.bind);
    this.topologyReady = true;
    this.logger.info({ queues: Object.values(QUEUES).map((q) => q.name) }, 'RabbitMQ topology ready');
  }

  publish(routingKey, payload, { messageId, headers } = {}) {
    return this._send(EXCHANGE, routingKey, Buffer.from(JSON.stringify(payload)), { messageId, headers });
  }

  sendToQueue(queue, content, { messageId, headers } = {}) {
    return this._send('', queue, content, { messageId, headers });
  }

  _send(exchange, routingKey, content, { messageId, headers }) {
    return new Promise((resolve, reject) => {
      this.channel.publish(
        exchange, routingKey, content,
        { persistent: true, contentType: 'application/json', messageId, headers, timestamp: Date.now() },
        (err) => (err ? reject(err) : resolve())
      );
    });
  }

  // handler(payload, msg) resolves on success. Throw to retry; throw an error with
  // retryable = false (e.g. a corrupt file) to skip retries and go straight to q.dead.
  // Pass bindTo to declare an ad-hoc queue (used by the smoke test).
  async consume(queue, handler, { prefetch = 5, bindTo } = {}) {
    const c = { queue, handler, prefetch, bindTo };
    this.consumers.push(c);
    await this._attach(c);
  }

  async _attach({ queue, handler, prefetch, bindTo, broadcast, pattern }) {
    if (broadcast) {
      const { queue: tmp } = await this.channel.assertQueue('', { exclusive: true, autoDelete: true });
      await this.channel.bindQueue(tmp, EXCHANGE, pattern);
      await this.channel.consume(tmp, async (msg) => {
        if (!msg) return;
        try {
          await handler(JSON.parse(msg.content.toString()), msg);
        } catch (err) {
          this.logger.warn({ pattern, err: err.message }, 'Broadcast handler failed');
        }
        this.channel.ack(msg);
      });
      this.logger.info({ pattern }, 'Subscribed (broadcast)');
      return;
    }
    if (bindTo) await this.assertWorkQueue(queue, bindTo);
    await this.channel.prefetch(prefetch);
    await this.channel.consume(queue, async (msg) => {
      if (!msg) return;
      let payload;
      try {
        payload = JSON.parse(msg.content.toString());
        await handler(payload, msg);
        this.channel.ack(msg);
      } catch (err) {
        await this._handleFailure(queue, msg, payload, err);
      }
    });
    this.logger.info({ queue }, 'Consuming');
  }

  async _handleFailure(queue, msg, payload, err) {
    const prev = msg.properties.headers || {};
    const attempts = (Number(prev['x-attempts']) || 0) + 1;
    const retryable = payload !== undefined && err.retryable !== false;
    const headers = {
      ...prev,
      'x-attempts': attempts,
      'x-last-error': String(err.message || err).slice(0, 500),
      'x-original-queue': queue,
    };
    const log = { queue, attempts, documentId: payload && payload.documentId, err: err.message };

    try {
      if (retryable && attempts < MAX_ATTEMPTS) {
        await this.sendToQueue(`${queue}.retry`, msg.content, { messageId: msg.properties.messageId, headers });
        this.logger.warn(log, `Handler failed, retrying in ${RETRY_DELAY_MS / 1000}s`);
      } else {
        await this.sendToQueue(DEAD_QUEUE, msg.content, { messageId: msg.properties.messageId, headers });
        this.logger.error(log, 'Handler failed permanently, moved to dead-letter queue');
        // Tell the document service, unless the failed message was itself a failure
        // report (avoids an endless loop of doc.failed events).
        const wasFailureEvent = msg.fields && msg.fields.routingKey === EVENTS.DOC_FAILED;
        if (queue !== QUEUES.DOC_FAILED.name && !wasFailureEvent && payload && payload.documentId) {
          await this.publish(EVENTS.DOC_FAILED, {
            documentId: payload.documentId, queue, attempts, error: headers['x-last-error'],
          });
        }
      }
      this.channel.ack(msg);
    } catch (sendErr) {
      // Could not even park the message: put it back and let RabbitMQ redeliver it.
      this.logger.error({ ...log, sendErr: sendErr.message }, 'Failure handling failed, requeueing');
      this.channel.nack(msg, false, true);
    }
  }

  // Fan-out subscription: every running instance gets its own temporary queue and
  // therefore every matching event (used for live Socket.io updates). No retries:
  // a missed live update is harmless because pages also refetch.
  async subscribe(pattern, handler) {
    const s = { pattern, handler, broadcast: true };
    this.consumers.push(s);
    await this._attach(s);
  }

  async close() {
    this.closing = true;
    this.consumers = [];
    if (this.connection) await this.connection.close();
  }
}

module.exports = { RabbitClient };
