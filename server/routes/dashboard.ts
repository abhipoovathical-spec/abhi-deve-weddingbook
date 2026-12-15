import { Router } from 'express';
import { db } from '../db/database.js';
import { isSupabaseConfigured } from '../config/env.js';
import { supabaseAdmin } from '../services/supabase.js';
import { AuthedRequest, requireAuth, requireWeddingAccess } from '../middleware/auth.js';
import {
  hydrateWeddingDetails,
  invalidateWeddingHydration,
  syncUpdate,
} from '../services/supabaseSync.js';

const router = Router();

router.get('/:weddingId/overview', requireAuth, requireWeddingAccess('viewer'), async (req: AuthedRequest, res) => {
  const weddingId = String(req.params.weddingId);
  await hydrateWeddingDetails(weddingId);
  const wedding = db.prepare('SELECT * FROM weddings WHERE id = ?').get(weddingId);

  const stats = db
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM guests WHERE wedding_id = ?) AS totalGuests,
        (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE wedding_id = ? AND status = 'verified') AS totalMonetaryAmount,
        (SELECT COUNT(*) FROM gifts WHERE wedding_id = ? AND gift_type = 'physical') AS totalPhysicalGifts,
        (SELECT COUNT(*) FROM payments WHERE wedding_id = ? AND status = 'verified') AS totalVerifiedPayments,
        (SELECT COUNT(*) FROM gift_photos WHERE wedding_id = ?) AS totalGiftPhotos`
    )
    .get(weddingId, weddingId, weddingId, weddingId, weddingId) as {
    totalGuests: number;
    totalMonetaryAmount: number;
    totalPhysicalGifts: number;
    totalVerifiedPayments: number;
    totalGiftPhotos: number;
  };

  const giftDistribution = [
    { name: 'Monetary (Verified)', value: stats.totalVerifiedPayments },
    { name: 'Physical Gifts', value: stats.totalPhysicalGifts },
  ];

  const dailyActivity = db
    .prepare(
      `SELECT
         date(g.created_at) AS day,
         COALESCE(SUM(CASE WHEN p.status = 'verified' THEN p.amount ELSE 0 END), 0) AS monetaryTotal,
         COUNT(DISTINCT g.id) AS totalSubmissions,
         SUM(CASE WHEN gf.gift_type = 'physical' THEN 1 ELSE 0 END) AS physicalCount
       FROM guests g
       JOIN gifts gf ON gf.guest_id = g.id
       LEFT JOIN payments p ON p.gift_id = gf.id
       WHERE g.wedding_id = ?
       GROUP BY date(g.created_at)
       ORDER BY day ASC`
    )
    .all(weddingId);

  const notifications = db
    .prepare(
      `SELECT id, title, message, type, is_read, created_at
       FROM notifications WHERE wedding_id = ? ORDER BY created_at DESC LIMIT 12`
    )
    .all(weddingId);

  res.json({
    wedding,
    accessRole: req.weddingRole,
    stats,
    giftDistribution,
    dailyActivity,
    notifications,
  });
});

router.get('/:weddingId/guests', requireAuth, requireWeddingAccess('viewer'), async (req, res) => {
  const weddingId = String(req.params.weddingId);
  await hydrateWeddingDetails(weddingId);
  const search = String(req.query.search || '').trim().toLowerCase();
  const giftType = String(req.query.giftType || 'all');
  const dateFilter = String(req.query.date || '').trim();
  const sortBy = String(req.query.sort || 'newest');

  let orderClause = 'g.created_at DESC';
  if (sortBy === 'amount_desc') orderClause = 'COALESCE(p.amount, gf.estimated_value, 0) DESC';
  if (sortBy === 'amount_asc') orderClause = 'COALESCE(p.amount, gf.estimated_value, 0) ASC';
  if (sortBy === 'name_asc') orderClause = 'g.full_name ASC';

  const rows = db
    .prepare(
      `SELECT
         g.id AS guest_id, g.full_name, g.address, g.mobile, g.preferred_language,
         g.is_demo, g.created_at,
         gf.id AS gift_id, gf.gift_type, gf.gift_name, gf.gift_description,
         gf.estimated_value, gf.amount AS gift_amount, gf.status AS gift_status,
         p.id AS payment_id, p.razorpay_payment_id, p.transaction_ref, p.status AS payment_status,
         p.provider_mode, p.verified_at, p.supporting_screenshot_url
       FROM guests g
       JOIN gifts gf ON gf.guest_id = g.id
       LEFT JOIN payments p ON p.gift_id = gf.id
       WHERE g.wedding_id = ?
       ORDER BY ${orderClause}`
    )
    .all(weddingId) as Array<Record<string, unknown>>;

  const photos = db
    .prepare('SELECT id, gift_id, file_url, file_name FROM gift_photos WHERE wedding_id = ?')
    .all(weddingId) as Array<{ id: string; gift_id: string; file_url: string; file_name: string }>;

  const photosByGift = new Map<string, typeof photos>();
  for (const ph of photos) {
    const list = photosByGift.get(ph.gift_id) || [];
    list.push(ph);
    photosByGift.set(ph.gift_id, list);
  }

  const filtered = rows
    .filter((row) => {
      if (giftType !== 'all' && row.gift_type !== giftType) return false;
      if (dateFilter && !String(row.created_at || '').startsWith(dateFilter)) return false;
      if (search) {
        const hay = `${row.full_name || ''} ${row.address || ''} ${row.gift_name || ''}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    })
    .map((row) => ({
      ...row,
      photos: photosByGift.get(String(row.gift_id)) || [],
    }));

  res.json({ guests: filtered });
});

router.get('/:weddingId/monetary', requireAuth, requireWeddingAccess('viewer'), async (req, res) => {
  const weddingId = String(req.params.weddingId);
  await hydrateWeddingDetails(weddingId);
  const contributions = db
    .prepare(
      `SELECT p.id, p.amount, p.currency, p.razorpay_order_id, p.razorpay_payment_id,
              p.transaction_ref, p.upi_id, p.payment_method, p.provider_mode, p.status,
              p.supporting_screenshot_url, p.verified_at, p.created_at, p.is_demo,
              g.full_name AS guest_name, g.mobile AS guest_mobile, g.address AS guest_address
       FROM payments p
       JOIN guests g ON g.id = p.guest_id
       WHERE p.wedding_id = ?
       ORDER BY p.created_at DESC`
    )
    .all(weddingId);

  const confirmedRow = db
    .prepare("SELECT COALESCE(SUM(amount), 0) AS confirmedTotal FROM payments WHERE wedding_id = ? AND status = 'verified'")
    .get(weddingId) as { confirmedTotal: number };

  res.json({
    contributions,
    confirmedTotal: confirmedRow?.confirmedTotal ?? 0,
  });
});

router.get('/:weddingId/physical', requireAuth, requireWeddingAccess('viewer'), async (req, res) => {
  const weddingId = String(req.params.weddingId);
  await hydrateWeddingDetails(weddingId);
  const gifts = db
    .prepare(
      `SELECT gf.id, gf.gift_name, gf.gift_description, gf.estimated_value, gf.status,
              gf.created_at, gf.is_demo,
              g.id AS guest_id, g.full_name AS guest_name, g.address AS guest_address, g.mobile AS guest_mobile
       FROM gifts gf
       JOIN guests g ON g.id = gf.guest_id
       WHERE gf.wedding_id = ? AND gf.gift_type = 'physical'
       ORDER BY gf.created_at DESC`
    )
    .all(weddingId) as Array<Record<string, unknown>>;

  const photos = db
    .prepare('SELECT id, gift_id, file_url, file_name, created_at FROM gift_photos WHERE wedding_id = ?')
    .all(weddingId) as Array<{ id: string; gift_id: string; file_url: string; file_name: string; created_at: string }>;

  const map = new Map<string, typeof photos>();
  for (const ph of photos) {
    const arr = map.get(ph.gift_id) || [];
    arr.push(ph);
    map.set(ph.gift_id, arr);
  }

  res.json({
    gifts: gifts.map((g) => ({
      ...g,
      photos: map.get(String(g.id)) || [],
    })),
  });
});

router.get('/:weddingId/photos', requireAuth, requireWeddingAccess('viewer'), async (req, res) => {
  const weddingId = String(req.params.weddingId);
  await hydrateWeddingDetails(weddingId);
  const guestFilter = String(req.query.guestId || 'all');

  const photos = db
    .prepare(
      `SELECT ph.id, ph.file_url, ph.file_name, ph.mime_type, ph.file_size_bytes,
              ph.created_at, ph.is_demo,
              g.id AS guest_id, g.full_name AS guest_name, g.address AS guest_address,
              gf.id AS gift_id, gf.gift_name, gf.gift_description, gf.estimated_value
       FROM gift_photos ph
       JOIN guests g ON g.id = ph.guest_id
       JOIN gifts gf ON gf.id = ph.gift_id
       WHERE ph.wedding_id = ?
       ORDER BY ph.created_at DESC`
    )
    .all(weddingId) as Array<Record<string, unknown>>;

  const filtered =
    guestFilter === 'all' ? photos : photos.filter((p) => p.guest_id === guestFilter);

  res.json({ photos: filtered });
});

router.patch(
  '/:weddingId/payments/:paymentId/status',
  requireAuth,
  requireWeddingAccess('admin'),
  async (req, res) => {
    const weddingId = String(req.params.weddingId);
    const paymentId = String(req.params.paymentId);
    const nextStatus = String(req.body?.status || '').toLowerCase();

    if (nextStatus !== 'verified' && nextStatus !== 'failed') {
      res.status(400).json({ error: 'Status must be either verified or failed.' });
      return;
    }

    const existing = db
      .prepare('SELECT id, gift_id FROM payments WHERE id = ? AND wedding_id = ?')
      .get(paymentId, weddingId) as { id: string; gift_id: string } | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Payment record not found.' });
      return;
    }

    const verifiedAt = nextStatus === 'verified' ? new Date().toISOString() : null;
    db.prepare('UPDATE payments SET status = ?, verified_at = ? WHERE id = ?').run(
      nextStatus,
      verifiedAt,
      paymentId
    );
    db.prepare('UPDATE gifts SET status = ? WHERE id = ?').run(nextStatus, existing.gift_id);

    if (isSupabaseConfigured && supabaseAdmin) {
      await supabaseAdmin
        .from('payments')
        .update({ status: nextStatus, verified_at: verifiedAt })
        .eq('id', paymentId);
      await supabaseAdmin.from('gifts').update({ status: nextStatus }).eq('id', existing.gift_id);
      invalidateWeddingHydration(weddingId);
    }

    res.json({ ok: true, status: nextStatus });
  }
);

router.post('/:weddingId/notifications/read', requireAuth, requireWeddingAccess('viewer'), async (req, res) => {
  const weddingId = String(req.params.weddingId);
  db.prepare('UPDATE notifications SET is_read = 1 WHERE wedding_id = ?').run(weddingId);
  await syncUpdate('notifications', { is_read: true }, { wedding_id: weddingId });
  invalidateWeddingHydration(weddingId);
  res.json({ ok: true });
});

export default router;
