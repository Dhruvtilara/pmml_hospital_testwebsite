import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRoot = path.resolve(__dirname, '..', '..');

export const getUploadDir = () => {
  const configured = process.env.UPLOAD_PATH || './uploads/certs/';
  const resolved = path.isAbsolute(configured)
    ? configured
    : path.resolve(backendRoot, configured);
  if (!fs.existsSync(resolved)) {
    fs.mkdirSync(resolved, { recursive: true });
  }
  return resolved;
};

const ALLOWED_EXTS = new Set(['.jpg', '.jpeg', '.png', '.pdf']);
const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'application/pdf']);

export const createUploader = (prefix = 'file') => {
  const storage = multer.diskStorage({
    destination: (req, file, cb) => {
      cb(null, getUploadDir());
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      cb(null, `${prefix}_${crypto.randomBytes(8).toString('hex')}${ext}`);
    },
  });

  const fileFilter = (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_EXTS.has(ext) || (file.mimetype && !ALLOWED_MIMES.has(file.mimetype))) {
      const err = new Error('Only JPG, PNG, and PDF files are allowed');
      err.code = 'INVALID_FILE_TYPE';
      return cb(err);
    }
    cb(null, true);
  };

  return multer({
    storage,
    fileFilter,
    limits: { fileSize: 5 * 1024 * 1024 },
  });
};

export const certUpload = createUploader('cert');
export const docUpload = createUploader('doc');
