/**
 * onboarding.js - "خلّينا نجهّز حسابك في 3 خطوات" (الرئيسية)
 *
 * 1. أضف أول طالب   2. حدّد ميعاد أول حصة   3. سجّل أول حصة
 * v36: كارت واحد بيعرض الخطوة الجاية بس، ومفيش نافذة ترحيب.
 * كل خطوة بتتعلّم ✓ تلقائيًا من البيانات الفعلية (مش بإيد المستخدم).
 * بعد الثلاثة: رسالة احتفال مرة واحدة + اقتراحات اختيارية.
 */

import { api } from './api.js?v=117';
import { Formatters } from './utils.js?v=117';
import { openStudentAppointments } from './student-appointments.js?v=117';
import { setLessonsCount } from './guide.js?v=117';
import { requestPermission, pushHostSupported, PUSH_HOST_MSG } from './notifications.js?v=117';
import { pickerSupported, pickFromDevice } from './contacts-import.js?v=117';
import { teacherPhoneMissing, markTeacherPhoneAsked, saveTeacherPhone } from './teacher-phone.js?v=117';

const esc = (s) => Formatters.escapeHtml(s == null ? '' : String(s));
const SS = {
    get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { /* تجاهل */ } },
    del(k) { try { sessionStorage.removeItem(k); } catch (e) { /* تجاهل */ } }
};
const LS = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* تجاهل */ } }
};

function track(step) {
    // قياس خطوات البداية (Google Tag Manager موجود في كل الصفحات)
    try { (window.dataLayer = window.dataLayer || []).push({ event: 'onboarding_step', onboarding_step: step }); } catch (e) { /* تجاهل */ }
}

// ------------------------------------------------------------------ v92: ترتيب الخطوات حسب جهاز المدرس
//  - المتصفح يقدر يبعت إشعارات من غير تثبيت (أندرويد Chrome / الكمبيوتر): الإشعارات ← طالب ← التثبيت ← الموعد ← أول حصة
//  - مايقدرش (آيفون من Safari / متصفح جوه فيسبوك...): طالب ← التثبيت ← الإشعارات (من البرنامج المتثبّت) ← الموعد ← أول حصة
const ua = () => navigator.userAgent || '';
function env() {
    const ios = /iPhone|iPad|iPod/i.test(ua()) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const android = /Android/i.test(ua());
    const mobile = ios || android || /Mobile/i.test(ua());
    let standalone = false;
    try { standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch (e) { standalone = false; }
    const inApp = /FBAN|FBAV|FB_IAB|FBIOS|FB4A|Messenger|Instagram|musical_ly|TikTok|BytedanceWebview|trill|Snapchat|Line\/|LinkedInApp|Twitter/i.test(ua()) || (android && /; wv\)/i.test(ua()));
    const pushApi = typeof window !== 'undefined' && 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;
    const direct = !inApp && pushApi && !(ios && !standalone);
    return { ios, android, mobile, standalone, inApp, direct };
}
function installed() {
    try { if (window.tmInstall && window.tmInstall.isInstalled && window.tmInstall.isInstalled()) return true; } catch (e) { /* تجاهل */ }
    return env().standalone || LS.get('tm_pwa_installed') === '1';
}
/** خطوة التثبيت: على الموبايل دايمًا، وعلى الكمبيوتر بس لو المتصفح يقدر يثبّت. «بعدين» بتأجلها 7 أيام */
function installStep(e) {
    const later = Number(LS.get('tm_ob_install_later') || 0);
    const skippedNow = later && Date.now() - later < 7 * 86400000;
    const can = e.mobile || (window.tmInstall && window.tmInstall.canPromptNow && window.tmInstall.canPromptNow());
    const done = installed() || !can || skippedNow;
    return {
        key: 'install', done,
        title: e.inApp ? 'افتح البرنامج من المتصفح وثبّته' : 'ثبّت البرنامج على الموبايل',
        sub: e.inApp ? 'إنت فاتح من جوه فيسبوك/ماسنجر: افتحه من Chrome أو Safari عشان تثبّته ويوصلك التذكير.'
            : e.ios ? 'ثبّت البرنامج الأول عشان تقدر تفعّل التنبيهات. من Safari: زرار المشاركة ⬆︎ ← «إضافة إلى الشاشة الرئيسية»، وبعدها افتحه من الأيقونة.'
            : 'هيبقى أيقونة على الشاشة تفتح بضغطة، زي أي تطبيق.',
        cta: e.inApp ? (e.ios ? 'إزاي أفتحه من Safari' : 'افتح في Chrome') : 'ثبّت البرنامج', action: 'install', later: 'بعدين'
    };
}
/**
 * خطوة الإشعارات: خلصت لو الإذن «مسموح»، أو المدرس اختار يكمّل من غيرها (بتتحفظ على الجهاز)، أو الجهاز مايدعمهاش خالص.
 * v106: «بعدين» كانت بتأجّل يومين والخطوة ترجع تقفل الطريق — دلوقتي «كمّل من غير تنبيهات» بتعدّي الخطوة،
 * والتنبيهات تقدر تتفعّل بعدين من الجرس أو الإعدادات.
 */
const PUSH_SKIP = 'tm_ob_push_skip';
function notifPerm() {
    try { return 'Notification' in window ? Notification.permission : 'unsupported'; } catch (x) { return 'unsupported'; }
}
function pushStep(e) {
    const perm = notifPerm();
    const waitingInstall = !e.direct && !installed();   // آيفون: لسه مش متثبّت ← الخطوة دي بتيجي بعد التثبيت
    const skipped = LS.get(PUSH_SKIP) === '1' || Boolean(LS.get('tm_ob_push_later'));
    // v115 (P0-4): دومين الاختبار: سطر بدل زرار «فعّل» (OneSignal بيشتغل على الدومين الرسمي بس)
    if (!pushHostSupported() && !waitingInstall) {
        return { key: 'push', done: perm === 'granted' || skipped, title: 'فعّل تنبيهات الحصص', sub: PUSH_HOST_MSG, cta: '', action: 'push', later: 'كمّل من غير تنبيهات' };
    }
    return {
        key: 'push', done: perm === 'granted' || skipped || (perm === 'unsupported' && e.direct === false && installed()),
        title: perm === 'denied' ? 'التنبيهات مقفولة من المتصفح' : 'فعّل تنبيهات الحصص',
        sub: waitingInstall ? 'افتح البرنامج من الأيقونة اللي على الشاشة الرئيسية، ومن هناك فعّل التنبيهات.'
            : perm === 'denied' ? 'تقدر تفتحها من إعدادات المتصفح (علامة القفل جنب العنوان)، وتقدر تكمل من غيرها.'
            : 'هنفكرك قبل كل حصة، ونبعتلك تنبيه الصبح بحصص اليوم — حتى والبرنامج مقفول.',
        cta: waitingInstall ? (e.inApp ? 'افتح في المتصفح' : 'إزاي أثبّته') : perm === 'denied' ? 'جرّب تاني' : 'فعّل التنبيهات',
        action: waitingInstall ? 'install' : 'push', later: 'كمّل من غير تنبيهات'
    };
}

function stepsFrom(status) {
    const s = status || {};
    const schedTarget = s.student_without_schedule || s.first_student;
    const lessonTarget = s.student_with_schedule || s.first_student;
    const e = env();
    const student = {
        key: 'student', done: (Number(s.students) || 0) > 0,
        title: 'أضف طلابك',
        // v106: «من جهات الاتصال» بتفتح جهات الموبايل على طول (أندرويد Chrome). الأجهزة اللي مابتسمحش بكده
        // (آيفون/الكمبيوتر) بتشوف «كذا طالب مرة واحدة» بدل زرار بيوعد بحاجة ومايعملهاش
        sub: pickerSupported() ? 'اختارهم من جهات الاتصال مرة واحدة، أو ضيفهم واحد واحد.' : 'ضيف أول طالب بالاسم والمادة، أو اكتبهم كلهم مرة واحدة.',
        cta: 'أضف طالب', href: 'students.html?action=add&onboarding=1',
        alt: pickerSupported()
            ? { label: '📇 من جهات الاتصال', action: 'contacts' }
            : { label: 'كذا طالب مرة واحدة', href: 'students.html?action=bulk&onboarding=1' }
    };
    // v115 (P1-2): الإشعارات أول حاجة على كل الأجهزة. الآيفون محتاج يثبّت الأول عشان يقدر يفعّلها ← تثبيت ثم إشعارات ثم طالب
    const first = e.direct ? [pushStep(e), student, installStep(e)] : [installStep(e), pushStep(e), student];
    return [
        ...first,
        {
            key: 'schedule', done: (Number(s.schedules) || 0) > 0,
            title: 'حدّد ميعاد أول حصة',
            sub: 'اختار اليوم والساعة وهتظهر في جدولك وتذكيرك.',
            cta: 'حدّد الموعد', target: schedTarget, action: 'schedule'
        },
        {
            key: 'lesson', done: (Number(s.lessons) || 0) > 0,
            title: 'سجّل أول حصة',
            sub: 'ابدأ الحصة، واكتب اللي اتعمل، وبعدين احفظ. بياناتك بتتحفظ تلقائيًا.',
            cta: 'ابدأ أول حصة', target: lessonTarget, action: 'lesson'
        }
    ];
}

// v36: كارت خطوة واحدة بس (أول خطوة لسه ماتعملتش) بدل قايمة الخطوات ونافذة الترحيب
function checklistHtml(steps) {
    const doneCount = steps.filter((s) => s.done).length;
    const idx = steps.findIndex((s) => !s.done);
    const s = steps[idx];
    const n = idx + 1;
    return `<div class="ob-card ob-one" role="region" aria-label="خطوات البداية">
        <div class="ob-top">
            <span class="ob-count" aria-hidden="true">${doneCount} من ${steps.length}</span>
            <div class="ob-bar" role="progressbar" aria-valuenow="${doneCount}" aria-valuemin="0" aria-valuemax="${steps.length}" aria-label="${doneCount} من ${steps.length} خطوات خلصت"><span style="width:${Math.round(((doneCount) / steps.length) * 100)}%"></span></div>
        </div>
        <h3>الخطوة ${n} من ${steps.length} — ${esc(s.title)}</h3>
        <p>${esc(s.sub)}</p>
        <div class="ob-actions">
            ${s.cta ? `<button type="button" class="btn" data-ob-step="${idx}">${esc(s.cta)}</button>` : ''}
            ${s.alt ? (s.alt.href ? `<a class="btn btn-outline" href="${esc(s.alt.href)}">${esc(s.alt.label)}</a>`
                : `<button type="button" class="btn btn-outline" data-ob-alt="${esc(s.alt.action)}">${esc(s.alt.label)}</button>`) : ''}
            ${s.later ? `<button type="button" class="ob-later" data-ob-skip="${esc(s.key)}">${esc(s.later)}</button>` : '<button type="button" class="ob-later" data-ob-hide>مش دلوقتي</button>'}
        </div>
    </div>`;
}

/** v106: رسالة جوه الكارت نفسه (بدل نافذة) لو الإذن ماتاخدش */
function showPushNote(root, text) {
    const card = root.querySelector('.ob-one');
    if (!card) return;
    let note = card.querySelector('.ob-note');
    if (!note) {
        note = document.createElement('p');
        note.className = 'ob-note';
        note.setAttribute('role', 'status');
        card.querySelector('.ob-actions').before(note);
    }
    note.textContent = text;
}

// v106: «مش دلوقتي» بيصغّر الكارت لشريط صغير (مش بيخفي كل حاجة) والرئيسية بتظهر عادي
function miniHtml(steps) {
    const doneCount = steps.filter((s) => s.done).length;
    const s = steps.find((x) => !x.done) || steps[steps.length - 1];
    return `<div class="ob-mini" role="region" aria-label="خطوات البداية">
        <div class="ob-mini-txt"><strong>خطوات البداية: ${doneCount} من ${steps.length}</strong><span>الجاية: ${esc(s.title)}</span></div>
        <button type="button" class="btn btn-sm" data-ob-resume>كمّل</button>
    </div>`;
}

/** v106: الكارت متصغّر في الجلسة دي؟ (الرئيسية بتظهر كاملة ساعتها) */
export function onboardingCollapsed() { return SS.get('tm_ob_later') === '1'; }

/** v106: أسماء اختارها المدرس من جهات الاتصال في الرئيسية ← صفحة الطلاب بتحطها في الإضافة الجماعية */
export function takePickedContacts() {
    const raw = SS.get('tm_ct_picked');
    SS.del('tm_ct_picked');
    try { const a = JSON.parse(raw || '[]'); return Array.isArray(a) ? a.filter((c) => c && c.name) : []; } catch (e) { return []; }
}

function celebrationHtml(status) {
    const s = status || {};
    const st = s.student_with_schedule || s.first_student;
    return `<div class="ob-card ob-done" role="status">
        <div class="ob-party" aria-hidden="true">🎉</div>
        <h3>كده أنت بدأت تستخدم البرنامج فعليًا!</h3>
        <p>كل حصة تسجّلها بتبني ملف كامل للطالب: حضوره، مستواه، واجباته وحساب حصصه.</p>
        <div class="ob-next">
            <a href="students.html?action=bulk">➕ أضف باقي طلابك مرة واحدة</a>
            ${st ? `<a href="student.html?id=${encodeURIComponent(st.id)}#billing">💳 تابع حصص ودفع ${esc(st.name || 'طالب')}</a>` : ''}
            <a href="settings.html">🔔 فعّل تنبيهات الحصص</a>
        </div>
        ${teacherPhoneMissing() ? `<form class="ob-phone" data-ob-phone novalidate>
            <label for="ob-phone-in">رقم واتسابك <small>(اختياري)</small></label>
            <p class="ob-phone-why">عشان لو حصلت أي مشكلة في حسابك نوصلك بسرعة. مش هيظهر لحد.</p>
            <div class="ob-phone-row"><input type="tel" id="ob-phone-in" dir="ltr" inputmode="tel" autocomplete="tel" placeholder="01xxxxxxxxx"><button type="submit" class="btn btn-sm btn-outline">احفظ الرقم</button></div>
        </form>` : ''}
        <button type="button" class="btn btn-sm" data-ob-close>تمام، يلا بينا</button>
    </div>`;
}

/** v107: رقم واتساب المدرس (اختياري) — لو ماتكتبش في خطوة أول طالب، بيتسأل مرة واحدة في رسالة الإنجاز (js/teacher-phone.js) */
async function wirePhoneForm(root) {
    const form = root.querySelector('[data-ob-phone]');
    if (!form) return;
    markTeacherPhoneAsked();   // بيتسأل مرة واحدة بس، حتى لو سابه فاضي
    const input = form.querySelector('input');
    const ph = await import('./phone.js?v=117');
    const fe = await import('./field-errors.js?v=117');
    const field = ph.mountPhoneField(input);
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        fe.clearFieldError(input);
        const r = field ? field.check() : ph.phoneForSave(input.value);
        if (!input.value.trim() || !r.ok || !r.value) { fe.setFieldError(input, 'اكتب رقم واتساب صحيح', { after: input.closest('.ph-row') || input }); input.focus(); return; }
        const btn = form.querySelector('button[type="submit"]');
        btn.disabled = true; btn.textContent = 'جاري الحفظ...';
        try {
            await saveTeacherPhone(r.value);
            form.innerHTML = '<p class="ob-phone-ok" role="status">✓ اتحفظ رقمك</p>';
            track('teacher_phone');
        } catch (err) {
            btn.disabled = false; btn.textContent = 'احفظ الرقم';
            fe.setFieldError(input, 'مقدرناش نحفظه دلوقتي. جرّب تاني بعد شوية.', { after: input.closest('.ph-row') || input });
        }
    });
}

/**
 * @param {{root:HTMLElement, dashboardData?:object, teacherName?:string}} opts
 * @returns {Promise<{active:boolean, status?:object}>} active = الدليل ظاهر (الخطوات لسه مخلصتش)
 */
export async function renderOnboarding({ root, dashboardData = null, teacherName = '', onLayoutChange = null }) {
    if (!root) return { active: false };
    let status;
    try { status = await api.getOnboardingStatus(dashboardData); } catch (e) { root.innerHTML = ''; return { active: false }; }
    const steps = stepsFrom(status);
    setLessonsCount(status && status.lessons);
    // v92: المدرس اللي خلّص الأساسي (طالب + موعد + حصة) مايرجعلوش الكارت عشان الإشعارات/التثبيت — دول ليهم الشريط اللي تحت
    const coreDone = ['student', 'schedule', 'lesson'].every((k) => (steps.find((x) => x.key === k) || {}).done);
    const allDone = coreDone || steps.every((s) => s.done);

    // تتبع الخطوات اللي اتعملت لأول مرة
    const prev = (LS.get('tm_ob_state') || '').split(',');
    steps.forEach((s) => { if (s.done && !prev.includes(s.key)) track(s.key); });
    LS.set('tm_ob_state', steps.filter((s) => s.done).map((s) => s.key).join(','));

    if (allDone) {
        // مستخدم قديم عمره ما شاف الدليل: مفيش داعي لرسالة الاحتفال
        if (!LS.get('tm_ob_seen')) LS.set('tm_ob_celebrated', '1');
        if (LS.get('tm_ob_celebrated')) { root.innerHTML = ''; return { active: false, status }; }
        root.innerHTML = celebrationHtml(status);
        wirePhoneForm(root).catch(() => { /* الخانة اختيارية */ });
        track('all_done');
        root.querySelector('[data-ob-close]').addEventListener('click', () => { LS.set('tm_ob_celebrated', '1'); root.innerHTML = ''; try { window.dispatchEvent(new CustomEvent('tm:guide-free')); } catch (e) { /* تجاهل */ } });
        return { active: false, celebrating: true, status };
    }

    LS.set('tm_ob_seen', '1');
    const rerender = () => renderOnboarding({ root, dashboardData, teacherName, onLayoutChange }).catch(() => { /* تجاهل */ });
    // تصغير/فتح الكارت بيغيّر شكل الرئيسية كلها ← الصفحة بتعيد ترتيب نفسها (ولو مفيش، الكارت بس)
    const relayout = () => { if (onLayoutChange) onLayoutChange(); else rerender(); };
    if (onboardingCollapsed()) {
        root.innerHTML = miniHtml(steps);
        root.querySelector('[data-ob-resume]').addEventListener('click', () => { SS.del('tm_ob_later'); track('resume'); relayout(); });
        return { active: false, later: true, status };
    }

    root.innerHTML = checklistHtml(steps);
    const hideBtn = root.querySelector('[data-ob-hide]');
    if (hideBtn) hideBtn.addEventListener('click', () => {
        SS.set('tm_ob_later', '1');
        track('later');
        relayout();
        try { window.dispatchEvent(new CustomEvent('tm:guide-free')); } catch (e) { /* تجاهل */ }
    });
    const altBtn = root.querySelector('[data-ob-alt="contacts"]');
    if (altBtn) altBtn.addEventListener('click', async () => {
        // لازم تتفتح من الضغطة نفسها من غير أي انتظار قبلها (شرط المتصفح)
        let picked = [];
        try { picked = await pickFromDevice(); } catch (e) {
            if (e && e.name === 'AbortError') return;
            window.location.href = 'students.html?action=contacts&onboarding=1';   // مقدرناش نفتحها ← الطريقة اللي في صفحة الطلاب
            return;
        }
        if (!picked.length) return;   // قفل جهات الاتصال من غير ما يختار حد: يفضل مكانه
        SS.set('tm_ct_picked', JSON.stringify(picked.slice(0, 200)));
        track('contacts_picked');
        window.location.href = 'students.html?action=contacts&onboarding=1';
    });
    root.querySelectorAll('[data-ob-skip]').forEach((btn) => btn.addEventListener('click', () => {
        if (btn.dataset.obSkip === 'push') LS.set(PUSH_SKIP, '1');
        else LS.set('tm_ob_install_later', String(Date.now()));
        track(`${btn.dataset.obSkip}_later`);
        rerender();
    }));
    root.querySelectorAll('[data-ob-step]').forEach((btn) => btn.addEventListener('click', async () => {
        const step = steps[Number(btn.dataset.obStep)];
        if (!step) return;
        if (step.action === 'push') {
            // v106: الإذن بيتطلب من المتصفح على طول جوه الضغطة (من غير أي انتظار ولا نوافذ قبله)
            let perm = notifPerm();
            if (perm === 'default') {
                btn.disabled = true; btn.textContent = 'لحظة...';
                try {
                    perm = await new Promise((resolve) => {
                        let fin = false;
                        const done = (v) => { if (!fin) { fin = true; resolve(v || notifPerm()); } };
                        try {
                            const r = Notification.requestPermission(done);
                            if (r && typeof r.then === 'function') r.then(done, () => done(notifPerm()));
                        } catch (x) { done(notifPerm()); }
                    });
                } catch (x) { perm = notifPerm(); }
            }
            if (perm === 'granted') {
                track('push');
                rerender();
                // ربط الجهاز بحساب المدرس (OneSignal) في الخلفية — الإذن موجود فمفيش أي نافذة هتظهر
                requestPermission().catch(() => { /* هيتكمّل لوحده في الفتحة الجاية */ });
                return;
            }
            // v107: الإذن لسه default بعد الطلب = المتصفح ماعرضش السؤال أصلًا (مش إن المدرس رفض)
            const asked = notifPerm() !== 'default';
            showPushNote(root, perm === 'denied' && asked
                ? 'المتصفح رفض الإشعارات. تقدر تفتحها من إعدادات المتصفح (علامة القفل 🔒 جنب العنوان)، وتقدر تكمل من غيرها.'
                : perm === 'denied'
                    ? 'المتصفح ماعرضش طلب الإذن. جرّب «فعّل التنبيهات» تاني، أو فعّلها من إعدادات الموقع (علامة القفل 🔒 جنب العنوان)، وتقدر تكمل من غيرها.'
                    : 'مااخترتش «سماح». دوس «فعّل التنبيهات» تاني واختار «سماح»، أو كمّل من غيرها.');
            btn.disabled = false; btn.textContent = perm === 'denied' ? 'جرّب تاني' : 'فعّل التنبيهات';
            return;
        }
        if (step.action === 'install') {
            try {
                const ph = await import('./push-health.js?v=117');
                if (ph.devicePlatform().inApp) { ph.openInBrowser(); return; }
            } catch (e) { /* تجاهل */ }
            try {
                if (window.tmInstall) {
                    if (window.tmInstall.canPromptNow && window.tmInstall.canPromptNow()) await window.tmInstall.open();
                    else if (window.tmInstall.showHelp) window.tmInstall.showHelp();
                }
            } catch (e) { /* تجاهل */ }
            setTimeout(rerender, 1500);
            return;
        }
        if (step.href) { window.location.href = step.href; return; }
        if (!step.target) return;
        if (step.action === 'schedule') openStudentAppointments(step.target.id, step.target.name || '', { onboarding: true });
        else if (step.action === 'lesson') window.location.href = `lesson.html?student_id=${encodeURIComponent(step.target.id)}&onboarding=1`;
    }));
    if (!root.__obWired) {
        root.__obWired = true;
        window.addEventListener('tm:install-state', () => { if (root.querySelector('.ob-one')) rerender(); });
        document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && root.querySelector('.ob-one')) rerender(); });
    }
    return { active: true, status };
}
