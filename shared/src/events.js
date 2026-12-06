// Single source of truth for event names and queues, so no service ever mistypes one.
const EXCHANGE = 'metrodocs.events';

const EVENTS = Object.freeze({
  DOC_RECEIVED: 'doc.received',         // document saved, ready for OCR
  DOC_TEXT_READY: 'doc.text_ready',     // OCR done, ready for AI
  DOC_PROCESSED: 'doc.processed',       // AI done, notify managers
  DOC_NEEDS_REVIEW: 'doc.needs_review', // AI not confident, send to clerk
  DOC_FAILED: 'doc.failed',             // a worker gave up after all attempts
  NOTIFICATION_CREATED: 'notification.created', // pushes the bell icon live
});

// Every work queue gets a sibling "<name>.retry" queue. Failed messages wait there
// for RETRY_DELAY_MS, then RabbitMQ dead-letters them back into the work queue.
// After MAX_ATTEMPTS they go to DEAD_QUEUE for an admin to inspect and retry.
const QUEUES = Object.freeze({
  OCR: { name: 'q.ocr', bind: EVENTS.DOC_RECEIVED },
  AI: { name: 'q.ai', bind: EVENTS.DOC_TEXT_READY },
  NOTIFIER: { name: 'q.notifier', bind: [EVENTS.DOC_PROCESSED, EVENTS.DOC_NEEDS_REVIEW, EVENTS.DOC_FAILED] },
  DOC_FAILED: { name: 'q.document.failed', bind: EVENTS.DOC_FAILED },
});

const DEAD_QUEUE = 'q.dead';
const RETRY_DELAY_MS = 15000;
const MAX_ATTEMPTS = 3;

module.exports = { EXCHANGE, EVENTS, QUEUES, DEAD_QUEUE, RETRY_DELAY_MS, MAX_ATTEMPTS };
