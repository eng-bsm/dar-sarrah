-- ============================================================================
-- دار سَرَّة (Dar Sarrah) — Supabase PostgreSQL Production Schema v2.0
-- Run this once inside Supabase SQL Editor (https://supabase.com/dashboard)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. الأعضاء (Members)
CREATE TABLE IF NOT EXISTS public.members (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  pin_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'عضو' CHECK (role IN ('أدمن', 'عضو')),
  category TEXT NOT NULL DEFAULT 'مشارك' CHECK (category IN ('أساسي', 'مشارك')),
  phone TEXT DEFAULT '',
  avatar_emoji TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. طلبات الوالدة حفظها الله (Mom's Requests — visible to all; linked Qatta stays private)
CREATE TABLE IF NOT EXISTS public.mom_requests (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  details TEXT DEFAULT '',
  category TEXT NOT NULL DEFAULT 'مشتريات', -- مشتريات | صيانة | موعد وتوصيل | أخرى
  priority TEXT NOT NULL DEFAULT 'عادي' CHECK (priority IN ('عادي', 'عاجل')),
  status TEXT NOT NULL DEFAULT 'مفتوح' CHECK (status IN ('مفتوح', 'قيد التنفيذ', 'تم التنفيذ')),
  created_by_name TEXT NOT NULL,
  claimed_by_name TEXT DEFAULT '',
  has_qatta BOOLEAN NOT NULL DEFAULT FALSE,
  linked_qatta_code TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. القطات (Qattat — supports both Admin/Core and Private Member-Created Qattat)
CREATE TABLE IF NOT EXISTS public.qattat (
  id BIGSERIAL PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  amount NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
  type TEXT NOT NULL DEFAULT 'غير مجدولة' CHECK (type IN ('مجدولة', 'غير مجدولة')),
  status TEXT NOT NULL DEFAULT 'مفتوحة' CHECK (status IN ('مفتوحة', 'مغلقة')),
  created_by_name TEXT NOT NULL DEFAULT 'بسام',
  owner_payment_info TEXT DEFAULT '',
  participants JSONB NOT NULL DEFAULT '[]'::jsonb,
  custom_shares JSONB NOT NULL DEFAULT '{}'::jsonb,
  mom_request_id BIGINT REFERENCES public.mom_requests(id) ON DELETE SET NULL,
  qatta_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. المدفوعات (Payments — deduplicated per active payment)
CREATE TABLE IF NOT EXISTS public.payments (
  id BIGSERIAL PRIMARY KEY,
  qatta_code TEXT NOT NULL REFERENCES public.qattat(code) ON DELETE CASCADE,
  member_name TEXT NOT NULL,
  amount NUMERIC(10, 2) NOT NULL CHECK (amount >= 0),
  channel TEXT NOT NULL DEFAULT 'تحويل بنكي',
  receipt_url TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'قيد المراجعة' CHECK (status IN ('قيد المراجعة', 'معتمد', 'مرفوض')),
  paid_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Prevent duplicate non-rejected payment for same (qatta_code, member_name)
CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_unique_active
  ON public.payments (qatta_code, member_name)
  WHERE status <> 'مرفوض';

CREATE INDEX IF NOT EXISTS idx_payments_qatta ON public.payments (qatta_code);
CREATE INDEX IF NOT EXISTS idx_payments_member ON public.payments (member_name);

-- 5. ذكريات ومناسبات وأخبار الدار (Memories & Celebrations)
CREATE TABLE IF NOT EXISTS public.memories (
  id BIGSERIAL PRIMARY KEY,
  kind TEXT NOT NULL DEFAULT 'ذكريات', -- مولود | ذكرى زواج | تخرج | ذكريات | خبر
  title TEXT NOT NULL,
  body TEXT DEFAULT '',
  event_date DATE NOT NULL DEFAULT CURRENT_DATE,
  is_annual BOOLEAN NOT NULL DEFAULT FALSE,
  image_url TEXT DEFAULT '',
  author_name TEXT NOT NULL,
  reactions JSONB NOT NULL DEFAULT '{}'::jsonb,
  comments JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. الجمعات العائلية والضيافة (Gatherings & Hospitality)
CREATE TABLE IF NOT EXISTS public.gatherings (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  location TEXT DEFAULT 'بيت الوالدة حفظها الله',
  event_datetime TIMESTAMPTZ NOT NULL,
  notes TEXT DEFAULT '',
  rsvps JSONB NOT NULL DEFAULT '{}'::jsonb,         -- { "بسام": "yes" | "no" | "maybe" }
  hospitality JSONB NOT NULL DEFAULT '[]'::jsonb,   -- [ { "id": "h1", "item": "القهوة والتمر", "claimedBy": "فهد" } ]
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by_name TEXT NOT NULL DEFAULT 'بسام',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. التصويت اليومي السريع (Daily Polls)
CREATE TABLE IF NOT EXISTS public.polls (
  id BIGSERIAL PRIMARY KEY,
  question TEXT NOT NULL,
  options JSONB NOT NULL DEFAULT '[]'::jsonb,       -- [ { "id": "o1", "label": "بيت الوالدة" } ]
  votes JSONB NOT NULL DEFAULT '{}'::jsonb,         -- { "بسام": "o1" }
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by_name TEXT NOT NULL DEFAULT 'بسام',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. لوحة السكور والألعاب (Game High Scores & Monthly Points)
CREATE TABLE IF NOT EXISTS public.game_scores (
  id BIGSERIAL PRIMARY KEY,
  game_key TEXT NOT NULL,
  member_name TEXT NOT NULL,
  score NUMERIC(10, 2) NOT NULL DEFAULT 0,
  details TEXT DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (game_key, member_name)
);

-- 9. غرف الألعاب الجماعية الحية (Realtime Multiplayer Rooms: تحدي الدار / برا السالفة / إنسان حيوان نبات)
CREATE TABLE IF NOT EXISTS public.game_rooms (
  room_key TEXT PRIMARY KEY, -- 'tahadi' | 'salfa' | 'insan'
  host_name TEXT NOT NULL DEFAULT 'بسام',
  status TEXT NOT NULL DEFAULT 'idle', -- idle | lobby | playing | voting | reveal | finished
  state JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. إعدادات المنصة والهوية (App Settings)
CREATE TABLE IF NOT EXISTS public.app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- Secure Auth RPC Functions (PINs hashed with bcrypt via pgcrypto)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.dar_login(p_name TEXT, p_pin TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_member RECORD;
BEGIN
  SELECT id, name, role, category, phone, avatar_emoji, pin_hash
  INTO v_member
  FROM public.members
  WHERE trim(name) = trim(p_name)
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'الاسم أو الرمز السري غير صحيح');
  END IF;

  IF v_member.pin_hash = crypt(trim(p_pin), v_member.pin_hash) THEN
    RETURN jsonb_build_object(
      'ok', true,
      'member', jsonb_build_object(
        'id', v_member.id,
        'name', v_member.name,
        'role', v_member.role,
        'category', v_member.category,
        'phone', v_member.phone,
        'avatar_emoji', v_member.avatar_emoji
      )
    );
  END IF;

  RETURN jsonb_build_object('ok', false, 'error', 'الاسم أو الرمز السري غير صحيح');
END;
$$;

CREATE OR REPLACE FUNCTION public.dar_register(p_name TEXT, p_pin TEXT, p_phone TEXT DEFAULT '')
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_clean_name TEXT := trim(p_name);
  v_role TEXT;
  v_cat TEXT;
  v_member RECORD;
BEGIN
  IF v_clean_name = '' OR p_pin !~ '^\d{4}$' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'يرجى إدخال الاسم ورمز سري من 4 أرقام');
  END IF;

  IF EXISTS (SELECT 1 FROM public.members WHERE trim(name) = v_clean_name) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'هذا الاسم مسجل مسبقاً');
  END IF;

  v_role := CASE WHEN v_clean_name = 'بسام' THEN 'أدمن' ELSE 'عضو' END;
  v_cat := CASE WHEN v_clean_name = ANY(ARRAY['علي','حسين','سعد','سلطان','فهد','محمد','بسام']) THEN 'أساسي' ELSE 'مشارك' END;

  INSERT INTO public.members (name, pin_hash, role, category, phone)
  VALUES (v_clean_name, crypt(trim(p_pin), gen_salt('bf', 8)), v_role, v_cat, trim(COALESCE(p_phone, '')))
  RETURNING id, name, role, category, phone, avatar_emoji INTO v_member;

  RETURN jsonb_build_object(
    'ok', true,
    'member', jsonb_build_object(
      'id', v_member.id,
      'name', v_member.name,
      'role', v_member.role,
      'category', v_member.category,
      'phone', v_member.phone,
      'avatar_emoji', v_member.avatar_emoji
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.dar_reset_pin(p_member_id BIGINT, p_new_pin TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  IF p_new_pin !~ '^\d{4}$' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'الرمز السري يجب أن يتكون من 4 أرقام');
  END IF;
  UPDATE public.members
  SET pin_hash = crypt(trim(p_new_pin), gen_salt('bf', 8))
  WHERE id = p_member_id;
  RETURN jsonb_build_object('ok', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.dar_update_member(p_member_id BIGINT, p_category TEXT, p_phone TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  UPDATE public.members
  SET
    category = CASE WHEN p_category IN ('أساسي', 'مشارك') THEN p_category ELSE category END,
    phone = trim(COALESCE(p_phone, ''))
  WHERE id = p_member_id;
  RETURN jsonb_build_object('ok', true);
END;
$$;

-- Keep-Alive RPC called by GitHub Actions twice weekly to prevent Free Tier 7-day auto-pause
CREATE OR REPLACE FUNCTION public.dar_keepalive()
RETURNS JSONB
LANGUAGE sql
SECURITY DEFINER
AS $$
  SELECT jsonb_build_object('ok', true, 'ts', NOW(), 'qattat_count', (SELECT count(*) FROM public.qattat));
$$;

-- Safe View exposing members WITHOUT pin_hash
CREATE OR REPLACE VIEW public.members_public AS
  SELECT id, name, role, category, phone, avatar_emoji, created_at
  FROM public.members;

-- ============================================================================
-- Row Level Security (Protect pin_hash strictly)
-- ============================================================================
ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "No direct read of members with hashes" ON public.members;
CREATE POLICY "No direct read of members with hashes" ON public.members FOR SELECT USING (false);

GRANT SELECT ON public.members_public TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dar_login(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dar_register(TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dar_reset_pin(BIGINT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dar_update_member(BIGINT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dar_keepalive() TO anon, authenticated;

-- Family Private Workspace Policies (tables accessible via anon key over HTTPS)
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['mom_requests','qattat','payments','memories','gatherings','polls','game_scores','game_rooms','app_settings']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
    EXECUTE format('DROP POLICY IF EXISTS "dar_all_%I" ON public.%I;', t, t);
    EXECUTE format('CREATE POLICY "dar_all_%I" ON public.%I FOR ALL USING (true) WITH CHECK (true);', t, t);
  END LOOP;
END $$;

-- ============================================================================
-- Enable Supabase Realtime for Live Multiplayer & Instant Updates
-- ============================================================================
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['qattat','payments','mom_requests','memories','gatherings','polls','game_scores','game_rooms','app_settings']
  LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I;', t);
    EXCEPTION WHEN duplicate_object THEN
      NULL;
    END;
  END LOOP;
END $$;

-- Storage bucket for compressed receipts, logo, BSM Ai avatar & family memories
INSERT INTO storage.buckets (id, name, public)
VALUES ('dar-sarrah-media', 'dar-sarrah-media', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public read dar media" ON storage.objects;
CREATE POLICY "Public read dar media" ON storage.objects FOR SELECT USING (bucket_id = 'dar-sarrah-media');
DROP POLICY IF EXISTS "Family upload dar media" ON storage.objects;
CREATE POLICY "Family upload dar media" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'dar-sarrah-media');
DROP POLICY IF EXISTS "Family update dar media" ON storage.objects;
CREATE POLICY "Family update dar media" ON storage.objects FOR UPDATE USING (bucket_id = 'dar-sarrah-media');
DROP POLICY IF EXISTS "Family delete dar media" ON storage.objects;
CREATE POLICY "Family delete dar media" ON storage.objects FOR DELETE USING (bucket_id = 'dar-sarrah-media');
