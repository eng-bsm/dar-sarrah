-- ============================================================================
-- دار سَرَّة — ترحيل بيانات 2026 الكاملة (منظّفة بدون أرقام سرية أو جوالات خاصة)
-- Run after supabase/schema.sql in Supabase SQL Editor
-- ============================================================================

-- 1. الأعضاء (رمز مبدئي 1234 — يتم تحديثه من لوحة الأدمن داخل المنصة)
INSERT INTO public.members (name, pin_hash, role, category) VALUES ('بسام', crypt('1234', gen_salt('bf', 8)), 'أدمن', 'أساسي') ON CONFLICT (name) DO NOTHING;
INSERT INTO public.members (name, pin_hash, role, category) VALUES ('حسين', crypt('1234', gen_salt('bf', 8)), 'عضو', 'أساسي') ON CONFLICT (name) DO NOTHING;
INSERT INTO public.members (name, pin_hash, role, category) VALUES ('سلطان', crypt('1234', gen_salt('bf', 8)), 'عضو', 'أساسي') ON CONFLICT (name) DO NOTHING;
INSERT INTO public.members (name, pin_hash, role, category) VALUES ('سعد', crypt('1234', gen_salt('bf', 8)), 'عضو', 'أساسي') ON CONFLICT (name) DO NOTHING;
INSERT INTO public.members (name, pin_hash, role, category) VALUES ('فهد', crypt('1234', gen_salt('bf', 8)), 'عضو', 'أساسي') ON CONFLICT (name) DO NOTHING;
INSERT INTO public.members (name, pin_hash, role, category) VALUES ('علي', crypt('1234', gen_salt('bf', 8)), 'عضو', 'أساسي') ON CONFLICT (name) DO NOTHING;
INSERT INTO public.members (name, pin_hash, role, category) VALUES ('منصور', crypt('1234', gen_salt('bf', 8)), 'عضو', 'مشارك') ON CONFLICT (name) DO NOTHING;
INSERT INTO public.members (name, pin_hash, role, category) VALUES ('أبو ثامر', crypt('1234', gen_salt('bf', 8)), 'عضو', 'مشارك') ON CONFLICT (name) DO NOTHING;
INSERT INTO public.members (name, pin_hash, role, category) VALUES ('محمد', crypt('1234', gen_salt('bf', 8)), 'عضو', 'أساسي') ON CONFLICT (name) DO NOTHING;
INSERT INTO public.members (name, pin_hash, role, category) VALUES ('شوق', crypt('1234', gen_salt('bf', 8)), 'عضو', 'مشارك') ON CONFLICT (name) DO NOTHING;

-- 2. القطات التاريخية 2026 (18 قطة)
INSERT INTO public.qattat (code, title, amount, type, status, created_by_name, participants, qatta_date) VALUES ('H1', 'راتب خادمة أمي - يناير 2026', 285.00, 'مجدولة', 'مغلقة', 'بسام', '["علي", "حسين", "سعد", "سلطان", "فهد", "محمد", "بسام"]'::jsonb, '2026-01-25') ON CONFLICT (code) DO NOTHING;
INSERT INTO public.qattat (code, title, amount, type, status, created_by_name, participants, qatta_date) VALUES ('H2', 'راتب خادمة أمي - فبراير 2026', 285.00, 'مجدولة', 'مغلقة', 'بسام', '["علي", "حسين", "سعد", "سلطان", "فهد", "محمد", "بسام"]'::jsonb, '2026-02-25') ON CONFLICT (code) DO NOTHING;
INSERT INTO public.qattat (code, title, amount, type, status, created_by_name, participants, qatta_date) VALUES ('H3', 'راتب خادمة أمي - مارس 2026', 285.00, 'مجدولة', 'مغلقة', 'بسام', '["علي", "حسين", "سعد", "سلطان", "فهد", "محمد", "بسام"]'::jsonb, '2026-03-25') ON CONFLICT (code) DO NOTHING;
INSERT INTO public.qattat (code, title, amount, type, status, created_by_name, participants, qatta_date) VALUES ('H4', 'راتب خادمة أمي - أبريل 2026', 285.00, 'مجدولة', 'مغلقة', 'بسام', '["علي", "حسين", "سعد", "سلطان", "فهد", "محمد", "بسام"]'::jsonb, '2026-04-25') ON CONFLICT (code) DO NOTHING;
INSERT INTO public.qattat (code, title, amount, type, status, created_by_name, participants, qatta_date) VALUES ('H5', 'قطة استراحة بيت جدي', 275.00, 'غير مجدولة', 'مغلقة', 'بسام', '["علي", "حسين", "سعد", "سلطان", "فهد", "محمد", "بسام"]'::jsonb, '2026-04-28') ON CONFLICT (code) DO NOTHING;
INSERT INTO public.qattat (code, title, amount, type, status, created_by_name, participants, qatta_date) VALUES ('H6', 'راتب خادمة أمي - مايو 2026', 285.00, 'مجدولة', 'مغلقة', 'بسام', '["علي", "حسين", "سعد", "سلطان", "فهد", "محمد", "بسام"]'::jsonb, '2026-05-25') ON CONFLICT (code) DO NOTHING;
INSERT INTO public.qattat (code, title, amount, type, status, created_by_name, participants, qatta_date) VALUES ('H7', 'تأهيل حمّام الوالدة - الدفعة الأولى', 915.00, 'غير مجدولة', 'مغلقة', 'بسام', '["علي", "حسين", "سعد", "سلطان", "فهد", "محمد", "بسام"]'::jsonb, '2026-05-28') ON CONFLICT (code) DO NOTHING;
INSERT INTO public.qattat (code, title, amount, type, status, created_by_name, participants, qatta_date) VALUES ('H8', 'تأهيل حمّام الوالدة - الدفعة الثانية', 1163.00, 'غير مجدولة', 'مغلقة', 'بسام', '["علي", "حسين", "سعد", "سلطان", "فهد", "محمد", "بسام"]'::jsonb, '2026-06-05') ON CONFLICT (code) DO NOTHING;
INSERT INTO public.qattat (code, title, amount, type, status, created_by_name, participants, qatta_date) VALUES ('H9', 'تأهيل حمّام الوالدة - الدفعة الثالثة', 457.00, 'غير مجدولة', 'مغلقة', 'بسام', '["علي", "حسين", "سعد", "سلطان", "فهد", "محمد", "بسام"]'::jsonb, '2026-06-15') ON CONFLICT (code) DO NOTHING;
INSERT INTO public.qattat (code, title, amount, type, status, created_by_name, participants, qatta_date) VALUES ('H10', 'راتب خادمة أمي - يونيو 2026', 285.00, 'مجدولة', 'مغلقة', 'بسام', '["علي", "حسين", "سعد", "سلطان", "فهد", "محمد", "بسام"]'::jsonb, '2026-06-25') ON CONFLICT (code) DO NOTHING;
INSERT INTO public.qattat (code, title, amount, type, status, created_by_name, participants, qatta_date) VALUES ('H11', 'راتب خادمة أمي - يوليو 2026', 285.00, 'مجدولة', 'مغلقة', 'بسام', '["علي", "حسين", "سعد", "سلطان", "فهد", "محمد", "بسام"]'::jsonb, '2026-07-25') ON CONFLICT (code) DO NOTHING;
INSERT INTO public.qattat (code, title, amount, type, status, created_by_name, participants, qatta_date) VALUES ('H12', 'راتب خادمة أمي - أغسطس 2026', 285.00, 'مجدولة', 'مغلقة', 'بسام', '["علي", "حسين", "سعد", "سلطان", "فهد", "محمد", "بسام"]'::jsonb, '2026-08-25') ON CONFLICT (code) DO NOTHING;
INSERT INTO public.qattat (code, title, amount, type, status, created_by_name, participants, qatta_date) VALUES ('H13', 'راتب خادمة أمي - سبتمبر 2026', 285.00, 'مجدولة', 'مغلقة', 'بسام', '["علي", "حسين", "سعد", "سلطان", "فهد", "محمد", "بسام"]'::jsonb, '2026-09-25') ON CONFLICT (code) DO NOTHING;
INSERT INTO public.qattat (code, title, amount, type, status, created_by_name, participants, qatta_date) VALUES ('H14', 'راتب خادمة أمي - أكتوبر 2026', 285.00, 'مجدولة', 'مغلقة', 'بسام', '["علي", "حسين", "سعد", "سلطان", "فهد", "محمد", "بسام"]'::jsonb, '2026-10-25') ON CONFLICT (code) DO NOTHING;
INSERT INTO public.qattat (code, title, amount, type, status, created_by_name, participants, qatta_date) VALUES ('H15', 'راتب خادمة أمي - نوفمبر 2026', 285.00, 'مجدولة', 'مغلقة', 'بسام', '["علي", "حسين", "سعد", "سلطان", "فهد", "محمد", "بسام"]'::jsonb, '2026-11-25') ON CONFLICT (code) DO NOTHING;
INSERT INTO public.qattat (code, title, amount, type, status, created_by_name, participants, qatta_date) VALUES ('H16', 'علاج الخادمة - نوفمبر 2026', 86.00, 'غير مجدولة', 'مغلقة', 'بسام', '["علي", "حسين", "سعد", "سلطان", "فهد", "محمد", "بسام"]'::jsonb, '2026-11-25') ON CONFLICT (code) DO NOTHING;
INSERT INTO public.qattat (code, title, amount, type, status, created_by_name, participants, qatta_date) VALUES ('Q17', 'قطة عشاء خفيف', 76.67, 'غير مجدولة', 'مغلقة', 'بسام', '["بسام", "فهد", "منصور"]'::jsonb, '2026-12-08') ON CONFLICT (code) DO NOTHING;
INSERT INTO public.qattat (code, title, amount, type, status, created_by_name, participants, qatta_date) VALUES ('Q18', 'هدية للأم', 500.00, 'غير مجدولة', 'مغلقة', 'بسام', '["بسام", "شوق"]'::jsonb, '2026-12-11') ON CONFLICT (code) DO NOTHING;

-- 3. المدفوعات التاريخية 2026 (117 دفعة منظّفة بدون التكرار)
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H1', 'علي', 285.00, 'تحويل بنكي', 'معتمد', '2026-01-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H1', 'حسين', 285.00, 'تحويل بنكي', 'معتمد', '2026-01-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H1', 'سعد', 285.00, 'تحويل بنكي', 'معتمد', '2026-01-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H1', 'سلطان', 285.00, 'تحويل بنكي', 'معتمد', '2026-01-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H1', 'فهد', 285.00, 'تحويل بنكي', 'معتمد', '2026-01-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H1', 'محمد', 285.00, 'تحويل بنكي', 'معتمد', '2026-01-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H1', 'بسام', 285.00, 'تحويل بنكي', 'معتمد', '2026-01-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H2', 'علي', 285.00, 'تحويل بنكي', 'معتمد', '2026-02-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H2', 'حسين', 285.00, 'تحويل بنكي', 'معتمد', '2026-02-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H2', 'سعد', 285.00, 'تحويل بنكي', 'معتمد', '2026-02-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H2', 'سلطان', 285.00, 'تحويل بنكي', 'معتمد', '2026-02-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H2', 'فهد', 285.00, 'تحويل بنكي', 'معتمد', '2026-02-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H2', 'محمد', 285.00, 'تحويل بنكي', 'معتمد', '2026-02-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H2', 'بسام', 285.00, 'تحويل بنكي', 'معتمد', '2026-02-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H3', 'علي', 285.00, 'تحويل بنكي', 'معتمد', '2026-03-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H3', 'حسين', 285.00, 'تحويل بنكي', 'معتمد', '2026-03-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H3', 'سعد', 285.00, 'تحويل بنكي', 'معتمد', '2026-03-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H3', 'سلطان', 285.00, 'تحويل بنكي', 'معتمد', '2026-03-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H3', 'فهد', 285.00, 'تحويل بنكي', 'معتمد', '2026-03-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H3', 'محمد', 285.00, 'تحويل بنكي', 'معتمد', '2026-03-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H3', 'بسام', 285.00, 'تحويل بنكي', 'معتمد', '2026-03-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H4', 'علي', 285.00, 'تحويل بنكي', 'معتمد', '2026-04-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H4', 'حسين', 285.00, 'تحويل بنكي', 'معتمد', '2026-04-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H4', 'سعد', 285.00, 'تحويل بنكي', 'معتمد', '2026-04-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H4', 'سلطان', 285.00, 'تحويل بنكي', 'معتمد', '2026-04-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H4', 'فهد', 285.00, 'تحويل بنكي', 'معتمد', '2026-04-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H4', 'محمد', 285.00, 'تحويل بنكي', 'معتمد', '2026-04-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H4', 'بسام', 285.00, 'تحويل بنكي', 'معتمد', '2026-04-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H5', 'علي', 275.00, 'تحويل بنكي', 'معتمد', '2026-04-28T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H5', 'حسين', 275.00, 'تحويل بنكي', 'معتمد', '2026-04-28T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H5', 'سعد', 275.00, 'تحويل بنكي', 'معتمد', '2026-04-28T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H5', 'سلطان', 275.00, 'تحويل بنكي', 'معتمد', '2026-04-28T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H5', 'فهد', 275.00, 'تحويل بنكي', 'معتمد', '2026-04-28T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H5', 'محمد', 275.00, 'تحويل بنكي', 'معتمد', '2026-04-28T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H5', 'بسام', 275.00, 'تحويل بنكي', 'معتمد', '2026-04-28T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H6', 'علي', 285.00, 'تحويل بنكي', 'معتمد', '2026-05-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H6', 'حسين', 285.00, 'تحويل بنكي', 'معتمد', '2026-05-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H6', 'سعد', 285.00, 'تحويل بنكي', 'معتمد', '2026-05-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H6', 'سلطان', 285.00, 'تحويل بنكي', 'معتمد', '2026-05-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H6', 'فهد', 285.00, 'تحويل بنكي', 'معتمد', '2026-05-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H6', 'محمد', 285.00, 'تحويل بنكي', 'معتمد', '2026-05-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H6', 'بسام', 285.00, 'تحويل بنكي', 'معتمد', '2026-05-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H7', 'علي', 915.00, 'تحويل بنكي', 'معتمد', '2026-05-28T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H7', 'حسين', 915.00, 'تحويل بنكي', 'معتمد', '2026-05-28T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H7', 'سعد', 915.00, 'تحويل بنكي', 'معتمد', '2026-05-28T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H7', 'سلطان', 915.00, 'تحويل بنكي', 'معتمد', '2026-05-28T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H7', 'فهد', 915.00, 'تحويل بنكي', 'معتمد', '2026-05-28T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H7', 'محمد', 915.00, 'تحويل بنكي', 'معتمد', '2026-05-28T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H7', 'بسام', 915.00, 'تحويل بنكي', 'معتمد', '2026-05-28T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H8', 'علي', 1163.00, 'تحويل بنكي', 'معتمد', '2026-06-05T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H8', 'حسين', 1163.00, 'تحويل بنكي', 'معتمد', '2026-06-05T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H8', 'سعد', 1163.00, 'تحويل بنكي', 'معتمد', '2026-06-05T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H8', 'سلطان', 1163.00, 'تحويل بنكي', 'معتمد', '2026-06-05T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H8', 'فهد', 1163.00, 'تحويل بنكي', 'معتمد', '2026-06-05T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H8', 'محمد', 1163.00, 'تحويل بنكي', 'معتمد', '2026-06-05T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H8', 'بسام', 1163.00, 'تحويل بنكي', 'معتمد', '2026-06-05T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H9', 'علي', 457.00, 'تحويل بنكي', 'معتمد', '2026-06-15T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H9', 'حسين', 457.00, 'تحويل بنكي', 'معتمد', '2026-06-15T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H9', 'سعد', 457.00, 'تحويل بنكي', 'معتمد', '2026-06-15T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H9', 'سلطان', 457.00, 'تحويل بنكي', 'معتمد', '2026-06-15T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H9', 'فهد', 457.00, 'تحويل بنكي', 'معتمد', '2026-06-15T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H9', 'محمد', 457.00, 'تحويل بنكي', 'معتمد', '2026-06-15T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H9', 'بسام', 457.00, 'تحويل بنكي', 'معتمد', '2026-06-15T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H10', 'علي', 285.00, 'تحويل بنكي', 'معتمد', '2026-06-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H10', 'حسين', 285.00, 'تحويل بنكي', 'معتمد', '2026-06-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H10', 'سعد', 285.00, 'تحويل بنكي', 'معتمد', '2026-06-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H10', 'سلطان', 285.00, 'تحويل بنكي', 'معتمد', '2026-06-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H10', 'فهد', 285.00, 'تحويل بنكي', 'معتمد', '2026-06-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H10', 'محمد', 285.00, 'تحويل بنكي', 'معتمد', '2026-06-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H10', 'بسام', 285.00, 'تحويل بنكي', 'معتمد', '2026-06-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H11', 'علي', 285.00, 'تحويل بنكي', 'معتمد', '2026-07-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H11', 'حسين', 285.00, 'تحويل بنكي', 'معتمد', '2026-07-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H11', 'سعد', 285.00, 'تحويل بنكي', 'معتمد', '2026-07-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H11', 'سلطان', 285.00, 'تحويل بنكي', 'معتمد', '2026-07-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H11', 'فهد', 285.00, 'تحويل بنكي', 'معتمد', '2026-07-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H11', 'محمد', 285.00, 'تحويل بنكي', 'معتمد', '2026-07-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H11', 'بسام', 285.00, 'تحويل بنكي', 'معتمد', '2026-07-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H12', 'علي', 285.00, 'تحويل بنكي', 'معتمد', '2026-08-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H12', 'حسين', 285.00, 'تحويل بنكي', 'معتمد', '2026-08-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H12', 'سعد', 285.00, 'تحويل بنكي', 'معتمد', '2026-08-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H12', 'سلطان', 285.00, 'تحويل بنكي', 'معتمد', '2026-08-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H12', 'فهد', 285.00, 'تحويل بنكي', 'معتمد', '2026-08-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H12', 'محمد', 285.00, 'تحويل بنكي', 'معتمد', '2026-08-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H12', 'بسام', 285.00, 'تحويل بنكي', 'معتمد', '2026-08-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H13', 'علي', 285.00, 'تحويل بنكي', 'معتمد', '2026-09-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H13', 'حسين', 285.00, 'تحويل بنكي', 'معتمد', '2026-09-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H13', 'سعد', 285.00, 'تحويل بنكي', 'معتمد', '2026-09-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H13', 'سلطان', 285.00, 'تحويل بنكي', 'معتمد', '2026-09-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H13', 'فهد', 285.00, 'تحويل بنكي', 'معتمد', '2026-09-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H13', 'محمد', 285.00, 'تحويل بنكي', 'معتمد', '2026-09-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H13', 'بسام', 285.00, 'تحويل بنكي', 'معتمد', '2026-09-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H14', 'علي', 285.00, 'تحويل بنكي', 'معتمد', '2026-10-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H14', 'حسين', 285.00, 'تحويل بنكي', 'معتمد', '2026-10-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H14', 'سعد', 285.00, 'تحويل بنكي', 'معتمد', '2026-10-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H14', 'سلطان', 285.00, 'تحويل بنكي', 'معتمد', '2026-10-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H14', 'فهد', 285.00, 'تحويل بنكي', 'معتمد', '2026-10-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H14', 'محمد', 285.00, 'تحويل بنكي', 'معتمد', '2026-10-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H14', 'بسام', 285.00, 'تحويل بنكي', 'معتمد', '2026-10-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H15', 'علي', 285.00, 'تحويل بنكي', 'معتمد', '2026-11-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H15', 'حسين', 285.00, 'تحويل بنكي', 'معتمد', '2026-11-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H15', 'سعد', 285.00, 'تحويل بنكي', 'معتمد', '2026-11-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H15', 'سلطان', 285.00, 'تحويل بنكي', 'معتمد', '2026-11-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H15', 'فهد', 285.00, 'تحويل بنكي', 'معتمد', '2026-11-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H15', 'محمد', 285.00, 'تحويل بنكي', 'معتمد', '2026-11-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H15', 'بسام', 285.00, 'تحويل بنكي', 'معتمد', '2026-11-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H16', 'علي', 86.00, 'تحويل بنكي', 'معتمد', '2026-11-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H16', 'حسين', 86.00, 'تحويل بنكي', 'معتمد', '2026-11-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H16', 'سعد', 86.00, 'تحويل بنكي', 'معتمد', '2026-11-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H16', 'سلطان', 86.00, 'تحويل بنكي', 'معتمد', '2026-11-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H16', 'فهد', 86.00, 'تحويل بنكي', 'معتمد', '2026-11-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H16', 'محمد', 86.00, 'تحويل بنكي', 'معتمد', '2026-11-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('H16', 'بسام', 86.00, 'تحويل بنكي', 'معتمد', '2026-11-25T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('Q17', 'منصور', 76.67, 'آيبان الرياض', 'معتمد', '2026-12-08T00:49:54+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('Q17', 'بسام', 76.67, 'تحويل بنكي', 'معتمد', '2026-12-08T00:00:00+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('Q17', 'فهد', 76.67, 'اعتماد مباشر (أدمن)', 'معتمد', '2026-12-08T18:38:20+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('Q18', 'شوق', 500.00, 'آيبان الرياض', 'معتمد', '2026-12-11T00:32:48+03:00') ON CONFLICT DO NOTHING;
INSERT INTO public.payments (qatta_code, member_name, amount, channel, status, paid_at) VALUES ('Q18', 'بسام', 500.00, 'اعتماد مباشر (أدمن)', 'معتمد', '2026-12-11T19:05:14+03:00') ON CONFLICT DO NOTHING;

-- 4. أعلى نتائج الألعاب (منظفة وموحدة)
INSERT INTO public.game_scores (game_key, member_name, score, details) VALUES ('الثعبان', 'بسام', 280, 'نهاية جولة') ON CONFLICT (game_key, member_name) DO UPDATE SET score = GREATEST(public.game_scores.score, EXCLUDED.score);
INSERT INTO public.game_scores (game_key, member_name, score, details) VALUES ('الثعبان', 'سعد', 120, 'نهاية جولة') ON CONFLICT (game_key, member_name) DO UPDATE SET score = GREATEST(public.game_scores.score, EXCLUDED.score);
INSERT INTO public.game_scores (game_key, member_name, score, details) VALUES ('لعبة 2048', 'بسام', 4176, 'حفظ نتيجة') ON CONFLICT (game_key, member_name) DO UPDATE SET score = GREATEST(public.game_scores.score, EXCLUDED.score);
INSERT INTO public.game_scores (game_key, member_name, score, details) VALUES ('مسابقة كاهوت', 'بسام', 500, '500 نقطة') ON CONFLICT (game_key, member_name) DO UPDATE SET score = GREATEST(public.game_scores.score, EXCLUDED.score);
INSERT INTO public.game_scores (game_key, member_name, score, details) VALUES ('الثعبان', 'منصور', 10, 'نهاية جولة') ON CONFLICT (game_key, member_name) DO UPDATE SET score = GREATEST(public.game_scores.score, EXCLUDED.score);
INSERT INTO public.game_scores (game_key, member_name, score, details) VALUES ('لعبة 2048', 'منصور', 2348, 'حفظ نتيجة') ON CONFLICT (game_key, member_name) DO UPDATE SET score = GREATEST(public.game_scores.score, EXCLUDED.score);
INSERT INTO public.game_scores (game_key, member_name, score, details) VALUES ('لعبة 2048', 'سعد', 1328, 'حفظ نتيجة') ON CONFLICT (game_key, member_name) DO UPDATE SET score = GREATEST(public.game_scores.score, EXCLUDED.score);
INSERT INTO public.game_scores (game_key, member_name, score, details) VALUES ('تحدي الدار', 'بسام', 796, 'سؤال 1') ON CONFLICT (game_key, member_name) DO UPDATE SET score = GREATEST(public.game_scores.score, EXCLUDED.score);
INSERT INTO public.game_scores (game_key, member_name, score, details) VALUES ('تحدي الدار', 'سعد', 115, 'سؤال 2') ON CONFLICT (game_key, member_name) DO UPDATE SET score = GREATEST(public.game_scores.score, EXCLUDED.score);
INSERT INTO public.game_scores (game_key, member_name, score, details) VALUES ('الثعبان', 'شوق', 230, 'نهاية جولة') ON CONFLICT (game_key, member_name) DO UPDATE SET score = GREATEST(public.game_scores.score, EXCLUDED.score);
INSERT INTO public.game_scores (game_key, member_name, score, details) VALUES ('تحدي الدار', 'شوق', 128, 'سؤال 5') ON CONFLICT (game_key, member_name) DO UPDATE SET score = GREATEST(public.game_scores.score, EXCLUDED.score);

-- 5. إعدادات الهوية والمنصة
INSERT INTO public.app_settings (key, value) VALUES ('عنوان_المنصة', 'دار سَرَّة') ON CONFLICT (key) DO NOTHING;
INSERT INTO public.app_settings (key, value) VALUES ('الوصف_الفرعي', 'بيت العائلة الرقمي للقطات، التواصل، وصناعة الذكريات') ON CONFLICT (key) DO NOTHING;
INSERT INTO public.app_settings (key, value) VALUES ('نص_الترحيب', 'حياكم الله في دار سَرَّة') ON CONFLICT (key) DO NOTHING;
INSERT INTO public.app_settings (key, value) VALUES ('الدعاء', 'اللهم احفظ الوالدة وبارك في عمرها واجمعنا على الخير') ON CONFLICT (key) DO NOTHING;
INSERT INTO public.app_settings (key, value) VALUES ('رابط_اللوقو', '../assets/dar-sarrah-logo.png') ON CONFLICT (key) DO NOTHING;
INSERT INTO public.app_settings (key, value) VALUES ('اسم_المساعد', 'BSM Ai') ON CONFLICT (key) DO NOTHING;
INSERT INTO public.app_settings (key, value) VALUES ('وصف_المساعد', 'مساعد دار سَرَّة الذكي') ON CONFLICT (key) DO NOTHING;
INSERT INTO public.app_settings (key, value) VALUES ('ايموجي_المساعد', '🤖') ON CONFLICT (key) DO NOTHING;
INSERT INTO public.app_settings (key, value) VALUES ('صورة_المساعد', '') ON CONFLICT (key) DO NOTHING;
INSERT INTO public.app_settings (key, value) VALUES ('منسق_الالعاب', 'بسام') ON CONFLICT (key) DO NOTHING;
INSERT INTO public.app_settings (key, value) VALUES ('آيبان_الرياض', 'مايحتاج ايبان الرياض كلكم عارفينه 🫡') ON CONFLICT (key) DO NOTHING;
INSERT INTO public.app_settings (key, value) VALUES ('آيبان_الأهلي', 'ايضا مايحتاج 🫡🫡') ON CONFLICT (key) DO NOTHING;
INSERT INTO public.app_settings (key, value) VALUES ('جوال_سريع', '') ON CONFLICT (key) DO NOTHING;

-- 6. غرف الألعاب الجماعية الافتراضية
INSERT INTO public.game_rooms (room_key, host_name, status, state) VALUES ('tahadi', 'بسام', 'idle', '{}'::jsonb) ON CONFLICT (room_key) DO NOTHING;
INSERT INTO public.game_rooms (room_key, host_name, status, state) VALUES ('salfa', 'بسام', 'idle', '{}'::jsonb) ON CONFLICT (room_key) DO NOTHING;
INSERT INTO public.game_rooms (room_key, host_name, status, state) VALUES ('insan', 'بسام', 'idle', '{}'::jsonb) ON CONFLICT (room_key) DO NOTHING;

-- 7. بيانات ترحيبية للركن الجديد (الجمعة والتصويت)
INSERT INTO public.gatherings (title, location, event_datetime, notes, rsvps, hospitality, is_active, created_by_name)
VALUES (
  'جمعة نهاية الأسبوع في بيت الوالدة',
  'بيت الوالدة حفظها الله',
  NOW() + INTERVAL '3 days',
  'حياكم الله جميعاً بعد صلاة العشاء',
  '{"بسام":"yes"}'::jsonb,
  '[{"id":"h1","item":"القهوة والتمر","claimedBy":""},{"id":"h2","item":"الحلى","claimedBy":""},{"id":"h3","item":"العشاء","claimedBy":""},{"id":"h4","item":"الفاكهة والعصائر","claimedBy":""}]'::jsonb,
  true,
  'بسام'
);
INSERT INTO public.polls (question, options, votes, is_active, created_by_name)
VALUES (
  'وين ودكم تكون جمعة الأسبوع الجاي؟',
  '[{"id":"o1","label":"بيت الوالدة حفظها الله"},{"id":"o2","label":"استراحة عائلية"},{"id":"o3","label":"كشتة برية خفيفة"}]'::jsonb,
  '{}'::jsonb,
  true,
  'بسام'
);
