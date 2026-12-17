import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { z } from 'zod';
import { db, generateId } from '../db/database.js';
import { isSupabaseConfigured } from '../config/env.js';
import { supabaseAdmin, supabaseAuth } from '../services/supabase.js';
import {
  ensureUserInSupabase,
  hydrateUserWeddingsFromSupabase,
  syncUpdate,
  syncUpsert,
} from '../services/supabaseSync.js';
import { sendPasswordResetOtp } from '../services/mailer.js';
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

  let existing = db
    .prepare('SELECT id FROM users WHERE LOWER(email) = ? OR mobile = ?')
    .get(normalizedEmail, normalizedMobile);

  if (!existing && isSupabaseConfigured && supabaseAdmin) {
    const [{ data: byEmail }, { data: byMobile }] = await Promise.all([
      supabaseAdmin.from('users').select('id').ilike('email', normalizedEmail).maybeSingle(),
      supabaseAdmin.from('users').select('id').eq('mobile', normalizedMobile).maybeSingle(),
    ]);
    existing = byEmail || byMobile || undefined;
  }

  if (existing) {
    res.status(409).json({ error: 'An account with this email or mobile number already exists.' });
    return;
  }

  const passwordHash = bcrypt.hashSync(password, 10);
  const fullName = `${groomName} & ${brideName}`;

  let supabaseSession: { access_token: string; refresh_token: string } | null = null;
  let authUid: string | null = null;

  // Create Supabase Auth user first so users.id matches auth.users.id across cold starts
  let createdAuthInThisRequest = false;
  if (isSupabaseConfigured && supabaseAdmin) {
    const { data: createdAuth, error: createAuthErr } = await supabaseAdmin.auth.admin.createUser({
      email: normalizedEmail,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
        bride_name: brideName,
        groom_name: groomName,
        mobile: normalizedMobile,
        role: 'couple',
      },
    });

    if (createAuthErr) {
      console.warn('Supabase auth.createUser warning:', createAuthErr.message);
      // Recover if a stale auth.users row exists for this email without a public.users profile
      const { data: listed } = await supabaseAdmin.auth.admin
        .listUsers({ page: 1, perPage: 1000 })
        .catch(() => ({ data: { users: [] } }));
      const staleAuth = listed?.users?.find(
        (au) => (au.email || '').toLowerCase() === normalizedEmail
      );
      if (staleAuth?.id) {
        authUid = staleAuth.id;
        await supabaseAdmin.auth.admin
          .updateUserById(staleAuth.id, {
            password,
            email_confirm: true,
            user_metadata: {
              full_name: fullName,
              bride_name: brideName,
              groom_name: groomName,
              mobile: normalizedMobile,
              role: 'couple',
            },
          })
          .catch(() => undefined);
      }
    } else if (createdAuth?.user?.id) {
      authUid = createdAuth.user.id;
      createdAuthInThisRequest = true;
    }

    if (supabaseAuth) {
      const { data: signInData } = await supabaseAuth.auth
        .signInWithPassword({ email: normalizedEmail, password })
        .catch(() => ({ data: { session: null } }));
      if (signInData?.session) {
        supabaseSession = {
          access_token: signInData.session.access_token,
          refresh_token: signInData.session.refresh_token,
        };
        if (!authUid && signInData.user?.id) {
          authUid = signInData.user.id;
        }
      }
    }
  }

  let userId = authUid || generateId('user');

  if (isSupabaseConfigured && supabaseAdmin) {
    const syncRes = await syncUpsert(
      'users',
      {
        id: userId,
        auth_uid: authUid || userId,
        bride_name: brideName,
        groom_name: groomName,
        full_name: fullName,
        email: normalizedEmail,
        mobile: normalizedMobile,
        password_hash: passwordHash,
        role: 'couple',
        is_active: true,
      },
      { onConflict: 'email' }
    );
    if (!syncRes.ok) {
      if (createdAuthInThisRequest && authUid) {
        await supabaseAdmin.auth.admin.deleteUser(authUid).catch(() => undefined);
      }
      res.status(500).json({ error: 'Unable to save account to database. Please try again.' });
      return;
    }
    const { data: savedRow } = await supabaseAdmin
      .from('users')
      .select('id')
      .ilike('email', normalizedEmail)
      .maybeSingle();
    if (savedRow?.id) userId = String(savedRow.id);
  }

  db.prepare(`
    INSERT OR REPLACE INTO users (id, bride_name, groom_name, full_name, email, mobile, password_hash, role, is_active)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'couple', 1)
  `).run(userId, brideName, groomName, fullName, normalizedEmail, normalizedMobile, passwordHash);

  // Link any pending family member invitations for this email
  db.prepare(`
    UPDATE wedding_members SET user_id = ? WHERE LOWER(invited_email) = ? AND user_id IS NULL
  `).run(userId, normalizedEmail);
  await syncUpdate('wedding_members', { user_id: userId }, { invited_email: normalizedEmail });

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

  res.status(201).json({ user: authUser, token, supabaseSession, hasWedding: false });
});

router.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid credentials' });
    return;
  }

  const { identifier, password } = parsed.data;
  const clean = identifier.trim();
  const normalizedEmail = clean.toLowerCase();
  const rawMobile = clean.replace(/\s+/g, '');
  const digitsOnly = rawMobile.replace(/\D/g, '');
  const normalizedMobile =
    digitsOnly.length === 12 && digitsOnly.startsWith('91')
      ? digitsOnly.slice(2)
      : digitsOnly.length === 11 && digitsOnly.startsWith('0')
      ? digitsOnly.slice(1)
      : rawMobile;

  let user = db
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
        role: 'couple' | 'family_admin' | 'family_viewer' | 'sub_admin' | 'admin';
        is_active: number;
      }
    | undefined;

  // Hydrate from Supabase if missing in local/ephemeral SQLite
  if (!user && isSupabaseConfigured && supabaseAdmin) {
    let sbUser: Record<string, unknown> | null = null;
    if (normalizedEmail.includes('@')) {
      const { data } = await supabaseAdmin
        .from('users')
        .select('id, bride_name, groom_name, full_name, email, mobile, password_hash, role, is_active')
        .ilike('email', normalizedEmail)
        .maybeSingle();
      sbUser = (data as Record<string, unknown> | null) || null;
    } else {
      const { data } = await supabaseAdmin
        .from('users')
        .select('id, bride_name, groom_name, full_name, email, mobile, password_hash, role, is_active')
        .eq('mobile', normalizedMobile)
        .maybeSingle();
      sbUser = (data as Record<string, unknown> | null) || null;
    }

    if (sbUser) {
      const hydrated = {
        id: String(sbUser.id),
        bride_name: String(sbUser.bride_name || 'Bride'),
        groom_name: String(sbUser.groom_name || 'Groom'),
        full_name: String(sbUser.full_name || 'Couple'),
        email: String(sbUser.email).toLowerCase(),
        mobile: String(sbUser.mobile || normalizedMobile),
        password_hash: String(sbUser.password_hash || ''),
        role: (sbUser.role || 'couple') as 'couple' | 'family_admin' | 'family_viewer' | 'sub_admin' | 'admin',
        is_active: sbUser.is_active === false ? 0 : 1,
      };
      db.prepare(
        `INSERT INTO users
         (id, bride_name, groom_name, full_name, email, mobile, password_hash, role, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           bride_name = excluded.bride_name,
           groom_name = excluded.groom_name,
           full_name = excluded.full_name,
           email = excluded.email,
           mobile = excluded.mobile,
           password_hash = excluded.password_hash,
           role = excluded.role,
           is_active = excluded.is_active`
      ).run(
        hydrated.id,
        hydrated.bride_name,
        hydrated.groom_name,
        hydrated.full_name,
        hydrated.email,
        hydrated.mobile,
        hydrated.password_hash,
        hydrated.role,
        hydrated.is_active
      );
      user = hydrated;
    }
  }

  let authenticated = false;
  let emailUnconfirmedError = false;
  let supabaseSession: { access_token: string; refresh_token: string } | null = null;
  if (isSupabaseConfigured && supabaseAuth && (!user || user.email)) {
    const emailToSign = (user ? user.email : normalizedEmail).trim().toLowerCase();
    if (emailToSign.includes('@')) {
      const { data: sbAuthData, error: sbAuthErr } = await supabaseAuth.auth.signInWithPassword({
        email: emailToSign,
        password,
      });
      if (sbAuthErr?.message?.toLowerCase().includes('email not confirmed')) {
        emailUnconfirmedError = true;
      }
      if (!sbAuthErr && sbAuthData?.user) {
        authenticated = true;
        if (sbAuthData.session) {
          supabaseSession = {
            access_token: sbAuthData.session.access_token,
            refresh_token: sbAuthData.session.refresh_token,
          };
        }
        if (!user) {
          const meta = (sbAuthData.user.user_metadata || {}) as Record<string, string>;
          const hydratedEmail = (sbAuthData.user.email || emailToSign).toLowerCase();
          const hydratedMobile = meta.mobile || `90${Date.now().toString().slice(-8)}`;
          const canonicalId = await ensureUserInSupabase({
            id: sbAuthData.user.id,
            auth_uid: sbAuthData.user.id,
            email: hydratedEmail,
            mobile: hydratedMobile,
            role: meta.role || 'couple',
            bride_name: meta.bride_name || 'Bride',
            groom_name: meta.groom_name || 'Groom',
            full_name: meta.full_name || 'Couple',
          });
          const hydrated = {
            id: canonicalId,
            bride_name: meta.bride_name || 'Bride',
            groom_name: meta.groom_name || 'Groom',
            full_name: meta.full_name || 'Couple',
            email: hydratedEmail,
            mobile: hydratedMobile,
            password_hash: '__SUPABASE_AUTH__',
            role: (meta.role as 'couple' | 'family_admin' | 'family_viewer' | 'sub_admin' | 'admin') || 'couple',
            is_active: 1,
          };
          db.prepare(
            `INSERT OR IGNORE INTO users
             (id, bride_name, groom_name, full_name, email, mobile, password_hash, role, is_active)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`
          ).run(
            hydrated.id,
            hydrated.bride_name,
            hydrated.groom_name,
            hydrated.full_name,
            hydrated.email,
            hydrated.mobile,
            hydrated.password_hash,
            hydrated.role
          );
          user = hydrated;
        }
      }
    }
  }

  if (!user) {
    if (emailUnconfirmedError) {
      res.status(403).json({
        error:
          'Your email address has not been confirmed yet. Please verify your email or reset your password.',
      });
      return;
    }
    res.status(401).json({ error: 'Invalid email/mobile or password.' });
    return;
  }

  let legacyAuthUid: string | null = null;
  // Legacy fallback only if user has not switched to Supabase Auth password reset
  if (!authenticated && user.password_hash !== '__SUPABASE_AUTH__') {
    if (user.password_hash && bcrypt.compareSync(password, user.password_hash)) {
      authenticated = true;
      // Lazily ensure legacy user exists in Supabase Auth for future recovery & session persistence
      if (isSupabaseConfigured && supabaseAdmin) {
        const { data: legacyCreated } = await supabaseAdmin.auth.admin
          .createUser({
            email: user.email,
            password,
            email_confirm: true,
            user_metadata: {
              full_name: user.full_name,
              bride_name: user.bride_name,
              groom_name: user.groom_name,
              mobile: user.mobile,
              role: user.role,
            },
          })
          .catch(() => ({ data: { user: null } }));
        legacyAuthUid = legacyCreated?.user?.id || null;

        if (supabaseAuth && !supabaseSession) {
          const { data: signData } = await supabaseAuth.auth
            .signInWithPassword({ email: user.email.toLowerCase(), password })
            .catch(() => ({ data: { session: null } }));
          if (signData?.session) {
            supabaseSession = {
              access_token: signData.session.access_token,
              refresh_token: signData.session.refresh_token,
            };
            if (!legacyAuthUid && signData.user?.id) {
              legacyAuthUid = signData.user.id;
            }
          }
        }
      }
    }
  }

  if (!authenticated) {
    if (emailUnconfirmedError) {
      res.status(403).json({
        error:
          'Your email address has not been confirmed yet. Please verify your email or reset your password.',
      });
      return;
    }
    res.status(401).json({ error: 'Invalid email/mobile or password.' });
    return;
  }

  if (!user.is_active) {
    res.status(403).json({ error: 'This account has been suspended. Contact support.' });
    return;
  }

  let canonicalUserId = user.id;

  // Ensure user's latest profile & password hash are permanently persisted in Supabase on login
  if (isSupabaseConfigured && supabaseAdmin) {
    const hashToPersist =
      user.password_hash && user.password_hash !== '__SUPABASE_AUTH__'
        ? user.password_hash
        : bcrypt.hashSync(password, 10);
    const { data: existingSb } = await supabaseAdmin
      .from('users')
      .select('id, auth_uid')
      .ilike('email', user.email.toLowerCase())
      .maybeSingle();

    if (existingSb?.id) {
      canonicalUserId = String(existingSb.id);
      const updRes = await syncUpdate(
        'users',
        {
          bride_name: user.bride_name,
          groom_name: user.groom_name,
          full_name: user.full_name,
          mobile: user.mobile,
          password_hash: hashToPersist,
          role: user.role,
          is_active: true,
          ...(legacyAuthUid && !existingSb.auth_uid ? { auth_uid: legacyAuthUid } : {}),
          updated_at: new Date().toISOString(),
        },
        { id: canonicalUserId }
      );
      if (!updRes.ok) {
        res.status(500).json({ error: 'Unable to sync account record in database. Please try again.' });
        return;
      }
    } else {
      const upsRes = await syncUpsert(
        'users',
        {
          id: canonicalUserId,
          auth_uid: legacyAuthUid || canonicalUserId,
          bride_name: user.bride_name,
          groom_name: user.groom_name,
          full_name: user.full_name,
          email: user.email.toLowerCase(),
          mobile: user.mobile,
          password_hash: hashToPersist,
          role: user.role,
          is_active: true,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'email' }
      );
      if (!upsRes.ok) {
        res.status(500).json({ error: 'Unable to save couple account permanently in database.' });
        return;
      }
      const { data: savedSb } = await supabaseAdmin
        .from('users')
        .select('id')
        .ilike('email', user.email.toLowerCase())
        .maybeSingle();
      if (savedSb?.id) canonicalUserId = String(savedSb.id);
    }

    if (canonicalUserId !== user.id) {
      db.prepare(
        `INSERT OR REPLACE INTO users
         (id, bride_name, groom_name, full_name, email, mobile, password_hash, role, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`
      ).run(
        canonicalUserId,
        user.bride_name,
        user.groom_name,
        user.full_name,
        user.email.toLowerCase(),
        user.mobile,
        hashToPersist,
        user.role
      );
    }
  }

  // Link any pending family invites on login
  db.prepare(`
    UPDATE wedding_members SET user_id = ? WHERE LOWER(invited_email) = ? AND user_id IS NULL
  `).run(canonicalUserId, user.email.toLowerCase());
  await syncUpdate('wedding_members', { user_id: canonicalUserId }, { invited_email: user.email.toLowerCase() });

  const authUser = {
    id: canonicalUserId,
    email: user.email,
    mobile: user.mobile,
    role: user.role,
    bride_name: user.bride_name,
    groom_name: user.groom_name,
    full_name: user.full_name,
  };

  const token = signSessionToken(authUser);
  setSessionCookie(res, token);

  const weddings = await hydrateAndGetWeddings(canonicalUserId, user.email, user.role);
  res.json({ user: authUser, token, supabaseSession, weddings });
});

router.post('/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

router.get('/me', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.user!;
  const weddings = await hydrateAndGetWeddings(user.id, user.email, user.role);
  const refreshedToken = signSessionToken(user);
  setSessionCookie(res, refreshedToken);
  res.json({ user, weddings, token: refreshedToken });
});

router.post('/prepare-recovery', async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Please enter a valid registered email address.' });
    return;
  }

  let user = db
    .prepare('SELECT id, email, full_name, role FROM users WHERE LOWER(email) = ?')
    .get(email) as { id: string; email: string; full_name: string; role: string } | undefined;

  if (!user && isSupabaseConfigured && supabaseAdmin) {
    const { data: sbUser } = await supabaseAdmin
      .from('users')
      .select('id, email, full_name, role')
      .eq('email', email)
      .maybeSingle();
    if (sbUser) {
      user = {
        id: sbUser.id,
        email: String(sbUser.email).toLowerCase(),
        full_name: sbUser.full_name || 'User',
        role: sbUser.role || 'couple',
      };
    }
  }

  if (!user) {
    res.status(404).json({ error: 'No registered account found with this email address.' });
    return;
  }

  if (isSupabaseConfigured && supabaseAdmin) {
    await supabaseAdmin.auth.admin
      .createUser({
        email: user.email,
        email_confirm: true,
        user_metadata: { full_name: user.full_name, role: user.role },
      })
      .catch(() => undefined);
  }

  res.json({ ok: true });
});

router.post('/mark-supabase-reset', async (req, res) => {
  const accessToken = String(req.body?.accessToken || '').trim();
  if (!accessToken || !isSupabaseConfigured || !supabaseAdmin) {
    res.status(401).json({ error: 'Valid Supabase recovery session is required.' });
    return;
  }

  const { data, error } = await supabaseAdmin.auth.getUser(accessToken);
  if (error || !data?.user?.email) {
    res.status(401).json({ error: 'Invalid or expired Supabase recovery session.' });
    return;
  }

  const email = data.user.email.toLowerCase();
  // Invalidate any legacy bcrypt hash so old passwords can no longer be used
  db.prepare(`UPDATE users SET password_hash = '__SUPABASE_AUTH__', updated_at = datetime('now') WHERE LOWER(email) = ?`).run(
    email
  );
  await supabaseAdmin
    .from('users')
    .update({ password_hash: '__SUPABASE_AUTH__', updated_at: new Date().toISOString() })
    .eq('email', email);

  res.json({ ok: true });
});

router.post('/forgot-password', async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!email) {
    res.status(400).json({ error: 'Please enter your registered Gmail address.' });
    return;
  }

  let user = db
    .prepare('SELECT id, email FROM users WHERE LOWER(email) = ?')
    .get(email) as { id: string; email: string } | undefined;

  if (!user && isSupabaseConfigured && supabaseAdmin) {
    const { data: sbUser } = await supabaseAdmin
      .from('users')
      .select('id, email, bride_name, groom_name, full_name, mobile, password_hash, role')
      .ilike('email', email)
      .maybeSingle();

    if (sbUser) {
      db.prepare(`
        INSERT OR IGNORE INTO users (id, bride_name, groom_name, full_name, email, mobile, password_hash, role)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        sbUser.id,
        sbUser.bride_name || 'Partner',
        sbUser.groom_name || 'Partner',
        sbUser.full_name || email,
        sbUser.email.toLowerCase(),
        sbUser.mobile || '9000000001',
        sbUser.password_hash,
        sbUser.role || 'couple'
      );
      user = { id: sbUser.id, email: sbUser.email.toLowerCase() };
    }
  }

  if (!user) {
    res.status(404).json({ error: 'No registered account found for this Gmail address.' });
    return;
  }

  // Generate 6-digit OTP with 10-minute expiry
  const otp = String(crypto.randomInt(100000, 1000000));
  const otpHash = crypto.createHash('sha256').update(`${user.email}:${otp}`).digest('hex');
  const resetId = generateId('rst');
  const expiresAtIso = new Date(Date.now() + 10 * 60 * 1000).toISOString();

  db.prepare('UPDATE password_resets SET used = 1 WHERE user_id = ? AND used = 0').run(user.id);
  db.prepare(`
    INSERT INTO password_resets (id, user_id, token, expires_at)
    VALUES (?, ?, ?, ?)
  `).run(resetId, user.id, otpHash, expiresAtIso);

  if (isSupabaseConfigured && supabaseAdmin) {
    await supabaseAdmin
      .from('password_resets')
      .update({ used: true })
      .eq('user_id', user.id)
      .eq('used', false)
      .then(() => undefined, () => undefined);
    await supabaseAdmin
      .from('password_resets')
      .insert({
        id: resetId,
        user_id: user.id,
        token: otpHash,
        expires_at: expiresAtIso,
        used: false,
      })
      .then(() => undefined, () => undefined);
  }

  const mailRes = await sendPasswordResetOtp(user.email, otp);
  if (!mailRes.sent) {
    res.status(503).json({
      error: mailRes.error || 'Could not send OTP to your Gmail address.',
    });
    return;
  }

  res.json({
    message: `A 6-digit OTP has been sent to ${user.email}. It expires in 10 minutes.`,
  });
});

router.post('/reset-password', async (req, res) => {
  const schema = z.object({
    email: z.string().trim().email('Valid registered Gmail is required'),
    otp: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit OTP sent to your Gmail'),
    newPassword: z.string().min(8, 'Password must be at least 8 characters'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reset request' });
    return;
  }

  const normalizedEmail = parsed.data.email.toLowerCase();
  let user = db
    .prepare('SELECT id, email FROM users WHERE LOWER(email) = ?')
    .get(normalizedEmail) as { id: string; email: string } | undefined;

  if (!user && isSupabaseConfigured && supabaseAdmin) {
    const { data: sbUser } = await supabaseAdmin
      .from('users')
      .select('id, email, auth_uid')
      .ilike('email', normalizedEmail)
      .maybeSingle();
    if (sbUser) {
      user = { id: String(sbUser.id), email: String(sbUser.email).toLowerCase() };
    }
  }

  if (!user) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }

  const otpHash = crypto
    .createHash('sha256')
    .update(`${normalizedEmail}:${parsed.data.otp}`)
    .digest('hex');

  let resetRow = db
    .prepare(
      `SELECT id, user_id FROM password_resets
       WHERE user_id = ? AND token = ? AND used = 0 AND expires_at > datetime('now')
       ORDER BY created_at DESC LIMIT 1`
    )
    .get(user.id, otpHash) as { id: string; user_id: string } | undefined;

  if (!resetRow && isSupabaseConfigured && supabaseAdmin) {
    const { data: sbReset } = await supabaseAdmin
      .from('password_resets')
      .select('id, user_id')
      .eq('user_id', user.id)
      .eq('token', otpHash)
      .eq('used', false)
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (sbReset) {
      resetRow = { id: String(sbReset.id), user_id: String(sbReset.user_id) };
    }
  }

  if (!resetRow) {
    res.status(400).json({ error: 'OTP is invalid or has expired (10-minute limit).' });
    return;
  }

  const hash = bcrypt.hashSync(parsed.data.newPassword, 10);
  db.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?").run(
    hash,
    resetRow.user_id
  );
  db.prepare('UPDATE password_resets SET used = 1 WHERE id = ?').run(resetRow.id);

  if (isSupabaseConfigured && supabaseAdmin) {
    const { data: sbUserRow } = await supabaseAdmin
      .from('users')
      .select('id, auth_uid')
      .ilike('email', normalizedEmail)
      .maybeSingle();
    const targetAuthUid = String(sbUserRow?.auth_uid || sbUserRow?.id || resetRow.user_id);
    await supabaseAdmin.auth.admin
      .updateUserById(targetAuthUid, { password: parsed.data.newPassword })
      .catch(() => undefined);
    await supabaseAdmin
      .from('password_resets')
      .update({ used: true })
      .eq('id', resetRow.id)
      .then(() => undefined, () => undefined);
    await supabaseAdmin
      .from('users')
      .update({ password_hash: hash, updated_at: new Date().toISOString() })
      .ilike('email', normalizedEmail);
  }

  res.json({ message: 'Password updated successfully. You may now sign in with your new password.' });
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

export async function hydrateAndGetWeddings(userId: string, email: string, role?: string) {
  await hydrateUserWeddingsFromSupabase(userId, email, role);
  return getAccessibleWeddings(userId, email, role);
}

export default router;
