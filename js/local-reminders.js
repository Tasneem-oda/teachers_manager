/**
 * local-reminders.js — v29.5: تذكير الحصص من على الجهاز نفسه (بيشتغل من غير نت)
 *
 * الإشعارات العادية بتيجي من n8n عن طريق OneSignal، ولو النت مقطوع وقتها ممكن تتأخر أو تضيع.
 * هنا البرنامج بيحسب مواعيد النهارده من آخر جدول اتحفظ على الجهاز، وبنفس اختيارات المدرس
 * (قبل الحصة بنص ساعة/ساعة، ووقت الحصة، وبصوت ولا لأ):
 *  - لو البرنامج مفتوح وقت التذكير: بيظهر على الشاشة فورًا (حتى لو مفيش نت)، ولو النت مقطوع كمان إشعار على الموبايل.
 *  - لو ميعاد التذكير فات والنت كان مقطوع أو البرنامج كان مقفول: بيظهر أول ما المدرس يفتح البرنامج
 *    أو النت يرجع، طالما الحصة لسه ماخلصتش ولسه ماتسجلتش.
 * كل تذكير بيظهر مرة واحدة بس.
 */
import { api, OfflineCache } from './api.js?v=129';
import { CONFIG } from './config.js?v=129';
// v29.7: الوقت الحقيقي بتوقيت المدرس (APP_TZ، نفس توقيت تذكيرات السيرفر) مش ساعة الجهاز
import { appParts, clockOffset } from './server-time.js?v=129';

const SCHED_KEY = 'tm_rem_sched_v1';
const SHOWN_KEY = 'tm_rem_shown_v1';
const EV_KEY = 'tm_ev_rem_v1';   // v129: المواعيد الشخصية اللي عليها «فكّرني»
const SCHED_TTL = 3 * 3600 * 1000;
const CHECK_MS = 20000;

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const readJSON = (k, def) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? def : v; } catch (e) { return def; } };
const writeJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* تجاهل */ } };
const fmtTime = (hhmm) => {
    const [h, m] = String(hhmm || '').split(':').map((x) => parseInt(x, 10));
    if (!Number.isFinite(h)) return '';
    return `${(h % 12) || 12}:${pad(Number.isFinite(m) ? m : 0)} ${h >= 12 ? 'م' : 'ص'}`;
};
const minutesOf = (hhmm) => { const [h, m] = String(hhmm || '').split(':').map((x) => parseInt(x, 10)); return Number.isFinite(h) ? h * 60 + (m || 0) : null; };

function settings() {
    const c = readJSON('tm_settings_v1', null);
    return (c && c.settings) || null;
}
function schedCache() { return readJSON(SCHED_KEY, null); }

/** مواعيد يوم معيّن من الجدول (نفس قواعد التكرار اللي في n8n) */
export function occurrencesOn(parts = appParts(), cache = schedCache()) {
    if (!cache) return [];
    const d = parts.ymd; const dow = parts.dow; const dom = parts.day;
    const out = [];
    (cache.schedules || []).forEach((s) => {
        const rt = s.recurrence_type || 'weekly';
        const sd = s.start_date ? String(s.start_date).slice(0, 10) : null;
        const ok = ((rt === 'weekly' || rt === 'daily') && Number(s.day_of_week) === dow && (!sd || sd <= d))
            || (rt === 'monthly' && sd && sd <= d && Number(sd.slice(8, 10)) === dom)
            || (rt === 'none' && sd === d);
        if (ok) out.push({ kind: 'lesson', ref: s.id, owner: s.student_id, title: `حصة ${s.student_name || ''}`.trim(), start: String(s.start_time || '').slice(0, 5), dur: Number(s.duration_minutes) || 45, url: `lesson.html?student_id=${encodeURIComponent(s.student_id)}` });
    });
    (cache.group_schedules || []).forEach((g) => {
        const rt = g.recurrence_type || 'weekly';
        const sd = g.start_date ? String(g.start_date).slice(0, 10) : null;
        const ok = (rt === 'weekly' && Number(g.day_of_week) === dow && (!sd || sd <= d)) || (rt === 'none' && sd === d);
        const name = String(g.group_name || '');
        if (ok) out.push({ kind: 'group', ref: g.id, owner: `group:${g.group_id}`, title: name.startsWith('مجموعة') ? name : `مجموعة ${name}`, start: String(g.start_time || '').slice(0, 5), dur: Number(g.duration_minutes) || 60, url: `group.html?id=${encodeURIComponent(g.group_id)}` });
    });
    // الطالب اللي عنده حصتين في نفس اليوم: كل ميعاد لوحده
    return out.sort((a, b) => (minutesOf(a.start) || 0) - (minutesOf(b.start) || 0));
}

/** حصص النهارده اللي اتسجلت أو اتلغت أو شغالة (من آخر تحميل للرئيسية + الحصة الجارية على الجهاز) */
function handledToday(today) {
    const done = new Set();
    try {
        const live = readJSON('tm_live_lessons', {}) || {};
        Object.keys(live).forEach((k) => done.add(`${k}|*`));
    } catch (e) { /* تجاهل */ }
    try {
        const e = OfflineCache.getEntry(CONFIG.API_ENDPOINTS.LESSONS.GET_TODAY);
        if (e && e.at && appParts(e.at + clockOffset()).ymd === today && e.data) {
            (e.data.lessons || []).forEach((l) => { if (l.lesson_status) done.add(`${l.student_id}|${String(l.start_time || '').slice(0, 5)}`); });
        }
    } catch (e) { /* تجاهل */ }
    try {
        (readJSON('tm_outbox_v1', []) || []).forEach((it) => { const b = it.body || {}; if (b.student_id) done.add(`${b.student_id}|*`); });
    } catch (e) { /* تجاهل */ }
    return done;
}

function shownMap() {
    const m = readJSON(SHOWN_KEY, {}) || {};
    const cut = Date.now() - 2 * 864e5;
    let changed = false;
    Object.keys(m).forEach((k) => { if (m[k] < cut) { delete m[k]; changed = true; } });
    if (changed) writeJSON(SHOWN_KEY, m);
    return m;
}

/** التذكيرات اللي وقتها جه ولسه ماظهرتش */
export function dueReminders(now = appParts()) {
    const st = settings();
    if (!st || (st.remind_before_minutes == null && !st.remind_at_start)) return [];
    const today = now.ymd;
    const nowMin = now.minutes;
    const shown = shownMap();
    const done = handledToday(today);
    const due = [];
    occurrencesOn(now).forEach((o) => {
        const startMin = minutesOf(o.start);
        if (startMin == null) return;
        if (nowMin >= startMin + o.dur) return;                       // الحصة خلصت: مالوش لازمة
        if (done.has(`${o.owner}|*`) || done.has(`${o.owner}|${o.start}`)) return;   // اتسجلت/اتلغت/شغالة
        const types = [];
        if (st.remind_at_start && nowMin >= startMin) types.push('start');
        else if (st.remind_before_minutes != null && nowMin >= startMin - Number(st.remind_before_minutes)) types.push('before');
        types.forEach((t) => {
            const key = `${today}|${o.kind}|${o.ref}|${t}`;
            const keyBefore = `${today}|${o.kind}|${o.ref}|before`;
            if (shown[key]) return;
            if (t === 'start' && shown[keyBefore] && nowMin - startMin > 10) return;   // اتفكّر قبلها والحصة بدأت من بدري
            due.push({ ...o, type: t, key, late: t === 'before' ? nowMin - (startMin - Number(st.remind_before_minutes)) : nowMin - startMin, mins: Number(st.remind_before_minutes) || 0 });
        });
    });
    return due;
}

// ------------------------------------------------------------------ v129: تذكير المواعيد الشخصية
const eventCache = () => readJSON(EV_KEY, null);
/** آخر قايمة من السيرفر (js/api.js growthCall event_rem_*) */
export function storeEventReminders(d) { if (d && Array.isArray(d.items)) writeJSON(EV_KEY, { at: Date.now(), items: d.items }); }
/** المواعيد اللي وقت تذكيرها جه (نفس قواعد التكرار في event_reminders_fire). بكرة كمان: موعد 12:15 بالليل بيتفكّر قبل نص الليل */
export function dueEventReminders(now = appParts(), items = (eventCache() || {}).items || []) {
    if (!items.length) return [];
    const shown = shownMap();
    const [y, mo, da] = now.ymd.split('-').map(Number);
    const tm = new Date(Date.UTC(y, mo - 1, da + 1));
    const days = [{ ymd: now.ymd, dow: now.dow, day: now.day }, { ymd: tm.toISOString().slice(0, 10), dow: tm.getUTCDay(), day: tm.getUTCDate() }];
    const due = [];
    items.forEach((e) => days.forEach((d, i) => {
        const rt = e.recurrence_type; const sd = e.start_date ? String(e.start_date).slice(0, 10) : null;
        const hit = ((rt === 'weekly' || rt === 'daily') && Number(e.day_of_week) === d.dow && (!sd || sd <= d.ymd))
            || (rt === 'monthly' && sd && sd <= d.ymd && Number(sd.slice(8, 10)) === d.day)
            || (rt === 'none' && sd === d.ymd);
        const startMin = minutesOf(e.start_time);
        if (!hit || startMin == null) return;
        const left = startMin + i * 1440 - now.minutes;
        if (left > Number(e.minutes) || left <= -(Number(e.duration_minutes) || 30)) return;
        const key = `${d.ymd}|event|${e.id}|${e.start_time}`;
        if (!shown[key]) due.push({ kind: 'event', type: 'start', key, title: e.title, start: e.start_time, left, url: 'schedule.html' });
    }));
    return due;
}

// ------------------------------------------------------------------ العرض
const STYLE = `
.tm-rem-stack { position: fixed; z-index: 3300; top: calc(10px + env(safe-area-inset-top, 0px)); inset-inline: 0; margin: 0 auto;
  width: min(460px, calc(100vw - 20px)); display: grid; gap: 8px; pointer-events: none; }
.tm-rem { pointer-events: auto; background: #fff; border: 1px solid #E2C27E; border-inline-start: 5px solid #C59A4A; border-radius: 14px;
  box-shadow: 0 10px 30px rgba(41,37,45,0.18); padding: 0.75rem 0.9rem; display: grid; gap: 0.35rem; animation: tm-rem-in .25s ease; }
.tm-rem b { font-size: 0.98rem; color: #4B3A5A; }
.tm-rem p { margin: 0; font-size: 0.86rem; color: #6B6470; line-height: 1.6; }
.tm-rem .tm-rem-acts { display: flex; gap: 0.5rem; margin-top: 0.2rem; }
.tm-rem a, .tm-rem button { border-radius: 10px; padding: 0.45rem 0.9rem; font: inherit; font-size: 0.86rem; font-weight: 700; cursor: pointer; text-decoration: none; min-height: 38px; display: inline-flex; align-items: center; }
.tm-rem a { background: #4B3A5A; color: #fff; border: 0; }
.tm-rem button { background: #F1EDF3; color: #4B3A5A; border: 0; }
@keyframes tm-rem-in { from { opacity: 0; transform: translateY(-8px); } }
`;
function stack() {
    let s = document.getElementById('tm-rem-stack');
    if (s) return s;
    if (!document.getElementById('tm-rem-style')) {
        const st = document.createElement('style'); st.id = 'tm-rem-style'; st.textContent = STYLE; document.head.appendChild(st);
    }
    s = document.createElement('div'); s.id = 'tm-rem-stack'; s.className = 'tm-rem-stack'; s.setAttribute('aria-live', 'assertive');
    document.body.appendChild(s);
    return s;
}
function inWords(m) {
    if (m <= 1) return 'دلوقتي';
    if (m === 60) return 'كمان ساعة';
    if (m === 30) return 'كمان نص ساعة';
    if (m === 120) return 'كمان ساعتين';
    if (m > 60) return `كمان ساعة و${m - 60} دقيقة`;
    return m <= 10 ? `كمان ${m} دقايق` : `كمان ${m} دقيقة`;
}
function textOf(r) {
    if (r.kind === 'event') {
        const m = Math.round(r.left);
        return { title: `📌 ${r.title} ${m < -3 ? `بدأ الساعة ${fmtTime(r.start)}` : inWords(Math.max(0, m))}`, body: `الساعة ${fmtTime(r.start)}` };
    }
    // الوقت الفاضل فعلًا (لو التذكير اتأخر عشان النت كان مقطوع، بيقول الصح)
    const left = Math.max(0, Math.round((minutesOf(r.start) || 0) - appParts().minutes));
    const title = r.type === 'before' ? `⏰ ${r.title} ${inWords(left)}` : `🔔 ميعاد ${r.title} ${r.late > 3 ? `بدأ الساعة ${fmtTime(r.start)}` : 'دلوقتي'}`;
    const body = r.type === 'before' ? `الساعة ${fmtTime(r.start)}. جهّز نفسك 👌` : (r.kind === 'group' ? 'افتح المجموعة وابدأ الحصة.' : 'افتح الحصة وابدأ.');
    return { title, body };
}
async function systemNotify(r, t) {
    try {
        if (!('Notification' in window) || Notification.permission !== 'granted' || !('serviceWorker' in navigator)) return;
        const reg = await navigator.serviceWorker.ready;
        await reg.showNotification(t.title, { body: t.body, tag: r.key, icon: 'assets/icons/icon-192.png', badge: 'assets/icons/favicon-32.png', lang: 'ar', dir: 'rtl', data: { tmLocal: true, url: r.url }, renotify: true, silent: false, vibrate: [200, 100, 200, 100, 200], requireInteraction: r.type === 'start' });
    } catch (e) { /* تجاهل */ }
}
function show(r) {
    const t = textOf(r);
    const box = document.createElement('div');
    box.className = 'tm-rem';
    box.setAttribute('role', 'alert');
    box.innerHTML = `<b>${esc(t.title)}</b><p>${esc(t.body)}</p>
        <div class="tm-rem-acts"><a href="${esc(r.url)}">${r.kind === 'event' ? 'افتح الجدول' : r.kind === 'group' ? 'افتح المجموعة' : 'افتح الحصة'}</a><button type="button">تمام</button></div>`;
    box.querySelector('button').addEventListener('click', () => box.remove());
    stack().appendChild(box);
    setTimeout(() => { if (box.isConnected) box.remove(); }, 10 * 60 * 1000);
    const st = settings();
    const offline = navigator.onLine === false || window.__tmNetDown === true;
    // من غير نت إشعار n8n مش هيوصل: نطلّع إشعار الموبايل من الجهاز نفسه
    if (offline) { systemNotify(r, t); return; }
    // الصفحة في الخلفية: إشعار السيرفر هو اللي بيرن (زي الأول)
    if ((st ? !st.remind_sound : r.kind !== 'event') || document.visibilityState !== 'visible') return;
    // v119: إشعار السيرفر بيتلغي لما البرنامج مفتوح (notifications.js) ← لو المتصفح منع جرس الصفحة
    // (الصفحة ماتلمستش من ساعة ما اتفتحت) نطلّع إشعار الموبايل عشان يرن بصوت الموبايل نفسه
    import('./alert-sound.js?v=129').then((m) => m.playReminderSound()).catch(() => false)
        .then((ok) => { if (!ok) systemNotify(r, t); });
}

export function checkNow() {
    try {
        const list = [...dueReminders(), ...dueEventReminders()];
        if (!list.length) return;
        const m = shownMap();
        // لو فيه أكتر من تذكير لنفس الحصة نعرض الأحدث بس
        list.forEach((r) => { m[r.key] = Date.now(); });
        writeJSON(SHOWN_KEY, m);
        list.slice(0, 3).forEach(show);
    } catch (e) { /* تجاهل */ }
}

// ------------------------------------------------------------------ تحديث الجدول المحفوظ (لما النت شغال)
async function refreshSchedules(force = false) {
    const c = schedCache();
    if (!force && c && Date.now() - c.at < SCHED_TTL) return;
    if (navigator.onLine === false) return;
    try {
        const d = await api.getSchedules();
        if (d && (Array.isArray(d.schedules) || Array.isArray(d.group_schedules))) {
            writeJSON(SCHED_KEY, { at: Date.now(), schedules: d.schedules || [], group_schedules: d.group_schedules || [] });
        }
    } catch (e) { /* مفيش نت: نكمّل بآخر جدول */ }
}
/** v129: بس لو المدرس عنده مواعيد عليها تذكير (اللي مش مستخدم الميزة مفيش عليه أي طلب زيادة) */
async function refreshEventReminders(force = false) {
    const c = eventCache();
    if (!c || (!force && (!c.items.length || Date.now() - c.at < SCHED_TTL)) || navigator.onLine === false) return;
    try { storeEventReminders(await api.growthCall({ action: 'event_rem_list' })); } catch (e) { /* نكمّل بآخر قايمة */ }
}
async function refreshSettings() {
    const c = readJSON('tm_settings_v1', null);
    if (c && Date.now() - (c.at || 0) < 6 * 3600 * 1000) return;
    if (navigator.onLine === false) return;
    try { await api.getTeacherSettings(); } catch (e) { /* تجاهل */ }
}

/** هل التذكير المحلي شغال (عشان إشعار OneSignal وهو البرنامج مفتوح مايتكررش) */
export function localRemindersActive() {
    const st = settings(); const c = schedCache();
    return !!(st && c && (st.remind_before_minutes != null || st.remind_at_start) && Date.now() - c.at < 24 * 3600 * 1000);
}

export function initLocalReminders() {
    if (window.__tmLocalReminders) return;
    window.__tmLocalReminders = { active: localRemindersActive, check: checkNow, hasEvent: (id) => ((eventCache() || {}).items || []).some((e) => e.id === id) };
    const kick = () => { checkNow(); };
    // أول ما الصفحة تفتح (ولو فيه تذكير فات وقت ما النت كان مقطوع بيظهر هنا)
    setTimeout(kick, 1500);
    setInterval(kick, CHECK_MS);
    window.addEventListener('online', () => { setTimeout(kick, 800); refreshSchedules(); refreshSettings(); refreshEventReminders(); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') kick(); });
    window.addEventListener('tm:schedules-changed', () => { refreshSchedules(true); });
    // v29.8: صفحة الجدول جابت المواعيد: ناخدها على طول من غير طلب تاني
    window.addEventListener('tm:schedules-data', (e) => {
        const d = e && e.detail;
        if (d && (Array.isArray(d.schedules) || Array.isArray(d.group_schedules))) { writeJSON(SCHED_KEY, { at: Date.now(), schedules: d.schedules || [], group_schedules: d.group_schedules || [] }); kick(); }
    });
    window.addEventListener('tm:settings-changed', kick);
    window.addEventListener('tm:event-reminders', () => { refreshEventReminders(true).then(kick); });
    // الجدول والإعدادات بيتحدّثوا في الخلفية (بعد ما الصفحة تخلص تحميل)
    const later = () => setTimeout(() => { refreshSettings(); refreshSchedules().then(kick); refreshEventReminders().then(kick); }, 3000);
    if (document.readyState === 'complete') later(); else window.addEventListener('load', later, { once: true });
}
