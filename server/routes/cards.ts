import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { db, generateId } from '../db/database.js';
import { isSupabaseConfigured } from '../config/env.js';
import { supabaseAdmin } from '../services/supabase.js';
import { AuthedRequest, requireAuth } from '../middleware/auth.js';
import {
  ensureUserInSupabase,
  syncDelete,
  syncUpdate,
  syncUpsert,
  upsertSqliteWeddingCard,
} from '../services/supabaseSync.js';
import {
  validatePhoneAuthenticity,
  validatePlaceAuthenticity,
} from '../utils/validators.js';

const router = Router();

const scheduleItemSchema = z.object({
  title: z.string().trim().min(1, 'Event name is required').max(100),
  time: z.string().trim().min(1, 'Event time is required').max(60),
  description: z.string().trim().max(240).optional().default(''),
});

const weddingCardSchema = z.object({
  weddingId: z.string().trim().optional().nullable(),
  groomName: z.string().trim().min(2, "Groom's name is required").max(80),
  brideName: z.string().trim().min(2, "Bride's name is required").max(80),
  marriageDate: z.string().trim().min(4, 'Marriage date is required').max(40),
  weddingTime: z.string().trim().min(1, 'Wedding time is required').max(40),
  venueName: z.string().trim().min(2, 'Venue name is required').max(160),
  venueAddress: z.string().trim().min(2, 'Venue address is required').max(300),
  mapsUrl: z
    .string()
    .trim()
    .max(500)
    .optional()
    .default('')
    .refine(
      (val) => !val || val.startsWith('http://') || val.startsWith('https://'),
      'Google Maps link must start with http:// or https://'
    ),
  schedule: z.array(scheduleItemSchema).max(12).optional().default([]),
  invitationMessage: z.string().trim().min(5, 'Invitation message is required').max(1000),
  rsvpPhone: z.string().trim().max(24).optional().default(''),
  theme: z.enum(['royal_gold', 'floral_pastel', 'traditional']).default('royal_gold'),
});

async function buildCardSlug(groom: string, bride: string): Promise<string> {
  const base =
    `${groom}-${bride}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'wedding-invite';
  const suffix = crypto.randomBytes(2).toString('hex');
  const candidate = `${base}-${suffix}`;
  const existsLocal = db.prepare('SELECT id FROM wedding_cards WHERE slug = ?').get(candidate);
  if (existsLocal) return `${base}-${crypto.randomBytes(3).toString('hex')}`;
  if (isSupabaseConfigured && supabaseAdmin) {
    const { data } = await supabaseAdmin
      .from('wedding_cards')
      .select('id')
      .eq('slug', candidate)
      .maybeSingle();
    if (data) return `${base}-${crypto.randomBytes(3).toString('hex')}`;
  }
  return candidate;
}

function serializeCard(row: Record<string, unknown>) {
  let schedule: Array<{ title: string; time: string; description?: string }> = [];
  if (Array.isArray(row.schedule_json)) {
    schedule = row.schedule_json as Array<{ title: string; time: string; description?: string }>;
  } else {
    try {
      schedule = JSON.parse(String(row.schedule_json || '[]'));
    } catch {
      schedule = [];
    }
  }
  return {
    ...row,
    schedule,
  };
}

function hydrateCardRow(sbCard: Record<string, unknown>) {
  try {
    upsertSqliteWeddingCard(sbCard);
  } catch (err) {
    console.warn('Card SQLite cache warning:', err);
  }
}

// Public route: anyone with /invite/:slug can view permanently (even after the wedding date) without logging in
router.get('/public/:slug', async (req, res) => {
  const slug = String(req.params.slug || '').trim();
  let card = db
    .prepare('SELECT * FROM wedding_cards WHERE LOWER(slug) = LOWER(?)')
    .get(slug) as Record<string, unknown> | undefined;

  if (!card && isSupabaseConfigured && supabaseAdmin) {
    const { data: sbCard } = await supabaseAdmin
      .from('wedding_cards')
      .select('*')
      .ilike('slug', slug)
      .maybeSingle();
    if (sbCard) {
      hydrateCardRow(sbCard as Record<string, unknown>);
      card = sbCard as Record<string, unknown>;
    }
  }

  if (!card) {
    res.status(404).json({ error: 'Wedding invitation card not found.' });
    return;
  }

  res.json({ card: serializeCard(card), permanentlyActive: true });
});

// Protected routes: list cards created by current user (or all for admin)
router.get('/', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.user!;
  if (isSupabaseConfigured && supabaseAdmin) {
    const canonicalUserId = await ensureUserInSupabase(user);
    const query =
      user.role === 'admin'
        ? supabaseAdmin.from('wedding_cards').select('*').order('created_at', { ascending: false })
        : supabaseAdmin
            .from('wedding_cards')
            .select('*')
            .eq('user_id', canonicalUserId)
            .order('created_at', { ascending: false });
    const { data: sbCards, error } = await query;
    if (!error && sbCards) {
      for (const c of sbCards) {
        hydrateCardRow(c as Record<string, unknown>);
      }
      res.json({ cards: (sbCards as Array<Record<string, unknown>>).map(serializeCard) });
      return;
    }
  }

  const rows =
    user.role === 'admin'
      ? (db.prepare('SELECT * FROM wedding_cards ORDER BY created_at DESC').all() as Array<
          Record<string, unknown>
        >)
      : (db
          .prepare('SELECT * FROM wedding_cards WHERE user_id = ? ORDER BY created_at DESC')
          .all(user.id) as Array<Record<string, unknown>>);

  res.json({ cards: rows.map(serializeCard) });
});

router.post('/', requireAuth, async (req: AuthedRequest, res) => {
  const parsed = weddingCardSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid card details' });
    return;
  }

  const data = parsed.data;
  const venueCheck = validatePlaceAuthenticity(data.venueName, 'Venue Name', true);
  if (!venueCheck.ok) {
    res.status(400).json({ error: venueCheck.error });
    return;
  }
  const addrCheck = validatePlaceAuthenticity(data.venueAddress, 'Venue Address', true);
  if (!addrCheck.ok) {
    res.status(400).json({ error: addrCheck.error });
    return;
  }
  const rsvpCheck = validatePhoneAuthenticity(data.rsvpPhone, false);
  if (!rsvpCheck.ok) {
    res.status(400).json({ error: rsvpCheck.error });
    return;
  }
  const id = generateId('card');
  const slug = await buildCardSlug(data.groomName, data.brideName);
  const canonicalUserId = await ensureUserInSupabase(req.user!);

  let linkedWeddingId: string | null = data.weddingId || null;
  if (linkedWeddingId && isSupabaseConfigured && supabaseAdmin) {
    const { data: sbWed } = await supabaseAdmin
      .from('weddings')
      .select('id')
      .eq('id', linkedWeddingId)
      .maybeSingle();
    if (!sbWed) linkedWeddingId = null;
  }

  db.exec('PRAGMA foreign_keys = OFF;');
  try {
    db.prepare(`
      INSERT INTO wedding_cards (
        id, wedding_id, user_id, slug, groom_name, bride_name,
        marriage_date, wedding_time, venue_name, venue_address, maps_url,
        schedule_json, invitation_message, rsvp_phone, theme
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      linkedWeddingId,
      canonicalUserId,
      slug,
      data.groomName,
      data.brideName,
      data.marriageDate,
      data.weddingTime,
      data.venueName,
      data.venueAddress,
      data.mapsUrl || null,
      JSON.stringify(data.schedule),
      data.invitationMessage,
      data.rsvpPhone || null,
      data.theme
    );
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
  }

  const created = db.prepare('SELECT * FROM wedding_cards WHERE id = ?').get(id) as Record<
    string,
    unknown
  >;

  const syncRes = await syncUpsert('wedding_cards', {
    id,
    wedding_id: linkedWeddingId,
    user_id: canonicalUserId,
    slug,
    groom_name: data.groomName,
    bride_name: data.brideName,
    marriage_date: data.marriageDate,
    wedding_time: data.weddingTime,
    venue_name: data.venueName,
    venue_address: data.venueAddress,
    maps_url: data.mapsUrl || null,
    schedule_json: data.schedule,
    invitation_message: data.invitationMessage,
    rsvp_phone: data.rsvpPhone || null,
    theme: data.theme,
  });

  if (!syncRes.ok) {
    res.status(500).json({ error: 'Unable to persist wedding card to cloud database. Please try again.' });
    return;
  }

  res.status(201).json({
    card: serializeCard(created),
    sharePath: `/invite/${slug}`,
  });
});

router.put('/:cardId', requireAuth, async (req: AuthedRequest, res) => {
  const cardId = String(req.params.cardId);
  let existing = db
    .prepare('SELECT id, user_id FROM wedding_cards WHERE id = ?')
    .get(cardId) as { id: string; user_id: string } | undefined;

  if (!existing && isSupabaseConfigured && supabaseAdmin) {
    const { data: sbCard } = await supabaseAdmin
      .from('wedding_cards')
      .select('*')
      .eq('id', cardId)
      .maybeSingle();
    if (sbCard) {
      hydrateCardRow(sbCard as Record<string, unknown>);
      existing = { id: String(sbCard.id), user_id: String(sbCard.user_id) };
    }
  }

  if (!existing) {
    res.status(404).json({ error: 'Wedding card not found.' });
    return;
  }
  if (existing.user_id !== req.user!.id && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'You do not have permission to edit this wedding card.' });
    return;
  }

  const parsed = weddingCardSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid card details' });
    return;
  }

  const data = parsed.data;
  const venueCheck = validatePlaceAuthenticity(data.venueName, 'Venue Name', true);
  if (!venueCheck.ok) {
    res.status(400).json({ error: venueCheck.error });
    return;
  }
  const addrCheck = validatePlaceAuthenticity(data.venueAddress, 'Venue Address', true);
  if (!addrCheck.ok) {
    res.status(400).json({ error: addrCheck.error });
    return;
  }
  const rsvpCheck = validatePhoneAuthenticity(data.rsvpPhone, false);
  if (!rsvpCheck.ok) {
    res.status(400).json({ error: rsvpCheck.error });
    return;
  }
  db.prepare(`
    UPDATE wedding_cards
    SET groom_name = ?, bride_name = ?, marriage_date = ?, wedding_time = ?,
        venue_name = ?, venue_address = ?, maps_url = ?, schedule_json = ?,
        invitation_message = ?, rsvp_phone = ?, theme = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    data.groomName,
    data.brideName,
    data.marriageDate,
    data.weddingTime,
    data.venueName,
    data.venueAddress,
    data.mapsUrl || null,
    JSON.stringify(data.schedule),
    data.invitationMessage,
    data.rsvpPhone || null,
    data.theme,
    cardId
  );

  const updated = db.prepare('SELECT * FROM wedding_cards WHERE id = ?').get(cardId) as Record<
    string,
    unknown
  >;

  await syncUpdate(
    'wedding_cards',
    {
      groom_name: data.groomName,
      bride_name: data.brideName,
      marriage_date: data.marriageDate,
      wedding_time: data.weddingTime,
      venue_name: data.venueName,
      venue_address: data.venueAddress,
      maps_url: data.mapsUrl || null,
      schedule_json: data.schedule,
      invitation_message: data.invitationMessage,
      rsvp_phone: data.rsvpPhone || null,
      theme: data.theme,
      updated_at: new Date().toISOString(),
    },
    { id: cardId }
  );

  res.json({ card: serializeCard(updated) });
});

router.delete('/:cardId', requireAuth, async (req: AuthedRequest, res) => {
  const cardId = String(req.params.cardId);
  let existing = db
    .prepare('SELECT id, user_id FROM wedding_cards WHERE id = ?')
    .get(cardId) as { id: string; user_id: string } | undefined;

  if (!existing && isSupabaseConfigured && supabaseAdmin) {
    const { data: sbCard } = await supabaseAdmin
      .from('wedding_cards')
      .select('id, user_id')
      .eq('id', cardId)
      .maybeSingle();
    if (sbCard) {
      existing = { id: String(sbCard.id), user_id: String(sbCard.user_id) };
    }
  }

  if (!existing) {
    res.status(404).json({ error: 'Wedding card not found.' });
    return;
  }
  if (existing.user_id !== req.user!.id && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'You do not have permission to delete this wedding card.' });
    return;
  }

  db.prepare('DELETE FROM wedding_cards WHERE id = ?').run(cardId);
  await syncDelete('wedding_cards', { id: cardId });
  res.json({ ok: true });
});

export default router;
