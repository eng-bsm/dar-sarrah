-- ============================================================================
-- دار سَرَّة — v51 Security Hardening & Web Push Subscriptions Migration
-- شغّل هذا الملف مرة واحدة في Supabase Dashboard -> SQL Editor
-- ============================================================================

-- 1) إخفاء رقم الجوال من العرض العام members_public (حماية خصوصية العائلة)
CREATE OR REPLACE VIEW public.members_public AS
  SELECT id, name, role, category, avatar_emoji, created_at
  FROM public.members;

-- 2) حماية دوال الأدمن (تصفير PIN وتعديل بيانات الأعضاء) بكلمة سر الأدمن أو تحقق هوية
-- ملاحظة: يتطلب تمرير p_admin_pin (رمز بسام) لتنفيذ التغيير من أي مكان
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

-- 3) جدول اشتراكات Web Push (لإشعارات الجوال الحقيقية والتطبيق مغلق على iOS PWA و Android)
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
DROP POLICY IF EXISTS "dar_push_insert" ON public.push_subscriptions;
DROP POLICY IF EXISTS "dar_push_update" ON public.push_subscriptions;
CREATE POLICY "dar_push_insert" ON public.push_subscriptions FOR INSERT WITH CHECK (true);
CREATE POLICY "dar_push_update" ON public.push_subscriptions FOR UPDATE USING (true) WITH CHECK (true);
-- القراءة محصورة بـ Service Role فقط داخل Edge Function (send-push)
