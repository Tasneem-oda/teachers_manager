/**
 * v99: صفحة الأكاديمية
 *  - مدرس فردي: شرح بسيط + «أنشئ أكاديمية» + «عندي رابط دعوة».
 *  - رابط دعوة (?join=CODE): الأكاديمية والدور واللي هيحصل بالظبط قبل ما يوافق.
 *  - صاحب الأكاديمية / المشرف / مشرف المتابعة: النهارده، المدرسين، الطلاب، الإعدادات.
 *  - مدرس تبع أكاديمية: حالة اشتراكه مع الأكاديمية وزرار الخروج.
 * كل الصلاحيات بتتأكد في السيرفر (tm_academy_api) — الواجهة بتخبّي بس اللي مش مسموح.
 */
import { api } from './api.js?v=123';
import { Formatters, ErrorHandler, tmConfirm, cleanMsg } from './utils.js?v=123';
import { icon } from './icons.js?v=123';
import { waUrl } from './pricing.js?v=123';
import { linkUrl } from './student-link.js?v=123';
import { writeAcademy, refreshAcademy, isManagerRole } from './academy-nav.js?v=123';

const esc = Formatters.escapeHtml;
const JOIN_KEY = 'tm_acad_join';
const root = () => document.getElementById('acad-root');
const DAYS = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];
const ROLE = { owner: 'صاحب الأكاديمية', supervisor: 'مشرف', viewer: 'مشرف متابعة', teacher: 'مدرس' };
const S = { me: null, ov: null, students: null, tab: 'today', filter: '', q: '', month: '', fin: null };
const MODES = { per_lesson: 'بالحصة', prepaid: 'باقة مدفوعة مقدم', postpaid: 'باقة بتتدفع بعدين', monthly: 'مبلغ شهري', hourly: 'بالساعة' };
const money = (n) => `${(Math.round(Number(n || 0) * 100) / 100).toLocaleString('en-US')} جنيه`;
const ym = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const shiftMonth = (m, k) => { const [y, mo] = m.split('-').map(Number); return ym(new Date(y, mo - 1 + k, 1)); };
const monthName = (m) => { try { const [y, mo] = m.split('-').map(Number); return new Date(y, mo - 1, 1).toLocaleDateString('ar-EG-u-nu-latn', { month: 'long', year: 'numeric' }); } catch (e) { return m; } };
const monthBar = (id) => `<div class="acad-month" id="${id}"><button type="button" class="btn btn-sm btn-ghost" data-mv="-1" aria-label="الشهر اللي فات">${icon('chevronRight', { size: 16 })}</button><b>${esc(monthName(S.month))}</b><button type="button" class="btn btn-sm btn-ghost" data-mv="1" aria-label="الشهر الجاي" ${S.month >= ym() ? 'disabled' : ''}>${icon('chevronLeft', { size: 16 })}</button></div>`;
const bindMonth = (id, fn) => { document.querySelectorAll(`#${id} [data-mv]`).forEach((b) => { b.onclick = () => { S.month = shiftMonth(S.month, Number(b.dataset.mv)); fn(); }; }); };

const errMsg = (e) => cleanMsg((e && e.error && e.error.message) || (e && e.message) || '', 'حصلت مشكلة، جرّب تاني.');
const fmtDate = (d) => { try { return d ? new Date(d).toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }) : ''; } catch (e) { return ''; } };
const ago = (d) => {
    if (!d) return 'مافتحش البرنامج من فترة';
    const m = Math.round((Date.now() - new Date(d).getTime()) / 60000);
    if (m < 5) return 'فاتح البرنامج دلوقتي';
    if (m < 60) return `آخر نشاط من ${m} دقيقة`;
    if (m < 24 * 60) return `آخر نشاط من ${Math.round(m / 60)} ساعة`;
    return `آخر نشاط من ${Math.round(m / 1440)} يوم`;
};
const joinLink = (code) => `${location.origin}${location.pathname.replace(/[^/]*$/, '')}academy.html?join=${encodeURIComponent(code)}`;
const isMgr = () => S.me && (S.me.role === 'owner' || S.me.role === 'supervisor');
const isOwner = () => S.me && S.me.role === 'owner';

function modal(html, { wide = false } = {}) {
    const w = document.createElement('div');
    w.className = 'modal active acad-modal';
    w.setAttribute('role', 'dialog');
    w.setAttribute('aria-modal', 'true');
    w.innerHTML = `<div class="modal-content${wide ? ' acad-wide' : ''}"><button type="button" class="acad-x" data-close aria-label="قفل">${icon('x', { size: 18 })}</button>${html}</div>`;
    const close = () => { document.removeEventListener('keydown', onKey); w.remove(); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    w.addEventListener('click', (e) => { if (e.target === w || e.target.closest('[data-close]')) close(); });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(w);
    const f = w.querySelector('input, select, button:not([data-close])');
    if (f) f.focus();
    w.close = close;
    return w;
}
async function busy(btn, fn) {
    if (btn) { btn.disabled = true; btn.dataset.t = btn.textContent; btn.textContent = 'ثانية…'; }
    try { return await fn(); } catch (e) { ErrorHandler.showError(errMsg(e)); return null; } finally { if (btn) { btn.disabled = false; btn.textContent = btn.dataset.t; } }
}

/* ========== الدخول للصفحة ========== */
export async function initAcademy() {
    S.month = ym();
    const code = new URLSearchParams(location.search).get('join');
    if (code) return renderJoin(code.trim());
    root().innerHTML = '<div class="acad-loading">بنحمّل…</div>';
    try {
        S.me = await refreshAcademy();
    } catch (e) {
        root().innerHTML = `<div class="acad-card"><p>${esc(errMsg(e))}</p><button class="btn" onclick="location.reload()">جرّب تاني</button></div>`;
        return;
    }
    if (!S.me) return renderIntro();
    if (isManagerRole(S.me.role)) { if (location.hash === '#finance') S.tab = 'finance'; return loadDashboard(); }
    return renderTeacher();
}

/* ========== رابط دعوة ========== */
async function renderJoin(code) {
    if (!/^[0-9a-f]{16,64}$/i.test(code)) { try { localStorage.removeItem(JOIN_KEY); } catch (e) { /* */ } root().innerHTML = '<div class="acad-card"><h2>رابط الدعوة مش صحيح</h2><p>اتأكد إنك نسخت الرابط كله.</p><a class="btn" href="academy.html">رجوع</a></div>'; return; }
    try { localStorage.setItem(JOIN_KEY, code); } catch (e) { /* */ }
    root().innerHTML = '<div class="acad-loading">بنجيب بيانات الدعوة…</div>';
    let info;
    try { info = await api.academy('invite_info', { code }); } catch (e) {
        try { localStorage.removeItem(JOIN_KEY); } catch (x) { /* */ }
        root().innerHTML = `<div class="acad-card"><h2>${esc(errMsg(e))}</h2><p>اطلب من الأكاديمية رابط جديد.</p><a class="btn" href="dashboard.html">الرئيسية</a></div>`;
        return;
    }
    const role = info.role;
    const pts = [];
    if (role === 'teacher') {
        pts.push('اشتراكك في البرنامج هيتفعّل مع اشتراك الأكاديمية — الأكاديمية هي اللي بتدفع.');
        pts.push('إدارة الأكاديمية هتشوف طلاب الأكاديمية اللي معاك، ومواعيدهم، والحصص اللي بتسجلها.');
        if (!info.allow_private && info.my_students > 0) pts.push(`طلابك الحاليين (${info.my_students}) هيبقوا تبع الأكاديمية، والإدارة هتقدر تتابعهم.`);
        if (info.allow_private && info.my_students > 0) pts.push(`طلابك الحاليين (${info.my_students}) هيفضلوا خاصين بيك والإدارة مش هتشوفهم.`);
        if (info.hide_phones) pts.push('أرقام تليفونات الطلاب وأولياء الأمور بتكون مع الأكاديمية، والتقارير بتوصل لولي الأمر من صفحة متابعة الطالب.');
        pts.push('لو خرجت من الأكاديمية بعد كده، الأكاديمية هي اللي بتحدد الطلاب يفضلوا معاها ولا يمشوا معاك.');
    } else if (role === 'supervisor') {
        pts.push('هتقدر تشوف كل مدرسين الأكاديمية وطلابهم وحصصهم.');
        pts.push('هتقدر تضيف طلاب وتوزّعهم على المدرسين وتدعي مدرسين جداد.');
    } else {
        pts.push('هتقدر تتابع المدرسين والطلاب والحصص من غير ما تعدّل حاجة.');
    }
    pts.push('الحساب الواحد يكون في أكاديمية واحدة بس.');
    const blocked = info.already_member;
    root().innerHTML = `<div class="acad-card acad-join">
        <div class="acad-join-ic">${icon('users', { size: 28 })}</div>
        <h2>دعوة من «${esc(info.academy)}»</h2>
        <p class="acad-muted">بيدعوك تنضم ك<b>${esc(ROLE[role] || role)}</b></p>
        <ul class="acad-points">${pts.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
        ${blocked ? `<p class="acad-warn">${info.same_academy ? 'إنت بالفعل في الأكاديمية دي.' : 'حسابك تبع أكاديمية تانية. لو عايز تنضم للأكاديمية دي اعمل حساب تاني بإيميل مختلف.'}</p>` : ''}
        <div class="acad-actions">
            ${blocked ? '' : '<button type="button" class="btn" id="acad-accept">موافق، انضم</button>'}
            <button type="button" class="btn btn-outline" id="acad-decline">${blocked ? 'رجوع' : 'لأ، مش دلوقتي'}</button>
        </div></div>`;
    document.getElementById('acad-decline').onclick = () => { try { localStorage.removeItem(JOIN_KEY); } catch (e) { /* */ } location.href = blocked ? 'academy.html' : 'dashboard.html'; };
    const acc = document.getElementById('acad-accept');
    if (acc) acc.onclick = () => busy(acc, async () => {
        await api.academy('invite_accept', { code });
        try { localStorage.removeItem(JOIN_KEY); sessionStorage.removeItem('tm_sub_cache_v1'); } catch (e) { /* */ }
        await refreshAcademy().catch(() => {});
        ErrorHandler.showSuccess(`انضميت لـ«${info.academy}» 🎉`);
        setTimeout(() => { location.href = 'academy.html'; }, 700);
    });
}

/* ========== مدرس فردي ========== */
function renderIntro() {
    root().innerHTML = `<div class="acad-card acad-intro">
        <h2>عندك أكاديمية أو سنتر؟</h2>
        <p>اعمل أكاديمية وادعي المدرسين بتوعك. هتتابع من مكان واحد:</p>
        <ul class="acad-points">
            <li>حصص النهارده لكل المدرسين: اتسجلت ولا لسه.</li>
            <li>كل طالب: مدرسه، ومواعيده، وتقارير حصصه.</li>
            <li>توزيع الطلاب على المدرسين ونقلهم بكل سجلهم.</li>
            <li>مشرفين أكتر من واحد، ومشرف متابعة بيشوف بس.</li>
            <li>اشتراك واحد للأكاديمية بيفعّل حسابات كل مدرسينها.</li>
        </ul>
        <form id="acad-create" class="acad-form">
            <label>اسم الأكاديمية<input name="name" maxlength="80" required placeholder="مثلًا: أكاديمية النور"></label>
            <button class="btn" type="submit">أنشئ الأكاديمية</button>
        </form>
        <p class="acad-muted acad-small">البرنامج بتاعك بيفضل زي ما هو. الأكاديمية بتتفعّل بعد الاتفاق على عدد المدرسين.</p>
    </div>
    <div class="acad-card">
        <h3>عندك رابط دعوة من أكاديمية؟</h3>
        <form id="acad-code" class="acad-form acad-row">
            <input name="code" placeholder="الصق الرابط أو الكود هنا" aria-label="رابط الدعوة">
            <button class="btn btn-outline" type="submit">كمّل</button>
        </form>
    </div>`;
    document.getElementById('acad-create').onsubmit = (e) => {
        e.preventDefault();
        const name = e.target.name.value.trim();
        if (name.length < 2) return ErrorHandler.showError('اكتب اسم الأكاديمية.');
        busy(e.target.querySelector('button'), async () => {
            await api.academy('create', { name });
            await refreshAcademy().catch(() => {});
            location.reload();
        });
    };
    document.getElementById('acad-code').onsubmit = (e) => {
        e.preventDefault();
        const v = e.target.code.value.trim();
        const m = v.match(/[0-9a-f]{16,64}/i);
        if (!m) return ErrorHandler.showError('الرابط ده مش رابط دعوة.');
        location.href = `academy.html?join=${m[0]}`;
    };
}

/* ========== مدرس تبع أكاديمية ========== */
function renderTeacher() {
    const a = S.me.academy || {};
    const active = a.status === 'active' && a.paid_until && new Date(a.paid_until) > new Date();
    root().innerHTML = `<div class="acad-card">
        <p class="acad-muted">إنت مدرس في</p>
        <h2>${esc(a.name)}</h2>
        <p>${active ? `اشتراكك متفعّل مع الأكاديمية لحد <b>${esc(fmtDate(a.paid_until))}</b>.` : 'اشتراك الأكاديمية مش متفعّل دلوقتي. كلّم إدارة الأكاديمية.'}</p>
        <ul class="acad-points">
            <li>طلاب الأكاديمية معاك: <b>${Number(S.me.academy_students) || 0}</b></li>
            <li>${S.me.allow_private ? 'مسموحلك يكون عندك طلاب خاصين (الإدارة مش بتشوفهم).' : 'أي طالب بتضيفه بيبقى تبع الأكاديمية.'}</li>
            <li>${S.me.on_leave === 'teacher' ? 'لو خرجت من الأكاديمية طلابك بيمشوا معاك.' : 'لو خرجت من الأكاديمية طلاب الأكاديمية بيفضلوا معاها.'}</li>
        </ul>
        <div class="acad-actions"><button type="button" class="btn btn-outline acad-danger" id="acad-leave">الخروج من الأكاديمية</button></div>
    </div>
    <div class="acad-card" id="finance"><h3>مستحقاتي</h3><div id="acad-myfin"><div class="acad-loading">بنحسب…</div></div></div>`;
    loadMyFinance();
    if (location.hash === '#finance') setTimeout(() => { const f = document.getElementById('finance'); if (f) f.scrollIntoView({ block: 'start' }); }, 300);
    document.getElementById('acad-leave').onclick = async (e) => {
        const ok = await tmConfirm(S.me.on_leave === 'teacher'
            ? 'هتخرج من الأكاديمية وطلابك هيفضلوا معاك. اشتراكك هيرجع زي ما كان قبل الانضمام.'
            : 'هتخرج من الأكاديمية وطلاب الأكاديمية هيفضلوا معاها ومش هتقدر تفتحهم تاني. اشتراكك هيرجع زي ما كان قبل الانضمام.', { title: 'متأكد؟', ok: 'أيوه، اخرج' });
        if (!ok) return;
        busy(e.target, async () => {
            await api.academy('leave');
            writeAcademy(null);
            try { sessionStorage.removeItem('tm_sub_cache_v1'); } catch (x) { /* */ }
            location.href = 'dashboard.html';
        });
    };
}

/* ========== لوحة الأكاديمية ========== */
async function loadDashboard(keepTab = true) {
    if (!keepTab) S.tab = 'today';
    if (!S.ov) root().innerHTML = '<div class="acad-loading">بنحمّل الأكاديمية…</div>';
    try {
        const [ov, st] = await Promise.all([api.academy('overview'), api.academy('students')]);
        S.ov = ov; S.students = st.students || [];
    } catch (e) {
        root().innerHTML = `<div class="acad-card"><p>${esc(errMsg(e))}</p><button class="btn" onclick="location.reload()">جرّب تاني</button></div>`;
        return;
    }
    renderDashboard();
}

function statusCard() {
    const a = S.ov.academy;
    const teachers = S.ov.members.filter((m) => m.role === 'teacher' || m.role === 'owner').length;
    if (a.status === 'active' && a.paid_until && new Date(a.paid_until) > new Date()) {
        // v103: عدد المدرسين زاد عن المتفق عليه
        if (a.seats && teachers > a.seats) {
            const m2 = `السلام عليكم، أكاديمية «${a.name}» فيها دلوقتي ${teachers} مدرس والاشتراك لـ ${a.seats}. عايزة أزوّد العدد.`;
            return `<div class="acad-status wait">${icon('warning', { size: 18 })}<span>عندكم ${teachers} مدرس والاشتراك لـ ${a.seats} بس — مدرسين جداد مش هيقدروا ينضموا لحد ما العدد يزيد.</span>
                ${isOwner() ? `<a class="btn btn-sm" target="_blank" rel="noopener" href="${esc(waUrl(m2))}">زوّد العدد</a>` : ''}</div>`;
        }
        return `<div class="acad-status ok">${icon('checkCircle', { size: 18 })}<span>مفعّلة لحد <b>${esc(fmtDate(a.paid_until))}</b> — ${teachers}${a.seats ? ` من ${a.seats}` : ''} مدرس</span></div>`;
    }
    const msg = `السلام عليكم، عايزة أفعّل أكاديمية «${a.name}» على Teachers Manager. عدد المدرسين: ${Math.max(teachers, 1)}`;
    return `<div class="acad-status wait">${icon('clock', { size: 18 })}<span>${a.status === 'active' ? 'اشتراك الأكاديمية خلص.' : 'الأكاديمية في انتظار التفعيل.'} اتفق معانا على عدد المدرسين وهنفعّلها.</span>
        ${isOwner() ? `<a class="btn btn-sm" target="_blank" rel="noopener" href="${esc(waUrl(msg))}">كلّمنا واتساب</a>` : ''}</div>`;
}

function renderDashboard() {
    const a = S.ov.academy;
    const tabs = [['today', 'النهارده'], ['teachers', 'المدرسين'], ['students', 'الطلاب'], ['finance', 'الحسابات']].concat(isMgr() ? [['settings', 'الإعدادات']] : []);
    root().innerHTML = `
        <div class="acad-head">
            <div><h2>${esc(a.name)}</h2><span class="acad-chip">${esc(ROLE[S.ov.role] || '')}</span></div>
            <button type="button" class="btn btn-sm btn-ghost" id="acad-refresh" aria-label="تحديث">${icon('refresh', { size: 16 })}</button>
        </div>
        ${statusCard()}
        <div class="acad-tabs" role="tablist">${tabs.map(([k, t]) => `<button type="button" role="tab" data-tab="${k}" class="${S.tab === k ? 'on' : ''}" aria-selected="${S.tab === k}">${t}</button>`).join('')}</div>
        <div id="acad-tab"></div>`;
    root().querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => { S.tab = b.dataset.tab; renderDashboard(); }; });
    document.getElementById('acad-refresh').onclick = () => loadDashboard();
    ({ today: tabToday, teachers: tabTeachers, students: tabStudents, finance: tabFinance, settings: tabSettings }[S.tab] || tabToday)();
}

/* --- النهارده --- */
function tabToday() {
    const list = S.ov.today_lessons || [];
    const now = new Date();
    const hm = now.getHours() * 60 + now.getMinutes();
    const st = (l) => {
        if (l.done === 'done') return ['done', 'اتسجلت'];
        if (l.done === 'live') return ['live', 'شغالة دلوقتي'];
        if (l.done && String(l.done).startsWith('absent')) return ['abs', 'غياب'];
        if (l.done === 'cancelled') return ['abs', 'اتلغت'];
        const [h, m] = String(l.t || '0:0').split(':').map(Number);
        return (h * 60 + m + (Number(l.d) || 60)) < hm ? ['late', 'لسه متسجلتش'] : ['soon', 'جاية'];
    };
    const rows = list.map((l) => ({ l, s: st(l) }));
    const n = (k) => rows.filter((r) => r.s[0] === k).length;
    document.getElementById('acad-tab').innerHTML = `
        <div class="acad-stats">
            <div><b>${list.length}</b><span>حصص النهارده</span></div>
            <div class="ok"><b>${n('done')}</b><span>اتسجلت</span></div>
            <div class="warn"><b>${n('late')}</b><span>لسه متسجلتش</span></div>
            <div><b>${S.ov.pool || 0}</b><span>طلاب من غير مدرس</span></div>
        </div>
        ${list.length ? `<div class="acad-list">${rows.map(({ l, s }) => `
            <button type="button" class="acad-row" data-st="${esc(l.student_id)}">
                <span class="acad-time">${esc(l.t)}</span>
                <span class="acad-main"><b>${esc(l.student)}</b><small>${esc(l.teacher || '')}</small></span>
                <span class="acad-badge ${s[0]}">${s[1]}</span>
            </button>`).join('')}</div>` : '<div class="acad-empty">مفيش حصص فردية النهارده.</div>'}`;
    bindStudentRows();
}

/* --- المدرسين --- */
function tabTeachers() {
    const ms = S.ov.members;
    document.getElementById('acad-tab').innerHTML = `
        ${isMgr() ? `<div class="acad-actions acad-top">
            <button type="button" class="btn btn-sm" data-inv="teacher">${icon('plus', { size: 15 })} دعوة مدرس</button>
            ${isOwner() ? '<button type="button" class="btn btn-sm btn-outline" data-inv="supervisor">دعوة مشرف</button><button type="button" class="btn btn-sm btn-outline" data-inv="viewer">دعوة مشرف متابعة</button>' : ''}
        </div>` : ''}
        <div class="acad-list">${ms.map((m) => `
            <div class="acad-row acad-member">
                <span class="acad-av">${esc((m.name || '؟').trim().charAt(0))}</span>
                <span class="acad-main"><b>${esc(m.name || 'بدون اسم')}</b>
                    <small>${esc(ROLE[m.role] || m.role)}${m.role === 'teacher' || m.role === 'owner' ? ` · ${m.students} طالب · ${m.lessons_month} حصة الشهر ده` : ''}</small>
                    <small class="acad-muted">${esc(ago(m.last_active))}</small></span>
                <span class="acad-row-act">
                    ${(m.role === 'teacher' || m.role === 'owner') && m.students ? `<button type="button" class="btn btn-sm btn-ghost" data-show="${esc(m.user_id)}">الطلاب</button>` : ''}
                    ${isMgr() && m.role !== 'owner' && (m.role === 'teacher' || isOwner()) ? `<button type="button" class="btn btn-sm btn-ghost" data-edit="${esc(m.id)}" aria-label="إعدادات ${esc(m.name || '')}">${icon('gear', { size: 15 })}</button>` : ''}
                </span>
            </div>`).join('')}</div>`;
    const tab = document.getElementById('acad-tab');
    tab.querySelectorAll('[data-inv]').forEach((b) => { b.onclick = () => invite(b.dataset.inv, b); });
    tab.querySelectorAll('[data-show]').forEach((b) => { b.onclick = () => { S.filter = b.dataset.show; S.tab = 'students'; renderDashboard(); }; });
    tab.querySelectorAll('[data-edit]').forEach((b) => { b.onclick = () => editMember(ms.find((m) => m.id === b.dataset.edit)); });
}

async function invite(role, btn) {
    const r = await busy(btn, () => api.academy('invite_create', { role }));
    if (!r) return;
    const link = joinLink(r.code);
    const text = `انضم لأكاديمية «${S.ov.academy.name}» على Teachers Manager ك${ROLE[role]}:\n${link}`;
    const w = modal(`<h3>رابط الدعوة (${esc(ROLE[role])})</h3>
        <p class="acad-muted">ابعته للشخص ده بس. الرابط لشخص واحد وشغال 14 يوم.</p>
        <input class="acad-link" readonly value="${esc(link)}" aria-label="رابط الدعوة">
        <div class="acad-actions">
            <button type="button" class="btn" data-copy>${icon('copy', { size: 15 })} نسخ</button>
            <a class="btn btn-outline" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(text)}">واتساب</a>
        </div>`);
    w.querySelector('[data-copy]').onclick = async () => {
        try { await navigator.clipboard.writeText(link); ErrorHandler.showSuccess('اتنسخ'); } catch (e) { w.querySelector('.acad-link').select(); }
    };
}

function shareFields(type, value, { allowDefault = false } = {}) {
    return `<div class="acad-share">
        <select name="share_type" aria-label="نوع نسبة المدرس">
            ${allowDefault ? `<option value="" ${!type ? 'selected' : ''}>زي الإعداد العام</option>` : ''}
            <option value="percent" ${type === 'percent' ? 'selected' : ''}>نسبة %</option>
            <option value="fixed" ${type === 'fixed' ? 'selected' : ''}>مبلغ ثابت عن الحصة</option>
        </select>
        <input name="share_value" type="number" min="0" step="any" inputmode="decimal" value="${value == null ? '' : esc(value)}" aria-label="القيمة">
    </div>`;
}

function editMember(m) {
    if (!m) return;
    const teacher = m.role === 'teacher';
    const w = modal(`<h3>${esc(m.name || '')}</h3>
        <form class="acad-form">
            ${isOwner() ? `<label>الدور<select name="role">${['teacher', 'supervisor', 'viewer'].map((r) => `<option value="${r}" ${m.role === r ? 'selected' : ''}>${ROLE[r]}</option>`).join('')}</select></label>` : ''}
            ${teacher ? `
            <label>لو المدرس ساب الأكاديمية
                <select name="on_leave">
                    <option value="academy" ${m.on_leave !== 'teacher' ? 'selected' : ''}>الطلاب يفضلوا مع الأكاديمية</option>
                    <option value="teacher" ${m.on_leave === 'teacher' ? 'selected' : ''}>الطلاب يمشوا مع المدرس</option>
                </select></label>
            <label>طلاب خاصين للمدرس
                <select name="allow_private">
                    <option value="" ${m.allow_private == null ? 'selected' : ''}>زي إعداد الأكاديمية</option>
                    <option value="true" ${m.allow_private === true ? 'selected' : ''}>مسموح (الإدارة مش بتشوفهم)</option>
                    <option value="false" ${m.allow_private === false ? 'selected' : ''}>مش مسموح</option>
                </select></label>
            <label>نسبة المدرس عن كل طالب${shareFields(m.share_type, m.share_value, { allowDefault: true })}</label>` : ''}
            <div class="acad-actions">
                <button type="submit" class="btn">حفظ</button>
                <button type="button" class="btn btn-outline acad-danger" data-remove>إخراج من الأكاديمية</button>
            </div>
        </form>`);
    const f = w.querySelector('form');
    f.onsubmit = (e) => {
        e.preventDefault();
        const p = { member_id: m.id };
        if (f.role) p.role = f.role.value;
        if (teacher) {
            p.on_leave = f.on_leave.value;
            p.allow_private = f.allow_private.value;
            p.share_type = f.share_type.value;
            p.share_value = f.share_type.value ? f.share_value.value : '';
        }
        busy(f.querySelector('[type=submit]'), async () => { await api.academy('member_update', p); w.close(); ErrorHandler.showSuccess('اتحفظ'); loadDashboard(); });
    };
    f.querySelector('[data-remove]').onclick = async (e) => {
        const msg = !teacher ? 'هيخرج من الأكاديمية ومش هيقدر يشوفها تاني.'
            : (m.on_leave === 'teacher' ? `هيخرج من الأكاديمية وطلابه (${m.students}) هيمشوا معاه.` : `هيخرج من الأكاديمية وطلابه (${m.students}) هيفضلوا مع الأكاديمية في «طلاب من غير مدرس» لحد ما توزّعهم.`);
        if (!await tmConfirm(msg, { title: 'متأكد؟', ok: 'أيوه، أخرجه' })) return;
        busy(e.target, async () => { await api.academy('member_remove', { member_id: m.id }); w.close(); ErrorHandler.showSuccess('اتعمل'); loadDashboard(); });
    };
}

/* --- الطلاب --- */
function teacherOptions(sel, { pool = true } = {}) {
    const ts = S.ov.members.filter((m) => m.role === 'teacher' || m.role === 'owner');
    return (pool ? `<option value="" ${!sel ? 'selected' : ''}>من غير مدرس</option>` : '')
        + ts.map((m) => `<option value="${esc(m.user_id)}" ${sel === m.user_id ? 'selected' : ''}>${esc(m.name || '')}</option>`).join('');
}
function tabStudents() {
    const ts = S.ov.members.filter((m) => m.role === 'teacher' || m.role === 'owner');
    const q = S.q.trim();
    const list = S.students.filter((s) => (!S.filter || (S.filter === 'pool' ? s.pool : s.teacher_id === S.filter)) && (!q || String(s.name).includes(q)));
    document.getElementById('acad-tab').innerHTML = `
        <div class="acad-filters">
            <input type="search" id="acad-q" placeholder="دوّر باسم الطالب" value="${esc(S.q)}" aria-label="بحث">
            <select id="acad-f" aria-label="المدرس">
                <option value="">كل المدرسين (${S.students.length})</option>
                <option value="pool" ${S.filter === 'pool' ? 'selected' : ''}>من غير مدرس (${S.students.filter((s) => s.pool).length})</option>
                ${ts.map((m) => `<option value="${esc(m.user_id)}" ${S.filter === m.user_id ? 'selected' : ''}>${esc(m.name || '')}</option>`).join('')}
            </select>
            ${isMgr() ? `<button type="button" class="btn btn-sm" id="acad-add">${icon('plus', { size: 15 })} طالب</button>` : ''}
        </div>
        ${list.length ? `<div class="acad-list">${list.map((s) => `
            <button type="button" class="acad-row" data-st="${esc(s.id)}">
                <span class="acad-av">${esc(String(s.name || '؟').trim().charAt(0))}</span>
                <span class="acad-main"><b>${esc(s.name)}</b><small>${s.pool ? '<span class="acad-badge late">من غير مدرس</span>' : esc(s.teacher || '')}${s.subject ? ` · ${esc(s.subject)}` : ''}</small></span>
                <span class="acad-num"><b>${Number(s.lessons_month) || 0}</b><small>حصة الشهر</small></span>
            </button>`).join('')}</div>` : '<div class="acad-empty">مفيش طلاب هنا.</div>'}`;
    const qi = document.getElementById('acad-q');
    qi.oninput = () => { S.q = qi.value; const pos = qi.selectionStart; tabStudents(); const n = document.getElementById('acad-q'); n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { /* */ } };
    document.getElementById('acad-f').onchange = (e) => { S.filter = e.target.value; tabStudents(); };
    const add = document.getElementById('acad-add');
    if (add) add.onclick = addStudent;
    bindStudentRows();
}
function bindStudentRows() {
    document.querySelectorAll('#acad-tab [data-st]').forEach((b) => { b.onclick = () => openStudent(b.dataset.st); });
}

function addStudent() {
    const w = modal(`<h3>طالب جديد</h3>
        <form class="acad-form">
            <label>اسم الطالب<input name="name" maxlength="80" required></label>
            <label>المدرس<select name="teacher_id">${teacherOptions(S.filter && S.filter !== 'pool' ? S.filter : '')}</select></label>
            <label>المادة (اختياري)<input name="subject" maxlength="40"></label>
            <label>اسم ولي الأمر (اختياري)<input name="guardian_name" maxlength="120"></label>
            <label>رقم ولي الأمر (اختياري)<input name="guardian_phone" type="tel" inputmode="tel" dir="ltr" maxlength="30"></label>
            <label>رقم الطالب (اختياري)<input name="phone" type="tel" inputmode="tel" dir="ltr" maxlength="30"></label>
            <p class="acad-muted acad-small">المدرس بيكمّل المواعيد والحساب من صفحة الطالب عنده.</p>
            <div class="acad-actions"><button type="submit" class="btn">إضافة</button></div>
        </form>`);
    const f = w.querySelector('form');
    f.onsubmit = (e) => {
        e.preventDefault();
        const p = {};
        ['name', 'teacher_id', 'subject', 'guardian_name', 'guardian_phone', 'phone'].forEach((k) => { p[k] = f[k].value.trim(); });
        busy(f.querySelector('[type=submit]'), async () => { await api.academy('student_create', p); w.close(); ErrorHandler.showSuccess('الطالب اتضاف'); loadDashboard(); });
    };
}

async function openStudent(id) {
    const w = modal('<div class="acad-loading">بنحمّل…</div>', { wide: true });
    let s;
    try { s = (await api.academy('student', { student_id: id })).student; } catch (e) { w.querySelector('.acad-loading').textContent = errMsg(e); return; }
    const box = w.querySelector('.modal-content');
    const tel = (n) => n ? `<a dir="ltr" href="tel:${esc(n)}">${esc(n)}</a>` : '';
    const lessons = s.lessons || [];
    box.innerHTML = `<button type="button" class="acad-x" data-close aria-label="قفل">${icon('x', { size: 18 })}</button>
        <h3>${esc(s.name)}</h3>
        <p class="acad-muted">${s.pool ? 'من غير مدرس' : `المدرس: <b>${esc(s.teacher || '')}</b>`}${s.subject ? ` · ${esc(s.subject)}` : ''}</p>
        ${(s.guardian_phone || s.phone) ? `<p class="acad-small">${s.guardian_name ? `${esc(s.guardian_name)}: ` : 'ولي الأمر: '}${tel(s.guardian_phone)} ${s.phone ? ` · الطالب: ${tel(s.phone)}` : ''}</p>` : ''}
        ${s.schedules && s.schedules.length ? `<p class="acad-small">المواعيد: ${s.schedules.map((x) => `${DAYS[x.d] || ''} ${esc(x.t)}`).join(' · ')}</p>` : ''}
        ${isMgr() ? `<div class="acad-box" data-bill>
            <b>حساب الطالب (مع الأكاديمية بس)</b>
            ${billingFields(s)}
            <button type="button" class="btn btn-sm" data-save-bill>حفظ الحساب</button>
        </div>
        <div class="acad-box">
            <b>الدفعات</b>
            <div class="acad-actions"><button type="button" class="btn btn-sm" data-add-pay>${icon('plus', { size: 15 })} سجّل دفعة</button>
                <button type="button" class="btn btn-sm btn-outline" data-link>رابط صفحة المتابعة لولي الأمر</button></div>
            ${(s.payments || []).length ? `<div class="acad-list">${s.payments.map((pm) => `<div class="acad-inv"><span>${esc(money(pm.amount))} · ${esc(monthName(pm.month))}${pm.note ? ` · ${esc(pm.note)}` : ''}</span><button type="button" class="btn btn-sm btn-ghost acad-danger" data-pay-void="${esc(pm.id)}">إلغاء</button></div>`).join('')}</div>` : '<small class="acad-muted">لسه مفيش دفعات.</small>'}
        </div>
        <div class="acad-box">
            <label>نقل لمدرس<select data-move>${teacherOptions(s.pool ? '' : s.teacher_id)}</select></label>
            <label>نسبة المدرس عن الطالب ده${shareFields(s.share_type, s.share_value, { allowDefault: true })}</label>
            <button type="button" class="btn btn-sm" data-save-share>حفظ النسبة</button>
        </div>` : ''}
        <h4>آخر الحصص</h4>
        ${lessons.length ? `<div class="acad-lessons">${lessons.map((l) => `<div class="acad-lesson">
            <div class="acad-lesson-h"><b>${esc(l.date)}</b><span class="acad-badge ${l.status === 'cancelled' || String(l.attendance || '').startsWith('absent') ? 'abs' : 'done'}">${l.status === 'cancelled' ? 'اتلغت' : String(l.attendance || '').startsWith('absent') ? 'غياب' : 'حضر'}</span><small>${esc(l.teacher || '')}</small></div>
            ${l.content ? `<p>${esc(l.content)}</p>` : ''}
            ${l.memorization ? `<p><small>الحفظ:</small> ${esc(typeof l.memorization === 'object' ? JSON.stringify(l.memorization) : l.memorization)}</p>` : ''}
            ${l.homework ? `<p><small>الواجب:</small> ${esc(l.homework)}</p>` : ''}
            ${l.performance ? `<p><small>الأداء:</small> ${esc(l.performance)}</p>` : ''}
        </div>`).join('')}</div>` : '<div class="acad-empty">لسه مفيش حصص متسجلة.</div>'}`;
    const mv = box.querySelector('[data-move]');
    if (mv) mv.onchange = async () => {
        const to = mv.value;
        const name = to ? mv.options[mv.selectedIndex].text : '';
        if (!await tmConfirm(to ? `الطالب هيتنقل لـ${name} بكل حصصه ومواعيده وتقاريره.` : 'الطالب هيرجع «من غير مدرس» والمدرس الحالي مش هيشوفه.', { title: 'نقل الطالب', ok: 'أيوه', danger: false })) { mv.value = s.pool ? '' : s.teacher_id; return; }
        busy(null, async () => { await api.academy('student_assign', { student_id: s.id, teacher_id: to }); w.close(); ErrorHandler.showSuccess('اتنقل'); loadDashboard(); });
    };
    const bill = box.querySelector('[data-bill]');
    if (bill) {
        bindBillingFields(bill);
        box.querySelector('[data-save-bill]').onclick = (e) => {
            const g = (n) => bill.querySelector(`[name=${n}]`);
            const m = g('billing_mode').value;
            const p = { student_id: s.id, billing_mode: m, count_unexcused_absence: g('count_unexcused_absence').checked,
                lesson_price: ['per_lesson', 'prepaid', 'postpaid'].includes(m) ? g('lesson_price').value : '',
                package_size: ['prepaid', 'postpaid'].includes(m) ? g('package_size').value : '',
                monthly_fee: m === 'monthly' ? g('monthly_fee').value : '', hourly_rate: m === 'hourly' ? g('hourly_rate').value : '' };
            busy(e.target, async () => { await api.academy('billing_set', p); ErrorHandler.showSuccess('اتحفظ'); });
        };
        box.querySelector('[data-add-pay]').onclick = () => amountModal(`دفعة من ${s.name} (${monthName(S.month)})`, async (amount, note) => {
            await api.academy('payment_record', { student_id: s.id, amount, note, month: S.month });
            ErrorHandler.showSuccess('الدفعة اتسجلت'); w.close(); openStudent(s.id); if (S.tab === 'finance') tabFinance();
        });
        box.querySelectorAll('[data-pay-void]').forEach((b) => { b.onclick = async () => {
            if (!await tmConfirm('هتلغي الدفعة دي؟', { ok: 'أيوه' })) return;
            busy(b, async () => { await api.academy('payment_void', { id: b.dataset.payVoid }); w.close(); openStudent(s.id); if (S.tab === 'finance') tabFinance(); });
        }; });
        box.querySelector('[data-link]').onclick = (e) => busy(e.target, async () => {
            const r = await api.academy('student_link', { student_id: s.id });
            const url = linkUrl(encodeURIComponent(r.token));
            const ph = String(s.guardian_phone || s.phone || '').replace(/\D/g, '').replace(/^0/, '20');
            const text = `صفحة متابعة ${s.name} (الحصص والواجبات والتقارير):\n${url}`;
            modal(`<h3>رابط صفحة المتابعة</h3><p class="acad-muted">ابعته لولي الأمر — التقارير بتوصله هنا أول بأول.</p>
                <input class="acad-link" readonly value="${esc(url)}" aria-label="الرابط">
                <div class="acad-actions"><button type="button" class="btn" data-cp>نسخ</button>
                <a class="btn btn-outline" target="_blank" rel="noopener" href="https://wa.me/${ph}?text=${encodeURIComponent(text)}">واتساب ${ph ? 'لولي الأمر' : ''}</a></div>`)
                .querySelector('[data-cp]').onclick = async () => { try { await navigator.clipboard.writeText(url); ErrorHandler.showSuccess('اتنسخ'); } catch (x) { /* */ } };
        });
    }
    const sv = box.querySelector('[data-save-share]');
    if (sv) sv.onclick = () => {
        const t = box.querySelector('[name=share_type]').value;
        const v = box.querySelector('[name=share_value]').value;
        busy(sv, async () => { await api.academy('student_share', { student_id: s.id, share_type: t, share_value: t ? v : '' }); ErrorHandler.showSuccess('اتحفظ'); });
    };
}

/* --- الإعدادات --- */
async function tabSettings() {
    const a = S.ov.academy;
    const st = a.settings || {};
    const tab = document.getElementById('acad-tab');
    tab.innerHTML = `<form class="acad-card acad-form" id="acad-set">
        ${isOwner() ? `<label>اسم الأكاديمية<input name="name" maxlength="80" value="${esc(a.name)}"></label>` : ''}
        <label class="acad-check"><input type="checkbox" name="hide_phones" ${st.hide_phones ? 'checked' : ''}> أرقام الطلاب وأولياء الأمور مع الأكاديمية بس (المدرس مايشوفهاش)</label>
        <label class="acad-check"><input type="checkbox" name="reports_portal_only" ${st.reports_portal_only ? 'checked' : ''}> التقارير توصل لولي الأمر من صفحة متابعة الطالب</label>
        <label class="acad-check"><input type="checkbox" name="allow_private" ${st.allow_private ? 'checked' : ''}> مسموح للمدرسين يكون عندهم طلاب خاصين</label>
        <label>نسبة المدرس عن كل طالب (الافتراضي)${shareFields(st.share_type, st.share_value)}</label>
        <p class="acad-muted acad-small">تقدر تغيّر النسبة لمدرس معيّن أو لطالب معيّن من صفحته.</p>
        <div class="acad-actions"><button type="submit" class="btn">حفظ</button></div>
    </form>
    <div class="acad-card"><h3>روابط الدعوة الشغالة</h3><div id="acad-invites" class="acad-muted">بنحمّل…</div></div>`;
    const f = document.getElementById('acad-set');
    f.onsubmit = (e) => {
        e.preventDefault();
        const settings = { hide_phones: f.hide_phones.checked, reports_portal_only: f.reports_portal_only.checked, allow_private: f.allow_private.checked, share_type: f.share_type.value, share_value: Number(f.share_value.value) || 0 };
        busy(f.querySelector('[type=submit]'), async () => {
            const r = await api.academy('settings', { settings, ...(f.name ? { name: f.name.value.trim() } : {}) });
            S.ov.academy.settings = r.settings;
            if (f.name) S.ov.academy.name = f.name.value.trim() || S.ov.academy.name;
            await refreshAcademy().catch(() => {});
            ErrorHandler.showSuccess('اتحفظ');
        });
    };
    try {
        const r = await api.academy('invites');
        const box = document.getElementById('acad-invites');
        if (!box) return;
        const inv = r.invites || [];
        box.innerHTML = inv.length ? inv.map((i) => `<div class="acad-inv"><span>${esc(ROLE[i.role] || i.role)} — لحد ${esc(fmtDate(i.expires_at))}</span>
            <button type="button" class="btn btn-sm btn-ghost" data-cp="${esc(i.code)}">${icon('copy', { size: 14 })}</button>
            <button type="button" class="btn btn-sm btn-ghost acad-danger" data-rv="${esc(i.code)}">إلغاء</button></div>`).join('') : 'مفيش روابط شغالة.';
        box.querySelectorAll('[data-cp]').forEach((b) => { b.onclick = async () => { try { await navigator.clipboard.writeText(joinLink(b.dataset.cp)); ErrorHandler.showSuccess('اتنسخ'); } catch (e) { /* */ } }; });
        box.querySelectorAll('[data-rv]').forEach((b) => { b.onclick = () => busy(b, async () => { await api.academy('invite_revoke', { code: b.dataset.rv }); b.closest('.acad-inv').remove(); }); });
    } catch (e) { const box = document.getElementById('acad-invites'); if (box) box.textContent = errMsg(e); }
}


/* ========== المدرس: مستحقاتي ========== */
async function loadMyFinance() {
    const box = document.getElementById('acad-myfin');
    if (!box) return;
    let f;
    try { f = await api.academy('my_finance', { month: S.month }); } catch (e) { box.innerHTML = `<p class="acad-muted">${esc(errMsg(e))}</p>`; return; }
    const due = Number(f.earned_all) - Number(f.paid_all);
    const KIND = { paid: 'الأكاديمية سجّلت إنها دفعت', received: 'إنت سجّلت إنك استلمت', claim: 'طالبت بـ' };
    box.innerHTML = `${monthBar('acad-mym')}
        <div class="acad-stats">
            <div><b>${Number(f.month_lessons) || 0}</b><span>حصص الشهر</span></div>
            <div class="ok"><b>${esc(money(f.month_share))}</b><span>نصيبك الشهر ده</span></div>
            <div><b>${esc(money(f.paid_all))}</b><span>الأكاديمية دفعتلك (كله)</span></div>
            <div class="${due > 0 ? 'warn' : 'ok'}"><b>${esc(money(Math.max(due, 0)))}</b><span>ليك عند الأكاديمية</span></div>
        </div>
        ${Number(f.received_all) !== Number(f.paid_all) ? `<p class="acad-warn">إنت سجّلت إنك استلمت ${esc(money(f.received_all))} — والأكاديمية سجّلت ${esc(money(f.paid_all))}. اتكلموا مع بعض عشان الحساب يتظبط.</p>` : ''}
        ${f.students.length ? `<div class="acad-list">${f.students.map((x) => `<div class="acad-row acad-member"><span class="acad-main"><b>${esc(x.name)}</b><small>${Number(x.lessons) || 0} حصة</small></span><span class="acad-num"><b>${esc(money(x.share))}</b><small>نصيبك</small></span></div>`).join('')}</div>` : '<div class="acad-empty">مفيش حصص متسجلة لطلاب الأكاديمية في الشهر ده.</div>'}
        <div class="acad-actions">
            <button type="button" class="btn btn-sm" data-rec="received">${icon('check', { size: 15 })} استلمت مبلغ</button>
            <button type="button" class="btn btn-sm btn-outline" data-rec="claim">طالب الأكاديمية بمبلغ</button>
        </div>
        ${f.records.length ? `<h4>السجل</h4><div class="acad-list">${f.records.map((r) => `<div class="acad-row acad-member"><span class="acad-main"><b>${esc(money(r.amount))}</b><small>${esc(KIND[r.kind] || r.kind)} · ${esc(monthName(r.month))}${r.note ? ` · ${esc(r.note)}` : ''}</small></span>${r.mine ? `<button type="button" class="btn btn-sm btn-ghost acad-danger" data-void="${esc(r.id)}">إلغاء</button>` : ''}</div>`).join('')}</div>` : ''}`;
    bindMonth('acad-mym', loadMyFinance);
    box.querySelectorAll('[data-rec]').forEach((b) => { b.onclick = () => amountModal(b.dataset.rec === 'claim' ? `مطالبة للأكاديمية عن ${monthName(S.month)}` : `مبلغ استلمته من الأكاديمية (${monthName(S.month)})`, async (amount, note) => {
        await api.academy('my_payout_record', { kind: b.dataset.rec, amount, note, month: S.month });
        ErrorHandler.showSuccess(b.dataset.rec === 'claim' ? 'المطالبة وصلت للأكاديمية' : 'اتسجل');
        loadMyFinance();
    }, b.dataset.rec === 'claim' ? Math.max(due, 0) : ''); });
    box.querySelectorAll('[data-void]').forEach((b) => { b.onclick = async () => {
        if (!await tmConfirm('هتلغي التسجيل ده؟', { ok: 'أيوه' })) return;
        busy(b, async () => { await api.academy('my_payout_void', { id: b.dataset.void }); loadMyFinance(); });
    }; });
}

function amountModal(title, onSave, preset = '') {
    const w = modal(`<h3>${esc(title)}</h3>
        <form class="acad-form">
            <label>المبلغ<input name="amount" type="number" min="1" step="any" inputmode="decimal" required value="${preset ? esc(Math.round(preset * 100) / 100) : ''}"></label>
            <label>ملاحظة (اختياري)<input name="note" maxlength="200" placeholder="مثلًا: فودافون كاش"></label>
            <div class="acad-actions"><button type="submit" class="btn">حفظ</button></div>
        </form>`);
    const f = w.querySelector('form');
    f.onsubmit = (e) => {
        e.preventDefault();
        const amount = Number(f.amount.value);
        if (!(amount > 0)) return ErrorHandler.showError('اكتب مبلغ صحيح.');
        busy(f.querySelector('[type=submit]'), async () => { await onSave(amount, f.note.value.trim()); w.close(); });
    };
}

/* --- الحسابات (الأكاديمية) --- */
async function tabFinance() {
    const tab = document.getElementById('acad-tab');
    tab.innerHTML = '<div class="acad-loading">بنحسب…</div>';
    let f;
    try { f = await api.academy('finance', { month: S.month }); } catch (e) { tab.innerHTML = `<div class="acad-empty">${esc(errMsg(e))}</div>`; return; }
    if (S.tab !== 'finance') return;
    S.fin = f;
    const t = f.totals || {};
    const noPrice = f.students.filter((x) => !x.billing_mode).length;
    tab.innerHTML = `${monthBar('acad-fm')}
        <div class="acad-stats">
            <div><b>${esc(money(t.expected))}</b><span>المفروض يتدفع</span></div>
            <div class="ok"><b>${esc(money(t.paid))}</b><span>اتدفع</span></div>
            <div><b>${esc(money(t.shares))}</b><span>نصيب المدرسين</span></div>
            <div><b>${esc(money(t.payouts))}</b><span>اتدفع للمدرسين</span></div>
        </div>
        ${isMgr() && noPrice ? `<p class="acad-warn">${noPrice} طالب لسه من غير سعر — دوس على الطالب وحدّد حسابه.</p>` : ''}
        <h3 class="acad-h">المدرسين</h3>
        ${f.teachers.length ? `<div class="acad-list">${f.teachers.map((x) => {
            const bal = Number(x.earned_all) - Number(x.paid_all);
            return `<div class="acad-row acad-member">
                <span class="acad-main"><b>${esc(x.name || '')}${x.active ? '' : ' <small>(ساب)</small>'}</b>
                    <small>${Number(x.lessons) || 0} حصة · نصيبه الشهر ده ${esc(money(x.share))}</small>
                    <small>ليه عندكم: <b>${esc(money(Math.max(bal, 0)))}</b>${Number(x.claims) ? ` · طالب بـ ${esc(money(x.claims))}` : ''}${Number(x.received_all) !== Number(x.paid_all) ? ` · سجّل إنه استلم ${esc(money(x.received_all))}` : ''}</small></span>
                ${isMgr() ? `<button type="button" class="btn btn-sm" data-pay-t="${esc(x.user_id)}" data-name="${esc(x.name || '')}" data-bal="${Math.max(bal, 0)}">دفعتله</button>` : ''}
            </div>`; }).join('')}</div>` : '<div class="acad-empty">مفيش مدرسين.</div>'}
        <h3 class="acad-h">الطلاب</h3>
        ${f.students.length ? `<div class="acad-list">${f.students.map((x) => `
            <button type="button" class="acad-row" data-fs="${esc(x.id)}">
                <span class="acad-main"><b>${esc(x.name)}</b><small>${x.pool ? 'من غير مدرس' : esc(x.teacher || '')} · ${x.billing_mode ? esc(MODES[x.billing_mode] || x.billing_mode) : '<span class="acad-badge late">من غير سعر</span>'} · ${Number(x.lessons) || 0} حصة</small></span>
                <span class="acad-num"><b>${esc(money(x.paid))}</b><small>من ${esc(money(x.expected))}</small></span>
                ${Number(x.balance) > 0 ? `<span class="acad-badge late">عليه ${esc(money(x.balance))}</span>` : (Number(x.balance) < 0 ? `<span class="acad-badge done">ليه ${esc(money(-x.balance))}</span>` : '')}
            </button>`).join('')}</div>` : '<div class="acad-empty">مفيش طلاب.</div>'}
        ${f.records.length ? `<h3 class="acad-h">السجل مع المدرسين</h3><div class="acad-list">${f.records.slice(0, 30).map((r) => `<div class="acad-row acad-member"><span class="acad-main"><b>${esc(money(r.amount))} · ${esc(r.teacher || '')}</b><small>${esc({ paid: 'إنتم دفعتوا', received: 'المدرس سجّل إنه استلم', claim: 'المدرس طالب' }[r.kind] || r.kind)} · ${esc(monthName(r.month))}${r.note ? ` · ${esc(r.note)}` : ''}</small></span>${isMgr() && r.side === 'academy' ? `<button type="button" class="btn btn-sm btn-ghost acad-danger" data-pv="${esc(r.id)}">إلغاء</button>` : ''}</div>`).join('')}</div>` : ''}`;
    bindMonth('acad-fm', tabFinance);
    tab.querySelectorAll('[data-pay-t]').forEach((b) => { b.onclick = () => amountModal(`دفعتوا لـ${b.dataset.name} (${monthName(S.month)})`, async (amount, note) => {
        await api.academy('payout_record', { teacher_id: b.dataset.payT, amount, note, month: S.month });
        ErrorHandler.showSuccess('اتسجل'); tabFinance();
    }, Number(b.dataset.bal) || ''); });
    tab.querySelectorAll('[data-pv]').forEach((b) => { b.onclick = async () => {
        if (!await tmConfirm('هتلغي الدفعة دي؟', { ok: 'أيوه' })) return;
        busy(b, async () => { await api.academy('payout_void', { id: b.dataset.pv }); tabFinance(); });
    }; });
    tab.querySelectorAll('[data-fs]').forEach((b) => { b.onclick = () => openStudent(b.dataset.fs); });
}

function billingFields(s) {
    const m = s.billing_mode || '';
    return `<label>نظام الحساب<select name="billing_mode">
            <option value="" ${!m ? 'selected' : ''}>لسه مش محدد</option>
            ${Object.entries(MODES).map(([k, v]) => `<option value="${k}" ${m === k ? 'selected' : ''}>${v}</option>`).join('')}
        </select></label>
        <label data-f="lesson_price">سعر الحصة<input name="lesson_price" type="number" min="0" step="any" inputmode="decimal" value="${s.lesson_price == null ? '' : esc(s.lesson_price)}"></label>
        <label data-f="package_size">عدد حصص الباقة<input name="package_size" type="number" min="1" step="1" inputmode="numeric" value="${s.package_size == null ? '' : esc(s.package_size)}"></label>
        <label data-f="monthly_fee">المبلغ الشهري<input name="monthly_fee" type="number" min="0" step="any" inputmode="decimal" value="${s.monthly_fee == null ? '' : esc(s.monthly_fee)}"></label>
        <label data-f="hourly_rate">سعر الساعة<input name="hourly_rate" type="number" min="0" step="any" inputmode="decimal" value="${s.hourly_rate == null ? '' : esc(s.hourly_rate)}"></label>
        <label class="acad-check"><input type="checkbox" name="count_unexcused_absence" ${s.count_unexcused_absence !== false ? 'checked' : ''}> الغياب من غير عذر بيتحسب</label>`;
}
function bindBillingFields(box) {
    const sel = box.querySelector('[name=billing_mode]');
    const show = () => {
        const m = sel.value;
        const need = { lesson_price: ['per_lesson', 'prepaid', 'postpaid'].includes(m), package_size: ['prepaid', 'postpaid'].includes(m), monthly_fee: m === 'monthly', hourly_rate: m === 'hourly' };
        Object.entries(need).forEach(([k, on]) => { const l = box.querySelector(`[data-f=${k}]`); if (l) l.style.display = on ? '' : 'none'; });
    };
    sel.onchange = show; show();
}
