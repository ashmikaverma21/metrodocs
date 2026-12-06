const express = require('express');
const { z } = require('zod');
const { asyncHandler, HttpError, requireRole, mongoose, models, EVENTS, QUEUES, DEAD_QUEUE } = require('@metrodocs/shared');
const { documentListItem } = require('../serializers');

const { Document, Outbox } = models;

// Where a failed document restarts, by the step that gave up.
const RESTART = {
  [QUEUES.OCR.name]: { status: 'received', event: EVENTS.DOC_RECEIVED },
  [QUEUES.AI.name]: { status: 'ocr_done', event: EVENTS.DOC_TEXT_READY },
};

module.exports = function adminRoutes({ rabbit, logger }) {
  const router = express.Router();
  router.use(requireRole('admin'));

  // GET /admin/system: queue depths and failed documents (admin's System health page)
  router.get('/system', asyncHandler(async (req, res) => {
    const names = [];
    for (const q of Object.values(QUEUES)) names.push(q.name, `${q.name}.retry`);
    names.push(DEAD_QUEUE);
    const queues = [];
    for (const name of names) {
      try {
        const info = await rabbit.channel.checkQueue(name);
        queues.push({ name, messages: info.messageCount, consumers: info.consumerCount });
      } catch {
        queues.push({ name, messages: null, consumers: null }); // queue missing (should not happen)
      }
    }
    const failed = await Document.find({ status: 'failed' }).sort({ updatedAt: -1 }).limit(50).lean();
    res.json({
      queues,
      failedDocuments: failed.map((d) => ({ ...documentListItem(d), failedQueue: d.failedQueue || null, failureReason: d.failureReason || null })),
    });
  }));

  // Restarts one failed document from the step that failed (status reset + outbox event together).
  async function restart(doc) {
    let plan = RESTART[doc.failedQueue] || RESTART[QUEUES.OCR.name];
    if (plan.status === 'ocr_done' && !doc.extractedText) plan = RESTART[QUEUES.OCR.name]; // no text yet: start over
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        await Document.updateOne(
          { _id: doc._id, status: 'failed' },
          {
            $set: { status: plan.status }, $unset: { failureReason: 1, failedQueue: 1 },
            $push: { timeline: { step: 'retry', status: 'done', at: new Date(), note: `restarted at ${plan.status} by admin` } },
          },
          { session }
        );
        await Outbox.create([{ eventType: plan.event, payload: { documentId: doc._id.toString(), retry: true } }], { session });
      });
    } finally {
      await session.endSession();
    }
    return plan.status;
  }

  // POST /admin/documents/:id/retry: restart a failed document from the step that failed
  router.post('/documents/:id/retry', asyncHandler(async (req, res) => {
    z.string().regex(/^[a-f0-9]{24}$/i).parse(req.params.id);
    const doc = await Document.findById(req.params.id).select('+extractedText');
    if (!doc) throw new HttpError(404, 'Document not found');
    if (doc.status !== 'failed') throw new HttpError(409, 'Only failed documents can be retried');
    const restartAt = await restart(doc);
    logger.info({ documentId: req.params.id, restartAt }, 'Document retry requested');
    res.status(202).json({ ok: true, restartAt });
  }));

  // POST /admin/documents/retry-failed: restart every failed document (e.g. after an AI quota reset)
  router.post('/documents/retry-failed', asyncHandler(async (req, res) => {
    const docs = await Document.find({ status: 'failed' }).select('+extractedText').limit(200);
    for (const doc of docs) await restart(doc);
    logger.info({ count: docs.length, by: req.user.id }, 'Retry of all failed documents requested');
    res.status(202).json({ restarted: docs.length });
  }));

  // POST /admin/dead/purge: clear the raw copies kept in the dead-letter queue
  router.post('/dead/purge', asyncHandler(async (req, res) => {
    const { messageCount } = await rabbit.channel.purgeQueue(DEAD_QUEUE);
    logger.warn({ purged: messageCount, by: req.user.id }, 'Dead-letter queue purged');
    res.json({ purged: messageCount });
  }));

  return router;
};
