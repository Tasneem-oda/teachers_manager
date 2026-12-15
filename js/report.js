/**
 * report.js - تقرير الشهر لولي الأمر (رسالة واتساب جاهزة)
 *
 * بيتبني بالكامل من سجل حصص الطالب الموجود (مفيش workflow جديد):
 * الحضور والغياب، مستوى الحفظ/التلاوة/المراجعة، الواجبات، اللي خلصناه، والخطة الجاية.
 */

import { ErrorHandler } from './utils.js?v=101';
import { icon } from './icons.js?v=101';
import { lessonDay, ratingFieldLabels, ratingLabel, normalizeLesson } from './lesson-utils.js?v=101';
import { openReportImage } from './report-image.js?v=101';
import { whatsappUrl, recipientChooser, lessonsText, hoursText, money, noPhoneHint, phoneNeedsFix } from './billing.js?v=101';
import { CONFIG } from './config.js?v=101';
import { lessonSubject } from './lesson-subject.js?v=101';
import { isAcademyStudentCached, academySettingsCached, academyStudent, openPortalOnlyNotice } from './academy-student.js?v=101';

/** v100: طالب أكاديمية بتبعت التقارير من صفحة المتابعة بس → نافذة توضيح بدل الواتساب */
function portalOnly(student) {
    if (!student || !student.id || !isAcademyStudentCached(student.id)) return false;
    const s = academySettingsCached() || {};
    if (s.reports_portal_only === false) return false;
    academyStudent(student.id).then((a) => openPortalOnlyNotice(a || null)).catch(() => openPortalOnlyNotice(null));
    return true;
}

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ============================================================ v54.1: رابط متابعة الطالب في كل تقرير
// الرابط خاص بالطالب ده عند المدرس ده (نفس رابط «صفحة الطالب»): لو موجود بيرجع زي ما هو، ولو مش موجود بيتعمل مرة واحدة.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LINK_OFF = 'tm_report_link_off';   // الطلاب اللي المدرس شال الرابط من تقريرهم (بيفضل مشال لحد ما يرجّعه)
const linkMem = new Map();
const offSet = () => { try { return new Set(JSON.parse(localStorage.getItem(LINK_OFF) || '[]')); } catch (e) { return new Set(); } };
export function reportLinkWanted(studentId) { return !!studentId && !offSet().has(String(studentId)); }
export function setReportLinkWanted(studentId, on) {
    if (!studentId) return;
    const s = offSet();
    if (on) s.delete(String(studentId)); else s.add(String(studentId));
    try { localStorage.setItem(LINK_OFF, JSON.stringify([...s].slice(-500))); } catch (e) { /* تجاهل */ }
}
/** رابط صفحة الطالب (https://teachers-manager.online/s/?t=…) أو '' لو مش متاح (من غير نت مثلًا) */
export async function studentPortalUrl(studentId) {
    const id = String(studentId || '');
    if (!UUID_RE.test(id)) return '';
    if (linkMem.has(id)) return linkMem.get(id);
    const ssKey = `tm_slink_${id}`;
    try { const c = sessionStorage.getItem(ssKey); if (c) { linkMem.set(id, c); return c; } } catch (e) { /* تجاهل */ }
    const p = (async () => {
        const [{ api }, { linkUrl }] = await Promise.all([import('./api.js?v=101'), import('./student-link.js?v=101')]);
        const d = await api.studentPortal({ action: 'link', student_id: id });
        const tok = d && d.link;
        if (!tok || !/^[0-9a-z]{16,64}$/i.test(String(tok))) throw new Error('no link');
        const url = linkUrl(tok);
        try { sessionStorage.setItem(ssKey, url); } catch (e) { /* تجاهل */ }
        return url;
    })();
    linkMem.set(id, p);
    try { const url = await p; linkMem.set(id, url); return url; } catch (e) { linkMem.delete(id); return ''; }
}
/** سطر الرابط في التقرير */
export function portalLine(student, url) {
    if (!url) return '';
    const name = String((student && student.name) || '').trim().split(/\s+/)[0] || 'الطالب';
    return `🔗 صفحة متابعة ${name} (الحصص والواجبات والتقارير كلها في مكان واحد):\n${url}`;
}
/** التقرير من غير سطر الرابط (للصورة: الرابط بيتبعت مع الصورة كنص عشان يبقى بيتضغط) */
export function splitPortalLine(text) {
    const s = String(text || '');
    const m = s.match(/🔗 صفحة متابعة[^\n]*\n(https?:\/\/\S+\/s\/\?t=[0-9a-z]+)/i) || s.match(/(https?:\/\/\S+\/s\/\?t=[0-9a-z]+)/i);
    if (!m) return { text: s, url: '', line: '' };
    const line = m[0];
    return { text: s.replace(line, '').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, ''), url: m[1], line };
}

export function monthStart(offset = 0, now = new Date()) {
    return new Date(now.getFullYear(), now.getMonth() + offset, 1);
}

function monthLabel(d) {
    try { return d.toLocaleDateString('ar-EG-u-nu-latn', { month: 'long', year: 'numeric' }); } catch (e) { return `${d.getMonth() + 1}/${d.getFullYear()}`; }
}

function inMonth(lesson, start) {
    const d = lessonDay(lesson.lesson_date);
    return !!d && d.getFullYear() === start.getFullYear() && d.getMonth() === start.getMonth();
}

function mode(values) {
    const counts = {};
    values.filter(Boolean).forEach((v) => { counts[v] = (counts[v] || 0) + 1; });
    const best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    return best ? best[0] : null;
}

/** "الخميس 5 نوفمبر 2026" — التاريخ بيتقرا كتاريخ محلي (YYYY-MM-DD مش بيتزحلق يوم بسبب المنطقة الزمنية) */
export function fullDate(date) {
    if (!date) return '';
    let d = date;
    if (typeof date === 'string') {
        const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
        d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12) : new Date(date);
    }
    if (!(d instanceof Date) || Number.isNaN(d.getTime())) return '';
    try { return d.toLocaleDateString('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`; }
}

function shortDate(lessonDate) {
    const d = lessonDay(lessonDate);
    if (!d) return '';
    try { return d.toLocaleDateString('ar-EG-u-nu-latn', { weekday: 'short', day: 'numeric', month: 'numeric' }); } catch (e) { return `${d.getDate()}/${d.getMonth() + 1}`; }
}

function firstLine(s, max = 70) {
    const t = String(s || '').split('\n')[0].trim();
    return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

/**
 * يحسب بيانات الشهر ويبني الرسالة
 * @returns {{text:string, stats:object}}
 */
export function buildMonthlyReport(allLessons, student, start, { note = '', signature = true, refCode = '', completedTotal = 0, portalUrl = '' } = {}) {
    const lessons = (allLessons || []).map(normalizeLesson).filter((l) => inMonth(l, start));
    const done = lessons.filter((l) => l.status === 'completed' || (!l.status && !l.attendance));
    const excused = lessons.filter((l) => l.status === 'cancelled' && l.attendance === 'absent_excused').length;
    const unexcused = lessons.filter((l) => l.status === 'cancelled' && l.attendance === 'absent_unexcused').length;
    const scheduled = done.length + excused + unexcused;
    const labels = ratingFieldLabels(student && student.subject);
    const name = String((student && student.name) || '').trim().split(/\s+/)[0] || 'الطالب';

    const lines = [`📘 تقرير شهر ${monthLabel(start)} — ${name}`];
    if (!scheduled) {
        lines.push('لم تُسجَّل حصص في هذا الشهر.');
    } else {
        const absParts = [];
        if (excused) absParts.push(`${excused} بعذر`);
        if (unexcused) absParts.push(`${unexcused} بدون عذر`);
        lines.push(`✅ الحضور: ${done.length} من ${scheduled}${absParts.length ? ` (غاب ${absParts.join(' و')})` : ''}`);
        // v30: كل حصة برقمها وتاريخها (الأقدم الأول)
        const dated = [...done].sort((a, b) => String(a.lesson_date || '').localeCompare(String(b.lesson_date || '')));
        if (dated.length) {
            // الرقم الحقيقي للحصة في ملف الطالب: الإجمالي - الحصص اللي بعد الشهر ده - حصص الشهر
            const total = Number(completedTotal) || 0;
            const monthEnd = new Date(start.getFullYear(), start.getMonth() + 1, 1);
            const after = (allLessons || []).map(normalizeLesson).filter((l) => {
                const d = lessonDay(l.lesson_date);
                return d && d >= monthEnd && (l.status === 'completed' || (!l.status && !l.attendance));
            }).length;
            const base = total ? total - after - dated.length : 0;
            const items = dated.slice(-12).map((l, i, arr) => {
                const idx = dated.length - arr.length + i;
                const useTotal = total && base >= 0;
                const n = useTotal ? base + idx + 1 : idx + 1;
                return `${useTotal ? `#${n}` : `${n})`} ${shortDate(l.lesson_date)}`;
            });
            lines.push(`📅 الحصص: ${items.join(' · ')}${dated.length > 12 ? ' …' : ''}`);
        }

        const levels = ['memorization', 'recitation', 'revision']
            .map((k) => { const m = mode(done.map((l) => l[k])); return m ? `${labels[k]} ${ratingLabel(m)}` : null; })
            .filter(Boolean);
        if (levels.length) lines.push(`⭐ المستوى: ${levels.join(' · ')}`);

        const hw = done.filter((l) => l.homework_status);
        if (hw.length) {
            const hwDone = hw.filter((l) => l.homework_status === 'done').length;
            const hwPartial = hw.filter((l) => l.homework_status === 'partial').length;
            lines.push(`📝 الواجبات: اتعملت ${hwDone} من ${hw.length}${hwPartial ? ` (و${hwPartial} جزئيًا)` : ''}`);
        }

        const topics = done.map((l) => firstLine(l.lesson_content)).filter(Boolean).slice(0, 3);
        if (topics.length) lines.push(`📖 اللي خلصناه: ${topics.join(' — ')}`);

        const latest = done.find((l) => l.next_assignment);
        if (latest) lines.push(`🎯 الخطة الجاية: ${firstLine(latest.next_assignment, 90)}`);
    }
    if (note && note.trim()) lines.push(`💬 ملاحظة: ${note.trim()}`);
    const pl = portalLine(student, portalUrl);   // v54.1
    if (pl) lines.push(pl);
    lines.push('مع تحياتي 🌷');
    // سطر التوقيع فيه رابط بكود المدرس: ولي الأمر (أو أي مدرس يشوف التقرير) يقدر يوصل للبرنامج،
    // والتسجيلات اللي جاية من الرابط ده بتتحسب ترشيح للمدرس (الكود بيتحفظ في صفحة التسجيل)
    if (signature) lines.push(`— من خلال Teachers Manager\n${CONFIG.SITE_URL.replace(/^https?:\/\//, '')}${refCode ? `/?ref=${refCode}` : ''}`);

    return {
        text: lines.join('\n'),
        stats: { attended: done.length, excused, unexcused, scheduled }
    };
}

/**
 * @param {{student:object, loadLessons:(start:Date)=>Promise<Array>}} opts
 */
export function openMonthlyReport({ student, loadLessons, completedTotal = 0 }) {
    if (portalOnly(student)) return;
    // كود ترشيح قصير من معرّف المدرس (أول 8 حروف)
    let refCode = '';
    try {
        const raw = localStorage.getItem('auth_session');
        const uid = raw ? (JSON.parse(raw) || {}).user_id : '';
        refCode = String(uid || '').replace(/-/g, '').slice(0, 8);
    } catch (e) { refCode = ''; }
    if (!refCode && window.supabaseClient) {
        window.supabaseClient.auth.getSession().then(({ data }) => {
            refCode = String((data && data.session && data.session.user && data.session.user.id) || '').replace(/-/g, '').slice(0, 8);
            try { if (lessons.length) rebuild(); } catch (e) { /* لسه مااتحملش */ }
        }).catch(() => {});
    }
    const to = recipientChooser(student);
    let toPhone = to.initial;
    const modal = document.createElement('div');
    modal.className = 'modal active bill-modal rp-modal';
    modal.innerHTML = `<div class="modal-content" role="dialog" aria-modal="true" aria-label="تقرير الشهر لولي الأمر">
        <button type="button" class="bm-close" aria-label="إغلاق">${icon('x', { size: 18 })}</button>
        <h2 class="bm-title">تقرير الشهر لولي الأمر</h2>
        ${to.html}
        <div class="bm-tones" role="tablist">
            <button type="button" class="bm-tone active" data-month="0">الشهر ده</button>
            <button type="button" class="bm-tone" data-month="-1">الشهر اللي فات</button>
        </div>
        <div class="bm-field"><label for="rp-note">ملاحظة منك <small>(اختياري)</small></label>
            <input type="text" id="rp-note" maxlength="200" placeholder="${esc(lessonSubject(student && student.subject).report)}"></div>
        <textarea id="rp-msg" class="bm-msg" rows="9" dir="rtl" aria-label="نص التقرير"></textarea>
        ${linkToggle(student, 'rp')}
        <label class="ls-check" style="margin-top:0.5rem"><input type="checkbox" id="rp-sign" checked> إضافة سطر "من خلال Teachers Manager"</label>
        <p class="bm-hint" id="rp-hint"></p>
        <div class="bm-buttons">
            <a class="btn bm-wa" id="rp-wa" target="_blank" rel="noopener">${icon('messageCircle', { size: 16 })} إرسال واتساب</a>
            <button type="button" class="btn btn-ghost" id="rp-copy">${icon('copy', { size: 15 })} نسخ</button>
            <button type="button" class="btn btn-ghost bm-img" id="rp-img" title="ابعت التقرير كصورة شيك فيها لوجو البرنامج">${icon('image', { size: 15 })} كصورة</button>
        </div>
    </div>`;
    const $ = (s) => modal.querySelector(s);
    const closeModal = () => { modal.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') closeModal(); };
    modal.addEventListener('mousedown', (e) => { if (e.target === modal) closeModal(); });
    $('.bm-close').addEventListener('click', closeModal);
    document.addEventListener('keydown', onKey);
    document.body.appendChild(modal);

    let offset = 0;
    let lessons = [];
    let edited = false;
    const msg = $('#rp-msg');
    const wa = $('#rp-wa');
    const refreshLink = () => { wa.href = whatsappUrl(toPhone, msg.value); };
    to.bind(modal, (ph) => { toPhone = ph; refreshLink(); });

    const rebuild = () => {
        const r = buildMonthlyReport(lessons, student, monthStart(offset), { note: $('#rp-note').value, signature: $('#rp-sign').checked, refCode, completedTotal, portalUrl: linkOn() ? portalUrl : '' });
        msg.value = r.text;
        edited = false;
        $('#rp-hint').textContent = r.stats.scheduled
            ? (toPhone ? 'تقدر تعدّل النص قبل الإرسال.' : (phoneNeedsFix(student) ? noPhoneHint(student) : 'مفيش رقم لولي الأمر ولا للطالب: واتساب هيفتح وتختار جهة الاتصال بنفسك. (ضيف رقم ولي الأمر من بيانات الطالب)'))
            : 'مفيش حصص متسجلة في الشهر ده.';
        refreshLink();
    };

    const load = async () => {
        msg.value = 'جاري تجهيز التقرير...';
        msg.disabled = true;
        try {
            lessons = await loadLessons(monthStart(offset));
            rebuild();
        } catch (e) {
            msg.value = '';
            $('#rp-hint').textContent = 'تعذّر تحميل الحصص: ' + ErrorHandler.getErrorMessage(e);
        } finally {
            msg.disabled = false;
        }
    };

    modal.querySelectorAll('[data-month]').forEach((b) => b.addEventListener('click', async () => {
        if (edited && !(await window.tmConfirm('التعديلات اللي عملتها في النص هتتبدّل بتقرير الشهر ده.', { title: 'تكمل؟', ok: 'كمّل', danger: false }))) return;
        modal.querySelectorAll('[data-month]').forEach((x) => x.classList.toggle('active', x === b));
        offset = Number(b.dataset.month);
        load();
    }));
    $('#rp-note').addEventListener('input', () => { if (!edited) rebuild(); });
    $('#rp-sign').addEventListener('change', () => { if (!edited) rebuild(); });
    msg.addEventListener('input', () => { edited = true; refreshLink(); });
    // v54.1: رابط متابعة الطالب
    let portalUrl = '';
    const linkOn = () => !!($('#rp-link') && $('#rp-link').checked);
    const applyLink = () => { msg.value = withPortal(msg.value, student, linkOn() ? portalUrl : ''); refreshLink(); };
    if ($('#rp-link')) {
        $('#rp-link').addEventListener('change', () => { setReportLinkWanted(student.id, linkOn()); if (linkOn() && !portalUrl) fetchLink(); else applyLink(); });
        const fetchLink = () => { $('#rp-link-st').textContent = '(بنجهّز الرابط…)'; studentPortalUrl(student.id).then((u) => { portalUrl = u; $('#rp-link-st').textContent = u ? '' : '(مقدرناش نجيب الرابط دلوقتي — اتأكد من النت)'; if (!msg.disabled) applyLink(); }); };
        if (linkOn()) fetchLink();
    }
    // v43: التقرير كصورة (خيار جنب النص العادي) — v54.1: الرابط بيتبعت مع الصورة كنص
    $('#rp-img').addEventListener('click', () => openImageWithLink(msg.value, student, toPhone, { title: 'تقرير الشهر', fileName: `تقرير ${(student && student.name) || ''}`, event: 'parent_report_image' }));
    $('#rp-copy').addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(msg.value); } catch (e) { msg.select(); try { document.execCommand('copy'); } catch (x) { /* تجاهل */ } }
        ErrorHandler.showSuccess('تم نسخ التقرير');
    });
    wa.addEventListener('click', () => {
        try { (window.dataLayer = window.dataLayer || []).push({ event: 'parent_report_sent' }); } catch (e) { /* تجاهل */ }
    });
    load();
}

// ============================================================ v28: تقرير الحصة الواحدة لولي الأمر
const HW_TEXT = { done: 'عمله ✅', partial: 'عمل جزء منه', not_done: 'ماعملهوش ❌' };

/** v54.1: اختيار «رابط متابعة الطالب» في نافذة التقرير (مفعّل افتراضيًا) */
function linkToggle(student, p) {
    if (!student || !UUID_RE.test(String(student.id || ''))) return '';
    return `<label class="ls-check" style="margin-top:0.5rem"><input type="checkbox" id="${p}-link" ${reportLinkWanted(student.id) ? 'checked' : ''}> إضافة رابط متابعة الطالب <small id="${p}-link-st" style="color:var(--text-secondary)"></small></label>`;
}
/** يحط سطر الرابط في النص (أو يشيله) من غير ما يلمس باقي تعديلات المدرس */
function withPortal(text, student, url) {
    const cur = splitPortalLine(text);
    let t = cur.text;
    if (!url) return t;
    const line = portalLine(student, url);
    const lines = t.split('\n');
    const at = lines.findIndex((l) => /^مع تحياتي/.test(l));
    if (at >= 0) lines.splice(at, 0, line); else lines.push(line);
    return lines.join('\n');
}
/** الصورة من غير سطر الرابط، والرابط بيتبعت مع الصورة كنص (عشان يبقى بيتضغط) */
function openImageWithLink(text, student, toPhone, o) {
    const { text: imgText, url } = splitPortalLine(text);
    const caption = url ? portalLine(student, url) : '';
    return openReportImage(imgText, { ...o, waHref: whatsappUrl(toPhone, caption), caption });
}

/** كود الترشيح (أول 8 حروف من معرّف المدرس) — نفس تقرير الشهر */
function getRefCode() {
    try {
        const raw = localStorage.getItem('auth_session');
        const uid = raw ? (JSON.parse(raw) || {}).user_id : '';
        return String(uid || '').replace(/-/g, '').slice(0, 8);
    } catch (e) { return ''; }
}

/**
 * رسالة تقرير الحصة من اللي المدرس سجّله
 * @param {object} student {name, subject}
 * @param {object} f الحقول: lesson_content, memorization, recitation, revision, homework_status, performance, homework, next_assignment
 */
/**
 * v33: سطر الباقة الحالية (تم كام / فاضل كام في الباقة دي، مش إجمالي حصص الطالب)
 * @param {object} view نتيجة computeBilling "بعد الحصة دي"
 */
/**
 * v94: رقم الحصة جوه الباقة الحالية (للأنظمة بالباقات: مدفوع مقدمًا / الدفع كل عدد حصص).
 * view = حالة الحساب «بعد» الحصة دي. الرقم بيرجع 1 أول ما الباقة الجديدة تتدفع.
 * باقة خلصت ولسه مادفعش: الرقم بيكمّل (9، 10…) لحد ما تتدفع، وساعتها الحصص دي بتتحسب من الباقة الجديدة.
 * بيرجّع { n, size, over } أو null لو الطالب مش على نظام باقات.
 */
export function packageLessonNumber(view) {
    if (!view || !view.enabled || view.money || !['prepaid', 'postpaid'].includes(view.mode)) return null;
    const size = Math.max(1, Number(view.size) || 1);
    const bal = Number(view.balance) || 0;
    if (bal >= 0) {
        // مدفوع مقدمًا (حتى لو أكتر من باقة): مكان الحصة في الباقة اللي شغالين فيها
        const r = bal % size;
        return { n: r === 0 ? size : size - r, size, over: false };
    }
    const owed = -bal;
    if (view.mode === 'postpaid') {
        // الدفع كل عدد حصص: الحصص المستحقة من آخر دفعة
        return { n: owed, size, over: owed > size };
    }
    return { n: size + owed, size, over: true };
}
function lessonNumberLine(num, billing) {
    const p = packageLessonNumber(billing);
    if (p) return p.over
        ? `🔢 رقم الحصة: ${p.n} (الباقة ${p.size} ${p.size > 10 ? 'حصة' : 'حصص'} خلصت)`
        : `🔢 رقم الحصة: ${p.n} من ${p.size} في الباقة الحالية`;
    return num ? `🔢 رقم الحصة: ${num}` : '';
}

export function packageLine(view) {
    if (!view || !view.enabled) return '';
    // v34: الأنظمة بالفلوس
    if (view.money) {
        if (view.unavailable) return '';
        if (view.mode === 'monthly') return view.balance >= 0 ? '' : `💳 ${view.headline}`;
        if (view.mode === 'hourly') return `⏱️ الوقت من بداية المتابعة: ${hoursText(view.minutes)}${view.owedAmount > 0 ? ` · المستحق ${money(view.owedAmount)}` : ''}`;
        return view.owedAmount > 0 ? `💳 المستحق: ${money(view.owedAmount)} (${lessonsText(view.taken)})` : '';
    }
    const b = Number(view.balance) || 0;
    const size = Number(view.size) || 0;
    if (view.mode === 'prepaid') {
        if (b > size) return `📦 الباقة: مدفوع مقدمًا، فاضل ${lessonsText(b)}`;
        if (b > 0) return `📦 الباقة الحالية: تم ${size - b} من ${size} ${size > 10 ? 'حصة' : 'حصص'} · فاضل ${lessonsText(b)}`;
        if (b === 0) return `📦 الباقة الحالية خلصت (تم ${size} من ${size}) — محتاجين نجدد قبل الحصة الجاية`;
        return `📦 الباقة خلصت، واتعمل بعدها ${lessonsText(-b)} لسه مادفعتش`;
    }
    // الدفع كل عدد حصص
    if (b > 0) return `📦 مدفوع مقدمًا: فاضل ${lessonsText(b)}`;
    const owed = -b;
    if (!owed) return '';
    if (owed >= size) return `📦 تم ${lessonsText(owed)} من آخر دفعة — ميعاد الدفع`;
    return `📦 تم ${owed} من ${size} ${size > 10 ? 'حصة' : 'حصص'} قبل ميعاد الدفع (فاضل ${lessonsText(size - owed)})`;
}

/** الواجب سطر سطر (عشان ولي الأمر يقراه بسهولة) */
function hwLines(text) {
    const parts = String(text || '').split(/\n+/).map((x) => x.replace(/^[\s•\-*–]+/, '').trim()).filter(Boolean);
    if (parts.length <= 1) return parts.length ? ` ${parts[0]}` : '';
    return '\n' + parts.map((p) => `   • ${p}`).join('\n');
}

export function buildLessonReport(student, f, { date = new Date(), note = '', signature = true, refCode = '', recordingUrl = '', lessonNumber = null, groupName = '', groupSessionNumber = null, prevHomework = '', billing = null, showPackage = true, portalUrl = '' } = {}) {
    const fields = f || {};
    const labels = ratingFieldLabels(student && student.subject);
    const name = String((student && student.name) || '').trim().split(/\s+/)[0] || 'الطالب';
    // v30: رقم الحصة وتاريخها كاملين (اليوم + التاريخ + السنة) في أول التقرير
    const lines = ['السلام عليكم 🌸', `📋 تقرير حصة ${name}${groupName ? ` — ${groupName}` : ''}`];
    const num = Number(lessonNumber) > 0 ? Number(lessonNumber) : null;
    const gnum = Number(groupSessionNumber) > 0 ? Number(groupSessionNumber) : null;
    const numLine = lessonNumberLine(num, billing);
    if (numLine) lines.push(`${numLine}${gnum && gnum !== num ? ` (حصة المجموعة رقم ${gnum})` : ''}`);
    else if (gnum) lines.push(`🔢 حصة المجموعة رقم ${gnum}`);
    const day = fullDate(date);
    if (day) lines.push(`📅 التاريخ: ${day}`);
    if (fields.lesson_content) lines.push(`📖 اللي أخدناه: ${fields.lesson_content.trim()}`);
    const levels = ['memorization', 'recitation', 'revision']
        .filter((k) => fields[k])
        .map((k) => `${labels[k]}: ${ratingLabel(fields[k])}`);
    if (levels.length) lines.push(`⭐ المستوى: ${levels.join(' · ')}`);
    // v33: الواجب بالتفصيل: المطلوب اللي فات + اتعمل ولا لأ، والجديد سطر سطر
    if (fields.homework_status || (prevHomework && prevHomework.trim())) {
        const st = fields.homework_status ? (HW_TEXT[fields.homework_status] || fields.homework_status) : '';
        const prev = String(prevHomework || '').trim();
        if (prev) lines.push(`📝 الواجب اللي فات:${hwLines(prev)}${st ? `\n   ← ${st}` : ''}`);
        else if (st) lines.push(`📝 الواجب اللي فات: ${st}`);
    }
    if (fields.performance) lines.push(`💬 ملاحظات: ${fields.performance.trim()}`);
    if (fields.homework) lines.push(`📚 الواجب المطلوب للحصة الجاية:${hwLines(fields.homework)}`);
    if (fields.next_assignment) lines.push(`🎯 الحصة الجاية: ${fields.next_assignment.trim()}`);
    const pkg = showPackage ? packageLine(billing) : '';
    if (pkg) lines.push(pkg);
    if (note && note.trim()) lines.push(`✍️ ${note.trim()}`);
    if (recordingUrl) lines.push(`🎥 تسجيل الحصة: ${recordingUrl}`);
    if (!fields.lesson_content && !levels.length && !fields.homework_status && !fields.performance && !fields.homework && !fields.next_assignment && !(note && note.trim()) && !recordingUrl) lines.push('✅ الحصة اتعملت.');
    const pl = portalLine(student, portalUrl);
    if (pl) lines.push(pl);
    lines.push('مع تحياتي 🌷');
    if (signature) lines.push(`— من خلال Teachers Manager\n${CONFIG.SITE_URL.replace(/^https?:\/\//, '')}${refCode ? `/?ref=${refCode}` : ''}`);
    return lines.join('\n');
}

/** نافذة التقرير: نص جاهز يتعدّل + إرسال واتساب لرقم الطالب/ولي الأمر */
export function openLessonReport({ student, fields, date, recordingUrl, lessonNumber = null, groupName = '', groupSessionNumber = null, prevHomework = '', billing = null }) {
    if (portalOnly(student)) return;
    const refCode = getRefCode();
    const to = recipientChooser(student);
    let toPhone = to.initial;
    const modal = document.createElement('div');
    modal.className = 'modal active bill-modal rp-modal';
    modal.innerHTML = `<div class="modal-content" role="dialog" aria-modal="true" aria-label="تقرير الحصة لولي الأمر">
        <button type="button" class="bm-close" aria-label="إغلاق">${icon('x', { size: 18 })}</button>
        <h2 class="bm-title">تقرير الحصة لولي الأمر</h2>
        ${to.html}
        <div class="bm-field"><label for="lr-note">كلمة منك <small>(اختياري)</small></label>
            <input type="text" id="lr-note" maxlength="200" placeholder="مثلًا: ما شاء الله كان مركز جدًا النهارده"></div>
        <textarea id="lr-msg" class="bm-msg" rows="10" dir="rtl" aria-label="نص التقرير"></textarea>
        ${packageLine(billing) ? '<label class="ls-check" style="margin-top:0.5rem"><input type="checkbox" id="lr-pkg" checked> إضافة حالة الباقة (تم كام وفاضل كام)</label>' : ''}
        ${linkToggle(student, 'lr')}
        <label class="ls-check" style="margin-top:0.5rem"><input type="checkbox" id="lr-sign" checked> إضافة سطر "من خلال Teachers Manager"</label>
        <p class="bm-hint" id="lr-hint">${toPhone ? 'تقدر تعدّل النص قبل الإرسال.' : esc(phoneNeedsFix(student) ? noPhoneHint(student) : 'مفيش رقم لولي الأمر ولا للطالب: واتساب هيفتح وتختار جهة الاتصال بنفسك.')}</p>
        <div class="bm-buttons">
            <a class="btn bm-wa" id="lr-wa" target="_blank" rel="noopener">${icon('messageCircle', { size: 16 })} إرسال واتساب</a>
            <button type="button" class="btn btn-ghost" id="lr-copy">${icon('copy', { size: 15 })} نسخ</button>
            <button type="button" class="btn btn-ghost bm-img" id="lr-img" title="ابعت التقرير كصورة شيك فيها لوجو البرنامج">${icon('image', { size: 15 })} كصورة</button>
        </div>
    </div>`;
    const $ = (s) => modal.querySelector(s);
    const closeModal = () => { modal.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') closeModal(); };
    modal.addEventListener('mousedown', (e) => { if (e.target === modal) closeModal(); });
    $('.bm-close').addEventListener('click', closeModal);
    document.addEventListener('keydown', onKey);
    document.body.appendChild(modal);
    const msg = $('#lr-msg');
    const wa = $('#lr-wa');
    let edited = false;
    const refreshLink = () => { wa.href = whatsappUrl(toPhone, msg.value); };
    to.bind(modal, (ph) => { toPhone = ph; refreshLink(); });
    const rebuild = () => {
        msg.value = buildLessonReport(student, fields, { date, note: $('#lr-note').value, signature: $('#lr-sign').checked, refCode, recordingUrl, lessonNumber, groupName, groupSessionNumber, prevHomework, billing, showPackage: !$('#lr-pkg') || $('#lr-pkg').checked, portalUrl: linkOn() ? portalUrl : '' });
        edited = false;
        refreshLink();
    };
    $('#lr-note').addEventListener('input', () => { if (!edited) rebuild(); });
    $('#lr-sign').addEventListener('change', () => { if (!edited) rebuild(); });
    if ($('#lr-pkg')) $('#lr-pkg').addEventListener('change', () => { if (!edited) rebuild(); });
    msg.addEventListener('input', () => { edited = true; refreshLink(); });
    // v54.1: رابط متابعة الطالب (بيتضاف أول ما يجهز، من غير ما يمسح تعديلات المدرس)
    let portalUrl = '';
    const linkOn = () => !!($('#lr-link') && $('#lr-link').checked);
    const applyLink = () => { msg.value = withPortal(msg.value, student, linkOn() ? portalUrl : ''); refreshLink(); };
    if ($('#lr-link')) {
        const fetchLink = () => { $('#lr-link-st').textContent = '(بنجهّز الرابط…)'; studentPortalUrl(student.id).then((u) => { portalUrl = u; $('#lr-link-st').textContent = u ? '' : '(مقدرناش نجيب الرابط دلوقتي — اتأكد من النت)'; applyLink(); }); };
        $('#lr-link').addEventListener('change', () => { setReportLinkWanted(student.id, linkOn()); if (linkOn() && !portalUrl) fetchLink(); else applyLink(); });
        if (linkOn()) fetchLink();
    }
    // v43: التقرير كصورة (خيار جنب النص العادي) — v54.1: الرابط بيتبعت مع الصورة كنص
    $('#lr-img').addEventListener('click', () => openImageWithLink(msg.value, student, toPhone, { title: 'تقرير الحصة', fileName: `تقرير حصة ${(student && student.name) || ''}`, event: 'lesson_report_image' }));
    $('#lr-copy').addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(msg.value); } catch (e) { msg.select(); try { document.execCommand('copy'); } catch (x) { /* تجاهل */ } }
        ErrorHandler.showSuccess('تم نسخ التقرير');
    });
    wa.addEventListener('click', () => {
        try { window.tmTrack && window.tmTrack('lesson_report_sent', {}); } catch (e) { /* تجاهل */ }
        setTimeout(closeModal, 400);
    });
    rebuild();
}

// ============================================================ v30: تقرير المجموعة الشهري (لجروب الواتساب)
/**
 * @param {object} group {name}
 * @param {Array} sessions حصص المجموعة (من صفحة المجموعة)
 * @param {Date} start أول الشهر
 * @param {{note?:string, signature?:boolean, refCode?:string, complete?:boolean, title?:string}} o
 */
export function buildGroupMonthlyReport(group, sessions, start, { note = '', signature = true, refCode = '', complete = true, title = '' } = {}) {
    const all = (sessions || []).filter((s) => s && s.session_date);
    const inM = (s) => { const d = lessonDay(s.session_date); return !!d && d.getFullYear() === start.getFullYear() && d.getMonth() === start.getMonth(); };
    const doneAll = all.filter((s) => s.status === 'completed')
        .sort((a, b) => String(a.session_date).localeCompare(String(b.session_date)) || String(a.start_time || '').localeCompare(String(b.start_time || '')));
    const done = doneAll.filter(inM);
    const cancelled = all.filter((s) => s.status === 'cancelled' && inM(s)).length;
    const lines = [`📘 تقرير ${title || 'المجموعة'} — شهر ${monthLabel(start)}`];
    if (!done.length && !cancelled) {
        lines.push('لم تُسجَّل حصص في هذا الشهر.');
    } else {
        lines.push(`🗓️ عدد الحصص: ${done.length}${cancelled ? ` (واتلغت ${cancelled})` : ''}`);
        if (done.length) {
            const items = done.slice(-14).map((s) => {
                const n = complete ? doneAll.indexOf(s) + 1 : 0;
                return `${n ? `#${n} ` : ''}${shortDate(s.session_date)}`;
            });
            lines.push(`📅 الحصص: ${items.join(' · ')}${done.length > 14 ? ' …' : ''}`);
            const att = done.filter((s) => Number(s.present_count) + Number(s.absent_count || 0) > 0);
            if (att.length) {
                const p = att.reduce((a, s) => a + (Number(s.present_count) || 0), 0);
                const tot = att.reduce((a, s) => a + (Number(s.present_count) || 0) + (Number(s.absent_count) || 0), 0);
                if (tot) lines.push(`👥 الحضور: ${Math.round((p / tot) * 100)}% (متوسط ${Math.round(p / att.length)} في الحصة)`);
            }
            const topics = done.map((s) => firstLine(s.lesson_content)).filter(Boolean).slice(-4);
            if (topics.length) lines.push(`📖 اللي خلصناه: ${topics.join(' — ')}`);
            const latest = [...done].reverse().find((s) => s.next_assignment);
            if (latest) lines.push(`🎯 الخطة الجاية: ${firstLine(latest.next_assignment, 90)}`);
            const hw = [...done].reverse().find((s) => s.homework);
            if (hw) lines.push(`📝 آخر واجب: ${firstLine(hw.homework, 90)}`);
        }
    }
    if (!complete) lines.push('(التقرير من آخر الحصص الظاهرة في صفحة المجموعة)');
    if (note && note.trim()) lines.push(`💬 ملاحظة: ${note.trim()}`);
    lines.push('مع تحياتي 🌷');
    if (signature) lines.push(`— من خلال Teachers Manager\n${CONFIG.SITE_URL.replace(/^https?:\/\//, '')}${refCode ? `/?ref=${refCode}` : ''}`);
    return { text: lines.join('\n'), count: done.length };
}

/** نافذة تقرير المجموعة: الشهر ده/اللي فات + ملاحظة + واتساب (يختار جروب المجموعة) أو نسخ */
export function openGroupMonthlyReport({ group, title, sessions, complete = true }) {
    const refCode = getRefCode();
    const modal = document.createElement('div');
    modal.className = 'modal active bill-modal rp-modal';
    modal.innerHTML = `<div class="modal-content" role="dialog" aria-modal="true" aria-label="تقرير المجموعة الشهري">
        <button type="button" class="bm-close" aria-label="إغلاق">${icon('x', { size: 18 })}</button>
        <h2 class="bm-title">تقرير ${esc(title || 'المجموعة')} الشهري</h2>
        <div class="bm-tones" role="tablist">
            <button type="button" class="bm-tone active" data-month="0">الشهر ده</button>
            <button type="button" class="bm-tone" data-month="-1">الشهر اللي فات</button>
        </div>
        <div class="bm-field"><label for="grp-note">ملاحظة منك <small>(اختياري)</small></label>
            <input type="text" id="grp-note" maxlength="200" placeholder="مثلًا: الامتحان الشهري يوم الخميس الجاي"></div>
        <textarea id="grp-msg" class="bm-msg" rows="10" dir="rtl" aria-label="نص التقرير"></textarea>
        <label class="ls-check" style="margin-top:0.5rem"><input type="checkbox" id="grp-sign" checked> إضافة سطر "من خلال Teachers Manager"</label>
        <p class="bm-hint">واتساب هيفتح وتختار جروب المجموعة. تقدر تعدّل النص قبل الإرسال.</p>
        <div class="bm-buttons">
            <a class="btn bm-wa" id="grp-wa" target="_blank" rel="noopener">${icon('messageCircle', { size: 16 })} إرسال واتساب</a>
            <button type="button" class="btn btn-ghost" id="grp-copy">${icon('copy', { size: 15 })} نسخ</button>
            <button type="button" class="btn btn-ghost bm-img" id="grp-img" title="ابعت التقرير كصورة شيك فيها لوجو البرنامج">${icon('image', { size: 15 })} كصورة</button>
        </div>
    </div>`;
    const $ = (s) => modal.querySelector(s);
    const closeModal = () => { modal.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') closeModal(); };
    modal.addEventListener('mousedown', (e) => { if (e.target === modal) closeModal(); });
    $('.bm-close').addEventListener('click', closeModal);
    document.addEventListener('keydown', onKey);
    document.body.appendChild(modal);
    let offset = 0;
    let edited = false;
    const msg = $('#grp-msg');
    const refresh = () => { $('#grp-wa').href = whatsappUrl('', msg.value); };
    const rebuild = () => {
        msg.value = buildGroupMonthlyReport(group, sessions, monthStart(offset), { note: $('#grp-note').value, signature: $('#grp-sign').checked, refCode, complete, title }).text;
        edited = false;
        refresh();
    };
    modal.querySelectorAll('[data-month]').forEach((b) => b.addEventListener('click', async () => {
        if (edited && !(await window.tmConfirm('التعديلات اللي عملتها في النص هتتبدّل بتقرير الشهر ده.', { title: 'تكمل؟', ok: 'كمّل', danger: false }))) return;
        modal.querySelectorAll('[data-month]').forEach((x) => x.classList.toggle('active', x === b));
        offset = Number(b.dataset.month);
        rebuild();
    }));
    $('#grp-note').addEventListener('input', () => { if (!edited) rebuild(); });
    $('#grp-sign').addEventListener('change', () => { if (!edited) rebuild(); });
    msg.addEventListener('input', () => { edited = true; refresh(); });
    // v43: التقرير كصورة (خيار جنب النص العادي)
    $('#grp-img').addEventListener('click', () => openReportImage(msg.value, { title: (title ? `تقرير ${title}` : 'تقرير المجموعة'), fileName: `تقرير ${title || 'المجموعة'}`, waHref: whatsappUrl('', ''), event: 'group_report_image' }));
    $('#grp-copy').addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(msg.value); } catch (e) { msg.select(); try { document.execCommand('copy'); } catch (x) { /* تجاهل */ } }
        ErrorHandler.showSuccess('تم نسخ التقرير');
    });
    $('#grp-wa').addEventListener('click', () => { try { window.tmTrack && window.tmTrack('group_report_sent', {}); } catch (e) { /* تجاهل */ } });
    rebuild();
}
