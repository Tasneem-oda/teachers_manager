/**
 * student-portal.js — v53: صفحة الطالب (teachers-manager.online/s/<الرابط>/)
 * ------------------------------------------------------------------
 *  - من غير حساب ولا باسورد: الرابط اللي المدرس بعته هو التعريف
 *  - بتعرض: الحصة الجاية + زرار «ادخل الحصة»، مواعيد الأسبوع، الواجب، رسايل المدرس (اتجاه واحد: الطالب بيقرا بس)
 *  - التذكير قبل الحصة: إشعار على الموبايل من غير تثبيت أي حاجة (أندرويد/كمبيوتر).
 *    الآيفون بس (قيود أبل) محتاج «إضافة للشاشة الرئيسية» الأول، والصفحة بتشرح الخطوات.
 *  - جهاز ولي أمر واحد ممكن يتابع أكتر من طالب (أخوات): كل رابط بيتحفظ على الجهاز
 */
import { CONFIG } from './config.js?v=77';
import { normalizeLink } from './meet-link.js?v=77';

const API = `${CONFIG.N8N_WEBHOOK_BASE}/student-public`;
const LINKS_KEY = 'tm_sd_links';
const DEV_KEY = 'tm_sd_id';
const DATA_KEY = (t) => `tm_sd_data_${t}`;
const SITE = location.origin;
const app = document.getElementById('app');

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const readJSON = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } };
const writeJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* تجاهل */ } };
const AR = '٠١٢٣٤٥٦٧٨٩';
const ar = (n) => String(n).replace(/\d/g, (d) => AR[d]);
const pad = (n) => String(n).padStart(2, '0');
const DAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

// ------------------------------------------------------------------ الرابط
function tokenFromUrl() {
    const m = location.pathname.match(/\/s\/([0-9a-f]{32})\/?/i);
    if (m) return m[1].toLowerCase();
    const q = new URLSearchParams(location.search).get('t');
    return q && /^[0-9a-f]{32}$/i.test(q) ? q.toLowerCase() : null;
}
// v53.2: الموقع على GitHub Pages (مفيش توجيه مسارات): الرابط بقى /s/?t=<الرابط> — والشكل القديم /s/<الرابط>/ بيتحوّل من 404.html
const pageUrl = (t) => `${SITE}/s/?t=${t}`;
function savedLinks() { return readJSON(LINKS_KEY, []).filter((x) => x && /^[0-9a-f]{32}$/.test(x.t)); }
function rememberLink(t, d) {
    const list = savedLinks().filter((x) => x.t !== t);
    list.unshift({ t, name: d.student || '', teacher: d.teacher || '', at: Date.now() });
    writeJSON(LINKS_KEY, list.slice(0, 8));
}
function forgetLink(t) { writeJSON(LINKS_KEY, savedLinks().filter((x) => x.t !== t)); try { localStorage.removeItem(DATA_KEY(t)); } catch (e) { /* تجاهل */ } }

function deviceId() {
    let id = null;
    try { id = localStorage.getItem(DEV_KEY); } catch (e) { id = null; }
    if (id && /^sd_[A-Za-z0-9_-]{16,64}$/.test(id)) return id;
    const b = new Uint8Array(18);
    (window.crypto || {}).getRandomValues ? crypto.getRandomValues(b) : b.forEach((_, i) => { b[i] = Math.floor(Math.random() * 256); });
    id = 'sd_' + btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    try { localStorage.setItem(DEV_KEY, id); } catch (e) { /* تجاهل */ }
    return id;
}

// ------------------------------------------------------------------ السيرفر
async function call(body, ms = 15000) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), ms);
    try {
        const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal, cache: 'no-store' });
        let j = null;
        try { j = await r.json(); } catch (e) { j = null; }
        if (!r.ok || !j || j.success === false) {
            const code = (j && j.error && j.error.code) || (r.status === 404 ? 'LINK_INVALID' : 'NET');
            throw Object.assign(new Error(code), { code });
        }
        return j;
    } finally { clearTimeout(t); }
}

// ------------------------------------------------------------------ الوقت
let clock = { server: 0, at: 0 };
const nowMs = () => (clock.server ? clock.server + (Date.now() - clock.at) : Date.now());
const atMs = (date, time) => Date.parse(`${date}T${time}:00`);
function fmtTime(hhmm) {
    const [h, m] = String(hhmm || '').split(':').map((x) => parseInt(x, 10));
    if (!Number.isFinite(h)) return '';
    return `${ar((h % 12) || 12)}:${ar(pad(m || 0))} ${h >= 12 ? 'م' : 'ص'}`;
}
function dayLabel(date) {
    const today = new Date(nowMs()); today.setHours(0, 0, 0, 0);
    const d = new Date(`${date}T00:00:00`);
    const diff = Math.round((d - today) / 864e5);
    if (diff === 0) return 'النهارده';
    if (diff === 1) return 'بكرة';
    return `${DAYS[d.getDay()]} ${ar(d.getDate())} ${MONTHS[d.getMonth()]}`;
}
function shortDate(date) {
    if (!date) return '';
    const d = new Date(`${String(date).slice(0, 10)}T00:00:00`);
    return `${DAYS[d.getDay()]} ${ar(d.getDate())} ${MONTHS[d.getMonth()]}`;
}
function relTime(iso) {
    const t = Date.parse(iso);
    if (!Number.isFinite(t)) return '';
    const mins = Math.max(0, Math.round((Date.now() - t) / 60000));
    if (mins < 2) return 'دلوقتي';
    if (mins < 60) return `من ${ar(mins)} دقيقة`;
    const h = Math.round(mins / 60);
    if (h < 24) return h === 1 ? 'من ساعة' : h === 2 ? 'من ساعتين' : `من ${ar(h)} ساعات`;
    const d = new Date(t);
    return `${ar(d.getDate())} ${MONTHS[d.getMonth()]}`;
}
function untilText(ms) {
    const m = Math.round(ms / 60000);
    if (m <= 0) return 'بدأت';
    if (m < 60) return `بعد ${ar(m)} دقيقة`;
    const h = Math.floor(m / 60), r = m % 60;
    const hs = h === 1 ? 'ساعة' : h === 2 ? 'ساعتين' : `${ar(h)} ساعات`;
    return r ? `بعد ${hs} و${ar(r)} دقيقة` : `بعد ${hs}`;
}

// ------------------------------------------------------------------ الجهاز والإشعارات
const ua = navigator.userAgent || '';
const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
const platform = () => (isIOS ? 'ios' : /Android/i.test(ua) ? 'android' : /Windows|Macintosh|Linux/.test(ua) ? 'desktop' : 'other');
const pushSupported = () => 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;
// الجهاز ده عليه حساب مدرس: مانغيّرش تعريفه في الإشعارات (عشان إشعارات المدرس نفسه ماتقفش)
function teacherDevice() {
    try { return Object.keys(localStorage).some((k) => /^sb-[a-z0-9]+-auth-token$/.test(k) && localStorage.getItem(k)); } catch (e) { return false; }
}

let osReady = null;
function oneSignal() {
    if (osReady) return osReady;
    osReady = new Promise((resolve, reject) => {
        const appId = CONFIG.PUSH_NOTIFICATIONS && CONFIG.PUSH_NOTIFICATIONS.ONESIGNAL_APP_ID;
        if (!appId || !pushSupported()) { reject(new Error('unsupported')); return; }
        const timer = setTimeout(() => reject(new Error('timeout')), 20000);
        window.OneSignalDeferred = window.OneSignalDeferred || [];
        window.OneSignalDeferred.push(async (OS) => {
            try {
                try {
                    await Promise.race([
                        navigator.serviceWorker.register('/sw.js', { scope: '/' }).then(() => navigator.serviceWorker.ready),
                        new Promise((r) => setTimeout(r, 6000))
                    ]);
                } catch (e) { /* OneSignal هيسجّله */ }
                await OS.init({ appId, serviceWorkerPath: 'sw.js', serviceWorkerParam: { scope: '/' }, notifyButton: { enable: false }, autoResubscribe: true });
                if (!teacherDevice()) await OS.login(deviceId());
                clearTimeout(timer);
                resolve(OS);
            } catch (e) { clearTimeout(timer); reject(e); }
        });
        if (!document.getElementById('onesignal-sdk')) {
            const s = document.createElement('script');
            s.id = 'onesignal-sdk';
            s.src = 'https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js';
            s.defer = true;
            s.onerror = () => { clearTimeout(timer); reject(new Error('sdk')); };
            document.head.appendChild(s);
        }
    });
    osReady.catch(() => { osReady = null; });
    return osReady;
}

async function waitOptedIn(OS, ms = 8000) {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
        try { const ps = OS.User.PushSubscription; if (ps && ps.optedIn && ps.id) return true; } catch (e) { /* تجاهل */ }
        await new Promise((r) => setTimeout(r, 400));
    }
    return false;
}

async function reportDevice(token, on) {
    try { await call({ action: 'device', token, device_id: deviceId(), push_on: !!on, platform: platform() }); return true; } catch (e) { return false; }
}

/** حالة التذكير على الجهاز ده */
function pushState() {
    if (teacherDevice()) return 'teacher';
    if (!pushSupported()) return isIOS && !isStandalone() ? 'ios-install' : 'unsupported';
    if (Notification.permission === 'denied') return 'denied';
    if (Notification.permission === 'granted' && readJSON(`tm_sd_push_${TOKEN}`, false)) return 'on';
    return 'off';
}

async function enablePush(btn) {
    if (btn) { btn.disabled = true; btn.innerHTML = '<span class="sp-spin sm"></span> لحظة…'; }
    try {
        const OS = await oneSignal();
        await OS.Notifications.requestPermission();
        if (Notification.permission !== 'granted') { renderPushCard(); return; }
        try { if (!OS.User.PushSubscription.optedIn) await OS.User.PushSubscription.optIn(); } catch (e) { /* تجاهل */ }
        await waitOptedIn(OS);
        const ok = await reportDevice(TOKEN, true);
        if (ok) { writeJSON(`tm_sd_push_${TOKEN}`, true); toast('✅ تمام! هيوصلك تنبيه قبل الحصة'); }
        else toast('النت ضعيف… جرّب تاني بعد شوية');
    } catch (e) {
        toast('التنبيهات مش شغالة على المتصفح ده. جرّب تفتح الرابط من Chrome.');
    }
    renderPushCard();
}
async function disablePush() {
    await reportDevice(TOKEN, false);
    writeJSON(`tm_sd_push_${TOKEN}`, false);
    toast('وقفنا التنبيهات على الموبايل ده');
    renderPushCard();
}
// لو الإذن موجود من قبل (رجع يفتح الصفحة): نتأكد بهدوء إن الاشتراك شغّال والسيرفر عارف
async function quietRefreshPush() {
    if (pushState() !== 'on') return;
    try {
        const OS = await oneSignal();
        try { if (!OS.User.PushSubscription.optedIn) await OS.User.PushSubscription.optIn(); } catch (e) { /* تجاهل */ }
        await reportDevice(TOKEN, true);
    } catch (e) { /* تجاهل */ }
}

// ------------------------------------------------------------------ v53.3: تثبيت «حصصي» على الموبايل
let installEvt = null;
let installedNow = false;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; renderInstallCard(); });
window.addEventListener('appinstalled', () => { installEvt = null; installedNow = true; toast('✅ اتثبّتت «حصصي» — هتلاقيها على الشاشة الرئيسية'); renderInstallCard(); });
// الـ Service Worker (نفس بتاع البرنامج) لازم للتثبيت وللفتح من غير نت
try { if ('serviceWorker' in navigator) window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {}); }, { once: true }); } catch (e) { /* تجاهل */ }
const isAndroid = /Android/i.test(ua);
function installState() {
    if (isStandalone() || installedNow) return 'installed';
    if (isIOS) return 'ios';             // خطوات الآيفون ظاهرة في كارت التذكير (هي نفسها التثبيت)
    if (installEvt) return 'prompt';
    if (isAndroid) return 'android-manual';
    return 'none';
}
function installCardHtml() {
    const st = installState();
    if (st === 'prompt') {
        return `<section class="sp-card sp-install"><div class="sp-push-row"><span class="sp-push-ic">📲</span><div><b>ثبّت «حصصي» على الموبايل</b><p>تفتح صفحتك بضغطة من الشاشة الرئيسية زي أي تطبيق — من غير متجر ومن غير مساحة تقريبًا.</p></div></div>
            <button type="button" class="sp-btn soft" data-install>📲 ثبّت التطبيق</button></section>`;
    }
    if (st === 'android-manual' && !readJSON('tm_sd_install_hide', false)) {
        return `<section class="sp-card sp-install"><div class="sp-push-row"><span class="sp-push-ic">📲</span><div><b>ثبّت «حصصي» على الموبايل</b><p>من قايمة المتصفح <b>⋮</b> فوق، اختار <b>«تثبيت التطبيق»</b> أو <b>«إضافة إلى الشاشة الرئيسية»</b>.</p></div></div>
            <button type="button" class="sp-link" data-install-hide>تمام، فهمت</button></section>`;
    }
    return '';
}
function renderInstallCard() {
    const el = app.querySelector('[data-install-card]');
    if (el) el.innerHTML = installCardHtml();
}
async function doInstall(btn) {
    if (!installEvt) { renderInstallCard(); return; }
    btn.disabled = true;
    try {
        installEvt.prompt();
        const r = await installEvt.userChoice;
        if (r && r.outcome === 'accepted') installedNow = true;
    } catch (e) { /* تجاهل */ }
    installEvt = null;
    renderInstallCard();
}

// ------------------------------------------------------------------ الرسم
let TOKEN = null;
let DATA = null;
let tick = null;

function toast(msg) {
    let t = document.querySelector('.sp-toast');
    if (!t) { t = document.createElement('div'); t.className = 'sp-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._h);
    t._h = setTimeout(() => t.classList.remove('show'), 3500);
}

function nextLesson() {
    const list = (DATA && DATA.upcoming) || [];
    const n = nowMs();
    return list.find((u) => atMs(u.date, u.time) + (u.dur || 45) * 60000 > n) || null;
}

function heroHtml() {
    const u = nextLesson();
    if (!u) return `<section class="sp-card sp-hero empty"><h2>مفيش حصص في الأسبوعين الجايين</h2><p>أول ما المدرس يحط ميعاد هيظهر هنا.</p></section>`;
    const start = atMs(u.date, u.time);
    const n = nowMs();
    const live = n >= start - 10 * 60000 && n < start + (u.dur || 45) * 60000;
    const link = normalizeLink(u.link || '');
    const what = u.kind === 'group' && u.group ? `حصة ${esc(u.group)}` : 'حصتك الجاية';
    return `<section class="sp-card sp-hero ${live ? 'live' : ''}">
        <div class="sp-hero-k">${live ? '🟢 الحصة دلوقتي' : what}</div>
        <div class="sp-hero-when"><b>${dayLabel(u.date)}</b> الساعة <b>${fmtTime(u.time)}</b></div>
        <div class="sp-hero-left" data-until>${n < start ? untilText(start - n) : 'بدأت'}</div>
        ${link ? `<a class="sp-btn ${live ? 'primary' : 'soft'}" href="${esc(link)}" target="_blank" rel="noopener" data-join>🎥 ادخل الحصة</a>` : '<p class="sp-muted">لينك الحصة هيبعته المدرس.</p>'}
    </section>`;
}

function pushCardHtml() {
    const st = pushState();
    if (st === 'on') {
        return `<section class="sp-card sp-push on"><div class="sp-push-row"><span class="sp-push-ic">🔔</span><div><b>التذكير شغّال على الموبايل ده</b><p>هيوصلك تنبيه قبل الحصة${DATA && DATA.teacher ? ` ورسايل ${esc(DATA.teacher)}` : ''}.</p></div></div>
            <button type="button" class="sp-link" data-push-off>إيقاف التنبيهات</button></section>`;
    }
    if (st === 'teacher') {
        return `<section class="sp-card sp-push"><div class="sp-push-row"><span class="sp-push-ic">ℹ️</span><div><b>الجهاز ده عليه حساب مدرس</b><p>التنبيهات بتتفعّل من موبايل الطالب أو ولي الأمر — ابعتله الرابط وهو يفعّلها من عنده.</p></div></div></section>`;
    }
    if (st === 'ios-install') {
        return `<section class="sp-card sp-push"><div class="sp-push-row"><span class="sp-push-ic">🔔</span><div><b>ثبّت «حصصي» على الآيفون عشان يوصلك تنبيه قبل الحصة</b><p>خطوة واحدة بس (مرة واحدة):</p></div></div>
            <ol class="sp-steps"><li>دوس على زرار المشاركة <span class="sp-ios-share" aria-hidden="true">⬆︎</span> تحت في Safari</li><li>اختار <b>«إضافة إلى الشاشة الرئيسية»</b></li><li>افتح <b>«حصصي»</b> من على الشاشة ودوس «فعّل التذكير»</li></ol></section>`;
    }
    if (st === 'denied') {
        return `<section class="sp-card sp-push warn"><div class="sp-push-row"><span class="sp-push-ic">🔕</span><div><b>التنبيهات مقفولة للصفحة دي</b><p>افتح إعدادات الموقع من علامة القفل 🔒 جنب العنوان، وخلّي «الإشعارات» مسموحة، وبعدين ارجع هنا.</p></div></div></section>`;
    }
    if (st === 'unsupported') {
        return `<section class="sp-card sp-push"><div class="sp-push-row"><span class="sp-push-ic">🔔</span><div><b>التنبيهات مش شغالة على المتصفح ده</b><p>افتح الرابط من Chrome (أو Safari على الآيفون) عشان يوصلك تذكير قبل الحصة.</p></div></div></section>`;
    }
    return `<section class="sp-card sp-push cta"><div class="sp-push-row"><span class="sp-push-ic">⏰</span><div><b>خلّي الموبايل يفكّرك قبل الحصة</b><p>تنبيه قبل كل حصة بالمعاد اللي المدرس محدده — من غير ما تنزّل أي تطبيق.</p></div></div>
        <button type="button" class="sp-btn primary" data-push-on>🔔 فعّل التذكير</button></section>`;
}
function renderPushCard() {
    const el = app.querySelector('[data-push-card]');
    if (el) el.innerHTML = pushCardHtml();
}

function upcomingHtml() {
    const u0 = nextLesson();
    const rest = ((DATA && DATA.upcoming) || []).filter((u) => u !== u0 && atMs(u.date, u.time) > nowMs() - 60 * 60000).slice(0, 6);
    if (!rest.length) return '';
    return `<section class="sp-card"><h3>📅 المواعيد الجاية</h3><ul class="sp-list">${rest.map((u) => `<li><span>${dayLabel(u.date)}</span><b>${fmtTime(u.time)}</b>${u.kind === 'group' && u.group ? `<em>${esc(u.group)}</em>` : ''}</li>`).join('')}</ul></section>`;
}

function homeworkHtml() {
    const hw = DATA && DATA.homework;
    const g = (DATA && DATA.group_homework) || [];
    const items = [];
    if (hw && (hw.homework || hw.next)) items.push({ title: 'من آخر حصة', date: hw.date, homework: hw.homework, next: hw.next });
    g.forEach((x) => { if (x.homework || x.next) items.push({ title: `من حصة ${x.group}`, date: x.date, homework: x.homework, next: x.next }); });
    if (!items.length) return '';
    return `<section class="sp-card"><h3>📝 المطلوب منك</h3>${items.map((x) => `<div class="sp-hw">
        <div class="sp-hw-h">${esc(x.title)} <span>${shortDate(x.date)}</span></div>
        ${x.homework ? `<p><b>الواجب:</b> ${esc(x.homework)}</p>` : ''}${x.next ? `<p><b>الحصة الجاية:</b> ${esc(x.next)}</p>` : ''}</div>`).join('')}</section>`;
}

function messagesHtml() {
    const list = (DATA && DATA.messages) || [];
    if (!list.length) return `<section class="sp-card"><h3>💬 رسايل المدرس</h3><p class="sp-muted">لما المدرس يبعتلك رسالة هتظهر هنا${pushState() === 'on' ? ' ويوصلك تنبيه بيها' : ''}.</p></section>`;
    return `<section class="sp-card"><h3>💬 رسايل ${DATA.teacher ? esc(DATA.teacher) : 'المدرس'}</h3><ul class="sp-msgs">${list.map((m) => `<li>
        <p>${esc(m.body).replace(/\n/g, '<br>')}</p><span>${relTime(m.at)}${m.all ? ' · لكل الطلاب' : ''}</span></li>`).join('')}</ul></section>`;
}

function render() {
    const d = DATA;
    const others = savedLinks().filter((x) => x.t !== TOKEN);
    app.innerHTML = `
        <header class="sp-top">
            <div><h1>أهلاً يا ${esc(d.student || 'بطل')} 👋</h1><p>صفحتك مع ${esc(d.teacher || 'المدرس')}</p></div>
            ${others.length ? `<button type="button" class="sp-chip" data-switch>👥 ${ar(others.length + 1)} طلاب</button>` : ''}
        </header>
        ${heroHtml()}
        <div data-push-card>${pushCardHtml()}</div>
        <div data-install-card>${installCardHtml()}</div>
        ${messagesHtml()}
        ${homeworkHtml()}
        ${upcomingHtml()}
        <footer class="sp-foot"><p>🔒 الصفحة دي خاصة بيك — ماتبعتش الرابط لحد غيرك.</p><p class="sp-brand">Teachers Manager</p></footer>`;
    clearInterval(tick);
    tick = setInterval(() => {
        const el = app.querySelector('[data-until]');
        const u = nextLesson();
        if (!el || !u) return;
        const start = atMs(u.date, u.time);
        const n = nowMs();
        // الحصة بدأت أو خلصت: نعيد الرسم (زرار «ادخل الحصة» يبقى أساسي، أو الحصة اللي بعدها تظهر)
        if ((n >= start - 10 * 60000 && !app.querySelector('.sp-hero.live')) || n > start + (u.dur || 45) * 60000) { render(); return; }
        el.textContent = n < start ? untilText(start - n) : 'بدأت';
    }, 30000);
}

function chooserHtml(list, title) {
    return `<header class="sp-top"><div><h1>${title}</h1><p>اختار الطالب</p></div></header>
        <section class="sp-card"><ul class="sp-choose">${list.map((x) => `<li><a href="${esc(pageUrl(x.t))}"><b>${esc(x.name || 'طالب')}</b><span>مع ${esc(x.teacher || 'المدرس')}</span></a></li>`).join('')}</ul></section>`;
}

function errorHtml(code) {
    if (code === 'LINK_INVALID') {
        return `<section class="sp-card sp-hero empty"><h2>الرابط ده مابقاش شغّال</h2><p>ممكن المدرس عمل رابط جديد. اطلب منه يبعتلك الرابط تاني.</p></section>`;
    }
    return `<section class="sp-card sp-hero empty"><h2>📶 مش قادرين نوصل للسيرفر</h2><p>اتأكد من النت وجرّب تاني.</p><button type="button" class="sp-btn soft" data-retry>جرّب تاني</button></section>`;
}

// ------------------------------------------------------------------ التشغيل
app.addEventListener('click', (e) => {
    const t = e.target.closest('button, a');
    if (!t) return;
    if (t.matches('[data-push-on]')) { e.preventDefault(); enablePush(t); }
    else if (t.matches('[data-push-off]')) { e.preventDefault(); disablePush(); }
    else if (t.matches('[data-retry]')) { e.preventDefault(); load(); }
    else if (t.matches('[data-install]')) { e.preventDefault(); doInstall(t); }
    else if (t.matches('[data-install-hide]')) { e.preventDefault(); writeJSON('tm_sd_install_hide', true); renderInstallCard(); }
    else if (t.matches('[data-switch]')) { e.preventDefault(); app.innerHTML = chooserHtml(savedLinks(), 'أهلاً 👋'); }
});

let lastLoad = 0;
async function load() {
    lastLoad = Date.now();
    const cached = readJSON(DATA_KEY(TOKEN), null);
    if (cached && cached.data) { DATA = cached.data; clock = { server: Date.parse(`${DATA.now}:00`) || 0, at: cached.at || Date.now() }; render(); }
    try {
        const j = await call({ action: 'view', token: TOKEN });
        DATA = j.data || {};
        clock = { server: Date.parse(`${DATA.now}:00`) || 0, at: Date.now() };
        writeJSON(DATA_KEY(TOKEN), { at: Date.now(), data: DATA });
        rememberLink(TOKEN, DATA);
        try { document.title = `حصص ${DATA.student || ''}`.trim(); } catch (e) { /* تجاهل */ }
        render();
        quietRefreshPush();
    } catch (e) {
        if (e.code === 'LINK_INVALID') { forgetLink(TOKEN); app.innerHTML = errorHtml('LINK_INVALID'); return; }
        if (!cached) app.innerHTML = errorHtml('NET');
        else toast('📶 النت ضعيف — دي آخر بيانات اتحفظت');
    }
}

(function start() {
    TOKEN = tokenFromUrl();
    if (!TOKEN) {
        // فتح من إشعار رسالة (/s/) أو من غير رابط: آخر طالب اتفتح على الجهاز
        const list = savedLinks();
        if (list.length === 1) { location.replace(pageUrl(list[0].t)); return; }
        if (list.length > 1) { app.innerHTML = chooserHtml(list, 'أهلاً 👋'); return; }
        app.innerHTML = `<section class="sp-card sp-hero empty"><h2>افتح الرابط اللي المدرس بعتهولك</h2><p>كل طالب ليه رابط خاص بيه من المدرس.</p></section>`;
        return;
    }
    // نخلّي العنوان بالشكل الثابت (عشان «الإضافة للشاشة الرئيسية» على الآيفون تحفظ رابط الطالب ده بالظبط)
    if (location.pathname !== '/s/' || new URLSearchParams(location.search).get('t') !== TOKEN) { try { history.replaceState(null, '', pageUrl(TOKEN)); } catch (e) { /* تجاهل */ } }
    load();
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && TOKEN && Date.now() - lastLoad > 60000) load(); });
})();
