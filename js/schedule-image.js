/**
 * schedule-image.js (v130): «صورة الجدول» — أسبوع كامل في صورة يحتفظ بيها المدرس (حصص + مواعيد شخصية + «وقت لنفسك»)
 *  - رسم على canvas بنفس أدوات ونافذة report-image.js (من غير مكتبات ومن غير سيرفر)
 *  - الأسبوع الزحمة بيتقسم عمودين، والدقة بتقل لوحدها عشان الصورة تفضل جوه حدود الآيفون
 */
import { openImagePreview, imageFonts, roundRect, wrap } from './report-image.js?v=130';
import { ErrorHandler } from './utils.js?v=130';
import { growthPlan } from './growth.js?v=130';
import { DAY_NAMES, formatClock12, formatDayDate, durationText, isoDate, itemsOn, dayConflicts } from './calendar-utils.js?v=130';

const PAD = 44;
const COL_W = 992;
const COL_GAP = 32;
const HEAD_H = 210;
const DAY_H = 74;
const ROW_PAD = 20;
const TITLE_LH = 42;
const SUB_LH = 36;
const TIME_W = 190;
const TAG_W = 118;
const TWO_COLS_FROM = 16;        // عدد المواعيد اللي بعده الصورة بتبقى عمودين
const MAX_AREA = 15e6;           // أقصى مساحة canvas على الآيفون 16.7 مليون بكسل
const MAX_SIDE = 8000;
const TAGS = { lesson: 'حصة', group: 'مجموعة', event: 'موعد' };
const REPEAT = { daily: 'كل يوم', monthly: 'كل شهر', none: 'مرة واحدة' };
const INK = '#2B2238', SOFT = '#7C7189', LINE = '#ECE7F2', RED = '#B3261E';

// قايمة المشاركة على الآيفون فيها «حفظ الصورة»، وعلى أندرويد الحفظ من زرار التحميل
const IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const cssColor = (v) => {
    const m = /^var\((--[\w-]+)\)$/.exec(v);
    return m ? getComputedStyle(document.documentElement).getPropertyValue(m[1]).trim() || INK : v;
};
/** سطرين بالكتير، والباقي «…» */
function clamp(ctx, text, maxW, max = 2) {
    const lines = wrap(ctx, text, maxW);
    if (lines.length <= max) return lines;
    let last = lines[max - 1];
    while (last && ctx.measureText(`${last}…`).width > maxW) last = last.slice(0, -1);
    return [...lines.slice(0, max - 1), `${last}…`];
}

/** أقسام الصورة: 7 أيام + «وقت لنفسك» (لو فيه) */
function sections({ days, items, colorsOf, plan }) {
    const list = days.map((d) => {
        const day = itemsOn(items, d);
        const clash = dayConflicts(day);
        return {
            title: DAY_NAMES[d.getDay()], side: formatDayDate(d, { day: 'numeric', month: 'long' }), empty: 'مفيش مواعيد',
            rows: day.map((it) => {
                const c = colorsOf(it);
                return {
                    lead: formatClock12(it.start), leadSub: `لحد ${formatClock12((it.start + it.duration) % 1440)}`,
                    title: it.title, sub: [durationText(it.duration), it.trial ? 'تجريبية' : '', REPEAT[it.recurrence_type]].filter(Boolean).join(' · '),
                    warn: clash.has(`${it.kind}:${it.id}`) ? 'تعارض' : '', tag: TAGS[it.kind],
                    color: { bg: cssColor(c.bg), border: cssColor(c.border), text: cssColor(c.text) }
                };
            })
        };
    });
    if (plan.length) list.push({
        title: 'وقت لنفسك', side: 'كل أسبوع', accent: true,
        rows: plan.map((g) => ({ emoji: g.emoji, title: g.title, sub: g.when, color: { border: '#C59A4A' } }))
    });
    return list;
}

function measure(ctx, sec, F) {
    let h = DAY_H;
    sec.rows.forEach((r) => {
        r.textW = COL_W - 32 - (r.emoji ? 92 : TIME_W + 24) - (r.tag ? TAG_W + 24 : 12);
        ctx.font = F(700, 32); r.lines = clamp(ctx, r.title, r.textW);
        ctx.font = F(500, 26); r.subLines = clamp(ctx, r.sub, r.textW - (r.warn ? 90 : 0));
        r.h = ROW_PAD * 2 + r.lines.length * TITLE_LH + r.subLines.length * SUB_LH;
        h += r.h;
    });
    sec.h = sec.rows.length ? h + 8 : DAY_H;
    return sec;
}

function drawSection(ctx, sec, x, y, F, ff) {
    const R = x + COL_W;
    ctx.fillStyle = '#fff'; roundRect(ctx, x, y, COL_W, sec.h, 26); ctx.fill();
    ctx.save(); roundRect(ctx, x, y, COL_W, sec.h, 26); ctx.clip();
    ctx.fillStyle = sec.accent ? '#F6EAD3' : '#EFE9F6'; ctx.fillRect(x, y, COL_W, DAY_H);
    ctx.fillStyle = sec.accent ? '#6B4E17' : '#3A2C47'; ctx.textAlign = 'right'; ctx.font = F(800, 34);
    ctx.fillText(sec.title, R - 32, y + DAY_H / 2);
    const tw = ctx.measureText(sec.title).width;
    ctx.fillStyle = SOFT; ctx.font = F(500, 27); ctx.fillText(sec.side, R - 32 - tw - 20, y + DAY_H / 2 + 2);
    if (!sec.rows.length) { ctx.textAlign = 'left'; ctx.fillText(sec.empty, x + 32, y + DAY_H / 2 + 2); }
    let ry = y + DAY_H;
    sec.rows.forEach((r, i) => {
        if (i) { ctx.fillStyle = LINE; ctx.fillRect(x + 32, ry, COL_W - 64, 2); }
        ctx.fillStyle = r.warn ? RED : r.color.border; ctx.fillRect(R - 10, ry + 12, 10, r.h - 24);
        const mid = ry + r.h / 2;
        let tx = R - 32;
        ctx.textAlign = 'right';
        if (r.emoji) {
            ctx.save(); ctx.textAlign = 'center'; ctx.fillStyle = '#000'; ctx.font = `40px 'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',${ff}`;
            ctx.fillText(r.emoji, R - 66, mid); ctx.restore();
            tx -= 80;
        } else {
            ctx.fillStyle = INK; ctx.font = F(800, 32); ctx.fillText(r.lead, tx, mid - 18, TIME_W);
            ctx.fillStyle = SOFT; ctx.font = F(500, 25); ctx.fillText(r.leadSub, tx, mid + 22, TIME_W);
            tx -= TIME_W + 24;
        }
        let ty = ry + ROW_PAD + TITLE_LH / 2;
        ctx.fillStyle = INK; ctx.font = F(700, 32);
        r.lines.forEach((l) => { ctx.fillText(l, tx, ty); ty += TITLE_LH; });
        ty += (SUB_LH - TITLE_LH) / 2;
        let sx = tx;
        if (r.warn) { ctx.fillStyle = RED; ctx.font = F(700, 26); ctx.fillText(r.warn, sx, ty); sx -= ctx.measureText(r.warn).width + 16; }
        ctx.fillStyle = SOFT; ctx.font = F(500, 26);
        r.subLines.forEach((l) => { ctx.fillText(l, sx, ty); ty += SUB_LH; });
        if (r.tag) {
            ctx.fillStyle = r.color.bg; roundRect(ctx, x + 28, mid - 23, TAG_W, 46, 23); ctx.fill();
            ctx.fillStyle = r.color.text; ctx.textAlign = 'center'; ctx.font = F(700, 25); ctx.fillText(r.tag, x + 28 + TAG_W / 2, mid + 1, TAG_W - 16);
        }
        ry += r.h;
    });
    ctx.restore();
}

/** يرسم الأسبوع ويرجّع Blob (PNG) */
export async function renderScheduleImage({ days, items, colorsOf, plan = [] }) {
    const ff = await imageFonts();
    const F = (w, sz) => `${w} ${sz}px ${ff}`;
    const m = document.createElement('canvas').getContext('2d');
    m.direction = 'rtl';
    const secs = sections({ days, items, colorsOf, plan }).map((s) => measure(m, s, F));
    const n = secs.reduce((a, s) => a + s.rows.length, 0);

    // عمودين: نقسم عند أقرب نقطة تساوي بين الطولين (الترتيب ثابت: يمين وبعدين شمال)
    const colH = (list) => list.reduce((a, s) => a + s.h + 20, 0);
    let cols = [secs];
    if (n >= TWO_COLS_FROM) {
        let best = 1;
        const gap = (k) => Math.max(colH(secs.slice(0, k)), colH(secs.slice(k)));
        for (let k = 2; k < secs.length; k++) if (gap(k) < gap(best)) best = k;
        cols = [secs.slice(0, best), secs.slice(best)];
    }
    const W = PAD * 2 + cols.length * COL_W + (cols.length - 1) * COL_GAP;
    const H = HEAD_H + 28 + Math.max(...cols.map(colH)) + 64;

    const scale = Math.min(1.5, Math.sqrt(MAX_AREA / (W * H)), MAX_SIDE / H);
    const cv = document.createElement('canvas');
    cv.width = Math.floor(W * scale); cv.height = Math.floor(H * scale);
    const ctx = cv.getContext('2d');
    ctx.scale(scale, scale);
    ctx.direction = 'rtl'; ctx.textBaseline = 'middle'; ctx.textAlign = 'right';
    ctx.fillStyle = '#F7F4FA'; ctx.fillRect(0, 0, W, H + 1);
    const g = ctx.createLinearGradient(0, HEAD_H, W, 0);
    g.addColorStop(0, '#553B7A'); g.addColorStop(1, '#7C5E9F');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, HEAD_H);
    ctx.fillStyle = '#fff'; ctx.font = F(800, 58); ctx.fillText('جدول الأسبوع', W - PAD - 16, 82);
    ctx.globalAlpha = 0.9; ctx.font = F(500, 32);
    const long = { day: 'numeric', month: 'long', year: 'numeric' };
    ctx.fillText(`من ${formatDayDate(days[0], long)} لحد ${formatDayDate(days[6], long)}`, W - PAD - 16, 148, W - PAD * 2 - 32);
    ctx.globalAlpha = 1;

    cols.forEach((list, i) => {
        const x = W - PAD - COL_W - i * (COL_W + COL_GAP);
        let y = HEAD_H + 28;
        list.forEach((s) => { drawSection(ctx, s, x, y, F, ff); y += s.h + 20; });
    });
    ctx.textAlign = 'center'; ctx.fillStyle = '#9A8FA6'; ctx.font = F(500, 26);
    ctx.fillText('Teachers Manager · teachers-manager.online', W / 2, H - 38);

    return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('تعذّر تجهيز الصورة'))), 'image/png'));
}

/**
 * زرار «صورة» في الجدول: الأسبوع المعروض قدام المدرس
 * @param {{days:Date[], items:object[], colorsOf:(it:object) => {bg:string,border:string,text:string}}} o
 */
export async function openScheduleImage({ days, items, colorsOf }) {
    const plan = await growthPlan();
    if (!plan.length && !days.some((d) => itemsOn(items, d).length)) {
        ErrorHandler.showError('الأسبوع ده فاضي. ضيف حصة أو موعد الأول، أو اختار أسبوع تاني.');
        return;
    }
    await openImagePreview({
        render: () => renderScheduleImage({ days, items, colorsOf, plan }),
        heading: 'صورة الجدول', title: 'جدول الأسبوع', fileName: `جدول ${isoDate(days[0])}`, event: 'schedule_image',
        failText: 'مقدرناش نجهّز الصورة. اقفل النافذة وجرّب تاني.', shareLabel: IOS ? 'احفظ أو ابعت' : 'ابعت الصورة',
        shareHint: IOS
            ? 'اضغط «احفظ أو ابعت» واختار «حفظ الصورة» عشان تنزل في صورك، أو ابعتها على واتساب.'
            : 'اضغط «حمّل الصورة» عشان تنزل على جهازك، أو «ابعت الصورة» على واتساب.',
        copyHint: 'حمّل الصورة على جهازك، وارجع نزّل واحدة جديدة لو الجدول اتغيّر.'
    });
}
