import { Router } from 'express';
import { z } from 'zod';
import { db, generateId } from '../db/database.js';
import { isGeminiConfigured } from '../config/env.js';
import { uploadGiftPhotos } from '../middleware/upload.js';
import { saveUploadedImage } from '../services/storage.js';
import {
  hydrateWeddingDetails,
  hydrateWeddingRow,
  invalidateWeddingHydration,
  syncUpdate,
  syncUpsert,
} from '../services/supabaseSync.js';
import {
  validateEmailAuthenticity,
  validatePhoneAuthenticity,
  validatePlaceAuthenticity,
} from '../utils/validators.js';

const router = Router();

router.get('/weddings/:slug', async (req, res) => {
  const slug = String(req.params.slug);
  await hydrateWeddingRow({ slug });
  const wedding = db
    .prepare(
      `SELECT id, wedding_code, slug, bride_name, groom_name, wedding_date, venue, city,
              welcome_message, cover_photo_url, couple_photo_url, upi_id, upi_payee_name, upi_note,
              status, is_demo
       FROM weddings WHERE slug = ?`
    )
    .get(slug) as
    | {
        id: string;
        wedding_code: string;
        slug: string;
        bride_name: string;
        groom_name: string;
        wedding_date: string;
        venue: string;
        city: string;
        welcome_message: string;
        cover_photo_url: string | null;
        couple_photo_url: string | null;
        upi_id: string | null;
        upi_payee_name: string | null;
        upi_note: string | null;
        status: string;
        is_demo: number;
      }
    | undefined;

  if (!wedding || wedding.status !== 'active') {
    res.status(404).json({ error: 'Wedding page not found or inactive.' });
    return;
  }

  // Increment scan count if qr token passed
  const qrToken = typeof req.query.qr === 'string' ? req.query.qr : null;
  if (qrToken) {
    await hydrateWeddingDetails(wedding.id);
    db.prepare('UPDATE qr_codes SET scan_count = scan_count + 1 WHERE wedding_id = ? AND qr_token = ?').run(
      wedding.id,
      qrToken
    );
    const updatedQr = db
      .prepare('SELECT id, scan_count FROM qr_codes WHERE wedding_id = ? AND qr_token = ?')
      .get(wedding.id, qrToken) as { id: string; scan_count: number } | undefined;
    if (updatedQr) {
      void syncUpdate('qr_codes', { scan_count: updatedQr.scan_count }, { id: updatedQr.id });
    }
  }

  res.json({
    wedding,
    paymentConfig: {
      aiOcrConfigured: isGeminiConfigured,
      mode: 'direct_upi_ai',
      suggestedAmounts: [501, 1001, 2001, 5001],
    },
  });
});

router.post(
  '/weddings/:slug/physical-gift',
  uploadGiftPhotos.array('photos', 5),
  async (req, res) => {
    const slug = String(req.params.slug);
    let wedding = db
      .prepare('SELECT id, groom_name, bride_name, owner_user_id, status FROM weddings WHERE slug = ?')
      .get(slug) as
      | { id: string; groom_name: string; bride_name: string; owner_user_id: string; status: string }
      | undefined;

    if (!wedding) {
      await hydrateWeddingRow({ slug });
      wedding = db
        .prepare('SELECT id, groom_name, bride_name, owner_user_id, status FROM weddings WHERE slug = ?')
        .get(slug) as
        | { id: string; groom_name: string; bride_name: string; owner_user_id: string; status: string }
        | undefined;
    }

    if (!wedding || wedding.status !== 'active') {
      res.status(404).json({ error: 'Wedding not found or inactive.' });
      return;
    }

    const schema = z.object({
      fullName: z.string().trim().min(2, 'Full Name is required').max(120),
      address: z.string().trim().max(250).optional().default(''),
      mobile: z.string().trim().max(20).optional().default(''),
      preferredLanguage: z.enum(['en', 'ml', 'hi']).optional().default('en'),
      giftName: z.string().trim().min(2, 'Gift name is required').max(150),
      giftDescription: z.string().trim().max(600).optional().default(''),
      estimatedValue: z.string().optional(),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid gift submission' });
      return;
    }

    const data = parsed.data;
    const addrCheck = validatePlaceAuthenticity(data.address, 'Address / Place', false);
    if (!addrCheck.ok) {
      res.status(400).json({ error: addrCheck.error });
      return;
    }
    const phoneCheck = validatePhoneAuthenticity(data.mobile, false);
    if (!phoneCheck.ok) {
      res.status(400).json({ error: phoneCheck.error });
      return;
    }
    const estNum =
      data.estimatedValue && !Number.isNaN(Number(data.estimatedValue)) && Number(data.estimatedValue) > 0
        ? Number(data.estimatedValue)
        : null;

    const guestId = generateId('guest');
    const giftId = generateId('gift');

    db.prepare(`
      INSERT INTO guests (id, wedding_id, full_name, address, mobile, preferred_language, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, 0)
    `).run(
      guestId,
      wedding.id,
      data.fullName,
      data.address || null,
      data.mobile || null,
      data.preferredLanguage
    );

    db.prepare(`
      INSERT INTO gifts (id, wedding_id, guest_id, gift_type, gift_name, gift_description, estimated_value, status, is_demo)
      VALUES (?, ?, ?, 'physical', ?, ?, ?, 'recorded', 0)
    `).run(giftId, wedding.id, guestId, data.giftName, data.giftDescription || null, estNum);

    const files = (req.files as Express.Multer.File[]) || [];
    const uploadedPhotos: Array<{
      id: string;
      fileUrl: string;
      fileName: string;
      mimeType: string;
      fileSize: number;
    }> = [];
    const insertPhoto = db.prepare(`
      INSERT INTO gift_photos (id, wedding_id, gift_id, guest_id, file_url, file_name, mime_type, file_size_bytes, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
    `);

    for (const file of files) {
      const fileUrl = await saveUploadedImage(file, `${wedding.id}/gifts`);
      const photoId = generateId('photo');
      uploadedPhotos.push({
        id: photoId,
        fileUrl,
        fileName: file.originalname,
        mimeType: file.mimetype,
        fileSize: file.size,
      });
      insertPhoto.run(
        photoId,
        wedding.id,
        giftId,
        guestId,
        fileUrl,
        file.originalname,
        file.mimetype,
        file.size
      );
    }

    const notifId = generateId('notif');
    const notifTitle = 'New Physical Gift Registered';
    const notifMsg = `${data.fullName} registered "${data.giftName}"${uploadedPhotos.length ? ` with ${uploadedPhotos.length} photo(s)` : ''}.`;
    db.prepare(`
      INSERT INTO notifications (id, wedding_id, user_id, title, message, type)
      VALUES (?, ?, ?, ?, ?, 'gift')
    `).run(notifId, wedding.id, wedding.owner_user_id, notifTitle, notifMsg);

    const guestSync = await syncUpsert('guests', {
      id: guestId,
      wedding_id: wedding.id,
      full_name: data.fullName,
      address: data.address || null,
      mobile: data.mobile || null,
      preferred_language: data.preferredLanguage,
      is_demo: false,
    });
    const giftSync = await syncUpsert('gifts', {
      id: giftId,
      wedding_id: wedding.id,
      guest_id: guestId,
      gift_type: 'physical',
      gift_name: data.giftName,
      gift_description: data.giftDescription || null,
      estimated_value: estNum,
      status: 'recorded',
      is_demo: false,
    });
    let photoSync = { ok: true } as { ok: boolean; error?: string };
    if (uploadedPhotos.length > 0) {
      photoSync = await syncUpsert(
        'gift_photos',
        uploadedPhotos.map((ph) => ({
          id: ph.id,
          wedding_id: wedding.id,
          gift_id: giftId,
          guest_id: guestId,
          file_url: ph.fileUrl,
          file_name: ph.fileName,
          mime_type: ph.mimeType,
          file_size_bytes: ph.fileSize,
          is_demo: false,
        }))
      );
    }
    if (!guestSync.ok || !giftSync.ok || !photoSync.ok) {
      res.status(500).json({ error: 'Unable to save gift record to database. Please try again.' });
      return;
    }
    await syncUpsert('notifications', {
      id: notifId,
      wedding_id: wedding.id,
      user_id: wedding.owner_user_id,
      title: notifTitle,
      message: notifMsg,
      type: 'gift',
      is_read: false,
    });
    invalidateWeddingHydration(wedding.id);

    res.status(201).json({
      message: 'Thank you for being part of our special day. Your gift has been recorded successfully!',
      guestId,
      giftId,
      photoCount: uploadedPhotos.length,
    });
  }
);

router.post('/verify-contact', async (req, res) => {
  const { email, mobile, place, placeLabel } = (req.body || {}) as {
    email?: string;
    mobile?: string;
    place?: string;
    placeLabel?: string;
  };

  if (typeof email === 'string' && email.trim()) {
    const emailRes = await validateEmailAuthenticity(email);
    if (!emailRes.ok) {
      res.status(400).json({ field: 'email', ok: false, error: emailRes.error });
      return;
    }
  }

  if (typeof mobile === 'string' && mobile.trim()) {
    const phoneRes = validatePhoneAuthenticity(mobile, false);
    if (!phoneRes.ok) {
      res.status(400).json({ field: 'mobile', ok: false, error: phoneRes.error });
      return;
    }
  }

  if (typeof place === 'string' && place.trim()) {
    const placeRes = validatePlaceAuthenticity(place, placeLabel || 'Place / Address', false);
    if (!placeRes.ok) {
      res.status(400).json({ field: 'place', ok: false, error: placeRes.error });
      return;
    }
  }

  res.json({ ok: true });
});

router.post('/issues', async (req, res) => {
  const schema = z.object({
    weddingCode: z.string().trim().max(40).optional(),
    reporterEmail: z.string().trim().email('Valid email required'),
    subject: z.string().trim().min(3).max(150),
    description: z.string().trim().min(10).max(1200),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid issue report' });
    return;
  }

  const emailCheck = await validateEmailAuthenticity(parsed.data.reporterEmail);
  if (!emailCheck.ok) {
    res.status(400).json({ error: emailCheck.error });
    return;
  }

  let weddingId: string | null = null;
  if (parsed.data.weddingCode) {
    let w = db
      .prepare('SELECT id FROM weddings WHERE wedding_code = ?')
      .get(parsed.data.weddingCode) as { id: string } | undefined;
    if (!w) {
      await hydrateWeddingRow({ weddingCode: parsed.data.weddingCode });
      w = db
        .prepare('SELECT id FROM weddings WHERE wedding_code = ?')
        .get(parsed.data.weddingCode) as { id: string } | undefined;
    }
    weddingId = w?.id ?? null;
  }

  const id = generateId('issue');
  db.prepare(`
    INSERT INTO reported_issues (id, wedding_id, reporter_email, subject, description, status)
    VALUES (?, ?, ?, ?, ?, 'open')
  `).run(id, weddingId, parsed.data.reporterEmail, parsed.data.subject, parsed.data.description);

  await syncUpsert('reported_issues', {
    id,
    wedding_id: weddingId,
    reporter_email: parsed.data.reporterEmail,
    subject: parsed.data.subject,
    description: parsed.data.description,
    status: 'open',
  });

  res.status(201).json({ id, message: 'Issue reported. Our support team will review it shortly.' });
});

export default router;
