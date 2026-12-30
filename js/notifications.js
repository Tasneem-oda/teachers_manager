/**
 * notifications.js - إشعارات Push (تذكير يومي بحصص اليوم) + مركز الإشعارات
 * ============================================================================
 * الملف ده فيه جزءين مستقلّين عن بعض:
 *
 * 1) إشعارات Push عبر OneSignal (تصل حتى لو التطبيق مقفول تمامًا):
 *    - بنستخدم خدمة OneSignal عشان تتكفّل بكل التعقيد التقني لإشعارات
 *      Push في المتصفح (Service Worker خاص بيها، مفاتيح VAPID، تخزين
 *      الاشتراكات...)، فمحتاجناش نبني أي حاجة من الصفر.
 *    - كل معلّم بعد ما يسجّل دخوله، بنربط جهازه/متصفحه بمعرّفه الموحّد
 *      (external_id = نفس UUID بتاعه في Supabase/قاعدة البيانات) عن طريق
 *      OneSignal.login(teacherId).
 *    - الإشعار الفعلي (تذكير الحصص اليومي) بيتبعت من workflow مجدول في n8n
 *      (شوف n8n/send-daily-lesson-notifications.json) بيستدعي REST API بتاع
 *      OneSignal مباشرة - مفيش أي كود هنا بيبعت الإشعار نفسه.
 *    - ملحوظة مهمة (إصلاح): OneSignal بقى بيستخدم نفس ملف sw.js بدل ما يسجّل
 *      ملفه الخاص (OneSignalSDKWorker.js) على نفس الـ scope - شوف التعليق
 *      الطويل في sw.js وفي initAndLinkTeacher() تحت لتفاصيل المشكلة والحل.
 *
 * 2) مركز الإشعارات (نافذة زر الجرس 🔔 في الهيدر):
 *    - سجل دائم لإشعارات كل معلّم مخزّن في جدول teachers_manager.notifications
 *      (شوف n8n/NOTIFICATIONS_DB_MIGRATION.sql)، مستقل تمامًا عن حالة تفعيل
 *      إشعارات Push أو إذن المتصفح - بيشتغل حتى لو المعلم رفض إذن الإشعارات.
 *    - نفس workflow الإشعار اليومي (n8n/send-daily-lesson-notifications.json)
 *      بيحفظ نسخة من كل إشعار في الجدول ده، وبينضف الإشعارات المقروءة
 *      اللي عدى عليها أكتر من 30 يوم تلقائيًا كل صباح.
 *    - الضغط على الجرس بيفتح نافذة منسدلة فيها تبويبين: "غير مقروءة" و"مقروءة".
 *
 * ملحوظة: لازم تحط الـ ONESIGNAL_APP_ID الحقيقي في js/config.js (تحت
 * CONFIG.PUSH_NOTIFICATIONS.ONESIGNAL_APP_ID) عشان جزء الـ Push يشتغل، ولازم
 * تستورد n8n/get-notifications.json و n8n/mark-notifications-read.json
 * وتنفّذ n8n/NOTIFICATIONS_DB_MIGRATION.sql عشان جزء مركز الإشعارات يشتغل.
 * كل جزء بيفشل بصمت (من غير ما يكسر باقي الصفحة) لو لسه معمولش الإعداد بتاعه.
 * ============================================================================
 */
import { CONFIG } from './config.js?v=131';
import { Auth } from './auth.js?v=131';
import { api } from './api.js?v=131';
import { ErrorHandler } from './utils.js?v=131';

const PROMPT_DISMISS_KEY = 'tm_notif_prompt_dismissed';
const BADGE_CACHE_KEY = 'tm_notif_badge_cache_v1';
const BADGE_CACHE_TTL_MS = 45 * 1000; // 45 ثانية - يقلل عدد نداءات get-notifications عند التنقل السريع بين الصفحات

// مرجع لزر الجرس الحالي في الصفحة + حالة النافذة المنسدلة + آخر بيانات تم تحميلها
let bellEl = null;
let panelOpen = false;
let activeTab = 'unread';
let cache = { unread: [], read: [] };

/**
 * إضافة دالة لقائمة انتظار OneSignal (OneSignalDeferred) - طريقة OneSignal
 * الرسمية لتنفيذ كود بعد ما الـ SDK بتاعها يخلّص تحميل، بدل ما نستنى
 * إحنا يدويًا بـ setTimeout أو ما شابه
 */
function runWhenOneSignalReady(fn) {
    window.OneSignalDeferred = window.OneSignalDeferred || [];
    window.OneSignalDeferred.push(fn);
}

/**
 * تحميل مكتبة OneSignal من الـ CDN بتاعها مرة واحدة بس لكل صفحة
 * (بدل ما نضطر نضيف تاج <script> يدويًا في كل صفحة HTML على حدة)
 */
function loadOneSignalSdk() {
    if (document.getElementById('onesignal-sdk')) return; // محمّلة بالفعل
    const script = document.createElement('script');
    script.id = 'onesignal-sdk';
    // ملحوظة مهمة: الرابط ده هو رابط النسخة الحالية v16 من SDK بتاع OneSignal.
    // الرابط القديم (cdn.onesignal.com/sdks/OneSignalSDK.js) بقى "stub" قديم
    // مالوش علاقة بـ window.OneSignalDeferred، فكان بيخلي كل استدعاءاتنا
    // (init/login/requestPermission) تتحط في الطابور من غير ما تتنفذ أبدًا،
    // من غير أي خطأ ظاهر في الـ console - وده اللي كان بيمنع ظهور نافذة
    // إذن الإشعارات للمستخدم تمامًا.
    script.src = 'https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js';
    script.defer = true;
    document.head.appendChild(script);
}

/** v115 (P0-4): الإشعارات بتشتغل على الدومين الرسمي بس (OneSignal بيرفض أي دومين تاني) */
export const PUSH_HOST_MSG = 'الإشعارات بتشتغل على الدومين الرسمي بس. جرّبها هناك.';
export function pushHostSupported() {
    const hosts = (CONFIG.PUSH_NOTIFICATIONS && CONFIG.PUSH_NOTIFICATIONS.OFFICIAL_HOSTS) || [];
    return !hosts.length || hosts.includes(location.hostname);
}

/**
 * تهيئة OneSignal وربط الجهاز الحالي بمعرّف المعلم المسجّل دخوله
 */
async function initAndLinkTeacher() {
    if (!pushHostSupported()) return null;
    const appId = CONFIG.PUSH_NOTIFICATIONS?.ONESIGNAL_APP_ID;
    if (!appId || appId === 'REPLACE_WITH_YOUR_ONESIGNAL_APP_ID') {
        // لسه محدّش حط الـ App ID الحقيقي - منعملش حاجة عشان منطلعش أخطاء
        // في الـ console للمستخدم النهائي
        return null;
    }

    const session = await Auth.getSession();
    if (!session || !session.user) return null;
    const teacherId = session.user.id;
    window.__tmTeacherId = teacherId;   // v92: push-health بيتأكد إن الجهاز مربوط بنفس الحساب

    loadOneSignalSdk();

    runWhenOneSignalReady(async (OneSignal) => {
        // إصلاح "[M] No SW registration for postMessage": ده race condition
        // كلاسيكي - أول مرة يتسجل فيها Service Worker (sw.js عبر
        // js/pwa-install.js)، الصفحة الحالية مش بتبقى تحت سيطرته فورًا إلا
        // بعد ما event 'activate' يخلّص تمامًا (اللي فيه self.clients.claim()
        // في sw.js). لو OneSignal.init() اتنادى قبل ما ده يحصل، بيحاول
        // يبعت postMessage لـ Service Worker لسه مش "متحكم" في الصفحة،
        // فبتظهر الرسالة دي. بننتظر هنا navigator.serviceWorker.ready -
        // اللي بيتأكد إن فيه Service Worker نشط وبيتحكم في الصفحة فعليًا -
        // قبل ما نكمل، عشان نضمن إن OneSignal يلاقي التسجيل جاهز من أول مرة.
        if ('serviceWorker' in navigator) {
            try { await navigator.serviceWorker.ready; } catch (e) { /* تجاهل */ }
        }

        await OneSignal.init({
            appId,
            // إصلاح مهم: بنقول لـ OneSignal تستخدم sw.js (نفس ملف الـ Service
            // Worker اللي بيسجّله js/pwa-install.js لتثبيت الـ PWA) بدل ما
            // تسجّل ملفها الافتراضي (OneSignalSDKWorker.js) في نفس الـ scope.
            // لو سابنا الإعداد الافتراضي، كان بيحصل تعارض: تسجيلين مختلفين
            // بيحاولوا يسيطروا على نفس الـ scope ("/")، وكان sw.js (بسبب
            // skipWaiting/clients.claim) بيستبدل تسجيل OneSignal ويلغي
            // اشتراك الإشعارات بصمت - وده كان السبب الفعلي وراء عدم ظهور
            // الإشعار اليومي غير لو التطبيق مفتوح وقت وصوله بالظبط.
            // sw.js دلوقتي فيه importScripts لكود OneSignal بالإضافة لكوده
            // الأصلي، فأصبح ملف واحد بيغطي الوظيفتين. راجع التعليق الكامل
            // أعلى sw.js لتفاصيل أكتر.
            serviceWorkerPath: 'sw.js',
            serviceWorkerParam: { scope: '/' },
            // v53.10: نافذة OneSignal الجاهزة كانت بتطلع بالإنجليزي («Subscribe / Later») فوق نافذتنا العربي:
            // بنقفل الطلب التلقائي (البرنامج بيطلب بنفسه بالعربي)، ولو ظهرت لأي سبب تبقى عربي
            promptOptions: {
                autoPrompt: false,
                slidedown: { prompts: [{ type: 'push', autoPrompt: false, text: { actionMessage: 'فعّل تنبيهات Teachers Manager عشان يوصلك تنبيه قبل كل حصة', acceptButton: 'فعّل', cancelButton: 'بعدين' } }] }
            },
            notifyButton: { enable: false },
            welcomeNotification: { disable: false, title: 'Teachers Manager', message: 'تمام! التنبيهات اشتغلت ✓' }
        });
        // ربط هذا المتصفح/الجهاز بمعرّف المعلم الموحّد، عشان نقدر نستهدفه
        // بالإشعار اليومي من n8n لاحقًا بنفس الـ UUID المستخدم في باقي النظام
        await OneSignal.login(teacherId);
        // v30: الإذن متاح بس الاشتراك واقع (اتمسح مع تحديث المتصفح / Service Worker قديم / مسح بيانات): نصلّحه بهدوء
        try {
            const ps = OneSignal.User && OneSignal.User.PushSubscription;
            if (ps && 'Notification' in window && Notification.permission === 'granted' && !ps.optedIn && typeof ps.optIn === 'function') {
                await ps.optIn();
            }
            // v32: لو الاشتراك اتغيّر بعدين (اتلغى/رجع) السيرفر يعرف على طول
            if (ps && typeof ps.addEventListener === 'function') {
                ps.addEventListener('change', () => {
                    import('./push-health.js?v=131').then(async (m) => m.reportPushStatus(await m.checkPushHealth())).catch(() => { /* تجاهل */ });
                });
            }
        } catch (e) { /* تجاهل */ }
        // v28: لو البرنامج مفتوح وقت التذكير والمدرس مختار "بصوت": جرس من البرنامج نفسه + اهتزاز
        try {
            OneSignal.Notifications.addEventListener('foregroundWillDisplay', (event) => {
                try {
                    const n = event && event.notification;
                    const data = (n && (n.additionalData || n.data)) || {};
                    // v29.5: البرنامج مفتوح والتذكير ظهر على الشاشة من الجهاز نفسه (js/local-reminders.js): مانكررهوش كإشعار
                    if (data.kind === 'lesson_reminder' && window.__tmLocalReminders && window.__tmLocalReminders.active()) {
                        try { event.preventDefault(); } catch (e) { /* تجاهل */ }
                        try { window.__tmLocalReminders.check(); } catch (e) { /* تجاهل */ }
                        return;
                    }
                    // v129: نفس الفكرة لتذكير الموعد الشخصي (بس لو الموعد ده محفوظ على الجهاز، غير كده الإشعار يظهر عادي)
                    if (data.kind === 'event_reminder' && window.__tmLocalReminders && window.__tmLocalReminders.hasEvent(data.ref)) {
                        try { event.preventDefault(); } catch (e) { /* تجاهل */ }
                        try { window.__tmLocalReminders.check(); } catch (e) { /* تجاهل */ }
                        return;
                    }
                    if (data.tm_sound === true || data.tm_sound === 'true') {
                        import('./alert-sound.js?v=131').then((m) => m.playReminderSound()).catch(() => { /* تجاهل */ });
                    }
                } catch (e) { /* تجاهل */ }
            });
        } catch (e) { /* نسخة SDK قديمة */ }
    });

    return teacherId;
}

/**
 * بناء بانر بسيط (بنفس أسلوب بانر تثبيت التطبيق) بيسأل المعلم إذا كان
 * عايز يفعّل إشعارات تذكير الحصص اليومية
 */
// v53.3: تذكير تفعيل التنبيهات أول ما المدرس يفتح البرنامج (كل مرة يفتحه لحد ما يفعّلها)
//  - default : زرار «فعّل التنبيهات» (الإذن بيتطلب جوه الضغطة نفسها)
//  - ios     : آيفون من Safari: لازم البرنامج يتثبّت على الشاشة الرئيسية الأول ← شرح التثبيت
//  - denied  : التنبيهات مقفولة من المتصفح ← إزاي يفتحها (مرة في اليوم بس)
const PAGE_NAME = () => (location.pathname.split('/').pop() || 'dashboard').replace(/\.html$/, '') || 'dashboard';
const NO_PROMPT_PAGES = /^(lesson|group-lesson|login|signup|reset-password|index|mushaf|reader|play|kids-tafsir|kids-cards|privacy|terms)$/;
function promptKind() {
    // v92: متصفح فيسبوك/ماسنجر...: مفيش إشعارات أصلًا ← «افتح في Chrome/Safari» (بيتعرض من push-health)
    if (/FBAN|FBAV|FB_IAB|FBIOS|FB4A|Messenger|Instagram|musical_ly|TikTok|BytedanceWebview|Snapchat|; wv\)/i.test(navigator.userAgent || '')) return null;
    const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
    if (!('Notification' in window)) return ios && !standalone ? 'ios' : null;
    if (Notification.permission === 'granted') return null;
    if (Notification.permission === 'denied') {
        try { if (localStorage.getItem('tm_notif_denied_day') === new Date().toDateString()) return null; } catch (e) { /* تجاهل */ }
        return 'denied';
    }
    return 'default';
}
const OB_WAIT_MAX = 20;
let obWaitTries = 0;
let guideWaitTries = 0;   // App Patch v3
// كارت البداية/الاحتفال اتقفل ← نعرض البانر على طول (بعد لحظة عشان كارت الإرشاد اللي بعده يلحق يتحسب)
window.addEventListener('tm:guide-free', () => { setTimeout(showEnablePrompt, 1200); });
function showEnablePrompt() {
    if (document.getElementById('tm-notif-banner')) return;
    if (NO_PROMPT_PAGES.test(PAGE_NAME())) return;   // مانقاطعش الحصة نفسها
    // v53.11 (P0-1): بانر التنبيهات بعد أول حصة محفوظة بس (العلامة دي بتتكتب من عدد الحصص في قاعدة البيانات أو بعد حفظ حصة)
    // v92: التذكير لكل المدرسين (اللي إشعاراتهم واقفة يرجعوا يفعّلوها)، بس مش فوق كارت خطوات البداية (فيه خطوة الإشعارات)
    // v115 (P0-2): الكارت ممكن يتقفل في نفس الجلسة ← نحاول تاني كل 15 ثانية (بحد أقصى) بدل ما نستنى ريفريش
    if (document.querySelector('.ob-card')) {
        if (obWaitTries < OB_WAIT_MAX) { obWaitTries += 1; setTimeout(showEnablePrompt, 15000); }
        return;
    }
    // v106: الرئيسية لسه بتحمّل خطوات البداية ← نستنى عشان مايظهروش الاتنين مع بعض
    if (document.getElementById('onboarding-root') && document.body.dataset.obReady !== '1') { setTimeout(showEnablePrompt, 3000); return; }
    // v106: رسالة إرشاد واحدة في المرة: كارت التذكير/الإرشاد ظاهر ← نستنى
    // App Patch v3: بيانات الإشعارات (المونيتور) بيّنت إن 73% من المدرسين النشطين عمرهم ما وافقوا على الإذن، والبانر كان بيستنى
    // من غير حد ورا كروت الإرشاد/التذكير اللي ممكن تفضل ظاهرة الجلسة كلها ← بنستنى 3 مرات بس (دقيقة) وبعدين يظهر
    if (document.querySelector('#tm-push-fix') || (document.querySelector('.rm-card, .gd-card, .tip-bubble') && guideWaitTries < 3)) { guideWaitTries += 1; setTimeout(showEnablePrompt, 20000); return; }

    try {
        // v106: «بعدين» بيتحفظ على الجهاز (مش التاب بس) ويرجع بعد 7 أيام — الجرس فيه قسم التنبيهات طول الوقت
        const later = Number(localStorage.getItem(PROMPT_DISMISS_KEY) || 0);
        if (later && Date.now() - later < 2 * 86400000) return;   // App Patch v3: «بعدين» بيرجع بعد يومين (كان 7)
    } catch (e) { /* تجاهل */ }
    // رسالة إرشاد واحدة بس في المرة: لو فيه نافذة أو كارت خطوة ظاهر نستنى شوية
    if (document.querySelector('.modal.active, .tm-confirm, .onb-welcome, #tm-welcome, .tm-sheet')) { setTimeout(showEnablePrompt, 8000); return; }
    if (!pushHostSupported()) return;   // v115: رابط الاختبار ← مفيش بانر بزرار مش هيشتغل
    const kind = promptKind();
    if (!kind) return;

    if (!document.getElementById('tm-notif-banner-style')) {
        const style = document.createElement('style');
        style.id = 'tm-notif-banner-style';
        style.textContent = `
            #tm-notif-banner {
                position: fixed;
                inset-inline: 0;
                bottom: 0;
                /* أقل من النوافذ المنبثقة (1000) وعارض الكتاب (9000) عشان مايغطيش زر الشات ولا حقل الكتابة */
                z-index: 899;
                display: flex;
                align-items: center;
                gap: 0.75rem;
                background: var(--card-bg, #FFFFFF);
                border-top: 1px solid var(--border, #E7E1E8);
                box-shadow: 0 -4px 16px rgba(0,0,0,0.08);
                padding: 0.85rem 1rem calc(0.85rem + env(safe-area-inset-bottom, 0px));
                font-family: 'IBM Plex Sans Arabic', Tahoma, Arial, sans-serif;
                direction: rtl;
                animation: tm-notif-slide-up 0.3s ease-out;
            }
            /* بانر واحد بس في نفس الوقت: لو بانر تثبيت التطبيق ظاهر، بانر الإشعارات بيستنى لحد ما يتقفل */
            /* v53.5: تفعيل التنبيهات أهم من بانر التثبيت: لو الاتنين ظاهرين، بانر التثبيت يستنى */
            body:has(#tm-notif-banner) #tm-install-banner { display: none !important; }
            @media (max-width: 900px) {
                body:has(.sidebar) #tm-notif-banner {
                    bottom: calc(62px + env(safe-area-inset-bottom, 0px));
                    padding-bottom: 0.85rem;
                }
            }
            @keyframes tm-notif-slide-up {
                from { transform: translateY(100%); opacity: 0; }
                to { transform: translateY(0); opacity: 1; }
            }
            #tm-notif-banner .tm-notif-icon {
                width: 40px; height: 40px; border-radius: 50%; flex-shrink: 0;
                background: var(--bg-secondary, #F5F3F0); color: var(--primary, #4B3A5A);
                display: flex; align-items: center; justify-content: center;
            }
            #tm-notif-banner .tm-notif-text { flex: 1; min-width: 0; }
            #tm-notif-banner .tm-notif-title { font-weight: 700; font-size: 0.9rem; color: var(--text-primary, #29252D); margin: 0 0 0.15rem; }
            #tm-notif-banner .tm-notif-desc { font-size: 0.78rem; color: var(--text-secondary, #716A74); margin: 0; line-height: 1.4; }
            #tm-notif-banner .tm-notif-actions { display: flex; align-items: center; gap: 0.5rem; flex-shrink: 0; }
            #tm-notif-banner .tm-notif-btn-enable {
                background: var(--primary, #4B3A5A); color: #fff; border: none; border-radius: 8px;
                padding: 0.5rem 0.9rem; font-size: 0.82rem; font-weight: 600; cursor: pointer;
                white-space: nowrap; font-family: inherit;
            }
            #tm-notif-banner .tm-notif-btn-enable:hover { background: var(--primary-hover, #3F304D); }
            #tm-notif-banner .tm-notif-btn-dismiss {
                background: transparent; color: var(--text-secondary, #716A74); border: none;
                font: inherit; font-size: 0.85rem; font-weight: 600; line-height: 1; cursor: pointer; padding: 0.4rem 0.6rem;
                min-width: 44px; min-height: 44px; border-radius: 10px;
            }
            #tm-notif-banner .tm-notif-short, #tm-notif-banner .tm-notif-x { display: none; }
            /* v106: الموبايل: سطر واحد بارتفاع 56 بكسل (كان النص بيتكسر كلمة كلمة على 320 ويغطي نص الشاشة) */
            @media (max-width: 480px) {
                #tm-notif-banner { min-height: 56px; gap: 0.5rem; padding-top: 0.4rem; padding-bottom: calc(0.4rem + env(safe-area-inset-bottom, 0px)); padding-inline: 0.75rem 0.4rem; }
                body:has(.sidebar) #tm-notif-banner { padding-bottom: 0.4rem; }
                #tm-notif-banner .tm-notif-icon { width: 32px; height: 32px; font-size: 0.95rem; }
                #tm-notif-banner .tm-notif-desc, #tm-notif-banner .tm-notif-long, #tm-notif-banner .tm-notif-later { display: none; }
                #tm-notif-banner .tm-notif-short, #tm-notif-banner .tm-notif-x { display: inline; }
                #tm-notif-banner .tm-notif-title { margin: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                #tm-notif-banner .tm-notif-actions { gap: 0.15rem; }
                #tm-notif-banner .tm-notif-btn-enable { padding: 0.45rem 0.75rem; }
                #tm-notif-banner .tm-notif-btn-dismiss { font-size: 1.35rem; font-weight: 400; padding: 0; }
            }
        `;
        document.head.appendChild(style);
    }

    const TEXT = {
        default: { ic: '🔔', t: 'فعّل تنبيهات الحصص — هنفكرك قبل الحصة بـ 15 دقيقة', s: 'فعّل التنبيهات', d: '', b: 'فعّل' },
        ios: { ic: '📲', t: 'ثبّت البرنامج عشان التنبيهات توصلك', s: 'ثبّت البرنامج للتنبيهات', d: 'على الآيفون التنبيهات بتشتغل بس لما تفتح البرنامج من أيقونته على الشاشة الرئيسية.', b: 'إزاي؟' },
        denied: { ic: '🔕', t: 'التنبيهات مقفولة على الجهاز ده', s: 'التنبيهات مقفولة', d: 'مش هيوصلك تذكير قبل الحصص. افتحها من إعدادات الموقع في المتصفح.', b: 'افتحها' }
    }[kind];
    const banner = document.createElement('div');
    banner.id = 'tm-notif-banner';
    banner.dataset.kind = kind;
    banner.innerHTML = `
        <div class="tm-notif-icon">${TEXT.ic}</div>
        <div class="tm-notif-text">
            <p class="tm-notif-title"><span class="tm-notif-long">${TEXT.t}</span><span class="tm-notif-short">${TEXT.s}</span></p>
            ${TEXT.d ? `<p class="tm-notif-desc">${TEXT.d}</p>` : ''}
        </div>
        <div class="tm-notif-actions">
            <button type="button" class="tm-notif-btn-enable" id="tm-notif-enable-btn">${TEXT.b}</button>
            <button type="button" class="tm-notif-btn-dismiss" id="tm-notif-dismiss-btn" aria-label="بعدين"><span class="tm-notif-later">بعدين</span><span class="tm-notif-x" aria-hidden="true">×</span></button>
        </div>
    `;
    document.body.appendChild(banner);
    // البانر ثابت تحت: الصفحة تاخد مسافة قدّه عشان مايغطيش آخر المحتوى
    try { document.body.style.paddingBottom = `${banner.offsetHeight + 8}px`; } catch (e) { /* تجاهل */ }

    document.getElementById('tm-notif-dismiss-btn').addEventListener('click', () => {
        if (kind === 'denied') { try { localStorage.setItem('tm_notif_denied_day', new Date().toDateString()); } catch (e) { /* تجاهل */ } }
        dismissPrompt();
    });
    document.getElementById('tm-notif-enable-btn').addEventListener('click', async () => {
        if (kind === 'ios') {
            dismissPrompt();
            try { if (window.tmInstall && window.tmInstall.showHelp) { window.tmInstall.showHelp(); return; } } catch (e) { /* تجاهل */ }
            ErrorHandler.showError('من Safari: دوس زرار المشاركة ⬆︎ تحت ← «إضافة إلى الشاشة الرئيسية»، وبعدين افتح البرنامج من الأيقونة وفعّل التنبيهات.', 10000);
            return;
        }
        if (kind === 'denied') {
            try { localStorage.setItem('tm_notif_denied_day', new Date().toDateString()); } catch (e) { /* تجاهل */ }
            dismissPrompt();
            showUnblockGuide();
            return;
        }
        await requestPermission();
        dismissPrompt();
    });
}

function dismissPrompt() {
    const banner = document.getElementById('tm-notif-banner');
    if (banner) { banner.remove(); try { document.body.style.paddingBottom = ""; } catch (e) { /* تجاهل */ } }
    try {
        localStorage.setItem(PROMPT_DISMISS_KEY, String(Date.now()));
    } catch (e) { /* تجاهل */ }
}

/**
 * طلب إذن الإشعارات من المتصفح فعليًا (بيظهر نافذة المتصفح الأصلية)
 *
 * ملحوظة مهمة: لو الإذن كان "denied" بالفعل (اتحظر قبل كده من المتصفح)،
 * مفيش أي كود - عندنا أو عند OneSignal - يقدر "يطلب" الإذن تاني برمجيًا؛
 * المتصفح بيرفض المحاولة فورًا (خطأ "Permission blocked") كحماية من
 * تضايق المستخدمين بطلبات متكررة. الحل الوحيد وقتها إن المستخدم نفسه
 * يفك الحظر يدويًا من إعدادات الموقع في المتصفح - مفيش أي بديل برمجي،
 * ومفيش فرق هنا بين OneSignal وأي خدمة إشعارات تانية.
 */
// v29.4: تشغيل OneSignal مرة واحدة بس (من التحميل المتأخر أو من زرار "فعّل الإشعارات" لو المدرس ضغطه بدري)
let pushStarted = null;
function startPush() {
    if (!pushStarted) pushStarted = initAndLinkTeacher().catch((e) => { pushStarted = null; throw e; });
    return pushStarted;
}
function afterPageSettles() {
    return new Promise((resolve) => {
        const go = () => {
            if ('requestIdleCallback' in window) window.requestIdleCallback(() => resolve(), { timeout: 4000 });
            else setTimeout(resolve, 1500);
        };
        if (document.readyState === 'complete') setTimeout(go, 800);
        else window.addEventListener('load', () => setTimeout(go, 800), { once: true });
    });
}

export async function requestPermission() {
    if (!pushHostSupported()) { ErrorHandler.showError(PUSH_HOST_MSG, 7000); return; }
    // v118: مكتبة OneSignal بتتحمّل بعد «سماح» بس. لو اتحمّلت والإذن لسه مااتاخدش، إعدادات لوحة OneSignal
    // بتطلّع نافذتها الإنجليزي («Subscribe / Later») فوق نافذتنا العربي. كده نافذة إذن واحدة بس: بتاعة المتصفح
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try { startPush().catch(() => { /* fallback تحت بيتعامل */ }); } catch (e) { /* تجاهل */ }
    }
    if (!('Notification' in window)) {
        const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent);
        ErrorHandler.showError(ios
            ? 'على الآيفون الإشعارات بتشتغل بس لما تفتح البرنامج من الأيقونة على الشاشة الرئيسية (مشاركة ← إضافة إلى الشاشة الرئيسية).'
            : 'المتصفح ده مابيدعمش الإشعارات. افتح البرنامج من كروم.', 9000);
        return;
    }
    if (Notification.permission === 'denied') {
        showUnblockGuide();
        return;
    }

    // v30: طلب الإذن لازم يحصل "جوه" ضغطة المدرس نفسها (الآيفون وبعض متصفحات أندرويد بيرفضوا الطلب
    // لو اتأخر لحد ما مكتبة OneSignal تتحمّل) — فبنطلب الإذن من المتصفح على طول، وبعدين OneSignal يكمّل الاشتراك
    if (Notification.permission === 'default') {
        let perm = 'default';
        try {
            perm = await new Promise((resolve) => {
                let done = false;
                const fin = (v) => { if (!done) { done = true; resolve(v); } };
                try {
                    const r = Notification.requestPermission(fin);
                    if (r && typeof r.then === 'function') r.then(fin, () => fin('default'));
                } catch (e) { fin('default'); }
            });
        } catch (e) { perm = Notification.permission; }
        if (perm !== 'granted') {
            try { localStorage.setItem('tm_push_want', '1'); } catch (e) { /* تجاهل */ }
            // v107: المتصفح رد «رفض» من غير ما يسأل المدرس (الإذن لسه default — متصفح اختبار أو كاتم الطلبات)
            // ← مانقولش إنه «مقفول» ونوريه علامة القفل؛ نقوله يجرّب تاني أو يفعّلها من إعدادات الموقع
            if (perm === 'denied' && Notification.permission !== 'denied') ErrorHandler.showError('المتصفح ماعرضش طلب الإذن. دوس «تفعيل» تاني، ولو ماظهرش حاجة فعّلها من إعدادات الموقع (علامة القفل جنب العنوان).', 9000);
            else if (perm === 'denied') showUnblockGuide();
            // v53.7: Chrome الجديد على أندرويد بيطلّع شريط صغير تحت بيختفي لوحده — ولو اتداس «سماح» بعدين بنكمّل لوحدنا
            else ErrorHandler.showError('دوس «سماح» في الشريط اللي ظهر تحت الشاشة — ولو اختفى دوس «تفعيل» تاني.', 9000);
            return;
        }
    }

    // الإذن موجود: نربط الجهاز بحساب المدرس في OneSignal (لو المكتبة ماتحمّلتش خلال 10 ثواني مانعلّقش الزرار)
    try { startPush().catch(() => { /* fallback تحت بيتعامل */ }); } catch (e) { /* تجاهل */ }
    let settled = false;
    const fallback = new Promise((resolve) => setTimeout(() => {
        if (!settled) ErrorHandler.showError('خدمة التنبيهات ماردّتش (ممكن النت ضعيف). هنكمّل التفعيل لوحدنا أول ما النت يتحسن.');
        resolve();
    }, 10000));
    const main = new Promise((resolve) => {
        runWhenOneSignalReady(async (OneSignal) => {
            try {
                if (OneSignal.User && OneSignal.User.PushSubscription && typeof OneSignal.User.PushSubscription.optIn === 'function') {
                    await OneSignal.User.PushSubscription.optIn();
                } else {
                    await OneSignal.Notifications.requestPermission();
                }
            } catch (e) {
                console.warn('تعذّر تفعيل اشتراك الإشعارات:', e);
                ErrorHandler.showError(
                    'تعذّر تفعيل الإشعارات. تأكد إن الإشعارات مش محظورة من إعدادات المتصفح لهذا الموقع، ولو بتستخدم آيفون، تأكد إنك فتحت الموقع من الشاشة الرئيسية بعد إضافته (Add to Home Screen) لا من متصفح Safari مباشرة.'
                );
            }
            settled = true;
            resolve();
            // v114: بعد التفعيل نتأكد إن الموبايل اتسجّل فعلًا ونبعت إشعار تجربة حقيقي من السيرفر
            afterEnableCheck();
        });
    });
    return Promise.race([main, fallback]);
}

/**
 * v114: قبل كده بعد «سماح» مكانش فيه أي تأكيد: السيرفر مابيبعتش للموبايل غير لو اتبعتله إشعار ناجح قبل كده،
 * والمدرس الجديد (من غير طلاب) مابيتبعتلوش أي حاجة تخلّي ده يحصل، فكان التذكير بيفضل في الجرس بس.
 * دلوقتي: نستنى الاشتراك يتسجّل ← نبلّغ السيرفر ← إشعار تجربة («ظهر؟» ولو لأ خطوات حسب الموبايل).
 */
let enableCheckBusy = false;
async function afterEnableCheck() {
    if (enableCheckBusy) return;
    enableCheckBusy = true;
    try {
        const m = await import('./push-health.js?v=131');
        let h = await m.checkPushHealth({ waitSdkMs: 8000 });
        for (let i = 0; i < 6 && h.state === 'not-subscribed'; i++) {
            await new Promise((r) => setTimeout(r, 1000));
            h = await m.checkPushHealth();
        }
        if (h.state === 'not-subscribed' || h.state === 'unlinked') h = await m.autoRepair(h);
        m.reportPushStatus(h);
        if (h.state === 'subscribed') {
            if (window.__tmTeacherId) markPushSynced(window.__tmTeacherId);
            await m.confirmTestNotification();
        } else if (h.state !== 'default') {
            m.openGuide(h);
        }
    } catch (e) { /* تجاهل */ } finally { enableCheckBusy = false; }
}

/* ============================================================================
 * مركز الإشعارات (نافذة زر الجرس): تبويب "غير مقروءة" و"مقروءة"
 * ============================================================================
 */

/**
 * هروب بسيط من HTML عشان نحط أي نص (عنوان الإشعار، رابط...) جوه innerHTML
 * بأمان - سواء كان النص هيتعرض كمحتوى عادي أو جوه attribute بين علامتي
 * تنصيص (زي data-url="...")، فبنهرب علامات التنصيص كمان يدويًا.
 */
function esc(str) {
    const div = document.createElement('div');
    div.textContent = str == null ? '' : String(str);
    return div.innerHTML.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** وقت نسبي بالعربي ("منذ ٣ ساعات"، "أمس"...) */
function relativeTimeAr(isoString) {
    const then = new Date(isoString).getTime();
    if (isNaN(then)) return '';
    const diffSec = Math.max(0, Math.floor((Date.now() - then) / 1000));

    if (diffSec < 60) return 'الآن';

    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) {
        if (diffMin === 1) return 'منذ دقيقة';
        if (diffMin === 2) return 'منذ دقيقتين';
        if (diffMin <= 10) return `منذ ${diffMin} دقائق`;
        return `منذ ${diffMin} دقيقة`;
    }

    const diffHour = Math.floor(diffMin / 60);
    if (diffHour < 24) {
        if (diffHour === 1) return 'منذ ساعة';
        if (diffHour === 2) return 'منذ ساعتين';
        if (diffHour <= 10) return `منذ ${diffHour} ساعات`;
        return `منذ ${diffHour} ساعة`;
    }

    const diffDay = Math.floor(diffHour / 24);
    if (diffDay < 30) {
        if (diffDay === 1) return 'أمس';
        if (diffDay === 2) return 'منذ يومين';
        if (diffDay <= 10) return `منذ ${diffDay} أيام`;
        return `منذ ${diffDay} يومًا`;
    }

    // احتياطي فقط (عمليًا المقروءة بتتمسح تلقائيًا قبل ما توصل هنا)
    return new Date(isoString).toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'short' });
}

function injectPanelStyles() {
    if (document.getElementById('tm-notif-panel-style')) return;
    const style = document.createElement('style');
    style.id = 'tm-notif-panel-style';
    style.textContent = `
        #tm-notif-panel {
            position: fixed; width: 360px; max-width: calc(100vw - 16px); max-height: 70vh;
            background: var(--card-bg, #fff); border: 1px solid var(--border, #E7E1E8);
            border-radius: 14px; box-shadow: 0 12px 40px rgba(41,37,45,0.18);
            z-index: 9997; display: none; flex-direction: column; overflow: hidden;
            font-family: 'IBM Plex Sans Arabic', Tahoma, Arial, sans-serif; direction: rtl;
        }
        #tm-notif-panel.open { display: flex; animation: tm-notif-panel-in 0.15s ease-out; }
        @keyframes tm-notif-panel-in { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: translateY(0); } }
        #tm-notif-panel .tm-notif-panel-header {
            display: flex; align-items: center; justify-content: space-between;
            padding: 0.85rem 1rem 0.6rem; border-bottom: 1px solid var(--border, #E7E1E8); flex-shrink: 0;
        }
        #tm-notif-panel .tm-notif-panel-header h3 { margin: 0; font-size: 0.98rem; color: var(--text-primary, #29252D); }
        #tm-notif-panel .tm-notif-panel-close {
            background: transparent; border: none; cursor: pointer; font-size: 1.1rem;
            color: var(--text-secondary, #716A74); padding: 0.2rem 0.4rem; line-height: 1;
        }
        #tm-notif-panel .tm-notif-panel-close:hover { color: var(--text-primary, #29252D); }
        #tm-notif-panel .tm-notif-panel-enable {
            display: flex; align-items: center; justify-content: space-between; gap: 0.5rem;
            background: var(--bg-secondary, #F5F3F0); margin: 0.65rem 1rem 0; padding: 0.55rem 0.7rem;
            border-radius: 10px; font-size: 0.76rem; color: var(--text-primary, #29252D); flex-shrink: 0;
        }
        #tm-notif-panel .tm-notif-panel-enable button {
            background: var(--primary, #4B3A5A); color: #fff; border: none; border-radius: 7px;
            padding: 0.35rem 0.65rem; font-size: 0.74rem; font-weight: 600; cursor: pointer;
            white-space: nowrap; font-family: inherit;
        }
        #tm-notif-panel .tm-notif-tabs {
            display: flex; align-items: center; gap: 0.4rem; padding: 0.65rem 1rem 0.5rem;
            border-bottom: 1px solid var(--border, #E7E1E8); flex-shrink: 0;
        }
        #tm-notif-panel .tm-notif-tab {
            background: transparent; border: 1px solid var(--border, #E7E1E8); color: var(--text-secondary, #716A74);
            border-radius: 20px; padding: 0.3rem 0.75rem; font-size: 0.76rem; font-weight: 600;
            cursor: pointer; font-family: inherit; white-space: nowrap;
        }
        #tm-notif-panel .tm-notif-tab.active { background: var(--primary, #4B3A5A); border-color: var(--primary, #4B3A5A); color: #fff; }
        #tm-notif-panel .tm-notif-mark-all {
            margin-inline-start: auto; background: transparent; border: none; color: var(--primary, #4B3A5A);
            font-size: 0.72rem; font-weight: 600; cursor: pointer; font-family: inherit;
            text-decoration: underline; padding: 0; white-space: nowrap;
        }
        #tm-notif-panel .tm-notif-list { overflow-y: auto; padding: 0.4rem 0; }
        #tm-notif-panel .tm-notif-item { display: flex; align-items: flex-start; gap: 0.5rem; padding: 0.65rem 1rem; cursor: pointer; }
        #tm-notif-panel .tm-notif-item:hover { background: var(--bg-secondary, #F5F3F0); }
        #tm-notif-panel .tm-notif-item.unread { background: rgba(75,58,90,0.05); }
        #tm-notif-panel .tm-notif-item-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--danger, #B85C5C); margin-top: 0.42rem; flex-shrink: 0; }
        #tm-notif-panel .tm-notif-item-body { flex: 1; min-width: 0; }
        #tm-notif-panel .tm-notif-item-title { margin: 0 0 0.15rem; font-size: 0.85rem; font-weight: 700; color: var(--text-primary, #29252D); }
        #tm-notif-panel .tm-notif-item-text {
            margin: 0 0 0.2rem; font-size: 0.78rem; color: var(--text-secondary, #716A74); line-height: 1.4;
            overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
        }
        #tm-notif-panel .tm-notif-item-time { margin: 0; font-size: 0.68rem; color: var(--text-light, #A8A2AA); }
        #tm-notif-panel .tm-notif-empty, #tm-notif-panel .tm-notif-loading {
            text-align: center; padding: 2.25rem 1rem; color: var(--text-secondary, #716A74); font-size: 0.82rem;
        }
        #tm-notif-panel .tm-notif-footnote {
            text-align: center; padding: 0.5rem 1rem 0.7rem; font-size: 0.65rem; color: var(--text-light, #A8A2AA);
            border-top: 1px solid var(--border, #E7E1E8); flex-shrink: 0;
        }
        @media (max-width: 600px) {
            #tm-notif-panel {
                left: 0.6rem !important; right: 0.6rem !important; top: 4.2rem !important;
                width: auto; max-width: none; max-height: 75vh;
            }
        }
    `;
    document.head.appendChild(style);
}

function renderEmptyState(kind) {
    return `<div class="tm-notif-empty">${kind === 'unread' ? 'لا توجد إشعارات جديدة 🎉' : 'لا توجد إشعارات مقروءة بعد'}</div>`;
}

function renderNotificationItem(n, isUnread) {
    return `
        <div class="tm-notif-item ${isUnread ? 'unread' : ''}" data-id="${esc(n.id)}" data-url="${n.url ? esc(n.url) : ''}" data-unread="${isUnread ? '1' : '0'}">
            ${isUnread ? '<span class="tm-notif-item-dot"></span>' : ''}
            <div class="tm-notif-item-body">
                <p class="tm-notif-item-title">${esc(n.title)}</p>
                <p class="tm-notif-item-text">${esc(n.body)}</p>
                <p class="tm-notif-item-time">${relativeTimeAr(n.created_at)}</p>
            </div>
        </div>
    `;
}

function renderActiveTab() {
    const listEl = document.getElementById('tm-notif-list');
    if (!listEl) return;
    const items = cache[activeTab] || [];
    listEl.innerHTML = items.length
        ? items.map((n) => renderNotificationItem(n, activeTab === 'unread')).join('')
        : renderEmptyState(activeTab);

    listEl.querySelectorAll('.tm-notif-item').forEach((el) => {
        el.addEventListener('click', async () => {
            const id = el.dataset.id;
            const url = el.dataset.url;
            const pending = el.dataset.unread === '1' ? markOneRead(id) : null;
            if (url) {
                // الانتقال للصفحة كان بيقطع طلب "مقروء" قبل ما يوصل، فالإشعار كان بيرجع غير مقروء
                if (pending) await Promise.race([pending, new Promise((r) => setTimeout(r, 1500))]);
                window.location.href = url;
            }
        });
    });
}

function updateTabCounts() {
    const unreadTabBtn = document.getElementById('tm-notif-tab-unread');
    if (unreadTabBtn) {
        unreadTabBtn.textContent = cache.unread.length > 0 ? `غير مقروءة (${cache.unread.length})` : 'غير مقروءة';
    }
    const markAllBtn = document.getElementById('tm-notif-mark-all');
    if (markAllBtn) markAllBtn.style.display = cache.unread.length > 0 ? 'inline' : 'none';
}

function applyBadge(unreadCount) {
    if (!bellEl) return;
    let dot = bellEl.querySelector('.dot');
    if (unreadCount > 0) {
        if (!dot) {
            dot = document.createElement('span');
            dot.className = 'dot';
            bellEl.appendChild(dot);
        }
    } else if (dot) {
        dot.remove();
    }
    try {
        sessionStorage.setItem(BADGE_CACHE_KEY, JSON.stringify({ ts: Date.now(), count: unreadCount }));
    } catch (e) { /* تجاهل */ }
}

function updateBellBadge() {
    applyBadge(cache.unread.length);
}

async function fetchAndRenderNotifications() {
    const listEl = document.getElementById('tm-notif-list');
    if (listEl) listEl.innerHTML = '<div class="tm-notif-loading">جارٍ التحميل...</div>';

    try {
        const data = await api.getNotifications();
        cache.unread = Array.isArray(data?.unread) ? data.unread : [];
        cache.read = Array.isArray(data?.read) ? data.read : [];
    } catch (e) {
        console.warn('تعذّر تحميل الإشعارات (تأكد من استيراد وتفعيل n8n/get-notifications.json):', e);
        cache.unread = [];
        cache.read = [];
        if (listEl) listEl.innerHTML = '<div class="tm-notif-empty">تعذّر تحميل الإشعارات حاليًا</div>';
        updateTabCounts();
        applyBadge(0);
        return;
    }

    updateTabCounts();
    updateBellBadge();
    renderActiveTab();
}

/** تحديث تفاؤلي فوري (Optimistic UI) قبل انتظار رد الخادم */
function markOneRead(id) {
    const idx = cache.unread.findIndex((n) => n.id === id);
    if (idx === -1) return null;
    const [item] = cache.unread.splice(idx, 1);
    item.is_read = true;
    item.read_at = new Date().toISOString();
    cache.read.unshift(item);

    updateTabCounts();
    updateBellBadge();
    if (activeTab === 'unread') renderActiveTab();

    return api.markNotificationsRead(id).catch((e) => {
        console.warn('تعذّر تحديث حالة الإشعار على الخادم:', e);
    });
}

function markAllRead() {
    if (!cache.unread.length) return;
    const now = new Date().toISOString();
    const moved = cache.unread.map((n) => ({ ...n, is_read: true, read_at: now }));
    cache.read = [...moved, ...cache.read];
    cache.unread = [];

    updateTabCounts();
    updateBellBadge();
    renderActiveTab();

    api.markNotificationsRead().catch((e) => {
        console.warn('تعذّر تحديد كل الإشعارات كمقروءة على الخادم:', e);
    });
}

function switchTab(tab) {
    activeTab = tab;
    document.getElementById('tm-notif-tab-unread')?.classList.toggle('active', tab === 'unread');
    document.getElementById('tm-notif-tab-read')?.classList.toggle('active', tab === 'read');
    renderActiveTab();
}

// v53.5: نقطة ذهبي على الجرس لما تنبيهات الموبايل مش شغّالة (زي التطبيقات)
function markBellOff(off) {
    try {
        const bell = document.getElementById('header-bell');
        if (!bell) return;
        let dot = bell.querySelector('.tm-bell-off');
        if (off && !dot) {
            dot = document.createElement('span');
            dot.className = 'tm-bell-off';
            dot.title = 'تنبيهات الموبايل مش مفعّلة';
            bell.style.position = bell.style.position || 'relative';
            bell.appendChild(dot);
            if (!document.getElementById('tm-bell-off-style')) {
                const st = document.createElement('style');
                st.id = 'tm-bell-off-style';
                st.textContent = '.tm-bell-off{position:absolute;bottom:4px;inset-inline-end:4px;width:9px;height:9px;border-radius:50%;background:#C59A4A;border:2px solid var(--card-bg,#fff);pointer-events:none}';
                document.head.appendChild(st);
            }
        } else if (!off && dot) dot.remove();
    } catch (e) { /* تجاهل */ }
}

/** v53.5: قسم «تنبيهات الموبايل» جوه نافذة الجرس — ظاهر دايمًا لحد ما تتفعّل (فعّل / ثبّت على الآيفون / مقفولة) */
function updateEnableSection() {
    const section = document.getElementById('tm-notif-panel-enable');
    if (!section) return;
    const appId = CONFIG.PUSH_NOTIFICATIONS?.ONESIGNAL_APP_ID;
    const pushConfigured = appId && appId !== 'REPLACE_WITH_YOUR_ONESIGNAL_APP_ID';
    const kind = pushConfigured ? promptKindAny() : null;
    section.hidden = !kind;
    markBellOff(!!kind);
    if (!kind) return;
    const label = section.querySelector('span');
    const btn = section.querySelector('button');
    section.dataset.kind = kind;
    if (label) label.textContent = kind === 'ios' ? '📲 ثبّت البرنامج عشان التنبيهات توصلك' : kind === 'denied' ? '🔕 التنبيهات مقفولة على الجهاز ده' : '🔔 فعّل تنبيهات الحصص على الموبايل';
    if (btn) btn.textContent = kind === 'default' ? 'تفعيل' : 'إزاي؟';
}
// زي promptKind بس من غير «مرة في اليوم» للمقفولة (دي جوه الجرس، المدرس هو اللي فتحها)
function promptKindAny() {
    const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
    if (!('Notification' in window)) return ios && !standalone ? 'ios' : null;
    if (Notification.permission === 'granted') return null;
    return Notification.permission === 'denied' ? 'denied' : 'default';
}

function positionPanel() {
    const panel = document.getElementById('tm-notif-panel');
    if (!panel || !bellEl) return;

    // على الشاشات الصغيرة، الـ CSS (media query) بيتكفّل بالموضع بالكامل
    if (window.innerWidth <= 600) return;

    const rect = bellEl.getBoundingClientRect();
    const panelWidth = 360;
    let left = rect.right - panelWidth;
    if (left < 8) left = 8;
    const maxLeft = window.innerWidth - panelWidth - 8;
    if (left > maxLeft) left = Math.max(8, maxLeft);
    panel.style.left = `${left}px`;
    panel.style.top = `${rect.bottom + 10}px`;
}

function ensurePanel() {
    injectPanelStyles();
    let panel = document.getElementById('tm-notif-panel');
    if (panel) return panel;

    panel = document.createElement('div');
    panel.id = 'tm-notif-panel';
    panel.innerHTML = `
        <div class="tm-notif-panel-header">
            <h3>الإشعارات</h3>
            <button type="button" class="tm-notif-panel-close" id="tm-notif-panel-close" aria-label="إغلاق">✕</button>
        </div>
        <div class="tm-notif-panel-enable" id="tm-notif-panel-enable" hidden>
            <span>🔔 فعّل تذكير الحصص اليومي</span>
            <button type="button" id="tm-notif-panel-enable-btn">تفعيل</button>
        </div>
        <div class="tm-notif-tabs">
            <button type="button" class="tm-notif-tab active" data-tab="unread" id="tm-notif-tab-unread">غير مقروءة</button>
            <button type="button" class="tm-notif-tab" data-tab="read" id="tm-notif-tab-read">مقروءة</button>
            <button type="button" class="tm-notif-mark-all" id="tm-notif-mark-all" style="display:none;">تحديد الكل كمقروء</button>
        </div>
        <div class="tm-notif-list" id="tm-notif-list">
            <div class="tm-notif-loading">جارٍ التحميل...</div>
        </div>
        <div class="tm-notif-footnote">الإشعارات المقروءة تُحذف تلقائيًا بعد 30 يومًا</div>
    `;
    document.body.appendChild(panel);

    document.getElementById('tm-notif-panel-close').addEventListener('click', closePanel);
    document.getElementById('tm-notif-tab-unread').addEventListener('click', () => switchTab('unread'));
    document.getElementById('tm-notif-tab-read').addEventListener('click', () => switchTab('read'));
    document.getElementById('tm-notif-mark-all').addEventListener('click', markAllRead);
    document.getElementById('tm-notif-panel-enable-btn').addEventListener('click', async () => {
        const kind = promptKindAny();
        if (kind === 'ios') { try { if (window.tmInstall && window.tmInstall.showHelp) { window.tmInstall.showHelp(); return; } } catch (e) { /* تجاهل */ } ErrorHandler.showError('من Safari: دوس زرار المشاركة ⬆︎ ← «إضافة إلى الشاشة الرئيسية»، وافتح البرنامج من الأيقونة وفعّل التنبيهات.', 10000); return; }
        if (kind === 'denied') { closePanel(); showUnblockGuide(); return; }
        await requestPermission();
        updateEnableSection();
    });

    // إغلاق النافذة عند الضغط في أي مكان خارجها (أو خارج زرار الجرس نفسه)
    document.addEventListener('click', (e) => {
        if (!panelOpen) return;
        const panelNow = document.getElementById('tm-notif-panel');
        if (!panelNow) return;
        if (panelNow.contains(e.target) || (bellEl && bellEl.contains(e.target))) return;
        closePanel();
    });
    // إغلاق بزرار Escape
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && panelOpen) closePanel();
    });
    // إعادة حساب موضع النافذة لو حجم الشاشة اتغيّر وهي مفتوحة
    window.addEventListener('resize', () => {
        if (panelOpen) positionPanel();
    });

    return panel;
}

async function openPanel() {
    ensurePanel();
    updateEnableSection();
    positionPanel();
    document.getElementById('tm-notif-panel').classList.add('open');
    panelOpen = true;
    await fetchAndRenderNotifications();
}

function closePanel() {
    const panel = document.getElementById('tm-notif-panel');
    if (panel) panel.classList.remove('open');
    panelOpen = false;
}

function togglePanel() {
    if (panelOpen) {
        closePanel();
    } else {
        openPanel();
    }
}

/**
 * ربط زر الجرس في الهيدر العلوي: يفتح/يقفل نافذة مركز الإشعارات
 */
function wireBellButton() {
    const bell = document.getElementById('header-bell');
    if (!bell) return;
    bellEl = bell;
    if (bell.dataset.tmNotifWired) return;
    bell.dataset.tmNotifWired = '1';

    bell.addEventListener('click', () => {
        togglePanel();
    });
}

/**
 * تحديث "النقطة الحمراء" فوق الجرس بصمت (بدون فتح النافذة) عند تحميل أي
 * صفحة، عشان المعلم يعرف إن فيه إشعارات جديدة من غير ما يفتح النافذة.
 * بيستخدم كاش قصير (45 ثانية) في sessionStorage عشان ميكررش نفس الطلب
 * لـ n8n مع كل تنقل سريع بين صفحات البرنامج.
 */
async function refreshUnreadBadge() {
    try {
        const raw = sessionStorage.getItem(BADGE_CACHE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && (Date.now() - parsed.ts) < BADGE_CACHE_TTL_MS) {
                applyBadge(parsed.count);
                return;
            }
            // v29.5: العدد القديم يظهر على طول لحد ما الجديد يوصل (بدل ما الجرس يفضل فاضي)
            if (parsed && typeof parsed.count === 'number') applyBadge(parsed.count);
        }
    } catch (e) { /* تجاهل كاش تالف */ }

    try {
        const data = await api.getNotifications();
        const unreadCount = Array.isArray(data?.unread) ? data.unread.length : 0;
        applyBadge(unreadCount);
    } catch (e) {
        // فشل صامت - غالبًا لسه n8n/get-notifications.json ماتفعّلش، ومش المفروض
        // يمنع باقي الصفحة من الشغل
    }
}

/**
 * نقطة الدخول: تُستدعى مرة واحدة من كل صفحة محمية (عبر sidebar.js)
 */
const OS_SYNC_KEY = 'tm_os_sync_v1';
function currentUid() { try { return (JSON.parse(localStorage.getItem('user_profile') || 'null') || {}).id || ''; } catch (e) { return ''; } }
function pushSyncFresh() {
    try { const s = JSON.parse(localStorage.getItem(OS_SYNC_KEY) || 'null'); return !!s && s.uid === currentUid() && Date.now() - s.at < 6 * 3600 * 1000; } catch (e) { return false; }
}
function markPushSynced(uid) { try { localStorage.setItem(OS_SYNC_KEY, JSON.stringify({ uid, at: Date.now() })); } catch (e) { /* تجاهل */ } }


/* ============================================================================
 * v53.7: لما المتصفح يكون قافل الإشعارات: شرح بالصور في خطوتين + نكمّل التفعيل لوحدنا أول ما تتفتح
 * (القفل ده من المتصفح نفسه — مفيش موقع يقدر يفكّه برمجيًا، فبنسهّل الخطوة لأقصى حد)
 * ============================================================================
 */
function unblockSteps() {
    const ua = navigator.userAgent;
    const ios = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const android = /Android/i.test(ua);
    const standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
    const host = esc(location.host || 'teachers-manager.online');
    if (ios) return { mock: '', steps: ['افتح <b>الإعدادات</b> ⚙️ في الآيفون', 'اختار <b>الإشعارات</b> ← اسم البرنامج', 'شغّل <b>«السماح بالإشعارات»</b> وارجع هنا'] };
    if (android && standalone) return { mock: '', steps: ['اضغط ضغطة طويلة على أيقونة البرنامج في الشاشة الرئيسية', 'اختار <b>ⓘ معلومات التطبيق</b> ← <b>الإشعارات</b>', 'شغّل <b>«السماح بالإشعارات»</b> وارجع هنا'] };
    const ic = android ? '⚙︎' : '🔒';
    return {
        mock: `<div class="tm-ub-bar"><span class="tm-ub-ic">${ic}</span><span class="tm-ub-url">${host}</span><span class="tm-ub-hand">👆</span></div>`,
        steps: android
            ? ['دوس العلامة اللي <b>على شمال العنوان</b> فوق (⚙︎ أو 🔒 أو ⓘ)', 'اختار <b>«الأذونات»</b> لو ظهرت، وشغّل <b>«الإشعارات»</b>', 'ارجع للبرنامج — هنكمّل التفعيل لوحدنا ✨']
            : ['دوس علامة <b>🔒</b> جنب العنوان فوق', 'خلّي <b>«الإشعارات»</b> على <b>«سماح»</b>', 'ارجع للبرنامج — هنكمّل التفعيل لوحدنا ✨'],
    };
}
export function showUnblockGuide() {
    try { localStorage.setItem('tm_push_want', '1'); } catch (e) { /* تجاهل */ }
    document.getElementById('tm-unblock')?.remove();
    if (!document.getElementById('tm-unblock-css')) {
        const st = document.createElement('style');
        st.id = 'tm-unblock-css';
        st.textContent = `
#tm-unblock{position:fixed;inset:0;z-index:10050;background:rgba(30,22,38,.45);display:flex;align-items:flex-end;justify-content:center;font-family:inherit}
#tm-unblock .tm-ub{background:#fff;width:100%;max-width:520px;border-radius:22px 22px 0 0;padding:20px 18px calc(18px + env(safe-area-inset-bottom));max-height:88vh;overflow:auto;direction:rtl;box-shadow:0 -10px 40px rgba(0,0,0,.18)}
@media (min-width:700px){#tm-unblock{align-items:center}#tm-unblock .tm-ub{border-radius:22px}}
#tm-unblock h3{margin:0 0 6px;color:#4B3A5A;font-size:1.15rem}
#tm-unblock p{margin:0 0 8px;color:#6b6475;font-size:.92rem;line-height:1.7}
#tm-unblock ol{margin:10px 0;padding-inline-start:1.3rem;line-height:2.1;font-size:.95rem;color:#2d2535}
.tm-ub-bar{position:relative;display:flex;align-items:center;gap:10px;direction:ltr;background:#F1EEF4;border:1px solid #E2DCE8;border-radius:999px;padding:9px 14px;margin:12px 0 18px;font:500 .9rem system-ui,sans-serif;color:#3d3546}
.tm-ub-ic{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;background:#fff;box-shadow:0 0 0 3px #C59A4A;animation:tmUbPing 1.4s ease-in-out infinite}
.tm-ub-url{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tm-ub-hand{position:absolute;left:22px;top:30px;font-size:1.5rem;animation:tmUbTap 1.4s ease-in-out infinite}
@keyframes tmUbPing{50%{box-shadow:0 0 0 7px rgba(197,154,74,.25)}}@keyframes tmUbTap{50%{transform:translateY(-5px)}}
@media (prefers-reduced-motion:reduce){.tm-ub-ic,.tm-ub-hand{animation:none}}
#tm-unblock .tm-ub-btns{display:grid;gap:8px;margin-top:12px}
#tm-unblock button{font:inherit;border:0;border-radius:14px;min-height:46px;cursor:pointer;font-weight:600}
#tm-unblock .tm-ub-ok{background:#4B3A5A;color:#fff}#tm-unblock .tm-ub-later{background:transparent;color:#6b6475}`;
        document.head.appendChild(st);
    }
    const { mock, steps } = unblockSteps();
    const wrap = document.createElement('div');
    wrap.id = 'tm-unblock';
    wrap.innerHTML = `<div class="tm-ub" role="dialog" aria-modal="true" aria-labelledby="tm-ub-h">
        <h3 id="tm-ub-h">🔔 افتح التنبيهات في خطوتين</h3>
        <p>المتصفح قافل الإشعارات للبرنامج (غالبًا اتداس «حظر» بالغلط). ده قفل من المتصفح نفسه ومحدش يقدر يفتحه غير صاحب الموبايل — بس سهل:</p>
        ${mock}<ol>${steps.map((x) => `<li>${x}</li>`).join('')}</ol>
        <div class="tm-ub-btns"><button type="button" class="tm-ub-ok">✅ فتحتها</button><button type="button" class="tm-ub-later">بعدين</button></div></div>`;
    document.body.appendChild(wrap);
    const close = () => wrap.remove();
    wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });
    wrap.querySelector('.tm-ub-later').addEventListener('click', close);
    wrap.querySelector('.tm-ub-ok').addEventListener('click', async () => {
        const perm = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
        if (perm === 'granted') { close(); await onPermissionGranted(); return; }
        if (perm === 'default') { close(); await requestPermission(); updateEnableSection(); return; }
        ErrorHandler.showError('لسه مقفولة — اتأكد إن «الإشعارات» اتشغّلت وارجع دوس «فتحتها» تاني.', 7000);
    });
}
let grantedHandled = false;
async function onPermissionGranted() {
    if (grantedHandled) return;
    grantedHandled = true;
    try { document.getElementById('tm-unblock')?.remove(); } catch (e) { /* تجاهل */ }
    try { document.getElementById('tm-notif-banner')?.remove(); } catch (e) { /* تجاهل */ }
    markBellOff(false);
    try { await requestPermission(); } catch (e) { /* تجاهل */ }
    try { localStorage.removeItem('tm_push_want'); } catch (e) { /* تجاهل */ }
    updateEnableSection();
    try { ErrorHandler.showSuccess('✅ التنبيهات اشتغلت على الجهاز ده'); } catch (e) { /* تجاهل */ }
}
// لو المدرس فتح الإذن بعدين (من شريط Chrome أو إعدادات الموقع) نكمّل الاشتراك من غير ما يدوس حاجة
function watchPermission() {
    if (typeof Notification === 'undefined') return;
    let wanted = false;
    try { wanted = !!localStorage.getItem('tm_push_want'); } catch (e) { /* تجاهل */ }
    let last = Notification.permission;
    const check = () => {
        const now = Notification.permission;
        if (now === last) return;
        last = now;
        if (now === 'granted') onPermissionGranted();
        else { markBellOff(true); updateEnableSection(); }
    };
    try {
        if (navigator.permissions && navigator.permissions.query) navigator.permissions.query({ name: 'notifications' }).then((st) => { st.onchange = check; }).catch(() => {});
    } catch (e) { /* تجاهل */ }
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(check, 300); });
    if (wanted && Notification.permission === 'granted') setTimeout(onPermissionGranted, 2500);
}

/**
 * المدرس فتح الصفحة من ضغطة على تذكير (src=nudge_... أو src=step_...) على الموبايل:
 * نفس التذكير موجود في الجرس كـ«غير مقروء»، فبنعلّمه مقروء عشان الجرس مايفضلش منوّر
 * وعشان أرقام التذكيرات في المونيتور تبيّن مين فتح التذكير فعلًا
 */
async function markOpenedReminderRead() {
    let src = '';
    try { src = new URLSearchParams(location.search).get('src') || ''; } catch (e) { return; }
    if (!/^(nudge|step)_[a-z_]{2,40}$/.test(src)) return;
    const data = await api.getNotifications();
    const unread = Array.isArray(data?.unread) ? data.unread : [];
    const hit = unread
        .filter((n) => n && n.id && String(n.url || '').includes('src=' + src))
        .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))[0];
    if (!hit) return;
    await api.markNotificationsRead(hit.id);
    try { sessionStorage.removeItem(BADGE_CACHE_KEY); } catch (e) { /* تجاهل */ }
    refreshUnreadBadge();
}

export async function initPushNotifications() {
    // مركز الإشعارات (نافذة الجرس): يشتغل دايمًا بغض النظر عن حالة إعداد
    // OneSignal أو إذن الإشعارات - لأنه بس بيعرض سجل إشعارات مخزّن عندنا
    try {
        wireBellButton();
        refreshUnreadBadge();
        markOpenedReminderRead().catch(() => { /* تجاهل */ });
    } catch (e) {
        console.warn('تعذّر تهيئة مركز الإشعارات:', e);
    }

    // v53.5: تذكير تفعيل التنبيهات + نقطة على الجرس: أول ما الصفحة تفتح (مايستناش تحميل مكتبة OneSignal)
    try {
        const permNow = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
        markBellOff(permNow !== 'granted');
        if (permNow !== 'granted') setTimeout(showEnablePrompt, 1500);
    } catch (e) { /* تجاهل */ }
    try { watchPermission(); } catch (e) { /* تجاهل */ }

    // إشعارات Push الفعلية عبر OneSignal
    try {
        // v29.4: مكتبة OneSignal كبيرة وجاية من دومين تاني: بنحمّلها بعد ما الصفحة تخلص تحميل
        // (كانت بتتحمّل مع أول الصفحة وبتزاحم بيانات المدرس على نت الموبايل)
        await afterPageSettles();
        // v34: مكتبة OneSignal تقيلة وكانت بتتحمّل مع كل صفحة (على الموبايلات الضعيفة كانت بتعلّق التطبيق).
        // دلوقتي: الإشعارات شغالة ومربوطة من أقل من 6 ساعات على نفس الحساب؟ مش محتاجين نحمّلها في الصفحة دي.
        const perm = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
        if (document.prerendering || document.visibilityState === 'hidden') return;
        // v53.3: التنبيهات مش مفعّلة: التذكير بيظهر أول ما يفتح البرنامج (في أي صفحة ما عدا الحصة)،
        // ومكتبة OneSignal التقيلة مابتتحمّلش غير في الرئيسية/الإعدادات أو لما يدوس «فعّل»
        // v92: متصفح جوه فيسبوك/ماسنجر (مفيش إشعارات): شريط «افتح في Chrome/Safari» من غير ما نحمّل OneSignal
        if (perm === 'unsupported') {
            import('./push-health.js?v=131').then((m) => (m.devicePlatform().inApp ? m.runPushHealth({ requestPermission }) : null)).catch(() => { /* تجاهل */ });
            return;
        }
        if (perm === 'denied') return;
        if (!pushHostSupported()) return;   // v115 (P0-4): مانحمّلش OneSignal ولا فحص الإشعارات على دومين الاختبار
        if (perm === 'granted' && pushSyncFresh()) return;
        // v118: الإذن لسه مااتاخدش ← مانحمّلش OneSignal خالص (نافذته الإنجليزي بتطلع لوحدها). البانر/خطوة البداية بيطلبوه بالعربي
        if (perm !== 'granted') return;
        const teacherId = await startPush();
        if (!teacherId) return; // مفيش App ID متضبط أو مفيش جلسة دخول
        // v32: فحص إن الإشعارات واصلة فعلًا (مش بس إن الإذن متاح) + إصلاح تلقائي + تبليغ السيرفر
        // v114: «متزامن» بيتسجّل بس لو الفحص لقى الجهاز متسجّل (قبل كده كان بيتسجّل قبل الفحص، فالجهاز اللي
        // اشتراكه واقع كان بيتساب 6 ساعات من غير ما نحاول نصلّحه)
        setTimeout(() => {
            import('./push-health.js?v=131').then((m) => m.runPushHealth({ requestPermission })).then((h) => {
                if (perm === 'granted' && h && !['not-subscribed', 'unlinked', 'sw-broken'].includes(h.state)) markPushSynced(teacherId);
            }).catch(() => { /* تجاهل */ });
        }, 5000);
    } catch (e) {
        // فشل تفعيل الإشعارات مش المفروض يوقف استخدام باقي البرنامج
        console.warn('تعذّر تهيئة إشعارات Push:', e);
    }
}

/**
 * تُستدعى عند تسجيل الخروج - تفك ربط الجهاز عن هوية المعلم الحالي، عشان
 * لو جهاز مشترك (كمبيوتر مكتب مثلاً) منبعتش إشعارات معلم لمعلم تاني بالغلط
 */
export function unlinkOnSignOut() {
    // بيرجّع Promise (بحد أقصى ثانية ونص): قبل كده الصفحة كانت بتتنقل لصفحة الدخول قبل ما فك الربط يخلص،
    // فالجهاز كان بيفضل يستقبل إشعارات المدرس اللي خرج
    return new Promise((resolve) => {
        let done = false;
        const finish = () => { if (!done) { done = true; resolve(); } };
        setTimeout(finish, document.getElementById('onesignal-sdk') ? 1500 : 3000);
        try {
            try { localStorage.removeItem(OS_SYNC_KEY); } catch (e) { /* تجاهل */ }
            if (!document.getElementById('onesignal-sdk')) {
                // v34: المكتبة ماتحمّلتش في الصفحة دي (بنحمّلها كل كام ساعة بس): نحمّلها عشان نفك ربط الجهاز
                if (typeof Notification === 'undefined' || Notification.permission !== 'granted') { finish(); return; }
            }
            // بنستنى التهيئة (init + login) تخلص الأول، وبعدين نفك الربط (عشان مايحصلش login بعد الـ logout)
            Promise.resolve(pushStarted || (document.getElementById('onesignal-sdk') ? null : startPush())).catch(() => null).then(() => {
                runWhenOneSignalReady(async (OneSignal) => {
                    try { await OneSignal.logout(); } catch (e) { /* تجاهل */ }
                    finish();
                });
            });
        } catch (e) { finish(); }
    });
}
