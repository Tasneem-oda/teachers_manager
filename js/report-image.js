/**
 * v43: تحويل تقرير الطالب/المجموعة لصورة (بلوجو البرنامج) قبل الإرسال
 * - الرسم على canvas يدوي (من غير مكتبات): عربي من اليمين للشمال مع لف السطور
 * - مشاركة الصورة (واتساب أو غيره) من الموبايل، أو تحميل/نسخ على الكمبيوتر
 */
import { icon } from './icons.js?v=62';
import { ErrorHandler } from './utils.js?v=62';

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
function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

/** لف السطر على عرض معيّن (كلمة كلمة، والكلمة الطويلة جدًا (رابط) بتتقسم حروف) */
function wrap(ctx, text, maxW) {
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
 * يرسم التقرير على canvas ويرجّع Blob (PNG)
 * @param {string} text نص التقرير (نفس اللي هيتبعت واتساب)
 * @param {{title?:string}} o
 */
export async function renderReportImage(text, { title = 'تقرير' } = {}) {
    try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (e) { /* تجاهل */ }
    const ff = fontFamily();
    const primary = cssVar('--primary', '#4B3A5A');
    const accent = cssVar('--secondary', '#C9A24B');
    const logo = await loadImg(LOGO_SRC);
    const p = parseReport(text);

    const scale = Math.min(2, Math.max(1, window.devicePixelRatio || 1)) >= 1.5 ? 1.5 : 1;
    const measure = document.createElement('canvas').getContext('2d');
    measure.direction = 'rtl';
    const F = (w, s) => `${w} ${s}px ${ff}`;
    const innerW = W - PAD * 2 - 96;            // جوّه الكارت (هامش ٤٨ من كل ناحية)
    const rowTextW = innerW - 84;                // بعد مكان الإيموجي وجوّه الصندوق

    // ---- حساب الارتفاع
    const HEAD = 230;
    let h = HEAD + 40;
    const plan = [];
    const lineH = { heading: 58, row: 48, sub: 46, text: 48 };
    if (p.heading) { measure.font = F(800, 44); const ls = wrap(measure, p.heading.text, innerW); plan.push({ kind: 'heading', lines: ls, emoji: p.heading.emoji }); h += ls.length * lineH.heading + 18; }
    if (p.greeting) { measure.font = F(500, 32); const ls = wrap(measure, p.greeting.text, innerW); plan.push({ kind: 'greeting', lines: ls }); h += ls.length * 44 + 14; }
    if (p.heading || p.greeting) h += 22;  // خط فاصل
    for (const r of p.rows) {
        if (r.kind === 'gap') { plan.push({ kind: 'gap' }); h += 14; continue; }
        if (r.kind === 'row') {
            // "عنوان: قيمة" → العنوان بخط تقيل
            const k = r.text.indexOf(':');
            const label = k > 0 && k < 40 ? r.text.slice(0, k + 1) : '';
            const val = label ? r.text.slice(k + 1).trim() : r.text;
            measure.font = F(700, 33);
            const labelLines = label ? wrap(measure, label, rowTextW) : [];
            measure.font = F(500, 33);
            const valLines = val ? wrap(measure, val, rowTextW) : [];
            measure.font = F(500, 31);
            const subLines = (r.subs || []).flatMap((x) => wrap(measure, `• ${x}`, rowTextW - 16));
            const n = Math.max(1, labelLines.length + valLines.length);
            plan.push({ kind: 'row', emoji: r.emoji, labelLines, valLines, subLines });
            h += Math.max(64, n * lineH.row + subLines.length * lineH.sub + 18) + 14;
            continue;
        }
        measure.font = F(500, r.kind === 'sub' ? 31 : 33);
        const ls = wrap(measure, r.text, r.kind === 'sub' ? rowTextW - 20 : innerW);
        plan.push({ kind: r.kind, lines: ls });
        h += ls.length * lineH[r.kind] + 8;
    }
    h += 40 + 110;   // نهاية الكارت + الفوتر
    h = Math.max(h, 900);

    // ---- الرسم
    const cv = document.createElement('canvas');
    cv.width = Math.round(W * scale); cv.height = Math.round(h * scale);
    const ctx = cv.getContext('2d');
    ctx.scale(scale, scale);
    ctx.direction = 'rtl';
    ctx.textBaseline = 'middle';

    // خلفية
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#F6F1FA'); bg.addColorStop(1, '#FBF8F2');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, h);
    // هيدر
    const hg = ctx.createLinearGradient(W, 0, 0, HEAD);
    hg.addColorStop(0, primary); hg.addColorStop(1, '#6E5684');
    ctx.fillStyle = hg;
    roundRect(ctx, 0, -40, W, HEAD + 40, 48); ctx.fill();
    // نقط زخرفة خفيفة
    ctx.globalAlpha = 0.08; ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(120, 40, 120, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(260, 210, 70, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    // اللوجو (يمين) في كارت أبيض عريض (اللوجو فيه الكتاب واسم البرنامج)
    const lb = logo ? logoBox(logo) : null;
    const LH = 112, LW = lb ? Math.min(330, Math.max(LH, Math.round((LH - 30) * (lb.sw / lb.sh)) + 40)) : LH;
    const lx = W - PAD - LW, ly = 50;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.18)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
    ctx.fillStyle = '#fff'; roundRect(ctx, lx, ly, LW, LH, 28); ctx.fill();
    ctx.restore();
    if (logo) drawLogo(ctx, logo, lb, lx + 20, ly + 15, LW - 40, LH - 30);
    // العنوان + التاريخ
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fff';
    ctx.font = F(800, 46);
    ctx.fillText(title, lx - 32, ly + 40, lx - 32 - PAD);
    ctx.globalAlpha = 0.85;
    ctx.font = F(500, 27);
    let today = '';
    try { today = new Date().toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { today = ''; }
    ctx.fillText(today || 'Teachers Manager', lx - 32, ly + 88, lx - 32 - PAD);
    ctx.globalAlpha = 1;

    // الكارت
    const cx = PAD, cy = HEAD - 30, cw = W - PAD * 2, ch = h - cy - 130;
    ctx.save();
    ctx.shadowColor = 'rgba(75,58,90,.12)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 10;
    ctx.fillStyle = '#fff'; roundRect(ctx, cx, cy, cw, ch, 32); ctx.fill();
    ctx.restore();
    ctx.fillStyle = accent; roundRect(ctx, cx + cw - 10, cy + 40, 6, 90, 3); ctx.fill();

    const right = cx + cw - 24 - 24;
    let y = cy + 56;
    let lineDone = false;
    const sep = () => {
        if (lineDone) return; lineDone = true;
        ctx.strokeStyle = '#EEE8F3'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(cx + 48, y); ctx.lineTo(cx + cw - 48, y); ctx.stroke();
        y += 22;
    };
    for (const it of plan) {
        if (it.kind === 'heading') {
            ctx.fillStyle = primary; ctx.font = F(800, 44);
            it.lines.forEach((l, i) => ctx.fillText(i === 0 && it.emoji ? `${l} ${it.emoji}` : l, right, y + i * lineH.heading + 6));
            y += it.lines.length * lineH.heading + 18;
            continue;
        }
        if (it.kind === 'greeting') {
            ctx.fillStyle = '#7A6E86'; ctx.font = F(500, 32);
            it.lines.forEach((l, i) => ctx.fillText(l, right, y + i * 44));
            y += it.lines.length * 44 + 14;
            continue;
        }
        if (!lineDone && (plan[0].kind === 'heading' || plan[0].kind === 'greeting')) sep();
        if (it.kind === 'gap') { y += 14; continue; }
        if (it.kind === 'row') {
            const n = Math.max(1, it.labelLines.length + it.valLines.length);
            const bh = Math.max(64, n * lineH.row + it.subLines.length * lineH.sub + 18);
            ctx.fillStyle = '#F7F3FA'; roundRect(ctx, cx + 32, y - 8, cw - 64, bh, 18); ctx.fill();
            // الإيموجي في دايرة
            ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(right - 22, y + 24, 26, 0, Math.PI * 2); ctx.fill();
            ctx.save(); ctx.textAlign = 'center'; ctx.font = `28px ${ff}`; ctx.fillStyle = '#000'; ctx.fillText(it.emoji, right - 22, y + 26); ctx.restore();
            let ty = y + 24;
            const tx = right - 66;
            ctx.fillStyle = primary; ctx.font = F(700, 33);
            it.labelLines.forEach((l) => { ctx.fillText(l, tx, ty); ty += lineH.row; });
            ctx.fillStyle = '#2E2636'; ctx.font = F(500, 33);
            it.valLines.forEach((l) => { ctx.fillText(l, tx, ty); ty += lineH.row; });
            ctx.fillStyle = '#4A4152'; ctx.font = F(500, 31);
            it.subLines.forEach((l) => { ctx.fillText(l, tx - 16, ty - 2); ty += lineH.sub; });
            y += bh + 14;
            continue;
        }
        if (it.kind === 'sub') {
            ctx.fillStyle = '#4A4152'; ctx.font = F(500, 31);
            it.lines.forEach((l, i) => ctx.fillText(l, right - 86, y + 14 + i * lineH.sub));
            y += it.lines.length * lineH.sub + 8;
            continue;
        }
        ctx.fillStyle = '#2E2636'; ctx.font = F(500, 33);
        it.lines.forEach((l, i) => ctx.fillText(l, right, y + 14 + i * lineH.text));
        y += it.lines.length * lineH.text + 8;
    }

    // الفوتر: لوجو صغير + سطر البرنامج
    const fy = h - 70;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#8A7F94'; ctx.font = F(600, 26);
    const foot = p.signature || 'Teachers Manager';
    const fw = Math.min(W - 320, ctx.measureText(foot).width);
    const lw = logo ? 130 : 0;
    const startX = (W - fw - lw - 18) / 2;   // اللوجو + السطر في النص
    if (logo) drawLogo(ctx, logo, lb, startX + fw + 18, fy - 22, lw, 44);
    ctx.textAlign = 'right';
    ctx.fillText(foot, startX + fw, fy, W - 320);

    return await new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('تعذّر تجهيز الصورة'))), 'image/png'));
}

function canShareFiles(file) {
    try { return !!(navigator.canShare && navigator.share && navigator.canShare({ files: [file] })); } catch (e) { return false; }
}

/**
 * نافذة معاينة الصورة: مشاركة (واتساب وغيره) / تحميل / نسخ
 * @param {string} text
 * @param {{title?:string, fileName?:string, waHref?:string, event?:string}} o
 */
export async function openReportImage(text, { title = 'تقرير', fileName = 'تقرير', waHref = '', event = 'report_image' } = {}) {
    if (!String(text || '').trim()) { ErrorHandler.showError('مفيش نص في التقرير لسه.'); return; }
    const ov = document.createElement('div');
    ov.className = 'modal active rpi-modal';
    ov.innerHTML = `<div class="modal-content rpi-box" role="dialog" aria-modal="true" aria-label="التقرير كصورة">
        <button type="button" class="bm-close" aria-label="إغلاق">${icon('x', { size: 18 })}</button>
        <h2 class="bm-title">التقرير كصورة</h2>
        <div class="rpi-prev"><div class="rpi-wait">بنجهّز الصورة...</div></div>
        <p class="bm-hint rpi-hint"></p>
        <div class="bm-buttons rpi-acts" hidden>
            <button type="button" class="btn bm-wa" data-rpi="share" hidden>${icon('share', { size: 16 })} ابعت الصورة</button>
            <button type="button" class="btn btn-ghost" data-rpi="copy" hidden>${icon('copy', { size: 15 })} انسخ الصورة</button>
            <button type="button" class="btn btn-ghost" data-rpi="dl">${icon('download', { size: 15 })} حمّل الصورة</button>
            ${waHref ? `<a class="btn btn-ghost" data-rpi="wa" target="_blank" rel="noopener" href="${waHref.replace(/"/g, '&quot;')}">${icon('messageCircle', { size: 15 })} افتح واتساب</a>` : ''}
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
    try { blob = await renderReportImage(text, { title }); } catch (e) {
        ov.querySelector('.rpi-prev').innerHTML = '<div class="rpi-wait">مقدرناش نجهّز الصورة. ابعت التقرير نص عادي.</div>';
        return;
    }
    if (!ov.isConnected) return;
    const safe = String(fileName).replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60) || 'تقرير';
    const file = new File([blob], `${safe}.png`, { type: 'image/png' });
    url = URL.createObjectURL(blob);
    ov.querySelector('.rpi-prev').innerHTML = `<img src="${url}" alt="معاينة التقرير كصورة">`;
    const share = canShareFiles(file);
    const copy = !!(window.ClipboardItem && navigator.clipboard && navigator.clipboard.write);
    ov.querySelector('[data-rpi="share"]').hidden = !share;
    ov.querySelector('[data-rpi="copy"]').hidden = share || !copy;   // الموبايل: المشاركة أسهل
    ov.querySelector('.rpi-acts').hidden = false;
    ov.querySelector('.rpi-hint').textContent = share
        ? 'اضغط "ابعت الصورة" واختار واتساب وبعدين ولي الأمر أو الجروب.'
        : (copy ? 'انسخ الصورة وافتح واتساب والصقها في المحادثة (Ctrl+V)، أو حمّلها وابعتها.' : 'حمّل الصورة وابعتها في واتساب.');
    const t = (how) => { try { window.tmTrack && window.tmTrack(event, { how }); } catch (e) { /* تجاهل */ } };
    ov.querySelector('.rpi-acts').addEventListener('click', async (e) => {
        const b = e.target.closest('[data-rpi]'); if (!b) return;
        const act = b.dataset.rpi;
        if (act === 'share') {
            try { await navigator.share({ files: [file], title }); t('share'); } catch (err) {
                if (err && err.name === 'AbortError') return;
                ErrorHandler.showError('المشاركة مش متاحة هنا، حمّل الصورة وابعتها.');
            }
        } else if (act === 'copy') {
            try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); ErrorHandler.showSuccess('اتنسخت الصورة ✓ الصقها في واتساب'); t('copy'); } catch (err) { ErrorHandler.showError('مقدرناش ننسخ الصورة، حمّلها بدل كده.'); }
        } else if (act === 'dl') {
            const a = document.createElement('a'); a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
            ErrorHandler.showSuccess('اتحفظت الصورة ✓'); t('download');
        } else if (act === 'wa') t('wa');
    });
}
