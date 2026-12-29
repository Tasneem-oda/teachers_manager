/**
 * v43: تحويل تقرير الطالب/المجموعة لصورة (بلوجو البرنامج) قبل الإرسال
 * - الرسم على canvas يدوي (من غير مكتبات): عربي من اليمين للشمال مع لف السطور
 * - مشاركة الصورة (واتساب أو غيره) من الموبايل، أو تحميل/نسخ على الكمبيوتر
 */
import { icon } from './icons.js?v=130';
import { APP_TZ } from './server-time.js?v=130';
import { ErrorHandler } from './utils.js?v=130';
import { isStarterCached, proOnly } from './plan.js?v=130';

const W = 1080;
const PAD = 64;
const LOGO_SRC = 'assets/icons/icon-512.png';
const EMOJI_RE = /^(\p{Extended_Pictographic}|\p{Regional_Indicator})(️|‍\p{Extended_Pictographic}|\p{Emoji_Modifier})*/u;

function cssVar(name, fb) {
    try { const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim(); return v || fb; } catch (e) { return fb; }
}
function fontFamily() {
    try { return getComputedStyle(document.body).fontFamily || "'IBM Plex Sans Arabic', Tahoma, Arial, sans-serif"; } catch (e) { return 'Tahoma, Arial, sans-serif'; }
}
function loadImg(src) {
    return new Promise((res) => {
        const im = new Image();
        im.onload = () => res(im);
        im.onerror = () => res(null);
        im.src = src;
    });
}
/** حدود اللوجو الفعلية جوه الأيقونة (الأيقونة فيها مساحة بيضا كبيرة حواليه) */
function logoBox(img) {
    const full = { sx: 0, sy: 0, sw: img.naturalWidth, sh: img.naturalHeight };
    try {
        const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
        const x = c.getContext('2d'); x.drawImage(img, 0, 0);
        const d = x.getImageData(0, 0, c.width, c.height).data;
        let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
        for (let y = 0; y < c.height; y += 2) for (let i = 0; i < c.width; i += 2) {
            const k = (y * c.width + i) * 4;
            if (d[k + 3] > 40 && (d[k] < 200 || d[k + 1] < 200 || d[k + 2] < 200)) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        }
        if (x1 < 0) return full;
        const pad = 6;
        return { sx: Math.max(0, x0 - pad), sy: Math.max(0, y0 - pad), sw: Math.min(c.width, x1 + pad) - Math.max(0, x0 - pad), sh: Math.min(c.height, y1 + pad) - Math.max(0, y0 - pad) };
    } catch (e) { return full; }
}
function drawLogo(ctx, img, box, x, y, maxW, maxH) {
    const k = Math.min(maxW / box.sw, maxH / box.sh);
    const w = box.sw * k, h = box.sh * k;
    ctx.drawImage(img, box.sx, box.sy, box.sw, box.sh, x + (maxW - w) / 2, y + (maxH - h) / 2, w, h);
    return w;
}
export function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

/** يستنى خط البرنامج يتحمّل (وإلا الصورة بتترسم بخط الجهاز) ← قائمة الخطوط للرسم */
export async function imageFonts() {
    const FAM = "'IBM Plex Sans Arabic'";
    try {
        if (document.fonts && document.fonts.load) await Promise.all(['400', '500', '600', '700', '800'].map((w) => document.fonts.load(`${w} 32px ${FAM}`, 'تقرير الحصة 123')));
        if (document.fonts && document.fonts.ready) await document.fonts.ready;
    } catch (e) { /* تجاهل */ }
    return `${FAM}, ${fontFamily()}`;
}

/** لف السطر على عرض معيّن (كلمة كلمة، والكلمة الطويلة جدًا (رابط) بتتقسم حروف) */
export function wrap(ctx, text, maxW) {
    const out = [];
    const words = String(text).split(/\s+/).filter(Boolean);
    let line = '';
    for (const w of words) {
        const t = line ? `${line} ${w}` : w;
        if (ctx.measureText(t).width <= maxW) { line = t; continue; }
        if (line) out.push(line);
        if (ctx.measureText(w).width <= maxW) { line = w; continue; }
        let part = '';
        for (const ch of w) {
            if (ctx.measureText(part + ch).width > maxW && part) { out.push(part); part = ch; } else part += ch;
        }
        line = part;
    }
    if (line) out.push(line);
    return out.length ? out : [''];
}

/**
 * يقسّم نص التقرير لأجزاء: تحية، عنوان، صفوف (إيموجي + نص)، سطور فرعية، وتوقيع
 */
export function parseReport(text) {
    const raw = String(text || '').replace(/\r/g, '').split('\n');
    const rows = [];
    let signature = '';
    for (let i = 0; i < raw.length; i++) {
        const line = raw[i];
        const t = line.trim();
        if (!t) { rows.push({ kind: 'gap' }); continue; }
        if (/^—\s*من خلال/.test(t)) {
            signature = [t.replace(/^—\s*/, ''), (raw[i + 1] || '').trim()].filter(Boolean).join(' · ');
            i++;
            continue;
        }
        const clean = t.replace(/(^|\s)\*([^*\n]+)\*(?=\s|$)/g, '$1$2').replace(/(^|\s)_([^_\n]+)_(?=\s|$)/g, '$1$2');
        const sub = /^\s{2,}|^[←•\-–·]/.test(line) && !EMOJI_RE.test(t);
        const m = EMOJI_RE.exec(clean);
        const prev = rows[rows.length - 1];
        if (sub && prev && prev.kind === 'row') (prev.subs = prev.subs || []).push(clean.replace(/^[•\-–·]\s*/, ''));
        else if (sub) rows.push({ kind: 'sub', text: clean.replace(/^[•\-–·]\s*/, '') });
        else if (m) rows.push({ kind: 'row', emoji: m[0], text: clean.slice(m[0].length).trim() });
        else rows.push({ kind: 'text', text: clean });
    }
    while (rows.length && rows[0].kind === 'gap') rows.shift();
    while (rows.length && rows[rows.length - 1].kind === 'gap') rows.pop();
    // أول صف بإيموجي 📋 (أو أول سطر بعد التحية) = العنوان
    const hi = rows.findIndex((r) => r.kind === 'row' && /📋|📊|📅|🗓/.test(r.emoji));
    let heading = null;
    if (hi >= 0 && hi <= 2) { heading = rows[hi]; rows.splice(hi, 1); }
    let greeting = null;
    if (rows[0] && rows[0].kind === 'text' && /السلام|أهلا|مرحب/.test(rows[0].text)) greeting = rows.shift();
    else if (rows[0] && rows[0].kind === 'row' && /السلام/.test(rows[0].text)) { const g = rows.shift(); greeting = { kind: 'text', text: `${g.text} ${g.emoji}` }; }
    return { greeting, heading, rows, signature };
}

/**
 * يرسم التقرير على canvas ويرجّع Blob (PNG) — تصميم نضيف: هيدر بنفسجي، كارت أبيض،
 * كل بند في صندوق (إيموجي + عنوان + قيمة)، البنود القصيرة جنب بعض، والمستوى في كروت صغيرة
 * @param {string} text نص التقرير (نفس اللي هيتبعت واتساب)
 * @param {{title?:string}} o
 */
export async function renderReportImage(text, { title = 'تقرير' } = {}) {
    const ff = await imageFonts();
    const EF = "'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji'";
    const F = (w, sz) => `${w} ${sz}px ${ff}`;
    const FE = (sz) => `${sz}px ${EF}, ${ff}`;
    const C = { ink: '#2B2238', label: '#4B3A5A', soft: '#8B8197', box: '#F5F2FA', line: '#ECE7F2', chip: '#FFFFFF', chipBorder: '#E4DCEF', tint: '#F0EAF8', accent: cssVar('--primary', '#4B3A5A') };
    const p = parseReport(text);

    // ---- تجهيز البنود
    const rows = [];
    let closing = null;
    const stray = [];
    for (const r of p.rows) {
        if (r.kind === 'gap') continue;
        const txt = r.kind === 'row' ? r.text : r.text;
        if (/^مع تحياتي/.test(txt)) { closing = { text: txt, emoji: r.emoji || '' }; continue; }
        if (r.kind !== 'row') { stray.push(r.text); continue; }
        const k = r.text.indexOf(':');
        const label = k > 0 && k < 42 ? r.text.slice(0, k).trim() : '';
        const value = label ? r.text.slice(k + 1).trim() : r.text;
        // "الحفظ: ممتاز · التلاوة: جيد" → كروت صغيرة
        let chips = null;
        const parts = value.split(/\s+·\s+/);
        if (parts.length > 1 && parts.every((x) => /^[^:]{1,24}:\s*\S/.test(x))) chips = parts.map((x) => { const i = x.indexOf(':'); return { k: x.slice(0, i).trim(), v: x.slice(i + 1).trim() }; });
        rows.push({ emoji: r.emoji, label: label || '', value: chips ? '' : value, chips, subs: r.subs || [] });
    }

    const m = document.createElement('canvas').getContext('2d');
    m.direction = 'rtl';
    const CARD_X = 52, CARD_W = W - CARD_X * 2, IN = 56;
    const CX0 = CARD_X + IN, CX1 = CARD_X + CARD_W - IN, CW = CX1 - CX0;   // محتوى الكارت
    const BP = 34;                     // padding الصندوق
    const GAP = 22;
    const HALF = (CW - GAP) / 2;
    const LBL = F(700, 30), VAL = F(700, 34), SUB = F(500, 31);

    // البنود القصيرة (رقم الحصة / التاريخ) بتتحط جنب بعض
    const isShort = (r) => {
        if (r.chips || r.subs.length || !r.label) return false;
        m.font = LBL; if (m.measureText(r.label).width + 46 > HALF - BP * 2) return false;
        m.font = VAL; return m.measureText(r.value).width <= HALF - BP * 2;
    };
    const blocks = [];
    for (let i = 0; i < rows.length; i++) {
        if (isShort(rows[i]) && rows[i + 1] && isShort(rows[i + 1])) { blocks.push({ kind: 'pair', a: rows[i], b: rows[i + 1] }); i++; }
        else blocks.push({ kind: 'row', r: rows[i] });
    }
    // قياس كل بند
    const CHIP_H = 132, CHIP_GAP = 18;
    const rowLayout = (r, w) => {
        const tw = w - BP * 2;
        m.font = LBL; const labelLines = r.label ? wrap(m, r.label, tw - 46) : [];
        m.font = VAL; const valLines = r.value ? wrap(m, r.value, tw) : [];
        m.font = SUB; const subLines = r.subs.flatMap((x) => wrap(m, x, tw - 30).map((l, j) => ({ l, dot: j === 0 })));
        let chipRows = [];
        if (r.chips) { const per = r.chips.length === 4 ? 2 : Math.min(3, r.chips.length); for (let i = 0; i < r.chips.length; i += per) chipRows.push(r.chips.slice(i, i + per)); }
        let h = BP;
        if (labelLines.length) h += labelLines.length * 44;
        if (valLines.length) h += (labelLines.length ? 12 : 0) + valLines.length * 52;
        if (subLines.length) h += 10 + subLines.length * 46;
        if (chipRows.length) h += 22 + chipRows.length * CHIP_H + (chipRows.length - 1) * CHIP_GAP;
        h += BP - 6;
        return { labelLines, valLines, subLines, chipRows, h: Math.max(h, 118) };
    };

    const HEAD_H = 330, CARD_Y = 228;
    let y = CARD_Y + 66;
    // العنوان
    const hd = p.heading || { emoji: '📋', text: title };
    m.font = F(800, 50); const hdLines = wrap(m, hd.text, CW - 96);
    const hdH = Math.max(80, hdLines.length * 64);
    y += hdH + 22;
    let grLines = [];
    if (p.greeting) { m.font = F(400, 36); grLines = wrap(m, p.greeting.text, CW - 30); y += grLines.length * 50 + 18; }
    y += 30;   // الخط الفاصل
    const laid = blocks.map((bk) => {
        if (bk.kind === 'pair') { const la = rowLayout(bk.a, HALF), lb = rowLayout(bk.b, HALF); const h = Math.max(la.h, lb.h); y += h + GAP; return { ...bk, la, lb, h }; }
        const l = rowLayout(bk.r, CW); y += l.h + GAP; return { ...bk, l, h: l.h };
    });
    let strayLines = [];
    if (stray.length) { m.font = F(500, 32); strayLines = stray.flatMap((t) => wrap(m, t, CW)); y += strayLines.length * 48 + 10; }
    if (closing) y += 80;
    const CARD_H = y - CARD_Y + 40;
    const H = CARD_Y + CARD_H + 150;

    // ---- الرسم
    const scale = 1.5;
    const cv = document.createElement('canvas');
    cv.width = Math.round(W * scale); cv.height = Math.round(H * scale);
    const ctx = cv.getContext('2d');
    ctx.scale(scale, scale);
    ctx.direction = 'rtl';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';

    // الخلفية
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#FBF9FC'); bg.addColorStop(1, '#FAF6F0');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    // الهيدر
    const hg = ctx.createLinearGradient(0, HEAD_H, W, 0);
    hg.addColorStop(0, '#553B7A'); hg.addColorStop(1, '#7C5E9F');
    ctx.fillStyle = hg;
    roundRect(ctx, 0, -80, W, HEAD_H + 80, 70); ctx.fill();
    ctx.save(); roundRect(ctx, 0, -80, W, HEAD_H + 80, 70); ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,.07)';
    ctx.beginPath(); ctx.arc(230, 10, 330, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.05)';
    ctx.beginPath(); ctx.arc(230, 10, 200, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // اللوجو: قبعة التخرج (أيقونة البرنامج) في مربع أبيض
    const LX = 60, LY = 58, LS = 108;
    ctx.save(); ctx.shadowColor = 'rgba(30,15,50,.25)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8;
    ctx.fillStyle = '#fff'; roundRect(ctx, LX, LY, LS, LS, 30); ctx.fill(); ctx.restore();
    ctx.save();
    ctx.translate(LX + LS / 2 - 26, LY + LS / 2 - 27); ctx.scale(52 / 24, 52 / 24);
    ctx.strokeStyle = '#5A4080'; ctx.lineWidth = 1.7; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ['M2.5 9.5 12 5l9.5 4.5-9.5 4.5-9.5-4.5Z', 'M6.5 11.6v4.4c0 1.4 2.4 2.5 5.5 2.5s5.5-1.1 5.5-2.5v-4.4', 'M21.5 9.5v5.3'].forEach((d) => ctx.stroke(new Path2D(d)));
    ctx.restore();
    // العنوان والتاريخ
    const TR = W - 64;
    ctx.fillStyle = '#fff'; ctx.font = F(800, 74);
    ctx.fillText(title, TR, 108, TR - LX - LS - 40);
    let today = '';
    try { today = new Date().toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', timeZone: APP_TZ }); } catch (e) { today = ''; }
    ctx.globalAlpha = 0.88; ctx.font = F(400, 34);
    ctx.fillText(today, TR, 184);
    ctx.globalAlpha = 1;

    // الكارت
    ctx.save(); ctx.shadowColor = 'rgba(60,40,90,.12)'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 18;
    ctx.fillStyle = '#fff'; roundRect(ctx, CARD_X, CARD_Y, CARD_W, CARD_H, 44); ctx.fill(); ctx.restore();

    y = CARD_Y + 66;
    // عنوان التقرير: إيموجي في مربع فاتح + العنوان
    const CH = 72;
    ctx.fillStyle = C.tint; roundRect(ctx, CX1 - CH, y, CH, CH, 20); ctx.fill();
    ctx.save(); ctx.textAlign = 'center'; ctx.font = FE(36); ctx.fillStyle = '#000'; ctx.fillText(hd.emoji || '📋', CX1 - CH / 2, y + CH / 2 + 2); ctx.restore();
    ctx.fillStyle = C.ink; ctx.font = F(800, 50);
    hdLines.forEach((l, i) => ctx.fillText(l, CX1 - CH - 26, y + 36 + i * 64));
    y += hdH + 22;
    if (grLines.length) {
        ctx.fillStyle = '#C8B9DD'; ctx.beginPath(); ctx.arc(CX1 - 6, y + 22, 6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = C.soft; ctx.font = F(400, 36);
        grLines.forEach((l, i) => ctx.fillText(l, CX1 - 26, y + 22 + i * 50));
        y += grLines.length * 50 + 18;
    }
    ctx.strokeStyle = C.line; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(CX0, y + 6); ctx.lineTo(CX1, y + 6); ctx.stroke();
    y += 30;

    const drawRow = (r, l, x, w, h) => {
        ctx.fillStyle = C.box; roundRect(ctx, x, y, w, h, 28); ctx.fill();
        const R = x + w - BP;
        let ty = y + BP + 20;
        if (l.labelLines.length) {
            ctx.save(); ctx.textAlign = 'center'; ctx.font = FE(28); ctx.fillStyle = '#000'; ctx.fillText(r.emoji, R - 16, ty + 1); ctx.restore();
            ctx.fillStyle = C.label; ctx.font = LBL;
            l.labelLines.forEach((t, i) => ctx.fillText(t, R - 46, ty + i * 44));
            ty += l.labelLines.length * 44 + 12;
        } else if (r.emoji) {
            ctx.save(); ctx.textAlign = 'center'; ctx.font = FE(28); ctx.fillStyle = '#000'; ctx.fillText(r.emoji, R - 16, ty + 4); ctx.restore();
        }
        if (l.valLines.length) {
            ctx.fillStyle = C.ink; ctx.font = VAL;
            l.valLines.forEach((t, i) => ctx.fillText(t, l.labelLines.length ? R : R - 46, ty + 6 + i * 52));
            ty += l.valLines.length * 52;
        }
        if (l.subLines.length) {
            ty += 10;
            ctx.font = SUB;
            l.subLines.forEach((s, i) => {
                if (s.dot) { ctx.fillStyle = '#B9A8D2'; ctx.beginPath(); ctx.arc(R - 8, ty + 4 + i * 46, 5, 0, Math.PI * 2); ctx.fill(); }
                ctx.fillStyle = '#3E3449'; ctx.fillText(s.l, R - 30, ty + 4 + i * 46);
            });
            ty += l.subLines.length * 46;
        }
        if (l.chipRows.length) {
            ty += 22 - 20;
            l.chipRows.forEach((cr, ri) => {
                const n = cr.length, cw = (w - BP * 2 - (n - 1) * CHIP_GAP) / n;
                const cy = ty + ri * (CHIP_H + CHIP_GAP);
                cr.forEach((c, ci) => {
                    const cx = x + w - BP - (ci + 1) * cw - ci * CHIP_GAP;
                    ctx.fillStyle = C.chip; roundRect(ctx, cx, cy, cw, CHIP_H, 22); ctx.fill();
                    ctx.strokeStyle = C.chipBorder; ctx.lineWidth = 2; roundRect(ctx, cx + 1, cy + 1, cw - 2, CHIP_H - 2, 21); ctx.stroke();
                    ctx.save(); ctx.textAlign = 'center';
                    ctx.fillStyle = C.soft; ctx.font = F(500, 28); ctx.fillText(c.k, cx + cw / 2, cy + 44, cw - 20);
                    ctx.fillStyle = C.ink; ctx.font = F(800, 34); ctx.fillText(c.v, cx + cw / 2, cy + 94, cw - 20);
                    ctx.restore();
                });
            });
        }
    };
    for (const bk of laid) {
        if (bk.kind === 'pair') {
            drawRow(bk.a, bk.la, CX1 - HALF, HALF, bk.h);
            drawRow(bk.b, bk.lb, CX0, HALF, bk.h);
        } else drawRow(bk.r, bk.l, CX0, CW, bk.h);
        y += bk.h + GAP;
    }
    if (strayLines.length) {
        ctx.fillStyle = C.ink; ctx.font = F(500, 32);
        strayLines.forEach((t, i) => ctx.fillText(t, CX1, y + 20 + i * 48));
        y += strayLines.length * 48 + 10;
    }
    if (closing) {
        const ct = closing.text.replace(EMOJI_RE, '').trim();
        const em = (closing.text.match(/(\p{Extended_Pictographic})️?\s*$/u) || [])[1] || closing.emoji || '🌷';
        const plain = ct.replace(/\s*(\p{Extended_Pictographic})️?\s*$/u, '');
        ctx.save(); ctx.textAlign = 'center'; ctx.font = FE(32); ctx.fillStyle = '#000'; ctx.fillText(em, CX1 - 18, y + 42); ctx.restore();
        ctx.fillStyle = C.ink; ctx.font = F(800, 40); ctx.fillText(plain, CX1 - 54, y + 40);
    }

    // الفوتر
    ctx.textAlign = 'center';
    ctx.fillStyle = '#A99FB4'; ctx.font = F(500, 30);
    ctx.fillText(p.signature ? p.signature.replace(/^من خلال\s*/, '').replace(/\/?\?ref=\w+/, '') : 'Teachers Manager', W / 2, H - 76, W - 160);

    return await new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('تعذّر تجهيز الصورة'))), 'image/png'));
}

function canShareFiles(file) {
    try { return !!(navigator.canShare && navigator.share && navigator.canShare({ files: [file] })); } catch (e) { return false; }
}

/**
 * التقرير كصورة (الباقة الاحترافية)
 * @param {string} text
 * @param {{title?:string, fileName?:string, waHref?:string, event?:string, caption?:string}} o
 */
export async function openReportImage(text, { title = 'تقرير', fileName = 'تقرير', ...o } = {}) {
    // v44: التقرير كصورة في الباقة الاحترافية (التقرير النص متاح للكل)
    if (isStarterCached()) { proOnly('التقرير كصورة'); return; }
    if (!String(text || '').trim()) { ErrorHandler.showError('مفيش نص في التقرير لسه.'); return; }
    await openImagePreview({ title, fileName, ...o, render: () => renderReportImage(text, { title }) });
}

/**
 * نافذة معاينة أي صورة: مشاركة (واتساب وغيره) / تحميل / نسخ
 * @param {{render:() => Promise<Blob>, heading?:string, title?:string, fileName?:string, waHref?:string, event?:string, caption?:string, failText?:string, shareLabel?:string, shareHint?:string, copyHint?:string}} o
 */
export async function openImagePreview({
    render, heading = 'التقرير كصورة', title = '', fileName = 'صورة', waHref = '', event = 'report_image', caption = '',
    failText = 'مقدرناش نجهّز الصورة. ابعت التقرير نص عادي.', shareLabel = 'ابعت الصورة',
    shareHint = 'اضغط "ابعت الصورة" واختار واتساب وبعدين ولي الأمر أو الجروب.', copyHint = ''
}) {
    const ov = document.createElement('div');
    ov.className = 'modal active rpi-modal';
    ov.innerHTML = `<div class="modal-content rpi-box" role="dialog" aria-modal="true" aria-label="${heading}">
        <button type="button" class="bm-close" aria-label="إغلاق">${icon('x', { size: 18 })}</button>
        <h2 class="bm-title">${heading}</h2>
        <div class="rpi-prev"><div class="rpi-wait">بنجهّز الصورة...</div></div>
        <p class="rpi-full" hidden>${icon('search', { size: 13 })} دي الصورة كاملة زي ما هتتبعت — اضغط عليها تكبّرها</p>
        <p class="bm-hint rpi-hint"></p>
        ${caption ? `<div class="rpi-cap"><p>${icon('link', { size: 14 })} <b>رابط متابعة الطالب</b> هيتبعت مع الصورة كرسالة عشان ولي الأمر يقدر يضغط عليه:</p>
            <code dir="ltr">${String(caption.split('\n').pop()).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))}</code>
            <button type="button" class="btn btn-sm btn-ghost" data-rpi="caplink">${icon('copy', { size: 14 })} انسخ الرابط</button></div>` : ''}
        <div class="bm-buttons rpi-acts" hidden>
            <button type="button" class="btn bm-wa" data-rpi="share" hidden>${icon('share', { size: 16 })} ${shareLabel}</button>
            <button type="button" class="btn btn-ghost" data-rpi="copy" hidden>${icon('copy', { size: 15 })} انسخ الصورة</button>
            <button type="button" class="btn btn-ghost" data-rpi="dl">${icon('download', { size: 15 })} حمّل الصورة</button>
            ${waHref ? `<a class="btn btn-ghost" data-rpi="wa" target="_blank" rel="noopener" href="${waHref.replace(/"/g, '&quot;')}">${icon('messageCircle', { size: 15 })} <span>افتح واتساب</span></a>` : ''}
        </div>
    </div>`;
    const close = () => { ov.remove(); document.removeEventListener('keydown', onKey, true); if (url) URL.revokeObjectURL(url); };
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    document.addEventListener('keydown', onKey, true);
    ov.addEventListener('mousedown', (e) => { if (e.target === ov) close(); });
    ov.querySelector('.bm-close').addEventListener('click', close);
    document.body.appendChild(ov);

    let url = '';
    let blob;
    try { blob = await render(); } catch (e) {
        ov.querySelector('.rpi-prev').innerHTML = `<div class="rpi-wait">${failText}</div>`;
        return;
    }
    if (!ov.isConnected) return;
    const safe = String(fileName).replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60) || 'صورة';
    const file = new File([blob], `${safe}.png`, { type: 'image/png' });
    url = URL.createObjectURL(blob);
    // v94: المعاينة بتعرض التقرير كله (مش جزء منه): الصورة بتتصغّر لحد ما تبان كاملة، والضغط عليها يكبّرها
    const prev = ov.querySelector('.rpi-prev');
    prev.innerHTML = `<img src="${url}" alt="معاينة ${heading} (كاملة)" title="اضغط للتكبير">`;
    prev.querySelector('img').addEventListener('click', () => prev.classList.toggle('zoom'));
    ov.querySelector('.rpi-full').hidden = false;
    const share = canShareFiles(file);
    const copy = !!(window.ClipboardItem && navigator.clipboard && navigator.clipboard.write);
    ov.querySelector('[data-rpi="share"]').hidden = !share;
    // v94: زرار واتساب كان بيفتح المحادثة بالرابط بس (من غير الصورة). دلوقتي:
    //  - الموبايل اللي بيقدر يشارك ملفات: «ابعت الصورة» بيبعت الصورة كاملة + الرابط، فمش محتاجين زرار تاني
    //  - غير كده: الزرار بينسخ الصورة (أو يحمّلها) الأول وبعدين يفتح واتساب عشان تلصقها/ترفعها
    const waBtn = ov.querySelector('[data-rpi="wa"]');
    if (waBtn) {
        if (share) waBtn.hidden = true;
        else waBtn.querySelector('span').textContent = copy ? 'انسخ الصورة وافتح واتساب' : 'حمّل الصورة وافتح واتساب';
    }
    ov.querySelector('[data-rpi="copy"]').hidden = share || !copy;   // الموبايل: المشاركة أسهل
    ov.querySelector('.rpi-acts').hidden = false;
    ov.querySelector('.rpi-hint').textContent = share
        ? shareHint
        : copyHint || (copy ? (caption ? 'انسخ الصورة والصقها في المحادثة (Ctrl+V). زرار "افتح واتساب" بيفتح المحادثة ومعاه رابط متابعة الطالب.' : 'انسخ الصورة وافتح واتساب والصقها في المحادثة (Ctrl+V)، أو حمّلها وابعتها.') : (caption ? 'حمّل الصورة وابعتها في واتساب، وزرار "افتح واتساب" بيبعت رابط المتابعة.' : 'حمّل الصورة وابعتها في واتساب.'));
    const t = (how) => { try { window.tmTrack && window.tmTrack(event, { how }); } catch (e) { /* تجاهل */ } };
    const capBtn = ov.querySelector('[data-rpi="caplink"]');
    if (capBtn) capBtn.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(caption); ErrorHandler.showSuccess('اتنسخ الرابط ✓ الصقه مع الصورة'); } catch (err) { ErrorHandler.showError('مقدرناش ننسخ الرابط.'); }
    });
    ov.querySelector('.rpi-acts').addEventListener('click', async (e) => {
        const b = e.target.closest('[data-rpi]'); if (!b) return;
        const act = b.dataset.rpi;
        if (act === 'share') {
            try { await navigator.share(caption ? { files: [file], title, text: caption } : { files: [file], title }); t('share'); } catch (err) {
                if (err && err.name === 'AbortError') return;
                ErrorHandler.showError('المشاركة مش متاحة هنا، حمّل الصورة وابعتها.');
            }
        } else if (act === 'copy') {
            try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); ErrorHandler.showSuccess('اتنسخت الصورة ✓ الصقها في واتساب'); t('copy'); } catch (err) { ErrorHandler.showError('مقدرناش ننسخ الصورة، حمّلها بدل كده.'); }
        } else if (act === 'dl') {
            const a = document.createElement('a'); a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
            ErrorHandler.showSuccess('اتحفظت الصورة ✓'); t('download');
        } else if (act === 'wa') {
            // الصورة الأول (عشان التقرير كله يتبعت مش الرابط بس)، والرابط نفسه بيفتح واتساب عادي
            let ok = false;
            if (copy) { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); ok = true; ErrorHandler.showSuccess('اتنسخت الصورة ✓ الصقها في محادثة واتساب'); } catch (err) { ok = false; } }
            if (!ok) {
                const a = document.createElement('a'); a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
                ErrorHandler.showSuccess('اتحفظت الصورة ✓ ابعتها من واتساب (📎 ← صور)');
            }
            t('wa');
        }
    });
}
