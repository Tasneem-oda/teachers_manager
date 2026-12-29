/**
 * growth.js — v129: «وقت لنفسك» (ADR-005)
 *  - المدرس بيختار لحد 3 حاجات يطوّر بيها نفسه، وواحدة بس في اليوم بتظهر ككارت على الرئيسية في وقت فاضي.
 *  - مستقل عن الحصص والجدول: لو التحميل فشل الكارت بيستخبى والرئيسية بتكمّل عادي.
 *  - «خلّصتها» بتشتغل من غير نت (طابور js/api.js) وبتتحسب مرة واحدة في اليوم.
 */
import { api, Outbox } from './api.js?v=129';
import { CONFIG } from './config.js?v=129';
import { icon } from './icons.js?v=129';
import { Formatters, ErrorHandler, uuidv4, tmConfirm } from './utils.js?v=129';
import { mountDayChips, mountTimePicker } from './form-widgets.js?v=129';
import { DAY_NAMES, durationText as durText, formatClock12 } from './calendar-utils.js?v=129';
import { appParts } from './server-time.js?v=129';

const esc = (s) => Formatters.escapeHtml(s == null ? '' : String(s));
const CACHE_KEY = 'tm_growth_v1';
const EMPTY_TTL = 6 * 3600 * 1000;   // اللي مش مستخدم الميزة: طلب واحد كل 6 ساعات بالكتير
export const MAX_ACTIVE = 3;
const CATS = {
    quran: { ic: '📖', label: 'قرآن ومراجعة', ex: 'مثلًا: مراجعة جزء عم' },
    reading: { ic: '📚', label: 'قراية', ex: 'مثلًا: كتاب عن طرق التدريس' },
    course: { ic: '🎓', label: 'كورس أو مهارة', ex: 'مثلًا: كورس التجويد' },
    language: { ic: '🗣️', label: 'لغة', ex: 'مثلًا: 10 كلمات إنجليزي' },
    sport: { ic: '🏃', label: 'رياضة وصحة', ex: 'مثلًا: مشي نص ساعة' },
    other: { ic: '✨', label: 'حاجة تانية', ex: 'مثلًا: أجهّز خطة الشهر' }
};
const catOf = (g) => CATS[g.category] || CATS.other;
const timesText = (n) => (n === 1 ? 'مرة' : n === 2 ? 'مرتين' : n === 7 ? 'كل يوم' : `${n} مرات`);
const durationText = (m) => (m < 11 ? `${m} دقايق` : durText(m));
const track = (event, extra = {}) => { try { (window.dataLayer = window.dataLayer || []).push({ event, ...extra }); } catch (e) { /* تجاهل */ } };

// ------------------------------------------------------------------ المنطق (من غير واجهة — بيتختبر لوحده)
const dayNum = (ymd) => Math.round(Date.UTC(...ymd.split('-').map((x, i) => Number(x) - (i === 1 ? 1 : 0))) / 864e5);
const ymdOf = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
/** ترتيب اليوم في الأسبوع: السبت 0 … الجمعة 6 */
const weekPos = (ymd) => (new Date(dayNum(ymd) * 864e5).getUTCDay() + 1) % 7;
export const weekStartOf = (ymd) => ymdOf(dayNum(ymd) - weekPos(ymd));
const logOn = (g, ymd) => (g.log || []).find((l) => l.day === ymd);
export function weekDone(g, today) {
    const from = weekStartOf(today);
    return (g.log || []).filter((l) => l.kind === 'done' && l.day >= from && l.day <= today);
}
export function isStuck(g, today) {
    return g.status === 'active' && !!g.since && dayNum(today) - dayNum(g.since) >= 14 && !(g.log || []).some((l) => l.kind === 'done' && dayNum(today) - dayNum(l.day) < 14);
}
/** الحاجة اللي تظهر النهارده: {goal, state: 'todo'|'done'|'stuck'} أو null. المواعيد الثابتة الأول، وبعدها الأكتر تأخيرًا */
export function pickToday(goals, today) {
    const active = goals.filter((g) => g.status === 'active');
    const dow = new Date(dayNum(today) * 864e5).getUTCDay();
    const fixed = active.filter((g) => g.mode === 'fixed' && (g.days || []).includes(dow) && !logOn(g, today))
        .sort((a, b) => String(a.at_time).localeCompare(String(b.at_time)))[0];
    if (fixed) return { goal: fixed, state: isStuck(fixed, today) ? 'stuck' : 'todo' };
    const done = active.find((g) => (logOn(g, today) || {}).kind === 'done');
    if (done) return { goal: done, state: 'done' };
    if (active.some((g) => logOn(g, today))) return null;   // «مش النهارده»: نسيب المدرس في حاله لبكرة
    const pos = weekPos(today) + 1;
    const flex = active.filter((g) => g.mode === 'flex')
        .map((g) => ({ g, late: Math.ceil((g.per_week * pos) / 7) - weekDone(g, today).length }))   // موزّعة على الأسبوع مش ورا بعض
        .filter((x) => x.late > 0).sort((a, b) => b.late - a.late)[0];
    return flex ? { goal: flex.g, state: isStuck(flex.g, today) ? 'stuck' : 'todo' } : null;
}
/** الوقت الفاضي من حصص النهارده: {busy} أو جملة قصيرة ('' لو مفيش حاجة مفيدة تتقال) */
export function gapText(slots, nowMin, minutes) {
    const list = (slots || []).filter((s) => s.state !== 'completed' && s.state !== 'cancelled')
        .map((s) => { const [h, m] = String(s.start || '').split(':').map(Number); return { ...s, at: h * 60 + (m || 0) }; }).filter((s) => Number.isFinite(s.at));
    if (list.some((s) => s.state === 'in_progress' || (nowMin >= s.at && nowMin < s.at + s.dur))) return { busy: true, text: '' };
    const next = list.filter((s) => s.at > nowMin).sort((a, b) => a.at - b.at)[0];
    if (!next) return { busy: false, text: (slots || []).length ? 'مفيش حصص تانية النهارده' : '' };
    const free = Math.floor((next.at - nowMin) / 5) * 5;
    if (free < minutes) return { busy: false, text: `بعد حصة الساعة ${formatClock12(next.at)}` };
    const freeText = free < 60 ? durationText(free) : free < 120 ? 'أكتر من ساعة' : free < 180 ? 'أكتر من ساعتين' : '';
    return { busy: false, text: freeText ? `عندك ${freeText} قبل الحصة الجاية` : '' };
}

// ------------------------------------------------------------------ البيانات
function readCache() { try { return JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); } catch (e) { return null; } }
function store(d) { if (d && Array.isArray(d.goals)) { try { localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), data: d })); } catch (e) { /* تجاهل */ } } return d; }
function setLog(g, day, kind) {
    g.log = (g.log || []).filter((l) => l.day !== day);
    if (kind !== 'clear') g.log.push({ day, kind, minutes: kind === 'done' ? g.minutes : 0 });
}
/** اللي لسه مستني النت يتحسب في العرض */
function withQueue(d) {
    if (!d) return d;
    Outbox.list().filter((x) => x.endpoint === CONFIG.API_ENDPOINTS.GROWTH && x.body).forEach(({ body }) => {
        const g = d.goals.find((x) => x.id === body.id);
        if (g) setLog(g, body.day, body.kind);
    });
    return d;
}
const cached = () => { const c = readCache(); return c && c.data ? withQueue(c.data) : null; };
const call = async (body) => withQueue(store(await api.growthCall(body)));

async function mark(goal, day, kind) {
    const r = await api.growthMark(goal.id, day, kind, goal.title);
    if (!r.queued) return withQueue(store(r));
    const d = cached() || { goals: [goal] };
    return d;
}

/** «وقت لنفسك» الشغال دلوقتي لصورة الجدول (js/schedule-image.js) ← [{ emoji, title, when }]. النت واقع أو بطيء: آخر نسخة محفوظة */
export async function growthPlan(timeout = 6000) {
    let d = null;
    try { d = await Promise.race([call({ action: 'growth_get' }), new Promise((r) => setTimeout(r, timeout))]); } catch (e) { /* آخر نسخة محفوظة */ }
    d = d || cached();
    return ((d && d.goals) || []).filter((g) => g.status === 'active').map((g) => ({ emoji: catOf(g).ic, title: g.title, when: whenText(g) }));
}

// ------------------------------------------------------------------ الكارت
let card = null;   // { root, slots }
let refreshing = null;

export async function mountGrowthCard(root, slots) {
    if (!root) return;
    card = { root, slots };
    const c = readCache();
    if (c) paintCard(cached());
    if (c && c.data && !c.data.goals.length && Date.now() - c.at < EMPTY_TTL) return;
    refreshing = refreshing || call({ action: 'growth_get' }).finally(() => { refreshing = null; });
    try { paintCard(await refreshing); } catch (e) { /* من غير نت أو عطل: آخر نسخة أو مفيش كارت */ }
}

function dots(g, today) {
    const n = Math.min(weekDone(g, today).length, g.per_week);
    return `<span class="gr-week"><span class="gr-dots" aria-hidden="true">${Array.from({ length: g.per_week }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>${n} من ${g.per_week} الأسبوع ده</span>`;
}

function paintCard(data) {
    if (!card || !card.root.isConnected) return;
    const { root, slots } = card;
    const now = appParts();
    const pick = data && pickToday(data.goals, now.ymd);
    const gap = pick ? gapText(slots, now.minutes, pick.goal.minutes) : null;
    if (!pick || (gap.busy && pick.state !== 'done')) { root.innerHTML = ''; return; }
    const g = pick.goal;
    const head = `<div class="gr-head"><h3>${icon('sparkles', { size: 17 })} وقت لنفسك</h3><button type="button" class="gr-link" data-gr="all">كل حاجاتك</button></div>`;
    let body;
    if (pick.state === 'done') {
        body = `<div class="gr-row"><span class="gr-ic is-done" aria-hidden="true">${icon('check', { size: 20 })}</span><div class="gr-txt"><b>${esc(g.title)}</b><span>خلّصتها النهارده 👏</span>${dots(g, now.ymd)}</div>
            <button type="button" class="gr-link" data-gr="clear">تراجع</button></div>`;
    } else if (pick.state === 'stuck') {
        const lighter = g.mode === 'flex' && g.per_week > 1;
        body = `<div class="gr-row"><span class="gr-ic" aria-hidden="true">${catOf(g).ic}</span><div class="gr-txt"><b>${esc(g.title)}</b><span>الأيام كانت زحمة؟ ${lighter ? 'تحب نخلّيها مرة واحدة في الأسبوع؟' : 'تقدر توقّفها وترجعلها وقت ما تحب.'}</span></div></div>
            <div class="gr-acts">${lighter ? '<button type="button" class="btn btn-sm" data-gr="lighter">مرة في الأسبوع</button>' : ''}<button type="button" class="btn btn-sm btn-ghost" data-gr="pause">وقّفها دلوقتي</button><button type="button" class="btn btn-sm btn-ghost" data-gr="keep">سيبها زي ما هي</button></div>`;
    } else {
        const meta = [durationText(g.minutes), g.mode === 'fixed' ? `الساعة ${formatClock12(minutesOf(g.at_time))}` : gap.text].filter(Boolean).join(' · ');
        body = `<div class="gr-row"><span class="gr-ic" aria-hidden="true">${catOf(g).ic}</span><div class="gr-txt"><b>${esc(g.title)}</b><span>${esc(meta)}</span>${dots(g, now.ymd)}</div></div>
            <div class="gr-acts"><button type="button" class="btn btn-sm" data-gr="done">${icon('check', { size: 15 })} خلّصتها</button><button type="button" class="btn btn-sm btn-ghost" data-gr="skip">مش النهارده</button>${linkHtml(g)}</div>`;
    }
    root.innerHTML = `<section class="card gr-card" aria-label="وقت لنفسك">${head}${body}</section>`;
    root.querySelectorAll('[data-gr]').forEach((b) => b.addEventListener('click', () => onCardAction(b, g, now.ymd)));
}
const minutesOf = (hhmm) => { const [h, m] = String(hhmm || '0:0').split(':').map(Number); return h * 60 + (m || 0); };
const safeLink = (u) => (/^https?:\/\//i.test(u || '') ? u : '');
function linkHtml(g) {
    const url = safeLink(g.link) || (g.category === 'quran' ? 'mushaf.html' : '');
    if (!url) return '';
    const ext = url !== 'mushaf.html';
    return `<a class="gr-link" href="${esc(url)}"${ext ? ' target="_blank" rel="noopener noreferrer"' : ''}>${ext ? 'افتح اللينك' : 'افتح المصحف'}</a>`;
}

async function onCardAction(btn, g, day) {
    const act = btn.dataset.gr;
    if (act === 'all') { openGrowthSheet(); return; }
    const all = [...card.root.querySelectorAll('button')];
    all.forEach((b) => { b.disabled = true; });
    try {
        let d;
        if (act === 'done' || act === 'skip' || act === 'clear') d = await mark(g, day, act);
        else if (act === 'pause') d = await call({ action: 'growth_status', id: g.id, status: 'paused' });
        else d = await call({ ...payloadOf(g), per_week: act === 'lighter' ? 1 : g.per_week });
        track('growth_action', { action: act, category: g.category });
        paintCard(d);
        if (act === 'skip') ErrorHandler.showSuccess('تمام، نفتكرها يوم تاني');
        if (act === 'pause') ErrorHandler.showSuccess('اتوقفت. ترجّعها من «كل حاجاتك» وقت ما تحب');
    } catch (e) {
        all.forEach((b) => { b.disabled = false; });
        ErrorHandler.showError(ErrorHandler.getErrorMessage(e));
    }
}
const payloadOf = (g) => ({ action: 'growth_save', id: g.id, title: g.title, category: g.category, minutes: g.minutes, per_week: g.per_week, mode: g.mode, days: g.days || [], at_time: g.at_time, link: g.link || '' });

// ------------------------------------------------------------------ نافذة «وقت لنفسك» (القايمة + الإضافة)
export function openGrowthSheet() {
    if (document.querySelector('.gr-modal')) return;
    const opener = document.activeElement;
    const modal = document.createElement('div');
    modal.className = 'modal active bill-modal gr-modal';
    modal.innerHTML = `<div class="modal-content" role="dialog" aria-modal="true" aria-labelledby="gr-title" tabindex="-1">
        <button type="button" class="bm-close" aria-label="إغلاق">${icon('x', { size: 18 })}</button>
        <h2 class="bm-title" id="gr-title"></h2><div class="gr-body"></div></div>`;
    document.body.appendChild(modal);
    const box = modal.querySelector('.modal-content');
    const title = modal.querySelector('#gr-title');
    const body = modal.querySelector('.gr-body');
    let data = cached();
    let dirty = null;   // فورم مفتوح فيه كلام: نسأل قبل القفل

    const close = async () => {
        if (dirty && dirty() && !(await tmConfirm('تقفل من غير ما تحفظ؟', { ok: 'اقفل', cancel: 'كمّل' }))) return;
        document.removeEventListener('keydown', onKey);
        modal.remove();
        if (opener && opener.isConnected && opener.focus) opener.focus({ preventScroll: true });
    };
    const onKey = (e) => {
        if (document.querySelector('.tm-choice')) return;
        if (e.key === 'Escape') { close(); return; }
        if (e.key !== 'Tab') return;
        const f = [...box.querySelectorAll('button, a[href], input:not([type=hidden]), select')].filter((x) => !x.disabled && x.offsetParent !== null);
        if (!f.length) return;
        const edge = e.shiftKey ? f[0] : f[f.length - 1];
        if (document.activeElement === edge || !box.contains(document.activeElement)) { e.preventDefault(); (e.shiftKey ? f[f.length - 1] : f[0]).focus(); }
    };
    document.addEventListener('keydown', onKey);
    modal.querySelector('.bm-close').addEventListener('click', close);
    modal.addEventListener('mousedown', (e) => { if (e.target === modal) close(); });
    const update = (d) => { data = d; paintCard(d); };

    // ---------------------------------------------------------------- القايمة
    function list() {
        dirty = null;
        const today = appParts().ymd;
        const goals = data.goals;
        const active = goals.filter((g) => g.status === 'active');
        const paused = goals.filter((g) => g.status === 'paused');
        const mins = goals.reduce((s, g) => s + weekDone(g, today).reduce((a, l) => a + (Number(l.minutes) || 0), 0), 0);
        const lessons = data.week_start === weekStartOf(today) ? Number(data.week_lessons) || 0 : 0;
        const item = (g) => `<li class="gr-item"><span class="gr-ic" aria-hidden="true">${catOf(g).ic}</span>
            <div class="gr-txt"><b>${esc(g.title)}</b><span>${esc(whenText(g))}</span>${g.status === 'active' ? dots(g, today) : ''}</div>
            <div class="gr-item-acts">${g.status === 'active'
        ? `<button type="button" class="gr-link" data-do="edit" data-id="${esc(g.id)}">تعديل</button><button type="button" class="gr-link" data-do="paused" data-id="${esc(g.id)}">وقّفها</button>`
        : `<button type="button" class="gr-link" data-do="active" data-id="${esc(g.id)}">رجّعها</button>`}
                <button type="button" class="gr-link is-danger" data-do="archived" data-id="${esc(g.id)}">شيلها</button></div></li>`;
        title.textContent = 'وقت لنفسك';
        if (!goals.length) {
            body.innerHTML = `<p class="gr-intro">اختار حاجة تحب تطوّرها، وهتظهرلك على الرئيسية من وقت للتاني لما يبقى عندك وقت فاضي. حاجة واحدة بس في اليوم، وانت وراحتك.</p>
                <div class="gr-cats">${Object.entries(CATS).map(([k, c]) => `<button type="button" data-cat="${k}"><span aria-hidden="true">${c.ic}</span>${c.label}</button>`).join('')}</div>
                <p class="gr-note">${icon('lock', { size: 14 })} الجزء ده ليك لوحدك. مابيظهرش للطلاب ولا لأي حد.</p>`;
        } else {
            body.innerHTML = `<div class="gr-sum" role="group" aria-label="الأسبوع ده"><div><b>${lessons}</b><span>حصص سجّلتها الأسبوع ده</span></div><div><b>${mins}</b><span>دقيقة لنفسك الأسبوع ده</span></div></div>
                ${active.length ? `<ul class="gr-list">${active.map(item).join('')}</ul>` : ''}
                ${paused.length ? `<h3 class="gr-sub">واقفة دلوقتي</h3><ul class="gr-list is-paused">${paused.map(item).join('')}</ul>` : ''}
                ${active.length < MAX_ACTIVE ? `<button type="button" class="btn gr-wide" data-add>${icon('plus', { size: 16 })} ضيف حاجة</button>` : '<p class="gr-note">3 حاجات كفاية عشان تركّز. وقّف واحدة لو عايز تضيف غيرها.</p>'}`;
        }
        body.querySelectorAll('[data-cat]').forEach((b) => b.addEventListener('click', () => formView(null, b.dataset.cat)));
        const add = body.querySelector('[data-add]');
        if (add) add.addEventListener('click', () => formView(null, 'other'));
        body.querySelectorAll('[data-do]').forEach((b) => b.addEventListener('click', () => itemAction(b)));
        box.scrollTop = 0; box.focus({ preventScroll: true });
    }
    async function itemAction(b) {
        const g = data.goals.find((x) => x.id === b.dataset.id);
        const act = b.dataset.do;
        if (!g) return;
        if (act === 'edit') { formView(g); return; }
        if (act === 'archived' && !(await tmConfirm(`تشيل "${g.title}" من القايمة؟`, { ok: 'شيلها' }))) return;
        b.disabled = true;
        try {
            update(await call({ action: 'growth_status', id: g.id, status: act }));
            track('growth_status', { status: act });
            list();
        } catch (e) { b.disabled = false; ErrorHandler.showError(ErrorHandler.getErrorMessage(e)); }
    }

    // ---------------------------------------------------------------- إضافة / تعديل
    function formView(g, cat = 'other') {
        const id = g ? g.id : uuidv4();   // ثابت طول ما الفورم مفتوح: الحفظ مرتين مايكررش
        const v = g || { title: '', category: cat, minutes: 15, per_week: 3, mode: 'flex', days: [], at_time: '18:00', link: '' };
        const mins = [...new Set([10, 15, 20, 30, 45, 60, Number(v.minutes)])].sort((a, b) => a - b);
        title.textContent = g ? 'تعديل' : 'تحب تطوّر إيه؟';
        body.innerHTML = `<form class="gr-form" novalidate>
            <div class="gr-chips" role="group" aria-label="النوع">${Object.entries(CATS).map(([k, c]) => `<button type="button" data-c="${k}"><span aria-hidden="true">${c.ic}</span> ${c.label}</button>`).join('')}</div>
            <div class="form-group"><label for="gr-name">اكتبها باختصار *</label><input type="text" id="gr-name" maxlength="80" autocomplete="off"></div>
            <div class="form-group"><label>تظهرلك إمتى؟</label><div class="gr-seg" role="group">
                <button type="button" data-mode="flex">من وقت للتاني<small>في وقتك الفاضي</small></button><button type="button" data-mode="fixed">ميعاد ثابت<small>أيام وساعة محددة</small></button></div></div>
            <div class="gr-two">
                <div class="form-group" data-flex><label for="gr-per">كام مرة في الأسبوع؟</label><select id="gr-per">${[1, 2, 3, 4, 5, 6, 7].map((n) => `<option value="${n}">${timesText(n)}</option>`).join('')}</select></div>
                <div class="form-group"><label for="gr-min">كل مرة قد إيه؟</label><select id="gr-min">${mins.map((n) => `<option value="${n}">${durationText(n)}</option>`).join('')}</select></div>
            </div>
            <div data-fixed><div class="form-group"><label>الأيام *</label><div id="gr-days"></div></div><div class="form-group"><label>الساعة *</label><input type="time" id="gr-time"></div></div>
            <div class="form-group"><label for="gr-link">لينك <small>(اختياري: كورس أو فيديو أو كتاب)</small></label><input type="url" id="gr-link" inputmode="url" dir="ltr" maxlength="500" placeholder="https://" autocomplete="off"></div>
            <p class="gr-err" role="alert" hidden></p>
            <div class="bm-buttons"><button type="submit" class="btn">حفظ</button><button type="button" class="btn btn-ghost" data-back>رجوع</button></div></form>`;
        const f = body.querySelector('form');
        const $ = (s) => f.querySelector(s);
        const state = { category: v.category, mode: v.mode };
        $('#gr-name').value = v.title; $('#gr-per').value = String(v.per_week); $('#gr-min').value = String(v.minutes); $('#gr-link').value = v.link || ''; $('#gr-time').value = v.at_time || '18:00';
        mountTimePicker($('#gr-time'));
        const days = mountDayChips($('#gr-days'), { multi: true });
        days.set(v.days);
        const paint = () => {
            f.querySelectorAll('[data-c]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.c === state.category)));
            f.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === state.mode)));
            $('[data-flex]').hidden = state.mode !== 'flex'; $('[data-fixed]').hidden = state.mode !== 'fixed';
            $('#gr-name').placeholder = CATS[state.category].ex;
        };
        paint();
        f.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', () => { state.category = b.dataset.c; paint(); }));
        f.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { state.mode = b.dataset.mode; paint(); }));
        dirty = () => $('#gr-name').value.trim() !== v.title;
        $('[data-back]').addEventListener('click', list);
        const err = (msg, el) => { const p = $('.gr-err'); p.textContent = msg; p.hidden = !msg; if (el) el.focus(); };
        f.addEventListener('submit', async (e) => {
            e.preventDefault();
            const name = $('#gr-name').value.trim();
            let link = $('#gr-link').value.trim();
            if (link && !/^[a-z][a-z0-9+.-]*:/i.test(link)) link = `https://${link}`;
            if (!name) { err('اكتب الحاجة اللي تحب تطوّرها.', $('#gr-name')); return; }
            if (state.mode === 'fixed' && !days.get().length) { err('اختار يوم واحد على الأقل.'); return; }
            if (link && !/^https?:\/\/[^\s]+$/i.test(link)) { err('اللينك مش مظبوط. انسخه تاني من المتصفح.', $('#gr-link')); return; }
            const btn = $('[type=submit]');
            if (btn.disabled) return;
            err(''); btn.disabled = true; btn.textContent = 'جاري الحفظ...';
            try {
                update(await call({ action: 'growth_save', id, title: name, category: state.category, minutes: Number($('#gr-min').value), per_week: Number($('#gr-per').value), mode: state.mode, days: days.get(), at_time: $('#gr-time').value, link }));
                track(g ? 'growth_updated' : 'growth_added', { category: state.category, mode: state.mode });
                ErrorHandler.showSuccess(g ? 'اتحفظ' : 'اتضافت. هتظهرلك على الرئيسية في وقتها');
                if (modal.isConnected) list();
            } catch (ex) {
                btn.disabled = false; btn.textContent = 'حفظ';
                err(ErrorHandler.getErrorMessage(ex));
            }
        });
        box.scrollTop = 0;
        if (window.matchMedia('(min-width: 901px)').matches) $('#gr-name').focus(); else box.focus({ preventScroll: true });
    }

    async function load() {
        if (data) list();
        else { title.textContent = 'وقت لنفسك'; body.innerHTML = '<p class="gr-intro">جاري التحميل...</p>'; box.focus({ preventScroll: true }); }
        try {
            const fresh = await call({ action: 'growth_get' });
            if (!modal.isConnected) return;
            update(fresh);
            if (!body.querySelector('form')) list();   // بيكتب في الفورم: مانقطعهوش
        } catch (e) {
            if (data || !modal.isConnected) return;
            body.innerHTML = `<p class="gr-intro">${esc(ErrorHandler.getErrorMessage(e))}</p><button type="button" class="btn gr-wide">حاول تاني</button>`;
            body.querySelector('button').addEventListener('click', load);
        }
    }
    load();
    track('growth_opened');
}
function whenText(g) {
    if (g.mode !== 'fixed') return `${g.per_week === 7 ? 'كل يوم' : `${timesText(g.per_week)} في الأسبوع`} · ${durationText(g.minutes)}`;
    const order = (d) => (d + 1) % 7;
    const days = (g.days || []).slice().sort((a, b) => order(a) - order(b)).map((d) => DAY_NAMES[d]).join('، ');
    return `${g.days.length === 7 ? 'كل يوم' : days} ${formatClock12(minutesOf(g.at_time))} · ${durationText(g.minutes)}`;
}
