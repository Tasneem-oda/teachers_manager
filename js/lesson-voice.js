/**
 * lesson-voice.js — v53.8: تقرير الحصة بالصوت بدل الكتابة
 *  1) «🎙️ قول التقرير بصوتك»: المدرس بيتكلم مرة واحدة عن الحصة، والكلام بيتوزّع لوحده على الخانات
 *     (اللي اتعمل، التقييم، الواجب، الحصة الجاية، الملاحظات) — وبيشوفه قبل ما يتحط ويقدر يعدّله
 *  2) مايك صغير في كل خانة: يتكلم والكلام يتكتب في الخانة دي
 * التحويل بيحصل في المتصفح نفسه (Web Speech API). المتصفح اللي مابيدعمهوش: بنستخدم مايك الكيبورد 🎤
 * والتوزيع على الخانات بيشتغل برضه على أي كلام مكتوب أو ملصوق
 */

const SpeechRec = (typeof window !== 'undefined') && (window.SpeechRecognition || window.webkitSpeechRecognition);
const UA = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
const IS_ANDROID = /Android/i.test(UA);
const IS_IOS = /iPhone|iPad|iPod/i.test(UA) || (typeof navigator !== 'undefined' && navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const voiceSupported = () => !!SpeechRec;

const escH = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ============================================================================
 * التعرّف على الكلام: جلسة واحدة في المرة على مستوى الصفحة كلها
 * ========================================================================== */
let active = null;   // { stop() }
export function stopAllMics() { if (active) { try { active.stop(); } catch (e) { /* تجاهل */ } } }
if (typeof window !== 'undefined') window.__tmStopMic = stopAllMics;

const MIC_ERRORS = {
    'not-allowed': 'المتصفح مش سامح بالمايك. دوس علامة 🔒 جنب العنوان ← «الميكروفون» ← «سماح»، أو استخدم مايك الكيبورد 🎤',
    'service-not-allowed': 'تحويل الصوت لكلام مش متاح هنا. استخدم مايك الكيبورد 🎤 واتكلم',
    'audio-capture': 'مش لاقيين مايك شغال على الجهاز ده',
    network: 'تحويل الصوت لكلام محتاج نت. اتأكد من النت أو استخدم مايك الكيبورد 🎤'
};

/**
 * يبدأ الاستماع. onText(finalText, interimText) بيتنده كل ما الكلام يتحدّث (نص الجلسة كلها من أولها).
 * بيرجع { stop } أو null لو مش مدعوم.
 */
function listen({ onText, onState, onError, maxMs = 5 * 60000 }) {
    if (!SpeechRec) return null;
    stopAllMics();
    let finals = '';          // الكلام اللي اتأكد من كل الجلسات اللي فاتت
    let sessionFinal = '';    // اللي اتأكد في الجلسة الحالية
    let rec = null;
    let stopped = false;
    let restarts = 0;
    let lastSpeech = Date.now();
    const t0 = Date.now();
    const join = (a, b) => (a && b ? `${a} ${b}` : a || b).replace(/\s+/g, ' ').trim();

    const start = () => {
        rec = new SpeechRec();
        rec.lang = 'ar-EG';
        rec.interimResults = true;
        // أندرويد بيكرر الكلام في الوضع المستمر: بنعمل جلسات قصيرة ونكمّل لوحدنا
        rec.continuous = !IS_ANDROID;
        try { rec.maxAlternatives = 1; } catch (e) { /* تجاهل */ }
        sessionFinal = '';
        rec.onresult = (ev) => {
            let fin = '', interim = '';
            for (let i = 0; i < ev.results.length; i++) {
                const r = ev.results[i];
                const t = (r[0] && r[0].transcript) || '';
                if (r.isFinal) fin = join(fin, t); else interim = join(interim, t);
            }
            sessionFinal = fin;
            lastSpeech = Date.now();
            restarts = 0;
            onText(join(finals, sessionFinal), interim);
        };
        rec.onerror = (ev) => {
            const code = ev && ev.error;
            if (code === 'no-speech' || code === 'aborted') return;   // سكوت: الجلسة بتتقفل وبنكمّل
            if (MIC_ERRORS[code]) { stopped = true; onError && onError(MIC_ERRORS[code], code); }
        };
        rec.onend = () => {
            finals = join(finals, sessionFinal);
            sessionFinal = '';
            onText(finals, '');
            // لسه بيسجّل؟ نكمّل (الجلسة بتتقفل لوحدها بعد سكوت قصير، خصوصًا على الموبايل)
            const silentTooLong = Date.now() - lastSpeech > 45000;
            if (!stopped && Date.now() - t0 < maxMs && !silentTooLong && restarts < 25) {
                restarts++;
                setTimeout(() => { if (!stopped) { try { start(); } catch (e) { finish(); } } }, 120);
                return;
            }
            finish();
        };
        rec.start();
    };
    const finish = () => {
        stopped = true;
        if (active === handle) active = null;
        onState && onState(false);
    };
    const handle = {
        stop() {
            stopped = true;
            try { rec && rec.stop(); } catch (e) { finish(); }
            // بعض المتصفحات مابتبعتش onend لو الجلسة كانت بتعيد التشغيل
            setTimeout(() => { if (active === handle) finish(); }, 1500);
        }
    };
    try { start(); } catch (e) { onError && onError(MIC_ERRORS['service-not-allowed'], 'start'); return null; }
    active = handle;
    onState && onState(true);
    return handle;
}

/* ============================================================================
 * توزيع الكلام على الخانات (من غير إنترنت ومن غير ذكاء اصطناعي: قواعد بسيطة ومتوقعة)
 * ========================================================================== */
// حروف بأكتر من شكل: الكلام المتحوّل ممكن ييجي بأي شكل منهم
const V = (word) => word
    .replace(/[اأإآ]/g, '[اأإآ]')
    .replace(/[ةه](?=$|\s|\))/g, '[ةه]')
    .replace(/[يى](?=$|\s|\))/g, '[يى]');
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const RATING_WORDS = [
    ['excellent', ['ممتاز', 'ممتازه', 'ممتازة', 'رائع', 'رائعه', 'هايل', 'هايله', 'تمام جدا', 'فوق الممتاز', 'عالي جدا', 'excellent']],
    ['very_good', ['جيد جدا', 'جيد جدًا', 'جيدة جدا', 'جيده جدا', 'كويس جدا', 'كويسه جدا', 'كويس اوي', 'كويس قوي', 'حلو جدا', 'حلو اوي', 'very good']],
    ['good', ['جيد', 'جيده', 'جيدة', 'كويس', 'كويسه', 'كويسة', 'حلو', 'حلوه', 'تمام', 'good']],
    ['fair', ['مقبول', 'مقبوله', 'مقبولة', 'متوسط', 'متوسطه', 'نص نص', 'على قده', 'علي قده', 'محتاج شغل', 'fair']],
    ['poor', ['ضعيف', 'ضعيفه', 'ضعيفة', 'وحش', 'مش كويس', 'سيء', 'سئ', 'محتاج يتحسن', 'poor']]
];
// كلمات بنتجاهلها بين اسم التقييم والدرجة: «الحفظ كان ممتاز»، «مستواه في التلاوة جيد جدًا»
const FILLER = '(?:\\s+(?:كان|كانت|بقى|بقي|بقت|النهارده|انهارده|النهاردة|بتاعه|بتاعها|عنده|عندها|عموما|عمومًا|فيه|فيها|هو|هي|يعتبر|تقريبا|تقريبًا|جه|جات|طلع|طلعت|مستواه|مستواها|في|فى|بشكل|درجة|درجه|تقييم|تقييمه|تقييمها|:|=|-|—))*';

function labelWords(label) {
    // «القراءة والكتابة» ← القراءة / الكتابة / القراءة والكتابة ، «حل المسائل» ← حل المسائل / المسائل
    const parts = String(label || '').split(/\s+و|\s+/).map((x) => x.replace(/^و/, '').trim()).filter((x) => x.length > 2);
    const out = new Set([String(label || '').trim()]);
    parts.forEach((p) => { out.add(p); if (/^ال/.test(p)) { out.add(p.slice(2)); } });
    return [...out].filter(Boolean);
}
const EXTRA_LABELS = {
    memorization: ['الحفظ', 'حفظه', 'حفظها', 'الفهم', 'فهمه', 'فهمها', 'الاستيعاب', 'استيعابه', 'استيعابها'],
    recitation: ['التلاوة', 'تلاوته', 'تلاوتها', 'التجويد', 'تجويده', 'تجويدها', 'المشاركة', 'مشاركته', 'مشاركتها', 'التطبيق', 'النطق', 'المحادثة', 'القراءة', 'قراءته', 'قراءتها', 'حل المسائل', 'الحل'],
    revision: ['المراجعة', 'مراجعته', 'مراجعتها', 'المراجعه']
};

function buildRatingRegex(fieldLabels) {
    const map = [];
    ['memorization', 'recitation', 'revision'].forEach((k) => {
        const own = labelWords(fieldLabels[k]);
        // أسماء المادة نفسها أولًا، والأسماء العامة بعدها (من غير ما تتعارض مع خانة تانية)
        const root = (w) => w.replace(/^ال/, '').replace(/(?:تها|ته|ها|ه|ة)$/, '');
        const taken = new Set();
        ['memorization', 'recitation', 'revision'].forEach((o) => { if (o !== k) labelWords(fieldLabels[o]).forEach((w) => taken.add(root(w))); });
        const extra = EXTRA_LABELS[k].filter((w) => !taken.has(root(w)));
        [...own, ...extra].forEach((w) => map.push([k, w]));
    });
    return map;
}
function ratingAlternation() {
    const all = [];
    RATING_WORDS.forEach(([v, words]) => words.forEach((w) => all.push([v, w])));
    // الأطول الأول («جيد جدا» قبل «جيد»)
    all.sort((a, b) => b[1].length - a[1].length);
    return all;
}
const RATING_ALL = ratingAlternation();
function ratingValueOf(text) {
    const t = ` ${text} `;
    for (const [v, w] of RATING_ALL) {
        if (new RegExp(`(?:^|\\s)${V(w)}(?=\\s|$|[.,،!؟?])`, 'i').test(t)) return v;
    }
    return null;
}

const SECTION_DEFS = [
    // [الخانة, نمط العلامة] — العلامة لازم تبقى أول الكلام أو بعد فاصل/«و»/«ثم»/«بعدين»
    ['noHw', '(?:مفيش|مافيش|ما فيش|لا يوجد|بدون|من غير|مش هيبقى في|مش هيكون في|مفيهوش)\\s+واجب(?:ات)?(?:\\s+(?:المرة دي|المره دي|النهارده|انهارده))?'],
    ['homework', '(?:و\\s*)?(?:ال)?واجب(?:ات)?(?:ه|ها|اته|اتها)?(?:\\s+(?:الجديد|بتاعه|بتاعها|للحصة الجاية|للحصه الجايه|المرة دي|المره دي))?(?:\\s+(?:هو|هي|هيكون|هيبقى|يكون|إنه|انه|ان|إن))?'],
    ['homework', '(?:و\\s*)?(?:المطلوب منه|المطلوب منها|مطلوب منه|مطلوب منها|عليه يراجع|عليه يحفظ|عليه يحل)'],
    ['next', '(?:و\\s*)?(?:في\\s+|فى\\s+)?(?:ال)?(?:حصة|حصه|مرة|مره)\\s+(?:ال)?(?:جاية|جايه|قادمة|قادمه|الجاية|الجايه|اللي جاية|اللي جايه|اللي بعدها)(?:\\s+(?:هنبدأ|هنبدا|هنكمل|هنكمّل|هناخد|هنشرح|هنحفظ|هنراجع|نبدأ|نبدا|نكمل|ان شاء الله|إن شاء الله))*'],
    ['next', '(?:و\\s*)?(?:ال)?مخطط(?:ه)?(?:\\s+(?:للحصة الجاية|للحصه الجايه|الجاي|الجاية))?'],
    ['performance', '(?:و\\s*)?(?:ملاحظات|ملاحظه|ملاحظة)\\s+(?:عن|على|علي)\\s+(?:ال)?(?:أداء|اداء|اداءه|أداءه|أداؤه|مستوى|مستواه|مستواها)'],
    ['performance', '(?:و\\s*)?(?:نقاط القوة|نقاط القوه|نقاط الضعف|نقطة ضعفه|نقطه ضعفه|محتاج يركز في|محتاجة تركز في|محتاجه تركز في|لازم يركز في|لازم تركز في|محتاج يركز على|محتاج يركز علي)', true],
    ['notes', '(?:و\\s*)?(?:ملاحظة|ملاحظه|ملاحظات|ملحوظة|ملحوظه)(?:\\s+(?:عامة|عامه|مهمة|مهمه))?'],
    ['content', '(?:النهارده|انهارده|النهاردة|في الحصة|في الحصه|الحصة دي|الحصه دي)\\s+(?:خدنا|اخدنا|أخدنا|شرحنا|حفظنا|راجعنا|عملنا|درسنا|ذاكرنا|قرينا|قرأنا)', true],
    ['hwDone', '(?:عمل|عملت|حل|حلت|خلص|خلصت|سمّع|سمع|سمعت)\\s+(?:ال)?واجب(?:\\s+(?:اللي فات|القديم|السابق|كله|كامل))?'],
    ['hwPartial', '(?:عمل|عملت|حل|حلت)\\s+(?:نص|جزء من|شوية من|بعض)\\s+(?:ال)?واجب(?:\\s+(?:اللي فات|القديم|السابق))?'],
    ['hwNot', '(?:ما\\s*عملش|معملش|ماعملتش|معملتش|ما\\s*حلش|محلش|ماحلتش|محلتش|ما\\s*خلصش|مخلصش|ما\\s*سمعش|مسمعش)\\s+(?:ال)?واجب(?:\\s+(?:اللي فات|القديم|السابق))?|(?:ال)?واجب\\s+(?:اللي فات|القديم|السابق)\\s+(?:ما\\s*اتعملش|متعملش|مش معمول)']
];
const CONNECTOR = /^(?:[\s.,،:؛;!؟?\-—–]+|(?:و|ثم|وبعدين|بعدين|كمان|وكمان|وكذلك|كذلك|وأيضا|وايضا|أيضا|ايضا|يعني|طيب|هو|هي|إنه|انه|ان|إن|هيكون|هيبقى|يكون|كان|كانت)(?=\s|$))/;
function clean(s) {
    let t = String(s || '').replace(/\s+/g, ' ').trim();
    for (let i = 0; i < 12; i++) { const n = t.replace(CONNECTOR, ''); if (n === t) break; t = n; }
    // «و» لوحدها في الآخر (بقية «والحفظ ممتاز» بعد ما التقييم اتشال)
    return t.replace(/(?:\s+(?:و|ثم|بعدين|كمان))+\s*$/, '').replace(/[\s.,،:؛;\-—–]+$/g, '').trim();
}

// مكان العلامة لازم يكون بداية جملة: أول الكلام، أو بعد فاصل، أو بعد «و/ثم/بعدين» (من غير lookbehind عشان الآيفون القديم)
// (من غير lookbehind عشان الآيفون القديم)
function atBoundary(text, idx) {
    if (idx <= 0) return true;
    return /[\s.,،:؛;!؟?\n]/.test(text[idx - 1]);
}
// «راجعنا/صححنا الواجب» = كلام عن الواجب القديم مش واجب جديد
const OLD_HW_VERBS = /(?:^|\s)(?:راجعنا|صححنا|صحّحنا|حلينا|حلّينا|شفنا|سمعنا|سمّعنا|تابعنا|كملنا|كمّلنا|بصينا على|بصّينا على)\s*$/;

/**
 * يحوّل كلام المدرس لخانات الحصة
 * @returns {{content,homework,next,performance,notes,noHw,homework_status,ratings:{memorization?,recitation?,revision?}}}
 */
export function parseLessonSpeech(raw, fieldLabels) {
    const out = { content: '', homework: '', next: '', performance: '', notes: '', noHw: false, homework_status: null, ratings: {} };
    let text = String(raw || '').replace(/[\u064B-\u0652]/g, '').replace(/\r/g, '').replace(/[ \t]+/g, ' ').trim();
    if (!text) return out;
    const blank = (s, a, b) => s.slice(0, a) + ' '.repeat(b - a) + s.slice(b);
    const fl = fieldLabels || { memorization: 'الحفظ', recitation: 'التلاوة', revision: 'المراجعة' };

    // 1) التقييم: «الحفظ ممتاز»، «التلاوة كانت جيد جدًا»، «كله ممتاز»
    const rateAlt = RATING_ALL.map(([, w]) => V(w)).join('|');
    for (const [field, word] of buildRatingRegex(fl)) {
        if (out.ratings[field]) continue;
        const re = new RegExp(`(?:^|[\\s.,،:؛;!؟?])((?:و\\s*)?${V(word)}${FILLER}\\s*(${rateAlt}))(?=$|[\\s.,،:؛;!؟?])`, 'i');
        const m = re.exec(text);
        if (m) {
            const v = ratingValueOf(m[2]);
            if (v) {
                out.ratings[field] = v;
                const start = m.index + m[0].indexOf(m[1]);
                text = blank(text, start, start + m[1].length);
            }
        }
    }
    const allRe = new RegExp(`(?:^|[\\s.,،])((?:و\\s*)?(?:كله|كلهم|الكل|التقييم|تقييمه|تقييمها|التقييمات|مستواه|مستواها)(?:\\s+(?:كان|كانت|بقى|عموما|النهارده))?\\s+(${rateAlt}))(?=$|[\\s.,،!؟?])`, 'i');
    const mAll = allRe.exec(text);
    if (mAll) {
        const v = ratingValueOf(mAll[2]);
        if (v) {
            ['memorization', 'recitation', 'revision'].forEach((k) => { if (!out.ratings[k]) out.ratings[k] = v; });
            const start = mAll.index + mAll[0].indexOf(mAll[1]);
            text = blank(text, start, start + mAll[1].length);
        }
    }

    // 2) متابعة الواجب اللي فات (قبل الواجب الجديد عشان «عمل الواجب» مايتحسبش واجب جديد)
    const hwOrder = ['hwPartial', 'hwNot', 'hwDone'];
    for (const [key, pat] of SECTION_DEFS.filter(([k]) => hwOrder.includes(k)).sort((a, b) => hwOrder.indexOf(a[0]) - hwOrder.indexOf(b[0]))) {
        const re = new RegExp(pat, 'i');
        const m = re.exec(text);
        if (m && !out.homework_status) {
            out.homework_status = key === 'hwDone' ? 'done' : key === 'hwPartial' ? 'partial' : 'not_done';
            text = blank(text, m.index, m.index + m[0].length);
        }
    }

    // 3) الأقسام: كل علامة بتبدأ خانة لحد العلامة اللي بعدها
    const marks = [];
    SECTION_DEFS.filter(([k]) => !hwOrder.includes(k)).forEach(([key, pat, keep]) => {
        const re = new RegExp(pat, 'gi');
        let m;
        while ((m = re.exec(text))) {
            if (!m[0].trim()) { re.lastIndex++; continue; }
            const lead = m[0].length - m[0].replace(/^\s+/, '').length;
            const idx = m.index + lead;
            if (!atBoundary(text, idx)) continue;
            // «الواجب اللي فات/القديم» مش واجب جديد
            if (key === 'homework' && /^\s*(?:اللي فات|القديم|السابق|بتاع المرة اللي فاتت)/.test(text.slice(m.index + m[0].length))) continue;
            if (key === 'homework' && OLD_HW_VERBS.test(text.slice(Math.max(0, idx - 20), idx))) continue;
            marks.push({ key, start: idx, end: m.index + m[0].length, keep: !!keep });
        }
    });
    // نشيل العلامات المتداخلة (الأطول/الأسبق يكسب)
    marks.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));
    const kept = [];
    marks.forEach((mk) => { if (!kept.length || mk.start >= kept[kept.length - 1].end) kept.push(mk); });

    const add = (k, v) => { const c = clean(String(v || '').replace(/^\s*و\s*(?=نقاط|محتاج|لازم|النهارده|انهارده|في الحصة|في الحصه)/, '')); if (!c) return; out[k] = out[k] ? `${out[k]}\n${c}` : c; };
    if (!kept.length) { add('content', text); return finalize(out); }
    add('content', text.slice(0, kept[0].start));
    kept.forEach((mk, i) => {
        const seg = text.slice(mk.keep ? mk.start : mk.end, i + 1 < kept.length ? kept[i + 1].start : text.length);
        if (mk.keep) { /* «ومحتاج يركز…» ← «محتاج يركز…» */ }
        if (mk.key === 'noHw') { out.noHw = true; add('content', seg); return; }
        if (mk.key === 'content') { add('content', seg); return; }
        add(mk.key, seg);
    });
    return finalize(out);
}
function finalize(out) {
    if (out.noHw && !out.homework) out.homework = '';
    if (out.homework) out.noHw = false;
    return out;
}

/* ============================================================================
 * الواجهة
 * ========================================================================== */
const CSS = `
.lv-btn{display:flex;align-items:center;justify-content:center;gap:.5rem;width:100%;min-height:52px;border:1.5px dashed var(--primary,#4B3A5A);background:linear-gradient(135deg,#F7F3FA,#FFF);color:var(--primary,#4B3A5A);border-radius:16px;font:inherit;font-weight:700;font-size:1rem;cursor:pointer;margin:0 0 .9rem;padding:.6rem 1rem;line-height:1.3;text-align:center}
.lv-btn:hover{background:#F1EAF7}.lv-btn small{display:block;font-weight:500;font-size:.78rem;color:var(--text-secondary,#6b6475)}
.lv-btn .lv-ic{font-size:1.35rem;flex:none}
.lv-wrap{position:relative;display:block}
.lv-wrap>textarea{padding-inline-end:46px!important}
.lv-mic{position:absolute;top:6px;inset-inline-end:6px;width:36px;height:36px;border-radius:50%;border:1px solid var(--border,#E7E1E8);background:var(--card-bg,#fff);color:var(--primary,#4B3A5A);display:flex;align-items:center;justify-content:center;cursor:pointer;font-size:1rem;z-index:2;padding:0;touch-action:manipulation}
.lv-mic:hover{border-color:var(--primary,#4B3A5A)}
.lv-mic.rec,.lv-big.rec{background:#B85C5C;color:#fff;border-color:#B85C5C;animation:lvPulse 1.2s infinite}
@keyframes lvPulse{50%{box-shadow:0 0 0 7px rgba(184,92,92,.2)}}
@media (prefers-reduced-motion:reduce){.lv-mic.rec,.lv-big.rec{animation:none}}
#lv-sheet{position:fixed;inset:0;z-index:10040;background:rgba(41,37,45,.45);display:flex;align-items:flex-end;justify-content:center}
@media (min-width:760px){#lv-sheet{align-items:center}#lv-sheet .lv-card{border-radius:22px!important}}
#lv-sheet .lv-card{background:var(--card-bg,#fff);width:100%;max-width:600px;max-height:92vh;max-height:92dvh;overflow:auto;border-radius:22px 22px 0 0;padding:18px 16px calc(16px + env(safe-area-inset-bottom,0px));direction:rtl;box-shadow:0 -10px 40px rgba(0,0,0,.2);overscroll-behavior:contain}
.lv-head{display:flex;align-items:center;justify-content:space-between;gap:.5rem;margin-bottom:.3rem}
.lv-head h3{margin:0;font-size:1.1rem;color:var(--primary,#4B3A5A)}
.lv-x{width:36px;height:36px;border-radius:10px;border:0;background:var(--bg-secondary,#F5F3F0);cursor:pointer;font-size:1.1rem;flex:none}
.lv-hint{margin:.2rem 0 .7rem;color:var(--text-secondary,#6b6475);font-size:.86rem;line-height:1.75}
.lv-center{display:flex;flex-direction:column;align-items:center;gap:.4rem;margin:.4rem 0 .7rem}
.lv-big{width:84px;height:84px;border-radius:50%;border:0;background:var(--primary,#4B3A5A);color:#fff;font-size:2rem;cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:0 6px 18px rgba(75,58,90,.28);touch-action:manipulation}
.lv-status{font-size:.86rem;color:var(--text-secondary,#6b6475);min-height:1.3em;text-align:center}
.lv-status.on{color:#B85C5C;font-weight:700}
.lv-text{display:block;width:100%;box-sizing:border-box;min-height:130px;max-height:40vh;resize:vertical;border:1px solid var(--border,#E7E1E8);border-radius:14px;padding:.7rem .8rem;font:inherit;font-size:1rem;line-height:1.7;background:var(--bg-secondary,#FAF9F6)}
.lv-interim{color:#9A8FA3}
.lv-acts{display:grid;grid-template-columns:1fr 1fr;gap:.5rem;margin-top:.8rem}
.lv-acts button{min-height:46px;border-radius:14px;font:inherit;font-weight:700;cursor:pointer;border:1px solid var(--border,#E7E1E8);background:var(--card-bg,#fff);color:var(--text-primary,#29252D)}
.lv-acts .lv-primary{background:var(--primary,#4B3A5A);color:#fff;border-color:var(--primary,#4B3A5A)}
.lv-acts button:disabled{opacity:.5;cursor:default}
.lv-prev{list-style:none;margin:.6rem 0 0;padding:0;display:grid;gap:.45rem}
.lv-prev li{background:var(--bg-secondary,#FAF9F6);border-radius:12px;padding:.55rem .7rem;font-size:.9rem;line-height:1.65;white-space:pre-wrap;word-break:break-word}
.lv-prev b{display:block;font-size:.78rem;color:var(--primary,#4B3A5A);margin-bottom:.1rem}
.lv-prev .lv-empty{color:var(--text-secondary,#6b6475);font-style:normal}
.lv-kbd{background:#FFF8EC;border:1px solid #EBD3AE;border-radius:12px;padding:.55rem .7rem;font-size:.84rem;line-height:1.7;margin:.2rem 0 .6rem}
`;
function injectCss() {
    if (document.getElementById('lv-css')) return;
    const st = document.createElement('style');
    st.id = 'lv-css';
    st.textContent = CSS;
    document.head.appendChild(st);
}

function appendText(el, text) {
    const t = String(text || '').trim();
    if (!t || !el) return;
    const cur = el.value.replace(/\s+$/, '');
    el.value = cur ? `${cur}\n${t}` : t;
    el.dispatchEvent(new Event('input', { bubbles: true }));
}

/** مايك صغير جوه خانة نص */
function addFieldMic(textarea, { toast }) {
    if (!textarea || textarea.dataset.lvMic) return;
    textarea.dataset.lvMic = '1';
    const wrap = document.createElement('span');
    wrap.className = 'lv-wrap';
    textarea.parentNode.insertBefore(wrap, textarea);
    wrap.appendChild(textarea);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'lv-mic';
    b.title = 'اتكلم والكلام يتكتب هنا';
    b.setAttribute('aria-label', 'اتكلم والكلام يتكتب في الخانة دي');
    b.textContent = '🎙️';
    wrap.appendChild(b);
    let h = null;
    b.addEventListener('click', () => {
        if (h) { h.stop(); return; }
        if (textarea.readOnly) { toast.err('الخانة دي مقفولة (اتعلّم «مفيش واجب»)'); return; }
        const base = textarea.value.replace(/\s+$/, '');
        h = listen({
            onText: (fin, interim) => {
                const said = [fin, interim].filter(Boolean).join(' ');
                textarea.value = base ? (said ? `${base}\n${said}` : base) : said;
                textarea.dispatchEvent(new Event('input', { bubbles: true }));
            },
            onState: (on) => { b.classList.toggle('rec', on); b.textContent = on ? '⏹' : '🎙️'; b.setAttribute('aria-pressed', on ? 'true' : 'false'); if (!on) h = null; },
            onError: (msg) => toast.err(msg)
        });
        if (!h) toast.err(MIC_ERRORS['service-not-allowed']);
    });
}

/**
 * يركّب التقرير بالصوت في صفحة الحصة
 * @param {object} o
 * @param {HTMLElement} o.anchor           العنصر اللي الزرار الكبير يتحط قبله
 * @param {Record<string,HTMLTextAreaElement>} o.fields  {content, homework, next, performance, notes}
 * @param {() => object} o.labels          أسماء التقييم للمادة
 * @param {(field:string, value:string)=>void} o.setRating
 * @param {(value:string)=>void} o.setHomeworkStatus
 * @param {(on:boolean)=>void} o.setNoHomework
 * @param {() => void} o.openMore
 * @param {() => string} o.example         مثال كلام حسب المادة
 * @param {{ok:Function, err:Function}} o.toast
 */
export function mountLessonVoice(o) {
    injectCss();
    const toast = o.toast || { ok() {}, err() {} };
    if (SpeechRec) Object.values(o.fields).forEach((ta) => addFieldMic(ta, { toast }));
    if (o.anchor && !document.getElementById('lv-open')) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.id = 'lv-open';
        btn.className = 'lv-btn';
        btn.innerHTML = '<span class="lv-ic" aria-hidden="true">🎙️</span><span>قول تقرير الحصة بصوتك<small>اتكلم مرة واحدة والكلام يتوزّع على الخانات لوحده</small></span>';
        o.anchor.parentNode.insertBefore(btn, o.anchor);
        btn.addEventListener('click', () => openSheet(o, toast));
    }
    // المدرس ساب الصفحة (راح Zoom/واتساب): نقفل المايك عشان مايفضلش شغال في الخلفية
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') stopAllMics(); });
    window.addEventListener('pagehide', stopAllMics);
}

const FIELD_NAMES = { content: 'اللي اتعمل في الحصة', homework: 'الواجب الجديد', next: 'الحصة الجاية', performance: 'ملاحظات عن الأداء', notes: 'ملاحظات عامة' };
const RATE_AR = { excellent: 'ممتاز', very_good: 'جيد جدًا', good: 'جيد', fair: 'مقبول', poor: 'ضعيف' };
const HWS_AR = { done: 'تم', partial: 'جزئيًا', not_done: 'لم يتم' };

function openSheet(o, toast) {
    document.getElementById('lv-sheet')?.remove();
    stopAllMics();
    const supported = !!SpeechRec;
    const wrap = document.createElement('div');
    wrap.id = 'lv-sheet';
    wrap.innerHTML = `<div class="lv-card" role="dialog" aria-modal="true" aria-labelledby="lv-h">
        <div class="lv-head"><h3 id="lv-h">🎙️ قول تقرير الحصة</h3><button type="button" class="lv-x" data-lv="close" aria-label="إغلاق">✕</button></div>
        <p class="lv-hint">اتكلم عادي عن الحصة: اللي اتعمل، والتقييم، والواجب، والحصة الجاية.<br>${escH(o.example ? o.example() : '')}</p>
        ${supported ? `<div class="lv-center"><button type="button" class="lv-big" data-lv="mic" aria-label="ابدأ التسجيل">🎙️</button><div class="lv-status" aria-live="polite">دوس واتكلم</div></div>`
        : `<div class="lv-kbd">المتصفح ده مابيحوّلش الصوت لكلام. دوس في الخانة تحت، وبعدين دوس <b>🎤 المايك اللي في الكيبورد</b> واتكلم${IS_IOS ? ' (لو مش ظاهر: الإعدادات ← عام ← لوحة المفاتيح ← شغّل «الإملاء»)' : ''}.</div>`}
        <textarea class="lv-text" data-lv="text" placeholder="كلامك هيظهر هنا… وتقدر تعدّل فيه أو تكتب" aria-label="كلام التقرير"></textarea>
        <div class="lv-acts"><button type="button" class="lv-primary" data-lv="parse" disabled>وزّعه على الخانات</button><button type="button" data-lv="close">إلغاء</button></div>
        <div data-lv="preview"></div></div>`;
    document.body.appendChild(wrap);
    const q = (k) => wrap.querySelector(`[data-lv="${k}"]`);
    const ta = q('text');
    const parseBtn = q('parse');
    const status = q('status') || wrap.querySelector('.lv-status');
    const mic = q('mic');
    let h = null;
    let parsed = null;
    const sync = () => { parseBtn.disabled = !ta.value.trim(); if (parsed) { parsed = null; q('preview').innerHTML = ''; parseBtn.textContent = 'وزّعه على الخانات'; } };
    ta.addEventListener('input', sync);
    const close = () => { if (h) h.stop(); wrap.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });
    wrap.querySelectorAll('[data-lv="close"]').forEach((b) => b.addEventListener('click', close));

    if (mic) {
        mic.addEventListener('click', () => {
            if (h) { h.stop(); return; }
            const base = ta.value.replace(/\s+$/, '');
            h = listen({
                onText: (fin, interim) => {
                    const said = [fin, interim].filter(Boolean).join(' ');
                    ta.value = base ? (said ? `${base} ${said}` : base) : said;
                    sync();
                    ta.scrollTop = ta.scrollHeight;
                },
                onState: (on) => {
                    mic.classList.toggle('rec', on);
                    mic.textContent = on ? '⏹' : '🎙️';
                    mic.setAttribute('aria-label', on ? 'وقّف التسجيل' : 'ابدأ التسجيل');
                    if (status && !(status.dataset.err && !on)) { status.textContent = on ? 'بيسمعك… اتكلم براحتك ودوس ⏹ لما تخلص' : (ta.value.trim() ? 'خلصت؟ دوس «وزّعه على الخانات»' : 'دوس واتكلم'); }
                    if (status) { status.classList.toggle('on', on); if (on) delete status.dataset.err; }
                    if (!on) h = null;
                },
                onError: (msg, code) => {
                    if (status) { status.textContent = msg; status.dataset.err = '1'; }
                    toast.err(msg);
                    if (code === 'not-allowed' || code === 'service-not-allowed') ta.focus();
                }
            });
            if (!h) { toast.err(MIC_ERRORS['service-not-allowed']); ta.focus(); }
        });
    } else {
        setTimeout(() => { try { ta.focus(); } catch (e) { /* تجاهل */ } }, 200);
    }

    parseBtn.addEventListener('click', () => {
        if (h) h.stop();
        if (parsed) { apply(o, parsed, toast); close(); return; }
        const text = ta.value.trim();
        if (!text) return;
        const labels = o.labels();
        parsed = parseLessonSpeech(text, labels);
        const items = [];
        ['content', 'homework', 'next', 'performance', 'notes'].forEach((k) => { if (parsed[k]) items.push(`<li><b>${FIELD_NAMES[k]}</b>${escH(parsed[k])}</li>`); });
        if (parsed.noHw) items.push(`<li><b>${FIELD_NAMES.homework}</b>مفيش واجب المرة دي</li>`);
        const rates = ['memorization', 'recitation', 'revision'].filter((k) => parsed.ratings[k]).map((k) => `${escH(labels[k])}: ${RATE_AR[parsed.ratings[k]]}`);
        if (rates.length) items.push(`<li><b>التقييم</b>${rates.join(' · ')}</li>`);
        if (parsed.homework_status) items.push(`<li><b>الواجب اللي فات</b>${HWS_AR[parsed.homework_status]}</li>`);
        if (!items.length) { toast.err('مش قادرين نفهم الكلام ده. جرّب تاني'); parsed = null; return; }
        q('preview').innerHTML = `<p class="lv-hint" style="margin-top:.8rem">ده اللي فهمناه — راجعه، ولو في حاجة غلط عدّل الكلام فوق:</p><ul class="lv-prev">${items.join('')}</ul>`;
        parseBtn.textContent = '✅ حطه في الخانات';
        q('preview').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
}

function apply(o, p, toast) {
    const f = o.fields;
    if (p.content) appendText(f.content, p.content);
    if (p.noHw && !p.homework) { try { o.setNoHomework(true); } catch (e) { /* تجاهل */ } }
    else if (p.homework) {
        try { o.setNoHomework(false); } catch (e) { /* تجاهل */ }
        appendText(f.homework, p.homework);
    }
    if (p.next) appendText(f.next, p.next);
    if (p.performance || p.notes) {
        try { o.openMore(); } catch (e) { /* تجاهل */ }
        if (p.performance) appendText(f.performance, p.performance);
        if (p.notes) appendText(f.notes, p.notes);
    }
    Object.entries(p.ratings || {}).forEach(([k, v]) => { try { o.setRating(k, v); } catch (e) { /* تجاهل */ } });
    if (p.homework_status) { try { o.setHomeworkStatus(p.homework_status); } catch (e) { /* تجاهل */ } }
    toast.ok('✓ الكلام اتوزّع على الخانات — راجعه قبل الحفظ');
    try { (window.dataLayer = window.dataLayer || []).push({ event: 'lesson_voice_report', ratings: Object.keys(p.ratings || {}).length }); } catch (e) { /* تجاهل */ }
}

export const __test = { parseLessonSpeech, AR_DIGITS };
