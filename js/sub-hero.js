/**
 * sub-hero.js — v111: كارت «اشتراكك» أول صفحة الاشتراك، بيتغيّر حسب حالة المدرس:
 *   مجاني (عد تنازلي للفترة المجانية) / محجوز يبدأ بعد المجاني / مشترك (عد تنازلي للأيام الفاضلة)
 *   / قرب يخلص (تجديد) / خلص (اختار باقتك) / مع أكاديمية.
 * بيرجّع قرار الصفحة: الباقات تتقفل ولا تفضل مفتوحة، والعرض يظهر ولا لأ.
 * مابيكلمش السيرفر: بياخد الاشتراك اللي الصفحة جابته.
 */
import { icon } from './icons.js?v=126';
import { planById, priceFor, money } from './pricing.js?v=126';

const DAY = 86400000;
const SOON_DAYS = 7;   // قبلها بأسبوع بنقول «جدّد»
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tz = () => { try { const t = localStorage.getItem('tm_tz'); if (t) { new Intl.DateTimeFormat('en', { timeZone: t }); return t; } } catch (e) { /* تجاهل */ } return 'Africa/Cairo'; };
export const dateLabel = (d) => new Date(d).toLocaleDateString('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', timeZone: tz() });
export const dayWord = (n) => (n === 1 ? 'يوم' : n === 2 ? 'يومين' : n <= 10 ? 'أيام' : 'يوم');
const pad = (n) => String(n).padStart(2, '0');

let timer = null;

/**
 * يحدد حالة المدرس من صف الاشتراك.
 * @returns {{key:string, end:number|null, start:number|null, plan:object|null}}
 */
export function subPhase(sub, academy) {
    const now = Date.now();
    if (academy) return { key: 'academy', end: null, start: null, plan: null };
    const trialEnd = sub && sub.trial_ends_at ? Date.parse(sub.trial_ends_at) : NaN;
    const paidEnd = sub && sub.paid_until ? Date.parse(sub.paid_until) : NaN;
    const plan = sub && sub.plan ? planById(sub.plan) || null : null;
    const created = sub && sub.created_at ? Date.parse(sub.created_at) : NaN;
    if (sub && sub.status === 'active') {
        if (!Number.isNaN(paidEnd) && paidEnd <= now) return { key: 'expired', end: paidEnd, start: null, plan };
        if (!Number.isNaN(trialEnd) && trialEnd > now) return { key: 'reserved', end: trialEnd, start: Number.isNaN(created) ? null : created, plan, paidEnd: Number.isNaN(paidEnd) ? null : paidEnd };
        if (Number.isNaN(paidEnd)) return { key: 'active', end: null, start: null, plan };
        return { key: paidEnd - now <= SOON_DAYS * DAY ? 'soon' : 'active', end: paidEnd, start: null, plan };
    }
    if (sub && sub.status === 'trial') {
        if (Number.isNaN(trialEnd)) return { key: 'trial', end: null, start: null, plan: null };
        if (trialEnd <= now) return { key: 'trial_over', end: trialEnd, start: null, plan: null };
        return { key: 'trial', end: trialEnd, start: Number.isNaN(created) ? null : created, plan: null };
    }
    if (!sub || sub.status === 'none') return { key: 'none', end: null, start: null, plan: null };
    return { key: 'expired', end: Number.isNaN(paidEnd) ? null : paidEnd, start: null, plan };
}

/** العد التنازلي: أيام لما يكون فاضل كتير، وساعات ودقايق وثواني في آخر يومين */
function countdownHtml(end) {
    const ms = Math.max(0, end - Date.now());
    if (ms > 2 * DAY) {
        const d = Math.ceil(ms / DAY);
        return `<div class="sh-count" role="timer" aria-label="فاضل ${d} ${dayWord(d)}"><b>${d}</b><span>${dayWord(d)}</span></div>`;
    }
    const h = Math.floor(ms / 3600000); const m = Math.floor((ms % 3600000) / 60000); const s = Math.floor((ms % 60000) / 1000);
    return `<div class="sh-count sh-clock" role="timer" aria-label="فاضل ${h} ساعة و${m} دقيقة" dir="ltr">
        <span class="sh-u"><b>${pad(h)}</b><small>ساعة</small></span><i>:</i><span class="sh-u"><b>${pad(m)}</b><small>دقيقة</small></span><i>:</i><span class="sh-u"><b>${pad(s)}</b><small>ثانية</small></span></div>`;
}

function progressHtml(start, end) {
    if (!start || !end || end <= start) return '';
    const pct = Math.min(100, Math.max(0, Math.round(((Date.now() - start) / (end - start)) * 100)));
    return `<div class="sh-bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="اللي عدّى من الفترة"><div style="width:${pct}%"></div></div>`;
}

/**
 * بيرسم الكارت ويرجّع قرار الصفحة.
 * @param {HTMLElement} el
 * @param {{sub:object|null, academy:object|null, onPay:(planId:string, period:string)=>void, onShowPlans:()=>void}} o
 * @returns {{phase:string, collapsePlans:boolean, hideOffer:boolean, myPlanId:string|null}}
 */
export function renderSubHero(el, o) {
    if (timer) { clearInterval(timer); timer = null; }
    const ph = subPhase(o.sub, o.academy);
    const planName = ph.plan ? ph.plan.name : '';
    const isPro = ph.plan && ph.plan.id === 'pro';
    const btn = (attrs, label, cls = 'btn-primary') => `<button type="button" class="btn ${cls} sh-btn" ${attrs}>${label}</button>`;
    // الترقية بالسعر مكتوب عليها (99 طول ما العرض شغال) عشان المشترك في البداية يشوفها على طول
    const upgrade = () => `<button type="button" class="sh-link" data-sh-pay="pro">${icon('crown', { size: 15 })} رقّي للاحترافية بـ ${money(priceFor('pro').price)} في الشهر</button>`;
    let tone = 'ok'; let html = ''; let collapsePlans = false; let hideOffer = false;

    switch (ph.key) {
    case 'academy': {
        const a = o.academy; const on = a.status === 'active' && a.paid_until && Date.parse(a.paid_until) > Date.now();
        tone = on ? 'ok' : 'bad';
        html = `<div class="sh-top">${icon(on ? 'checkCircle' : 'warning', { size: 18 })}<b>اشتراكك مع «${esc(a.name)}»</b></div>
            <p>${on ? `الأكاديمية هي اللي بتدفع، واشتراكك شغال لحد <b>${esc(dateLabel(a.paid_until))}</b>.` : 'اشتراك الأكاديمية مش متفعّل دلوقتي. كلّم إدارة الأكاديمية.'}</p>`;
        collapsePlans = true; hideOffer = true;
        break;
    }
    case 'trial': {
        const soon = ph.end && ph.end - Date.now() <= 3 * DAY;
        tone = soon ? 'warn' : 'free';
        html = `<div class="sh-top">${icon('sparkles', { size: 18 })}<b>فترتك المجانية بكل مزايا الاحترافية</b></div>
            ${ph.end ? `<div class="sh-row">${countdownHtml(ph.end)}<p class="sh-side">فاضلّك مجانًا<br><span>لحد ${esc(dateLabel(ph.end))}</span></p></div>${progressHtml(ph.start, ph.end)}` : ''}
            <p class="sh-note">${soon ? 'قرّبت تخلص. احجز باقتك دلوقتي عشان شغلك مايقفش يوم واحد.' : 'احجز باقتك من دلوقتي: اشتراكك بيبدأ بعد ما المجاني يخلص، فمش هتخسر ولا يوم.'}</p>
            ${btn('data-sh-plans', `${icon('creditCard', { size: 17 })} اختار باقتك`)}`;
        break;
    }
    case 'reserved': {
        tone = 'ok';
        html = `<div class="sh-top">${icon('checkCircle', { size: 18 })}<b>باقة «${esc(planName || 'اشتراكك')}» محجوزة لك ✓</b></div>
            <div class="sh-row">${countdownHtml(ph.end)}<p class="sh-side">فاضل على بداية اشتراكك<br><span>بيبدأ ${esc(dateLabel(ph.end))}${ph.paidEnd ? ` ولحد ${esc(dateLabel(ph.paidEnd))}` : ''}</span></p></div>
            ${progressHtml(ph.start, ph.end)}
            <p class="sh-note">لحد كده عندك الاحترافية كاملة مجانًا.</p>
            ${!isPro ? upgrade() : ''}`;
        collapsePlans = true; hideOffer = isPro;
        break;
    }
    case 'active':
    case 'soon': {
        const soon = ph.key === 'soon';
        tone = soon ? 'warn' : 'ok';
        const period = ph.end && ph.end - Date.now() > 40 * DAY && isPro ? 'annual' : 'monthly';
        html = `<div class="sh-top">${icon(soon ? 'clock' : 'checkCircle', { size: 18 })}<b>${soon ? 'اشتراكك قرّب يخلص' : `أنت مشترك في «${esc(planName || 'الباقة')}»`}</b></div>
            ${ph.end ? `<div class="sh-row">${countdownHtml(ph.end)}<p class="sh-side">${soon ? `فاضل في «${esc(planName || 'باقتك')}»` : 'فاضل في اشتراكك'}<br><span>لحد ${esc(dateLabel(ph.end))}</span></p></div>` : ''}
            ${soon ? `<p class="sh-note">جدّد دلوقتي والمدة الجديدة بتتضاف بعد آخر يوم، فمش هتخسر ولا يوم.</p>${btn(`data-sh-pay="${esc(ph.plan ? ph.plan.id : 'starter')}" data-sh-period="${period}"`, `${icon('refresh', { size: 17 })} جدّد «${esc(planName || 'باقتك')}»`)}`
                : `<div class="sh-links">${ph.plan ? `<button type="button" class="sh-link" data-sh-pay="${esc(ph.plan.id)}" data-sh-period="${period}">${icon('refresh', { size: 15 })} جدّد بدري</button>` : ''}${!isPro ? upgrade() : ''}</div>`}
            ${soon && !isPro ? `<div class="sh-links">${upgrade()}</div>` : ''}`;
        collapsePlans = !soon; hideOffer = isPro;
        break;
    }
    case 'trial_over':
    case 'expired': {
        tone = 'bad';
        const was = ph.key === 'trial_over' ? 'فترتك المجانية خلصت' : 'اشتراكك خلص';
        html = `<div class="sh-top">${icon('warning', { size: 18 })}<b>${was}${ph.end ? ` يوم ${esc(dateLabel(ph.end))}` : ''}</b></div>
            <p class="sh-note">كل طلابك وحصصك محفوظة زي ما هي. اختار باقتك وكمّل شغلك من نفس المكان.</p>
            ${ph.plan ? btn(`data-sh-pay="${esc(ph.plan.id)}" data-sh-period="monthly"`, `${icon('refresh', { size: 17 })} جدّد «${esc(planName)}»`) : btn('data-sh-plans', `${icon('creditCard', { size: 17 })} اختار باقتك`)}`;
        break;
    }
    default:
        el.hidden = true;
        return { phase: ph.key, collapsePlans: false, hideOffer: false, myPlanId: null };
    }

    el.className = `sub-hero sh-${tone}`;
    el.innerHTML = html;
    el.hidden = false;
    el.querySelectorAll('[data-sh-pay]').forEach((b) => b.addEventListener('click', () => o.onPay(b.dataset.shPay, b.dataset.shPeriod || 'monthly')));
    el.querySelectorAll('[data-sh-plans]').forEach((b) => b.addEventListener('click', () => o.onShowPlans()));

    // العد بالثواني في آخر يومين (وبيقف لما الصفحة مش ظاهرة)
    if (ph.end && ph.end - Date.now() <= 2 * DAY + 60000 && ph.end > Date.now()) {
        timer = setInterval(() => {
            if (document.hidden) return;
            const c = el.querySelector('.sh-count'); if (!c) { clearInterval(timer); timer = null; return; }
            if (Date.now() >= ph.end) { clearInterval(timer); timer = null; location.reload(); return; }
            c.outerHTML = countdownHtml(ph.end);
        }, 1000);
    }
    return { phase: ph.key, collapsePlans, hideOffer, myPlanId: ph.plan ? ph.plan.id : null };
}
