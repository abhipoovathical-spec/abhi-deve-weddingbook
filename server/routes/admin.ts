import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/database.js';
import { isRazorpayConfigured, isSupabaseConfigured } from '../config/env.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';

const router = Router();

// NOTE: All endpoints in this router intentionally restrict private guest details (guest names,
// phone numbers, addresses, or individual gift breakdowns) so platform admins monitor platform
// health, subscriptions, and issues without unrestricted access to private wedding records.

router.use(requireAuth, requireAdmin);

router.get('/overview', (_req, res) => {
  const totals = db
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM weddings) AS totalWeddings,
        (SELECT COUNT(*) FROM weddings WHERE status = 'active') AS activeWeddings,
        (SELECT COUNT(*) FROM users) AS totalUsers,
        (SELECT COUNT(*) FROM guests) AS totalGuestSubmissions,
        (SELECT COUNT(*) FROM payments WHERE status = 'verified') AS totalVerifiedPayments,
        (SELECT COUNT(*) FROM reported_issues WHERE status != 'resolved') AS openIssues,
        (SELECT COALESCE(SUM(amount_inr), 0) FROM subscriptions WHERE status = 'active') AS subscriptionRevenueInr`
    )
    .get();

  res.json({
    totals,
    integrations: {
      razorpay: isRazorpayConfigured ? 'live_configured' : 'test_simulation_unconfigured',
      supabase: isSupabaseConfigured ? 'connected' : 'local_sqlite_active',
    },
  });
});

router.get('/weddings', (_req, res) => {
  const weddings = db
    .prepare(
      `SELECT
         w.id, w.wedding_code, w.slug, w.bride_name, w.groom_name, w.wedding_date,
         w.city, w.subscription_tier, w.status, w.is_demo, w.created_at,
         u.email AS owner_email,
         s.id AS subscription_id, s.plan_name, s.amount_inr, s.status AS subscription_status,
         (SELECT COUNT(*) FROM guests g WHERE g.wedding_id = w.id) AS submission_count
       FROM weddings w
       JOIN users u ON u.id = w.owner_user_id
       LEFT JOIN subscriptions s ON s.wedding_id = w.id
       ORDER BY w.created_at DESC`
    )
    .all();

  res.json({ weddings });
});

router.patch('/weddings/:weddingId/status', (req, res) => {
  const schema = z.object({
    status: z.enum(['active', 'suspended', 'archived']),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid status' });
    return;
  }

  db.prepare("UPDATE weddings SET status = ?, updated_at = datetime('now') WHERE id = ?").run(
    parsed.data.status,
    String(req.params.weddingId)
  );
  res.json({ ok: true });
});

router.patch('/subscriptions/:subscriptionId', (req, res) => {
  const schema = z.object({
    planName: z.enum(['starter', 'royal', 'heritage']),
    status: z.enum(['trial', 'active', 'past_due', 'cancelled']),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid subscription update' });
    return;
  }

  const prices = { starter: 0, royal: 1999, heritage: 4999 };
  const sub = db
    .prepare('SELECT wedding_id FROM subscriptions WHERE id = ?')
    .get(String(req.params.subscriptionId)) as { wedding_id: string } | undefined;

  if (!sub) {
    res.status(404).json({ error: 'Subscription not found' });
    return;
  }

  db.prepare(`
    UPDATE subscriptions SET plan_name = ?, amount_inr = ?, status = ? WHERE id = ?
  `).run(
    parsed.data.planName,
    prices[parsed.data.planName],
    parsed.data.status,
    String(req.params.subscriptionId)
  );

  db.prepare('UPDATE weddings SET subscription_tier = ? WHERE id = ?').run(
    parsed.data.planName,
    sub.wedding_id
  );

  res.json({ ok: true });
});

router.get('/issues', (_req, res) => {
  const issues = db
    .prepare(
      `SELECT ri.*, w.wedding_code
       FROM reported_issues ri
       LEFT JOIN weddings w ON w.id = ri.wedding_id
       ORDER BY ri.created_at DESC`
    )
    .all();
  res.json({ issues });
});

router.patch('/issues/:issueId', (req, res) => {
  const schema = z.object({
    status: z.enum(['open', 'in_review', 'resolved']),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid issue status' });
    return;
  }
  db.prepare('UPDATE reported_issues SET status = ? WHERE id = ?').run(
    parsed.data.status,
    String(req.params.issueId)
  );
  res.json({ ok: true });
});

export default router;
