/**
 * settings-v47.js — أقسام الإعدادات الجديدة:
 *  - المواد اللي بتدرّسها (أكتر من مادة) ← المحتوى بيظهر حسبها
 *  - مواعيد شغلي ← اقتراح ميعاد فاضي
 *  - اختبار الشهر ← أيام التذكير (لحد 4 في الشهر) والساعة
 */
import { Formatters, ErrorHandler, Storage } from './utils.js?v=109';
import { cachedPrefs, getPrefs, savePrefs } from './prefs.js?v=109';
import { SUBJECT_LIST, subjectName, teacherSubjects, applySubjectClasses } from './subjects.js?v=109';

const esc = (s) => Formatters.escapeHtml(s == null ? '' : String(s));
const PROFILE_SUBJECTS = ['quran', 'arabic', 'english', 'math', 'science', 'programming', 'other'];   // المسموح في البروفايل
const DAY = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];

let cssDone = false;
function css() {
    if (cssDone) return; cssDone = true;
    const s = document.createElement('style');
    s.id = 'st47-css';
    s.textContent = `
    .s47-chips { display:flex; flex-wrap:wrap; gap:.5rem; margin:.2rem 0 .8rem; }
    .s47-chip { display:inline-flex; align-items:center; gap:.35rem; padding:.5rem .85rem; border-radius:999px; border:1.5px solid var(--border-color,#E5E7EB); background:var(--bg-primary,#fff); color:var(--text-primary); font:inherit; font-weight:600; font-size:.9rem; cursor:pointer; min-height:40px; transition:background .15s, border-color .15s; }
    .s47-chip:hover { border-color:var(--primary,#2F6F4E); }
    .s47-chip[aria-pressed="true"] { background:var(--primary-light,#E8F2EC); border-color:var(--primary,#2F6F4E); color:var(--primary,#2F6F4E); }
    .s47-chip .pr { font-size:.7rem; font-weight:700; padding:.05rem .4rem; border-radius:999px; background:var(--primary,#2F6F4E); color:#fff; }
    .s47-days { display:grid; grid-template-columns:repeat(7, minmax(0,1fr)); gap:.35rem; margin:.3rem 0 .7rem; max-width:420px; }
    .s47-day { aspect-ratio:1; border-radius:10px; border:1.5px solid var(--border-color,#E5E7EB); background:var(--bg-primary,#fff); color:var(--text-primary); font:inherit; font-weight:700; cursor:pointer; min-height:36px; }
    .s47-day[aria-pressed="true"] { background:var(--primary,#2F6F4E); color:#fff; border-color:var(--primary,#2F6F4E); }
    .s47-row { display:flex; flex-wrap:wrap; gap:.6rem; align-items:center; margin:.4rem 0 .6rem; }
    .s47-row label { display:inline-flex; align-items:center; gap:.45rem; font-weight:600; }
    .s47-row input[type="time"] { padding:.45rem .6rem; border-radius:10px; border:1px solid var(--border-color,#E5E7EB); background:var(--bg-primary,#fff); color:var(--text-primary); font:inherit; }
    .s47-sum { margin:.1rem 0 .7rem; line-height:1.9; font-size:.9rem; color:var(--text-secondary); }
    .s47-sum b { color:var(--text-primary); }
    .s47-acts { display:flex; flex-wrap:wrap; gap:.5rem; }
    .s47-msg { font-size:.85rem; margin:.4rem 0 0; min-height:1.2em; }
    .s47-msg.ok { color:var(--success-text,#2E7D32); } .s47-msg.bad { color:var(--danger,#B3261E); }
    .s47-switch { display:inline-flex; align-items:center; gap:.5rem; font-weight:700; cursor:pointer; }
    .s47-switch input { width:1.15rem; height:1.15rem; accent-color:var(--primary,#2F6F4E); }
    `;
    document.head.appendChild(s);
}
const setMsg = (el, t, cls = '') => { if (!el) return; el.textContent = t || ''; el.className = `s47-msg ${cls}`; };

function profile() { return Storage.get ? (Storage.get('user_profile') || {}) : JSON.parse(localStorage.getItem('user_profile') || '{}'); }

// ------------------------------------------------------------------ المواد
function mountSubjects(box, api) {
    let chosen = teacherSubjects();
    if (!chosen.length) chosen = [];
    const draw = () => {
        const prim = chosen.find((c) => PROFILE_SUBJECTS.includes(c)) || '';
        box.innerHTML = `<p class="s47-sum">اختار كل المواد اللي بتدرّسها. هتشوف كتب وألعاب ومحتوى المواد دي بس (المصحف والتجويد لمدرسين القرآن، ومحتوى العربي لمدرسين العربي، والمشترك بيظهر للاتنين).</p>
            <div class="s47-chips" role="group" aria-label="المواد">${SUBJECT_LIST.map(([k, n, e]) => `<button type="button" class="s47-chip" data-sj="${k}" aria-pressed="${chosen.includes(k)}"><span aria-hidden="true">${e}</span>${esc(n)}${k === prim ? '<span class="pr">الأساسية</span>' : ''}</button>`).join('')}</div>
            <div class="s47-acts"><button type="button" class="btn" data-s47="save-subj">حفظ المواد</button></div>
            <p class="s47-msg" data-s47="subj-msg" aria-live="polite"></p>`;
    };
    draw();
    box.addEventListener('click', async (e) => {
        const c = e.target.closest('[data-sj]');
        if (c) {
            const k = c.dataset.sj;
            chosen = chosen.includes(k) ? chosen.filter((x) => x !== k) : [...chosen, k];
            draw(); return;
        }
        const b = e.target.closest('[data-s47="save-subj"]');
        if (!b || b.disabled) return;
        const msg = box.querySelector('[data-s47="subj-msg"]');
        if (!chosen.length) { setMsg(msg, 'اختار مادة واحدة على الأقل', 'bad'); return; }
        if (chosen.length > 8) { setMsg(msg, 'بحد أقصى 8 مواد', 'bad'); return; }
        b.disabled = true; setMsg(msg, 'جاري الحفظ...');
        try {
            const p = profile();
            const cur = String(p.subject || '').toLowerCase();
            // المادة الأساسية: لو الحالية لسه متختارة تفضل، غير كده أول مادة متاحة في البروفايل
            const prim = chosen.includes(cur) ? cur : (chosen.find((x) => PROFILE_SUBJECTS.includes(x)) || 'other');
            if (prim !== cur) {
                const data = { name: p.name || '', phone: p.phone || '', teaching_type: p.teaching_type || 'private', subject: prim };
                const saved = await api.updateProfile(data);
                const fresh = { ...p, subject: prim, ...((saved && saved.profile) || {}) };
                Storage.set('user_profile', fresh);
                try { localStorage.setItem('tm_teacher_subject', prim); sessionStorage.removeItem('tm_profile_cache_v1'); } catch (er) { /* تجاهل */ }
                const sel = document.getElementById('subject'); if (sel) sel.value = prim;
            }
            await savePrefs({ subjects: chosen });
            applySubjectClasses();
            chosen = teacherSubjects();
            draw();
            setMsg(box.querySelector('[data-s47="subj-msg"]'), `✓ اتحفظ: ${chosen.filter((x) => x !== 'other').map(subjectName).join(' · ') || 'كل المحتوى'}`, 'ok');
        } catch (err) {
            setMsg(msg, ErrorHandler.getErrorMessage ? ErrorHandler.getErrorMessage(err) : 'مقدرناش نحفظ دلوقتي', 'bad');
        } finally { const bb = box.querySelector('[data-s47="save-subj"]'); if (bb) bb.disabled = false; }
    });
    // لو المادة الأساسية اتغيرت من فورم البروفايل
    window.addEventListener('tm:prefs', () => { chosen = teacherSubjects(); draw(); }, { once: true });
    const sel = document.getElementById('subject');
    if (sel) document.getElementById('profile-form')?.addEventListener('submit', () => setTimeout(() => { chosen = teacherSubjects(); draw(); }, 1500));
}

// ------------------------------------------------------------------ مواعيد الشغل
function fmt(t) {
    const [h, m] = String(t || '').split(':').map(Number);
    if (!Number.isFinite(h)) return t || '';
    const ap = h < 12 ? 'ص' : 'م';
    const hh = h % 12 || 12;
    return `${hh}${m ? `:${String(m).padStart(2, '0')}` : ''} ${ap}`;
}
export function workSummary(wh) {
    if (!Array.isArray(wh) || !wh.length) return '';
    const byDay = new Map();
    wh.forEach((w) => { if (!byDay.has(w.d)) byDay.set(w.d, []); byDay.get(w.d).push(`${fmt(w.f)} – ${fmt(w.t)}`); });
    return [6, 0, 1, 2, 3, 4, 5].filter((d) => byDay.has(d)).map((d) => `<b>${DAY[d]}</b>: ${byDay.get(d).join(' و ')}`).join('<br>');
}
function mountWork(box) {
    const draw = () => {
        const p = cachedPrefs();
        const sum = workSummary(p.work_hours);
        box.innerHTML = `${sum ? `<p class="s47-sum">${sum}<br>مدة الحصة المقترحة للمواعيد الجديدة: <b>${p.slot_minutes || 60} دقيقة</b><br><small class="s47-note">ده بس لاقتراح المواعيد الفاضية — كل طالب بتتحسب حصته بالمدة اللي في ميعاده.</small></p>` : '<p class="s47-sum">لسه ماحددتش مواعيد شغلك. حددها مرة واحدة، وبعدها زرار <b>«✨ ميعاد فاضي»</b> في الجدول هيطلعلك المواعيد الفاضية على طول.</p>'}
            <div class="s47-acts"><button type="button" class="btn" data-s47="hours">${sum ? 'عدّل مواعيد شغلي' : 'حدد مواعيد شغلي'}</button>${sum ? '<a class="btn btn-outline" href="schedule.html?free=1">✨ اقترح ميعاد فاضي</a>' : ''}</div>`;
    };
    draw();
    box.addEventListener('click', async (e) => {
        if (!e.target.closest('[data-s47="hours"]')) return;
        const m = await import('./free-slots.js?v=109');
        m.openWorkHours({ onSaved: draw });
    });
    window.addEventListener('tm:prefs', draw);
}

// ------------------------------------------------------------------ اختبار الشهر
function mountTest(box) {
    const draw = async () => {
        const mt = await import('./monthly-test.js?v=109');
        const tr = cachedPrefs().test_reminders || {};
        const days = new Set((tr.days && tr.days.length ? tr.days : [25]).map(Number));
        box.innerHTML = `<p class="s47-sum">كل شهر هيوصلك تذكير تعمل اختبار للطلاب، والاختبار بيتعمل <b>${esc(mt.testKindLabel())}</b>.</p>
            <label class="s47-switch"><input type="checkbox" data-s47="on" ${tr.on ? 'checked' : ''}> فعّل تذكير اختبار الشهر</label>
            <p class="s47-sum" style="margin:.7rem 0 .2rem">أيام التذكير في الشهر (لحد 4 مرات):</p>
            <div class="s47-days" role="group" aria-label="أيام التذكير">${Array.from({ length: 28 }, (_, i) => i + 1).map((d) => `<button type="button" class="s47-day" data-td="${d}" aria-pressed="${days.has(d)}" aria-label="يوم ${d}">${d}</button>`).join('')}</div>
            <div class="s47-row"><label>الساعة <input type="time" data-s47="time" value="${esc(tr.time || '09:00')}"></label></div>
            <div class="s47-acts"><button type="button" class="btn" data-s47="save-test">حفظ التذكير</button><button type="button" class="btn btn-outline" data-s47="try">📝 جهّز اختبار دلوقتي</button></div>
            <p class="s47-msg" data-s47="test-msg" aria-live="polite"></p>`;
    };
    draw();
    window.addEventListener('tm:prefs', draw, { once: true });   // أول نسخة من الخادم
    box.addEventListener('click', async (e) => {
        const d = e.target.closest('[data-td]');
        const msg = box.querySelector('[data-s47="test-msg"]');
        if (d) {
            const on = d.getAttribute('aria-pressed') === 'true';
            const count = box.querySelectorAll('[data-td][aria-pressed="true"]').length;
            if (!on && count >= 4) { setMsg(msg, 'بحد أقصى 4 مرات في الشهر', 'bad'); return; }
            d.setAttribute('aria-pressed', String(!on)); setMsg(msg, ''); return;
        }
        if (e.target.closest('[data-s47="try"]')) { const mt = await import('./monthly-test.js?v=109'); mt.openMonthlyTest(); return; }
        const b = e.target.closest('[data-s47="save-test"]');
        if (!b || b.disabled) return;
        const days = [...box.querySelectorAll('[data-td][aria-pressed="true"]')].map((x) => Number(x.dataset.td)).sort((a, c) => a - c);
        const on = box.querySelector('[data-s47="on"]').checked;
        const time = box.querySelector('[data-s47="time"]').value || '09:00';
        if (on && !days.length) { setMsg(msg, 'اختار يوم واحد على الأقل', 'bad'); return; }
        b.disabled = true; setMsg(msg, 'جاري الحفظ...');
        try {
            await savePrefs({ test_reminders: { on, days, time } });
            setMsg(msg, on ? `✓ هيوصلك تذكير يوم ${days.join(' و ')} من كل شهر الساعة ${fmt(time)}` : '✓ اتقفل التذكير', 'ok');
        } catch (err) {
            setMsg(msg, ErrorHandler.getErrorMessage ? ErrorHandler.getErrorMessage(err) : 'مقدرناش نحفظ دلوقتي', 'bad');
        } finally { b.disabled = false; }
    });
}

export function mountV47Settings({ api }) {
    css();
    const s = document.getElementById('subj-box'); if (s) mountSubjects(s, api);
    const w = document.getElementById('work-box'); if (w) mountWork(w);
    const t = document.getElementById('test-box'); if (t) mountTest(t);
    // نسخة الخادم (لو اتغيرت من جهاز تاني)
    getPrefs({ fresh: true }).then(() => { /* tm:prefs بيحدّث الأقسام */ }).catch(() => {});
    if (location.hash) setTimeout(() => { const el = document.querySelector(location.hash); if (el) el.scrollIntoView({ block: 'start' }); }, 300);
}
