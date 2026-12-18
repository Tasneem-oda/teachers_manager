/**
 * num-input.js — v106: خانات الأرقام بتقبل الأرقام العربي (٤٥) على كل المتصفحات
 * ------------------------------------------------------------------
 * input type="number" بيرفض الأرقام العربي/الفارسي بصمت (الخانة بتفضل فاضية)، وكيبوردات كتير في مصر
 * بتكتبها افتراضيًا. أول ما المدرس يدخل أي خانة أرقام بنحوّلها type="text" بكيبورد أرقام (inputmode)
 * وبنحوّل ٠-٩ ← 0-9 وهو بيكتب. الكود اللي بيقرا .value مش محتاج يتغيّر.
 * بيتشغّل مرة واحدة من utils.js (كل صفحات البرنامج بتستورده).
 */
// (نفس toLatinDigits في utils.js — مكررة هنا عشان utils.js هو اللي بيستورد الملف ده)
const toLatinDigits = (s) => String(s == null ? '' : s)
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0));

const DECIMAL_SEP = /[\u066B\u060C,]/g;   // ٫ و، و, ← .

function upgrade(input) {
    if (input.dataset.tmNum) return;
    const decimal = input.getAttribute('inputmode') === 'decimal' || input.step === 'any' || /\./.test(input.step || '');
    input.dataset.tmNum = decimal ? 'decimal' : 'int';
    if (!input.getAttribute('inputmode')) input.setAttribute('inputmode', decimal ? 'decimal' : 'numeric');
    input.setAttribute('autocomplete', 'off');
    input.type = 'text';
}

function normalize(input) {
    const raw = input.value;
    let v = toLatinDigits(raw);
    v = input.dataset.tmNum === 'decimal' ? v.replace(DECIMAL_SEP, '.').replace(/[^\d.-]/g, '') : v.replace(/[^\d-]/g, '');
    if (v !== raw) {
        const pos = input.selectionStart;
        input.value = v;
        try { if (pos != null) input.setSelectionRange(Math.min(pos, v.length), Math.min(pos, v.length)); } catch (e) { /* تجاهل */ }
    }
}

export function installNumericInputs(doc = document) {
    if (!doc || doc.__tmNumInputs) return;
    doc.__tmNumInputs = true;
    // قبل ما الكيبورد يفتح (focusin/pointerdown) عشان أول رقم مايضيعش
    const onEnter = (e) => { const t = e.target; if (t && t.tagName === 'INPUT' && t.type === 'number') upgrade(t); };
    doc.addEventListener('pointerdown', onEnter, true);
    doc.addEventListener('focusin', onEnter, true);
    doc.addEventListener('input', (e) => { const t = e.target; if (t && t.dataset && t.dataset.tmNum) normalize(t); }, true);
}

if (typeof document !== 'undefined') installNumericInputs();
