import { Router, Request } from 'express';
import crypto from 'node:crypto';
import QRCode from 'qrcode';
import Razorpay from 'razorpay';
import { z } from 'zod';
import { db, generateId } from '../db/database.js';
import { env, isRazorpayConfigured, isSupabaseConfigured } from '../config/env.js';
import { supabaseAdmin } from '../services/supabase.js';
import { uploadScreenshot } from '../middleware/upload.js';
import { saveUploadedImage } from '../services/storage.js';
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

function getRazorpayClient(): Razorpay | null {
  if (!isRazorpayConfigured) return null;
  return new Razorpay({
    key_id: env.razorpayKeyId,
    key_secret: env.razorpayKeySecret,
  });
}

router.post('/direct-upi/initiate', async (req, res) => {
  const schema = z.object({
    slug: z.string().trim().min(1),
    fullName: z.string().trim().min(2, 'Full Name is required').max(120),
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

  type WeddingPaymentRow = {
    id: string;
    wedding_code: string;
    groom_name: string;
    bride_name: string;
    status: string;
    upi_id: string | null;
    upi_payee_name: string | null;
    upi_note: string | null;
  };

  let wedding = db
    .prepare(
      'SELECT id, wedding_code, groom_name, bride_name, status, upi_id, upi_payee_name, upi_note FROM weddings WHERE slug = ?'
    )
    .get(data.slug) as WeddingPaymentRow | undefined;

  if (!wedding) {
    await hydrateWeddingRow({ slug: data.slug });
    wedding = db
      .prepare(
        'SELECT id, wedding_code, groom_name, bride_name, status, upi_id, upi_payee_name, upi_note FROM weddings WHERE slug = ?'
      )
      .get(data.slug) as WeddingPaymentRow | undefined;
  }

  if (!wedding || wedding.status !== 'active') {
    res.status(404).json({ error: 'Wedding not found or inactive.' });
    return;
  }

  if (!wedding.upi_id) {
    res.status(400).json({
      error: 'The couple has not configured a personal UPI ID yet. Please check Wedding Settings.',
    });
    return;
  }

  const buildDirectUpiUri = (trRef: string, amountVal: number) => {
    const payee = (wedding!.upi_payee_name || `${wedding!.groom_name} & ${wedding!.bride_name}`).trim();
    const note = (wedding!.upi_note || `Wedding Gift - ${wedding!.wedding_code}`).trim();
    const params = new URLSearchParams({
      pa: wedding!.upi_id!,
      pn: payee,
      tr: trRef,
      tn: note,
      am: amountVal.toFixed(2),
      cu: 'INR',
    });
    // Strictly omit `mam` so exact amount is passed in `am`
    return `upi://pay?${params.toString()}`;
  };

  // Prevent duplicate payment records using idempotencyKey
  const existing = db
    .prepare('SELECT id, transaction_ref, amount, status, upi_id FROM payments WHERE idempotency_key = ?')
    .get(data.idempotencyKey) as
    | { id: string; transaction_ref: string; amount: number; status: string; upi_id: string | null }
    | undefined;

  if (existing) {
    if (existing.status === 'verified') {
      res.status(409).json({ error: 'This contribution has already been confirmed and recorded.' });
      return;
    }
    const upiUri = buildDirectUpiUri(existing.transaction_ref, Number(existing.amount));
    const qrDataUrl = await QRCode.toDataURL(upiUri, { width: 320, margin: 2 });
    res.json({
      paymentRecordId: existing.id,
      transactionRef: existing.transaction_ref,
      amount: Number(existing.amount),
      upiId: wedding.upi_id,
      payeeName: wedding.upi_payee_name || `${wedding.groom_name} & ${wedding.bride_name}`,
      upiUri,
      qrDataUrl,
      status: existing.status,
    });
    return;
  }

  const guestId = generateId('guest');
  const giftId = generateId('gift');
  const paymentRecordId = generateId('pay');
  const transactionRef = `WB${Date.now().toString(36).toUpperCase()}${crypto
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
    INSERT INTO gifts (id, wedding_id, guest_id, gift_type, amount, status, is_demo)
    VALUES (?, ?, ?, 'monetary', ?, 'pending', 0)
  `).run(giftId, wedding.id, guestId, data.amount);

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
    transactionRef,
    wedding.upi_id
  );

  if (isSupabaseConfigured && supabaseAdmin) {
    await Promise.all([
      syncUpsert('guests', {
        id: guestId,
        wedding_id: wedding.id,
        full_name: data.fullName,
        address: data.address || null,
        mobile: data.mobile || null,
        preferred_language: data.preferredLanguage,
        is_demo: false,
      }),
      syncUpsert('gifts', {
        id: giftId,
        wedding_id: wedding.id,
        guest_id: guestId,
        gift_type: 'monetary',
        amount: data.amount,
        status: 'pending',
        is_demo: false,
      }),
      syncUpsert('payments', {
        id: paymentRecordId,
        wedding_id: wedding.id,
        guest_id: guestId,
        gift_id: giftId,
        amount: data.amount,
        currency: 'INR',
        idempotency_key: data.idempotencyKey,
        transaction_ref: transactionRef,
        upi_id: wedding.upi_id,
        payment_method: 'upi',
        provider_mode: 'direct_upi',
        status: 'pending',
        is_demo: false,
      }),
    ]);
    invalidateWeddingHydration(wedding.id);
  }

  const upiUri = buildDirectUpiUri(transactionRef, data.amount);
  const qrDataUrl = await QRCode.toDataURL(upiUri, { width: 320, margin: 2 });

  res.status(201).json({
    paymentRecordId,
    transactionRef,
    amount: data.amount,
    upiId: wedding.upi_id,
    payeeName: wedding.upi_payee_name || `${wedding.groom_name} & ${wedding.bride_name}`,
    upiUri,
    qrDataUrl,
    status: 'pending',
  });
});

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
    .prepare('SELECT id, gift_id, status, transaction_ref FROM payments WHERE id = ?')
    .get(parsed.data.paymentRecordId) as
    | { id: string; gift_id: string; status: string; transaction_ref: string | null }
    | undefined;

  if (!payment) {
    await hydratePaymentRecord({ paymentId: parsed.data.paymentRecordId });
    payment = db
      .prepare('SELECT id, gift_id, status, transaction_ref FROM payments WHERE id = ?')
      .get(parsed.data.paymentRecordId) as
      | { id: string; gift_id: string; status: string; transaction_ref: string | null }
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

  if (isSupabaseConfigured && supabaseAdmin) {
    await supabaseAdmin
      .from('payments')
      .update({ status: 'unverified', transaction_ref: finalRef })
      .eq('id', payment.id);
    await supabaseAdmin.from('gifts').update({ status: 'unverified' }).eq('id', payment.gift_id);
  }

  res.json({
    status: 'unverified',
    transactionRef: finalRef,
    message:
      'Recorded as UNVERIFIED. The couple will confirm receipt from their bank/UPI statement.',
  });
});

router.post('/create-order', async (req, res) => {
  const schema = z.object({
    slug: z.string().trim().min(1),
    fullName: z.string().trim().min(2, 'Full Name is required').max(120),
    address: z.string().trim().max(250).optional().default(''),
    mobile: z.string().trim().max(20).optional().default(''),
    preferredLanguage: z.enum(['en', 'ml', 'hi']).optional().default('en'),
    amount: z.number().min(1, 'Minimum contribution is ₹1').max(500000),
    idempotencyKey: z.string().trim().min(8).max(120),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid contribution request' });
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
  let wedding = db
    .prepare('SELECT id, wedding_code, groom_name, bride_name, status, upi_id FROM weddings WHERE slug = ?')
    .get(data.slug) as
    | {
        id: string;
        wedding_code: string;
        groom_name: string;
        bride_name: string;
        status: string;
        upi_id: string | null;
      }
    | undefined;

  if (!wedding) {
    await hydrateWeddingRow({ slug: data.slug });
    wedding = db
      .prepare('SELECT id, wedding_code, groom_name, bride_name, status, upi_id FROM weddings WHERE slug = ?')
      .get(data.slug) as
      | {
          id: string;
          wedding_code: string;
          groom_name: string;
          bride_name: string;
          status: string;
          upi_id: string | null;
        }
      | undefined;
  }

  if (!wedding || wedding.status !== 'active') {
    res.status(404).json({ error: 'Wedding not found or inactive.' });
    return;
  }

  // Prevent duplicate payment submissions using idempotency key
  const existingOrder = db
    .prepare('SELECT id, razorpay_order_id, status, provider_mode, amount FROM payments WHERE idempotency_key = ?')
    .get(data.idempotencyKey) as
    | {
        id: string;
        razorpay_order_id: string;
        status: string;
        provider_mode: string;
        amount: number;
      }
    | undefined;

  if (existingOrder) {
    if (existingOrder.status === 'verified') {
      res.status(409).json({ error: 'This contribution has already been verified and recorded.' });
      return;
    }
    res.json({
      paymentRecordId: existingOrder.id,
      orderId: existingOrder.razorpay_order_id,
      amountPaise: Math.round(existingOrder.amount * 100),
      currency: 'INR',
      mode: existingOrder.provider_mode,
      razorpayKeyId: isRazorpayConfigured ? env.razorpayKeyId : null,
      weddingTitle: `${wedding.groom_name} & ${wedding.bride_name}`,
    });
    return;
  }

  const amountPaise = Math.round(data.amount * 100);
  const razorpay = getRazorpayClient();

  let orderId = '';
  let providerMode: 'razorpay_live' | 'test_simulation' = 'test_simulation';

  if (razorpay) {
    try {
      const rzpOrder = await razorpay.orders.create({
        amount: amountPaise,
        currency: 'INR',
        receipt: `wb_${wedding.wedding_code}_${Date.now()}`,
        notes: {
          wedding_id: wedding.id,
          guest_name: data.fullName,
        },
      });
      orderId = rzpOrder.id;
      providerMode = 'razorpay_live';
    } catch (err) {
      res.status(502).json({
        error: 'Unable to initialize Razorpay order. Please check Razorpay credentials.',
        details: err instanceof Error ? err.message : 'Gateway error',
      });
      return;
    }
  } else {
    // Transparent unconfigured-credentials test order (never masquerades as real bank settlement)
    orderId = `order_sim_${crypto.randomBytes(8).toString('hex')}`;
    providerMode = 'test_simulation';
  }

  const guestId = generateId('guest');
  const giftId = generateId('gift');
  const paymentRecordId = generateId('pay');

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
    INSERT INTO gifts (id, wedding_id, guest_id, gift_type, amount, status, is_demo)
    VALUES (?, ?, ?, 'monetary', ?, 'pending', 0)
  `).run(giftId, wedding.id, guestId, data.amount);

  db.prepare(`
    INSERT INTO payments (
      id, wedding_id, guest_id, gift_id, amount, currency, idempotency_key,
      razorpay_order_id, payment_method, provider_mode, status, is_demo
    ) VALUES (?, ?, ?, ?, ?, 'INR', ?, ?, 'upi', ?, 'created', 0)
  `).run(paymentRecordId, wedding.id, guestId, giftId, data.amount, data.idempotencyKey, orderId, providerMode);

  await Promise.all([
    syncUpsert('guests', {
      id: guestId,
      wedding_id: wedding.id,
      full_name: data.fullName,
      address: data.address || null,
      mobile: data.mobile || null,
      preferred_language: data.preferredLanguage,
      is_demo: false,
    }),
    syncUpsert('gifts', {
      id: giftId,
      wedding_id: wedding.id,
      guest_id: guestId,
      gift_type: 'monetary',
      amount: data.amount,
      status: 'pending',
      is_demo: false,
    }),
    syncUpsert('payments', {
      id: paymentRecordId,
      wedding_id: wedding.id,
      guest_id: guestId,
      gift_id: giftId,
      amount: data.amount,
      currency: 'INR',
      idempotency_key: data.idempotencyKey,
      razorpay_order_id: orderId,
      payment_method: 'upi',
      provider_mode: providerMode,
      status: 'created',
      is_demo: false,
    }),
  ]);
  invalidateWeddingHydration(wedding.id);

  res.status(201).json({
    paymentRecordId,
    orderId,
    amountPaise,
    currency: 'INR',
    mode: providerMode,
    razorpayKeyId: isRazorpayConfigured ? env.razorpayKeyId : null,
    weddingTitle: `${wedding.groom_name} & ${wedding.bride_name}`,
    upiHint: wedding.upi_id || null,
  });
});

router.post('/verify', uploadScreenshot.single('screenshot'), async (req, res) => {
  const schema = z.object({
    orderId: z.string().trim().min(5),
    paymentId: z.string().trim().min(5),
    signature: z.string().trim().optional().default(''),
    transactionRef: z.string().trim().max(120).optional().default(''),
    upiApp: z.string().trim().max(60).optional().default('UPI'),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid verification payload' });
    return;
  }

  const { orderId, paymentId, signature, transactionRef, upiApp } = parsed.data;
  const fetchLocalPayment = () =>
    db
      .prepare(
        `SELECT p.*, w.owner_user_id, g.full_name AS guest_name
         FROM payments p
         JOIN weddings w ON w.id = p.wedding_id
         JOIN guests g ON g.id = p.guest_id
         WHERE p.razorpay_order_id = ?`
      )
      .get(orderId) as
      | {
          id: string;
          wedding_id: string;
          guest_id: string;
          gift_id: string;
          amount: number;
          status: string;
          provider_mode: 'razorpay_live' | 'test_simulation';
          owner_user_id: string;
          guest_name: string;
        }
      | undefined;

  let payment = fetchLocalPayment();
  if (!payment) {
    await hydratePaymentRecord({ orderId });
    payment = fetchLocalPayment();
  }

  if (!payment) {
    res.status(404).json({ error: 'Payment order not found.' });
    return;
  }

  if (payment.status === 'verified') {
    res.json({
      verified: true,
      alreadyVerified: true,
      paymentId,
      amount: payment.amount,
    });
    return;
  }

  // Server-side signature verification
  if (payment.provider_mode === 'razorpay_live') {
    if (!isRazorpayConfigured || !signature) {
      res.status(400).json({ error: 'Missing Razorpay signature for live payment verification.' });
      return;
    }

    const expectedSignature = crypto
      .createHmac('sha256', env.razorpayKeySecret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    if (expectedSignature !== signature) {
      db.prepare("UPDATE payments SET status = 'failed' WHERE id = ?").run(payment.id);
      db.prepare("UPDATE gifts SET status = 'failed' WHERE id = ?").run(payment.gift_id);
      await Promise.all([
        syncUpdate('payments', { status: 'failed' }, { id: payment.id }),
        syncUpdate('gifts', { status: 'failed' }, { id: payment.gift_id }),
      ]);
      res.status(400).json({ error: 'Payment signature verification failed. Contribution was not marked verified.' });
      return;
    }

    // Double-check payment capture state via Razorpay API
    try {
      const rzp = getRazorpayClient()!;
      const fetched = await rzp.payments.fetch(paymentId);
      if (fetched.status !== 'captured' && fetched.status !== 'authorized') {
        res.status(400).json({ error: `Payment status on Razorpay is "${fetched.status}", not captured.` });
        return;
      }
    } catch (err) {
      res.status(502).json({
        error: 'Could not confirm payment with Razorpay API.',
        details: err instanceof Error ? err.message : 'Verification error',
      });
      return;
    }
  } else {
    // Test simulation mode ONLY allowed when Razorpay credentials are not configured in .env
    if (isRazorpayConfigured) {
      res.status(403).json({ error: 'Test simulation cannot verify when live Razorpay mode is enabled.' });
      return;
    }
    if (!orderId.startsWith('order_sim_') || !paymentId.startsWith('pay_sim_')) {
      res.status(400).json({ error: 'Invalid test verification identifiers.' });
      return;
    }
  }

  const screenshotUrl = req.file ? await saveUploadedImage(req.file, 'screenshots') : null;
  const resolvedRef = transactionRef || `UPI-${upiApp.toUpperCase()}-${Date.now().toString().slice(-8)}`;
  const verifiedAt = new Date().toISOString();

  db.prepare(`
    UPDATE payments
    SET razorpay_payment_id = ?, razorpay_signature = ?, transaction_ref = ?,
        supporting_screenshot_url = COALESCE(?, supporting_screenshot_url),
        status = 'verified', verified_at = ?
    WHERE id = ?
  `).run(paymentId, signature || 'test_sim_hmac', resolvedRef, screenshotUrl, verifiedAt, payment.id);

  db.prepare("UPDATE gifts SET status = 'verified' WHERE id = ?").run(payment.gift_id);

  const notifId = generateId('notif');
  const notifTitle = 'UPI Contribution Verified';
  const notifMsg = `${payment.guest_name} contributed ₹${payment.amount.toLocaleString('en-IN')} (${payment.provider_mode === 'test_simulation' ? 'Test Verification Mode' : 'Razorpay Verified'}).`;
  db.prepare(`
    INSERT INTO notifications (id, wedding_id, user_id, title, message, type)
    VALUES (?, ?, ?, ?, ?, 'payment')
  `).run(notifId, payment.wedding_id, payment.owner_user_id, notifTitle, notifMsg);

  await Promise.all([
    syncUpdate(
      'payments',
      {
        razorpay_payment_id: paymentId,
        razorpay_signature: signature || 'test_sim_hmac',
        transaction_ref: resolvedRef,
        ...(screenshotUrl ? { supporting_screenshot_url: screenshotUrl } : {}),
        status: 'verified',
        verified_at: verifiedAt,
      },
      { id: payment.id }
    ),
    syncUpdate('gifts', { status: 'verified' }, { id: payment.gift_id }),
    syncUpsert('notifications', {
      id: notifId,
      wedding_id: payment.wedding_id,
      user_id: payment.owner_user_id,
      title: notifTitle,
      message: notifMsg,
      type: 'payment',
      is_read: false,
    }),
  ]);
  invalidateWeddingHydration(payment.wedding_id);

  res.json({
    verified: true,
    mode: payment.provider_mode,
    paymentId,
    transactionRef: resolvedRef,
    amount: payment.amount,
    message:
      payment.provider_mode === 'test_simulation'
        ? 'Contribution recorded in Test Verification Mode (configure Razorpay keys in .env for live UPI settlements).'
        : 'Your UPI contribution has been verified and recorded in the Wedding Book!',
  });
});

// Razorpay Webhook Endpoint (validates X-Razorpay-Signature against raw request body)
export interface RawBodyRequest extends Request {
  rawBody?: Buffer;
}

router.post('/webhook', async (req: RawBodyRequest, res) => {
  const signature = req.headers['x-razorpay-signature'];
  const secret = env.razorpayWebhookSecret || env.razorpayKeySecret;

  if (!secret || typeof signature !== 'string' || !req.rawBody) {
    res.status(400).json({ error: 'Webhook secret or signature missing.' });
    return;
  }

  const expected = crypto
    .createHmac('sha256', secret)
    .update(req.rawBody)
    .digest('hex');

  if (expected !== signature) {
    res.status(401).json({ error: 'Invalid webhook signature.' });
    return;
  }

  const event = req.body as {
    event?: string;
    payload?: {
      payment?: {
        entity?: {
          id?: string;
          order_id?: string;
          acquirer_data?: { rrn?: string; upi_transaction_id?: string };
        };
      };
    };
  };

  const entity = event.payload?.payment?.entity;
  if (!entity?.order_id) {
    res.json({ received: true });
    return;
  }

  let paymentRow = db
    .prepare('SELECT id, gift_id, wedding_id FROM payments WHERE razorpay_order_id = ?')
    .get(entity.order_id) as { id: string; gift_id: string; wedding_id: string } | undefined;

  if (!paymentRow) {
    await hydratePaymentRecord({ orderId: entity.order_id });
    paymentRow = db
      .prepare('SELECT id, gift_id, wedding_id FROM payments WHERE razorpay_order_id = ?')
      .get(entity.order_id) as { id: string; gift_id: string; wedding_id: string } | undefined;
  }

  if (paymentRow) {
    if (event.event === 'payment.captured') {
      const ref = entity.acquirer_data?.upi_transaction_id || entity.acquirer_data?.rrn || entity.id || '';
      const verifiedAt = new Date().toISOString();
      db.prepare(`
        UPDATE payments
        SET razorpay_payment_id = COALESCE(razorpay_payment_id, ?),
            transaction_ref = COALESCE(transaction_ref, ?),
            status = 'verified',
            verified_at = COALESCE(verified_at, ?),
            raw_payload = ?
        WHERE id = ?
      `).run(entity.id ?? null, ref, verifiedAt, JSON.stringify(event), paymentRow.id);
      db.prepare("UPDATE gifts SET status = 'verified' WHERE id = ?").run(paymentRow.gift_id);
      await Promise.all([
        syncUpdate(
          'payments',
          {
            ...(entity.id ? { razorpay_payment_id: entity.id } : {}),
            ...(ref ? { transaction_ref: ref } : {}),
            status: 'verified',
            verified_at: verifiedAt,
            raw_payload: event,
          },
          { id: paymentRow.id }
        ),
        syncUpdate('gifts', { status: 'verified' }, { id: paymentRow.gift_id }),
      ]);
      invalidateWeddingHydration(paymentRow.wedding_id);
    } else if (event.event === 'payment.failed') {
      db.prepare("UPDATE payments SET status = 'failed', raw_payload = ? WHERE id = ?").run(
        JSON.stringify(event),
        paymentRow.id
      );
      db.prepare("UPDATE gifts SET status = 'failed' WHERE id = ?").run(paymentRow.gift_id);
      await Promise.all([
        syncUpdate('payments', { status: 'failed', raw_payload: event }, { id: paymentRow.id }),
        syncUpdate('gifts', { status: 'failed' }, { id: paymentRow.gift_id }),
      ]);
      invalidateWeddingHydration(paymentRow.wedding_id);
    }
  }

  res.json({ received: true });
});

export default router;
