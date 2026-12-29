/**
 * sidebar.js - السايدبار الموحّد لكل صفحات البرنامج (مطابق للثيم الجديد)
 */
import { Auth } from './auth.js?v=130';
import { icon } from './icons.js?v=130';
import { initPushNotifications, unlinkOnSignOut } from './notifications.js?v=130';
import { CONFIG } from './config.js?v=130';
import { openSuggestionModal } from './suggestions.js?v=130';
import { mountFloatingLesson } from './live-lesson.js?v=130';
import { initTracking } from './track.js?v=130';
import { askChoice, Formatters } from './utils.js?v=130';
import { applyAiGate, ensureLessonFlag } from './guide.js?v=130';
import { installPlanUi } from './plan.js?v=130';
// v47: المواد (المحتوى بيظهر حسب مواد المدرس) + مزامنة التفضيلات من الخادم
import { isQuranTeacher, applySubjectClasses } from './subjects.js?v=130';
import { getPrefs } from './prefs.js?v=130';
import { priceFor, subscribeMessage, waUrl, currentUserInfo, annualAvailable } from './pricing.js?v=130';
// v99: الأكاديميات (رابط الأكاديمية + اسمها للمدرس اللي تبعها) — المدرس الفردي مابيتغيّرلوش حاجة
import { initAcademyNav, academyMoreItem } from './academy-nav.js?v=130';

const NAV_ITEMS = [
    { key: 'dashboard', href: 'dashboard.html', icon: 'home', label: 'الرئيسية' },
    { key: 'students', href: 'students.html', icon: 'users', label: 'الطلاب' },
    { key: 'schedule', href: 'schedule.html', icon: 'calendar', label: 'جدولي' },
    // v53.11 (P1-2): الشريط تحت على الموبايل: الرئيسية، الطلاب، جدولي، المجموعات، المزيد — و«مكتبتي» أول رابط في «المزيد»
    { key: 'groups', href: 'groups.html', icon: 'group', label: 'المجموعات' },
    { key: 'books', href: 'books.html', icon: 'bookOpen', label: 'مكتبتي', desktopOnly: true },
    { key: 'games', href: 'games.html', icon: 'gamepad', label: 'ألعاب الحصة', desktopOnly: true },
    // v36: على الموبايل «الإعدادات» جوه «المزيد»
    { key: 'settings', href: 'settings.html', icon: 'gear', label: 'الإعدادات', desktopOnly: true },
    { key: 'more', href: '#', icon: 'list', label: 'المزيد', mobileOnly: true }
];
// الصفحات اللي «المزيد» بيبان نشط فيها على الموبايل
const MORE_KEYS = ['academy', 'books', 'games', 'settings', 'mushaf', 'learn', 'subscription', 'whats-new', 'kids-tafsir'];
const navCls = (item, activeKey) => [
    item.key === activeKey ? 'active' : '',
    item.desktopOnly ? 'nav-desktop-only' : '',
    item.mobileOnly ? 'nav-mobile-only' : '',
    item.key === 'more' && MORE_KEYS.includes(activeKey) ? 'active-mobile' : ''
].filter(Boolean).join(' ');

/**
 * تخزين مؤقّت لنتيجة /check-subscription لتقليل الضغط على n8n:
 * - يمنع استدعاء check-subscription مرتين في نفس الصفحة (كان يحدث في لوحة التحكم:
 *   مرة من enforceSubscriptionLock ومرة من renderTrialBanner).
 * - يُخزَّن في sessionStorage لمدة 3 دقائق فقط، فلا يُعاد الاستعلام مع كل تنقل بين الصفحات.
 * حالة الاشتراك لا تتغيّر لحظيًا في الاستخدام العادي، فهذا التخزين آمن ولا يؤثر على دقة القفل.
 */
const SUB_CACHE_KEY = 'tm_sub_cache_v1';
const SUB_CACHE_TTL_MS = 3 * 60 * 1000;
// v29.4: لحد 30 دقيقة بنعرض آخر حالة محفوظة على طول ونحدّثها في الخلفية (بدل ما الصفحة تستنى n8n)
const SUB_CACHE_STALE_MS = 30 * 60 * 1000;
let subFetchPromise = null;

function fetchSubscriptionNow() {
    if (subFetchPromise) return subFetchPromise;
    subFetchPromise = (async () => {
        const { api } = await import('./api.js?v=130');
        const data = await api.checkSubscription();
        try {
            sessionStorage.setItem(SUB_CACHE_KEY, JSON.stringify({ ts: Date.now(), data }));
        } catch (e) { /* تجاهل لو التخزين ممتلئ */ }
        return data;
    })();
    subFetchPromise.then(() => { subFetchPromise = null; }, () => { subFetchPromise = null; });
    return subFetchPromise;
}

// v29.6: الحالة القديمة بتتعرض على طول بس لو مش "مقفول" (عشان مدرس اشترك من شوية مايشوفش رسالة القفل)
const usableStale = (data) => { try { return !!data && !computeSubscriptionState(data).locked; } catch (e) { return false; } };

export async function getSubscriptionCached() {
    try {
        const raw = sessionStorage.getItem(SUB_CACHE_KEY);
        if (raw) {
            const cached = JSON.parse(raw);
            const age = cached ? Date.now() - cached.ts : Infinity;
            if (age < SUB_CACHE_TTL_MS) return cached.data;
            if (age < SUB_CACHE_STALE_MS && usableStale(cached.data)) { refreshSubscription(); return cached.data; }
        }
    } catch (e) { /* تجاهل تخزين تالف */ }
    // آخر حالة رجعت مع بيانات المدرس (bootstrap-session) من فتحة فاتت
    try {
        const prof = JSON.parse(localStorage.getItem('user_profile') || 'null');
        if (prof && prof.subscription && usableStale(prof.subscription)) { refreshSubscription(); return prof.subscription; }
    } catch (e) { /* تجاهل */ }
    // مفيش حالة محفوظة: bootstrap-session (اللي الصفحة محتاجاه كده كده) بيرجّع الاشتراك، فنستنى رده بدل طلب تاني
    try {
        const session = await Auth.getSession();
        if (session) {
            const prof = await (Auth._bootPromise || Auth.bootstrapSession());
            if (prof && prof.subscription) return prof.subscription;
        }
    } catch (e) { /* نكمّل بالطريقة العادية */ }
    return fetchSubscriptionNow();
}

/** تحديث في الخلفية: من bootstrap-session (اللي بيرجّع الاشتراك) ولو مارجّعوش من check-subscription */
let subRefreshAt = 0;
function refreshSubscription() {
    if (Date.now() - subRefreshAt < 60 * 1000) return;
    subRefreshAt = Date.now();
    Promise.resolve(Auth.bootstrapSession()).then((prof) => {
        if (!(prof && prof.subscription)) fetchSubscriptionNow().catch(() => { /* تجاهل */ });
    }).catch(() => { /* تجاهل */ });
}

// ------------------------------------------------------------------ v29.5: الشريط والهيدر يظهروا فورًا
// آخر شكل للشريط (ولهيدر كل صفحة) بيتحفظ على الجهاز، وسطر صغير جوه كل صفحة بيرسمه قبل ما ملفات البرنامج تتحمّل
const SHELL_KEY = 'tm_shell_v1';
const pageKey = () => (location.pathname.split('/').pop() || 'dashboard').replace(/\.html$/, '') || 'dashboard';
function readShell() { try { return JSON.parse(localStorage.getItem(SHELL_KEY) || 'null') || {}; } catch (e) { return {}; } }
function writeShell(c) { try { localStorage.setItem(SHELL_KEY, JSON.stringify(c)); } catch (e) { /* التخزين مليان: تجاهل */ } }
function saveShellNav(root, activeKey) {
    try {
        const clone = root.cloneNode(true);
        clone.querySelectorAll('.active, .active-mobile').forEach((el) => el.classList.remove('active', 'active-mobile'));
        clone.querySelectorAll('[hidden]').forEach((el) => { if (el.id !== 'sidebar-install') el.removeAttribute('hidden'); });
        const c = readShell();
        c.nav = clone.innerHTML;
        c.active = c.active || {};
        if (activeKey) c.active[pageKey()] = activeKey;
        writeShell(c);
    } catch (e) { /* تجاهل */ }
}
export function saveShellHeader() {
    try {
        const root = document.getElementById('top-header-root');
        if (!root || !root.firstElementChild) return;
        const c = readShell();
        c.header = c.header || {};
        c.header[pageKey()] = root.innerHTML;
        writeShell(c);
    } catch (e) { /* تجاهل */ }
}
export function clearShell() { try { localStorage.removeItem(SHELL_KEY); } catch (e) { /* تجاهل */ } }

// ------------------------------------------------------------------ v34: تنقل أسرع
// - الصفحة لسه "بتتجهز في الخلفية" (prerender): مانشغّلش التتبع والإشعارات إلا لما المدرس يفتحها فعلًا
export function whenActive(fn) {
    if (document.prerendering) document.addEventListener('prerenderingchange', () => fn(), { once: true });
    else fn();
}
const samePage = (a) => { try { const u = new URL(a.href, location.href); return u.origin === location.origin && u.pathname.replace(/\.html$/, '') === location.pathname.replace(/\.html$/, '') && !u.search; } catch (e) { return false; } };
let navGuard = false;
function installNavGuard() {
    if (navGuard) return; navGuard = true;
    // الضغط على الصفحة اللي انت فيها: مفيش إعادة تحميل (بنطلع لأول الصفحة بس)
    document.addEventListener('click', (e) => {
        const a = e.target.closest && e.target.closest('.sidebar-nav a[href], .sidebar-logo');
        if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button > 0) return;
        if (a.matches('a[href]') && samePage(a) && !location.search) {
            e.preventDefault();
            try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (er) { window.scrollTo(0, 0); }
        }
    }, true);
    // الصفحات الرئيسية بتتجهز في الخلفية أول ما المدرس يقرّب منها (لمس/ماوس) فالفتح يبقى فوري
    try {
        if (HTMLScriptElement.supports && HTMLScriptElement.supports('speculationrules') && !document.querySelector('script[data-tm-spec]')) {
            const conn = navigator.connection || {};
            if (!conn.saveData && !/2g/.test(conn.effectiveType || '')) {
                const urls = NAV_ITEMS.map((i) => i.href).filter((h) => !location.pathname.endsWith(h));
                const sc = document.createElement('script');
                sc.type = 'speculationrules';
                sc.dataset.tmSpec = '1';
                sc.textContent = JSON.stringify({
                    prerender: [{ source: 'list', urls, eagerness: 'moderate' }],
                    prefetch: [{ source: 'list', urls, eagerness: 'conservative' }]
                });
                document.head.appendChild(sc);
            }
        }
    } catch (e) { /* متصفح قديم */ }
}
const cleanNav = (html) => { const t = document.createElement('div'); t.innerHTML = html; t.querySelectorAll('.active, .active-mobile').forEach((el) => el.classList.remove('active', 'active-mobile')); return t.innerHTML.replace(/\s+/g, ' ').trim(); };

function Auth_isIn() { try { return !!(localStorage.getItem('auth_session') || localStorage.getItem('user_profile')); } catch (e) { return false; } }
export function renderSidebar(activeKey) {
    // v36: المساعد الذكي مستخبي لحد أول حصة مسجّلة
    try { applyAiGate(); whenActive(() => ensureLessonFlag()); } catch (e) { /* تجاهل */ }
    // v36: الباقات (نافذة الترقية + علامة «الاحترافية» على المزايا المقفولة في البداية)
    try { installPlanUi(); } catch (e) { /* تجاهل */ }
    // v47: مواد المدرس ومواعيده (مرة في الجلسة، في الخلفية) ← المحتوى بيظهر حسب المواد
    try {
        applySubjectClasses();
        if (!sessionStorage.getItem('tm_prefs_sync') && Auth_isIn()) { sessionStorage.setItem('tm_prefs_sync', '1'); whenActive(() => getPrefs().catch(() => {})); }
    } catch (e) { /* تجاهل */ }
    whenActive(() => { try { initTracking(); } catch (e) { /* التتبع إضافي: لو فشل الصفحة تكمّل عادي */ } });
    // v92: «مساعد تيتشرز مانجر» — زرار عائم في كل صفحات البرنامج (حتى جوه الحصة)
    whenActive(() => { if (CONFIG.COPILOT && CONFIG.COPILOT.ENABLED === false) return; setTimeout(() => import('./copilot.js?v=130').then((m) => m.mountCopilot()).catch(() => { /* إضافي */ }), 900); });
    // v35: فيديوهات الشرح للصفحة دي (زرار صغير "▶ شرح" لو فيه فيديو مكانه هنا)
    whenActive(() => { if (CONFIG.TUTORIALS && CONFIG.TUTORIALS.ENABLED === false) return; setTimeout(() => import('./tutorials.js?v=130').then((m) => m.initTutorials(pageKey())).catch(() => { /* إضافي */ }), 1800); });
    installNavGuard();
    const root = document.getElementById('sidebar-root');
    if (!root) return;

    const navHtml = NAV_ITEMS.map(item => `
        <a href="${item.href}" data-key="${item.key}" class="${navCls(item, activeKey)}"${item.key === 'more' ? ' role="button" aria-haspopup="dialog"' : ''}>
            <span class="icon">${icon(item.icon, { size: 19 })}</span>
            <span class="label">${item.label}</span>
        </a>
    `).join('');

    const html = `
        <aside class="sidebar">
            <div class="sidebar-logo">
                <div class="logo-icon">${icon('graduationCap', { size: 22 })}</div>
                <div>
                    <div class="sb-brand">Teachers Manager</div>
                    <p>برنامجك لإدارة الدروس</p>
                </div>
            </div>
            <nav class="sidebar-nav">${navHtml}</nav>
            <div class="sidebar-footer">
                <a href="#" id="sidebar-install" class="tm-install-entry" hidden>
                    <span class="icon">${icon('download', { size: 19 })}</span>
                    <span class="label">ثبّت التطبيق</span>
                </a>
                <a href="#" id="sidebar-contact" class="sidebar-contact">
                    <span class="icon">${icon('headset', { size: 19 })}</span>
                    <span class="label">تواصل مع المطوّر</span>
                </a>
                <a href="learn.html" id="sidebar-learn" data-key="learn" class="${activeKey === 'learn' ? 'active' : ''}">
                    <span class="icon">${icon('play', { size: 19 })}</span>
                    <span class="label">الشروحات</span>
                </a>
                <a href="#" id="sidebar-suggest">
                    <span class="icon">${icon('lightbulb', { size: 19 })}</span>
                    <span class="label">عندك اقتراح؟</span>
                </a>
                <a href="#" id="sidebar-logout">
                    <span class="icon">${icon('logout', { size: 19 })}</span>
                    <span class="label">تسجيل الخروج</span>
                </a>
            </div>
        </aside>
    `;
    // v34: الشريط اترسم من النسخة المحفوظة ونفس الشكل؟ نسيبه زي ما هو (مفيش وميض ولا إعادة رسم) ونغيّر الصفحة المختارة بس
    const shellOk = root.dataset.shell === '1' && root.querySelector('.sidebar') && cleanNav(root.innerHTML) === cleanNav(html);
    if (shellOk) {
        root.querySelectorAll('.sidebar-nav a[data-key]').forEach((a) => {
            const k = a.dataset.key;
            a.classList.toggle('active', k === activeKey);
            a.classList.toggle('active-mobile', k === 'more' && MORE_KEYS.includes(activeKey));
        });
        const inst = document.getElementById('sidebar-install'); if (inst) inst.hidden = true;
    } else {
        root.innerHTML = html;
    }
    root.removeAttribute('data-shell');

    saveShellNav(root, activeKey);
    try { initAcademyNav(); } catch (e) { /* إضافي */ }

    document.getElementById('sidebar-install').addEventListener('click', (e) => {
        e.preventDefault();
        openInstall();
    });
    const moreBtn = root.querySelector('.sidebar-nav a[data-key="more"]');
    if (moreBtn) moreBtn.addEventListener('click', (e) => { e.preventDefault(); openMoreSheet(activeKey); });
    syncInstallEntries();

    document.getElementById('sidebar-suggest').addEventListener('click', (e) => {
        e.preventDefault();
        openSuggestionModal();
    });
    document.getElementById('sidebar-contact').addEventListener('click', (e) => {
        e.preventDefault();
        import('./hub.js?v=130').then((m) => m.openContact()).catch(() => { window.open(`https://wa.me/${CONFIG.SUPPORT_WHATSAPP}`, '_blank', 'noopener'); });
    });
    // v33: إشعاراتك من المونيتور + الرسايل التلقائية (بعد ما الصفحة تخلص تحميل، من غير ما تأخرها)
    whenActive(() => { try {
        const startHub = () => import('./hub.js?v=130').then((m) => m.initHub()).catch(() => { /* تجاهل */ });
        if ('requestIdleCallback' in window) requestIdleCallback(() => setTimeout(startHub, 600), { timeout: 3000 });
        else setTimeout(startHub, 1500);
    } catch (e) { /* تجاهل */ } });

    document.getElementById('sidebar-logout').addEventListener('click', async (e) => {
        e.preventDefault();
        // v25: تأكيد قبل الخروج (ضغطة غلط = دخول بالإيميل وكلمة السر من الأول)
        const ok = await askChoice({ title: 'تسجيل الخروج', message: 'تخرج من البرنامج على الجهاز ده؟ بياناتك محفوظة.', choices: [{ label: 'اخرج', value: 'yes' }] });
        if (!ok) return;
        await unlinkOnSignOut(); // فك ربط الجهاز عن هوية المعلم قبل الخروج (إشعارات Push)
        await Auth.signOut();
        window.location.href = 'login.html';
    });

    // بوابة الاشتراك: قفل الصفحة إذا انتهت التجربة/الاشتراك فعليًا (لا تُطبَّق على صفحة الاشتراك نفسها)
    enforceSubscriptionLock();

    // الحصة الجارية في نافذة عائمة: المدرس يتنقّل في البرنامج والحصة شغالة ويرجع لها بضغطة
    try {
        const onLessonPage = /\/lesson(\.html)?\/?$/.test(location.pathname);
        // v27: صفحة حصة المجموعة مابتعرضش النافذة العائمة لنفس المجموعة
        const onGroupLesson = /\/group-lesson(\.html)?\/?$/.test(location.pathname);
        const qs = new URLSearchParams(location.search);
        mountFloatingLesson({ exceptStudentId: onLessonPage ? qs.get('student_id') : (onGroupLesson ? `group:${qs.get('group_id')}` : null) });
    } catch (e) { /* النافذة إضافية: لو فشلت الصفحة تكمّل عادي */ }
}

// ------------------------------------------------------------------ v36: «المزيد» (موبايل): نافذة من تحت
async function signOutFlow() {
    const ok = await askChoice({ title: 'تسجيل الخروج', message: 'تخرج من البرنامج على الجهاز ده؟ بياناتك محفوظة.', choices: [{ label: 'اخرج', value: 'yes' }] });
    if (!ok) return;
    await unlinkOnSignOut();
    await Auth.signOut();
    window.location.href = 'login.html';
}
export function openMoreSheet(activeKey = '') {
    if (document.getElementById('tm-more')) return;
    const installed = (window.tmInstall && window.tmInstall.isInstalled) ? window.tmInstall.isInstalled() : appInstalled();
    const items = [
        { k: 'books', href: 'books.html', ic: 'bookOpen', t: 'مكتبتي' },
        { k: 'help', ic: 'play', t: 'الشرح', act: () => import('./tutorials.js?v=130').then((m) => m.openPageTutorials(pageKey())).catch(() => { window.location.href = 'learn.html'; }) },
        { k: 'games', href: 'games.html', ic: 'gamepad', t: 'ألعاب الحصة' },
        { k: 'settings', href: 'settings.html', ic: 'gear', t: 'الإعدادات' },
        (() => { try { return academyMoreItem(); } catch (e) { return null; } })(),
        isQuranTeacher() ? { k: 'mushaf', href: 'mushaf.html', ic: 'bookOpen', t: 'المصحف' } : null,
        isQuranTeacher() ? { k: 'kids-tafsir', href: 'kids-tafsir.html', ic: 'star', t: 'تفسير للأطفال' } : null,
        { k: 'learn', href: 'learn.html', ic: 'play', t: 'الشروحات' },
        { k: 'whats-new', href: 'whats-new.html', ic: 'sparkles', t: 'اللي جديد' },
        { k: 'income', ic: 'creditCard', t: 'فلوس الشهر', act: () => import('./income.js?v=130').then((m) => m.openIncomeModal(new Date().getDate() <= 5 ? -1 : 0)) },
        { k: 'subscription', href: 'subscription.html', ic: 'crown', t: 'الاشتراك' },
        installed ? null : { k: 'install', ic: 'download', t: 'ثبّت التطبيق', act: () => openInstall() },
        { k: 'suggest', ic: 'lightbulb', t: 'عندك اقتراح؟', act: () => openSuggestionModal() },
        { k: 'contact', ic: 'headset', t: 'تواصل مع المطوّر', act: () => import('./hub.js?v=130').then((m) => m.openContact()).catch(() => { window.open(`https://wa.me/${CONFIG.SUPPORT_WHATSAPP}`, '_blank', 'noopener'); }) },
        { k: 'logout', ic: 'logout', t: 'تسجيل الخروج', act: signOutFlow, danger: true }
    ].filter(Boolean);
    const here = pageKey();
    const m = document.createElement('div');
    m.id = 'tm-more';
    m.className = 'tm-sheet';
    m.innerHTML = `<div class="tm-sheet-panel" role="dialog" aria-modal="true" aria-label="المزيد">
        <div class="tm-sheet-grip" aria-hidden="true"></div>
        <div class="tm-sheet-head"><b>المزيد</b><button type="button" class="tm-sheet-x" data-x aria-label="قفل">${icon('x', { size: 18 })}</button></div>
        <nav class="tm-more-list">${items.map((it, i) => {
            const cur = it.href && (it.k === here || (it.k === 'settings' && here === 'settings'));
            const inner = `<span class="mi">${icon(it.ic, { size: 19 })}</span><span class="mt">${it.t}</span>`;
            return it.href
                ? `<a href="${it.href}" class="${cur ? 'is-cur' : ''}"${cur ? ' aria-current="page"' : ''}>${inner}</a>`
                : `<button type="button" data-i="${i}" class="${it.danger ? 'is-danger' : ''}">${inner}</button>`;
        }).join('')}</nav>
    </div>`;
    const close = () => { m.classList.remove('open'); setTimeout(() => m.remove(), 180); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    m.addEventListener('click', (e) => {
        if (e.target === m || e.target.closest('[data-x]')) { close(); return; }
        const b = e.target.closest('button[data-i]');
        if (b) { const it = items[Number(b.dataset.i)]; close(); setTimeout(() => it.act && it.act(), 60); }
    });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(m);
    requestAnimationFrame(() => m.classList.add('open'));
    setTimeout(() => { const f = m.querySelector('.tm-more-list a, .tm-more-list button'); if (f) f.focus({ preventScroll: true }); }, 60);
}

/**
 * صيغة عدد الأيام بالعربية الفصحى الصحيحة نحويًا
 */
export function daysLabel(n) {
    if (n <= 0) return '0 يوم';
    if (n === 1) return 'يوم واحد';
    if (n === 2) return 'يومان';
    if (n <= 10) return `${n} أيام`;
    return `${n} يومًا`;
}

/**
 * تحويل صف الاشتراك الخام (من /check-subscription) إلى حالة واضحة قابلة للاستخدام:
 * - يحسب الأيام المتبقية فعليًا من التاريخ (وليس فقط نص status)
 * - أي حالة نصية غير trial/active/none (مثل expired أو أي قيمة تُضبط يدويًا) تُعتبر مقفلة تلقائيًا
 */
export function computeSubscriptionState(sub) {
    const now = new Date();
    if (!sub || sub.status === 'none') {
        return { kind: 'none', locked: false, daysLeft: null };
    }
    if (sub.status === 'trial') {
        if (sub.trial_ends_at) {
            const daysLeft = Math.ceil((new Date(sub.trial_ends_at) - now) / 86400000);
            if (daysLeft > 0) return { kind: 'trial', locked: false, daysLeft };
            return { kind: 'trial', locked: true, daysLeft: 0, reason: 'trial_expired' };
        }
        return { kind: 'trial', locked: false, daysLeft: null };
    }
    if (sub.status === 'active') {
        // App Patch v2: زي السيرفر (plan-gate / tm_sub_locked): اللي اشترك وفترته المجانية لسه شغالة مش مقفول
        if (sub.trial_ends_at && new Date(sub.trial_ends_at) > now) return { kind: 'active', locked: false, daysLeft: Math.ceil((new Date(sub.trial_ends_at) - now) / 86400000) };
        if (sub.paid_until) {
            const daysLeft = Math.ceil((new Date(sub.paid_until) - now) / 86400000);
            if (daysLeft > 0) return { kind: 'active', locked: false, daysLeft };
            return { kind: 'active', locked: true, daysLeft: 0, reason: 'payment_expired' };
        }
        return { kind: 'active', locked: false, daysLeft: null };
    }
    // أي حالة أخرى (expired, cancelled, ...) تُقفَل افتراضيًا
    return { kind: sub.status, locked: true, daysLeft: 0, reason: 'inactive' };
}

const WHATSAPP_NUMBER = CONFIG.SUPPORT_WHATSAPP;

/** تاريخ نهاية الفترة المجانية للعرض — من trial_ends_at في قاعدة البيانات بس ('' لو مش موجود) */
export function trialEndLabel(sub) {
    try {
        if (sub && sub.trial_ends_at) {
            const d = new Date(sub.trial_ends_at);
            if (!Number.isNaN(d.getTime())) return Formatters.dayMonth(d);   // v53.11 (P2-3): نفس دالة التاريخ في كل البرنامج
        }
    } catch (e) { /* تجاهل */ }
    return '';
}
/** v53.11 (P0-2): جملة الفترة المجانية — نفس الجملة في اللوحة وصفحة الاشتراك */
export function freePeriodText(sub, where = 'dashboard') {
    const ended = sub && sub.status === 'trial' && sub.trial_ends_at && new Date(sub.trial_ends_at).getTime() < Date.now();
    if (ended) return 'انتهت التجربة — فعّل الباقة';
    const end = trialEndLabel(sub);
    if (!end) return `فترتك المجانية ${CONFIG.PRICING.FREE_DAYS || 30} يوم من يوم التسجيل`;
    return where === 'subscription'
        ? `مجاني لحد ${end}. بعد كده اختار باقتك — مفيش خصم من غير موافقتك.`
        : `حسابك مجاني لحد ${end}. بعد كده تختار باقتك، ومفيش أي خصم تلقائي.`;
}

async function enforceSubscriptionLock() {
    // App Patch v2: الاشتراك/الفترة المجانية خلصت = البرنامج بيقف بالكامل لحد التجديد.
    // المدرس بيتحوّل لصفحة الاشتراك بس (يدفع منها)، وjs/api.js بيمنع أي طلب تاني (قراءة أو حفظ).
    // الصفحات العامة (المصحف وغيرها) وصفحة الطالب بالرابط مش بتتأثر.
    if (window.__tmGuestOk) return;
    const onSubPage = /\/subscription(\.html)?\/?$/.test(window.location.pathname);
    try {
        const sub = await getSubscriptionCached();
        const state = computeSubscriptionState(sub);
        if (!state.locked) { window.__tmReadOnly = false; window.__tmLocked = false; return; }
        window.__tmLocked = true;
        window.__tmReadOnly = true;
        window.__tmReadOnlyReason = state.reason;
        if (!onSubPage) {
            window.location.replace(`subscription.html?locked=${encodeURIComponent(state.reason || 'inactive')}`);
            return;
        }
        showReadOnlyBar(state);
        watchUnlock();
    } catch (e) {
        // فشل التحقق (نت ضعيف) ليس سببًا لقفل التطبيق على المستخدم — تجاهل بصمت
    }
}

/** App Patch v2: على صفحة الاشتراك وهو مقفول: أول ما الاشتراك يتفعّل (دفع اتأكد) البرنامج يرجع يفتح لوحده */
let unlockTimer = null;
function watchUnlock() {
    if (unlockTimer) return;
    const check = async () => {
        try {
            try { sessionStorage.removeItem(SUB_CACHE_KEY); } catch (e) { /* تجاهل */ }
            const sub = await fetchSubscriptionNow();
            if (sub && !computeSubscriptionState(sub).locked) {
                clearInterval(unlockTimer); unlockTimer = null;
                window.__tmLocked = false; window.__tmReadOnly = false;
                try { const p = JSON.parse(localStorage.getItem('user_profile') || 'null'); if (p) { p.subscription = sub; localStorage.setItem('user_profile', JSON.stringify(p)); } } catch (e) { /* تجاهل */ }
                const bar = document.getElementById('tm-readonly-bar');
                if (bar) bar.innerHTML = `${icon('checkCircle', { size: 15 })}<span>اشتراكك اتفعّل ✅ البرنامج رجع يشتغل.</span><a href="dashboard.html">افتح البرنامج</a>`;
            }
        } catch (e) { /* نجرّب تاني */ }
    };
    unlockTimer = setInterval(check, 30000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && unlockTimer) check(); });
}

function showReadOnlyBar(state) {
    if (document.getElementById('tm-readonly-bar')) return;
    const bar = document.createElement('div');
    bar.id = 'tm-readonly-bar';
    bar.setAttribute('role', 'status');
    bar.innerHTML = `${icon('lock', { size: 15 })}
        <span>${state.reason === 'trial_expired' ? 'الفترة المجانية خلصت' : 'اشتراكك خلص'} — البرنامج واقف لحد ما تجدّد الاشتراك. بياناتك كلها محفوظة ومفيش حاجة هتتمسح.</span>`;
    document.body.prepend(bar);
}

/** نافذة الاشتراك (بتتفتح كمان من js/api.js لما المدرس يحاول يحفظ وهو في وضع القراءة فقط) */
export function openSubscribePrompt(reason) {
    if (document.getElementById('sub-lock-overlay')) return;
    const heading = reason === 'trial_expired' ? 'الفترة المجانية خلصت' : 'اشتراكك خلص';
    // v29.3: نفس أسعار صفحة الاشتراك (بالعرض لو شغال) + إيميل الحساب في الرسالة
    const options = [];
    CONFIG.PRICING.PLANS.forEach((p) => options.push({ planId: p.id, period: 'monthly', name: p.name, desc: p.desc }));
    if (annualAvailable()) { const pro = CONFIG.PRICING.PLANS.find((p) => p.id === 'pro'); if (pro) options.push({ planId: 'pro', period: 'annual', name: pro.name, desc: 'بتدفع مرة واحدة للسنة' }); }
    const plans = options.map((o) => {
        const pr = priceFor(o.planId, o.period);
        // v109: الدفع من جوه البرنامج (صفحة الاشتراك بتفتح نافذة الدفع على الباقة دي على طول)، وواتساب لو أرقام الدفع مش متسجلة
        const inApp = !!(CONFIG.PRICING.PAY && (CONFIG.PRICING.PAY.VODAFONE_CASH || CONFIG.PRICING.PAY.INSTAPAY_ADDRESS || CONFIG.PRICING.PAY.INSTAPAY_PHONE));
        return `<a href="${inApp ? `subscription.html?pay=${o.planId}&period=${o.period}` : waUrl(subscribeMessage({ planId: o.planId, period: o.period }))}" ${inApp ? '' : `data-sub-plan="${o.planId}" data-sub-period="${o.period}" target="_blank" rel="noopener"`} class="btn sub-lock-whatsapp${inApp ? ' sub-lock-pay' : ''}">
            <span>${icon(inApp ? 'creditCard' : 'messageCircle', { size: 16 })} ${o.name}${o.period === 'annual' ? ' سنوي' : ''} · ${pr.price} جنيه ${o.period === 'annual' ? 'للسنة' : 'في الشهر'}${pr.offer ? ' 🎁' : ''}</span><small>${pr.offer && pr.note ? pr.note : o.desc}</small></a>`;
    }).join('');
    const overlay = document.createElement('div');
    overlay.id = 'sub-lock-overlay';
    overlay.innerHTML = `
        <div class="sub-lock-card" role="dialog" aria-modal="true" aria-label="${heading}">
            <div class="sub-lock-icon">${icon('lock', { size: 26 })}</div>
            <h2>${heading}</h2>
            <p class="sub-lock-reassure">${icon('checkCircle', { size: 15 })} كل طلابك وحصصك محفوظة، ومفيش حاجة اتمسحت.</p>
            <p class="sub-lock-desc">البرنامج واقف لحد التجديد. اختار باقتك وهيرجع يشتغل أول ما الدفع يتأكد.</p>
            <div class="sub-lock-plans">${plans}</div>
            ${CONFIG.PRICING.PAY && (CONFIG.PRICING.PAY.VODAFONE_CASH || CONFIG.PRICING.PAY.INSTAPAY_ADDRESS) ? `<p class="sub-lock-desc" style="margin:.6rem 0 0;font-size:.85rem">بتدفع بفودافون كاش أو إنستاباي من جوه البرنامج<br><a href="${waUrl('أهلًا، عايز أشترك في Teachers Manager')}" target="_blank" rel="noopener" style="display:inline-block;padding:.4rem;min-height:36px">أو كلّمنا على واتساب</a></p>` : ''}
            <button type="button" class="sub-lock-link" id="sub-lock-view">مش دلوقتي</button>
        </div>`;
    document.body.appendChild(overlay);
    currentUserInfo().then((u) => {
        overlay.querySelectorAll('[data-sub-plan]').forEach((a) => { a.href = waUrl(subscribeMessage({ planId: a.dataset.subPlan, period: a.dataset.subPeriod, email: u.email, name: u.name })); });
    }).catch(() => { /* تجاهل */ });
    const close = () => { overlay.remove(); document.body.style.overflow = ''; };
    document.getElementById('sub-lock-view').addEventListener('click', close);
    overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) close(); });
}
window.tmOpenSubscribePrompt = openSubscribePrompt;

/**
 * بانر حالة الاشتراك/التجربة المجانية — مكان ثابت في بداية البرنامج (أعلى لوحة التحكم)
 * بدلاً من ظهوره داخل السايدبار (كان يختفي على الموبايل ويسبب مشاكل تصميم).
 * يُستدعى مرة واحدة من dashboard.html فقط.
 */
export async function renderTrialBanner(containerId = 'trial-banner-root', { progress = '' } = {}) {
    const root = document.getElementById(containerId);
    if (!root) return;
    try {
        const sub = await getSubscriptionCached();
        const state = computeSubscriptionState(sub);

        // وضع "قراءة فقط" (enforceSubscriptionLock) بيعرض شريطه الخاص فوق الصفحة
        root.classList.remove('tm-urgent');
        if (state.locked) { root.innerHTML = ''; return; }

        // v112: آخر 3 أيام (تجربة أو اشتراك): تذكير واضح بيظهر لكل المدرسين حتى اللي لسه في أول خطوة
        if (await renderRenewBanner(root, sub, state)) return;
        if (await renderRenewedBanner(root, sub, state)) return;

        if (state.kind === 'trial' && state.daysLeft !== null) {
            // v35.3: لحد آخر 7 أيام البانر سطر صغير (كان بياخد ربع الشاشة على الموبايل)
            root.innerHTML = `
                <div class="trial-banner ${state.daysLeft > 7 ? 'compact' : ''}">
                    <div class="trial-banner-icon">${icon('sparkles', { size: 20 })}</div>
                    <div class="trial-banner-text">
                        <strong>${escapeBannerText(freePeriodText(sub, 'dashboard'))}</strong>
                        ${progress ? `<span>${escapeBannerText(progress)}</span>` : ''}
                    </div>
                    <a href="subscription.html" class="btn trial-banner-btn">${state.daysLeft > 14 ? 'الباقات' : 'احجز سعرك'}</a>
                </div>
            `;
        } else if (state.kind === 'active' && state.daysLeft !== null && state.daysLeft <= 5) {
            // تذكير بقرب انتهاء الاشتراك المدفوع (5 أيام أو أقل)
            root.innerHTML = `
                <div class="trial-banner">
                    <div class="trial-banner-icon">${icon('clock', { size: 20 })}</div>
                    <div class="trial-banner-text">
                        <strong>اشتراكك على وشك الانتهاء</strong>
                        <span>متبقٍ ${daysLabel(state.daysLeft)} على نهاية اشتراكك الحالي.</span>
                    </div>
                    <a href="subscription.html" class="btn trial-banner-btn">تجديد الاشتراك</a>
                </div>
            `;
        } else {
            root.innerHTML = '';
        }
    } catch (e) {
        root.innerHTML = '';
    }
}

/** التجديد/الدفع اتأكد في آخر 3 أيام: تأكيد واضح أول اللوحة لحد ما المدرس يقفله */
async function renderRenewedBanner(root, sub, state) {
    if (state.kind !== 'active') return false;
    const KEY = 'tm_renewed_seen_v1';
    try {
        const pm = await import('./pay-manual.js?v=130');
        await Promise.race([pm.loadMyRequests(), new Promise((r) => setTimeout(r, 6000))]);
        const req = pm.recentApproval();
        if (!req || localStorage.getItem(KEY) === req.id) return false;
        const text = pm.approvedPeriodText(req, sub);
        root.classList.add('tm-urgent');
        root.innerHTML = `
            <div class="trial-banner tm-renew tm-renew-wait" role="status">
                <div class="trial-banner-icon">${icon('checkCircle', { size: 20 })}</div>
                <div class="trial-banner-text">
                    <strong>وصلنا تحويلك واشتراكك ${text.includes('الحالي') ? 'اتجدّد' : 'اتفعّل'} ✓</strong>
                    <span>${escapeBannerText(text)}</span>
                </div>
                <button type="button" class="btn trial-banner-btn">تمام</button>
            </div>`;
        root.querySelector('button').addEventListener('click', () => {
            try { localStorage.setItem(KEY, req.id); } catch (e) { /* تجاهل */ }
            root.classList.remove('tm-urgent'); root.innerHTML = '';
        });
        return true;
    } catch (e) { return false; }
}

const RENEW_DAYS = 3;
/** الفرق بالأيام بين النهارده ويوم الانتهاء (بالتاريخ المحلي): 0 = النهارده، 1 = بكرة */
function calendarDaysUntil(ts) {
    const a = new Date(); a.setHours(0, 0, 0, 0);
    const b = new Date(ts); b.setHours(0, 0, 0, 0);
    return Math.round((b - a) / 86400000);
}
function whenText(d) {
    if (d <= 0) return 'النهارده';
    if (d === 1) return 'بكرة';
    if (d === 2) return 'بعد يومين';
    return `بعد ${d} أيام`;
}
/**
 * v112: تذكير الدفع في آخر 3 أيام. مابيظهرش لأعضاء الأكاديمية (الأكاديمية هي اللي بتدفع)
 * ولا لو المدرس بعت طلب دفع لسه بيتراجع (دفع خلاص ومستني التأكيد).
 * @returns {Promise<boolean>} true لو البانر اتعرض
 */
async function renderRenewBanner(root, sub, state) {
    if (!sub || state.daysLeft === null || state.daysLeft > RENEW_DAYS) return false;
    const trial = state.kind === 'trial';
    if (!trial && state.kind !== 'active') return false;
    if (!trial && sub.trial_ends_at && Date.parse(sub.trial_ends_at) > Date.now()) return false;   // دفع بدري والتجربة لسه شغالة
    const end = Date.parse(trial ? sub.trial_ends_at : sub.paid_until);
    if (Number.isNaN(end)) return false;
    try {
        const { readAcademy } = await import('./academy-nav.js?v=130');
        const c = readAcademy();
        if (c && c.m && c.m.academy) return false;
    } catch (e) { /* نكمّل */ }
    let pendingReq = false;
    try {
        const pm = await import('./pay-manual.js?v=130');
        const reqs = await Promise.race([pm.loadMyRequests(), new Promise((r) => setTimeout(() => r(null), 6000))]);
        pendingReq = Array.isArray(reqs) && reqs.some((x) => x.status === 'pending');
    } catch (e) { /* نكمّل من غير */ }
    const when = whenText(calendarDaysUntil(end));
    root.classList.add('tm-urgent');
    if (pendingReq) {
        root.innerHTML = `
            <div class="trial-banner tm-renew tm-renew-wait" role="status">
                <div class="trial-banner-icon">${icon('clock', { size: 20 })}</div>
                <div class="trial-banner-text">
                    <strong>طلب الدفع بتاعك بيتراجع</strong>
                    <span>أول ما يتأكد، اشتراكك هيتفعّل لوحده ومش محتاج تعمل حاجة تانية.</span>
                </div>
                <a href="subscription.html" class="btn trial-banner-btn">التفاصيل</a>
            </div>`;
        return true;
    }
    root.innerHTML = `
        <div class="trial-banner tm-renew" role="status">
            <div class="trial-banner-icon">${icon('clock', { size: 20 })}</div>
            <div class="trial-banner-text">
                <strong>${trial ? 'الفترة المجانية بتخلص' : 'اشتراكك بيخلص'} ${when}</strong>
                <span>ادفع في دقيقة بفودافون كاش أو إنستاباي. كل طلابك وحصصك محفوظة.</span>
            </div>
            <a href="subscription.html?src=renew_banner" class="btn trial-banner-btn">${trial ? 'اختار باقتك' : 'جدّد دلوقتي'}</a>
        </div>`;
    return true;
}

// ------------------------------------------------------------------ v27: زرار "ثبّت التطبيق" (js/pwa-install.js)
function appInstalled() {
    try {
        return window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: minimal-ui)').matches
            || window.navigator.standalone === true;
    } catch (e) { return false; }
}
function syncInstallEntries() {
    const installed = (window.tmInstall && window.tmInstall.isInstalled) ? window.tmInstall.isInstalled() : appInstalled();
    document.querySelectorAll('.tm-install-entry').forEach((el) => { el.hidden = installed; });
}
function openInstall() {
    if (window.tmInstall) window.tmInstall.open();
    else window.addEventListener('tm:install-state', () => window.tmInstall && window.tmInstall.open(), { once: true });
}
window.addEventListener('tm:install-state', syncInstallEntries);

function escapeBannerText(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/**
 * الهيدر العلوي الموحّد (ترحيب + بحث + إشعارات + صورة المستخدم)
 */
export function renderTopHeader({ title = '', subtitle = '', showSearch = false, pageName = '', level = 1 } = {}) {
    const root = document.getElementById('top-header-root');
    if (!root) return;

    // v53.11 (P1-4): عنوان h1 واحد في كل صفحة باسمها. لو العنوان الظاهر تحية (الرئيسية) اسم الصفحة بيبقى h1 مخفي للقارئ الصوتي
    root.innerHTML = `
        <header class="top-header">
            <div class="greeting">
                ${pageName ? `<h1 class="sr-only">${pageName}</h1><div class="tm-h-title" aria-hidden="true">${title}</div>` : (level === 2 ? `<h2>${title}</h2>` : `<h1>${title}</h1>`)}
                <p>${subtitle}</p>
            </div>
            <div class="top-header-right">
                ${showSearch ? `
                <div class="search-box">
                    <span class="icon">${icon('search', { size: 16 })}</span>
                    <input type="text" id="global-search" placeholder="ابحث عن طالب...">
                </div>` : ''}
                <button type="button" class="bell-btn header-search" id="header-search" title="ابحث في البرنامج (Ctrl+K)" aria-label="ابحث عن طالب أو ميزة في البرنامج">${icon('search', { size: 18 })}</button>
                <button type="button" class="bell-btn header-contact" id="header-contact" title="تواصل مع المطوّر" aria-label="تواصل مع المطوّر">
                    ${icon('headset', { size: 18 })}<span>تواصل</span>
                </button>
                <button type="button" class="bell-btn" id="header-bell" title="الإشعارات" aria-label="الإشعارات">
                    ${icon('bell', { size: 18 })}
                </button>
                <a class="bell-btn header-help" href="learn.html" title="الشروحات" aria-label="فيديوهات الشرح">${icon('play', { size: 16 })}</a>
                <a class="header-avatar" href="settings.html" title="حسابك والإعدادات" aria-label="حسابك والإعدادات">
                    <div class="avatar-fallback" id="header-avatar-fallback">؟</div>
                    <div>
                        <p class="name" id="header-user-name">...</p>
                        <p class="role">معلم</p>
                    </div>
                </a>
            </div>
        </header>
    `;

    // v45: البحث في البرنامج كله (طلاب + مزايا + شروحات)
    // الرئيسية فيها خانة بحث كبيرة، فعلى الموبايل مش محتاجين الزرار (والترحيب ياخد مساحته)
    if (document.getElementById('dash-search')) document.getElementById('header-search').classList.add('hs-has-box');
    document.getElementById('header-search').addEventListener('click', () => {
        import('./feature-search.js?v=130').then((m) => m.openSearch()).catch(() => { /* تجاهل */ });
    });
    import('./feature-search.js?v=130').then((m) => m.installSearchKeys()).catch(() => { /* تجاهل */ });
    document.getElementById('header-contact').addEventListener('click', () => {
        import('./hub.js?v=130').then((m) => m.openContact()).catch(() => { window.open(`https://wa.me/${CONFIG.SUPPORT_WHATSAPP}`, '_blank', 'noopener'); });
    });

    if (showSearch) {
        const searchInput = document.getElementById('global-search');
        searchInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && searchInput.value.trim()) {
                window.location.href = `students.html?search=${encodeURIComponent(searchInput.value.trim())}`;
            }
        });
    }

    loadHeaderProfile();

    // v29.5: حالة النت + تذكير الحصص من على الجهاز (بيشتغل من غير نت)
    whenActive(startBackground);
}

// v34: المهام اللي في الخلفية بتبدأ واحدة ورا التانية بعد ما الصفحة تترسم (مش كلها في نفس اللحظة):
// على الموبايلات الضعيفة ده كان بيعلّق التطبيق أول ما يفتح
function idle(fn, t) { if ('requestIdleCallback' in window) requestIdleCallback(() => fn(), { timeout: t }); else setTimeout(fn, Math.min(t, 1500)); }
function startBackground() {
    // v119: جرس التذكير لازم يتفتح مع أول لمسة في الصفحة (المتصفح بيمنع الصوت قبلها)
    import('./alert-sound.js?v=130').then((m) => m.armAlertSound()).catch(() => { /* تجاهل */ });
    import('./net-status.js?v=130').then((m) => m.initNetStatus()).catch(() => { /* تجاهل */ });
    idle(() => {
    // v29.7: الوقت الصح من السيرفر (لو ساعة الجهاز غلط التذكيرات وتاريخ الحصص بيمشوا على الوقت الحقيقي)
    import('./server-time.js?v=130').then((m) => m.initServerTime()).catch(() => { /* تجاهل */ });
    // v54.3: توقيت المدرس (لو برة مصر) ← الجهاز + السيرفر (التذكيرات وصفحة الطالب بتمشي عليه)
    import('./teacher-tz.js?v=130').then((m) => m.syncTeacherTz()).catch(() => { /* تجاهل */ });
    // v30: مزامنة لحظية بين أجهزة نفس المدرس (حصة اتسجلت على اللابتوب ← الموبايل يتحدّث فورًا)
    }, 1500);
    idle(() => import('./realtime-sync.js?v=130').then((m) => m.initRealtimeSync()).catch(() => { /* تجاهل */ }), 2500);
    const startReminders = () => import('./local-reminders.js?v=130').then((m) => m.initLocalReminders()).catch(() => { /* تجاهل */ });
    idle(startReminders, 3500);

    // تفعيل إشعارات Push (تذكير الحصص اليومي) - مرة واحدة بعد رسم الهيدر
    // عشان زرار الجرس (header-bell) يكون موجود في الصفحة قبل ما نربطه بالحدث
    initPushNotifications();
}

async function loadHeaderProfile() {
    try {
        const session = await Auth.getSession();
        if (!session) return;
        // من الذاكرة المؤقتة لو موجودة (بدل طلب n8n تاني في كل صفحة)
        const profile = Auth.cachedProfile(session.user && session.user.id) || await Auth.bootstrapSession();
        // v28: الحساب مجدول للحذف؟ نعرض "رجّع حسابي" قبل أي حاجة
        if (profile && profile.deletion_scheduled_for) {
            try { const m = await import('./account-delete.js?v=130'); m.showDeletionScheduledGate(profile); } catch (e) { /* تجاهل */ }
        }
        const nameEl = document.getElementById('header-user-name');
        const avatarEl = document.getElementById('header-avatar-fallback');
        if (profile && nameEl) {
            nameEl.textContent = profile.name || 'معلم';
            avatarEl.textContent = (profile.name || '؟').trim().charAt(0);
        }
        saveShellHeader();
    } catch (e) {
        // تجاهل بصمت - الهيدر يظل بقيمة افتراضية
    }
}
