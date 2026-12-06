// File upload rules: kept in memory (max 20 MB) because we hash the bytes and send
// them to S3 straight away; nothing is written to the server's disk.
const multer = require('multer');
const { HttpError } = require('@metrodocs/shared');

const ALLOWED = {
  'application/pdf': 'pdf',
  'image/png': 'png',
  'image/jpeg': 'jpg',
};
const MAX_BYTES = 20 * 1024 * 1024;

const multerUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 1 },
  fileFilter: (req, file, cb) => {
    if (ALLOWED[file.mimetype]) return cb(null, true);
    cb(new HttpError(415, 'Only PDF, PNG or JPEG files are allowed'));
  },
}).single('file');

// Wraps multer so its errors come back as clean JSON instead of a stack trace.
function singleFile(req, res, next) {
  multerUpload(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      return next(new HttpError(413, 'File is larger than 20 MB'));
    }
    if (err instanceof multer.MulterError) return next(new HttpError(400, err.message));
    next(err);
  });
}

module.exports = { singleFile, ALLOWED, MAX_BYTES };
