-- =====================================================================
-- 10_growth_and_event_reminders.sql — «وقت لنفسك» + تذكير المواعيد الشخصية (ADR-005)
--   كله إضافات: 4 جداول و3 دوال جداد. مفيش تغيير في أي جدول أو دالة أو بيانات موجودة. آمن إنه يتشغّل أكتر من مرة.
-- ROLLBACK (الأول وقّف workflows: growth و send-event-reminders):
--   DROP FUNCTION teachers_manager.growth_api(uuid, jsonb), teachers_manager.event_reminders_fire(timestamptz), teachers_manager.growth_tz(uuid);
--   DROP TABLE teachers_manager.growth_log, teachers_manager.growth_goals, teachers_manager.event_reminders_log, teachers_manager.event_reminders;
-- =====================================================================
create table if not exists teachers_manager.growth_goals (
    id uuid primary key,
    teacher_id uuid not null references teachers_manager.profiles(id) on delete cascade,
    title text not null check (char_length(btrim(title)) between 1 and 80),
    category text not null default 'other' check (category in ('quran', 'reading', 'course', 'language', 'sport', 'other')),
    minutes integer not null default 15 check (minutes between 5 and 180),
    per_week integer not null default 3 check (per_week between 1 and 7),
    mode text not null default 'flex' check (mode in ('flex', 'fixed')),
    days integer[] not null default '{}',
    at_time time,
    link text check (link is null or (link ~* '^https?://' and char_length(link) <= 500)),
    status text not null default 'active' check (status in ('active', 'paused', 'archived')),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    check (mode = 'flex' or (cardinality(days) between 1 and 7 and at_time is not null))
);
create index if not exists growth_goals_teacher on teachers_manager.growth_goals (teacher_id) where status <> 'archived';

-- مرة واحدة لكل حاجة في اليوم: الضغط مرتين أو رجوع النت مايكررش
create table if not exists teachers_manager.growth_log (
    goal_id uuid not null references teachers_manager.growth_goals(id) on delete cascade,
    day date not null,
    teacher_id uuid not null references teachers_manager.profiles(id) on delete cascade,
    kind text not null check (kind in ('done', 'skip')),
    minutes integer not null default 0,
    created_at timestamptz not null default now(),
    primary key (goal_id, day)
);
create index if not exists growth_log_teacher_day on teachers_manager.growth_log (teacher_id, day);

create table if not exists teachers_manager.event_reminders (
    event_id uuid primary key references teachers_manager.personal_events(id) on delete cascade,
    teacher_id uuid not null references teachers_manager.profiles(id) on delete cascade,
    minutes integer not null check (minutes in (0, 15, 30, 60)),
    updated_at timestamptz not null default now()
);
create index if not exists event_reminders_teacher on teachers_manager.event_reminders (teacher_id);

create table if not exists teachers_manager.event_reminders_log (
    event_id uuid not null references teachers_manager.personal_events(id) on delete cascade,
    occ_at timestamp not null,          -- ميعاد الموعد بتوقيت المدرس (لو الميعاد اتغيّر بيتفكّر بالجديد)
    created_at timestamptz not null default now(),
    primary key (event_id, occ_at)
);

alter table teachers_manager.growth_goals enable row level security;
alter table teachers_manager.growth_log enable row level security;
alter table teachers_manager.event_reminders enable row level security;
alter table teachers_manager.event_reminders_log enable row level security;
revoke all on teachers_manager.growth_goals, teachers_manager.growth_log, teachers_manager.event_reminders, teachers_manager.event_reminders_log from public, anon, authenticated;

-- نفس قفل الاشتراك بتاع باقي الجداول (ADR-001 #5)
do $do$
declare t text;
begin
    foreach t in array array['growth_goals', 'growth_log', 'event_reminders'] loop
        if not exists (select 1 from pg_trigger where tgrelid = format('teachers_manager.%I', t)::regclass and tgname = 'trg_tm_sub_lock') then
            execute format('create trigger trg_tm_sub_lock before insert or update on teachers_manager.%I for each row execute function teachers_manager.tm_sub_lock_guard()', t);
        end if;
    end loop;
end $do$;

create or replace function teachers_manager.growth_tz(p_uid uuid)
returns text language sql stable set search_path = teachers_manager, public as $$
    select coalesce((select z.name from profiles p join pg_timezone_names z on z.name = p.tz where p.id = p_uid limit 1), 'Africa/Cairo');
$$;

-- كل طلبات /growth. p_uid من الـ JWT اللي n8n اتحقق منه، وكل استعلام متقيّد بيه.
create or replace function teachers_manager.growth_api(p_uid uuid, p_req jsonb)
returns json language plpgsql set search_path = teachers_manager, public as $$
#variable_conflict use_column
declare
    v_act text := coalesce(p_req->>'action', 'growth_get');
    v_tz text; v_today date; v_week date;
    v_id uuid; v_day date; v_kind text; v_status text;
    v_title text; v_cat text; v_min int; v_per int; v_mode text; v_days int[]; v_time time; v_link text;
    v_ids uuid[]; v_n int;
    c_uuid constant text := '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$';
begin
    if p_uid is null or not exists (select 1 from profiles where id = p_uid) then
        return json_build_object('success', false, 'error', json_build_object('code', 'UNAUTHORIZED', 'message', 'سجّل الدخول تاني من فضلك.'));
    end if;
    v_tz := growth_tz(p_uid);
    v_today := (now() at time zone v_tz)::date;
    v_week := v_today - ((extract(dow from v_today)::int + 1) % 7);     -- الأسبوع بيبدأ السبت

    if v_act not in ('growth_get', 'event_rem_list') and tm_sub_locked(p_uid) then
        return json_build_object('success', false, 'error', json_build_object('code', 'SUBSCRIPTION_LOCKED', 'message', 'الاشتراك خلص. البرنامج هيرجع يشتغل أول ما الاشتراك يتجدد.'));
    end if;
    if (p_req->>'id') ~ c_uuid then v_id := (p_req->>'id')::uuid; end if;

    -- ------------------------------------------------------------ تذكير المواعيد الشخصية
    if v_act = 'event_rem_save' then
        select array_agg(distinct x::uuid) into v_ids
        from jsonb_array_elements_text(case when jsonb_typeof(p_req->'ids') = 'array' then p_req->'ids' else '[]'::jsonb end) x where x ~ c_uuid;
        v_min := case when p_req->>'minutes' in ('0', '15', '30', '60') then (p_req->>'minutes')::int end;
        if v_min is null then
            delete from event_reminders where teacher_id = p_uid and event_id = any(v_ids);
        else
            insert into event_reminders (event_id, teacher_id, minutes)
            select e.id, p_uid, v_min from personal_events e where e.teacher_id = p_uid and e.id = any(v_ids)
            on conflict (event_id) do update set minutes = excluded.minutes, updated_at = now();
        end if;
        v_act := 'event_rem_list';
    end if;
    if v_act = 'event_rem_list' then
        return json_build_object('success', true, 'data', json_build_object('items', coalesce((
            select json_agg(json_build_object('id', e.id, 'title', e.title, 'minutes', r.minutes, 'day_of_week', e.day_of_week,
                'start_time', to_char(e.start_time, 'HH24:MI'), 'duration_minutes', e.duration_minutes,
                'recurrence_type', e.recurrence_type, 'start_date', e.start_date))
            from event_reminders r join personal_events e on e.id = r.event_id
            where r.teacher_id = p_uid and e.teacher_id = p_uid), '[]'::json)));
    end if;

    -- ------------------------------------------------------------ «وقت لنفسك»
    if v_act = 'growth_save' then
        v_title := left(btrim(regexp_replace(coalesce(p_req->>'title', ''), '\s+', ' ', 'g')), 80);
        v_cat := case when p_req->>'category' in ('quran', 'reading', 'course', 'language', 'sport') then p_req->>'category' else 'other' end;
        v_min := case when (p_req->>'minutes') ~ '^[0-9]{1,3}$' then least(180, greatest(5, (p_req->>'minutes')::int)) else 15 end;
        v_per := case when (p_req->>'per_week') ~ '^[1-7]$' then (p_req->>'per_week')::int else 3 end;
        v_mode := case when p_req->>'mode' = 'fixed' then 'fixed' else 'flex' end;
        v_link := nullif(btrim(coalesce(p_req->>'link', '')), '');
        if v_id is null or v_title = '' then
            return json_build_object('success', false, 'error', json_build_object('code', 'INVALID', 'message', 'اكتب الحاجة اللي تحب تطوّرها.'));
        end if;
        if v_link is not null and (v_link !~* '^https?://[^\s]+$' or char_length(v_link) > 500) then
            return json_build_object('success', false, 'error', json_build_object('code', 'INVALID', 'message', 'اللينك لازم يبدأ بـ https://'));
        end if;
        v_days := '{}';
        if v_mode = 'fixed' then
            select coalesce(array_agg(distinct x::int), '{}') into v_days
            from jsonb_array_elements_text(case when jsonb_typeof(p_req->'days') = 'array' then p_req->'days' else '[]'::jsonb end) x where x ~ '^[0-6]$';
            if (p_req->>'at_time') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]' then v_time := left(p_req->>'at_time', 5)::time; end if;
            if cardinality(v_days) = 0 or v_time is null then
                return json_build_object('success', false, 'error', json_build_object('code', 'INVALID', 'message', 'اختار الأيام والساعة.'));
            end if;
            v_per := cardinality(v_days);
        end if;
        perform pg_advisory_xact_lock(hashtext('growth:' || p_uid));
        if not exists (select 1 from growth_goals where id = v_id and teacher_id = p_uid) then
            select count(*) into v_n from growth_goals where teacher_id = p_uid and status = 'active';
            if v_n >= 3 then
                return json_build_object('success', false, 'error', json_build_object('code', 'LIMIT', 'message', 'عندك 3 حاجات شغالة. وقّف واحدة الأول عشان تركّز.'));
            end if;
        end if;
        insert into growth_goals as g (id, teacher_id, title, category, minutes, per_week, mode, days, at_time, link)
        values (v_id, p_uid, v_title, v_cat, v_min, v_per, v_mode, v_days, v_time, v_link)
        on conflict (id) do update set title = excluded.title, category = excluded.category, minutes = excluded.minutes, per_week = excluded.per_week,
            mode = excluded.mode, days = excluded.days, at_time = excluded.at_time, link = excluded.link, updated_at = now()
            where g.teacher_id = p_uid;
        if not found then
            return json_build_object('success', false, 'error', json_build_object('code', 'NOT_FOUND', 'message', 'مش موجودة.'));
        end if;
    elsif v_act = 'growth_status' then
        v_status := p_req->>'status';
        if v_status is null or v_status not in ('active', 'paused', 'archived') then
            return json_build_object('success', false, 'error', json_build_object('code', 'INVALID', 'message', 'حاول تاني.'));
        end if;
        perform pg_advisory_xact_lock(hashtext('growth:' || p_uid));
        if v_status = 'active' then
            select count(*) into v_n from growth_goals where teacher_id = p_uid and status = 'active' and id is distinct from v_id;
            if v_n >= 3 then
                return json_build_object('success', false, 'error', json_build_object('code', 'LIMIT', 'message', 'عندك 3 حاجات شغالة. وقّف واحدة الأول عشان تركّز.'));
            end if;
        end if;
        update growth_goals set status = v_status, updated_at = now() where id = v_id and teacher_id = p_uid and status <> 'archived';
    elsif v_act = 'growth_mark' then
        v_kind := p_req->>'kind';
        if (p_req->>'day') ~ '^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$' then
            begin v_day := (p_req->>'day')::date; exception when others then v_day := null; end;
        end if;
        -- من غير نت ممكن توصل بعد أيام: بنقبل لحد أسبوعين فاتوا، ومش يوم لسه ماجاش
        if v_id is null or v_day is null or v_day > v_today or v_day < v_today - 14 or v_kind is null or v_kind not in ('done', 'skip', 'clear') then
            return json_build_object('success', false, 'error', json_build_object('code', 'INVALID', 'message', 'حاول تاني.'));
        end if;
        if v_kind = 'clear' then
            delete from growth_log where goal_id = v_id and day = v_day and teacher_id = p_uid;
        else
            insert into growth_log as l (goal_id, day, teacher_id, kind, minutes)
            select g.id, v_day, p_uid, v_kind, case when v_kind = 'done' then g.minutes else 0 end
            from growth_goals g where g.id = v_id and g.teacher_id = p_uid
            on conflict (goal_id, day) do update set kind = excluded.kind, minutes = excluded.minutes;
        end if;
    end if;

    return json_build_object('success', true, 'data', json_build_object(
        'today', v_today, 'week_start', v_week,
        'week_lessons', (select count(*) from lessons where teacher_id = p_uid and status = 'completed' and group_session_id is null
                            and lesson_date >= (v_week::timestamp at time zone v_tz) and lesson_date < ((v_week + 7)::timestamp at time zone v_tz))
                      + (select count(*) from group_sessions where teacher_id = p_uid and status = 'completed' and session_date between v_week and v_week + 6),
        'goals', coalesce((select json_agg(json_build_object('id', g.id, 'title', g.title, 'category', g.category, 'minutes', g.minutes, 'per_week', g.per_week,
                'mode', g.mode, 'days', g.days, 'at_time', to_char(g.at_time, 'HH24:MI'), 'link', g.link, 'status', g.status,
                'since', (g.updated_at at time zone v_tz)::date,
                'log', coalesce((select json_agg(json_build_object('day', l.day, 'kind', l.kind, 'minutes', l.minutes) order by l.day)
                                 from growth_log l where l.goal_id = g.id and l.day >= v_today - 14), '[]'::json)) order by g.status, g.created_at)
            from growth_goals g where g.teacher_id = p_uid and g.status <> 'archived'), '[]'::json)));
end $$;

-- التذكيرات اللي وقتها جه دلوقتي: بتتسجّل (مرة واحدة لكل ميعاد) + جرس البرنامج، وبترجع للإرسال على الموبايل
create or replace function teachers_manager.event_reminders_fire(p_now timestamptz default now())
returns table (teacher_id uuid, title text, body text, url text, topic text, sound boolean)
language plpgsql set search_path = teachers_manager, public as $$
#variable_conflict use_column
begin
    return query
    with tzok as materialized (select name from pg_timezone_names),
    ev as (
        select e.*, r.minutes, (p_now at time zone coalesce(z.name, 'Africa/Cairo')) as ln
        from event_reminders r
        join personal_events e on e.id = r.event_id and e.teacher_id = r.teacher_id
        join profiles pr on pr.id = e.teacher_id and pr.deletion_scheduled_for is null
        left join tzok z on z.name = pr.tz
    ),
    occ as (   -- النهارده وبكرة: موعد 12:15 بالليل تذكيره بيبقى قبل نص الليل
        select ev.*, (d.day + ev.start_time) as at_ts
        from ev cross join lateral (values (ev.ln::date), (ev.ln::date + 1)) d(day)
        where (ev.recurrence_type in ('weekly', 'daily') and ev.day_of_week = extract(dow from d.day)::int and (ev.start_date is null or ev.start_date <= d.day))
           or (ev.recurrence_type = 'monthly' and ev.start_date <= d.day and extract(day from ev.start_date) = extract(day from d.day))
           or (ev.recurrence_type = 'none' and ev.start_date = d.day)
    ),
    due as (
        select * from occ where at_ts - make_interval(mins => occ.minutes) <= ln and at_ts - make_interval(mins => occ.minutes) > ln - interval '15 minutes'
    ),
    logged as (
        insert into event_reminders_log (event_id, occ_at) select id, at_ts from due on conflict do nothing returning event_id, occ_at
    ),
    msg as (
        select due.teacher_id, due.id,
               case when extract(epoch from at_ts - ln) < 120 then '📌 ' || left(due.title, 80) || ' دلوقتي'
                    when extract(epoch from at_ts - ln) < due.minutes * 60 - 360 then '📌 ' || left(due.title, 80)   -- اتعمل متأخر: من غير «كمان نص ساعة» غلط
                    else '📌 ' || left(due.title, 80) || ' ' || case due.minutes when 60 then 'كمان ساعة' when 30 then 'كمان نص ساعة' else 'كمان ربع ساعة' end end as t,
               'الساعة ' || to_char(at_ts, 'FMHH12:MI') || case when extract(hour from at_ts) >= 12 then ' م' else ' ص' end
                   || coalesce(' · ' || nullif(left(btrim(due.note), 120), ''), '') as b
        from due join logged l on l.event_id = due.id and l.occ_at = due.at_ts
    ),
    bell as (
        insert into notifications (teacher_id, title, body, url)
        select m.teacher_id, m.t, m.b, 'https://teachers-manager.online/schedule.html' from msg m
    )
    select m.teacher_id, m.t, m.b, 'https://teachers-manager.online/schedule.html'::text, 'tm-ev-' || m.id,
           coalesce((select ts.remind_sound from teacher_settings ts where ts.teacher_id = m.teacher_id), true)
    from msg m;
    delete from event_reminders_log where created_at < p_now - interval '8 days';
end $$;

revoke all on function teachers_manager.growth_tz(uuid) from public, anon, authenticated;
revoke all on function teachers_manager.growth_api(uuid, jsonb) from public, anon, authenticated;
revoke all on function teachers_manager.event_reminders_fire(timestamptz) from public, anon, authenticated;
