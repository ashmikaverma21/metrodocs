// Single source of truth for event names, so no service ever mistypes one.
const EXCHANGE = 'metrodocs.events';

const EVENTS = Object.freeze({
  DOC_RECEIVED: 'doc.received',       // document saved, ready for OCR
  DOC_TEXT_READY: 'doc.text_ready',   // OCR done, ready for AI
  DOC_PROCESSED: 'doc.processed',     // AI done, notify managers
  DOC_NEEDS_REVIEW: 'doc.needs_review', // AI not confident, send to clerk
  DOC_FAILED: 'doc.failed',           // gave up after retries
});

module.exports = { EXCHANGE, EVENTS };
