import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { db, generateId } from '../db/database.js';
import { isGeminiConfigured, isSupabaseConfigured } from '../config/env.js';
import {
  SUPER_ADMIN_EMAIL,
  isSuperAdminUser,
  requireAdmin,
  requireAuth,
  requireSuperAdmin,
  AuthedRequest,
} from '../middleware/auth.js';
import { supabaseAdmin } from '../services/supabase.js';
import {
  clearAllUserData,
  hydrateAdminTables,
  invalidateAdminHydration,
  syncDelete,
  syncUpdate,
  syncUpsert,
} from '../services/supabaseSync.js';
import {
  validateEmailAuthenticity,
  validatePhoneAuthenticity,
} from '../utils/validators.js';

const router = Router();

// NOTE: All endpoints in this router intentionally restrict private guest details (guest names,
// phone numbers, addresses, or individual gift breakdowns) so platform admins monitor platform
// health, subscriptions, and issues without unrestricted access to private wedding records.

router.use(requireAuth, requireAdmin);

router.get('/overview', async (req: AuthedRequest, res) => {
  await hydrateAdminTables();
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
    isSuperAdmin: isSuperAdminUser(req.user),
    integrations: {
      aiUpiOcr: isGeminiConfigured ? 'gemini_ocr_active' : 'gemini_key_missing',
      supabase: isSupabaseConfigured ? 'connected' : 'local_sqlite_active',
    },
  });
});

router.get('/weddings', async (_req, res) => {
  await hydrateAdminTables();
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

router.patch('/weddings/:weddingId/status', async (req, res) => {
  const schema = z.object({
    status: z.enum(['active', 'suspended', 'archived']),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid status' });
    return;
  }

  const weddingId = String(req.params.weddingId);
  db.prepare("UPDATE weddings SET status = ?, updated_at = datetime('now') WHERE id = ?").run(
    parsed.data.status,
    weddingId
  );
  await syncUpdate(
    'weddings',
    { status: parsed.data.status, updated_at: new Date().toISOString() },
    { id: weddingId }
  );
  res.json({ ok: true });
});

router.patch('/subscriptions/:subscriptionId', async (req, res) => {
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
  const subscriptionId = String(req.params.subscriptionId);
  const sub = db
    .prepare('SELECT wedding_id FROM subscriptions WHERE id = ?')
    .get(subscriptionId) as { wedding_id: string } | undefined;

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
    subscriptionId
  );

  db.prepare('UPDATE weddings SET subscription_tier = ? WHERE id = ?').run(
    parsed.data.planName,
    sub.wedding_id
  );

  await syncUpdate(
    'subscriptions',
    {
      plan_name: parsed.data.planName,
      amount_inr: prices[parsed.data.planName],
      status: parsed.data.status,
    },
    { id: subscriptionId }
  );
  await syncUpdate(
    'weddings',
    { subscription_tier: parsed.data.planName, updated_at: new Date().toISOString() },
    { id: sub.wedding_id }
  );

  res.json({ ok: true });
});

router.get('/issues', async (_req, res) => {
  await hydrateAdminTables();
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

router.patch('/issues/:issueId', async (req, res) => {
  const schema = z.object({
    status: z.enum(['open', 'in_review', 'resolved']),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid issue status' });
    return;
  }
  const issueId = String(req.params.issueId);
  db.prepare('UPDATE reported_issues SET status = ? WHERE id = ?').run(
    parsed.data.status,
    issueId
  );
  await syncUpdate('reported_issues', { status: parsed.data.status }, { id: issueId });
  res.json({ ok: true });
});

// =============================================================================
// SUPER ADMIN ONLY: Sub-Admin Management & Database Reset
// =============================================================================

router.get('/sub-admins', requireSuperAdmin, async (_req, res) => {
  await hydrateAdminTables();
  const admins = db
    .prepare(
      `SELECT id, full_name, email, mobile, role, is_active, created_at
       FROM users
       WHERE role IN ('admin', 'sub_admin')
       ORDER BY CASE WHEN role = 'admin' THEN 0 ELSE 1 END, created_at DESC`
    )
    .all();
  res.json({ admins });
});

router.post('/sub-admins', requireSuperAdmin, async (req, res) => {
  const schema = z.object({
    fullName: z.string().trim().min(2, 'Full name is required').max(100),
    email: z.string().trim().email('Valid email address is required'),
    mobile: z
      .string()
      .trim()
      .regex(/^[0-9+\-\s]{10,15}$/, 'Valid 10-digit mobile number is required'),
    password: z.string().min(8, 'Password must be at least 8 characters'),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid sub-admin details' });
    return;
  }

  const emailCheck = await validateEmailAuthenticity(parsed.data.email);
  if (!emailCheck.ok) {
    res.status(400).json({ error: emailCheck.error });
    return;
  }
  const phoneCheck = validatePhoneAuthenticity(parsed.data.mobile, true);
  if (!phoneCheck.ok) {
    res.status(400).json({ error: phoneCheck.error });
    return;
  }

  const normalizedEmail = emailCheck.normalized;
  const normalizedMobile = phoneCheck.normalized;

  if (normalizedEmail === SUPER_ADMIN_EMAIL) {
    res.status(400).json({ error: 'The Super Admin account cannot be modified or duplicated.' });
    return;
  }

  const existing = db
    .prepare('SELECT id, role FROM users WHERE LOWER(email) = ? OR mobile = ?')
    .get(normalizedEmail, normalizedMobile) as { id: string; role: string } | undefined;

  if (existing) {
    res.status(409).json({ error: 'An account with this email or mobile number already exists.' });
    return;
  }

  const passwordHash = bcrypt.hashSync(parsed.data.password, 10);
  const fullName = parsed.data.fullName;

  let authUid: string | null = null;
  if (isSupabaseConfigured && supabaseAdmin) {
    const { data: createdAuth } = await supabaseAdmin.auth.admin
      .createUser({
        email: normalizedEmail,
        password: parsed.data.password,
        email_confirm: true,
        user_metadata: {
          full_name: fullName,
          bride_name: 'Sub',
          groom_name: 'Admin',
          mobile: normalizedMobile,
          role: 'sub_admin',
        },
      })
      .catch(() => ({ data: { user: null } }));

    authUid = createdAuth?.user?.id || null;
  }

  let userId = authUid || generateId('user');

  if (isSupabaseConfigured && supabaseAdmin) {
    const syncRes = await syncUpsert(
      'users',
      {
        id: userId,
        auth_uid: authUid || userId,
        bride_name: 'Sub',
        groom_name: 'Admin',
        full_name: fullName,
        email: normalizedEmail,
        mobile: normalizedMobile,
        password_hash: authUid ? '__SUPABASE_AUTH__' : passwordHash,
        role: 'sub_admin',
        is_active: true,
      },
      { onConflict: 'email' }
    );
    if (!syncRes.ok) {
      if (authUid) {
        await supabaseAdmin.auth.admin.deleteUser(authUid).catch(() => undefined);
      }
      res.status(500).json({ error: 'Unable to save sub-admin account to database.' });
      return;
    }
    const { data: savedRow } = await supabaseAdmin
      .from('users')
      .select('id')
      .ilike('email', normalizedEmail)
      .maybeSingle();
    if (savedRow?.id) userId = String(savedRow.id);
    invalidateAdminHydration();
  }

  db.prepare(
    `INSERT OR REPLACE INTO users (id, bride_name, groom_name, full_name, email, mobile, password_hash, role, is_active)
     VALUES (?, 'Sub', 'Admin', ?, ?, ?, ?, 'sub_admin', 1)`
  ).run(userId, fullName, normalizedEmail, normalizedMobile, passwordHash);

  const created = db
    .prepare('SELECT id, full_name, email, mobile, role, is_active, created_at FROM users WHERE id = ?')
    .get(userId);
  res.status(201).json({ subAdmin: created });
});

router.patch('/sub-admins/:userId/status', requireSuperAdmin, async (req, res) => {
  const userId = String(req.params.userId);
  const isActive = Boolean(req.body?.isActive);

  const target = db
    .prepare('SELECT id, email, role FROM users WHERE id = ?')
    .get(userId) as { id: string; email: string; role: string } | undefined;

  if (!target || target.role !== 'sub_admin' || target.email.toLowerCase() === SUPER_ADMIN_EMAIL) {
    res.status(403).json({ error: 'Only Sub-Admin accounts can be toggled.' });
    return;
  }

  db.prepare("UPDATE users SET is_active = ?, updated_at = datetime('now') WHERE id = ?").run(
    isActive ? 1 : 0,
    userId
  );
  await syncUpdate(
    'users',
    { is_active: isActive, updated_at: new Date().toISOString() },
    { id: userId }
  );
  invalidateAdminHydration();

  res.json({ ok: true, is_active: isActive });
});

router.delete('/sub-admins/:userId', requireSuperAdmin, async (req, res) => {
  const userId = String(req.params.userId);
  const target = db
    .prepare('SELECT id, email, role FROM users WHERE id = ?')
    .get(userId) as { id: string; email: string; role: string } | undefined;

  if (!target) {
    res.status(404).json({ error: 'Sub-Admin not found.' });
    return;
  }
  if (target.role !== 'sub_admin' || target.email.toLowerCase() === SUPER_ADMIN_EMAIL) {
    res.status(403).json({ error: 'Super Admin cannot be deleted.' });
    return;
  }

  db.prepare('DELETE FROM users WHERE id = ?').run(userId);
  await syncDelete('users', { id: userId });

  if (isSupabaseConfigured && supabaseAdmin) {
    const { data: authList } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    const match = authList?.users?.find(
      (u) => (u.email || '').toLowerCase() === target.email.toLowerCase()
    );
    if (match) {
      await supabaseAdmin.auth.admin.deleteUser(match.id).catch(() => undefined);
    }
    invalidateAdminHydration();
  }

  res.json({ ok: true });
});

router.post('/clear-user-data', requireSuperAdmin, async (req, res) => {
  const keepSubAdmins = req.body?.keepSubAdmins !== false;
  const result = await clearAllUserData({ keepSubAdmins });
  res.json({ ok: true, ...result });
});

export default router;
