-- =====================================================================
-- 12_payment_settle.sql — «الفلوس وصلت خلاص» مايبقاش سؤال
--   المشاكل (من السجلات 30–31 ديسمبر):
--     1) مدرس حوّل 100 والسعر 99: نفس الرقم ونفس رقم العملية، بس شرط «المبلغ بالظبط» منع التفعيل التلقائي.
--     2) تأكيد الطلب من المونيتور كان بيسيب التحويل «مش متربط» لو المبلغ مختلف، فتليجرام يفضل يسأل عنه.
--     3) التفعيل من تبويب الاشتراكات (من غير طلب) كان بيسيب طلب المدرس وتحويله مفتوحين.
--     4) التحويل اللي بيوصل بعد ما الطلب اترجّع للمدرس تلقائي أو اتأكد باليد ماكانش بيتقفل، رغم إن الرسالة بتقول «هيتفعّل لوحده».
--   الحل:
--     wallet_amount_ok   : المبلغ = السعر، أو أزيد لحد 5 جنيه (تقريب). أقل من السعر = سؤال زي ما هو.
--     wallet_pair_ok     : التحويل ممكن يسبق الطلب لحد 14 يوم (كان 72 ساعة).
--     payreq_approve     : التأكيد باليد بيقفل تحويل نفس الشخص حتى لو المبلغ مختلف.
--     wallet_sms_ingest  : تحويل اتأخر ← يتربط بالطلب المتأكد، أو يفعّل الطلب اللي اترجّع تلقائي.
--     payreq_settle      : التفعيل من تبويب الاشتراكات بيقفل طلب المدرس وتحويله.
--     payment_request_api: رقم عملية اتحسب قبل كده مايتبعتش طلب جديد.
--   مفيش تغيير في أي جدول أو بيانات. آمن إنه يتشغّل أكتر من مرة.
-- ROLLBACK: آخر الملف.
-- =====================================================================
create or replace function teachers_manager.wallet_amount_ok(p_paid numeric, p_price numeric)
returns boolean language sql immutable as $$
    select coalesce(p_paid between p_price and p_price + 5, false);
$$;

create or replace function teachers_manager.wallet_pair_ok(m teachers_manager.wallet_messages, r teachers_manager.payment_requests)
returns boolean language sql stable as $$
    select r.status = 'pending' and m.status = 'unmatched' and teachers_manager.wallet_amount_ok(m.amount, r.price)
       and r.created_at between m.received_at - interval '72 hours' and m.received_at + interval '14 days'
       and teachers_manager.wallet_same_sender(m, r);
$$;

-- same_sender: طلبات مستنية من نفس الشخص (بمبلغ مختلف مثلًا) ← تليجرام يسأل سؤال واحد بدل اتنين
create or replace function teachers_manager.wallet_row(m teachers_manager.wallet_messages)
returns jsonb language sql stable set search_path to 'teachers_manager', 'public' as $$
    select jsonb_build_object('id', m.id, 'source', m.source, 'amount', m.amount, 'sender_phone', m.sender_phone, 'sender_name', m.sender_name,
        'reference', m.reference, 'received_at', m.received_at, 'status', m.status, 'note', m.note, 'request_id', m.request_id,
        'teacher', (select p.name from payment_requests r join profiles p on p.id = r.user_id where r.id = m.request_id),
        'candidates', (select coalesce(jsonb_agg(r.id), '[]'::jsonb) from payment_requests r where teachers_manager.wallet_pair_ok(m, r)),
        'same_sender', (select coalesce(jsonb_agg(r.id), '[]'::jsonb) from payment_requests r
                        where r.status = 'pending' and m.status = 'unmatched' and teachers_manager.wallet_same_sender(m, r)
                          and r.created_at between m.received_at - interval '72 hours' and m.received_at + interval '14 days'));
$$;

CREATE OR REPLACE FUNCTION teachers_manager.payreq_approve(p_actor uuid, p_id uuid, p_amount numeric, p_msg uuid, p_auto boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'teachers_manager', 'public'
AS $function$
declare r payment_requests; v_res jsonb; v_msg uuid := p_msg;
begin
    select * into r from payment_requests where id = p_id for update;
    if r.id is null then return jsonb_build_object('error', 'INVALID', 'message', 'الطلب مش موجود.'); end if;
    if r.status <> 'pending' then return jsonb_build_object('error', 'INVALID', 'message', 'الطلب ده اتراجع قبل كده.'); end if;
    if v_msg is null then
        select m.id into v_msg from wallet_messages m where teachers_manager.wallet_pair_ok(m, r) order by m.received_at limit 1;
    end if;
    if v_msg is null then   -- تأكيد باليد والمبلغ مختلف: تحويل نفس الشخص (الأقرب للسعر)
        select m.id into v_msg from wallet_messages m
        where m.status = 'unmatched' and wallet_same_sender(m, r)
          and r.created_at between m.received_at - interval '72 hours' and m.received_at + interval '14 days'
        order by abs(m.amount - r.price), m.received_at desc limit 1;
    end if;
    v_res := billing_activate(p_actor, jsonb_build_object('teacher_id', r.user_id, 'plan', r.plan, 'period', r.period, 'kind', 'payment',
        'amount', coalesce(p_amount, r.price), 'method', case r.method when 'vodafone_cash' then 'فودافون كاش' else 'إنستاباي' end,
        'paid_at', to_char(r.created_at at time zone 'Africa/Cairo', 'YYYY-MM-DD'),
        'note', concat_ws(' · ', case when p_auto then 'تفعيل تلقائي من رسالة المحفظة' else 'طلب دفع من البرنامج' end, 'من: ' || r.sender,
                          case when r.reference is not null then 'رقم العملية: ' || r.reference end)));
    if v_res ? 'error' then return v_res; end if;
    update payment_requests set status = 'approved', reviewed_at = now(), reviewed_by = p_actor, payment_id = (v_res->>'payment_id')::uuid where id = r.id returning * into r;
    if v_msg is not null then
        update wallet_messages set status = 'matched', request_id = r.id, handled_at = now(), handled_by = case when p_auto then null else p_actor end where id = v_msg and status = 'unmatched';
    end if;
    if not p_auto then   -- دفع على مرتين: الأجزاء الأصغر من السعر من نفس الشخص (تحويل بسعر كامل زيادة بيفضل ظاهر)
        update wallet_messages m set status = 'matched', request_id = r.id, handled_at = now(), handled_by = p_actor
        where m.status = 'unmatched' and m.amount < r.price and wallet_same_sender(m, r)
          and r.created_at between m.received_at - interval '72 hours' and m.received_at + interval '14 days';
    end if;
    insert into notifications (teacher_id, title, body, url)
    values (r.user_id, '✅ اشتراكك اتفعّل', 'وصلنا تحويلك وشكرًا لثقتك 🌷 اشتراكك في باقة ' || case r.plan when 'pro' then 'الاحترافية' else 'البداية' end || ' شغال دلوقتي.', 'subscription.html');
    return v_res || jsonb_build_object('request', payreq_row(r, true), 'auto', p_auto);
end $function$;

CREATE OR REPLACE FUNCTION teachers_manager.wallet_sms_ingest(p_from text, p_text text, p_received timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'teachers_manager', 'public'
AS $function$
declare p jsonb; m wallet_messages; v_hash text; v_cnt int; v_req uuid; v_res jsonb; v_old payment_requests;
begin
    if coalesce(p_from, '') !~* '(vf-?cash|ahly)' then return jsonb_build_object('ignored', 'sender'); end if;
    p := wallet_sms_parse(p_text);
    if p is null and (p_text ~ 'تم استلام مبلغ' or (p_text ~ 'تحويل لحظي' and p_text !~ 'خصم')) then
        insert into notifications (teacher_id, title, body, url)
        select x.teacher_id, '⚠️ رسالة تحويل ماعرفناش نقراها', 'وصلت رسالة استلام فلوس بصيغة جديدة. راجعي رسايل المحفظة على موبايلك.', null from app_admins x;
        return jsonb_build_object('unreadable', true);
    end if;
    if p is null then return jsonb_build_object('ignored', 'not_incoming_transfer'); end if;
    v_hash := md5(coalesce(p_from, '') || '|' || coalesce(p_text, ''));
    insert into wallet_messages (source, amount, sender_phone, sender_name, reference, to_wallet, received_at, raw, raw_hash)
    values (p->>'source', (p->>'amount')::numeric, p->>'sender_phone', left(p->>'sender_name', 120), p->>'reference', p->>'to_wallet',
            least(coalesce(p_received, now()), now()), left(p_text, 1000), v_hash)
    on conflict do nothing returning * into m;
    if m.id is null then return jsonb_build_object('duplicate', true); end if;

    select count(*), min(r.id::text)::uuid into v_cnt, v_req from payment_requests r where teachers_manager.wallet_pair_ok(m, r);
    if v_cnt = 1 then
        v_res := payreq_approve(wallet_auto_actor(), v_req, m.amount, m.id, true);
        if not (v_res ? 'error') then return jsonb_build_object('matched', true, 'request_id', v_req); end if;
        update wallet_messages set note = left('ماتفعّلش تلقائي: ' || coalesce(v_res->>'message', ''), 300) where id = m.id;
    elsif v_cnt > 1 then
        update wallet_messages set note = 'أكتر من طلب مطابق — اختاري الصح' where id = m.id;
    end if;
    if v_cnt = 0 then
        -- الرسالة اتأخرت والطلب اتأكد باليد خلاص (ومفيش تحويل تاني متربط بيه) ← تتربط في صمت
        select r.id into v_req from payment_requests r
        where r.status = 'approved' and r.reviewed_by is not null and wallet_same_sender(m, r)
          and (wallet_amount_ok(m.amount, r.price) or lower(r.reference) = lower(m.reference))
          and r.created_at between m.received_at - interval '72 hours' and m.received_at + interval '72 hours'
          and exists (select 1 from subscription_payments sp where sp.id = r.payment_id and sp.cancelled_at is null)
          and not exists (select 1 from wallet_messages w where w.request_id = r.id)
        order by r.created_at desc limit 1;
        if v_req is not null then
            update wallet_messages set status = 'matched', request_id = v_req, handled_at = now() where id = m.id;
            return jsonb_build_object('matched', false, 'settled', true, 'request_id', v_req);
        end if;
        -- الطلب اترجّع للمدرس تلقائي (reviewed_by فاضي) والفلوس وصلت بعدها ← يتفعّل
        select count(distinct r.user_id) into v_cnt from payment_requests r
        where r.status = 'rejected' and r.reviewed_by is null and wallet_same_sender(m, r) and wallet_amount_ok(m.amount, r.price)
          and r.created_at between m.received_at - interval '72 hours' and m.received_at + interval '72 hours'
          and not exists (select 1 from payment_requests x where x.user_id = r.user_id and x.created_at > r.created_at and x.status in ('pending', 'approved'));
        if v_cnt = 1 then
            select r.* into v_old from payment_requests r
            where r.status = 'rejected' and r.reviewed_by is null and wallet_same_sender(m, r) and wallet_amount_ok(m.amount, r.price)
              and r.created_at between m.received_at - interval '72 hours' and m.received_at + interval '72 hours'
              and not exists (select 1 from payment_requests x where x.user_id = r.user_id and x.created_at > r.created_at and x.status in ('pending', 'approved'))
            order by r.created_at desc limit 1;
            begin
                update payment_requests set status = 'pending', reject_reason = null where id = v_old.id;
                v_res := payreq_approve(wallet_auto_actor(), v_old.id, m.amount, m.id, true);
                if v_res ? 'error' then raise exception 'not approved'; end if;
                return jsonb_build_object('matched', true, 'request_id', v_old.id);
            exception when others then null;   -- بيرجع زي ما كان ويكمّل كتحويل مش مطابق
            end;
        end if;
        v_cnt := 0;
    end if;
    insert into notifications (teacher_id, title, body, url)
    select a.teacher_id, '💸 تحويل مش مطابق', 'وصل ' || m.amount || ' جنيه ' || case m.source when 'vodafone_cash' then 'فودافون كاش من ' || coalesce(m.sender_phone, '') else 'إنستاباي من ' || coalesce(m.sender_name, '') end || ' ومالقيناش طلب ليه — شوفيه في المونيتور', null
    from app_admins a;
    return jsonb_build_object('matched', false, 'candidates', v_cnt, 'message_id', m.id);
end $function$;

-- بعد التفعيل من تبويب الاشتراكات: طلب المدرس (نفس الباقة) وتحويله يتقفلوا. أي عطل هنا مابيوقفش التفعيل
create or replace function teachers_manager.payreq_settle(p_admin uuid, p_req jsonb, p_res jsonb)
returns jsonb language plpgsql security definer set search_path to 'teachers_manager', 'public' as $$
declare v_tid uuid; v_pid uuid; v_amount numeric; r payment_requests; v_msg uuid;
begin
    if p_res ? 'error' or coalesce(nullif(p_req->>'kind', ''), 'payment') <> 'payment' then return p_res; end if;
    v_tid := (p_req->>'teacher_id')::uuid; v_pid := (p_res->>'payment_id')::uuid; v_amount := nullif(p_req->>'amount', '')::numeric;
    update payment_requests set status = 'approved', reviewed_at = now(), reviewed_by = p_admin, payment_id = v_pid
    where user_id = v_tid and status = 'pending' and plan = p_req->>'plan' returning * into r;
    select m.id into v_msg from wallet_messages m
    where m.status = 'unmatched' and m.received_at > now() - interval '14 days'
      and ((r.id is not null and wallet_same_sender(m, r))
           or (wallet_amount_ok(m.amount, v_amount)
               and (exists (select 1 from payment_requests x where x.user_id = v_tid and wallet_same_sender(m, x))
                    or exists (select 1 from profiles p where p.id = v_tid and wallet_digits10(p.phone) = wallet_digits10(m.sender_phone)))))
    order by abs(m.amount - v_amount), m.received_at desc limit 1;
    if v_msg is not null then
        update wallet_messages set status = 'matched', request_id = r.id, handled_at = now(), handled_by = p_admin,
               note = left(concat_ws(' · ', note, 'اتفعّل من تبويب الاشتراكات: ' || coalesce((select name from profiles where id = v_tid), 'مدرس')), 300)
        where id = v_msg;
    end if;
    return p_res;
exception when others then return p_res;
end $$;
revoke all on function teachers_manager.payreq_settle(uuid, jsonb, jsonb) from public, anon, authenticated;

do $do$
declare d text := pg_get_functiondef('teachers_manager.payment_request_api(uuid,jsonb)'::regprocedure);
begin
    if position($b$            return jsonb_build_object('error', 'DUPLICATE', 'message', 'رقم العملية ده اتبعت قبل كده. راجعه تاني.');
        end if;
        if v_ref is not null and exists (select 1 from wallet_messages where source = v_method and lower(reference) = lower(v_ref) and status = 'matched') then
            return jsonb_build_object('error', 'DUPLICATE', 'message', 'التحويل ده وصلنا واتحسب في اشتراك قبل كده. لو شايف إن فيه غلط كلّمنا على واتساب.');
        end if;
$b$ in d) = 0 then
        if position($a$            return jsonb_build_object('error', 'DUPLICATE', 'message', 'رقم العملية ده اتبعت قبل كده. راجعه تاني.');
        end if;
$a$ in d) = 0 then raise exception 'payment_request_api مختلفة عن المتوقع — مااتعدّلش حاجة'; end if;
        execute replace(d, $a$            return jsonb_build_object('error', 'DUPLICATE', 'message', 'رقم العملية ده اتبعت قبل كده. راجعه تاني.');
        end if;
$a$, $b$            return jsonb_build_object('error', 'DUPLICATE', 'message', 'رقم العملية ده اتبعت قبل كده. راجعه تاني.');
        end if;
        if v_ref is not null and exists (select 1 from wallet_messages where source = v_method and lower(reference) = lower(v_ref) and status = 'matched') then
            return jsonb_build_object('error', 'DUPLICATE', 'message', 'التحويل ده وصلنا واتحسب في اشتراك قبل كده. لو شايف إن فيه غلط كلّمنا على واتساب.');
        end if;
$b$);
    end if;
end $do$;

do $do$
declare d text := pg_get_functiondef('teachers_manager.owner_billing_api(uuid,jsonb)'::regprocedure);
begin
    if position($b$then teachers_manager.payreq_settle(p_uid, p_req, teachers_manager.billing_activate(p_uid, p_req))$b$ in d) = 0 then
        if position($a$then teachers_manager.billing_activate(p_uid, p_req)$a$ in d) = 0 then raise exception 'owner_billing_api مختلفة عن المتوقع — مااتعدّلش حاجة'; end if;
        execute replace(d, $a$then teachers_manager.billing_activate(p_uid, p_req)$a$, $b$then teachers_manager.payreq_settle(p_uid, p_req, teachers_manager.billing_activate(p_uid, p_req))$b$);
    end if;
end $do$;

do $do$
declare d text := pg_get_functiondef('teachers_manager.payreq_fix_check()'::regprocedure);
begin
    if position($b$not wallet_amount_ok(w.amount, r.price)
          and w.received_at between r.created_at - interval '14 days' and now()$b$ in d) = 0 then
        if position($a$w.amount <> r.price
          and w.received_at between r.created_at - interval '72 hours' and now()$a$ in d) = 0 then raise exception 'payreq_fix_check مختلفة عن المتوقع — مااتعدّلش حاجة'; end if;
        execute replace(d, $a$w.amount <> r.price
          and w.received_at between r.created_at - interval '72 hours' and now()$a$, $b$not wallet_amount_ok(w.amount, r.price)
          and w.received_at between r.created_at - interval '14 days' and now()$b$);
    end if;
end $do$;

-- ---------------------------------------------------------------- ROLLBACK (شيل علامات التعليق وشغّله)
-- CREATE OR REPLACE FUNCTION teachers_manager.wallet_sms_ingest(p_from text, p_text text, p_received timestamp with time zone)
--  RETURNS jsonb
--  LANGUAGE plpgsql
--  SECURITY DEFINER
--  SET search_path TO 'teachers_manager', 'public'
-- AS $function$
-- declare p jsonb; m wallet_messages; v_hash text; v_cnt int; v_req uuid; v_res jsonb;
-- begin
--     if coalesce(p_from, '') !~* '(vf-?cash|ahly)' then return jsonb_build_object('ignored', 'sender'); end if;
--     p := wallet_sms_parse(p_text);
--     if p is null and (p_text ~ 'تم استلام مبلغ' or (p_text ~ 'تحويل لحظي' and p_text !~ 'خصم')) then
--         insert into notifications (teacher_id, title, body, url)
--         select x.teacher_id, '⚠️ رسالة تحويل ماعرفناش نقراها', 'وصلت رسالة استلام فلوس بصيغة جديدة. راجعي رسايل المحفظة على موبايلك.', null from app_admins x;
--         return jsonb_build_object('unreadable', true);
--     end if;
--     if p is null then return jsonb_build_object('ignored', 'not_incoming_transfer'); end if;
--     v_hash := md5(coalesce(p_from, '') || '|' || coalesce(p_text, ''));
--     insert into wallet_messages (source, amount, sender_phone, sender_name, reference, to_wallet, received_at, raw, raw_hash)
--     values (p->>'source', (p->>'amount')::numeric, p->>'sender_phone', left(p->>'sender_name', 120), p->>'reference', p->>'to_wallet',
--             least(coalesce(p_received, now()), now()), left(p_text, 1000), v_hash)
--     on conflict do nothing returning * into m;
--     if m.id is null then return jsonb_build_object('duplicate', true); end if;
--
--     select count(*), min(r.id::text)::uuid into v_cnt, v_req from payment_requests r where teachers_manager.wallet_pair_ok(m, r);
--     if v_cnt = 1 then
--         v_res := payreq_approve(wallet_auto_actor(), v_req, m.amount, m.id, true);
--         if not (v_res ? 'error') then return jsonb_build_object('matched', true, 'request_id', v_req); end if;
--         update wallet_messages set note = left('ماتفعّلش تلقائي: ' || coalesce(v_res->>'message', ''), 300) where id = m.id;
--     elsif v_cnt > 1 then
--         update wallet_messages set note = 'أكتر من طلب مطابق — اختاري الصح' where id = m.id;
--     end if;
--     insert into notifications (teacher_id, title, body, url)
--     select a.teacher_id, '💸 تحويل مش مطابق', 'وصل ' || m.amount || ' جنيه ' || case m.source when 'vodafone_cash' then 'فودافون كاش من ' || coalesce(m.sender_phone, '') else 'إنستاباي من ' || coalesce(m.sender_name, '') end || ' ومالقيناش طلب ليه — شوفيه في المونيتور', null
--     from app_admins a;
--     return jsonb_build_object('matched', false, 'candidates', v_cnt, 'message_id', m.id);
-- end $function$;
--
-- CREATE OR REPLACE FUNCTION teachers_manager.payreq_approve(p_actor uuid, p_id uuid, p_amount numeric, p_msg uuid, p_auto boolean)
--  RETURNS jsonb
--  LANGUAGE plpgsql
--  SECURITY DEFINER
--  SET search_path TO 'teachers_manager', 'public'
-- AS $function$
-- declare r payment_requests; v_res jsonb; v_msg uuid := p_msg;
-- begin
--     select * into r from payment_requests where id = p_id for update;
--     if r.id is null then return jsonb_build_object('error', 'INVALID', 'message', 'الطلب مش موجود.'); end if;
--     if r.status <> 'pending' then return jsonb_build_object('error', 'INVALID', 'message', 'الطلب ده اتراجع قبل كده.'); end if;
--     if v_msg is null then
--         select m.id into v_msg from wallet_messages m where teachers_manager.wallet_pair_ok(m, r) order by m.received_at limit 1;
--     end if;
--     v_res := billing_activate(p_actor, jsonb_build_object('teacher_id', r.user_id, 'plan', r.plan, 'period', r.period, 'kind', 'payment',
--         'amount', coalesce(p_amount, r.price), 'method', case r.method when 'vodafone_cash' then 'فودافون كاش' else 'إنستاباي' end,
--         'paid_at', to_char(r.created_at at time zone 'Africa/Cairo', 'YYYY-MM-DD'),
--         'note', concat_ws(' · ', case when p_auto then 'تفعيل تلقائي من رسالة المحفظة' else 'طلب دفع من البرنامج' end, 'من: ' || r.sender,
--                           case when r.reference is not null then 'رقم العملية: ' || r.reference end)));
--     if v_res ? 'error' then return v_res; end if;
--     update payment_requests set status = 'approved', reviewed_at = now(), reviewed_by = p_actor, payment_id = (v_res->>'payment_id')::uuid where id = r.id returning * into r;
--     if v_msg is not null then
--         update wallet_messages set status = 'matched', request_id = r.id, handled_at = now(), handled_by = case when p_auto then null else p_actor end where id = v_msg and status = 'unmatched';
--     end if;
--     insert into notifications (teacher_id, title, body, url)
--     values (r.user_id, '✅ اشتراكك اتفعّل', 'وصلنا تحويلك وشكرًا لثقتك 🌷 اشتراكك في باقة ' || case r.plan when 'pro' then 'الاحترافية' else 'البداية' end || ' شغال دلوقتي.', 'subscription.html');
--     return v_res || jsonb_build_object('request', payreq_row(r, true), 'auto', p_auto);
-- end $function$;
--
-- CREATE OR REPLACE FUNCTION teachers_manager.wallet_row(m teachers_manager.wallet_messages)
--  RETURNS jsonb
--  LANGUAGE sql
--  STABLE
--  SET search_path TO 'teachers_manager', 'public'
-- AS $function$
--     select jsonb_build_object('id', m.id, 'source', m.source, 'amount', m.amount, 'sender_phone', m.sender_phone, 'sender_name', m.sender_name,
--         'reference', m.reference, 'received_at', m.received_at, 'status', m.status, 'note', m.note, 'request_id', m.request_id,
--         'teacher', (select p.name from payment_requests r join profiles p on p.id = r.user_id where r.id = m.request_id),
--         'candidates', (select coalesce(jsonb_agg(r.id), '[]'::jsonb) from payment_requests r where teachers_manager.wallet_pair_ok(m, r)));
-- $function$;
--
-- CREATE OR REPLACE FUNCTION teachers_manager.wallet_pair_ok(m teachers_manager.wallet_messages, r teachers_manager.payment_requests)
--  RETURNS boolean
--  LANGUAGE sql
--  STABLE
-- AS $function$
--     select r.status = 'pending' and m.status = 'unmatched' and r.method = m.source and r.price = m.amount
--        and r.created_at between m.received_at - interval '72 hours' and m.received_at + interval '72 hours'
--        and ((m.reference is not null and r.reference is not null and lower(r.reference) = lower(m.reference))
--             or (m.source = 'vodafone_cash' and teachers_manager.wallet_digits10(r.sender) = teachers_manager.wallet_digits10(m.sender_phone))
--             or (m.source = 'instapay' and teachers_manager.wallet_name_match(r.sender, m.sender_name)));
-- $function$;
--
-- do $do$ begin execute replace(pg_get_functiondef('teachers_manager.payment_request_api(uuid,jsonb)'::regprocedure), $b$            return jsonb_build_object('error', 'DUPLICATE', 'message', 'رقم العملية ده اتبعت قبل كده. راجعه تاني.');
--         end if;
--         if v_ref is not null and exists (select 1 from wallet_messages where source = v_method and lower(reference) = lower(v_ref) and status = 'matched') then
--             return jsonb_build_object('error', 'DUPLICATE', 'message', 'التحويل ده وصلنا واتحسب في اشتراك قبل كده. لو شايف إن فيه غلط كلّمنا على واتساب.');
--         end if;
-- $b$, $a$            return jsonb_build_object('error', 'DUPLICATE', 'message', 'رقم العملية ده اتبعت قبل كده. راجعه تاني.');
--         end if;
-- $a$); end $do$;
--
-- do $do$ begin execute replace(pg_get_functiondef('teachers_manager.owner_billing_api(uuid,jsonb)'::regprocedure), $b$then teachers_manager.payreq_settle(p_uid, p_req, teachers_manager.billing_activate(p_uid, p_req))$b$, $a$then teachers_manager.billing_activate(p_uid, p_req)$a$); end $do$;
--
-- do $do$ begin execute replace(pg_get_functiondef('teachers_manager.payreq_fix_check()'::regprocedure), $b$not wallet_amount_ok(w.amount, r.price)
--           and w.received_at between r.created_at - interval '14 days' and now()$b$, $a$w.amount <> r.price
--           and w.received_at between r.created_at - interval '72 hours' and now()$a$); end $do$;
--
-- drop function teachers_manager.payreq_settle(uuid, jsonb, jsonb);
-- drop function teachers_manager.wallet_amount_ok(numeric, numeric);
