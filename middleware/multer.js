const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const ErrorResponse = require('../utils/ErrorResponse');

const uploadDir = path.resolve('data/uploads');
fs.mkdirSync(uploadDir, { recursive: true });
const realUploadDir = `${fs.realpathSync(uploadDir)}${path.sep}`;

const mimeExtensions = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/x-icon': '.ico',
  'image/vnd.microsoft.icon': '.ico',
  'image/webp': '.webp',
  'image/svg+xml': '.svg',
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) =>
    cb(null, `${crypto.randomUUID()}${mimeExtensions[file.mimetype] || ''}`),
});

const uploader = multer({
  storage,
  limits: { files: 1, fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(null, Boolean(mimeExtensions[file.mimetype])),
}).single('icon');

const resolveUploadPath = (filePath) => {
  const resolvedPath = fs.realpathSync(filePath);
  if (!resolvedPath.startsWith(realUploadDir)) {
    throw new ErrorResponse('Invalid upload path', 400);
  }
  return resolvedPath;
};

const hasValidSignature = (filePath) => {
  const buffer = Buffer.alloc(1024);
  const fd = fs.openSync(filePath, 'r');
  const bytesRead = fs.readSync(fd, buffer, 0, buffer.length, 0);
  fs.closeSync(fd);
  const bytes = buffer.subarray(0, bytesRead);

  return (
    bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) ||
    bytes.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex')) ||
    (bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP') ||
    bytes.subarray(0, 4).equals(Buffer.from('00000100', 'hex')) ||
    // SVG is text; uploads are served with a sandbox CSP and rendered via <img>, so scripts never run
    /^(\uFEFF)?\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*|<!DOCTYPE[^>]*>\s*)*<svg[\s>]/i.test(bytes.toString('utf8'))
  );
};

const middleware = (req, res, next) => {
  uploader(req, res, (error) => {
    if (error) return next(new ErrorResponse(error.message, 400));
    if (!req.file) return next();

    let uploadedPath;
    try {
      uploadedPath = resolveUploadPath(req.file.path);
    } catch {
      req.file = undefined;
      return next(new ErrorResponse('Invalid upload path', 400));
    }

    try {
      if (!hasValidSignature(uploadedPath)) {
        fs.unlinkSync(uploadedPath);
        req.file = undefined;
        return next(new ErrorResponse('Invalid image file', 400));
      }
    } catch {
      if (fs.existsSync(uploadedPath)) fs.unlinkSync(uploadedPath);
      req.file = undefined;
      return next(new ErrorResponse('Unable to validate image file', 400));
    }

    next();
  });
};

module.exports = middleware;
module.exports.hasValidSignature = hasValidSignature;
