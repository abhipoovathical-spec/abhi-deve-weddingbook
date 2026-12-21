import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env, isSupabaseConfigured } from '../config/env.js';
import { db } from '../db/database.js';
import { supabaseAdmin } from '../services/supabase.js';
import { ensureUserInSupabase, hydrateWeddingDetails } from '../services/supabaseSync.js';

export interface AuthUser {
  id: string;
  email: string;
  mobile: string;
  role: 'couple' | 'family_admin' | 'family_viewer' | 'sub_admin' | 'admin';
  bride_name: string;
  groom_name: string;
  full_name: string;
}

export const SUPER_ADMIN_EMAIL = 'abhipvkl@gmail.com';

export function isSuperAdminUser(user?: Pick<AuthUser, 'role' | 'email'> | null): boolean {
  return Boolean(user && user.role === 'admin' && user.email.toLowerCase() === SUPER_ADMIN_EMAIL);
}

export function isAdminPanelUser(user?: Pick<AuthUser, 'role'> | null): boolean {
  return Boolean(user && (user.role === 'admin' || user.role === 'sub_admin'));
}

export interface AuthedRequest extends Request {
  user?: AuthUser;
  weddingRole?: 'owner' | 'admin' | 'viewer';
}

const COOKIE_NAME = 'wb_session';

export function signSessionToken(user: AuthUser): string {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
    },
    env.jwtSecret,
    { expiresIn: '7d' }
  );
}

const isCookieSecure = env.isVercel || env.appUrl.startsWith('https://');

export function setSessionCookie(res: Response, token: string): void {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isCookieSecure,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isCookieSecure,
    path: '/',
  });
}

export function extractToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }

  const cookieToken = req.cookies?.[COOKIE_NAME];
  if (cookieToken && typeof cookieToken === 'string') return cookieToken;

  return null;
}

function extractTokenCandidates(req: Request): string[] {
  const candidates: string[] = [];
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) candidates.push(bearer);
  }
  const cookieToken = req.cookies?.[COOKIE_NAME];
  if (cookieToken && typeof cookieToken === 'string' && !candidates.includes(cookieToken)) {
    candidates.push(cookieToken);
  }
  return candidates;
}

export async function requireAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const candidates = extractTokenCandidates(req);
  if (candidates.length === 0) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  try {
    let payload: { sub: string; email?: string } | null = null;
    let verifiedToken = candidates[0];

    for (const candidate of candidates) {
      try {
        payload = jwt.verify(candidate, env.jwtSecret) as { sub: string; email?: string };
        verifiedToken = candidate;
        break;
      } catch {
        if (isSupabaseConfigured && supabaseAdmin) {
          const { data: sbAuth } = await supabaseAdmin.auth.getUser(candidate);
          if (sbAuth?.user?.email) {
            payload = { sub: sbAuth.user.id, email: sbAuth.user.email.toLowerCase() };
            verifiedToken = candidate;
            break;
          }
        }
      }
    }

    if (!payload) {
      res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
      return;
    }

    let user = db
      .prepare(
        `SELECT id, email, mobile, role, bride_name, groom_name, full_name, is_active
         FROM users WHERE id = ? OR LOWER(email) = ?`
      )
      .get(payload.sub, (payload.email || '').toLowerCase()) as
      | (AuthUser & { is_active: number })
      | undefined;

    if (!user && isSupabaseConfigured && supabaseAdmin) {
      let sbUser: Record<string, unknown> | null = null;
      const byId = await supabaseAdmin
        .from('users')
        .select('id, bride_name, groom_name, full_name, email, mobile, password_hash, role, is_active')
        .eq('id', payload.sub)
        .maybeSingle();
      sbUser = (byId.data as Record<string, unknown> | null) || null;
      if (!sbUser) {
        const byAuthUid = await supabaseAdmin
          .from('users')
          .select('id, bride_name, groom_name, full_name, email, mobile, password_hash, role, is_active')
          .eq('auth_uid', payload.sub)
          .maybeSingle();
        sbUser = (byAuthUid.data as Record<string, unknown> | null) || null;
      }
      if (!sbUser && payload.email) {
        const byEmail = await supabaseAdmin
          .from('users')
          .select('id, bride_name, groom_name, full_name, email, mobile, password_hash, role, is_active')
          .ilike('email', payload.email)
          .maybeSingle();
        sbUser = (byEmail.data as Record<string, unknown> | null) || null;
      }

      if (sbUser) {
        db.prepare(
          `INSERT OR REPLACE INTO users
           (id, bride_name, groom_name, full_name, email, mobile, password_hash, role, is_active)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          sbUser.id,
          sbUser.bride_name || 'Bride',
          sbUser.groom_name || 'Groom',
          sbUser.full_name || 'Couple',
          String(sbUser.email).toLowerCase(),
          sbUser.mobile || '0000000000',
          sbUser.password_hash || '',
          sbUser.role || 'couple',
          sbUser.is_active === false ? 0 : 1
        );
        user = {
          id: String(sbUser.id),
          email: String(sbUser.email).toLowerCase(),
          mobile: String(sbUser.mobile || ''),
          role: (sbUser.role as AuthUser['role']) || 'couple',
          bride_name: String(sbUser.bride_name || 'Bride'),
          groom_name: String(sbUser.groom_name || 'Groom'),
          full_name: String(sbUser.full_name || 'Couple'),
          is_active: sbUser.is_active === false ? 0 : 1,
        };
      } else if (payload.email) {
        // Fallback: hydrate directly from Supabase Auth user_metadata and ensure public.users exists
        const { data: sbAuth } = await supabaseAdmin.auth.getUser(verifiedToken).catch(() => ({ data: { user: null } }));
        const authUserRow = sbAuth?.user;
        if (authUserRow?.email) {
          const meta = (authUserRow.user_metadata || {}) as Record<string, string>;
          const hydratedEmail = authUserRow.email.toLowerCase();
          const hydratedMobile = meta.mobile || `90${Date.now().toString().slice(-8)}`;
          const canonicalId = await ensureUserInSupabase({
            id: authUserRow.id,
            auth_uid: authUserRow.id,
            email: hydratedEmail,
            mobile: hydratedMobile,
            role: meta.role || 'couple',
            bride_name: meta.bride_name || 'Bride',
            groom_name: meta.groom_name || 'Groom',
            full_name: meta.full_name || 'Couple',
          });
          db.prepare(
            `INSERT OR IGNORE INTO users
             (id, bride_name, groom_name, full_name, email, mobile, password_hash, role, is_active)
             VALUES (?, ?, ?, ?, ?, ?, '__SUPABASE_AUTH__', ?, 1)`
          ).run(
            canonicalId,
            meta.bride_name || 'Bride',
            meta.groom_name || 'Groom',
            meta.full_name || 'Couple',
            hydratedEmail,
            hydratedMobile,
            meta.role || 'couple'
          );
          user = {
            id: canonicalId,
            email: hydratedEmail,
            mobile: hydratedMobile,
            role: (meta.role as AuthUser['role']) || 'couple',
            bride_name: meta.bride_name || 'Bride',
            groom_name: meta.groom_name || 'Groom',
            full_name: meta.full_name || 'Couple',
            is_active: 1,
          };
        }
      }
    }

    if (!user || !user.is_active) {
      res.status(401).json({ error: 'Invalid or deactivated account session.' });
      return;
    }

    req.user = {
      id: user.id,
      email: user.email,
      mobile: user.mobile,
      role: user.role,
      bride_name: user.bride_name,
      groom_name: user.groom_name,
      full_name: user.full_name,
    };
    next();
  } catch {
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
  }
}

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (!isAdminPanelUser(req.user)) {
    res.status(403).json({ error: 'Platform administrator access required.' });
    return;
  }
  next();
}

export function requireSuperAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (!isSuperAdminUser(req.user)) {
    res.status(403).json({ error: 'Super Admin privileges required for this action.' });
    return;
  }
  next();
}

export function getWeddingRoleForUser(
  weddingId: string,
  user: AuthUser
): 'owner' | 'admin' | 'viewer' | null {
  // Only the Super Admin has owner-level access across the site to manage and update records
  if (isSuperAdminUser(user)) return 'owner';

  const wedding = db
    .prepare('SELECT owner_user_id FROM weddings WHERE id = ?')
    .get(weddingId) as { owner_user_id: string } | undefined;

  if (!wedding) return null;
  if (wedding.owner_user_id === user.id) return 'owner';

  const member = db
    .prepare(
      `SELECT role FROM wedding_members
       WHERE wedding_id = ? AND (user_id = ? OR LOWER(invited_email) = LOWER(?))
       AND status = 'active'`
    )
    .get(weddingId, user.id, user.email) as { role: 'owner' | 'admin' | 'viewer' } | undefined;

  return member?.role ?? null;
}

export function requireWeddingAccess(minRole: 'viewer' | 'admin' | 'owner' = 'viewer') {
  const rank = { viewer: 1, admin: 2, owner: 3 };
  return async (req: AuthedRequest, res: Response, next: NextFunction): Promise<void> => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const weddingId = String(req.params.weddingId || '');
    if (!weddingId) {
      res.status(400).json({ error: 'Missing weddingId parameter.' });
      return;
    }

    let role = getWeddingRoleForUser(weddingId, req.user);
    if (!role && isSupabaseConfigured) {
      await hydrateWeddingDetails(weddingId);
      role = getWeddingRoleForUser(weddingId, req.user);
    }
    if (!role) {
      res.status(403).json({ error: 'You do not have permission to access this wedding book.' });
      return;
    }
    if (rank[role] < rank[minRole]) {
      res.status(403).json({ error: `Requires ${minRole} permission for this action.` });
      return;
    }

    req.weddingRole = role;
    next();
  };
}
