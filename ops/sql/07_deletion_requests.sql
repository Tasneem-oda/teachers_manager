-- =====================================================================
-- 07_deletion_requests.sql — owner_ops_api v4: قسم جديد 'deletion_requests' (كل طلبات حذف الحساب وأسبابها). قراءة بس.
-- مفيش تغيير في أي جدول أو بيانات. باقي الأقسام زي ما هي.
-- ROLLBACK: نفّذ ops/sql/02_owner_ops_api.sql (النسخة v3 من نفس الدالة).
-- =====================================================================
CREATE OR REPLACE FUNCTION teachers_manager.owner_ops_api(p_uid uuid, p_req jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SET search_path = teachers_manager, public
AS $fn$
DECLARE
  v_days int := LEAST(30, GREATEST(1, COALESCE(NULLIF(p_req->>'days', '')::int, 7)));
  v_out  jsonb := '{}'::jsonb;
  v_part jsonb;
  -- كل قسم = استعلام بيرجّع jsonb واحد. __DAYS__ = عدد الأيام (رقم صحيح من 1 لـ 30)
  v_sections constant jsonb := jsonb_build_object(
    -- G1: أعطال n8n (TM Error Handler بيكتب هنا). الأعمدة بتتقري من to_jsonb عشان مانعتمدش على اسم عمود الوقت
    'errors', $q$
      WITH e AS (
        SELECT to_jsonb(x) AS j,
               COALESCE((to_jsonb(x)->>'created_at')::timestamptz, (to_jsonb(x)->>'at')::timestamptz) AS at
        FROM teachers_manager.n8n_errors x
      ), r AS (SELECT * FROM e WHERE at > now() - make_interval(days => __DAYS__))
      SELECT jsonb_build_object(
        'total', (SELECT count(*) FROM r),
        'real', (SELECT count(*) FROM r WHERE COALESCE(j->>'level', 'error') = 'error'),
        'by_workflow', COALESCE((SELECT jsonb_agg(w ORDER BY (w->>'times')::int DESC) FROM (
            SELECT jsonb_build_object('workflow', j->>'workflow_name', 'level', j->>'level',
                     'times', sum(COALESCE((j->>'repeated')::int, 1)), 'rows', count(*), 'last_at', max(at),
                     'last_message', left((array_agg(j->>'message' ORDER BY at DESC))[1], 300),
                     'last_node', (array_agg(j->>'node' ORDER BY at DESC))[1]) AS w
            FROM r GROUP BY j->>'workflow_name', j->>'level') s), '[]'::jsonb),
        'latest', COALESCE((SELECT jsonb_agg(jsonb_build_object('at', at, 'workflow', j->>'workflow_name', 'node', j->>'node',
                     'level', j->>'level', 'message', left(j->>'message', 300), 'repeated', j->>'repeated',
                     'execution_url', j->>'execution_url') ORDER BY at DESC)
            FROM (SELECT * FROM r ORDER BY at DESC LIMIT 30) l), '[]'::jsonb))
    $q$,

    -- G2: آخر نشاط مسجّل لكل job مجدول (عمود sent_at في سجلاته)
    'jobs', $q$
      SELECT jsonb_build_object(
        'send-lesson-reminders', (SELECT jsonb_build_object('last_at', max(x.sent_at),
              'last_24h', count(*) FILTER (WHERE x.sent_at > now() - interval '24 hours'))
            FROM teachers_manager.lesson_reminders_log x),
        'send-student-reminders', (SELECT jsonb_build_object('last_at', max(x.sent_at),
              'last_24h', count(*) FILTER (WHERE x.sent_at > now() - interval '24 hours'))
            FROM teachers_manager.student_reminders_log x),
        'send-teacher-alerts', (SELECT jsonb_build_object('last_at', max(x.sent_at),
              'last_24h', count(*) FILTER (WHERE x.sent_at > now() - interval '24 hours'))
            FROM teachers_manager.teacher_alerts_log x),
        'notifications', (SELECT jsonb_build_object('last_at', max(created_at),
              'last_24h', count(*) FILTER (WHERE created_at > now() - interval '24 hours'))
            FROM teachers_manager.notifications))
    $q$,

    -- G3: رفض بوابة الباقات (بيظهر بعد تعديل plan-gate اللي بيسجّل حدث plan_denied)
    'plan_denials', $q$
      SELECT jsonb_build_object(
        'by_code', COALESCE((SELECT jsonb_agg(jsonb_build_object('code', code, 'times', times, 'teachers', teachers) ORDER BY times DESC)
          FROM (SELECT props->>'code' AS code, count(*) AS times, count(DISTINCT teacher_id) AS teachers
                FROM teachers_manager.app_events
                WHERE event = 'plan_denied' AND created_at > now() - make_interval(days => __DAYS__)
                GROUP BY 1) s), '[]'::jsonb),
        'top_teachers', COALESCE((SELECT jsonb_agg(jsonb_build_object('teacher_id', t.teacher_id, 'name', p.name, 'times', t.times) ORDER BY t.times DESC)
          FROM (SELECT teacher_id, count(*) AS times FROM teachers_manager.app_events
                WHERE event = 'plan_denied' AND created_at > now() - make_interval(days => __DAYS__)
                GROUP BY 1 ORDER BY 2 DESC LIMIT 15) t
          LEFT JOIN teachers_manager.profiles p ON p.id = t.teacher_id), '[]'::jsonb))
    $q$,

    -- G10: صحة إشعارات الموبايل (teacher_settings: push_status من جهاز المدرس، push_server_status من رد OneSignal)
    'push', $q$
      WITH act AS (SELECT DISTINCT teacher_id FROM teachers_manager.app_events WHERE created_at > now() - interval '30 days'),
      t AS (SELECT a.teacher_id, ts.push_status, ts.push_platform, ts.push_server_status, ts.push_server_at
            FROM act a LEFT JOIN teachers_manager.teacher_settings ts ON ts.teacher_id = a.teacher_id)
      SELECT jsonb_build_object(
        'active30', (SELECT count(*) FROM t),
        'delivered', (SELECT count(*) FROM t WHERE push_server_status = 'ok'),
        'device_subscribed', (SELECT count(*) FROM t WHERE push_status = 'subscribed'),
        'never_allowed', (SELECT count(*) FROM t WHERE COALESCE(push_status, 'default') = 'default' AND COALESCE(push_server_status, '') <> 'ok'),
        'blocked', (SELECT count(*) FROM t WHERE push_status IN ('blocked', 'denied')),
        'unsupported', (SELECT count(*) FROM t WHERE push_status = 'unsupported'),
        'broken_link', (SELECT count(*) FROM t WHERE push_status = 'subscribed' AND push_server_status = 'not_subscribed'),
        'by_platform', COALESCE((SELECT jsonb_agg(jsonb_build_object('platform', pl, 'status', st, 'n', n) ORDER BY n DESC) FROM (
            SELECT COALESCE(push_platform, '?') pl, COALESCE(push_status, 'لسه ماتفحصش') st, count(*) n FROM t GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 12) s), '[]'::jsonb),
        'need_help', COALESCE((SELECT jsonb_agg(jsonb_build_object('teacher_id', x.teacher_id, 'name', p.name, 'phone', p.phone, 'status', COALESCE(x.push_status, 'default'), 'platform', x.push_platform) ORDER BY p.name)
          FROM (SELECT * FROM t WHERE COALESCE(push_server_status, '') <> 'ok' AND COALESCE(push_status, 'default') IN ('default', 'blocked', 'denied', 'not-subscribed', 'unlinked', 'sw-broken')
                AND teacher_id IN (SELECT teacher_id FROM teachers_manager.lessons WHERE created_at > now() - interval '14 days') LIMIT 60) x
          LEFT JOIN teachers_manager.profiles p ON p.id = x.teacher_id), '[]'::jsonb))
    $q$,

    -- G4: استهلاك الذكاء الاصطناعي النهارده (بتوقيت مصر) + أعلى المستهلكين
    'ai', $q$
      WITH d AS (SELECT (now() AT TIME ZONE 'Africa/Cairo')::date AS today)
      SELECT jsonb_build_object(
        'chat_today', (SELECT COALESCE(sum(a.request_count), 0) FROM teachers_manager.ai_usage_daily a, d WHERE a.usage_date = d.today),
        'chat_teachers_today', (SELECT count(*) FROM teachers_manager.ai_usage_daily a, d WHERE a.usage_date = d.today AND a.request_count > 0),
        'ocr_pages_today', (SELECT COALESCE(sum(o.pages_count), 0) FROM teachers_manager.book_ocr_usage_daily o, d WHERE o.usage_date = d.today),
        'gate_ai_today', (SELECT count(*) FROM teachers_manager.app_events e
                          WHERE e.event = 'plan_ai_use' AND e.created_at >= ((now() AT TIME ZONE 'Africa/Cairo')::date::timestamp AT TIME ZONE 'Africa/Cairo')),
        'top_today', COALESCE((SELECT jsonb_agg(jsonb_build_object('teacher_id', a.teacher_id, 'name', p.name, 'requests', a.request_count) ORDER BY a.request_count DESC)
          FROM (SELECT a.* FROM teachers_manager.ai_usage_daily a, d WHERE a.usage_date = d.today ORDER BY a.request_count DESC LIMIT 15) a
          LEFT JOIN teachers_manager.profiles p ON p.id = a.teacher_id), '[]'::jsonb),
        'last_days', COALESCE((SELECT jsonb_agg(jsonb_build_object('date', usage_date, 'requests', req, 'teachers', tch) ORDER BY usage_date DESC)
          FROM (SELECT usage_date, sum(request_count) AS req, count(*) AS tch FROM teachers_manager.ai_usage_daily
                WHERE usage_date > (now() AT TIME ZONE 'Africa/Cairo')::date - __DAYS__ GROUP BY 1) s), '[]'::jsonb))
    $q$,

    -- G5: كتب متعطلة أو فشلت (book_sources)
    'books', $q$
      SELECT jsonb_build_object(
        'by_status', COALESCE((SELECT jsonb_object_agg(COALESCE(status, 'null'), n) FROM
            (SELECT status, count(*) AS n FROM teachers_manager.book_sources GROUP BY 1) s), '{}'::jsonb),
        'stuck', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', b.id, 'teacher_id', b.teacher_id, 'name', p.name, 'title', b.title,
                   'status', b.status, 'progress', b.progress, 'error', left(b.error_message, 300), 'updated_at', b.updated_at) ORDER BY b.updated_at DESC)
          FROM (SELECT * FROM teachers_manager.book_sources b
                WHERE (b.error_message IS NOT NULL AND b.updated_at > now() - make_interval(days => __DAYS__))
                   OR (b.status ILIKE '%process%' AND b.updated_at < now() - interval '15 minutes')
                ORDER BY b.updated_at DESC LIMIT 40) b
          LEFT JOIN teachers_manager.profiles p ON p.id = b.teacher_id), '[]'::jsonb))
    $q$,

    -- G6: طابور حذف الحسابات (purge-deleted-accounts بيمسح نهائي لما الميعاد ييجي)
    'deletions', $q$
      SELECT COALESCE(jsonb_agg(jsonb_build_object('teacher_id', id, 'name', name, 'email', email,
               'scheduled_for', deletion_scheduled_for,
               'hours_left', round(extract(epoch FROM (deletion_scheduled_for - now())) / 3600)) ORDER BY deletion_scheduled_for), '[]'::jsonb)
      FROM teachers_manager.profiles WHERE deletion_scheduled_for IS NOT NULL
    $q$,

    -- G8: الـ Outbox (بيظهر بعد App Patch اللي بيبعت outbox_dropped / outbox_retry)
    -- v4: كل طلبات حذف الحساب وأسبابها (account_deletions مافيهوش بيانات شخصية؛ الاسم بيظهر بس لو الحساب لسه موجود)
    -- purge_at = أول تشغيل لـ purge-deleted-accounts (كل يوم 3:30 الفجر بتوقيت القاهرة) بعد الميعاد
    'deletion_requests', $q$
      WITH d AS (
        SELECT x.*, ((date_trunc('day', x.scheduled_for AT TIME ZONE 'Africa/Cairo') + interval '3 hours 30 minutes'
                 + CASE WHEN (x.scheduled_for AT TIME ZONE 'Africa/Cairo') > date_trunc('day', x.scheduled_for AT TIME ZONE 'Africa/Cairo') + interval '3 hours 30 minutes'
                        THEN interval '1 day' ELSE interval '0' END) AT TIME ZONE 'Africa/Cairo') AS purge_at
        FROM teachers_manager.account_deletions x
      )
      SELECT jsonb_build_object(
        'by_status', COALESCE((SELECT jsonb_object_agg(COALESCE(status, 'null'), n) FROM (SELECT status, count(*) n FROM d GROUP BY 1) s), '{}'::jsonb),
        'by_reason', COALESCE((SELECT jsonb_agg(r ORDER BY (r->>'total')::int DESC) FROM (
            SELECT jsonb_build_object('reason', COALESCE(reason, 'other'), 'total', count(*),
                     'completed', count(*) FILTER (WHERE status = 'completed'),
                     'scheduled', count(*) FILTER (WHERE status = 'scheduled'),
                     'cancelled', count(*) FILTER (WHERE status = 'cancelled'),
                     'with_details', count(*) FILTER (WHERE NULLIF(trim(details), '') IS NOT NULL)) AS r
            FROM d GROUP BY COALESCE(reason, 'other')) s), '[]'::jsonb),
        'stuck', (SELECT count(*) FROM d WHERE status = 'scheduled' AND purge_at < now() - interval '1 hour'),
        'recent', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', d.id, 'teacher_id', d.teacher_id,
                     'name', p.name, 'email', p.email, 'reason', d.reason, 'details', left(d.details, 600), 'status', d.status,
                     'requested_at', d.requested_at, 'scheduled_for', d.scheduled_for, 'purge_at', d.purge_at,
                     'completed_at', d.completed_at, 'error', left(d.error, 300), 'students', d.students_count,
                     'lessons', d.lessons_count, 'age_days', d.account_age_days, 'plan', d.plan,
                     'stuck', (d.status = 'scheduled' AND d.purge_at < now() - interval '1 hour')) ORDER BY d.requested_at DESC)
            FROM (SELECT * FROM d ORDER BY requested_at DESC LIMIT 100) d
            LEFT JOIN teachers_manager.profiles p ON p.id = d.teacher_id), '[]'::jsonb))
    $q$,
    'outbox', $q$
      SELECT COALESCE(jsonb_agg(jsonb_build_object('event', event, 'endpoint', ep, 'times', times, 'teachers', teachers) ORDER BY times DESC), '[]'::jsonb)
      FROM (SELECT event, props->>'endpoint' AS ep, count(*) AS times, count(DISTINCT teacher_id) AS teachers
            FROM teachers_manager.app_events
            WHERE event IN ('outbox_dropped', 'outbox_retry') AND created_at > now() - make_interval(days => __DAYS__)
            GROUP BY 1, 2) s
    $q$,

    -- G9: روابط الطلاب وأجهزتهم
    'links', $q$
      SELECT jsonb_build_object(
        'links_active', (SELECT count(*) FROM teachers_manager.student_links WHERE revoked_at IS NULL),
        'links_revoked', (SELECT count(*) FROM teachers_manager.student_links WHERE revoked_at IS NOT NULL),
        'teachers_with_links', (SELECT count(DISTINCT teacher_id) FROM teachers_manager.student_links WHERE revoked_at IS NULL),
        'devices', (SELECT count(*) FROM teachers_manager.student_devices),
        'devices_push_on', (SELECT count(*) FROM teachers_manager.student_devices x WHERE (to_jsonb(x)->>'push_on') = 'true'))
    $q$,

    -- DevOps: آخر نتيجة لـ TM Health Watch (n8n كل 15 دقيقة) + عدد مرات الفشل
    'health', $q$
      SELECT jsonb_build_object(
        'last', (SELECT jsonb_build_object('at', at, 'ok', ok, 'failed', failed, 'checks', checks) FROM teachers_manager.ops_health ORDER BY at DESC LIMIT 1),
        'runs_24h', (SELECT count(*) FROM teachers_manager.ops_health WHERE at > now() - interval '24 hours'),
        'fails_24h', (SELECT count(*) FROM teachers_manager.ops_health WHERE at > now() - interval '24 hours' AND NOT ok),
        'fail_log', COALESCE((SELECT jsonb_agg(jsonb_build_object('at', at, 'failed', failed) ORDER BY at DESC) FROM
            (SELECT at, failed FROM teachers_manager.ops_health WHERE NOT ok AND at > now() - interval '__DAYS__ days' ORDER BY at DESC LIMIT 30) f), '[]'::jsonb))
    $q$,

    -- DevOps: سجل الأحداث الحرجة (اشتراكات/أدمن/طلبات دفع/حذف حسابات)
    'audit', $q$
      SELECT jsonb_build_object(
        'by_table', COALESCE((SELECT jsonb_object_agg(tbl, c) FROM (SELECT tbl, count(*) c FROM teachers_manager.audit_log WHERE at > now() - interval '__DAYS__ days' GROUP BY 1) t), '{}'::jsonb),
        'recent', COALESCE((SELECT jsonb_agg(jsonb_build_object('at', a.at, 'tbl', a.tbl, 'op', a.op, 'row_id', a.row_id, 'actor', a.actor,
              'actor_email', (SELECT u.email FROM auth.users u WHERE u.id::text = a.actor), 'changed', a.changed) ORDER BY a.at DESC)
            FROM (SELECT * FROM teachers_manager.audit_log WHERE at > now() - interval '__DAYS__ days' ORDER BY at DESC LIMIT 50) a), '[]'::jsonb))
    $q$
  );
  v_key text;
  v_only text := NULLIF(p_req->>'section', '');
BEGIN
  IF p_uid IS NULL OR NOT COALESCE(teachers_manager.tm_is_admin(p_uid), false) THEN
    RETURN jsonb_build_object('error', 'FORBIDDEN');
  END IF;

  FOR v_key IN SELECT jsonb_object_keys(v_sections) LOOP
    CONTINUE WHEN v_only IS NOT NULL AND v_only <> 'all' AND v_only <> v_key;
    BEGIN
      EXECUTE replace(v_sections->>v_key, '__DAYS__', v_days::text) INTO v_part;
    EXCEPTION WHEN OTHERS THEN
      v_part := jsonb_build_object('error', left(SQLERRM, 200));
    END;
    v_out := v_out || jsonb_build_object(v_key, v_part);
  END LOOP;

  RETURN v_out || jsonb_build_object('days', v_days, 'server_now', now());
END;
$fn$;

-- بتتنادى من n8n بس (حساب postgres). مقفولة على الـ REST API
REVOKE ALL ON FUNCTION teachers_manager.owner_ops_api(uuid, jsonb) FROM PUBLIC, anon, authenticated;

-- تجربة سريعة بعد التشغيل (حطي رقم حسابك الأدمن):
-- SELECT teachers_manager.owner_ops_api('<your-admin-uuid>'::uuid, '{"days":7}'::jsonb);
-- ولازم ترجع FORBIDDEN لأي رقم مدرس عادي:
-- SELECT teachers_manager.owner_ops_api(gen_random_uuid(), '{}'::jsonb);
