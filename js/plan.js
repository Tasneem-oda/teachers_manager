/**
 * plan.js — v36: التفرقة الفعلية بين باقة «البداية» و«الاحترافية»
 *
 * التحقق الحقيقي بيحصل على السيرفر (n8n: plan-gate). الملف ده للواجهة بس:
 *  - tierFrom(sub): نفس منطق السيرفر بالظبط (لازم يفضلوا متطابقين)
 *  - نافذة الترقية لما السيرفر يرفض (حدث tm:plan-limit من utils.js)
 *  - علامة «الاحترافية» على المزايا المقفولة في باقة البداية، والضغط عليها بيفتح نافذة الترقية على طول
 */
import { CONFIG } from './config.js?v=100';
import { icon } from './icons.js?v=100';
import { priceFor, subscribeMessage, waUrl } from './pricing.js?v=100';
import { track } from './track.js?v=100';

// لازم تطابق LIMITS في workflow plan-gate (عقدة Decide & Forward)
export const PLAN_LIMITS = { starter: { students: 10, ai: 10 }, pro: { students: null, ai: 40 } };

/** 'pro' | 'starter' | 'expired' — الفترة المجانية = الاحترافية كاملة */
export function tierFrom(sub) {
    if (!sub || sub.status === 'none') return 'pro';
    const now = Date.now();
    if (sub.status === 'trial') return (!sub.trial_ends_at || Date.parse(sub.trial_ends_at) > now) ? 'pro' : 'expired';
    if (sub.status === 'active') {
        // v44: اشترك (البداية أو بعد العرض) وفترته المجانية لسه شغالة ← الاحترافية كاملة لحد ما المجانية تخلص
        if (sub.trial_ends_at && Date.parse(sub.trial_ends_at) > now) return 'pro';
        if (sub.paid_until && Date.parse(sub.paid_until) <= now) return 'expired';
        return sub.plan === 'starter' ? 'starter' : 'pro';
    }
    return 'expired';
}

export async function getTier() {
    try {
        const { getSubscriptionCached } = await import('./sidebar.js?v=100');
        const tier = tierFrom(await getSubscriptionCached());
        try { localStorage.setItem('tm_tier', tier); } catch (e) { /* تجاهل */ }
        return tier;
    } catch (e) { return 'pro'; }   // مش عارفين: مانقفلش حاجة (السيرفر هو الحكم)
}

const TITLES = {
    PLAN_LIMIT_STUDENTS: 'وصلت لحد باقة البداية',
    PLAN_LIMIT_AI: 'خلصت طلبات المساعد الذكي النهارده',
    PLAN_PRO_ONLY: 'الميزة دي في الباقة الاحترافية',
    PLAN_LIMIT_COPILOT: 'المساعد الذكي في الباقات المدفوعة'
};

// v44: صفحات زي المصحف مش بتحمّل ui.css، فبنضيف ستايل النافذة بس لو مش موجود
function ensureUpgradeCss() {
    if (document.getElementById('tm-up-css')) return;
    try { if ([...document.styleSheets].some((x) => /\/css\/ui\.css/.test(x.href || ''))) return; } catch (e) { /* نكمّل */ }
    const st = document.createElement('style');
    st.id = 'tm-up-css';
    st.textContent = `.tm-sheet { position: fixed; inset: 0; z-index: 1200; background: rgba(30, 20, 40, 0); display: flex; align-items: flex-end; justify-content: center; transition: background .18s; } .tm-sheet.open { background: rgba(30, 20, 40, .45); } .tm-sheet-panel { width: 100%; max-width: 560px; max-height: 85vh; overflow-y: auto; background: var(--card-bg); border-radius: 20px 20px 0 0; padding: .4rem .9rem calc(1rem + env(safe-area-inset-bottom, 0px)); transform: translateY(100%); transition: transform .2s ease-out; box-shadow: 0 -8px 30px rgba(30, 20, 40, .18); } .tm-sheet.open .tm-sheet-panel { transform: none; } .tm-sheet-grip { width: 42px; height: 5px; border-radius: 999px; background: #D9D0E2; margin: .35rem auto .5rem; } .tm-sheet-x { width: 40px; height: 40px; border: 0; background: var(--bg-secondary); border-radius: 12px; color: var(--text-secondary); cursor: pointer; display: inline-flex; align-items: center; justify-content: center; } .tm-up { position: relative; text-align: center; padding-top: .4rem; } .tm-up-x { position: absolute; top: .7rem; inset-inline-end: .7rem; } .tm-up-ic { width: 56px; height: 56px; margin: .4rem auto .6rem; border-radius: 18px; background: linear-gradient(135deg, #F5E7C6, #FCEFD2); color: #7A5413; display: flex; align-items: center; justify-content: center; } .tm-up h3 { margin: 0 0 .35rem; font-size: 1.12rem; color: var(--text-primary); } .tm-up-msg { margin: 0 auto .8rem; max-width: 420px; color: var(--text-secondary); font-size: .9rem; line-height: 1.8; } .tm-up-list { list-style: none; padding: 0; margin: 0 auto 1rem; max-width: 340px; display: grid; gap: .45rem; text-align: start; } .tm-up-list li { display: flex; align-items: center; gap: .5rem; font-size: .9rem; color: var(--text-primary); } .tm-up-list li svg { color: var(--success-text, #1F6B4F); flex-shrink: 0; } .tm-up-go { width: 100%; max-width: 420px; background: var(--whatsapp, #25D366); color: #fff; text-decoration: none; margin: 0 auto; } .tm-up-go:hover { background: var(--whatsapp-hover, #1EBE5A); color: #fff; } .tm-up-more { display: inline-block; margin: .7rem 0 .2rem; font-size: .86rem; color: var(--primary); } @media (min-width: 600px) { #tm-upgrade { align-items: center; } #tm-upgrade .tm-sheet-panel { border-radius: 20px; max-width: 460px; padding: 1rem 1.4rem 1.4rem; } #tm-upgrade .tm-sheet-grip { display: none; } } .tm-up-go{display:inline-flex;align-items:center;justify-content:center;gap:.45rem;padding:.75rem 1rem;border-radius:12px;font-weight:700}`;
    document.head.appendChild(st);
}

/** نافذة ترقية من تحت (موبايل) / في النص (كمبيوتر) */
export function openUpgrade(err = {}) {
    // v90.1: قياس «الوصول لسقف الباقة» في المونيتور (Paywall Hit Rate) — تتبع بس، مالوش أي أثر على الشاشة
    try { track('paywall_shown', { code: String(err.code || 'PLAN_PRO_ONLY').slice(0, 40) }); } catch (e) { /* تجاهل */ }
    if (err.code === 'SUBSCRIPTION_EXPIRED') { try { window.tmOpenSubscribePrompt && window.tmOpenSubscribePrompt('payment_expired'); } catch (e) { /* تجاهل */ } return; }
    if (document.getElementById('tm-upgrade')) return;
    ensureUpgradeCss();
    const pro = CONFIG.PRICING.PLANS.find((p) => p.id === 'pro') || { name: 'الاحترافية' };
    const pr = priceFor('pro', 'monthly');
    const msg = String(err.message || '').replace(/\s*تقدر تشترك في الباقة الاحترافية من صفحة الاشتراك\.?\s*$/, '').trim();
    const m = document.createElement('div');
    m.id = 'tm-upgrade';
    m.className = 'tm-sheet';
    m.innerHTML = `<div class="tm-sheet-panel tm-up" role="dialog" aria-modal="true" aria-labelledby="tm-up-t">
        <div class="tm-sheet-grip" aria-hidden="true"></div>
        <button type="button" class="tm-sheet-x tm-up-x" data-x aria-label="قفل">${icon('x', { size: 18 })}</button>
        <div class="tm-up-ic" aria-hidden="true">${icon('crown', { size: 26 })}</div>
        <h3 id="tm-up-t">${TITLES[err.code] || TITLES.PLAN_PRO_ONLY}</h3>
        ${msg ? `<p class="tm-up-msg">${msg.replace(/[<>&]/g, '')}</p>` : ''}
        <ul class="tm-up-list">${PRO_FEATURES.slice(0, 6).map((f) => `<li>${icon('check', { size: 15 })} ${f}</li>`).join('')}</ul>
        <a class="btn tm-up-go" target="_blank" rel="noopener" href="${waUrl(subscribeMessage({ planId: 'pro', period: 'monthly' }))}">${icon('messageCircle', { size: 17 })} اشترك في ${pro.name} · ${pr.price} جنيه في الشهر</a>
        <a class="tm-up-more" href="subscription.html">قارن الباقات</a>
    </div>`;
    const close = () => { m.classList.remove('open'); setTimeout(() => m.remove(), 180); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    m.addEventListener('click', (e) => {
        if (e.target.closest('.tm-up-go')) { try { track('paywall_cta', { code: String(err.code || 'PLAN_PRO_ONLY').slice(0, 40) }); } catch (x) { /* تجاهل */ } }
        if (e.target === m || e.target.closest('[data-x]')) close();
    });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(m);
    requestAnimationFrame(() => m.classList.add('open'));
    setTimeout(() => { const b = m.querySelector('.tm-up-go'); if (b) b.focus({ preventScroll: true }); }, 60);
}

/** v44: آخر باقة اتعرفت (للصفحات اللي من غير قايمة جانبية زي المصحف) — الواجهة بس، والسيرفر هو الحكم */
export function isStarterCached() {
    try { return localStorage.getItem('tm_tier') === 'starter'; } catch (e) { return false; }
}

/** v44: المزايا اللي في الاحترافية بس (نفس القايمة اللي في صفحة الاشتراك) */
export const PRO_FEATURES = [
    'طلاب بلا حد',
    'المجموعات (حصص جماعية وحساب المجموعة)',
    'المساعد الذكي 40 طلب في اليوم و«حضّرلي الحصة»',
    '«مكتبتي»: رفع كتبك ومذكراتك والمكتبة العامة و«اسأل كتبك»',
    'أدوات الشرح والسبورة على الكتب والمصحف',
    'الألعاب التعليمية',
    'التقرير كصورة بلوجو البرنامج',
    'ملخص فلوس الشهر'
];

/** v44: فتح الترقية لميزة معيّنة (بيتنادى من أي مكان في الواجهة) */
export function proOnly(name) {
    openUpgrade({ code: 'PLAN_PRO_ONLY', message: `${name} في الباقة الاحترافية بس.` });
}
if (typeof window !== 'undefined') window.tmProOnly = proOnly;

// المزايا المقفولة في البداية: أي عنصر عليه data-pro-feature بياخد علامة، والضغط عليه بيفتح الترقية من غير ما نكلّم السيرفر
const PRO_SELECTORS = ['#btn-prepare-lesson', '#ql-income', '#btn-ask-submit', '.lib2-menu [data-m="upload"]', '[data-pa="add"]', '#btn-new-group', '#btn-new-game', '.bm-img', '[data-pro-feature]'];
let installed = false;
export function installPlanUi() {
    if (installed) return;
    installed = true;
    window.addEventListener('tm:plan-limit', (e) => openUpgrade((e && e.detail) || {}));
    getTier().then((tier) => {
        document.documentElement.classList.toggle('tm-starter', tier === 'starter');
        if (tier !== 'starter') return;
        document.addEventListener('click', (e) => {
            const el = e.target.closest(PRO_SELECTORS.join(','));
            if (!el) return;
            e.preventDefault();
            e.stopImmediatePropagation();
            const NAMES = { 'btn-prepare-lesson': '«حضّرلي الحصة»', 'ql-income': 'ملخص فلوس الشهر', 'btn-ask-submit': '«اسأل كتبك»', 'btn-new-group': 'المجموعات', 'btn-new-game': 'الألعاب التعليمية' };
            const name = el.dataset.proName || NAMES[el.id] || (el.matches('.bm-img') ? 'التقرير كصورة' : el.matches('[data-m="upload"], [data-pa="add"]') ? '«مكتبتي» (رفع الكتب وإضافتها)' : 'الميزة دي');
            openUpgrade({ code: 'PLAN_PRO_ONLY', message: `${name} في الباقة الاحترافية بس.` });
        }, true);
    });
}
