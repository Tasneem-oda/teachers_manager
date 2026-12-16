/**
 * kids-tafsir-en.js — v54: "Quran Tafsir for Kids" in English (for English-speaking students)
 *  Home: 30 juz ← juz: its surahs ← surah: simple intro + every ayah in Arabic with its English meaning.
 *  Juz 'Amma and Al-Fatihah also show a picture for every ayah (same pictures as the Arabic picture book).
 *  Navigation by hash (#j=30&s=112) so Back works and a teacher can send a direct link. No login needed.
 *  Meanings: Saheeh International (api.alquran.cloud, cached on the device after the first visit).
 */
import { KIDS, AYAHS } from './kids-tafsir-data.js?v=103';
import { SURAH_EN, KIDS_EN, JUZ_NAMES_EN } from './kids-tafsir-en-data.js?v=103';
import { CARDS } from './kids-cards-data.js?v=103';
import { imgFor } from './kids-img.js?v=103';
import { juzSurahs, juzOfSurah } from './kids-tafsir.js?v=103';
import { surahText, surahTranslation } from './tafsir.js?v=103';
import { withMyRef, captureRef, promoHtmlEn } from './promo-line.js?v=103';
captureRef();

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const arNum = (n) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
const verses = (n) => `${n} ${n === 1 ? 'verse' : 'verses'}`;
const COLORS = ['#F59E0B', '#10B981', '#3B82F6', '#EC4899', '#8B5CF6', '#EF4444', '#14B8A6', '#F97316'];
const LS = 'tm_kids_tafsir_en_v1';
const pref = (() => { try { return Object.assign({ fs: 1, last: null, pics: true }, JSON.parse(localStorage.getItem(LS) || '{}')); } catch (e) { return { fs: 1, last: null, pics: true }; } })();
const savePref = () => { try { localStorage.setItem(LS, JSON.stringify(pref)); } catch (e) { /* ignore */ } };
const name = (s) => SURAH_EN[s - 1][0];
const place = (s) => (KIDS[s - 1][1] === 'مكية' ? 'Makki (revealed in Makkah)' : 'Madani (revealed in Madinah)');
const pic = (em) => { const u = imgFor(em); return u ? `<img class="kt-pic" src="${u}" alt="" loading="lazy" decoding="async" draggable="false">` : `<span class="kt-pic kt-pic-em">${em}</span>`; };

function parseHash() {
    const h = new URLSearchParams(location.hash.replace(/^#/, ''));
    const j = Math.min(30, Math.max(0, parseInt(h.get('j'), 10) || 0));
    const s = Math.min(114, Math.max(0, parseInt(h.get('s'), 10) || 0));
    return { j, s };
}

export function mountKidsTafsirEn(root) {
    root.style.setProperty('--kt-fs', pref.fs);
    root.innerHTML = `
        <header class="kt-bar">
            <button type="button" class="kt-ib" data-a="back" aria-label="Back">‹</button>
            <button type="button" class="kt-brand" data-a="home"><span aria-hidden="true">🌟</span><b>Quran Tafsir for Kids</b></button>
            <span class="kt-sp"></span>
            <a class="kt-ib" href="kids-tafsir.html" lang="ar" title="النسخة العربية">عربي</a>
            <button type="button" class="kt-ib" data-a="fs-" aria-label="Smaller text">A-</button>
            <button type="button" class="kt-ib" data-a="fs+" aria-label="Bigger text">A+</button>
            <button type="button" class="kt-ib" data-a="print" aria-label="Print"><span aria-hidden="true">🖨️</span><span class="kt-hide-xs">Print</span></button>
            <button type="button" class="kt-ib kt-share" data-a="share" aria-label="Copy the link to this page"><span aria-hidden="true">🔗</span><span class="kt-hide-xs">Share</span></button>
        </header>
        <main class="kt-main" data-main tabindex="-1"></main>
        <div class="kt-toast" data-toast role="status" aria-live="polite" hidden></div>`;
    const main = root.querySelector('[data-main]');
    const toast = (t) => { const el = root.querySelector('[data-toast]'); el.textContent = t; el.hidden = false; clearTimeout(el._t); el._t = setTimeout(() => { el.hidden = true; }, 2200); };

    function home() {
        document.title = 'Quran Tafsir for Kids — Teachers Manager';
        const last = pref.last;
        main.innerHTML = `
            <section class="kt-hero">
                <div class="kt-hero-em" aria-hidden="true">📖✨</div>
                <h1>Quran Tafsir for Kids</h1>
                <p>Get to know every surah: what its name means, what it talks about, what we learn from it — and the meaning of every verse in simple English.</p>
                <div class="kt-hero-acts">
                    <a class="kt-btn kt-btn-main" href="#j=30">⭐ Start with Juz 'Amma</a>
                    <a class="kt-btn" href="#j=1&s=1">🌙 Al-Fatihah</a>
                    ${last && last.s ? `<a class="kt-btn" href="#j=${last.j}&s=${last.s}">↩️ Continue: Surah ${esc(name(last.s))}</a>` : ''}
                </div>
            </section>
            <h2 class="kt-h2">The 30 Parts (Juz)</h2>
            <div class="kt-juzs">${Array.from({ length: 30 }, (_, i) => {
                const j = i + 1;
                const list = juzSurahs(j);
                const names = list.map((x) => name(x.s));
                return `<a class="kt-juz" href="#j=${j}" style="--c:${COLORS[i % COLORS.length]}">
                    <span class="kt-jn">${j}</span>
                    <span class="kt-jt"><b>Juz ${j}</b><small>${esc(JUZ_NAMES_EN[i])}</small></span>
                    <span class="kt-js">${esc(names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : names.join(', '))}</span>
                </a>`;
            }).join('')}</div>
            ${foot()}`;
    }

    function juz(j) {
        document.title = `Juz ${j} · Quran Tafsir for Kids`;
        const list = juzSurahs(j);
        main.innerHTML = `
            <nav class="kt-crumbs" aria-label="Breadcrumb"><a href="#">All parts</a> › <b>Juz ${j}</b></nav>
            <section class="kt-jhead" style="--c:${COLORS[(j - 1) % COLORS.length]}">
                <span class="kt-jn big">${j}</span>
                <div><h1>Juz ${j}</h1><p>${esc(JUZ_NAMES_EN[j - 1])} · ${list.length} ${list.length === 1 ? 'surah' : 'surahs'}</p></div>
            </section>
            <div class="kt-surahs">${list.map((x, i) => {
                const part = x.from !== 1 || x.to !== AYAHS[x.s - 1];
                return `<a class="kt-surah" href="#j=${j}&s=${x.s}" style="--c:${COLORS[(x.s + i) % COLORS.length]}">
                    <span class="kt-sem" aria-hidden="true">${KIDS[x.s - 1][4]}</span>
                    <span class="kt-st"><b>Surah ${esc(name(x.s))}</b>
                        <small>${esc(SURAH_EN[x.s - 1][1].split(' — ')[0])} · ${part ? `verses ${x.from}–${x.to}` : verses(AYAHS[x.s - 1])}</small></span>
                    <span class="kt-go" aria-hidden="true">›</span>
                </a>`;
            }).join('')}</div>
            <div class="kt-pager">
                ${j > 1 ? `<a class="kt-btn" href="#j=${j - 1}">‹ Juz ${j - 1}</a>` : '<span></span>'}
                ${j < 30 ? `<a class="kt-btn" href="#j=${j + 1}">Juz ${j + 1} ›</a>` : '<span></span>'}
            </div>
            ${foot()}`;
    }

    let tok = 0;
    async function surah(j, s) {
        if (!j) j = juzOfSurah(s);
        let parts = juzSurahs(j);
        let seg = parts.find((x) => x.s === s);
        if (!seg) { j = juzOfSurah(s); parts = juzSurahs(j); seg = parts.find((x) => x.s === s); }
        const k = KIDS_EN[s - 1];
        pref.last = { j, s }; savePref();
        document.title = `Surah ${name(s)} · Quran Tafsir for Kids`;
        const whole = seg.from === 1 && seg.to === AYAHS[s - 1];
        const idx = parts.findIndex((x) => x.s === s);
        const nextLink = idx >= 0 && idx < parts.length - 1 ? `#j=${j}&s=${parts[idx + 1].s}` : (j < 30 ? `#j=${j + 1}&s=${juzSurahs(j + 1)[0].s}` : '');
        const prevLink = idx > 0 ? `#j=${j}&s=${parts[idx - 1].s}` : (j > 1 ? `#j=${j - 1}&s=${juzSurahs(j - 1).slice(-1)[0].s}` : '');
        const sOf = (l) => Number(new URLSearchParams(l.slice(1)).get('s'));
        const cards = CARDS[s];
        main.innerHTML = `
            <nav class="kt-crumbs" aria-label="Breadcrumb"><a href="#">All parts</a> › <a href="#j=${j}">Juz ${j}</a> › <b>Surah ${esc(name(s))}</b></nav>
            <section class="kt-intro" style="--c:${COLORS[s % COLORS.length]}">
                <div class="kt-iem" aria-hidden="true">${KIDS[s - 1][4]}</div>
                <h1>Surah ${esc(name(s))}</h1>
                <div class="kt-tags"><span>${esc(place(s))}</span><span>${verses(AYAHS[s - 1])}</span><span>Surah number ${s}</span>${whole ? '' : `<span>Here: verses ${seg.from}–${seg.to}</span>`}</div>
                <div class="kt-box"><h3>🏷️ What does its name mean?</h3><p>${esc(k[0])}</p></div>
                <div class="kt-box"><h3>🔎 What is it about?</h3><p>${esc(k[1])}</p></div>
                <div class="kt-box"><h3>🌱 What do we learn?</h3><ul>${k[2].map((l) => `<li>${esc(l)}</li>`).join('')}</ul></div>
            </section>
            <h2 class="kt-h2">The verses and their meaning</h2>
            ${cards ? `<label class="kt-toggle"><input type="checkbox" data-a="pics" ${pref.pics ? 'checked' : ''}> Show pictures</label>` : ''}
            <div class="kt-ayahs" data-ayahs><div class="kt-load"><span class="kt-spin"></span> Loading the verses…</div></div>
            <div class="kt-pager">
                ${prevLink ? `<a class="kt-btn" href="${prevLink}">‹ Surah ${esc(name(sOf(prevLink)))}</a>` : '<span></span>'}
                ${nextLink ? `<a class="kt-btn kt-btn-main" href="${nextLink}">Surah ${esc(name(sOf(nextLink)))} ›</a>` : '<span></span>'}
            </div>
            ${foot()}`;
        const my = ++tok;
        const box = main.querySelector('[data-ayahs]');
        try {
            const [texts, tr] = await Promise.all([surahText(s), surahTranslation(s, 'en.sahih')]);
            if (my !== tok) return;
            const basm = s !== 1 && s !== 9 && seg.from === 1;
            box.innerHTML = (basm ? '<div class="kt-basm" lang="ar" dir="rtl">بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ</div><p class="kt-basm-en">In the name of Allah, the Most Gracious, the Most Merciful</p>' : '') + texts.filter((t) => t.n >= seg.from && t.n <= seg.to).map((t) => {
                let tx = String(t.text || '');
                if (t.n === 1 && s !== 1 && s !== 9) { const w = tx.split(/\s+/); if (w.length > 4) tx = w.slice(4).join(' '); }
                const card = cards && cards[t.n - 1];
                return `<article class="kt-ay${card ? ' kt-ay-pic' : ''}" id="a${t.n}">
                    ${card ? `<div class="kt-ay-art" aria-hidden="true">${pic(card[0])}</div>` : ''}
                    <div class="kt-ay-body">
                        <p class="kt-q" lang="ar" dir="rtl">${esc(tx)} <span class="kt-num">﴿${arNum(t.n)}﴾</span></p>
                        <p class="kt-m"><b>💡 Verse ${t.n}:</b> ${esc(tr.get(t.n) || '—')}</p>
                    </div>
                </article>`;
            }).join('');
        } catch (e) {
            if (my !== tok) return;
            box.innerHTML = '<div class="kt-load">We couldn\'t load the verses right now. Check your internet connection and try again.<br><button type="button" class="kt-btn" data-a="retry">Try again</button></div>';
        }
    }

    function foot() {
        return `<footer class="kt-foot">Verse meanings: Saheeh International translation. Surah introductions are written in simple English for children.</footer>${promoHtmlEn('book')}`;
    }

    function route() {
        const { j, s } = parseHash();
        if (s) surah(j, s); else if (j) juz(j); else home();
        main.focus({ preventScroll: true });
        window.scrollTo(0, 0);
    }
    window.addEventListener('hashchange', route);
    root.addEventListener('change', (e) => {
        if (e.target.matches('[data-a="pics"]')) { pref.pics = e.target.checked; savePref(); root.classList.toggle('kt-nopics', !pref.pics); }
    });
    root.classList.toggle('kt-nopics', !pref.pics);
    root.addEventListener('click', async (e) => {
        const a = e.target.closest('[data-a]');
        if (!a || a.matches('input')) return;
        const act = a.dataset.a;
        if (act === 'home') location.hash = '';
        else if (act === 'retry') route();
        else if (act === 'print') window.print();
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
            const url = withMyRef(location.href);
            const { s } = parseHash();
            const text = s ? `Surah ${name(s)} explained for kids 🌟\n${url}` : `Quran Tafsir for Kids 🌟\n${url}`;
            try {
                if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ title: 'Quran Tafsir for Kids', text, url }); return; }
            } catch (er) { return; }
            try { await navigator.clipboard.writeText(text); toast('✓ Link copied — send it to your student'); } catch (er) { toast(url); }
        }
    });
    route();
}
