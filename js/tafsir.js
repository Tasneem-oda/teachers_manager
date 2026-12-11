/**
 * tafsir.js — v48: تفسير القرآن الكريم جوه المصحف
 *  - التفسير الميسر (مجمع الملك فهد) افتراضي، وكمان الجلالين والسعدي
 *  - بيتجاب لصفحة المصحف كلها مرة واحدة، وبيتحفظ (ذاكرة + Cache Storage) فبيفتح على طول المرة الجاية ومن غير نت
 *  - بيتحمّل مسبقًا للصفحة اللي بعدها واللي قبلها عشان يظهر أول ما تدوس "تفسير"
 */
const ALQ = 'https://api.alquran.cloud/v1';
const SPA = ['https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@main/tafsir', 'https://gitloaf.com/cdn/spa5k/tafsir_api/main/tafsir'];
const CACHE = 'tm-quran-v1';   // v53: نفس كاش المصحف الكامل (js/quran-offline-worker.js)
const LS = 'tm_tafsir_v1';

export const TAFSIRS = [
    { id: 'muyassar', name: 'التفسير الميسر', note: 'مجمع الملك فهد · سهل ومختصر', alq: 'ar.muyassar', spa: 'ar-tafsir-muyassar' },
    { id: 'jalalayn', name: 'تفسير الجلالين', note: 'مختصر · كلمة بكلمة', alq: 'ar.jalalayn', spa: null },
    { id: 'saadi', name: 'تفسير السعدي', note: 'واضح وفيه فوائد', alq: null, spa: 'ar-tafseer-al-saddi' },
];
export const tafsirById = (id) => TAFSIRS.find((t) => t.id === id) || TAFSIRS[0];
export function currentTafsir() { try { return tafsirById(localStorage.getItem(LS) || 'muyassar').id; } catch (e) { return 'muyassar'; } }
export function setTafsir(id) { try { localStorage.setItem(LS, tafsirById(id).id); } catch (e) { /* تجاهل */ } }

const mem = new Map();

async function fetchJson(url, ms = 15000) {
    // من الكاش الأول (يفتح على طول ومن غير نت)
    try {
        if (typeof caches !== 'undefined') {
            const hit = await caches.match(url, { ignoreVary: true });   // أي كاش (القديم tm-tafsir-v1 أو الجديد)
            if (hit) return await hit.json();
        }
    } catch (e) { /* الكاش مش متاح */ }
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), ms);
    try {
        const r = await fetch(url, { signal: ctl.signal });
        if (!r.ok) throw new Error(String(r.status));
        const clone = r.clone();
        const j = await r.json();
        try { if (typeof caches !== 'undefined') (await caches.open(CACHE)).put(url, clone); } catch (e) { /* تجاهل */ }
        return j;
    } finally { clearTimeout(t); }
}

const clean = (s) => String(s || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

/** تفسير سورة كاملة من مصدر jsdelivr (احتياطي / السعدي) ← Map(ayah → text) */
async function spaSurah(slug, s) {
    const key = `spa:${slug}:${s}`;
    if (mem.has(key)) return mem.get(key);
    const p = (async () => {
        let last = null;
        for (const b of SPA) {
            try {
                const j = await fetchJson(`${b}/${slug}/${s}.json`);
                const list = Array.isArray(j) ? j : (j.ayahs || j.data || []);
                const m = new Map();
                list.forEach((x) => { const n = Number(x.ayah || x.ayah_number || x.verse || x.number); if (n) m.set(n, clean(x.text || x.tafsir)); });
                if (m.size) return m;
            } catch (e) { last = e; }
        }
        throw last || new Error('tafsir');
    })();
    mem.set(key, p);
    p.catch(() => mem.delete(key));
    return p;
}

/**
 * تفسير صفحة من المصحف
 * @returns {Promise<{s:number,a:number,text:string,ayah:string}[]>} (ayah = نص الآية بالرسم العثماني لو متاح)
 */
export function pageTafsir(page, id = currentTafsir()) {
    const t = tafsirById(id);
    const key = `p:${t.id}:${page}`;
    if (mem.has(key)) return mem.get(key);
    const p = (async () => {
        const textP = fetchJson(`${ALQ}/page/${page}/quran-uthmani`).then((j) => (j && j.data && j.data.ayahs) || []).catch(() => []);
        let rows = null;
        if (t.alq) {
            try {
                const j = await fetchJson(`${ALQ}/page/${page}/${t.alq}`);
                rows = ((j && j.data && j.data.ayahs) || []).map((x) => ({ s: x.surah && x.surah.number, a: x.numberInSurah, text: clean(x.text) }));
            } catch (e) { rows = null; }
        }
        const texts = await textP;
        if (!rows || !rows.length) {
            // من غير alquran.cloud (أو السعدي): نعرف آيات الصفحة من النص ونجيب التفسير بالسورة
            if (!texts.length) throw new Error('tafsir');
            const slug = t.spa || 'ar-tafsir-muyassar';
            const bySurah = {};
            texts.forEach((x) => { const s = x.surah && x.surah.number; (bySurah[s] = bySurah[s] || []).push(x.numberInSurah); });
            const maps = {};
            await Promise.all(Object.keys(bySurah).map(async (s) => { maps[s] = await spaSurah(slug, s); }));
            rows = texts.map((x) => ({ s: x.surah.number, a: x.numberInSurah, text: (maps[x.surah.number] && maps[x.surah.number].get(x.numberInSurah)) || '' }));
        }
        const tx = new Map(texts.map((x) => [`${x.surah && x.surah.number}:${x.numberInSurah}`, x.text]));
        return rows.map((r) => ({ ...r, ayah: tx.get(`${r.s}:${r.a}`) || '' }));
    })();
    mem.set(key, p);
    p.catch(() => mem.delete(key));
    return p;
}

/** تفسير سورة كاملة (للكتاب) ← Map(ayah → text) */
export function surahTafsir(s, id = 'muyassar') {
    const t = tafsirById(id);
    const key = `s:${t.id}:${s}`;
    if (mem.has(key)) return mem.get(key);
    const p = (async () => {
        if (t.alq) {
            try {
                const j = await fetchJson(`${ALQ}/surah/${s}/${t.alq}`);
                const m = new Map(((j && j.data && j.data.ayahs) || []).map((x) => [x.numberInSurah, clean(x.text)]));
                if (m.size) return m;
            } catch (e) { /* نجرّب المصدر التاني */ }
        }
        return spaSurah(t.spa || 'ar-tafsir-muyassar', s);
    })();
    mem.set(key, p);
    p.catch(() => mem.delete(key));
    return p;
}

/** v54: ترجمة معاني سورة (افتراضي Saheeh International بالإنجليزي) ← Map(ayah → text) */
export function surahTranslation(s, edition = 'en.sahih') {
    const key = `tr:${edition}:${s}`;
    if (mem.has(key)) return mem.get(key);
    const p = fetchJson(`${ALQ}/surah/${s}/${edition}`).then((j) => {
        const m = new Map(((j && j.data && j.data.ayahs) || []).map((x) => [x.numberInSurah, clean(x.text)]));
        if (!m.size) throw new Error('translation');
        return m;
    });
    mem.set(key, p);
    p.catch(() => mem.delete(key));
    return p;
}

/** نص سورة بالرسم العثماني ← [{n, text}] */
export function surahText(s) {
    const key = `t:${s}`;
    if (mem.has(key)) return mem.get(key);
    const p = fetchJson(`${ALQ}/surah/${s}/quran-uthmani`).then((j) => ((j && j.data && j.data.ayahs) || []).map((x) => ({ n: x.numberInSurah, text: x.text })));
    mem.set(key, p);
    p.catch(() => mem.delete(key));
    return p;
}

/** تحميل مسبق في الخلفية (مايوقفش حاجة لو فشل) */
export function prefetchPages(pages, id = currentTafsir()) {
    pages.filter((n) => n >= 1 && n <= 604).forEach((n) => { pageTafsir(n, id).catch(() => {}); });
}
