import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { db } from '../db/database.js';
import { env, isSupabaseConfigured } from '../config/env.js';
import { supabaseAdmin } from './supabase.js';

const HYDRATE_TTL_MS = 3000;
const weddingHydratedAt = new Map<string, number>();
let adminHydratedAt = 0;

export function invalidateAdminHydration(): void {
  adminHydratedAt = 0;
}

function logSyncWarning(label: string, error: { message?: string } | null | undefined): void {
  if (error) {
    console.warn(`Supabase ${label} sync warning:`, error.message || error);
  }
}

export function invalidateWeddingHydration(weddingId: string): void {
  weddingHydratedAt.delete(weddingId);
}

export async function syncUpsert(
  table: string,
  rows: Record<string, unknown> | Array<Record<string, unknown>>,
  options?: { onConflict?: string; ignoreDuplicates?: boolean }
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabaseAdmin) return { ok: true };
  const payload = Array.isArray(rows) ? rows : [rows];
  if (payload.length === 0) return { ok: true };
  const { error } = await supabaseAdmin.from(table).upsert(payload, options);
  logSyncWarning(table, error);
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function ensureUserInSupabase(user: {
  id: string;
  email: string;
  mobile: string;
  role: string;
  bride_name: string;
  groom_name: string;
  full_name: string;
  auth_uid?: string | null;
}): Promise<string> {
  if (!isSupabaseConfigured || !supabaseAdmin) return user.id;

  const email = user.email.toLowerCase();
  const { data: existing } = await supabaseAdmin
    .from('users')
    .select('id, auth_uid')
    .ilike('email', email)
    .maybeSingle();

  if (existing?.id) {
    if (!existing.auth_uid && user.auth_uid) {
      await supabaseAdmin.from('users').update({ auth_uid: user.auth_uid }).eq('id', existing.id);
    }
    return String(existing.id);
  }

  const localUser = db
    .prepare('SELECT password_hash, is_active FROM users WHERE id = ? OR LOWER(email) = ?')
    .get(user.id, email) as { password_hash?: string; is_active?: number } | undefined;

  const { data: inserted, error } = await supabaseAdmin
    .from('users')
    .upsert(
      {
        id: user.id,
        auth_uid: user.auth_uid || user.id,
        bride_name: user.bride_name || 'Bride',
        groom_name: user.groom_name || 'Groom',
        full_name: user.full_name || 'Couple',
        email,
        mobile: user.mobile || `90${Date.now().toString().slice(-8)}`,
        password_hash: localUser?.password_hash || '__SUPABASE_AUTH__',
        role: user.role || 'couple',
        is_active: localUser?.is_active !== 0,
      },
      { onConflict: 'email' }
    )
    .select('id')
    .maybeSingle();

  if (error) {
    logSyncWarning('ensureUserInSupabase', error);
  }
  return inserted?.id ? String(inserted.id) : user.id;
}

export async function syncUpdate(
  table: string,
  patch: Record<string, unknown>,
  match: Record<string, unknown>
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabaseAdmin) return { ok: true };
  let q = supabaseAdmin.from(table).update(patch);
  for (const [col, val] of Object.entries(match)) {
    q = q.eq(col, val);
  }
  const { error } = await q;
  logSyncWarning(`${table} update`, error);
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function syncDelete(
  table: string,
  match: Record<string, unknown>
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabaseAdmin) return { ok: true };
  let q = supabaseAdmin.from(table).delete();
  for (const [col, val] of Object.entries(match)) {
    q = q.eq(col, val);
  }
  const { error } = await q;
  logSyncWarning(`${table} delete`, error);
  return error ? { ok: false, error: error.message } : { ok: true };
}

function upsertSqliteUser(u: Record<string, unknown>): void {
  const email = String(u.email || '').toLowerCase();
  const existingByEmail = email
    ? (db.prepare('SELECT id FROM users WHERE LOWER(email) = ?').get(email) as { id: string } | undefined)
    : undefined;
  if (existingByEmail && existingByEmail.id !== u.id) {
    db.prepare(
      `UPDATE users SET
         bride_name = ?, groom_name = ?, full_name = ?, mobile = ?,
         password_hash = ?, role = ?, is_active = ?, updated_at = COALESCE(?, datetime('now'))
       WHERE id = ?`
    ).run(
      u.bride_name || 'Bride',
      u.groom_name || 'Groom',
      u.full_name || 'Couple',
      u.mobile || '',
      u.password_hash || '__SUPABASE_AUTH__',
      u.role || 'couple',
      u.is_active === false ? 0 : 1,
      u.updated_at || null,
      existingByEmail.id
    );
    return;
  }

  db.prepare(
    `INSERT INTO users (id, bride_name, groom_name, full_name, email, mobile, password_hash, role, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')), COALESCE(?, datetime('now')))
     ON CONFLICT(id) DO UPDATE SET
       bride_name = excluded.bride_name,
       groom_name = excluded.groom_name,
       full_name = excluded.full_name,
       email = excluded.email,
       mobile = excluded.mobile,
       password_hash = excluded.password_hash,
       role = excluded.role,
       is_active = excluded.is_active,
       updated_at = excluded.updated_at`
  ).run(
    u.id,
    u.bride_name || 'Bride',
    u.groom_name || 'Groom',
    u.full_name || 'Couple',
    email,
    u.mobile || '',
    u.password_hash || '__SUPABASE_AUTH__',
    u.role || 'couple',
    u.is_active === false ? 0 : 1,
    u.created_at || null,
    u.updated_at || null
  );
}

export function upsertSqliteWeddingCard(sbCard: Record<string, unknown>): void {
  const scheduleStr = Array.isArray(sbCard.schedule_json)
    ? JSON.stringify(sbCard.schedule_json)
    : String(sbCard.schedule_json || '[]');
  db.exec('PRAGMA foreign_keys = OFF;');
  try {
    db.prepare(
      `INSERT INTO wedding_cards (
         id, wedding_id, user_id, slug, groom_name, bride_name,
         marriage_date, wedding_time, venue_name, venue_address, maps_url,
         schedule_json, invitation_message, rsvp_phone, theme, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')), COALESCE(?, datetime('now')))
       ON CONFLICT(id) DO UPDATE SET
         wedding_id = excluded.wedding_id,
         groom_name = excluded.groom_name,
         bride_name = excluded.bride_name,
         marriage_date = excluded.marriage_date,
         wedding_time = excluded.wedding_time,
         venue_name = excluded.venue_name,
         venue_address = excluded.venue_address,
         maps_url = excluded.maps_url,
         schedule_json = excluded.schedule_json,
         invitation_message = excluded.invitation_message,
         rsvp_phone = excluded.rsvp_phone,
         theme = excluded.theme,
         updated_at = excluded.updated_at`
    ).run(
      sbCard.id,
      sbCard.wedding_id || null,
      sbCard.user_id,
      sbCard.slug,
      sbCard.groom_name,
      sbCard.bride_name,
      sbCard.marriage_date,
      sbCard.wedding_time,
      sbCard.venue_name,
      sbCard.venue_address,
      sbCard.maps_url || null,
      scheduleStr,
      sbCard.invitation_message,
      sbCard.rsvp_phone || null,
      sbCard.theme || 'royal_gold',
      sbCard.created_at || null,
      sbCard.updated_at || null
    );
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
  }
}

function upsertSqliteWedding(w: Record<string, unknown>): void {
  db.prepare(
    `INSERT INTO weddings (
       id, wedding_code, slug, owner_user_id, bride_name, groom_name,
       wedding_date, venue, city, welcome_message, cover_photo_url, couple_photo_url,
       upi_id, upi_payee_name, upi_note, subscription_tier, status, is_demo, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')), COALESCE(?, datetime('now')))
     ON CONFLICT(id) DO UPDATE SET
       bride_name = excluded.bride_name,
       groom_name = excluded.groom_name,
       wedding_date = excluded.wedding_date,
       venue = excluded.venue,
       city = excluded.city,
       welcome_message = excluded.welcome_message,
       cover_photo_url = excluded.cover_photo_url,
       couple_photo_url = excluded.couple_photo_url,
       upi_id = excluded.upi_id,
       upi_payee_name = excluded.upi_payee_name,
       upi_note = excluded.upi_note,
       subscription_tier = excluded.subscription_tier,
       status = excluded.status,
       updated_at = excluded.updated_at`
  ).run(
    w.id,
    w.wedding_code,
    w.slug,
    w.owner_user_id,
    w.bride_name,
    w.groom_name,
    w.wedding_date,
    w.venue,
    w.city,
    w.welcome_message,
    w.cover_photo_url || null,
    w.couple_photo_url || null,
    w.upi_id || null,
    w.upi_payee_name || null,
    w.upi_note || null,
    w.subscription_tier || 'royal',
    w.status || 'active',
    w.is_demo ? 1 : 0,
    w.created_at || null,
    w.updated_at || null
  );
}

async function ensureSqliteUsersExist(userIds: Array<string | null | undefined>): Promise<void> {
  if (!isSupabaseConfigured || !supabaseAdmin) return;
  const uniqueIds = [...new Set(userIds.filter((id): id is string => Boolean(id)))];
  if (uniqueIds.length === 0) return;

  const missing: string[] = [];
  for (const id of uniqueIds) {
    const found = db.prepare('SELECT id FROM users WHERE id = ?').get(id);
    if (!found) missing.push(id);
  }
  if (missing.length === 0) return;

  const { data: sbUsers } = await supabaseAdmin.from('users').select('*').in('id', missing);
  if (sbUsers) {
    for (const u of sbUsers) {
      upsertSqliteUser(u as Record<string, unknown>);
    }
  }
}

export async function hydrateWeddingRow(filter: {
  id?: string;
  slug?: string;
  weddingCode?: string;
}): Promise<boolean> {
  if (!isSupabaseConfigured || !supabaseAdmin) return false;
  let query = supabaseAdmin.from('weddings').select('*');
  if (filter.id) query = query.eq('id', filter.id);
  else if (filter.slug) query = query.eq('slug', filter.slug);
  else if (filter.weddingCode) query = query.eq('wedding_code', filter.weddingCode);
  else return false;

  const { data: sbWedding } = await query.maybeSingle();
  if (!sbWedding) return false;

  await ensureSqliteUsersExist([sbWedding.owner_user_id as string]);
  upsertSqliteWedding(sbWedding as Record<string, unknown>);
  return true;
}

export async function hydrateUserWeddingsFromSupabase(
  userId: string,
  email: string,
  role?: string
): Promise<void> {
  if (!isSupabaseConfigured || !supabaseAdmin) return;

  let sbWeddings: Array<Record<string, unknown>> = [];
  if (role === 'admin') {
    const { data } = await supabaseAdmin
      .from('weddings')
      .select('*')
      .order('created_at', { ascending: false });
    sbWeddings = (data as Array<Record<string, unknown>>) || [];
  } else {
    const { data: owned } = await supabaseAdmin
      .from('weddings')
      .select('*')
      .eq('owner_user_id', userId);
    const { data: memberRows } = await supabaseAdmin
      .from('wedding_members')
      .select('*')
      .eq('status', 'active')
      .or(`user_id.eq.${userId},invited_email.ilike.${email}`);

    const memberWeddingIds = [
      ...new Set((memberRows || []).map((m) => String(m.wedding_id)).filter(Boolean)),
    ];
    let memberWeddings: Array<Record<string, unknown>> = [];
    if (memberWeddingIds.length > 0) {
      const { data } = await supabaseAdmin
        .from('weddings')
        .select('*')
        .in('id', memberWeddingIds);
      memberWeddings = (data as Array<Record<string, unknown>>) || [];
    }

    const byId = new Map<string, Record<string, unknown>>();
    for (const w of [...((owned as Array<Record<string, unknown>>) || []), ...memberWeddings]) {
      byId.set(String(w.id), w);
    }
    sbWeddings = [...byId.values()];
  }

  if (sbWeddings.length === 0) return;

  await ensureSqliteUsersExist(sbWeddings.map((w) => String(w.owner_user_id)));
  for (const w of sbWeddings) {
    upsertSqliteWedding(w);
  }

  const weddingIds = sbWeddings.map((w) => String(w.id));
  const { data: members } = await supabaseAdmin
    .from('wedding_members')
    .select('*')
    .in('wedding_id', weddingIds);
  if (members?.length) {
    await ensureSqliteUsersExist(
      members.flatMap((m) => [m.user_id as string | null, m.invited_by as string | null])
    );
    const stmt = db.prepare(
      `INSERT INTO wedding_members (id, wedding_id, user_id, invited_email, role, status, invited_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')))
       ON CONFLICT(id) DO UPDATE SET
         user_id = excluded.user_id,
         role = excluded.role,
         status = excluded.status`
    );
    for (const m of members) {
      stmt.run(
        m.id,
        m.wedding_id,
        m.user_id || null,
        m.invited_email,
        m.role,
        m.status || 'active',
        m.invited_by || null,
        m.created_at || null
      );
    }
  }
}

export async function hydrateWeddingDetails(weddingId: string, force = false): Promise<void> {
  if (!isSupabaseConfigured || !supabaseAdmin) return;
  const last = weddingHydratedAt.get(weddingId) || 0;
  if (!force && Date.now() - last < HYDRATE_TTL_MS) return;

  const ensured = await hydrateWeddingRow({ id: weddingId });
  if (!ensured) return;

  const [
    { data: members },
    { data: guests },
    { data: gifts },
    { data: payments },
    { data: photos },
    { data: qrCodes },
    { data: subs },
    { data: notifs },
  ] = await Promise.all([
    supabaseAdmin.from('wedding_members').select('*').eq('wedding_id', weddingId),
    supabaseAdmin.from('guests').select('*').eq('wedding_id', weddingId),
    supabaseAdmin.from('gifts').select('*').eq('wedding_id', weddingId),
    supabaseAdmin.from('payments').select('*').eq('wedding_id', weddingId),
    supabaseAdmin.from('gift_photos').select('*').eq('wedding_id', weddingId),
    supabaseAdmin.from('qr_codes').select('*').eq('wedding_id', weddingId),
    supabaseAdmin.from('subscriptions').select('*').eq('wedding_id', weddingId),
    supabaseAdmin.from('notifications').select('*').eq('wedding_id', weddingId),
  ]);

  if (members?.length || notifs?.length) {
    await ensureSqliteUsersExist([
      ...(members || []).flatMap((m) => [m.user_id as string | null, m.invited_by as string | null]),
      ...(notifs || []).map((n) => n.user_id as string | null),
    ]);
  }

  db.exec('PRAGMA foreign_keys = OFF;');
  try {
    if (members?.length) {
      const stmt = db.prepare(
        `INSERT INTO wedding_members (id, wedding_id, user_id, invited_email, role, status, invited_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')))
         ON CONFLICT(id) DO UPDATE SET user_id = excluded.user_id, role = excluded.role, status = excluded.status`
      );
      for (const m of members) {
        stmt.run(m.id, m.wedding_id, m.user_id || null, m.invited_email, m.role, m.status, m.invited_by || null, m.created_at || null);
      }
    }

    if (guests?.length) {
      const stmt = db.prepare(
        `INSERT INTO guests (id, wedding_id, full_name, address, mobile, preferred_language, is_demo, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')))
         ON CONFLICT(id) DO UPDATE SET full_name = excluded.full_name, address = excluded.address, mobile = excluded.mobile`
      );
      for (const g of guests) {
        stmt.run(g.id, g.wedding_id, g.full_name, g.address || null, g.mobile || null, g.preferred_language || 'en', g.is_demo ? 1 : 0, g.created_at || null);
      }
    }

    if (gifts?.length) {
      const stmt = db.prepare(
        `INSERT INTO gifts (id, wedding_id, guest_id, gift_type, gift_name, gift_description, estimated_value, amount, status, is_demo, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')))
         ON CONFLICT(id) DO UPDATE SET status = excluded.status, amount = excluded.amount, estimated_value = excluded.estimated_value`
      );
      for (const gf of gifts) {
        stmt.run(gf.id, gf.wedding_id, gf.guest_id, gf.gift_type, gf.gift_name || null, gf.gift_description || null, gf.estimated_value ?? null, gf.amount ?? null, gf.status, gf.is_demo ? 1 : 0, gf.created_at || null);
      }
    }

    if (payments?.length) {
      const stmt = db.prepare(
        `INSERT INTO payments (
           id, wedding_id, guest_id, gift_id, amount, currency, idempotency_key,
           razorpay_order_id, razorpay_payment_id, razorpay_signature, transaction_ref,
           upi_id, payment_method, provider_mode, supporting_screenshot_url, status,
           verified_at, raw_payload, is_demo, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')))
         ON CONFLICT(id) DO UPDATE SET
           razorpay_payment_id = excluded.razorpay_payment_id,
           razorpay_signature = excluded.razorpay_signature,
           transaction_ref = excluded.transaction_ref,
           supporting_screenshot_url = excluded.supporting_screenshot_url,
           status = excluded.status,
           verified_at = excluded.verified_at,
           raw_payload = excluded.raw_payload`
      );
      for (const p of payments) {
        stmt.run(
          p.id,
          p.wedding_id,
          p.guest_id,
          p.gift_id,
          p.amount,
          p.currency || 'INR',
          p.idempotency_key,
          p.razorpay_order_id || null,
          p.razorpay_payment_id || null,
          p.razorpay_signature || null,
          p.transaction_ref || null,
          p.upi_id || null,
          p.payment_method || 'upi',
          p.provider_mode || 'direct_upi',
          p.supporting_screenshot_url || null,
          p.status,
          p.verified_at || null,
          p.raw_payload ? (typeof p.raw_payload === 'string' ? p.raw_payload : JSON.stringify(p.raw_payload)) : null,
          p.is_demo ? 1 : 0,
          p.created_at || null
        );
      }
    }

    if (photos?.length) {
      const stmt = db.prepare(
        `INSERT OR IGNORE INTO gift_photos (id, wedding_id, gift_id, guest_id, file_url, file_name, mime_type, file_size_bytes, is_demo, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')))`
      );
      for (const ph of photos) {
        stmt.run(ph.id, ph.wedding_id, ph.gift_id, ph.guest_id, ph.file_url, ph.file_name, ph.mime_type, ph.file_size_bytes, ph.is_demo ? 1 : 0, ph.created_at || null);
      }
    }

    if (qrCodes?.length) {
      const stmt = db.prepare(
        `INSERT INTO qr_codes (id, wedding_id, qr_token, target_url, version, scan_count, is_active, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')))
         ON CONFLICT(id) DO UPDATE SET scan_count = excluded.scan_count, is_active = excluded.is_active`
      );
      for (const q of qrCodes) {
        stmt.run(q.id, q.wedding_id, q.qr_token, q.target_url, q.version, q.scan_count ?? 0, q.is_active ? 1 : 0, q.created_at || null);
      }
    }

    if (subs?.length) {
      const stmt = db.prepare(
        `INSERT INTO subscriptions (id, wedding_id, plan_name, amount_inr, status, started_at, expires_at)
         VALUES (?, ?, ?, ?, ?, COALESCE(?, datetime('now')), ?)
         ON CONFLICT(id) DO UPDATE SET plan_name = excluded.plan_name, amount_inr = excluded.amount_inr, status = excluded.status, expires_at = excluded.expires_at`
      );
      for (const s of subs) {
        stmt.run(s.id, s.wedding_id, s.plan_name, s.amount_inr ?? 0, s.status, s.started_at || null, s.expires_at || null);
      }
    }

    if (notifs?.length) {
      const stmt = db.prepare(
        `INSERT INTO notifications (id, wedding_id, user_id, title, message, type, is_read, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')))
         ON CONFLICT(id) DO UPDATE SET is_read = excluded.is_read`
      );
      for (const n of notifs) {
        stmt.run(n.id, n.wedding_id || null, n.user_id || null, n.title, n.message, n.type || 'gift', n.is_read ? 1 : 0, n.created_at || null);
      }
    }
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
  }

  weddingHydratedAt.set(weddingId, Date.now());
}

export async function hydratePaymentRecord(filter: {
  paymentId?: string;
  orderId?: string;
}): Promise<boolean> {
  if (!isSupabaseConfigured || !supabaseAdmin) return false;
  let q = supabaseAdmin.from('payments').select('wedding_id');
  if (filter.paymentId) q = q.eq('id', filter.paymentId);
  else if (filter.orderId) q = q.eq('razorpay_order_id', filter.orderId);
  else return false;

  const { data } = await q.maybeSingle();
  if (!data?.wedding_id) return false;
  await hydrateWeddingDetails(String(data.wedding_id), true);
  return true;
}

export async function hydrateAdminTables(): Promise<void> {
  if (!isSupabaseConfigured || !supabaseAdmin) return;
  if (Date.now() - adminHydratedAt < HYDRATE_TTL_MS) return;

  const [
    { data: users },
    { data: weddings },
    { data: subscriptions },
    { data: issues },
    { data: guests },
    { data: payments },
  ] = await Promise.all([
    supabaseAdmin.from('users').select('*'),
    supabaseAdmin.from('weddings').select('*'),
    supabaseAdmin.from('subscriptions').select('*'),
    supabaseAdmin.from('reported_issues').select('*'),
    supabaseAdmin.from('guests').select('id, wedding_id, full_name, preferred_language, is_demo, created_at'),
    supabaseAdmin.from('payments').select('id, wedding_id, guest_id, gift_id, amount, currency, idempotency_key, provider_mode, status, is_demo, created_at'),
  ]);

  db.exec('PRAGMA foreign_keys = OFF;');
  try {
    for (const u of users || []) upsertSqliteUser(u as Record<string, unknown>);
    for (const w of weddings || []) upsertSqliteWedding(w as Record<string, unknown>);

    if (subscriptions?.length) {
      const stmt = db.prepare(
        `INSERT INTO subscriptions (id, wedding_id, plan_name, amount_inr, status, started_at, expires_at)
         VALUES (?, ?, ?, ?, ?, COALESCE(?, datetime('now')), ?)
         ON CONFLICT(id) DO UPDATE SET plan_name = excluded.plan_name, amount_inr = excluded.amount_inr, status = excluded.status`
      );
      for (const s of subscriptions) {
        stmt.run(s.id, s.wedding_id, s.plan_name, s.amount_inr ?? 0, s.status, s.started_at || null, s.expires_at || null);
      }
    }

    if (issues?.length) {
      const stmt = db.prepare(
        `INSERT INTO reported_issues (id, wedding_id, reporter_email, subject, description, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')))
         ON CONFLICT(id) DO UPDATE SET status = excluded.status`
      );
      for (const i of issues) {
        stmt.run(i.id, i.wedding_id || null, i.reporter_email, i.subject, i.description, i.status, i.created_at || null);
      }
    }

    if (guests?.length) {
      const stmt = db.prepare(
        `INSERT OR IGNORE INTO guests (id, wedding_id, full_name, preferred_language, is_demo, created_at)
         VALUES (?, ?, ?, ?, ?, COALESCE(?, datetime('now')))`
      );
      for (const g of guests) {
        stmt.run(g.id, g.wedding_id, g.full_name, g.preferred_language || 'en', g.is_demo ? 1 : 0, g.created_at || null);
      }
    }

    if (payments?.length) {
      const stmt = db.prepare(
        `INSERT INTO payments (id, wedding_id, guest_id, gift_id, amount, currency, idempotency_key, provider_mode, status, is_demo, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')))
         ON CONFLICT(id) DO UPDATE SET status = excluded.status`
      );
      for (const p of payments) {
        stmt.run(p.id, p.wedding_id, p.guest_id, p.gift_id, p.amount, p.currency || 'INR', p.idempotency_key, p.provider_mode || 'direct_upi', p.status, p.is_demo ? 1 : 0, p.created_at || null);
      }
    }
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
  }

  adminHydratedAt = Date.now();
}

function parseJsonSafe(raw: unknown, fallback: unknown) {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw !== 'string') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export async function syncLocalSqliteToSupabase(): Promise<void> {
  if (!isSupabaseConfigured || !supabaseAdmin) return;

  const users = db.prepare('SELECT * FROM users').all() as Array<Record<string, unknown>>;
  if (users.length > 0) {
    await syncUpsert(
      'users',
      users.map((u) => ({
        id: u.id,
        bride_name: u.bride_name,
        groom_name: u.groom_name,
        full_name: u.full_name,
        email: String(u.email).toLowerCase(),
        mobile: u.mobile,
        password_hash: u.password_hash,
        role: u.role,
        is_active: Boolean(u.is_active),
        created_at: u.created_at,
        updated_at: u.updated_at,
      })),
      { onConflict: 'email', ignoreDuplicates: true }
    );
  }

  // Fetch canonical user IDs from Supabase in case any user already existed with a different ID
  const { data: sbUsers } = await supabaseAdmin.from('users').select('id, email');
  const sbUserIdByEmail = new Map<string, string>(
    (sbUsers || []).map((u) => [String(u.email).toLowerCase(), String(u.id)])
  );
  const localEmailById = new Map<string, string>(
    users.map((u) => [String(u.id), String(u.email).toLowerCase()])
  );
  const resolveUserId = (localId: unknown): string | null => {
    if (!localId) return null;
    const idStr = String(localId);
    const email = localEmailById.get(idStr);
    return (email && sbUserIdByEmail.get(email)) || idStr;
  };

  const weddings = db.prepare('SELECT * FROM weddings').all() as Array<Record<string, unknown>>;
  if (weddings.length > 0) {
    await syncUpsert(
      'weddings',
      weddings.map((w) => ({
        id: w.id,
        wedding_code: w.wedding_code,
        slug: w.slug,
        owner_user_id: resolveUserId(w.owner_user_id),
        bride_name: w.bride_name,
        groom_name: w.groom_name,
        wedding_date: w.wedding_date,
        venue: w.venue,
        city: w.city,
        welcome_message: w.welcome_message,
        cover_photo_url: w.cover_photo_url || null,
        couple_photo_url: w.couple_photo_url || null,
        upi_id: w.upi_id || null,
        upi_payee_name: w.upi_payee_name || null,
        upi_note: w.upi_note || null,
        subscription_tier: w.subscription_tier,
        status: w.status,
        is_demo: Boolean(w.is_demo),
        created_at: w.created_at,
        updated_at: w.updated_at,
      })),
      { onConflict: 'id', ignoreDuplicates: true }
    );
  }

  const members = db.prepare('SELECT * FROM wedding_members').all() as Array<Record<string, unknown>>;
  if (members.length > 0) {
    await syncUpsert(
      'wedding_members',
      members.map((m) => ({
        id: m.id,
        wedding_id: m.wedding_id,
        user_id: resolveUserId(m.user_id),
        invited_email: m.invited_email,
        role: m.role,
        status: m.status,
        invited_by: resolveUserId(m.invited_by),
        created_at: m.created_at,
      })),
      { onConflict: 'id', ignoreDuplicates: true }
    );
  }

  const guests = db.prepare('SELECT * FROM guests').all() as Array<Record<string, unknown>>;
  if (guests.length > 0) {
    await syncUpsert(
      'guests',
      guests.map((g) => ({
        id: g.id,
        wedding_id: g.wedding_id,
        full_name: g.full_name,
        address: g.address || null,
        mobile: g.mobile || null,
        preferred_language: g.preferred_language || 'en',
        is_demo: Boolean(g.is_demo),
        created_at: g.created_at,
      })),
      { onConflict: 'id', ignoreDuplicates: true }
    );
  }

  const gifts = db.prepare('SELECT * FROM gifts').all() as Array<Record<string, unknown>>;
  if (gifts.length > 0) {
    await syncUpsert(
      'gifts',
      gifts.map((gf) => ({
        id: gf.id,
        wedding_id: gf.wedding_id,
        guest_id: gf.guest_id,
        gift_type: gf.gift_type,
        gift_name: gf.gift_name || null,
        gift_description: gf.gift_description || null,
        estimated_value: gf.estimated_value ?? null,
        amount: gf.amount ?? null,
        status: gf.status,
        is_demo: Boolean(gf.is_demo),
        created_at: gf.created_at,
      })),
      { onConflict: 'id', ignoreDuplicates: true }
    );
  }

  const payments = db.prepare('SELECT * FROM payments').all() as Array<Record<string, unknown>>;
  if (payments.length > 0) {
    await syncUpsert(
      'payments',
      payments.map((p) => ({
        id: p.id,
        wedding_id: p.wedding_id,
        guest_id: p.guest_id,
        gift_id: p.gift_id,
        amount: p.amount,
        currency: p.currency || 'INR',
        idempotency_key: p.idempotency_key,
        razorpay_order_id: p.razorpay_order_id || null,
        razorpay_payment_id: p.razorpay_payment_id || null,
        razorpay_signature: p.razorpay_signature || null,
        transaction_ref: p.transaction_ref || null,
        upi_id: p.upi_id || null,
        payment_method: p.payment_method || 'upi',
        provider_mode: p.provider_mode || 'direct_upi',
        supporting_screenshot_url: p.supporting_screenshot_url || null,
        status: p.status,
        verified_at: p.verified_at || null,
        raw_payload: parseJsonSafe(p.raw_payload, null),
        is_demo: Boolean(p.is_demo),
        created_at: p.created_at,
      })),
      { onConflict: 'id', ignoreDuplicates: true }
    );
  }

  const photos = db.prepare('SELECT * FROM gift_photos').all() as Array<Record<string, unknown>>;
  if (photos.length > 0) {
    await syncUpsert(
      'gift_photos',
      photos.map((ph) => ({
        id: ph.id,
        wedding_id: ph.wedding_id,
        gift_id: ph.gift_id,
        guest_id: ph.guest_id,
        file_url: ph.file_url,
        file_name: ph.file_name,
        mime_type: ph.mime_type,
        file_size_bytes: ph.file_size_bytes,
        is_demo: Boolean(ph.is_demo),
        created_at: ph.created_at,
      })),
      { onConflict: 'id', ignoreDuplicates: true }
    );
  }

  const qrCodes = db.prepare('SELECT * FROM qr_codes').all() as Array<Record<string, unknown>>;
  if (qrCodes.length > 0) {
    await syncUpsert(
      'qr_codes',
      qrCodes.map((q) => ({
        id: q.id,
        wedding_id: q.wedding_id,
        qr_token: q.qr_token,
        target_url: q.target_url,
        version: q.version,
        scan_count: q.scan_count ?? 0,
        is_active: Boolean(q.is_active),
        created_at: q.created_at,
      })),
      { onConflict: 'id', ignoreDuplicates: true }
    );
  }

  const subscriptions = db.prepare('SELECT * FROM subscriptions').all() as Array<Record<string, unknown>>;
  if (subscriptions.length > 0) {
    await syncUpsert(
      'subscriptions',
      subscriptions.map((s) => ({
        id: s.id,
        wedding_id: s.wedding_id,
        plan_name: s.plan_name,
        amount_inr: s.amount_inr ?? 0,
        status: s.status,
        started_at: s.started_at,
        expires_at: s.expires_at || null,
      })),
      { onConflict: 'id', ignoreDuplicates: true }
    );
  }

  const notifications = db.prepare('SELECT * FROM notifications').all() as Array<Record<string, unknown>>;
  if (notifications.length > 0) {
    await syncUpsert(
      'notifications',
      notifications.map((n) => ({
        id: n.id,
        wedding_id: n.wedding_id || null,
        user_id: resolveUserId(n.user_id),
        title: n.title,
        message: n.message,
        type: n.type || 'gift',
        is_read: Boolean(n.is_read),
        created_at: n.created_at,
      })),
      { onConflict: 'id', ignoreDuplicates: true }
    );
  }

  const cards = db.prepare('SELECT * FROM wedding_cards').all() as Array<Record<string, unknown>>;
  if (cards.length > 0) {
    await syncUpsert(
      'wedding_cards',
      cards.map((c) => ({
        id: c.id,
        wedding_id: c.wedding_id || null,
        user_id: resolveUserId(c.user_id),
        slug: c.slug,
        groom_name: c.groom_name,
        bride_name: c.bride_name,
        marriage_date: c.marriage_date,
        wedding_time: c.wedding_time,
        venue_name: c.venue_name,
        venue_address: c.venue_address,
        maps_url: c.maps_url || null,
        schedule_json: parseJsonSafe(c.schedule_json, []),
        invitation_message: c.invitation_message,
        rsvp_phone: c.rsvp_phone || null,
        theme: c.theme || 'royal_gold',
        created_at: c.created_at,
        updated_at: c.updated_at,
      })),
      { onConflict: 'id', ignoreDuplicates: true }
    );
  }

  const issues = db.prepare('SELECT * FROM reported_issues').all() as Array<Record<string, unknown>>;
  if (issues.length > 0) {
    await syncUpsert(
      'reported_issues',
      issues.map((i) => ({
        id: i.id,
        wedding_id: i.wedding_id || null,
        reporter_email: i.reporter_email,
        subject: i.subject,
        description: i.description,
        status: i.status,
        created_at: i.created_at,
      })),
      { onConflict: 'id', ignoreDuplicates: true }
    );
  }
}

export async function clearAllUserData(options?: { keepSubAdmins?: boolean }): Promise<{
  deletedLocalFiles: number;
  deletedStorageObjects: number;
  deletedAuthUsers: number;
}> {
  const keepSubAdmins = options?.keepSubAdmins ?? false;
  const superAdminEmail = 'abhipvkl@gmail.com';
  const superAdminUuid = '8b33b886-0b65-4a36-9622-80dc766aa665';
  const superAdminHash = bcrypt.hashSync('10082006', 10);

  // 1. Clear all user-entered data in local SQLite
  db.exec('PRAGMA foreign_keys = OFF;');
  try {
    for (const table of [
      'gift_photos',
      'payments',
      'gifts',
      'guests',
      'qr_codes',
      'subscriptions',
      'notifications',
      'wedding_cards',
      'reported_issues',
      'password_resets',
      'wedding_members',
      'weddings',
    ]) {
      db.prepare(`DELETE FROM ${table}`).run();
    }
    if (keepSubAdmins) {
      db.prepare("DELETE FROM users WHERE LOWER(email) <> LOWER(?) AND role <> 'sub_admin'").run(
        superAdminEmail
      );
    } else {
      db.prepare('DELETE FROM users WHERE LOWER(email) <> LOWER(?)').run(superAdminEmail);
    }
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
  }

  // Ensure Super Admin row exists intact in local SQLite
  const existingLocalAdmin = db
    .prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)')
    .get(superAdminEmail) as { id: string } | undefined;
  if (!existingLocalAdmin) {
    db.prepare(
      `INSERT INTO users (id, bride_name, groom_name, full_name, email, mobile, password_hash, role, is_active)
       VALUES (?, 'Platform', 'Owner', 'ABHINAND (Super Admin)', ?, '8590172882', ?, 'admin', 1)`
    ).run(superAdminUuid, superAdminEmail, superAdminHash);
  } else {
    db.prepare(
      `UPDATE users SET full_name = 'ABHINAND (Super Admin)', mobile = '8590172882', password_hash = ?, role = 'admin', is_active = 1, updated_at = datetime('now') WHERE id = ?`
    ).run(superAdminHash, existingLocalAdmin.id);
  }

  // 2. Remove user-uploaded files from local server/uploads (preserve demo-*.svg assets)
  let deletedLocalFiles = 0;
  for (const sub of ['gifts', 'weddings', 'screenshots']) {
    const dir = path.join(env.uploadsDir, sub);
    if (!fs.existsSync(dir)) continue;
    for (const entry of fs.readdirSync(dir)) {
      if (entry.startsWith('demo-')) continue;
      const fullPath = path.join(dir, entry);
      if (fs.statSync(fullPath).isFile()) {
        fs.unlinkSync(fullPath);
        deletedLocalFiles += 1;
      }
    }
  }

  let deletedStorageObjects = 0;
  let deletedAuthUsers = 0;

  if (isSupabaseConfigured && supabaseAdmin) {
    // 3. Remove uploaded objects in Supabase Storage buckets ('wedding-assets' and legacy 'wedding-photos')
    for (const bucketName of ['wedding-assets', 'wedding-photos']) {
      for (const folder of ['', 'gifts', 'weddings', 'screenshots']) {
        const { data: items } = await supabaseAdmin.storage.from(bucketName).list(folder, {
          limit: 1000,
        });
        const filePaths: string[] = [];
        for (const item of items || []) {
          const itemPath = folder ? `${folder}/${item.name}` : item.name;
          if (item.id) {
            filePaths.push(itemPath);
          } else if (!folder) {
            const { data: nested } = await supabaseAdmin.storage.from(bucketName).list(item.name, {
              limit: 1000,
            });
            for (const subItem of nested || []) {
              if (subItem.id) filePaths.push(`${item.name}/${subItem.name}`);
            }
          }
        }
        if (filePaths.length > 0) {
          await supabaseAdmin.storage.from(bucketName).remove(filePaths);
          deletedStorageObjects += filePaths.length;
        }
      }
    }

    // 4. Delete all user-entered rows from Supabase PostgreSQL tables
    const keptEmails = new Set<string>([superAdminEmail]);
    if (keepSubAdmins) {
      const subAdmins = db
        .prepare("SELECT email FROM users WHERE role = 'sub_admin'")
        .all() as Array<{ email: string }>;
      for (const sa of subAdmins) keptEmails.add(sa.email.toLowerCase());
    }

    for (const table of [
      'gift_photos',
      'payments',
      'gifts',
      'guests',
      'qr_codes',
      'subscriptions',
      'notifications',
      'wedding_cards',
      'reported_issues',
      'wedding_members',
      'weddings',
    ]) {
      const { error } = await supabaseAdmin
        .from(table)
        .delete()
        .neq('id', '00000000-0000-0000-0000-000000000000');
      logSyncWarning(`${table} clear`, error);
    }

    if (keepSubAdmins) {
      await supabaseAdmin
        .from('users')
        .delete()
        .neq('email', superAdminEmail)
        .neq('role', 'sub_admin');
    } else {
      await supabaseAdmin.from('users').delete().neq('email', superAdminEmail);
    }

    // Ensure Super Admin row & password remain intact in Supabase public.users
    await supabaseAdmin.from('users').upsert(
      {
        id: superAdminUuid,
        auth_uid: superAdminUuid,
        bride_name: 'Platform',
        groom_name: 'Owner',
        full_name: 'ABHINAND (Super Admin)',
        email: superAdminEmail,
        mobile: '8590172882',
        password_hash: superAdminHash,
        role: 'admin',
        is_active: true,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'email' }
    );

    // 5. Delete non-admin users from Supabase Auth & verify Super Admin password in Auth
    const { data: authList } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    for (const authUser of authList?.users || []) {
      const email = (authUser.email || '').toLowerCase();
      if (!email) continue;
      if (email === superAdminEmail) {
        await supabaseAdmin.auth.admin
          .updateUserById(authUser.id, { password: '10082006', email_confirm: true })
          .catch(() => undefined);
        continue;
      }
      if (keptEmails.has(email)) continue;
      const { error: delErr } = await supabaseAdmin.auth.admin.deleteUser(authUser.id);
      if (!delErr) deletedAuthUsers += 1;
    }
  }

  weddingHydratedAt.clear();
  adminHydratedAt = 0;

  return { deletedLocalFiles, deletedStorageObjects, deletedAuthUsers };
}
