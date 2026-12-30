-- =====================================================================
-- 11_instapay_arabic_name.sql — مطابقة إنستاباي بالاسم العربي
--   المشكلة: رسالة البنك بتيجي باسم المحوّل بالعربي، و wallet_name_match كانت بتشيل أي حرف غير إنجليزي، فالاسم عمره ما كان بيتطابق.
--   الحل: توحيد الحروف العربي (أ/إ/آ، ى/ي، ة/ه، «عبد الرحمن»/«عبدالرحمن»)، والشرط بقى أشد عشان مفيش تفعيل غلط:
--         أول اسم لازم يكون هو هو + كلمتين مشتركين على الأقل (اسم واحد لوحده مابيفعّلش).
--   ورسالة payreq_fix_check للمدرس بقت بتطلب الاسم بالعربي. مفيش تغيير في أي جدول أو بيانات. آمن إنه يتشغّل أكتر من مرة.
-- ROLLBACK: آخر الملف.
-- =====================================================================
create or replace function teachers_manager.wallet_name_words(p text)
returns text[] language sql immutable as $$
    select coalesce(array_agg(w order by i), '{}') from regexp_split_to_table(
        regexp_replace(
            regexp_replace(
                translate(regexp_replace(lower(coalesce(p, '')), '[\u064b-\u065f\u0670\u0640]', '', 'g'), 'أإآٱىةؤئ', 'اااايهوي'),
                '[^a-z\u0621-\u064a]+', ' ', 'g'),
            '(^| )عبد (?=[^ ])', '\1عبد', 'g'),
        ' +') with ordinality as x(w, i) where length(w) >= 2;
$$;

create or replace function teachers_manager.wallet_name_match(p_typed text, p_sms text)
returns boolean language sql immutable as $$
    with n as (select teachers_manager.wallet_name_words(p_typed) a, teachers_manager.wallet_name_words(p_sms) b)
    select coalesce(a[1] = b[1], false)
       and (select count(distinct w) from unnest(a) w where w = any(b)) >= 2
    from n;
$$;
revoke all on function teachers_manager.wallet_name_words(text) from public, anon, authenticated;

do $do$
declare
    d text := pg_get_functiondef('teachers_manager.payreq_fix_check()'::regprocedure);
    a constant text := 'اكتب اسمك بالإنجليزي زي ما بيظهر في إنستاباي، أو اكتب الرقم المرجعي اللي في رسالة التحويل';
    b constant text := 'اكتب رقم العملية من تفاصيل التحويل في إنستاباي، أو اسم صاحب الحساب بالعربي زي البطاقة';
begin
    if position(b in d) > 0 then return; end if;   -- متطبّق قبل كده
    if position(a in d) = 0 then raise exception 'payreq_fix_check مختلفة عن المتوقع — مااتعدّلش حاجة'; end if;
    execute replace(d, a, b);
end $do$;

-- ---------------------------------------------------------------- ROLLBACK (شيل علامات التعليق وشغّله)
-- create or replace function teachers_manager.wallet_name_match(p_typed text, p_sms text)
-- returns boolean language sql immutable as $$
--     with a as (select distinct w from regexp_split_to_table(lower(regexp_replace(coalesce(p_typed, ''), '[^a-zA-Z ]', ' ', 'g')), '\s+') w where length(w) >= 2),
--          b as (select distinct w from regexp_split_to_table(lower(regexp_replace(coalesce(p_sms, ''), '[^a-zA-Z ]', ' ', 'g')), '\s+') w where length(w) >= 2)
--     select (select count(*) from a) > 0
--        and (select count(*) from a join b using (w)) >= least(2, (select count(*) from a));
-- $$;
-- drop function teachers_manager.wallet_name_words(text);
-- (نص رسالة payreq_fix_check: نفس الـ DO اللي فوق بتبديل a و b)
