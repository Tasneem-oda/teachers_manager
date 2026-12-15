/**
 * teacher-tz.js — v54.3: توقيت المدرس اللي برة مصر
 * ------------------------------------------------------------------
 * - بنعرف توقيت المدرس من جهازه تلقائي (أو من اختياره في الإعدادات)، ونحفظه على الجهاز (tm_tz)
 *   عشان «النهارده» و«دلوقتي» والتقارير في البرنامج يمشوا على بلده.
 * - وبنبعته للسيرفر (profiles.tz) مرة واحدة لما يتغير، عشان تذكيرات الحصص وتنبيه الصبح والمسا وصفحة الطالب
 *   يمشوا على توقيته هو، مش توقيت مصر.
 */
import { isValidTz, tzName } from './tz.js?v=101';

const K_TZ = 'tm_tz';            // التوقيت اللي البرنامج شغال بيه
const K_MANUAL = 'tm_tz_manual'; // لو المدرس اختار توقيت بإيده
const K_SYNCED = 'tm_tz_synced'; // آخر توقيت السيرفر أكّد إنه اتحفظ
const DEFAULT_TZ = 'Africa/Cairo';

const LS = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { if (v == null || v === '') localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* تجاهل */ } }
};

/** المنطقة الزمنية بتاعة الجهاز */
export function deviceTimeZone() {
    try { const t = Intl.DateTimeFormat().resolvedOptions().timeZone; return isValidTz(t) ? t : DEFAULT_TZ; } catch (e) { return DEFAULT_TZ; }
}
/** التوقيت المطلوب: اختيار المدرس لو موجود، وإلا توقيت الجهاز */
export function desiredTz() {
    const m = LS.get(K_MANUAL);
    return isValidTz(m) ? m : deviceTimeZone();
}
export function currentTz() { const t = LS.get(K_TZ); return isValidTz(t) ? t : DEFAULT_TZ; }
export function isManual() { return isValidTz(LS.get(K_MANUAL)); }

/** اسم للعرض: «السعودية (Asia/Riyadh)» */
export function tzLabel(tz) {
    const n = tzName(tz);
    return n ? `${n}` : tz.replace(/_/g, ' ');
}
/** فرق التوقيت عن جرينتش دلوقتي «+3» */
export function gmtLabel(tz) {
    try {
        const p = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'shortOffset' }).formatToParts(new Date());
        const v = (p.find((x) => x.type === 'timeZoneName') || {}).value || '';
        return v || '';
    } catch (e) { return ''; }
}

async function postTz(body) {
    // api.js بيتعامل مع التوكن والتجديد
    const { api } = await import('./api.js?v=101');
    return api.teacherTz(body);
}

let running = null;
/**
 * بتتنده مع كل فتحة للبرنامج (من الشريط الجانبي). من غير نت أو لو مفيش تغيير مابتعملش أي طلب.
 * @returns {Promise<{tz:string, changed:boolean}>}
 */
export function syncTeacherTz({ force = false } = {}) {
    if (running) return running;
    running = (async () => {
        const want = desiredTz();
        const before = currentTz();
        LS.set(K_TZ, want);
        const changed = want !== before;
        if (!force && LS.get(K_SYNCED) === want) return { tz: want, changed };
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return { tz: want, changed };
        try {
            const r = await postTz({ action: 'set', tz: want });
            const saved = r && (r.data ? r.data.tz : r.tz);
            if (r && r.success !== false && saved) LS.set(K_SYNCED, saved);
        } catch (e) { /* هنحاول تاني الفتحة الجاية */ }
        if (changed) { try { window.dispatchEvent(new CustomEvent('tm:tz', { detail: { tz: want, before } })); } catch (e) { /* تجاهل */ } }
        return { tz: want, changed };
    })().finally(() => { running = null; });
    return running;
}

/** اختيار يدوي (null = رجوع للتلقائي من الجهاز) */
export async function setManualTz(tz) {
    LS.set(K_MANUAL, isValidTz(tz) ? tz : '');
    LS.set(K_SYNCED, '');
    return syncTeacherTz({ force: true });
}

// البلاد اللي بتظهر في الاختيار (الأكتر استخدامًا عندنا الأول)
const CHOICES = [
    'Africa/Cairo', 'Asia/Riyadh', 'Asia/Dubai', 'Asia/Kuwait', 'Asia/Qatar', 'Asia/Bahrain', 'Asia/Muscat', 'Asia/Amman', 'Asia/Gaza', 'Asia/Beirut',
    'Asia/Damascus', 'Asia/Baghdad', 'Asia/Aden', 'Africa/Khartoum', 'Africa/Tripoli', 'Africa/Tunis', 'Africa/Algiers', 'Africa/Casablanca',
    'Africa/Nouakchott', 'Africa/Mogadishu', 'Europe/Istanbul', 'Europe/London', 'Europe/Berlin', 'Europe/Paris', 'Europe/Amsterdam', 'Europe/Brussels',
    'Europe/Rome', 'Europe/Madrid', 'Europe/Stockholm', 'Asia/Kuala_Lumpur', 'Asia/Jakarta', 'Asia/Karachi', 'Asia/Kolkata', 'Africa/Lagos',
    'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'America/Toronto', 'America/Vancouver',
    'Australia/Sydney', 'Australia/Melbourne', 'Australia/Perth'
];

const escH = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** كارت «توقيتك» في صفحة الإعدادات */
export function mountTzSettings(box) {
    if (!box) return;
    const render = () => {
        const cur = currentTz();
        const manual = isManual();
        const dev = deviceTimeZone();
        const list = CHOICES.includes(cur) || !isValidTz(cur) ? CHOICES : [cur, ...CHOICES];
        const devIn = list.includes(dev) ? list : [dev, ...list];
        box.innerHTML = `
            <p class="info-text" style="margin:0 0 .6rem">مواعيد الحصص والتذكيرات وتنبيه الصبح بتمشي على التوقيت ده. لو إنت برة مصر البرنامج بياخد توقيت بلدك من الجهاز لوحده.</p>
            <div class="tz-now" style="display:flex;flex-wrap:wrap;align-items:center;gap:.5rem;margin-bottom:.6rem">
                <b>توقيتك: ${escH(tzLabel(cur))}</b>
                <span class="info-text" dir="ltr" style="margin:0">${escH(gmtLabel(cur))}</span>
                <span class="badge" style="font-size:.75rem;padding:.1rem .5rem;border-radius:999px;background:var(--bg-soft,#F1F5F4)">${manual ? 'اختيار يدوي' : 'تلقائي من الجهاز'}</span>
            </div>
            <label for="tz-select" class="info-text" style="display:block;margin:0 0 .3rem">غيّر التوقيت</label>
            <div style="display:flex;gap:.5rem;flex-wrap:wrap">
                <select id="tz-select" class="form-control" style="flex:1;min-width:200px">
                    <option value="">تلقائي من الجهاز (${escH(tzLabel(dev))})</option>
                    ${devIn.map((t) => `<option value="${escH(t)}" ${manual && t === cur ? 'selected' : ''}>${escH(tzLabel(t))} — ${escH(gmtLabel(t))}</option>`).join('')}
                </select>
                <button type="button" class="btn btn-sm" id="tz-save">حفظ</button>
            </div>
            <p class="info-text" id="tz-msg" role="status" style="margin:.5rem 0 0"></p>`;
        box.querySelector('#tz-save').addEventListener('click', async (e) => {
            const b = e.currentTarget;
            const v = box.querySelector('#tz-select').value;
            const msg = box.querySelector('#tz-msg');
            b.disabled = true; b.textContent = 'لحظة...';
            try {
                const before = currentTz();
                await setManualTz(v || null);
                const now = currentTz();
                msg.textContent = LS.get(K_SYNCED) === now ? 'اتحفظ ✓ التذكيرات هتمشي على التوقيت ده.' : 'اتحفظ على الجهاز، وهيتبعت للسيرفر أول ما النت يرجع.';
                if (now !== before) setTimeout(() => location.reload(), 900); else render();
            } finally { if (b.isConnected) { b.disabled = false; b.textContent = 'حفظ'; } }
        });
    };
    render();
}
