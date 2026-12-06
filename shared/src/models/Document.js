// One uploaded document and everything the pipeline learns about it.
const { mongoose } = require('../db');

const STATUSES = ['received', 'ocr_done', 'processed', 'needs_review', 'failed'];
const DOC_TYPES = ['safety_circular', 'regulatory_notice', 'invoice', 'job_card', 'drawing',
  'policy', 'minutes', 'tender', 'correspondence', 'other'];

// Each pipeline step appends here; the clerk's Pipeline page draws it as progress.
const TimelineSchema = new mongoose.Schema(
  { step: String, status: { type: String, enum: ['done', 'failed', 'retrying'] }, at: Date, note: String },
  { _id: false }
);

const DocumentSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    originalName: { type: String, required: true },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true },
    s3Key: { type: String, required: true },
    fileHash: { type: String, required: true, unique: true }, // SHA-256 of the bytes: duplicate check
    source: { type: String, enum: ['upload', 'email'], required: true },
    sourceRef: String, // e.g. email message id for imported documents
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },

    status: { type: String, enum: STATUSES, default: 'received', index: true },
    timeline: [TimelineSchema],
    failureReason: String,
    failedQueue: String, // which step gave up (q.ocr / q.ai), so an admin retry restarts there

    // OCR worker
    extractedText: { type: String, select: false }, // large: only loaded when asked for
    textMethod: { type: String, enum: ['pdf-text', 'vision'] },
    language: { type: String, enum: ['en', 'ml', 'mixed'] },
    pageCount: Number,

    // AI worker
    docType: { type: String, enum: DOC_TYPES },
    departments: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Department' }],
    priority: { type: String, enum: ['low', 'medium', 'high', 'critical'] },
    confidence: Number, // 0 to 1; below the threshold goes to human review
    reviewReasons: [String], // why the AI result needs a human (unknown department, unverified quote...)
    summary: { en: [String], ml: [String] },
    tags: [String],
    processedAt: Date,

    // Human review
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: Date,
  },
  { timestamps: true }
);

DocumentSchema.index({ departments: 1, createdAt: -1 }); // department inbox
// Search index. MongoDB treats a field called "language" as the text-search language,
// and rejects values it does not know ("ml"). language_override points it at a field we
// never set, so every document is indexed as English (summary.en is always English).
DocumentSchema.index(
  { title: 'text', tags: 'text', 'summary.en': 'text' },
  { name: 'document_search', default_language: 'english', language_override: 'searchLanguage' }
);

module.exports = mongoose.models.Document || mongoose.model('Document', DocumentSchema);
module.exports.STATUSES = STATUSES;
module.exports.DOC_TYPES = DOC_TYPES;
