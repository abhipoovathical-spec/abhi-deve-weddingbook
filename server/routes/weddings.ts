import { Router, Request } from 'express';
import crypto from 'node:crypto';
import QRCode from 'qrcode';
import PDFDocument from 'pdfkit';
import { z } from 'zod';
import { db, generateId } from '../db/database.js';
import { env, isSupabaseConfigured } from '../config/env.js';
import { supabaseAdmin } from '../services/supabase.js';
import { AuthedRequest, requireAuth, requireWeddingAccess } from '../middleware/auth.js';
import { uploadWeddingPhotos } from '../middleware/upload.js';
import { saveUploadedImage } from '../services/storage.js';
import { hydrateAndGetWeddings } from './auth.js';
import {
  ensureUserInSupabase,
  hydrateWeddingDetails,
  hydrateWeddingRow,
  invalidateWeddingHydration,
  syncUpdate,
  syncUpsert,
} from '../services/supabaseSync.js';
import {
  validateEmailAuthenticity,
  validatePlaceAuthenticity,
  validateUpiId,
} from '../utils/validators.js';

const router = Router();

function resolvePublicOrigin(req: Request): string {
  const queryOrigin = typeof req.query.origin === 'string' ? req.query.origin.trim() : '';
  if (queryOrigin && /^https?:\/\//i.test(queryOrigin) && !queryOrigin.includes('localhost')) {
    return queryOrigin.replace(/\/$/, '');
  }
  const envPublicUrl = (process.env.VITE_PUBLIC_SITE_URL || process.env.PUBLIC_SITE_URL || '').trim();
  if (envPublicUrl && /^https?:\/\//i.test(envPublicUrl) && !envPublicUrl.includes('localhost')) {
    return envPublicUrl.replace(/\/$/, '');
  }
  const headerOrigin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  if (headerOrigin && /^https?:\/\//i.test(headerOrigin) && !headerOrigin.includes('localhost')) {
    return headerOrigin.replace(/\/$/, '');
  }
  const forwardedHost = (req.headers['x-forwarded-host'] as string | undefined)?.split(',')[0]?.trim();
  const host = forwardedHost || req.headers.host;
  if (host && !host.startsWith('localhost') && !host.startsWith('127.0.0.1')) {
    const proto =
      (req.headers['x-forwarded-proto'] as string | undefined)?.split(',')[0]?.trim() || 'https';
    return `${proto}://${host}`;
  }
  if (queryOrigin && /^https?:\/\//i.test(queryOrigin)) {
    return queryOrigin.replace(/\/$/, '');
  }
  if (headerOrigin && /^https?:\/\//i.test(headerOrigin)) {
    return headerOrigin.replace(/\/$/, '');
  }
  if (host) {
    const proto =
      (req.headers['x-forwarded-proto'] as string | undefined)?.split(',')[0]?.trim() ||
      req.protocol ||
      'http';
    return `${proto}://${host}`;
  }
  return env.appUrl.replace(/\/$/, '');
}

const weddingProfileSchema = z.object({
  brideName: z.string().trim().min(2).max(80),
  groomName: z.string().trim().min(2).max(80),
  weddingDate: z.string().trim().min(4),
  venue: z.string().trim().min(2).max(160),
  city: z.string().trim().min(2).max(100),
  welcomeMessage: z.string().trim().min(5).max(800),
  upiId: z.string().trim().max(100).optional().default(''),
  upiPayeeName: z.string().trim().max(100).optional().default(''),
  upiNote: z.string().trim().max(120).optional().default(''),
  customSlug: z.string().trim().max(80).optional(),
  subscriptionTier: z.enum(['starter', 'royal', 'heritage']).optional().default('royal'),
});

async function buildSlug(groom: string, bride: string, customSlug?: string): Promise<string> {
  const base =
    (customSlug || `${groom}-${bride}`)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'celebration';

  const existsLocal = db.prepare('SELECT id FROM weddings WHERE slug = ?').get(base);
  let existsRemote = false;
  if (!existsLocal && isSupabaseConfigured && supabaseAdmin) {
    const { data } = await supabaseAdmin
      .from('weddings')
      .select('id')
      .eq('slug', base)
      .maybeSingle();
    existsRemote = Boolean(data?.id);
  }
  if (!existsLocal && !existsRemote) return base;

  for (let i = 0; i < 5; i++) {
    const candidate = `${base}-${crypto.randomBytes(2).toString('hex')}`;
    const localHit = db.prepare('SELECT id FROM weddings WHERE slug = ?').get(candidate);
    if (localHit) continue;
    if (isSupabaseConfigured && supabaseAdmin) {
      const { data } = await supabaseAdmin
        .from('weddings')
        .select('id')
        .eq('slug', candidate)
        .maybeSingle();
      if (data?.id) continue;
    }
    return candidate;
  }
  return `${base}-${crypto.randomBytes(4).toString('hex')}`;
}

async function nextWeddingCode(): Promise<string> {
  const year = new Date().getFullYear();
  let totalCount = (
    db.prepare('SELECT COUNT(*) AS count FROM weddings').get() as { count: number }
  )?.count ?? 0;

  if (isSupabaseConfigured && supabaseAdmin) {
    const { count } = await supabaseAdmin
      .from('weddings')
      .select('id', { count: 'exact', head: true });
    if (typeof count === 'number' && count > totalCount) {
      totalCount = count;
    }
  }

  for (let offset = 1; offset <= 10; offset++) {
    const seq = String(totalCount + offset).padStart(4, '0');
    const candidate = `WB-${year}-${seq}`;
    const existsLocal = db.prepare('SELECT id FROM weddings WHERE wedding_code = ?').get(candidate);
    if (existsLocal) continue;
    if (isSupabaseConfigured && supabaseAdmin) {
      const { data } = await supabaseAdmin
        .from('weddings')
        .select('id')
        .eq('wedding_code', candidate)
        .maybeSingle();
      if (data?.id) continue;
    }
    return candidate;
  }
  return `WB-${year}-${crypto.randomInt(10000, 99999)}`;
}

router.get('/', requireAuth, async (req: AuthedRequest, res) => {
  const weddings = await hydrateAndGetWeddings(req.user!.id, req.user!.email, req.user!.role);
  res.json({ weddings });
});

router.post(
  '/',
  requireAuth,
  uploadWeddingPhotos.fields([
    { name: 'qrCode', maxCount: 1 },
    { name: 'coverPhoto', maxCount: 1 },
    { name: 'couplePhoto', maxCount: 1 },
  ]),
  async (req: AuthedRequest, res) => {
    const parsed = weddingProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid wedding details' });
      return;
    }

    const data = parsed.data;
    const venueCheck = validatePlaceAuthenticity(data.venue, 'Wedding Venue', true);
    if (!venueCheck.ok) {
      res.status(400).json({ error: venueCheck.error });
      return;
    }
    const cityCheck = validatePlaceAuthenticity(data.city, 'City', true);
    if (!cityCheck.ok) {
      res.status(400).json({ error: cityCheck.error });
      return;
    }
    const upiCheck = validateUpiId(data.upiId, false);
    if (!upiCheck.ok) {
      res.status(400).json({ error: upiCheck.error });
      return;
    }
    data.upiId = upiCheck.normalized;
    const files = (req.files || {}) as Record<string, Express.Multer.File[]>;
    const qrFile = files.qrCode?.[0] || files.coverPhoto?.[0];
    const coupleFile = files.couplePhoto?.[0];

    if (!qrFile) {
      res.status(400).json({ error: 'Please upload your QR code image (mandatory).' });
      return;
    }

    const weddingId = generateId('wed');
    const canonicalOwnerId = await ensureUserInSupabase(req.user!);
    const weddingCode = await nextWeddingCode();
    const slug = await buildSlug(data.groomName, data.brideName, data.customSlug);
    const coverPhotoUrl = await saveUploadedImage(qrFile, weddingId);
    const couplePhotoUrl = coupleFile ? await saveUploadedImage(coupleFile, weddingId) : null;

    db.exec('PRAGMA foreign_keys = OFF;');
    try {
      db.prepare(`
        INSERT INTO weddings (
          id, wedding_code, slug, owner_user_id, bride_name, groom_name,
          wedding_date, venue, city, welcome_message, cover_photo_url, couple_photo_url,
          upi_id, upi_payee_name, upi_note, subscription_tier, status, is_demo
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', 0)
      `).run(
        weddingId,
        weddingCode,
        slug,
        canonicalOwnerId,
        data.brideName,
        data.groomName,
        data.weddingDate,
        data.venue,
        data.city,
        data.welcomeMessage,
        coverPhotoUrl,
        couplePhotoUrl,
        data.upiId || null,
        data.upiPayeeName || `${data.groomName} & ${data.brideName}`,
        data.upiNote || `Wedding Gift for ${data.groomName} & ${data.brideName}`,
        data.subscriptionTier
      );

      const memberId = generateId('wm');
      db.prepare(`
        INSERT INTO wedding_members (id, wedding_id, user_id, invited_email, role, status, invited_by)
        VALUES (?, ?, ?, ?, 'owner', 'active', ?)
      `).run(memberId, weddingId, canonicalOwnerId, req.user!.email, canonicalOwnerId);

      const qrId = generateId('qr');
      const qrToken = crypto.randomBytes(12).toString('hex');
      const targetUrl = `${resolvePublicOrigin(req)}/w/${slug}`;
      db.prepare(`
        INSERT INTO qr_codes (id, wedding_id, qr_token, target_url, version, scan_count, is_active)
        VALUES (?, ?, ?, ?, 1, 0, 1)
      `).run(qrId, weddingId, qrToken, targetUrl);

      const planPrices = { starter: 0, royal: 1999, heritage: 4999 };
      const subId = generateId('sub');
      db.prepare(`
        INSERT INTO subscriptions (id, wedding_id, plan_name, amount_inr, status)
        VALUES (?, ?, ?, ?, 'active')
      `).run(
        subId,
        weddingId,
        data.subscriptionTier,
        planPrices[data.subscriptionTier]
      );

      const notifId = generateId('notif');
      const notifTitle = 'Wedding Book Created';
      const notifMsg = `Your digital wedding book (${weddingCode}) is live at /w/${slug}. Download your QR code to share with guests!`;
      db.prepare(`
        INSERT INTO notifications (id, wedding_id, user_id, title, message, type)
        VALUES (?, ?, ?, ?, ?, 'system')
      `).run(notifId, weddingId, canonicalOwnerId, notifTitle, notifMsg);

      const wedding = db.prepare('SELECT * FROM weddings WHERE id = ?').get(weddingId);

      if (isSupabaseConfigured && supabaseAdmin) {
        const wedSync = await syncUpsert('weddings', {
          id: weddingId,
          wedding_code: weddingCode,
          slug,
          owner_user_id: canonicalOwnerId,
          bride_name: data.brideName,
          groom_name: data.groomName,
          wedding_date: data.weddingDate,
          venue: data.venue,
          city: data.city,
          welcome_message: data.welcomeMessage,
          cover_photo_url: coverPhotoUrl,
          couple_photo_url: couplePhotoUrl,
          upi_id: data.upiId || null,
          upi_payee_name: data.upiPayeeName || `${data.groomName} & ${data.brideName}`,
          upi_note: data.upiNote || `Wedding Gift for ${data.groomName} & ${data.brideName}`,
          subscription_tier: data.subscriptionTier,
          status: 'active',
          is_demo: false,
        });
        if (!wedSync.ok) {
          db.prepare('DELETE FROM weddings WHERE id = ?').run(weddingId);
          res.status(500).json({
            error: 'Could not save wedding profile to database. Please try again.',
          });
          return;
        }
        await Promise.all([
          syncUpsert('wedding_members', {
            id: memberId,
            wedding_id: weddingId,
            user_id: canonicalOwnerId,
            invited_email: req.user!.email,
            role: 'owner',
            status: 'active',
            invited_by: canonicalOwnerId,
          }),
          syncUpsert('qr_codes', {
            id: qrId,
            wedding_id: weddingId,
            qr_token: qrToken,
            target_url: targetUrl,
            version: 1,
            scan_count: 0,
            is_active: true,
          }),
          syncUpsert('subscriptions', {
            id: subId,
            wedding_id: weddingId,
            plan_name: data.subscriptionTier,
            amount_inr: planPrices[data.subscriptionTier],
            status: 'active',
          }),
          syncUpsert('notifications', {
            id: notifId,
            wedding_id: weddingId,
            user_id: canonicalOwnerId,
            title: notifTitle,
            message: notifMsg,
            type: 'system',
            is_read: false,
          }),
        ]);
        invalidateWeddingHydration(weddingId);
      }

      res.status(201).json({ wedding, targetUrl });
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }
);

router.put(
  '/:weddingId',
  requireAuth,
  requireWeddingAccess('admin'),
  uploadWeddingPhotos.fields([
    { name: 'qrCode', maxCount: 1 },
    { name: 'coverPhoto', maxCount: 1 },
    { name: 'couplePhoto', maxCount: 1 },
  ]),
  async (req: AuthedRequest, res) => {
    const parsed = weddingProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid wedding details' });
      return;
    }

    const weddingId = String(req.params.weddingId);
    let existing = db
      .prepare('SELECT cover_photo_url, couple_photo_url FROM weddings WHERE id = ?')
      .get(weddingId) as
      | { cover_photo_url: string | null; couple_photo_url: string | null }
      | undefined;

    if (!existing && isSupabaseConfigured && supabaseAdmin) {
      await hydrateWeddingRow({ id: weddingId });
      existing = db
        .prepare('SELECT cover_photo_url, couple_photo_url FROM weddings WHERE id = ?')
        .get(weddingId) as
        | { cover_photo_url: string | null; couple_photo_url: string | null }
        | undefined;
    }

    if (!existing) {
      res.status(404).json({ error: 'Wedding not found' });
      return;
    }

    const files = (req.files || {}) as Record<string, Express.Multer.File[]>;
    const qrFile = files.qrCode?.[0] || files.coverPhoto?.[0];
    const coverPhotoUrl = qrFile
      ? await saveUploadedImage(qrFile, weddingId)
      : existing.cover_photo_url;
    const couplePhotoUrl = files.couplePhoto?.[0]
      ? await saveUploadedImage(files.couplePhoto[0], weddingId)
      : existing.couple_photo_url;

    const data = parsed.data;
    const venueCheck = validatePlaceAuthenticity(data.venue, 'Wedding Venue', true);
    if (!venueCheck.ok) {
      res.status(400).json({ error: venueCheck.error });
      return;
    }
    const cityCheck = validatePlaceAuthenticity(data.city, 'City', true);
    if (!cityCheck.ok) {
      res.status(400).json({ error: cityCheck.error });
      return;
    }
    const upiCheck = validateUpiId(data.upiId, false);
    if (!upiCheck.ok) {
      res.status(400).json({ error: upiCheck.error });
      return;
    }
    data.upiId = upiCheck.normalized;
    db.prepare(`
      UPDATE weddings
      SET bride_name = ?, groom_name = ?, wedding_date = ?, venue = ?, city = ?,
          welcome_message = ?, cover_photo_url = ?, couple_photo_url = ?,
          upi_id = ?, upi_payee_name = ?, upi_note = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
      data.brideName,
      data.groomName,
      data.weddingDate,
      data.venue,
      data.city,
      data.welcomeMessage,
      coverPhotoUrl,
      couplePhotoUrl,
      data.upiId || null,
      data.upiPayeeName || null,
      data.upiNote || null,
      weddingId
    );

    const wedding = db.prepare('SELECT * FROM weddings WHERE id = ?').get(weddingId);

    if (isSupabaseConfigured && supabaseAdmin) {
      const { error: updateErr } = await supabaseAdmin
        .from('weddings')
        .update({
          bride_name: data.brideName,
          groom_name: data.groomName,
          wedding_date: data.weddingDate,
          venue: data.venue,
          city: data.city,
          welcome_message: data.welcomeMessage,
          cover_photo_url: coverPhotoUrl,
          couple_photo_url: couplePhotoUrl,
          upi_id: data.upiId || null,
          upi_payee_name: data.upiPayeeName || null,
          upi_note: data.upiNote || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', weddingId);
      if (updateErr) {
        console.warn('Supabase wedding update warning:', updateErr.message);
        res.status(500).json({ error: 'Unable to update wedding profile in database. Please try again.' });
        return;
      }
      invalidateWeddingHydration(weddingId);
    }

    res.json({ wedding });
  }
);

router.get('/:weddingId/qr', requireAuth, requireWeddingAccess('viewer'), async (req, res) => {
  const wedding = db
    .prepare('SELECT id, wedding_code, slug, bride_name, groom_name, wedding_date, venue, city FROM weddings WHERE id = ?')
    .get(String(req.params.weddingId)) as
    | {
        id: string;
        wedding_code: string;
        slug: string;
        bride_name: string;
        groom_name: string;
        wedding_date: string;
        venue: string;
        city: string;
      }
    | undefined;

  if (!wedding) {
    res.status(404).json({ error: 'Wedding not found' });
    return;
  }

  let qr = db
    .prepare('SELECT * FROM qr_codes WHERE wedding_id = ? AND is_active = 1 ORDER BY version DESC LIMIT 1')
    .get(wedding.id) as
    | { id: string; qr_token: string; target_url: string; version: number; scan_count: number }
    | undefined;

  const origin = resolvePublicOrigin(req);
  const publicUrl = `${origin}/w/${wedding.slug}`;

  if (!qr) {
    const id = generateId('qr');
    const token = crypto.randomBytes(12).toString('hex');
    db.prepare(`
      INSERT INTO qr_codes (id, wedding_id, qr_token, target_url, version, scan_count, is_active)
      VALUES (?, ?, ?, ?, 1, 0, 1)
    `).run(id, wedding.id, token, publicUrl);
    qr = { id, qr_token: token, target_url: publicUrl, version: 1, scan_count: 0 };
    await syncUpsert('qr_codes', {
      id,
      wedding_id: wedding.id,
      qr_token: token,
      target_url: publicUrl,
      version: 1,
      scan_count: 0,
      is_active: true,
    });
  }

  const qrDataUrl = await QRCode.toDataURL(`${publicUrl}?qr=${qr.qr_token}`, {
    width: 600,
    margin: 2,
    color: { dark: '#702D3A', light: '#FFFFFF' },
  });

  res.json({
    wedding,
    publicUrl,
    qrUrlWithToken: `${publicUrl}?qr=${qr.qr_token}`,
    qrDataUrl,
    qrMeta: qr,
  });
});

router.post('/:weddingId/qr/regenerate', requireAuth, requireWeddingAccess('admin'), async (req, res) => {
  const wedding = db
    .prepare('SELECT id, slug FROM weddings WHERE id = ?')
    .get(String(req.params.weddingId)) as { id: string; slug: string } | undefined;

  if (!wedding) {
    res.status(404).json({ error: 'Wedding not found' });
    return;
  }

  const latest = db
    .prepare('SELECT COALESCE(MAX(version), 0) AS max_ver FROM qr_codes WHERE wedding_id = ?')
    .get(wedding.id) as { max_ver: number };

  const newVersion = (latest?.max_ver ?? 0) + 1;
  const newToken = crypto.randomBytes(12).toString('hex');
  const origin = resolvePublicOrigin(req);
  const publicUrl = `${origin}/w/${wedding.slug}`;

  const newQrId = generateId('qr');
  db.prepare('UPDATE qr_codes SET is_active = 0 WHERE wedding_id = ?').run(wedding.id);
  db.prepare(`
    INSERT INTO qr_codes (id, wedding_id, qr_token, target_url, version, scan_count, is_active)
    VALUES (?, ?, ?, ?, ?, 0, 1)
  `).run(newQrId, wedding.id, newToken, publicUrl, newVersion);

  await syncUpdate('qr_codes', { is_active: false }, { wedding_id: wedding.id });
  await syncUpsert('qr_codes', {
    id: newQrId,
    wedding_id: wedding.id,
    qr_token: newToken,
    target_url: publicUrl,
    version: newVersion,
    scan_count: 0,
    is_active: true,
  });
  invalidateWeddingHydration(wedding.id);

  const qrDataUrl = await QRCode.toDataURL(`${publicUrl}?qr=${newToken}`, {
    width: 600,
    margin: 2,
    color: { dark: '#702D3A', light: '#FFFFFF' },
  });

  res.json({
    message: 'QR code regenerated cleanly without changing your wedding URL.',
    publicUrl,
    qrUrlWithToken: `${publicUrl}?qr=${newToken}`,
    qrDataUrl,
    version: newVersion,
  });
});

router.get('/:weddingId/qr/png', requireAuth, requireWeddingAccess('viewer'), async (req, res) => {
  const wedding = db
    .prepare('SELECT id, slug FROM weddings WHERE id = ?')
    .get(String(req.params.weddingId)) as { id: string; slug: string } | undefined;
  if (!wedding) {
    res.status(404).json({ error: 'Wedding not found' });
    return;
  }
  const qr = db
    .prepare('SELECT qr_token FROM qr_codes WHERE wedding_id = ? AND is_active = 1 ORDER BY version DESC LIMIT 1')
    .get(wedding.id) as { qr_token: string } | undefined;

  const origin = resolvePublicOrigin(req);
  const url = `${origin}/w/${wedding.slug}${qr ? `?qr=${qr.qr_token}` : ''}`;
  const buffer = await QRCode.toBuffer(url, {
    width: 1000,
    margin: 3,
    color: { dark: '#702D3A', light: '#FFFFFF' },
  });

  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Content-Disposition', `attachment; filename="wedding-qr-${wedding.slug}.png"`);
  res.send(buffer);
});

router.get('/:weddingId/qr/poster-pdf', requireAuth, requireWeddingAccess('viewer'), async (req, res) => {
  const wedding = db
    .prepare('SELECT * FROM weddings WHERE id = ?')
    .get(String(req.params.weddingId)) as
    | {
        id: string;
        slug: string;
        wedding_code: string;
        bride_name: string;
        groom_name: string;
        wedding_date: string;
        venue: string;
        city: string;
      }
    | undefined;

  if (!wedding) {
    res.status(404).json({ error: 'Wedding not found' });
    return;
  }

  const qr = db
    .prepare('SELECT qr_token FROM qr_codes WHERE wedding_id = ? AND is_active = 1 ORDER BY version DESC LIMIT 1')
    .get(wedding.id) as { qr_token: string } | undefined;

  const origin = resolvePublicOrigin(req);
  const publicUrl = `${origin}/w/${wedding.slug}`;
  const qrBuffer = await QRCode.toBuffer(`${publicUrl}${qr ? `?qr=${qr.qr_token}` : ''}`, {
    width: 650,
    margin: 2,
    color: { dark: '#702D3A', light: '#FFFFFF' },
  });

  const doc = new PDFDocument({ size: 'A4', margin: 40 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="wedding-qr-poster-${wedding.slug}.pdf"`);
  doc.pipe(res);

  // Warm Ivory Page Background
  doc.rect(0, 0, doc.page.width, doc.page.height).fill('#FAF7F0');

  // Double Gold Frame
  doc.lineWidth(3).strokeColor('#C6A15B').rect(24, 24, doc.page.width - 48, doc.page.height - 48).stroke();
  doc.lineWidth(1).strokeColor('#702D3A').rect(34, 34, doc.page.width - 68, doc.page.height - 68).stroke();

  doc.fillColor('#702D3A').font('Helvetica-Bold').fontSize(13).text('WEDDING BOOK', 0, 68, {
    align: 'center',
    characterSpacing: 4,
  });

  doc.fillColor('#C6A15B').font('Times-Italic').fontSize(20).text('Your Presence Makes Our Day Special!', 60, 112, {
    align: 'center',
  });

  doc.fillColor('#292525').font('Times-Bold').fontSize(42).text(
    `${wedding.groom_name}  &  ${wedding.bride_name}`,
    60,
    158,
    { align: 'center' }
  );

  doc.fillColor('#5D5555').font('Helvetica').fontSize(13).text(
    `${wedding.wedding_date}  •  ${wedding.venue}, ${wedding.city}`,
    60,
    218,
    { align: 'center' }
  );

  // White Card behind QR
  const cardW = 330;
  const cardX = (doc.page.width - cardW) / 2;
  doc.roundedRect(cardX, 260, cardW, 370, 18).fillAndStroke('#FFFFFF', '#C6A15B');

  doc.image(qrBuffer, cardX + 35, 285, { width: 260, height: 260 });

  doc.fillColor('#702D3A').font('Helvetica-Bold').fontSize(16).text('Scan Here to Register Your Gift', cardX, 560, {
    width: cardW,
    align: 'center',
  });

  doc.fillColor('#5D5555').font('Helvetica').fontSize(10).text(
    'UPI Blessings  •  Physical Gift Registration  •  Gift Photos',
    cardX,
    588,
    { width: cardW, align: 'center' }
  );

  doc.fillColor('#702D3A').font('Helvetica-Bold').fontSize(11).text(publicUrl, 60, 670, {
    align: 'center',
  });

  doc.fillColor('#5D5555').font('Helvetica').fontSize(10).text(
    `Wedding ID: ${wedding.wedding_code}  •  "Every Gift Has a Story. Every Memory Deserves a Place."`,
    60,
    740,
    { align: 'center' }
  );

  doc.end();
});

// Family Access Management
router.get('/:weddingId/members', requireAuth, requireWeddingAccess('viewer'), async (req, res) => {
  const weddingId = String(req.params.weddingId);
  await hydrateWeddingDetails(weddingId);
  const members = db
    .prepare(
      `SELECT wm.id, wm.invited_email, wm.role, wm.status, wm.created_at,
              u.full_name, u.mobile
       FROM wedding_members wm
       LEFT JOIN users u ON u.id = wm.user_id
       WHERE wm.wedding_id = ?
       ORDER BY wm.created_at ASC`
    )
    .all(weddingId);
  res.json({ members });
});

router.post('/:weddingId/members', requireAuth, requireWeddingAccess('admin'), async (req: AuthedRequest, res) => {
  const weddingId = String(req.params.weddingId);
  const schema = z.object({
    email: z.string().trim().email('Valid email address required'),
    role: z.enum(['admin', 'viewer']),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid member invite' });
    return;
  }

  const emailCheck = await validateEmailAuthenticity(parsed.data.email);
  if (!emailCheck.ok) {
    res.status(400).json({ error: emailCheck.error });
    return;
  }

  const invitedEmail = emailCheck.normalized;
  const existingUser = db
    .prepare('SELECT id, full_name FROM users WHERE LOWER(email) = ?')
    .get(invitedEmail) as { id: string; full_name: string } | undefined;

  const existingMember = db
    .prepare('SELECT id, role FROM wedding_members WHERE wedding_id = ? AND LOWER(invited_email) = ?')
    .get(weddingId, invitedEmail) as { id: string; role: string } | undefined;

  if (existingMember?.role === 'owner') {
    res.status(400).json({ error: 'Cannot modify the primary wedding owner.' });
    return;
  }

  if (existingMember) {
    db.prepare(`
      UPDATE wedding_members SET role = ?, status = 'active', user_id = COALESCE(user_id, ?)
      WHERE id = ?
    `).run(parsed.data.role, existingUser?.id ?? null, existingMember.id);
    await syncUpdate(
      'wedding_members',
      { role: parsed.data.role, status: 'active', ...(existingUser?.id ? { user_id: existingUser.id } : {}) },
      { id: existingMember.id }
    );
  } else {
    const newMemberId = generateId('wm');
    db.prepare(`
      INSERT INTO wedding_members (id, wedding_id, user_id, invited_email, role, status, invited_by)
      VALUES (?, ?, ?, ?, ?, 'active', ?)
    `).run(
      newMemberId,
      weddingId,
      existingUser?.id ?? null,
      invitedEmail,
      parsed.data.role,
      req.user!.id
    );
    await syncUpsert('wedding_members', {
      id: newMemberId,
      wedding_id: weddingId,
      user_id: existingUser?.id ?? null,
      invited_email: invitedEmail,
      role: parsed.data.role,
      status: 'active',
      invited_by: req.user!.id,
    });
  }

  const notifId = generateId('notif');
  const notifTitle = 'Family Member Invited';
  const notifMsg = `${invitedEmail} was granted ${parsed.data.role} access to this wedding book.`;
  db.prepare(`
    INSERT INTO notifications (id, wedding_id, user_id, title, message, type)
    VALUES (?, ?, ?, ?, ?, 'family')
  `).run(notifId, weddingId, existingUser?.id ?? req.user!.id, notifTitle, notifMsg);

  await syncUpsert('notifications', {
    id: notifId,
    wedding_id: weddingId,
    user_id: existingUser?.id ?? req.user!.id,
    title: notifTitle,
    message: notifMsg,
    type: 'family',
    is_read: false,
  });
  invalidateWeddingHydration(weddingId);

  const members = db
    .prepare(
      `SELECT wm.id, wm.invited_email, wm.role, wm.status, wm.created_at, u.full_name, u.mobile
       FROM wedding_members wm LEFT JOIN users u ON u.id = wm.user_id
       WHERE wm.wedding_id = ? ORDER BY wm.created_at ASC`
    )
    .all(weddingId);
  res.status(201).json({ members });
});

router.delete('/:weddingId/members/:memberId', requireAuth, requireWeddingAccess('admin'), async (req, res) => {
  const member = db
    .prepare('SELECT id, role FROM wedding_members WHERE id = ? AND wedding_id = ?')
    .get(String(req.params.memberId), String(req.params.weddingId)) as { id: string; role: string } | undefined;

  if (!member) {
    res.status(404).json({ error: 'Member not found' });
    return;
  }
  if (member.role === 'owner') {
    res.status(400).json({ error: 'Owner access cannot be revoked.' });
    return;
  }

  db.prepare("UPDATE wedding_members SET status = 'revoked' WHERE id = ?").run(member.id);
  await syncUpdate('wedding_members', { status: 'revoked' }, { id: member.id });
  invalidateWeddingHydration(String(req.params.weddingId));
  res.json({ ok: true });
});

export default router;
