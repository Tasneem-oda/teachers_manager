/**
 * mushaf-link.js — v43: فتح المصحف في تاب منفصل أثناء الشرح
 * • الحصة تفضل مفتوحة في التاب بتاعها (والعداد شغال)، والمصحف في تاب لوحده
 * • لو المصحف مفتوح في تاب قبل كده بنرجعله نفس التاب (مش كل ضغطة تاب جديد)
 * • بيتبعت معاه اسم الطالب/المجموعة: الرسم على المصحف والسبورة بيتحفظوا ليهم
 */
import { isQuranTeacher } from './subjects.js?v=101';

const TAB_NAME = 'tm_mushaf';

/** لينك المصحف (للطالب أو المجموعة لو موجودين) */
export function mushafUrl({ studentId, groupId, name, page, surah, ayah } = {}) {
    const q = new URLSearchParams();
    if (studentId) q.set('student_id', studentId);
    else if (groupId) q.set('group_id', groupId);
    if (name) q.set('name', name);
    if (page) q.set('page', page);
    if (surah) q.set('surah', surah);
    if (ayah) q.set('ayah', ayah);
    q.set('tab', '1');
    return `mushaf.html?${q.toString()}`;
}

/** بيفتح المصحف في تاب منفصل (أو بيرجع للتاب المفتوح). بيرجّع true لو اتفتح */
export function openMushafTab(opts = {}) {
    const url = mushafUrl(opts);
    let w = null;
    try { w = window.open(url, TAB_NAME); } catch (e) { w = null; }
    if (w) { try { w.focus(); } catch (e) { /* تجاهل */ } }
    else location.href = url;   // المتصفح منع التاب الجديد: نفتحه هنا
    try { window.tmTrack && window.tmTrack('mushaf_tab_opened', { from: location.pathname.replace(/^\/|\.html$/g, '') || 'home', who: opts.studentId ? 'student' : opts.groupId ? 'group' : 'none' }); } catch (e) { /* تجاهل */ }
    return !!w;
}

/**
 * v47: المصحف لمدرسين القرآن بس.
 * أول مادة = مادة الطالب/المجموعة (لو متحددة هي اللي بتحكم)، وإلا مواد المدرس
 */
export function wantsMushaf(subjectOfLesson) {
    const s = String(subjectOfLesson || '').toLowerCase().trim();
    if (s) return /quran|tajweed|قرآن|قران|تجويد|تحفيظ/.test(s);
    return isQuranTeacher();
}

/** كارت صغير في "كتب الحصة" بيفتح المصحف في تاب جديد */
export function mushafTileHtml(icon) {
    return `<button type="button" class="lb-tile lb-mushaf" data-mushaf-tab title="المصحف الشريف في تاب جديد (الحصة تفضل مفتوحة هنا)">
        <span class="lb-ic lb-ic-mushaf" aria-hidden="true">۞</span>
        <span class="lb-txt"><span class="lb-title">المصحف الشريف</span><span class="lb-meta">${icon ? icon('externalLink', { size: 12 }) : ''} يفتح في تاب جديد</span></span>
    </button>`;
}
