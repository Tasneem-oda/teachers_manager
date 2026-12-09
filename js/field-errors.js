/**
 * field-errors.js — v53.11 (P0-4): أخطاء الحقول جنب الحقل نفسه (بدل رسالة طايرة)
 *  - إطار أحمر + aria-invalid + رسالة تحت الحقل (role="alert") مربوطة بـ aria-describedby
 *  - لو فيه أكتر من حقل ناقص: ملخص فوق الفورم «ناقص n حقول — فوقهم علامة حمرا»
 *  - أول حقل ناقص بييجي في نص الشاشة وبياخد الفوكس
 *  - الرسالة بتختفي لوحدها أول ما المدرس يكتب/يختار
 */
let seq = 0;

const STYLE = `
.tm-invalid, .tm-invalid:focus { border-color: #C0392B !important; box-shadow: 0 0 0 2px rgba(192,57,43,.18) !important; }
.tm-invalid-group { border-radius: 12px; box-shadow: 0 0 0 2px #C0392B; }
.tm-field-err { color: #B03A2E; font-size: .84rem; font-weight: 600; margin: .35rem 0 0; line-height: 1.6; display: flex; gap: .3rem; align-items: flex-start; }
.tm-field-err::before { content: '●'; font-size: .6rem; margin-top: .45rem; }
.tm-err-summary { background: #FDECEA; border: 1px solid #F1B0A8; color: #8E2A20; border-radius: 12px; padding: .7rem .9rem; font-weight: 700; margin: 0 0 1rem; }
`;
export function ensureStyle() {
    if (typeof document === 'undefined' || document.getElementById('tm-field-err-style')) return;
    const s = document.createElement('style');
    s.id = 'tm-field-err-style';
    s.textContent = STYLE;
    document.head.appendChild(s);
}

const isGroup = (el) => !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);

/** رسالة خطأ لحقل. after: العنصر اللي الرسالة تتحط بعده (افتراضيًا الحقل نفسه) */
export function setFieldError(el, msg, { after = null } = {}) {
    if (!el) return null;
    ensureStyle();
    clearFieldError(el);
    const id = `tm-ferr-${++seq}`;
    const p = document.createElement('p');
    p.className = 'tm-field-err';
    p.id = id;
    p.setAttribute('role', 'alert');
    p.textContent = msg;
    (after || el).insertAdjacentElement('afterend', p);
    el.classList.add(isGroup(el) ? 'tm-invalid-group' : 'tm-invalid');
    el.setAttribute('aria-invalid', 'true');
    const prev = (el.getAttribute('aria-describedby') || '').split(/\s+/).filter((x) => x && !x.startsWith('tm-ferr-'));
    el.setAttribute('aria-describedby', [...prev, id].join(' '));
    el.__tmErr = p;
    const off = () => clearFieldError(el);
    el.__tmOff = off;
    el.addEventListener('input', off, { once: true });
    el.addEventListener('change', off, { once: true });
    if (isGroup(el)) el.addEventListener('click', off, { once: true });
    return p;
}

export function clearFieldError(el) {
    if (!el) return;
    if (el.__tmErr) { el.__tmErr.remove(); el.__tmErr = null; }
    if (el.__tmOff) { el.removeEventListener('input', el.__tmOff); el.removeEventListener('change', el.__tmOff); el.removeEventListener('click', el.__tmOff); el.__tmOff = null; }
    el.classList.remove('tm-invalid', 'tm-invalid-group');
    el.removeAttribute('aria-invalid');
    const rest = (el.getAttribute('aria-describedby') || '').split(/\s+/).filter((x) => x && !x.startsWith('tm-ferr-'));
    if (rest.length) el.setAttribute('aria-describedby', rest.join(' ')); else el.removeAttribute('aria-describedby');
}

export function summaryText(count) {
    return count === 1 ? 'ناقص حقل واحد — فوقه علامة حمرا' : `ناقص ${count} حقول — فوقهم علامة حمرا`;
}

/** ملخص فوق الفورم (بيظهر بس لو أكتر من حقل) */
export function showSummary(form, count) {
    if (!form) return;
    ensureStyle();
    let box = form.querySelector(':scope > .tm-err-summary');
    if (count < 2) { if (box) box.remove(); return; }
    if (!box) {
        box = document.createElement('div');
        box.className = 'tm-err-summary';
        box.setAttribute('role', 'alert');
        form.prepend(box);
    }
    box.textContent = summaryText(count);
}
export function clearSummary(form) {
    const box = form && form.querySelector(':scope > .tm-err-summary');
    if (box) box.remove();
}

/** أول حقل غلط: في نص الشاشة + فوكس */
export function focusField(el) {
    if (!el) return;
    try { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { el.scrollIntoView(); }
    const target = isGroup(el) ? (el.querySelector('button, input, [tabindex]') || el) : el;
    if (target === el && isGroup(el) && !el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
    setTimeout(() => { try { target.focus({ preventScroll: true }); } catch (e) { /* تجاهل */ } }, 50);
}
