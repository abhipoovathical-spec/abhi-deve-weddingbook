-- =============================================================================
-- WEDDING BOOK — SUPABASE POSTGRESQL SCHEMA WITH ROW LEVEL SECURITY (RLS)
-- "Every Gift Has a Story. Every Memory Deserves a Place."
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Non-exposed schema for internal RLS security-definer helpers
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated;

-- 1. USERS
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_uid UUID UNIQUE,
  bride_name TEXT NOT NULL,
  groom_name TEXT NOT NULL,
  full_name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  mobile TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'couple' CHECK (role IN ('couple', 'family_admin', 'family_viewer', 'sub_admin', 'admin')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. WEDDINGS
CREATE TABLE IF NOT EXISTS public.weddings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wedding_code TEXT UNIQUE NOT NULL, -- e.g., WB-2026-0001
  slug TEXT UNIQUE NOT NULL,         -- e.g., rahul-priya
  owner_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  bride_name TEXT NOT NULL,
  groom_name TEXT NOT NULL,
  wedding_date DATE NOT NULL,
  venue TEXT NOT NULL,
  city TEXT NOT NULL,
  welcome_message TEXT NOT NULL,
  cover_photo_url TEXT,
  couple_photo_url TEXT,
  upi_id TEXT,
  upi_payee_name TEXT,
  upi_note TEXT,
  subscription_tier TEXT NOT NULL DEFAULT 'royal' CHECK (subscription_tier IN ('starter', 'royal', 'heritage')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'archived')),
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. WEDDING MEMBERS (Couple + Invited Family Access)
CREATE TABLE IF NOT EXISTS public.wedding_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wedding_id UUID NOT NULL REFERENCES public.weddings(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  invited_email TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'viewer')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('pending', 'active', 'revoked')),
  invited_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (wedding_id, invited_email)
);

-- 4. GUESTS (No account required)
CREATE TABLE IF NOT EXISTS public.guests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wedding_id UUID NOT NULL REFERENCES public.weddings(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  address TEXT,
  mobile TEXT,
  preferred_language TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'ml', 'hi')),
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. GIFTS (Both monetary and physical)
CREATE TABLE IF NOT EXISTS public.gifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wedding_id UUID NOT NULL REFERENCES public.weddings(id) ON DELETE CASCADE,
  guest_id UUID NOT NULL REFERENCES public.guests(id) ON DELETE CASCADE,
  gift_type TEXT NOT NULL CHECK (gift_type IN ('monetary', 'physical')),
  gift_name TEXT,
  gift_description TEXT,
  estimated_value NUMERIC(12, 2),
  amount NUMERIC(12, 2),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'unverified', 'verified', 'recorded', 'failed')),
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. PAYMENTS (0%-Fee Direct UPI + AI OCR Verified transactions)
CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wedding_id UUID NOT NULL REFERENCES public.weddings(id) ON DELETE CASCADE,
  guest_id UUID NOT NULL REFERENCES public.guests(id) ON DELETE CASCADE,
  gift_id UUID NOT NULL REFERENCES public.gifts(id) ON DELETE CASCADE,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  idempotency_key TEXT UNIQUE NOT NULL,
  razorpay_order_id TEXT UNIQUE,
  razorpay_payment_id TEXT UNIQUE,
  razorpay_signature TEXT,
  transaction_ref TEXT,
  upi_id TEXT,
  payment_method TEXT DEFAULT 'upi',
  provider_mode TEXT NOT NULL DEFAULT 'direct_upi' CHECK (provider_mode IN ('direct_upi', 'ai_ocr_upi', 'razorpay_live', 'test_simulation')),
  supporting_screenshot_url TEXT,
  status TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'pending', 'unverified', 'verified', 'failed', 'refunded')),
  verified_at TIMESTAMPTZ,
  raw_payload JSONB,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. GIFT PHOTOS
CREATE TABLE IF NOT EXISTS public.gift_photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wedding_id UUID NOT NULL REFERENCES public.weddings(id) ON DELETE CASCADE,
  gift_id UUID NOT NULL REFERENCES public.gifts(id) ON DELETE CASCADE,
  guest_id UUID NOT NULL REFERENCES public.guests(id) ON DELETE CASCADE,
  file_url TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size_bytes INTEGER NOT NULL,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. QR CODES
CREATE TABLE IF NOT EXISTS public.qr_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wedding_id UUID NOT NULL REFERENCES public.weddings(id) ON DELETE CASCADE,
  qr_token TEXT UNIQUE NOT NULL,
  target_url TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  scan_count INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. SUBSCRIPTIONS
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wedding_id UUID NOT NULL REFERENCES public.weddings(id) ON DELETE CASCADE,
  plan_name TEXT NOT NULL CHECK (plan_name IN ('starter', 'royal', 'heritage')),
  amount_inr NUMERIC(10, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('trial', 'active', 'past_due', 'cancelled')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ
);

-- 10. NOTIFICATIONS
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wedding_id UUID REFERENCES public.weddings(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'gift' CHECK (type IN ('gift', 'payment', 'family', 'system')),
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. WEDDING CARDS (Animated Shareable Invitations)
CREATE TABLE IF NOT EXISTS public.wedding_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wedding_id UUID REFERENCES public.weddings(id) ON DELETE SET NULL,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  slug TEXT UNIQUE NOT NULL,
  groom_name TEXT NOT NULL,
  bride_name TEXT NOT NULL,
  marriage_date DATE NOT NULL,
  wedding_time TEXT NOT NULL,
  venue_name TEXT NOT NULL,
  venue_address TEXT NOT NULL,
  maps_url TEXT,
  schedule_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  invitation_message TEXT NOT NULL,
  rsvp_phone TEXT,
  theme TEXT NOT NULL DEFAULT 'royal_gold' CHECK (theme IN ('royal_gold', 'floral_pastel', 'traditional')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. REPORTED ISSUES
CREATE TABLE IF NOT EXISTS public.reported_issues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wedding_id UUID REFERENCES public.weddings(id) ON DELETE SET NULL,
  reporter_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_review', 'resolved')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for foreign keys and query performance
CREATE INDEX IF NOT EXISTS idx_weddings_slug ON public.weddings(slug);
CREATE INDEX IF NOT EXISTS idx_weddings_owner ON public.weddings(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_wedding_members_wedding ON public.wedding_members(wedding_id);
CREATE INDEX IF NOT EXISTS idx_wedding_members_user ON public.wedding_members(user_id);
CREATE INDEX IF NOT EXISTS idx_wedding_members_invited_by ON public.wedding_members(invited_by);
CREATE INDEX IF NOT EXISTS idx_guests_wedding ON public.guests(wedding_id);
CREATE INDEX IF NOT EXISTS idx_gifts_wedding ON public.gifts(wedding_id);
CREATE INDEX IF NOT EXISTS idx_gifts_guest ON public.gifts(guest_id);
CREATE INDEX IF NOT EXISTS idx_payments_wedding_status ON public.payments(wedding_id, status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_unique_verified_utr ON public.payments(LOWER(transaction_ref)) WHERE transaction_ref IS NOT NULL AND transaction_ref <> '' AND status = 'verified';
CREATE INDEX IF NOT EXISTS idx_payments_guest ON public.payments(guest_id);
CREATE INDEX IF NOT EXISTS idx_payments_gift ON public.payments(gift_id);
CREATE INDEX IF NOT EXISTS idx_gift_photos_wedding ON public.gift_photos(wedding_id);
CREATE INDEX IF NOT EXISTS idx_gift_photos_gift ON public.gift_photos(gift_id);
CREATE INDEX IF NOT EXISTS idx_gift_photos_guest ON public.gift_photos(guest_id);
CREATE INDEX IF NOT EXISTS idx_qr_codes_wedding ON public.qr_codes(wedding_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_wedding ON public.subscriptions(wedding_id);
CREATE INDEX IF NOT EXISTS idx_notifications_wedding ON public.notifications(wedding_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON public.notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_wedding_cards_slug ON public.wedding_cards(slug);
CREATE INDEX IF NOT EXISTS idx_wedding_cards_user ON public.wedding_cards(user_id);
CREATE INDEX IF NOT EXISTS idx_wedding_cards_wedding ON public.wedding_cards(wedding_id);
CREATE INDEX IF NOT EXISTS idx_reported_issues_wedding ON public.reported_issues(wedding_id);

-- =============================================================================
-- ROW LEVEL SECURITY (RLS)
-- =============================================================================
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.weddings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wedding_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gift_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qr_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wedding_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reported_issues ENABLE ROW LEVEL SECURITY;

-- Helper: Check if current authenticated user is an active member of a wedding
CREATE OR REPLACE FUNCTION private.is_wedding_member(target_wedding_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
  SELECT (SELECT auth.uid()) IS NOT NULL AND (
    EXISTS (
      SELECT 1 FROM public.weddings w
      JOIN public.users u ON u.id = w.owner_user_id
      WHERE w.id = target_wedding_id AND u.auth_uid = (SELECT auth.uid())
    ) OR EXISTS (
      SELECT 1 FROM public.wedding_members wm
      JOIN public.users u ON u.id = wm.user_id
      WHERE wm.wedding_id = target_wedding_id
        AND u.auth_uid = (SELECT auth.uid())
        AND wm.status = 'active'
    )
  );
$$;

REVOKE ALL ON FUNCTION private.is_wedding_member(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.is_wedding_member(UUID) TO authenticated;

-- Explicit schema & table privileges for Supabase API roles (RLS still enforces row-level access)
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL ROUTINES IN SCHEMA public TO service_role;

GRANT SELECT (id, auth_uid, bride_name, groom_name, full_name, email, mobile, role, is_active, created_at, updated_at) ON public.users TO authenticated;
GRANT UPDATE (bride_name, groom_name, full_name, mobile, updated_at) ON public.users TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.weddings TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.wedding_members TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.wedding_cards TO authenticated;
GRANT SELECT, DELETE ON public.guests TO authenticated;
GRANT SELECT ON public.gifts TO authenticated;
GRANT SELECT ON public.payments TO authenticated;
GRANT SELECT ON public.gift_photos TO authenticated;
GRANT SELECT ON public.qr_codes TO authenticated;
GRANT SELECT ON public.subscriptions TO authenticated;
GRANT SELECT, UPDATE ON public.notifications TO authenticated;
GRANT SELECT ON public.reported_issues TO authenticated;

-- Couples & authorized family members can read/manage ONLY their own wedding records.
-- Notice: Platform admins do NOT have blanket SELECT policies on guests/gifts/payments/gift_photos!
DROP POLICY IF EXISTS "Users read own profile" ON public.users;
CREATE POLICY "Users read own profile" ON public.users
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL AND auth_uid = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Users update own profile" ON public.users;
CREATE POLICY "Users update own profile" ON public.users
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL AND auth_uid = (SELECT auth.uid()))
  WITH CHECK ((SELECT auth.uid()) IS NOT NULL AND auth_uid = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Wedding members read wedding" ON public.weddings;
CREATE POLICY "Wedding members read wedding" ON public.weddings
  FOR SELECT TO authenticated
  USING (private.is_wedding_member(id));

DROP POLICY IF EXISTS "Users create own wedding" ON public.weddings;
CREATE POLICY "Users create own wedding" ON public.weddings
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = owner_user_id AND u.auth_uid = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "Wedding owners update wedding" ON public.weddings;
CREATE POLICY "Wedding owners update wedding" ON public.weddings
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = owner_user_id AND u.auth_uid = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = owner_user_id AND u.auth_uid = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "Wedding owners delete wedding" ON public.weddings;
CREATE POLICY "Wedding owners delete wedding" ON public.weddings
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = owner_user_id AND u.auth_uid = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "Wedding members read members" ON public.wedding_members;
CREATE POLICY "Wedding members read members" ON public.wedding_members
  FOR SELECT TO authenticated
  USING (private.is_wedding_member(wedding_id));

DROP POLICY IF EXISTS "Wedding owners manage members" ON public.wedding_members;
DROP POLICY IF EXISTS "Wedding owners insert members" ON public.wedding_members;
CREATE POLICY "Wedding owners insert members" ON public.wedding_members
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.weddings w
      JOIN public.users u ON u.id = w.owner_user_id
      WHERE w.id = wedding_id AND u.auth_uid = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "Wedding owners update members" ON public.wedding_members;
CREATE POLICY "Wedding owners update members" ON public.wedding_members
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.weddings w
      JOIN public.users u ON u.id = w.owner_user_id
      WHERE w.id = wedding_id AND u.auth_uid = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.weddings w
      JOIN public.users u ON u.id = w.owner_user_id
      WHERE w.id = wedding_id AND u.auth_uid = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "Wedding owners delete members" ON public.wedding_members;
CREATE POLICY "Wedding owners delete members" ON public.wedding_members
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.weddings w
      JOIN public.users u ON u.id = w.owner_user_id
      WHERE w.id = wedding_id AND u.auth_uid = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "Users manage own wedding cards" ON public.wedding_cards;
CREATE POLICY "Users manage own wedding cards" ON public.wedding_cards
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = user_id AND u.auth_uid = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = user_id AND u.auth_uid = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "Wedding members read guests" ON public.guests;
CREATE POLICY "Wedding members read guests" ON public.guests
  FOR SELECT TO authenticated
  USING (private.is_wedding_member(wedding_id));

DROP POLICY IF EXISTS "Wedding admins delete guests" ON public.guests;
CREATE POLICY "Wedding admins delete guests" ON public.guests
  FOR DELETE TO authenticated
  USING (private.is_wedding_member(wedding_id));

DROP POLICY IF EXISTS "Wedding members read gifts" ON public.gifts;
CREATE POLICY "Wedding members read gifts" ON public.gifts
  FOR SELECT TO authenticated
  USING (private.is_wedding_member(wedding_id));

DROP POLICY IF EXISTS "Wedding members read payments" ON public.payments;
CREATE POLICY "Wedding members read payments" ON public.payments
  FOR SELECT TO authenticated
  USING (private.is_wedding_member(wedding_id));

DROP POLICY IF EXISTS "Wedding members read gift_photos" ON public.gift_photos;
CREATE POLICY "Wedding members read gift_photos" ON public.gift_photos
  FOR SELECT TO authenticated
  USING (private.is_wedding_member(wedding_id));

DROP POLICY IF EXISTS "Wedding members read qr_codes" ON public.qr_codes;
CREATE POLICY "Wedding members read qr_codes" ON public.qr_codes
  FOR SELECT TO authenticated
  USING (private.is_wedding_member(wedding_id));

DROP POLICY IF EXISTS "Wedding members read subscriptions" ON public.subscriptions;
CREATE POLICY "Wedding members read subscriptions" ON public.subscriptions
  FOR SELECT TO authenticated
  USING (private.is_wedding_member(wedding_id));

DROP POLICY IF EXISTS "Wedding members read notifications" ON public.notifications;
CREATE POLICY "Wedding members read notifications" ON public.notifications
  FOR SELECT TO authenticated
  USING (
    user_id IN (SELECT id FROM public.users WHERE auth_uid = (SELECT auth.uid()))
    OR (wedding_id IS NOT NULL AND private.is_wedding_member(wedding_id))
  );

DROP POLICY IF EXISTS "Wedding members update notifications" ON public.notifications;
CREATE POLICY "Wedding members update notifications" ON public.notifications
  FOR UPDATE TO authenticated
  USING (
    user_id IN (SELECT id FROM public.users WHERE auth_uid = (SELECT auth.uid()))
    OR (wedding_id IS NOT NULL AND private.is_wedding_member(wedding_id))
  )
  WITH CHECK (
    user_id IN (SELECT id FROM public.users WHERE auth_uid = (SELECT auth.uid()))
    OR (wedding_id IS NOT NULL AND private.is_wedding_member(wedding_id))
  );

DROP POLICY IF EXISTS "Users read own reported issues" ON public.reported_issues;
CREATE POLICY "Users read own reported issues" ON public.reported_issues
  FOR SELECT TO authenticated
  USING (
    lower(reporter_email) = lower(coalesce((SELECT auth.jwt()) ->> 'email', ''))
  );

-- ============================================================
-- PASSWORD RESETS (Persistent OTP storage across serverless cold starts)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.password_resets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  token TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_password_resets_user ON public.password_resets(user_id);
ALTER TABLE public.password_resets ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- IDEMPOTENT SCHEMA DRIFT & CONSTRAINT MIGRATIONS
-- (Updates existing live tables that CREATE TABLE IF NOT EXISTS skips)
-- ============================================================
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS auth_uid UUID UNIQUE;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS supporting_screenshot_url TEXT;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS raw_payload JSONB;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS transaction_ref TEXT;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS upi_id TEXT;

ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS payments_provider_mode_check;
ALTER TABLE public.payments
  ADD CONSTRAINT payments_provider_mode_check
  CHECK (provider_mode IN ('direct_upi', 'ai_ocr_upi', 'razorpay_live', 'test_simulation'));

ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS payments_status_check;
ALTER TABLE public.payments
  ADD CONSTRAINT payments_status_check
  CHECK (status IN ('created', 'pending', 'unverified', 'verified', 'failed', 'refunded'));

ALTER TABLE public.gifts DROP CONSTRAINT IF EXISTS gifts_status_check;
ALTER TABLE public.gifts
  ADD CONSTRAINT gifts_status_check
  CHECK (status IN ('pending', 'unverified', 'verified', 'recorded', 'failed'));

-- ============================================================
-- AUTO-UPSERT PROFILE TRIGGER WHEN auth.users ROW IS CREATED
-- ============================================================
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP FUNCTION IF EXISTS public.handle_new_auth_user();

CREATE OR REPLACE FUNCTION private.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_bride TEXT;
  v_groom TEXT;
  v_full TEXT;
  v_mobile TEXT;
  v_role TEXT;
BEGIN
  v_bride := COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'bride_name'), ''), 'Bride');
  v_groom := COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'groom_name'), ''), 'Groom');
  v_full := COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''), v_groom || ' & ' || v_bride);
  v_mobile := COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'mobile'), ''), 'pending-' || LEFT(NEW.id::TEXT, 12));
  v_role := COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'role'), ''), 'couple');

  INSERT INTO public.users (id, auth_uid, bride_name, groom_name, full_name, email, mobile, password_hash, role, is_active)
  VALUES (
    NEW.id,
    NEW.id,
    v_bride,
    v_groom,
    v_full,
    LOWER(TRIM(NEW.email)),
    v_mobile,
    '__SUPABASE_AUTH__',
    v_role,
    TRUE
  )
  ON CONFLICT (email) DO UPDATE
  SET auth_uid = COALESCE(public.users.auth_uid, EXCLUDED.auth_uid),
      updated_at = NOW();

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.handle_new_auth_user() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION private.handle_new_auth_user();

REVOKE ALL ON TABLE public.password_resets FROM anon, authenticated;

-- ============================================================
-- SUPABASE STORAGE BUCKET ('wedding-assets') & RLS POLICIES
-- ============================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'wedding-assets',
  'wedding-assets',
  TRUE,
  8388608,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET public = TRUE,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Public read wedding-assets" ON storage.objects;
CREATE POLICY "Public read wedding-assets"
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'wedding-assets');

DROP POLICY IF EXISTS "Authenticated upload wedding-assets" ON storage.objects;
CREATE POLICY "Authenticated upload wedding-assets"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'wedding-assets');

DROP POLICY IF EXISTS "Authenticated update wedding-assets" ON storage.objects;
CREATE POLICY "Authenticated update wedding-assets"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (bucket_id = 'wedding-assets')
  WITH CHECK (bucket_id = 'wedding-assets');

DROP POLICY IF EXISTS "Anonymous guest upload wedding-assets" ON storage.objects;
CREATE POLICY "Anonymous guest upload wedding-assets"
  ON storage.objects
  FOR INSERT
  TO anon
  WITH CHECK (bucket_id = 'wedding-assets');
