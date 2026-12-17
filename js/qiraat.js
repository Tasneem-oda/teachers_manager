/**
 * qiraat.js — v104: روايات المصحف (ورش عن نافع، قالون، شعبة، الدوري، السوسي، البزي، قنبل)
 * ------------------------------------------------------------------
 *  - حفص: زي ما هو (مصحف المدينة بخطوط QCF4 في js/mushaf.js) — الملف ده مابيلمسوش
 *  - باقي الروايات: نص مجمّع الملك فهد الرسمي لكل رواية + الخط الخاص بيها (KFGQPC Uthmanic)
 *    كل الروايات دي ٦٠٤ صفحة، وكل سورة وكل جزء بيبدأ في نفس الصفحة اللي في مصحف المدينة (حفص)،
 *    فالفهرس والعلامات وأرقام الصفحات بتفضل زي ما هي
 *  - الملفات من نسخة ثابتة (commit) على jsDelivr: مابتتغيّرش أبدًا، والـ Service Worker بيحفظها على الجهاز
 *    (أول مرة بس بتتحمّل من النت، وبعد كده الرواية بتفتح من غير نت)
 */
const KF = 'https://cdn.jsdelivr.net/gh/thetruetruth/quran-data-kfgqpc@281dbbe8eed1370daa5a023b6cd81655cbfd6473';
export const DEFAULT_RIWAYA = 'hafs';

/** data/font = مسار الملف جوه بيانات المجمّع. حفص مالوش ملفات هنا (بيستخدم مصحف المدينة نفسه) */
export const RIWAYAT = [
    { id: 'hafs', name: 'حفص عن عاصم', short: 'حفص' },
    { id: 'warsh', name: 'ورش عن نافع', short: 'ورش', data: 'warsh/data/warshData_v10.json', font: 'warsh/font/warsh.10' },
    { id: 'qaloon', name: 'قالون عن نافع', short: 'قالون', data: 'qaloon/data/QaloonData_v10.json', font: 'qaloon/font/qaloon.10' },
    { id: 'shouba', name: 'شعبة عن عاصم', short: 'شعبة', data: 'shouba/data/ShoubaData08.json', font: 'shouba/font/shouba.8' },
    { id: 'doori', name: 'الدوري عن أبي عمرو', short: 'الدوري', data: 'doori/data/DooriData_v09.json', font: 'doori/font/doori.9' },
    { id: 'soosi', name: 'السوسي عن أبي عمرو', short: 'السوسي', data: 'soosi/data/SoosiData09.json', font: 'soosi/font/soosi.9' },
    { id: 'bazzi', name: 'البزي عن ابن كثير', short: 'البزي', data: 'bazzi/data/BazziData_v07.json', font: 'bazzi/font/bazzi.7' },
    { id: 'qumbul', name: 'قنبل عن ابن كثير', short: 'قنبل', data: 'qumbul/data/QumbulData_v07.json', font: 'qumbul/font/qumbul.7' }
];

export const isRiwaya = (id) => RIWAYAT.some((r) => r.id === id);
export const riwayaById = (id) => RIWAYAT.find((r) => r.id === id) || RIWAYAT[0];
/** اسم الخط في الصفحة (FontFace) */
export const riwayaFont = (id) => `tm-rw-${id}`;

const loading = new Map();   // id -> Promise<index>

async function fetchJson(url, ms) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), ms);
    try {
        const r = await fetch(url, { signal: ctl.signal, credentials: 'omit' });
        if (!r.ok) throw new Error(String(r.status));
        return await r.json();
    } finally { clearTimeout(t); }
}

async function loadFont(rw) {
    if (typeof FontFace !== 'function' || !document.fonts) return;   // متصفح قديم جدًا: النص بيظهر بخط بديل
    const f = new FontFace(riwayaFont(rw.id), `url(${KF}/${rw.font}.woff2) format("woff2"), url(${KF}/${rw.font}.ttf) format("truetype")`, { display: 'block' });
    await Promise.race([f.load(), new Promise((_, rej) => setTimeout(() => rej(new Error('font timeout')), 45000))]);
    document.fonts.add(f);
}

/** الحروف بس (من غير تشكيل ولا علامات): عشان نعرف كلمة «بسم» في كل رواية مهما كان رسمها */
const letters = (w) => String(w || '').replace(/[^\u0621-\u064A]/g, '');

function buildIndex(rw, rows) {
    const pages = new Map();
    const pageOf = new Map();
    const counts = new Array(114).fill(0);
    let basmala = '';
    let fatihaBasmala = false;
    rows.forEach((x) => {
        const s = Number(x.sura_no || x.sora);
        const a = Number(x.aya_no);
        // آية بتبدأ في صفحة وتخلص في اللي بعدها بتيجي كده: "85-86" — بنعرضها في الصفحة اللي بتبدأ فيها
        const p = parseInt(String(x.page), 10);
        if (!(s >= 1 && s <= 114 && a >= 1 && p >= 1)) return;
        const t = String(x.aya_text || '').trim();
        if (!pages.has(p)) pages.set(p, []);
        pages.get(p).push({ s, a, t });
        pageOf.set(`${s}:${a}`, p);
        if (a > counts[s - 1]) counts[s - 1] = a;
        if (s === 1 && a === 1) fatihaBasmala = letters(t.split(/\s+/)[0]) === 'بسم';
        // البسملة بنفس رسم الرواية: من آية النمل ٣٠ «إِنَّهُ مِن سُلَيْمَانَ وَإِنَّهُ بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ»
        if (s === 27 && a === 30) {
            const ws = t.split(/\s+/);
            const i = ws.findIndex((w) => letters(w) === 'بسم');
            if (i >= 0) basmala = ws.slice(i, i + 4).map((w) => w.replace(/[\u0660-\u0669]+$/, '')).join(' ').trim();
        }
    });
    pages.forEach((list) => list.sort((x, y) => (x.s - y.s) || (x.a - y.a)));
    if (!pages.size) throw new Error('empty');
    return { id: rw.id, rw, pages, pageOf, counts, basmala: basmala || 'بِسْمِ اِ۬للَّهِ اِ۬لرَّحْمَٰنِ اِ۬لرَّحِيمِ', fatihaBasmala };
}

/** بيحمّل الرواية مرة واحدة (النص + الخط) ويرجّع فهرس بالصفحات */
export function loadRiwaya(id) {
    const rw = riwayaById(id);
    if (!rw.data) return Promise.reject(new Error('no-data'));
    if (loading.has(rw.id)) return loading.get(rw.id);
    const p = (async () => {
        const [rows] = await Promise.all([fetchJson(`${KF}/${rw.data}`, 60000), loadFont(rw)]);
        if (!Array.isArray(rows)) throw new Error('bad');
        return buildIndex(rw, rows);
    })();
    loading.set(rw.id, p);
    p.catch(() => loading.delete(rw.id));   // النت فصل: المرة الجاية نجرّب تاني
    return p;
}

/** هل الرواية دي اتحمّلت في الصفحة دي؟ (من غير ما نبدأ تحميل) */
export const riwayaReady = (id) => loading.has(id);
