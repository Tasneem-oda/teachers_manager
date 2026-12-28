/**
 * api.js - طبقة الاتصال بـ API (n8n webhooks)
 * جميع الاتصالات بالخادم تمر من هنا
 */

import { CONFIG } from './config.js?v=128';
import { notePlanError, APIUtils, Storage } from './utils.js?v=128';
import { getFreshSession } from './session.js?v=128';
import { Resume, affectedBySleep, waitAfterResume } from './resume.js?v=128';
import { currentSyncVersion, syncTrusted } from './realtime-sync.js?v=128';
import { OfflineStore, localDay, requestPersistentStorage } from './offline-store.js?v=128';

/**
 * دالة أساسية لكل الطلبات
 * options.signal    : AbortSignal لإلغاء الطلب (زرار "إيقاف" في الشات مثلًا)
 * options.timeoutMs : مهلة قصوى للطلب (بدونها بيفضل منتظر لحد ما المتصفح يقطع)
 * options.fresh     : v30 — تجاهل الكاش القصير وهات من السيرفر
 */
async function apiCall(endpoint, method = 'GET', body = null, options = {}) {
    // App Patch v2: الاشتراك خلص = البرنامج واقف بالكامل (قراءة وحفظ) ماعدا الاشتراك والدفع (js/sidebar.js بيحدده)
    if (isBlockedByLock(endpoint)) {
        goToSubscriptionLock();
        throw { error: { code: 'SUBSCRIPTION_LOCKED', message: 'اشتراكك خلص. البرنامج هيرجع يشتغل أول ما تجدّد الاشتراك. بياناتك محفوظة.' } };
    }
    // وضع "قراءة فقط" بعد نهاية الفترة المجانية/الاشتراك (js/sidebar.js بيحدده):
    // القراءة شغالة عادي، والحفظ الجديد بيفتح نافذة الاشتراك بدل ما يتنفذ.
    if (isBlockedByReadOnly(endpoint, method, body)) {
        try { if (window.tmOpenSubscribePrompt) window.tmOpenSubscribePrompt(window.__tmReadOnlyReason); } catch (e) { /* تجاهل */ }
        throw { error: { code: 'READ_ONLY', message: 'التسجيل الجديد محتاج اشتراك. بياناتك كلها محفوظة.' } };
    }
    // v30: طلبات القراءة: نفس الطلب في نفس اللحظة = طلب واحد، وكاش قصير بين الصفحات (بيتمسح مع أي حفظ)
    const readKey = isReadRequest(endpoint, method, body, options) ? cacheKeyOf(endpoint, method, body) : null;
    if (readKey) {
        if (!options.fresh) {
            const hit = ReadCache.get(readKey);
            if (hit !== undefined) return hit;
        }
        // v124 (Offline المرحلة 1): البيانات اليومية بتتفتح فورًا من آخر نسخة على الجهاز، وتتحدّث في الخلفية
        if (!options.fresh && !options.noOfflineCache && SWR_PATHS.test(readKey.split(/[?#]/)[0])) {
            const e = await OfflineStore.get(currentUid(), readKey);
            if (e && swrUsable(readKey, e)) {
                if (!swrStillFresh(e)) swrRevalidate(readKey, endpoint, method, body, options, e.data);
                return e.data;
            }
        }
        if (inflight.has(readKey)) return inflight.get(readKey);
        const p = apiCallNow(endpoint, method, body, options).then((data) => { ReadCache.put(readKey, data); return data; });
        inflight.set(readKey, p);
        try { return await p; } finally { inflight.delete(readKey); }
    }
    const data = await apiCallNow(endpoint, method, body, options);
    if (String(method).toUpperCase() !== 'GET' && !readKey && !isQuiet(body)) { ReadCache.clear(); swrMarkDirty(); }
    return data;
}

// ============================================================ v124: Offline المرحلة 1 — «افتح من الجهاز، وحدّث في الخلفية»
// القراءات اليومية اللي بتتعرض من آخر نسخة محفوظة (IndexedDB — js/offline-store.js) ثم بتتحدّث لوحدها
const SWR_PATHS = /^\/(get-dashboard|get-students|get-student|student-overview|student-billing|get-schedules|get-today-lessons|get-personal-events|list-books|get-notes|get-lesson-history|billing-due|teacher-settings|groups|group-billing|app-hub|get-teaching-profile)$/;
// بيانات «النهارده»: النسخة المحفوظة من يوم تاني مابتتعرضش طول ما النت شغال (من غير نت بتتعرض عادي)
const SWR_TODAY = /^\/(get-dashboard|get-today-lessons|billing-due|get-personal-events|student-billing|group-billing|app-hub)$/;
const currentUid = () => { try { const p = JSON.parse(localStorage.getItem('user_profile') || 'null'); return (p && p.id) || ''; } catch (e) { return ''; } };
// الصفحات اللي بتعيد الرسم لوحدها لما الجديد يوصل (onAppResume في js/auto-refresh.js) — باقي الصفحات: السيرفر الأول، والنسخة المحفوظة من غير نت بس
const SWR_PAGES = /^\/(dashboard|students|student|schedule|groups|group)?(\.html)?$/;
const swrPageOk = () => { try { return window.__tmSWRPage === true || (window.__tmSWRPage !== false && SWR_PAGES.test(location.pathname)); } catch (e) { return false; } };
// آخر حفظ من الجهاز ده / تغيير من تابة أو جهاز تاني: أي نسخة محفوظة قبلها مابتتعرضش والنت شغال
const DIRTY_KEY = 'tm_swr_dirty_v1';
const swrDirtyAt = () => { try { return Number(localStorage.getItem(DIRTY_KEY) || 0); } catch (e) { return 0; } };
function swrMarkDirty() { try { localStorage.setItem(DIRTY_KEY, String(Date.now())); } catch (e) { /* تجاهل */ } }
function swrUsable(readKey, e) {
    if (navigator.onLine === false) return true;                     // من غير نت: أي نسخة أحسن من شاشة فاضية
    if (!swrPageOk()) return false;
    if (e.at <= swrDirtyAt()) return false;                           // اتحفظ/اتغيّر حاجة بعد النسخة دي
    const cur = currentSyncVersion();
    if (cur && e.ver && e.ver !== cur && syncTrusted()) return false; // المزامنة متأكدة إن البيانات اتغيّرت
    if (SWR_TODAY.test(readKey.split(/[?#]/)[0]) && e.day !== localDay()) return false;
    return true;
}
// مفيش داعي نسأل السيرفر: نفس رقم المزامنة (يعني مفيش أي تغيير في بيانات المدرس) ولسه من أقل من 10 دقايق
function swrStillFresh(e) {
    const cur = currentSyncVersion();
    return !!(e.ver && cur && e.ver === cur && syncTrusted() && Date.now() - e.at < 10 * 60 * 1000);
}
const swrRunning = new Set();
let swrTimer = null;
function swrRevalidate(readKey, endpoint, method, body, options, cached) {
    if (swrRunning.has(readKey) || inflight.has(readKey)) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    swrRunning.add(readKey);
    let before = '';
    try { before = JSON.stringify(cached); } catch (e) { before = ''; }
    apiCallNow(endpoint, method, body, { ...options, __swr: true }).then((data) => {
        ReadCache.put(readKey, data);
        let changed = true;
        try { changed = JSON.stringify(data) !== before; } catch (e) { changed = true; }
        // الجديد مختلف عن اللي اتعرض: الصفحة تعيد الرسم (js/auto-refresh.js) — مرة واحدة لكل كذا تحديث مع بعض
        if (changed) { clearTimeout(swrTimer); swrTimer = setTimeout(() => { try { window.dispatchEvent(new CustomEvent('tm:swr-updated')); } catch (e) { /* تجاهل */ } }, 400); }
    }).catch(() => { /* من غير نت/عطل: اللي اتعرض من الجهاز كفاية */ }).finally(() => swrRunning.delete(readKey));
}

/**
 * v35.1: بوابة الطلبات — السجلات بيّنت إن الصفحة بتطلب 10-14 حاجة في نفس اللحظة من n8n، والسيرفر
 * بيبطّأ كلها مع بعض (4-30 ثانية بدل أقل من ثانية). دلوقتي: 4 طلبات بس في نفس الوقت،
 * واللي المدرس مستنيه (حفظ/بيانات الصفحة) قبل الحاجات الجانبية (الإشعارات/الاشتراك/دليل البداية).
 */
const LONG_RUNNING = /ai-chat|assistant|copilot|ask-sources|prepare-lesson|book-ocr|book-index|finish-book|export-data|group-ai|get-book-content/;
const LOW_PRIORITY = /get-notifications|check-subscription|onboarding-status|track-events|get-teaching-profile|push|billing-due/;
function gatePriority(endpoint, method, body, options) {
    if (options && options.priority) return options.priority === 'low' ? 0 : 2;
    if (String(method).toUpperCase() !== 'GET' && !(body && QUIET_ACTIONS.includes(body.action)) && !isReadRequest(endpoint, method, body)) return 2;   // حفظ
    if (LOW_PRIORITY.test(String(endpoint)) || (body && QUIET_ACTIONS.includes(body.action))) return 0;
    return 1;
}
const Gate = (() => {
    const MAX = 4;
    let active = 0;
    const waiting = [];
    const next = () => {
        while (active < MAX && waiting.length) {
            waiting.sort((a, b) => b.p - a.p || a.t - b.t);
            const w = waiting.shift();
            if (w.dead) continue;
            active += 1;
            w.go();
        }
    };
    return {
        enter(p, signal, endpoint) {
            // الطلبات الطويلة (ذكاء اصطناعي/معالجة كتب) مابتحجزش مكان
            if (LONG_RUNNING.test(String(endpoint || ''))) return Promise.resolve(() => {});
            return new Promise((resolve, reject) => {
                let done = false;
                const release = () => { if (done) return; done = true; active -= 1; next(); };
                const w = { p, t: Date.now(), dead: false, go: () => resolve(release) };
                if (signal) signal.addEventListener('abort', () => { if (!w.dead && waiting.includes(w)) { w.dead = true; waiting.splice(waiting.indexOf(w), 1); reject(Object.assign(new Error('aborted'), { name: 'AbortError' })); } }, { once: true });
                waiting.push(w);
                next();
            });
        }
    };
})();

/**
 * v35: بعد ما الجهاز ينام/التاب تتجمّد: نستنى النت والجلسة يجهزوا قبل الطلب،
 * ولو الطلب اتقطع بسبب النوم نعيده مرة لوحدنا بدل رسالة "تعذّر الاتصال" (js/resume.js)
 */
async function apiCallNow(endpoint, method = 'GET', body = null, options = {}) {
    await waitAfterResume(() => getFreshSession());
    try {
        return await apiCallOnce(endpoint, method, body, options);
    } catch (err) {
        if (!err || !err.__resumeRetry) throw err;
        delete err.__resumeRetry;
        await waitAfterResume(() => getFreshSession());
        return apiCallOnce(endpoint, method, body, { ...options, __retry: true });
    }
}

async function apiCallOnce(endpoint, method = 'GET', body = null, options = {}) {
    const rc = Resume.count;
    // مؤقّت المهلة + إلغاء خارجي في AbortController واحد
    const controller = new AbortController();
    let timedOut = false;
    let timer = null;
    const onExternalAbort = () => controller.abort();
    if (options.signal) {
        if (options.signal.aborted) controller.abort();
        else options.signal.addEventListener('abort', onExternalAbort, { once: true });
    }
    // مهلة افتراضية لكل الطلبات: لو n8n تقيل، المدرس يشوف رسالة واضحة بدل ما يفضل مستني
    const timeoutMs = options.timeoutMs === 0 ? 0 : (options.timeoutMs || 30000);
    if (timeoutMs) {
        timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
    }

    const t0 = Date.now();
    let failure = null;
    const isRead = String(method).toUpperCase() === 'GET' || isReadRequest(endpoint, method, body, { offlineCache: options.offlineCache });
    try {
        const url = APIUtils.buildUrl(endpoint);
        const send = async (session) => {
            const fetchOptions = { method, headers: APIUtils.buildHeaders(session.access_token), signal: controller.signal };
            if (body && method !== 'GET') fetchOptions.body = JSON.stringify(body);
            // v124: الطلب يكمّل حتى لو الصفحة اتقفلت/راحت الخلفية (الطابور) — المتصفح بيسمح لحد 64KB
            if (options.keepalive && (!fetchOptions.body || fetchOptions.body.length < 60000)) fetchOptions.keepalive = true;
            rememberAuthForSW(session);
            let response;
            let release = null;
            try {
                release = await Gate.enter(gatePriority(endpoint, method, body, options), controller.signal, endpoint);
                response = await fetch(url, fetchOptions);
            } catch (netError) {
                if (netError && netError.name === 'AbortError') {
                    if (timedOut) throw { error: { code: 'TIMEOUT', message: 'استغرق الطلب وقتًا أطول من المتوقع. حاول مرة أخرى.' } };
                    throw { error: { code: 'ABORTED', message: 'تم إلغاء الطلب' }, aborted: true };
                }
                throw { error: { code: 'NETWORK', message: 'تعذّر الاتصال بالخادم. تأكد من اتصالك بالإنترنت وحاول مرة أخرى.' } };
            } finally { if (release) release(); }
            return APIUtils.handleResponse(response);
        };

        // 1. جلسة صالحة (بساعة السيرفر) — النت الضعيف مايتعاملش كأن المدرس اتسجّل خروجه
        let session = await getSessionOrRedirect();
        let data;
        try {
            data = await send(session);
        } catch (err) {
            if (err && err.status === 401) {
                // v30: التوكن اتجدد/خلص: نجدّد ونعيد الطلب مرة واحدة بدل ما نطلّع المدرس برّه
                session = await getSessionOrRedirect({ force: true, rejected: session.access_token });
                data = await send(session);
            } else if (err && (err.status === 503 && err.error && err.error.code === 'AUTH_UNAVAILABLE')) {
                // التحقق من الحساب اتأخر ثواني (الطلب ماتنفذش أصلًا): نعيد بأمان حتى لو حفظ
                await sleep(900);
                data = await send(session);
            } else if (isRead && err && (err.status >= 500 || (err.error && err.error.code === 'SERVER_BUSY'))) {
                // قراءة بس: عطل لحظي في السيرفر (DNS / قاعدة البيانات) → محاولة تانية بعد ثانية
                await sleep(1000);
                data = await send(session);
            } else {
                throw err;
            }
        }

        if ((method === 'GET' || options.offlineCache) && !options.noOfflineCache) OfflineCache.put(cacheKeyOf(endpoint, method, body), data, session.user && session.user.id);
        // v124: نسخة دايمة على الجهاز للقراءات اليومية (الفتح الفوري + من غير نت)
        if (isRead && !options.noOfflineCache && SWR_PATHS.test(String(endpoint).split('?')[0])) OfflineStore.put(session.user && session.user.id, cacheKeyOf(endpoint, method, body), data, currentSyncVersion());
        markOnline();
        // v29.8: حفظ حاجة (حصة/موعد/طالب…): التابات والأجهزة التانية تتحدّث على طول
        const quiet = isQuiet(body);   // v32/v33: مش تغيير بيانات
        if (method !== 'GET' && !isRead && !quiet && !/track-events|notifications|ai-chat|assistant|ask-sources|prepare-lesson|owner-/i.test(endpoint)) {
            ReadCache.clear();
            import('./auto-refresh.js?v=128').then((m) => m.announceChange(endpoint)).catch(() => { /* تجاهل */ });
        }
        return data;

    } catch (error) {
        if (error && error.error && error.error.code === 'AUTH_EXPIRED') {
            throw error;
        }
        // v35: الطلب اتقطع لأن الجهاز نام/التاب اتجمّدت (أو طلع أول ما صحي قبل النت): نعيده مرة
        const code = error && error.error && error.error.code;
        if (!options.__retry && !error.aborted && (code === 'NETWORK' || code === 'TIMEOUT') && affectedBySleep(t0, rc, timeoutMs)) {
            // الحفظ: نعيد بس لو الطلب فشل فورًا (ماوصلش السيرفر أصلًا) عشان مايتكررش
            const fastFail = code === 'NETWORK' && Date.now() - t0 < 4000;
            if (isRead || fastFail) { error.__resumeRetry = true; throw error; }
        }

        // 401 بعد التجديد: (403 ممكن تكون قاعدة عمل، فمانخرجش المدرس بسببها)
        // v116: n8n بيرد 401 كمان لو ماقدرش يوصل لـ Supabase لحظتها (DNS/بطء). فبنسأل Supabase بنفسنا:
        // الخروج بس لو هي كمان رفضت الجلسة، غير كده مشكلة مؤقتة والمدرس يفضل داخل.
        if (error && error.status === 401 && !window.__tmGuestOk) {   // v40: صفحات بتشتغل من غير دخول (المصحف) مابتتحوّلش لصفحة الدخول
            if (await sessionRejectedBySupabase()) {
                try { await window.supabaseClient.auth.signOut({ scope: 'local' }); } catch (e) { /* تجاهل */ }
                window.location.href = 'login.html';
            } else {
                error = { status: 503, error: { code: 'SERVER_BUSY', message: 'الخادم مقدرش يتأكد من حسابك دلوقتي. جرّب تاني كمان شوية.' } };
            }
        }

        // v29.5: مفيش نت: صفحات القراءة بتعرض آخر بيانات اتحمّلت بدل رسالة خطأ
        if ((method === 'GET' || options.offlineCache) && isNetworkFailure(error) && !options.noOfflineCache) {
            const cached = OfflineCache.get(cacheKeyOf(endpoint, method, body));
            if (cached !== undefined) { markOffline(true); return cached; }
            // v124: النسخة الدايمة (IndexedDB) — أكبر وبتفضل بعد قفل البرنامج
            const stored = await OfflineStore.get(currentUid(), cacheKeyOf(endpoint, method, body));
            if (stored) { markOffline(true); return stored.data; }
        }
        // v35.6: "الخادم مشغول" أو طلب طويل اتأخر مش معناه إن النت قطع: البانر بيظهر بس لو الطلب ماوصلش أصلًا
        if (error && error.error && (error.error.code === 'NETWORK' || (error.error.code === 'TIMEOUT' && navigator.onLine === false))) markOffline(false);

        failure = error;
        throw error;
    } finally {
        if (timer) clearTimeout(timer);
        if (options.signal) options.signal.removeEventListener('abort', onExternalAbort);
        // تتبع: الطلبات البطيئة/الفاشلة (js/track.js)
        try { if (window.__tmTrackApi && !options.__swr) window.__tmTrackApi(endpoint, Date.now() - t0, failure); } catch (e) { /* تجاهل */ }
    }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** v116: true بس لو Supabase نفسها رفضت التوكن (الجلسة انتهت فعلًا). نت/عطل في Supabase = false */
async function sessionRejectedBySupabase() {
    try {
        const { data, error } = await window.supabaseClient.auth.getUser();
        if (data && data.user) return false;
        return !!error && (error.status === 401 || error.status === 403 || error.name === 'AuthSessionMissingError');
    } catch (e) { return false; }
}

// ============================================================ v31: كاش القراءة المختوم برقم المزامنة
// التنقل بين الصفحات (الرئيسية ← الطلاب ← الجدول) كان بيطلب نفس البيانات من n8n كل مرة.
// دلوقتي: كل رد محفوظ على الجهاز مختوم برقم "عدّاد التغييرات" بتاع المدرس (js/realtime-sync.js).
//  - الرقم ماتغيّرش والمزامنة شغالة ← الكاش صالح لحد 10 دقايق (التنقل فوري).
//  - الرقم اتغيّر (حفظ من أي جهاز) ← الكاش بيتمسح والبيانات تيجي جديدة.
//  - المزامنة مش متأكدة (أول تحميل / من غير نت) ← 40 ثانية بس زي الأول.
export const MONEY_MODES = ['per_lesson', 'monthly', 'hourly'];
const READ_ACTIONS = { '/app-hub': ['library', 'public_list', 'games_list', 'billing_money', 'billing_money_all', 'games_public_list'], '/groups': ['list', 'get'], '/group-session': ['prepare'], '/group-billing': ['month'], '/teacher-settings': ['get'], '/lesson-tools': ['board_list'], '/student-portal': ['status', 'msg_list', 'settings_get'], '/growth': ['growth_get', 'event_rem_list'] };
const NO_READ_CACHE = /academy|student-tests|notifications|check-subscription|bootstrap-session|get-book-content|ai-chat|assistant|copilot|ask-sources|prepare-lesson|track-events|export-data/;
// v33: طلبات مش بتغيّر بيانات المدرس (فمابنمسحش الكاش ولا بنحدّث الأجهزة التانية)
const QUIET_ACTIONS = ['copilot', 'videos', 'video_seen', 'push_status', 'test', 'hello', 'ann_seen', 'ann_click', 'ann_dismiss', 'journey_mark', 'game_played', 'public_download', 'track', 'game_public_played', 'growth_save', 'growth_status', 'growth_mark', 'event_rem_save'];
// v99: قراءات الأكاديمية مابتغيّرش بيانات المدرس
const ACADEMY_READS = ['me', 'overview', 'students', 'student', 'invite_info', 'invites', 'admin_list'];
function isQuiet(body) { return !!(body && QUIET_ACTIONS.includes(body.action) || (body && body.__acadRead) || (body && body.action === 'book_meta' && body.opened && !('category' in body) && !('pinned' in body))); }
function isReadRequest(endpoint, method, body, options = {}) {
    const path = String(endpoint || '').split('?')[0];
    if (NO_READ_CACHE.test(path)) return false;
    if (String(method || 'GET').toUpperCase() === 'GET') return true;
    const acts = READ_ACTIONS[path];
    return !!(acts && body && acts.includes(body.action));
}
const inflight = new Map();
export const ReadCache = (() => {
    const KEY = 'tm_rc_v2';
    const TTL = 40 * 1000;
    const TTL_SYNCED = 10 * 60 * 1000;
    const uid = () => { try { const p = JSON.parse(localStorage.getItem('user_profile') || 'null'); return (p && p.id) || ''; } catch (e) { return ''; } };
    let mem = null;
    const load = () => {
        if (mem) return mem;
        try { mem = JSON.parse(sessionStorage.getItem(KEY) || '{}') || {}; } catch (e) { mem = {}; }
        return mem;
    };
    const persist = () => { try { sessionStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { mem = {}; try { sessionStorage.removeItem(KEY); } catch (er) { /* تجاهل */ } } };
    return {
        get(k) {
            const m = load();
            const e = m[uid() + '|' + k];
            if (!e || Date.now() < e.at) return undefined;
            const age = Date.now() - e.at;
            const cur = currentSyncVersion();
            if (e.ver && cur && e.ver !== cur) return undefined;           // حصل تغيير بعد ما اتحفظ
            const fresh = (e.ver && cur && e.ver === cur && syncTrusted()) ? age <= TTL_SYNCED : age <= TTL;
            if (!fresh) return undefined;
            try { return JSON.parse(e.v); } catch (er) { return undefined; }
        },
        /** ختم اللي اتحمّل بعد حفظ من الجهاز ده برقم المزامنة الجديد (عشان مايتعادش تحميله) */
        restamp(ver, since) {
            const m = load();
            let changed = false;
            Object.keys(m).forEach((x) => { if (m[x].at >= since || (!m[x].ver && m[x].at >= Date.now() - TTL)) { m[x].ver = ver; changed = true; } });
            if (changed) persist();
        },
        put(k, data) {
            try {
                const v = JSON.stringify(data);
                if (v.length > 200 * 1024) return;
                const m = load();
                const now = Date.now();
                Object.keys(m).forEach((x) => { if (now - m[x].at > TTL_SYNCED) delete m[x]; });
                m[uid() + '|' + k] = { at: now, v, ver: currentSyncVersion() };
                persist();
            } catch (e) { /* تجاهل */ }
        },
        clear() { mem = {}; try { sessionStorage.removeItem(KEY); } catch (e) { /* تجاهل */ } }
    };
})();
if (typeof window !== 'undefined' && !window.__tmReadCacheWired) {
    window.__tmReadCacheWired = true;
    // تغيير من تابة/جهاز تاني، أو تحديث تلقائي: البيانات لازم تيجي من السيرفر
    window.addEventListener('tm:cache-invalidate', () => { ReadCache.clear(); swrMarkDirty(); });
    window.addEventListener('storage', (e) => { if (e.key === 'tm_data_changed') ReadCache.clear(); });
    // رقم المزامنة وصل لأول مرة ← نختم الكاش الحالي (اللي اتحمّل من أقل من 40 ثانية)
    window.addEventListener('tm:sync-version', (e) => {
        const d = (e && e.detail) || {};
        if (d.first) ReadCache.restamp(d.v, Date.now() + 1);
    });
}

// ============================================================ v29.5: من غير نت
// طلبات القراءة اللي بتتبعت POST (المجموعات مثلًا) مفتاحها فيه نوع الطلب
const cacheKeyOf = (endpoint, method, body) => (method === 'GET' || !body ? endpoint : `${endpoint}#${JSON.stringify(body)}`);

/** الطلب فشل بسبب النت (مش رفض من الخادم) */
export function isNetworkFailure(err) {
    const code = err && err.error && err.error.code;
    return code === 'NETWORK' || code === 'TIMEOUT' || code === 'SERVER_BUSY' || (typeof navigator !== 'undefined' && navigator.onLine === false && !(err && err.status));
}
function emitNet(detail) { try { window.dispatchEvent(new CustomEvent('tm:net', { detail })); } catch (e) { /* تجاهل */ } }
function markOffline(fromCache) { emitNet({ online: false, fromCache: !!fromCache }); }
function markOnline() { if (window.__tmNetDown) emitNet({ online: true }); }

/** آخر رد لكل طلب قراءة (GET) محفوظ على الجهاز: بيتعرض لو النت قطع */
const OfflineCache = (() => {
    const PREFIX = 'tm_oc_';
    const INDEX = 'tm_oc_index_v1';
    const MAX_ITEMS = 30;
    const MAX_BYTES = 350 * 1024;
    const uid = () => { try { const p = JSON.parse(localStorage.getItem('user_profile') || 'null'); return (p && p.id) || ''; } catch (e) { return ''; } };
    const keyOf = (endpoint, u) => PREFIX + (u || uid()) + ':' + endpoint;
    const readIndex = () => { try { return JSON.parse(localStorage.getItem(INDEX) || '[]'); } catch (e) { return []; } };
    return {
        put(endpoint, data, u) {
            try {
                const txt = JSON.stringify({ at: Date.now(), data });
                if (txt.length > MAX_BYTES) return;
                const k = keyOf(endpoint, u);
                localStorage.setItem(k, txt);
                let idx = readIndex().filter((x) => x !== k); idx.push(k);
                while (idx.length > MAX_ITEMS) { const old = idx.shift(); try { localStorage.removeItem(old); } catch (e) { /* تجاهل */ } }
                localStorage.setItem(INDEX, JSON.stringify(idx));
            } catch (e) {
                // التخزين اتملى: نمسح الأقدم ونكمّل من غير كاش
                try { const idx = readIndex(); const old = idx.shift(); if (old) localStorage.removeItem(old); localStorage.setItem(INDEX, JSON.stringify(idx)); } catch (er) { /* تجاهل */ }
            }
        },
        get(endpoint) {
            try { const c = JSON.parse(localStorage.getItem(keyOf(endpoint)) || 'null'); return c ? c.data : undefined; } catch (e) { return undefined; }
        },
        getEntry(endpoint) {
            try { return JSON.parse(localStorage.getItem(keyOf(endpoint)) || 'null'); } catch (e) { return null; }
        },
        clear() { try { readIndex().forEach((k) => localStorage.removeItem(k)); localStorage.removeItem(INDEX); } catch (e) { /* تجاهل */ } }
    };
})();
export { OfflineCache };

/**
 * طابور "هيتبعت لما النت يرجع": للعمليات اللي الخادم بيعرف يمنع تكرارها (client_request_id)
 * زي تسجيل الحصة والغياب. بيتحفظ على الجهاز، فحتى لو المدرس قفل البرنامج بيتبعت أول ما يفتحه والنت شغال.
 */
// App Patch v1: اللوحة (تبويب 🛠️ التشغيل) تعرف لما حصة اتسجلت من غير نت وماتحفظتش (js/track.js بيبعتها لـ track-events)
/** v124: نطلب من المتصفح يصحّي sw.js أول ما النت يرجع (Background Sync — Chrome/Edge/أندرويد؛ Safari مابيدعموش فبيتبعت أول ما البرنامج يتفتح) */
function registerOutboxSync() {
    try {
        if (!navigator.serviceWorker) return;
        navigator.serviceWorker.ready.then((reg) => (reg.sync ? reg.sync.register('tm-outbox') : null)).catch(() => { /* تجاهل */ });
    } catch (e) { /* تجاهل */ }
}
let swAuthTok = '';
/** v124: آخر توكن صالح لـ sw.js (بيستخدمه بس قبل ما ينتهي — عمره مابيجدده، التجديد من الصفحة بس) */
function rememberAuthForSW(session) {
    try {
        if (!session || !session.access_token || session.access_token === swAuthTok) return;
        swAuthTok = session.access_token;
        OfflineStore.setAuth({ token: session.access_token, exp: session.expires_at || 0, uid: (session.user && session.user.id) || '', base: CONFIG.N8N_WEBHOOK_BASE, at: Date.now() });
    } catch (e) { /* تجاهل */ }
}

function outboxTrack(event, it, err, tries) {
    try {
        if (typeof window === 'undefined' || typeof window.__tmTrackEvent !== 'function') return;
        const code = (err && err.error && err.error.code) || (err && err.status) || 'ERR';
        window.__tmTrackEvent(event, { endpoint: String(it.endpoint || '').split('?')[0].slice(0, 40), code: String(code).slice(0, 30), tries: Number(tries) || 0, age_min: Math.round((Date.now() - (it.at || Date.now())) / 60000) });
    } catch (e) { /* تجاهل */ }
}

export const Outbox = (() => {
    const KEY = 'tm_outbox_v1';
    let flushing = null;
    const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return []; } };
    const write = (list) => {
        try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) { /* تجاهل */ }
        // v124: نسخة لـ sw.js عشان يبعت الطابور في الخلفية أول ما النت يرجع (حتى لو البرنامج مقفول)
        OfflineStore.setOutbox(list);
        if (list.length) registerOutboxSync();
        emit();
    };
    const emit = () => { try { window.dispatchEvent(new CustomEvent('tm:outbox', { detail: { count: read().length } })); } catch (e) { /* تجاهل */ } };
    const toast = (msg, ok = true) => import('./utils.js?v=128').then(({ ErrorHandler }) => (ok ? ErrorHandler.showSuccess(msg) : ErrorHandler.showError(msg, 7000))).catch(() => { /* تجاهل */ });
    return {
        list: read,
        count: () => read().length,
        add(item) {
            const list = read();
            const id = item.id || (item.body && item.body.client_request_id) || String(Date.now()) + Math.random().toString(36).slice(2);
            const next = list.filter((x) => x.id !== id);
            next.push({ id, endpoint: item.endpoint, method: item.method || 'POST', body: item.body, label: item.label || 'التسجيل', at: Date.now(), tries: 0, uid: currentUid() });
            write(next);
            return id;
        },
        async flush({ keepalive = false } = {}) {
            if (flushing) return flushing;
            flushing = (async () => {
                let sent = 0;
                // v124: اللي sw.js بعته في الخلفية يتشال من الطابور هنا
                const bySW = await OfflineStore.takeSentBySW();
                if (bySW.length) {
                    const done = read().filter((x) => bySW.includes(x.id));
                    if (done.length) {
                        write(read().filter((x) => !bySW.includes(x.id)));
                        done.forEach((it) => { try { window.dispatchEvent(new CustomEvent('tm:outbox-sent', { detail: it })); } catch (e) { /* تجاهل */ } });
                        sent += done.length;
                    }
                }
                if (typeof navigator !== 'undefined' && navigator.onLine === false) return sent;
                for (const it of read()) {
                    try {
                        await apiCall(it.endpoint, it.method, it.body, { timeoutMs: 25000, keepalive });
                        write(read().filter((x) => x.id !== it.id));
                        sent++;
                        try { window.dispatchEvent(new CustomEvent('tm:outbox-sent', { detail: it })); } catch (e) { /* تجاهل */ }
                    } catch (err) {
                        if (isNetworkFailure(err)) break;   // النت لسه مش ثابت: نكمّل بعدين
                        if (err && err.error && err.error.code === 'SUBSCRIPTION_LOCKED') break;   // App Patch v2: مقفول لحد التجديد: الحصص المستنية بتفضل محفوظة على الجهاز وتتبعت بعد التجديد
                        const tries = (it.tries || 0) + 1;
                        const server5xx = err && err.status >= 500;
                        if (server5xx && tries < 5) { write(read().map((x) => (x.id === it.id ? { ...x, tries } : x))); outboxTrack('outbox_retry', it, err, tries); break; }
                        write(read().filter((x) => x.id !== it.id));
                        outboxTrack('outbox_dropped', it, err, tries);
                        toast(`مقدرناش نحفظ "${it.label}": ${(err && err.error && err.error.message) || 'حصل خطأ'}. سجّلها تاني من فضلك.`, false);
                    }
                }
                if (sent) toast(sent === 1 ? 'رجع النت واتبعت اللي كان مستني ✓' : `رجع النت واتبعت ${sent} حاجات كانت مستنية ✓`);
                return sent;
            })();
            try { return await flushing; } finally { flushing = null; }
        }
    };
})();

if (typeof window !== 'undefined' && !window.__tmOutboxWired) {
    window.__tmOutboxWired = true;
    window.addEventListener('online', () => { setTimeout(() => Outbox.flush(), 1500); });
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') { Outbox.flush(); return; }
        // v124: البرنامج راح الخلفية (أو الشاشة قفلت): نبعت دلوقتي بطلب بيكمّل لوحده، ونسيب sw.js يكمّل لو فشل
        if (Outbox.count()) { registerOutboxSync(); Outbox.flush({ keepalive: true }); }
    });
    window.addEventListener('pageshow', () => { if (Outbox.count()) Outbox.flush(); });
    window.addEventListener('focus', () => { if (Outbox.count()) Outbox.flush(); });
    setTimeout(() => { Outbox.flush(); OfflineStore.setOutbox(Outbox.list()); requestPersistentStorage(); OfflineStore.prune(); }, 2500);
    setInterval(() => { if (Outbox.count() && document.visibilityState === 'visible') Outbox.flush(); }, 20000);
    // sw.js بعت حاجة في الخلفية، أو بيطلب من الصفحة المفتوحة تبعت هي (معاها توكن جديد)
    try {
        if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', (e) => {
            const t = e.data && e.data.type;
            if (t === 'tm:outbox-sw-sent' || t === 'tm:outbox-flush') Outbox.flush();
        });
    } catch (e) { /* تجاهل */ }
}

let billingDueCache = null;

// ------------------------------------------------------------------ v30: تعارض المواعيد
let conflictAsk = null;   // سؤال واحد لكل الأيام اللي بتتحفظ مع بعض
async function askAllowConflict(message) {
    if (conflictAsk) return conflictAsk;
    conflictAsk = import('./utils.js?v=128').then(({ askChoice }) => askChoice({
        title: '⚠️ الميعاد ده فيه حصة تانية',
        message: message || 'الميعاد ده بيتعارض مع حصة تانية متسجلة. لو ده مقصود احفظ الحصتين في نفس الميعاد، وهيظهروا في الجدول بعلامة تعارض.',
        choices: [{ label: 'احفظ الحصتين في نفس الميعاد', value: 'force' }],
        cancelLabel: 'أغيّر الميعاد'
    })).then((v) => v === 'force');
    try { return await conflictAsk; } finally { setTimeout(() => { conflictAsk = null; }, 1500); }
}
async function saveScheduleWithConflict(send, data) {
    try {
        return await send(data);
    } catch (err) {
        const code = err && err.error && err.error.code;
        if (code !== 'SCHEDULE_CONFLICT') throw err;
        if (data && data.allow_conflict) {
            throw { error: { code: 'SCHEDULE_CONFLICT', message: 'فيه حصة تانية في نفس الميعاد. غيّر الميعاد أو جرّب تاني بعد شوية.' }, status: err.status };
        }
        if (!(await askAllowConflict())) throw { error: { code: 'CANCELLED', message: 'ماتحفظش: غيّر الميعاد.' }, cancelled: true };
        return await saveScheduleWithConflict(send, { ...data, allow_conflict: true });
    }
}
// ==================== v35.6: رفع ملفات الكتب بشكل يتحمّل نت الموبايل ====================
// المشكلة اللي كانت بتحصل (خصوصًا موبايلات Infinix/Tecno): الرفع يفشل بعد ثواني والبرنامج يقول "النت قطع"
// مع إن النت شغال وباقي البرنامج شغال. السببين:
//  1) الملف نفسه مش بيتقري من الموبايل وقت الرفع (ملف من واتساب/درايف/مدير ملفات الشركة مش متنزّل فعلًا)
//     → المتصفح بيرجّع "Failed to fetch" فكنا بنفتكره نت. دلوقتي بنقرا الملف الأول ولو فشل بنقول السبب الحقيقي.
//  2) طلب واحد كبير على نت موبايل ضعيف بيتقطع → دلوقتي الملف بيترفع حتت (6 ميجا) ولو حتة وقعت بنكمّل من مكانها.
const TUS_CHUNK = 6 * 1024 * 1024;   // سوبابيز بيطلب 6 ميجا بالظبط لكل حتة
const upErr = (code, message, extra = {}) => ({ error: { code, message }, ...extra });
const b64 = (v) => btoa(unescape(encodeURIComponent(String(v))));
const waitMs = (ms, signal) => new Promise((res, rej) => {
    const t = setTimeout(res, ms);
    if (signal) signal.addEventListener('abort', () => { clearTimeout(t); rej(upErr('ABORTED', 'اتلغى', { aborted: true })); }, { once: true });
});
async function waitOnline(signal, maxMs = 30000) {
    const t0 = Date.now();
    while (typeof navigator !== 'undefined' && navigator.onLine === false && Date.now() - t0 < maxMs) await waitMs(1000, signal);
}
/** النت شغال فعلًا؟ (طلب صغير لسيرفر التخزين نفسه) */
async function serverReachable() {
    try {
        const c = new AbortController(); const t = setTimeout(() => c.abort(), 6000);
        const r = await fetch(`${CONFIG.SUPABASE_URL}/auth/v1/health`, { headers: { apikey: CONFIG.SUPABASE_ANON_KEY }, signal: c.signal, cache: 'no-store' });
        clearTimeout(t); return r.status > 0;
    } catch (e) { return false; }
}
async function readWholeFile(file) {
    try {
        const buf = await file.arrayBuffer();
        if (file.size && buf.byteLength !== file.size) throw new Error('short read');
        return new Blob([buf], { type: file.type || 'application/octet-stream' });
    } catch (e) {
        throw upErr('FILE_READ', 'الموبايل مش قادر يقرا الملف ده (غالبًا مش متنزّل على الموبايل نفسه، زي ملف من واتساب أو جوجل درايف). نزّله الأول على الموبايل وبعدين اختاره من "التنزيلات" أو "Downloads".', { kind: 'read' });
    }
}
const authHeaders = (session) => ({ Authorization: `Bearer ${session.access_token}`, apikey: CONFIG.SUPABASE_ANON_KEY });

/** XHR بنسبة تقدّم — بيرجّع {status, headers(name), text} أو بيرمي NETWORK/TIMEOUT/ABORTED */
function xhrSend(method, url, headers, body, { onProgress, signal, timeout = 0 } = {}) {
    return new Promise((resolve, reject) => {
        const x = new XMLHttpRequest();
        x.open(method, url);
        Object.entries(headers).forEach(([k, v]) => x.setRequestHeader(k, v));
        if (timeout) x.timeout = timeout;
        if (onProgress && x.upload) x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded, e.total); };
        x.onload = () => resolve({ status: x.status, header: (n) => x.getResponseHeader(n), text: x.responseText });
        x.onerror = () => reject(upErr('NETWORK', 'net', { kind: 'net' }));
        x.ontimeout = () => reject(upErr('TIMEOUT', 'timeout', { kind: 'net' }));
        x.onabort = () => reject(upErr('ABORTED', 'اتلغى', { aborted: true }));
        if (signal) {
            if (signal.aborted) { reject(upErr('ABORTED', 'اتلغى', { aborted: true })); return; }
            signal.addEventListener('abort', () => { try { x.abort(); } catch (e) { /* تجاهل */ } }, { once: true });
        }
        x.send(body);
    });
}
function httpFail(res) {
    let msg = '';
    try { const j = JSON.parse(res.text || '{}'); msg = j.message || j.error || ''; } catch (e) { /* تجاهل */ }
    if (res.status === 413 || /too large|exceeded|maximum allowed size/i.test(msg)) return upErr('TOO_LARGE', 'الملف أكبر من المسموح في تخزين البرنامج.', { status: res.status });
    if (res.status === 409 || /exists|duplicate/i.test(msg)) return upErr('EXISTS', 'exists', { status: res.status });
    return upErr('UPLOAD_FAILED', 'الرفع ماكملش. جرّب تاني بعد شوية.', { status: res.status, kind: 'http' });
}
const retryable = (e) => e && !e.aborted && (e.error?.code === 'NETWORK' || e.error?.code === 'TIMEOUT' || (e.status >= 500) || e.status === 429);

async function uploadSingle(url, blob, contentType, { onProgress, signal }) {
    const session = await getFreshSession();
    const res = await xhrSend('POST', url, { ...authHeaders(session), 'x-upsert': 'false', 'Content-Type': contentType }, blob, { onProgress, signal, timeout: 10 * 60 * 1000 });
    if (res.status >= 200 && res.status < 300) return;
    const e = httpFail(res);
    if (e.error.code === 'EXISTS') return;
    throw e;
}

async function uploadTus(bucket, objectName, blob, contentType, { onProgress, signal }) {
    const base = `${CONFIG.SUPABASE_URL}/storage/v1/upload/resumable`;
    let session = await getFreshSession();
    const create = await xhrSend('POST', base, {
        ...authHeaders(session), 'x-upsert': 'false', 'Tus-Resumable': '1.0.0', 'Upload-Length': String(blob.size),
        'Upload-Metadata': `bucketName ${b64(bucket)},objectName ${b64(objectName)},contentType ${b64(contentType)},cacheControl ${b64('3600')}`
    }, null, { signal, timeout: 60000 });
    if (create.status === 409) return;   // اترفع قبل كده
    if (create.status === 404 || create.status === 405 || create.status === 501) throw upErr('NO_TUS', 'no tus');
    if (create.status !== 201 || !create.header('Location')) throw httpFail(create);
    let loc = create.header('Location');
    if (!/^https?:/i.test(loc)) loc = new URL(loc, CONFIG.SUPABASE_URL).href;
    if (location.protocol === 'https:') loc = loc.replace(/^http:/i, 'https:');
    let offset = 0;
    let fails = 0;
    while (offset < blob.size) {
        const end = Math.min(blob.size, offset + TUS_CHUNK);
        try {
            session = await getFreshSession();
            const res = await xhrSend('PATCH', loc, { ...authHeaders(session), 'Tus-Resumable': '1.0.0', 'Upload-Offset': String(offset), 'Content-Type': 'application/offset+octet-stream' },
                blob.slice(offset, end), { signal, timeout: 3 * 60 * 1000, onProgress: (l) => onProgress && onProgress(offset + l, blob.size) });
            if (res.status === 204 || res.status === 200) {
                offset = Number(res.header('Upload-Offset')) || end; fails = 0;
                if (onProgress) onProgress(offset, blob.size);
                continue;
            }
            if (res.status === 409) {   // الأوفست اتلخبط: نسأل السيرفر وصل لحد فين
                const h = await xhrSend('HEAD', loc, { ...authHeaders(session), 'Tus-Resumable': '1.0.0' }, null, { signal, timeout: 30000 });
                offset = Number(h.header('Upload-Offset')) || offset; continue;
            }
            throw httpFail(res);
        } catch (e) {
            if (!retryable(e) || ++fails > 5) throw e;
            await waitOnline(signal);
            await waitMs(Math.min(15000, 1500 * 2 ** (fails - 1)), signal);
            try {   // نكمّل من آخر حتة السيرفر استلمها
                const h = await xhrSend('HEAD', loc, { ...authHeaders(await getFreshSession()), 'Tus-Resumable': '1.0.0' }, null, { signal, timeout: 30000 });
                if (h.status === 200 && h.header('Upload-Offset') != null) offset = Number(h.header('Upload-Offset'));
                else if (h.status === 404 || h.status === 410) throw upErr('UPLOAD_FAILED', 'الرفع وقف من عند السيرفر. جرّب ترفعه تاني.');
            } catch (er) { if (er && (er.aborted || er.error?.code === 'UPLOAD_FAILED')) throw er; }
        }
    }
}

/** الرفع لتخزين البرنامج: بيقرا الملف الأول، وبيرفع حتت مع إعادة المحاولة، وبيقول سبب الفشل الحقيقي */
export async function uploadResilient(storagePath, file, { onProgress, signal, bucket: toBucket } = {}) {
    const bucket = toBucket || CONFIG.BOOKS_SETTINGS.BUCKET;
    const contentType = file.type || 'application/octet-stream';
    const blob = await readWholeFile(file);
    const url = `${CONFIG.SUPABASE_URL}/storage/v1/object/${bucket}/${String(storagePath).split('/').map(encodeURIComponent).join('/')}`;
    let tries = 0;
    for (;;) {
        try {
            if (blob.size > TUS_CHUNK) {
                try { await uploadTus(bucket, storagePath, blob, contentType, { onProgress, signal }); }
                catch (e) { if (e && e.error?.code === 'NO_TUS') await uploadSingle(url, blob, contentType, { onProgress, signal }); else throw e; }
            } else {
                await uploadSingle(url, blob, contentType, { onProgress, signal });
            }
            if (onProgress) onProgress(blob.size, blob.size);
            return storagePath;
        } catch (e) {
            if (e && e.aborted) throw e;
            if (retryable(e) && ++tries <= 2) { await waitOnline(signal); await waitMs(2000 * tries, signal); continue; }
            if (e && (e.error?.code === 'NETWORK' || e.error?.code === 'TIMEOUT')) {
                const up = navigator.onLine !== false && await serverReachable();
                throw upErr(e.error.code, up
                    ? 'الاتصال بسيرفر التخزين بيتقطع أثناء الرفع رغم إن النت شغال (غالبًا النت ضعيف أو موفّر البيانات/البطارية في الموبايل بيوقفه). جرّب على واي فاي، وخلي الشاشة مفتوحة لحد ما يخلص.'
                    : 'النت قطع أثناء الرفع. اتأكد من النت وجرّب تاني.', { kind: up ? 'net_server' : 'offline' });
            }
            throw e;
        }
    }
}

const signedUrlCache = new Map();

/**
 * الجلسة الحالية (v30: بساعة السيرفر، وبتتجدد قبل ما تخلص). لو التجديد فشل بسبب النت (مش لأن الجلسة انتهت)
 * بنرمي خطأ "نت" بدل ما نودّي المدرس لصفحة الدخول.
 */
async function getSessionOrRedirect({ force = false, rejected = null } = {}) {
    let session = null;
    try {
        session = await getFreshSession({ force, rejected });
    } catch (e) {
        throw { error: { code: 'NETWORK', message: 'تعذّر الاتصال بالخادم. تأكد من اتصالك بالإنترنت وحاول مرة أخرى.' } };
    }
    if (session) return session;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw { error: { code: 'NETWORK', message: 'تعذّر الاتصال بالخادم. تأكد من اتصالك بالإنترنت وحاول مرة أخرى.' } };
    }
    if (typeof window !== 'undefined' && window.__tmGuestOk) throw { error: { code: 'GUEST', message: 'سجّل الدخول عشان يتحفظ على حسابك.' } };
    try { await window.supabaseClient.auth.signOut({ scope: 'local' }); } catch (e) { /* تجاهل */ }
    window.location.href = 'login.html';
    throw { error: { code: 'AUTH_EXPIRED', message: 'انتهت الجلسة، سجّل الدخول تاني.' } };
}

// الطلبات اللي مسموحة حتى في وضع القراءة فقط (الاشتراك، الاقتراحات، الإشعارات)
// (get-book-content و ask مش "حفظ": قراءة الكتب مسموحة زي ما وعدنا المدرس في شريط القراءة فقط) + أحداث التتبع
const READ_ONLY_ALLOWED = ['/check-subscription', '/submit-suggestion', '/mark-notifications-read', '/bootstrap-session', '/initialize-teacher', '/monthly-income', '/get-book-content', '/track-events', '/update-profile', '/export-data', '/teacher-tz', '/payment-request'];
// v27: طلبات المجموعات كلها POST، فبنسمح بالقراءة بس (عرض المجموعات/الحصة/كشف الاشتراك) في وضع القراءة فقط
const READ_ONLY_ACTIONS = { '/app-hub': ['videos', 'video_seen', 'hello', 'ann_seen', 'ann_click', 'ann_dismiss', 'journey_mark', 'library', 'public_list', 'games_list', 'public_download', 'game_played', 'book_meta', 'billing_money', 'billing_money_all', 'track', 'profile_save', 'games_public_list', 'game_public_played'], '/groups': ['list', 'get'], '/group-session': ['prepare'], '/group-billing': ['month'], '/teacher-settings': ['get', 'save', 'test', 'push_status'], '/delete-account': ['request', 'cancel', 'status'], '/lesson-tools': ['board_list'], '/teacher-prefs': ['get', 'save'], '/student-portal': ['status', 'msg_list', 'settings_get'], '/growth': ['growth_get', 'event_rem_list'] };
// App Patch v2: الطلبات المسموحة والبرنامج مقفول (صفحة الاشتراك: الدفع + حالة الاشتراك + الجرس عشان رسالة التفعيل يوصل)
const LOCK_ALLOWED = ['/check-subscription', '/bootstrap-session', '/initialize-teacher', '/payment-request', '/track-events', '/get-notifications', '/mark-notifications-read', '/teacher-tz', '/export-data', '/delete-account'];
function isBlockedByLock(endpoint) {
    if (typeof window === 'undefined' || !window.__tmLocked) return false;
    const path = String(endpoint || '').split('?')[0];
    return !LOCK_ALLOWED.some((p) => path === p || path.endsWith(p));
}
function goToSubscriptionLock() {
    try {
        if (!/\/subscription(\.html)?\/?$/.test(window.location.pathname)) window.location.replace(`subscription.html?locked=${encodeURIComponent(window.__tmReadOnlyReason || 'inactive')}`);
    } catch (e) { /* تجاهل */ }
}
function isBlockedByReadOnly(endpoint, method, body = null) {
    if (typeof window === 'undefined' || !window.__tmReadOnly) return false;
    if (String(method || 'GET').toUpperCase() === 'GET') return false;
    const path = String(endpoint || '').split('?')[0];
    const readActions = READ_ONLY_ACTIONS[path];
    if (readActions && body && readActions.includes(body.action)) return false;
    return !READ_ONLY_ALLOWED.some((p) => path === p || path.endsWith(p));
}

// الـ webhook مش متسجل في n8n (workflow جديد لسه متستوردش) ← n8n بيرجّع 404
function isMissingWebhook(error) {
    return !!error && error.status === 404;
}

async function legacyOverview(apiObj, studentId, offset, limit) {
    const page = Math.floor(offset / limit) + 1;
    const [student, lessonsData, schedulesData] = await Promise.all([
        apiObj.getStudent(studentId),
        apiObj.getLessons(studentId, page, limit).catch(() => ({ lessons: [] })),
        apiObj.getSchedules().catch(() => ({ schedules: [] }))
    ]);
    const all = (lessonsData && lessonsData.lessons) || [];
    const lessons = all.filter((l) => !l.status || l.status === 'completed');
    const total = (lessonsData && (lessonsData.total || (lessonsData.pagination && lessonsData.pagination.total))) || null;
    return {
        legacy: true,
        student,
        stats: {
            completed: total != null ? total : lessons.length,
            completed_exact: total != null,
            last_lesson: lessons[0] ? lessons[0].lesson_date : null
        },
        lessons,
        in_progress: null,
        schedules: ((schedulesData && schedulesData.schedules) || []).filter((s) => s.student_id === studentId),
        billing: { available: false },
        payments: [],
        server_now: new Date().toISOString()
    };
}

// ------------------------------------------------------------------ بث رد المساعد الذكي
// n8n في وضع Streaming بيبعت كائنات JSON ورا بعض (NDJSON):
//   {"type":"begin"} ← {"type":"item","content":"جزء من النص"} ... ← {"type":"end"}
// ردود عقد "Respond to Webhook" (خطأ / انتهاء) بتوصل كـ item محتواه JSON فيه success.
// الفاصل بيقسم أي نص لكائنات JSON كاملة حتى لو الكائن اتقسم على أكتر من دفعة شبكة.
export function createJsonStreamSplitter(onObject) {
    let buf = '';
    let depth = 0, inStr = false, esc = false, start = -1, pos = 0;
    return {
        push(text) {
            buf += text;
            for (; pos < buf.length; pos++) {
                const ch = buf[pos];
                if (inStr) {
                    if (esc) esc = false;
                    else if (ch === '\\') esc = true;
                    else if (ch === '"') inStr = false;
                    continue;
                }
                if (ch === '"') { if (depth > 0) inStr = true; continue; }
                if (ch === '{') { if (depth === 0) start = pos; depth++; }
                else if (ch === '}' && depth > 0) {
                    depth--;
                    if (depth === 0 && start >= 0) {
                        const raw = buf.slice(start, pos + 1);
                        try { onObject(JSON.parse(raw)); } catch (e) { /* كائن غير صالح: تجاهل */ }
                        buf = buf.slice(pos + 1); pos = -1; start = -1;
                    }
                }
            }
        }
    };
}

async function streamAiChatOnce(studentId, message, onText, signal, extra = {}) {
    // v27: نفس الدالة بتخدم مساعد حصة المجموعة (endpoint + body مختلفين)
    const endpoint = extra.endpoint || CONFIG.API_ENDPOINTS.AI.CHAT;
    if (isBlockedByLock(endpoint)) {   // App Patch v2
        goToSubscriptionLock();
        throw { error: { code: 'SUBSCRIPTION_LOCKED', message: 'اشتراكك خلص. البرنامج هيرجع يشتغل أول ما تجدّد الاشتراك.' } };
    }
    if (isBlockedByReadOnly(endpoint, 'POST')) {
        try { if (window.tmOpenSubscribePrompt) window.tmOpenSubscribePrompt(window.__tmReadOnlyReason); } catch (e) { /* تجاهل */ }
        throw { error: { code: 'READ_ONLY', message: 'المساعد الذكي محتاج اشتراك. بياناتك كلها محفوظة.' } };
    }
    const session = await getSessionOrRedirect();

    let response;
    try {
        response = await fetch(APIUtils.buildUrl(endpoint), {
            method: 'POST',
            headers: APIUtils.buildHeaders(session.access_token),
            // lesson_context: اللي بيحصل في الحصة دلوقتي (عشان المساعد يربط ردوده بالحصة الجارية)
            // session_since: بداية الجلسة (الذاكرة بتتحمّل من الوقت ده بس)
            body: JSON.stringify({ ...(extra.groupId ? { group_id: extra.groupId } : { student_id: studentId }), message, lesson_context: extra.lessonContext || null, session_since: extra.sessionSince || null }),
            signal
        });
    } catch (netError) {
        if (netError && netError.name === 'AbortError') throw { error: { code: 'ABORTED', message: 'تم إلغاء الطلب' }, aborted: true };
        throw { error: { code: 'NETWORK', message: 'تعذّر الاتصال بالخادم. تأكد من اتصالك بالإنترنت وحاول مرة أخرى.' } };
    }
    if (response.status === 401 || response.status === 403 || (!response.ok && response.status !== 200)) {
        return await APIUtils.handleResponse(response);   // بيرمي الخطأ المناسب (وبيسجّل خروج لو الجلسة انتهت)
    }

    let reply = '';
    let chunks = 0;
    let streamed = false;
    let textNode = null;    // العقدة اللي بتكتب الرد (لو الأساسية فشلت وكمّلت الاحتياطية نبدأ من جديد)
    let final = null;       // رد JSON (عقدة Respond أو workflow قديم)
    let streamError = null;
    const handleControl = (obj) => {
        if (!obj || typeof obj !== 'object') return false;
        if (obj.success === false) { streamError = { error: obj.error || { message: 'حدث خطأ أثناء التواصل مع المساعد الذكي.' } }; return true; }
        if (obj.success === true) { final = obj.data || {}; return true; }
        return false;
    };
    const splitter = createJsonStreamSplitter((obj) => {
        chunks++;
        if (obj.type === 'item' || obj.type === 'chunk') {
            const rawContent = obj.content != null ? obj.content : (obj.data != null ? obj.data : obj.output);
            const content = rawContent == null ? '' : (typeof rawContent === 'string' ? rawContent : JSON.stringify(rawContent));
            const fromResponder = obj.metadata && /Response$/.test(obj.metadata.nodeName || '');
            if (fromResponder || /^\s*\{/.test(content)) {
                try { if (handleControl(JSON.parse(content))) return; } catch (e) { /* نص عادي */ }
            }
            const node = (obj.metadata && obj.metadata.nodeName) || null;
            if (content && node && textNode && node !== textNode) reply = '';
            if (content) { if (node) textNode = node; streamed = true; reply += content; if (onText) onText(reply); }
        } else if (obj.type === 'error') {
            streamError = { error: { code: 'AI_ERROR', message: 'حدث خطأ غير متوقع أثناء التواصل مع المساعد الذكي، من فضلك حاول مرة أخرى.' } };
        } else if (!obj.type) {
            handleControl(obj);   // workflow قديم بيرد JSON واحد { success, data: { reply } }
        }
    });

    if (response.body && response.body.getReader) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        try {
            for (;;) {
                const { value, done } = await reader.read();
                if (done) break;
                splitter.push(decoder.decode(value, { stream: true }));
            }
            splitter.push(decoder.decode());
        } catch (readErr) {
            // النت قطع في نص الرد: نرجّع اللي وصل بدل ما يضيع
            if (reply) return { reply, remaining_today: undefined, partialError: { error: { code: 'NETWORK', message: 'النت قطع قبل ما الرد يكمل. ده اللي وصل.' } } };
            if (readErr && readErr.name === 'AbortError') throw { error: { code: 'ABORTED', message: 'تم إلغاء الطلب' }, aborted: true };
            throw { error: { code: 'NETWORK', message: 'تعذّر الاتصال بالخادم. تأكد من اتصالك بالإنترنت وحاول مرة أخرى.' } };
        }
    } else {
        splitter.push(await response.text());
    }

    // لو البث مش شغال في n8n، الرد الكامل بيوصل في رسالة الانتهاء (Done Response)
    if (final && final.reply && (!reply || !streamed)) { reply = String(final.reply); if (onText) onText(reply); }
    if (!streamed) console.info('[AI chat] الرد وصل مرة واحدة (البث غير مفعّل في n8n). عدد الرسائل:', chunks);
    if (streamError && !reply) { notePlanError(streamError.error); throw streamError; }
    if (!reply) throw { error: { code: 'EMPTY', message: 'لم يصل رد من المساعد، حاول مرة أخرى.' } };
    return { reply, remaining_today: final ? final.remaining_today : undefined, partialError: streamError };
}

/**
 * كائن API الرئيسي
 */
// v29: أدوات الحصة (lesson-tools)
function ownerFields(owner) {
    const o = owner || {};
    if (o.student_id) return { student_id: o.student_id };
    if (o.group_id) return { group_id: o.group_id };
    return {};
}
async function lessonTools(body) {
    try {
        return await apiCall(CONFIG.API_ENDPOINTS.LESSON_TOOLS, 'POST', body);
    } catch (error) {
        if (isMissingWebhook(error)) throw { error: { code: 'NOT_READY', message: 'الحفظ على حسابك مش متاح دلوقتي، فالرسم بيتحفظ على الجهاز ده.' }, status: 404 };
        throw error;
    }
}

export const api = {
    // ==================== DASHBOARD ====================
    
    async getDashboard() {
        return await apiCall(CONFIG.API_ENDPOINTS.DASHBOARD.GET, 'GET');
    },

    // ==================== STUDENTS ====================
    
    async createStudent(studentData) {
        return await apiCall(CONFIG.API_ENDPOINTS.STUDENTS.CREATE, 'POST', studentData);
    },

    async getStudents(page = 1, limit = 20) {
        return await apiCall(
            `${CONFIG.API_ENDPOINTS.STUDENTS.GET_ALL}?page=${page}&limit=${limit}`,
            'GET'
        );
    },

    /**
     * كل الطلاب (مش أول 100 بس): بيجيب الصفحات ورا بعض لحد ما تخلص.
     * المحفّظ ممكن يكون عنده أكتر من 100 طالب، وقبل كده الباقي كان بيختفي من غير رسالة.
     */
    async getAllStudents(pageSize = 100, maxPages = 20) {
        const all = [];
        for (let page = 1; page <= maxPages; page++) {
            const data = await this.getStudents(page, pageSize);
            const batch = (data && data.students) || [];
            all.push(...batch);
            const total = data && (data.total || (data.pagination && data.pagination.total));
            if (batch.length < pageSize || (total && all.length >= total)) break;
        }
        // حماية من التكرار لو الخادم بيتجاهل رقم الصفحة
        const seen = new Set();
        const students = all.filter((s) => { const k = String(s.id); if (seen.has(k)) return false; seen.add(k); return true; });
        return { students, total: students.length };
    },

    async getStudent(studentId) {
        return await apiCall(
            `${CONFIG.API_ENDPOINTS.STUDENTS.GET_ONE}?id=${studentId}`,
            'GET'
        );
    },

    async updateStudent(studentId, studentData) {
        return await apiCall(
            CONFIG.API_ENDPOINTS.STUDENTS.UPDATE,
            'POST',
            { id: studentId, ...studentData }
        );
    },

    /**
     * ملف الطالب كامل في طلب واحد: بيانات الطالب + إحصائيات + آخر الحصص + الحصة الجارية + المواعيد + الدفع
     * لو workflow "student-overview" لسه متستوردش، بنجمّع نفس الشكل من الطلبات القديمة (من غير الدفع)
     */
    async getStudentOverview(studentId, { offset = 0, limit = 20 } = {}) {
        try {
            const ov = await apiCall(`${CONFIG.API_ENDPOINTS.STUDENTS.OVERVIEW}?student_id=${encodeURIComponent(studentId)}&offset=${offset}&limit=${limit}`, 'GET');
            // v34: نظام دفع بالفلوس (بالحصة/شهري/بالساعة): الحساب بييجي من app-hub
            if (ov && ov.billing && MONEY_MODES.includes(ov.billing.mode)) {
                try { ov.billing.money = await this.hub('billing_money', { student_id: studentId }); ov.billing.money.base_taken = Number(ov.billing.taken) || 0; }
                catch (e) { ov.billing.money = { error: true }; }
            }
            return ov;
        } catch (error) {
            if (!isMissingWebhook(error)) throw error;
            return await legacyOverview(this, studentId, offset, limit);
        }
    },

    async updateStudentInfo(studentId, data) {
        try {
            return await apiCall(CONFIG.API_ENDPOINTS.STUDENTS.UPDATE_INFO, 'POST', { student_id: studentId, ...data });
        } catch (error) {
            if (!isMissingWebhook(error)) throw error;
            return await apiCall(CONFIG.API_ENDPOINTS.STUDENTS.UPDATE, 'POST', { id: studentId, ...data });
        }
    },

    /**
     * خطوات البداية: { students, schedules, lessons, first_student, student_without_schedule, student_with_schedule }
     * لو workflow "onboarding-status" لسه متستوردش بنحسبها من بيانات الرئيسية والمواعيد
     */
    async getOnboardingStatus(dashboardData = null) {
        try {
            return await apiCall(CONFIG.API_ENDPOINTS.STUDENTS.ONBOARDING, 'GET');
        } catch (error) {
            if (!isMissingWebhook(error)) throw error;
            const [students, schedules] = await Promise.all([
                this.getStudents(1, 100).then((d) => d.students || []).catch(() => []),
                dashboardData && dashboardData.schedules ? Promise.resolve(dashboardData.schedules) : this.getSchedules().then((d) => d.schedules || []).catch(() => [])
            ]);
            const withSched = new Set(schedules.map((s) => s.student_id));
            const pick = (s) => (s ? { id: s.id, name: s.name } : null);
            let lessonFlag = false;
            try { lessonFlag = localStorage.getItem('tm_ob_lesson_done') === '1'; } catch (e) { /* تجاهل */ }
            return {
                legacy: true,
                students: students.length,
                schedules: schedules.length,
                lessons: lessonFlag ? 1 : 0,
                first_student: pick(students[students.length - 1] || students[0]),
                student_without_schedule: pick(students.find((s) => !withSched.has(s.id))),
                student_with_schedule: pick(students.find((s) => withSched.has(s.id)))
            };
        }
    },

    /**
     * كل الطلاب اللي متابعة الدفع مفعّلة ليهم مع بيانات الرصيد (الرئيسية بتفلتر اللي محتاجين تذكير).
     * لو workflow "billing-due" لسه متستوردش بيرجّع null والكارت مش بيظهر.
     */
    /**
     * فلوس الشهر من الخادم (n8n/monthly-income.json). month = 'YYYY-MM'.
     * لو الـ workflow لسه متستوردش بيرجّع null، والواجهة بتحسبها بنفسها (js/income.js).
     */
    async getMonthlyIncome(month) {
        try {
            const ep = CONFIG.API_ENDPOINTS.INCOME.MONTHLY;
            const data = await apiCall(`${ep}${ep.includes('?') ? '&' : '?'}month=${encodeURIComponent(month)}`, 'GET', null, { timeoutMs: 20000 });
            return data && data.available !== false ? data : null;
        } catch (error) {
            if (isMissingWebhook(error)) return null;
            throw error;
        }
    },

    /**
     * المواعيد الشخصية (دكتور، مشوار، اجتماع...). بيرجّع null لو الـ workflow لسه متستوردش.
     */
    async getPersonalEvents() {
        try {
            const data = await apiCall(CONFIG.API_ENDPOINTS.EVENTS.GET_ALL, 'GET');
            return (data && data.events) || [];
        } catch (error) {
            if (isMissingWebhook(error)) return null;
            throw error;
        }
    },

    // ------------------------------------------------------------------ v26: المجموعات
    /** كل طلبات المجموعات بتروح لنفس الـ workflow (action). 404 = الـ workflow لسه متستوردش */
    async groupsCall(payload) {
        try {
            return await apiCall(CONFIG.API_ENDPOINTS.GROUPS.API, 'POST', payload, { offlineCache: ['list', 'get'].includes(payload && payload.action) });
        } catch (error) {
            if (isMissingWebhook(error)) throw { error: { code: 'GROUPS_NOT_READY', message: 'ميزة المجموعات لسه ماتفعّلتش على الخادم. كلّم الدعم.' }, status: 404 };
            throw error;
        }
    },
    async listGroups() { const d = await this.groupsCall({ action: 'list' }); return (d && d.groups) || []; },
    async getGroup(groupId) { const d = await this.groupsCall({ action: 'get', group_id: groupId }); return d && d.detail; },
    /** إنشاء (من غير group_id) أو تعديل. data: name, subject, lesson_link, notes, color, billable, add[], schedules[] */
    async saveGroup(data) {
        // v44: إنشاء مجموعة جديدة = الباقة الاحترافية ← عن طريق بوابة الباقات (تعديل مجموعة موجودة بيروح عادي)
        if (!(data && data.group_id) && CONFIG.API_ENDPOINTS.PLAN_GATE) {
            try { return await apiCall(`${CONFIG.API_ENDPOINTS.PLAN_GATE}?t=groups`, 'POST', { action: 'save', ...data }); } catch (error) {
                if (isMissingWebhook(error)) throw { error: { code: 'GROUPS_NOT_READY', message: 'ميزة المجموعات لسه ماتفعّلتش على الخادم. كلّم الدعم.' }, status: 404 };
                throw error;
            }
        }
        return await this.groupsCall({ action: 'save', ...data });
    },
    async setGroupMembers(groupId, add = [], remove = []) { return await this.groupsCall({ action: 'set_members', group_id: groupId, add, remove }); },
    /** v27: force = true يحفظ حتى لو فيه تعارض مواعيد (الخادم بيرجّع blocked + conflicts لو فيه تعارض ومافيش force) */
    async setGroupSchedules(groupId, schedules, force = false) { return await this.groupsCall({ action: 'set_schedules', group_id: groupId, schedules, force: !!force }); },
    async archiveGroup(groupId, archived = true) { return await this.groupsCall({ action: archived ? 'archive' : 'unarchive', group_id: groupId }); },
    async deleteGroup(groupId) { return await this.groupsCall({ action: 'delete', group_id: groupId }); },
    async groupSession(payload) {
        try {
            return await apiCall(CONFIG.API_ENDPOINTS.GROUPS.SESSION, 'POST', payload, { offlineCache: payload && payload.action === 'prepare' });
        } catch (error) {
            if (isMissingWebhook(error)) throw { error: { code: 'GROUPS_NOT_READY', message: 'ميزة المجموعات لسه ماتفعّلتش على الخادم. كلّم الدعم.' }, status: 404 };
            throw error;
        }
    },
    async prepareGroupSession(groupId, { sessionId = null, date = null } = {}) {
        const d = await this.groupSession({ action: 'prepare', group_id: groupId, session_id: sessionId || undefined, date: date || undefined });
        return d && d.prepare;
    },
    async saveGroupSession(payload) { return await this.groupSession({ action: 'save', ...payload }); },
    async deleteGroupSession(groupId, sessionId) { return await this.groupSession({ action: 'delete', group_id: groupId, session_id: sessionId }); },
    /** v27: "ابدأ الحصة" للمجموعة. لو فيه حصة شغالة بيرجّعها (resumed). بيرجّع { session_id, started_at, server_now, resumed } */
    async startGroupSession(groupId, startTime = null) {
        return await this.groupSession({ action: 'start', group_id: groupId, start_time: startTime || undefined });
    },

    // ------------------------------------------------------------------ v27: الاشتراك الشهري للمجموعة
    async groupBillingCall(payload) {
        try {
            return await apiCall(CONFIG.API_ENDPOINTS.GROUPS.BILLING, 'POST', payload, { offlineCache: payload && payload.action === 'month' });
        } catch (error) {
            if (isMissingWebhook(error)) throw { error: { code: 'GROUPS_NOT_READY', message: 'الاشتراك الشهري للمجموعات لسه ماتفعّلش على الخادم (group-billing). كلّم الدعم.' }, status: 404 };
            throw error;
        }
    },
    /** month = 'YYYY-MM' (فاضي = الشهر الحالي). بيرجّع { month, group, members[], totals, months[] } */
    async getGroupBilling(groupId, month = '') { return await this.groupBillingCall({ action: 'month', group_id: groupId, month: month || undefined }); },
    /** amount فاضي = الباقي عليه في الشهر */
    async payGroupFee(groupId, studentId, month, amount = null, note = '') {
        return await this.groupBillingCall({ action: 'pay', group_id: groupId, student_id: studentId, month: month || undefined, amount: amount == null || amount === '' ? undefined : Number(amount), note });
    },
    async removeGroupPayment(groupId, paymentId) { return await this.groupBillingCall({ action: 'unpay', group_id: groupId, payment_id: paymentId }); },
    /** fee = null يرجع لمبلغ المجموعة، 0 = معفي */
    async setGroupMemberFee(groupId, studentId, fee) { return await this.groupBillingCall({ action: 'set_fee', group_id: groupId, student_id: studentId, fee: fee == null ? '' : fee }); },

    // ------------------------------------------------------------------ v28: إعدادات المدرس
    /** بيرجّع الإعدادات (التذكيرات + الواتساب). بيتحفظ على الجهاز عشان الصفحات تقراه من غير انتظار */
    // v53: رابط الطالب + رسايل المدرس للطلاب + إعدادات تذكير الطلاب (js/student-link.js)
    async studentPortal(payload) {
        return await apiCall(CONFIG.API_ENDPOINTS.STUDENT_PORTAL, 'POST', payload || {}, { timeoutMs: 20000 });
    },
    async getTeacherSettings({ fresh = false } = {}) {
        if (!fresh) {
            try {
                const c = JSON.parse(localStorage.getItem('tm_settings_v1') || 'null');
                if (c && c.at && Date.now() - c.at < 10 * 60 * 1000) return c.settings;
            } catch (e) { /* تجاهل */ }
        }
        try {
            const d = await apiCall(CONFIG.API_ENDPOINTS.SETTINGS.API, 'POST', { action: 'get' });
            const st = (d && d.settings) || null;
            if (st) { try { localStorage.setItem('tm_settings_v1', JSON.stringify({ at: Date.now(), settings: st })); } catch (e) { /* تجاهل */ } }
            return st;
        } catch (error) {
            if (isMissingWebhook(error)) return null;   // الـ workflow لسه متستوردش: الصفحات تشتغل بالقيم الافتراضية
            throw error;
        }
    },
    /** بيحفظ الحقول اللي اتبعتت بس */
    async saveTeacherSettings(patch) {
        const d = await apiCall(CONFIG.API_ENDPOINTS.SETTINGS.API, 'POST', { action: 'save', ...patch });
        const st = (d && d.settings) || null;
        if (st) { try { localStorage.setItem('tm_settings_v1', JSON.stringify({ at: Date.now(), settings: st })); } catch (e) { /* تجاهل */ } }
        try { window.dispatchEvent(new CustomEvent('tm:settings-changed', { detail: st })); } catch (e) { /* تجاهل */ }
        return st;
    },
    /** "جرّب التنبيه": الخادم بيبعت إشعار تجربة دلوقتي */
    async testReminder() { return await apiCall(CONFIG.API_ENDPOINTS.SETTINGS.API, 'POST', { action: 'test' }); },
    // v32: حالة اشتراك الإشعارات على الجهاز ده (js/push-health.js) — للمتابعة من السيرفر
    async reportPushStatus(data) { return await apiCall(CONFIG.API_ENDPOINTS.SETTINGS.API, 'POST', { action: 'push_status', ...(data || {}) }, { timeoutMs: 15000 }); },

    // ------------------------------------------------------------------ v28: تأجيل الحصة
    /** payload: student_id, new_date, new_time, mode (once|always), occ_date, occ_time, schedule_id, lesson_id, note, force */
    async postponeLesson(payload) {
        try {
            return await apiCall(CONFIG.API_ENDPOINTS.POSTPONE, 'POST', payload);
        } catch (error) {
            if (isMissingWebhook(error)) throw { error: { code: 'NOT_READY', message: 'تأجيل الحصة لسه ماتفعّلش على الخادم (postpone-lesson).' }, status: 404 };
            throw error;
        }
    },

    // ------------------------------------------------------------------ v28: حذف الحساب
    async requestAccountDeletion(reason, details) {
        return await apiCall(CONFIG.API_ENDPOINTS.ACCOUNT.DELETE, 'POST', { action: 'request', reason, details, confirm: true });
    },
    async cancelAccountDeletion() {
        return await apiCall(CONFIG.API_ENDPOINTS.ACCOUNT.DELETE, 'POST', { action: 'cancel' });
    },

    // ------------------------------------------------------------------ v29: أدوات الحصة
    /**
     * رسم المدرس على الكتاب / صفحات السبورة
     * owner: { student_id } أو { group_id } أو {} (المدرس لوحده)
     */
    async boardList(kind, owner = {}, bookId = null) {
        const d = await lessonTools({ action: 'board_list', kind, ...ownerFields(owner), ...(bookId ? { book_id: bookId } : {}) });
        return (d && d.pages) || [];
    },
    async boardSave(kind, owner, page, data, bookId = null) {
        return await lessonTools({ action: 'board_save', kind, page, data, ...ownerFields(owner), ...(bookId ? { book_id: bookId } : {}) });
    },
    async boardDelete(kind, owner, page, bookId = null) {
        return await lessonTools({ action: 'board_delete', kind, page, ...ownerFields(owner), ...(bookId ? { book_id: bookId } : {}) });
    },
    /** لينك تسجيل الحصة (فاضي = مسح) */
    async setLessonRecording({ lessonId, groupSessionId, url }) {
        return await lessonTools({ action: 'set_recording', url: url || '', ...(lessonId ? { lesson_id: lessonId } : {}), ...(groupSessionId ? { group_session_id: groupSessionId } : {}) });
    },
    /** v29: كل بيانات المدرس (للتصدير) */
    async exportData() {
        try {
            return await apiCall(CONFIG.API_ENDPOINTS.EXPORT, 'POST', {});
        } catch (error) {
            if (isMissingWebhook(error)) throw { error: { code: 'NOT_READY', message: 'تصدير البيانات لسه ماتفعّلش على الخادم (export-data).' }, status: 404 };
            throw error;
        }
    },

    /** v27: مساعد حصة المجموعة (نفس شات الحصة الخاصة لكن بسياق المجموعة) */
    async groupAiChatStream(groupId, message, { onText, onRetry, signal, lessonContext, sessionSince } = {}) {
        for (let attempt = 0; ; attempt++) {
            try {
                return await streamAiChatOnce(null, message, onText, signal, { lessonContext, sessionSince, groupId, endpoint: CONFIG.API_ENDPOINTS.GROUPS.AI_CHAT });
            } catch (error) {
                const code = error && error.error && error.error.code;
                if (code === 'BUSY' && attempt < 3 && !(signal && signal.aborted)) {
                    if (onRetry) onRetry(attempt + 1);
                    await new Promise((r) => setTimeout(r, 1200 + attempt * 800));
                    continue;
                }
                if (error && error.status === 404) throw { error: { code: 'GROUPS_NOT_READY', message: 'مساعد حصة المجموعة لسه ماتفعّلش على الخادم (group-ai-chat).' } };
                throw error;
            }
        }
    },

    /** إضافة/تعديل/حذف موعد شخصي. payload.action = create | update | delete */
    async savePersonalEvent(payload) {
        return await apiCall(CONFIG.API_ENDPOINTS.EVENTS.SAVE, 'POST', payload);
    },

    /** تعديل بيانات المدرس (الاسم/الموبايل/نوع التدريس/المادة) — n8n/update-profile.json */
    async updateProfile(data) {
        // v34: بيتحفظ من app-hub (الـ workflow القديم update-profile كان بيطلع Unauthorized)، ولو app-hub لسه قديم نرجع للقديم
        try {
            const r = await this.hub('profile_save', data);
            return r && r.profile ? { profile: r.profile } : r;
        } catch (e) {
            const code = e && e.error && e.error.code;
            if (!(code === 'INVALID' || code === 'UNKNOWN_ACTION' || (e && (e.status === 400 || e.status === 404)))) throw e;
            if (code === 'INVALID' && e.error && /اسمك/.test(e.error.message || '')) throw e;
            return await apiCall(CONFIG.API_ENDPOINTS.PROFILE.UPDATE, 'POST', data);
        }
    },

    /** اقتراح جديد من المدرس (n8n/submit-suggestion.json) */
    async submitSuggestion(suggestion, allowName, page) {
        return await apiCall(CONFIG.API_ENDPOINTS.SUGGESTIONS.SUBMIT, 'POST', { suggestion, allow_name: !!allowName, page: page || '' });
    },

    /** v101: اختبارات الطالب (list / get / update / delete / grade) */
    async studentTests(action, payload = {}) {
        return await apiCall(CONFIG.API_ENDPOINTS.STUDENT_TESTS, 'POST', { ...payload, action, ...(['list', 'get'].includes(action) ? { __acadRead: true } : {}) });
    },

    /** v109: طلبات الدفع اليدوي — mine / submit / cancel (شغالة كمان في وضع القراءة فقط عشان المدرس يقدر يشترك) */
    async paymentRequest(action, payload = {}) {
        return await apiCall(CONFIG.API_ENDPOINTS.PAYMENT_REQUEST, 'POST', { ...payload, action }, { fresh: true });
    },

    /** v99: الأكاديميات — action واحد لكل طلب (me / overview / students / invite_accept ...) */
    async academy(action, payload = {}) {
        return await apiCall(CONFIG.API_ENDPOINTS.ACADEMY, 'POST', { ...payload, action, ...(ACADEMY_READS.includes(action) ? { __acadRead: true } : {}) });
    },

    /** v92: مساعد التطبيق — بيرجّع اقتراح/إجابة بس (مابيكتبش حاجة). الكتابة بتحصل من copilot.js بعد التأكيد */
    async copilot(body) {
        return await apiCall(CONFIG.API_ENDPOINTS.AI.COPILOT, 'POST', { action: 'copilot', ...body }, { timeoutMs: 110000 });
    },

    async getBillingDue() {
        // نفس الطلب بيتنادى من أكتر من مكان في نفس الصفحة (الرئيسية وفلوس الشهر): نستخدم نفس الرد 20 ثانية
        if (billingDueCache && (Date.now() - billingDueCache.ts) < 20000) return billingDueCache.promise;
        const promise = (async () => {
            try {
                const due = await apiCall(CONFIG.API_ENDPOINTS.STUDENTS.BILLING_DUE, 'GET');
                // v34: الطلاب اللي حسابهم بالفلوس: الحساب الحقيقي من app-hub (طلب واحد للكل)
                const list = (due && due.students) || [];
                if (list.some((s) => s.billing && MONEY_MODES.includes(s.billing.mode))) {
                    try {
                        const all = await this.hub('billing_money_all');
                        const byId = new Map(((all && all.students) || []).map((x) => [String(x.id), x.money]));
                        list.forEach((s) => { if (s.billing && MONEY_MODES.includes(s.billing.mode)) { s.billing.money = byId.get(String(s.id)) || { error: true }; if (s.billing.money) s.billing.money.base_taken = Number(s.billing.taken) || 0; } });
                    } catch (e) { list.forEach((s) => { if (s.billing && MONEY_MODES.includes(s.billing.mode)) s.billing.money = { error: true }; }); }
                }
                return due;
            } catch (error) {
                if (isMissingWebhook(error)) return null;
                throw error;
            }
        })();
        billingDueCache = { ts: Date.now(), promise };
        promise.catch(() => { billingDueCache = null; });
        return promise;
    },
    clearBillingDueCache() { billingDueCache = null; },

    // action: settings | disable | add_payment | adjust | delete_payment
    async studentBilling(studentId, action, data = {}) {
        return await apiCall(CONFIG.API_ENDPOINTS.STUDENTS.BILLING, 'POST', { student_id: studentId, action, ...data });
    },

    async deleteStudent(studentId) {
        return await apiCall(
            CONFIG.API_ENDPOINTS.STUDENTS.DELETE,
            'POST',
            { id: studentId }
        );
    },

    // ==================== SCHEDULES ====================
    
    // v30: حصتين في نفس الميعاد: لو الخادم قال "تعارض" نسأل المدرس مرة واحدة ونعيد بـ allow_conflict
    async createSchedule(scheduleData) {
        return await saveScheduleWithConflict((data) => apiCall(CONFIG.API_ENDPOINTS.SCHEDULES.CREATE, 'POST', data), scheduleData);
    },

    async updateSchedule(scheduleId, scheduleData) {
        return await saveScheduleWithConflict((data) => apiCall(CONFIG.API_ENDPOINTS.SCHEDULES.UPDATE, 'POST', { id: scheduleId, ...data }), scheduleData);
    },

    async deleteSchedule(scheduleId) {
        return await apiCall(
            CONFIG.API_ENDPOINTS.SCHEDULES.DELETE,
            'POST',
            { id: scheduleId }
        );
    },

    async getSchedules() {
        return await apiCall(CONFIG.API_ENDPOINTS.SCHEDULES.GET_ALL, 'GET');
    },

    // ==================== LESSONS ====================
    
    async startLesson(studentId) {
        const now = new Date();
        const pad = (n) => String(n).padStart(2, '0');
        return await apiCall(
            CONFIG.API_ENDPOINTS.LESSONS.START,
            'POST',
            {
                student_id: studentId,
                // تاريخ ووقت الجهاز (بدل توقيت السيرفر) عشان حصة بعد نص الليل تتسجل في يومها الصحيح
                local_date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
                local_time: `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
            }
        );
    },

    /**
     * حفظ الحصة: بيحدّث الحصة الجارية (lesson_id) ويخليها مكتملة، أو بيسجل حصة مكتملة جديدة
     * لو مفيش حصة جارية. action: 'discard' بيحذف حصة جارية بدأت بالغلط.
     * لو workflow الجديد لسه متستوردش في n8n بنرجع للطريقة القديمة (finalize-lesson).
     */
    async saveLesson(data, { queueOffline = false, label = '' } = {}) {
        try {
            return await apiCall(CONFIG.API_ENDPOINTS.LESSONS.SAVE, 'POST', data);
        } catch (error) {
            // v29.5: من غير نت: الحصة/الغياب بيتحفظوا على الجهاز ويتبعتوا لوحدهم أول ما النت يرجع
            // (آمن: الخادم بيعرف نفس الطلب من client_request_id فمابيتسجلش مرتين)
            if (queueOffline && data && data.client_request_id && isNetworkFailure(error)) {
                Outbox.add({ endpoint: CONFIG.API_ENDPOINTS.LESSONS.SAVE, body: data, label: label || 'الحصة' });
                return { queued: true, lesson_id: data.lesson_id || null };
            }
            if (!isMissingWebhook(error) || data.action === 'discard' || data.action === 'delete') throw error;
            // الخادم القديم: الغياب بيتسجل كإلغاء حصة النهارده بس
            if (data.action === 'absence') return await apiCall(CONFIG.API_ENDPOINTS.LESSONS.CANCEL, 'POST', { student_id: data.student_id });
            const legacy = { ...data, performance_notes: data.performance };
            const legacyBody = data.lesson_id ? { id: data.lesson_id, ...legacy } : legacy;
            return await apiCall(CONFIG.API_ENDPOINTS.LESSONS.FINALIZE, 'POST', legacyBody);
        }
    },

    async finalizeLesson(lessonId, lessonData) {
        return await apiCall(
            CONFIG.API_ENDPOINTS.LESSONS.FINALIZE,
            'POST',
            { id: lessonId, ...lessonData }
        );
    },

    async getLesson(lessonId) {
        return await apiCall(
            `${CONFIG.API_ENDPOINTS.LESSONS.GET}?id=${lessonId}`,
            'GET'
        );
    },

    async getLessonHistory(studentId, limit = 20) {
        return await apiCall(
            `${CONFIG.API_ENDPOINTS.LESSONS.GET_HISTORY}?student_id=${studentId}&limit=${limit}`,
            'GET'
        );
    },

    async getLessons(studentId, page = 1, limit = 20) {
        return await apiCall(
            `${CONFIG.API_ENDPOINTS.LESSONS.GET_HISTORY}?student_id=${studentId}&page=${page}&limit=${limit}`,
            'GET'
        );
    },

    // حصص اليوم بحالتها الفعلية (فات ميعادها بدون تنفيذ / قيد التنفيذ / تمت بنجاح / اتلغت يدويًا)
    // مستخدمة في الداشبورد لتمييز شكل كل حصة والأزرار المتاحة لها
    async getTodayLessons() {
        return await apiCall(CONFIG.API_ENDPOINTS.LESSONS.GET_TODAY, 'GET');
    },

    // إلغاء حصة اليوم يدويًا لطالب معيّن (زرار "إلغاء" في قسم حصص اليوم بالداشبورد)
    async cancelLesson(studentId) {
        return await apiCall(CONFIG.API_ENDPOINTS.LESSONS.CANCEL, 'POST', { student_id: studentId });
    },

    // ==================== NOTES ====================
    
    async createNote(studentId, noteText, lessonId = null) {
        return await apiCall(
            CONFIG.API_ENDPOINTS.NOTES.CREATE,
            'POST',
            { 
                student_id: studentId, 
                note: noteText,
                lesson_id: lessonId
            }
        );
    },

    async getNotes(studentId, limit = 20) {
        return await apiCall(
            `${CONFIG.API_ENDPOINTS.NOTES.GET}?student_id=${studentId}&limit=${limit}`,
            'GET'
        );
    },

    async getStudentNotes(studentId, page = 1, limit = 50) {
        return await apiCall(
            `${CONFIG.API_ENDPOINTS.NOTES.GET}?student_id=${studentId}&page=${page}&limit=${limit}`,
            'GET'
        );
    },

    // ==================== TEACHING PROFILE ====================
    
    async getTeachingProfile(studentId) {
        return await apiCall(
            `${CONFIG.API_ENDPOINTS.TEACHING_PROFILE.GET}?student_id=${studentId}`,
            'GET'
        );
    },

    async updateTeachingProfile(studentId, profileData) {
        return await apiCall(
            CONFIG.API_ENDPOINTS.TEACHING_PROFILE.UPDATE,
            'POST',
            { student_id: studentId, ...profileData }
        );
    },

    async createOrUpdateTeachingProfile(studentId, profileData) {
        return await apiCall(
            CONFIG.API_ENDPOINTS.TEACHING_PROFILE.UPDATE,
            'POST',
            { student_id: studentId, ...profileData }
        );
    },

    // ==================== SUBSCRIPTIONS ====================
    
    async checkSubscription() {
        return await apiCall(CONFIG.API_ENDPOINTS.SUBSCRIPTIONS.CHECK, 'GET');
    },

    // ==================== NOTIFICATIONS (مركز الإشعارات - زر الجرس) ====================

    // يرجع { unread: [...], read: [...] } لكل إشعارات المعلم الحالي
    async getNotifications() {
        return await apiCall(CONFIG.API_ENDPOINTS.NOTIFICATIONS.GET_ALL, 'GET');
    },

    // بدون id: تحدد كل الإشعارات غير المقروءة كمقروءة دفعة واحدة (زرار "تحديد الكل كمقروء")
    // مع id: تحدد إشعار واحد بعينه كمقروء (عند الضغط عليه في القائمة)
    async markNotificationsRead(id = null) {
        return await apiCall(
            CONFIG.API_ENDPOINTS.NOTIFICATIONS.MARK_READ,
            'POST',
            id ? { id } : {}
        );
    },

    // ==================== AI ====================
    
    async getAIAssistance(prompt, context = {}) {
        return await apiCall(
            CONFIG.API_ENDPOINTS.AI.ASSISTANT,
            'POST',
            { prompt, context }
        );
    },

    async generateLessonSummary(lessonId) {
        return await apiCall(
            CONFIG.API_ENDPOINTS.AI.LESSON_SUMMARY,
            'POST',
            { lesson_id: lessonId }
        );
    },

    // مساعد الذكاء الاصطناعي التفاعلي: رسالة واحدة من المعلم + رد المساعد،
    // مع ذاكرة محادثة خاصة بالطالب محفوظة في السيرفر (مش محتاجين نبعت
    // التاريخ كامل من هنا - الـ backend بيجيبه بنفسه من قاعدة البيانات)
    async chatWithAIAssistant(studentId, message) {
        return await apiCall(
            CONFIG.API_ENDPOINTS.AI.CHAT,
            'POST',
            { student_id: studentId, message }
        );
    },

    /**
     * نفس المساعد لكن بالبث المباشر: النص بيوصل كلمة بكلمة وبيتعرض فورًا (onText).
     * بيشتغل مع workflow البث (Webhook بوضع Streaming + AI Agent)، ولو الـ workflow
     * لسه القديم (رد JSON واحد) بيقرأه عادي. لو النظام "مشغول" بيعيد المحاولة تلقائيًا.
     * بيرجّع { reply, remaining_today }
     */
    async chatWithAIAssistantStream(studentId, message, { onText, onRetry, signal, lessonContext, sessionSince } = {}) {
        for (let attempt = 0; ; attempt++) {
            try {
                return await streamAiChatOnce(studentId, message, onText, signal, { lessonContext, sessionSince });
            } catch (error) {
                const code = error && error.error && error.error.code;
                if (code === 'BUSY' && attempt < 3 && !(signal && signal.aborted)) {
                    if (onRetry) onRetry(attempt + 1);
                    await new Promise((r) => setTimeout(r, 1200 + attempt * 800));
                    continue;
                }
                throw error;
            }
        }
    },

    // "✨ حضّرلي الحصة": خطة حصة مبنية على بيانات الطالب + مصادر مكتبة
    // المعلم المرتبطة به (شوف صفحة الطالب)
    async prepareLesson(studentId) {
        return await apiCall(
            CONFIG.API_ENDPOINTS.AI.PREPARE_LESSON,
            'POST',
            { student_id: studentId }
        );
    },

    // ==================== 📚 مكتبتي (رفع كتب/مذكرات + RAG) ====================

    // الخطوة الأولى من رفع كتاب: إنشاء صف في قاعدة البيانات والحصول على
    // مسار تخزين فريد، قبل رفع بايتات الملف نفسها
    async createBookSource(title, fileName, fileType, extra = {}) {
        return await apiCall(
            CONFIG.API_ENDPOINTS.BOOKS.CREATE_SOURCE,
            'POST',
            { title, file_name: fileName, file_type: fileType, ...extra }
        );
    },

    // رفع ملف الكتاب مباشرة إلى Supabase Storage من المتصفح (بدون ما يمر
    // على n8n كبايتات خام) - أسرع وأبسط، وبيستخدم صلاحيات RLS الخاصة
    // بالمعلم نفسه (كل معلم بيشوف/يرفع في مجلده بس).
    /**
     * v35.2: رفع ملف الكتاب لتخزين البرنامج مع نسبة تقدّم حقيقية وإمكانية الإلغاء (XHR لأن fetch مابيدّيش نسبة الرفع)
     * @param {{onProgress?:(loaded:number,total:number)=>void, signal?:AbortSignal}} o
     */
    async uploadBookFileWithProgress(storagePath, file, opts = {}) {
        return uploadResilient(storagePath, file, opts);
    },

    async uploadBookFile(storagePath, file) {
        try { await getFreshSession(); } catch (e) { /* المكتبة هتحاول بنفسها */ }
        const { error: uploadError } = await window.supabaseClient.storage
            .from(CONFIG.BOOKS_SETTINGS.BUCKET)
            .upload(storagePath, file, { contentType: file.type || 'application/octet-stream', upsert: false });
        if (uploadError) throw uploadError;
        return storagePath;
    },

    // رابط موقّع (Signed URL) لملف الكتاب الأصلي - للعرض أو التحميل.
    // download: true أو اسم ملف → الرابط بيفرض تنزيل الملف بدل فتحه في المتصفح
    async getBookFileUrl(storagePath, { expiresIn = 3600, download = false } = {}) {
        // v35: كتاب على جوجل درايف المدرس
        if (String(storagePath || '').startsWith('gdrive:')) { const g = await import('./gdrive.js?v=128'); return g.driveFileUrl(storagePath, { download: false }); }
        // v30: الرابط الموقّع بيتحفظ لحد ما يقرب يخلص (فتح نفس الكتاب تاني بيبقى فوري)
        const ck = `${storagePath}|${download ? String(download) : ''}`;
        const hit = signedUrlCache.get(ck);
        if (hit && hit.until > Date.now()) return hit.url;
        try { await getFreshSession(); } catch (e) { /* المكتبة هتحاول بنفسها */ }
        const opts = download ? { download } : undefined;
        const { data, error } = await window.supabaseClient.storage
            .from(CONFIG.BOOKS_SETTINGS.BUCKET)
            .createSignedUrl(storagePath, expiresIn, opts);
        if (error) throw error;
        signedUrlCache.set(ck, { url: data.signedUrl, until: Date.now() + Math.max(60, expiresIn - 300) * 1000 });
        return data.signedUrl;
    },

    // تحميل بايتات الملف الأصلي للعرض/إعادة الفهرسة، مع تقدّم التحميل
    async fetchBookFile(storagePath, { onProgress, signal } = {}) {
        if (String(storagePath || '').startsWith('gdrive:')) { const g = await import('./gdrive.js?v=128'); return g.fetchFromDrive(storagePath, { onProgress, signal }); }
        const url = await this.getBookFileUrl(storagePath, { expiresIn: 3600 });
        let res;
        try {
            res = await fetch(url, { signal });
        } catch (e) {
            if (e && e.name === 'AbortError') throw { error: { code: 'ABORTED', message: 'تم إلغاء التحميل' }, aborted: true };
            throw { error: { code: 'NETWORK', message: 'تعذّر تحميل الملف. تأكد من اتصالك بالإنترنت.' } };
        }
        if (!res.ok) {
            throw { error: { code: 'DOWNLOAD_FAILED', message: 'الملف ماتحمّلش. اتأكد من النت وجرّب تاني.' } };
        }
        const total = parseInt(res.headers.get('content-length') || '0', 10) || 0;
        const contentType = res.headers.get('content-type') || '';
        if (!res.body || !res.body.getReader) {
            const buffer = await res.arrayBuffer();
            if (onProgress) onProgress(buffer.byteLength, total || buffer.byteLength);
            return { buffer, contentType };
        }
        const reader = res.body.getReader();
        const parts = [];
        let loaded = 0;
        for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            parts.push(value);
            loaded += value.length;
            if (onProgress) onProgress(loaded, total);
        }
        const out = new Uint8Array(loaded);
        let offset = 0;
        for (const part of parts) { out.set(part, offset); offset += part.length; }
        return { buffer: out.buffer, contentType };
    },

    // حذف ملف الكتاب من التخزين (بيتنادى بعد نجاح deleteBook في السيرفر)
    // v35: مكان ملف الكتاب اتغيّر (اترفع على جوجل درايف المدرس بدل تخزين البرنامج)
    async setBookStorage(bookId, storagePath, extra = {}) {
        return apiCall(CONFIG.API_ENDPOINTS.HUB || '/app-hub', 'POST', { action: 'book_storage', book_id: bookId, storage_path: storagePath, ...extra });
    },

    async deleteBookFile(storagePath) {
        if (String(storagePath || '').startsWith('gdrive:')) { const g = await import('./gdrive.js?v=128'); return g.deleteFromDrive(storagePath); }
        try { await getFreshSession(); } catch (e) { /* تجاهل */ }
        try {
            await window.supabaseClient.storage.from(CONFIG.BOOKS_SETTINGS.BUCKET).remove([storagePath]);
        } catch (e) {
            // تجاهل - صف الكتاب في قاعدة البيانات اتمسح بالفعل على أي حال
        }
    },

    // ---- خط معالجة الكتاب (المتصفح بيستخرج النص، والسيرفر بيعمل OCR + فهرسة) ----

    // 1) بداية المعالجة: بيعلّم الكتاب "processing" ويمسح أي مقاطع قديمة (لإعادة الفهرسة)
    async startBookProcessing(bookId, meta = {}) {
        return await apiCall(
            CONFIG.API_ENDPOINTS.BOOKS.PROCESS,
            'POST',
            { book_id: bookId, action: 'start', ...meta },
            { timeoutMs: CONFIG.LIMITS.API_TIMEOUT }
        );
    },

    // (قديم - للتوافق فقط) كان بيبدأ التحليل من السيرفر بعد رفع الملف
    async processBook(bookId /* , fileUrl */) {
        return await this.startBookProcessing(bookId);
    },

    // 2) قراءة صفحات ممسوحة/مصوّرة بالذكاء الاصطناعي: pages = [{ page, mime, data(base64) }]
    // بيرجع { pages: [{ page, text }], missing: [أرقام صفحات لم تُقرأ] }
    async ocrBookPages(bookId, pages, options = {}) {
        return await apiCall(
            CONFIG.API_ENDPOINTS.BOOKS.OCR,
            'POST',
            { book_id: bookId, pages },
            { signal: options.signal, timeoutMs: 150000 }
        );
    },

    // 3) فهرسة دفعة مقاطع: chunks = [{ chunk_index, chapter, page, content }]
    async indexBookChunks(bookId, chunks, progress = {}, options = {}) {
        return await apiCall(
            CONFIG.API_ENDPOINTS.BOOKS.INDEX,
            'POST',
            { book_id: bookId, chunks, ...progress },
            { signal: options.signal, timeoutMs: 90000 }
        );
    },

    // v54.3: توقيت المدرس (للتذكيرات وصفحة الطالب)
    async teacherTz(body) {
        return await apiCall(CONFIG.API_ENDPOINTS.TEACHER_TZ, 'POST', body, { fresh: true });
    },

    // v47: تفضيلات المدرس (مواعيد الشغل + المواد + تذكير اختبار الشهر)
    async teacherPrefs(body) {
        return await apiCall(CONFIG.API_ENDPOINTS.TEACHER_PREFS, 'POST', body, { offlineCache: body && body.action === 'get', fresh: true });
    },

    // v129: «وقت لنفسك» + تذكير المواعيد الشخصية (workflow مستقل). fresh: الكاش بتاعهم في js/growth.js و js/local-reminders.js
    async growthCall(body) {
        return await apiCall(CONFIG.API_ENDPOINTS.GROWTH, 'POST', body, { fresh: true, timeoutMs: 15000 });
    },
    /** «خلّصتها» من غير نت: بتتحفظ في الطابور (آمن: مرة واحدة لكل حاجة في اليوم على السيرفر) */
    async growthMark(id, day, kind, label) {
        const body = { action: 'growth_mark', id, day, kind, client_request_id: `growth-${id}-${day}` };
        try {
            return await this.growthCall(body);
        } catch (error) {
            if (!isNetworkFailure(error)) throw error;
            Outbox.add({ endpoint: CONFIG.API_ENDPOINTS.GROWTH, body, label });
            return { queued: true };
        }
    },

    // v43: الكتاب اترفع وجاهز للعرض من غير تحليل (التحليل بيتعمل بعدين لو المدرس عايز يسأل الكتاب)
    async markBookUploaded(bookId, { page_count } = {}) {
        return await apiCall(
            CONFIG.API_ENDPOINTS.BOOKS.MARK_UPLOADED,
            'POST',
            { book_id: bookId, page_count: page_count || null },
            { timeoutMs: CONFIG.LIMITS.API_TIMEOUT }
        );
    },

    // 4) إنهاء المعالجة: status = 'ready' أو 'failed'
    async finishBook(bookId, payload = {}) {
        return await apiCall(
            CONFIG.API_ENDPOINTS.BOOKS.FINISH,
            'POST',
            { book_id: bookId, ...payload },
            { timeoutMs: CONFIG.LIMITS.API_TIMEOUT }
        );
    },

    // النص المفهرس للكتاب (دفعات) - للعرض النصي البديل وتحديد مكان الاستشهادات
    async getBookContent(bookId, offset = 0, limit = 300, options = {}) {
        return await apiCall(
            CONFIG.API_ENDPOINTS.BOOKS.CONTENT,
            'POST',
            { book_id: bookId, offset, limit },
            { signal: options.signal, timeoutMs: CONFIG.LIMITS.API_TIMEOUT }
        );
    },

    async listBooks() {
        return await apiCall(CONFIG.API_ENDPOINTS.BOOKS.LIST, 'GET');
    },

    async deleteBook(bookId) {
        return await apiCall(
            CONFIG.API_ENDPOINTS.BOOKS.DELETE,
            'POST',
            { book_id: bookId }
        );
    },

    // ==================== v33: المكتبة (فولدرات + المكتبة العامة) والألعاب والإشعارات ورحلة المدرس ====================
    // كل ده workflow واحد (n8n/v33-import/app-hub.json) ← دالة واحدة في قاعدة البيانات (DB_v33.sql)
    async hub(action, data = {}, options = {}) {
        // v36: إضافة كتاب من المكتبة العامة ونشر كتاب = «مكتبتي» (الاحترافية) ← عن طريق بوابة الباقات
        // v44: حفظ لعبة تعليمية = الاحترافية كمان
        const hubEp = ['public_add', 'public_request', 'game_save'].includes(action) && CONFIG.API_ENDPOINTS.PLAN_GATE ? `${CONFIG.API_ENDPOINTS.PLAN_GATE}?t=app-hub` : CONFIG.API_ENDPOINTS.HUB;
        return await apiCall(hubEp, 'POST', { action, ...(data || {}) }, { timeoutMs: 20000, ...options });
    },

    // تحديد مين يستخدم الكتاب ده: 'all' (كل الطلاب) أو 'students' مع قائمة
    // معرّفات الطلاب المحددين
    async updateBookAccess(bookId, scope, studentIds = []) {
        return await apiCall(
            CONFIG.API_ENDPOINTS.BOOKS.UPDATE_ACCESS,
            'POST',
            { book_id: bookId, scope, student_ids: studentIds }
        );
    },

    // "✨ اسأل مصادرك": سؤال يتم الإجابة عنه بالاعتماد على مقاطع الكتب المرفوعة
    // فقط (مع الاستشهاد بالمصدر).
    //   options.bookId    : تقييد السؤال بكتاب واحد (شات جوه الكتاب نفسه)
    //   options.studentId : تقييد بمصادر طالب معيّن
    //   options.page      : الصفحة الحالية في الكتاب ("اشرحلي الصفحة دي")
    //   options.history   : آخر رسائل المحادثة [{ role: 'user'|'assistant', text }] عشان أسئلة المتابعة
    //   options.signal    : لإيقاف الطلب
    async askSources(question, options = {}) {
        // توافق مع الاستدعاء القديم askSources(question, studentId)
        const opts = (options && typeof options === 'object') ? options : { studentId: options || null };
        return await apiCall(
            CONFIG.API_ENDPOINTS.BOOKS.ASK,
            'POST',
            {
                question,
                student_id: opts.studentId || null,
                book_id: opts.bookId || null,
                // الصفحة اللي المدرس بيتصفّحها: الخادم بيقدّم مقاطعها الأول (n8n/ask-sources.json)
                page: Number(opts.page) > 0 ? Number(opts.page) : null,
                history: Array.isArray(opts.history) ? opts.history : []
            },
            { signal: opts.signal, timeoutMs: CONFIG.LIMITS.AI_TIMEOUT }
        );
    }
};

// جعل الكائن متاحًا عالميًا
window.api = api;

export default api;
