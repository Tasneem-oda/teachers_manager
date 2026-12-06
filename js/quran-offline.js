/**
 * quran-offline.js — v53: المصحف كله + التفسير متحمّلين على الجهاز (للقراءة من غير نت)
 * ------------------------------------------------------------------
 * عشان مايأثرش على أداء البرنامج خالص:
 *  - التحميل نفسه في Web Worker (js/quran-offline-worker.js) بعيد عن الواجهة
 *  - مابيبدأش غير بعد ما الصفحة تخلص تحميل + المتصفح يبقى فاضي (requestIdleCallback) + ١٢ ثانية
 *  - مابيشتغلش في صفحات الحصة (lesson / group-lesson) ولا صفحات الدخول والتسجيل
 *  - تاب واحد بس بيحمّل (Web Locks)، وبيقف لما الصفحة تحمّل صفحة مصحف قدّام المستخدم (yield)
 *  - مابيحمّلش على باقة الموبايل ولا مع «توفير البيانات» إلا لو المستخدم طلب ده من إعدادات المصحف
 *  - لو خلص مرة، بيتأكد بس كل أسبوع (من غير تحميل غير اللي ناقص)
 */
(function () {
    'use strict';
    if (window.tmQuranOffline) return;
    const LS = 'tm_qoff_v1';
    const CELL = 'tm_qoff_cell';
    const OFF = 'tm_qoff_off';
    const WEEK = 7 * 864e5;
    const read = () => { try { return JSON.parse(localStorage.getItem(LS) || '{}') || {}; } catch (e) { return {}; } };
    const write = (o) => { try { localStorage.setItem(LS, JSON.stringify(o)); } catch (e) { /* تجاهل */ } };
    const flag = (k) => { try { return localStorage.getItem(k) === '1'; } catch (e) { return false; } };
    const setFlag = (k, v) => { try { if (v) localStorage.setItem(k, '1'); else localStorage.removeItem(k); } catch (e) { /* تجاهل */ } };

    const supported = typeof Worker === 'function' && typeof caches !== 'undefined' && typeof fetch === 'function' && 'serviceWorker' in navigator;
    let worker = null;
    let status = 'idle';   // idle | waiting-wifi | running | complete | stopped | nospace | off | unsupported
    const st = read();
    let progress = { done: st.done || 0, total: st.total || 0 };
    if (st.complete) status = 'complete';
    const listeners = new Set();
    const emit = () => listeners.forEach((fn) => { try { fn(api.state()); } catch (e) { /* تجاهل */ } });

    function onCellular() {
        const c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
        if (!c) return false;
        return !!c.saveData || c.type === 'cellular' || /(^|-)2g$/.test(c.effectiveType || '');
    }
    function currentTafsir() { try { return localStorage.getItem('tm_tafsir_v1') || 'muyassar'; } catch (e) { return 'muyassar'; } }
    function scriptBase() {
        const s = document.currentScript || document.querySelector('script[src*="quran-offline.js"]');
        const v = s && /[?&]v=(\d+)/.exec(s.src);
        return v ? `?v=${v[1]}` : '';
    }
    const VER = scriptBase();

    function spawn(force) {
        if (!supported) { status = 'unsupported'; emit(); return; }
        if (worker) return;
        if (flag(OFF) && !force) { status = 'off'; emit(); return; }
        if (!force && onCellular() && !flag(CELL)) { status = 'waiting-wifi'; emit(); return; }
        const go = () => {
            if (worker) return;
            // صفحة المصحف ممكن تتفتح لوحدها (من غير ما يعدّي على صفحات البرنامج): نتأكد إن الـ Service Worker متسجّل
            // عشان هو اللي بيرجّع المصحف من الجهاز (نفس sw.js ونفس التسجيل بتاع باقي البرنامج)
            try { navigator.serviceWorker.getRegistration().then((r) => r || navigator.serviceWorker.register('sw.js')).catch(() => {}); } catch (e) { /* تجاهل */ }
            try { worker = new Worker(`js/quran-offline-worker.js${VER}`); } catch (e) { status = 'unsupported'; emit(); return; }
            status = 'running'; emit();
            // ميطلبش إذن من المستخدم في كروم/إيدج (بيتوافق عليه لوحده للتطبيقات المثبّتة)؛ فايرفوكس بيسأل فمش بنطلبه هناك
            try { if (navigator.storage && navigator.storage.persist && !/firefox/i.test(navigator.userAgent)) navigator.storage.persist().catch(() => {}); } catch (e) { /* تجاهل */ }
            const tafsirs = Array.from(new Set(['muyassar', currentTafsir()]));
            return new Promise((resolve) => {
                worker.onmessage = (e) => {
                    const d = e.data || {};
                    if (d.type === 'progress') { progress = { done: d.done, total: d.total }; maybeSave(); emit(); return; }
                    if (d.type === 'complete') { progress = { done: d.total, total: d.total }; status = 'complete'; write({ complete: true, at: Date.now(), done: d.total, total: d.total, tafsirs }); }
                    else if (d.type === 'nospace') status = 'nospace';
                    else { status = 'stopped'; write({ ...read(), complete: false, done: d.done || progress.done, total: d.total || progress.total }); }
                    try { worker.terminate(); } catch (err) { /* تجاهل */ }
                    worker = null; emit(); resolve();
                };
                worker.onerror = () => { try { worker.terminate(); } catch (err) { /* تجاهل */ } worker = null; status = 'stopped'; emit(); resolve(); };
                worker.postMessage({ type: 'start', tafsirs });
            });
        };
        // تاب واحد بس يحمّل؛ الباقيين بيسيبوه
        if (navigator.locks && navigator.locks.request) navigator.locks.request('tm-quran-offline', { ifAvailable: true }, (lock) => (lock ? go() : null)).catch(() => {});
        else go();
    }
    let lastSave = 0;
    function maybeSave() {
        const now = Date.now();
        if (now - lastSave < 10000) return;
        lastSave = now;
        write({ ...read(), done: progress.done, total: progress.total });
    }

    function needsRun() {
        const s = read();
        if (!s.complete) return true;
        if (s.tafsirs && !s.tafsirs.includes(currentTafsir())) return true;   // اختار تفسير تاني: نحمّله هو كمان
        return Date.now() - (s.at || 0) > WEEK;   // تأكيد أسبوعي (لو المتصفح مسح حاجة)
    }

    function autoStart() {
        const path = location.pathname;
        if (/(^|\/)(lesson|group-lesson|login|signup|reset-password|index|privacy|terms)(\.html)?$/.test(path) || path === '/' ) return;
        if (!needsRun()) return;
        const later = () => setTimeout(() => {
            const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1000));
            idle(() => spawn(false), { timeout: 10000 });
        }, 12000);
        if (document.readyState === 'complete') later(); else window.addEventListener('load', later, { once: true });
    }

    const api = {
        state: () => ({ status, done: progress.done, total: progress.total, pct: progress.total ? Math.min(100, Math.floor((progress.done / progress.total) * 100)) : 0 }),
        onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
        /** الصفحة بتحمّل حاجة قدّام المستخدم: التحميل في الخلفية يستنى شوية */
        yield(ms) { if (worker) try { worker.postMessage({ type: 'yield', ms: ms || 1500 }); } catch (e) { /* تجاهل */ } },
        /** «حمّل دلوقتي» (حتى على الباقة) */
        startNow() { setFlag(OFF, false); setFlag(CELL, true); spawn(true); },
        stop() { setFlag(OFF, true); setFlag(CELL, false); if (worker) { try { worker.terminate(); } catch (e) { /* تجاهل */ } worker = null; } status = 'off'; emit(); },
        supported,
    };
    window.tmQuranOffline = api;
    if (supported) autoStart(); else status = 'unsupported';
})();
