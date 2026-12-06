// OCR step: document bytes -> plain text.
// Idempotent: a message delivered twice never redoes finished work, and if the
// text was saved but the next event was not sent, a retry just sends the event.
const { models, EVENTS, ai: aiLib } = require('@metrodocs/shared');
const { extractPdfText, meaningfulLength, hasTextLayer } = require('./pdfText');

const { Document } = models;

function createOcrHandler({ storage, ai, rabbit, logger }) {
  return async function handleOcr({ documentId }) {
    const doc = await Document.findById(documentId);
    if (!doc) return logger.warn({ documentId }, 'Document no longer exists, skipping');

    if (doc.status === 'received') {
      const started = Date.now();
      const buffer = await storage.download(doc.s3Key);

      let text = '';
      let method = null;
      let pageCount = doc.mimeType === 'application/pdf' ? undefined : 1;

      if (doc.mimeType === 'application/pdf') {
        try {
          ({ text, pageCount } = await extractPdfText(buffer));
          if (hasTextLayer(text, pageCount)) method = 'pdf-text';
        } catch (err) {
          logger.warn({ documentId, err: err.message }, 'PDF text layer unreadable, using vision');
        }
      }

      if (!method) {
        text = await ai.extractText({ buffer, mimeType: doc.mimeType });
        method = 'vision';
      }

      if (meaningfulLength(text) < 20) {
        const err = new Error('No readable text found in the document');
        err.retryable = false; // trying again will not create text
        throw err;
      }

      const language = aiLib.detectLanguage(text);
      const res = await Document.updateOne(
        { _id: doc._id, status: 'received' }, // guard: only move forward from "received"
        {
          $set: { extractedText: text, textMethod: method, language, pageCount, status: 'ocr_done' },
          $push: { timeline: { step: 'ocr', status: 'done', at: new Date(), note: `${method}, ${language}, ${text.length} chars` } },
        }
      );
      logger.info({ documentId, method, language, pageCount, chars: text.length, ms: Date.now() - started,
        updated: res.modifiedCount }, 'Text extracted');
    } else if (doc.status !== 'ocr_done') {
      return logger.info({ documentId, status: doc.status }, 'Already past OCR, skipping');
    }

    // Reached on first success and on any retry where only the publish had failed.
    await rabbit.publish(EVENTS.DOC_TEXT_READY, { documentId }, { messageId: `${documentId}:text_ready` });
  };
}

module.exports = { createOcrHandler };
