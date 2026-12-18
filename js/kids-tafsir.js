/**
 * kids-tafsir.js — v48: كتاب «تفسير القرآن للأطفال» مقسم بالأجزاء
 *  الرئيسية: ٣٠ جزء ← الجزء: سوره (أو جزء من السورة) ← السورة: تعريف بسيط + كل آية ومعناها
 *  التنقل بالـ hash (#j=30&s=112) عشان زرار الرجوع يشتغل، والطالب يقدر يفتح لينك مباشر
 */
import { KIDS, JUZ_START, JUZ_NAMES, SURAH_NAMES, AYAHS } from './kids-tafsir-data.js?v=110';
import { surahTafsir, surahText } from './tafsir.js?v=110';
import { CARD_SURAHS } from './kids-cards-data.js?v=110';
import { promoHtml, withMyRef, captureRef } from './promo-line.js?v=110';
captureRef();

const ar = (n) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ayat = (n) => (n >= 3 && n <= 10 ? `${ar(n)} آيات` : `${ar(n)} آية`);
const COLORS = ['#F59E0B', '#10B981', '#3B82F6', '#EC4899', '#8B5CF6', '#EF4444', '#14B8A6', '#F97316'];
const LS = 'tm_kids_tafsir_v1';
const pref = (() => { try { return Object.assign({ fs: 1, last: null }, JSON.parse(localStorage.getItem(LS) || '{}')); } catch (e) { return { fs: 1, last: null }; } })();
const savePref = () => { try { localStorage.setItem(LS, JSON.stringify(pref)); } catch (e) { /* تجاهل */ } };

/** سور الجزء ← [{s, from, to}] */
export function juzSurahs(j) {
    const [s0, a0] = JUZ_START[j - 1];
    let s1; let a1;
    if (j === 30) { s1 = 114; a1 = AYAHS[113]; } else {
        const [ns, na] = JUZ_START[j];
        if (na === 1) { s1 = ns - 1; a1 = AYAHS[s1 - 1]; } else { s1 = ns; a1 = na - 1; }
    }
    const out = [];
    for (let s = s0; s <= s1; s++) out.push({ s, from: s === s0 ? a0 : 1, to: s === s1 ? a1 : AYAHS[s - 1] });
    return out;
}
/** الجزء اللي فيه أول السورة */
export const juzOfSurah = (s) => { let j = 1; for (let i = 0; i < 30; i++) { const [js, ja] = JUZ_START[i]; if (js < s || (js === s && ja === 1)) j = i + 1; } return j; };

function parseHash() {
    const h = new URLSearchParams(location.hash.replace(/^#/, ''));
    const j = Math.min(30, Math.max(0, parseInt(h.get('j'), 10) || 0));
    const s = Math.min(114, Math.max(0, parseInt(h.get('s'), 10) || 0));
    return { j, s };
}

export function mountKidsTafsir(root) {
    root.style.setProperty('--kt-fs', pref.fs);
    root.innerHTML = `
        <header class="kt-bar">
            <button type="button" class="kt-ib" data-a="back" aria-label="رجوع">‹</button>
            <button type="button" class="kt-brand" data-a="home"><span aria-hidden="true">🌟</span><b>تفسير القرآن للأطفال</b></button>
            <span class="kt-sp"></span>
            <button type="button" class="kt-ib" data-a="fs-" aria-label="تصغير الخط">ص-</button>
            <button type="button" class="kt-ib" data-a="fs+" aria-label="تكبير الخط">ك+</button>
            <button type="button" class="kt-ib kt-share" data-a="share" aria-label="انسخ لينك الصفحة دي"><span aria-hidden="true">🔗</span><span class="kt-hide-xs">شارك</span></button>
        </header>
        <main class="kt-main" data-main tabindex="-1"></main>
        <div class="kt-toast" data-toast hidden></div>`;
    const main = root.querySelector('[data-main]');
    const toast = (t) => { const el = root.querySelector('[data-toast]'); el.textContent = t; el.hidden = false; clearTimeout(el._t); el._t = setTimeout(() => { el.hidden = true; }, 1800); };

    function home() {
        document.title = 'تفسير القرآن للأطفال';
        const last = pref.last;
        main.innerHTML = `
            <section class="kt-hero">
                <div class="kt-hero-em" aria-hidden="true">📖✨</div>
                <h1>تفسير القرآن للأطفال</h1>
                <p>نعرف كل سورة: اسمها معناه إيه، بتتكلم عن إيه، ونتعلم منها إيه، ومعنى كل آية بكلام بسيط.</p>
                <div class="kt-hero-acts">
                    <a class="kt-btn kt-btn-main" href="#j=30">⭐ ابدأ بجزء عمّ</a>
                    <a class="kt-btn" href="kids-cards.html">🖼️ القرآن المصوّر (بالصور)</a>
                    <a class="kt-btn" href="kids-tafsir-en.html" lang="en">🌍 English version</a>
                    ${last && last.s ? `<a class="kt-btn" href="#j=${last.j}&s=${last.s}">↩️ كمّل: سورة ${esc(SURAH_NAMES[last.s - 1])}</a>` : ''}
                </div>
            </section>
            <h2 class="kt-h2">الأجزاء</h2>
            <div class="kt-juzs">${Array.from({ length: 30 }, (_, i) => {
                const j = i + 1;
                const list = juzSurahs(j);
                const names = list.map((x) => SURAH_NAMES[x.s - 1]);
                return `<a class="kt-juz" href="#j=${j}" style="--c:${COLORS[i % COLORS.length]}">
                    <span class="kt-jn">${ar(j)}</span>
                    <span class="kt-jt"><b>الجزء ${ar(j)}</b><small>${esc(JUZ_NAMES[i])}</small></span>
                    <span class="kt-js">${esc(names.length > 3 ? `${names.slice(0, 2).join('، ')} و${ar(names.length - 2)} سور كمان` : names.join('، '))}</span>
                </a>`;
            }).join('')}</div>
            ${foot()}`;
    }

    function juz(j) {
        document.title = `الجزء ${ar(j)} · تفسير القرآن للأطفال`;
        const list = juzSurahs(j);
        main.innerHTML = `
            <nav class="kt-crumbs"><a href="#">الأجزاء</a> › <b>الجزء ${ar(j)}</b></nav>
            <section class="kt-jhead" style="--c:${COLORS[(j - 1) % COLORS.length]}">
                <span class="kt-jn big">${ar(j)}</span>
                <div><h1>الجزء ${ar(j)}</h1><p>${esc(JUZ_NAMES[j - 1])} · ${ar(list.length)} ${list.length > 10 ? 'سورة' : list.length > 2 ? 'سور' : list.length === 2 ? 'سورتين' : 'سورة'}</p></div>
            </section>
            <div class="kt-surahs">${list.map((x, i) => {
                const k = KIDS[x.s - 1];
                const part = x.from !== 1 || x.to !== AYAHS[x.s - 1];
                return `<a class="kt-surah" href="#j=${j}&s=${x.s}" style="--c:${COLORS[(x.s + i) % COLORS.length]}">
                    <span class="kt-sem" aria-hidden="true">${k[4]}</span>
                    <span class="kt-st"><b>سورة ${esc(SURAH_NAMES[x.s - 1])}</b>
                        <small>${esc(k[1])} · ${part ? `الآيات ${ar(x.from)}–${ar(x.to)}` : ayat(AYAHS[x.s - 1])}</small></span>
                    <span class="kt-go" aria-hidden="true">‹</span>
                </a>`;
            }).join('')}</div>
            <div class="kt-pager">
                ${j > 1 ? `<a class="kt-btn" href="#j=${j - 1}">› الجزء ${ar(j - 1)}</a>` : '<span></span>'}
                ${j < 30 ? `<a class="kt-btn" href="#j=${j + 1}">الجزء ${ar(j + 1)} ‹</a>` : '<span></span>'}
            </div>
            ${foot()}`;
    }

    let tok = 0;
    async function surah(j, s) {
        if (!j) j = juzOfSurah(s);
        const parts = juzSurahs(j);
        let seg = parts.find((x) => x.s === s);
        if (!seg) { j = juzOfSurah(s); seg = juzSurahs(j).find((x) => x.s === s); }
        const k = KIDS[s - 1];
        const name = SURAH_NAMES[s - 1];
        pref.last = { j, s }; savePref();
        document.title = `سورة ${name} · تفسير القرآن للأطفال`;
        const whole = seg.from === 1 && seg.to === AYAHS[s - 1];
        // السورة اللي بعدها/قبلها (ممكن تكون في جزء تاني أو نفس السورة في الجزء اللي بعده)
        const idx = parts.findIndex((x) => x.s === s);
        const nextLink = idx >= 0 && idx < parts.length - 1 ? `#j=${j}&s=${parts[idx + 1].s}` : (j < 30 ? `#j=${j + 1}&s=${juzSurahs(j + 1)[0].s}` : '');
        const prevLink = idx > 0 ? `#j=${j}&s=${parts[idx - 1].s}` : (j > 1 ? `#j=${j - 1}&s=${juzSurahs(j - 1).slice(-1)[0].s}` : '');
        const nextName = nextLink ? SURAH_NAMES[Number(new URLSearchParams(nextLink.slice(1)).get('s')) - 1] : '';
        const prevName = prevLink ? SURAH_NAMES[Number(new URLSearchParams(prevLink.slice(1)).get('s')) - 1] : '';
        main.innerHTML = `
            <nav class="kt-crumbs"><a href="#">الأجزاء</a> › <a href="#j=${j}">الجزء ${ar(j)}</a> › <b>سورة ${esc(name)}</b></nav>
            <section class="kt-intro" style="--c:${COLORS[s % COLORS.length]}">
                <div class="kt-iem" aria-hidden="true">${k[4]}</div>
                <h1>سورة ${esc(name)}</h1>
                <div class="kt-tags"><span>${esc(k[1])}</span><span>${ayat(AYAHS[s - 1])}</span><span>رقمها ${ar(s)} في المصحف</span>${whole ? '' : `<span>هنا الآيات ${ar(seg.from)}–${ar(seg.to)}</span>`}</div>
                <div class="kt-box"><h3>🏷️ معنى اسمها</h3><p>${esc(k[0])}</p></div>
                <div class="kt-box"><h3>🔎 بتتكلم عن إيه؟</h3><p>${esc(k[2])}</p></div>
                <div class="kt-box"><h3>🌱 نتعلم منها</h3><ul>${k[3].map((l) => `<li>${esc(l)}</li>`).join('')}</ul></div>
                ${CARD_SURAHS.includes(s) ? `<a class="kt-btn kt-pics" href="kids-cards.html#s=${s}">🖼️ شوف السورة بالصور</a>` : ''}
            </section>
            <h2 class="kt-h2">الآيات ومعناها</h2>
            <div class="kt-ayahs" data-ayahs><div class="kt-load"><span class="kt-spin"></span> جاري تحميل الآيات…</div></div>
            <div class="kt-pager">
                ${prevLink ? `<a class="kt-btn" href="${prevLink}">› سورة ${esc(prevName)}</a>` : '<span></span>'}
                ${nextLink ? `<a class="kt-btn kt-btn-main" href="${nextLink}">سورة ${esc(nextName)} ‹</a>` : '<span></span>'}
            </div>
            ${foot()}`;
        const my = ++tok;
        const box = main.querySelector('[data-ayahs]');
        try {
            const [texts, tf] = await Promise.all([surahText(s), surahTafsir(s, 'muyassar')]);
            if (my !== tok) return;
            const basm = s !== 1 && s !== 9 && seg.from === 1;
            box.innerHTML = (basm ? '<div class="kt-basm">بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ</div>' : '') + texts.filter((t) => t.n >= seg.from && t.n <= seg.to).map((t) => {
                let tx = String(t.text || '');
                if (t.n === 1 && s !== 1 && s !== 9) { const w = tx.split(/\s+/); if (w.length > 4) tx = w.slice(4).join(' '); }
                return `<article class="kt-ay" id="a${t.n}">
                    <p class="kt-q">${esc(tx)} <span class="kt-num">﴿${ar(t.n)}﴾</span></p>
                    <p class="kt-m"><b>💡 المعنى:</b> ${esc(tf.get(t.n) || '—')}</p>
                </article>`;
            }).join('');
        } catch (e) {
            if (my !== tok) return;
            box.innerHTML = '<div class="kt-load">مقدرناش نجيب الآيات دلوقتي. اتأكد من النت وجرّب تاني.<br><button type="button" class="kt-btn" data-a="retry">حاول تاني</button></div>';
        }
    }

    function foot() {
        return `<footer class="kt-foot">معاني الآيات من «التفسير الميسر» — مجمع الملك فهد لطباعة المصحف الشريف. تعريف السور مكتوب بأسلوب مبسط للأطفال.</footer>${promoHtml()}`;
    }

    function route() {
        const { j, s } = parseHash();
        if (s) surah(j, s); else if (j) juz(j); else home();
        main.focus({ preventScroll: true });
        window.scrollTo(0, 0);
    }
    window.addEventListener('hashchange', route);
    root.addEventListener('click', async (e) => {
        const a = e.target.closest('[data-a]');
        if (!a) return;
        const act = a.dataset.a;
        if (act === 'home') location.hash = '';
        else if (act === 'retry') route();
        else if (act === 'back') {
            const { j, s } = parseHash();
            if (s) location.hash = `j=${j || juzOfSurah(s)}`;
            else if (j) location.hash = '';
            else if (history.length > 1 && document.referrer) history.back();
            else location.href = 'books.html';
        } else if (act === 'fs+' || act === 'fs-') {
            pref.fs = Math.max(0.85, Math.min(1.6, Math.round((pref.fs + (act === 'fs+' ? 0.15 : -0.15)) * 100) / 100));
            root.style.setProperty('--kt-fs', pref.fs); savePref();
        } else if (act === 'share') {
            const url = withMyRef(location.href);   // v53.11 (P0-5): اللينك فيه كود المدرس
            const { s } = parseHash();
            const text = s ? `تفسير سورة ${SURAH_NAMES[s - 1]} للأطفال 🌟\n${url}` : `تفسير القرآن للأطفال 🌟\n${url}`;
            try {
                if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ title: 'تفسير القرآن للأطفال', text, url }); return; }
            } catch (er) { /* المستخدم قفل المشاركة */ return; }
            try { await navigator.clipboard.writeText(text); toast('✓ اتنسخ اللينك، ابعته للطالب'); } catch (er) { toast(url); }
        }
    });
    route();
}
