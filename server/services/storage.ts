import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { env, isSupabaseConfigured } from '../config/env.js';
import { supabaseAdmin } from './supabase.js';

export const STORAGE_BUCKET = 'wedding-assets';
let bucketEnsured = false;

export async function ensurePublicBucket(): Promise<boolean> {
  if (!isSupabaseConfigured || !supabaseAdmin) return false;
  if (bucketEnsured) return true;

  try {
    const { data: buckets, error: listError } = await supabaseAdmin.storage.listBuckets();
    if (!listError && buckets?.some((b) => b.name === STORAGE_BUCKET)) {
      bucketEnsured = true;
      return true;
    }

    const { error: createError } = await supabaseAdmin.storage.createBucket(STORAGE_BUCKET, {
      public: true,
      fileSizeLimit: 8 * 1024 * 1024,
      allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    });
    if (!createError || createError.message.toLowerCase().includes('already exists')) {
      bucketEnsured = true;
      return true;
    }
    console.warn('Supabase bucket creation warning:', createError.message);
    return false;
  } catch (err) {
    console.warn('Supabase storage bucket check failed:', err);
    return false;
  }
}

function getExtension(mimetype: string): string {
  if (mimetype === 'image/png') return '.png';
  if (mimetype === 'image/webp') return '.webp';
  return '.jpg';
}

export async function saveUploadedImage(
  file: Express.Multer.File,
  folderOrWeddingId: string
): Promise<string> {
  const cleanFolder =
    folderOrWeddingId
      .replace(/[^a-zA-Z0-9_/-]/g, '')
      .replace(/^\/+|\/+$/g, '') || 'uploads';

  const safeBaseName =
    path
      .basename(file.originalname || 'image', path.extname(file.originalname || ''))
      .replace(/[^a-zA-Z0-9_-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) || 'image';

  const filename = `${Date.now()}-${crypto.randomBytes(3).toString('hex')}-${safeBaseName}${getExtension(
    file.mimetype
  )}`;
  const storagePath = `${cleanFolder}/${filename}`;

  if (isSupabaseConfigured && supabaseAdmin && (await ensurePublicBucket())) {
    const { error: uploadError } = await supabaseAdmin.storage
      .from(STORAGE_BUCKET)
      .upload(storagePath, file.buffer, {
        contentType: file.mimetype,
        upsert: true,
      });

    if (!uploadError) {
      const { data } = supabaseAdmin.storage.from(STORAGE_BUCKET).getPublicUrl(storagePath);
      if (data?.publicUrl) {
        return data.publicUrl;
      }
    } else {
      console.warn('Supabase storage upload failed, falling back:', uploadError.message);
    }
  }

  // On Vercel without Supabase Storage, return a self-contained data URI so images never 404 across serverless instances
  if (env.isVercel) {
    return `data:${file.mimetype || 'image/jpeg'};base64,${file.buffer.toString('base64')}`;
  }

  // Fallback to local disk storage (for offline local development)
  const targetDir = path.join(env.uploadsDir, cleanFolder);
  fs.mkdirSync(targetDir, { recursive: true });
  fs.writeFileSync(path.join(targetDir, filename), file.buffer);
  return `/uploads/${cleanFolder}/${filename}`;
}
