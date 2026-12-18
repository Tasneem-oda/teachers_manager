/**
 * phone.js — v53.9: أرقام الواتساب لكل البلاد
 *  - رقم مكتوب بكود الدولة (+966… / 00966… / 966…) بيتقبل زي ما هو
 *  - رقم محلي (05… في السعودية، 07… في الأردن، 5xxxxxxx في الكويت…) بيتحوّل حسب «دولة المدرس»
 *  - دولة المدرس: اختياره في الخانة ← رقمه هو ← المنطقة الزمنية للجهاز ← مصر
 * ملف من غير أي import عشان أي صفحة تستخدمه
 */

// [الكود, كود الاتصال, الاسم, العلم, طول الرقم المحلي بعد شيل الصفر [أقل, أكتر], بيستخدم 0 قبل الرقم المحلي؟]
export const COUNTRIES = [
    ['EG', '20', 'مصر', '🇪🇬', [8, 10], true],
    ['SA', '966', 'السعودية', '🇸🇦', [8, 9], true],
    ['AE', '971', 'الإمارات', '🇦🇪', [8, 9], true],
    ['KW', '965', 'الكويت', '🇰🇼', [8, 8], false],
    ['QA', '974', 'قطر', '🇶🇦', [8, 8], false],
    ['BH', '973', 'البحرين', '🇧🇭', [8, 8], false],
    ['OM', '968', 'عُمان', '🇴🇲', [8, 8], false],
    ['JO', '962', 'الأردن', '🇯🇴', [8, 9], true],
    ['PS', '970', 'فلسطين', '🇵🇸', [8, 9], true],
    ['LB', '961', 'لبنان', '🇱🇧', [7, 8], true],
    ['SY', '963', 'سوريا', '🇸🇾', [8, 9], true],
    ['IQ', '964', 'العراق', '🇮🇶', [8, 10], true],
    ['YE', '967', 'اليمن', '🇾🇪', [7, 9], true],
    ['SD', '249', 'السودان', '🇸🇩', [9, 9], true],
    ['LY', '218', 'ليبيا', '🇱🇾', [8, 9], true],
    ['TN', '216', 'تونس', '🇹🇳', [8, 8], false],
    ['DZ', '213', 'الجزائر', '🇩🇿', [8, 9], true],
    ['MA', '212', 'المغرب', '🇲🇦', [9, 9], true],
    ['MR', '222', 'موريتانيا', '🇲🇷', [8, 8], false],
    ['SO', '252', 'الصومال', '🇸🇴', [7, 9], true],
    ['TR', '90', 'تركيا', '🇹🇷', [10, 10], true],
    ['GB', '44', 'بريطانيا', '🇬🇧', [9, 10], true],
    ['DE', '49', 'ألمانيا', '🇩🇪', [7, 12], true],
    ['FR', '33', 'فرنسا', '🇫🇷', [9, 9], true],
    ['NL', '31', 'هولندا', '🇳🇱', [9, 9], true],
    ['BE', '32', 'بلجيكا', '🇧🇪', [8, 9], true],
    ['IT', '39', 'إيطاليا', '🇮🇹', [8, 11], false],
    ['ES', '34', 'إسبانيا', '🇪🇸', [9, 9], false],
    ['SE', '46', 'السويد', '🇸🇪', [7, 9], true],
    ['US', '1', 'أمريكا / كندا', '🇺🇸', [10, 10], false],
    ['AU', '61', 'أستراليا', '🇦🇺', [9, 9], true],
    ['MY', '60', 'ماليزيا', '🇲🇾', [8, 10], true],
    ['ID', '62', 'إندونيسيا', '🇮🇩', [9, 12], true],
    ['PK', '92', 'باكستان', '🇵🇰', [10, 10], true],
    ['IN', '91', 'الهند', '🇮🇳', [10, 10], true],
    ['NG', '234', 'نيجيريا', '🇳🇬', [10, 10], true]
].map(([code, dial, name, flag, len, trunk]) => ({ code, dial, name, flag, len, trunk }));
const BY_CODE = Object.fromEntries(COUNTRIES.map((c) => [c.code, c]));
// الأكواد الأطول الأول (عشان 966 تتقري قبل 96…)
const BY_DIAL = [...COUNTRIES].sort((a, b) => b.dial.length - a.dial.length);

const TZ_COUNTRY = {
    'Africa/Cairo': 'EG', 'Asia/Riyadh': 'SA', 'Asia/Dubai': 'AE', 'Asia/Kuwait': 'KW', 'Asia/Qatar': 'QA', 'Asia/Bahrain': 'BH', 'Asia/Muscat': 'OM',
    'Asia/Amman': 'JO', 'Asia/Gaza': 'PS', 'Asia/Hebron': 'PS', 'Asia/Beirut': 'LB', 'Asia/Damascus': 'SY', 'Asia/Baghdad': 'IQ', 'Asia/Aden': 'YE',
    'Africa/Khartoum': 'SD', 'Africa/Tripoli': 'LY', 'Africa/Tunis': 'TN', 'Africa/Algiers': 'DZ', 'Africa/Casablanca': 'MA', 'Africa/El_Aaiun': 'MA',
    'Africa/Nouakchott': 'MR', 'Africa/Mogadishu': 'SO', 'Europe/Istanbul': 'TR', 'Europe/London': 'GB', 'Europe/Berlin': 'DE', 'Europe/Paris': 'FR',
    'Europe/Amsterdam': 'NL', 'Europe/Brussels': 'BE', 'Europe/Rome': 'IT', 'Europe/Madrid': 'ES', 'Europe/Stockholm': 'SE', 'Asia/Kuala_Lumpur': 'MY',
    'Asia/Jakarta': 'ID', 'Asia/Karachi': 'PK', 'Asia/Kolkata': 'IN', 'Asia/Calcutta': 'IN', 'Africa/Lagos': 'NG', 'Australia/Sydney': 'AU', 'Australia/Melbourne': 'AU'
};

export const countryOf = (code) => BY_CODE[code] || null;

/** أرقام عربي/فارسي ← إنجليزي، ونشيل أي حاجة غير الأرقام و+ */
function digitsOf(v) {
    return String(v == null ? '' : v)
        .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
        .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
        .replace(/[^\d+]/g, '');
}

/** دولة رقم دولي (من غير +) */
export function countryOfIntl(intl) {
    const d = String(intl || '');
    for (const c of BY_DIAL) {
        if (d.startsWith(c.dial)) {
            const rest = d.length - c.dial.length;
            if (rest >= c.len[0] && rest <= c.len[1]) return c;
        }
    }
    return null;
}

/** دولة المدرس الافتراضية للأرقام المحلية */
export function defaultCountry() {
    try {
        const saved = localStorage.getItem('tm_phone_country');
        if (saved && BY_CODE[saved]) return saved;
    } catch (e) { /* تجاهل */ }
    try {
        const p = JSON.parse(localStorage.getItem('user_profile') || 'null');
        const own = p && p.phone ? digitsOf(p.phone) : '';
        if (own) {
            const intl = own.startsWith('+') ? own.slice(1) : own.startsWith('00') ? own.slice(2) : (/^01[0125]\d{8}$/.test(own) ? `20${own.slice(1)}` : '');
            const c = intl && countryOfIntl(intl);
            if (c) return c.code;
        }
    } catch (e) { /* تجاهل */ }
    try {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (tz && TZ_COUNTRY[tz]) return TZ_COUNTRY[tz];
    } catch (e) { /* تجاهل */ }
    return 'EG';
}
export function rememberCountry(code) {
    try { if (BY_CODE[code]) localStorage.setItem('tm_phone_country', code); } catch (e) { /* تجاهل */ }
}

/**
 * الرقم بالشكل اللي واتساب محتاجه (أرقام بس بكود الدولة، من غير +) أو null لو مش واضح
 * @param {string} phone
 * @param {string} [country] كود الدولة للأرقام المحلية (افتراضي: دولة المدرس)
 */
export function toWhatsApp(phone, country) {
    let d = digitsOf(phone);
    if (!d) return null;
    const cc = BY_CODE[country] || BY_CODE[defaultCountry()] || BY_CODE.EG;
    let intl = null;
    if (d.startsWith('+')) intl = d.slice(1).replace(/\D/g, '');
    else if (d.startsWith('00')) intl = d.slice(2);
    else {
        d = d.replace(/\D/g, '');
        // موبايل مصري (01x) معروف ومش بيتلخبط مع أي دولة تانية
        if (/^01[0125]\d{8}$/.test(d)) intl = `20${d.slice(1)}`;
        else if (d.startsWith('0')) {
            const nat = d.slice(1);
            // في مصر الواتساب على الموبايل بس (01x)؛ أي رقم تاني بصفر غالبًا من دولة تانية: لازم كود الدولة
            if (cc.code !== 'EG' && cc.trunk && nat.length >= cc.len[0] && nat.length <= cc.len[1]) intl = cc.dial + nat;
            else return null;
        } else if (/^1[0125]\d{8}$/.test(d) && cc.code === 'EG') intl = `20${d}`;   // مصري من غير الصفر
        else if (countryOfIntl(d)) intl = d;   // مكتوب بكود الدولة من غير +
        else if (cc.code !== 'EG' && d.length >= cc.len[0] && d.length <= cc.len[1]) intl = cc.dial + d;   // رقم محلي من غير الصفر (5xxxxxxxx)
        else if (d.length >= 11) intl = d;   // غالبًا دولي
        else return null;
    }
    if (!intl || intl.length < 8 || intl.length > 15 || intl.startsWith('0')) return null;
    return intl;
}

/** «+966 50 123 4567» للعرض */
export function prettyIntl(intl) {
    if (!intl) return '';
    const c = countryOfIntl(intl);
    if (!c) return `+${intl}`;
    const rest = intl.slice(c.dial.length);
    const groups = rest.length > 7 ? [rest.slice(0, rest.length - 7), rest.slice(-7, -4), rest.slice(-4)] : [rest.slice(0, -4), rest.slice(-4)];
    return `+${c.dial} ${groups.filter(Boolean).join(' ')}`;
}

/**
 * الشكل اللي يتحفظ في قاعدة البيانات: زي ما المدرس كتبه لو مفهوم على أي جهاز (موبايل مصري 01…، أو بكود الدولة)،
 * وإلا بكود الدولة (+966…) عشان مايتلخبطش لو اتفتح من جهاز في دولة تانية
 * @returns {{ ok: boolean, value: string|null, intl: string|null, country: object|null }}
 */
export function phoneForSave(raw, country) {
    const typed = String(raw || '').trim();
    if (!typed) return { ok: true, value: null, intl: null, country: null };
    const intl = toWhatsApp(typed, country);
    if (!intl) return { ok: false, value: typed, intl: null, country: null };
    const d = digitsOf(typed);
    const contextFree = d.startsWith('+') || d.startsWith('00') || /^01[0125]\d{8}$/.test(d);
    return { ok: true, value: contextFree ? typed : `+${intl}`, intl, country: countryOfIntl(intl) };
}

/** مفاتيح البحث: الرقم المحفوظ + شكله المحلي بالصفر (عشان البحث بـ 0501… يلاقي +966501…) */
export function phoneSearchKeys(phone) {
    const d = digitsOf(phone).replace(/\D/g, '');
    const intl = toWhatsApp(phone);
    const out = [d];
    if (intl) {
        out.push(intl);
        const c = countryOfIntl(intl);
        if (c) out.push(`${c.trunk ? '0' : ''}${intl.slice(c.dial.length)}`);
    }
    return out.filter(Boolean);
}

/* ============================================================================
 * خانة رقم في الفورم: قايمة الدولة + سطر تحتها بيقول هيتبعت على أي رقم
 * ========================================================================== */
const CSS = `
.ph-row{display:flex;gap:.4rem;align-items:stretch;direction:ltr}
.ph-row>select{flex:none;width:auto;max-width:118px;min-height:44px;border:1px solid var(--border,#E7E1E8);border-radius:12px;background:var(--card-bg,#fff);font:inherit;font-size:.9rem;padding:0 .35rem;color:var(--text-primary,#29252D);cursor:pointer}
.ph-row>input{flex:1;min-width:0}
.ph-hint{display:block;margin-top:.3rem;font-size:.8rem;line-height:1.6;min-height:1.2em;direction:rtl;text-align:start}
.ph-hint.ok{color:#2E7D5B}.ph-hint.bad{color:#B4572E}
`;
function injectCss() {
    if (document.getElementById('ph-css')) return;
    const s = document.createElement('style');
    s.id = 'ph-css';
    s.textContent = CSS;
    document.head.appendChild(s);
}
const escH = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * يحوّل input رقم لخانة ذكية. بيرجع { country(), check() } — check() بترجع نتيجة phoneForSave
 */
export function mountPhoneField(input) {
    if (!input || input.__ph) return input && input.__ph;
    injectCss();
    const sel = document.createElement('select');
    sel.setAttribute('aria-label', 'دولة الرقم');
    sel.innerHTML = COUNTRIES.map((c) => `<option value="${c.code}">${c.flag} +${c.dial}</option>`).join('');
    const titleFor = () => { const c = BY_CODE[sel.value]; sel.title = c ? c.name : ''; };
    sel.value = defaultCountry();
    titleFor();
    const row = document.createElement('div');
    row.className = 'ph-row';
    input.parentNode.insertBefore(row, input);
    row.appendChild(sel);
    row.appendChild(input);
    const hint = document.createElement('small');
    hint.className = 'ph-hint';
    hint.setAttribute('aria-live', 'polite');
    row.insertAdjacentElement('afterend', hint);
    input.setAttribute('dir', 'ltr');
    input.setAttribute('inputmode', 'tel');
    if (!input.getAttribute('autocomplete')) input.setAttribute('autocomplete', 'off');
    const c0 = BY_CODE[sel.value];
    if (!input.dataset.phKeepPh) input.placeholder = c0 && c0.code === 'EG' ? '01xxxxxxxxx' : 'الرقم المحلي أو بكود الدولة';
    let userPicked = false;

    const update = () => {
        const raw = input.value.trim();
        const d = digitsOf(raw);
        // كتب كود الدولة: القايمة تتغير لوحدها
        if (d.startsWith('+') || d.startsWith('00')) {
            const c = countryOfIntl(d.replace(/^\+|^00/, '').replace(/\D/g, ''));
            if (c && sel.value !== c.code) { sel.value = c.code; titleFor(); }
        }
        if (!raw) { hint.textContent = ''; hint.className = 'ph-hint'; input.removeAttribute('aria-invalid'); return; }
        const r = phoneForSave(raw, sel.value);
        if (r.ok) {
            hint.className = 'ph-hint ok';
            hint.textContent = `✓ واتساب: \u2066${prettyIntl(r.intl)}\u2069 ${r.country ? r.country.flag : ''}`;
            input.removeAttribute('aria-invalid');
        } else {
            const c = BY_CODE[sel.value];
            hint.className = 'ph-hint bad';
            hint.textContent = `⚠️ الرقم مش مظبوط لـ${c ? c.name : 'الدولة دي'} — اختار الدولة الصح من القايمة أو اكتبه بكود الدولة (مثلًا +${c ? c.dial : '966'}…)`;
            input.setAttribute('aria-invalid', 'true');
        }
    };
    input.addEventListener('input', update);
    input.addEventListener('change', update);
    sel.addEventListener('change', () => { userPicked = true; titleFor(); rememberCountry(sel.value); update(); });
    const api = {
        country: () => sel.value,
        check: () => phoneForSave(input.value, sel.value),
        refresh: () => {
            // رقم محفوظ بكود الدولة: القايمة على دولته
            const d = digitsOf(input.value);
            if (!userPicked && (d.startsWith('+') || d.startsWith('00'))) { const c = countryOfIntl(d.replace(/^\+|^00/, '').replace(/\D/g, '')); if (c) sel.value = c.code; }
            titleFor();
            update();
        },
        el: sel
    };
    input.__ph = api;
    update();
    return api;
}

/** يتأكد من خانات الأرقام قبل الحفظ. بيرجّع القيم أو بيوقف عند أول خانة غلط */
export function checkPhoneFields(inputs, onError) {
    const out = {};
    for (const [key, input] of Object.entries(inputs)) {
        if (!input) continue;
        const r = input.__ph ? input.__ph.check() : phoneForSave(input.value);
        if (!r.ok) {
            try { input.focus(); input.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { /* تجاهل */ }
            if (onError) onError(`رقم ${key === 'guardian_phone' ? 'ولي الأمر' : 'الواتساب'} مش مظبوط. اختار الدولة الصح أو اكتبه بكود الدولة (+…)`, input);
            return null;
        }
        out[key] = r.value;
    }
    return out;
}

export const __test = { digitsOf, escH };
