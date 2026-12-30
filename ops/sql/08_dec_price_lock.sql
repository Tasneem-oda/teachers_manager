-- =====================================================================
-- 08_dec_price_lock.sql — سعر 99 للاحترافية (شهري) ثابت 12 شهر لمشتركي ديسمبر 2026 (ADR-004)
--   المستحق: دفعة احترافية مش ملغية، اتدفعت قبل 1 يناير 2027 وبتغطي أي يوم في ديسمبر 2026 أو بعده.
--   أي حد تاني من 1 يناير 2027 بيدفع السعر العادي (payreq_price زي ما هي).
--   مفيش تغيير في أي جدول أو بيانات. آمن إنه يتشغّل أكتر من مرة.
-- ROLLBACK: في payment_request_api رجّع payreq_price_for(p_uid, 'x', 'y') ← payreq_price('x', 'y') وشيل 'pro_lock_until'
--   (نفس الـ DO اللي تحت بالعكس، مكتوب في آخر الملف)، وبعدها: DROP FUNCTION payreq_price_for(uuid,text,text), pro_lock_until(uuid);
-- =====================================================================
create or replace function teachers_manager.pro_lock_until(p_uid uuid)
returns timestamptz language sql stable set search_path = teachers_manager, public as $$
    select min(starts_at) + interval '12 months'
    from subscription_payments
    where user_id = p_uid and plan = 'pro' and kind = 'payment' and cancelled_at is null
      and paid_at < timestamp '2027-01-01' at time zone 'Africa/Cairo'
      and ends_at > timestamp '2026-12-01' at time zone 'Africa/Cairo';
$$;

create or replace function teachers_manager.payreq_price_for(p_uid uuid, p_plan text, p_period text)
returns numeric language sql stable set search_path = teachers_manager, public as $$
    select case when p_plan = 'pro' and p_period = 'monthly' and now() < pro_lock_until(p_uid) then 99::numeric
                else payreq_price(p_plan, p_period) end;
$$;

revoke all on function teachers_manager.pro_lock_until(uuid) from public, anon, authenticated;
revoke all on function teachers_manager.payreq_price_for(uuid, text, text) from public, anon, authenticated;

-- تعديل payment_request_api في مكانها (3 مواضع بس)، ولو النص اتغيّر عن المتوقع بنقف من غير أي تعديل
do $do$
declare d text := pg_get_functiondef('teachers_manager.payment_request_api(uuid, jsonb)'::regprocedure); n text;
begin
    if position('payreq_price_for(' in d) > 0 then return; end if;   -- متطبّق قبل كده
    n := replace(d, 'v_price := payreq_price(v_plan, v_period);', 'v_price := payreq_price_for(p_uid, v_plan, v_period);');
    n := replace(n, '''pro_monthly'', payreq_price(''pro'', ''monthly'')', '''pro_monthly'', payreq_price_for(p_uid, ''pro'', ''monthly'')');
    n := replace(n, '''prices'', jsonb_build_object(', '''pro_lock_until'', pro_lock_until(p_uid), ''prices'', jsonb_build_object(');
    if (length(n) - length(replace(n, 'payreq_price_for(', ''))) / length('payreq_price_for(') <> 2
       or position('''pro_lock_until'', pro_lock_until(p_uid)' in n) = 0 then
        raise exception 'payment_request_api مختلفة عن المتوقع — مااتعدّلش حاجة';
    end if;
    execute n;
end $do$;

-- ---------------------------------------------------------------- ROLLBACK (شيل علامات التعليق وشغّله)
-- do $do$
-- declare d text := pg_get_functiondef('teachers_manager.payment_request_api(uuid, jsonb)'::regprocedure);
-- begin
--     execute replace(replace(d, 'payreq_price_for(p_uid, ', 'payreq_price('), '''pro_lock_until'', pro_lock_until(p_uid), ', '');
-- end $do$;
-- drop function teachers_manager.payreq_price_for(uuid, text, text);
-- drop function teachers_manager.pro_lock_until(uuid);
