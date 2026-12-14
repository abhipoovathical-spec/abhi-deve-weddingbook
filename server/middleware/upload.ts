import multer from 'multer';

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5MB per image

const memoryStorage = multer.memoryStorage();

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
  storage: memoryStorage,
  fileFilter,
  limits: {
    fileSize: MAX_IMAGE_BYTES,
    files: 5,
  },
});

export const uploadWeddingPhotos = multer({
  storage: memoryStorage,
  fileFilter,
  limits: {
    fileSize: MAX_IMAGE_BYTES,
    files: 2,
  },
});

export const uploadScreenshot = multer({
  storage: memoryStorage,
  fileFilter,
  limits: {
    fileSize: MAX_IMAGE_BYTES,
    files: 1,
  },
});
