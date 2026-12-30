/**
 * pay-manual.js — v109: الدفع من جوه البرنامج (فودافون كاش / إنستاباي)
 *
 * الخطوات: (1) المدرس يشوف المبلغ ورقم التحويل وينسخهم ← (2) يحوّل من تطبيقه ← (3) يكتب الرقم/الاسم اللي حوّل منه (والصورة اختيارية من v111)
 * والطلب بيوصل لوحة المتابعة، وصاحبة البرنامج بتأكّد بضغطة واحدة فالاشتراك يتفعّل (billing_activate).
 *
 * الحماية من الغش (في قاعدة البيانات، مش هنا بس): السعر بيتحسب في السيرفر، نفس الصورة أو نفس رقم العملية
 * مايتقبلوش مرتين، طلب واحد بيتراجع في نفس الوقت، 5 طلبات في اليوم بالكتير، والصور في مكان خاص مايشوفهوش غير صاحبها والإدارة.
 */
import { CONFIG } from './config.js?v=131';
import { api, uploadResilient } from './api.js?v=131';
import { icon } from './icons.js?v=131';
import { toLatinDigits } from './utils.js?v=131';
import { priceFor, planById, money, waUrl, currentUserInfo, offerTitle, setPriceLock } from './pricing.js?v=131';
import { dateLabel, dayWord, subPhase } from './sub-hero.js?v=131';

const PAY = CONFIG.PRICING.PAY || {};
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DRAFT_KEY = 'tm_pay_draft_v1';
const SUB_CACHE_KEY = 'tm_sub_cache_v1';   // نفس مفتاح js/sidebar.js

// ------------------------------------------------------------------ طرق الدفع المتاحة
export const METHODS = {
    vodafone_cash: { id: 'vodafone_cash', name: 'فودافون كاش', short: 'فودافون كاش', color: '#E60000',
        steps: ['افتح تطبيق «أنا فودافون» أو اطلب <b dir="ltr">*9#</b>', 'اختار «تحويل فلوس» وحط الرقم والمبلغ اللي فوق', 'ارجع هنا واكتب الرقم اللي حوّلت منه، وخلاص'],
        senderLabel: 'رقم المحفظة اللي حوّلت منها', senderPh: '01xxxxxxxxx', senderMode: 'tel' },
    instapay: { id: 'instapay', name: 'إنستاباي', short: 'إنستاباي', color: '#4B2A82',
        steps: ['اضغط «افتح إنستاباي» أو انسخ العنوان أو الرقم', 'حوّل المبلغ اللي فوق بالظبط', 'ارجع هنا واكتب رقم العملية واسم صاحب الحساب، وخلاص'],
        // رسالة البنك بتوصل باسم صاحب حساب إنستاباي (بالعربي) ورقم مرجعي، فده اللي بنطابق بيه
        senderLabel: 'اسم صاحب حساب إنستاباي بالعربي (زي البطاقة)', senderPh: 'مثلًا: أحمد محمد علي', senderMode: 'text',
        refNote: 'أسرع طريقة نلاقي بيها تحويلك', refPh: 'من تفاصيل التحويل في إنستاباي' }
};
export function availableMethods() {
    const out = [];
    if (PAY.VODAFONE_CASH) out.push(METHODS.vodafone_cash);
    if (PAY.INSTAPAY_ADDRESS || PAY.INSTAPAY_PHONE) out.push(METHODS.instapay);
    return out;
}
export const payInAppReady = () => availableMethods().length > 0;

// ------------------------------------------------------------------ أدوات صغيرة
async function copyText(text) {
    try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; } } catch (e) { /* نجرب الطريقة القديمة */ }
    try {
        const ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px';
        document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
        const ok = document.execCommand('copy'); ta.remove(); return ok;
    } catch (e) { return false; }
}
function flashCopied(btn, ok) {
    const old = btn.dataset.label || btn.innerHTML;
    btn.dataset.label = old;
    btn.classList.toggle('ok', ok);
    btn.innerHTML = ok ? `${icon('check', { size: 15 })} اتنسخ` : 'انسخه بإيدك';
    clearTimeout(btn._t); btn._t = setTimeout(() => { btn.innerHTML = old; btn.classList.remove('ok'); }, 1800);
}
function readDraft() { try { const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); return d && Date.now() - d.at < 3 * 864e5 ? d : null; } catch (e) { return null; } }
function writeDraft(d) { try { if (d) localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...d, at: Date.now() })); else localStorage.removeItem(DRAFT_KEY); } catch (e) { /* تجاهل */ } }
function relTime(t) {
    const m = Math.max(0, Math.round((Date.now() - new Date(t).getTime()) / 60000));
    if (m < 1) return 'دلوقتي'; if (m < 60) return `من ${m} دقيقة`;
    const h = Math.round(m / 60); if (h < 24) return h === 1 ? 'من ساعة' : h === 2 ? 'من ساعتين' : `من ${h} ساعات`;
    const d = Math.round(h / 24); return d === 1 ? 'من يوم' : d === 2 ? 'من يومين' : `من ${d} أيام`;
}
const errMsg = (e, fallback) => (e && e.error && e.error.message) || (e && e.message && !/^[A-Z_]+$/.test(e.message) ? e.message : '') || fallback;

async function sha256Hex(blob) {
    try {
        if (!(window.crypto && crypto.subtle)) return '';
        const buf = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
        return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    } catch (e) { return ''; }
}
/** الصورة بتتصغّر لـ 1600px JPEG (أسرع في الرفع على نت ضعيف). لو المتصفح مش عارف يفتحها (HEIC مثلًا) بنرفعها زي ما هي */
async function prepareImage(file) {
    const LIMIT = 6 * 1024 * 1024;
    const okTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
    try {
        let bmp = null;
        if (window.createImageBitmap) { try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { bmp = await createImageBitmap(file).catch(() => null); } }
        if (!bmp) {
            bmp = await new Promise((resolve, reject) => { const img = new Image(); const u = URL.createObjectURL(file); img.onload = () => { URL.revokeObjectURL(u); resolve(img); }; img.onerror = () => { URL.revokeObjectURL(u); reject(new Error('decode')); }; img.src = u; });
        }
        const w0 = bmp.width || bmp.naturalWidth; const h0 = bmp.height || bmp.naturalHeight;
        const k = Math.min(1, 1600 / Math.max(w0, h0));
        const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w0 * k)); c.height = Math.max(1, Math.round(h0 * k));
        const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(bmp, 0, 0, c.width, c.height);
        if (bmp.close) bmp.close();
        const out = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.82));
        if (out && out.size > 0) return { blob: out, ext: 'jpg' };
    } catch (e) { /* نكمّل بالأصلية */ }
    const type = String(file.type || '').toLowerCase();
    if (!okTypes.includes(type)) throw new Error('الصورة دي مش مدعومة. خد سكرين شوت من شاشة التحويل وارفعها.');
    if (file.size > LIMIT) throw new Error('الصورة كبيرة أوي. خد سكرين شوت بدلها.');
    return { blob: file, ext: type.split('/')[1].replace('jpeg', 'jpg') };
}

// ------------------------------------------------------------------ حالة الطلبات (صفحة الاشتراك)
let state = { requests: null };
export async function loadMyRequests() {
    const r = await api.paymentRequest('mine');
    state.requests = (r && r.requests) || [];
    if (r && 'pro_lock_until' in r) setPriceLock(r.pro_lock_until);   // ADR-004
    // اتفعّل من شوية: نحدّث حالة الاشتراك المحفوظة عشان البرنامج يتفتح على طول
    const ok = state.requests.find((x) => x.status === 'approved' && x.reviewed_at && Date.now() - new Date(x.reviewed_at).getTime() < 3 * 864e5);
    if (ok) { try { sessionStorage.removeItem(SUB_CACHE_KEY); } catch (e) { /* تجاهل */ } }
    if (state.requests.some((x) => x.status === 'pending' || x.status === 'approved')) writeDraft(null);
    return state.requests;
}
/** آخر طلب اتفعّل في آخر 3 أيام (أو null) */
export function recentApproval() {
    const r = (state.requests || []).find((x) => x.status === 'approved');
    return r && Date.now() - new Date(r.reviewed_at || r.created_at).getTime() < 3 * 864e5 ? r : null;
}
/** المدة بالكلام: اللي جدّد بدري بنوضّح له إن الأيام = باقي مدته الحالية + المدة الجديدة (مش أيام زيادة) */
export function approvedPeriodText(req, sub) {
    const end = sub && sub.status === 'active' ? new Date(sub.paid_until || NaN) : null;
    if (!end || Number.isNaN(end.getTime()) || end.getTime() <= Date.now()) return '';
    const start = new Date(end); const day = start.getDate();
    start.setMonth(start.getMonth() - (req.period === 'annual' ? 12 : 1));
    if (start.getDate() !== day) start.setDate(0);   // 31 مارس − شهر = آخر فبراير
    const left = Math.ceil((start.getTime() - Date.now()) / 864e5);
    const extra = left > 0 ? ` المدة دي = ${left > 2 ? `${left} ` : ''}${dayWord(left)} ${left === 1 ? 'باقي' : 'باقيين'} من اشتراكك الحالي + ${req.period === 'annual' ? 'سنة جديدة' : 'شهر جديد'} بيبدأ ${dateLabel(start)}.` : '';
    return `شغال لحد ${dateLabel(end)}.${extra}`;
}
/**
 * اشتراك شغال بيغطي الباقة المطلوبة وفاضل فيه أكتر من أسبوع ← آخر يوم فيه (وإلا null).
 * التجديد في آخر أسبوع والترقية من البداية للاحترافية مش داخلين: دول دفع جديد متوقع.
 */
function paidThrough(sub, planId) {
    const ph = subPhase(sub, null);
    if (!['active', 'reserved'].includes(ph.key)) return null;
    if (ph.plan && ph.plan.id === 'starter' && planId === 'pro') return null;
    return (ph.key === 'reserved' ? ph.paidEnd : ph.end) || null;
}
/** حالة الاشتراك من السيرفر دلوقتي (مش المحفوظة): ممكن يكون اتفعّل من دقيقة. لو ماردّش بنكمّل عادي */
async function freshSub() {
    try { return await Promise.race([api.checkSubscription(), new Promise((r) => setTimeout(() => r(null), 6000))]); } catch (e) { return null; }
}
const pending = () => (state.requests || []).find((x) => x.status === 'pending') || null;

/** كارت حالة آخر طلب (بيتراجع / اتفعّل / محتاج يتبعت تاني) + «كمّل طلبك» لو حوّل ومابعتش الطلب */
export function renderPayStatus(el, { onChange, sub } = {}) {
    if (!el) return;
    const list = state.requests || [];
    const last = list[0];
    const p = pending();
    const saved = readDraft();
    // اتفعّل بعد ما بدأ الدفع (دفع على واتساب مثلًا): «كمّل التأكيد» مالهاش لازمة وبتبعت طلب مكرر
    const covered = saved ? paidThrough(sub, saved.plan) : null;
    const draft = covered && covered !== saved.until ? null : saved;
    const lastCovered = last ? paidThrough(sub, last.plan) : null;
    let html = '';
    if (p) {
        const plan = planById(p.plan);
        html = `<div class="pay-st pay-st-wait" role="status">
            <div class="pay-st-ic">${icon('clock', { size: 20 })}</div>
            <div class="pay-st-b"><b>طلبك وصلنا وبيتراجع</b>
                <span>${esc(plan ? plan.name : p.plan)} · ${p.period === 'annual' ? 'سنوي' : 'شهري'} · ${money(p.price)} بـ${esc(METHODS[p.method] ? METHODS[p.method].short : '')} · ${relTime(p.created_at)}</span>
                <span>بنراجع التحويل بنفسنا وبنفعّل لك في أسرع وقت، وبيوصلك إشعار أول ما يتفعّل. مش محتاج تعمل حاجة تانية.</span>
                <div class="pay-st-row"><button type="button" class="pay-link" data-pay-cancel="${esc(p.id)}">إلغاء الطلب</button>
                <a class="pay-link" href="${waUrl(`أهلًا، بعت طلب دفع من البرنامج (${money(p.price)}) ومستني التفعيل`)}" target="_blank" rel="noopener">اسأل على واتساب</a></div></div></div>`;
    } else if (last && last.status === 'rejected' && Date.now() - new Date(last.reviewed_at || last.created_at).getTime() < 7 * 864e5) {
        html = `<div class="pay-st pay-st-bad" role="status">
            <div class="pay-st-ic">${icon('warning', { size: 20 })}</div>
            <div class="pay-st-b"><b>محتاجين نراجع تحويلك تاني</b>
                <span>${esc(last.reject_reason || 'مالقيناش التحويل ده عندنا.')}</span>
                ${lastCovered ? `<span><b>اشتراكك الحالي شغال عادي لحد ${esc(dateLabel(lastCovered))}.</b> ابعت تاني بس لو حوّلت مبلغ جديد.</span>` : ''}
                <div class="pay-st-row"><button type="button" class="btn btn-primary pay-st-btn" data-pay-retry="${esc(last.plan)}|${esc(last.period)}">ابعت تاني</button>
                <a class="pay-link" href="${waUrl('أهلًا، طلب الدفع بتاعي اترفض ومحتاج مساعدة')}" target="_blank" rel="noopener">كلّمنا على واتساب</a></div></div></div>`;
    } else if (last && last === recentApproval()) {
        html = `<div class="pay-st pay-st-ok" role="status"><div class="pay-st-ic">${icon('checkCircle', { size: 20 })}</div>
            <div class="pay-st-b"><b>وصلنا تحويلك واشتراكك اتفعّل ✓</b><span>${esc(approvedPeriodText(last, sub) || 'شكرًا لثقتك 🌷')}</span></div></div>`;
    } else if (draft) {
        const plan = planById(draft.plan);
        html = `<div class="pay-st pay-st-wait" role="status"><div class="pay-st-ic">${icon('upload', { size: 20 })}</div>
            <div class="pay-st-b"><b>حوّلت خلاص؟ فاضل خطوة واحدة</b>
                <span>أكّد التحويل (${esc(plan ? plan.name : '')} · ${money(priceFor(draft.plan, draft.period).price)}) عشان نفعّل لك.</span>
                <div class="pay-st-row"><button type="button" class="btn btn-primary pay-st-btn" data-pay-resume>كمّل التأكيد</button>
                <button type="button" class="pay-link" data-pay-forget>مش دلوقتي</button></div></div></div>`;
    }
    el.innerHTML = html;
    el.hidden = !html;
    const c = el.querySelector('[data-pay-cancel]');
    if (c) c.addEventListener('click', async () => {
        if (c.disabled) return;
        c.disabled = true; c.textContent = 'جاري الإلغاء…';
        try { await api.paymentRequest('cancel', { id: c.dataset.payCancel }); await loadMyRequests(); }
        catch (e) { c.disabled = false; c.textContent = 'إلغاء الطلب'; alertIn(el, errMsg(e, 'ماقدرناش نلغي الطلب دلوقتي. جرّب تاني.')); return; }
        renderPayStatus(el, { onChange, sub }); if (onChange) onChange();
    });
    const rt = el.querySelector('[data-pay-retry]');
    if (rt) rt.addEventListener('click', () => { const [planId, period] = rt.dataset.payRetry.split('|'); openPaySheet({ planId, period, step: 2, method: last.method, sender: last.sender, reference: last.reference, hint: last.reject_reason, sub, onDone: () => { renderPayStatus(el, { onChange, sub }); if (onChange) onChange(); } }); });
    const rs = el.querySelector('[data-pay-resume]');
    if (rs) rs.addEventListener('click', () => openPaySheet({ planId: draft.plan, period: draft.period, method: draft.method, step: 2, sub, onDone: () => { renderPayStatus(el, { onChange, sub }); if (onChange) onChange(); } }));
    const fg = el.querySelector('[data-pay-forget]');
    if (fg) fg.addEventListener('click', () => { writeDraft(null); renderPayStatus(el, { onChange, sub }); });
}
function alertIn(el, msg) {
    let n = el.querySelector('.pay-err'); if (!n) { n = document.createElement('p'); n.className = 'pay-err'; n.setAttribute('role', 'alert'); el.appendChild(n); }
    n.textContent = msg;
}
export const hasPending = () => !!pending();

// ------------------------------------------------------------------ نافذة الدفع
let sheet = null;
/**
 * @param {{planId:string, period?:string, method?:string, step?:1|2, sub?:object|null, onDone?:Function}} o
 */
export function openPaySheet(o) {
    const methods = availableMethods();
    if (!methods.length) { window.open(waUrl(`أهلًا، عايز أشترك في باقة ${(planById(o.planId) || {}).name || ''}`), '_blank', 'noopener'); return; }
    if (sheet) sheet.close(true);
    const s = {
        planId: o.planId, period: o.period === 'annual' ? 'annual' : 'monthly',
        method: methods.some((m) => m.id === o.method) ? o.method : methods[0].id,
        step: o.step === 2 ? 2 : 1, file: null, preview: '', sender: String(o.sender || ''), reference: String(o.reference || ''), hint: String(o.hint || ''), busy: false, err: '', done: null, progress: 0,
        sub: o.sub || null, paidEnd: null, askPaid: false, okPaidEnd: null   // «أنت مشترك فعلًا»: آخر يوم، الشاشة مفتوحة؟، والتاريخ اللي أكّد إنه بيدفع زيادة عليه
    };
    s.paidEnd = paidThrough(o.sub, s.planId);
    const pr0 = priceFor(s.planId, s.period);
    if (!pr0.available) s.period = 'monthly';
    try { const prof = JSON.parse(localStorage.getItem('user_profile') || 'null'); if (prof && prof.phone) s.defaultPhone = toLatinDigits(String(prof.phone)).replace(/[^\d+]/g, ''); } catch (e) { /* تجاهل */ }

    const wrap = document.createElement('div');
    wrap.className = 'modal active pay-modal';
    wrap.innerHTML = '<div class="modal-content pay-box" role="dialog" aria-modal="true" aria-labelledby="pay-title" tabindex="-1"></div>';
    document.body.appendChild(wrap);
    const box = wrap.firstElementChild;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const opener = document.activeElement;

    // زرار الرجوع في الموبايل بيقفل النافذة بدل ما يسيب الصفحة
    let pushed = false;
    try { history.pushState({ tmPaySheet: 1 }, ''); pushed = true; } catch (e) { /* تجاهل */ }
    const onPop = () => { pushed = false; close(true); };
    window.addEventListener('popstate', onPop);

    function close(silent) {
        if (!sheet) return;
        if (!silent && s.busy) return;   // مانقفلش وسط الرفع
        window.removeEventListener('popstate', onPop);
        document.removeEventListener('keydown', onKey);
        if (s.preview) URL.revokeObjectURL(s.preview);
        wrap.remove(); document.body.style.overflow = prevOverflow; sheet = null;
        if (pushed) { pushed = false; try { history.back(); } catch (e) { /* تجاهل */ } }
        try { if (opener && opener.focus) opener.focus(); } catch (e) { /* تجاهل */ }
        // اتفعّل على طول: نحمّل الصفحة من جديد عشان حالة الاشتراك (والقفل لو كان خلصان) تتحدّث في كل حتة
        if (s.done && s.done.status === 'approved') { setTimeout(() => location.replace(location.pathname), 200); return; }
        if (s.done && o.onDone) o.onDone(s.done);
    }
    const onKey = (e) => {
        if (e.key === 'Escape') { e.preventDefault(); close(); return; }
        if (e.key === 'Tab') {   // التركيز يفضل جوه النافذة
            const f = Array.from(box.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), [tabindex="0"]')).filter((x) => x.offsetParent !== null);
            if (!f.length) return;
            const first = f[0], last = f[f.length - 1];
            if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        }
    };
    document.addEventListener('keydown', onKey);
    wrap.addEventListener('mousedown', (e) => { if (e.target === wrap) close(); });
    sheet = { close };

    const head = (title) => `<div class="pay-head">
        ${s.step === 2 && !s.done ? `<button type="button" class="pay-x" data-back aria-label="رجوع">${icon('chevronRight', { size: 20 })}</button>` : '<span></span>'}
        <h2 id="pay-title">${title}</h2>
        <button type="button" class="pay-x" data-close aria-label="قفل">${icon('x', { size: 20 })}</button></div>`;
    const stepper = () => `<ol class="pay-steps" aria-label="الخطوات"><li class="${s.step >= 1 ? 'on' : ''}"><span>1</span>حوّل المبلغ</li><li class="${s.step >= 2 ? 'on' : ''}"><span>2</span>أكّد التحويل</li><li><span>3</span>نفعّل لك</li></ol>`;

    function render() {
        const plan = planById(s.planId); const pr = priceFor(s.planId, s.period); const m = METHODS[s.method];
        if (s.done && s.done.status === 'approved') {   // الفلوس كانت وصلت فعلًا ← اتفعّل على طول
            box.innerHTML = `${head('اشتراكك اتفعّل')}
                <div class="pay-done"><div class="pay-done-ic">${icon('checkCircle', { size: 44 })}</div>
                    <h3>اشتراكك اتفعّل على طول 🎉</h3>
                    <p>لقينا تحويلك وفعّلنا لك <b>${esc(plan ? plan.name : '')}</b>. شكرًا لثقتك 🌷</p>
                    <button type="button" class="btn btn-primary pay-main" data-close>يلا نكمّل</button></div>`;
        } else if (s.done) {
            box.innerHTML = `${head('استلمنا طلبك')}
                <div class="pay-done"><div class="pay-done-ic">${icon('checkCircle', { size: 44 })}</div>
                    <h3>تمام! طلبك وصلنا ✓</h3>
                    <p>بنراجع التحويل بنفسنا ونفعّل اشتراكك في <b>${esc(plan ? plan.name : '')}</b> في أسرع وقت، وبيوصلك إشعار أول ما يتفعّل.</p>
                    <p class="pay-muted">لو عندك أي سؤال إحنا موجودين على واتساب.</p>
                    <button type="button" class="btn btn-primary pay-main" data-close>تمام</button></div>`;
        } else if (s.askPaid) {   // مشترك فعلًا: نتأكد إنه تحويل جديد قبل ما الطلب يوصل للإدارة
            box.innerHTML = `${head('أنت مشترك فعلًا')}
                <div class="pay-done"><div class="pay-done-ic">${icon('checkCircle', { size: 44 })}</div>
                    <h3>اشتراكك شغال لحد ${esc(dateLabel(s.paidEnd))}</h3>
                    <p>لو ده نفس التحويل اللي دفعته قبل كده، فهو وصلنا واشتراكك اتفعّل بيه، ومش محتاج تبعت حاجة تاني.</p>
                    <p class="pay-muted">ابعت الطلب بس لو حوّلت مبلغ جديد عشان تزوّد مدة بعد اشتراكك الحالي.</p>
                    <button type="button" class="btn btn-primary pay-main" data-paid-ok>تمام، مش هبعت حاجة</button>
                    <button type="button" class="pay-link" data-paid-new>حوّلت مبلغ جديد، ابعت الطلب</button></div>`;
        } else if (s.step === 1) {
            const vNum = PAY.VODAFONE_CASH; const iAddr = PAY.INSTAPAY_ADDRESS; const iPhone = PAY.INSTAPAY_PHONE;
            const target = s.method === 'vodafone_cash'
                ? `<div class="pay-field"><span class="pay-lbl">حوّل على رقم فودافون كاش</span><div class="pay-copy"><b dir="ltr">${esc(vNum)}</b><button type="button" class="pay-cp" data-copy="${esc(vNum)}">${icon('copy', { size: 15 })} انسخ</button></div></div>`
                : `${PAY.INSTAPAY_LINK ? `<a class="btn pay-ipn" href="${esc(PAY.INSTAPAY_LINK)}" target="_blank" rel="noopener">${icon('externalLink', { size: 16 })} افتح إنستاباي وادفع على طول</a>` : ''}
                   ${iAddr ? `<div class="pay-field"><span class="pay-lbl">أو حوّل على العنوان</span><div class="pay-copy"><b dir="ltr">${esc(iAddr)}</b><button type="button" class="pay-cp" data-copy="${esc(iAddr)}">${icon('copy', { size: 15 })} انسخ</button></div></div>` : ''}
                   ${iPhone ? `<div class="pay-field"><span class="pay-lbl">أو على الرقم</span><div class="pay-copy"><b dir="ltr">${esc(iPhone)}</b><button type="button" class="pay-cp" data-copy="${esc(iPhone)}">${icon('copy', { size: 15 })} انسخ</button></div></div>` : ''}`;
            box.innerHTML = `${head('ادفع واشترك')}${stepper()}
                ${s.paidEnd ? `<p class="pay-hint" role="note">${icon('info', { size: 16 })}<span>اشتراكك شغال لحد ${esc(dateLabel(s.paidEnd))}. ادفع بس لو عايز تزوّد مدة جديدة بعده.</span></p>` : ''}
                <div class="pay-sum"><div><span class="pay-lbl">${esc(plan ? plan.name : '')} · ${s.period === 'annual' ? 'سنة كاملة' : 'شهر'}</span>
                    <div class="pay-amount"><b>${pr.price.toLocaleString('en-US')}</b> جنيه</div>${pr.offer ? `<span class="pay-offer">🎁 ${esc(offerTitle())}</span>` : ''}</div>
                    <button type="button" class="pay-cp" data-copy="${pr.price}">${icon('copy', { size: 15 })} انسخ المبلغ</button></div>
                ${methods.length > 1 ? `<div class="pay-lbl">ادفع بـ</div><div class="pay-methods" role="radiogroup" aria-label="طريقة الدفع">${methods.map((x) => `<button type="button" role="radio" aria-checked="${x.id === s.method}" class="pay-m ${x.id === s.method ? 'on' : ''}" data-method="${x.id}" style="--mc:${x.color}">${esc(x.name)}</button>`).join('')}</div>` : `<div class="pay-lbl">الدفع بـ${esc(m.name)}</div>`}
                ${target}
                <ol class="pay-how">${m.steps.map((t) => `<li>${t}</li>`).join('')}</ol>
                <ul class="pay-trust">
                    <li>${icon('checkCircle', { size: 15 })} مفيش خصم تلقائي ولا بيانات كارت. بتدفع مرة بنفسك وبس.</li>
                    <li>${icon('lock', { size: 15 })} بيانات التحويل وصورته بتوصل لإدارة البرنامج بس.</li>
                    <li>${icon('headset', { size: 15 })} أي مشكلة؟ <a href="${waUrl('أهلًا، محتاج مساعدة في الدفع')}" target="_blank" rel="noopener">كلّمنا على واتساب</a> وهنرد عليك.</li>
                </ul>
                <button type="button" class="btn btn-primary pay-main" data-next>حوّلت ✓ — كمّل</button>`;
        } else {
            const sender = s.sender || (s.method === 'vodafone_cash' ? (s.defaultPhone || '') : '');
            box.innerHTML = `${head('أكّد التحويل')}${stepper()}
                <p class="pay-muted" style="margin-top:0">${esc(plan ? plan.name : '')} · ${money(pr.price)} بـ${esc(m.name)}${methods.length > 1 ? ` · <button type="button" class="pay-link" data-back>غيّر</button>` : ''}</p>
                ${s.hint ? `<p class="pay-hint" role="note">${icon('info', { size: 16 })}<span>${esc(s.hint)}</span></p>` : ''}
                <label class="pay-field"><span class="pay-lbl">${esc(m.senderLabel)}</span>
                    <input class="pay-in" id="pay-sender" type="${m.senderMode === 'tel' ? 'tel' : 'text'}" inputmode="${m.senderMode === 'tel' ? 'tel' : 'text'}" autocomplete="${m.senderMode === 'tel' ? 'tel' : 'off'}" dir="${m.senderMode === 'tel' ? 'ltr' : 'auto'}" maxlength="60" placeholder="${esc(m.senderPh)}" value="${esc(sender)}"></label>
                <label class="pay-field"><span class="pay-lbl">رقم العملية <small>(${esc(m.refNote || 'اختياري، بيسرّع التفعيل')})</small></span>
                    <input class="pay-in" id="pay-ref" type="text" inputmode="text" autocomplete="off" dir="ltr" maxlength="40" placeholder="${esc(m.refPh || 'موجود في رسالة التحويل')}" value="${esc(s.reference)}"></label>
                <span class="pay-lbl">صورة التحويل <small>(اختياري)</small></span>
                <label class="pay-drop pay-drop-sm ${s.file ? 'has' : ''}" for="pay-file">
                    ${s.preview ? `<img src="${s.preview}" alt="صورة التحويل">` : `${icon('image', { size: 24 })}<b>ضيف سكرين شوت التحويل</b><span>مش لازم، بس بتساعدنا لو التحويل ماظهرش على طول</span>`}
                    <input id="pay-file" type="file" accept="image/*" class="pay-file-in">
                </label>
                ${s.file ? `<div class="pay-st-row"><button type="button" class="pay-link" data-pick>غيّر الصورة</button><button type="button" class="pay-link" data-unpick>شيل الصورة</button></div>` : ''}
                ${s.err ? `<p class="pay-err" role="alert">${esc(s.err)}</p>` : ''}
                ${s.busy ? `<div class="pay-prog" aria-live="polite"><div style="width:${Math.round(s.progress * 100)}%"></div></div>` : ''}
                <button type="button" class="btn btn-primary pay-main" data-send ${s.busy ? 'disabled' : ''}>${s.busy ? 'جاري الإرسال…' : 'ابعت للتفعيل'}</button>
                <p class="pay-muted pay-center">${icon('lock', { size: 13 })} بنراجع كل تحويل بنفسنا قبل التفعيل</p>`;
        }
        bind();
    }

    function bind() {
        box.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => close()));
        box.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => { saveInputs(); if (s.askPaid) s.askPaid = false; else s.step = 1; s.err = ''; render(); }));
        const pOk = box.querySelector('[data-paid-ok]');
        if (pOk) pOk.addEventListener('click', () => {   // الصفحة ممكن تكون لسه عارضة الحالة القديمة، فبنحمّلها من جديد
            writeDraft(null); try { sessionStorage.setItem(SUB_CACHE_KEY, JSON.stringify({ ts: Date.now(), data: s.sub })); } catch (e) { /* تجاهل */ }
            close(true); setTimeout(() => location.replace(location.pathname), 200);
        });
        const pNew = box.querySelector('[data-paid-new]');
        if (pNew) pNew.addEventListener('click', () => { s.okPaidEnd = s.paidEnd; s.askPaid = false; submit(); });
        box.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', async () => flashCopied(b, await copyText(b.dataset.copy))));
        box.querySelectorAll('[data-method]').forEach((b) => b.addEventListener('click', () => { s.method = b.dataset.method; s.sender = ''; render(); const n = box.querySelector(`[data-method="${s.method}"]`); if (n) n.focus(); }));
        const nx = box.querySelector('[data-next]');
        if (nx) nx.addEventListener('click', () => { writeDraft({ plan: s.planId, period: s.period, method: s.method, until: s.paidEnd }); s.step = 2; render(); box.scrollTop = 0; });
        const fi = box.querySelector('#pay-file');
        if (fi) fi.addEventListener('change', () => {
            const f = fi.files && fi.files[0]; if (!f) return;
            if (!/^image\//i.test(f.type || '') && !/\.(heic|heif|jpe?g|png|webp)$/i.test(f.name || '')) { s.err = 'اختار صورة (سكرين شوت) مش ملف تاني.'; saveInputs(); render(); return; }
            if (f.size > (PAY.MAX_IMAGE_MB || 15) * 1024 * 1024) { s.err = 'الصورة كبيرة أوي. خد سكرين شوت بدلها.'; saveInputs(); render(); return; }
            saveInputs();
            if (s.preview) URL.revokeObjectURL(s.preview);
            s.file = f; s.err = '';
            try { s.preview = URL.createObjectURL(f); } catch (e) { s.preview = ''; }
            render();
        });
        const pk = box.querySelector('[data-pick]'); if (pk) pk.addEventListener('click', () => { const n = box.querySelector('#pay-file'); if (n) n.click(); });
        const up = box.querySelector('[data-unpick]'); if (up) up.addEventListener('click', () => { saveInputs(); if (s.preview) URL.revokeObjectURL(s.preview); s.file = null; s.preview = ''; render(); });
        const sd = box.querySelector('[data-send]'); if (sd) sd.addEventListener('click', submit);
        // Enter في الخانات = إرسال
        box.querySelectorAll('.pay-in').forEach((i) => {
            i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
            // أول ما يبدأ يصلّح، رسالة الخطأ القديمة تختفي
            i.addEventListener('input', () => { if (!s.err) return; s.err = ''; const n = box.querySelector('.pay-err'); if (n) n.remove(); });
        });
    }
    function saveInputs() {
        const a = box.querySelector('#pay-sender'); if (a) s.sender = a.value;
        const b = box.querySelector('#pay-ref'); if (b) s.reference = b.value;
    }

    async function submit() {
        if (s.busy) return;
        saveInputs();
        const sender = toLatinDigits(String(s.sender || '')).trim();
        const reference = toLatinDigits(String(s.reference || '')).replace(/\s+/g, '');
        if (s.method === 'vodafone_cash' && !/^(\+?20|0)?1[0125]\d{8}$/.test(sender.replace(/[\s-]/g, ''))) { s.err = 'اكتب رقم المحفظة اللي حوّلت منها صح (11 رقم بيبدأ بـ 01).'; render(); const n = box.querySelector('#pay-sender'); if (n) n.focus(); return; }
        // إنستاباي بيتطابق برقم العملية أو باسم عربي من كلمتين على الأقل. واحد منهم كفاية
        if (s.method === 'instapay' && !/\d{6,}/.test(reference) && (sender.match(/[\u0621-\u064a]{2,}/g) || []).length < 2) {
            s.err = 'اكتب رقم العملية من تفاصيل التحويل، أو اسم صاحب الحساب بالعربي (اسمين على الأقل) عشان نلاقي التحويل.';
            render(); const n = box.querySelector(sender.length < 3 ? '#pay-sender' : '#pay-ref'); if (n) n.focus(); return;
        }
        if (sender.length < 3) { s.err = 'اكتب اسم صاحب حساب إنستاباي عشان نلاقي التحويل.'; render(); const n = box.querySelector('#pay-sender'); if (n) n.focus(); return; }
        if (navigator.onLine === false) { s.err = 'مفيش نت دلوقتي. اتأكد من النت وجرّب تاني.'; render(); return; }
        s.busy = true; s.err = ''; s.progress = 0.05; render();
        const sub = await freshSub();
        if (sub) { s.sub = sub; s.paidEnd = paidThrough(sub, s.planId); }
        if (s.paidEnd && s.paidEnd !== s.okPaidEnd) { s.busy = false; s.askPaid = true; render(); box.scrollTop = 0; const n = box.querySelector('[data-paid-ok]'); if (n) n.focus({ preventScroll: true }); return; }
        try {
            const { data } = await window.supabaseClient.auth.getSession();
            const uid = data && data.session && data.session.user && data.session.user.id;
            if (!uid) throw new Error('الجلسة انتهت. ادخل تاني وكمّل.');
            // v111: الصورة اختيارية — رسالة المحفظة هي الإثبات الأساسي
            const proof = {};
            if (s.file) {
                proof.proof_hash = await sha256Hex(s.file);
                const img = await prepareImage(s.file);
                proof.proof_path = `${uid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${img.ext}`;
                const upFile = img.blob instanceof File ? img.blob : new File([img.blob], `proof.${img.ext}`, { type: img.blob.type || 'image/jpeg' });
                await uploadResilient(proof.proof_path, upFile, { bucket: PAY.PROOF_BUCKET || 'payment-proofs', onProgress: (l, t) => { s.progress = 0.1 + 0.8 * (t ? l / t : 0); const bar = box.querySelector('.pay-prog > div'); if (bar) bar.style.width = `${Math.round(s.progress * 100)}%`; } });
            }
            const r = await api.paymentRequest('submit', { plan: s.planId, period: s.period, method: s.method, sender, reference, ...proof });
            if (!r || !r.ok) throw { error: { message: (r && r.message) || 'ماقدرناش نبعت الطلب. جرّب تاني.' } };
            writeDraft(null);
            try { (window.dataLayer = window.dataLayer || []).push({ event: 'payment_request_sent', plan: s.planId, period: s.period, method: s.method }); } catch (e) { /* تجاهل */ }
            await loadMyRequests().catch(() => { state.requests = [r.request, ...(state.requests || [])]; });
            if (r.request && r.request.status === 'approved') { try { sessionStorage.removeItem(SUB_CACHE_KEY); } catch (e) { /* تجاهل */ } }
            s.busy = false; s.done = r.request; render();
        } catch (e) {
            s.busy = false;
            s.err = errMsg(e, 'حصلت مشكلة وإحنا بنبعت الطلب. جرّب تاني، ولو اتكررت كلّمنا على واتساب.');
            render();
        }
    }

    render();
    setTimeout(() => { try { box.focus({ preventScroll: true }); } catch (e) { /* تجاهل */ } }, 30);
    currentUserInfo().catch(() => null);
    return sheet;
}
