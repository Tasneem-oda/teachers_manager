/**
 * copilot.js — v92: «المساعد الذكي» 🦉 — المساعد الوحيد في التطبيق (اتدمج فيه مساعد الحصة)
 *
 * المدرس بيكتب أو بيسجّل صوت: «ضيفلي طالب اسمه أحمد…»، «سجّل حصة النهارده لمريم…»، «مين لسه مادفعش؟»
 * الأمان:
 *  - السيرفر (n8n: copilot) بيفهم الطلب بس ويرجّع «اقتراح». مفيش أي كتابة في الداتابيز من المساعد نفسه.
 *  - v96: الأوامر بتتنفذ على طول (من غير «تأكيد») بنفس دوال التطبيق العادية (نفس التحقق ونفس حدود الباقة
 *    ونفس الصلاحيات)، وكل تنفيذ معاه «تراجع». المساعد مابيمسحش أي حاجة موجودة أبدًا (الحذف بيتشرح بالخطوات بس).
 *  - الأرقام (الفلوس/المستحق/الجدول) بتتحسب من الداتابيز أو بنفس حسابات التطبيق — مش من الموديل.
 * الدمج: نفس المساعد في كل الصفحات. جوه الحصة الشات بتاع الحصة هو نفسه المساعد (نفس البومة ونفس الاسم)،
 *  وأي أمر للتطبيق بيتكتب فيه (ضيف طالب/دفعة/مين مادفعش/جدولي…) بيتنفذ هنا (runInline).
 *  وبره الحصة: الطلبات التعليمية لطالب معيّن (أسئلة/تحضير/شرح) بتروح لمساعد الطالب بذاكرته (delegate).
 */
import { api } from './api.js?v=106';
import { CONFIG } from './config.js?v=106';
import { icon } from './icons.js?v=106';
import { ErrorHandler, uuidv4 } from './utils.js?v=106';
import { track } from './track.js?v=106';
import { isAcademyStudentCached } from './academy-student.js?v=106';

const MAX_REC_MS = 60000;
const HISTORY_KEY = 'tm_copilot_hist_v1';
const CONV_KEY = 'tm_cp_conv_v1';            // v97: آخر محادثة (تكمّلها لو القفلة حصلت بالغلط)
const CONV_TTL = 7 * 24 * 3600 * 1000;
const SEEN_KEY = 'tm_copilot_seen';
const SUBJECT_WORDS = [
    [/قران|قرآن|تحفيظ|تجويد/, 'quran'], [/انجليزي|إنجليزي|english/i, 'english'], [/عربي|نحو|لغه عربيه|لغة عربية/, 'arabic'],
    [/رياضيات|ماث|math|جبر|هندسه|هندسة/i, 'math'], [/علوم|فيزياء|كيمياء|احياء|أحياء|science/i, 'science'], [/برمجه|برمجة|programming|كود/i, 'programming']
];
const PAGES = {
    dashboard: 'dashboard.html', students: 'students.html', schedule: 'schedule.html', groups: 'groups.html', settings: 'settings.html',
    subscription: 'subscription.html', books: 'books.html', games: 'games.html', add_student: 'students.html?action=add', contacts: 'students.html?action=contacts&from=copilot',
    student: 'students.html', free_slots: 'schedule.html?free=1', new_group: 'groups.html?action=new', notifications: 'settings.html#sec-notif', work_hours: 'settings.html#sec-work',
    subjects: 'settings.html#sec-subjects', monthly_test: 'settings.html#sec-test', app_install: 'settings.html#sec-app', upload_book: 'books.html?upload=1', public_books: 'books.html?tab=public',
    public_games: 'games.html#public', mushaf: 'mushaf.html', kids_tafsir: 'kids-tafsir.html', kids_cards: 'kids-cards.html', learn: 'learn.html', bulk_add: 'students.html?action=bulk', trial: 'students.html?action=trial'
};
const PAGE_LABEL = { dashboard: 'الرئيسية', students: 'الطلاب', student: 'الطلاب', schedule: 'الجدول', groups: 'المجموعات', settings: 'الإعدادات', subscription: 'الاشتراك', books: 'الكتب', games: 'الألعاب', income: 'فلوس الشهر', add_student: 'إضافة طالب', contacts: 'الإضافة من جهات الاتصال',
    free_slots: 'المواعيد الفاضية', new_group: 'مجموعة جديدة', notifications: 'الإشعارات', work_hours: 'مواعيد شغلي', subjects: 'المواد', monthly_test: 'اختبار الشهر', app_install: 'تثبيت التطبيق', upload_book: 'رفع كتاب',
    public_books: 'المكتبة العامة', public_games: 'ألعاب المدرسين', mushaf: 'المصحف', kids_tafsir: 'تفسير الأطفال', kids_cards: 'القرآن المصوّر', learn: 'فيديوهات الشرح', bulk_add: 'إضافة طلاب كتير', trial: 'حصة تجريبية' };
const SUGGEST = ['ضيف طالب جديد اسمه …', 'سجّل حصة النهارده لـ …', 'مواعيد … اتغيرت لـ …', 'سعر باقة … بقى …', '… عمل حصص برّه التطبيق', 'ابعت لـ … واجب لعبة …', 'مين لسه مادفعش؟', 'إزاي أشارك الشاشة في زوم؟', 'حضّرلي حصة … الجاية'];
export const OWL = 'assets/assistant/owl-face-96.png';
export const OWL_BIG = 'assets/assistant/owl-192.png';
const LESSON_PAGES = /^(lesson|group-lesson)$/;
const RATE_AR = { excellent: 'ممتاز', very_good: 'جيد جدًا', good: 'جيد', fair: 'مقبول', poor: 'ضعيف' };
const ATT_AR = { present: 'حضر', absent_excused: 'غاب بعذر', absent_unexcused: 'غاب من غير عذر' };
const MODE_AR = { per_lesson: 'بالحصة', monthly: 'شهري', hourly: 'بالساعة', prepaid: 'باقة مقدمة', postpaid: 'الدفع بعد الحصص' };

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
@media (max-width:400px){.cp-fab{padding:0 .3rem;gap:0}.cp-fab>span{display:none}}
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
.cp-typing-note{font-size:.75rem;color:#7A7287;margin-inline-start:.4rem}
.cp-sep{align-self:stretch;display:flex;align-items:center;justify-content:center;gap:.5rem;flex-wrap:wrap;font-size:.78rem;color:#7A7287;padding:.35rem 0;border-top:1px dashed #D9CCF5;margin-top:.2rem}
.cp-sep-new{border:1px solid #D9CCF5;background:#fff;color:#5A33A8;border-radius:999px;padding:.2rem .65rem;font:inherit;font-size:.76rem;cursor:pointer}
.cp-head .cp-x{width:34px;height:34px;display:inline-flex;align-items:center;justify-content:center}
.cp-res .cp-lines{white-space:pre-line;font-size:.9rem;line-height:1.7;color:#1E5F3F}
.cp-res .cp-acts{display:flex;flex-wrap:wrap;gap:.4rem;margin-top:.6rem}.cp-res .cp-acts .cp-chip{flex:0 0 auto}
.cp-undo{border-color:#F3C9A8!important;color:#9A4A00!important}.cp-res.is-undone .cp-lines{text-decoration:line-through;opacity:.6}
.cp-undone{margin-top:.45rem;font-size:.85rem;font-weight:700;color:#7A7287}
.cp-guide ol{margin:.2rem 0 0;padding-inline-start:1.3rem;line-height:1.8;font-size:.9rem}.cp-guide li{margin-bottom:.25rem}
.cp-tip{margin-top:.5rem;font-size:.84rem;background:#FFF8E6;border-radius:10px;padding:.45rem .6rem;color:#7A5200}
.cp-working{align-self:flex-end;display:inline-flex;align-items:center;gap:.5rem;font-size:.85rem;color:#6C3FC5;padding:.5rem .8rem;background:#F5F0FF;border-radius:12px}
.cp-spin{width:14px;height:14px;border:2px solid #D9CCF5;border-top-color:#6C3FC5;border-radius:50%;animation:cpSpin .8s linear infinite}@keyframes cpSpin{to{transform:rotate(360deg)}}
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
function convKey() {
    try { const id = (JSON.parse(localStorage.getItem('user_profile') || 'null') || {}).id; return `${CONV_KEY}:${String(id || 'me').slice(0, 64)}`; } catch (e) { return CONV_KEY; }
}
/** حفظ المحادثة المعروضة + سياقها (نفس الجهاز ونفس الحساب بس) */
function saveConv() {
    if (state.inline || !root) return;
    const b = root.querySelector('.cp-body');
    if (!b) return;
    try {
        const kids = [...b.children].filter((n) => !n.matches('.cp-typing, .cp-working'));
        if (!kids.length) return;
        const html = kids.slice(-80).map((n) => n.outerHTML).join('');
        localStorage.setItem(convKey(), JSON.stringify({ at: Date.now(), html: html.slice(-300000), history: state.history }));
    } catch (e) { /* المساحة مليانة: مش مهم */ }
}
function loadConv() {
    try {
        const c = JSON.parse(localStorage.getItem(convKey()) || 'null');
        if (c && c.html && Date.now() - (c.at || 0) < CONV_TTL) return c;
    } catch (e) { /* تجاهل */ }
    return null;
}
function clearConv() { try { localStorage.removeItem(convKey()); sessionStorage.removeItem(HISTORY_KEY); } catch (e) { /* تجاهل */ } }
/** المحادثة المحفوظة بترجع نص وكروت بس (الأزرار القديمة بتتشال — اللي اتنفذ اتنفذ) */
function cleanSaved(html) {
    const t = document.createElement('template');
    t.innerHTML = html;
    t.content.querySelectorAll('script, iframe, object, embed, style, link, form, input, textarea, select, .cp-chips, .cp-typing, .cp-working, .cp-sep, button').forEach((n) => n.remove());
    t.content.querySelectorAll('*').forEach((n) => {
        [...n.attributes].forEach((a) => {
            const v = String(a.value || '');
            if (/^on/i.test(a.name) || (/^(src|href|srcset|style)$/i.test(a.name) && !(a.name === 'src' && /^assets\/assistant\/[\w.-]+$/.test(v)))) n.removeAttribute(a.name);
        });
    });
    t.content.querySelectorAll('.cp-acts').forEach((n) => { if (!n.children.length) n.remove(); });
    return t.innerHTML;
}
function pushHist(role, text) {
    state.history.push({ role, text: String(text || '').slice(0, 700) });
    state.history = state.history.slice(-6);
    try { sessionStorage.setItem(HISTORY_KEY, JSON.stringify(state.history)); } catch (e) { /* تجاهل */ }
    saveConvSoon();
}
let saveT = null;
function saveConvSoon() { clearTimeout(saveT); saveT = setTimeout(saveConv, 350); }

export function mountCopilot() {
    if (document.querySelector('.cp-fab')) return;
    if (CONFIG.COPILOT && CONFIG.COPILOT.ENABLED === false) return;
    css();
    window.tmOpenCopilot = openCopilot;
    if (LESSON_PAGES.test(page())) return;   // جوه الحصة: زرار المساعد بتاع الحصة هو نفس المساعد (مايبقاش فيه اتنين)
    let seen = false;
    try { seen = !!localStorage.getItem(SEEN_KEY); } catch (e) { /* تجاهل */ }
    const fab = el(`<button type="button" class="cp-fab tm-ai-btn" aria-label="المساعد الذكي"><img class="cp-owl" src="${OWL}" alt="" width="38" height="38"><span>المساعد</span>${seen ? '' : '<i class="cp-new" aria-hidden="true"></i>'}</button>`);
    fab.addEventListener('click', () => openCopilot());
    document.body.appendChild(fab);
}

export function openCopilot(prefill = '') {
    if (state.open && root) { if (prefill) setInput(prefill); return; }
    css();
    state.open = true;
    try { localStorage.setItem(SEEN_KEY, '1'); } catch (e) { /* تجاهل */ }
    const dot = document.querySelector('.cp-fab .cp-new'); if (dot) dot.remove();
    const saved = loadConv();
    try { state.history = saved && Array.isArray(saved.history) ? saved.history.slice(-6) : JSON.parse(sessionStorage.getItem(HISTORY_KEY) || '[]').slice(-6); } catch (e) { state.history = []; }
    const canRec = !!(window.MediaRecorder && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
    root = el(`<div class="cp-panel" role="dialog" aria-modal="false" aria-label="المساعد الذكي">
        <div class="cp-head"><img class="cp-owl" src="${OWL}" alt="" width="34" height="34"><h3>المساعد الذكي</h3><span class="cp-q"></span>
            <button type="button" class="cp-x cp-new-chat" aria-label="محادثة جديدة" title="محادثة جديدة">${icon('plus', { size: 18 })}</button>
            <button type="button" class="cp-x cp-close" aria-label="قفل" title="قفل (المحادثة بتفضل محفوظة)">${icon('x', { size: 18 })}</button></div>
        <div class="cp-body" aria-live="polite"></div>
        <div class="cp-rec-bar" hidden></div>
        <div class="cp-foot">
            <textarea class="cp-in" rows="1" maxlength="1200" placeholder="اسأل أو اطلب… أو سجّل صوت" aria-label="اكتب طلبك"></textarea>
            ${canRec ? `<button type="button" class="cp-ib cp-mic" aria-label="سجّل صوت">${icon('mic', { size: 18 })}</button>` : ''}
            <button type="button" class="cp-ib cp-send" aria-label="ابعت">${icon('send', { size: 18 })}</button>
        </div>
    </div>`);
    document.body.appendChild(root);
    root.querySelector('.cp-close').addEventListener('click', closeCopilot);
    root.querySelector('.cp-new-chat').addEventListener('click', newChat);
    const input = root.querySelector('.cp-in');
    input.addEventListener('input', () => { input.style.height = 'auto'; input.style.height = Math.min(120, input.scrollHeight) + 'px'; });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendText(); } });
    root.querySelector('.cp-send').addEventListener('click', sendText);
    const mic = root.querySelector('.cp-mic');
    if (mic) mic.addEventListener('click', toggleRec);
    document.addEventListener('keydown', onEsc);
    state.inline = false; state.target = null;
    if (saved) restoreConv(saved); else welcome();
    try { new MutationObserver(saveConvSoon).observe(root.querySelector('.cp-body'), { childList: true, subtree: true, characterData: true }); } catch (e) { /* تجاهل */ }
    if (prefill) setInput(prefill);
    else setTimeout(() => { try { if (matchMedia('(min-width: 769px)').matches) input.focus(); } catch (e) { /* تجاهل */ } }, 50);
    try { track('copilot_opened', { page: page() }); } catch (e) { /* تجاهل */ }
    api.copilot({ mode: 'status' }).then((r) => setQuota(r && r.quota)).catch(() => { /* تجاهل */ });
}
function onEsc(e) { if (e.key === 'Escape' && state.open && !document.querySelector('.modal.active, .tm-sheet')) closeCopilot(); }
function restoreConv(saved) {
    const b = root.querySelector('.cp-body');
    b.innerHTML = cleanSaved(saved.html);
    const sep = el('<div class="cp-sep" role="note"><span>↑ آخر محادثة — كمّل من هنا</span><button type="button" class="cp-sep-new">ابدأ محادثة جديدة</button></div>');
    sep.querySelector('button').addEventListener('click', newChat);
    b.appendChild(sep);
    scroll();
}
function newChat() {
    if (state.busy) return;
    clearConv();
    state.history = [];
    const b = root && root.querySelector('.cp-body');
    if (b) b.innerHTML = '';
    welcome();
    try { root.querySelector('.cp-in').focus(); } catch (e) { /* تجاهل */ }
}
export function closeCopilot() {
    saveConv();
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
        ? 'أهلاً 👋 أنا المساعد الذكي — قولّي أعمل إيه وأنا أنفّذه على طول.\nبالكلام أو بالصوت: أضيف طلابك ومواعيدهم، أغيّر المواعيد والأسعار والباقات، أسجّل الحصص والغياب والدفعات، أبعت واجب أو لعبة للطالب، وأشرحلك أي حاجة بالخطوات.\nابدأ مثلاً: «ضيفلي طالب اسمه أحمد، حصته الحد والأربع الساعة 5 بـ 150»'
        : 'أهلاً 👋 قولّي أعمل إيه وأنا أنفّذه على طول — ولو حاجة اتعملت غلط في «↩ تراجع». اكتب أو سجّل صوت 🎙️';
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
    // v98: لو خدمة الذكاء الاصطناعي مضغوطة لحظيًا (كل الموديلات ردت «مشغول») بنعيد لوحدنا مرتين قبل ما نقول للمدرس —
    // الأمر لسه ماتنفذش (السيرفر مابيكتبش حاجة)، فالإعادة آمنة ومش بتكرر أي تنفيذ
    const busy = (x) => (x && x.type === 'error' && (x.code === 'AI_BUSY' || x.code === 'SERVER_BUSY')) || (x && x.error && ['SERVER_BUSY', 'AI_BUSY'].includes(x.error.code));
    try {
        for (let i = 0; i < 3; i++) {
            try { res = await api.copilot({ text: text || '', audio, history: state.history, ctx }); }
            catch (e) { if (i < 2 && busy(e)) { res = null; } else throw e; }
            if (res && !busy(res)) break;
            if (i < 2) { const t = typing.querySelector('.cp-typing-note') || typing.appendChild(el('<span class="cp-typing-note">ثانية واحدة…</span>')); void t; await new Promise((r) => setTimeout(r, 1200 * (i + 1))); }
        }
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
                import('./plan.js?v=106').then((m) => m.openUpgrade({ code: 'PLAN_LIMIT_COPILOT', message: r.text })).catch(() => { location.href = 'subscription.html'; });
            });
            if (r.code === 'COPILOT_DAILY') b.remove();
        }
        return;
    }
    if (r.type === 'client_query') { await clientQuery(r); return; }
    if (r.type === 'proposal') { await proposal(r); return; }
    if (r.type === 'multi') { await multi(r); return; }
    if (r.type === 'guide') { guide(r); return; }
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
    if (key === 'income') { import('./income.js?v=106').then((m) => { closeCopilot(); m.openIncomeModal(new Date().getDate() <= 5 ? -1 : 0); }).catch(() => { location.href = 'dashboard.html'; }); return; }
    const url = PAGES[key];
    if (url) location.href = url;
}

// ------------------------------------------------------------------ جوه شات الحصة (نفس المساعد)
/** أوامر التطبيق اللي ممكن تتكتب في شات الحصة (إضافة/دفع/حسابات/جدول/استخدام البرنامج) */
export function isAppIntent(text) {
    const t = norm(text);
    return /(ضيف|ضيفلي|اضف|زود)\s*(لي\s*)?(طالب|طلاب|ميعاد|موعد|مواعيد)|سج+ل(لي)?\s*(دفعه|دفع|غياب|حصه\s+ل)|دفع(ت)?\s+[0-9٠-٩]|ما?دفعش|مدفعوش|دخلي|فلوسي|اجمالي|جدولي|عندي\s+حصص|حصص(ي)?\s+(النهارده|بكره)|عدد\s+(ال)?طلاب|كام\s+طالب|ازاي\s+(اعمل|اضيف|اغير|اشارك|ابعت|افتح|اسجل|ادي|اثبت|افعل|اشترك|الغي|اوقف|ارجع|احط|اخلي)|مش\s+عارف\s+(اعمل|اضيف|اغير|اشارك|ابعت|افتح|اسجل|ادي|اثبت|افعل|اشترك|الغي|اوقف|ارجع|احط|اخلي)|(ميعاد|مواعيد|سعر|باقه)\s.*(اتغير|اتغيرت|بقت|بقي)|فين\s+(القي|الاقي)|الاشتراك|الباقات|جهات الاتصال|(غير|اتغير|اتغيرت|بقت|بقي|خلي)\s.*(ميعاد|مواعيد|سعر|باقه|الشهري)|(سعر|باقه)\s.*(بقي|بقت|اتغير)|اج+ل|تاجيل|اتاجلت|(رابط|لينك)\s+(الحصه|زوم|ميت)|ارشف|ارشيف|وق+ف\s|مؤقت|مجموعه|ابعت(له|لها|لهم)?\s+(واجب|رساله|لعبه)|(اديله|اديها)\s+(واجب|حصه)|بر[اه]\s+التطبيق|تعويض|اخصم|زوم|مشاركه\s+الشاشه|شير\s+سكرين|جوجل\s+ميت/.test(t);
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
        const [{ computeBilling, buildReminder, parentPhone, openBulkReminders, openReminder }, due] = await Promise.all([import('./billing.js?v=106'), api.getBillingDue()]);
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

// ------------------------------------------------------------------ v96: التنفيذ على طول (من غير تأكيد) + «تراجع»
/*
 * الأمان:
 *  - الطالب/الأرقام بتيجي من السيرفر بعد ما اتأكد إنها من طلاب المدرس ده بس (الموديل مابيبعتش أي id).
 *  - التنفيذ بنفس دوال التطبيق العادية (نفس التحقق ونفس حدود الباقة ونفس صلاحيات الحساب) — مفيش طريق جديد للداتابيز.
 *  - المساعد مابيمسحش أي حاجة موجودة. الحاجة الوحيدة اللي بتتشال هي اللي المساعد نفسه لسه عاملها،
 *    ولما المدرس يدوس «تراجع» (خلال 15 دقيقة) — وأي تعديل بيرجع للقيمة اللي كانت قبله.
 */
const UNDO_MS = 15 * 60 * 1000;
const errText = (e) => (e && e.error && e.error.message) || ErrorHandler.getErrorMessage(e) || 'حصلت مشكلة';
const isPlanErr = (e) => /^PLAN_|SUBSCRIPTION_EXPIRED|READ_ONLY/.test(String((e && e.error && e.error.code) || ''));
const isCancel = (e) => !!(e && (e.cancelled || (e.error && e.error.code === 'CANCELLED')));
const daysText = (list) => (list || []).map((d) => DAY_AR[d]).join(' و');
const DAY_AR = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];
const PKG = ['prepaid', 'postpaid'];
const MONEY = ['per_lesson', 'monthly', 'hourly'];
const idOf = (r) => r && (r.id || r.student_id || r.payment_id || r.schedule_id || r.lesson_id || (r.student && r.student.id) || (r.payment && r.payment.id) || (r.schedule && r.schedule.id) || (r.data && r.data.id));
const sch2 = (t) => String(t || '').slice(0, 5);
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fmtDate = (iso) => { const [y, m, d] = String(iso || '').split('-').map(Number); if (!d) return iso || ''; const dt = new Date(y, m - 1, d); return `${DAY_AR[dt.getDay()]} ${d}/${m}`; };
const clearMoney = () => { try { sessionStorage.removeItem('tm_income_cache_v1'); api.clearBillingDueCache(); } catch (e) { /* تجاهل */ } };
const changed = (what) => { try { window.dispatchEvent(new CustomEvent('tm:copilot-changed', { detail: { what } })); } catch (e) { /* تجاهل */ } };
const gtm = (event, data = {}) => { try { (window.dataLayer = window.dataLayer || []).push({ event, ...data, via: 'copilot' }); } catch (e) { /* تجاهل */ } };
const stuLink = (st) => ({ label: `افتح صفحة ${String(st.name || '').split(' ')[0]} ←`, go: () => { location.href = `student.html?id=${encodeURIComponent(st.id)}`; } });

/** كارت النتيجة: ✓ اللي اتعمل + «تراجع» + روابط */
function resultCard(title, lines, { undo = null, links = [], warn = '' } = {}) {
    const c = el(`<div class="cp-card cp-res"><h4></h4><div class="cp-lines"></div>${warn ? '<div class="cp-warn"></div>' : ''}<div class="cp-acts"></div></div>`);
    c.querySelector('h4').textContent = title;
    c.querySelector('.cp-lines').textContent = (Array.isArray(lines) ? lines : [lines]).filter(Boolean).join('\n');
    if (warn) c.querySelector('.cp-warn').textContent = warn;
    const acts = c.querySelector('.cp-acts');
    links.forEach((l) => {
        const b = el('<button type="button" class="cp-chip"></button>');
        b.textContent = l.label;
        b.addEventListener('click', l.go);
        acts.appendChild(b);
    });
    if (undo) {
        const at = Date.now();
        const u = el('<button type="button" class="cp-chip cp-undo">↩ تراجع</button>');
        u.addEventListener('click', async () => {
            if (Date.now() - at > UNDO_MS) { u.remove(); addMsg('عدّى وقت التراجع. عدّلها من الصفحة نفسها أو قولّي أعدّلها.', 'err'); return; }
            u.disabled = true; u.textContent = 'بيرجّع…';
            try {
                const t = await undo();
                u.remove();
                const d = el('<div class="cp-undone"></div>'); d.textContent = t || '↩ رجّعتها زي ما كانت';
                c.appendChild(d); c.classList.add('is-undone');
                pushHist('model', 'اتعمل تراجع');
                clearMoney(); changed('undo');
                try { track('copilot_undo', {}); } catch (e) { /* تجاهل */ }
            } catch (e) { u.disabled = false; u.textContent = '↩ تراجع'; addMsg(`ماقدرتش أرجّعها: ${errText(e)}`, 'err'); }
        });
        acts.appendChild(u);
    }
    if (!acts.children.length) acts.remove();
    addNode(c);
    pushHist('model', `${title}: ${(Array.isArray(lines) ? lines : [lines]).filter(Boolean).join(' | ')}`.slice(0, 600));
    return c;
}
function failCard(title, e) {
    if (isCancel(e)) { addMsg('تمام، ماغيّرتش حاجة 👍'); return; }
    addMsg(`✗ ${title}: ${errText(e)}`, 'err');
    if (isPlanErr(e)) chips(['شوف الباقات 👑'], () => { location.href = 'subscription.html'; });
}
function working(text) {
    const n = el('<div class="cp-working"><i class="cp-spin"></i><span></span></div>');
    n.querySelector('span').textContent = text;
    return addNode(n);
}

async function studentSchedules(studentId) {
    const d = await api.getSchedules();
    return ((d && d.schedules) || []).filter((s) => String(s.student_id) === String(studentId));
}
async function billingOf(studentId) {
    const ov = await api.getStudentOverview(studentId, { limit: 1 });
    return (ov && ov.billing) || {};
}

/** أمر واحد أو أكتر من السيرفر → تنفيذ على طول */
// v100: فلوس طالب الأكاديمية مع الأكاديمية — المساعد مايسجلش/يعدّلش فيها
const ACAD_MONEY = ['record_payment', 'update_billing', 'adjust_balance'];
async function proposal(r) {
    const run = EXEC[r.action];
    if (!run) { addMsg('مافهمتش الطلب كويس، جرّب تاني.', 'err'); return; }
    if (ACAD_MONEY.includes(r.action) && r.student && isAcademyStudentCached(r.student.id)) {
        const t = `حساب ${r.student.name || 'الطالب ده'} مع الأكاديمية، فالدفع والأسعار بتتسجل عندهم. تقدر تشوف نصيبك من «مستحقاتي» في صفحة الأكاديمية.`;
        addMsg(t); pushHist('model', t);
        return;
    }
    const w = working('بنفّذ…');
    try { await run(r); } catch (e) { failCard('ماتنفّذش', e); } finally { w.remove(); scroll(); }
}
async function multi(r) {
    for (const it of (r.items || []).slice(0, 5)) await proposal(it);
    (r.notes || []).forEach((t) => addMsg(t));
}

const EXEC = {
    async add_students(r) {
        const defSub = teacherSubject();
        const out = []; const created = []; let planStop = false; const warns = [];
        for (const it of r.items || []) {
            const sub = mapSubject(it.subject, defSub);
            const name = (sub.extra ? `${it.name} - ${sub.extra}` : it.name).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
            let id = null;
            try {
                const res = await api.createStudent({ name, phone: it.phone || null, guardian_phone: it.guardian_phone || null, subject: sub.code, email: null, lesson_link: null, current_topic: null });
                id = idOf(res);
                gtm('student_added', { students_count: 1, method: 'copilot' });
                try { localStorage.setItem('tm_has_student', '1'); } catch (e) { /* تجاهل */ }
            } catch (e) { out.push(`✗ ${name}: ${errText(e)}`); if (isPlanErr(e)) { planStop = true; break; } continue; }
            if (id) created.push(id);
            if (it.duplicate) warns.push(`«${it.duplicate}» كان موجود قبل كده — لو ده نفس الطالب دوس «تراجع».`);
            const notes = [];
            if (id && it.schedule) {
                const res = await Promise.allSettled(it.schedule.days.map((d) => api.createSchedule({ student_id: id, day_of_week: d, start_time: it.schedule.time, duration_minutes: it.schedule.duration, recurrence_type: 'weekly', recurrence_group_id: null, start_date: null })));
                const ok = res.filter((x) => x.status === 'fulfilled').length;
                if (ok) { notes.push(`${daysText(it.schedule.days)} ${t12(it.schedule.time)}`); gtm('schedule_saved', { days_count: ok, recurrence: 'weekly' }); }
                if (ok < res.length) notes.push(`${res.length - ok} ميعاد ماتحفظش`);
            }
            if (id && it.billing) {
                try {
                    if (it.billing.mode === 'prepaid') {
                        await api.studentBilling(id, 'settings', { billing_mode: 'prepaid', package_size: it.billing.size, lesson_price: String(it.billing.lesson_price || ''), count_unexcused_absence: true, opening_lessons: 0 });
                        notes.push(`باقة ${it.billing.size} حصص بـ ${money(it.billing.amount)}`);
                    } else {
                        const key = it.billing.mode === 'monthly' ? 'monthly_fee' : it.billing.mode === 'hourly' ? 'hourly_rate' : 'lesson_price';
                        await api.hub('billing_save', { student_id: id, mode: it.billing.mode, count_unexcused_absence: true, [key]: String(it.billing.amount) });
                        notes.push(`${MODE_AR[it.billing.mode]} ${money(it.billing.amount)}`);
                    }
                    gtm('billing_enabled', { billing_mode: it.billing.mode, students_count: 1 });
                } catch (e) { notes.push(`نظام الدفع ماتحفظش (${errText(e)})`); }
            }
            out.push(`✓ ${name}${notes.length ? ` — ${notes.join('، ')}` : ''}`);
        }
        clearMoney(); changed('students');
        resultCard(created.length === 1 ? 'اتضاف طالب جديد' : `اتضاف ${created.length} طلاب`, out.length ? out : ['ماتضافش حد'], {
            warn: warns.join('\n'),
            links: planStop ? [{ label: 'شوف الباقات 👑', go: () => { location.href = 'subscription.html'; } }] : [{ label: 'افتح الطلاب ←', go: () => { location.href = 'students.html'; } }],
            undo: created.length ? async () => { for (const id of created) await api.deleteStudent(id); return `↩ شيلت ${created.length === 1 ? 'الطالب اللي لسه ضايفه' : 'الطلاب اللي لسه ضايفهم'}`; } : null
        });
    },

    async add_schedule(r) {
        const s = r.schedule;
        const res = await Promise.allSettled(s.days.map((d) => api.createSchedule({ student_id: r.student.id, day_of_week: d, start_time: s.time, duration_minutes: s.duration, recurrence_type: 'weekly', recurrence_group_id: null, start_date: null })));
        const ids = res.filter((x) => x.status === 'fulfilled').map((x) => idOf(x.value)).filter(Boolean);
        const ok = res.filter((x) => x.status === 'fulfilled').length;
        const bad = res.find((x) => x.status === 'rejected');
        if (!ok) throw bad.reason;
        gtm('schedule_saved', { days_count: ok, recurrence: 'weekly' });
        changed('schedule');
        resultCard(`مواعيد ${r.student.name}`, [`✓ ${daysText(s.days)} الساعة ${t12(s.time)} (${s.duration} دقيقة)`, bad ? `✗ ${errText(bad.reason)}` : ''], {
            links: [stuLink(r.student)],
            undo: ids.length ? async () => { for (const id of ids) await api.deleteSchedule(id); return '↩ شيلت المواعيد اللي لسه ضايفها'; } : null
        });
    },

    async change_schedule(r) {
        const all = (await studentSchedules(r.student.id)).filter((s) => (s.recurrence_type || 'weekly') !== 'once');
        const affected = r.from_days && r.from_days.length ? all.filter((s) => r.from_days.includes(Number(s.day_of_week))) : all;
        const base = affected[0] || all[0] || null;
        const time = r.time || (base && sch2(base.start_time));
        const duration = r.duration || (base && Number(base.duration_minutes)) || 60;
        if (!time) { addMsg(`${r.student.name} مالوش مواعيد قبل كده. قولّي الساعة كام وأضيفها.`); return; }
        const targets = r.days && r.days.length ? r.days : affected.map((s) => Number(s.day_of_week));
        if (!targets.length) { addMsg(`${r.student.name} مالوش مواعيد قبل كده. قولّي الأيام والساعة وأضيفها.`); return; }
        const pool = [...affected];
        const undoOps = []; const lines = [];
        const payload = (day) => ({ student_id: r.student.id, day_of_week: day, start_time: time, duration_minutes: duration, recurrence_type: 'weekly', recurrence_group_id: null, start_date: null });
        const back = (s) => ({ student_id: r.student.id, day_of_week: Number(s.day_of_week), start_time: sch2(s.start_time), duration_minutes: Number(s.duration_minutes) || 60, recurrence_type: s.recurrence_type || 'weekly', recurrence_group_id: s.recurrence_group_id || null, start_date: s.start_date || null, allow_conflict: true });
        for (const day of [...new Set(targets)]) {
            let row = pool.find((s) => Number(s.day_of_week) === day) || pool.find((s) => !targets.includes(Number(s.day_of_week)));
            if (row) {
                pool.splice(pool.indexOf(row), 1);
                await api.updateSchedule(row.id, payload(day));
                const old = row; undoOps.push(() => api.updateSchedule(old.id, back(old)));
            } else {
                const res = await api.createSchedule(payload(day));
                const nid = idOf(res); if (nid) undoOps.push(() => api.deleteSchedule(nid));
            }
        }
        // الأيام القديمة اللي المدرس شالها (مثلاً بقى ييجي يومين بدل 3) — ميعاد ثابت بس، الحصص المتسجلة بتفضل زي ما هي
        for (const old of pool) {
            await api.deleteSchedule(old.id);
            undoOps.push(() => api.createSchedule(back(old)));
            lines.push(`شِلت ميعاد ${DAY_AR[old.day_of_week]} ${t12(sch2(old.start_time))} (الحصص اللي فاتت متسجلة زي ما هي)`);
        }
        lines.unshift(`✓ بقت ${daysText([...new Set(targets)])} الساعة ${t12(time)} (${duration} دقيقة)`);
        try { window.dispatchEvent(new CustomEvent('tm:schedules-changed', { detail: { studentId: r.student.id } })); } catch (e) { /* تجاهل */ }
        changed('schedule');
        resultCard(`مواعيد ${r.student.name} اتغيرت`, lines, { links: [stuLink(r.student)], undo: async () => { for (const op of undoOps.reverse()) await op(); return '↩ رجّعت المواعيد زي ما كانت'; } });
    },

    async postpone_lesson(r) {
        const rows = (await studentSchedules(r.student.id)).filter((s) => (s.recurrence_type || 'weekly') !== 'once');
        let occ = r.date; let row = null;
        if (occ) { const dow = new Date(occ + 'T12:00:00').getDay(); row = rows.find((s) => Number(s.day_of_week) === dow) || null; }
        else {
            const now = new Date();
            for (let i = 0; i < 8 && !row; i++) {
                const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, 12);
                const hit = rows.filter((s) => Number(s.day_of_week) === d.getDay()).sort((a, b) => String(a.start_time).localeCompare(String(b.start_time)));
                const ok = i > 0 ? hit[0] : hit.find((s) => sch2(s.start_time) >= `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`);
                if (ok) { row = ok; occ = ymd(d); }
            }
        }
        if (!occ) occ = ymd(new Date());
        const { saveWithConflictCheck } = await import('./groups-utils.js?v=106');
        const res = await saveWithConflictCheck((force) => api.postponeLesson({ student_id: r.student.id, schedule_id: row ? row.id : undefined, occ_date: occ, occ_time: row ? sch2(row.start_time) : undefined, new_date: r.new_date, new_time: r.new_time, mode: 'once', note: r.note || '', force }));
        if (!res) { addMsg('تمام، ماأجّلتش 👍'); return; }
        if (res.invalid) throw { error: { message: 'مقدرتش ألاقي الحصة دي في الجدول. قولّي يومها بالظبط.' } };
        clearMoney();
        try { window.dispatchEvent(new CustomEvent('tm:schedules-changed')); } catch (e) { /* تجاهل */ }
        gtm('lesson_postponed', { mode: 'once' });
        changed('schedule');
        resultCard(`حصة ${r.student.name} اتأجلت`, [`✓ من ${fmtDate(occ)}${row ? ` ${t12(sch2(row.start_time))}` : ''} ← ${fmtDate(r.new_date)} ${t12(r.new_time)}`, 'المواعيد الثابتة زي ما هي'], {
            links: [{ label: 'افتح الجدول ←', go: () => { location.href = 'schedule.html'; } }]
        });
    },

    async record_lesson(r) {
        const reqId = uuidv4();
        const f = r.fields || {};
        if (r.attendance !== 'present') {
            const res = await api.saveLesson({ action: 'absence', attendance: r.attendance, student_id: r.student.id, lesson_id: null, local_date: r.date, notes: f.notes || null, client_request_id: reqId }, { queueOffline: true, label: `غياب ${r.student.name}` });
            gtm('absence_saved', { attendance: r.attendance });
            clearMoney(); changed('lesson');
            const lid = res && !res.queued ? (res.lesson_id || idOf(res)) : null;
            resultCard('اتسجل الغياب', [`✓ ${r.student.name}: ${ATT_AR[r.attendance]} — ${fmtDate(r.date)}`], {
                links: [stuLink(r.student)],
                undo: lid ? async () => { await api.saveLesson({ action: 'delete', student_id: r.student.id, lesson_id: lid }); return '↩ شيلت الغياب اللي لسه مسجّله'; } : null
            });
            return;
        }
        const rate = f.rating || null;
        const fields = { lesson_content: f.lesson_content, homework: f.homework || 'لا يوجد واجب', next_assignment: '', performance: [f.performance, f.notes].filter(Boolean).join(' — '), notes: '', memorization: rate, recitation: rate, revision: rate, homework_status: null };
        const res = await api.saveLesson({ action: 'complete', student_id: r.student.id, lesson_id: null, ...fields, local_date: r.date, client_request_id: reqId, local_time: null, current_topic: null }, { queueOffline: true, label: `حصة ${r.student.name}` });
        gtm('lesson_saved', { lesson_mode: 'copilot', minutes: 0, has_rating: !!rate });
        try { localStorage.setItem('tm_has_lesson', '1'); } catch (e) { /* تجاهل */ }
        clearMoney(); changed('lesson');
        const lid = res && !res.queued ? (res.lesson_id || idOf(res)) : null;
        resultCard(`اتسجلت حصة ${r.student.name}`, [`✓ ${fmtDate(r.date)}: ${f.lesson_content}`, rate ? `التقييم: ${RATE_AR[rate]}` : '', f.homework ? `الواجب: ${f.homework}` : '', res && res.queued ? 'مفيش نت — هتتبعت لوحدها أول ما النت يرجع' : ''], {
            links: [{ label: 'جهّز تقرير ولي الأمر 📝', go: () => openReport(r, fields) }, stuLink(r.student)],
            undo: lid ? async () => { await api.saveLesson({ action: 'delete', student_id: r.student.id, lesson_id: lid }); return '↩ شيلت الحصة اللي لسه مسجّلها'; } : null
        });
        if (r.send_report) openReport(r, fields);
    },

    async record_external_lessons(r) {
        const b = await billingOf(r.student.id).catch(() => ({}));
        const note = `${r.count} ${r.count === 1 ? 'حصة' : 'حصص'} برّه التطبيق`;
        if (PKG.includes(b.mode) && !(r.dates && r.dates.length)) {
            const res = await api.studentBilling(r.student.id, 'adjust', { lessons_count: -r.count, note: `${note} (المساعد)` });
            const pid = idOf(res);
            clearMoney(); changed('billing');
            resultCard(`حصص ${r.student.name} برّه التطبيق`, [`✓ اتحسب ${note} من رصيد الباقة`], {
                links: [stuLink(r.student)],
                undo: async () => {
                    if (pid) await api.studentBilling(r.student.id, 'delete_payment', { payment_id: pid });
                    else await api.studentBilling(r.student.id, 'adjust', { lessons_count: r.count, note: 'تراجع عن حصص برّه التطبيق' });
                    return '↩ رجّعت الرصيد زي ما كان';
                }
            });
            return;
        }
        const today = ymd(new Date());
        const dates = Array.from({ length: r.count }, (_, i) => (r.dates && r.dates[i]) || today);
        const ids = []; let queued = 0; let fail = null;
        for (const d of dates) {
            try {
                const res = await api.saveLesson({ action: 'complete', student_id: r.student.id, lesson_id: null, lesson_content: r.content || 'حصة برّه التطبيق', homework: 'لا يوجد واجب', next_assignment: '', performance: '', notes: 'اتسجلت بالمساعد: حصة برّه التطبيق', memorization: null, recitation: null, revision: null, homework_status: null, local_date: d, client_request_id: uuidv4(), local_time: null, current_topic: null }, { queueOffline: true, label: `حصة ${r.student.name}` });
                if (res && res.queued) queued++; else { const id = res && (res.lesson_id || idOf(res)); if (id) ids.push(id); }
            } catch (e) { fail = e; break; }
        }
        const done = dates.length - (fail ? dates.length - ids.length - queued : 0);
        if (!ids.length && !queued && fail) throw fail;
        clearMoney(); changed('lesson');
        resultCard(`حصص ${r.student.name} برّه التطبيق`, [`✓ اتسجل ${ids.length + queued} من ${dates.length} (${[...new Set(dates)].map(fmtDate).join('، ')})`, 'وبتتحسب في الحساب زي أي حصة', fail ? `✗ الباقي: ${errText(fail)}` : ''], {
            links: [stuLink(r.student)],
            undo: ids.length ? async () => { for (const id of ids) await api.saveLesson({ action: 'delete', student_id: r.student.id, lesson_id: id }); return '↩ شيلت الحصص اللي لسه مسجّلها'; } : null
        });
        void done;
    },

    async record_payment(r) {
        const b = await billingOf(r.student.id).catch(() => ({}));
        if (!b.mode) {
            const t = `لسه مفيش نظام دفع لـ ${r.student.name}. قولّي نظامه وسعره (مثلاً: «${r.student.name.split(' ')[0]} بالحصة بـ 150» أو «باقة 8 حصص بـ 800») وأسجّل الدفعة على طول.`;
            addMsg(t); pushHist('model', t);
            return;
        }
        if (MONEY.includes(b.mode)) {
            if (!r.amount) { addMsg(`${r.student.name} دفع كام؟`); return; }
            const data = { student_id: r.student.id, amount: String(r.amount), note: r.note || '' };
            if (b.mode === 'monthly' && r.month) data.period = r.month;
            const res = await api.hub('pay_add', data);
            const pid = idOf(res);
            gtm('billing_action', { action: 'pay_add' });
            clearMoney(); changed('billing');
            resultCard('اتسجلت الدفعة', [`✓ ${money(r.amount)} من ${r.student.name}${r.month ? ` عن ${r.month}` : ''}`], {
                links: [stuLink(r.student)],
                undo: pid ? async () => { await api.hub('pay_delete', { id: pid }); return '↩ شيلت الدفعة اللي لسه مسجّلها'; } : null
            });
            return;
        }
        const size = Math.max(1, parseInt(b.package_size, 10) || 1);
        const price = Number(b.lesson_price) || 0;
        const count = r.lessons_count || (r.amount && price ? Math.max(1, Math.round(r.amount / price)) : size);
        const res = await api.studentBilling(r.student.id, 'add_payment', { lessons_count: count, amount: r.amount ? String(r.amount) : '', note: r.note || '' });
        const pid = idOf(res);
        gtm('billing_action', { action: 'add_payment' });
        clearMoney(); changed('billing');
        resultCard('اتسجلت الدفعة', [`✓ ${r.student.name}: ${count} ${count === 1 ? 'حصة' : 'حصص'}${r.amount ? ` — ${money(r.amount)}` : ''}`], {
            links: [stuLink(r.student)],
            undo: pid ? async () => { await api.studentBilling(r.student.id, 'delete_payment', { payment_id: pid }); return '↩ شيلت الدفعة اللي لسه مسجّلها'; } : null
        });
    },

    async update_billing(r) {
        const b = await billingOf(r.student.id);
        const m = b.money || {};
        const c = r.changes || {};
        const prev = { mode: b.mode || null, size: b.package_size, price: b.lesson_price != null ? b.lesson_price : m.lesson_price, fee: m.monthly_fee, rate: m.hourly_rate, cu: b.count_unexcused_absence !== false };
        let mode = c.mode || b.mode || (c.monthly_fee ? 'monthly' : c.hourly_rate ? 'hourly' : (c.package_price || c.package_size) ? 'prepaid' : 'per_lesson');
        if (!c.mode && c.monthly_fee && b.mode !== 'monthly') mode = 'monthly';
        if (!c.mode && c.hourly_rate && b.mode !== 'hourly') mode = 'hourly';
        if (!c.mode && (c.package_price || c.package_size) && !PKG.includes(b.mode)) mode = 'prepaid';
        const cu = c.count_unexcused != null ? c.count_unexcused : prev.cu;
        const apply = async (md, v) => {
            if (PKG.includes(md)) {
                const data = { billing_mode: md, package_size: v.size, lesson_price: v.price == null || v.price === '' ? '' : String(v.price), count_unexcused_absence: v.cu };
                if (!PKG.includes(b.mode)) data.opening_lessons = 0;
                return api.studentBilling(r.student.id, 'settings', data);
            }
            const key = md === 'monthly' ? 'monthly_fee' : md === 'hourly' ? 'hourly_rate' : 'lesson_price';
            const val = md === 'monthly' ? v.fee : md === 'hourly' ? v.rate : v.price;
            return api.hub('billing_save', { student_id: r.student.id, mode: md, count_unexcused_absence: v.cu, [key]: String(val) });
        };
        let next; let line;
        if (PKG.includes(mode)) {
            const size = c.package_size || parseInt(prev.size, 10) || 8;
            const price = c.lesson_price || (c.package_price ? Math.round((c.package_price / size) * 100) / 100 : prev.price);
            next = { size, price, cu };
            line = `${mode === 'prepaid' ? 'باقة مقدمة' : 'الدفع بعد الحصص'}: ${size} حصص${price ? ` — الحصة ${money(price)} (الباقة ${money(price * size)})` : ''}`;
        } else {
            const v = mode === 'monthly' ? (c.monthly_fee || prev.fee) : mode === 'hourly' ? (c.hourly_rate || prev.rate) : (c.lesson_price || (b.mode === 'per_lesson' ? prev.price : null));
            if (!v) { addMsg(`${MODE_AR[mode]} بكام لـ ${r.student.name}؟`); return; }
            next = { fee: v, rate: v, price: v, cu };
            line = `${MODE_AR[mode]}: ${money(v)}`;
        }
        await apply(mode, next);
        clearMoney(); changed('billing');
        gtm('billing_enabled', { billing_mode: mode, students_count: 1 });
        resultCard(`حساب ${r.student.name} اتعدّل`, [`✓ ${line}`, c.count_unexcused != null ? `الغياب من غير عذر ${cu ? 'بيتحسب' : 'مش بيتحسب'}` : '', 'الحصص والدفعات اللي فاتت زي ما هي'], {
            links: [{ label: 'افتح الحساب ←', go: () => { location.href = `student.html?id=${encodeURIComponent(r.student.id)}#billing`; } }],
            undo: async () => {
                if (!prev.mode) await api.studentBilling(r.student.id, 'disable', {});
                else await apply(prev.mode, { size: parseInt(prev.size, 10) || 8, price: prev.price, fee: prev.fee, rate: prev.rate, cu: prev.cu });
                return '↩ رجّعت نظام الدفع زي ما كان';
            }
        });
    },

    async adjust_balance(r) {
        const b = await billingOf(r.student.id).catch(() => ({}));
        if (!PKG.includes(b.mode)) {
            const t = b.mode
                ? `${r.student.name} حسابه ${MODE_AR[b.mode]} بالفلوس، فمفيش رصيد حصص أعدّله. لو عايز تخصم فلوس قولّي «سجّل دفعة لـ ${r.student.name.split(' ')[0]} بكذا».`
                : `لسه مفيش نظام دفع لـ ${r.student.name}. قولّي نظامه وسعره الأول.`;
            addMsg(t); pushHist('model', t); return;
        }
        const res = await api.studentBilling(r.student.id, 'adjust', { lessons_count: r.lessons, note: r.reason || (r.lessons > 0 ? 'إضافة يدوية (المساعد)' : 'خصم يدوي (المساعد)') });
        const pid = idOf(res);
        clearMoney(); changed('billing');
        resultCard(`رصيد ${r.student.name}`, [`✓ ${r.lessons > 0 ? `اتضاف ${r.lessons}` : `اتخصم ${-r.lessons}`} ${Math.abs(r.lessons) === 1 ? 'حصة' : 'حصص'}${r.reason ? ` (${r.reason})` : ''}`], {
            links: [stuLink(r.student)],
            undo: async () => {
                if (pid) await api.studentBilling(r.student.id, 'delete_payment', { payment_id: pid });
                else await api.studentBilling(r.student.id, 'adjust', { lessons_count: -r.lessons, note: 'تراجع' });
                return '↩ رجّعت الرصيد زي ما كان';
            }
        });
    },

    async update_student(r) {
        const data = await api.getStudent(r.student.id);
        const cur = (data && (data.student || data.data || data)) || {};
        const f = { ...(r.fields || {}) };
        const lines = [];
        if (f.subject_text) {
            const sub = mapSubject(f.subject_text, '');
            if (sub.code && sub.code !== 'other' && !sub.extra) f.subject = sub.code;
            else if (!f.name) f.name = `${String(cur.name || r.student.name).split(' - ')[0]} - ${f.subject_text}`;
            delete f.subject_text;
        }
        const LBL = { name: 'الاسم', phone: 'رقم الطالب', guardian_phone: 'رقم ولي الأمر', guardian_name: 'اسم ولي الأمر', subject: 'المادة', lesson_link: 'رابط الحصة', current_topic: 'وصل لـ', report_to: 'التقارير' };
        const prev = {};
        Object.keys(f).forEach((k) => { prev[k] = cur[k] == null ? '' : cur[k]; lines.push(`✓ ${LBL[k] || k}: ${k === 'report_to' ? ({ guardian: 'لولي الأمر', student: 'للطالب', auto: 'تلقائي' }[f[k]]) : f[k]}`); });
        if (!Object.keys(f).length) { addMsg('مافيش حاجة تتغير.'); return; }
        await api.updateStudentInfo(r.student.id, f);
        changed('students');
        resultCard(`بيانات ${r.student.name} اتعدّلت`, lines, {
            links: [stuLink(r.student)],
            undo: async () => { await api.updateStudentInfo(r.student.id, prev); return '↩ رجّعت البيانات زي ما كانت'; }
        });
    },

    async set_student_status(r) {
        const { setStudentStatus } = await import('./student-actions.js?v=106');
        const before = r.student.status || 'active';
        const ok = await setStudentStatus({ id: r.student.id, name: r.student.name }, r.status);
        if (!ok) throw { error: { message: 'ماتغيرتش الحالة' } };
        changed('students');
        const T = { active: 'رجع للطلاب النشطين', paused: 'اتوقف مؤقتًا (مش هيظهر في جدولك وتذكيراتك لحد ما ترجّعه)', archived: 'اتنقل للأرشيف (سجله وحصصه وحسابه محفوظين)' };
        resultCard(r.student.name, [`✓ ${T[r.status]}`], {
            links: [stuLink(r.student)],
            undo: async () => { await api.updateStudentInfo(r.student.id, { status: before }); return '↩ رجّعته زي ما كان'; }
        });
    },

    async add_to_group(r) {
        const groups = (await api.listGroups()).filter((g) => !g.archived);
        const q = norm(r.group).replace(/^(مجموعه|جروب|حلقه)\s+/, '');
        let hits = groups.filter((g) => norm(g.name) === norm(r.group) || norm(g.name) === q);
        if (!hits.length) hits = groups.filter((g) => norm(g.name).includes(q) || q.includes(norm(g.name)));
        if (!hits.length) {
            addMsg(groups.length ? `مش لاقي مجموعة اسمها «${r.group}». مجموعاتك:` : 'لسه مفيش مجموعات. اعمل مجموعة من صفحة المجموعات وبعدين قولّي أضيف مين.');
            if (groups.length) chips(groups.slice(0, 8).map((g) => g.name), (t, c) => { c.remove(); proposal({ ...r, group: t }); });
            return;
        }
        if (hits.length > 1) { addMsg('تقصد أنهي مجموعة؟'); chips(hits.slice(0, 6).map((g) => g.name), (t, c) => { c.remove(); proposal({ ...r, group: t }); }); return; }
        const g = hits[0];
        const ids = r.students.map((s) => s.id);
        await api.setGroupMembers(g.id, ids, []);
        changed('groups');
        resultCard(`مجموعة ${g.name}`, [`✓ اتضاف: ${r.students.map((s) => s.name).join('، ')}`], {
            links: [{ label: 'افتح المجموعة ←', go: () => { location.href = `group.html?id=${encodeURIComponent(g.id)}`; } }],
            undo: async () => { await api.setGroupMembers(g.id, [], ids); return '↩ شيلتهم من المجموعة تاني'; }
        });
    },

    async send_to_student(r) {
        let url = ''; let gameTitle = '';
        if (r.game) {
            const found = await findGame(r.game);
            if (!found) {
                addMsg(`مش لاقي لعبة اسمها «${r.game}» في ألعابك ولا في ألعاب المدرسين.`);
                chips(['افتح الألعاب ←'], () => { location.href = 'games.html'; });
                if (!r.text) return;
            } else {
                const sh = await api.hub('game_share', { id: found.id });
                url = `${location.origin}/play.html?g=${encodeURIComponent(sh.share_code)}`;
                gameTitle = found.title;
            }
        }
        const head = r.kind === 'homework' ? '📚 واجب' : '✉️ رسالة';
        const body = [r.text ? `${head}: ${r.text}` : head, url ? `🎮 العب «${gameTitle}» من هنا: ${url}` : ''].filter(Boolean).join('\n');
        if (r.all) {
            const d = await api.studentPortal({ action: 'msg_send', to_all: true, body });
            resultCard('اتبعتت لكل الطلاب', [`✓ ${body}`, 'هتظهر في صفحة كل طالب ومعاها تنبيه'], { undo: d && d.message && d.message.id ? async () => { await api.studentPortal({ action: 'msg_delete', msg_id: d.message.id }); return '↩ شيلت الرسالة'; } : null });
            return;
        }
        const d = await api.studentPortal({ action: 'msg_send', student_id: r.student.id, body });
        const mid = d && d.message && d.message.id;
        let st = null;
        try { const x = await api.getStudent(r.student.id); st = (x && (x.student || x.data || x)) || null; } catch (e) { /* تجاهل */ }
        const ph = st && (st.guardian_phone || st.phone);
        const links = [];
        if (ph) {
            const { whatsappUrl } = await import('./billing.js?v=106').catch(() => ({}));
            const wa = typeof whatsappUrl === 'function' ? whatsappUrl(ph, body) : `https://wa.me/${String(ph).replace(/\D/g, '')}?text=${encodeURIComponent(body)}`;
            links.push({ label: 'ابعته واتساب كمان 💬', go: () => { window.open(wa, '_blank', 'noopener'); } });
        }
        links.push(stuLink(r.student));
        resultCard(r.kind === 'homework' ? `واجب ${r.student.name}` : `رسالة لـ ${r.student.name}`, [`✓ ${body}`, 'وصلت في صفحة الطالب ومعاها تنبيه (لو التنبيهات شغالة عنده)'], {
            links,
            undo: mid ? async () => { await api.studentPortal({ action: 'msg_delete', msg_id: mid }); return '↩ شيلت الرسالة من صفحة الطالب'; } : null
        });
    }
};

/** لعبة بالاسم: ألعاب المدرس الأول، وبعدين ألعاب المدرسين الجاهزة (بتتنسخ عنده) */
async function findGame(name) {
    const q = norm(name);
    const pick = (list) => { const L = list || []; return L.find((g) => norm(g.title) === q) || L.find((g) => norm(g.title).includes(q) || q.includes(norm(g.title))); };
    try { const mine = await api.hub('games_list'); const g = pick(mine && mine.games); if (g) return g; } catch (e) { /* تجاهل */ }
    try {
        const pub = await api.hub('games_public_list', { q: name });
        const p = pick(pub && (pub.games || pub.items)) || ((pub && (pub.games || pub.items)) || [])[0];
        if (p) { const c = await api.hub('game_copy', { public_id: p.id }); const g = (c && (c.game || c)) || null; if (g && g.id) return { id: g.id, title: g.title || p.title }; }
    } catch (e) { /* تجاهل */ }
    return null;
}

/** خطوات بالترتيب + زرار للمكان */
function guide(r) {
    const c = el('<div class="cp-card cp-guide"><h4></h4><ol></ol></div>');
    c.querySelector('h4').textContent = r.title || 'الخطوات';
    const ol = c.querySelector('ol');
    (r.steps || []).forEach((s) => { const li = document.createElement('li'); li.textContent = s; ol.appendChild(li); });
    if (r.tip) { const t = el('<div class="cp-tip"></div>'); t.textContent = `💡 ${r.tip}`; c.appendChild(t); }
    addNode(c);
    pushHist('model', `${r.title}: ${(r.steps || []).join(' ← ')}`.slice(0, 600));
    if (r.page && r.page !== 'none') navButton(r.page);
}

async function openReport(r, fields) {
    try {
        const [{ openLessonReport }, data] = await Promise.all([import('./report.js?v=106'), api.getStudent(r.student.id)]);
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
