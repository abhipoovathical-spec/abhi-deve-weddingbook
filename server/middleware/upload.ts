import multer from 'multer';
import path from 'node:path';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { env } from '../config/env.js';

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5MB per image

function createStorage(subfolder: 'gifts' | 'weddings' | 'screenshots') {
  const targetDir = path.join(env.uploadsDir, subfolder);
  fs.mkdirSync(targetDir, { recursive: true });

  return multer.diskStorage({
    destination: (_req, _file, cb) => {
      cb(null, targetDir);
    },
    filename: (_req, file, cb) => {
      const ext =
        file.mimetype === 'image/png'
          ? '.png'
          : file.mimetype === 'image/webp'
          ? '.webp'
          : '.jpg';
      cb(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`);
    },
  });
}

function fileFilter(
  _req: Express.Request,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback
) {
  if (!ALLOWED_MIME.has(file.mimetype)) {
    cb(new Error('Only JPG, PNG, and WebP images are permitted.'));
    return;
  }
  cb(null, true);
}

export const uploadGiftPhotos = multer({
  storage: createStorage('gifts'),
  fileFilter,
  limits: {
    fileSize: MAX_IMAGE_BYTES,
    files: 5,
  },
});

export const uploadWeddingPhotos = multer({
  storage: createStorage('weddings'),
  fileFilter,
  limits: {
    fileSize: MAX_IMAGE_BYTES,
    files: 2,
  },
});

export const uploadScreenshot = multer({
  storage: createStorage('screenshots'),
  fileFilter,
  limits: {
    fileSize: MAX_IMAGE_BYTES,
    files: 1,
  },
});
