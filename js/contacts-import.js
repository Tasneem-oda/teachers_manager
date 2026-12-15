/**
 * contacts-import.js — v92: إضافة الطلاب من جهات الاتصال مرة واحدة
 * ------------------------------------------------------------------
 * - أندرويد (Chrome): بنفتح جهات اتصال الموبايل نفسها ويختار منها كذا واحد (Contact Picker API).
 * - آيفون / الكمبيوتر / أي متصفح مابيدعمهاش: ملف جهات اتصال (.vcf) — الآيفون بيصدّره من تطبيق جهات الاتصال
 *   («مشاركة جهة الاتصال») وجوجل من contacts.google.com ← تصدير ← vCard.
 * الناتج سطور «الاسم الرقم» بتتحط في خانة الإضافة الجماعية الموجودة (نفس الحفظ ونفس حدود الباقة).
 * مفيش أي جهة اتصال بتتبعت لأي مكان غير اللي المدرس يختاره ويدوس «إضافة».
 */

const MAX = 50;

export function pickerSupported() {
    try { return 'contacts' in navigator && 'select' in navigator.contacts && typeof window.ContactsManager !== 'undefined'; } catch (e) { return false; }
}

const AR_DIGITS = /[٠-٩۰-۹]/g;
const toLatin = (s) => String(s || '').replace(AR_DIGITS, (d) => String((d.charCodeAt(0) & 0xF) % 10));

/** رقم نضيف (أرقام و+ بس) — أو '' لو مش رقم موبايل معقول */
export function cleanPhone(raw) {
    let p = toLatin(raw).replace(/[^\d+]/g, '');
    if (p.startsWith('00')) p = `+${p.slice(2)}`;
    const digits = p.replace(/\D/g, '');
    return digits.length >= 7 && digits.length <= 15 ? p : '';
}

/** اسم آمن (من غير رموز HTML ولا مسافات زيادة) */
export function cleanName(raw) {
    return String(raw || '').replace(/[‎‏‪-‮]/g, '').replace(/<[^>]*>/g, ' ').replace(/[<>]/g, '')
        .replace(/\s+/g, ' ').trim().slice(0, 120);
}

function decodeQP(str, charset) {
    const bytes = [];
    const s = str.replace(/=\r?\n/g, '');
    for (let i = 0; i < s.length; i++) {
        if (s[i] === '=' && /^[0-9A-F]{2}$/i.test(s.substr(i + 1, 2))) { bytes.push(parseInt(s.substr(i + 1, 2), 16)); i += 2; }
        else bytes.push(s.charCodeAt(i) & 0xFF);
    }
    try { return new TextDecoder(/utf-?8/i.test(charset || 'utf-8') ? 'utf-8' : charset).decode(new Uint8Array(bytes)); } catch (e) { return str; }
}

/**
 * قراءة ملف vCard (.vcf) — يدعم: كذا جهة اتصال في ملف واحد، السطور المكسورة (folding)،
 * أسماء Quoted-Printable (أندرويد بيصدّر العربي كده)، و vCard 2.1 / 3.0 / 4.0.
 * @returns {{name:string, phone:string}[]}
 */
export function parseVcf(text) {
    const out = [];
    const unfolded = String(text || '').replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '');   // RFC 6350 folding
    // QP soft line breaks (vCard 2.1): السطر بيخلص بـ = ويكمّل في اللي بعده
    const lines = unfolded.replace(/=\n/g, '').split('\n');
    let cur = null;
    for (const line of lines) {
        if (/^BEGIN:VCARD/i.test(line)) { cur = { fn: '', n: '', tels: [] }; continue; }
        if (/^END:VCARD/i.test(line)) {
            if (cur) {
                const name = cleanName(cur.fn || cur.n);
                const phone = cur.tels.map(cleanPhone).find(Boolean) || '';
                if (name) out.push({ name, phone });
            }
            cur = null;
            continue;
        }
        if (!cur) continue;
        const idx = line.indexOf(':');
        if (idx < 0) continue;
        const head = line.slice(0, idx);
        let val = line.slice(idx + 1);
        const prop = head.split(';')[0].replace(/^item\d+\./i, '').toUpperCase();
        if (/ENCODING=QUOTED-PRINTABLE/i.test(head)) {
            const cs = (head.match(/CHARSET=([^;:]+)/i) || [])[1];
            val = decodeQP(val, cs);
        }
        val = val.replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\n/gi, ' ');
        if (prop === 'FN') cur.fn = val;
        else if (prop === 'N') cur.n = val.split(';').filter(Boolean).reverse().join(' ');
        else if (prop === 'TEL') cur.tels.push(val);
    }
    return out;
}

/** من جهات اتصال الموبايل (لازم من ضغطة المدرس نفسها) */
export async function pickFromDevice() {
    const res = await navigator.contacts.select(['name', 'tel'], { multiple: true });
    return (res || []).map((c) => ({
        name: cleanName((c.name || [])[0] || ''),
        phone: (c.tel || []).map(cleanPhone).find(Boolean) || ''
    })).filter((c) => c.name);
}

/** ملف .vcf من المدرس */
export function pickVcfFile() {
    return new Promise((resolve, reject) => {
        const inp = document.createElement('input');
        inp.type = 'file';
        inp.accept = '.vcf,text/vcard,text/x-vcard';
        inp.style.display = 'none';
        inp.addEventListener('change', async () => {
            const f = inp.files && inp.files[0];
            inp.remove();
            if (!f) { resolve([]); return; }
            if (f.size > 5 * 1024 * 1024) { reject(new Error('الملف كبير قوي (أكتر من 5 ميجا).')); return; }
            try { resolve(parseVcf(await f.text())); } catch (e) { reject(new Error('مقدرناش نقرا الملف ده. اتأكد إنه ملف جهات اتصال (.vcf).')); }
        }, { once: true });
        document.body.appendChild(inp);
        inp.click();
    });
}

/**
 * دمج المختارين مع اللي مكتوب في الخانة: مفيش تكرار (بالرقم أو بالاسم لو مفيش رقم)،
 * ومن غير الطلاب الموجودين قبل كده. بيرجّع السطور الجديدة + عدد اللي اتشالوا.
 */
export function mergeContacts(picked, { existing = [], currentText = '' } = {}) {
    const norm = (p) => cleanPhone(p).replace(/\D/g, '').slice(-9);
    const seenPhones = new Set();
    const seenNames = new Set();
    existing.forEach((s) => {
        const p = norm(s.phone || s.guardian_phone || '');
        if (p) seenPhones.add(p);
        if (s.name) seenNames.add(cleanName(s.name).toLowerCase());
    });
    String(currentText || '').split('\n').forEach((l) => {
        const m = l.match(/(\+?\d[\d\s-]{6,})\s*$/);
        if (m) seenPhones.add(norm(m[1]));
        const n = cleanName(m ? l.slice(0, m.index) : l).toLowerCase();
        if (n) seenNames.add(n);
    });
    const lines = [];
    let dup = 0;
    for (const c of picked) {
        const p = norm(c.phone);
        const n = c.name.toLowerCase();
        if ((p && seenPhones.has(p)) || (!p && seenNames.has(n))) { dup++; continue; }
        if (p) seenPhones.add(p);
        seenNames.add(n);
        lines.push(`${c.name}${c.phone ? ` ${c.phone}` : ''}`);
    }
    return { lines, dup, overMax: lines.length > MAX };
}
