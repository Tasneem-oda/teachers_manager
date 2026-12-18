/**
 * tajweed-reader.js — reader for the built-in tajweed books (v54 English, v104 French)
 *  Home: the books ← book: table of contents ← chapter: lesson + key points + "Check yourself" (tap to reveal)
 *  Hash routing (#b=kids&c=noon) so Back works and a teacher can send a direct link. No login needed.
 *  Every language has the same book + chapter ids, so the language button keeps the student on the same lesson.
 *  Usage: mountTajweed(root, { lang: 'fr', books: BOOKS })
 */
import { withMyRef, captureRef, promoHtmlEn, promoHtmlFr } from './promo-line.js?v=110';
captureRef();

/** Interface text per language. `page` = the page of that language (for the language button). */
const UI = {
    en: {
        page: 'tajweed-en.html', name: 'English', short: 'EN', colon: ': ', store: 'tm_tajweed_en_v1', promo: () => promoHtmlEn('book'),
        brand: 'Tajweed Books', homeTitle: 'Tajweed Books in English', siteTitle: 'Tajweed Books in English — Teachers Manager',
        heroText: 'Learn to recite the Quran beautifully, step by step — with clear explanations, examples from the Quran, and a quick check at the end of every lesson.',
        back: 'Back', smaller: 'Smaller text', bigger: 'Bigger text', print: 'Print', share: 'Share', shareAria: 'Copy the link to this page',
        cont: 'Continue', lessons: 'lessons', doneN: (n) => `${n} done`, doneMark: '✓ Done', notStarted: 'Not started', books: 'Books', crumbs: 'Breadcrumb',
        lesson: (i) => `Lesson ${i}`, lessonOf: (i, n) => `Lesson ${i} of ${n}`, keys: '⭐ Key points', check: '✅ Check yourself',
        finished: 'I finished this lesson', backToLessons: 'Back to the lessons', wellDone: '✓ Well done! Keep going',
        copied: '✓ Link copied — send it to your student', shareLesson: 'Tajweed lesson',
        more: '🎮 Practise with the English tajweed games in <b>Lesson games</b>.',
        foot: "Written for Teachers Manager in simple English. Rules follow the riwayah of Hafs 'an 'Asim.",
        other: 'Read in another language',
    },
    fr: {
        page: 'tajweed-fr.html', name: 'Français', short: 'FR', colon: '\u00a0: ', store: 'tm_tajweed_fr_v1', promo: () => promoHtmlFr(),
        brand: 'Livres de tajwid', homeTitle: 'Livres de tajwid en français', siteTitle: 'Livres de tajwid en français — Teachers Manager',
        heroText: 'Apprends à réciter le Coran avec beauté, pas à pas — avec des explications claires, des exemples du Coran et une petite vérification à la fin de chaque leçon.',
        back: 'Retour', smaller: 'Texte plus petit', bigger: 'Texte plus grand', print: 'Imprimer', share: 'Partager', shareAria: 'Copier le lien de cette page',
        cont: 'Continuer', lessons: 'leçons', doneN: (n) => `${n} terminée${n > 1 ? 's' : ''}`, doneMark: '✓ Terminée', notStarted: 'Pas commencée', books: 'Livres', crumbs: "Fil d'Ariane",
        lesson: (i) => `Leçon ${i}`, lessonOf: (i, n) => `Leçon ${i} sur ${n}`, keys: '⭐ Points clés', check: '✅ Vérifie tes connaissances',
        finished: "J'ai terminé cette leçon", backToLessons: 'Retour aux leçons', wellDone: '✓ Bravo\u00a0! Continue comme ça',
        copied: '✓ Lien copié — envoie-le à ton élève', shareLesson: 'Leçon de tajwid',
        more: '',
        foot: "Écrit pour Teachers Manager dans un français simple. Les règles suivent la lecture de Hafs d'après 'Asim.",
        other: 'Lire dans une autre langue',
    },
};

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** Arabic in plain-text fields (intro, keys, check) gets the Arabic font + RTL */
const arText = (s) => esc(s).replace(/([؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿][؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿\sً-ٰٟـ]*[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿])/g, '<span class="tj-ar" lang="ar" dir="rtl">$1</span>');

export function mountTajweed(root, { lang = 'en', books: BOOKS }) {
    const T = UI[lang] || UI.en;
    const bookById = (id) => BOOKS.find((b) => b.id === id) || null;
    const pref = (() => { try { return Object.assign({ fs: 1, done: {}, last: null }, JSON.parse(localStorage.getItem(T.store) || '{}')); } catch (e) { return { fs: 1, done: {}, last: null }; } })();
    const savePref = () => { try { localStorage.setItem(T.store, JSON.stringify(pref)); } catch (e) { /* ignore */ } };
    const parseHash = () => {
        const h = new URLSearchParams(location.hash.replace(/^#/, ''));
        const b = bookById(h.get('b') || '');
        const c = b ? b.chapters.find((x) => x.id === h.get('c')) || null : null;
        return { b, c };
    };
    /** Language button(s): the other languages. The href keeps the same lesson (#b=…&c=…) — refreshed on every route. */
    const others = Object.entries(UI).filter(([k]) => k !== lang);
    const langLinks = () => others.map(([k, o]) =>
        `<a class="kt-ib tj-lang" data-lang-link="${o.page}" href="${o.page}" hreflang="${k}" lang="${k}" aria-label="${esc(o.name)} — ${esc(T.other)}" title="${esc(o.name)}"><span aria-hidden="true">🌐</span><span>${o.short}</span></a>`).join('');
    const syncLangLinks = () => root.querySelectorAll('[data-lang-link]').forEach((a) => { a.href = a.dataset.langLink + location.hash; });

    root.style.setProperty('--kt-fs', pref.fs);
    root.innerHTML = `
        <header class="kt-bar tj-bar">
            <button type="button" class="kt-ib" data-a="back" aria-label="${esc(T.back)}">‹</button>
            <button type="button" class="kt-brand" data-a="home"><span aria-hidden="true">🎙️</span><b>${esc(T.brand)}</b></button>
            <span class="kt-sp"></span>
            ${langLinks()}
            <button type="button" class="kt-ib" data-a="fs-" aria-label="${esc(T.smaller)}">A-</button>
            <button type="button" class="kt-ib" data-a="fs+" aria-label="${esc(T.bigger)}">A+</button>
            <button type="button" class="kt-ib" data-a="print" aria-label="${esc(T.print)}"><span aria-hidden="true">🖨️</span><span class="kt-hide-xs">${esc(T.print)}</span></button>
            <button type="button" class="kt-ib" data-a="share" aria-label="${esc(T.shareAria)}"><span aria-hidden="true">🔗</span><span class="kt-hide-xs">${esc(T.share)}</span></button>
        </header>
        <main class="kt-main" data-main tabindex="-1"></main>
        <div class="kt-toast" data-toast role="status" aria-live="polite" hidden></div>`;
    const main = root.querySelector('[data-main]');
    const toast = (t) => { const el = root.querySelector('[data-toast]'); el.textContent = t; el.hidden = false; clearTimeout(el._t); el._t = setTimeout(() => { el.hidden = true; }, 2200); };
    const doneN = (b) => b.chapters.filter((c) => pref.done[`${b.id}:${c.id}`]).length;
    const foot = () => `<footer class="kt-foot">${esc(T.foot)}</footer>${T.promo()}`;

    function home() {
        document.title = T.siteTitle;
        const last = pref.last && bookById(pref.last.b);
        const lastC = last && last.chapters.find((c) => c.id === pref.last.c);
        main.innerHTML = `
            <section class="kt-hero tj-hero">
                <div class="kt-hero-em" aria-hidden="true">🎙️📘</div>
                <h1>${esc(T.homeTitle)}</h1>
                <p>${esc(T.heroText)}</p>
                ${lastC ? `<div class="kt-hero-acts"><a class="kt-btn kt-btn-main" href="#b=${last.id}&c=${lastC.id}">↩️ ${esc(T.cont)}${T.colon}${esc(lastC.title)}</a></div>` : ''}
            </section>
            <div class="tj-books">${BOOKS.map((b) => `
                <a class="tj-book" href="#b=${b.id}">
                    <span class="tj-cover" style="background:${b.cv}" aria-hidden="true">${b.em}</span>
                    <span class="tj-bt"><b>${esc(b.title)}</b><small>${esc(b.sub)}</small>
                        <span class="tj-prog"><span style="width:${Math.round((doneN(b) / b.chapters.length) * 100)}%"></span></span>
                        <small>${b.chapters.length} ${esc(T.lessons)} · ${esc(T.doneN(doneN(b)))}</small></span>
                </a>`).join('')}</div>
            ${T.more ? `<p class="tj-more">${T.more}</p>` : ''}
            ${foot()}`;
    }

    function book(b) {
        document.title = `${b.title} — ${T.brand}`;
        main.innerHTML = `
            <nav class="kt-crumbs" aria-label="${esc(T.crumbs)}"><a href="#">${esc(T.books)}</a> › <b>${esc(b.title)}</b></nav>
            <section class="kt-jhead tj-bhead" style="--c:#2E8DB0">
                <span class="tj-cover big" style="background:${b.cv}" aria-hidden="true">${b.em}</span>
                <div><h1>${esc(b.title)}</h1><p>${esc(b.sub)} · ${b.chapters.length} ${esc(T.lessons)}</p></div>
            </section>
            <ol class="tj-toc">${b.chapters.map((c, i) => `
                <li><a class="kt-surah" href="#b=${b.id}&c=${c.id}" style="--c:#2E8DB0">
                    <span class="kt-sem" aria-hidden="true">${c.em}</span>
                    <span class="kt-st"><b>${i + 1}. ${esc(c.title)}</b><small>${pref.done[`${b.id}:${c.id}`] ? esc(T.doneMark) : esc(T.notStarted)}</small></span>
                    <span class="kt-go" aria-hidden="true">›</span>
                </a></li>`).join('')}</ol>
            ${foot()}`;
    }

    function chapter(b, c) {
        const i = b.chapters.indexOf(c);
        const prev = b.chapters[i - 1];
        const next = b.chapters[i + 1];
        pref.last = { b: b.id, c: c.id }; savePref();
        document.title = `${c.title} — ${b.title}`;
        const done = !!pref.done[`${b.id}:${c.id}`];
        main.innerHTML = `
            <nav class="kt-crumbs" aria-label="${esc(T.crumbs)}"><a href="#">${esc(T.books)}</a> › <a href="#b=${b.id}">${esc(b.title)}</a> › <b>${esc(T.lesson(i + 1))}</b></nav>
            <article class="tj-ch">
                <header class="kt-intro tj-chead" style="--c:#2E8DB0">
                    <div class="kt-iem" aria-hidden="true">${c.em}</div>
                    <p class="tj-kicker">${esc(T.lessonOf(i + 1, b.chapters.length))}</p>
                    <h1>${esc(c.title)}</h1>
                    <p class="tj-intro">${arText(c.intro)}</p>
                </header>
                ${c.blocks.map((x) => `<section class="kt-box tj-block"><h2>${esc(x.h)}</h2>${x.html}</section>`).join('')}
                <section class="kt-box tj-keys"><h2>${esc(T.keys)}</h2><ul>${c.keys.map((k) => `<li>${arText(k)}</li>`).join('')}</ul></section>
                ${c.check && c.check.length ? `<section class="kt-box tj-check"><h2>${esc(T.check)}</h2>${c.check.map(([q, a]) => `
                    <details class="tj-q"><summary>${arText(q)}</summary><p>${arText(a)}</p></details>`).join('')}</section>` : ''}
                <label class="kt-toggle tj-done"><input type="checkbox" data-a="done" ${done ? 'checked' : ''}> ${esc(T.finished)}</label>
            </article>
            <div class="kt-pager">
                ${prev ? `<a class="kt-btn" href="#b=${b.id}&c=${prev.id}">‹ ${esc(prev.title)}</a>` : '<span></span>'}
                ${next ? `<a class="kt-btn kt-btn-main" href="#b=${b.id}&c=${next.id}">${esc(next.title)} ›</a>` : `<a class="kt-btn kt-btn-main" href="#b=${b.id}">${esc(T.backToLessons)}</a>`}
            </div>
            ${foot()}`;
    }

    function route() {
        const { b, c } = parseHash();
        if (b && c) chapter(b, c); else if (b) book(b); else home();
        syncLangLinks();
        main.focus({ preventScroll: true });
        window.scrollTo(0, 0);
    }
    window.addEventListener('hashchange', route);
    root.addEventListener('change', (e) => {
        if (!e.target.matches('[data-a="done"]')) return;
        const { b, c } = parseHash();
        if (!b || !c) return;
        const k = `${b.id}:${c.id}`;
        if (e.target.checked) pref.done[k] = 1; else delete pref.done[k];
        savePref();
        if (e.target.checked) toast(T.wellDone);
    });
    root.addEventListener('click', async (e) => {
        const a = e.target.closest('[data-a]');
        if (!a || a.matches('input')) return;
        const act = a.dataset.a;
        if (act === 'home') location.hash = '';
        else if (act === 'print') window.print();
        else if (act === 'back') {
            const { b, c } = parseHash();
            if (c) location.hash = `b=${b.id}`;
            else if (b) location.hash = '';
            else if (history.length > 1 && document.referrer) history.back();
            else location.href = 'books.html';
        } else if (act === 'fs+' || act === 'fs-') {
            pref.fs = Math.max(0.85, Math.min(1.6, Math.round((pref.fs + (act === 'fs+' ? 0.15 : -0.15)) * 100) / 100));
            root.style.setProperty('--kt-fs', pref.fs); savePref();
        } else if (act === 'share') {
            const url = withMyRef(location.href);
            const { b, c } = parseHash();
            const text = c ? `${T.shareLesson}${T.colon}${c.title} 🎙️\n${url}` : b ? `${b.title} 🎙️\n${url}` : `${T.homeTitle} 🎙️\n${url}`;
            try {
                if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ title: T.brand, text, url }); return; }
            } catch (er) { return; }
            try { await navigator.clipboard.writeText(text); toast(T.copied); } catch (er) { toast(url); }
        }
    });
    route();
}
