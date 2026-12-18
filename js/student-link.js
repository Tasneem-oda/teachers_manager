/**
 * student-link.js — v53: رابط الطالب + تذكير الطالب قبل الحصة + رسايل المدرس للطلاب
 * ------------------------------------------------------------------
 *  - mountStudentLinkCard(el, student): كارت في صفحة الطالب (ابعت الرابط على واتساب، حالة التذكير، رسالة للطالب)
 *  - openBroadcast(): رسالة لكل الطلاب مرة واحدة (بتظهر في صفحاتهم + تنبيه على الموبايل)
 *  - mountStudentReminderSettings(el): في الإعدادات — المدرس يحدد قبل الحصة بقد إيه يوصل التذكير للطالب
 * الرسايل اتجاه واحد (المدرس → الطالب) عشان أمان الأطفال: الطالب بيقرا بس ومابيردش من البرنامج.
 */
import { api } from './api.js?v=110';
import { ErrorHandler, tmConfirm, firstName } from './utils.js?v=110';
import { CONFIG } from './config.js?v=110';
import { whatsappUrl } from './billing.js?v=110';

// v106: الرابط من نفس الموقع المفتوح (نسخة الاختبار بتدي رابط الاختبار)، والموقع الأساسي لو مش على http(s)
const SITE = (typeof location !== 'undefined' && /^https?:$/.test(location.protocol)) ? location.origin : CONFIG.SITE_URL;
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const AR = '٠١٢٣٤٥٦٧٨٩';
const ar = (n) => String(n).replace(/\d/g, (d) => AR[d]);
export const linkUrl = (token) => `${SITE}/s/?t=${token}`;

export function minutesLabel(m) {
    if (m == null) return 'مقفول';
    m = Number(m);
    if (m === 15) return 'قبلها بربع ساعة';
    if (m === 30) return 'قبلها بنص ساعة';
    if (m === 60) return 'قبلها بساعة';
    if (m === 90) return 'قبلها بساعة ونص';
    if (m === 120) return 'قبلها بساعتين';
    if (m % 60 === 0) return `قبلها بـ ${ar(m / 60)} ساعات`;
    return `قبلها بـ ${ar(m)} دقيقة`;
}

const STYLE = `
.slk-card .x-card-title { gap: .5rem; }
.slk-state { display: flex; align-items: flex-start; gap: .55rem; background: #F4F8F6; border-radius: 12px; padding: .65rem .8rem; font-size: .88rem; line-height: 1.7; color: var(--text-primary); margin-bottom: .8rem; }
.slk-state.ok { background: #EAF6EF; }
.slk-state.warn { background: #FFF7EA; }
.slk-state b { display: block; }
.slk-state small { color: var(--text-secondary); font-size: .82rem; }
.slk-row { display: flex; flex-wrap: wrap; gap: .5rem; }
.slk-row .btn { flex: 1 1 auto; min-height: 44px; justify-content: center; }
.slk-wa { background: #1F9D55 !important; border-color: #1F9D55 !important; color: #fff !important; }
.slk-sub { display: flex; align-items: center; justify-content: space-between; gap: .5rem; flex-wrap: wrap; margin-top: .7rem; font-size: .84rem; color: var(--text-secondary); }
.slk-sub a, .slk-sub button { color: var(--primary); background: none; border: 0; font: inherit; cursor: pointer; padding: .3rem 0; min-height: 36px; text-decoration: none; }
.slk-msg { margin-top: .9rem; border-top: 1px solid var(--border); padding-top: .9rem; }
.slk-msg h4 { margin: 0 0 .45rem; font-size: .92rem; }
.slk-msg textarea { width: 100%; min-height: 76px; resize: vertical; border: 1.5px solid var(--border); border-radius: 12px; padding: .6rem .7rem; font: inherit; font-size: .92rem; background: var(--card-bg); color: var(--text-primary); box-sizing: border-box; }
.slk-msg textarea:focus { outline: none; border-color: var(--primary); }
.slk-msg .slk-send { display: flex; align-items: center; justify-content: space-between; gap: .5rem; margin-top: .45rem; flex-wrap: wrap; }
.slk-msg .slk-send small { color: var(--text-secondary); font-size: .78rem; flex: 1 1 160px; line-height: 1.6; }
.slk-list { list-style: none; margin: .7rem 0 0; padding: 0; display: flex; flex-direction: column; gap: .45rem; }
.slk-list li { display: flex; gap: .5rem; align-items: flex-start; background: #F6F4F8; border-radius: 10px; padding: .5rem .65rem; font-size: .86rem; line-height: 1.7; }
.slk-list li p { margin: 0; flex: 1 1 auto; min-width: 0; overflow-wrap: anywhere; white-space: pre-line; }
.slk-list li small { display: block; color: var(--text-secondary); font-size: .74rem; }
.slk-list li button { flex: none; background: none; border: 0; color: var(--text-secondary); cursor: pointer; font-size: 1rem; min-width: 32px; min-height: 32px; }
.slk-more { position: relative; }
.slk-menu { position: absolute; inset-inline-end: 0; top: 100%; z-index: 20; background: var(--card-bg, #fff); border: 1px solid var(--border); border-radius: 12px; box-shadow: 0 10px 30px rgba(0,0,0,.12); padding: .3rem; min-width: 220px; }
.slk-menu button { display: block; width: 100%; text-align: start; background: none; border: 0; padding: .6rem .7rem; font: inherit; font-size: .88rem; border-radius: 8px; cursor: pointer; color: var(--text-primary); min-height: 40px; }
.slk-menu button:hover { background: #F4F1F7; }
.slk-menu button.danger { color: #B3261E; }
.slk-bc textarea { width: 100%; min-height: 120px; border: 1.5px solid var(--border); border-radius: 12px; padding: .7rem; font: inherit; box-sizing: border-box; }
.slk-bc .slk-note { font-size: .84rem; color: var(--text-secondary); line-height: 1.7; margin: .5rem 0 0; }
.slk-set .rm-q { font-weight: 700; color: var(--text-primary); margin: 0 0 .45rem; font-size: .95rem; }
.slk-set .rm-seg { display: flex; flex-wrap: wrap; gap: .4rem; margin-bottom: .6rem; }
.slk-set .rm-seg button { border: 1.5px solid var(--border); background: var(--card-bg); color: var(--text-primary); border-radius: 12px; padding: .55rem .9rem; font: inherit; font-size: .9rem; font-weight: 600; cursor: pointer; min-height: 44px; }
.slk-set .rm-seg button[aria-pressed="true"] { border-color: var(--primary); background: #F2ECF7; color: var(--primary); }
.slk-set .rm-saved { font-size: .8rem; color: var(--success-text, #2E7D32); margin-top: .4rem; min-height: 1.1em; }
.slk-set .slk-custom { display: inline-flex; align-items: center; gap: .4rem; font-size: .9rem; }
.slk-set .slk-custom input { width: 84px; min-height: 40px; border: 1.5px solid var(--border); border-radius: 10px; padding: 0 .5rem; font: inherit; text-align: center; }
.slk-how { margin: .8rem 0 0; padding-inline-start: 1.2rem; font-size: .86rem; line-height: 1.9; color: var(--text-secondary); }
`;
function injectStyle() {
    if (document.getElementById('slk-style')) return;
    const s = document.createElement('style');
    s.id = 'slk-style';
    s.textContent = STYLE;
    document.head.appendChild(s);
}

async function portal(payload) { return api.studentPortal(payload); }

let settingsCache = null;
async function loadSettings() {
    if (settingsCache) return settingsCache;
    try { const d = await portal({ action: 'settings_get' }); settingsCache = (d && d.settings) || { remind_minutes: 60, remind_at_start: false }; } catch (e) { settingsCache = { remind_minutes: 60, remind_at_start: false }; }
    return settingsCache;
}

function waText(student, url) {
    const n = firstName(student && student.name) || 'الطالب';
    return `السلام عليكم 👋\nده رابط صفحة ${n} للحصص:\n${url}\n\nفيها ميعاد الحصة الجاية ولينكها، والحصص اللي فاتت والتقارير والاختبارات والواجب ورسايلي. ولو دوستوا «فعّل التنبيهات» هيوصلكم تنبيه على الموبايل قبل كل حصة 🔔\nالرابط خاص بـ ${n} — ماتبعتوهوش لحد تاني.`;
}
const studentPhone = (s) => (s ? ((s.report_to === 'student' ? s.phone : s.guardian_phone) || s.guardian_phone || s.phone || '') : '');

async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) {
        try { const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return ok; } catch (err) { return false; }
    }
}

const relTime = (iso) => {
    const t = Date.parse(iso);
    if (!Number.isFinite(t)) return '';
    const m = Math.round((Date.now() - t) / 60000);
    if (m < 2) return 'دلوقتي';
    if (m < 60) return `من ${ar(m)} دقيقة`;
    const h = Math.round(m / 60);
    if (h < 24) return h === 1 ? 'من ساعة' : h === 2 ? 'من ساعتين' : `من ${ar(h)} ساعات`;
    const d = new Date(t);
    return `${ar(d.getDate())}/${ar(d.getMonth() + 1)}`;
};

// ------------------------------------------------------------------ كارت صفحة الطالب
export function mountStudentLinkCard(el, student) {
    if (!el || !student || !student.id) return;
    injectStyle();
    const st = { status: null, token: null, messages: [], loading: true, menu: false };

    const stateHtml = () => {
        const s = st.status;
        if (st.loading) return `<div class="slk-state"><span>⏳</span><div><b>بنشوف حالة الرابط…</b></div></div>`;
        if (!s) return `<div class="slk-state"><span>📲</span><div><b>ابعت لـ${esc(firstName(student.name))} رابط صفحته</b><small>هيشوف فيها ميعاد الحصة ولينكها وحصصه اللي فاتت وتقاريره والاختبارات ورسايلك، ويوصله تذكير قبل الحصة.</small></div></div>`;
        if (Number(s.push_devices) > 0) return `<div class="slk-state ok"><span>✅</span><div><b>التذكير شغّال${Number(s.push_devices) > 1 ? ` على ${ar(s.push_devices)} أجهزة` : ''}</b><small>${esc(firstName(student.name))} هيوصله تنبيه قبل كل حصة ورسايلك.</small></div></div>`;
        if (s.first_opened_at) return `<div class="slk-state warn"><span>👀</span><div><b>فتح الرابط بس لسه مافعّلش التذكير</b><small>فكّره يدوس «فعّل التذكير» في الصفحة. لحد ما يفعّله، فكّره بنفسك على واتساب.</small></div></div>`;
        return `<div class="slk-state warn"><span>📨</span><div><b>الرابط لسه ماتفتحش</b><small>لو مابعتهوش، ابعته تاني على واتساب.</small></div></div>`;
    };

    const msgsHtml = () => (st.messages.length ? `<ul class="slk-list">${st.messages.slice(0, 4).map((m) => `<li><p>${esc(m.body)}<small>${relTime(m.created_at)}${m.student_id ? '' : ' · لكل الطلاب'}</small></p>${m.student_id ? `<button type="button" data-del="${esc(m.id)}" aria-label="امسح الرسالة" title="امسح الرسالة">×</button>` : ''}</li>`).join('')}</ul>` : '');

    const render = () => {
        el.innerHTML = `
            <div class="x-card-title"><h3>📲 صفحة الطالب والتذكير</h3>
                <div class="slk-more"><button type="button" class="x-link" data-more aria-haspopup="menu" aria-expanded="${st.menu}">⋯</button>
                ${st.menu ? `<div class="slk-menu" role="menu"><button type="button" role="menuitem" data-act="preview">👁️ افتح صفحة الطالب</button><button type="button" role="menuitem" data-act="new">🔄 رابط جديد (القديم يقف)</button><button type="button" role="menuitem" class="danger" data-act="revoke">⛔ إيقاف الرابط</button></div>` : ''}</div>
            </div>
            ${stateHtml()}
            <div class="slk-row">
                <button type="button" class="btn btn-sm slk-wa" data-act="wa">ابعت الرابط على واتساب</button>
                <button type="button" class="btn btn-sm btn-ghost" data-act="copy">نسخ الرابط</button>
                <button type="button" class="btn btn-sm btn-ghost" data-act="test">📝 ابعتله اختبار</button>
            </div>
            <div class="slk-sub"><span data-remind>⏰ التذكير: …</span><a href="settings.html#sec-students">تغيير</a></div>
            <div class="slk-msg">
                <h4>💬 رسالة لـ${esc(firstName(student.name))}</h4>
                <textarea data-text maxlength="1000" placeholder="مثلًا: راجع سورة الملك قبل الحصة 🌟"></textarea>
                <div class="slk-send"><small>بتظهر في صفحته ويوصله تنبيه لو مفعّل التذكير. الطالب بيقرا بس، مابيردش من البرنامج.</small><button type="button" class="btn btn-sm" data-act="send">ابعت</button></div>
                ${msgsHtml()}
            </div>`;
        loadSettings().then((s) => { const r = el.querySelector('[data-remind]'); if (r) r.textContent = `⏰ التذكير: ${minutesLabel(s.remind_minutes)}${s.remind_at_start ? ' + وقت الحصة' : ''}`; });
    };

    const ensureLink = async (fresh) => {
        const d = await portal({ action: fresh ? 'link_new' : 'link', student_id: student.id });
        st.token = d && d.link;
        if (!st.token) throw new Error('no link');
        if (!st.status) st.status = { student_id: student.id, first_opened_at: null, push_devices: 0 };
        if (fresh) st.status = { student_id: student.id, first_opened_at: null, push_devices: 0 };
        return st.token;
    };

    const refresh = async () => {
        try {
            const [s, m] = await Promise.all([
                portal({ action: 'status' }).catch(() => null),
                portal({ action: 'msg_list', student_id: student.id }).catch(() => null)
            ]);
            st.status = ((s && s.status) || []).find((x) => x.student_id === student.id) || null;
            st.messages = (m && m.messages) || [];
        } finally { st.loading = false; render(); }
    };

    el.addEventListener('click', async (e) => {
        const b = e.target.closest('button');
        if (!b || !el.contains(b)) return;
        if (b.matches('[data-more]')) { st.menu = !st.menu; render(); return; }
        const act = b.dataset.act;
        const del = b.dataset.del;
        try {
            if (act === 'wa' || act === 'copy' || act === 'preview') {
                st.menu = false;
                // نفتح نافذة واتساب فورًا (المتصفح بيمنع النوافذ اللي بتتفتح بعد انتظار)
                const win = act === 'copy' ? null : window.open('about:blank', '_blank');
                b.disabled = true;
                let token;
                try { token = st.token || await ensureLink(false); } catch (err) { if (win) win.close(); throw err; } finally { b.disabled = false; }
                const url = linkUrl(token);
                if (act === 'copy') {
                    const ok = await copy(url);
                    ErrorHandler.showSuccess(ok ? 'اتنسخ الرابط ✓ ابعته للطالب أو ولي الأمر' : url, ok ? 3000 : 8000);
                } else if (act === 'preview') {
                    if (win) win.location.href = url; else window.open(url, '_blank', 'noopener');
                } else {
                    const wa = whatsappUrl(studentPhone(student), waText(student, url));
                    if (win) win.location.href = wa; else window.open(wa, '_blank', 'noopener');
                }
                render();
            } else if (act === 'test') {
                // v53.4: «اختبار الشهر» للطالب ده — وفيه زرار «ابعته لصفحة الطالب»
                const m = await import('./monthly-test.js?v=110');
                m.openMonthlyTest({ student: { id: student.id, name: student.name, phone: studentPhone(student) }, subject: student.subject });
            } else if (act === 'new') {
                st.menu = false;
                if (!(await tmConfirm('الرابط القديم هيقف، والأجهزة اللي كانت فاتحاه مش هيوصلها تذكير لحد ما تفتح الرابط الجديد. نعمل رابط جديد؟', { title: 'رابط جديد', ok: 'أيوه، رابط جديد', danger: false }))) { render(); return; }
                await ensureLink(true);
                ErrorHandler.showSuccess('اتعمل رابط جديد ✓ ابعته للطالب');
                render();
            } else if (act === 'revoke') {
                st.menu = false;
                if (!(await tmConfirm('الصفحة هتقف عند الطالب ومش هيوصله تذكير ولا رسايل. تقدر تعمل رابط جديد بعدين.', { title: 'إيقاف الرابط', ok: 'إيقاف' }))) { render(); return; }
                await portal({ action: 'link_revoke', student_id: student.id });
                st.token = null; st.status = null;
                ErrorHandler.showSuccess('اتوقف الرابط');
                render();
            } else if (act === 'send') {
                const ta = el.querySelector('[data-text]');
                const text = (ta && ta.value || '').trim();
                if (!text) { ErrorHandler.showError('اكتب الرسالة الأول'); if (ta) ta.focus(); return; }
                b.disabled = true;
                try {
                    const d = await portal({ action: 'msg_send', student_id: student.id, body: text });
                    if (d && d.message) st.messages.unshift({ ...d.message, created_at: d.message.created_at || new Date().toISOString() });
                    ta.value = '';
                    const s = st.status;
                    ErrorHandler.showSuccess(s && Number(s.push_devices) > 0 ? 'اتبعتت ✓ ووصله تنبيه' : (s ? 'اتبعتت ✓ هتظهر في صفحته' : 'اتبعتت ✓ هتظهر لما يفتح رابط صفحته'), 4000);
                } finally { b.disabled = false; render(); }
            } else if (del) {
                if (!(await tmConfirm('الرسالة هتتمسح من صفحة الطالب.', { title: 'مسح الرسالة', ok: 'امسح' }))) return;
                await portal({ action: 'msg_delete', msg_id: del });
                st.messages = st.messages.filter((m) => m.id !== del);
                render();
            }
        } catch (err) {
            ErrorHandler.showError(ErrorHandler.getErrorMessage(err));
            render();
        }
    });
    document.addEventListener('click', (e) => { if (st.menu && !el.contains(e.target)) { st.menu = false; render(); } });

    render();
    refresh();
}

// ------------------------------------------------------------------ رسالة لكل الطلاب
export function openBroadcast() {
    injectStyle();
    const wrap = document.createElement('div');
    wrap.className = 'modal active slk-bc';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.innerHTML = `<div class="modal-content" style="max-width:520px">
        <div class="modal-header"><h2 style="margin:0;font-size:1.15rem">📣 رسالة لكل الطلاب</h2><button type="button" class="close-modal" data-x aria-label="إغلاق">×</button></div>
        <textarea data-text maxlength="1000" placeholder="مثلًا: مفيش حصص يوم الجمعة الجاية — كل سنة وانتوا طيبين 🌙"></textarea>
        <p class="slk-note">بتظهر في صفحة كل طالب عنده رابط، ويوصله تنبيه على الموبايل لو مفعّل التذكير. الطلاب بيقروا بس ومابيردوش من البرنامج.</p>
        <div style="display:flex;gap:.5rem;justify-content:flex-end;margin-top:1rem;flex-wrap:wrap"><button type="button" class="btn btn-ghost" data-x>رجوع</button><button type="button" class="btn" data-send>ابعت للكل</button></div>
    </div>`;
    const close = () => wrap.remove();
    wrap.addEventListener('click', async (e) => {
        if (e.target === wrap || e.target.closest('[data-x]')) { close(); return; }
        const b = e.target.closest('[data-send]');
        if (!b) return;
        const text = wrap.querySelector('[data-text]').value.trim();
        if (!text) { ErrorHandler.showError('اكتب الرسالة الأول'); return; }
        b.disabled = true;
        try {
            await api.studentPortal({ action: 'msg_send', to_all: true, body: text });
            ErrorHandler.showSuccess('اتبعتت لكل الطلاب ✓', 4000);
            close();
        } catch (err) { ErrorHandler.showError(ErrorHandler.getErrorMessage(err)); b.disabled = false; }
    });
    document.addEventListener('keydown', function onKey(e) { if (e.key === 'Escape') { close(); document.removeEventListener('keydown', onKey); } });
    document.body.appendChild(wrap);
    setTimeout(() => { try { wrap.querySelector('[data-text]').focus(); } catch (e) { /* تجاهل */ } }, 50);
}

// ------------------------------------------------------------------ الإعدادات: تذكير الطلاب
export async function mountStudentReminderSettings(el) {
    if (!el) return;
    injectStyle();
    el.innerHTML = '<p class="info-text">جاري التحميل...</p>';
    let s = await loadSettings();
    const OPTS = [null, 15, 30, 60, 120];
    const draw = (savedMsg = '') => {
        const m = s.remind_minutes == null ? null : Number(s.remind_minutes);
        const custom = m != null && !OPTS.includes(m);
        el.innerHTML = `<div class="slk-set">
            <p class="rm-q">قبل الحصة بقد إيه يوصل التذكير للطالب؟</p>
            <div class="rm-seg" role="radiogroup" aria-label="وقت تذكير الطالب">
                ${OPTS.map((v) => `<button type="button" role="radio" data-m="${v == null ? 'off' : v}" aria-pressed="${m === v && !custom}">${v == null ? 'لأ' : v === 15 ? 'ربع ساعة' : v === 30 ? 'نص ساعة' : v === 60 ? 'ساعة' : 'ساعتين'}</button>`).join('')}
                <button type="button" role="radio" data-m="custom" aria-pressed="${custom}">مدة تانية</button>
            </div>
            <div class="slk-custom" data-custom ${custom ? '' : 'hidden'}><span>قبلها بـ</span><input type="number" inputmode="numeric" min="5" max="1440" step="5" value="${custom ? m : 45}" aria-label="عدد الدقايق"><span>دقيقة</span><button type="button" class="btn btn-sm" data-save-custom>حفظ</button></div>
            <label class="set-toggle" style="margin-top:.6rem"><input type="checkbox" data-start ${s.remind_at_start ? 'checked' : ''}> <span><b>وتذكير تاني في ميعاد الحصة نفسه</b><small>«ميعاد حصتك دلوقتي — اضغط وادخل الحصة»</small></span></label>
            <p class="rm-saved" aria-live="polite">${esc(savedMsg)}</p>
            <ol class="slk-how"><li>من صفحة أي طالب دوس «ابعت الرابط على واتساب».</li><li>الطالب أو ولي الأمر يفتح الرابط ويدوس «فعّل التذكير» — من غير ما ينزّل تطبيق.</li><li>التذكير يوصله لوحده قبل كل حصة، ورسايلك تظهر في صفحته.</li></ol>
        </div>`;
    };
    const save = async (patch) => {
        const prev = s;
        s = { ...s, ...patch };
        draw('بنحفظ…');
        try {
            const d = await api.studentPortal({ action: 'settings_save', remind_minutes: s.remind_minutes == null ? 'off' : s.remind_minutes, remind_at_start: !!s.remind_at_start });
            s = (d && d.settings) || s;
            settingsCache = s;
            draw('اتحفظ ✓');
        } catch (err) { s = prev; draw(''); ErrorHandler.showError(ErrorHandler.getErrorMessage(err)); }
    };
    el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-m]');
        if (b) {
            if (b.dataset.m === 'custom') { el.querySelector('[data-custom]').hidden = false; el.querySelectorAll('[data-m]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); el.querySelector('[data-custom] input').focus(); return; }
            save({ remind_minutes: b.dataset.m === 'off' ? null : Number(b.dataset.m) });
            return;
        }
        if (e.target.closest('[data-save-custom]')) {
            const v = parseInt(el.querySelector('[data-custom] input').value, 10);
            if (!Number.isFinite(v) || v < 5 || v > 1440) { ErrorHandler.showError('اكتب مدة من 5 دقايق لحد 1440 دقيقة (24 ساعة)'); return; }
            save({ remind_minutes: v });
        }
    });
    el.addEventListener('change', (e) => { if (e.target.matches('[data-start]')) save({ remind_at_start: e.target.checked }); });
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('[data-custom] input')) { e.preventDefault(); el.querySelector('[data-save-custom]').click(); } });
    draw();
}
