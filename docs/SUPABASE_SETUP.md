# دليل تفعيل Supabase لمنصة «دار سَرَّة» (في دقيقتين فقط)

تعمل المنصة حالياً تلقائياً ببيانات Google Sheets، وبمجرد تنفيذ هذه الخطوات الأربع السريعة تتحول المنصة إلى **سرعة تطبيقات الجوال (< 150ms) وتزامن لحظي كامل للألعاب الجماعية (Realtime)** مجاناً تماماً:

---

## الخطوة 1: إنشاء مشروع مجاني في Supabase (30 ثانية)
1. ادخل إلى [supabase.com](https://supabase.com) وسجّل بحسابك في GitHub (مجاناً بدون بطاقة).
2. اضغط **New Project**، سمّه `dar-sarrah`، اختر كلمة مرور قوية، واختر أقرب منطقة (مثل `Europe (Frankfurt)` أو `Middle East` إن توفرت)، ثم اضغط **Create new project**.

## الخطوة 2: إنشاء الجداول وترحيل بيانات 2026 (30 ثانية)
1. من القائمة الجانبية افتح **SQL Editor** ← **New query**.
2. انسخ محتوى ملف [`supabase/schema.sql`](../supabase/schema.sql) واضغط **Run** (ينشئ الجداول، التشفير، التخزين، والتزامن اللحظي).
3. افتح **New query** مرة أخرى، انسخ محتوى [`supabase/seed_2026.sql`](../supabase/seed_2026.sql) واضغط **Run** (يرحّل الأعضاء، الـ 18 قطة التاريخية لعام 2026، الـ 117 دفعة المعتمدة، الألعاب، والإعدادات).
   > ملاحظة أمان: يتم إنشاء الأعضاء برمز مبدئي `1234` في الملف العام (لأن المستودع عام)؛ يمكنك تعديل رموز الأعضاء بضغطة زر من **لوحة الأدمن ← إدارة الأعضاء** داخل المنصة!

## الخطوة 3: ربط المنصة بـ Supabase (30 ثانية)
1. من إعدادات مشروعك في Supabase اذهب إلى **Project Settings ← API**.
2. انسخ:
   - **Project URL** (مثال: `https://xxxx.supabase.co`)
   - **anon public key**
3. افتح [`frontend/js/config.js`](../frontend/js/config.js) في GitHub وضع القيمتين في `SUPABASE_URL` و `SUPABASE_ANON_KEY` واحفظ (أو اختبرها مباشرة من **لوحة الأدمن ← ربط Supabase** داخل المنصة!).

## الخطوة 4: منع التوقف التلقائي (Keep-Alive مجاني — 30 ثانية)
1. في مستودع GitHub (`eng-bsm/dar-sarrah`) اذهب إلى **Settings ← Secrets and variables ← Actions**.
2. أضف سرَّين جديدين: `SUPABASE_URL` و `SUPABASE_ANON_KEY`.
3. مهمة [`.github/workflows/supabase-keepalive.yml`](../.github/workflows/supabase-keepalive.yml) ستعمل تلقائياً كل أحد وأربعاء لتبقي المشروع نشطاً 24/7 طوال السنة مجاناً!

## (اختياري) تفعيل BSM Ai عبر Supabase Edge Function
المساعد `BSM Ai` يعمل حالياً عبر GAS Proxy أو Supabase Edge Function؛ لنشر دالة Supabase Edge Function:
```bash
supabase functions deploy bsm-ai --no-verify-jwt
supabase secrets set GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
```
