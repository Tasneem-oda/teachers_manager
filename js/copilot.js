/**
 * copilot.js — v92: «المساعد الذكي» 🦉 — المساعد الوحيد في التطبيق (اتدمج فيه مساعد الحصة)
 *
 * المدرس بيكتب أو بيسجّل صوت: «ضيفلي طالب اسمه أحمد…»، «سجّل حصة النهارده لمريم…»، «مين لسه مادفعش؟»
 * الأمان:
 *  - السيرفر (n8n: copilot) بيفهم الطلب بس ويرجّع «اقتراح». مفيش أي كتابة في الداتابيز من المساعد نفسه.
 *  - أي إضافة/تسجيل بتظهر ككارت، والمدرس لازم يضغط «تأكيد» — وبعدها التنفيذ بيحصل بنفس دوال التطبيق
 *    العادية (نفس التحقق ونفس حدود الباقة ونفس الصلاحيات). مفيش مسح خالص من المساعد.
 *  - الأرقام (الفلوس/المستحق/الجدول) بتتحسب من الداتابيز أو بنفس حسابات التطبيق — مش من الموديل.
 * الدمج: نفس المساعد في كل الصفحات. جوه الحصة الشات بتاع الحصة هو نفسه المساعد (نفس البومة ونفس الاسم)،
 *  وأي أمر للتطبيق بيتكتب فيه (ضيف طالب/دفعة/مين مادفعش/جدولي…) بيتنفذ هنا (runInline).
 *  وبره الحصة: الطلبات التعليمية لطالب معيّن (أسئلة/تحضير/شرح) بتروح لمساعد الطالب بذاكرته (delegate).
 */
import { api } from './api.js?v=93';
import { CONFIG } from './config.js?v=93';
import { icon } from './icons.js?v=93';
import { ErrorHandler, uuidv4 } from './utils.js?v=93';
import { track } from './track.js?v=93';

const MAX_REC_MS = 60000;
const HISTORY_KEY = 'tm_copilot_hist_v1';
const SEEN_KEY = 'tm_copilot_seen';
const SUBJECT_WORDS = [
    [/قران|قرآن|تحفيظ|تجويد/, 'quran'], [/انجليزي|إنجليزي|english/i, 'english'], [/عربي|نحو|لغه عربيه|لغة عربية/, 'arabic'],
    [/رياضيات|ماث|math|جبر|هندسه|هندسة/i, 'math'], [/علوم|فيزياء|كيمياء|احياء|أحياء|science/i, 'science'], [/برمجه|برمجة|programming|كود/i, 'programming']
];
const PAGES = {
    dashboard: 'dashboard.html', students: 'students.html', schedule: 'schedule.html', groups: 'groups.html', settings: 'settings.html',
    subscription: 'subscription.html', books: 'books.html', games: 'games.html', add_student: 'students.html?action=add', contacts: 'students.html?action=contacts&from=copilot'
};
const PAGE_LABEL = { dashboard: 'الرئيسية', students: 'الطلاب', schedule: 'الجدول', groups: 'المجموعات', settings: 'الإعدادات', subscription: 'الاشتراك', books: 'الكتب', games: 'الألعاب', income: 'فلوس الشهر', add_student: 'إضافة طالب', contacts: 'الإضافة من جهات الاتصال' };
const SUGGEST = ['ضيف طالب جديد اسمه …', 'سجّل حصة النهارده لـ …', 'مين لسه مادفعش؟', 'دخلي الأسبوع ده كام؟', 'جدولي بكرة', 'آخر حصة لـ … كانت إيه؟', 'حضّرلي حصة … الجاية'];
export const OWL = 'assets/assistant/owl-face-96.png';
export const OWL_BIG = 'assets/assistant/owl-192.png';
const LESSON_PAGES = /^(lesson|group-lesson)$/;
const RATE_AR = { excellent: 'ممتاز', very_good: 'جيد جدًا', good: 'جيد', fair: 'مقبول', poor: 'ضعيف' };
const ATT_AR = { present: 'حضر', absent_excused: 'غاب بعذر', absent_unexcused: 'غاب من غير عذر' };
const MODE_AR = { per_lesson: 'بالحصة', monthly: 'شهري', hourly: 'بالساعة' };

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = (t) => String(t || '').replace(/[ً-ْـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim().toLowerCase();
const t12 = (t) => { const [h, m] = String(t || '0:0').split(':').map(Number); return `${h % 12 || 12}:${String(m || 0).padStart(2, '0')} ${h < 12 ? 'ص' : 'م'}`; };
const money = (n) => `${(Math.round(Number(n) * 100) / 100).toLocaleString('en-US')} جنيه`;
const page = () => (location.pathname.split('/').pop() || 'dashboard').replace(/\.html$/, '') || 'dashboard';

let root = null;
let state = { open: false, busy: false, history: [], quota: null, rec: null, target: null, inline: false };

/** المادة: كلمة معروفة ← رمزها. غير كده ← مادة المدرس الافتراضية، والنص (زي «تالتة إعدادي») بيتحط جنب الاسم */
export function mapSubject(text, fallback) {
    const t = norm(text);
    if (t) for (const [re, code] of SUBJECT_WORDS) if (re.test(t)) return { code, extra: '' };
    return { code: fallback || 'other', extra: String(text || '').trim() };
}
function teacherSubject() {
    try {
        const prof = JSON.parse(localStorage.getItem('user_profile') || 'null') || {};
        return localStorage.getItem('tm_teacher_subject') || prof.subject || (prof.teacher && prof.teacher.subject) || '';
    } catch (e) { return ''; }
}

// ------------------------------------------------------------------ الواجهة
function css() {
    if (document.getElementById('cp-css')) return;
    const st = document.createElement('style');
    st.id = 'cp-css';
    st.textContent = `
.cp-fab{position:fixed;z-index:885;left:14px;bottom:calc(66px + env(safe-area-inset-bottom));display:inline-flex;align-items:center;gap:.4rem;height:46px;padding:0 1rem 0 .3rem;border:0;border-radius:999px;background:linear-gradient(135deg,#6C3FC5,#9B5DE5);color:#fff;font:inherit;font-weight:800;font-size:.9rem;box-shadow:0 8px 22px rgba(108,63,197,.35);cursor:pointer}
.cp-fab:hover{transform:translateY(-1px)}.cp-fab .cp-new{width:8px;height:8px;border-radius:50%;background:#FFD166;box-shadow:0 0 0 3px rgba(255,209,102,.35)}
.cp-owl{width:38px;height:38px;border-radius:50%;background:#fff;object-fit:contain;flex:none;box-shadow:0 0 0 2px rgba(255,255,255,.6)}
.cp-head .cp-owl{width:34px;height:34px;box-shadow:0 0 0 2px #E4D8FA}
.cp-hello{display:flex;gap:.6rem;align-items:flex-end;align-self:flex-end;max-width:94%}.cp-hello img{width:64px;height:64px;object-fit:contain;flex:none}
@media (max-width:768px){.cp-fab{bottom:calc(122px + env(safe-area-inset-bottom));height:44px;font-size:.84rem}.cp-owl{width:36px;height:36px}}
.cp-panel{position:fixed;z-index:1150;left:16px;bottom:16px;width:min(410px,calc(100vw - 24px));height:min(640px,calc(100vh - 32px));background:var(--card-bg,#fff);color:var(--text-color,#2B2A28);border:1px solid var(--border,#E6E1EC);border-radius:20px;box-shadow:0 24px 60px rgba(30,20,45,.28);display:flex;flex-direction:column;overflow:hidden;direction:rtl}
@media (max-width:768px){.cp-panel{left:0;right:0;bottom:0;width:100vw;height:calc(100dvh - 40px);border-radius:20px 20px 0 0}}
.cp-head{display:flex;align-items:center;gap:.5rem;padding:.8rem 1rem;border-bottom:1px solid var(--border,#E6E1EC);background:linear-gradient(135deg,#F5F0FF,#FFF)}
.cp-head h3{margin:0;font-size:1rem;flex:1}.cp-q{font-size:.72rem;font-weight:700;color:#6C3FC5;background:#EFE7FF;border-radius:999px;padding:.15rem .55rem;white-space:nowrap}
.cp-x{border:0;background:transparent;cursor:pointer;color:inherit;padding:.3rem;border-radius:8px}
.cp-body{flex:1;overflow-y:auto;padding:.9rem;display:flex;flex-direction:column;gap:.6rem;overscroll-behavior:contain}
.cp-msg{max-width:88%;padding:.6rem .8rem;border-radius:14px;line-height:1.65;font-size:.92rem;white-space:pre-line;word-break:break-word}
.cp-me{align-self:flex-start;background:#6C3FC5;color:#fff;border-bottom-right-radius:4px}
.cp-bot{align-self:flex-end;background:var(--bg-light,#F6F4F9);border-bottom-left-radius:4px}
.cp-err{align-self:flex-end;background:#FFF4E5;color:#8A4B00}
.cp-chips{display:flex;flex-wrap:wrap;gap:.4rem;align-self:flex-end;max-width:100%}
.cp-chip{border:1px solid #D9CCF5;background:#fff;color:#5A33A8;border-radius:999px;padding:.35rem .75rem;font:inherit;font-size:.82rem;cursor:pointer}
.cp-chip:hover{background:#F5F0FF}
.cp-card{align-self:stretch;border:1px solid #D9CCF5;border-radius:16px;padding:.8rem .9rem;background:#fff;box-shadow:0 4px 14px rgba(108,63,197,.08)}
.cp-card h4{margin:0 0 .45rem;font-size:.95rem}.cp-card dl{margin:0;display:grid;grid-template-columns:auto 1fr;gap:.25rem .6rem;font-size:.88rem}.cp-card dt{color:#7A7287}.cp-card dd{margin:0;font-weight:600}
.cp-card .cp-item{border-top:1px dashed #E6E1EC;padding-top:.5rem;margin-top:.5rem}.cp-card .cp-item:first-of-type{border:0;padding:0;margin:0}
.cp-card input,.cp-card select,.cp-card textarea{width:100%;font:inherit;font-size:.88rem;padding:.35rem .5rem;border:1px solid #D9CCF5;border-radius:8px;background:#fff;color:inherit;box-sizing:border-box}
.cp-card textarea{min-height:56px;resize:vertical}
.cp-acts{display:flex;gap:.45rem;margin-top:.7rem;flex-wrap:wrap}.cp-acts .btn{flex:1;min-width:90px}
.cp-warn{font-size:.8rem;color:#A15C00;margin-top:.35rem}
.cp-done{color:#1E7B4C;font-weight:700;font-size:.88rem;margin-top:.4rem}
.cp-typing{align-self:flex-end;display:inline-flex;gap:4px;padding:.7rem .9rem;background:var(--bg-light,#F6F4F9);border-radius:14px}.cp-typing i{width:7px;height:7px;border-radius:50%;background:#9B8FB0;animation:cpDot 1s infinite}.cp-typing i:nth-child(2){animation-delay:.15s}.cp-typing i:nth-child(3){animation-delay:.3s}
@keyframes cpDot{0%,80%,100%{opacity:.3;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}
.cp-foot{border-top:1px solid var(--border,#E6E1EC);padding:.6rem;display:flex;gap:.45rem;align-items:flex-end;background:var(--card-bg,#fff);padding-bottom:calc(.6rem + env(safe-area-inset-bottom))}
.cp-in{flex:1;resize:none;max-height:120px;min-height:42px;font:inherit;font-size:.95rem;padding:.55rem .75rem;border:1px solid #D9CCF5;border-radius:14px;background:#fff;color:inherit}
.cp-ib{width:42px;height:42px;flex:none;border:0;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;background:#EFE7FF;color:#6C3FC5}
.cp-send{background:#6C3FC5;color:#fff}.cp-ib:disabled{opacity:.5;cursor:default}
.cp-mic.rec{background:#E53935;color:#fff;animation:cpPulse 1.2s infinite}@keyframes cpPulse{0%{box-shadow:0 0 0 0 rgba(229,57,53,.5)}100%{box-shadow:0 0 0 12px rgba(229,57,53,0)}}
.cp-rec-bar{font-size:.8rem;color:#E53935;font-weight:700;padding:0 .3rem .3rem}
.cp-hint{font-size:.78rem;color:#7A7287;text-align:center;margin:.2rem 0 0}
`;
    document.head.appendChild(st);
}

function el(html) { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstElementChild; }
function body() { return state.target || (root && root.querySelector('.cp-body')); }
function scroll() { const b = body(); if (b) b.scrollTop = b.scrollHeight; }
function addMsg(text, who = 'bot') {
    const k = state.inlineCls || { me: 'ai-chat-bubble role-user', bot: 'ai-chat-bubble role-assistant', err: 'ai-chat-bubble role-error' };
    const m = state.inline
        ? el(`<div class="${who === 'me' ? k.me : who === 'err' ? k.err : k.bot}" style="white-space:pre-line"></div>`)
        : el(`<div class="cp-msg ${who === 'me' ? 'cp-me' : who === 'err' ? 'cp-err' : 'cp-bot'}"></div>`);
    m.textContent = text;
    body().appendChild(m);
    scroll();
    return m;
}
function addNode(node) { body().appendChild(node); scroll(); return node; }
function chips(list, onPick) {
    const c = el('<div class="cp-chips"></div>');
    list.forEach((t) => {
        const b = el('<button type="button" class="cp-chip"></button>');
        b.textContent = t;
        b.addEventListener('click', () => onPick(t, c));
        c.appendChild(b);
    });
    return addNode(c);
}
function quotaText(q) {
    if (!q) return '';
    if (q.tier === 'free') return q.left > 0 ? `${q.left} أوامر مجانية` : 'خلصت التجربة';
    return `${q.left} من ${q.limit} النهارده`;
}
function setQuota(q) { if (!q) return; state.quota = q; const n = root && root.querySelector('.cp-q'); if (n) n.textContent = quotaText(q); }
function pushHist(role, text) {
    state.history.push({ role, text: String(text || '').slice(0, 700) });
    state.history = state.history.slice(-6);
    try { sessionStorage.setItem(HISTORY_KEY, JSON.stringify(state.history)); } catch (e) { /* تجاهل */ }
}

export function mountCopilot() {
    if (document.querySelector('.cp-fab')) return;
    if (CONFIG.COPILOT && CONFIG.COPILOT.ENABLED === false) return;
    css();
    window.tmOpenCopilot = openCopilot;
    if (LESSON_PAGES.test(page())) return;   // جوه الحصة: زرار المساعد بتاع الحصة هو نفس المساعد (مايبقاش فيه اتنين)
    let seen = false;
    try { seen = !!localStorage.getItem(SEEN_KEY); } catch (e) { /* تجاهل */ }
    const fab = el(`<button type="button" class="cp-fab" aria-label="المساعد الذكي"><img class="cp-owl" src="${OWL}" alt="" width="38" height="38"><span>المساعد</span>${seen ? '' : '<i class="cp-new" aria-hidden="true"></i>'}</button>`);
    fab.addEventListener('click', () => openCopilot());
    document.body.appendChild(fab);
}

export function openCopilot(prefill = '') {
    if (state.open && root) { if (prefill) setInput(prefill); return; }
    css();
    state.open = true;
    try { localStorage.setItem(SEEN_KEY, '1'); } catch (e) { /* تجاهل */ }
    const dot = document.querySelector('.cp-fab .cp-new'); if (dot) dot.remove();
    try { state.history = JSON.parse(sessionStorage.getItem(HISTORY_KEY) || '[]').slice(-6); } catch (e) { state.history = []; }
    const canRec = !!(window.MediaRecorder && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
    root = el(`<div class="cp-panel" role="dialog" aria-modal="false" aria-label="المساعد الذكي">
        <div class="cp-head"><img class="cp-owl" src="${OWL}" alt="" width="34" height="34"><h3>المساعد الذكي</h3><span class="cp-q"></span>
            <button type="button" class="cp-x" aria-label="قفل">${icon('x', { size: 18 })}</button></div>
        <div class="cp-body" aria-live="polite"></div>
        <div class="cp-rec-bar" hidden></div>
        <div class="cp-foot">
            <textarea class="cp-in" rows="1" maxlength="1200" placeholder="اسأل أو اطلب… أو سجّل صوت" aria-label="اكتب طلبك"></textarea>
            ${canRec ? `<button type="button" class="cp-ib cp-mic" aria-label="سجّل صوت">${icon('mic', { size: 18 })}</button>` : ''}
            <button type="button" class="cp-ib cp-send" aria-label="ابعت">${icon('send', { size: 18 })}</button>
        </div>
    </div>`);
    document.body.appendChild(root);
    root.querySelector('.cp-x').addEventListener('click', closeCopilot);
    const input = root.querySelector('.cp-in');
    input.addEventListener('input', () => { input.style.height = 'auto'; input.style.height = Math.min(120, input.scrollHeight) + 'px'; });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendText(); } });
    root.querySelector('.cp-send').addEventListener('click', sendText);
    const mic = root.querySelector('.cp-mic');
    if (mic) mic.addEventListener('click', toggleRec);
    document.addEventListener('keydown', onEsc);
    welcome();
    if (prefill) setInput(prefill);
    else setTimeout(() => { try { if (matchMedia('(min-width: 769px)').matches) input.focus(); } catch (e) { /* تجاهل */ } }, 50);
    try { track('copilot_opened', { page: page() }); } catch (e) { /* تجاهل */ }
    api.copilot({ mode: 'status' }).then((r) => setQuota(r && r.quota)).catch(() => { /* تجاهل */ });
}
function onEsc(e) { if (e.key === 'Escape' && state.open && !document.querySelector('.modal.active, .tm-sheet')) closeCopilot(); }
export function closeCopilot() {
    stopRec(true);
    state.open = false;
    document.removeEventListener('keydown', onEsc);
    if (root) root.remove();
    root = null;
}
function setInput(t) { const i = root.querySelector('.cp-in'); i.value = t; i.focus(); try { i.setSelectionRange(t.length, t.length); } catch (e) { /* تجاهل */ } }

function welcome() {
    const isNew = (() => { try { return !localStorage.getItem('tm_has_student') && !localStorage.getItem('tm_has_lesson'); } catch (e) { return false; } })();
    const hello = el(`<div class="cp-hello"><img src="${OWL_BIG}" alt="" width="64" height="64"></div>`);
    const m = el('<div class="cp-msg cp-bot"></div>');
    m.textContent = isNew
        ? 'أهلاً 👋 أنا المساعد الذكي — اسألني في أي حاجة تخص طلابك أو حصصك أو البرنامج.\nقولّي بالكلام أو بالصوت: أضيف طلابك ومواعيدهم، أسجّل الحصص وأجهّز التقرير، أقولك مين مادفعش ودخلك كام، وأحضّرلك الحصة.\nابدأ مثلاً: «ضيفلي طالب اسمه أحمد، حصته الحد والأربع الساعة 5 بـ 150»'
        : 'أهلاً 👋 اسألني عن أي طالب، أو قولّي أعمل إيه — اكتب أو سجّل صوت 🎙️';
    hello.appendChild(m);
    addNode(hello);
    chips(SUGGEST, (t, c) => {
        if (t.includes('…')) { setInput(t.replace(' …', ' ').replace('…', '')); return; }
        c.remove(); send(t);
    });
}

// ------------------------------------------------------------------ الإرسال
function sendText() {
    const i = root.querySelector('.cp-in');
    const t = i.value.trim();
    if (!t || state.busy) return;
    i.value = ''; i.style.height = 'auto';
    send(t);
}
async function send(text, audio = null) {
    if (state.busy) return;
    if (!navigator.onLine) { addMsg('مفيش نت دلوقتي 📶 جرّب تاني لما النت يرجع.', 'err'); return; }
    state.busy = true;
    setBusy(true);
    if (text) addMsg(text, 'me'); else addMsg('🎙️ رسالة صوتية', 'me');
    const typing = addNode(el('<div class="cp-typing" aria-label="بيكتب"><i></i><i></i><i></i></div>'));
    const ctx = { page: page() };
    try { const qs = new URLSearchParams(location.search); const sid = qs.get('student_id') || qs.get('student') || (page() === 'student' ? qs.get('id') : null); if (sid && /^[0-9a-f-]{36}$/i.test(sid)) ctx.student_id = sid; } catch (e) { /* تجاهل */ }
    let res = null;
    try {
        res = await api.copilot({ text: text || '', audio, history: state.history, ctx });
    } catch (err) {
        typing.remove();
        const code = err && err.error && err.error.code;
        addMsg(code === 'TIMEOUT' ? 'المساعد اتأخر في الرد ⏳ جرّب تاني.' : (ErrorHandler.getErrorMessage(err) || 'حصلت مشكلة، جرّب تاني.'), 'err');
        state.busy = false; setBusy(false);
        return;
    }
    typing.remove();
    pushHist('user', text || '(رسالة صوتية)');
    state.busy = false; setBusy(false);
    try { track('copilot_request', { type: (res && res.type) || 'none', action: (res && (res.action || res.kind)) || '', voice: !!audio }); } catch (e) { /* تجاهل */ }
    await render(res || {});
}
function setBusy(b) {
    if (!root) return;
    root.querySelectorAll('.cp-send, .cp-mic').forEach((x) => { x.disabled = b; });
}

async function render(r) {
    setQuota(r.quota);
    if (r.type === 'answer') {
        addMsg(r.text); pushHist('model', r.text);
        if (r.page && r.page !== 'none') navButton(r.page);
        if (r.student && r.student.id && !state.inline) {
            const st = r.student;
            chips([`افتح صفحة ${String(st.name).split(' ')[0]} ←`, '🧠 إيه مستواه ونقط ضعفه؟'], (t, c) => {
                if (t.startsWith('افتح')) { location.href = `student.html?id=${encodeURIComponent(st.id)}`; return; }
                c.remove();
                delegate({ student: st, message: `إيه مستوى ${st.name} ونقط ضعفه حسب آخر الحصص؟ واقترح أركّز على إيه.` }, true);
            });
        }
        return;
    }
    if (r.type === 'delegate') { await delegate(r); return; }
    if (r.type === 'clarify') {
        addMsg(r.text); pushHist('model', r.text);
        if (Array.isArray(r.options) && r.options.length) chips(r.options, (t, c) => { c.remove(); send(t); });
        return;
    }
    if (r.type === 'error') {
        addMsg(r.text || 'حصلت مشكلة، جرّب تاني.', 'err');
        if (r.code === 'PLAN_LIMIT_COPILOT' || r.code === 'COPILOT_DAILY') {
            const b = chips(['شوف الباقات 👑'], () => {
                import('./plan.js?v=93').then((m) => m.openUpgrade({ code: 'PLAN_LIMIT_COPILOT', message: r.text })).catch(() => { location.href = 'subscription.html'; });
            });
            if (r.code === 'COPILOT_DAILY') b.remove();
        }
        return;
    }
    if (r.type === 'client_query') { await clientQuery(r); return; }
    if (r.type === 'proposal') { proposal(r); return; }
    addMsg('مافهمتش الرد، جرّب تاني.', 'err');
}

/** طلب تعليمي لطالب معيّن ← مساعد الطالب (نفس شات الحصة بذاكرته وسجل الطالب)، والرد بيوصل كلمة بكلمة */
async function delegate(r, showAsked = false) {
    if (state.inline) return 'delegate';
    if (showAsked) addMsg(r.message, 'me');
    const bubble = addMsg('…');
    bubble.classList.add('cp-stream');
    let text = '';
    const clean = (t) => String(t || '').replace(/\*\*(.+?)\*\*/g, '$1').replace(/^#+\s*/gm, '').replace(/^\s*[-*]\s+/gm, '• ');
    try {
        const res = await api.chatWithAIAssistantStream(r.student.id, r.message, {
            lessonContext: null, sessionSince: null,
            onText: (t) => { text = t; bubble.textContent = clean(t); scroll(); }
        });
        text = (res && res.reply) || text;
        bubble.textContent = clean(text) || 'مارجعش رد، جرّب تاني.';
        pushHist('model', text.slice(0, 600));
        if (res && typeof res.remaining_today === 'number' && res.remaining_today <= 10) addMsg(`فاضل ${res.remaining_today} طلب تحضير/شرح النهارده`);
        chips(['📋 انسخ الرد'], () => { try { navigator.clipboard.writeText(clean(text)); ErrorHandler.showSuccess('اتنسخ ✓'); } catch (e) { /* تجاهل */ } });
        try { track('copilot_delegate', {}); } catch (e) { /* تجاهل */ }
    } catch (err) {
        if (!text) bubble.remove();
        addMsg(ErrorHandler.getErrorMessage(err) || 'المساعد مشغول، جرّب تاني.', 'err');
    }
    return 'done';
}

function navButton(key) {
    const label = PAGE_LABEL[key] || 'افتح الصفحة';
    chips([`افتح ${label} ←`], () => go(key));
}
function go(key) {
    if (key === 'income') { import('./income.js?v=93').then((m) => { closeCopilot(); m.openIncomeModal(new Date().getDate() <= 5 ? -1 : 0); }).catch(() => { location.href = 'dashboard.html'; }); return; }
    const url = PAGES[key];
    if (url) location.href = url;
}

// ------------------------------------------------------------------ جوه شات الحصة (نفس المساعد)
/** أوامر التطبيق اللي ممكن تتكتب في شات الحصة (إضافة/دفع/حسابات/جدول/استخدام البرنامج) */
export function isAppIntent(text) {
    const t = norm(text);
    return /(ضيف|ضيفلي|اضف|زود)\s*(لي\s*)?(طالب|طلاب|ميعاد|موعد|مواعيد)|سج+ل(لي)?\s*(دفعه|دفع|غياب|حصه\s+ل)|دفع(ت)?\s+[0-9٠-٩]|ما?دفعش|مدفعوش|دخلي|فلوسي|اجمالي|جدولي|عندي\s+حصص|حصص(ي)?\s+(النهارده|بكره)|عدد\s+(ال)?طلاب|كام\s+طالب|ازاي\s+(ا|اعمل|اضيف|افعل|اشترك|ابعت|اغير)|فين\s+(القي|الاقي)|الاشتراك|الباقات|جهات الاتصال/.test(t);
}
/**
 * تشغيل المساعد جوه شات تاني (شات الحصة): الرد والكروت بيتعرضوا في نفس الشات.
 * بيرجّع 'delegate' لو الطلب طلع تعليمي (يكمّل بيه شات الحصة نفسه)، أو 'done'.
 */
export async function runInline(text, { container, scroller, classes } = {}) {
    css();
    // صفحة الحصة مفيهاش لوحة المساعد العائمة، فالكروت والردود (حتى بعد «تأكيد») بتفضل في شات الحصة
    state.target = container; state.inline = true; state.inlineCls = classes || null;
    const sc = scroller || container;
    const typing = addMsg('…');
    try {
        const qs = new URLSearchParams(location.search);
        const ctx = { page: page() };
        const sid = qs.get('student_id');
        if (sid && /^[0-9a-f-]{36}$/i.test(sid)) ctx.student_id = sid;
        let res;
        try { res = await api.copilot({ text, history: state.history, ctx }); } catch (err) {
            typing.remove(); addMsg(ErrorHandler.getErrorMessage(err) || 'حصلت مشكلة، جرّب تاني.', 'err'); return 'done';
        }
        typing.remove();
        if (res && res.type === 'delegate') return 'delegate';
        pushHist('user', text);
        try { track('copilot_request', { type: (res && res.type) || 'none', action: (res && (res.action || res.kind)) || '', inline: true }); } catch (e) { /* تجاهل */ }
        await render(res || {});
        try { sc.scrollTop = sc.scrollHeight; } catch (e) { /* تجاهل */ }
        return 'done';
    } catch (e) {
        try { typing.remove(); } catch (x) { /* تجاهل */ }
        return 'done';
    }
}

// ------------------------------------------------------------------ الأرقام (بنفس حسابات التطبيق)
async function clientQuery(r) {
    const typing = addNode(el('<div class="cp-typing"><i></i><i></i><i></i></div>'));
    try {
        const [{ computeBilling, buildReminder, parentPhone, openBulkReminders, openReminder }, due] = await Promise.all([import('./billing.js?v=93'), api.getBillingDue()]);
        typing.remove();
        const list = ((due && due.students) || []).map((s) => ({
            student: { id: s.id, name: s.name, phone: s.phone, guardian_name: s.guardian_name, guardian_phone: s.guardian_phone, report_to: s.report_to },
            view: computeBilling(s.billing)
        }));
        if (r.kind === 'student_balance') {
            const row = list.find((x) => String(x.student.id) === String(r.student.id));
            if (!row || !row.view.enabled) {
                const t = `لسه مافعّلتش نظام الدفع لـ ${r.student.name}، فمفيش حساب أقدر أقولهولك.`;
                addMsg(t); pushHist('model', t);
                chips(['افتح حساب الطالب ←'], () => { location.href = `student.html?id=${encodeURIComponent(r.student.id)}#billing`; });
                return;
            }
            const t = `${r.student.name}: ${row.view.headline}${row.view.detail ? `\n${row.view.detail}` : ''}`;
            addMsg(t); pushHist('model', t);
            if (row.view.needsReminder) chips(['ابعت تذكير لولي الأمر 💬'], () => openReminder({ student: row.student, view: row.view }));
            return;
        }
        // مين مادفعش
        const rows = list.filter((x) => x.view.enabled && x.view.needsReminder)
            .sort((a, b) => (a.view.status === b.view.status ? a.view.balance - b.view.balance : (a.view.status === 'due' ? -1 : 1)));
        const groupsDue = ((due && due.group_due) || []).filter((g) => Number(g.due || 0) - Number(g.paid || 0) > 0);
        const noBilling = list.filter((x) => !x.view.enabled).length;
        if (!rows.length && !groupsDue.length) {
            const t = `كله دافع ✅ مفيش حد عليه فلوس دلوقتي.${noBilling ? `\n(فيه ${noBilling} ${noBilling === 1 ? 'طالب' : 'طلاب'} لسه مالهمش نظام دفع، فمش داخلين في الحساب)` : ''}`;
            addMsg(t); pushHist('model', t);
            return;
        }
        const lines = rows.slice(0, 25).map((x) => `• ${x.student.name}: ${x.view.headline}`);
        groupsDue.slice(0, 10).forEach((g) => lines.push(`• ${g.name} (مجموعة): باقي ${money(Number(g.due || 0) - Number(g.paid || 0))}`));
        const total = rows.reduce((s, x) => s + (Number(x.view.owedAmount) || 0), 0) + groupsDue.reduce((s, g) => s + Math.max(0, Number(g.due || 0) - Number(g.paid || 0)), 0);
        const t = `عليهم فلوس (${rows.length + groupsDue.length}):\n${lines.join('\n')}${rows.length > 25 ? `\n… و${rows.length - 25} كمان` : ''}${total > 0 ? `\n\nالإجمالي التقريبي: ${money(total)}` : ''}${noBilling ? `\n(${noBilling} ${noBilling === 1 ? 'طالب' : 'طلاب'} مالهمش نظام دفع ومش محسوبين)` : ''}`;
        addMsg(t); pushHist('model', `عليهم فلوس ${rows.length + groupsDue.length} طلاب`);
        if (rows.length) chips([`ذكّرهم كلهم على واتساب (${rows.length}) 💬`], () => openBulkReminders(rows.map((x) => ({
            name: x.student.name, phone: parentPhone(x.student), sub: x.view.headline, text: buildReminder(x.view, x.student, 'friendly')
        }))));
    } catch (err) {
        typing.remove();
        addMsg('معرفتش أجيب الحسابات دلوقتي. جرّب تاني بعد شوية.', 'err');
    }
}

// ------------------------------------------------------------------ الاقتراحات (لازم تأكيد)
function proposal(r) {
    const a = r.action;
    if (a === 'add_students') return proposeStudents(r);
    if (a === 'add_schedule') return proposeSchedule(r);
    if (a === 'record_lesson') return proposeLesson(r);
    if (a === 'record_payment') return proposePayment(r);
    addMsg('مافهمتش الطلب كويس، جرّب تاني.', 'err');
}
function card(title, inner, { confirm = 'تأكيد ✓' } = {}) {
    const c = el(`<div class="cp-card"><h4></h4><div class="cp-in-card">${inner}</div>
        <div class="cp-acts"><button type="button" class="btn cp-ok">${esc(confirm)}</button><button type="button" class="btn btn-ghost cp-no">إلغاء</button></div></div>`);
    c.querySelector('h4').textContent = title;
    c.querySelector('.cp-no').addEventListener('click', () => { c.querySelector('.cp-acts').remove(); c.style.opacity = '.6'; addMsg('تمام، اتلغى 👍'); pushHist('model', 'اتلغى'); });
    addNode(c);
    return c;
}
function lock(c, on) { c.querySelectorAll('button, input, select, textarea').forEach((x) => { x.disabled = on; }); }
function done(c, text) {
    const acts = c.querySelector('.cp-acts'); if (acts) acts.remove();
    c.querySelectorAll('input, select, textarea').forEach((x) => { x.disabled = true; });
    const d = el('<div class="cp-done"></div>'); d.textContent = text; c.appendChild(d);
    pushHist('model', text);
    scroll();
}
const errText = (e) => (e && e.error && e.error.message) || ErrorHandler.getErrorMessage(e) || 'حصلت مشكلة';
const isPlanErr = (e) => /^PLAN_|SUBSCRIPTION_EXPIRED|READ_ONLY/.test(String((e && e.error && e.error.code) || ''));
const daysText = (s) => (s && s.day_names ? s.day_names.join(' و') : '');

function proposeStudents(r) {
    const defSub = teacherSubject();
    const items = r.items.map((it) => {
        const sub = mapSubject(it.subject, defSub);
        return { ...it, subjectCode: sub.code, displayName: sub.extra ? `${it.name} - ${sub.extra}` : it.name };
    });
    const inner = items.map((it, i) => `<div class="cp-item" data-i="${i}">
        <dl>
            <dt>الاسم</dt><dd><input type="text" class="cp-f-name" maxlength="80" value="${esc(it.displayName)}" aria-label="اسم الطالب"></dd>
            ${it.schedule ? `<dt>المواعيد</dt><dd>${esc(daysText(it.schedule))} — <input type="time" class="cp-f-time" value="${esc(it.schedule.time)}" style="width:auto;display:inline-block"> (${it.schedule.duration} دقيقة)</dd>` : '<dt>المواعيد</dt><dd>— (تقدر تضيفها بعدين)</dd>'}
            ${it.billing ? `<dt>الدفع</dt><dd>${esc(MODE_AR[it.billing.mode] || '')} — <input type="number" class="cp-f-price" min="1" step="any" value="${esc(it.billing.amount)}" style="width:6.5em;display:inline-block"> جنيه</dd>` : ''}
            ${it.phone ? `<dt>الموبايل</dt><dd dir="ltr">${esc(it.phone)}</dd>` : ''}
            ${it.guardian_phone ? `<dt>ولي الأمر</dt><dd dir="ltr">${esc(it.guardian_phone)}</dd>` : ''}
        </dl>
        ${it.duplicate ? `<div class="cp-warn">⚠️ عندك طالب اسمه «${esc(it.duplicate)}» بالفعل — اتأكد إنه مش نفس الطالب.</div>` : ''}
    </div>`).join('');
    const c = card(items.length === 1 ? 'إضافة طالب جديد' : `إضافة ${items.length} طلاب`, inner, { confirm: items.length === 1 ? 'أضِف الطالب ✓' : `أضِف ${items.length} طلاب ✓` });
    c.querySelector('.cp-ok').addEventListener('click', async () => {
        lock(c, true);
        const out = [];
        let planStop = false;
        for (let i = 0; i < items.length; i++) {
            const it = items[i];
            const box = c.querySelector(`.cp-item[data-i="${i}"]`);
            const name = box.querySelector('.cp-f-name').value.replace(/<[^>]*>/g, ' ').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
            if (!name) { out.push(`✗ طالب من غير اسم اتشال`); continue; }
            let id = null;
            try {
                const res = await api.createStudent({ name, phone: it.phone || null, guardian_phone: it.guardian_phone || null, subject: it.subjectCode, email: null, lesson_link: null, current_topic: null });
                id = res && (res.id || res.student_id || (res.student && res.student.id));
                try { (window.dataLayer = window.dataLayer || []).push({ event: 'student_added', students_count: 1, method: 'copilot' }); } catch (e) { /* تجاهل */ }
                try { localStorage.setItem('tm_has_student', '1'); } catch (e) { /* تجاهل */ }
            } catch (e) {
                out.push(`✗ ${name}: ${errText(e)}`);
                if (isPlanErr(e)) { planStop = true; break; }
                continue;
            }
            const notes = [];
            if (id && it.schedule) {
                const tInput = box.querySelector('.cp-f-time');
                const time = (tInput && tInput.value) || it.schedule.time;
                const res = await Promise.allSettled(it.schedule.days.map((d) => api.createSchedule({ student_id: id, day_of_week: d, start_time: time, duration_minutes: it.schedule.duration, recurrence_type: 'weekly', recurrence_group_id: null, start_date: null })));
                const ok = res.filter((x) => x.status === 'fulfilled').length;
                if (ok) { notes.push(`${ok} ${ok === 1 ? 'ميعاد' : 'مواعيد'}`); try { (window.dataLayer = window.dataLayer || []).push({ event: 'schedule_saved', days_count: ok, recurrence: 'weekly' }); } catch (e) { /* تجاهل */ } }
                if (ok < res.length) notes.push(`${res.length - ok} ميعاد ماتحفظش (${errText((res.find((x) => x.status === 'rejected') || {}).reason)})`);
            }
            if (id && it.billing) {
                const pInput = box.querySelector('.cp-f-price');
                const amount = Number(pInput && pInput.value) || it.billing.amount;
                const key = it.billing.mode === 'monthly' ? 'monthly_fee' : it.billing.mode === 'hourly' ? 'hourly_rate' : 'lesson_price';
                try {
                    await api.hub('billing_save', { student_id: id, mode: it.billing.mode, count_unexcused_absence: true, [key]: String(amount) });
                    notes.push(`الدفع ${MODE_AR[it.billing.mode]} ${money(amount)}`);
                    try { (window.dataLayer = window.dataLayer || []).push({ event: 'billing_enabled', billing_mode: it.billing.mode, students_count: 1 }); } catch (e) { /* تجاهل */ }
                } catch (e) { notes.push(`نظام الدفع ماتحفظش (${errText(e)})`); }
            }
            out.push(`✓ ${name}${notes.length ? ` — ${notes.join('، ')}` : ''}`);
        }
        try { api.clearBillingDueCache(); } catch (e) { /* تجاهل */ }
        done(c, out.join('\n') || 'ماتضافش حد');
        if (planStop) chips(['شوف الباقات 👑'], () => { location.href = 'subscription.html'; });
        else chips(['افتح الطلاب ←'], () => { location.href = 'students.html'; });
        try { window.dispatchEvent(new CustomEvent('tm:copilot-changed', { detail: { what: 'students' } })); } catch (e) { /* تجاهل */ }
    });
}

function proposeSchedule(r) {
    const s = r.schedule;
    const c = card(`مواعيد ${r.student.name}`, `<dl><dt>الأيام</dt><dd>${esc(daysText(s))}</dd><dt>الساعة</dt><dd><input type="time" class="cp-f-time" value="${esc(s.time)}"></dd><dt>المدة</dt><dd>${s.duration} دقيقة</dd></dl>`, { confirm: 'احفظ المواعيد ✓' });
    c.querySelector('.cp-ok').addEventListener('click', async () => {
        lock(c, true);
        const time = c.querySelector('.cp-f-time').value || s.time;
        const res = await Promise.allSettled(s.days.map((d) => api.createSchedule({ student_id: r.student.id, day_of_week: d, start_time: time, duration_minutes: s.duration, recurrence_type: 'weekly', recurrence_group_id: null, start_date: null })));
        const ok = res.filter((x) => x.status === 'fulfilled').length;
        const bad = res.filter((x) => x.status === 'rejected').map((x) => errText(x.reason));
        if (ok) try { (window.dataLayer = window.dataLayer || []).push({ event: 'schedule_saved', days_count: ok, recurrence: 'weekly' }); } catch (e) { /* تجاهل */ }
        done(c, ok ? `✓ اتحفظ ${ok} ${ok === 1 ? 'ميعاد' : 'مواعيد'} لـ ${r.student.name} الساعة ${t12(time)}${bad.length ? `\n✗ ${bad[0]}` : ''}` : `✗ ماتحفظش: ${bad[0] || 'حصلت مشكلة'}`);
    });
}

function proposeLesson(r) {
    const f = r.fields || {};
    const absent = r.attendance !== 'present';
    const inner = absent
        ? `<dl><dt>الطالب</dt><dd>${esc(r.student.name)}</dd><dt>التاريخ</dt><dd>${esc(r.date)}</dd><dt>الحضور</dt><dd>${esc(ATT_AR[r.attendance])}</dd></dl>`
        : `<dl><dt>الطالب</dt><dd>${esc(r.student.name)}</dd><dt>التاريخ</dt><dd>${esc(r.date)}</dd>
            <dt>اتاخد</dt><dd><textarea class="cp-f-content" maxlength="1500">${esc(f.lesson_content)}</textarea></dd>
            <dt>التقييم</dt><dd><select class="cp-f-rate">${['', 'excellent', 'very_good', 'good', 'fair', 'poor'].map((k) => `<option value="${k}" ${k === (f.rating || '') ? 'selected' : ''}>${k ? RATE_AR[k] : '—'}</option>`).join('')}</select></dd>
            <dt>الواجب</dt><dd><input type="text" class="cp-f-hw" maxlength="800" value="${esc(f.homework)}" placeholder="مفيش"></dd>
            ${f.performance || f.notes ? `<dt>ملاحظات</dt><dd><input type="text" class="cp-f-notes" maxlength="800" value="${esc([f.performance, f.notes].filter(Boolean).join(' — '))}"></dd>` : ''}
        </dl>
        <label style="display:flex;gap:.4rem;align-items:center;margin-top:.5rem;font-size:.86rem"><input type="checkbox" class="cp-f-rep" style="width:auto" ${r.send_report ? 'checked' : ''}> جهّز تقرير لولي الأمر بعد الحفظ</label>`;
    const c = card(absent ? 'تسجيل غياب' : 'تسجيل حصة', inner, { confirm: absent ? 'سجّل الغياب ✓' : 'سجّل الحصة ✓' });
    c.querySelector('.cp-ok').addEventListener('click', async () => {
        lock(c, true);
        const reqId = uuidv4();
        let fields = null;
        try {
            if (absent) {
                await api.saveLesson({ action: 'absence', attendance: r.attendance, student_id: r.student.id, lesson_id: null, local_date: r.date, notes: null, client_request_id: reqId }, { queueOffline: true, label: `غياب ${r.student.name}` });
                try { (window.dataLayer = window.dataLayer || []).push({ event: 'absence_saved', attendance: r.attendance, via: 'copilot' }); } catch (e) { /* تجاهل */ }
            } else {
                const content = c.querySelector('.cp-f-content').value.trim();
                if (!content) { lock(c, false); addMsg('اكتب اللي اتاخد في الحصة الأول ✍️', 'err'); return; }
                const rate = c.querySelector('.cp-f-rate').value || null;
                const hw = c.querySelector('.cp-f-hw').value.trim() || 'لا يوجد واجب';
                const notesEl = c.querySelector('.cp-f-notes');
                fields = { lesson_content: content, homework: hw, next_assignment: '', performance: notesEl ? notesEl.value.trim() : '', notes: '', memorization: rate, recitation: rate, revision: rate, homework_status: null };
                await api.saveLesson({ action: 'complete', student_id: r.student.id, lesson_id: null, ...fields, local_date: r.date, client_request_id: reqId, local_time: null, current_topic: null }, { queueOffline: true, label: `حصة ${r.student.name}` });
                try { (window.dataLayer = window.dataLayer || []).push({ event: 'lesson_saved', lesson_mode: 'copilot', minutes: 0, fields_filled: Object.values(fields).filter(Boolean).length, has_rating: !!rate, has_homework: true, has_next: false }); } catch (e) { /* تجاهل */ }
                try { localStorage.setItem('tm_has_lesson', '1'); } catch (e) { /* تجاهل */ }
            }
        } catch (e) {
            lock(c, false);
            addMsg(`✗ ماتسجلش: ${errText(e)}`, 'err');
            return;
        }
        try { sessionStorage.removeItem('tm_income_cache_v1'); api.clearBillingDueCache(); } catch (e) { /* تجاهل */ }
        done(c, absent ? `✓ اتسجل ${ATT_AR[r.attendance]} لـ ${r.student.name}` : `✓ اتسجلت حصة ${r.student.name}`);
        try { window.dispatchEvent(new CustomEvent('tm:copilot-changed', { detail: { what: 'lesson' } })); } catch (e) { /* تجاهل */ }
        const rep = c.querySelector('.cp-f-rep');
        if (!absent && rep && rep.checked) openReport(r, fields);
        else if (!absent) chips(['جهّز تقرير ولي الأمر 📝'], () => openReport(r, fields));
    });
}
async function openReport(r, fields) {
    try {
        const [{ openLessonReport }, data] = await Promise.all([import('./report.js?v=93'), api.getStudent(r.student.id)]);
        const st = (data && (data.student || data.data || data)) || { id: r.student.id, name: r.student.name };
        if (!st.name) st.name = r.student.name;
        const [y, m, d] = String(r.date).split('-').map(Number);
        openLessonReport({ student: st, fields, date: new Date(y, (m || 1) - 1, d || 1, 12) });
        try { track('copilot_report', {}); } catch (e) { /* تجاهل */ }
    } catch (e) {
        addMsg('الحصة اتسجلت ✓ بس التقرير ماتفتحش. افتحه من صفحة الطالب.', 'err');
        chips(['افتح صفحة الطالب ←'], () => { location.href = `student.html?id=${encodeURIComponent(r.student.id)}`; });
    }
}

function proposePayment(r) {
    const mode = r.student.billing_mode;
    if (!mode || !['per_lesson', 'monthly', 'hourly'].includes(mode)) {
        const t = mode
            ? `${r.student.name} حسابه بنظام الباقات، فالدفعة بتتسجل بعدد الحصص من صفحة الطالب.`
            : `لسه مافعّلتش نظام الدفع لـ ${r.student.name}. فعّله الأول من صفحة الطالب، وبعدها سجّل الدفعة.`;
        addMsg(t); pushHist('model', t);
        chips(['افتح حساب الطالب ←'], () => { location.href = `student.html?id=${encodeURIComponent(r.student.id)}#billing`; });
        return;
    }
    const c = card('تسجيل دفعة', `<dl><dt>الطالب</dt><dd>${esc(r.student.name)}</dd>
        <dt>المبلغ</dt><dd><input type="number" class="cp-f-amount" min="1" step="any" value="${esc(r.amount)}" style="width:8em;display:inline-block"> جنيه</dd>
        <dt>ملاحظة</dt><dd><input type="text" class="cp-f-note" maxlength="200" value="${esc(r.note || '')}" placeholder="اختياري"></dd></dl>`, { confirm: 'سجّل الدفعة ✓' });
    c.querySelector('.cp-ok').addEventListener('click', async () => {
        const amount = Number(c.querySelector('.cp-f-amount').value);
        if (!(amount > 0)) { addMsg('اكتب المبلغ صح', 'err'); return; }
        lock(c, true);
        try {
            await api.hub('pay_add', { student_id: r.student.id, amount: String(amount), note: c.querySelector('.cp-f-note').value.trim() });
            try { (window.dataLayer = window.dataLayer || []).push({ event: 'billing_action', action: 'pay_add', via: 'copilot' }); } catch (e) { /* تجاهل */ }
        } catch (e) { lock(c, false); addMsg(`✗ ماتسجلتش: ${errText(e)}`, 'err'); return; }
        try { sessionStorage.removeItem('tm_income_cache_v1'); api.clearBillingDueCache(); } catch (e) { /* تجاهل */ }
        done(c, `✓ اتسجلت دفعة ${money(amount)} لـ ${r.student.name}`);
    });
}

// ------------------------------------------------------------------ الصوت
function pickMime() {
    const list = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/aac'];
    try { return list.find((t) => window.MediaRecorder.isTypeSupported && window.MediaRecorder.isTypeSupported(t)) || ''; } catch (e) { return ''; }
}
async function toggleRec() {
    if (state.rec) { stopRec(false); return; }
    if (state.busy) return;
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) {
        addMsg('محتاج إذن الميكروفون 🎙️ اسمح بيه من إعدادات المتصفح، أو اكتب طلبك.', 'err');
        return;
    }
    const mime = pickMime();
    let mr;
    try { mr = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 24000 } : undefined); } catch (e) { mr = new MediaRecorder(stream); }
    const chunks = [];
    const started = Date.now();
    const bar = root.querySelector('.cp-rec-bar');
    const mic = root.querySelector('.cp-mic');
    mic.classList.add('rec'); mic.innerHTML = icon('stop', { size: 18 }); mic.setAttribute('aria-label', 'وقّف التسجيل وابعت');
    bar.hidden = false;
    const tick = setInterval(() => { const s = Math.floor((Date.now() - started) / 1000); bar.textContent = `● بيسجّل… ${s} ث — اضغط ⏹ عشان تبعت`; if (Date.now() - started >= MAX_REC_MS) stopRec(false); }, 250);
    state.rec = { mr, stream, tick, cancel: false };
    mr.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    mr.onstop = async () => {
        const rec = state.rec; state.rec = null;
        clearInterval(tick);
        stream.getTracks().forEach((t) => t.stop());
        if (root) { bar.hidden = true; mic.classList.remove('rec'); mic.innerHTML = icon('mic', { size: 18 }); mic.setAttribute('aria-label', 'سجّل صوت'); }
        if (!rec || rec.cancel || !root) return;
        if (Date.now() - started < 800) { addMsg('التسجيل قصير قوي، اضغط واتكلم 🎙️', 'err'); return; }
        const blob = new Blob(chunks, { type: (mr.mimeType || mime || 'audio/webm') });
        if (blob.size > 1350000) { addMsg('التسجيل كبير قوي، خليه أقصر من دقيقة.', 'err'); return; }
        const data = await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1] || ''); fr.onerror = () => res(''); fr.readAsDataURL(blob); });
        if (!data) { addMsg('التسجيل ماتقريش، جرّب تاني.', 'err'); return; }
        send('', { mime: String(blob.type || 'audio/webm').split(';')[0], data });
    };
    mr.start(1000);
}
function stopRec(cancel) {
    const r = state.rec;
    if (!r) return;
    r.cancel = !!cancel;
    try { r.mr.state !== 'inactive' ? r.mr.stop() : r.mr.onstop(); } catch (e) { /* تجاهل */ }
}
