-- =============================================================================
-- WEDDING BOOK — SUPABASE POSTGRESQL SCHEMA WITH ROW LEVEL SECURITY (RLS)
-- "Every Gift Has a Story. Every Memory Deserves a Place."
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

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
  role TEXT NOT NULL DEFAULT 'couple' CHECK (role IN ('couple', 'family_admin', 'family_viewer', 'admin')),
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

-- 6. PAYMENTS (Server-verified Razorpay UPI transactions)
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
  provider_mode TEXT NOT NULL DEFAULT 'razorpay_live' CHECK (provider_mode IN ('razorpay_live', 'test_simulation', 'direct_upi')),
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

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_weddings_slug ON public.weddings(slug);
CREATE INDEX IF NOT EXISTS idx_guests_wedding ON public.guests(wedding_id);
CREATE INDEX IF NOT EXISTS idx_gifts_wedding ON public.gifts(wedding_id);
CREATE INDEX IF NOT EXISTS idx_payments_wedding_status ON public.payments(wedding_id, status);
CREATE INDEX IF NOT EXISTS idx_gift_photos_wedding ON public.gift_photos(wedding_id);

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

-- Helper: Check if current authenticated user is an active member of a wedding
CREATE OR REPLACE FUNCTION public.is_wedding_member(target_wedding_id UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.weddings w
    JOIN public.users u ON u.id = w.owner_user_id
    WHERE w.id = target_wedding_id AND u.auth_uid = auth.uid()
  ) OR EXISTS (
    SELECT 1 FROM public.wedding_members wm
    JOIN public.users u ON u.id = wm.user_id
    WHERE wm.wedding_id = target_wedding_id
      AND u.auth_uid = auth.uid()
      AND wm.status = 'active'
  );
$$ LANGUAGE SQL SECURITY DEFINER STABLE;

-- Couples & authorized family members can read/manage ONLY their own wedding records.
-- Notice: Platform admins do NOT have blanket SELECT policies on guests/gifts/payments/gift_photos!
CREATE POLICY "Users read own profile" ON public.users
  FOR SELECT USING (auth_uid = auth.uid());

CREATE POLICY "Users update own profile" ON public.users
  FOR UPDATE USING (auth_uid = auth.uid());

CREATE POLICY "Wedding members read wedding" ON public.weddings
  FOR SELECT USING (public.is_wedding_member(id));

CREATE POLICY "Users create own wedding" ON public.weddings
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM public.users u WHERE u.id = owner_user_id AND u.auth_uid = auth.uid())
  );

CREATE POLICY "Wedding owners update wedding" ON public.weddings
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM public.users u WHERE u.id = owner_user_id AND u.auth_uid = auth.uid())
  );

CREATE POLICY "Wedding owners delete wedding" ON public.weddings
  FOR DELETE USING (
    EXISTS (SELECT 1 FROM public.users u WHERE u.id = owner_user_id AND u.auth_uid = auth.uid())
  );

CREATE POLICY "Users manage own wedding cards" ON public.wedding_cards
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.users u WHERE u.id = user_id AND u.auth_uid = auth.uid())
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.users u WHERE u.id = user_id AND u.auth_uid = auth.uid())
  );

CREATE POLICY "Wedding members read guests" ON public.guests
  FOR SELECT USING (public.is_wedding_member(wedding_id));

CREATE POLICY "Wedding admins delete guests" ON public.guests
  FOR DELETE USING (public.is_wedding_member(wedding_id));

CREATE POLICY "Wedding members read gifts" ON public.gifts
  FOR SELECT USING (public.is_wedding_member(wedding_id));

CREATE POLICY "Wedding members read payments" ON public.payments
  FOR SELECT USING (public.is_wedding_member(wedding_id));

CREATE POLICY "Wedding members read gift_photos" ON public.gift_photos
  FOR SELECT USING (public.is_wedding_member(wedding_id));

CREATE POLICY "Wedding members read qr_codes" ON public.qr_codes
  FOR SELECT USING (public.is_wedding_member(wedding_id));

CREATE POLICY "Wedding members read notifications" ON public.notifications
  FOR SELECT USING (
    user_id IN (SELECT id FROM public.users WHERE auth_uid = auth.uid())
    OR (wedding_id IS NOT NULL AND public.is_wedding_member(wedding_id))
  );
