import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { Router } from 'express';
import multer from 'multer';
import { env } from '../../config/env';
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

function useSupabaseStorage(): boolean {
  return Boolean(
    env.NODE_ENV !== 'test' &&
      env.SUPABASE_URL &&
      env.SUPABASE_SERVICE_ROLE_KEY,
  );
}

const TEMP_DIR = path.join(os.tmpdir(), 'savora-uploads');
fs.mkdirSync(TEMP_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, useSupabaseStorage() ? TEMP_DIR : UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext =
      path.extname(file.originalname).toLowerCase() ||
      (ALLOWED_VIDEO_TYPES.has(file.mimetype) ? '.mp4' : '.jpg');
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

async function uploadToSupabase(file: Express.Multer.File, kind: 'VIDEO' | 'IMAGE'): Promise<string> {
  const baseUrl = env.SUPABASE_URL!.replace(/\/$/, '');
  const key = env.SUPABASE_SERVICE_ROLE_KEY!;
  const bucket = env.SUPABASE_STORAGE_BUCKET || 'Savora';
  const folder = kind === 'VIDEO' ? 'videos' : 'images';
  const objectPath = `${folder}/${file.filename}`;
  const buffer = await fs.promises.readFile(file.path);

  const response = await fetch(
    `${baseUrl}/storage/v1/object/${encodeURIComponent(bucket)}/${objectPath}`,
    {
      method: 'POST',
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        'Content-Type': file.mimetype,
        'x-upsert': 'true',
      },
      body: buffer,
    },
  );

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new AppError(
      502,
      'STORAGE_UPLOAD_FAILED',
      `Supabase Storage upload failed (${response.status}): ${errText || response.statusText}`,
    );
  }

  return `${baseUrl}/storage/v1/object/public/${encodeURIComponent(bucket)}/${objectPath}`;
}

const router = Router();

router.post(
  '/upload',
  authenticate,
  upload.array('files', 10),
  async (req, res, next) => {
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    const usingCloud = useSupabaseStorage();
    try {
      if (files.length === 0) {
        throw new AppError(400, 'NO_FILES', 'Please select at least one image or video file');
      }

      const uploaded = await Promise.all(
        files.map(async (file) => {
          const kind = ALLOWED_VIDEO_TYPES.has(file.mimetype) ? ('VIDEO' as const) : ('IMAGE' as const);
          const url = usingCloud
            ? await uploadToSupabase(file, kind)
            : `/uploads/${file.filename}`;

          return {
            url,
            originalName: file.originalname,
            mimeType: file.mimetype,
            size: file.size,
            kind,
          };
        }),
      );

      res.status(201).json({ success: true, data: uploaded });
    } catch (err) {
      next(err);
    } finally {
      if (usingCloud) {
        await Promise.all(
          files.map((f) => fs.promises.unlink(f.path).catch(() => {})),
        );
      }
    }
  },
);

export default router;
