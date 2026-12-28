-- =====================================================================
-- 09_wallet_sms_wording.sql — قراءة رسالة فودافون كاش بكل صيغها
--   المشكلة: الرسالة ساعات بتيجي «جنيه من رقم 011…» وساعات «جنيه من 011…؛» (من غير كلمة رقم).
--   الصيغة التانية كانت بتترمي في صمت: مفيش تسجيل ولا تفعيل تلقائي ولا تنبيه.
--   الحل: (1) wallet_sms_parse بتقرا الصيغتين (و +20 وعلامات الاتجاه المخفية).
--          (2) رسالة استلام فلوس مانعرفش نقراها ← wallet_sms_ingest بترجّع unreadable وبتبعت إشعار للأدمن بدل ما تختفي.
--   مفيش تغيير في أي جدول أو بيانات. آمن إنه يتشغّل أكتر من مرة.
-- ROLLBACK: آخر الملف.
-- =====================================================================
create or replace function teachers_manager.wallet_sms_parse(p_text text)
returns jsonb language plpgsql immutable as $$
declare t text; m text[];
begin
    t := translate(coalesce(p_text, ''), '٠١٢٣٤٥٦٧٨٩٫٬', '0123456789.,');
    t := regexp_replace(t, '[\u200e\u200f\u202a-\u202e\u2066-\u2069]', '', 'g');   -- علامات اتجاه الكتابة المخفية
    t := regexp_replace(t, '[\s\u00a0]+', ' ', 'g');
    if t ~ 'تم استلام مبلغ' then
        m := regexp_match(t, 'تم استلام مبلغ ([0-9][0-9,]*\.?[0-9]*) ?جنيه من (?:رقم)?[^0-9]{0,4}2?(01[0-9]{9})(?![0-9])');
        if m is null then return null; end if;
        return jsonb_build_object('source', 'vodafone_cash', 'amount', replace(m[1], ',', ''), 'sender_phone', m[2],
            'sender_name', btrim((regexp_match(t, 'المسجل ب[اإ]سم (.*) على رقم محفظتك'))[1]),
            'to_wallet', (regexp_match(t, 'محفظتك (01[0-9]{9})'))[1],
            'reference', (regexp_match(t, 'رقم العملية:? ?([0-9]{6,})'))[1]);
    elsif t ~ 'تحويل لحظي' and t !~ 'خصم' then
        m := regexp_match(t, 'بمبلغ ([0-9][0-9,]*\.?[0-9]*) ?(جم|جنيه|EGP) من (.*) رقم مرجعي ([0-9]{6,})');
        if m is null then return null; end if;
        return jsonb_build_object('source', 'instapay', 'amount', replace(m[1], ',', ''), 'sender_name', btrim(m[3]), 'reference', m[4]);
    end if;
    return null;
end $$;

-- تعديل wallet_sms_ingest في مكانها (سطر واحد)، ولو النص مختلف عن المتوقع بنقف من غير أي تعديل
do $do$
declare
    d text := pg_get_functiondef('teachers_manager.wallet_sms_ingest(text, text, timestamptz)'::regprocedure);
    a constant text := 'if p is null then return jsonb_build_object(''ignored'', ''not_incoming_transfer''); end if;';
    b constant text := 'if p is null and (p_text ~ ''تم استلام مبلغ'' or (p_text ~ ''تحويل لحظي'' and p_text !~ ''خصم'')) then
        insert into notifications (teacher_id, title, body, url)
        select x.teacher_id, ''⚠️ رسالة تحويل ماعرفناش نقراها'', ''وصلت رسالة استلام فلوس بصيغة جديدة. راجعي رسايل المحفظة على موبايلك.'', null from app_admins x;
        return jsonb_build_object(''unreadable'', true);
    end if;
    ' || a;
begin
    if position('unreadable' in d) > 0 then return; end if;   -- متطبّق قبل كده
    if position(a in d) = 0 then raise exception 'wallet_sms_ingest مختلفة عن المتوقع — مااتعدّلش حاجة'; end if;
    execute replace(d, a, b);
end $do$;

-- ---------------------------------------------------------------- ROLLBACK (شيل علامات التعليق وشغّله)
-- 1) شغّل wallet_sms_parse القديمة: نفس اللي فوق بالسطرين دول بدل المقابل ليهم:
--      t := regexp_replace(translate(coalesce(p_text, ''), '٠١٢٣٤٥٦٧٨٩', '0123456789'), '\s+', ' ', 'g');
--      m := regexp_match(t, 'تم استلام مبلغ ([0-9][0-9,]*\.?[0-9]*) ?جنيه من رقم (01[0-9]{9})');
-- 2) do $do$ declare d text := pg_get_functiondef('teachers_manager.wallet_sms_ingest(text, text, timestamptz)'::regprocedure);
--    begin execute regexp_replace(d, 'if p is null and \(p_text.*?end if;\s*', ''); end $do$;
