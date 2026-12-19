import { Router, RequestHandler } from 'express';
import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { z } from 'zod';
import { db, generateId } from '../db/database.js';
import { isSupabaseConfigured } from '../config/env.js';
import { supabaseAdmin } from '../services/supabase.js';
import { uploadScreenshot } from '../middleware/upload.js';
import { saveUploadedImage } from '../services/storage.js';
import { verifyUpiScreenshotWithGemini } from '../services/upiOcr.js';
import {
  hydratePaymentRecord,
  hydrateWeddingRow,
  invalidateWeddingHydration,
  syncUpdate,
  syncUpsert,
} from '../services/supabaseSync.js';
import {
  validatePhoneAuthenticity,
  validatePlaceAuthenticity,
} from '../utils/validators.js';

const router = Router();

type WeddingPaymentRow = {
  id: string;
  wedding_code: string;
  groom_name: string;
  bride_name: string;
  owner_user_id: string;
  status: string;
  cover_photo_url: string | null;
  upi_id: string | null;
  upi_payee_name: string | null;
  upi_note: string | null;
};

async function findActiveWeddingBySlug(slug: string): Promise<WeddingPaymentRow | undefined> {
  let wedding = db
    .prepare(
      'SELECT id, wedding_code, groom_name, bride_name, owner_user_id, status, cover_photo_url, upi_id, upi_payee_name, upi_note FROM weddings WHERE slug = ?'
    )
    .get(slug) as WeddingPaymentRow | undefined;

  if (!wedding) {
    await hydrateWeddingRow({ slug });
    wedding = db
      .prepare(
        'SELECT id, wedding_code, groom_name, bride_name, owner_user_id, status, cover_photo_url, upi_id, upi_payee_name, upi_note FROM weddings WHERE slug = ?'
      )
      .get(slug) as WeddingPaymentRow | undefined;
  }
  return wedding;
}

function buildDirectUpiUri(wedding: WeddingPaymentRow, amountVal: number, trRef?: string): string {
  const payee = (wedding.upi_payee_name || `${wedding.groom_name} & ${wedding.bride_name}`).trim();
  const note = (wedding.upi_note || 'WeddingGift').trim();
  const params = new URLSearchParams({
    pa: wedding.upi_id!,
    pn: payee,
    am: amountVal.toFixed(2),
    cu: 'INR',
    tn: note,
  });
  if (trRef) {
    params.set('tr', trRef);
  }
  return `upi://pay?${params.toString()}`;
}

router.post('/direct-upi/initiate', async (req, res) => {
  const schema = z.object({
    slug: z.string().trim().min(1),
    fullName: z.string().trim().min(2, 'Full Name is required').max(120),
    message: z.string().trim().max(500).optional().default(''),
    address: z.string().trim().max(250).optional().default(''),
    mobile: z.string().trim().max(20).optional().default(''),
    preferredLanguage: z.enum(['en', 'ml', 'hi']).optional().default('en'),
    amount: z.number().min(1, 'Minimum contribution is ₹1').max(500000),
    idempotencyKey: z.string().trim().min(8).max(120),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid UPI payment request' });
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

  const wedding = await findActiveWeddingBySlug(data.slug);
  if (!wedding || wedding.status !== 'active') {
    res.status(404).json({ error: 'Wedding not found or inactive.' });
    return;
  }

  if (!wedding.upi_id && !wedding.cover_photo_url) {
    res.status(400).json({
      error: 'The couple has not configured a personal UPI ID or QR code yet. Please check Wedding Settings.',
    });
    return;
  }

  // Prevent duplicate pending records using idempotencyKey
  let existing = db
    .prepare('SELECT id, transaction_ref, amount, status, upi_id FROM payments WHERE idempotency_key = ?')
    .get(data.idempotencyKey) as
    | { id: string; transaction_ref: string | null; amount: number; status: string; upi_id: string | null }
    | undefined;

  if (!existing && isSupabaseConfigured && supabaseAdmin) {
    const { data: sbPay } = await supabaseAdmin
      .from('payments')
      .select('id, transaction_ref, amount, status, upi_id')
      .eq('idempotency_key', data.idempotencyKey)
      .maybeSingle();
    if (sbPay) {
      existing = {
        id: String(sbPay.id),
        transaction_ref: (sbPay.transaction_ref as string | null) || null,
        amount: Number(sbPay.amount),
        status: String(sbPay.status),
        upi_id: (sbPay.upi_id as string | null) || null,
      };
    }
  }

  if (existing) {
    if (existing.status === 'verified') {
      res.status(409).json({ error: 'This contribution has already been verified and recorded.' });
      return;
    }
    const upiUri = wedding.upi_id
      ? buildDirectUpiUri(wedding, Number(data.amount), existing.transaction_ref || undefined)
      : '';
    const qrDataUrl = wedding.upi_id
      ? await QRCode.toDataURL(upiUri, {
          width: 320,
          margin: 2,
          color: { dark: '#000000', light: '#FFFFFF' },
        })
      : wedding.cover_photo_url || '';
    res.json({
      paymentRecordId: existing.id,
      transactionRef: existing.transaction_ref,
      amount: Number(data.amount),
      upiId: wedding.upi_id || 'Uploaded Payment QR',
      payeeName: wedding.upi_payee_name || `${wedding.groom_name} & ${wedding.bride_name}`,
      upiUri,
      qrDataUrl,
      uploadedQrUrl: wedding.cover_photo_url || null,
      status: existing.status,
    });
    return;
  }

  const guestId = generateId('guest');
  const giftId = generateId('gift');
  const paymentRecordId = generateId('pay');
  const intentRef = `WB${Date.now().toString(36).toUpperCase()}${crypto
    .randomBytes(2)
    .toString('hex')
    .toUpperCase()}`;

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
    INSERT INTO gifts (id, wedding_id, guest_id, gift_type, gift_description, amount, status, is_demo)
    VALUES (?, ?, ?, 'monetary', ?, ?, 'pending', 0)
  `).run(giftId, wedding.id, guestId, data.message || null, data.amount);

  db.prepare(`
    INSERT INTO payments (
      id, wedding_id, guest_id, gift_id, amount, currency, idempotency_key,
      transaction_ref, upi_id, payment_method, provider_mode, status, is_demo
    ) VALUES (?, ?, ?, ?, ?, 'INR', ?, ?, ?, 'upi', 'direct_upi', 'pending', 0)
  `).run(
    paymentRecordId,
    wedding.id,
    guestId,
    giftId,
    data.amount,
    data.idempotencyKey,
    intentRef,
    wedding.upi_id
  );

  if (isSupabaseConfigured && supabaseAdmin) {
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
      gift_type: 'monetary',
      gift_description: data.message || null,
      amount: data.amount,
      status: 'pending',
      is_demo: false,
    });
    const paySync = await syncUpsert('payments', {
      id: paymentRecordId,
      wedding_id: wedding.id,
      guest_id: guestId,
      gift_id: giftId,
      amount: data.amount,
      currency: 'INR',
      idempotency_key: data.idempotencyKey,
      transaction_ref: intentRef,
      upi_id: wedding.upi_id,
      payment_method: 'upi',
      provider_mode: 'direct_upi',
      status: 'pending',
      is_demo: false,
    });
    if (!guestSync.ok || !giftSync.ok || !paySync.ok) {
      res.status(500).json({ error: 'Unable to save payment record to database. Please try again.' });
      return;
    }
    invalidateWeddingHydration(wedding.id);
  }

  const upiUri = wedding.upi_id ? buildDirectUpiUri(wedding, data.amount, intentRef) : '';
  const qrDataUrl = wedding.upi_id
    ? await QRCode.toDataURL(upiUri, {
        width: 320,
        margin: 2,
        color: { dark: '#000000', light: '#FFFFFF' },
      })
    : wedding.cover_photo_url || '';

  res.status(201).json({
    paymentRecordId,
    transactionRef: intentRef,
    amount: data.amount,
    upiId: wedding.upi_id || 'Uploaded Payment QR',
    payeeName: wedding.upi_payee_name || `${wedding.groom_name} & ${wedding.bride_name}`,
    upiUri,
    qrDataUrl,
    uploadedQrUrl: wedding.cover_photo_url || null,
    status: 'pending',
  });
});

async function isDuplicateVerifiedUtr(utrNumber: string, excludePaymentId?: string): Promise<boolean> {
  const localMatch = db
    .prepare(
      `SELECT id FROM payments
       WHERE LOWER(transaction_ref) = LOWER(?) AND status = 'verified' AND (? IS NULL OR id <> ?)`
    )
    .get(utrNumber, excludePaymentId || null, excludePaymentId || null) as { id: string } | undefined;

  if (localMatch) return true;

  if (isSupabaseConfigured && supabaseAdmin) {
    let q = supabaseAdmin
      .from('payments')
      .select('id')
      .ilike('transaction_ref', utrNumber)
      .eq('status', 'verified');
    if (excludePaymentId) {
      q = q.neq('id', excludePaymentId);
    }
    const { data } = await q.maybeSingle();
    if (data?.id) return true;
  }

  return false;
}

const verifyPaymentHandler: RequestHandler = async (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'Please upload your UPI payment confirmation screenshot.' });
    return;
  }

  const schema = z.object({
    slug: z.string().trim().min(1, 'Wedding identifier is required'),
    coupleUpiId: z.string().trim().max(120).optional().default(''),
    fullName: z.string().trim().min(2, 'Full Name is required').max(120),
    message: z.string().trim().max(500).optional().default(''),
    address: z.string().trim().max(250).optional().default(''),
    mobile: z.string().trim().max(20).optional().default(''),
    preferredLanguage: z.enum(['en', 'ml', 'hi']).optional().default('en'),
    typedAmount: z.string().optional().default(''),
    paymentRecordId: z.string().trim().optional().default(''),
    idempotencyKey: z.string().trim().max(120).optional().default(''),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid verification payload' });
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

  const wedding = await findActiveWeddingBySlug(data.slug);
  if (!wedding || wedding.status !== 'active') {
    res.status(404).json({ error: 'Wedding not found or inactive.' });
    return;
  }

  const expectedUpi = (
    wedding.upi_id ||
    data.coupleUpiId ||
    (wedding.cover_photo_url ? 'Uploaded Payment QR' : '')
  ).trim();
  const expectedPayee = (
    wedding.upi_payee_name || `${wedding.groom_name} & ${wedding.bride_name}`
  ).trim();

  if (!expectedUpi) {
    res.status(400).json({
      error: 'The couple has not configured a personal UPI ID yet.',
    });
    return;
  }

  let ocr;
  try {
    const currentIstDateTime = new Date().toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
    ocr = await verifyUpiScreenshotWithGemini({
      imageBuffer: req.file.buffer,
      mimeType: req.file.mimetype,
      expectedUpiId: expectedUpi,
      expectedPayeeName: expectedPayee,
      currentIstDateTime,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invalid: AI receipt verification failed.';
    const statusCode = msg.includes('GEMINI_API_KEY') ? 503 : 400;
    res.status(statusCode).json({ error: msg, invalid: true });
    return;
  }

  if (ocr.isSuspiciousOrFake) {
    res.status(400).json({
      invalid: true,
      error: `Invalid: Fake, demo, or tampered payment screenshot detected${
        ocr.rejectionReason ? ` (${ocr.rejectionReason})` : ''
      }. Please upload a genuine payment confirmation screenshot.`,
    });
    return;
  }

  if (!ocr.isSuccess) {
    res.status(400).json({
      invalid: true,
      error: `Invalid: Screenshot does not show a completed UPI payment${
        ocr.rejectionReason ? ` (${ocr.rejectionReason})` : ''
      }. Pending, failed, or non-payment images cannot be verified.`,
    });
    return;
  }

  if (!ocr.actualAmount || ocr.actualAmount <= 0 || !Number.isFinite(ocr.actualAmount)) {
    res.status(400).json({
      invalid: true,
      error: 'Invalid: Could not extract a valid paid amount from the uploaded screenshot.',
    });
    return;
  }

  // Validate payment date and time printed on the receipt against current IST time
  if (!ocr.paymentDateTimeIso) {
    res.status(400).json({
      invalid: true,
      error:
        'Invalid: Payment date and time are not clearly visible on this screenshot. Please upload the full confirmation screenshot.',
    });
    return;
  }

  const normalizedIso = /[Zz]|[+-]\d{2}:?\d{2}$/.test(ocr.paymentDateTimeIso)
    ? ocr.paymentDateTimeIso
    : `${ocr.paymentDateTimeIso}+05:30`;
  const receiptTimeMs = Date.parse(normalizedIso);
  if (!Number.isFinite(receiptTimeMs)) {
    res.status(400).json({
      invalid: true,
      error: `Invalid: Unreadable payment date/time (${ocr.paymentDateTimeRaw || ocr.paymentDateTimeIso}).`,
    });
    return;
  }

  const nowMs = Date.now();
  const istDayFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const receiptIstDay = istDayFormatter.format(new Date(receiptTimeMs));
  const todayIstDay = istDayFormatter.format(new Date(nowMs));
  const ageMinutes = (nowMs - receiptTimeMs) / (60 * 1000);

  if (receiptIstDay !== todayIstDay || ageMinutes > 60 || ageMinutes < -10) {
    res.status(400).json({
      invalid: true,
      error: `Invalid: Screenshot payment date/time (${
        ocr.paymentDateTimeRaw || ocr.paymentDateTimeIso
      }) does not match current payment time. Only screenshots from today within 60 minutes of payment are accepted.`,
    });
    return;
  }

  const cleanUtr = ocr.utrNumber.replace(/\s+/g, '').trim();
  const isKnownDummyUtr =
    /^(.)\1{7,}$/.test(cleanUtr) ||
    ['123456789012', '012345678901', '987654321098', '112233445566'].includes(cleanUtr);
  if (!cleanUtr || !/^[A-Za-z0-9]{10,40}$/.test(cleanUtr) || isKnownDummyUtr) {
    res.status(400).json({
      invalid: true,
      error: 'Invalid: Could not extract a valid UPI Ref / 12-digit UTR number from the screenshot.',
    });
    return;
  }

  // If couple configured a UPI ID and receipt explicitly shows a conflicting @upi or 10-digit mobile, reject it
  if (wedding.upi_id && ocr.receiverUpiOrName) {
    const cleanExpectedUpi = wedding.upi_id.trim().toLowerCase();
    const expectedDigitsMatch = cleanExpectedUpi.match(/(\d{10})/);
    const expectedPhone = expectedDigitsMatch ? expectedDigitsMatch[1] : '';

    const normalizedReceiver = ocr.receiverUpiOrName.replace(/[\s-]/g, '').toLowerCase();
    const receiptUpiHandles = normalizedReceiver.match(/[a-z0-9._-]+@[a-z]{2,}/g) || [];
    const receiptPhones = normalizedReceiver.match(/(?:\+?91)?(\d{10})/g)?.map((p) => p.slice(-10)) || [];

    if (
      receiptUpiHandles.length > 0 &&
      !receiptUpiHandles.some((h) => h === cleanExpectedUpi)
    ) {
      res.status(400).json({
        invalid: true,
        error: `Invalid: Receiver UPI (${receiptUpiHandles[0]}) does not match the couple's UPI ID (${wedding.upi_id}).`,
      });
      return;
    }
    if (
      expectedPhone &&
      receiptPhones.length > 0 &&
      !receiptPhones.some((p) => p === expectedPhone)
    ) {
      res.status(400).json({
        invalid: true,
        error: `Invalid: Receiver mobile on screenshot does not match the couple's UPI (${wedding.upi_id}).`,
      });
      return;
    }
  }

  // Hydrate existing pending record if provided
  let existingPayment:
    | { id: string; wedding_id: string; guest_id: string; gift_id: string; status: string }
    | undefined;
  if (data.paymentRecordId) {
    existingPayment = db
      .prepare('SELECT id, wedding_id, guest_id, gift_id, status FROM payments WHERE id = ?')
      .get(data.paymentRecordId) as typeof existingPayment;
    if (!existingPayment) {
      await hydratePaymentRecord({ paymentId: data.paymentRecordId });
      existingPayment = db
        .prepare('SELECT id, wedding_id, guest_id, gift_id, status FROM payments WHERE id = ?')
        .get(data.paymentRecordId) as typeof existingPayment;
    }
    if (existingPayment && existingPayment.wedding_id !== wedding.id) {
      existingPayment = undefined;
    }
  }

  // Block duplicate UTR numbers across the database
  if (await isDuplicateVerifiedUtr(cleanUtr, existingPayment?.id)) {
    res.status(409).json({
      error: `Duplicate UTR detected (${cleanUtr}). This payment receipt has already been verified and recorded.`,
    });
    return;
  }

  const screenshotUrl = await saveUploadedImage(req.file, `${wedding.id}/screenshots`);
  const verifiedAt = new Date().toISOString();
  const actualAmount = ocr.actualAmount;
  const rawPayloadObj = {
    ocr,
    typedAmount: data.typedAmount ? Number(data.typedAmount) || null : null,
    expectedUpi,
  };

  let paymentId: string;
  let giftId: string;
  let guestId: string;

  if (existingPayment) {
    paymentId = existingPayment.id;
    giftId = existingPayment.gift_id;
    guestId = existingPayment.guest_id;

    db.prepare(
      `UPDATE guests
       SET full_name = ?, address = ?, mobile = ?, preferred_language = ?
       WHERE id = ?`
    ).run(data.fullName, data.address || null, data.mobile || null, data.preferredLanguage, guestId);

    db.prepare(
      `UPDATE gifts
       SET amount = ?, gift_description = COALESCE(?, gift_description), status = 'verified'
       WHERE id = ?`
    ).run(actualAmount, data.message || null, giftId);

    db.prepare(
      `UPDATE payments
       SET amount = ?, transaction_ref = ?, upi_id = ?, provider_mode = 'ai_ocr_upi',
           supporting_screenshot_url = ?, status = 'verified', verified_at = ?, raw_payload = ?
       WHERE id = ?`
    ).run(
      actualAmount,
      cleanUtr,
      expectedUpi,
      screenshotUrl,
      verifiedAt,
      JSON.stringify(rawPayloadObj),
      paymentId
    );
  } else {
    guestId = generateId('guest');
    giftId = generateId('gift');
    paymentId = generateId('pay');
    const idemKey = data.idempotencyKey || `ocr_${cleanUtr}_${crypto.randomBytes(4).toString('hex')}`;

    db.prepare(
      `INSERT INTO guests (id, wedding_id, full_name, address, mobile, preferred_language, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, 0)`
    ).run(guestId, wedding.id, data.fullName, data.address || null, data.mobile || null, data.preferredLanguage);

    db.prepare(
      `INSERT INTO gifts (id, wedding_id, guest_id, gift_type, gift_description, amount, status, is_demo)
       VALUES (?, ?, ?, 'monetary', ?, ?, 'verified', 0)`
    ).run(giftId, wedding.id, guestId, data.message || null, actualAmount);

    db.prepare(
      `INSERT INTO payments (
         id, wedding_id, guest_id, gift_id, amount, currency, idempotency_key,
         transaction_ref, upi_id, payment_method, provider_mode, supporting_screenshot_url,
         status, verified_at, raw_payload, is_demo
       ) VALUES (?, ?, ?, ?, ?, 'INR', ?, ?, ?, 'upi', 'ai_ocr_upi', ?, 'verified', ?, ?, 0)`
    ).run(
      paymentId,
      wedding.id,
      guestId,
      giftId,
      actualAmount,
      idemKey,
      cleanUtr,
      expectedUpi,
      screenshotUrl,
      verifiedAt,
      JSON.stringify(rawPayloadObj)
    );
  }

  const notifId = generateId('notif');
  const notifTitle = 'UPI Blessing Verified (AI OCR)';
  const notifMsg = `${data.fullName} contributed ₹${actualAmount.toLocaleString('en-IN')} directly to ${expectedUpi} (UTR: ${cleanUtr}).`;
  db.prepare(
    `INSERT INTO notifications (id, wedding_id, user_id, title, message, type)
     VALUES (?, ?, ?, ?, ?, 'payment')`
  ).run(notifId, wedding.id, wedding.owner_user_id, notifTitle, notifMsg);

  if (isSupabaseConfigured && supabaseAdmin) {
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
      gift_type: 'monetary',
      gift_description: data.message || null,
      amount: actualAmount,
      status: 'verified',
      is_demo: false,
    });

    const paymentPayload = {
      id: paymentId,
      wedding_id: wedding.id,
      guest_id: guestId,
      gift_id: giftId,
      amount: actualAmount,
      currency: 'INR',
      idempotency_key:
        data.idempotencyKey || `ocr_${cleanUtr}_${paymentId.slice(0, 8)}`,
      transaction_ref: cleanUtr,
      upi_id: expectedUpi,
      payment_method: 'upi',
      provider_mode: 'ai_ocr_upi',
      supporting_screenshot_url: screenshotUrl,
      status: 'verified',
      verified_at: verifiedAt,
      raw_payload: { ...rawPayloadObj, ocrEngine: 'ai_ocr_upi' },
      is_demo: false,
    };

    let paySync = await syncUpsert('payments', paymentPayload);
    if (!paySync.ok && paySync.error?.includes('payments_provider_mode_check')) {
      paySync = await syncUpsert('payments', {
        ...paymentPayload,
        provider_mode: 'direct_upi',
      });
    }

    if (!guestSync.ok || !giftSync.ok || !paySync.ok) {
      res.status(500).json({
        error: 'Payment was verified, but saving to cloud database failed. Please try submitting again.',
      });
      return;
    }

    await syncUpsert('notifications', {
      id: notifId,
      wedding_id: wedding.id,
      user_id: wedding.owner_user_id,
      title: notifTitle,
      message: notifMsg,
      type: 'payment',
      is_read: false,
    });
    invalidateWeddingHydration(wedding.id);
  }

  res.json({
    verified: true,
    status: 'VERIFIED',
    actualAmount,
    utrNumber: cleanUtr,
    receiverUpiOrName: ocr.receiverUpiOrName,
    paymentId,
    screenshotUrl,
    message: `₹${actualAmount.toLocaleString('en-IN')} verified via AI OCR (UTR: ${cleanUtr}) and saved to the Wedding Book!`,
  });
};

export const verifyPaymentMiddlewares: RequestHandler[] = [
  uploadScreenshot.single('screenshot'),
  verifyPaymentHandler,
];

router.post('/verify-payment', ...verifyPaymentMiddlewares);

router.post('/direct-upi/mark-unverified', async (req, res) => {
  const schema = z.object({
    paymentRecordId: z.string().trim().min(5),
    utrRef: z.string().trim().max(64).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid payment reference.' });
    return;
  }

  let payment = db
    .prepare('SELECT id, gift_id, wedding_id, status, transaction_ref FROM payments WHERE id = ?')
    .get(parsed.data.paymentRecordId) as
    | { id: string; gift_id: string; wedding_id: string; status: string; transaction_ref: string | null }
    | undefined;

  if (!payment) {
    await hydratePaymentRecord({ paymentId: parsed.data.paymentRecordId });
    payment = db
      .prepare('SELECT id, gift_id, wedding_id, status, transaction_ref FROM payments WHERE id = ?')
      .get(parsed.data.paymentRecordId) as
      | { id: string; gift_id: string; wedding_id: string; status: string; transaction_ref: string | null }
      | undefined;
  }

  if (!payment) {
    res.status(404).json({ error: 'Payment record not found.' });
    return;
  }

  if (payment.status === 'verified') {
    res.json({ status: 'verified', transactionRef: payment.transaction_ref });
    return;
  }

  const finalRef = parsed.data.utrRef.trim() || payment.transaction_ref || '';
  db.prepare("UPDATE payments SET status = 'unverified', transaction_ref = ? WHERE id = ?").run(
    finalRef,
    payment.id
  );
  db.prepare("UPDATE gifts SET status = 'unverified' WHERE id = ?").run(payment.gift_id);

  await Promise.all([
    syncUpdate('payments', { status: 'unverified', transaction_ref: finalRef }, { id: payment.id }),
    syncUpdate('gifts', { status: 'unverified' }, { id: payment.gift_id }),
  ]);
  invalidateWeddingHydration(payment.wedding_id);

  res.json({
    status: 'unverified',
    transactionRef: finalRef,
    message:
      'Recorded as UNVERIFIED. The couple will confirm receipt from their bank/UPI statement.',
  });
});

export default router;
