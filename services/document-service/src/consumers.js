// Events the document service listens to.
const { models, QUEUES } = require('@metrodocs/shared');

const { Document } = models;

async function startConsumers({ rabbit, logger }) {
  // A worker gave up on a document: mark it failed so the clerk and admin see it.
  await rabbit.consume(QUEUES.DOC_FAILED.name, async ({ documentId, queue, error, attempts }) => {
    await Document.updateOne(
      { _id: documentId },
      {
        $set: { status: 'failed', failureReason: `${queue}: ${error}` },
        $push: { timeline: { step: queue.replace('q.', ''), status: 'failed', at: new Date(), note: `${attempts} attempts: ${error}` } },
      }
    );
    logger.warn({ documentId, queue, error }, 'Document marked failed');
  });
}

module.exports = { startConsumers };
