// AI step: text -> type, departments, priority, bilingual summary, deadlines.
// One model call does all of it; the result is validated before anything is saved,
// and a bad answer is sent back to the model once with the validation error.
const { models, mongoose, EVENTS, ai: aiLib, todayInIndia } = require('@metrodocs/shared');

const { Document, Department, Deadline } = models;
const MAX_CHARS = 100000; // keeps very long documents within a sensible token budget

function zodMessage(err) {
  return err.issues.slice(0, 5).map((i) => `${i.path.join('.') || 'root'}: ${i.message}`).join('; ');
}

function createAiHandler({ ai, rabbit, logger, reviewThreshold = 0.7 }) {
  async function emit(doc) {
    const event = doc.status === 'processed' ? EVENTS.DOC_PROCESSED : EVENTS.DOC_NEEDS_REVIEW;
    await rabbit.publish(event, {
      documentId: doc._id.toString(),
      status: doc.status,
      priority: doc.priority,
      departments: (doc.departments || []).map(String),
    }, { messageId: `${doc._id}:${event}` });
  }

  return async function handleAi({ documentId }) {
    const doc = await Document.findById(documentId).select('+extractedText');
    if (!doc) return logger.warn({ documentId }, 'Document no longer exists, skipping');

    // Already analysed (duplicate delivery or an earlier publish failed): just re-send the event.
    if (doc.status === 'processed' || doc.status === 'needs_review') return emit(doc);
    if (doc.status !== 'ocr_done') return logger.info({ documentId, status: doc.status }, 'Not ready for AI, skipping');

    const started = Date.now();
    const departments = await Department.find().select('name code keywords').lean();
    const text = doc.extractedText.slice(0, MAX_CHARS);
    const today = todayInIndia();

    let analysis = null;
    let previousError;
    for (let attempt = 1; attempt <= 2 && !analysis; attempt++) {
      const raw = await ai.analyzeDocument({ text, departments, today, previousError });
      try {
        analysis = aiLib.buildAnalysis(raw, departments, doc.extractedText, { reviewThreshold });
      } catch (err) {
        if (err.name !== 'ZodError') throw err;
        previousError = zodMessage(err);
        logger.warn({ documentId, attempt, previousError }, 'AI output failed validation');
      }
    }
    if (!analysis) throw new Error(`AI returned invalid output twice: ${previousError}`); // retryable

    const status = analysis.needsReview ? 'needs_review' : 'processed';
    const note = analysis.needsReview
      ? `needs review (confidence ${analysis.confidence}${analysis.reviewReasons.length ? `: ${analysis.reviewReasons.join(', ')}` : ''})`
      : `confidence ${analysis.confidence}, ${analysis.deadlines.length} deadline(s)`;

    // Document update and its deadlines are saved together, or not at all.
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        await Document.updateOne(
          { _id: doc._id, status: 'ocr_done' },
          {
            $set: {
              docType: analysis.docType, departments: analysis.departments, priority: analysis.priority,
              summary: analysis.summary, tags: analysis.tags, confidence: analysis.confidence,
              reviewReasons: analysis.reviewReasons, status, processedAt: new Date(),
            },
            $push: { timeline: { step: 'ai', status: 'done', at: new Date(), note } },
          },
          { session }
        );
        await Deadline.deleteMany({ document: doc._id }, { session }); // safe re-run
        if (analysis.deadlines.length) {
          await Deadline.insertMany(analysis.deadlines.map((d) => ({ ...d, document: doc._id })), { session });
        }
      });
    } finally {
      await session.endSession();
    }

    logger.info({ documentId, status, docType: analysis.docType, confidence: analysis.confidence,
      deadlines: analysis.deadlines.length, ms: Date.now() - started }, 'Document analysed');

    await emit({ _id: doc._id, status, priority: analysis.priority, departments: analysis.departments });
  };
}

module.exports = { createAiHandler };
