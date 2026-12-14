import { Router } from 'express';
import { z } from 'zod';
import { db, generateId } from '../db/database.js';
import { isRazorpayConfigured } from '../config/env.js';
import { uploadGiftPhotos } from '../middleware/upload.js';
import { saveUploadedImage } from '../services/storage.js';
import {
  validateEmailAuthenticity,
  validatePhoneAuthenticity,
  validatePlaceAuthenticity,
} from '../utils/validators.js';

const router = Router();

router.get('/weddings/:slug', (req, res) => {
  const wedding = db
    .prepare(
      `SELECT id, wedding_code, slug, bride_name, groom_name, wedding_date, venue, city,
              welcome_message, cover_photo_url, couple_photo_url, upi_id, upi_payee_name, upi_note,
              status, is_demo
       FROM weddings WHERE slug = ?`
    )
    .get(String(req.params.slug)) as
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
    db.prepare('UPDATE qr_codes SET scan_count = scan_count + 1 WHERE wedding_id = ? AND qr_token = ?').run(
      wedding.id,
      qrToken
    );
  }

  res.json({
    wedding,
    paymentConfig: {
      razorpayConfigured: isRazorpayConfigured,
      mode: isRazorpayConfigured ? 'razorpay_live' : 'test_simulation',
      suggestedAmounts: [501, 1001, 2001, 5001],
    },
  });
});

router.post(
  '/weddings/:slug/physical-gift',
  uploadGiftPhotos.array('photos', 5),
  async (req, res) => {
    const slug = String(req.params.slug);
    const wedding = db
      .prepare('SELECT id, groom_name, bride_name, owner_user_id, status FROM weddings WHERE slug = ?')
      .get(slug) as
      | { id: string; groom_name: string; bride_name: string; owner_user_id: string; status: string }
      | undefined;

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
    const uploadedUrls: string[] = [];
    const insertPhoto = db.prepare(`
      INSERT INTO gift_photos (id, wedding_id, gift_id, guest_id, file_url, file_name, mime_type, file_size_bytes, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
    `);

    for (const file of files) {
      const fileUrl = await saveUploadedImage(file, 'gifts');
      uploadedUrls.push(fileUrl);
      insertPhoto.run(
        generateId('photo'),
        wedding.id,
        giftId,
        guestId,
        fileUrl,
        file.originalname,
        file.mimetype,
        file.size
      );
    }

    db.prepare(`
      INSERT INTO notifications (id, wedding_id, user_id, title, message, type)
      VALUES (?, ?, ?, ?, ?, 'gift')
    `).run(
      generateId('notif'),
      wedding.id,
      wedding.owner_user_id,
      'New Physical Gift Registered',
      `${data.fullName} registered "${data.giftName}"${uploadedUrls.length ? ` with ${uploadedUrls.length} photo(s)` : ''}.`
    );

    res.status(201).json({
      message: 'Thank you for being part of our special day. Your gift has been recorded successfully!',
      guestId,
      giftId,
      photoCount: uploadedUrls.length,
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
    const w = db
      .prepare('SELECT id FROM weddings WHERE wedding_code = ?')
      .get(parsed.data.weddingCode) as { id: string } | undefined;
    weddingId = w?.id ?? null;
  }

  const id = generateId('issue');
  db.prepare(`
    INSERT INTO reported_issues (id, wedding_id, reporter_email, subject, description, status)
    VALUES (?, ?, ?, ?, ?, 'open')
  `).run(id, weddingId, parsed.data.reporterEmail, parsed.data.subject, parsed.data.description);

  res.status(201).json({ id, message: 'Issue reported. Our support team will review it shortly.' });
});

export default router;
