/**
 * free-slots.js — v47: مواعيد الشغل + "اقترح ميعاد فاضي"
 *  - openWorkHours(): المدرس يحدد أيام وساعات شغله
 *  - openFreeSlots(): مواعيد فاضية من جدوله (الأيام الجاية) يختار منها وينسخها/يبعتها للطالب يختار
 *  - computeFreeSlots(): الحساب نفسه (من غير واجهة) عشان يتجرب
 */
import { icon } from './icons.js?v=100';
import { ErrorHandler, Formatters } from './utils.js?v=100';
import { toWhatsApp } from './phone.js?v=100';
import { timeNoteFor, teacherPlace } from './student-tz.js?v=100';
const whatsappUrl = (phone, text) => { const n = toWhatsApp(phone); const q = text ? `?text=${encodeURIComponent(text)}` : ''; return `https://wa.me/${n || ''}${q}`; };
import { cachedPrefs, getPrefs, savePrefs } from './prefs.js?v=100';
import { DAY_NAMES, itemsOn, lessonItem, eventItem, minutesToTime, formatClock12, addDays, isoDate } from './calendar-utils.js?v=100';

const esc = (s) => Formatters.escapeHtml(s == null ? '' : String(s));
const toMin = (t) => { const [h, m] = String(t || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
const track = (event, extra = {}) => { try { (window.dataLayer = window.dataLayer || []).push({ event, ...extra }); } catch (e) { /* تجاهل */ } };
const dayLabel = (d) => {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const diff = Math.round((d - today) / 864e5);
    const date = d.toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long' });
    return diff === 0 ? `النهارده (${DAY_NAMES[d.getDay()]})` : diff === 1 ? `بكرة (${DAY_NAMES[d.getDay()]})` : `${DAY_NAMES[d.getDay()]} ${date}`;
};

/**
 * المواعيد الفاضية
 * @param {object} o
 * @param {Array} o.items عناصر الجدول (lessonItem/eventItem)
 * @param {Array} o.workHours [{d, f, t}]
 * @param {number} o.slot مدة الحصة بالدقايق
 * @param {Date} [o.from] أول يوم (النهارده)
 * @param {number} [o.days] عدد الأيام
 * @param {number} [o.perDay] أقصى عدد مواعيد في اليوم
 * @param {number} [o.gap] راحة بين الحصص
 */
export function computeFreeSlots({ items = [], workHours = [], slot = 60, from = new Date(), days = 7, perDay = 3, gap = 0, now = new Date() }) {
    const out = [];
    const start = new Date(from); start.setHours(0, 0, 0, 0);
    for (let i = 0; i < days; i++) {
        const d = addDays(start, i);
        const ranges = workHours.filter((w) => Number(w.d) === d.getDay()).map((w) => [toMin(w.f), toMin(w.t)]).sort((a, b) => a[0] - b[0]);
        if (!ranges.length) continue;
        const busy = itemsOn(items, d).map((it) => [it.start - gap, it.start + it.duration + gap]);
        const isToday = d.toDateString() === now.toDateString();
        const earliest = isToday ? Math.ceil((now.getHours() * 60 + now.getMinutes() + 60) / 15) * 15 : 0;
        const found = [];
        for (const [rf, rt] of ranges) {
            let t = Math.max(rf, earliest);
            // بنبدأ من أول ربع ساعة
            t = Math.ceil(t / 15) * 15;
            while (t + slot <= rt && found.length < 48) {
                const clash = busy.find(([bs, be]) => t < be && t + slot > bs);
                if (clash) { t = Math.ceil(clash[1] / 15) * 15; continue; }
                found.push(t);
                t += slot;   // اللي بعده ميعاد منفصل ما بيتداخلش
            }
        }
        if (!found.length) continue;
        // توزيع: أول/نص/آخر اليوم بدل 3 مواعيد ورا بعض
        let pick = found;
        if (found.length > perDay) {
            pick = [];
            for (let k = 0; k < perDay; k++) pick.push(found[Math.round((k * (found.length - 1)) / Math.max(1, perDay - 1))]);
            pick = [...new Set(pick)];
        }
        pick.forEach((m) => out.push({ date: d, start: m, end: m + slot, total: found.length }));
    }
    return out;
}

/** نص الرسالة اللي بتتبعت للطالب/ولي الأمر */
export function slotsMessage(slots, { name = '', phone = '' } = {}) {
    // v54.2: لو الطالب في بلد توقيتها غير توقيت المدرس نكتب كل ميعاد بتوقيته كمان
    let abroad = false;
    const lines = slots.map((s) => {
        const note = phone ? timeNoteFor(phone, s.date instanceof Date ? isoDate(s.date) : String(s.date).slice(0, 10), minutesToTime(s.start)) : '';
        if (note) abroad = true;
        return `• ${dayLabel(s.date)} الساعة ${formatClock12(s.start)}${note}`;
    });
    return [`السلام عليكم${name ? ` ${name}` : ''} 🌸`, `دي المواعيد المتاحة عندي للحصة${abroad ? ` (بتوقيت ${teacherPlace()})` : ''}:`, ...lines, '', 'اختار الميعاد اللي يناسبك وابعتلي 🙏'].join('\n');
}

// ------------------------------------------------------------------ واجهة
function modalShell(title, inner, cls = '') {
    const ov = document.createElement('div');
    ov.className = `modal active fs-modal ${cls}`;
    ov.innerHTML = `<div class="modal-content fsl-box" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <button type="button" class="bm-close" aria-label="إغلاق">${icon('x', { size: 18 })}</button>
        <h2 class="bm-title">${title}</h2>${inner}</div>`;
    const close = () => { ov.remove(); document.removeEventListener('keydown', onKey, true); };
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    document.addEventListener('keydown', onKey, true);
    ov.addEventListener('mousedown', (e) => { if (e.target === ov) close(); });
    ov.querySelector('.bm-close').addEventListener('click', close);
    document.body.appendChild(ov);
    return { ov, close };
}

const ORDER = [6, 0, 1, 2, 3, 4, 5];   // السبت الأول (زي الجدول)

/** شاشة "مواعيد شغلي" — بترجّع Promise بيخلص لما يحفظ أو يقفل */
export function openWorkHours({ onSaved } = {}) {
    const p = cachedPrefs();
    const wh = Array.isArray(p.work_hours) ? p.work_hours : [];
    const byDay = new Map();
    wh.forEach((w) => { if (!byDay.has(w.d)) byDay.set(w.d, []); byDay.get(w.d).push(w); });
    const rowHtml = (d) => {
        const list = byDay.get(d) || [];
        const on = list.length > 0;
        const r = list[0] || { f: '16:00', t: '22:00' };
        const r2 = list[1];
        return `<div class="wh-row ${on ? 'on' : ''}" data-d="${d}">
            <label class="wh-day"><input type="checkbox" ${on ? 'checked' : ''}> <b>${DAY_NAMES[d]}</b></label>
            <div class="wh-times">
                <span class="wh-r"><input type="time" class="wh-f" value="${esc(r.f)}" step="900" aria-label="من"> <span>لـ</span> <input type="time" class="wh-t" value="${esc(r.t)}" step="900" aria-label="لحد"></span>
                <span class="wh-r wh-r2" ${r2 ? '' : 'hidden'}><input type="time" class="wh-f2" value="${esc(r2 ? r2.f : '09:00')}" step="900" aria-label="من (فترة تانية)"> <span>لـ</span> <input type="time" class="wh-t2" value="${esc(r2 ? r2.t : '12:00')}" step="900" aria-label="لحد (فترة تانية)"></span>
                <button type="button" class="wh-add" ${r2 ? 'hidden' : ''}>+ فترة تانية</button>
            </div></div>`;
    };
    const { ov, close } = modalShell('🗓️ مواعيد شغلي', `
        <p class="bm-hint" style="margin-top:0">حدد الأيام والساعات اللي بتشتغل فيها، والبرنامج يقترحلك المواعيد الفاضية منها على طول.</p>
        <div class="wh-presets"><button type="button" data-pre="eve">كل يوم ٤ العصر لـ ١٠ بالليل</button><button type="button" data-pre="wk">من غير الجمعة</button><button type="button" data-pre="clear">امسح الكل</button></div>
        <div class="wh-list">${ORDER.map(rowHtml).join('')}</div>
        <div class="wh-slot"><label for="wh-slot">مدة الحصة المقترحة</label>
            <select id="wh-slot">${[30, 45, 60, 90, 120].map((m) => `<option value="${m}" ${(p.slot_minutes || 60) === m ? 'selected' : ''}>${m === 30 ? 'نص ساعة' : m === 45 ? '٤٥ دقيقة' : m === 60 ? 'ساعة' : m === 90 ? 'ساعة ونص' : 'ساعتين'}</option>`).join('')}</select></div>
        <div class="bm-error" role="alert"></div>
        <div class="bm-buttons"><button type="button" class="btn" data-wh="save">حفظ</button><button type="button" class="btn btn-ghost" data-wh="x">إلغاء</button></div>`, 'wh-modal');
    const box = ov.querySelector('.fsl-box');
    const sync = (row) => row.classList.toggle('on', row.querySelector('input[type=checkbox]').checked);
    box.addEventListener('change', (e) => { const row = e.target.closest('.wh-row'); if (row) sync(row); });
    box.addEventListener('click', async (e) => {
        const add = e.target.closest('.wh-add');
        if (add) { const row = add.closest('.wh-row'); row.querySelector('.wh-r2').hidden = false; add.hidden = true; return; }
        const pre = e.target.closest('[data-pre]');
        if (pre) {
            box.querySelectorAll('.wh-row').forEach((row) => {
                const d = Number(row.dataset.d);
                const on = pre.dataset.pre === 'clear' ? false : pre.dataset.pre === 'wk' ? d !== 5 : true;
                row.querySelector('input[type=checkbox]').checked = on;
                if (pre.dataset.pre !== 'clear') { row.querySelector('.wh-f').value = '16:00'; row.querySelector('.wh-t').value = '22:00'; }
                sync(row);
            });
            return;
        }
        const b = e.target.closest('[data-wh]'); if (!b) return;
        if (b.dataset.wh === 'x') { close(); return; }
        const out = [];
        let bad = '';
        box.querySelectorAll('.wh-row').forEach((row) => {
            if (!row.querySelector('input[type=checkbox]').checked) return;
            const d = Number(row.dataset.d);
            const f = row.querySelector('.wh-f').value, t = row.querySelector('.wh-t').value;
            if (!f || !t || f >= t) bad = `ساعات يوم ${DAY_NAMES[d]} مش مظبوطة (البداية لازم قبل النهاية).`;
            else out.push({ d, f, t });
            if (!row.querySelector('.wh-r2').hidden) {
                const f2 = row.querySelector('.wh-f2').value, t2 = row.querySelector('.wh-t2').value;
                if (f2 && t2 && f2 < t2) out.push({ d, f: f2, t: t2 });
            }
        });
        const err = box.querySelector('.bm-error');
        if (bad) { err.textContent = bad; err.style.display = 'block'; return; }
        if (!out.length) { err.textContent = 'اختار يوم واحد على الأقل.'; err.style.display = 'block'; return; }
        b.disabled = true; b.textContent = 'بيتحفظ...';
        try {
            const saved = await savePrefs({ work_hours: out, slot_minutes: Number(box.querySelector('#wh-slot').value) });
            ErrorHandler.showSuccess('اتحفظت مواعيد شغلك ✓');
            track('work_hours_saved', { days: new Set(out.map((x) => x.d)).size });
            close();
            if (onSaved) onSaved(saved);
        } catch (er) {
            b.disabled = false; b.textContent = 'حفظ';
            err.textContent = ErrorHandler.getErrorMessage(er); err.style.display = 'block';
        }
    });
}

/** عناصر الجدول من الخادم (للصفحات اللي مافيهاش الجدول محمّل) */
async function loadItems() {
    const { api } = await import('./api.js?v=100');
    const [st, sc, ev] = await Promise.all([
        api.getAllStudents().catch(() => ({ students: [] })),
        api.getSchedules(),
        api.getPersonalEvents().catch(() => [])
    ]);
    const nameOf = new Map(((st && st.students) || []).map((s) => [String(s.id), s.name]));
    return [
        ...((sc && sc.schedules) || []).map((s) => lessonItem(s, nameOf.get(String(s.student_id)))),
        ...((sc && sc.group_schedules) || []).map((g) => ({ ...lessonItem(g, g.group_name), kind: 'group' })),
        ...((ev || []).map(eventItem))
    ];
}

/**
 * "اقترح ميعاد فاضي"
 * @param {object} [o]
 * @param {Array} [o.items] عناصر الجدول لو محمّلة (صفحة الجدول)
 * @param {(slot:{date:Date,start:number,end:number}) => void} [o.onUse] "احجزه" (صفحة الجدول بتفتح حصة جديدة بالميعاد ده)
 * @param {string} [o.name] اسم الطالب في الرسالة
 * @param {string} [o.phone] رقم واتساب (لزرار "ابعتها واتساب")
 */
export async function openFreeSlots({ items = null, onUse = null, name = '', phone = '' } = {}) {
    let prefs = cachedPrefs();
    if (!Array.isArray(prefs.work_hours) || !prefs.work_hours.length) prefs = await getPrefs();
    if (!Array.isArray(prefs.work_hours) || !prefs.work_hours.length) {
        openWorkHours({ onSaved: () => openFreeSlots({ items, onUse, name, phone }) });
        return;
    }
    const { ov, close } = modalShell('✨ مواعيد فاضية عندك', `
        <div class="fsl-bar"><label>مدة الحصة <select id="fsl-slot">${[30, 45, 60, 90, 120].map((m) => `<option value="${m}" ${(prefs.slot_minutes || 60) === m ? 'selected' : ''}>${m < 60 ? `${m} دقيقة` : m === 60 ? 'ساعة' : m === 90 ? 'ساعة ونص' : 'ساعتين'}</option>`).join('')}</select></label>
            <label>خلال <select id="fsl-days"><option value="7">الأسبوع ده</option><option value="14">أسبوعين</option></select></label>
            <button type="button" class="fsl-edit" data-fsl="hours">${icon('gear', { size: 14 })} مواعيد شغلي</button></div>
        <div class="fsl-list" aria-live="polite"><div class="fsl-wait">بندوّر في جدولك...</div></div>
        <p class="bm-hint fsl-hint">علّم على المواعيد اللي تناسبك، وانسخها أو ابعتها للطالب يختار منها.</p>
        <div class="bm-buttons fsl-acts">
            <button type="button" class="btn" data-fsl="copy">${icon('copy', { size: 15 })} انسخ المواعيد</button>
            <a class="btn bm-wa" data-fsl="wa" target="_blank" rel="noopener" href="#">${icon('messageCircle', { size: 15 })} ابعتها واتساب</a>
        </div>`, 'fsl-modal');
    const box = ov.querySelector('.fsl-box');
    let all = items;
    let slots = [];
    const chosen = () => slots.filter((s, i) => box.querySelector(`[data-si="${i}"]`)?.checked);
    const updWa = () => {
        const list = chosen();
        const msg = slotsMessage(list.length ? list : slots.slice(0, 6), { name, phone });
        box.querySelector('[data-fsl="wa"]').href = whatsappUrl(phone, msg);
        const n = list.length;
        box.querySelector('[data-fsl="copy"]').lastChild.textContent = n ? ` انسخ ${n === 1 ? 'الميعاد' : `الـ ${n} مواعيد`}` : ' انسخ المواعيد';
    };
    const render = () => {
        const slot = Number(box.querySelector('#fsl-slot').value) || 60;
        const days = Number(box.querySelector('#fsl-days').value) || 7;
        slots = computeFreeSlots({ items: all || [], workHours: prefs.work_hours, slot, days, perDay: days > 7 ? 2 : 3 });
        const list = box.querySelector('.fsl-list');
        if (!slots.length) {
            list.innerHTML = `<div class="fsl-empty">مفيش مواعيد فاضية في مواعيد شغلك ${days > 7 ? 'خلال أسبوعين' : 'الأسبوع ده'} 😅<br>جرّب مدة أقصر، أو <button type="button" class="fsl-link" data-fsl="hours">زوّد مواعيد شغلك</button>.</div>`;
            updWa(); return;
        }
        let html = ''; let last = '';
        slots.forEach((s, i) => {
            const key = isoDate(s.date);
            if (key !== last) { html += `<div class="fsl-day">${esc(dayLabel(s.date))}${s.total > 3 ? ` <small>· ${s.total} مواعيد فاضية</small>` : ''}</div>`; last = key; }
            html += `<label class="fsl-it"><input type="checkbox" data-si="${i}" ${i < 4 ? 'checked' : ''}><span class="fsl-t">${esc(formatClock12(s.start))} – ${esc(formatClock12(s.end))}</span>${onUse ? `<button type="button" class="fsl-use" data-use="${i}" title="احجز الميعاد ده في جدولك">احجزه</button>` : ''}</label>`;
        });
        list.innerHTML = html;
        updWa();
    };
    box.addEventListener('change', (e) => { if (e.target.matches('#fsl-slot, #fsl-days')) render(); else updWa(); });
    box.addEventListener('click', async (e) => {
        const use = e.target.closest('[data-use]');
        if (use) { e.preventDefault(); const s = slots[Number(use.dataset.use)]; close(); if (s && onUse) onUse(s); track('free_slot_used', {}); return; }
        const b = e.target.closest('[data-fsl]'); if (!b) return;
        if (b.dataset.fsl === 'hours') { close(); openWorkHours({ onSaved: () => openFreeSlots({ items, onUse, name, phone }) }); return; }
        if (b.dataset.fsl === 'copy') {
            const list = chosen();
            if (!list.length) { ErrorHandler.showError('علّم على ميعاد واحد على الأقل.'); return; }
            const text = slotsMessage(list, { name, phone });
            try { await navigator.clipboard.writeText(text); ErrorHandler.showSuccess('اتنسخت المواعيد ✓ ابعتها للطالب'); } catch (er) {
                const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
                try { document.execCommand('copy'); ErrorHandler.showSuccess('اتنسخت المواعيد ✓'); } catch (er2) { ErrorHandler.showError('مقدرناش ننسخ، انسخها بإيدك.'); }
                ta.remove();
            }
            track('free_slots_copied', { n: list.length });
        }
        if (b.dataset.fsl === 'wa') {
            if (!chosen().length) { e.preventDefault(); ErrorHandler.showError('علّم على ميعاد واحد على الأقل.'); return; }
            track('free_slots_whatsapp', { n: chosen().length });
        }
    });
    try { if (!all) all = await loadItems(); } catch (e) { all = []; ErrorHandler.showError('مقدرناش نجيب جدولك دلوقتي، المواعيد المقترحة ممكن تتعارض.'); }
    if (ov.isConnected) render();
    track('free_slots_opened', {});
}

/** ستايل الشاشتين (بيتحط مرة واحدة) */
(function css() {
    if (typeof document === 'undefined' || document.getElementById('fsl-css')) return;
    const st = document.createElement('style');
    st.id = 'fsl-css';
    st.textContent = `
.fsl-box{max-width:520px;width:calc(100% - 1.5rem);max-height:calc(100dvh - 1.5rem);display:flex;flex-direction:column}
.fsl-bar{display:flex;flex-wrap:wrap;gap:.5rem .8rem;align-items:center;margin-bottom:.6rem;font-size:.85rem;color:var(--text-secondary)}
.fsl-bar label{display:inline-flex;align-items:center;gap:.35rem}
.fsl-bar select{width:auto!important;max-width:9.5rem;flex:0 0 auto;min-width:0;padding:.35rem .5rem;min-height:38px;font:inherit;font-size:.85rem;border-radius:10px}
.fsl-edit,.fsl-link{border:0;background:none;color:var(--primary);font:inherit;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:.25rem;padding:.3rem 0;text-decoration:underline;text-underline-offset:3px}
.fsl-edit{margin-inline-start:auto;text-decoration:none}
.fsl-list{flex:1 1 auto;overflow:auto;min-height:120px;border:1px solid var(--border-color,#E7E1EE);border-radius:14px;padding:.3rem .5rem}
.fsl-day{font-weight:800;color:var(--primary);font-size:.86rem;padding:.6rem .2rem .25rem;position:sticky;top:0;background:var(--card-bg,#fff)}
.fsl-day small{font-weight:500;color:var(--text-secondary)}
.fsl-it{display:flex;align-items:center;gap:.6rem;min-height:46px;padding:.2rem .4rem;border-radius:10px;cursor:pointer}
.fsl-it:hover{background:var(--bg-secondary,#F6F2F9)}
.fsl-it input{width:18px;height:18px;accent-color:var(--primary);flex:none}
.fsl-t{flex:1;font-weight:700;font-size:.95rem}
.fsl-use{border:1px solid var(--border-color,#E1D9EA);background:#fff;border-radius:999px;padding:.25rem .7rem;font:inherit;font-size:.78rem;cursor:pointer;color:var(--primary)}
.fsl-empty,.fsl-wait{padding:1.4rem .6rem;text-align:center;color:var(--text-secondary);line-height:1.9}
.fsl-hint{margin:.55rem 0 0}
.fsl-acts .btn{display:inline-flex;align-items:center;justify-content:center;gap:.35rem;text-decoration:none}
.wh-modal .fsl-box{max-width:560px}
.wh-presets{display:flex;flex-wrap:wrap;gap:.4rem;margin-bottom:.6rem}
.wh-presets button{border:1px solid var(--border-color,#E1D9EA);background:#fff;border-radius:999px;padding:.35rem .75rem;font:inherit;font-size:.8rem;cursor:pointer}
.wh-list{overflow:auto;flex:1 1 auto;border:1px solid var(--border-color,#E7E1EE);border-radius:14px}
.wh-row{display:flex;flex-wrap:wrap;align-items:center;gap:.4rem .8rem;padding:.55rem .7rem;border-bottom:1px solid var(--border-color,#F0EBF4)}
.wh-row:last-child{border-bottom:0}
.wh-day{display:inline-flex;align-items:center;gap:.45rem;min-width:96px;cursor:pointer}
.wh-day input{width:18px;height:18px;accent-color:var(--primary)}
.wh-times{display:flex;flex-wrap:wrap;gap:.35rem .7rem;align-items:center;flex:1}
.wh-row:not(.on) .wh-times{opacity:.4;pointer-events:none}
.wh-r{display:inline-flex;align-items:center;gap:.3rem;font-size:.82rem;color:var(--text-secondary)}
.wh-r[hidden]{display:none}
.wh-r input{width:auto;min-width:0;padding:.3rem .4rem;min-height:36px;font:inherit;font-size:.85rem;border-radius:9px}
.wh-add{border:0;background:none;color:var(--primary);font:inherit;font-size:.78rem;cursor:pointer;padding:.2rem}
.wh-add[hidden]{display:none}
.wh-slot{display:flex;align-items:center;gap:.6rem;margin-top:.7rem;font-size:.88rem}
.wh-slot select{width:auto;padding:.35rem .5rem;min-height:38px;font:inherit;border-radius:10px}
@media (max-width:480px){.wh-day{min-width:100%}.fsl-edit{margin-inline-start:0}}`;
    document.head.appendChild(st);
})();
