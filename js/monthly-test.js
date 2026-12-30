/**
 * monthly-test.js — v47: اختبار الشهر
 *  - مدرس القرآن: الاختبار بيتعمل لوحده من آيات المصحف (السور اللي الطالب أخدها الشهر ده، أو اللي المدرس يختارها)
 *      أسئلة: أكمل الآية · الآية اللي بعدها · الآية دي من أنهي سورة
 *      يتلعب كلعبة في الحصة، أو يتنسخ/يتبعت لولي الأمر (مع أو من غير الإجابات)
 *  - مدرس مادة تانية: لازم يرفع محتوى مادته (كتاب) الأول، وبعدها المساعد الذكي بيعمل الاختبار من الكتاب
 *  - التذكير: المدرس بيختار أيام في الشهر (لحد 4 مرات) ← كارت على الرئيسية + إشعار من الخادم
 */
import { Formatters, ErrorHandler, firstName } from './utils.js?v=131';
import { toWhatsApp } from './phone.js?v=131';
const whatsappUrl = (phone, text) => { const n = toWhatsApp(phone); const q = text ? `?text=${encodeURIComponent(text)}` : ''; return `https://wa.me/${n || ''}${q}`; };
import { cachedPrefs } from './prefs.js?v=131';
import { isQuranTeacher, hasSubject, subjectsLine } from './subjects.js?v=131';

const esc = (s) => Formatters.escapeHtml(s == null ? '' : String(s));

const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const SHORT_NAMES = new Set(['ق', 'ص', 'طه', 'يس', 'الناس', 'النور', 'الفجر', 'الليل', 'النصر', 'الفيل', 'العصر', 'القدر', 'الحج', 'الروم', 'النحل', 'النمل', 'الشمس', 'الضحى', 'التين', 'الفلق', 'الكهف', 'محمد', 'نوح', 'الجن', 'الطور', 'القلم', 'هود', 'يوسف', 'مريم', 'لقمان', 'الرعد', 'الدخان', 'الحديد', 'التوبة', 'البلد']);

// ------------------------------------------------------------------ المنطق (من غير واجهة — بيتختبر لوحده)
const plain = (s) => String(s || '').replace(/[ً-ٰٟۖ-ۭ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');

/** النهارده يوم تذكير؟ (أو خلال يومين بعده لو المدرس لسه ماعملش الاختبار) */
export function testDue(prefs = cachedPrefs(), now = new Date(), graceDays = 2) {
    const tr = prefs && prefs.test_reminders;
    if (!tr || !tr.on || !Array.isArray(tr.days) || !tr.days.length) return null;
    const d = now.getDate();
    const hit = tr.days.map(Number).filter((x) => x >= 1 && x <= 28).sort((a, b) => a - b).filter((x) => d >= x && d - x <= graceDays).pop();
    if (!hit) return null;
    const key = `${now.getFullYear()}-${now.getMonth() + 1}-${hit}`;
    return { day: hit, key, month: MONTHS[now.getMonth()] };
}
const DISMISS_KEY = 'tm_test_done_v1';
export function testDismissed(key) { try { return (JSON.parse(localStorage.getItem(DISMISS_KEY) || '[]') || []).includes(key); } catch (e) { return false; } }
export function dismissTest(key) {
    try { const l = (JSON.parse(localStorage.getItem(DISMISS_KEY) || '[]') || []).filter((k) => k !== key).slice(-20); l.push(key); localStorage.setItem(DISMISS_KEY, JSON.stringify(l)); } catch (e) { /* تجاهل */ }
}

/**
 * السور اللي اتذكرت في كلام الحصص (مثلًا "حفظ سورة الملك من 1 لـ 10" أو "مراجعة النبأ")
 * @param {string[]} texts نصوص الحصص
 * @param {string[]} surahNames أسماء السور بالترتيب (114)
 * @returns {number[]} أرقام السور
 */
export function surahsInText(texts, surahNames) {
    const found = new Set();
    const all = plain((texts || []).filter(Boolean).join(' \n '));
    if (!all.trim()) return [];
    surahNames.forEach((name, i) => {
        const n = plain(name).trim();
        if (!n) return;
        const re = SHORT_NAMES.has(name) || n.length < 4
            ? new RegExp(`(?:سوره|سورة)\\s*${n.replace(/\s+/g, '\\s*')}(?![\\u0621-\\u064A])`)
            : new RegExp(`(?:^|[^\\u0621-\\u064A])${n.replace(/\s+/g, '\\s*')}(?![\\u0621-\\u064A])`);
        if (re.test(all)) found.add(i + 1);
    });
    return [...found].sort((a, b) => a - b);
}

function shuffle(a, rnd = Math.random) { const x = a.slice(); for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; }
const words = (t) => String(t || '').split(/\s+/).filter(Boolean);
const short = (t, n) => { const w = words(t); return w.length > n ? `${w.slice(0, n).join(' ')} …` : w.join(' '); };

/**
 * أسئلة الاختبار من آيات السور
 * @param {{n:number,name:string,ayahs:{n:number,text:string}[]}[]} surahs
 * @param {{count?:number, rnd?:Function}} o
 * @returns {{q:string, options:string[], answer:number, kind:string}[]} (الإجابة الصح أول اختيار قبل الخلط ← answer بعد الخلط)
 */
export function buildQuranTest(surahs, { count = 10, rnd = Math.random } = {}) {
    const pool = (surahs || []).filter((s) => s && Array.isArray(s.ayahs) && s.ayahs.length);
    if (!pool.length) return [];
    const allAyahs = pool.flatMap((s) => s.ayahs.map((a) => ({ ...a, s })));
    const make = (q, right, wrongs, kind) => {
        const w = [...new Set(wrongs.filter((x) => x && x !== right))].slice(0, 3);
        if (w.length < 2) return null;
        const opts = shuffle([right, ...w], rnd);
        return { q, options: opts, answer: opts.indexOf(right), kind };
    };
    const kinds = ['complete', 'next', 'surah'];
    const out = [];
    const used = new Set();
    let guard = 0;
    while (out.length < count && guard++ < count * 25) {
        const kind = kinds[(out.length + Math.floor(guard / 7)) % kinds.length];   // لو نوع مش نافع مع الآيات دي نجرّب التاني
        const a = allAyahs[Math.floor(rnd() * allAyahs.length)];
        const id = `${kind}:${a.s.n}:${a.n}`;
        if (used.has(id)) continue;
        let item = null;
        if (kind === 'complete') {
            const w = words(a.text);
            if (w.length < 6) continue;
            const cut = Math.max(3, Math.min(w.length - 3, Math.round(w.length / 2)));
            const right = short(w.slice(cut).join(' '), 8);
            const wrongs = shuffle(allAyahs.filter((b) => b !== a && words(b.text).length >= 6), rnd).slice(0, 6)
                .map((b) => { const bw = words(b.text); return short(bw.slice(Math.round(bw.length / 2)).join(' '), 8); });
            item = make(`أكمل الآية: ﴿${w.slice(0, cut).join(' ')} …﴾`, right, wrongs, kind);
        } else if (kind === 'next') {
            const nx = a.s.ayahs.find((b) => b.n === a.n + 1);
            if (!nx) continue;
            const wrongs = shuffle(allAyahs.filter((b) => b !== nx && b !== a), rnd).slice(0, 6).map((b) => short(b.text, 8));
            item = make(`إيه الآية اللي بعد: ﴿${short(a.text, 12)}﴾`, short(nx.text, 8), wrongs, kind);
        } else {
            const others = pool.length >= 3 ? pool.filter((s) => s !== a.s).map((s) => s.name) : [];
            const extra = ['الفاتحة', 'الملك', 'يس', 'الكهف', 'النبأ', 'الرحمن', 'الإخلاص', 'البقرة'].filter((n) => n !== a.s.name);
            item = make(`الآية دي من أنهي سورة؟ ﴿${short(a.text, 12)}﴾`, `سورة ${a.s.name}`, shuffle([...others, ...extra], rnd).map((n) => `سورة ${n}`), kind);
        }
        if (item) { used.add(id); out.push(item); }
    }
    return out;
}

/** نص الاختبار للنسخ/الواتساب */
export function testText(questions, { title = 'اختبار الشهر', name = '', surahs = [], answers = false } = {}) {
    const L = ['أ', 'ب', 'ج', 'د'];
    const lines = [`📝 ${title}${name ? ` — ${name}` : ''}`];
    if (surahs.length) lines.push(`📖 السور: ${surahs.join(' · ')}`);
    lines.push('');
    questions.forEach((q, i) => {
        lines.push(`${i + 1}) ${q.q}`);
        q.options.forEach((o, j) => lines.push(`   ${L[j]}) ${o}`));
        lines.push('');
    });
    if (answers) lines.push(`✅ الإجابات: ${questions.map((q, i) => `${i + 1}-${L[q.answer]}`).join('  ')}`);
    else lines.push('اكتب رقم السؤال والحرف الصح وابعتهولي 🌸');
    return lines.join('\n');
}

// ------------------------------------------------------------------ الواجهة
let cssDone = false;
function css() {
    if (cssDone) return; cssDone = true;
    const s = document.createElement('style');
    s.id = 'mt-css';
    s.textContent = `
    .mt-card { display:flex; align-items:center; gap:.9rem; padding:1rem 1.1rem; margin:0 0 1rem; border-radius:16px; background:linear-gradient(135deg,#FFF6E5,#FDEBD3); border:1px solid #F3D7A8; color:#5B3A0A; }
    [data-theme="dark"] .mt-card { background:linear-gradient(135deg,#3A2A12,#2E2210); border-color:#5C4420; color:#F6E3C2; }
    .mt-card .em { font-size:1.9rem; line-height:1; flex:0 0 auto; }
    .mt-card .tx { flex:1 1 auto; min-width:0; }
    .mt-card b { display:block; font-size:1rem; }
    .mt-card small { display:block; opacity:.85; margin-top:.15rem; line-height:1.5; }
    .mt-card .ac { display:flex; gap:.4rem; flex:0 0 auto; align-items:center; }
    .mt-card .mt-x { background:none; border:0; color:inherit; opacity:.6; font-size:1.2rem; cursor:pointer; padding:.2rem .4rem; border-radius:8px; }
    .mt-card .mt-x:hover { opacity:1; background:rgba(0,0,0,.06); }
    @media (max-width:600px){ .mt-card { flex-wrap:wrap; } .mt-card .ac { width:100%; justify-content:flex-end; } }
    .mt-box .mt-row { display:flex; gap:.6rem; flex-wrap:wrap; align-items:flex-end; margin-bottom:.7rem; }
    .mt-box .mt-row .form-group { flex:1 1 160px; margin:0; }
    .mt-box .mt-row .form-group.mt-narrow { flex:0 1 120px; }
    @media (max-width:600px){ .mt-box .mt-row .form-group, .mt-box .mt-row .form-group.mt-narrow { flex:1 1 calc(50% - .3rem); min-width:0; } .mt-box .mt-row .form-group select, .mt-box .mt-row .form-group input { width:100%; min-width:0; } }
    .mt-chips { display:flex; flex-wrap:wrap; gap:.4rem; margin:.2rem 0 .7rem; min-height:2rem; }
    .mt-chip { display:inline-flex; align-items:center; gap:.3rem; padding:.3rem .7rem; border-radius:999px; background:var(--primary-light,#E8F2EC); color:var(--primary,#2F6F4E); font-weight:700; font-size:.85rem; border:1px solid transparent; }
    .mt-chip button { background:none; border:0; color:inherit; cursor:pointer; font-size:1rem; line-height:1; padding:0 .1rem; }
    .mt-q { padding:.7rem .8rem; border:1px solid var(--border-color,#E5E7EB); border-radius:12px; margin-bottom:.5rem; background:var(--bg-secondary,#fafafa); }
    .mt-q p { margin:0 0 .35rem; font-weight:700; line-height:1.9; font-family:var(--font-quran, inherit); }
    .mt-q ol { margin:0; padding-inline-start:1.3rem; list-style:arabic-indic; }
    .mt-q li { line-height:1.8; }
    .mt-q li.ok { color:var(--success-text,#2E7D32); font-weight:700; }
    .mt-preview { max-height:42vh; overflow:auto; margin:.5rem 0; padding-inline-end:.2rem; }
    .mt-acts { display:flex; flex-wrap:wrap; gap:.5rem; margin-top:.6rem; }
    .mt-acts .btn { flex:1 1 140px; justify-content:center; }
    .mt-help { font-size:.86rem; color:var(--text-secondary); line-height:1.7; margin:.2rem 0 .6rem; }
    .mt-ans { display:flex; align-items:center; gap:.4rem; font-size:.86rem; margin:.3rem 0; }
    .mt-ai { white-space:pre-wrap; line-height:1.9; padding:.8rem; border-radius:12px; background:var(--bg-secondary,#fafafa); border:1px solid var(--border-color,#E5E7EB); max-height:45vh; overflow:auto; }
    `;
    document.head.appendChild(s);
}

function toastOk(t) { try { ErrorHandler.showSuccess(t, 2000); } catch (e) { /* تجاهل */ } }
async function copyText(t) {
    try { await navigator.clipboard.writeText(t); return true; } catch (e) {
        try { const ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return ok; } catch (e2) { return false; }
    }
}
// v53.9: نفس قواعد الأرقام في كل البرنامج (كل البلاد، أرقام عربي، 00…)
const waLink = (text, phone = '') => whatsappUrl(phone, text);

/** كارت "اختبار الشهر" على الرئيسية في أيام التذكير */
export function mountTestCard(root) {
    if (!root) return;
    const render = () => {
        const due = testDue();
        if (!due || testDismissed(due.key)) { root.innerHTML = ''; return; }
        css();
        const quran = isQuranTeacher();
        root.innerHTML = `<div class="mt-card" role="region" aria-label="اختبار الشهر">
            <span class="em" aria-hidden="true">📝</span>
            <div class="tx"><b>ميعاد اختبار شهر ${esc(due.month)}</b>
                <small>${quran ? 'الاختبار جاهز من آيات المصحف: اختار الطالب وهنجيب السور اللي أخدها الشهر ده.' : 'عشان نعمل الاختبار لازم يكون محتوى مادتك مرفوع في مكتبتك.'}</small></div>
            <div class="ac"><button type="button" class="btn btn-sm" data-mt="open">جهّز الاختبار</button><button type="button" class="mt-x" data-mt="x" aria-label="خلاص عملته" title="خلاص عملته">×</button></div>
        </div>`;
        root.querySelector('[data-mt="open"]').addEventListener('click', () => openMonthlyTest());
        root.querySelector('[data-mt="x"]').addEventListener('click', () => { dismissTest(due.key); render(); });
    };
    render();
    window.addEventListener('tm:prefs', render);
}

/**
 * شاشة الاختبار
 * @param {{student?: {id,name,phone}, students?: any[]}} o
 */
export async function openMonthlyTest(o = {}) {
    css();
    const ui = await import('./games/ui.js?v=131');
    const { api } = await import('./api.js?v=131');
    ui.setupGamesUi({ api });
    ui.ensureUiCss();
    // المدرس عنده اختبار جاهز من برّه (لينك أو أسئلة) للطالب ده
    if (o.student) {
        const { openExternalTest } = await import('./student-tests-ui.js?v=131');
        o = { ...o, extra: '<p class="mt-help">عندك اختبار جاهز؟ <button type="button" class="btn btn-sm btn-ghost" data-mt-ext>ابعت لينك أو أسئلتك</button></p>',
            wireExtra: (m, close) => { m.querySelector('[data-mt-ext]').onclick = () => { close(); openExternalTest(o.student); }; } };
    }
    // مادة الطالب لو معروفة، غير كده مواد المدرس
    const quran = o.subject ? /quran|tajweed|قرآن|قران|تجويد|تحفيظ/i.test(o.subject) : isQuranTeacher();
    if (!quran) return openSubjectTest(ui, api, o);

    const now = new Date();
    const title = `اختبار شهر ${MONTHS[now.getMonth()]}`;
    ui.modal(`📝 ${title}`, `<div class="mt-box">
        <p class="mt-help">الاختبار بيتعمل لوحده من آيات المصحف. اختار الطالب عشان نجيب السور اللي أخدها الشهر ده، أو ضيف السور بنفسك.</p>${o.extra || ''}
        <div class="mt-row">
            <div class="form-group"><label for="mt-st">الطالب</label><select id="mt-st"><option value="">— اختبار عام —</option></select></div>
            <div class="form-group"><label for="mt-add">ضيف سورة</label><select id="mt-add"><option value="">جاري التحميل...</option></select></div>
            <div class="form-group mt-narrow"><label for="mt-n">عدد الأسئلة</label><select id="mt-n"><option>5</option><option selected>10</option><option>15</option><option>20</option></select></div>
        </div>
        <div class="mt-chips" id="mt-chips" aria-live="polite"></div>
        <p class="mt-help" id="mt-msg"></p>
        <div class="mt-acts"><button type="button" class="btn btn-primary" id="mt-make">✨ جهّز الاختبار</button></div>
        <div id="mt-out"></div>
    </div>`, async (m, close) => {
        if (o.wireExtra) o.wireExtra(m, close);
        const $ = (id) => m.querySelector(`#${id}`);
        const q = await import('./games/quran.js?v=131');
        let list = [];
        let chosen = [];
        let students = o.students || null;
        let questions = [];
        const msg = (t, bad) => { $('mt-msg').textContent = t || ''; $('mt-msg').style.color = bad ? 'var(--danger,#B3261E)' : ''; };
        const renderChips = () => {
            $('mt-chips').innerHTML = chosen.length
                ? chosen.map((n) => { const s = list.find((x) => x.n === n); return `<span class="mt-chip">${esc(s ? s.name : String(n))}<button type="button" data-rm="${n}" aria-label="شيل السورة">×</button></span>`; }).join('')
                : '<span class="mt-help" style="margin:0">لسه مفيش سور. اختار طالب أو ضيف سورة.</span>';
        };
        $('mt-chips').addEventListener('click', (e) => { const b = e.target.closest('[data-rm]'); if (!b) return; chosen = chosen.filter((n) => n !== Number(b.dataset.rm)); renderChips(); });
        try {
            list = await q.surahList();
            $('mt-add').innerHTML = '<option value="">اختار سورة…</option>' + list.map((s) => `<option value="${s.n}">${s.n}. ${esc(s.name)}</option>`).join('');
        } catch (e) { $('mt-add').innerHTML = '<option value="">مفيش نت؟</option>'; msg('مقدرناش نجيب قايمة السور. اتأكد من النت وجرّب تاني.', true); }
        $('mt-add').addEventListener('change', () => { const n = Number($('mt-add').value); if (n && !chosen.includes(n)) { chosen.push(n); chosen.sort((a, b) => a - b); renderChips(); } $('mt-add').value = ''; });
        renderChips();
        // الطلاب
        try {
            if (!students) { const r = await api.getAllStudents(100, 5); students = (Array.isArray(r) ? r : (r && r.students)) || []; students = students.filter((x) => !x.status || x.status === 'active'); }
            $('mt-st').innerHTML = '<option value="">— اختبار عام —</option>' + students.map((s) => `<option value="${esc(s.id)}">${esc(s.name || '')}</option>`).join('');
            if (o.student) $('mt-st').value = o.student.id;
        } catch (e) { /* الطلاب مش ضروريين */ }
        async function fromStudent() {
            const id = $('mt-st').value;
            if (!id || !list.length) return;
            msg('بندوّر في حصص الشهر ده...');
            try {
                const r = await api.getLessons(id, 1, 40);
                const ls = (r && (r.lessons || r.data)) || [];
                const start = new Date(now.getFullYear(), now.getMonth(), 1).getTime() - 3 * 864e5;
                const month = ls.filter((l) => { const t = Date.parse(l.lesson_date || l.created_at || ''); return !t || t >= start; });
                const texts = month.flatMap((l) => [l.lesson_content, l.memorization, l.recitation, l.homework, l.next_assignment]);
                const found = surahsInText(texts, list.map((s) => s.name));
                if (found.length) { chosen = [...new Set([...chosen, ...found])].sort((a, b) => a - b); renderChips(); msg(`لقينا ${found.length} سورة في حصص الشهر ده. تقدر تشيل أو تضيف.`); }
                else msg('مالقيناش أسماء سور في حصص الشهر ده. ضيف السور بنفسك.');
            } catch (e) { msg('مقدرناش نجيب حصص الطالب. ضيف السور بنفسك.'); }
        }
        $('mt-st').addEventListener('change', fromStudent);
        if (o.student) fromStudent();

        $('mt-make').addEventListener('click', async () => {
            if (!chosen.length) { msg('ضيف سورة واحدة على الأقل', true); return; }
            const btn = $('mt-make'); btn.disabled = true; msg('جاري تجهيز الأسئلة...');
            try {
                const pick = chosen.length > 12 ? shuffle(chosen).slice(0, 12) : chosen;   // مايحمّلش المصحف كله مرة واحدة
                const data = [];
                for (const n of pick) { try { const ayahs = await q.surahAyahs(n); const s = list.find((x) => x.n === n); data.push({ n, name: s ? s.name : String(n), ayahs }); } catch (e) { /* نكمّل باللي اتحمّل */ } }
                if (!data.length) { msg('مقدرناش نجيب الآيات. اتأكد من النت (أول مرة بس، وبعدها بتتحفظ).', true); return; }
                questions = buildQuranTest(data, { count: Number($('mt-n').value) || 10 });
                if (questions.length < 3) { msg('الآيات دي مش كفاية لاختبار. ضيف سور أكتر.', true); return; }
                msg('');
                renderOut(data.map((d) => d.name));
            } finally { btn.disabled = false; }
        });
        function renderOut(names) {
            const st = students && students.find((s) => String(s.id) === $('mt-st').value);
            const name = st ? st.name : '';
            const phone = st ? ((st.report_to === 'student' ? [st.phone, st.guardian_phone, st.parent_phone] : [st.guardian_phone, st.parent_phone, st.phone]).find((x) => toWhatsApp(x)) || '') : '';
            $('mt-out').innerHTML = `<div class="mt-preview">${questions.map((x, i) => `<div class="mt-q"><p>${i + 1}) ${esc(x.q)}</p><ol>${x.options.map((op, j) => `<li class="${j === x.answer ? 'ok' : ''}">${esc(op)}</li>`).join('')}</ol></div>`).join('')}</div>
                <label class="mt-ans"><input type="checkbox" id="mt-withans"> ابعت الإجابات كمان (للمدرس / المراجعة)</label>
                <div class="mt-acts">
                    <button type="button" class="btn btn-primary" id="mt-play">🎮 العبه في الحصة</button>
                    <button type="button" class="btn" id="mt-copy">📋 انسخ الاختبار</button>
                    <a class="btn" id="mt-wa" target="_blank" rel="noopener" href="#">💬 ابعته واتساب</a>
                    <button type="button" class="btn btn-outline" id="mt-again">🔄 أسئلة تانية</button>
                </div>
                ${st ? `<div class="mt-acts"><button type="button" class="btn btn-primary" id="mt-portal">📲 ابعته لصفحة ${esc(firstName(name))} (يحلّه من الموبايل)</button></div>` : ''}`;
            const txt = () => testText(questions, { title, name, surahs: names, answers: $('mt-withans').checked });
            const upd = () => { $('mt-wa').href = waLink(txt(), phone); };
            upd();
            $('mt-withans').addEventListener('change', upd);
            $('mt-copy').addEventListener('click', async () => { if (await copyText(txt())) { $('mt-copy').textContent = '✓ اتنسخ'; toastOk('اتنسخ الاختبار'); setTimeout(() => { $('mt-copy').textContent = '📋 انسخ الاختبار'; }, 1800); } });
            $('mt-again').addEventListener('click', () => $('mt-make').click());
            $('mt-play').addEventListener('click', () => {
                ui.openGame({ title: `${title}${name ? ` — ${name}` : ''}`, template: 'quiz', subject: 'quran', content: { questions: questions.map((x) => ({ q: x.q, options: x.options, answer: x.answer })), quran: true } }, {});
            });
            // v53.4: الاختبار يتبعت لصفحة الطالب (رابط «حصصي») ويوصله تنبيه، ويحلّه تفاعلي من موبايله
            const pb = $('mt-portal');
            if (pb) pb.addEventListener('click', async () => {
                pb.disabled = true;
                try {
                    await api.studentPortal({ action: 'test_send', student_id: st.id, title: `${title}${names.length ? ` — ${names.slice(0, 3).join('، ')}` : ''}`.slice(0, 120), kind: 'quiz', questions: questions.map((x) => ({ q: x.q, options: x.options, answer: x.answer })) });
                    pb.textContent = '✓ اتبعت لصفحة الطالب';
                    try { window.dispatchEvent(new CustomEvent('tm:test-sent', { detail: { student_id: st.id } })); } catch (x) { /* تجاهل */ }
                    toastOk('اتبعت الاختبار لصفحة الطالب — هيوصله تنبيه لو مفعّل التنبيهات');
                } catch (e) { pb.disabled = false; ErrorHandler.showError(ErrorHandler.getErrorMessage(e)); }
            });
            const due = testDue(); if (due) dismissTest(due.key);
            try { window.tmTrack && window.tmTrack('monthly_test_made', { n: questions.length }); } catch (e) { /* تجاهل */ }
        }
    });
}

/** المواد التانية: لازم محتوى المادة يكون مرفوع، وبعدها المساعد يعمل الاختبار من الكتاب */
async function openSubjectTest(ui, api, o) {
    const now = new Date();
    const title = `اختبار شهر ${MONTHS[now.getMonth()]}`;
    const subj = subjectsLine() || 'مادتك';
    ui.modal(`📝 ${title}`, `<div class="mt-box">${o.extra || ''}<div id="mt-sub"><div class="loading">جاري التحميل...</div></div></div>`, async (m, close) => {
        if (o.wireExtra) o.wireExtra(m, close);
        const box = m.querySelector('#mt-sub');
        let books = [];
        try { const r = await api.listBooks(); books = ((r && r.books) || []).filter((b) => !b.status || /ready|done|indexed|complete/i.test(b.status)); } catch (e) { books = []; }
        if (!books.length) {
            box.innerHTML = `<p class="mt-help">عشان نعمل اختبار الشهر لـ <b>${esc(subj)}</b>، ارفع محتوى المادة اللي بتدرّسها (كتاب المنهج أو المذكرة PDF) في مكتبتك.</p>
                <p class="mt-help">بعد ما الكتاب يجهز، المساعد الذكي هيعمل الاختبار من محتواه على طول.</p>
                <div class="mt-acts"><a class="btn btn-primary" href="books.html?upload=1">📤 ارفع محتوى المادة</a></div>`;
            return;
        }
        box.innerHTML = `<p class="mt-help">المساعد الذكي هيعمل الاختبار من محتوى الكتاب اللي تختاره.</p>
            <div class="mt-row">
                <div class="form-group"><label for="mt-book">الكتاب</label><select id="mt-book">${books.map((b) => `<option value="${esc(b.id)}">${esc(b.title || b.name || 'كتاب')}</option>`).join('')}</select></div>
                <div class="form-group"><label for="mt-topic">الجزء (اختياري)</label><input id="mt-topic" placeholder="مثلًا: الوحدة التانية أو صفحات 20-40"></div>
                <div class="form-group mt-narrow"><label for="mt-n2">عدد الأسئلة</label><select id="mt-n2"><option>5</option><option selected>10</option><option>15</option></select></div>
            </div>
            <div class="mt-acts"><button type="button" class="btn btn-primary" id="mt-ai">✨ اعمل الاختبار</button><a class="btn btn-outline" href="books.html?upload=1">📤 ارفع كتاب تاني</a></div>
            <div id="mt-out2"></div>`;
        const $ = (id) => box.querySelector(`#${id}`);
        $('mt-ai').addEventListener('click', async () => {
            const btn = $('mt-ai'); if (btn.disabled) return;
            btn.disabled = true; $('mt-out2').innerHTML = '<p class="mt-help">المساعد بيكتب الأسئلة... (ممكن ياخد دقيقة)</p>';
            const topic = $('mt-topic').value.trim();
            const n = Number($('mt-n2').value) || 10;
            const question = `اعمل ${title} للطلاب من محتوى الكتاب${topic ? ` (الجزء: ${topic})` : ''}: ${n} أسئلة اختيار من متعدد، كل سؤال ليه 4 اختيارات (أ ب ج د)، وفي الآخر سطر "الإجابات" فيه رقم السؤال والحرف الصح. بدون مقدمة.`;
            try {
                const r = await api.askSources(question, { bookId: $('mt-book').value });
                const ans = String((r && r.answer) || '').replace(/\[\d+\]/g, '').trim();
                if (!ans) throw new Error('empty');
                $('mt-out2').innerHTML = `<div class="mt-ai">${esc(ans)}</div><div class="mt-acts"><button type="button" class="btn" id="mt-cp2">📋 انسخ الاختبار</button><a class="btn" target="_blank" rel="noopener" href="${waLink(`📝 ${title}\n\n${ans}`)}">💬 ابعته واتساب</a></div>
                    <div class="mt-row" style="align-items:flex-end"><div class="form-group"><label for="mt-st2">ابعته لصفحة طالب</label><select id="mt-st2"><option value="">اختار الطالب…</option></select></div><div class="mt-acts" style="margin:0 0 .75rem"><button type="button" class="btn btn-primary" id="mt-portal2">📲 ابعت</button></div></div>`;
                $('mt-cp2').addEventListener('click', async () => { if (await copyText(`📝 ${title}\n\n${ans}`)) { $('mt-cp2').textContent = '✓ اتنسخ'; } });
                // v53.4: الاختبار يتبعت لصفحة الطالب (رابط «حصصي»)
                (async () => {
                    let sts = o.students || null;
                    try { if (!sts) { const rr = await api.getAllStudents(100, 5); sts = ((Array.isArray(rr) ? rr : (rr && rr.students)) || []).filter((x) => !x.status || x.status === 'active'); } } catch (e2) { sts = []; }
                    const sel = $('mt-st2');
                    if (sel) { sel.innerHTML = '<option value="">اختار الطالب…</option>' + (sts || []).map((x) => `<option value="${esc(x.id)}">${esc(x.name || '')}</option>`).join(''); if (o.student) sel.value = o.student.id; }
                })();
                $('mt-portal2').addEventListener('click', async () => {
                    const sid = $('mt-st2').value;
                    if (!sid) { ErrorHandler.showError('اختار الطالب الأول'); return; }
                    const b2 = $('mt-portal2'); b2.disabled = true;
                    try {
                        await api.studentPortal({ action: 'test_send', student_id: sid, title: `${title}${topic ? ` — ${topic}` : ''}`.slice(0, 120), kind: 'text', text: ans });
                        b2.textContent = '✓ اتبعت'; toastOk('اتبعت الاختبار لصفحة الطالب');
                        try { window.dispatchEvent(new CustomEvent('tm:test-sent', { detail: { student_id: sid } })); } catch (x) { /* تجاهل */ }
                    } catch (e3) { b2.disabled = false; ErrorHandler.showError(ErrorHandler.getErrorMessage(e3)); }
                });
                const due = testDue(); if (due) dismissTest(due.key);
            } catch (e) {
                $('mt-out2').innerHTML = '<p class="mt-help" style="color:var(--danger,#B3261E)">مقدرناش نعمل الاختبار دلوقتي. جرّب تاني بعد شوية.</p>';
            } finally { btn.disabled = false; }
        });
    });
}

/** هل المدرس عنده القرآن ضمن مواده (للإعدادات) */
export const testKindLabel = () => (isQuranTeacher() ? 'من آيات المصحف تلقائيًا' : hasSubject('arabic') ? 'من كتب اللغة العربية اللي ترفعها' : 'من محتوى مادتك اللي ترفعه');
