/**
 * v100: طالب الأكاديمية عند المدرس
 *  - فلوس الطالب وأرقامه مع الأكاديمية (السيرفر مابيبعتهاش أصلًا) — هنا بنعرض مكانها «نصيبك» وبنخبّي اللي مش من حق المدرس.
 *  - المدرس الفردي: مفيش أي طلب ولا تغيير (من غير عضوية في أكاديمية الدالة بترجع null على طول).
 */
import { readAcademy, writeAcademy, refreshAcademy } from './academy-nav.js?v=115';

const cache = new Map();
const money = (n) => `${Math.round(Number(n) * 100) / 100} جنيه`;

/** بيرجّع بيانات الطالب في الأكاديمية أو null (طالب عادي / مدرس فردي) */
export async function academyStudent(studentId) {
    let c = readAcademy();
    // أول مرة على الجهاز ده: نعرف الأول المدرس في أكاديمية ولا لأ (نفس الطلب الصغير اللي القايمة بتعمله)
    if (!c && studentId) { try { await refreshAcademy(); } catch (e) { /* تجاهل */ } c = readAcademy(); }
    if (!c || !c.m || !studentId) return null;
    const ids = (c.m.student_ids || []).map(String);
    const listed = ids.includes(String(studentId));
    // مدرس في أكاديمية بس الطالب مش في القايمة المحفوظة (طالب خاص أو القايمة قديمة): بنسأل مرة واحدة
    if (cache.has(studentId)) return cache.get(studentId);
    const p = (async () => {
        try {
            const { api } = await import('./api.js?v=115');
            const r = await api.academy('my_student', { student_id: studentId });
            if (r && r.academy && !listed) {
                // القايمة المحفوظة قديمة (طالب جديد اتضاف): نضيفه عشان باقي الشاشات تعرف على طول
                try { const cur = readAcademy(); if (cur && cur.m) { cur.m.student_ids = [...(cur.m.student_ids || []), String(studentId)]; writeAcademy(cur.m); } } catch (e) { /* تجاهل */ }
            }
            return r && r.academy ? r : null;
        } catch (e) {
            // من غير نت: لو الطالب في القايمة نعامله كطالب أكاديمية (الأمان الحقيقي في السيرفر)
            const s = (c.m.academy && c.m.academy.settings) || {};
            return listed ? { academy: true, academy_name: c.m.academy && c.m.academy.name, hide_phones: s.hide_phones !== false, reports_portal_only: s.reports_portal_only !== false, offline: true } : null;
        }
    })();
    cache.set(studentId, p);
    return p;
}

/** سريع ومن غير شبكة: هل الطالب ده تبع الأكاديمية حسب آخر بيانات محفوظة */
export function isAcademyStudentCached(studentId) {
    const c = readAcademy();
    return !!(c && c.m && (c.m.student_ids || []).map(String).includes(String(studentId)));
}
export function academySettingsCached() {
    const c = readAcademy();
    return (c && c.m && c.m.academy && c.m.academy.settings) || null;
}

export function shareText(a) {
    if (!a || a.share_value == null) return '';
    return a.share_type === 'fixed' ? `${money(a.share_value)} عن كل حصة` : `${Number(a.share_value)}% من حساب الحصة`;
}

/** كارت «الحساب مع الأكاديمية» مكان كارت الدفع */
export function academyBillingHtml(a, esc) {
    return `<div class="x-card acad-bill-card">
        <div class="x-card-title"><h3>الحساب مع الأكاديمية</h3></div>
        <p>فلوس الطالب ده بتتسجّل عند «${esc(a.academy_name || 'الأكاديمية')}». إنت بتشوف نصيبك بس.</p>
        <dl class="sp-info">
            <dt>نصيبك</dt><dd>${esc(shareText(a) || '—')}</dd>
            ${a.offline ? '' : `<dt>حصص الشهر ده</dt><dd>${Number(a.month_lessons) || 0}</dd><dt>نصيبك الشهر ده</dt><dd>${esc(money(a.month_share || 0))}</dd>`}
        </dl>
        <a class="btn btn-sm btn-outline" href="academy.html#finance">مستحقاتي</a>
    </div>`;
}

/** نافذة بدل تقرير الواتساب لما الأكاديمية مخلية التقارير من صفحة المتابعة بس */
export function openPortalOnlyNotice(a) {
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    const w = document.createElement('div');
    w.className = 'modal active tm-choice';
    w.setAttribute('role', 'dialog');
    w.setAttribute('aria-modal', 'true');
    w.innerHTML = `<div class="modal-content tm-choice-box">
        <h3 class="tm-choice-title">التقرير وصل لولي الأمر ✅</h3>
        <p class="tm-choice-msg">«${esc((a && a.academy_name) || 'الأكاديمية')}» بتبعت التقارير من صفحة متابعة الطالب. الحصة اللي سجّلتها (الدرس والواجب والتقييم) ظهرت هناك لوحدها، ومفيش حاجة محتاج تبعتها.</p>
        <div class="tm-choice-actions"><button type="button" class="btn" data-ok>تمام</button></div></div>`;
    const done = () => { document.removeEventListener('keydown', onKey); w.remove(); };
    const onKey = (e) => { if (e.key === 'Escape') done(); };
    w.addEventListener('click', (e) => { if (e.target === w || e.target.closest('[data-ok]')) done(); });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(w);
    w.querySelector('[data-ok]').focus();
}
