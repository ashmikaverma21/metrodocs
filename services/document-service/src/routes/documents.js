const express = require('express');
const crypto = require('crypto');
const path = require('path');
const { z } = require('zod');
const { asyncHandler, HttpError, requireRole, requireUser, mongoose, models, EVENTS } = require('@metrodocs/shared');
const { singleFile, ALLOWED } = require('../upload');
const { canView } = require('../access');

const { Document, Outbox } = models;
const objectId = z.string().regex(/^[a-f0-9]{24}$/i, 'Must be a valid id');
const titleSchema = z.string().trim().min(1).max(200).optional();

function toSummary(doc) {
  return {
    id: doc._id.toString(),
    title: doc.title,
    status: doc.status,
    source: doc.source,
    mimeType: doc.mimeType,
    sizeBytes: doc.sizeBytes,
    createdAt: doc.createdAt,
    timeline: doc.timeline,
    failureReason: doc.failureReason,
  };
}

module.exports = function documentRoutes({ storage, logger }) {
  const router = express.Router();

  // POST /documents  (multipart form: file, optional title)
  // 1 validate -> 2 hash + duplicate check -> 3 upload to S3
  // -> 4 save Document + Outbox event in ONE transaction -> 5 reply 202 straight away.
  router.post('/', requireRole('clerk', 'manager', 'admin'), singleFile, asyncHandler(async (req, res) => {
    if (!req.file) throw new HttpError(400, 'Attach a file in the "file" field');
    const title = titleSchema.parse(req.body.title) || path.parse(req.file.originalname).name;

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
          title,
          originalName: req.file.originalname,
          mimeType: req.file.mimetype,
          sizeBytes: req.file.size,
          s3Key,
          fileHash,
          source: 'upload',
          uploadedBy: req.user.id,
          status: 'received',
          timeline: [{ step: 'received', status: 'done', at: new Date() }],
        }], { session });

        await Outbox.create([{
          eventType: EVENTS.DOC_RECEIVED,
          payload: { documentId: doc._id.toString() },
        }], { session });
      });
    } catch (err) {
      // Two people uploaded the same file at the same moment: the unique index caught it.
      if (err.code === 11000) throw new HttpError(409, 'This file was already uploaded');
      throw err;
    } finally {
      await session.endSession();
    }

    logger.info({ documentId: doc._id.toString(), sizeBytes: req.file.size }, 'Document received');
    res.status(202).json({ document: toSummary(doc) });
  }));

  // GET /documents/:id  (full detail lands in Phase 5)
  router.get('/:id', requireUser, asyncHandler(async (req, res) => {
    objectId.parse(req.params.id);
    const doc = await Document.findById(req.params.id).populate('departments', 'name code');
    if (!doc) throw new HttpError(404, 'Document not found');
    if (!canView(req.user, doc)) throw new HttpError(403, 'This document belongs to another department');
    res.json({ document: { ...toSummary(doc), departments: doc.departments, docType: doc.docType,
      priority: doc.priority, summary: doc.summary, confidence: doc.confidence } });
  }));

  return router;
};
