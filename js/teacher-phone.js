/**
 * v115: رقم واتساب المدرس نفسه (اختياري): مكان واحد بيقرا/يحفظ الرقم في حسابه.
 * بيستخدمه: خطوة «ضيف أول طالب» (students.html) وكارت الإنجاز بعد أول حصة (js/onboarding.js).
 */
import { api } from './api.js?v=123';

const ASKED_KEY = 'tm_ob_phone_asked';

export function teacherProfile() {
    try { return JSON.parse(localStorage.getItem('user_profile') || 'null') || {}; } catch (e) { return {}; }
}

/** الرقم مش موجود في الحساب، ومحدش سأله قبل كده */
export function teacherPhoneMissing() {
    let asked = false;
    try { asked = localStorage.getItem(ASKED_KEY) === '1'; } catch (e) { asked = false; }
    return !String(teacherProfile().phone || '').trim() && !asked;
}

/** بيتسأل مرة واحدة بس، حتى لو سابه فاضي */
export function markTeacherPhoneAsked() {
    try { localStorage.setItem(ASKED_KEY, '1'); } catch (e) { /* تجاهل */ }
}

/** يحفظ الرقم (بعد التحقق منه بـ phone.js) في الحساب ويحدّث النسخة المحلية */
export async function saveTeacherPhone(phone) {
    const prof = teacherProfile();
    let subject = prof.subject || '';
    try { subject = subject || localStorage.getItem('tm_teacher_subject') || ''; } catch (e) { /* تجاهل */ }
    await api.updateProfile({ name: prof.name || '', phone, teaching_type: prof.teaching_type || 'private', subject });
    try {
        localStorage.setItem('user_profile', JSON.stringify({ ...prof, phone }));
        sessionStorage.removeItem('tm_profile_cache_v1');
    } catch (e) { /* تجاهل */ }
    markTeacherPhoneAsked();
}
