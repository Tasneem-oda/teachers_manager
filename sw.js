/**
 * sw.js - Service Worker موحّد (تثبيت PWA + إشعارات OneSignal Push)
 *
 * ============================================================================
 * ملاحظة مهمة جدًا - سبب دمج الملفين في ملف واحد (هذا هو إصلاح مشكلة
 * "الإشعارات اليومية مش بتظهر إلا لو فاتح التطبيق"):
 * ------------------------------------------------------------------------
 * كان عندنا قبل كده ملفين Service Worker منفصلين يسجّلهما كودين مختلفين،
 * وكلاهما بيحاول يتحكم في نفس الـ scope (جذر الموقع "/"):
 *   1) هذا الملف (sw.js) - كان بيتسجل من js/pwa-install.js في كل تحميل صفحة،
 *      وبيستخدم self.skipWaiting() + self.clients.claim() عشان ياخد السيطرة فورًا.
 *   2) OneSignalSDKWorker.js - كان بيتسجل تلقائيًا بواسطة SDK بتاع OneSignal
 *      (بمجرد ما OneSignal.init() بيتنفذ)، وهو اللي فيه فعليًا معالج حدث
 *      'push' اللي بيعرض الإشعار على الشاشة.
 *
 * المتصفح مسموحله يكون عنده Service Worker واحد بس نشط لكل scope. لما ملفين
 * مختلفين يسجلوا لنفس الـ scope، اللي بيسجل/يتفعّل تاني (وهنا كان sw.js بسبب
 * skipWaiting/clients.claim العدوانيين وتسجيله المتكرر في كل صفحة) بيستبدل
 * التاني ويشيل تسجيله بالكامل - وده بيلغي الـ Push Subscription المرتبط
 * بـ OneSignalSDKWorker.js تلقائيًا. النتيجة: n8n كان يبعت الإشعار فعليًا
 * كل يوم عبر REST API بتاع OneSignal (وده كان بيظهر "delivered" في لوحة
 * تحكم OneSignal)، لكن مفيش أي Service Worker عنده معالج 'push' فعّال
 * ليستقبله ويعرضه على الشاشة - فالإشعار كان بيختفي بصمت من غير أي خطأ ظاهر.
 * وده كان بيتكرر بالذات مع المستخدمين اللي مثبّتين التطبيق على شاشة الهاتف،
 * لأنهم بيفتحوا التطبيق (وبالتالي يسجّلوا sw.js من جديد) في أيام مختلفة،
 * فكل مرة كان بيمسح تسجيل OneSignal وترتبط الإشعارات به.
 *
 * الحل: دمج كود OneSignal جوه نفس ملف sw.js (عن طريق importScripts) بدل
 * ما يكون في ملف منفصل، مع تعديل js/notifications.js عشان يقول لـ OneSignal
 * "استخدم sw.js نفسه" (عبر serviceWorkerPath) بدل ما تسجّل ملفها الخاص.
 * كده بقى عندنا تسجيل واحد بس لنفس الملف ونفس الـ scope - مفيش تعارض ولا
 * استبدال، ومعالج 'push' بتاع OneSignal (جوه السطر التالي) بيفضل شغال
 * باستمرار حتى لو التطبيق مقفول تمامًا. (مرجع رسمي: توثيق OneSignal
 * "Using an Existing Service Worker" - نفس الأسلوب الموصى به لأي موقع
 * عنده Service Worker خاص به بالفعل.)
 * ============================================================================
 */
// v32: كود OneSignal (هو اللي بيعرض الإشعار والبرنامج مقفول)
//  - لو ماتحمّلش وده "تحديث" لنسخة شغالة: بنفشّل التحديث عمدًا، فالنسخة القديمة (اللي فيها الإشعارات) تفضل شغالة
//    والمتصفح يحاول تاني بعدين. قبل كده التحديث كان بيكمل من غير كود الإشعارات، فالإشعارات كانت بتقف بصمت.
//  - لو ده أول تثبيت: بنكمل من غير الإشعارات (الكاش والفتح من غير نت يشتغلوا)، والصفحة هتلاحظ وتطلب تحديث.
self.__tmOneSignalSW = false;
try {
    importScripts('https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js');
    self.__tmOneSignalSW = true;
} catch (e) {
    if (self.registration && self.registration.active) throw e;
}

/**
 * v29.5: كاش ذكي عشان التنقل يبقى فوري والبرنامج يفتح من غير نت
 * ------------------------------------------------------------------
 * - ملفات js/css/الأيقونات: كلها بتتنادى برقم نسخة (?v=..)، فبنحفظها ونرجّعها من الجهاز على طول
 *   (أي تحديث بيغيّر رقم النسخة = ملف جديد، فمفيش حاجة بتفضل "عالقة").
 * - الصفحات (html): بنعرض آخر نسخة محفوظة فورًا ونجيب الجديدة من النت في الخلفية للمرة الجاية
 *   (لو مفيش نسخة محفوظة بنجيبها من النت عادي، ولو مفيش نت خالص بنعرض رسالة "مفيش نت").
 * - طلبات n8n و Supabase مابتعديش على الكاش هنا خالص (الكود في js/api.js هو اللي بيتعامل معاها).
 */
// v30: رقم النسخة (لازم يساوي ?v= في الصفحات). لما يتغيّر:
//  - كاش الصفحات بيتمسح (أول فتحة بعد التحديث بتجيب الصفحات الجديدة من النت)
//  - ملفات النسخ القديمة جدًا بتتمسح من الجهاز (بنسيب النسخة اللي قبلها بس للتبديل الآمن)
const APP_VERSION = 124;
const STATIC_CACHE = 'tm-static-v1';
const PAGE_CACHE = 'tm-pages-v' + APP_VERSION;
// v53: المصحف كله + التفسير (js/quran-offline-worker.js) — كاش دايم مابيتمسحش مع التحديثات ولا بيتقصّ
const QURAN_CACHE = 'tm-quran-v1';
const KEEP = [STATIC_CACHE, PAGE_CACHE, QURAN_CACHE, 'tm-tafsir-v1'];
const MAX_STATIC_ENTRIES = 260;

const OFFLINE_HTML = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>مفيش نت</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#FAF9F6;font-family:Tahoma,Arial,sans-serif;color:#29252D;text-align:center;padding:24px}
.c{max-width:360px}h1{font-size:1.3rem;color:#4B3A5A}p{color:#6B6470;line-height:1.8}button{background:#4B3A5A;color:#fff;border:0;border-radius:12px;padding:12px 26px;font:inherit;font-size:1rem;cursor:pointer}</style></head>
<body><div class="c"><h1>📶 مفيش اتصال بالإنترنت</h1><p>اتأكد من الواي فاي أو الباقة وجرّب تاني. كل بياناتك محفوظة، والحصة الجارية (لو فيه) لسه شغالة.</p><button onclick="location.reload()">جرّب تاني</button></div></body></html>`;

self.addEventListener('install', () => {
    // تفعيل الـ Service Worker الجديد فورًا بدون انتظار إغلاق كل التابات القديمة
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        // طلب الصفحة بيبدأ على طول من غير ما يستنى الـ Service Worker "يصحى" (أسرع على الموبايل)
        try { if (self.registration.navigationPreload) await self.registration.navigationPreload.enable(); } catch (e) { /* متصفح قديم */ }
        let hadOld = false;
        try { for (const k of await caches.keys()) if (k.startsWith('tm-') && !KEEP.includes(k)) { if (k.startsWith('tm-pages-')) hadOld = true; await caches.delete(k); } } catch (e) { /* تجاهل */ }
        // ملفات النسخ القديمة (?v= أقل من النسخة اللي قبل الحالية) مالهاش لازمة: بتاخد مساحة على الموبايل
        try {
            const cache = await caches.open(STATIC_CACHE);
            const reqs = await cache.keys();
            for (const r of reqs) {
                const v = Number(new URL(r.url).searchParams.get('v'));
                // v53.10: بنسيب آخر 3 نسخ (صفحة قديمة لسه مفتوحة تكمّل بملفاتها هي، مش بملفات نسخة تانية)
                if (Number.isFinite(v) && v > 0 && v < APP_VERSION - 3) await cache.delete(r);
            }
        } catch (e) { /* تجاهل */ }
        await self.clients.claim();
        // الصفحات المفتوحة تعرف إن فيه نسخة جديدة (js/pwa-install.js بيعرض "حدّث")
        if (hadOld) try { for (const c of await self.clients.matchAll({ type: 'window' })) c.postMessage({ type: 'tm:sw-updated', version: APP_VERSION }); } catch (e) { /* تجاهل */ }
    })());
});

// v53: صفحات وخطوط المصحف + النص العثماني + التفسير: محتوى مابيتغيّرش، فبيترجع من الجهاز على طول
function isQuran(url) {
    // v104: روايات المصحف (ورش وغيرها) — نسخة ثابتة بالـ commit فمابتتغيّرش
    if (url.hostname === 'cdn.jsdelivr.net') return /\/quran-qcf4@|\/spa5k\/tafsir_api@|\/gh\/thetruetruth\/quran-data-kfgqpc@[0-9a-f]{40}\//.test(url.pathname);
    if (url.hostname === 'api.alquran.cloud') return /^\/v1\/(page|surah)\/\d+\//.test(url.pathname);
    return false;
}
async function quranFirst(req) {
    const hit = await caches.match(req.url, { ignoreVary: true });
    if (hit) return hit;
    const res = await fetch(req);
    if (res && res.ok && res.type !== 'opaque') { try { await (await caches.open(QURAN_CACHE)).put(req.url, res.clone()); } catch (e) { /* التخزين مليان */ } }
    return res;
}

// ملفات ثابتة: من نفس الموقع (js/css/assets) أو مكتبات بنسخة ثابتة (supabase-js@2.45.4، خطوط جوجل)
function isStatic(url) {
    if (url.origin === self.location.origin) return /^\/(js|css|assets)\//.test(url.pathname) && (url.pathname.startsWith('/assets/') || url.search.includes('v='));
    if (url.hostname === 'cdn.jsdelivr.net') return /@\d+\.\d+\.\d+/.test(url.pathname);
    return url.hostname === 'fonts.gstatic.com';
}

async function staticFirst(req) {
    const cache = await caches.open(STATIC_CACHE);
    const hit = await cache.match(req);
    if (hit) return hit;
    const res = await fetch(req);
    if (res && (res.ok || res.type === 'opaque')) {
        try { await cache.put(req, res.clone()); } catch (e) { /* التخزين مليان */ }
        trimStatic(cache);
    }
    return res;
}

let trimming = false;
async function trimStatic(cache) {
    if (trimming) return;
    trimming = true;
    try {
        const keys = await cache.keys();
        if (keys.length > MAX_STATIC_ENTRIES) for (const k of keys.slice(0, keys.length - MAX_STATIC_ENTRIES)) await cache.delete(k);
    } catch (e) { /* تجاهل */ } finally { trimming = false; }
}

// مفتاح الصفحة من غير ?student_id=... (نفس الصفحة لكل الطلاب)
const pageKey = (url) => new Request(new URL(url.pathname, self.location.origin).href);
// Cloudflare ممكن يحوّل /dashboard.html لـ /dashboard: لو ده بيحصل بنطلب /dashboard على طول (لفة أقل على النت)
let htmlRedirects = null;
const cleanPath = (url) => url.pathname.replace(/\/index\.html$/, '/').replace(/\.html$/, '') + url.search;
// المتصفح مابيقبلش صفحة "جاية من تحويل" من الكاش، فبنعمل نسخة نضيفة منها
async function plain(res) {
    if (!res || !res.redirected) return res;
    return new Response(await res.blob(), { status: res.status, statusText: res.statusText, headers: res.headers });
}

async function fetchPage(event, url) {
    const isHtml = url.pathname.endsWith('.html');
    let pre = null;
    try { pre = await event.preloadResponse; } catch (e) { pre = null; }
    if (pre && pre.ok && !pre.redirected) return pre;
    if (pre && pre.type === 'opaqueredirect' && isHtml) htmlRedirects = true;
    if (htmlRedirects === true && isHtml) {
        const r = await fetch(cleanPath(url), { credentials: 'same-origin' });
        if (r.ok) return plain(r);
    }
    if (pre) return pre;
    const r = await fetch(event.request);
    if (isHtml && r.type === 'opaqueredirect') {
        htmlRedirects = true;
        const r2 = await fetch(cleanPath(url), { credentials: 'same-origin' });
        if (r2.ok) return plain(r2);
    }
    return r;
}

async function sameVersion(res) {
    try {
        const html = await res.clone().text();
        const m = html.match(/\?v=(\d+)/);
        return !m || Number(m[1]) === APP_VERSION;
    } catch (e) { return true; }
}

async function navigate(event) {
    const url = new URL(event.request.url);
    const cache = await caches.open(PAGE_CACHE);
    const key = pageKey(url);
    const cached = await cache.match(key);
    const network = fetchPage(event, url).then(async (res) => {
        if (res && res.ok && !res.redirected && (res.type === 'basic' || res.type === 'default')) { try { await cache.put(key, res.clone()); } catch (e) { /* تجاهل */ } }
        return res;
    });
    // v53.10: الصفحة المحفوظة من نسخة قديمة (?v= مختلف) ماتترجعش: كانت بتشتغل بملفات جافاسكريبت من نسختين مختلفتين
    if (cached && !(await sameVersion(cached))) {
        try { const fresh = await network; if (fresh && fresh.ok) return fresh; } catch (e) { /* مفيش نت */ }
        return cached;
    }
    if (cached) {
        event.waitUntil(network.catch(() => { /* مفيش نت: النسخة المحفوظة كفاية */ }));
        return cached;
    }
    try { return await network; } catch (e) {
        return new Response(OFFLINE_HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    }
}

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;
    let url;
    try { url = new URL(req.url); } catch (e) { return; }
    if (req.mode === 'navigate') {
        if (url.origin !== self.location.origin) return;
        event.respondWith(navigate(event));
        return;
    }
    if (isQuran(url)) { event.respondWith(quranFirst(req).catch(() => fetch(req))); return; }
    if (isStatic(url)) event.respondWith(staticFirst(req).catch(() => fetch(req)));
    // الباقي (n8n، Supabase، OneSignal، جوجل) بيروح للشبكة عادي من غير تدخل
});

// الصفحة بتقول للـ Service Worker "خزّن الصفحات دي" (بعد ما تفتح أول مرة) عشان التنقل بينها يبقى فوري حتى أول مرة
self.addEventListener('message', (event) => {
    // v32: فحص صحة الإشعارات من الصفحة (js/push-health.js)
    if (event.data && event.data.type === 'tm:sw-status') {
        try { (event.ports && event.ports[0] ? event.ports[0] : event.source).postMessage({ onesignal: !!self.__tmOneSignalSW, version: APP_VERSION }); } catch (e) { /* تجاهل */ }
        return;
    }
    const d = event.data || {};
    if (d.type !== 'tm:warm' || !Array.isArray(d.pages)) return;
    event.waitUntil((async () => {
        const cache = await caches.open(PAGE_CACHE);
        for (const p of d.pages.slice(0, 15)) {
            try {
                const url = new URL(p, self.location.origin);
                if (url.origin !== self.location.origin) continue;
                const key = pageKey(url);
                if (await cache.match(key)) continue;
                const res = await plain(await fetch(url.href, { credentials: 'same-origin' }));
                if (res.ok && res.type !== 'opaque') {
                    // v124: ملفات الصفحة نفسها (js/css بنفس النسخة) عشان تتفتح من غير نت حتى لو المدرس عمره ما فتحها
                    let html = '';
                    try { html = await res.clone().text(); } catch (e) { html = ''; }
                    await cache.put(key, res);
                    const files = [...new Set([...html.matchAll(/(?:src|href)="\/?((?:js|css)\/[^"?#]+\?v=\d+)"/g)].map((m) => m[1]))].slice(0, 40);
                    for (const f of files) { try { await staticFirst(new Request(new URL(f, self.location.origin).href)); } catch (e) { /* تجاهل */ } }
                }
            } catch (e) { /* تجاهل */ }
        }
    })());
});

// ============================================================ v124: إرسال الطابور في الخلفية (Background Sync)
// الصفحة (js/api.js) بتحفظ نسخة من طابور «هيتبعت لما النت يرجع» + آخر توكن صالح في IndexedDB (js/offline-store.js).
// أول ما النت يرجع المتصفح بيصحّي الملف ده حتى لو البرنامج مقفول، فيبعت الطابور.
//  - لو فيه صفحة مفتوحة قدام المدرس: هي اللي تبعت (معاها توكن متجدد ورسايل للمدرس)
//  - التوكن عمره مابيتجدد هنا (التجديد من الصفحة بس، عشان تسجيل الدخول مايبوظش): لو خلص بنستنى البرنامج يتفتح
//  - أي رفض من السيرفر (مش نت) بيفضل في الطابور والصفحة تعرض السبب للمدرس
//  - آمن من التكرار: الخادم بيعرف نفس الطلب من client_request_id
const TM_DB = 'tm-offline';   // نفس الاسم والجداول في js/offline-store.js
function tmDb() {
    return new Promise((resolve) => {
        try {
            const r = indexedDB.open(TM_DB, 1);
            r.onupgradeneeded = () => { const d = r.result; ['data', 'outbox', 'meta'].forEach((n) => { if (!d.objectStoreNames.contains(n)) d.createObjectStore(n); }); };
            r.onsuccess = () => resolve(r.result);
            r.onerror = () => resolve(null);
            r.onblocked = () => resolve(null);
        } catch (e) { resolve(null); }
    });
}
async function tmIdb(store, mode, fn) {
    const d = await tmDb();
    if (!d) return undefined;
    return new Promise((resolve) => {
        try {
            const t = d.transaction(store, mode);
            let out;
            const q = fn(t.objectStore(store));
            if (q) q.onsuccess = () => { out = q.result; };
            t.oncomplete = () => { d.close(); resolve(out); };
            t.onerror = t.onabort = () => { d.close(); resolve(undefined); };
        } catch (e) { resolve(undefined); }
    });
}
let tmFlushing = null;
async function tmFlushOutbox() {
    if (tmFlushing) return tmFlushing;
    tmFlushing = (async () => {
        const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        if (wins.some((w) => w.visibilityState === 'visible')) { wins.forEach((w) => { try { w.postMessage({ type: 'tm:outbox-flush' }); } catch (e) { /* تجاهل */ } }); return; }
        const list = (await tmIdb('outbox', 'readonly', (s) => s.get('list'))) || [];
        if (!list.length) return;
        const auth = await tmIdb('meta', 'readonly', (s) => s.get('auth'));
        if (!auth || !auth.token || !auth.base || (auth.exp && auth.exp * 1000 < Date.now() + 30000)) return;
        const sent = (await tmIdb('meta', 'readonly', (s) => s.get('sw_sent'))) || [];
        let netFail = false;
        let now = 0;
        for (const it of list) {
            if (sent.includes(it.id) || (it.uid && auth.uid && it.uid !== auth.uid)) continue;
            try {
                const r = await fetch(auth.base + it.endpoint, { method: it.method || 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + auth.token }, body: JSON.stringify(it.body) });
                let j = null;
                try { j = await r.clone().json(); } catch (e) { j = null; }
                if (r.ok && !(j && j.success === false)) { sent.push(it.id); now += 1; continue; }
                if (r.status === 401) break;   // التوكن خلص: الصفحة هتبعت لما تتفتح
            } catch (e) { netFail = true; break; }
        }
        await tmIdb('meta', 'readwrite', (s) => s.put(sent.slice(-300), 'sw_sent'));
        await tmIdb('outbox', 'readwrite', (s) => s.put(list.filter((x) => !sent.includes(x.id)), 'list'));
        wins.forEach((w) => { try { w.postMessage({ type: 'tm:outbox-sw-sent', count: now }); } catch (e) { /* تجاهل */ } });
        if (now && self.Notification && Notification.permission === 'granted') {
            try { await self.registration.showNotification('رجع النت واتحفظ ✓', { body: now === 1 ? 'اتبعت اللي كان مستني يتحفظ' : `اتبعت ${now} حاجات كانت مستنية تتحفظ`, tag: 'tm-outbox', data: { tmLocal: true, url: 'dashboard.html' } }); } catch (e) { /* تجاهل */ }
        }
        if (netFail) throw new Error('tm-outbox: لسه مفيش نت');   // المتصفح بيعيد المحاولة لوحده بعدين
    })();
    try { return await tmFlushing; } finally { tmFlushing = null; }
}
self.addEventListener('sync', (event) => { if (event.tag === 'tm-outbox') event.waitUntil(tmFlushOutbox()); });
self.addEventListener('periodicsync', (event) => { if (event.tag === 'tm-outbox-periodic') event.waitUntil(tmFlushOutbox().catch(() => { /* المرة الجاية */ })); });

// v29.5: الضغط على تذكير طلّعه البرنامج نفسه وهو من غير نت (js/local-reminders.js)
self.addEventListener('notificationclick', (event) => {
    const data = (event.notification && event.notification.data) || {};
    if (!data.tmLocal) return;   // إشعارات OneSignal ليها معالجها الخاص
    event.notification.close();
    const target = new URL(data.url || 'dashboard.html', self.location.origin).href;
    event.waitUntil((async () => {
        const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        for (const w of wins) {
            if (w.url.startsWith(self.location.origin)) { try { await w.focus(); return w.navigate(target); } catch (e) { /* نجرب نفتح جديد */ } }
        }
        return self.clients.openWindow(target);
    })());
});
