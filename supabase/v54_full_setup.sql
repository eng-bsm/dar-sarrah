-- ============================================================================
-- دار سَرَّة — v54 Full Setup (Web Push + Daily Engagement + Security)
-- شغّل هذا الملف مرة واحدة فقط في: Supabase Dashboard -> SQL Editor -> Run
-- آمن لإعادة التشغيل في أي وقت (Idempotent)
-- ============================================================================

-- 1) حماية خصوصية أرقام الجوال في العرض العام members_public
CREATE OR REPLACE VIEW public.members_public AS
  SELECT id, name, role, category, avatar_emoji, created_at
  FROM public.members;

-- 2) دالة آمنة لتصفير الرمز السري للأعضاء (تتحقق من رمز الأدمن)
CREATE OR REPLACE FUNCTION public.dar_reset_pin_secure(p_admin_name TEXT, p_admin_pin TEXT, p_member_id BIGINT, p_new_pin TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_admin RECORD;
BEGIN
  SELECT id, role, pin_hash INTO v_admin
  FROM public.members
  WHERE trim(name) = trim(p_admin_name) AND (role = 'أدمن' OR trim(name) = 'بسام')
  LIMIT 1;

  IF NOT FOUND OR v_admin.pin_hash <> crypt(trim(p_admin_pin), v_admin.pin_hash) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'غير مصرح — تحقق من صلاحية الأدمن');
  END IF;

  IF p_new_pin !~ '^\d{4}$' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'الرمز السري يجب أن يتكون من 4 أرقام');
  END IF;

  UPDATE public.members
  SET pin_hash = crypt(trim(p_new_pin), gen_salt('bf', 8))
  WHERE id = p_member_id;

  RETURN jsonb_build_object('ok', true);
END;
$$;

-- 3) جدول اشتراكات الإشعارات الفورية (Web Push — يعمل حتى والتطبيق مغلق)
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id BIGSERIAL PRIMARY KEY,
  member_name TEXT NOT NULL,
  endpoint TEXT UNIQUE NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_agent TEXT DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_push_subs_member ON public.push_subscriptions(member_name);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "dar_push_select" ON public.push_subscriptions;
DROP POLICY IF EXISTS "dar_push_insert" ON public.push_subscriptions;
DROP POLICY IF EXISTS "dar_push_update" ON public.push_subscriptions;
CREATE POLICY "dar_push_select" ON public.push_subscriptions FOR SELECT USING (true);
CREATE POLICY "dar_push_insert" ON public.push_subscriptions FOR INSERT WITH CHECK (true);
CREATE POLICY "dar_push_update" ON public.push_subscriptions FOR UPDATE USING (true) WITH CHECK (true);
-- القراءة والحذف محصورة بدالة send-push عبر Service Role فقط

-- 4) جدول إحصائيات التفاعل اليومي المستقل (بدل تضخم جدول app_settings)
CREATE TABLE IF NOT EXISTS public.daily_engagement (
  date_key TEXT NOT NULL,
  member_name TEXT NOT NULL,
  visits INTEGER NOT NULL DEFAULT 1,
  seconds INTEGER NOT NULL DEFAULT 0,
  tabs JSONB NOT NULL DEFAULT '{}'::jsonb,
  mode TEXT NOT NULL DEFAULT 'web',
  platform TEXT NOT NULL DEFAULT 'desktop',
  used_app BOOLEAN NOT NULL DEFAULT false,
  last_seen TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (date_key, member_name)
);

CREATE INDEX IF NOT EXISTS idx_daily_eng_date ON public.daily_engagement(date_key DESC);

ALTER TABLE public.daily_engagement ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "dar_eng_select" ON public.daily_engagement;
DROP POLICY IF EXISTS "dar_eng_insert" ON public.daily_engagement;
DROP POLICY IF EXISTS "dar_eng_update" ON public.daily_engagement;
CREATE POLICY "dar_eng_select" ON public.daily_engagement FOR SELECT USING (true);
CREATE POLICY "dar_eng_insert" ON public.daily_engagement FOR INSERT WITH CHECK (true);
CREATE POLICY "dar_eng_update" ON public.daily_engagement FOR UPDATE USING (true) WITH CHECK (true);

-- 5) نقل الإحصائيات القديمة من app_settings إلى daily_engagement وتنظيف app_settings
INSERT INTO public.daily_engagement (date_key, member_name, visits, seconds, tabs, mode, platform, used_app, last_seen, updated_at)
SELECT
  substring(key FROM 6 FOR 10) AS date_key,
  substring(key FROM 17) AS member_name,
  GREATEST(1, COALESCE((value::jsonb ->> 'visits')::int, 1)) AS visits,
  GREATEST(0, COALESCE((value::jsonb ->> 'seconds')::int, 0)) AS seconds,
  COALESCE(value::jsonb -> 'tabs', '{}'::jsonb) AS tabs,
  COALESCE(NULLIF(value::jsonb ->> 'mode', ''), 'web') AS mode,
  COALESCE(NULLIF(value::jsonb ->> 'platform', ''), 'desktop') AS platform,
  COALESCE((value::jsonb ->> 'usedApp')::boolean, (value::jsonb ->> 'mode') = 'app', false) AS used_app,
  COALESCE(NULLIF(value::jsonb ->> 'lastSeen', '')::timestamptz, updated_at, NOW()) AS last_seen,
  COALESCE(updated_at, NOW()) AS updated_at
FROM public.app_settings
WHERE key ~ '^stat_\d{4}-\d{2}-\d{2}_.+$'
  AND value LIKE '{%'
ON CONFLICT (date_key, member_name) DO UPDATE SET
  visits = GREATEST(public.daily_engagement.visits, EXCLUDED.visits),
  seconds = GREATEST(public.daily_engagement.seconds, EXCLUDED.seconds),
  used_app = public.daily_engagement.used_app OR EXCLUDED.used_app,
  last_seen = GREATEST(public.daily_engagement.last_seen, EXCLUDED.last_seen);

DELETE FROM public.app_settings
WHERE key ~ '^stat_\d{4}-\d{2}-\d{2}_.+$';
