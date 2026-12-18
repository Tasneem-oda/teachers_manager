/**
 * book-game.js — v104: «اعمل لعبة من الكتاب» بضغطة واحدة
 *
 * المدرس بيضغط على الزرار (من «مكتبتي» أو من جوه الكتاب أو من صفحة الألعاب) ← المساعد بيقرا الكتاب
 * (نفس «اسأل الكتاب»: طلب واحد من الحد اليومي) ويكتب أسئلة وجمل ومصطلحات بشكل ثابت،
 * وإحنا بنحوّلها لكذا لعبة (اختيار من متعدد · صح ولا غلط · وصّل · بطاقات الذاكرة · بطاقات التسميع)
 * يقدر يبدّل بينهم من غير ما يستهلك طلب تاني.
 *
 * - parseBookGame(): تحويل رد المساعد لمحتوى ألعاب (دالة صافية، بتتحمّل أي شكل غلط من المساعد)
 * - openBookGame(): النافذة نفسها (تجهيز ← معاينة ← العب / احفظ / لينك للطالب)
 */
import { openGame, templateOf, gi } from './games/engine.js?v=117';
import { ErrorHandler } from './utils.js?v=117';

const DEFAULT_TOAST = { ok: (m) => ErrorHandler.showSuccess(m), err: (e) => ErrorHandler.showError(typeof e === 'string' ? e : ErrorHandler.getErrorMessage(e)) };

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ------------------------------------------------------------------ الألعاب اللي بتطلع من نفس الرد
export const BOOK_GAME_KINDS = [
    { id: 'quiz', min: 2 },
    { id: 'truefalse', min: 2 },
    { id: 'match', min: 3 },
    { id: 'memory', min: 3 },
    { id: 'flash', min: 2 }
];
const MAX = { questions: 15, items: 12, pairs: 10, memory: 8, cards: 20 };

// ------------------------------------------------------------------ الطلب
const TOPIC_MAX = 120;
/**
 * نص الطلب للمساعد (أقل من 1000 حرف: حد «اسأل الكتاب»)
 * العلامات (س/ص/خ/م) ثابتة حتى لو الكتاب إنجليزي أو فرنساوي، والمحتوى نفسه بلغة الكتاب
 */
export function buildBookGamePrompt({ title = '', topic = '', page = 0 } = {}) {
    const t = String(topic || '').trim().slice(0, TOPIC_MAX);
    const scope = t ? ` (الجزء: ${t})` : page > 0 ? ` (من الصفحة الحالية رقم ${page} وما حولها)` : '';
    const book = String(title || '').trim().slice(0, 80);
    return [
        `اعمل محتوى لعبة تعليمية للطلاب من كتاب "${book}"${scope}.`,
        'اكتب المحتوى بنفس لغة نص الكتاب، لكن خلّي العلامة اللي في أول كل سطر زي ما هي بالعربي.',
        'التزم بالشكل ده بالظبط، كل عنصر في سطر لوحده، من غير مقدمة ولا عناوين ولا ترقيم ولا أرقام مصادر:',
        'س: السؤال | الإجابة الصح | اختيار غلط | اختيار غلط | اختيار غلط',
        'ص: جملة صحيحة من الكتاب',
        'خ: جملة غلط (معلومة من الكتاب بعد ما تغيّرها)',
        'م: مصطلح قصير = معناه في كلمات قليلة',
        'المطلوب: 8 أسطر "س"، و6 أسطر "ص" و"خ" (نصهم صح ونصهم غلط)، و6 أسطر "م".',
        'الاختيارات والمعاني قصيرة وواضحة، ومن محتوى الكتاب بس.'
    ].join('\n');
}

// ------------------------------------------------------------------ قراءة الرد
const clean = (s) => String(s || '')
    .replace(/\[(?:مصدر|source)?\s*\d+(?:\s*[،,]\s*\d+)*\]/gi, '')   // [مصدر 2] / [2] / [1، 3]
    .replace(/\*\*|__|`/g, '')
    .replace(/\s+/g, ' ')
    .trim();
const tidy = (s, n) => clean(s).replace(/^["'«“]+|["'»”]+$/g, '').replace(/[.،,;؛]+$/, '').trim().slice(0, n);

// العلامة في أول السطر (عربي، أو إنجليزي/فرنساوي لو المساعد ترجمها)
const MARK = /^(?:[-*•▪◦]\s*)?(?:\(?\d{1,2}[).\-]\s*)?(س|ص|خ|م|Q|T|F|M|V|D)\s*[:：\-–—)]\s*(.+)$/i;
const KIND_OF = { 'س': 'q', q: 'q', 'ص': 't', t: 't', v: 't', 'خ': 'f', f: 'f', 'م': 'm', m: 'm', d: 'm' };
const isLatin = (s) => (String(s).match(/[A-Za-zÀ-ÿ]/g) || []).length > (String(s).match(/[\u0600-\u06FF]/g) || []).length;

/**
 * @param {string} answer رد المساعد
 * @returns {{questions:Array, items:Array, pairs:Array, lang:string, kinds:string[]}}
 */
export function parseBookGame(answer) {
    const out = { questions: [], items: [], pairs: [], lang: '', kinds: [] };
    const seen = new Set();
    const once = (k) => { const key = k.toLowerCase(); if (seen.has(key)) return false; seen.add(key); return true; };
    String(answer || '').split(/\r?\n/).forEach((raw) => {
        const line = clean(raw);
        const m = line.match(MARK);
        if (!m) return;
        const kind = KIND_OF[m[1].toLowerCase()] || KIND_OF[m[1]];
        const body = m[2].trim();
        if (kind === 'q' && out.questions.length < MAX.questions) {
            const parts = body.split(/\s*[|｜¦]\s*/).map((x) => tidy(x, 200)).filter(Boolean);
            const q = parts.shift();
            const opts = [];
            parts.forEach((o) => { if (!opts.some((x) => x.toLowerCase() === o.toLowerCase())) opts.push(o); });
            if (q && q.length >= 3 && opts.length >= 2 && once(`q:${q}`)) out.questions.push({ q: q.slice(0, 300), options: opts.slice(0, 4), answer: 0 });
        } else if ((kind === 't' || kind === 'f') && out.items.length < MAX.items) {
            const q = tidy(body, 300);
            if (q.length >= 6 && once(`s:${q}`)) out.items.push({ q, a: kind === 't' });
        } else if (kind === 'm' && out.pairs.length < MAX.pairs) {
            const p = body.split(/\s*(?:=|:|–|—|\s-\s)\s*/);
            if (p.length < 2) return;
            const a = tidy(p.shift(), 60);
            const b = tidy(p.join(' — '), 140);
            if (a && b && a.toLowerCase() !== b.toLowerCase() && once(`m:${a}`)) out.pairs.push([a, b]);
        }
    });
    const sample = [...out.questions.map((x) => x.q), ...out.items.map((x) => x.q), ...out.pairs.map((x) => x[0])].join(' ');
    out.lang = sample && isLatin(sample) ? 'en' : '';
    out.kinds = BOOK_GAME_KINDS.filter((k) => countFor(out, k.id) >= k.min).map((k) => k.id);
    return out;
}

function cardsOf(p) {
    return [...p.questions.map((x) => [x.q, x.options[0]]), ...p.pairs].slice(0, MAX.cards);
}
function countFor(p, kind) {
    if (kind === 'quiz') return p.questions.length;
    if (kind === 'truefalse') return p.items.length;
    if (kind === 'match' || kind === 'memory') return p.pairs.length;
    if (kind === 'flash') return cardsOf(p).length;
    return 0;
}

/** العدد اللي هيظهر فعلًا في اللعبة (بطاقات الذاكرة ليها حد أقصى) */
const shownCount = (p, kind) => (kind === 'memory' ? Math.min(p.pairs.length, MAX.memory) : countFor(p, kind));

/** محتوى لعبة جاهز للمحرّك (نفس شكل ألعاب «ألعابي» بالظبط، فبتتحفظ وتتعدّل وتتبعت للطالب عادي) */
export function gameFromParsed(p, kind, title) {
    let content = {};
    if (kind === 'quiz') content = { questions: p.questions };
    else if (kind === 'truefalse') content = { items: p.items };
    else if (kind === 'match') content = { pairs: p.pairs };
    else if (kind === 'memory') content = { pairs: p.pairs.slice(0, MAX.memory) };
    else if (kind === 'flash') content = { cards: cardsOf(p) };
    if (p.lang === 'en') content.lang = 'en';
    return { title: String(title || '').slice(0, 120), template: kind, subject: '', content };
}

// ------------------------------------------------------------------ حفظ آخر لعبة لكل كتاب (عشان قفل النافذة بالغلط مايضيّعش طلب من الحد اليومي)
const CACHE_KEY = 'tm_book_game_v1';
const CACHE_DAYS = 14;
function readCache(bookId) {
    try {
        const all = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}') || {};
        const hit = all[bookId];
        if (hit && hit.at > Date.now() - CACHE_DAYS * 864e5 && hit.parsed && Array.isArray(hit.parsed.kinds) && hit.parsed.kinds.length) return hit;
    } catch (e) { /* تجاهل */ }
    return null;
}
function writeCache(bookId, entry) {
    try {
        const all = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}') || {};
        all[bookId] = { ...entry, at: Date.now() };
        // آخر 15 كتاب بس
        const keep = Object.entries(all).sort((a, b) => b[1].at - a[1].at).slice(0, 15);
        localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(keep)));
    } catch (e) { /* المساحة مليانة أو تصفح خاص: تجاهل */ }
}

// ------------------------------------------------------------------ CSS (مرة واحدة)
let cssDone = false;
function ensureCss() {
    if (cssDone) return; cssDone = true;
    const s = document.createElement('style');
    s.textContent = `
.bg-modal{position:fixed;inset:0;z-index:9500;display:flex;align-items:center;justify-content:center;padding:1rem;padding-bottom:max(1rem,env(safe-area-inset-bottom,0px));background:rgba(41,37,45,.5)}
.bg-card{position:relative;width:min(100%,560px);max-height:calc(100dvh - 2rem);overflow:auto;overscroll-behavior:contain;background:var(--card-bg,#fff);color:var(--text-primary,#29252D);border-radius:20px;padding:1.1rem 1.1rem 1.2rem;box-shadow:0 20px 60px rgba(0,0,0,.3);direction:rtl;text-align:start}
@supports not (height:100dvh){.bg-card{max-height:calc(100vh - 2rem)}}
.bg-hd{display:flex;align-items:center;gap:.6rem;margin:0 0 .4rem;padding-inline-end:2.4rem}
.bg-hd h2{margin:0;font-size:1.1rem;line-height:1.5}
.bg-hd small{display:block;font-weight:500;font-size:.78rem;color:var(--text-secondary,#6B6474);overflow-wrap:anywhere}
.bg-x{position:absolute;top:.6rem;inset-inline-end:.6rem;width:40px;height:40px;border:0;border-radius:12px;background:transparent;color:var(--text-secondary,#6B6474);font-size:1.4rem;cursor:pointer;line-height:1}
.bg-x:hover{background:var(--bg-secondary,#F4F1F7)}.bg-x:focus-visible,.bg-kind:focus-visible{outline:3px solid var(--primary,#4B3A5A);outline-offset:2px}
.bg-help{font-size:.84rem;color:var(--text-secondary,#6B6474);line-height:1.8;margin:.3rem 0}
.bg-help.bad{color:var(--danger,#B3261E)}
.bg-wait{display:flex;flex-direction:column;align-items:center;gap:.7rem;padding:1.4rem .5rem;text-align:center}
.bg-spin{width:46px;height:46px;border-radius:50%;border:4px solid var(--bg-secondary,#EEE8F3);border-top-color:var(--primary,#4B3A5A);animation:bgSpin 1s linear infinite}
@keyframes bgSpin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.bg-spin{animation-duration:3s}}
.bg-kinds{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:.5rem;margin:.6rem 0}
.bg-kind{display:flex;align-items:center;gap:.45rem;min-height:54px;padding:.45rem .6rem;border:1.5px solid var(--border,#E4DEEA);border-radius:14px;background:var(--card-bg,#fff);font:inherit;font-size:.84rem;font-weight:700;color:inherit;cursor:pointer;text-align:start;line-height:1.4}
.bg-kind svg{flex-shrink:0}.bg-kind small{display:block;font-weight:500;font-size:.72rem;color:var(--text-secondary,#6B6474)}
.bg-kind.is-on{border-color:var(--primary,#4B3A5A);box-shadow:0 0 0 2px var(--primary,#4B3A5A) inset;background:#F5F0FA}
.bg-acts{display:flex;gap:.5rem;flex-wrap:wrap;margin-top:.8rem}
.bg-acts .btn{margin:0;min-height:46px;display:inline-flex;align-items:center;justify-content:center;gap:.35rem;flex:1 1 140px}
.bg-more{margin-top:.9rem;border-top:1px solid var(--border,#E4DEEA);padding-top:.7rem}
.bg-more summary{cursor:pointer;font-size:.84rem;font-weight:700;color:var(--primary,#4B3A5A);min-height:40px;display:flex;align-items:center;list-style:none}
.bg-more summary::-webkit-details-marker{display:none}
.bg-more summary::before{content:'▾';margin-inline-end:.35rem;transition:transform .2s}.bg-more:not([open]) summary::before{transform:rotate(90deg)}
.bg-row{display:flex;gap:.5rem;flex-wrap:wrap;align-items:stretch;margin-top:.4rem}
.bg-row input{flex:1 1 200px;min-height:46px;border:1px solid var(--border,#E4DEEA);border-radius:12px;padding:.4rem .7rem;font:inherit;font-size:16px;background:#fff;color:inherit}
.bg-row .btn{margin:0;min-height:46px;flex:0 0 auto}
.bg-scope{display:flex;gap:.4rem;flex-wrap:wrap;margin:.2rem 0 .4rem}
.bg-scope label{display:inline-flex;align-items:center;gap:.35rem;min-height:40px;padding:0 .7rem;border:1.5px solid var(--border,#E4DEEA);border-radius:999px;font-size:.82rem;font-weight:600;cursor:pointer}
.bg-scope input{accent-color:var(--primary,#4B3A5A)}
.bg-scope label:has(input:checked){border-color:var(--primary,#4B3A5A);background:#F5F0FA}
@media (max-width:480px){.bg-modal{align-items:flex-end;padding:0}.bg-card{width:100%;border-radius:20px 20px 0 0;max-height:92dvh;padding-bottom:calc(1.2rem + env(safe-area-inset-bottom,0px))}}`;
    document.head.appendChild(s);
}

const KIND_DESC = { quiz: 'سؤال واختيارات', truefalse: 'جمل صح أو غلط', match: 'مصطلح ومعناه', memory: 'اقلب ودوّر على الزوج', flash: 'سؤال وإجابة' };
const errCode = (e) => String((e && e.error && e.error.code) || (e && e.code) || '');
const errText = (e) => String((e && e.error && e.error.message) || '');

/**
 * يفتح نافذة «لعبة من الكتاب» ويبدأ التجهيز على طول (ضغطة واحدة)
 * @param {{id:string,title:string}} book
 * @param {{api:object, toast?:{ok:Function,err:Function}, page?:number, needsAnalysis?:boolean, onAnalyze?:Function, onSaved?:Function}} o
 */
export function openBookGame(book, o = {}) {
    if (!book || !book.id || !o.api) return;
    ensureCss();
    const api = o.api;
    const toast = o.toast || DEFAULT_TOAST;
    const track = (n, p = {}) => { try { window.tmTrack && window.tmTrack(n, p); } catch (e) { /* تجاهل */ } };
    // نافذة واحدة بس في المرة (ضغطتين ورا بعض مايفتحوش اتنين)
    const old = document.querySelector('.bg-modal');
    if (old && old.__close) old.__close();

    const root = document.createElement('div');
    root.className = 'bg-modal';
    root.innerHTML = `<div class="bg-card" role="dialog" aria-modal="true" aria-labelledby="bg-title">
        <button type="button" class="bg-x" data-b="x" aria-label="إغلاق">&times;</button>
        <div class="bg-hd">${gi('gamepad', { size: 40 })}<div><h2 id="bg-title">لعبة من الكتاب</h2><small>${esc(book.title || '')}</small></div></div>
        <div data-b="body" aria-live="polite"></div></div>`;
    const body = root.querySelector('[data-b="body"]');
    let ctl = null;
    let closed = false;
    let busy = false;
    let state = { parsed: null, kind: 'quiz', topic: '', scope: o.page > 0 ? 'page' : 'book', saved: {} };
    const prevFocus = document.activeElement;

    const close = () => {
        if (closed) return; closed = true;
        if (ctl) ctl.abort();
        document.removeEventListener('keydown', onKey, true);
        root.remove();
        try { if (prevFocus && prevFocus.focus) prevFocus.focus({ preventScroll: true }); } catch (e) { /* تجاهل */ }
    };
    root.__close = close;
    const onKey = (e) => {
        // Esc جوه اللعبة أو نافذة المشاركة بيقفلهم هم بس
        if (e.key !== 'Escape' || document.querySelector('.gm') || document.querySelector('.gx-modal')) return;
        e.stopPropagation(); close();
    };
    document.addEventListener('keydown', onKey, true);
    root.addEventListener('mousedown', (e) => { if (e.target === root && !busy) close(); });
    // الأزرار جوه النافذة (أسهم/مسافة...) ماتوصلش لاختصارات الكتاب اللي ورا
    root.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
    root.querySelector('[data-b="x"]').addEventListener('click', close);
    document.body.appendChild(root);

    // ---------------------------------------------- الكتاب لسه ماتحللش
    if (o.needsAnalysis) {
        body.innerHTML = `<p class="bg-help">عشان المساعد يعمل لعبة من الكتاب، لازم الكتاب يتحلّل الأول (نفس اللي بيخلّي «اسأل الكتاب» يشتغل). التحليل بياخد من دقيقة لكام دقيقة حسب حجم الكتاب.</p>
            <div class="bg-acts">${o.onAnalyze ? `<button type="button" class="btn btn-primary" data-b="ana">${gi('sparkle', { tile: false, size: 16 })} حلّله دلوقتي</button>` : '<a class="btn btn-primary" href="books.html">حلّله من مكتبتي</a>'}<button type="button" class="btn btn-outline" data-b="later">مش دلوقتي</button></div>`;
        const ana = body.querySelector('[data-b="ana"]');
        if (ana) ana.addEventListener('click', () => { close(); o.onAnalyze(book); });
        body.querySelector('[data-b="later"]').addEventListener('click', close);
        body.querySelector('.btn').focus({ preventScroll: true });
        return;
    }

    // ---------------------------------------------- التجهيز
    async function generate({ fresh = false } = {}) {
        if (busy || closed) return;
        if (!fresh) {
            const hit = readCache(book.id);
            if (hit && (hit.topic || '') === state.topic && (hit.scope || 'book') === state.scope) {
                state.parsed = hit.parsed; state.kind = hit.parsed.kinds.includes(hit.kind) ? hit.kind : hit.parsed.kinds[0]; state.saved = {};
                renderReady(true); return;
            }
        }
        if (typeof navigator !== 'undefined' && navigator.onLine === false) { renderError('مفيش نت دلوقتي. اتأكد من الاتصال وجرّب تاني.'); return; }
        busy = true;
        body.innerHTML = `<div class="bg-wait"><span class="bg-spin" aria-hidden="true"></span><b>المساعد بيقرا الكتاب ويجهّز اللعبة...</b><span class="bg-help">ممكن ياخد لحد دقيقة. سيب النافذة مفتوحة.</span>
            <button type="button" class="btn btn-outline" data-b="stop">إلغاء</button></div>`;
        body.querySelector('[data-b="stop"]').addEventListener('click', () => { if (ctl) ctl.abort(); });
        ctl = new AbortController();
        const signal = ctl.signal;
        const page = state.scope === 'page' && !state.topic ? Number(o.page) || 0 : 0;
        const question = buildBookGamePrompt({ title: book.title, topic: state.topic, page });
        let res = null; let err = null;
        for (let attempt = 0; attempt < 3; attempt++) {
            try { res = await api.askSources(question, { bookId: book.id, page: page || null, signal }); err = null; break; }
            catch (e) {
                err = e;
                if (signal.aborted || (e && (e.aborted || e.name === 'AbortError'))) break;
                if (errCode(e) !== 'BUSY' || attempt === 2) break;
                await new Promise((r) => setTimeout(r, 6000));   // الخدمة مشغولة لحظة: نعيد لوحدنا
                if (signal.aborted) break;
            }
        }
        busy = false; ctl = null;
        if (closed) return;
        if (signal.aborted) { if (state.parsed) renderReady(); else renderError('اتلغى. تقدر تبدأ تاني وقت ما تحب.', true); return; }
        if (err) {
            const code = errCode(err);
            if (code === 'DAILY_LIMIT') renderError(errText(err) || 'وصلت للحد اليومي لطلبات المساعد. جرّب تاني بكرة.', false, true);
            else if (code === 'BUSY') renderError('المساعد مشغول دلوقتي. استنى ثواني وجرّب تاني.');
            else renderError(errText(err) || 'مقدرناش نجهّز اللعبة دلوقتي. جرّب تاني بعد شوية.');
            track('book_game_failed', { code: code || 'ERR' });
            return;
        }
        const parsed = parseBookGame(res && res.answer);
        if (!parsed.kinds.length) {
            renderError(state.topic ? 'مالقيناش في الجزء ده محتوى كفاية للعبة. اكتب جزء تاني (اسم درس أو أرقام صفحات) أو جرّب الكتاب كله.' : 'مالقيناش في الكتاب نص كفاية للعبة. لو الكتاب مصوّر أو لسه بيتحلّل، جرّب «إعادة المعالجة» من مكتبتي، أو حدّد جزء معيّن.');
            track('book_game_failed', { code: 'EMPTY' });
            return;
        }
        state.parsed = parsed;
        state.kind = parsed.kinds.includes(state.kind) ? state.kind : parsed.kinds[0];
        state.saved = {};
        writeCache(book.id, { parsed, kind: state.kind, topic: state.topic, scope: state.scope });
        track('book_game_made', { q: parsed.questions.length, tf: parsed.items.length, m: parsed.pairs.length, lang: parsed.lang || 'ar', topic: state.topic ? 1 : 0, scope: state.scope });
        renderReady();
        if (typeof res.remaining === 'number' && res.remaining <= 5) toast.ok(`فاضلك ${res.remaining} طلب للمساعد النهارده`);
    }

    // ---------------------------------------------- اختيار جزء معيّن / تجهيز من جديد (طلب جديد من الحد اليومي)
    const moreHtml = (open) => `<details class="bg-more" ${open ? 'open' : ''}><summary>عايز اللعبة من جزء معيّن؟</summary>
        ${o.page > 0 ? `<div class="bg-scope" role="radiogroup" aria-label="من فين"><label><input type="radio" name="bg-scope" value="page" ${state.scope === 'page' ? 'checked' : ''}> الصفحة اللي فاتحها (${Number(o.page)})</label><label><input type="radio" name="bg-scope" value="book" ${state.scope === 'book' ? 'checked' : ''}> الكتاب كله</label></div>` : ''}
        <div class="bg-row"><input type="text" data-b="topic" maxlength="${TOPIC_MAX}" value="${esc(state.topic)}" placeholder="مثلًا: أحكام النون الساكنة، أو صفحات 20-30" aria-label="الجزء من الكتاب" enterkeyhint="go">
        <button type="button" class="btn btn-outline" data-b="regen">${gi('replay', { tile: false, size: 16 })} اعمل أسئلة جديدة</button></div>
        <p class="bg-help">كل مرة بتعمل أسئلة جديدة بتتحسب طلب واحد من طلبات المساعد اليومية.</p></details>`;
    function bindMore() {
        const inp = body.querySelector('[data-b="topic"]');
        const go = () => {
            state.topic = inp.value.trim().slice(0, TOPIC_MAX);
            const sc = body.querySelector('input[name="bg-scope"]:checked');
            if (sc) state.scope = sc.value;
            generate({ fresh: true });
        };
        body.querySelector('[data-b="regen"]').addEventListener('click', go);
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); go(); } });
        body.querySelectorAll('input[name="bg-scope"]').forEach((r) => r.addEventListener('change', () => { if (r.checked && r.value === 'page') { inp.value = ''; } }));
    }

    function renderError(msg, soft = false, noRetry = false) {
        body.innerHTML = `<p class="bg-help ${soft ? '' : 'bad'}" role="${soft ? 'status' : 'alert'}">${esc(msg)}</p>
            <div class="bg-acts">${noRetry ? '' : `<button type="button" class="btn btn-primary" data-b="retry">${gi('replay', { tile: false, size: 16 })} جرّب تاني</button>`}${state.parsed ? '<button type="button" class="btn btn-outline" data-b="back">ارجع للعبة اللي فاتت</button>' : ''}<button type="button" class="btn btn-outline" data-b="close">قفل</button></div>
            ${noRetry ? '' : moreHtml(!!state.topic)}`;
        const r = body.querySelector('[data-b="retry"]'); if (r) r.addEventListener('click', () => generate({ fresh: true }));
        const b = body.querySelector('[data-b="back"]'); if (b) b.addEventListener('click', () => renderReady());
        body.querySelector('[data-b="close"]').addEventListener('click', close);
        if (!noRetry) bindMore();
    }

    // ---------------------------------------------- اللعبة جاهزة
    const gameTitle = (kind) => `${book.title || 'لعبة'} — ${templateOf(kind).name}`.slice(0, 120);
    function renderReady(fromCache = false) {
        const p = state.parsed;
        const k = state.kind;
        const saved = state.saved[k];
        body.innerHTML = `<p class="bg-help">${fromCache ? 'دي آخر لعبة اتعملت من الكتاب ده. ' : ''}جاهزة ✓ اختار شكل اللعبة (بنفس الأسئلة، من غير ما تستهلك طلب تاني):</p>
            <div class="bg-kinds" role="radiogroup" aria-label="شكل اللعبة">${p.kinds.map((id) => `<button type="button" class="bg-kind ${id === k ? 'is-on' : ''}" role="radio" aria-checked="${id === k}" data-kind="${id}">${gi(id, { size: 34 })}<span>${esc(templateOf(id).name)}<small>${shownCount(p, id)} · ${esc(KIND_DESC[id])}</small></span></button>`).join('')}</div>
            <div class="bg-acts">
                <button type="button" class="btn btn-primary" data-b="play">${gi('play', { tile: false, size: 16 })} العب دلوقتي</button>
                ${saved ? `<button type="button" class="btn btn-outline" data-b="share">${gi('link', { tile: false, size: 16 })} لينك للطالب</button>` : `<button type="button" class="btn btn-outline" data-b="save">${gi('star', { tile: false, size: 16 })} احفظها في ألعابي</button>`}
            </div>
            ${saved ? '<p class="bg-help">اتحفظت في «ألعابي» ✓ تقدر تعدّل فيها من صفحة الألعاب.</p>' : ''}
            ${moreHtml(false)}`;
        body.querySelector('.bg-kinds').addEventListener('click', (e) => {
            const b = e.target.closest('[data-kind]'); if (!b) return;
            state.kind = b.dataset.kind;
            const hit = readCache(book.id); if (hit) writeCache(book.id, { ...hit, kind: state.kind });
            renderReady(fromCache);
            const on = body.querySelector('.bg-kind.is-on'); if (on) on.focus({ preventScroll: true });
        });
        body.querySelector('[data-b="play"]').addEventListener('click', () => {
            const g = gameFromParsed(p, state.kind, gameTitle(state.kind));
            track('game_played', { template: g.template, kind: 'book' });
            openGame(g, { onFinish: () => { const s = state.saved[g.template]; if (s && s.id) api.hub('game_played', { id: s.id }).catch(() => {}); } });
        });
        const sv = body.querySelector('[data-b="save"]');
        if (sv) sv.addEventListener('click', async () => {
            if (sv.disabled) return; sv.disabled = true;
            const g = gameFromParsed(p, state.kind, gameTitle(state.kind));
            try {
                const r = await api.hub('game_save', { title: g.title, template: g.template, subject: g.subject, content: g.content });
                if (closed) return;
                state.saved[g.template] = (r && r.game) || { ...g };
                toast.ok('اتحفظت في ألعابك ✓');
                track('book_game_saved', { template: g.template });
                if (o.onSaved && r && r.game) o.onSaved(r.game);
                renderReady(fromCache);
            } catch (e) { sv.disabled = false; toast.err(e); }
        });
        const sh = body.querySelector('[data-b="share"]');
        if (sh) sh.addEventListener('click', async () => {
            const s = state.saved[state.kind];
            if (!s || !s.id || sh.disabled) return;
            sh.disabled = true;
            try {
            const ui = await import('./games/ui.js?v=117');
            ui.setupGamesUi({ api, toast });
            ui.ensureUiCss();
            await ui.shareGame(s);
            // نافذة المشاركة (z-index 1000) لازم تبان فوق نافذتنا وفوق الكتاب
            const m = [...document.querySelectorAll('.gx-modal')].pop(); if (m) m.style.zIndex = '9550';
            } catch (e) { toast.err(e); } finally { sh.disabled = false; }
        });
        bindMore();
        if (!fromCache) { const pl = body.querySelector('[data-b="play"]'); if (pl) pl.focus({ preventScroll: true }); }
    }

    generate();
}
