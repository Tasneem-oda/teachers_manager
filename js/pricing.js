/**
 * pricing.js — v29.3: الأسعار والعرض ورسالة الاشتراك على واتساب (مكان واحد لكل الصفحات)
 */
import { CONFIG } from './config.js?v=129';

const P = CONFIG.PRICING;
const fmt = (n) => Number(n).toLocaleString('en-US');
export const money = (n) => `${fmt(n)} جنيه`;
export const planById = (id) => P.PLANS.find((p) => p.id === id);

/** العرض شغال لحد آخر يوم UNTIL بتوقيت مصر */
export function offerActive(now = Date.now()) {
    const o = P.OFFER;
    return !!(o && o.UNTIL) && now <= new Date(`${o.UNTIL}T23:59:59+02:00`).getTime();
}
export function offerDaysLeft(now = Date.now()) {
    if (!offerActive(now)) return 0;
    return Math.max(1, Math.ceil((new Date(`${P.OFFER.UNTIL}T23:59:59+02:00`).getTime() - now) / 864e5));
}
/** v106: تاريخ نهاية العرض مكتوب بالعربي من OFFER.UNTIL نفسه (مكان واحد يتغيّر) — «31 ديسمبر 2026» */
export function offerUntilLabel() {
    const o = P.OFFER;
    if (!o || !o.UNTIL) return '';
    try {
        return new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Cairo' })
            .format(new Date(`${o.UNTIL}T12:00:00+02:00`));
    } catch (e) { return o.UNTIL_LABEL || o.UNTIL; }
}
/** v115 (P2-3): عنوان العرض من شهر UNTIL نفسه («عرض ديسمبر») — مفيش اسم شهر ثابت يتنسي */
export function offerTitle() {
    const o = P.OFFER;
    if (!o || !o.UNTIL) return 'العرض';
    try {
        return 'عرض ' + new Intl.DateTimeFormat('ar-EG', { month: 'long', timeZone: 'Africa/Cairo' }).format(new Date(`${o.UNTIL}T12:00:00+02:00`));
    } catch (e) { return 'العرض'; }
}
/**
 * ADR-004: مشترك ديسمبر سعره ثابت بعد العرض. التاريخ جاي من السيرفر (pro_lock_until) ومحفوظ باسم صاحب الحساب،
 * عشان موبايل مشترك مايعرضش سعر مدرس تاني. العرض بس: السعر الحقيقي بيتحسب في السيرفر.
 */
const LOCK_KEY = 'tm_price_lock_v1';
const currentUid = () => { try { return (JSON.parse(localStorage.getItem('auth_session') || 'null') || {}).user_id || ''; } catch (e) { return ''; } };
export function setPriceLock(until) {
    try {
        if (until) localStorage.setItem(LOCK_KEY, JSON.stringify({ uid: currentUid(), until }));
        else localStorage.removeItem(LOCK_KEY);
    } catch (e) { /* تجاهل */ }
}
function priceLockUntil(now = Date.now()) {
    try {
        const l = JSON.parse(localStorage.getItem(LOCK_KEY) || 'null');
        const t = l && l.uid && l.uid === currentUid() ? Date.parse(l.until) : NaN;
        return t > now ? t : 0;
    } catch (e) { return 0; }
}
/** هل فيه دفع سنوي دلوقتي؟ (في العرض: 799 للاحترافية) */
export const annualAvailable = () => offerActive() || !!P.PRO_ANNUAL_AFTER_OFFER;

/**
 * سعر باقة لمدة معيّنة
 * @returns {{price:number, regular:number|null, unit:string, offer:boolean, note:string, available:boolean}}
 */
/** v53.11 (P2-5): «يعني X جنيه في الشهر — توفير Y جنيه في السنة» محسوبة من الأسعار (مش مكتوبة بإيدينا) */
export function annualNote(annual, monthly) {
    const a = Number(annual) || 0; const m = Number(monthly) || 0;
    const per = Math.round(a / 12); const save = Math.max(0, m * 12 - a);
    return save > 0 ? `يعني ${fmt(per)} جنيه في الشهر — توفير ${fmt(save)} جنيه في السنة` : `يعني ${fmt(per)} جنيه في الشهر`;
}
export function priceFor(planId, period = 'monthly') {
    const plan = planById(planId); const o = P.OFFER; const on = offerActive();
    if (!plan) return { price: 0, regular: null, unit: '', offer: false, note: '', available: false };
    if (period === 'annual') {
        if (planId !== 'pro') return { price: plan.price, regular: null, unit: 'شهريًا', offer: false, note: 'الباقة دي بالدفع الشهري بس', available: false };
        if (on) return { price: o.PRO_ANNUAL, regular: P.PRO_ANNUAL_REGULAR, unit: 'للسنة', offer: true, note: annualNote(o.PRO_ANNUAL, o.PRO_MONTHLY), available: true };
        if (P.PRO_ANNUAL_AFTER_OFFER) return { price: P.PRO_ANNUAL_AFTER_OFFER, regular: plan.price * 12, unit: 'للسنة', offer: false, note: annualNote(P.PRO_ANNUAL_AFTER_OFFER, plan.price), available: true };
        return { price: plan.price, regular: null, unit: 'شهريًا', offer: false, note: '', available: false };
    }
    if (planId === 'pro' && on) {
        return { price: o.PRO_MONTHLY, regular: plan.price, unit: 'شهريًا', offer: true, note: `السعر ده ثابت لك ${fmt(o.PRO_MONTHLY_MONTHS)} شهر، وبعدها ${fmt(plan.price)} جنيه`, available: true };
    }
    const lock = planId === 'pro' ? priceLockUntil() : 0;
    if (lock) {
        const until = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Cairo' }).format(lock);
        return { price: o.PRO_MONTHLY, regular: plan.price, unit: 'شهريًا', offer: true, locked: true, note: `سعرك ثابت لحد ${until}`, available: true };
    }
    return { price: plan.price, regular: null, unit: 'شهريًا', offer: false, note: '', available: true };
}

/** الرسالة الجاهزة لواتساب: الباقة والمدة والسعر وإيميل الحساب عشان التفعيل يبقى على طول */
export function subscribeMessage({ planId, period = 'monthly', email = '', name = '' }) {
    const plan = planById(planId); const pr = priceFor(planId, period);
    const realPeriod = pr.available ? period : 'monthly';
    const lines = [
        'أهلًا، عايز أشترك في Teachers Manager',
        `• الباقة: ${plan ? plan.name : planId}`,
        `• الدفع: ${realPeriod === 'annual' ? 'سنوي' : 'شهري'} — ${money(pr.price)}${realPeriod === 'annual' ? ' للسنة' : ' في الشهر'}${pr.offer ? ` (${offerTitle()})` : ''}`,
        `• إيميل حسابي: ${email || '(اكتب الإيميل اللي بتدخل بيه البرنامج)'}`
    ];
    if (name) lines.push(`• الاسم: ${name}`);
    return lines.join('\n');
}
export const waUrl = (text) => `https://wa.me/${CONFIG.SUPPORT_WHATSAPP}?text=${encodeURIComponent(text)}`;

/** إيميل واسم المدرس الداخل (من الجلسة أو الملف المحفوظ) */
export async function currentUserInfo() {
    let email = ''; let name = '';
    try { const prof = JSON.parse(localStorage.getItem('user_profile') || 'null'); if (prof) { email = prof.email || ''; name = prof.name || ''; } } catch (e) { /* تجاهل */ }
    try {
        if (window.supabaseClient) {
            const { data } = await window.supabaseClient.auth.getSession();
            const u = data && data.session && data.session.user;
            if (u) { email = u.email || email; name = name || (u.user_metadata && (u.user_metadata.full_name || u.user_metadata.name)) || ''; }
        }
    } catch (e) { /* تجاهل */ }
    return { email, name };
}
