/**
 * onboarding.js - "خلّينا نجهّز حسابك في 3 خطوات" (الرئيسية)
 *
 * 1. أضف أول طالب   2. حدّد ميعاد أول حصة   3. سجّل أول حصة
 * v36: كارت واحد بيعرض الخطوة الجاية بس، ومفيش نافذة ترحيب.
 * كل خطوة بتتعلّم ✓ تلقائيًا من البيانات الفعلية (مش بإيد المستخدم).
 * بعد الثلاثة: رسالة احتفال مرة واحدة + اقتراحات اختيارية.
 */

import { api } from './api.js?v=102';
import { Formatters } from './utils.js?v=102';
import { openStudentAppointments } from './student-appointments.js?v=102';
import { setLessonsCount } from './guide.js?v=102';
import { requestPermission } from './notifications.js?v=102';

const esc = (s) => Formatters.escapeHtml(s == null ? '' : String(s));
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
            : e.ios ? 'من Safari: زرار المشاركة ⬆︎ ← «إضافة إلى الشاشة الرئيسية». بعدها افتحه من الأيقونة.'
            : 'هيبقى أيقونة على الشاشة تفتح بضغطة، زي أي تطبيق.',
        cta: e.inApp ? (e.ios ? 'إزاي أفتحه من Safari' : 'افتح في Chrome') : 'ثبّت البرنامج', action: 'install', later: 'بعدين'
    };
}
/** خطوة الإشعارات: خلصت لو الإذن «مسموح»، أو المدرس اختار «بعدين» (يومين)، أو الجهاز مايدعمهاش خالص */
function pushStep(e) {
    let perm = 'unsupported';
    try { perm = 'Notification' in window ? Notification.permission : 'unsupported'; } catch (x) { perm = 'unsupported'; }
    const later = Number(LS.get('tm_ob_push_later') || 0);
    const skippedNow = later && Date.now() - later < 2 * 86400000;
    const waitingInstall = !e.direct && !installed();   // آيفون: لسه مش متثبّت ← الخطوة دي بتيجي بعد التثبيت
    return {
        key: 'push', done: perm === 'granted' || skippedNow || (perm === 'unsupported' && e.direct === false && installed()),
        title: perm === 'denied' ? 'التنبيهات مقفولة — افتحها' : 'فعّل تنبيهات الحصص',
        sub: waitingInstall ? 'افتح البرنامج من الأيقونة اللي على الشاشة الرئيسية، ومن هناك فعّل التنبيهات.'
            : perm === 'denied' ? 'التنبيهات اتقفلت قبل كده من المتصفح. هنوريك تفتحها إزاي في خطوتين.'
            : 'هنفكرك قبل كل حصة، ونبعتلك تنبيه الصبح بحصص اليوم — حتى والبرنامج مقفول.',
        cta: waitingInstall ? (e.inApp ? 'افتح في المتصفح' : 'إزاي أثبّته') : perm === 'denied' ? 'إزاي أفتحها' : 'فعّل التنبيهات',
        action: waitingInstall ? 'install' : 'push', later: 'بعدين'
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
        sub: 'ضيفهم كلهم مرة واحدة من جهات الاتصال، أو واحد واحد.',
        cta: 'أضف طالب', href: 'students.html?action=add&onboarding=1',
        alt: { label: '📇 من جهات الاتصال', href: 'students.html?action=contacts&onboarding=1' }
    };
    const first = e.direct ? [pushStep(e), student, installStep(e)] : [student, installStep(e), pushStep(e)];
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
            <button type="button" class="btn" data-ob-step="${idx}">${esc(s.cta)}</button>
            ${s.alt ? `<a class="btn btn-outline" href="${esc(s.alt.href)}">${esc(s.alt.label)}</a>` : ''}
            ${s.later ? `<button type="button" class="ob-later" data-ob-skip="${esc(s.key)}">${esc(s.later)}</button>` : '<button type="button" class="ob-later" data-ob-hide>مش دلوقتي</button>'}
        </div>
    </div>`;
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
        <button type="button" class="btn btn-sm" data-ob-close>تمام، يلا بينا</button>
    </div>`;
}

/**
 * @param {{root:HTMLElement, dashboardData?:object, teacherName?:string}} opts
 * @returns {Promise<{active:boolean, status?:object}>} active = الدليل ظاهر (الخطوات لسه مخلصتش)
 */
export async function renderOnboarding({ root, dashboardData = null, teacherName = '' }) {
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
        track('all_done');
        root.querySelector('[data-ob-close]').addEventListener('click', () => { LS.set('tm_ob_celebrated', '1'); root.innerHTML = ''; try { window.dispatchEvent(new CustomEvent('tm:guide-free')); } catch (e) { /* تجاهل */ } });
        return { active: false, celebrating: true, status };
    }

    LS.set('tm_ob_seen', '1');
    // v36: «مش دلوقتي» بيخفي الكارت في الجلسة دي بس
    let hiddenNow = false;
    try { hiddenNow = sessionStorage.getItem('tm_ob_later') === '1'; } catch (e) { /* تجاهل */ }
    if (hiddenNow) { root.innerHTML = ''; return { active: false, later: true, status }; }

    root.innerHTML = checklistHtml(steps);
    const hideBtn = root.querySelector('[data-ob-hide]');
    if (hideBtn) hideBtn.addEventListener('click', () => {
        try { sessionStorage.setItem('tm_ob_later', '1'); } catch (e) { /* تجاهل */ }
        root.innerHTML = '';
        try { window.dispatchEvent(new CustomEvent('tm:guide-free')); } catch (e) { /* تجاهل */ }
    });
    const rerender = () => renderOnboarding({ root, dashboardData, teacherName }).catch(() => { /* تجاهل */ });
    root.querySelectorAll('[data-ob-skip]').forEach((btn) => btn.addEventListener('click', () => {
        LS.set(btn.dataset.obSkip === 'push' ? 'tm_ob_push_later' : 'tm_ob_install_later', String(Date.now()));
        track(`${btn.dataset.obSkip}_later`);
        rerender();
    }));
    root.querySelectorAll('[data-ob-step]').forEach((btn) => btn.addEventListener('click', async () => {
        const step = steps[Number(btn.dataset.obStep)];
        if (!step) return;
        if (step.action === 'push') {
            btn.disabled = true; btn.textContent = 'لحظة...';
            try {
                // طلب الإذن لازم يحصل جوه الضغطة نفسها من غير أي انتظار قبله (الآيفون وبعض أندرويد بيرفضوه لو اتأخر)
                let perm = 'default';
                try { perm = Notification.permission; } catch (x) { perm = 'unsupported'; }
                if (perm === 'default') {
                    // requestPermission بيستنى مكتبة OneSignal لحد 10 ثواني بعد الإذن — إحنا نكمّل أول ما الإذن يتحدد
                    const rp = requestPermission();
                    await Promise.race([rp, new Promise((res) => {
                        const t0 = Date.now();
                        const iv = setInterval(() => {
                            let q = 'default';
                            try { q = Notification.permission; } catch (x) { q = 'unsupported'; }
                            if (q !== 'default' || Date.now() - t0 > 20000) { clearInterval(iv); res(); }
                        }, 200);
                    })]);
                }
                try { perm = Notification.permission; } catch (x) { /* تجاهل */ }
                // الإذن اتاخد ← الخطوة اللي بعدها تظهر فورًا، وفحص الاشتراك الحقيقي يكمّل في الخلفية
                if (perm === 'granted') rerender();
                const ph = await import('./push-health.js?v=102');
                let h = await ph.checkPushHealth({ waitSdkMs: 8000 });
                if (h.state !== 'subscribed' && h.state !== 'default') h = await ph.fixNow(h, requestPermission);
                if (h.state === 'subscribed') { track('push'); ph.confirmTestNotification(); }
                if (perm !== 'granted') rerender();
            } catch (e) { rerender(); }
            return;
        }
        if (step.action === 'install') {
            try {
                const ph = await import('./push-health.js?v=102');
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
