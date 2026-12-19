/**
 * subjects.js — v47: المدرس ممكن يدرّس أكتر من مادة، وكل مادة ليها محتواها
 *  - المواد: المادة الأساسية (profile.subject) + المواد الإضافية (prefs.subjects)
 *  - القرآن: المصحف والتجويد وألعاب القرآن وكتب التأسيس
 *  - العربي: كتب وألعاب اللغة العربية والتأسيس
 *  - المحتوى المشترك (تأسيس، تربية إسلامية، قصص الأطفال) بيظهر للاتنين
 *  - مدرس مالوش مادة متحددة (أو "أخرى") بيشوف كل حاجة عشان مايتخبّاش عنه حاجة
 */
import { cachedPrefs } from './prefs.js?v=118';

export const SUBJECT_LIST = [
    ['quran', 'القرآن الكريم', '📖'],
    ['arabic', 'اللغة العربية', '✍️'],
    ['islamic', 'التربية الإسلامية', '🕌'],
    ['english', 'اللغة الإنجليزية', '🔤'],
    ['math', 'الرياضيات', '➗'],
    ['science', 'العلوم', '🔬'],
    ['programming', 'البرمجة', '💻'],
    ['other', 'مادة تانية', '📚']
];
export const subjectName = (k) => (SUBJECT_LIST.find((x) => x[0] === k) || [k, k])[1];

/** مادة مكتوبة بالعربي بإيد المدرس ← أقرب كود */
function normSubject(s) {
    const v = String(s || '').trim().toLowerCase();
    if (!v) return '';
    if (SUBJECT_LIST.some((x) => x[0] === v)) return v;
    if (/قر[اآ]ن|تحفيظ|تجويد|مصحف/.test(v)) return 'quran';
    if (/عرب|نحو|لغتي/.test(v)) return 'arabic';
    if (/اسلام|إسلام|دين|فقه|شرع/.test(v)) return 'islamic';
    if (/انجليز|إنجليز|english/.test(v)) return 'english';
    if (/رياض|math/.test(v)) return 'math';
    if (/علوم|science/.test(v)) return 'science';
    if (/برمج|program/.test(v)) return 'programming';
    return 'other';
}

function profileSubject() {
    try {
        const p = JSON.parse(localStorage.getItem('user_profile') || '{}') || {};
        return p.subject || localStorage.getItem('tm_teacher_subject') || '';
    } catch (e) { return ''; }
}

/** كل مواد المدرس (أكواد) — الأساسية أولًا */
export function teacherSubjects() {
    const p = cachedPrefs();
    const primary = normSubject(profileSubject());
    const extra = (Array.isArray(p.subjects) ? p.subjects : []).map(normSubject).filter(Boolean);
    return [...new Set([primary, ...extra].filter(Boolean))];
}
export function primarySubject() { return normSubject(profileSubject()) || teacherSubjects()[0] || ''; }

/** بيشوف كل حاجة؟ (مالوش مادة، أو مادته "أخرى" بس) */
export function seesAll() {
    const s = teacherSubjects().filter((x) => x !== 'other');
    return !s.length;
}
export function hasSubject(...keys) {
    if (seesAll()) return true;
    const mine = teacherSubjects();
    return keys.some((k) => mine.includes(k));
}
export const isQuranTeacher = () => hasSubject('quran');

/** تصنيفات المكتبة/الألعاب ← المواد اللي تخصها ('*' = للكل) */
export const CAT_SUBJECTS = {
    quran: ['quran'], tajweed: ['quran'], tafsir: ['quran', 'islamic'],
    noorania: ['quran', 'arabic'], foundation: ['quran', 'arabic'],
    arabic: ['arabic'], islamic: ['quran', 'islamic', 'arabic'],
    kids: ['*'], worksheets: ['*'], other: ['*'],
    english: ['english'], math: ['math'], science: ['science'], programming: ['programming'],
    en_games: ['quran', 'islamic', 'arabic']   // v54: ألعاب بالإنجليزي للطلاب الأجانب (قرآن وتجويد وحروف وتربية إسلامية)
};
export function catVisible(cat) {
    const subs = CAT_SUBJECTS[cat] || ['*'];
    return subs.includes('*') || hasSubject(...subs);
}

/** نص صغير للشاشات: "بتشوف محتوى: القرآن الكريم · اللغة العربية" */
export function subjectsLine() {
    if (seesAll()) return '';
    return teacherSubjects().filter((x) => x !== 'other').map(subjectName).join(' · ');
}

/**
 * علامات على <html> عشان العناصر الثابتة (data-subj="quran") تستخبى لوحدها
 * subj-all = بيشوف كل حاجة
 */
export function applySubjectClasses() {
    try {
        const h = document.documentElement;
        [...h.classList].filter((c) => c.startsWith('subj-')).forEach((c) => h.classList.remove(c));
        if (seesAll()) h.classList.add('subj-all');
        else teacherSubjects().forEach((s) => h.classList.add(`subj-${s}`));
    } catch (e) { /* تجاهل */ }
}
if (typeof window !== 'undefined') {
    applySubjectClasses();
    window.addEventListener('tm:prefs', applySubjectClasses);
    window.addEventListener('storage', (e) => { if (e.key === 'user_profile' || e.key === 'tm_prefs_v1' || e.key === 'tm_teacher_subject') applySubjectClasses(); });
    (function css() {
        if (document.getElementById('subj-css')) return;
        const st = document.createElement('style');
        st.id = 'subj-css';
        st.textContent = `html:not(.subj-all):not(.subj-quran) [data-subj="quran"]{display:none !important}
html:not(.subj-all):not(.subj-arabic) [data-subj="arabic"]{display:none !important}
html:not(.subj-all):not(.subj-quran):not(.subj-arabic) [data-subj="quran arabic"]{display:none !important}
html:not(.subj-all):not(.subj-quran):not(.subj-islamic) [data-subj="quran islamic"]{display:none !important}`;
        (document.head || document.documentElement).appendChild(st);
    })();
}
