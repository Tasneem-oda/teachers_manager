/**
 * prefs.js — v47: تفضيلات المدرس اللي بتتحفظ على الخادم (workflow «teacher-prefs» المستقل)
 *  - work_hours: [{ d: 0..6, f: 'HH:MM', t: 'HH:MM' }]  مواعيد الشغل
 *  - slot_minutes: مدة الحصة المقترحة
 *  - subjects: ['quran', 'arabic', ...]  المواد اللي بيدرّسها (الأساسية + الإضافية)
 *  - test_reminders: { on, days: [1..28], time: 'HH:MM' }  تذكير اختبار الشهر
 * بيتحفظ نسخة على الجهاز عشان الواجهة تقرأها على طول (المواد بتحدد إيه اللي يظهر)
 */

const LS_KEY = 'tm_prefs_v1';
let mem = null;
let inflight = null;

export function cachedPrefs() {
    if (mem) return mem;
    try { mem = JSON.parse(localStorage.getItem(LS_KEY) || 'null') || {}; } catch (e) { mem = {}; }
    return mem;
}
function store(p) {
    mem = p && typeof p === 'object' ? p : {};
    try { localStorage.setItem(LS_KEY, JSON.stringify(mem)); } catch (e) { /* تجاهل */ }
    try { window.dispatchEvent(new CustomEvent('tm:prefs', { detail: mem })); } catch (e) { /* تجاهل */ }
    return mem;
}

async function call(body) {
    const { api } = await import('./api.js?v=124');
    return api.teacherPrefs(body);
}

/** آخر نسخة من الخادم (وبترجّع النسخة المحفوظة لو النت مش متاح) */
export async function getPrefs({ fresh = false } = {}) {
    if (!fresh && inflight) return inflight;
    inflight = (async () => {
        try {
            const r = await call({ action: 'get' });
            return store((r && r.prefs) || {});
        } catch (e) {
            return cachedPrefs();
        } finally { setTimeout(() => { inflight = null; }, 30000); }
    })();
    return inflight;
}

/** حفظ جزء من التفضيلات (الباقي بيفضل زي ما هو) */
export async function savePrefs(patch) {
    const r = await call({ action: 'save', ...patch });
    inflight = null;
    return store((r && r.prefs) || { ...cachedPrefs(), ...patch });
}
