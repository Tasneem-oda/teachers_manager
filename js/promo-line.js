/**
 * promo-line.js — v53.11 (P0-5): سطر صغير تحت كتب الأطفال واللعب:
 * «الكتاب ده من Teachers Manager … جرّبه 30 يوم مجانًا» ولينك التسجيل فيه ref المدرس اللي شارك.
 *  - لينك «شارك» من المدرس فيه ?ref=كوده ← بيتحفظ على جهاز ولي الأمر (tm_ref_code)
 *  - السطر مخفي في الطباعة، ومابيغطيش أزرار السابق/التالي (في آخر الصفحة مش ثابت)
 */
const SITE = 'https://teachers-manager.online';
const KEY = 'tm_ref_code';
const REF_RE = /^[0-9a-f]{6,16}$/i;

/** كود المدرس اللي داخل دلوقتي (أول 8 حروف من الـ id من غير شرط) */
export function myRefCode() {
    try {
        const raw = localStorage.getItem('auth_session');
        const uid = raw ? (JSON.parse(raw) || {}).user_id : '';
        return String(uid || '').replace(/-/g, '').slice(0, 8);
    } catch (e) { return ''; }
}

/** لو الصفحة اتفتحت من لينك فيه ref: نحفظه على الجهاز ده */
export function captureRef() {
    try {
        const r = new URLSearchParams(location.search).get('ref') || '';
        if (REF_RE.test(r)) localStorage.setItem(KEY, r.toLowerCase());
    } catch (e) { /* تجاهل */ }
}

export function refCode() {
    try {
        const saved = localStorage.getItem(KEY) || '';
        if (REF_RE.test(saved)) return saved;
    } catch (e) { /* تجاهل */ }
    const mine = myRefCode();
    return REF_RE.test(mine) ? mine : '';
}

export function signupUrl() {
    const r = refCode();
    return `${SITE}/signup.html${r ? `?ref=${encodeURIComponent(r)}` : ''}`;
}

/** لينك المشاركة بتاع المدرس: نفس الصفحة + ref بتاعه (قبل الـ #) */
export function withMyRef(href = location.href) {
    const mine = myRefCode();
    if (!REF_RE.test(mine)) return href;
    try {
        const u = new URL(href);
        u.searchParams.set('ref', mine);
        return u.toString();
    } catch (e) { return href; }
}

export const PROMO_TEXT = 'الكتاب ده من Teachers Manager — برنامج للمدرسين لمتابعة الطلاب والحصص.';

export function promoHtml(cls = '', text = PROMO_TEXT) {
    ensureStyle();
    return `<p class="tm-promo ${cls}">${text} <a href="${signupUrl()}" target="_blank" rel="noopener">جرّبه 30 يوم مجانًا</a></p>`;
}

/** v54: نفس السطر بالإنجليزي (للكتب الإنجليزي) */
export function promoHtmlEn(what = 'book') {
    ensureStyle();
    return `<p class="tm-promo" lang="en" dir="ltr">This ${what} is from Teachers Manager — an app for teachers to follow up with their students and lessons. <a href="${signupUrl()}" target="_blank" rel="noopener">Try it free for 30 days</a></p>`;
}

/** v104: نفس السطر بالفرنساوي (لكتب التجويد الفرنساوي) */
export function promoHtmlFr() {
    ensureStyle();
    return `<p class="tm-promo" lang="fr" dir="ltr">Ce livre vient de Teachers Manager — une application qui aide les enseignants à suivre leurs élèves et leurs cours. <a href="${signupUrl()}" target="_blank" rel="noopener">Essayez-la gratuitement pendant 30 jours</a></p>`;
}

function ensureStyle() {
    if (typeof document === 'undefined' || document.getElementById('tm-promo-style')) return;
    const s = document.createElement('style');
    s.id = 'tm-promo-style';
    s.textContent = `.tm-promo{margin:10px auto 0;padding:8px 12px;text-align:center;font-size:.78rem;line-height:1.8;opacity:.8;max-width:640px}
.tm-promo a{color:inherit;font-weight:700;text-decoration:underline;display:inline-block;min-height:24px}
@media print{.tm-promo{display:none!important}}`;
    document.head.appendChild(s);
}
