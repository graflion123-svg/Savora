import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Router } from 'express';
import multer from 'multer';
import { authenticate } from '../../middleware/auth';
import { AppError } from '../../middleware/errorHandler';

export const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const ALLOWED_VIDEO_TYPES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-m4v',
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || (ALLOWED_VIDEO_TYPES.has(file.mimetype) ? '.mp4' : '.jpg');
    const safeExt = ext.replace(/[^a-z0-9.]/g, '');
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 100 * 1024 * 1024, // 100MB max for video reels
    files: 10,
  },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_IMAGE_TYPES.has(file.mimetype) || ALLOWED_VIDEO_TYPES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new AppError(400, 'UNSUPPORTED_MEDIA_TYPE', `Unsupported file type: ${file.mimetype}`));
    }
  },
});

const router = Router();

router.post(
  '/upload',
  authenticate,
  upload.array('files', 10),
  (req, res, next) => {
    try {
      const files = (req.files as Express.Multer.File[] | undefined) ?? [];
      if (files.length === 0) {
        throw new AppError(400, 'NO_FILES', 'Please select at least one image or video file');
      }

      const uploaded = files.map((file) => ({
        url: `/uploads/${file.filename}`,
        originalName: file.originalname,
        mimeType: file.mimetype,
        size: file.size,
        kind: ALLOWED_VIDEO_TYPES.has(file.mimetype) ? ('VIDEO' as const) : ('IMAGE' as const),
      }));

      res.status(201).json({ success: true, data: uploaded });
    } catch (err) {
      next(err);
    }
  },
);

export default router;
