/**
 * kids-cards.js — v49: كتاب «القرآن المصوّر للأطفال» (الفاتحة + جزء عمّ)
 * كل سورة لوحة ملوّنة: يافطة باسم السورة ← الآيات في ورقة قديمة ← «معنى السورة» كروت مرقّمة لكل آية برسمة ومعنى بسيط
 * ← «خلاصة السورة» و«ماذا نتعلم من السورة؟». تتطبع أو تتبعت لينك للطالب (من غير تسجيل دخول)
 */
import { CARDS, CARD_SURAHS } from './kids-cards-data.js?v=124';
import { KIDS, SURAH_NAMES, AYAHS } from './kids-tafsir-data.js?v=124';
import { surahText } from './tafsir.js?v=124';
import { imgFor } from './kids-img.js?v=124';
import { promoHtml, withMyRef, captureRef } from './promo-line.js?v=124';
captureRef();

/** صورة حقيقية للرسمة (ولو مش موجودة: الإيموجي) */
const pic = (em, cls = '') => { const u = imgFor(em); return u ? `<img class="kc-im ${cls}" src="${u}" alt="" loading="lazy" decoding="async" draggable="false">` : `<span class="kc-em ${cls}">${em}</span>`; };

const ar = (n) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ayat = (n) => (n >= 3 && n <= 10 ? `${ar(n)} آيات` : `${ar(n)} آية`);
const TONES = ['pink', 'lime', 'amber', 'green', 'violet', 'sky', 'peach', 'mint'];
const LS = 'tm_kids_cards_v1';
const pref = (() => { try { return Object.assign({ fs: 1, order: 'nas', last: 0 }, JSON.parse(localStorage.getItem(LS) || '{}')); } catch (e) { return { fs: 1, order: 'nas', last: 0 }; } })();
const savePref = () => { try { localStorage.setItem(LS, JSON.stringify(pref)); } catch (e) { /* تجاهل */ } };

/** ترتيب العرض: الفاتحة أول، وبعدها جزء عمّ من الناس (زي ما الأطفال بيحفظوا) أو من النبأ */
export const orderedSurahs = (order = pref.order) => [1, ...(order === 'naba' ? CARD_SURAHS.slice(1) : CARD_SURAHS.slice(1).reverse())];

function parseHash() {
    const s = parseInt(new URLSearchParams(location.hash.replace(/^#/, '')).get('s'), 10) || 0;
    return CARD_SURAHS.includes(s) ? s : 0;
}

export function mountKidsCards(root) {
    root.style.setProperty('--kc-fs', pref.fs);
    root.innerHTML = `
        <header class="kc-bar">
            <button type="button" class="kc-ib" data-a="back" aria-label="رجوع">‹</button>
            <button type="button" class="kc-brand" data-a="home"><span aria-hidden="true">🖼️</span><b>القرآن المصوّر للأطفال</b></button>
            <span class="kc-sp"></span>
            <a class="kc-ib kc-other" href="kids-tafsir.html" title="تفسير القرآن للأطفال بالأجزاء"><span aria-hidden="true">📖</span><span class="kc-hide-xs">بالأجزاء</span></a>
            <button type="button" class="kc-ib" data-a="fs-" aria-label="تصغير الخط">ص-</button>
            <button type="button" class="kc-ib" data-a="fs+" aria-label="تكبير الخط">ك+</button>
            <button type="button" class="kc-ib kc-print" data-a="print" aria-label="اطبع"><span aria-hidden="true">🖨️</span><span class="kc-hide-xs">اطبع</span></button>
            <button type="button" class="kc-ib" data-a="share" aria-label="انسخ لينك الصفحة"><span aria-hidden="true">🔗</span><span class="kc-hide-xs">شارك</span></button>
        </header>
        <main class="kc-main" data-main tabindex="-1"></main>
        <div class="kc-toast" data-toast hidden></div>`;
    const main = root.querySelector('[data-main]');
    const toast = (t) => { const el = root.querySelector('[data-toast]'); el.textContent = t; el.hidden = false; clearTimeout(el._t); el._t = setTimeout(() => { el.hidden = true; }, 1800); };

    function home() {
        document.title = 'القرآن المصوّر للأطفال';
        const list = orderedSurahs();
        main.innerHTML = `
            <section class="kc-hero">
                <span class="kc-deco kc-d1" aria-hidden="true">${pic('🌼')}</span><span class="kc-deco kc-d2" aria-hidden="true">${pic('🕌')}</span><span class="kc-deco kc-d3" aria-hidden="true">${pic('🌸')}</span>
                <div class="kc-sign kc-sign-sm"><b>القرآن المصوّر</b></div>
                <div class="kc-ribbon">معاني السور ببساطة للأطفال 🤍</div>
                <p>الفاتحة وجزء عمّ: كل آية ليها كارت برسمة ومعنى سهل، وفي الآخر خلاصة السورة ونتعلم منها إيه.</p>
                <div class="kc-hero-acts">
                    <a class="kc-btn kc-btn-main" href="#s=${list[1]}">⭐ ابدأ بسورة ${esc(SURAH_NAMES[list[1] - 1])}</a>
                    ${pref.last && CARD_SURAHS.includes(pref.last) ? `<a class="kc-btn" href="#s=${pref.last}">↩️ كمّل: سورة ${esc(SURAH_NAMES[pref.last - 1])}</a>` : ''}
                </div>
            </section>
            <div class="kc-listhead"><h2>السور</h2><button type="button" class="kc-chip" data-a="order">${pref.order === 'naba' ? '↕️ رتّب من الناس' : '↕️ رتّب من النبأ'}</button></div>
            <div class="kc-grid">${list.map((s, i) => `<a class="kc-tile t-${TONES[i % TONES.length]}" href="#s=${s}">
                <span class="kc-tem" aria-hidden="true">${pic(KIDS[s - 1][4])}</span>
                <span class="kc-tt"><b>سورة ${esc(SURAH_NAMES[s - 1])}</b><small>${ayat(AYAHS[s - 1])}</small></span>
            </a>`).join('')}</div>
            ${foot()}`;
    }

    let tok = 0;
    async function surah(s) {
        const k = KIDS[s - 1];
        const cards = CARDS[s];
        const name = SURAH_NAMES[s - 1];
        pref.last = s; savePref();
        document.title = `سورة ${name} · القرآن المصوّر للأطفال`;
        const list = orderedSurahs();
        const i = list.indexOf(s);
        const prev = i > 0 ? list[i - 1] : 0;
        const next = i < list.length - 1 ? list[i + 1] : 0;
        main.innerHTML = `
            <article class="kc-poster" aria-label="سورة ${esc(name)}">
                <span class="kc-deco kc-d2" aria-hidden="true">${pic('🕌')}</span>
                <span class="kc-deco kc-kid" aria-hidden="true">${pic('🧕')}</span>
                <div class="kc-sign"><b>سورة ${esc(name)}</b></div>
                <div class="kc-ribbon">معناها ببساطة للأطفال 🤍</div>
                <section class="kc-scroll" aria-label="آيات السورة">
                    ${s !== 1 && s !== 9 ? '<p class="kc-basm">بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ</p>' : ''}
                    <p class="kc-ayat" data-ayat><span class="kc-load"><span class="kc-spin"></span> جاري تحميل الآيات…</span></p>
                </section>
                <h2 class="kc-pill">🌼 معنى السورة</h2>
                <div class="kc-cards">${cards.map(([em, tx], j) => `<div class="kc-card t-${TONES[j % TONES.length]}">
                    <span class="kc-no">${ar(j + 1)}</span>
                    <span class="kc-pic" aria-hidden="true">${pic(em)}</span>
                    <p class="kc-say">${esc(tx)}</p>
                </div>`).join('')}</div>
                <div class="kc-bottom">
                    <section class="kc-sum"><h3 class="kc-tag">خلاصة السورة</h3><p>${esc(k[2])}</p><span class="kc-deco kc-boy" aria-hidden="true">${pic('👦')}${pic('📖', 'kc-im-sm')}</span></section>
                    <section class="kc-learn"><h3 class="kc-pill kc-pill-sm">ماذا نتعلم من السورة؟</h3><ul>${k[3].map((l) => `<li>${esc(l)}</li>`).join('')}</ul></section>
                </div>
                <p class="kc-meta">${esc(k[1])} · ${ayat(AYAHS[s - 1])} · معنى اسمها: ${esc(k[0].split(':').slice(1).join(':').trim() || k[0])}</p>
            </article>
            <div class="kc-pager">
                ${prev ? `<a class="kc-btn" href="#s=${prev}">› سورة ${esc(SURAH_NAMES[prev - 1])}</a>` : '<span></span>'}
                ${next ? `<a class="kc-btn kc-btn-main" href="#s=${next}">سورة ${esc(SURAH_NAMES[next - 1])} ‹</a>` : '<span></span>'}
            </div>
            ${foot()}`;
        const my = ++tok;
        const box = main.querySelector('[data-ayat]');
        try {
            const texts = await surahText(s);
            if (my !== tok) return;
            box.innerHTML = texts.map((t) => {
                let tx = String(t.text || '');
                if (t.n === 1 && s !== 1 && s !== 9) { const w = tx.split(/\s+/); if (w.length > 4) tx = w.slice(4).join(' '); }
                return `<span class="kc-ay">${esc(tx)} <span class="kc-n">${ar(t.n)}</span></span>`;
            }).join(' ');
        } catch (e) {
            if (my !== tok) return;
            box.innerHTML = '<span class="kc-load">مقدرناش نجيب الآيات دلوقتي. اتأكد من النت. <button type="button" class="kc-btn" data-a="retry">حاول تاني</button></span>';
        }
    }

    function foot() {
        return '<footer class="kc-foot">المعاني مبسطة للأطفال ومأخوذة من معنى «التفسير الميسر» — مجمع الملك فهد لطباعة المصحف الشريف.</footer>' + promoHtml();
    }

    function route() {
        const s = parseHash();
        if (s) surah(s); else home();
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
        else if (act === 'order') { pref.order = pref.order === 'naba' ? 'nas' : 'naba'; savePref(); home(); }
        else if (act === 'back') {
            if (parseHash()) location.hash = '';
            else if (history.length > 1 && document.referrer) history.back();
            else location.href = 'books.html';
        } else if (act === 'fs+' || act === 'fs-') {
            pref.fs = Math.max(0.85, Math.min(1.5, Math.round((pref.fs + (act === 'fs+' ? 0.12 : -0.12)) * 100) / 100));
            root.style.setProperty('--kc-fs', pref.fs); savePref();
        } else if (act === 'print') {
            try { window.print(); } catch (er) { /* تجاهل */ }
        } else if (act === 'share') {
            const s = parseHash();
            const url = withMyRef(location.href);   // v53.11 (P0-5): اللينك فيه كود المدرس
            const text = s ? `سورة ${SURAH_NAMES[s - 1]} بالصور للأطفال 🌼\n${url}` : `القرآن المصوّر للأطفال 🌼\n${url}`;
            try {
                if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ title: 'القرآن المصوّر للأطفال', text, url }); return; }
            } catch (er) { return; }
            try { await navigator.clipboard.writeText(text); toast('✓ اتنسخ اللينك، ابعته للطالب'); } catch (er) { toast(url); }
        }
    });
    route();
}
