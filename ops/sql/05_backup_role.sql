-- 05_backup_role.sql — مستخدم قراءة بس للنسخ الاحتياطي (يتنفذ يدويًا في Supabase ← SQL Editor، مش من n8n،
-- عشان كلمة السر ماتتسجلش في سجل تنفيذ n8n).
-- 1) غيّر <<كلمة_سر_قوية>> لكلمة سر عشوائية (32 حرف) ونفّذ:
CREATE ROLE tm_backup LOGIN PASSWORD '<<كلمة_سر_قوية>>' NOINHERIT BYPASSRLS;
--    لو Supabase رفض BYPASSRLS: شيلها، واستخدم في SUPABASE_DB_URL مستخدم postgres العادي بدل tm_backup.
GRANT USAGE ON SCHEMA teachers_manager, public TO tm_backup;
GRANT SELECT ON ALL TABLES IN SCHEMA teachers_manager TO tm_backup;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA teachers_manager TO tm_backup;
GRANT SELECT ON public.tm_sync TO tm_backup;
ALTER DEFAULT PRIVILEGES IN SCHEMA teachers_manager GRANT SELECT ON TABLES TO tm_backup;
ALTER DEFAULT PRIVILEGES IN SCHEMA teachers_manager GRANT SELECT ON SEQUENCES TO tm_backup;
-- 2) SUPABASE_DB_URL = Session pooler URI من Supabase ← Connect، بعد ما تبدّل المستخدم بـ tm_backup.<project-ref> وكلمة السر.
-- الرجوع: REVOKE ALL ON ALL TABLES IN SCHEMA teachers_manager FROM tm_backup; DROP OWNED BY tm_backup; DROP ROLE tm_backup;
