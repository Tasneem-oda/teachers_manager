/**
 * quran-offline-worker.js — v53: تحميل المصحف كله + التفسير في الخلفية (Web Worker)
 * ------------------------------------------------------------------
 *  - شغّال في Worker منفصل: مفيش أي شغل على الواجهة نفسها (لا رسم ولا JSON تقيل) فالبرنامج مايتأثرش
 *  - طلبين بس في نفس الوقت + راحة صغيرة بين كل ملف، وبيقف شوية لما الصفحة تطلب حاجة (yield)
 *  - بيكمّل من مكان ما وقف (اللي اتحفظ قبل كده مابيتحمّلش تاني)
 *  - كل حاجة بتتحفظ في Cache Storage باسم tm-quran-v1، والـ Service Worker بيرجّعها من الجهاز على طول
 */
/* eslint-env worker */
const CACHE = 'tm-quran-v1';
const OLD_CACHES = ['tm-tafsir-v1', 'tm-static-v1'];
const QCF = 'https://cdn.jsdelivr.net/npm/quran-qcf4@1.1.0';
const ALQ = 'https://api.alquran.cloud/v1';
const SPA = 'https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@main/tafsir';
const TAFSIR = { muyassar: { alq: 'ar.muyassar' }, jalalayn: { alq: 'ar.jalalayn' }, saadi: { spa: 'ar-tafseer-al-saddi' } };
const TOTAL_PAGES = 604;
const pad3 = (n) => String(n).padStart(3, '0');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fontFile = (font) => (/QBSML/i.test(font) ? 'QCF4_QBSML' : `${font}_W`);

let paused = false;
let yieldUntil = 0;
let running = false;

self.onmessage = (e) => {
    const d = e.data || {};
    if (d.type === 'start' && !running) run(d).catch((err) => post({ type: 'error', msg: String(err && err.message || err) }));
    else if (d.type === 'pause') paused = true;
    else if (d.type === 'resume') paused = false;
    else if (d.type === 'yield') yieldUntil = Math.max(yieldUntil, Date.now() + (Number(d.ms) || 1500));
};
const post = (m) => { try { self.postMessage(m); } catch (e) { /* تجاهل */ } };

async function gate() {
    // بنستنى لو الصفحة طلبت راحة (بتحمّل صفحة مصحف قدّام المستخدم) أو لو اتوقف مؤقتًا
    while (paused || Date.now() < yieldUntil) await sleep(400);
}

async function fetchOk(url) {
    for (let i = 0; i < 3; i++) {
        await gate();
        try {
            const ctl = new AbortController();
            const t = setTimeout(() => ctl.abort(), 30000);
            const r = await fetch(url, { signal: ctl.signal, credentials: 'omit' });
            clearTimeout(t);
            if (r.ok) return r;
            if (r.status === 429) { await sleep(30000); continue; }   // السيرفر بيقول «براحة»
            if (r.status === 404) return null;
        } catch (e) { /* نجرّب تاني */ }
        await sleep(2000 * (i + 1));
    }
    throw new Error('net');
}

async function run({ tafsirs = ['muyassar'] } = {}) {
    running = true;
    // مساحة الجهاز: لازم يكون فيه مكان فاضي كفاية (المصحف + التفسير حوالي ١٠٠ ميجا)
    try {
        const est = await navigator.storage.estimate();
        if (est && est.quota && est.quota - (est.usage || 0) < 350 * 1024 * 1024) { post({ type: 'nospace' }); running = false; return; }
    } catch (e) { /* مش متاح: نكمّل */ }

    const cache = await caches.open(CACHE);
    const have = new Set((await cache.keys()).map((r) => r.url));
    // اللي اتحفظ قبل كده في كاش تاني (ملفات اتفتحت قبل التحديث ده): ننقله من غير نت
    const old = [];
    for (const n of OLD_CACHES) { try { old.push(await caches.open(n)); } catch (e) { /* تجاهل */ } }
    const fromOld = async (url) => {
        for (const c of old) { try { const hit = await c.match(url, { ignoreVary: true }); if (hit && hit.ok) { await cache.put(url, hit.clone()); have.add(url); return hit; } } catch (e) { /* تجاهل */ } }
        return null;
    };

    const list = [];
    for (let n = 1; n <= TOTAL_PAGES; n++) {
        list.push({ url: `${QCF}/pages/${pad3(n)}.json`, qcf: true });
        list.push({ url: `${ALQ}/page/${n}/quran-uthmani` });
        tafsirs.forEach((id) => { const t = TAFSIR[id]; if (t && t.alq) list.push({ url: `${ALQ}/page/${n}/${t.alq}` }); });
    }
    tafsirs.forEach((id) => { const t = TAFSIR[id]; if (t && t.spa) for (let s = 1; s <= 114; s++) list.push({ url: `${SPA}/${t.spa}/${s}.json` }); });
    list.push({ url: `${QCF}/fonts-woff2/QCF4_QBSML.woff2` });
    // الخطوط بتتعرف من ملفات الصفحات نفسها (كل صفحة ليها خطها)
    const fonts = new Set();
    let parsed = 0;
    // تقدير للخطوط اللي لسه ماتعرفتش (خط لكل صفحة تقريبًا)
    const totalNow = () => list.length + fonts.size + Math.max(0, TOTAL_PAGES - parsed);
    let total = totalNow();
    let done = 0;
    let missed = 0;
    let fails = 0;
    let lastPost = 0;
    const report = (force) => {
        const now = Date.now();
        if (!force && now - lastPost < 1500) return;
        lastPost = now;
        total = totalNow();
        post({ type: 'progress', done, total });
    };

    const handle = async (it) => {
        const url = it.url;
        let res = null;
        if (have.has(url)) {
            if (!it.qcf) { done++; return; }
            res = await cache.match(url);
        } else {
            res = await fromOld(url);
            if (!res) {
                const r = await fetchOk(url);
                if (r) { await cache.put(url, r.clone()); have.add(url); res = r; }
            }
        }
        if (it.qcf && res) {
            try {
                const j = await res.json();
                const add = (f) => { if (f && !fonts.has(f)) { fonts.add(f); queue.push({ url: `${QCF}/fonts-woff2/${fontFile(f)}.woff2` }); } };
                (j.lines || []).forEach((l) => (l.words || []).forEach((w) => add(w.font)));
                add(j.font);
            } catch (e) { /* تجاهل */ }
            parsed++;
        }
        done++;
    };

    // الخطوط بتدخل الطابور أول ما تتعرف، فالصفحة بتبقى جاهزة كاملة بالترتيب
    const queue = [];
    let i = 0;
    const nextItem = () => (queue.length ? queue.shift() : (i < list.length ? list[i++] : null));
    const worker = async () => {
        for (;;) {
            const it = nextItem();
            if (!it) return;
            try { await handle(it); fails = 0; } catch (e) {
                done++; missed++;
                if (++fails > 25) throw new Error('offline');   // النت فاصل: نكمّل المرة الجاية
            }
            report();
            await sleep(it.qcf || have.has(it.url) ? 15 : 120);
        }
    };
    try {
        await Promise.all([worker(), worker()]);
    } catch (e) {
        running = false;
        post({ type: 'stopped', done, total });
        return;
    }
    total = done;
    running = false;
    if (missed) post({ type: 'stopped', done: done - missed, total });   // فيه ملفات ماتحمّلتش: نكمّلها المرة الجاية
    else post({ type: 'complete', done, total, fonts: fonts.size });
}
