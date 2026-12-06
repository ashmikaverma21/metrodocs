// Events the document service listens to.
const { models, QUEUES, EVENTS } = require('@metrodocs/shared');
const { documentListItem } = require('./serializers');
const { emitTo } = require('./realtime');

const { Document } = models;
const PIPELINE_QUEUES = [QUEUES.OCR.name, QUEUES.AI.name];

async function startConsumers({ rabbit, logger }) {
  // A worker gave up. OCR/AI failures stop the document; a notifier failure does not
  // (the document itself is fine), so it is only noted on the timeline.
  await rabbit.consume(QUEUES.DOC_FAILED.name, async ({ documentId, queue, error, attempts }) => {
    const entry = { step: queue.replace('q.', ''), status: 'failed', at: new Date(), note: `${attempts} attempts: ${error}` };
    if (PIPELINE_QUEUES.includes(queue)) {
      await Document.updateOne(
        { _id: documentId },
        { $set: { status: 'failed', failureReason: `${queue}: ${error}`, failedQueue: queue }, $push: { timeline: entry } }
      );
      logger.warn({ documentId, queue, error }, 'Document marked failed');
    } else {
      await Document.updateOne({ _id: documentId }, { $push: { timeline: entry } });
      logger.warn({ documentId, queue, error }, 'Side step failed, document unaffected');
    }
  });

  // Live updates: every doc.* event pushes the document's new state to open dashboards.
  // Managers' rooms only hear about documents that are processed for their department.
  await rabbit.subscribe('doc.*', async ({ documentId }) => {
    if (!documentId) return;
    const doc = await Document.findById(documentId).populate('departments', 'name code').lean();
    if (!doc) return;
    const item = documentListItem(doc);
    const rooms = [`doc:${documentId}`, 'staff'];
    if (doc.status === 'processed') rooms.push(...item.departments.map((d) => `dept:${d.id}`));
    emitTo(rooms, 'document:updated', item);
  });

  // The notifier created a notification: ring that user's bell on every open tab.
  await rabbit.subscribe(EVENTS.NOTIFICATION_CREATED, async ({ userId, notification }) => {
    if (userId && notification) emitTo([`user:${userId}`], 'notification:new', notification);
  });
}

module.exports = { startConsumers };
