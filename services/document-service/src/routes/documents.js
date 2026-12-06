const express = require('express');
const crypto = require('crypto');
const path = require('path');
const { z } = require('zod');
const { asyncHandler, HttpError, requireRole, requireUser, mongoose, models, EVENTS } = require('@metrodocs/shared');
const { singleFile, ALLOWED } = require('../upload');
const { canView, documentScope } = require('../access');
const { documentListItem, documentDetail } = require('../serializers');

const { Document, Outbox, Deadline, Department } = models;
const objectId = z.string().regex(/^[a-f0-9]{24}$/i, 'Must be a valid id');

const listQuery = z.object({
  status: z.enum(['received', 'ocr_done', 'processed', 'needs_review', 'failed']).optional(),
  department: objectId.optional(),
  docType: z.string().optional(),
  priority: z.enum(['low', 'medium', 'high', 'critical']).optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

const reviewBody = z.object({
  departments: z.array(objectId).min(1, 'Pick at least one department').max(5),
  docType: z.string().optional(),
  priority: z.enum(['low', 'medium', 'high', 'critical']).optional(),
});

// Deadline counts for a page of documents, in one query.
async function deadlineCounts(ids) {
  const rows = await Deadline.aggregate([{ $match: { document: { $in: ids } } }, { $group: { _id: '$document', n: { $sum: 1 } } }]);
  return new Map(rows.map((r) => [r._id.toString(), r.n]));
}

module.exports = function documentRoutes({ storage, logger }) {
  const router = express.Router();

  // ---------- upload (Phase 3) ----------
  // validate -> hash + duplicate check -> S3 -> Document + Outbox in ONE transaction -> 202
  router.post('/', requireRole('clerk', 'manager', 'admin'), singleFile, asyncHandler(async (req, res) => {
    if (!req.file) throw new HttpError(400, 'Attach a file in the "file" field');
    const title = z.string().trim().min(1).max(200).optional().parse(req.body.title) || path.parse(req.file.originalname).name;

    const fileHash = crypto.createHash('sha256').update(req.file.buffer).digest('hex');
    const existing = await Document.findOne({ fileHash }).select('_id title status').lean();
    if (existing) {
      return res.status(409).json({ error: 'This file was already uploaded', document: { id: existing._id, title: existing.title, status: existing.status } });
    }

    const s3Key = `docs/${fileHash}.${ALLOWED[req.file.mimetype]}`;
    await storage.upload(s3Key, req.file.buffer, req.file.mimetype);

    let doc;
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        [doc] = await Document.create([{
          title, originalName: req.file.originalname, mimeType: req.file.mimetype, sizeBytes: req.file.size,
          s3Key, fileHash, source: 'upload', uploadedBy: req.user.id, status: 'received',
          timeline: [{ step: 'received', status: 'done', at: new Date() }],
        }], { session });
        await Outbox.create([{ eventType: EVENTS.DOC_RECEIVED, payload: { documentId: doc._id.toString() } }], { session });
      });
    } catch (err) {
      if (err.code === 11000) throw new HttpError(409, 'This file was already uploaded');
      throw err;
    } finally {
      await session.endSession();
    }

    logger.info({ documentId: doc._id.toString(), sizeBytes: req.file.size }, 'Document received');
    res.status(202).json({ document: documentListItem(doc) });
  }));

  // ---------- list: inbox for managers, pipeline for clerks ----------
  // GET /documents?status=&department=&docType=&priority=&from=&to=&page=&limit=
  router.get('/', requireUser, asyncHandler(async (req, res) => {
    const q = listQuery.parse(req.query);
    const filter = { ...documentScope(req.user) };
    if (q.status && !filter.status) filter.status = q.status;
    if (q.department && !filter.departments) filter.departments = q.department;
    if (q.docType) filter.docType = q.docType;
    if (q.priority) filter.priority = q.priority;
    if (q.from || q.to) {
      filter.createdAt = {};
      if (q.from) filter.createdAt.$gte = new Date(`${q.from}T00:00:00Z`);
      if (q.to) filter.createdAt.$lte = new Date(`${q.to}T23:59:59Z`);
    }

    const [docs, total] = await Promise.all([
      Document.find(filter).sort({ createdAt: -1 }).skip((q.page - 1) * q.limit).limit(q.limit)
        .populate('departments', 'name code').lean(),
      Document.countDocuments(filter),
    ]);
    const counts = await deadlineCounts(docs.map((d) => d._id));
    res.json({
      documents: docs.map((d) => documentListItem(d, counts.get(d._id.toString()) || 0)),
      page: q.page, limit: q.limit, total, pages: Math.ceil(total / q.limit),
    });
  }));

  // ---------- search ----------
  // GET /documents/search?q=brake
  router.get('/search', requireUser, asyncHandler(async (req, res) => {
    const term = z.string().trim().min(2, 'Type at least 2 characters').max(100).parse(req.query.q);
    const filter = { ...documentScope(req.user), $text: { $search: term } };
    const docs = await Document.find(filter, { score: { $meta: 'textScore' } })
      .sort({ score: { $meta: 'textScore' } }).limit(30).populate('departments', 'name code').lean();
    const counts = await deadlineCounts(docs.map((d) => d._id));
    res.json({ query: term, documents: docs.map((d) => documentListItem(d, counts.get(d._id.toString()) || 0)) });
  }));

  // ---------- review queue ----------
  router.get('/review', requireRole('clerk', 'admin'), asyncHandler(async (req, res) => {
    const docs = await Document.find({ status: 'needs_review' }).sort({ createdAt: 1 })
      .populate('departments', 'name code').lean();
    res.json({
      documents: docs.map((d) => ({ ...documentListItem(d), reviewReasons: d.reviewReasons || [] })),
    });
  }));

  // POST /documents/:id/review  { departments: [ids], docType?, priority? }
  // A human confirms or corrects the AI; the document then flows on like any processed one.
  router.post('/:id/review', requireRole('clerk', 'admin'), asyncHandler(async (req, res) => {
    objectId.parse(req.params.id);
    const body = reviewBody.parse(req.body);
    const found = await Department.countDocuments({ _id: { $in: body.departments } });
    if (found !== new Set(body.departments).size) throw new HttpError(400, 'One or more departments do not exist');

    const session = await mongoose.startSession();
    let doc;
    try {
      await session.withTransaction(async () => {
        doc = await Document.findOneAndUpdate(
          { _id: req.params.id, status: 'needs_review' },
          {
            $set: {
              departments: body.departments, status: 'processed', reviewedBy: req.user.id, reviewedAt: new Date(),
              ...(body.docType ? { docType: body.docType } : {}), ...(body.priority ? { priority: body.priority } : {}),
            },
            $push: { timeline: { step: 'review', status: 'done', at: new Date(), note: `confirmed by ${req.user.name || 'clerk'}` } },
          },
          { new: true, session }
        );
        if (!doc) throw new HttpError(409, 'This document is not waiting for review');
        // Deadlines pointing at a department that was removed move to the first chosen one.
        await Deadline.updateMany(
          { document: doc._id, department: { $nin: body.departments } },
          { $set: { department: body.departments[0] } },
          { session }
        );
        await Outbox.create([{
          eventType: EVENTS.DOC_PROCESSED,
          payload: { documentId: doc._id.toString(), status: 'processed', priority: doc.priority, departments: body.departments, reviewed: true },
        }], { session });
      });
    } finally {
      await session.endSession();
    }
    logger.info({ documentId: req.params.id, by: req.user.id }, 'Document reviewed');
    res.json({ document: documentListItem(doc) });
  }));

  // ---------- detail ----------
  router.get('/:id', requireUser, asyncHandler(async (req, res) => {
    objectId.parse(req.params.id);
    const doc = await Document.findById(req.params.id).populate('departments', 'name code').lean();
    if (!doc) throw new HttpError(404, 'Document not found');
    if (!canView(req.user, doc)) throw new HttpError(403, 'This document belongs to another department');
    if (req.user.role === 'manager' && doc.status !== 'processed') throw new HttpError(403, 'This document is still being processed');

    const deadlines = await Deadline.find({ document: doc._id }).sort({ dueDate: 1 })
      .populate('department', 'name code').populate('assignedTo', 'name').lean();
    const fileUrl = await storage.signedUrl(doc.s3Key, 300);
    res.json({ document: documentDetail(doc, deadlines, fileUrl) });
  }));

  return router;
};
