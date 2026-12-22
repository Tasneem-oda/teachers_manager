-- =====================================================================
-- 06_audit_and_health.sql — DevOps قسم 2 و5. إضافة بس: جدولين جداد + triggers تسجيل.
-- مابيغيّرش ولا بيمسح أي بيانات موجودة. أي خطأ في التسجيل مابيوقفش العملية الأصلية (EXCEPTION ← WARNING).
--
-- (أ) audit_log: سجل الأحداث الحرجة اللي ماكانتش بتتسجل:
--     subscriptions (أي تغيير في الحالة/الباقة/التواريخ — من الأدمن أو wallet-sms أو أي job)
--     app_admins (إضافة/شيل أدمن)
--     payment_requests (تغيير الحالة: قبول/رفض)
--     account_deletions (تغيير الحالة)
--     الفاعل: tm.actor لو اتحدد في الجلسة، وإلا sub من JWT، وإلا اسم مستخدم قاعدة البيانات.
-- (ب) ops_health: نتيجة فحص «TM Health Watch» في n8n كل 15 دقيقة (المونيتور بيقراه في تبويب التشغيل).
--
-- ROLLBACK:
--   DROP TRIGGER IF EXISTS trg_tm_audit ON teachers_manager.subscriptions;
--   DROP TRIGGER IF EXISTS trg_tm_audit ON teachers_manager.app_admins;
--   DROP TRIGGER IF EXISTS trg_tm_audit ON teachers_manager.payment_requests;
--   DROP TRIGGER IF EXISTS trg_tm_audit ON teachers_manager.account_deletions;
--   DROP FUNCTION IF EXISTS teachers_manager.tm_audit_row();
--   -- (الجداول نفسها ممكن تفضل: فيها سجل بس)  DROP TABLE teachers_manager.audit_log, teachers_manager.ops_health;
-- =====================================================================

CREATE TABLE IF NOT EXISTS teachers_manager.audit_log (
  id         bigserial PRIMARY KEY,
  at         timestamptz NOT NULL DEFAULT now(),
  tbl        text NOT NULL,
  op         text NOT NULL,
  row_id     text,
  actor      text,
  changed    jsonb,          -- الأعمدة اللي اتغيّرت بس: {col: [قديم, جديد]}
  old_row    jsonb,
  new_row    jsonb
);
CREATE INDEX IF NOT EXISTS audit_log_at_idx  ON teachers_manager.audit_log (at DESC);
CREATE INDEX IF NOT EXISTS audit_log_row_idx ON teachers_manager.audit_log (tbl, row_id);
ALTER TABLE teachers_manager.audit_log ENABLE ROW LEVEL SECURITY;   -- مفيش policies = مقفول على REST
REVOKE ALL ON teachers_manager.audit_log FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS teachers_manager.ops_health (
  id      bigserial PRIMARY KEY,
  at      timestamptz NOT NULL DEFAULT now(),
  ok      boolean NOT NULL,
  failed  text[] NOT NULL DEFAULT '{}',
  checks  jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS ops_health_at_idx ON teachers_manager.ops_health (at DESC);
ALTER TABLE teachers_manager.ops_health ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON teachers_manager.ops_health FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION teachers_manager.tm_audit_row()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = teachers_manager, public
AS $fn$
DECLARE
  o jsonb := CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END;
  n jsonb := CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END;
  d jsonb := '{}'::jsonb;
  k text;
BEGIN
  BEGIN
    IF TG_OP = 'UPDATE' THEN
      FOR k IN SELECT jsonb_object_keys(n) LOOP
        IF k NOT IN ('updated_at') AND (o->k) IS DISTINCT FROM (n->k) THEN
          d := d || jsonb_build_object(k, jsonb_build_array(o->k, n->k));
        END IF;
      END LOOP;
      IF d = '{}'::jsonb THEN RETURN NULL; END IF;     -- UPDATE من غير تغيير حقيقي: مابيتسجلش
    END IF;
    INSERT INTO teachers_manager.audit_log (tbl, op, row_id, actor, changed, old_row, new_row)
    VALUES (TG_TABLE_NAME, TG_OP, COALESCE(n->>'id', o->>'id', n->>'user_id', o->>'user_id'),
            COALESCE(NULLIF(current_setting('tm.actor', true), ''), NULLIF(current_setting('request.jwt.claim.sub', true), ''), session_user::text),
            NULLIF(d, '{}'::jsonb), o, n);
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'tm_audit_row(%): %', TG_TABLE_NAME, SQLERRM;       -- التسجيل عمره ما يوقف العملية الأصلية
  END;
  RETURN NULL;   -- AFTER trigger
END;
$fn$;
REVOKE ALL ON FUNCTION teachers_manager.tm_audit_row() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_tm_audit ON teachers_manager.subscriptions;
CREATE TRIGGER trg_tm_audit AFTER INSERT OR UPDATE OR DELETE ON teachers_manager.subscriptions
  FOR EACH ROW EXECUTE FUNCTION teachers_manager.tm_audit_row();
DROP TRIGGER IF EXISTS trg_tm_audit ON teachers_manager.app_admins;
CREATE TRIGGER trg_tm_audit AFTER INSERT OR UPDATE OR DELETE ON teachers_manager.app_admins
  FOR EACH ROW EXECUTE FUNCTION teachers_manager.tm_audit_row();
DROP TRIGGER IF EXISTS trg_tm_audit ON teachers_manager.payment_requests;
CREATE TRIGGER trg_tm_audit AFTER UPDATE OF status ON teachers_manager.payment_requests
  FOR EACH ROW EXECUTE FUNCTION teachers_manager.tm_audit_row();
DROP TRIGGER IF EXISTS trg_tm_audit ON teachers_manager.account_deletions;
CREATE TRIGGER trg_tm_audit AFTER UPDATE OF status ON teachers_manager.account_deletions
  FOR EACH ROW EXECUTE FUNCTION teachers_manager.tm_audit_row();
