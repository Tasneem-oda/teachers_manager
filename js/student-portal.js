/**
 * student-portal.js — صفحة الطالب «حصصي» (teachers-manager.online/s/?t=<الرابط>)
 * ------------------------------------------------------------------
 * v53.4: تصميم بنفس شكل البرنامج + اسم الطالب كامل + الحصص اللي فاتت + تقارير الشهور + الاختبارات
 *        + زرار تنبيهات (جرس) فيه الاشتراك في التنبيهات + زرار تثبيت واحد
 *  - من غير حساب ولا باسورد: الرابط اللي المدرس بعته هو التعريف
 *  - اتجاه واحد (أمان الأطفال): الطالب بيشوف ويقرا بس، مابيبعتش رسايل
 *  - ملاحظات المدرس الخاصة على الحصص مابتظهرش هنا
 */
import { CONFIG } from './config.js?v=129';
import { normalizeLink } from './meet-link.js?v=129';
import { parseExternalTest } from './external-test.js?v=129';
import { subjectRatingLabels } from './lesson-subject.js?v=129';
import { localize, toInstant, deviceTz, tzName, sameClockAsSource, clock12, setSourceTz, sourceName, SRC_TZ } from './tz.js?v=129';

const API = `${CONFIG.N8N_WEBHOOK_BASE}/student-public`;
// v101: إجابات الاختبارات بتتبعت للمدرس (وبنجيب تصحيحه)
const ANSWER_API = `${CONFIG.N8N_WEBHOOK_BASE}/student-test-answer`;
const LINKS_KEY = 'tm_sd_links';
const DEV_KEY = 'tm_sd_id';
const DATA_KEY = (t) => `tm_sd_data_${t}`;
const SEEN_KEY = (t) => `tm_sd_seen_${t}`;
const TESTS_KEY = (t) => `tm_sd_tests_${t}`;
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

// ------------------------------------------------------------------ أيقونات (نفس أسلوب البرنامج: خط رفيع)
const svg = (d, s = 22) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC = {
    bell: (s) => svg('<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>', s),
    home: (s) => svg('<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>', s),
    list: (s) => svg('<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>', s),
    chart: (s) => svg('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>', s),
    quiz: (s) => svg('<path d="M9 11l2 2 4-4"/><rect x="3" y="3" width="18" height="18" rx="3"/>', s),
    download: (s) => svg('<path d="M12 3v12m0 0-4-4m4 4 4-4"/><path d="M5 21h14"/>', s),
    video: (s) => svg('<rect x="2" y="6" width="14" height="12" rx="2"/><path d="m16 10 6-4v12l-6-4"/>', s),
    clock: (s) => svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', s),
    close: (s) => svg('<path d="M18 6 6 18M6 6l12 12"/>', s),
    back: (s) => svg('<path d="m9 18 6-6-6-6"/>', s),
    book: (s) => svg('<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5V21h16"/>', s),
    msg: (s) => svg('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>', s)
};

// ------------------------------------------------------------------ الرابط والجهاز
function tokenFromUrl() {
    const m = location.pathname.match(/\/s\/([0-9a-f]{32})\/?/i);
    if (m) return m[1].toLowerCase();
    const q = new URLSearchParams(location.search).get('t');
    return q && /^[0-9a-f]{32}$/i.test(q) ? q.toLowerCase() : null;
}
// الموقع على GitHub Pages: الرابط /s/?t=<الرابط> (والشكل القديم /s/<الرابط>/ بيتحوّل من 404.html)
const pageUrl = (t, tab) => `${SITE}/s/?t=${t}${tab ? `&tab=${tab}` : ''}`;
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
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(b); else b.forEach((_, i) => { b[i] = Math.floor(Math.random() * 256); });
    id = 'sd_' + btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    try { localStorage.setItem(DEV_KEY, id); } catch (e) { /* تجاهل */ }
    return id;
}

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
// v54.2/v54.3: مواعيد الحصص متسجلة بتوقيت المدرس (DATA.tz، والافتراضي مصر) ← اللحظة الحقيقية (مش حسب ساعة الجهاز)، والعرض بتوقيت الجهاز اللي فاتح الرابط
const atMs = (date, time) => toInstant(date, time || '00:00');
/** ساعة السيرفر بتوقيت المدرس «YYYY-MM-DDTHH:MM» ← اللحظة الحقيقية (مش حسب منطقة الجهاز) */
const serverNow = (s) => { const m = String(s || '').match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/); const v = m ? toInstant(m[1], m[2]) : NaN; return Number.isFinite(v) ? v : 0; };
const TZ = deviceTz();
const tzDiffers = () => !sameClockAsSource(TZ, nowMs());
/** ميعاد بتوقيت الطالب {date, time, srcTime} */
function whenLocal(date, time) {
    if (!date || !time) return { date, time, src: time, shifted: false };
    const L = localize(date, time, TZ);
    return { date: L.ymd, time: L.hhmm, src: time, srcDate: date, shifted: L.shifted };
}
function tzNoteHtml() {
    if (!tzDiffers()) return '';
    const name = tzName(TZ);
    return `<p class="sp-tz">🕒 المواعيد هنا بتوقيتك${name ? ` (${esc(name)})` : ''} — المدرس بيحدد المواعيد بتوقيت ${esc(sourceName())} والصفحة بتحوّلها لوحدها.</p>`;
}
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
    if (diff === -1) return 'امبارح';
    return `${DAYS[d.getDay()]} ${ar(d.getDate())} ${MONTHS[d.getMonth()]}`;
}
function fullDate(date) {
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
    if (h >= 24) { const d = Math.round(h / 24); return d === 1 ? 'بعد يوم' : d === 2 ? 'بعد يومين' : `بعد ${ar(d)} أيام`; }
    const hs = h === 1 ? 'ساعة' : h === 2 ? 'ساعتين' : `${ar(h)} ساعات`;
    return r ? `بعد ${hs} و${ar(r)} دقيقة` : `بعد ${hs}`;
}

// ------------------------------------------------------------------ التقييمات (نفس تسميات البرنامج)
const RATINGS = { excellent: 'ممتاز', very_good: 'جيد جدًا', good: 'جيد', fair: 'مقبول', poor: 'ضعيف' };
const RATING_SCORE = { excellent: 5, very_good: 4, good: 3, fair: 2, poor: 1 };
const ratingLabel = (v) => (v ? RATINGS[v] || String(v) : '');
const isQuran = (s) => { const x = String(s || '').toLowerCase(); return x === 'quran' || x.includes('قرآن') || x.includes('قران') || x === 'tajweed'; };
// v53.8: نفس أسماء التقييم اللي المدرس شايفها في صفحة الحصة (حسب المادة)
const fieldLabels = (s) => subjectRatingLabels(s);
const HW_STATUS = { done: 'اتعمل ✓', partial: 'اتعمل جزء منه', not_done: 'ماتعملش' };
const SUBJECTS = { quran: 'القرآن الكريم', english: 'اللغة الإنجليزية', arabic: 'اللغة العربية', math: 'الرياضيات', science: 'العلوم', programming: 'البرمجة', islamic: 'التربية الإسلامية', tajweed: 'التجويد' };
const subjectLabel = (s) => (s ? SUBJECTS[s] || (/[؀-ۿ]/.test(s) ? s : '') : '');
const HW_LEGACY = ['done', 'partial', 'not_done'];
function normLesson(l) {
    const x = { ...l };
    if (x.revision && HW_LEGACY.includes(x.revision)) { if (!x.homework_status) x.homework_status = x.revision; x.revision = null; }
    return x;
}
function attendanceOf(l) {
    if (l.status === 'completed' || (!l.status && !l.attendance)) return { key: 'present', label: 'حضر', cls: 'ok' };
    if (l.attendance === 'absent_excused') return { key: 'excused', label: 'غياب بعذر', cls: 'warn' };
    if (l.attendance === 'absent_unexcused') return { key: 'unexcused', label: 'غياب', cls: 'bad' };
    if (l.attendance === 'teacher_cancelled') return { key: 'cancelled', label: 'اتأجلت / اتلغت', cls: 'muted' };
    return { key: 'other', label: 'اتلغت', cls: 'muted' };
}

// ------------------------------------------------------------------ الإشعارات (OneSignal) — نفس خدمة البرنامج
const ua = navigator.userAgent || '';
const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = /Android/i.test(ua);
const isStandalone = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
const platform = () => (isIOS ? 'ios' : isAndroid ? 'android' : /Windows|Macintosh|Linux/.test(ua) ? 'desktop' : 'other');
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
                await OS.init({ appId, serviceWorkerPath: 'sw.js', serviceWorkerParam: { scope: '/' }, notifyButton: { enable: false }, autoResubscribe: true,
                    promptOptions: { autoPrompt: false, slidedown: { prompts: [{ type: 'push', autoPrompt: false, text: { actionMessage: 'فعّل تنبيهات «حصصي» عشان يوصلك تنبيه قبل كل حصة', acceptButton: 'فعّل', cancelButton: 'بعدين' } }] } },
                    welcomeNotification: { disable: false, title: 'حصصي', message: 'تمام! هيوصلك تنبيه قبل كل حصة ✓' } });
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
    try { await call({ action: 'device', token, device_id: deviceId(), push_on: !!on, platform: platform(), tz: TZ }); return true; } catch (e) { return false; }
}
function pushState() {
    if (teacherDevice()) return 'teacher';
    if (!pushSupported()) return isIOS && !isStandalone() ? 'ios-install' : 'unsupported';
    if (Notification.permission === 'denied') return 'denied';
    if (Notification.permission === 'granted' && readJSON(`tm_sd_push_${TOKEN}`, false)) return 'on';
    return 'off';
}
// v53.7: بعد ما الإذن يتاخد (من الزرار أو من إعدادات الموقع بعدين) نكمّل الاشتراك
let finishing = false;
async function finishSubscribe(OSin) {
    if (finishing) return;
    finishing = true;
    try {
        const OS = OSin || await oneSignal();
        try { if (!OS.User.PushSubscription.optedIn) await OS.User.PushSubscription.optIn(); } catch (e) { /* تجاهل */ }
        await waitOptedIn(OS);
        const ok = await reportDevice(TOKEN, true);
        if (ok) { writeJSON(`tm_sd_push_${TOKEN}`, true); toast('✅ تمام! هيوصلك تنبيه قبل كل حصة'); if (document.querySelector('.sp-sheet[data-kind="unblock"], .sp-sheet[data-kind="welcome"]')) closeSheet(); }
        else toast('النت ضعيف… جرّب تاني بعد شوية');
    } catch (e) { /* تجاهل */ }
    finishing = false;
    refreshPushUi();
}
async function askPermission() {
    // نطلب من المتصفح مباشرة جوه الضغطة (أضمن)، وOneSignal احتياطي
    try {
        const r = Notification.requestPermission();
        if (r && typeof r.then === 'function') return await r;
    } catch (e) { /* تجاهل */ }
    return Notification.permission;
}
async function enablePush() {
    writeJSON(`tm_sd_push_want_${TOKEN}`, true);
    if (Notification.permission === 'denied') { refreshPushUi(); openSheet('unblock'); return; }
    try {
        // v118: OneSignal بيتحمّل بعد إذن المتصفح بس (قبلها نافذته الإنجليزي بتطلع فوق نافذتنا) — نافذة إذن واحدة
        let perm = Notification.permission === 'granted' ? 'granted' : await askPermission();
        if (perm === 'granted') { await finishSubscribe(await oneSignal().catch(() => null)); return; }
        if (perm === 'denied') { refreshPushUi(); openSheet('unblock'); return; }
        // Chrome الجديد على أندرويد: شريط صغير تحت بيختفي لوحده لو ماتداسش عليه
        toast('دوس «سماح» في الشريط اللي ظهر تحت — ولو اختفى دوس «فعّل» تاني');
    } catch (e) {
        toast('التنبيهات مش شغالة على المتصفح ده. افتح الرابط من Chrome.');
    }
    refreshPushUi();
}
// v53.7: لو ولي الأمر سمح بعدين (من شريط Chrome أو إعدادات الموقع) نكمّل لوحدنا من غير ما يدوس حاجة
function watchPermission() {
    let last = pushSupported() ? Notification.permission : 'unsupported';
    const check = () => {
        if (!TOKEN || teacherDevice() || !pushSupported()) return;
        const now = Notification.permission;
        // كان مقفول واتفتح = عايز التنبيهات أكيد
        if (last === 'denied' && now === 'granted') writeJSON(`tm_sd_push_want_${TOKEN}`, true);
        last = now;
        if (now === 'granted' && !readJSON(`tm_sd_push_${TOKEN}`, false) && readJSON(`tm_sd_push_want_${TOKEN}`, false)) finishSubscribe();
        else refreshPushUi();
    };
    try {
        if (navigator.permissions && navigator.permissions.query) {
            navigator.permissions.query({ name: 'notifications' }).then((st) => { st.onchange = check; }).catch(() => {});
        }
    } catch (e) { /* تجاهل */ }
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(check, 300); });
}
async function disablePush() {
    await reportDevice(TOKEN, false);
    writeJSON(`tm_sd_push_${TOKEN}`, false);
    toast('وقفنا التنبيهات على الموبايل ده');
    refreshPushUi();
}
async function quietRefreshPush() {
    if (pushState() !== 'on') return;
    try {
        const OS = await oneSignal();
        try { if (!OS.User.PushSubscription.optedIn) await OS.User.PushSubscription.optIn(); } catch (e) { /* تجاهل */ }
        await reportDevice(TOKEN, true);
    } catch (e) { /* تجاهل */ }
}

// ------------------------------------------------------------------ التثبيت: زرار واحد
let installEvt = null;
let installedNow = false;
window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); installEvt = e; refreshInstallUi();
    // جاي من «افتح في Chrome وثبّت»: الزرار ينوّر عشان ضغطة واحدة تثبّت
    if (new URLSearchParams(location.search).get('install') === '1') { document.querySelectorAll('.sp-install').forEach((b) => b.classList.add('pulse')); toast('دوس «ثبّت التطبيق» فوق ✨'); }
});
window.addEventListener('appinstalled', () => { installEvt = null; installedNow = true; toast('✅ اتثبّت «حصصي» — هتلاقيه على الشاشة الرئيسية'); refreshInstallUi(); });
try { if ('serviceWorker' in navigator) window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {}); }, { once: true }); } catch (e) { /* تجاهل */ }
const installed = () => isStandalone() || installedNow;
// v53.5: الرابط بيتفتح غالبًا من واتساب (متصفح جوه التطبيق) واللي مابيسمحش بالتثبيت — نفتحه في Chrome نفسه
const inAppBrowser = () => /; wv\)|WhatsApp|FBAN|FBAV|Instagram|Messenger|Telegram|Snapchat|TikTok|Line\//i.test(ua);
function chromeIntentUrl() {
    const url = new URL(location.href);
    url.searchParams.set('install', '1');
    const clean = url.href.replace(/^https?:\/\//, '');
    return `intent://${clean}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url.href)};end`;
}
async function doInstall() {
    // المتصفح لسه مابعتش إذن التثبيت: نستنى ثانيتين (بيوصل بعد تحميل الصفحة بشوية)
    if (!installEvt && !isIOS) {
        const btns = document.querySelectorAll('[data-install]');
        btns.forEach((b) => { b.disabled = true; });
        const t0 = Date.now();
        while (!installEvt && Date.now() - t0 < 2500) await new Promise((r) => setTimeout(r, 150));
        btns.forEach((b) => { b.disabled = false; });
    }
    // أندرويد/كمبيوتر: المتصفح بيثبّت على طول من الضغطة دي
    if (installEvt) {
        const ev = installEvt;
        try {
            ev.prompt();
            const r = await ev.userChoice;
            if (r && r.outcome === 'accepted') installedNow = true;
        } catch (e) { /* تجاهل */ }
        installEvt = null;
        refreshInstallUi();
        return;
    }
    // الآيفون (أبل مابتسمحش بالتثبيت من زرار) أو متصفح مابيدعمش: نشرح الخطوة
    openSheet('install');
}

// ------------------------------------------------------------------ v53.7: تذكير من تقويم الموبايل (من غير إذن المتصفح)
const DAYS_AR = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];
const RR_DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
function weeklySlots() {
    const seen = new Map();
    ((DATA && DATA.upcoming) || []).forEach((u) => {
        if (!u || !u.date || !u.time) return;
        const d = new Date(`${u.date}T00:00:00`);
        if (Number.isNaN(d.getTime())) return;
        const key = `${d.getDay()}|${u.time}|${u.group || ''}`;
        if (seen.has(key)) return;
        const who = u.kind === 'group' && u.group ? `حصة ${u.group}` : `حصة ${DATA.student || ''}`.trim();
        seen.set(key, { date: u.date, time: u.time, dur: u.dur || 45, day: d.getDay(), group: u.group || '', link: normalizeLink(u.link || ''),
            title: `${who}${DATA.teacher ? ` مع ${DATA.teacher}` : ''}`, label: (() => { const w = localize(u.date, u.time, TZ); return `${DAYS_AR[w.dow]} الساعة ${fmtTime(w.hhmm)}${u.group ? ` — ${u.group}` : ''}`; })() });
    });
    return [...seen.values()].sort((a, b) => a.day - b.day || a.time.localeCompare(b.time));
}
function icsStamp(date, time, addMin = 0) {
    const [h, m] = time.split(':').map((x) => parseInt(x, 10) || 0);
    const d = new Date(`${date}T00:00:00Z`); d.setUTCMinutes(h * 60 + m + addMin);
    return d.toISOString().replace(/[-:]/g, '').slice(0, 15);
}
function slotNote(x) { return `${x.link ? `لينك الحصة: ${x.link}\\n` : ''}صفحة المتابعة: ${pageUrl(TOKEN)}`; }
function gcalUrl(x) {
    const q = new URLSearchParams({ action: 'TEMPLATE', text: x.title, dates: `${icsStamp(x.date, x.time)}/${icsStamp(x.date, x.time, x.dur)}`, ctz: SRC_TZ,
        recur: `RRULE:FREQ=WEEKLY;BYDAY=${RR_DAYS[x.day]}`, details: slotNote(x).replace(/\\n/g, '\n') });
    return `https://calendar.google.com/calendar/render?${q.toString()}`;
}
function icsDataUrl(slots) {
    const esc2 = (t) => String(t).replace(/[\;,]/g, (c) => `\\${c}`);
    const now = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
    const ev = slots.map((x, i) => ['BEGIN:VEVENT', `UID:tm-${TOKEN}-${x.day}-${x.time.replace(':', '')}-${i}@teachers-manager.online`, `DTSTAMP:${now}`,
        `DTSTART;TZID=${SRC_TZ}:${icsStamp(x.date, x.time)}`, `DTEND;TZID=${SRC_TZ}:${icsStamp(x.date, x.time, x.dur)}`,
        `RRULE:FREQ=WEEKLY;BYDAY=${RR_DAYS[x.day]}`, `SUMMARY:${esc2(x.title)}`, `DESCRIPTION:${esc2(slotNote(x)).replace(/\\\\n/g, '\\n')}`,
        'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc2(x.title)} بعد نص ساعة`, 'TRIGGER:-PT30M', 'END:VALARM',
        'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc2(x.title)} بعد 5 دقايق`, 'TRIGGER:-PT5M', 'END:VALARM', 'END:VEVENT'].join('\r\n'));
    const body = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Teachers Manager//حصصي//AR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:حصصي',
        // v54.2: توقيت مصر بالصيفي (من آخر جمعة في أبريل لآخر خميس في أكتوبر) عشان التقويم يحوّل صح لأي بلد
        // v54.3: لو المدرس برة مصر بنكتب اسم منطقته (IANA) والتقويم بيعرف قواعدها لوحده
        ...(SRC_TZ === 'Africa/Cairo' ? ['BEGIN:VTIMEZONE', 'TZID:Africa/Cairo',
            'BEGIN:DAYLIGHT', 'DTSTART:19700424T000000', 'RRULE:FREQ=YEARLY;BYMONTH=4;BYDAY=-1FR', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0300', 'TZNAME:EEST', 'END:DAYLIGHT',
            'BEGIN:STANDARD', 'DTSTART:19701029T235959', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1TH', 'TZOFFSETFROM:+0300', 'TZOFFSETTO:+0200', 'TZNAME:EET', 'END:STANDARD', 'END:VTIMEZONE'] : []),
        ...ev, 'END:VCALENDAR'].join('\r\n');
    return `data:text/calendar;charset=utf-8,${encodeURIComponent(body)}`;
}

// ------------------------------------------------------------------ الحالة
let TOKEN = null;
let DATA = null;
setSourceTz('Africa/Cairo');   // v54.3: لحد ما توقيت المدرس يوصل من السيرفر (مش توقيت المدرس اللي على نفس الجهاز)
let TAB = 'home';
let openTest = null;
let reportMonth = null;
let tick = null;

function toast(msg) {
    let t = document.querySelector('.sp-toast');
    if (!t) { t = document.createElement('div'); t.className = 'sp-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._h);
    t._h = setTimeout(() => t.classList.remove('show'), 3500);
}
const initials = (n) => { const p = String(n || '').trim().split(/\s+/); return (p[0] || '؟').charAt(0) + (p[1] ? p[1].charAt(0) : ''); };

// الإشعارات اللي جوه الصفحة (الجرس): رسايل المدرس + الاختبارات الجديدة
function feed() {
    const items = [];
    ((DATA && DATA.messages) || []).forEach((m) => items.push({ kind: 'msg', id: m.id, at: m.at, title: m.all ? 'رسالة لكل الطلاب' : `رسالة من ${DATA.teacher || 'المدرس'}`, body: m.body }));
    ((DATA && DATA.tests) || []).forEach((t) => items.push({ kind: 'test', id: t.id, at: t.at, title: 'اختبار جديد 📝', body: t.title }));
    return items.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}
const seenAt = () => Number(readJSON(SEEN_KEY(TOKEN), 0)) || 0;
const unreadCount = () => feed().filter((x) => Date.parse(x.at) > seenAt()).length;
const testResults = () => {
    const r = readJSON(TESTS_KEY(TOKEN), {});
    // v101: لو المدرس عدّل الاختبار (عدد الأسئلة اتغيّر) النتيجة القديمة مابقتش تنفع للعرض
    ((DATA && DATA.tests) || []).forEach((t) => {
        const x = r[t.id];
        if (x && t.kind === 'quiz' && Array.isArray(x.answers) && x.answers.length !== (((t.payload && t.payload.questions) || []).length)) delete r[t.id];
    });
    return r;
};
async function answerCall(body, ms = 15000) {
    const ctl = new AbortController();
    const tm = setTimeout(() => ctl.abort(), ms);
    try {
        const r = await fetch(ANSWER_API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, token: TOKEN }), signal: ctl.signal, cache: 'no-store' });
        let j = null; try { j = await r.json(); } catch (e) { j = null; }
        if (!j || j.success === false) throw Object.assign(new Error('x'), { code: (j && j.error && j.error.code) || 'NET', msg: j && j.error && j.error.message });
        return j.data || {};
    } finally { clearTimeout(tm); }
}
/** بنبعت الإجابة للمدرس؛ لو النت قاطع بتفضل «مستنية» وتتبعت في الفتحة الجاية */
async function sendAnswer(testId, payload) {
    const r = readJSON(TESTS_KEY(TOKEN), {});
    try {
        const d = await answerCall({ action: 'answer', test_id: testId, device_id: deviceId(), ...payload });
        if (r[testId]) { r[testId].pending = false; r[testId].sent = true; if (d.score != null) { r[testId].score = d.score; r[testId].total = d.total; } writeJSON(TESTS_KEY(TOKEN), r); }
        return true;
    } catch (e) {
        if (['NOT_FOUND', 'STALE', 'TOO_MANY'].includes(e.code)) { if (r[testId]) { r[testId].pending = false; writeJSON(TESTS_KEY(TOKEN), r); } toast(e.msg || 'الاختبار اتغيّر'); return false; }
        if (r[testId]) { r[testId].pending = true; writeJSON(TESTS_KEY(TOKEN), r); }
        toast('📶 إجابتك اتحفظت على الموبايل وهتتبعت للمدرس أول ما النت يرجع');
        return false;
    }
}
async function syncAnswers() {
    if (!DATA || !(DATA.tests || []).length) return;
    let d = null;
    try { d = await answerCall({ action: 'my_answers' }); } catch (e) { d = null; }
    const onServer = new Set(((d && d.answers) || []).map((a) => a.test_id));
    const r = readJSON(TESTS_KEY(TOKEN), {});
    // الإجابات اللي ماوصلتش للمدرس: اللي اتحفظت والنت قاطع، أو اللي اتعملت قبل التحديث ده (كانت على الموبايل بس)
    let sentAny = false;
    for (const [id, x] of Object.entries(r)) {
        if (!x || !(x.pending || (!x.sent && !onServer.has(id)))) continue;
        const t = (DATA.tests || []).find((y) => y.id === id);
        if (!t) continue;
        if (t.kind === 'quiz' && !(Array.isArray(x.answers) && x.answers.length === (((t.payload && t.payload.questions) || []).length))) continue;
        if (t.kind !== 'quiz' && !x.text) continue;
        if (await sendAnswer(id, t.kind === 'quiz' ? { answers: x.answers } : { text: x.text })) sentAny = true;
    }
    try {
        if (sentAny || !d) d = await answerCall({ action: 'my_answers' });
        const cur = readJSON(TESTS_KEY(TOKEN), {});
        let changed = false;
        (d.answers || []).forEach((a) => {
            const loc = cur[a.test_id];
            const at = Date.parse(a.at) || 0;
            if (!loc || (!loc.pending && (loc.at || 0) <= at + 5000) || a.teacher_note || a.teacher_score != null) {
                cur[a.test_id] = { ...(loc || {}), score: a.score, total: a.total, answers: a.answers || (loc && loc.answers), text: a.text || (loc && loc.text), at: Math.max(at, (loc && loc.at) || 0), sent: true, pending: false, teacher_score: a.teacher_score, teacher_note: a.teacher_note };
                changed = true;
            }
        });
        if (changed) { writeJSON(TESTS_KEY(TOKEN), cur); if (TAB === 'tests' || TAB === 'home') renderBody(); }
    } catch (e) { /* إضافي */ }
}

function nextLesson() {
    const list = (DATA && DATA.upcoming) || [];
    const n = nowMs();
    return list.find((u) => atMs(u.date, u.time) + (u.dur || 45) * 60000 > n) || null;
}

// ------------------------------------------------------------------ أجزاء الرسم
function appBarHtml() {
    const unread = unreadCount();
    return `<header class="sp-bar">
        <div class="sp-brand"><img src="/assets/icons/student/owl-icon-192.png" alt="" width="30" height="30"><span>حصصي</span></div>
        <div class="sp-bar-acts">
            <span data-install-slot>${installBtnHtml()}</span>
            <button type="button" class="sp-iconbtn" data-open="bell" aria-label="التنبيهات${unread ? ` (${unread} جديد)` : ''}">${IC.bell(22)}${unread ? `<span class="sp-badge">${ar(unread > 9 ? '9+' : unread)}</span>` : ''}${pushState() === 'on' ? '' : '<span class="sp-dot" title="التنبيهات مش مفعّلة"></span>'}</button>
        </div>
    </header>`;
}
function installBtnHtml() {
    if (installed()) return '';
    return `<button type="button" class="sp-install" data-install>${IC.download(18)}<span>ثبّت التطبيق</span></button>`;
}
function profileHtml() {
    const d = DATA;
    const subj = subjectLabel(d.subject);
    const others = savedLinks().filter((x) => x.t !== TOKEN);
    return `<section class="sp-profile">
        <div class="sp-avatar" aria-hidden="true">${esc(initials(d.student))}</div>
        <div class="sp-who"><h1>${esc(d.student || 'الطالب')}</h1><p>مع ${esc(d.teacher || 'المدرس')}${subj ? ` · ${esc(subj)}` : ''}</p></div>
        ${others.length ? `<button type="button" class="sp-switch" data-open="switch">تبديل</button>` : ''}
    </section>`;
}
function heroHtml() {
    const u = nextLesson();
    if (!u) return `<section class="sp-card sp-hero empty">${IC.clock(28)}<h2>مفيش حصص في الأسبوعين الجايين</h2><p>أول ما المدرس يحط ميعاد هيظهر هنا.</p></section>`;
    const start = atMs(u.date, u.time);
    const n = nowMs();
    const live = n >= start - 10 * 60000 && n < start + (u.dur || 45) * 60000;
    const link = normalizeLink(u.link || '');
    return `<section class="sp-card sp-hero ${live ? 'live' : ''}">
        <div class="sp-hero-top"><span class="sp-pill ${live ? 'live' : ''}">${live ? '● الحصة دلوقتي' : (u.kind === 'group' && u.group ? `حصة ${esc(u.group)}` : 'حصتك الجاية')}</span><span class="sp-hero-left" data-until>${n < start ? untilText(start - n) : 'بدأت'}</span></div>
        ${(() => { const w = whenLocal(u.date, u.time); return `<div class="sp-hero-when"><b>${dayLabel(w.date)}</b><span>الساعة ${fmtTime(w.time)}</span></div>${w.shifted ? `<p class="sp-hero-src">يعني ${w.srcDate !== w.date ? `${dayLabel(w.srcDate)} ` : ''}${clock12(w.src)} بتوقيت ${esc(sourceName())} (توقيت المدرس)</p>` : ''}`; })()}
        ${link ? `<a class="sp-btn ${live ? 'primary' : 'soft'}" href="${esc(link)}" target="_blank" rel="noopener" data-join>${IC.video(20)} ادخل الحصة</a>` : '<p class="sp-muted">لينك الحصة هيبعته المدرس.</p>'}
    </section>`;
}
function pushCardHtml() {
    const st = pushState();
    if (st === 'on' || st === 'teacher' || st === 'unsupported') return '';
    if (st === 'ios-install') {
        return `<section class="sp-card sp-cta"><div class="sp-row"><span class="sp-cta-ic">${IC.bell(22)}</span><div><b>عايز تنبيه قبل كل حصة؟</b><p>على الآيفون: ثبّت «حصصي» الأول وافتحه من الشاشة الرئيسية.</p></div></div>
            <button type="button" class="sp-btn primary" data-install>${IC.download(20)} إزاي أثبّته؟</button></section>`;
    }
    if (st === 'denied') {
        return `<section class="sp-card sp-cta warn"><div class="sp-row"><span class="sp-cta-ic">🔕</span><div><b>المتصفح قافل التنبيهات للصفحة دي</b><p>بتتفتح في خطوتين، أو خلّي تقويم الموبايل يفكّرك بالحصص بدلها.</p></div></div>
            <div class="sp-cta-btns"><button type="button" class="sp-btn primary" data-open="unblock">${IC.bell(20)} افتحها في خطوتين</button><button type="button" class="sp-btn soft" data-open="calendar">📅 فكّرني من التقويم</button></div></section>`;
    }
    return `<section class="sp-card sp-cta"><div class="sp-row"><span class="sp-cta-ic">${IC.bell(22)}</span><div><b>خلّي الموبايل يفكّرك قبل الحصة</b><p>تنبيه قبل كل حصة ورسايل المدرس — من غير ما تنزّل حاجة.</p></div></div>
        <button type="button" class="sp-btn primary" data-push-on>${IC.bell(20)} فعّل التنبيهات</button></section>`;
}
/**
 * v116: واجب «آخر حصة» من قايمة الحصص نفسها (مترتبة من الأحدث بالتاريخ ثم وقت التسجيل).
 * السيرفر كان بيرتّب بالتاريخ بس، فحصتين في نفس اليوم كانوا بيطلّعوا واجب الأولى.
 * لو الحصة اللي بعدها علّمت الواجب ده «اتعمل» مابنعرضهوش.
 */
function latestPrivateHomework() {
    const list = (DATA.lessons || []).filter((l) => !l.group && l.status !== 'cancelled');
    if (!list.length) return DATA.lessons ? null : DATA.homework;   // نسخة قديمة من البيانات من غير قايمة الحصص
    const i = list.findIndex((l) => l.homework || l.next);
    if (i < 0) return null;
    const newer = i > 0 ? normLesson(list[i - 1]) : null;
    if (newer && newer.homework_status === 'done') return null;
    const l = list[i];
    return { date: l.date, homework: l.homework, next: l.next };
}
function homeworkHtml() {
    const hw = latestPrivateHomework();
    const g = DATA.group_homework || [];
    const items = [];
    if (hw && (hw.homework || hw.next)) items.push({ title: 'من آخر حصة', date: hw.date, homework: hw.homework, next: hw.next });
    g.forEach((x) => { if (x.homework || x.next) items.push({ title: `من حصة ${x.group}`, date: x.date, homework: x.homework, next: x.next }); });
    if (!items.length) return '';
    return `<section class="sp-card"><h3 class="sp-h">${IC.book(18)} المطلوب منك</h3>${items.map((x) => `<div class="sp-hw">
        <div class="sp-hw-h">${esc(x.title)} <span>${fullDate(x.date)}</span></div>
        ${x.homework ? `<p><b>الواجب:</b> ${esc(x.homework)}</p>` : ''}${x.next ? `<p><b>الحصة الجاية:</b> ${esc(x.next)}</p>` : ''}</div>`).join('')}</section>`;
}
function latestMsgsHtml() {
    const list = (DATA.messages || []).slice(0, 2);
    if (!list.length) return '';
    return `<section class="sp-card"><div class="sp-h-row"><h3 class="sp-h">${IC.msg(18)} رسايل ${esc(DATA.teacher || 'المدرس')}</h3>${(DATA.messages || []).length > 2 ? '<button type="button" class="sp-more" data-open="bell">الكل</button>' : ''}</div>
        <ul class="sp-msgs">${list.map((m) => `<li><p>${esc(m.body).replace(/\n/g, '<br>')}</p><span>${relTime(m.at)}${m.all ? ' · لكل الطلاب' : ''}</span></li>`).join('')}</ul></section>`;
}
function upcomingHtml() {
    const u0 = nextLesson();
    const rest = (DATA.upcoming || []).filter((u) => u !== u0 && atMs(u.date, u.time) > nowMs() - 60 * 60000).slice(0, 6);
    if (!rest.length) return '';
    return `<section class="sp-card"><h3 class="sp-h">${IC.clock(18)} المواعيد الجاية</h3><ul class="sp-list">${rest.map((u) => { const w = whenLocal(u.date, u.time); return { ...u, date: w.date, time: w.time }; }).map((u) => `<li><span>${dayLabel(u.date)}</span><b>${fmtTime(u.time)}</b>${u.kind === 'group' && u.group ? `<em>${esc(u.group)}</em>` : ''}</li>`).join('')}</ul></section>`;
}
function homeTab() {
    return `${tzNoteHtml()}${heroHtml()}<div data-push-card>${pushCardHtml()}</div>${homeworkHtml()}${latestMsgsHtml()}${upcomingHtml()}`;
}

// الحصص اللي فاتت
function lessonCardHtml(raw) {
    const l = normLesson(raw);
    const att = attendanceOf(l);
    const labels = fieldLabels(DATA.subject);
    const chips = ['memorization', 'recitation', 'revision'].filter((k) => l[k]).map((k) => `<span class="sp-chip r${RATING_SCORE[l[k]] || 0}">${labels[k]}: ${esc(ratingLabel(l[k]))}</span>`);
    if (l.homework_status && HW_STATUS[l.homework_status]) chips.push(`<span class="sp-chip">الواجب اللي فات: ${HW_STATUS[l.homework_status]}</span>`);
    const rows = [];
    if (l.content) rows.push(`<p><b>اللي اتعمل:</b> ${esc(l.content)}</p>`);
    if (l.homework) rows.push(`<p><b>الواجب:</b> ${esc(l.homework)}</p>`);
    if (l.next) rows.push(`<p><b>للحصة الجاية:</b> ${esc(l.next)}</p>`);
    if (l.performance) rows.push(`<p><b>رأي المدرس:</b> ${esc(l.performance)}</p>`);
    return `<article class="sp-card sp-lesson ${att.cls}">
        <div class="sp-lesson-h">
            ${(() => { const w = l.time ? whenLocal(String(l.date).slice(0, 10), String(l.time).slice(0, 5)) : { date: l.date, time: '' }; return `<div class="sp-lesson-date"><b>${fullDate(w.date)}</b><span>${w.time ? fmtTime(w.time) : ''}${l.group ? ` · ${esc(l.group)}` : ''}</span></div>`; })()}
            <div class="sp-lesson-tags">${l.num ? `<span class="sp-num">حصة ${ar(l.num)}</span>` : ''}<span class="sp-att ${att.cls}">${att.label}</span></div>
        </div>
        ${chips.length ? `<div class="sp-chips">${chips.join('')}</div>` : ''}
        ${rows.length ? `<div class="sp-lesson-b">${rows.join('')}</div>` : (att.key === 'present' ? '<p class="sp-muted">مفيش تفاصيل متسجلة للحصة دي.</p>' : '')}
        ${l.rec ? `<a class="sp-rec" href="${esc(l.rec)}" target="_blank" rel="noopener">${IC.video(16)} تسجيل الحصة</a>` : ''}
    </article>`;
}
function historyTab() {
    const list = DATA.lessons || [];
    if (!list.length) return `<section class="sp-card sp-empty">${IC.list(28)}<h2>لسه مفيش حصص متسجلة</h2><p>بعد كل حصة، المدرس بيسجّل اللي اتعمل والواجب وهيظهر هنا.</p></section>`;
    const done = list.filter((l) => attendanceOf(l).key === 'present').length;
    return `<div class="sp-sec-h"><h2>حصصي اللي فاتت</h2><span>${ar(done)} حصة حضور من آخر ${ar(list.length)}</span></div>${list.map(lessonCardHtml).join('')}`;
}

// التقارير (بنفس حسابات تقرير الشهر اللي المدرس بيبعته)
const monthKey = (date) => String(date || '').slice(0, 7);
function monthName(key) { const [y, m] = key.split('-').map(Number); return `${MONTHS[m - 1]} ${ar(y)}`; }
const mode = (vals) => { const c = {}; vals.filter(Boolean).forEach((v) => { c[v] = (c[v] || 0) + 1; }); let best = null; Object.keys(c).forEach((k) => { if (!best || c[k] > c[best]) best = k; }); return best; };
function reportsTab() {
    const lessons = (DATA.lessons || []).map(normLesson);
    const months = [...new Set(lessons.map((l) => monthKey(l.date)).filter(Boolean))].sort().reverse().slice(0, 6);
    if (!months.length) return `<section class="sp-card sp-empty">${IC.chart(28)}<h2>لسه مفيش تقارير</h2><p>التقرير بيتعمل لوحده من الحصص المتسجلة كل شهر.</p></section>`;
    if (!reportMonth || !months.includes(reportMonth)) reportMonth = months[0];
    const ls = lessons.filter((l) => monthKey(l.date) === reportMonth);
    const done = ls.filter((l) => attendanceOf(l).key === 'present');
    const excused = ls.filter((l) => attendanceOf(l).key === 'excused').length;
    const unexcused = ls.filter((l) => attendanceOf(l).key === 'unexcused').length;
    const scheduled = done.length + excused + unexcused;
    const pct = scheduled ? Math.round((done.length / scheduled) * 100) : 0;
    const hw = done.filter((l) => l.homework_status);
    const hwDone = hw.filter((l) => l.homework_status === 'done').length;
    const hwPartial = hw.filter((l) => l.homework_status === 'partial').length;
    const labels = fieldLabels(DATA.subject);
    const levels = ['memorization', 'recitation', 'revision'].map((k) => ({ k, label: labels[k], v: mode(done.map((l) => l[k])) })).filter((x) => x.v);
    const topics = done.map((l) => l.content).filter(Boolean).slice(0, 6);
    const plan = done.find((l) => l.next);
    const absTxt = excused || unexcused ? ` (${excused ? `${ar(excused)} بعذر` : ''}${excused && unexcused ? ' و' : ''}${unexcused ? `${ar(unexcused)} بدون` : ''})` : '';
    return `<div class="sp-sec-h"><h2>التقارير</h2><span>بتتعمل لوحدها من الحصص</span></div>
        <div class="sp-months" role="tablist">${months.map((m) => `<button type="button" role="tab" aria-selected="${m === reportMonth}" data-month="${m}">${monthName(m)}</button>`).join('')}</div>
        <section class="sp-card">
            <h3 class="sp-h">${IC.chart(18)} تقرير ${monthName(reportMonth)}</h3>
            <div class="sp-stats">
                <div class="sp-stat"><b>${ar(done.length)}<small>/${ar(scheduled)}</small></b><span>حصة حضور</span></div>
                <div class="sp-stat"><b>${ar(pct)}٪</b><span>نسبة الحضور</span><i class="sp-meter"><em style="width:${pct}%"></em></i></div>
                <div class="sp-stat"><b>${ar(excused + unexcused)}</b><span>غياب${absTxt}</span></div>
                <div class="sp-stat"><b>${hw.length ? `${ar(hwDone)}<small>/${ar(hw.length)}</small>` : '—'}</b><span>واجبات اتعملت${hwPartial ? ` (+${ar(hwPartial)} جزئي)` : ''}</span></div>
            </div>
            ${levels.length ? `<div class="sp-levels">${levels.map((x) => `<div class="sp-level"><span>${x.label}</span><b class="r${RATING_SCORE[x.v] || 0}">${esc(ratingLabel(x.v))}</b></div>`).join('')}</div>` : ''}
            ${topics.length ? `<div class="sp-rep-block"><h4>📖 اللي خلصناه</h4><ul>${topics.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>` : ''}
            ${plan ? `<div class="sp-rep-block"><h4>🎯 الخطة الجاية</h4><p>${esc(plan.next)}</p></div>` : ''}
            ${!scheduled ? '<p class="sp-muted">مفيش حصص متسجلة في الشهر ده.</p>' : ''}
        </section>`;
}

// الاختبارات
function scoreCls(r) { const x = r.score / r.total; return x >= 0.8 ? 'ok' : x >= 0.5 ? 'mid' : 'low'; }
function testsTab() {
    const tests = DATA.tests || [];
    if (openTest) return testViewHtml(openTest);
    if (!tests.length) return `<section class="sp-card sp-empty">${IC.quiz(28)}<h2>لسه مفيش اختبارات</h2><p>لما المدرس يبعتلك اختبار هيظهر هنا ويوصلك تنبيه.</p></section>`;
    const res = testResults();
    return `<div class="sp-sec-h"><h2>الاختبارات</h2><span>${ar(tests.length)} اختبار من ${esc(DATA.teacher || 'المدرس')}</span></div>
        ${tests.map((t) => {
            const r = res[t.id];
            const n = t.kind === 'quiz' ? ((t.payload && t.payload.questions) || []).length : 0;
            const isNew = Date.parse(t.at) > seenAt() && !r;
            return `<button type="button" class="sp-card sp-test" data-test="${esc(t.id)}">
                <span class="sp-test-ic">${IC.quiz(22)}</span>
                <span class="sp-test-b"><b>${esc(t.title)}${isNew ? ' <em class="sp-new">جديد</em>' : ''}</b><small>${relTime(t.at)}${n ? ` · ${ar(n)} سؤال` : parseExternalTest(t) ? ' · لينك خارجي' : ''}</small></span>
                <span class="sp-test-r">${r ? (t.kind === 'quiz' && r.total ? `<span class="sp-score ${scoreCls(r)}">${ar(r.score)}/${ar(r.total)}</span>` : `<span class="sp-score ok">${r.teacher_note || r.teacher_score != null ? 'اتصحّح' : 'اتبعت'}</span>`) : '<span class="sp-start">ابدأ</span>'}</span>
            </button>`;
        }).join('')}`;
}
function testViewHtml(id) {
    const t = (DATA.tests || []).find((x) => x.id === id);
    if (!t) { openTest = null; return testsTab(); }
    const head = `<div class="sp-test-head"><button type="button" class="sp-back" data-test-back>${IC.back(18)} الاختبارات</button><h2>${esc(t.title)}</h2></div>`;
    if (t.kind === 'text') {
        const ext = parseExternalTest(t);
        const text = ext ? ext.note : String((t.payload && t.payload.text) || '');
        const cut = text.search(/\n\s*(?:\*\*)?\s*(?:الإجابات|الاجابات|الإجابة النموذجية)/);
        const qs = cut > 0 ? text.slice(0, cut) : text;
        const ans = cut > 0 ? text.slice(cut).trim() : '';
        const mine = testResults()[t.id];
        const linkCard = ext ? `<section class="sp-card sp-ext"><a class="sp-btn primary" href="${esc(ext.url)}" target="_blank" rel="noopener noreferrer">افتح الاختبار</a>
            <p class="sp-muted">هيفتح في موقع <bdi dir="ltr">${esc(ext.host)}</bdi>. لما تخلّص ارجع هنا وبلّغ المدرس.</p></section>` : '';
        const answerForm = ext
            ? { label: 'خلّصت الاختبار؟', hint: 'اكتب درجتك أو أي ملاحظة للمدرس (اختياري)', rows: 3, send: 'خلّصت، بلّغ المدرس' }
            : { label: 'اكتب إجابتك هنا', hint: 'اكتب إجابة كل سؤال برقمه…', rows: 8, send: 'ابعت إجابتي للمدرس' };
        return `${head}${linkCard}${qs.trim() ? `<section class="sp-card"><div class="sp-text-test">${esc(qs).replace(/\n/g, '<br>')}</div></section>` : ''}
            ${mine && mine.text ? `<section class="sp-card sp-my-answer"><b>${ext ? 'ردّك' : 'إجابتك'}${mine.pending ? ' (مستنية النت عشان توصل للمدرس)' : ' ✓ وصلت للمدرس'}</b><div>${esc(mine.text).replace(/\n/g, '<br>')}</div>
                ${mine.teacher_note || mine.teacher_score != null ? `<div class="sp-grade"><b>تصحيح المدرس${mine.teacher_score != null ? `: ${ar(mine.teacher_score)}` : ''}</b>${mine.teacher_note ? `<p>${esc(mine.teacher_note)}</p>` : ''}</div>` : ''}
                <button type="button" class="sp-btn soft" data-test-retry>${ext ? 'أكتب رد تاني' : 'أكتب إجابة تانية'}</button></section>
              ${ans ? `<details class="sp-answers"><summary>اعرض الإجابات النموذجية</summary><div>${esc(ans).replace(/\n/g, '<br>')}</div></details>` : ''}`
            : `<form class="sp-card sp-text-answer" data-text-quiz="${esc(t.id)}"><label for="sp-ta"><b>${answerForm.label}</b></label>
                <textarea id="sp-ta" name="text" rows="${answerForm.rows}" maxlength="4000" placeholder="${answerForm.hint}"></textarea>
                <button type="submit" class="sp-btn primary sp-submit">${answerForm.send}</button></form>`}`;
    }
    const qs = (t.payload && t.payload.questions) || [];
    const res = testResults()[t.id];
    const LET = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'];
    const msg = res ? (scoreCls(res) === 'ok' ? 'برافو عليك! 🌟' : scoreCls(res) === 'mid' ? 'كويس — راجع الأسئلة اللي غلطت فيها 💪' : 'محتاج مراجعة شوية — تقدر تعيد 💪') : '';
    return `${head}${res ? `<section class="sp-card sp-result ${scoreCls(res)}"><b>${ar(res.score)} من ${ar(res.total)}</b><span>${msg}</span>${res.pending ? '<small>📶 النتيجة هتوصل للمدرس أول ما النت يرجع</small>' : ''}${res.teacher_note ? `<div class="sp-grade"><b>ملاحظة المدرس</b><p>${esc(res.teacher_note)}</p></div>` : ''}<button type="button" class="sp-btn soft" data-test-retry>أعيد الاختبار</button></section>` : ''}
        <form class="sp-quiz" data-quiz="${esc(t.id)}">${qs.map((q, i) => {
            const picked = res ? res.answers[i] : null;
            return `<fieldset class="sp-card sp-q">
                <legend><span class="sp-qn">${ar(i + 1)}</span><span>${esc(q.q)}</span></legend>
                ${q.options.map((op, j) => {
                    const st = res ? (j === q.answer ? 'right' : (j === picked ? 'wrong' : '')) : '';
                    return `<label class="sp-opt ${st}"><input type="radio" name="q${i}" value="${j}" ${picked === j ? 'checked' : ''} ${res ? 'disabled' : ''}><span class="sp-let">${LET[j] || ar(j + 1)}</span><span>${esc(op)}</span></label>`;
                }).join('')}
            </fieldset>`;
        }).join('')}
        ${res ? '' : '<button type="submit" class="sp-btn primary sp-submit">صحّح إجاباتي</button>'}</form>`;
}

function tabsHtml() {
    const newTests = (DATA.tests || []).filter((t) => Date.parse(t.at) > seenAt() && !testResults()[t.id]).length;
    const T = [['home', 'الرئيسية', IC.home], ['history', 'حصصي', IC.list], ['reports', 'التقارير', IC.chart], ['tests', 'الاختبارات', IC.quiz]];
    return `<nav class="sp-tabs" role="tablist" aria-label="أقسام الصفحة">${T.map(([k, label, ic]) => `<button type="button" role="tab" aria-selected="${TAB === k}" data-tab="${k}">${ic(22)}<span>${label}</span>${k === 'tests' && newTests ? `<i class="sp-tab-badge">${ar(newTests)}</i>` : ''}</button>`).join('')}</nav>`;
}
function tabBody() {
    if (TAB === 'history') return historyTab();
    if (TAB === 'reports') return reportsTab();
    if (TAB === 'tests') return testsTab();
    return homeTab();
}
function render() {
    app.innerHTML = `${appBarHtml()}<main class="sp-main">${profileHtml()}<div class="sp-tabbody" data-body>${tabBody()}</div>
        <footer class="sp-foot"><p>🔒 الصفحة دي خاصة بيك — ماتبعتش الرابط لحد غيرك.</p><p class="sp-made">Teachers Manager</p></footer></main>${tabsHtml()}`;
    clearInterval(tick);
    tick = setInterval(() => {
        if (TAB !== 'home') return;
        const el = app.querySelector('[data-until]');
        const u = nextLesson();
        if (!el || !u) return;
        const start = atMs(u.date, u.time);
        const n = nowMs();
        if ((n >= start - 10 * 60000 && !app.querySelector('.sp-hero.live')) || n > start + (u.dur || 45) * 60000) { renderBody(); return; }
        el.textContent = n < start ? untilText(start - n) : 'بدأت';
    }, 30000);
}
function renderBody() {
    const b = app.querySelector('[data-body]');
    if (b) b.innerHTML = tabBody();
    const nav = app.querySelector('.sp-tabs');
    if (nav) nav.outerHTML = tabsHtml();
}
function refreshPushUi() {
    const c = app.querySelector('[data-push-card]');
    if (c) c.innerHTML = pushCardHtml();
    const bar = app.querySelector('.sp-bar');
    if (bar) bar.outerHTML = appBarHtml();
    const row = document.querySelector('.sp-sheet[data-kind="bell"] [data-push-row]');
    if (row) row.innerHTML = pushRowHtml();
}
function refreshInstallUi() {
    const s = app.querySelector('[data-install-slot]');
    if (s) s.innerHTML = installBtnHtml();
}

// ------------------------------------------------------------------ النوافذ (الجرس / التثبيت / تبديل الطالب)
function pushRowHtml() {
    const st = pushState();
    const row = (title, desc, ctrl) => `<div class="sp-push-row"><div><b>${title}</b><p>${desc}</p></div>${ctrl}</div>`;
    if (st === 'on') return row('التنبيهات شغّالة على الموبايل ده', 'تذكير قبل كل حصة + رسايل واختبارات المدرس', '<button type="button" class="sp-switchbtn on" data-push-off role="switch" aria-checked="true" aria-label="إيقاف التنبيهات"><i></i></button>');
    if (st === 'off') return row('التنبيهات مقفولة', 'فعّلها عشان يوصلك تذكير قبل الحصة', '<button type="button" class="sp-switchbtn" data-push-on role="switch" aria-checked="false" aria-label="تفعيل التنبيهات"><i></i></button>');
    if (st === 'ios-install') return row('ثبّت «حصصي» الأول', 'على الآيفون التنبيهات بتشتغل من التطبيق المثبّت بس', '<button type="button" class="sp-btn soft sm" data-install>إزاي؟</button>');
    if (st === 'denied') return row('المتصفح قافل التنبيهات', 'بتتفتح في خطوتين — أو خلّي التقويم يفكّرك', '<button type="button" class="sp-btn soft sm" data-open="unblock">افتحها</button>');
    if (st === 'teacher') return row('الجهاز ده عليه حساب مدرس', 'التنبيهات بتتفعّل من موبايل الطالب أو ولي الأمر', '');
    return row('التنبيهات مش متاحة هنا', 'افتح الرابط من Chrome أو Safari', '');
}
function sheetHtml(kind) {
    const head = (title) => `<div class="sp-sheet-h"><h2>${title}</h2><button type="button" class="sp-iconbtn" data-close aria-label="إغلاق">${IC.close(20)}</button></div>`;
    if (kind === 'bell') {
        const items = feed();
        const seen = seenAt();
        return `${head('التنبيهات')}<div class="sp-push-box" data-push-row>${pushRowHtml()}</div>
            ${items.length ? `<ul class="sp-feed">${items.map((x) => `<li class="${Date.parse(x.at) > seen ? 'new' : ''}" ${x.kind === 'test' ? `data-goto-test="${esc(x.id)}"` : ''}>
                <span class="sp-feed-ic ${x.kind}">${x.kind === 'test' ? IC.quiz(18) : IC.msg(18)}</span>
                <div><b>${esc(x.title)}</b><p>${esc(x.body).replace(/\n/g, '<br>')}</p><span>${relTime(x.at)}</span></div></li>`).join('')}</ul>`
        : '<p class="sp-muted sp-feed-empty">مفيش تنبيهات لسه. رسايل المدرس واختباراته هتظهر هنا.</p>'}`;
    }
    if (kind === 'welcome') {
        const who = esc((DATA && DATA.student) || '');
        const perks = `<ul class="sp-perks">
            <li><span>🔔</span><div><b>تنبيه قبل كل حصة</b><small>عشان ماتفوتش ولا حصة</small></div></li>
            <li><span>📋</span><div><b>تابع كل حصة بحصتها</b><small>الحضور والتقارير ودرجات الاختبارات</small></div></li>
            <li><span>💬</span><div><b>رسايل المدرس توصلك على طول</b><small>من غير ما تدوّر على الرابط تاني</small></div></li></ul>`;
        if (installed()) {
            return `<div class="sp-welcome-ic">🔔</div><h2 class="sp-welcome-h">فعّل تنبيهات «حصصي»</h2>
                <p class="sp-muted sp-center">عشان يوصلك تنبيه قبل كل حصة${who ? ` لـ${who}` : ''} ورسايل المدرس على الموبايل.</p>${perks}
                <button type="button" class="sp-btn primary sp-wide" data-push-on data-welcome-go>${IC.bell ? IC.bell(20) : '🔔'} فعّل التنبيهات</button>
                <button type="button" class="sp-btn ghost sp-wide" data-close>بعدين</button>`;
        }
        let action;
        if (isIOS) action = `<ol class="sp-steps"><li>دوس زرار المشاركة <span class="sp-key">⬆︎</span> تحت في Safari</li><li>اختار <b>«إضافة إلى الشاشة الرئيسية»</b> ثم <b>«إضافة»</b></li><li>افتح «حصصي» من الأيقونة وفعّل التنبيهات</li></ol>
            <button type="button" class="sp-btn primary sp-wide" data-close>تمام، فهمت</button>`;
        else if (isAndroid && inAppBrowser() && !installEvt) action = `<a class="sp-btn primary sp-wide" href="${esc(chromeIntentUrl())}">${IC.download(20)} ثبّت التطبيق (هيفتح في Chrome)</a>`;
        else action = `<button type="button" class="sp-btn primary sp-wide" data-install data-welcome-go>${IC.download(20)} ثبّت التطبيق</button>`;
        return `<div class="sp-welcome-ic"><img src="/assets/icons/student/owl-icon-192.png" alt="" width="64" height="64" onerror="this.replaceWith('📲')"></div>
            <h2 class="sp-welcome-h">ثبّت «حصصي» على موبايلك</h2>
            <p class="sp-muted sp-center">عشان تتابع${who ? ` ${who}` : ''} مع المدرس ويوصلك إشعار بكل حصة — مجاني ومن غير ما تنزّل حاجة من المتجر.</p>${perks}
            ${action}
            ${isIOS ? '' : '<button type="button" class="sp-btn ghost sp-wide" data-close>بعدين</button>'}`;
    }
    if (kind === 'unblock') {
        const host = location.host || 'teachers-manager.online';
        let steps, mock = '';
        if (isIOS) {
            steps = `<li>افتح <b>الإعدادات</b> ⚙️ في الآيفون</li><li>اختار <b>الإشعارات</b> ← <b>حصصي</b></li><li>شغّل <b>«السماح بالإشعارات»</b> وارجع هنا</li>`;
        } else if (isAndroid && installed()) {
            steps = `<li>اضغط ضغطة طويلة على أيقونة <b>«حصصي»</b> في الشاشة الرئيسية</li><li>اختار <b>ⓘ معلومات التطبيق</b> ← <b>الإشعارات</b></li><li>شغّل <b>«السماح بالإشعارات»</b> وارجع هنا</li>`;
        } else if (isAndroid) {
            mock = `<div class="sp-mockbar"><span class="sp-mock-ic">⚙︎</span><span class="sp-mock-url">${esc(host)}</span><span class="sp-mock-dots">⋮</span><span class="sp-mock-hand">👆</span></div>`;
            steps = `<li>دوس العلامة اللي <b>على شمال العنوان</b> فوق (⚙︎ أو 🔒 أو ⓘ)</li><li>اختار <b>«الأذونات»</b> لو ظهرت، وبعدين شغّل <b>«الإشعارات»</b></li><li>ارجع للصفحة — هنكمّل التفعيل لوحدنا ✨</li>`;
        } else {
            mock = `<div class="sp-mockbar"><span class="sp-mock-ic">🔒</span><span class="sp-mock-url">${esc(host)}</span><span class="sp-mock-hand">👆</span></div>`;
            steps = `<li>دوس علامة <b>🔒</b> جنب العنوان فوق</li><li>خلّي <b>«الإشعارات»</b> على <b>«سماح»</b></li><li>ارجع للصفحة — هنكمّل التفعيل لوحدنا ✨</li>`;
        }
        return `${head('افتح التنبيهات في خطوتين')}
            <p class="sp-muted">المتصفح قفلها للصفحة دي (غالبًا اتداس «حظر» بالغلط). ده قفل من المتصفح نفسه ومحدش يقدر يفتحه غير صاحب الموبايل، بس سهل:</p>
            ${mock}<ol class="sp-steps">${steps}</ol>
            <button type="button" class="sp-btn primary sp-wide" data-recheck>✅ فتحتها</button>
            <div class="sp-or"><span>أو من غير المتصفح خالص</span></div>
            <button type="button" class="sp-btn soft sp-wide" data-open="calendar">📅 خلّي تقويم الموبايل يفكّرني بالحصص</button>`;
    }
    if (kind === 'calendar') {
        const slots = weeklySlots();
        if (!slots.length) return `${head('تذكير من التقويم')}<p class="sp-muted">لسه مفيش مواعيد حصص جاية. ارجع هنا لما المدرس يحدد المواعيد.</p>`;
        const intro = '<p class="sp-muted">تقويم الموبايل هيفكّرك قبل كل حصة بتنبيه عادي — مابيحتاجش إذن من المتصفح ولا إنترنت.</p>';
        if (isAndroid) {
            return `${head('تذكير من تقويم الموبايل')}${intro}
                <ul class="sp-slots">${slots.map((x) => `<li><div><b>${esc(x.label)}</b><small>كل أسبوع</small></div><a class="sp-btn primary sm" href="${esc(gcalUrl(x))}" target="_blank" rel="noopener">➕ ضيف</a></li>`).join('')}</ul>
                <p class="sp-muted sp-small">بيفتح تقويم جوجل — دوس «حفظ». لو المدرس غيّر المواعيد ارجع هنا وضيفها تاني.</p>`;
        }
        return `${head('تذكير من تقويم الموبايل')}${intro}
            <ul class="sp-slots">${slots.map((x) => `<li><div><b>${esc(x.label)}</b><small>كل أسبوع</small></div></li>`).join('')}</ul>
            <a class="sp-btn primary sp-wide" href="${esc(icsDataUrl(slots))}" download="hesasy.ics">📅 ضيف كل المواعيد للتقويم</a>
            <p class="sp-muted sp-small">${isIOS ? 'هيفتح التقويم — دوس «إضافة الكل».' : 'افتح الملف اللي نزل وهيتضاف للتقويم.'} التنبيه بييجي قبل الحصة بنص ساعة.</p>`;
    }
    if (kind === 'install' && isAndroid) {
        return `${head('ثبّت «حصصي»')}
            <p class="sp-muted">${inAppBrowser() ? 'الصفحة مفتوحة جوه واتساب (أو تطبيق تاني) وده مابيسمحش بالتثبيت.' : 'افتح الصفحة في Chrome وهيتثبّت بضغطة واحدة.'}</p>
            <a class="sp-btn primary" href="${esc(chromeIntentUrl())}" style="margin-top:12px">${IC.download(20)} افتح في Chrome وثبّت</a>
            <p class="sp-muted" style="margin-top:12px">بعد ما تفتح في Chrome دوس «ثبّت التطبيق» فوق. ولو مافتحش، من قايمة المتصفح <span class="sp-key">⋮</span> اختار <b>«تثبيت التطبيق»</b> أو <b>«إضافة إلى الشاشة الرئيسية»</b>.</p>`;
    }
    if (kind === 'install') {
        const steps = isIOS
            ? '<ol class="sp-steps"><li>دوس زرار المشاركة <span class="sp-key">⬆︎</span> تحت في Safari</li><li>اختار <b>«إضافة إلى الشاشة الرئيسية»</b></li><li>دوس <b>«إضافة»</b> — وافتح «حصصي» من الأيقونة</li></ol>'
            : '<ol class="sp-steps"><li>دوس على قايمة المتصفح <span class="sp-key">⋮</span> فوق</li><li>اختار <b>«تثبيت التطبيق»</b> أو <b>«إضافة إلى الشاشة الرئيسية»</b></li><li>افتح «حصصي» من الأيقونة على الشاشة</li></ol>';
        return `${head('ثبّت «حصصي»')}<p class="sp-muted">${isIOS ? 'أبل مابتسمحش بالتثبيت بزرار، فهي خطوة واحدة من Safari (مرة واحدة بس):' : 'المتصفح ده مابيدعمش التثبيت بزرار، فهي خطوة واحدة:'}</p>${steps}`;
    }
    if (kind === 'switch') {
        const list = savedLinks();
        return `${head('اختار الطالب')}<ul class="sp-choose">${list.map((x) => `<li><a href="${esc(pageUrl(x.t))}" class="${x.t === TOKEN ? 'cur' : ''}"><span class="sp-avatar sm">${esc(initials(x.name))}</span><span><b>${esc(x.name || 'طالب')}</b><small>مع ${esc(x.teacher || 'المدرس')}</small></span></a></li>`).join('')}</ul>`;
    }
    return '';
}
function openSheet(kind) {
    closeSheet();
    if (kind === 'unblock' && TOKEN) writeJSON(`tm_sd_push_want_${TOKEN}`, true);
    const wrap = document.createElement('div');
    wrap.className = 'sp-sheet-wrap';
    wrap.innerHTML = `<div class="sp-sheet" data-kind="${kind}" role="dialog" aria-modal="true">${sheetHtml(kind)}</div>`;
    document.body.appendChild(wrap);
    document.body.classList.add('sp-noscroll');
    requestAnimationFrame(() => wrap.classList.add('open'));
    wrap.addEventListener('click', (e) => {
        if (e.target === wrap || e.target.closest('[data-close]')) { closeSheet(); return; }
        onClick(e);
    });
    if (kind === 'bell') {
        // اتشافت: الشارة تختفي (اللي جديد بيفضل متعلّم لحد ما النافذة تتقفل)
        const latest = feed()[0];
        if (latest) writeJSON(SEEN_KEY(TOKEN), Math.max(seenAt(), Date.parse(latest.at)));
    }
}
function closeSheet() {
    const w = document.querySelector('.sp-sheet-wrap');
    if (!w) return;
    w.remove();
    document.body.classList.remove('sp-noscroll');
    if (DATA) { const bar = app.querySelector('.sp-bar'); if (bar) bar.outerHTML = appBarHtml(); }
}

// ------------------------------------------------------------------ التفاعل
function onClick(e) {
    const t = e.target.closest('button, a, [data-goto-test]');
    if (!t) return;
    if (t.matches('[data-welcome-go]')) closeSheet();
    if (t.matches('[data-recheck]')) {
        e.preventDefault();
        if (pushSupported() && Notification.permission === 'granted') { writeJSON(`tm_sd_push_want_${TOKEN}`, true); finishSubscribe(); }
        else if (pushSupported() && Notification.permission === 'default') { closeSheet(); enablePush(); }
        else toast('لسه مقفولة — اتأكد إن «الإشعارات» اتشغّلت وارجع دوس تاني');
        return;
    }
    if (t.matches('[data-push-on]')) { e.preventDefault(); t.disabled = true; enablePush(); }
    else if (t.matches('[data-push-off]')) { e.preventDefault(); disablePush(); }
    else if (t.matches('[data-install]')) { e.preventDefault(); doInstall(); }
    else if (t.matches('[data-open]')) { e.preventDefault(); openSheet(t.dataset.open); }
    else if (t.matches('[data-retry]')) { e.preventDefault(); load(); }
    else if (t.matches('[data-tab]')) { e.preventDefault(); setTab(t.dataset.tab); }
    else if (t.matches('[data-month]')) { e.preventDefault(); reportMonth = t.dataset.month; renderBody(); }
    else if (t.matches('[data-test]')) { e.preventDefault(); openTest = t.dataset.test; renderBody(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    else if (t.matches('[data-test-back]')) { e.preventDefault(); openTest = null; renderBody(); }
    else if (t.matches('[data-test-retry]')) {
        e.preventDefault();
        const r = testResults(); delete r[openTest]; writeJSON(TESTS_KEY(TOKEN), r);
        renderBody();
    } else if (t.matches('[data-goto-test]')) { e.preventDefault(); closeSheet(); openTest = t.dataset.gotoTest; setTab('tests', true); }
}
function setTab(k, keepTest) {
    TAB = ['home', 'history', 'reports', 'tests'].includes(k) ? k : 'home';
    if (!keepTest) openTest = null;
    try { history.replaceState(null, '', pageUrl(TOKEN, TAB === 'home' ? '' : TAB)); } catch (e) { /* تجاهل */ }
    renderBody();
    window.scrollTo({ top: 0 });
}
app.addEventListener('click', onClick);
app.addEventListener('submit', (e) => {
    const f = e.target.closest('[data-quiz]');
    if (!f) return;
    e.preventDefault();
    const t = (DATA.tests || []).find((x) => x.id === f.dataset.quiz);
    if (!t) return;
    const qs = (t.payload && t.payload.questions) || [];
    const answers = qs.map((_, i) => { const c = f.querySelector(`input[name="q${i}"]:checked`); return c ? Number(c.value) : null; });
    const missing = answers.findIndex((a) => a == null);
    if (missing >= 0) {
        toast(`فاضل سؤال ${ar(missing + 1)} من غير إجابة`);
        const fs = f.querySelectorAll('.sp-q')[missing];
        if (fs) fs.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
    }
    const score = answers.filter((a, i) => a === qs[i].answer).length;
    const r = testResults(); r[t.id] = { score, total: qs.length, answers, at: Date.now(), pending: true }; writeJSON(TESTS_KEY(TOKEN), r);
    renderBody();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    sendAnswer(t.id, { answers }).then((ok) => { if (ok) renderBody(); });
});
// v101: إجابة الاختبار المكتوب
app.addEventListener('submit', (e) => {
    const f = e.target.closest('[data-text-quiz]');
    if (!f) return;
    e.preventDefault();
    const id = f.dataset.textQuiz;
    const isExternal = !!parseExternalTest(((DATA && DATA.tests) || []).find((x) => x.id === id));
    const text = String(f.text.value || '').trim() || (isExternal ? 'خلّصت الاختبار ✅' : '');
    if (!text) { toast('اكتب إجابتك الأول'); f.text.focus(); return; }
    const r = testResults(); r[id] = { text, at: Date.now(), pending: true }; writeJSON(TESTS_KEY(TOKEN), r);
    renderBody();
    sendAnswer(id, { text }).then((ok) => { if (ok) { toast('✓ إجابتك وصلت للمدرس'); renderBody(); } });
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });

// ------------------------------------------------------------------ التحميل
function errorHtml(code) {
    if (code === 'LINK_INVALID') return '<main class="sp-main"><section class="sp-card sp-empty"><h2>الرابط ده مابقاش شغّال</h2><p>ممكن المدرس عمل رابط جديد. اطلب منه يبعتلك الرابط تاني.</p></section></main>';
    return '<main class="sp-main"><section class="sp-card sp-empty"><h2>📶 مش قادرين نوصل للسيرفر</h2><p>اتأكد من النت وجرّب تاني.</p><button type="button" class="sp-btn soft" data-retry>جرّب تاني</button></section></main>';
}

// v53.6: أول ما ولي الأمر يفتح الرابط: نافذة تحثّه يثبّت التطبيق (أو يفعّل التنبيهات لو مثبّت)
let welcomeShown = false;
function maybeWelcome() {
    if (welcomeShown || !DATA || teacherDevice()) return;
    welcomeShown = true;
    const st = pushState();
    if (installed() && (st === 'on' || st === 'denied' || st === 'unsupported')) return;
    try { if (sessionStorage.getItem(`tm_sd_welcome_${TOKEN}`)) return; } catch (e) { /* تجاهل */ }
    setTimeout(() => {
        if (document.querySelector('.sp-sheet-wrap')) return;
        try { sessionStorage.setItem(`tm_sd_welcome_${TOKEN}`, '1'); } catch (e) { /* تجاهل */ }
        openSheet('welcome');
    }, 900);
}
let lastLoad = 0;
async function load() {
    lastLoad = Date.now();
    const cached = readJSON(DATA_KEY(TOKEN), null);
    if (cached && cached.data && !DATA) { DATA = cached.data; setSourceTz(DATA.tz || 'Africa/Cairo'); clock = { server: serverNow(DATA.now), at: cached.at || Date.now() }; render();  maybeWelcome(); }
    try {
        const j = await call({ action: 'view', token: TOKEN });
        DATA = j.data || {};
        setSourceTz(DATA.tz || 'Africa/Cairo');   // v54.3: توقيت المدرس من السيرفر
        clock = { server: serverNow(DATA.now), at: Date.now() };
        writeJSON(DATA_KEY(TOKEN), { at: Date.now(), data: DATA });
        rememberLink(TOKEN, DATA);
        try { document.title = `حصصي — ${DATA.student || ''}`.trim(); } catch (e) { /* تجاهل */ }
        if (document.querySelector('.sp-sheet-wrap')) { renderBody(); refreshPushUi(); } else render();
        quietRefreshPush();
        maybeWelcome();
        syncAnswers();
    } catch (e) {
        if (e.code === 'LINK_INVALID') { forgetLink(TOKEN); app.innerHTML = errorHtml('LINK_INVALID'); return; }
        if (!cached) app.innerHTML = errorHtml('NET');
        else toast('📶 النت ضعيف — دي آخر بيانات اتحفظت');
    }
}

(function start() {
    const params = new URLSearchParams(location.search);
    TOKEN = tokenFromUrl();
    const tab = params.get('tab');
    if (!TOKEN) {
        // فتح من إشعار أو من التطبيق المثبّت (/s/): آخر طالب اتفتح على الجهاز
        const list = savedLinks();
        if (list.length === 1) { location.replace(pageUrl(list[0].t, tab)); return; }
        if (list.length > 1) {
            app.innerHTML = `<main class="sp-main"><section class="sp-card"><h2 class="sp-h">اختار الطالب</h2><ul class="sp-choose">${list.map((x) => `<li><a href="${esc(pageUrl(x.t, tab))}"><span class="sp-avatar sm">${esc(initials(x.name))}</span><span><b>${esc(x.name || 'طالب')}</b><small>مع ${esc(x.teacher || 'المدرس')}</small></span></a></li>`).join('')}</ul></section></main>`;
            return;
        }
        app.innerHTML = '<main class="sp-main"><section class="sp-card sp-empty"><h2>افتح الرابط اللي المدرس بعتهولك</h2><p>كل طالب ليه رابط خاص بيه من المدرس.</p></section></main>';
        return;
    }
    TAB = ['history', 'reports', 'tests'].includes(tab) ? tab : 'home';
    try { history.replaceState(null, '', pageUrl(TOKEN, TAB === 'home' ? '' : TAB)); } catch (e) { /* تجاهل */ }
    load();
    watchPermission();
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && TOKEN && Date.now() - lastLoad > 60000) load(); });
})();
