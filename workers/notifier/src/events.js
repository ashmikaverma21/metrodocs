// What happens on each pipeline event.
const { models, EVENTS } = require('@metrodocs/shared');

const { Document, User, Deadline } = models;
const PRIORITY_WORD = { critical: 'Critical', high: 'High priority', medium: 'New', low: 'New' };
const TYPE_WORD = (t) => (t ? t.replace(/_/g, ' ') : 'document');

function createEventHandler({ notifier, logger }) {
  return async function handle(payload, msg) {
    const event = msg.fields.routingKey;
    const doc = await Document.findById(payload.documentId).select('title docType priority departments summary status').lean();
    if (!doc) return logger.warn({ documentId: payload.documentId, event }, 'Document gone, nothing to notify');

    if (event === EVENTS.DOC_PROCESSED) {
      // Managers of every department the document was routed to. A department with no
      // manager (e.g. Records) falls back to its other members, then to admins, so a
      // routed document is never silently unannounced.
      let users = await User.find({ role: 'manager', department: { $in: doc.departments }, isActive: true }).select('name email').lean();
      if (!users.length) users = await User.find({ department: { $in: doc.departments }, isActive: true }).select('name email').lean();
      if (!users.length) users = await User.find({ role: 'admin', isActive: true }).select('name email').lean();
      const deadlines = await Deadline.find({ document: doc._id }).select('dueDate').sort({ dueDate: 1 }).lean();
      const due = deadlines.length ? ` First deadline: ${deadlines[0].dueDate.toISOString().slice(0, 10)}.` : '';
      await notifier.notifyUsers({
        users, type: 'new_document', document: doc._id, dedupeBase: `${doc._id}:processed`,
        title: `${PRIORITY_WORD[doc.priority] || 'New'} ${TYPE_WORD(doc.docType)}: ${doc.title}`,
        body: `A new document was routed to your department.${due}`,
        points: (doc.summary && doc.summary.en) || [],
      });
    } else if (event === EVENTS.DOC_NEEDS_REVIEW) {
      const users = await User.find({ role: 'clerk', isActive: true }).select('name email').lean();
      await notifier.notifyUsers({
        users, type: 'needs_review', document: doc._id, dedupeBase: `${doc._id}:needs_review`,
        title: `Needs review: ${doc.title}`,
        body: 'The AI was not confident about this document. Confirm its departments in the review queue.',
      });
    } else if (event === EVENTS.DOC_FAILED) {
      if (!['q.ocr', 'q.ai'].includes(payload.queue)) return; // side steps do not stop a document
      const users = await User.find({ role: 'admin', isActive: true }).select('name email').lean();
      await notifier.notifyUsers({
        users, type: 'document_failed', document: doc._id, dedupeBase: `${doc._id}:failed:${payload.queue}`,
        title: `Processing failed: ${doc.title}`,
        body: `Step ${payload.queue} gave up after ${payload.attempts} attempts (${payload.error}). Retry it from System health.`,
      });
    }
  };
}

module.exports = { createEventHandler };
