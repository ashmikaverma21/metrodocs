// The one way a file becomes a document, used by web upload and email import alike:
// hash -> duplicate check -> store in S3 -> Document + outbox event in one transaction.
const crypto = require('crypto');
const { mongoose } = require('./db');
const { EVENTS } = require('./events');
const models = require('./models');

const ALLOWED_TYPES = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg' };
const MAX_BYTES = 20 * 1024 * 1024;

// Returns { document, duplicate }. A duplicate is not an error here: the caller decides.
async function ingestFile({ storage, buffer, originalName, mimeType, title, source, sourceRef, uploadedBy }) {
  if (!ALLOWED_TYPES[mimeType]) throw Object.assign(new Error('Only PDF, PNG or JPEG files are allowed'), { status: 415 });
  if (buffer.length > MAX_BYTES) throw Object.assign(new Error('File is larger than 20 MB'), { status: 413 });

  const fileHash = crypto.createHash('sha256').update(buffer).digest('hex');
  const existing = await models.Document.findOne({ fileHash }).lean();
  if (existing) return { document: existing, duplicate: true };

  const s3Key = `docs/${fileHash}.${ALLOWED_TYPES[mimeType]}`;
  await storage.upload(s3Key, buffer, mimeType);

  let document;
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      [document] = await models.Document.create([{
        title, originalName, mimeType, sizeBytes: buffer.length, s3Key, fileHash,
        source, sourceRef, uploadedBy: uploadedBy || undefined, status: 'received',
        timeline: [{ step: 'received', status: 'done', at: new Date(), note: source === 'email' ? 'imported from email' : undefined }],
      }], { session });
      await models.Outbox.create([{ eventType: EVENTS.DOC_RECEIVED, payload: { documentId: document._id.toString() } }], { session });
    });
  } catch (err) {
    if (err.code === 11000) { // same file arrived twice at the same moment
      const again = await models.Document.findOne({ fileHash }).lean();
      return { document: again, duplicate: true };
    }
    throw err;
  } finally {
    await session.endSession();
  }
  return { document, duplicate: false };
}

module.exports = { ingestFile, ALLOWED_TYPES, MAX_BYTES };
