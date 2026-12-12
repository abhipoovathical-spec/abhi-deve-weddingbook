import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { z } from 'zod';
import { db, generateId } from '../db/database.js';
import {
  validateEmailAuthenticity,
  validatePhoneAuthenticity,
} from '../utils/validators.js';
import {
  AuthedRequest,
  clearSessionCookie,
  requireAuth,
  setSessionCookie,
  signSessionToken,
} from '../middleware/auth.js';

const router = Router();

const registerSchema = z
  .object({
    brideName: z.string().trim().min(2, "Bride's name is required").max(80),
    groomName: z.string().trim().min(2, "Groom's name is required").max(80),
    email: z.string().trim().email('Enter a valid email address'),
    mobile: z
      .string()
      .trim()
      .regex(/^[0-9+\-\s]{10,15}$/, 'Enter a valid 10-digit mobile number'),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

const loginSchema = z.object({
  identifier: z.string().trim().min(3, 'Email or mobile number is required'),
  password: z.string().min(1, 'Password is required'),
});

router.post('/register', async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data' });
    return;
  }

  const { brideName, groomName, email, mobile, password } = parsed.data;

  const emailCheck = await validateEmailAuthenticity(email);
  if (!emailCheck.ok) {
    res.status(400).json({ error: emailCheck.error });
    return;
  }

  const phoneCheck = validatePhoneAuthenticity(mobile, true);
  if (!phoneCheck.ok) {
    res.status(400).json({ error: phoneCheck.error });
    return;
  }

  const normalizedEmail = emailCheck.normalized;
  const normalizedMobile = phoneCheck.normalized;

  const existing = db
    .prepare('SELECT id FROM users WHERE LOWER(email) = ? OR mobile = ?')
    .get(normalizedEmail, normalizedMobile);

  if (existing) {
    res.status(409).json({ error: 'An account with this email or mobile number already exists.' });
    return;
  }

  const userId = generateId('user');
  const passwordHash = bcrypt.hashSync(password, 10);
  const fullName = `${groomName} & ${brideName}`;

  db.prepare(`
    INSERT INTO users (id, bride_name, groom_name, full_name, email, mobile, password_hash, role)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'couple')
  `).run(userId, brideName, groomName, fullName, normalizedEmail, normalizedMobile, passwordHash);

  // Link any pending family member invitations for this email
  db.prepare(`
    UPDATE wedding_members SET user_id = ? WHERE LOWER(invited_email) = ? AND user_id IS NULL
  `).run(userId, normalizedEmail);

  const authUser = {
    id: userId,
    email: normalizedEmail,
    mobile: normalizedMobile,
    role: 'couple' as const,
    bride_name: brideName,
    groom_name: groomName,
    full_name: fullName,
  };

  const token = signSessionToken(authUser);
  setSessionCookie(res, token);

  res.status(201).json({ user: authUser, hasWedding: false });
});

router.post('/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid credentials' });
    return;
  }

  const { identifier, password } = parsed.data;
  const clean = identifier.trim();
  const normalizedEmail = clean.toLowerCase();
  const normalizedMobile = clean.replace(/\s+/g, '');

  const user = db
    .prepare(
      `SELECT id, bride_name, groom_name, full_name, email, mobile, password_hash, role, is_active
       FROM users WHERE LOWER(email) = ? OR mobile = ?`
    )
    .get(normalizedEmail, normalizedMobile) as
    | {
        id: string;
        bride_name: string;
        groom_name: string;
        full_name: string;
        email: string;
        mobile: string;
        password_hash: string;
        role: 'couple' | 'family_admin' | 'family_viewer' | 'admin';
        is_active: number;
      }
    | undefined;

  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    res.status(401).json({ error: 'Invalid email/mobile or password.' });
    return;
  }

  if (!user.is_active) {
    res.status(403).json({ error: 'This account has been suspended. Contact support.' });
    return;
  }

  // Link any pending family invites on login
  db.prepare(`
    UPDATE wedding_members SET user_id = ? WHERE LOWER(invited_email) = ? AND user_id IS NULL
  `).run(user.id, user.email.toLowerCase());

  const authUser = {
    id: user.id,
    email: user.email,
    mobile: user.mobile,
    role: user.role,
    bride_name: user.bride_name,
    groom_name: user.groom_name,
    full_name: user.full_name,
  };

  const token = signSessionToken(authUser);
  setSessionCookie(res, token);

  const weddings = getAccessibleWeddings(user.id, user.email, user.role);
  res.json({ user: authUser, weddings });
});

router.post('/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const weddings = getAccessibleWeddings(user.id, user.email, user.role);
  res.json({ user, weddings });
});

router.post('/forgot-password', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!email) {
    res.status(400).json({ error: 'Please provide your registered email address.' });
    return;
  }

  const user = db
    .prepare('SELECT id, email FROM users WHERE LOWER(email) = ?')
    .get(email) as { id: string; email: string } | undefined;

  if (!user) {
    // Do not leak user existence in production, return generic confirmation
    res.json({
      message:
        'If an account exists for that email, a password reset link has been generated.',
    });
    return;
  }

  const token = crypto.randomBytes(24).toString('hex');
  db.prepare(`
    INSERT INTO password_resets (id, user_id, token, expires_at)
    VALUES (?, ?, ?, datetime('now', '+1 hour'))
  `).run(generateId('rst'), user.id, token);

  res.json({
    message: 'Password reset token generated. Use the reset token below (SMTP not configured in local mode).',
    devResetToken: token,
  });
});

router.post('/reset-password', (req, res) => {
  const schema = z.object({
    token: z.string().min(10),
    newPassword: z.string().min(8, 'Password must be at least 8 characters'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reset request' });
    return;
  }

  const resetRow = db
    .prepare(
      `SELECT id, user_id FROM password_resets
       WHERE token = ? AND used = 0 AND expires_at > datetime('now')`
    )
    .get(parsed.data.token) as { id: string; user_id: string } | undefined;

  if (!resetRow) {
    res.status(400).json({ error: 'Reset token is invalid or has expired.' });
    return;
  }

  const hash = bcrypt.hashSync(parsed.data.newPassword, 10);
  db.prepare('UPDATE users SET password_hash = ?, updated_at = datetime(\'now\') WHERE id = ?').run(
    hash,
    resetRow.user_id
  );
  db.prepare('UPDATE password_resets SET used = 1 WHERE id = ?').run(resetRow.id);

  res.json({ message: 'Password updated successfully. You may now log in.' });
});

export function getAccessibleWeddings(userId: string, email: string, role?: string) {
  if (role === 'admin') {
    return db
      .prepare(`SELECT w.*, 'owner' AS access_role FROM weddings w ORDER BY w.created_at DESC`)
      .all();
  }
  return db
    .prepare(
      `SELECT DISTINCT w.*,
        CASE WHEN w.owner_user_id = ? THEN 'owner' ELSE wm.role END AS access_role
       FROM weddings w
       LEFT JOIN wedding_members wm
         ON wm.wedding_id = w.id AND wm.status = 'active'
         AND (wm.user_id = ? OR LOWER(wm.invited_email) = LOWER(?))
       WHERE w.owner_user_id = ?
          OR (wm.id IS NOT NULL)
       ORDER BY w.created_at DESC`
    )
    .all(userId, userId, email, userId);
}

export default router;
