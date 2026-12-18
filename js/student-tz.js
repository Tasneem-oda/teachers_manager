/**
 * student-tz.js — v54.2: توقيت بلد الطالب من رقم موبايله (لرسايل الواتساب اللي فيها مواعيد)
 * لو البلد فيها أكتر من توقيت (أمريكا/كندا/أستراليا) أو الرقم مش واضح ← '' (الرسالة بتفضل بتوقيت المدرس)
 */
import { toWhatsApp, countryOfIntl } from './phone.js?v=115';
import { COUNTRY_TZ, studentTimeNote, sourceName } from './tz.js?v=115';
/** v54.3: اسم بلد المدرس («مصر» أو بلده لو برة مصر) */
export const teacherPlace = () => sourceName();

export function tzOfPhone(phone) {
    try {
        const intl = toWhatsApp(phone || '');
        const c = intl && countryOfIntl(intl);
        return (c && COUNTRY_TZ[c.code]) || '';
    } catch (e) { return ''; }
}
/** « (يعني 6:00 م بتوقيت السعودية)» أو '' */
export function timeNoteFor(phone, ymd, hhmm, o = {}) {
    const tz = tzOfPhone(phone);
    const t = tz ? studentTimeNote(ymd, hhmm, tz, o) : '';
    return t ? ` (يعني ${t})` : '';
}
