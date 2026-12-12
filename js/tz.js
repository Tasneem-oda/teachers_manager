/**
 * tz.js — v54.2: مواعيد الحصص بتوقيت كل طالب
 * ------------------------------------------------------------------
 * مواعيد الحصص في البرنامج بتتسجل بتوقيت المدرس (SRC_TZ: مصر افتراضيًا، أو بلده لو برة مصر).
 * الملف ده بيحوّل الميعاد للوقت الصح في أي بلد، وبيحسب التوقيت الصيفي في مصر وفي البلد التانية
 * (المتصفح عنده جدول التوقيتات العالمي، فمش محتاجين نكتب قواعد كل بلد بإيدينا).
 * ملف من غير أي import عشان أي صفحة تستخدمه (صفحة الطالب، التقارير، الرسايل).
 */
const DEFAULT_TZ = 'Africa/Cairo';
/** v54.3: هل اسم المنطقة الزمنية ده صحيح عند المتصفح؟ */
export function isValidTz(tz) {
    if (!tz || typeof tz !== 'string' || tz.length > 40) return false;
    try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch (e) { return false; }
}
function initialSrc() {
    try { const t = localStorage.getItem('tm_tz'); if (isValidTz(t)) return t; } catch (e) { /* تجاهل */ }
    return DEFAULT_TZ;
}
/**
 * v54.3: توقيت المدرس (المواعيد بتتسجل بيه). الافتراضي مصر، وفي برنامج المدرس بيتقري من الجهاز (tm_tz)،
 * وفي صفحة الطالب بيتظبط من السيرفر (setSourceTz).
 */
export let SRC_TZ = initialSrc();
export function setSourceTz(tz) { if (isValidTz(tz)) SRC_TZ = tz; return SRC_TZ; }
/** اسم بلد المدرس للعرض («مصر» / «السعودية» / …) */
export function sourceName() { return tzName(SRC_TZ) || SRC_TZ.split('/').pop().replace(/_/g, ' '); }

/** البلد الأساسي لكل منطقة زمنية شائعة (للعرض: «بتوقيتك في السعودية») */
const TZ_NAME = {
    'Africa/Cairo': 'مصر', 'Asia/Riyadh': 'السعودية', 'Asia/Dubai': 'الإمارات', 'Asia/Kuwait': 'الكويت', 'Asia/Qatar': 'قطر', 'Asia/Bahrain': 'البحرين',
    'Asia/Muscat': 'عُمان', 'Asia/Amman': 'الأردن', 'Asia/Gaza': 'فلسطين', 'Asia/Hebron': 'فلسطين', 'Asia/Jerusalem': 'فلسطين', 'Asia/Beirut': 'لبنان',
    'Asia/Damascus': 'سوريا', 'Asia/Baghdad': 'العراق', 'Asia/Aden': 'اليمن', 'Africa/Khartoum': 'السودان', 'Africa/Tripoli': 'ليبيا', 'Africa/Tunis': 'تونس',
    'Africa/Algiers': 'الجزائر', 'Africa/Casablanca': 'المغرب', 'Africa/El_Aaiun': 'المغرب', 'Africa/Nouakchott': 'موريتانيا', 'Africa/Mogadishu': 'الصومال',
    'Europe/Istanbul': 'تركيا', 'Europe/London': 'بريطانيا', 'Europe/Dublin': 'أيرلندا', 'Europe/Berlin': 'ألمانيا', 'Europe/Paris': 'فرنسا', 'Europe/Amsterdam': 'هولندا',
    'Europe/Brussels': 'بلجيكا', 'Europe/Rome': 'إيطاليا', 'Europe/Madrid': 'إسبانيا', 'Europe/Stockholm': 'السويد', 'Europe/Oslo': 'النرويج', 'Europe/Copenhagen': 'الدنمارك',
    'Europe/Vienna': 'النمسا', 'Europe/Zurich': 'سويسرا', 'Europe/Athens': 'اليونان', 'Europe/Moscow': 'روسيا', 'Asia/Kuala_Lumpur': 'ماليزيا', 'Asia/Jakarta': 'إندونيسيا',
    'Asia/Karachi': 'باكستان', 'Asia/Kolkata': 'الهند', 'Asia/Calcutta': 'الهند', 'Asia/Dhaka': 'بنجلاديش', 'Asia/Singapore': 'سنغافورة', 'Asia/Tokyo': 'اليابان',
    'Africa/Lagos': 'نيجيريا', 'Africa/Johannesburg': 'جنوب أفريقيا', 'Africa/Nairobi': 'كينيا', 'Africa/Addis_Ababa': 'إثيوبيا', 'Africa/Djibouti': 'جيبوتي',
    'Australia/Sydney': 'أستراليا (سيدني)', 'Australia/Melbourne': 'أستراليا (ملبورن)', 'Australia/Perth': 'أستراليا (بيرث)',
    'America/New_York': 'أمريكا (الساحل الشرقي)', 'America/Chicago': 'أمريكا (الوسط)', 'America/Denver': 'أمريكا (الجبال)', 'America/Los_Angeles': 'أمريكا (الساحل الغربي)',
    'America/Toronto': 'كندا (تورنتو)', 'America/Vancouver': 'كندا (فانكوفر)'
};
/** المنطقة الزمنية لكل بلد من كود رقم الموبايل (البلاد اللي فيها أكتر من توقيت زي أمريكا وكندا وأستراليا مش موجودة هنا) */
export const COUNTRY_TZ = {
    EG: 'Africa/Cairo', SA: 'Asia/Riyadh', AE: 'Asia/Dubai', KW: 'Asia/Kuwait', QA: 'Asia/Qatar', BH: 'Asia/Bahrain', OM: 'Asia/Muscat', JO: 'Asia/Amman',
    PS: 'Asia/Gaza', LB: 'Asia/Beirut', SY: 'Asia/Damascus', IQ: 'Asia/Baghdad', YE: 'Asia/Aden', SD: 'Africa/Khartoum', LY: 'Africa/Tripoli', TN: 'Africa/Tunis',
    DZ: 'Africa/Algiers', MA: 'Africa/Casablanca', MR: 'Africa/Nouakchott', SO: 'Africa/Mogadishu', TR: 'Europe/Istanbul', GB: 'Europe/London', DE: 'Europe/Berlin',
    FR: 'Europe/Paris', NL: 'Europe/Amsterdam', BE: 'Europe/Brussels', IT: 'Europe/Rome', ES: 'Europe/Madrid', SE: 'Europe/Stockholm', MY: 'Asia/Kuala_Lumpur',
    PK: 'Asia/Karachi', IN: 'Asia/Kolkata', NG: 'Africa/Lagos'
};

const AR_DIG = '٠١٢٣٤٥٦٧٨٩';
const ar = (n) => String(n).replace(/\d/g, (d) => AR_DIG[d]);
const pad = (n) => String(n).padStart(2, '0');
const fmtCache = new Map();
function fmtFor(tz) {
    if (fmtCache.has(tz)) return fmtCache.get(tz);
    let f = null;
    try { f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' }); } catch (e) { f = null; }
    fmtCache.set(tz, f);
    return f;
}
const DOW = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** التاريخ والساعة في منطقة زمنية معيّنة للحظة دي */
export function partsIn(ms, tz) {
    const f = fmtFor(tz);
    if (!f) { const d = new Date(ms); return { ymd: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, hhmm: `${pad(d.getHours())}:${pad(d.getMinutes())}`, dow: d.getDay() }; }
    const p = {};
    f.formatToParts(new Date(ms)).forEach((x) => { p[x.type] = x.value; });
    return { ymd: `${p.year}-${p.month}-${p.day}`, hhmm: `${pad(Number(p.hour) % 24)}:${p.minute}`, dow: DOW[p.weekday] != null ? DOW[p.weekday] : new Date(ms).getDay() };
}
/** فرق المنطقة الزمنية عن جرينتش بالدقايق في لحظة معيّنة */
export function offsetMin(ms, tz) {
    const p = partsIn(ms, tz);
    const [y, mo, d] = p.ymd.split('-').map(Number);
    const [h, mi] = p.hhmm.split(':').map(Number);
    return Math.round((Date.UTC(y, mo - 1, d, h, mi) - Math.floor(ms / 60000) * 60000) / 60000);
}
/** لحظة الميعاد (ملّي ثانية) من تاريخ وساعة مكتوبين بتوقيت منطقة معيّنة (افتراضي: مصر) */
export function toInstant(ymd, hhmm, tz = SRC_TZ) {
    const [y, mo, d] = String(ymd || '').slice(0, 10).split('-').map(Number);
    const [h, mi] = String(hhmm || '00:00').split(':').map((x) => parseInt(x, 10) || 0);
    if (!y || !mo || !d) return NaN;
    const naive = Date.UTC(y, mo - 1, d, h, mi);
    let ms = naive - offsetMin(naive, tz) * 60000;
    const o2 = offsetMin(ms, tz);   // تصحيح لو اليوم ده فيه تغيير توقيت صيفي
    ms = naive - o2 * 60000;
    return ms;
}
/** المنطقة الزمنية للجهاز اللي فاتح الصفحة */
export function deviceTz() {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone || SRC_TZ; } catch (e) { return SRC_TZ; }
}
/** اسم البلد بالعربي للمنطقة الزمنية ('' لو مش معروفة) */
export function tzName(tz) {
    if (TZ_NAME[tz]) return TZ_NAME[tz];
    return '';
}
/** هل الساعة في المنطقة دي زي مصر في اللحظة دي؟ */
export function sameClockAsSource(tz, ms = Date.now()) {
    return offsetMin(ms, tz) === offsetMin(ms, SRC_TZ);
}
/** ميعاد بتوقيت مصر ← نفس الميعاد في منطقة تانية: {ymd, hhmm, dow, ms, shifted} */
export function localize(ymd, hhmm, tz = deviceTz()) {
    const ms = toInstant(ymd, hhmm, SRC_TZ);
    if (!Number.isFinite(ms)) return { ymd, hhmm, dow: new Date(`${ymd}T12:00:00`).getDay(), ms, shifted: false };
    const p = partsIn(ms, tz);
    return { ...p, ms, shifted: p.ymd !== String(ymd).slice(0, 10) || p.hhmm !== String(hhmm).slice(0, 5) };
}
/** «٥:٠٠ م» (arabicDigits=false ← «5:00 م») */
export function clock12(hhmm, arabicDigits = true) {
    const [h, m] = String(hhmm || '').split(':').map((x) => parseInt(x, 10));
    if (!Number.isFinite(h)) return '';
    const s = `${(h % 12) || 12}:${pad(Number.isFinite(m) ? m : 0)} ${h >= 12 ? 'م' : 'ص'}`;
    return arabicDigits ? ar(s) : s;
}
const DAYS = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];
/**
 * v54.2: سطر «يعني … بتوقيت البلد» للرسايل اللي بتتبعت للطالب (لو بلده توقيتها غير مصر)
 * @param {string} ymd تاريخ الميعاد بتوقيت مصر
 * @param {string} hhmm ساعة الميعاد بتوقيت مصر
 * @param {string} tz منطقة الطالب
 * @param {{weekly?:boolean, arabicDigits?:boolean}} o weekly ← «كل يوم كذا»
 */
export function studentTimeNote(ymd, hhmm, tz, { weekly = false, arabicDigits = false } = {}) {
    if (!tz || tz === SRC_TZ) return '';
    if (sameClockAsSource(tz, toInstant(ymd, hhmm))) return '';
    const L = localize(ymd, hhmm, tz);
    if (!Number.isFinite(L.ms) || !L.shifted) return '';
    const dayChanged = L.ymd !== String(ymd).slice(0, 10);
    const name = tzName(tz) || tz.split('/').pop().replace(/_/g, ' ');
    return `${weekly && dayChanged ? `كل ${DAYS[L.dow]} ` : (dayChanged ? `${DAYS[L.dow]} ` : '')}${clock12(L.hhmm, arabicDigits)} بتوقيت ${name}`;
}
