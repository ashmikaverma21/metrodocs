// Retry, dead-letter and the loop guard, without a real broker.
const { RabbitClient, DEAD_QUEUE } = require('@metrodocs/shared');

function client() {
  const r = new RabbitClient('amqp://unused', { info() {}, warn() {}, error() {}, debug() {} });
  const sent = [];
  r.channel = {
    publish: (exchange, routingKey, content, opts, cb) => { sent.push({ exchange, routingKey, headers: opts.headers, body: content.toString() }); cb(null); },
    ack: jest.fn(),
    nack: jest.fn(),
  };
  return { r, sent };
}
const msg = (attempts, routingKey = 'doc.received') => ({
  content: Buffer.from('{"documentId":"d1"}'),
  fields: { routingKey },
  properties: { headers: attempts ? { 'x-attempts': attempts } : {}, messageId: 'm1' },
});

test('first failures go to the retry queue with an attempt count', async () => {
  const { r, sent } = client();
  await r._handleFailure('q.ocr', msg(0), { documentId: 'd1' }, new Error('timeout'));
  expect(sent[0].routingKey).toBe('q.ocr.retry');
  expect(sent[0].headers['x-attempts']).toBe(1);
  expect(r.channel.ack).toHaveBeenCalled();
});

test('the last attempt parks the message and reports doc.failed', async () => {
  const { r, sent } = client();
  await r._handleFailure('q.ocr', msg(2), { documentId: 'd1' }, new Error('timeout'));
  expect(sent.map((s) => s.routingKey)).toEqual([DEAD_QUEUE, 'doc.failed']);
  expect(JSON.parse(sent[1].body)).toMatchObject({ documentId: 'd1', queue: 'q.ocr', attempts: 3 });
});

test('non-retryable errors skip straight to the dead-letter queue', async () => {
  const { r, sent } = client();
  const err = Object.assign(new Error('corrupt file'), { retryable: false });
  await r._handleFailure('q.ai', msg(0), { documentId: 'd1' }, err);
  expect(sent[0].routingKey).toBe(DEAD_QUEUE);
});

test('a failing failure-report does not create another failure report (no loop)', async () => {
  const { r, sent } = client();
  await r._handleFailure('q.notifier', msg(2, 'doc.failed'), { documentId: 'd1' }, new Error('smtp'));
  expect(sent.map((s) => s.routingKey)).toEqual([DEAD_QUEUE]);
});

test('if parking itself fails the message is requeued, never lost', async () => {
  const { r } = client();
  r.channel.publish = (e, k, c, o, cb) => cb(new Error('broker down'));
  await r._handleFailure('q.ocr', msg(0), { documentId: 'd1' }, new Error('timeout'));
  expect(r.channel.nack).toHaveBeenCalledWith(expect.anything(), false, true);
});
