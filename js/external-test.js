/**
 * external-test.js — الاختبار الخارجي: لينك اختبار من برّه البرنامج (Google Forms وغيره) + ملاحظة للطالب
 *  - بيتخزّن كاختبار مكتوب عادي (kind: text) وأول سطر فيه اللينك، فمفيش أي تغيير في السيرفر أو قاعدة البيانات،
 *    والنسخ القديمة من صفحة الطالب بتعرضه كنص عادي
 *  - منطق بس من غير واجهة: بيستخدمه المدرس (student-tests-ui.js) وصفحة الطالب (student-portal.js)
 */
import { normalizeLink } from './meet-link.js?v=130';

const MARK = '🔗 لينك الاختبار:';
const MAX_URL = 1500;

/** بينضّف اللينك اللي المدرس لزقه (حتى لو جنبه كلام) ← { url } أو { error } */
export function cleanTestLink(raw) {
    const url = normalizeLink(raw);
    let u = null;
    try { u = new URL(url); } catch (e) { u = null; }
    if (!u || !/^https?:$/.test(u.protocol) || u.username || u.password || !/\.(?:[a-z]{2,}|xn--[a-z0-9-]+)$/i.test(u.hostname)) {
        return { error: 'اللينك مش مظبوط. انسخه من صفحة الاختبار والزقه هنا (مثال: https://forms.gle/…).' };
    }
    if (url.length > MAX_URL) return { error: 'اللينك طويل جدًا. استخدم اللينك المختصر من صفحة الاختبار.' };
    // لينك تعديل الفورم: الطالب مش هيقدر يفتحه (أو هيعدّل الأسئلة)
    if (u.hostname === 'docs.google.com' && /^\/forms\/.*\/edit\/?$/.test(u.pathname)) {
        return { error: 'ده لينك تعديل الفورم، والطالب مش هيعرف يحل منه. من الفورم دوس «إرسال» وانسخ اللينك اللي هيظهر.' };
    }
    return { url };
}

/** نص الاختبار اللي بيتخزّن. من غير لينك = اختبار مكتوب عادي */
export function packTest({ url = '', note = '' } = {}) {
    const n = String(note || '').trim();
    return url ? `${MARK} ${url}${n ? `\n\n${n}` : ''}` : n;
}

/** لو الاختبار خارجي ← { url, host, note }، غير كده null */
export function parseExternalTest(test) {
    const text = test && test.kind === 'text' ? String((test.payload && test.payload.text) || '') : '';
    if (!text.startsWith(MARK)) return null;
    const [first, ...rest] = text.slice(MARK.length).split('\n');
    const { url } = cleanTestLink(first);
    return url ? { url, host: new URL(url).hostname.replace(/^www\./, ''), note: rest.join('\n').trim() } : null;
}
