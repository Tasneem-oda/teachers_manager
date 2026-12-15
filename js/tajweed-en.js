/**
 * tajweed-en.js — v54: reader for the built-in English tajweed books
 *  Home: the books ← book: table of contents ← chapter: lesson + key points + "Check yourself" (tap to reveal)
 *  Hash routing (#b=kids&c=noon) so Back works and a teacher can send a direct link. No login needed.
 */
import { BOOKS, bookById } from './tajweed-en-data.js?v=102';
import { withMyRef, captureRef, promoHtmlEn } from './promo-line.js?v=102';
captureRef();

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** Arabic in plain-text fields (intro, keys, check) gets the Arabic font + RTL */
const arText = (s) => esc(s).replace(/([؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿][؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿\sً-ٰٟـ]*[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿])/g, '<span class="tj-ar" lang="ar" dir="rtl">$1</span>');
const LS = 'tm_tajweed_en_v1';
const pref = (() => { try { return Object.assign({ fs: 1, done: {}, last: null }, JSON.parse(localStorage.getItem(LS) || '{}')); } catch (e) { return { fs: 1, done: {}, last: null }; } })();
const savePref = () => { try { localStorage.setItem(LS, JSON.stringify(pref)); } catch (e) { /* ignore */ } };

function parseHash() {
    const h = new URLSearchParams(location.hash.replace(/^#/, ''));
    const b = bookById(h.get('b') || '');
    const c = b ? b.chapters.find((x) => x.id === h.get('c')) || null : null;
    return { b, c };
}

export function mountTajweedEn(root) {
    root.style.setProperty('--kt-fs', pref.fs);
    root.innerHTML = `
        <header class="kt-bar tj-bar">
            <button type="button" class="kt-ib" data-a="back" aria-label="Back">‹</button>
            <button type="button" class="kt-brand" data-a="home"><span aria-hidden="true">🎙️</span><b>Tajweed Books</b></button>
            <span class="kt-sp"></span>
            <button type="button" class="kt-ib" data-a="fs-" aria-label="Smaller text">A-</button>
            <button type="button" class="kt-ib" data-a="fs+" aria-label="Bigger text">A+</button>
            <button type="button" class="kt-ib" data-a="print" aria-label="Print"><span aria-hidden="true">🖨️</span><span class="kt-hide-xs">Print</span></button>
            <button type="button" class="kt-ib" data-a="share" aria-label="Copy the link to this page"><span aria-hidden="true">🔗</span><span class="kt-hide-xs">Share</span></button>
        </header>
        <main class="kt-main" data-main tabindex="-1"></main>
        <div class="kt-toast" data-toast role="status" aria-live="polite" hidden></div>`;
    const main = root.querySelector('[data-main]');
    const toast = (t) => { const el = root.querySelector('[data-toast]'); el.textContent = t; el.hidden = false; clearTimeout(el._t); el._t = setTimeout(() => { el.hidden = true; }, 2200); };
    const doneN = (b) => b.chapters.filter((c) => pref.done[`${b.id}:${c.id}`]).length;

    function home() {
        document.title = 'Tajweed Books in English — Teachers Manager';
        const last = pref.last && bookById(pref.last.b);
        const lastC = last && last.chapters.find((c) => c.id === pref.last.c);
        main.innerHTML = `
            <section class="kt-hero tj-hero">
                <div class="kt-hero-em" aria-hidden="true">🎙️📘</div>
                <h1>Tajweed Books in English</h1>
                <p>Learn to recite the Quran beautifully, step by step — with clear explanations, examples from the Quran, and a quick check at the end of every lesson.</p>
                ${lastC ? `<div class="kt-hero-acts"><a class="kt-btn kt-btn-main" href="#b=${last.id}&c=${lastC.id}">↩️ Continue: ${esc(lastC.title)}</a></div>` : ''}
            </section>
            <div class="tj-books">${BOOKS.map((b) => `
                <a class="tj-book" href="#b=${b.id}">
                    <span class="tj-cover" style="background:${b.cv}" aria-hidden="true">${b.em}</span>
                    <span class="tj-bt"><b>${esc(b.title)}</b><small>${esc(b.sub)}</small>
                        <span class="tj-prog"><span style="width:${Math.round((doneN(b) / b.chapters.length) * 100)}%"></span></span>
                        <small>${b.chapters.length} lessons · ${doneN(b)} done</small></span>
                </a>`).join('')}</div>
            <p class="tj-more">🎮 Practise with the English tajweed games in <b>Lesson games</b>.</p>
            ${foot()}`;
    }

    function book(b) {
        document.title = `${b.title} — Tajweed Books`;
        main.innerHTML = `
            <nav class="kt-crumbs" aria-label="Breadcrumb"><a href="#">Books</a> › <b>${esc(b.title)}</b></nav>
            <section class="kt-jhead tj-bhead" style="--c:#2E8DB0">
                <span class="tj-cover big" style="background:${b.cv}" aria-hidden="true">${b.em}</span>
                <div><h1>${esc(b.title)}</h1><p>${esc(b.sub)} · ${b.chapters.length} lessons</p></div>
            </section>
            <ol class="tj-toc">${b.chapters.map((c, i) => `
                <li><a class="kt-surah" href="#b=${b.id}&c=${c.id}" style="--c:#2E8DB0">
                    <span class="kt-sem" aria-hidden="true">${c.em}</span>
                    <span class="kt-st"><b>${i + 1}. ${esc(c.title)}</b><small>${pref.done[`${b.id}:${c.id}`] ? '✓ Done' : 'Not started'}</small></span>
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
            <nav class="kt-crumbs" aria-label="Breadcrumb"><a href="#">Books</a> › <a href="#b=${b.id}">${esc(b.title)}</a> › <b>Lesson ${i + 1}</b></nav>
            <article class="tj-ch">
                <header class="kt-intro tj-chead" style="--c:#2E8DB0">
                    <div class="kt-iem" aria-hidden="true">${c.em}</div>
                    <p class="tj-kicker">Lesson ${i + 1} of ${b.chapters.length}</p>
                    <h1>${esc(c.title)}</h1>
                    <p class="tj-intro">${arText(c.intro)}</p>
                </header>
                ${c.blocks.map((x) => `<section class="kt-box tj-block"><h2>${esc(x.h)}</h2>${x.html}</section>`).join('')}
                <section class="kt-box tj-keys"><h2>⭐ Key points</h2><ul>${c.keys.map((k) => `<li>${arText(k)}</li>`).join('')}</ul></section>
                ${c.check && c.check.length ? `<section class="kt-box tj-check"><h2>✅ Check yourself</h2>${c.check.map(([q, a]) => `
                    <details class="tj-q"><summary>${arText(q)}</summary><p>${arText(a)}</p></details>`).join('')}</section>` : ''}
                <label class="kt-toggle tj-done"><input type="checkbox" data-a="done" ${done ? 'checked' : ''}> I finished this lesson</label>
            </article>
            <div class="kt-pager">
                ${prev ? `<a class="kt-btn" href="#b=${b.id}&c=${prev.id}">‹ ${esc(prev.title)}</a>` : '<span></span>'}
                ${next ? `<a class="kt-btn kt-btn-main" href="#b=${b.id}&c=${next.id}">${esc(next.title)} ›</a>` : `<a class="kt-btn kt-btn-main" href="#b=${b.id}">Back to the lessons</a>`}
            </div>
            ${foot()}`;
    }

    function foot() {
        return `<footer class="kt-foot">Written for Teachers Manager in simple English. Rules follow the riwayah of Hafs 'an 'Asim.</footer>${promoHtmlEn('book')}`;
    }

    function route() {
        const { b, c } = parseHash();
        if (b && c) chapter(b, c); else if (b) book(b); else home();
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
        if (e.target.checked) toast('✓ Well done! Keep going');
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
            const text = c ? `Tajweed lesson: ${c.title} 🎙️\n${url}` : b ? `${b.title} 🎙️\n${url}` : `Tajweed Books in English 🎙️\n${url}`;
            try {
                if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ title: 'Tajweed Books', text, url }); return; }
            } catch (er) { return; }
            try { await navigator.clipboard.writeText(text); toast('✓ Link copied — send it to your student'); } catch (er) { toast(url); }
        }
    });
    route();
}
