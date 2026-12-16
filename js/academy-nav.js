/**
 * v99: الأكاديميات — الحاجات الصغيرة اللي بتظهر في باقي صفحات البرنامج
 *  - المدرس الفردي: مفيش أي حاجة بتتغيّر (طلب صغير واحد كل 6 ساعات يتأكد إنه مش في أكاديمية).
 *  - صاحب الأكاديمية/المشرف: رابط «الأكاديمية» في القايمة.
 *  - مدرس تبع أكاديمية: اسم الأكاديمية تحت اسم البرنامج + رابط «أكاديميتي» في «المزيد».
 *  - دعوة مستنية (فتح رابط الدعوة قبل ما يسجّل دخول): بيرجع لصفحة الدعوة بعد الدخول.
 */
import { icon } from './icons.js?v=103';

const KEY = 'tm_acad_v1';
const JOIN_KEY = 'tm_acad_join';
const uid = () => { try { const p = JSON.parse(localStorage.getItem('user_profile') || 'null'); return (p && p.id) || ''; } catch (e) { return ''; } };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function readAcademy() {
    try {
        const c = JSON.parse(localStorage.getItem(KEY) || 'null');
        if (c && c.uid && c.uid === uid()) return c;
    } catch (e) { /* تجاهل */ }
    return null;
}
export function writeAcademy(member) {
    try { localStorage.setItem(KEY, JSON.stringify({ uid: uid(), ts: Date.now(), m: member || null })); } catch (e) { /* تجاهل */ }
}
export const isManagerRole = (r) => r === 'owner' || r === 'supervisor' || r === 'viewer';

let inflight = null;
export function refreshAcademy() {
    if (inflight) return inflight;
    inflight = (async () => {
        const { api } = await import('./api.js?v=103');
        const r = await api.academy('me');
        writeAcademy(r && r.member);
        return r && r.member;
    })();
    inflight.then(() => { inflight = null; }, () => { inflight = null; });
    return inflight;
}

function apply(m) {
    const root = document.getElementById('sidebar-root');
    if (!root) return;
    root.querySelectorAll('[data-acad]').forEach((el) => el.remove());
    if (!m) return;
    const page = (location.pathname.split('/').pop() || '').replace(/\.html$/, '');
    // اسم الأكاديمية تحت اسم البرنامج
    const sub = root.querySelector('.sidebar-logo p');
    if (sub && m.academy && m.academy.name) {
        sub.insertAdjacentHTML('afterend', `<p data-acad class="sb-acad">${esc(m.academy.name)}</p>`);
    }
    // رابط الأكاديمية في القايمة الجانبية (الكمبيوتر) قبل «الإعدادات»
    const nav = root.querySelector('.sidebar-nav');
    if (nav && !nav.querySelector('a[data-key="academy"]')) {
        const label = isManagerRole(m.role) ? 'الأكاديمية' : 'أكاديميتي';
        const a = document.createElement('a');
        a.href = 'academy.html';
        a.dataset.key = 'academy';
        a.dataset.acad = '1';
        a.className = `nav-desktop-only${page === 'academy' ? ' active' : ''}`;
        a.innerHTML = `<span class="icon">${icon('users', { size: 19 })}</span><span class="label">${label}</span>`;
        const before = nav.querySelector('a[data-key="settings"]');
        nav.insertBefore(a, before || null);
    }
}

export function initAcademyNav() {
    // دعوة مستنية بعد تسجيل الدخول
    try {
        const code = localStorage.getItem(JOIN_KEY);
        if (code && /^[0-9a-f]{16,64}$/i.test(code) && uid()) {
            const page = (location.pathname.split('/').pop() || '').replace(/\.html$/, '');
            if (page !== 'academy' && page !== 'complete-profile') { setTimeout(() => location.replace(`academy.html?join=${encodeURIComponent(code)}`), 60); return; }
        }
    } catch (e) { /* تجاهل */ }
    const c = readAcademy();
    if (c) apply(c.m);
    const age = c ? Date.now() - c.ts : Infinity;
    const maxAge = c && c.m ? 10 * 60 * 1000 : 6 * 60 * 60 * 1000;
    if (age > maxAge && uid() && navigator.onLine !== false) refreshAcademy().then(apply).catch(() => { /* إضافي: لو فشل مفيش حاجة بتتأثر */ });
}

/** عنصر «المزيد» على الموبايل (لو المدرس في أكاديمية) */
export function academyMoreItem() {
    const c = readAcademy();
    if (!c || !c.m) return null;
    return { k: 'academy', href: 'academy.html', ic: 'users', t: isManagerRole(c.m.role) ? 'الأكاديمية' : 'أكاديميتي' };
}
