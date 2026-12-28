/**
 * v101: الاختبارات اللي المدرس بعتها للطالب (صفحة الطالب)
 *  - قايمة بالاختبارات + حالة كل واحد (لسه / جاوب 7 من 10 / كتب إجابته / اتصحّح)
 *  - تفاصيل الاختبار: الأسئلة والإجابة الصح واختيار الطالب في كل محاولة
 *  - تعديل الاختبار (العنوان والأسئلة والاختيارات والإجابة الصح) أو مسحه
 *  - تصحيح الإجابة المكتوبة (درجة + ملاحظة بتوصل للطالب)
 *  - إضافة اختبار من برّه البرنامج: لينك (Google Forms وغيره) أو أسئلة المدرس مكتوبة
 */
import { api } from './api.js?v=128';
import { Formatters, ErrorHandler, tmConfirm, cleanMsg } from './utils.js?v=128';
import { icon } from './icons.js?v=128';
import { cleanTestLink, packTest, parseExternalTest } from './external-test.js?v=128';

const esc = Formatters.escapeHtml;
const LET = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'];
const errMsg = (e) => cleanMsg((e && e.error && e.error.message) || (e && e.message) || '', 'حصلت مشكلة، جرّب تاني.');
const when = (d) => { try { return new Date(d).toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long' }) + ' ' + new Date(d).toLocaleTimeString('ar-EG-u-nu-latn', { hour: 'numeric', minute: '2-digit' }); } catch (e) { return ''; } };
const day = (d) => { try { return new Date(d).toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long' }); } catch (e) { return ''; } };
const nq = (t) => (t.kind === 'quiz' ? ((t.payload && t.payload.questions) || []).length : 0);
const typeLabel = (t) => (nq(t) ? `${nq(t)} سؤال` : parseExternalTest(t) ? 'لينك خارجي' : 'مكتوب');

function modal(html, cls = '') {
    const w = document.createElement('div');
    w.className = `modal active stt-modal ${cls}`;
    w.setAttribute('role', 'dialog');
    w.setAttribute('aria-modal', 'true');
    w.innerHTML = `<div class="modal-content"><button type="button" class="stt-x" data-close aria-label="قفل">${icon('x', { size: 18 })}</button>${html}</div>`;
    const close = () => { document.removeEventListener('keydown', onKey); w.remove(); };
    const onKey = (e) => { if (e.key === 'Escape' && document.querySelector('.stt-modal:last-of-type') === w) close(); };
    w.addEventListener('click', (e) => { if (e.target === w || e.target.closest('[data-close]') && e.target.closest('.stt-modal') === w) close(); });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(w);
    w.close = close;
    return w;
}
async function busy(btn, fn) {
    if (btn) { btn.disabled = true; btn.dataset.t = btn.innerHTML; btn.textContent = 'ثانية…'; }
    try { return await fn(); } catch (e) { ErrorHandler.showError(errMsg(e)); return null; } finally { if (btn && btn.isConnected) { btn.disabled = false; btn.innerHTML = btn.dataset.t; } }
}

function statusChip(t) {
    const l = t.last;
    if (!l) return '<span class="stt-chip wait">لسه ماجاوبش</span>';
    if (t.kind === 'quiz') {
        const x = l.total ? l.score / l.total : 0;
        return `<span class="stt-chip ${x >= 0.8 ? 'ok' : x >= 0.5 ? 'mid' : 'low'}">جاوب ${l.score} من ${l.total}${t.attempts > 1 ? ` · ${t.attempts} مرات` : ''}</span>`;
    }
    return l.graded ? `<span class="stt-chip ok">اتصحّح${l.teacher_score != null ? ` · ${Number(l.teacher_score)}` : ''}</span>` : `<span class="stt-chip new">${parseExternalTest(t) ? 'خلّص — محتاج تصحيح' : 'كتب إجابته — محتاجة تصحيح'}</span>`;
}

/** كارت الاختبارات في صفحة الطالب */
export function mountStudentTests(root, student) {
    if (!root || !student) return { refresh() {} };
    let tests = null;
    const render = () => {
        if (tests === null) { root.innerHTML = '<p class="muted stt-small">بنحمّل الاختبارات اللي اتبعتت…</p>'; return; }
        if (!tests.length) { root.innerHTML = '<p class="muted stt-small">لسه مابعتّش اختبارات للطالب ده. لما تبعت اختبار هيظهر هنا ومعاه إجابات الطالب.</p>'; return; }
        const shown = tests.slice(0, 4);
        root.innerHTML = `<div class="stt-h">الاختبارات اللي اتبعتت</div>
            <div class="stt-list">${shown.map((t) => `<button type="button" class="stt-row" data-t="${esc(t.id)}">
                <span class="stt-main"><b>${esc(t.title)}</b><small>${esc(day(t.created_at))} · ${typeLabel(t)}</small></span>${statusChip(t)}</button>`).join('')}</div>
            ${tests.length > 4 ? `<button type="button" class="btn btn-sm btn-ghost" data-all>كل الاختبارات (${tests.length})</button>` : ''}`;
        root.querySelectorAll('[data-t]').forEach((b) => { b.onclick = () => openDetail(b.dataset.t, { onChange: refresh }); });
        const all = root.querySelector('[data-all]');
        if (all) all.onclick = () => openAll();
    };
    const openAll = () => {
        const w = modal(`<h3>اختبارات ${esc(student.name || '')}</h3><div class="stt-list">${tests.map((t) => `<button type="button" class="stt-row" data-t="${esc(t.id)}">
            <span class="stt-main"><b>${esc(t.title)}</b><small>${esc(day(t.created_at))} · ${typeLabel(t)}</small></span>${statusChip(t)}</button>`).join('')}</div>`);
        w.querySelectorAll('[data-t]').forEach((b) => { b.onclick = () => { w.close(); openDetail(b.dataset.t, { onChange: refresh }); }; });
    };
    async function refresh() {
        try { const r = await api.studentTests('list', { student_id: student.id }); tests = r.tests || []; } catch (e) { if (tests === null) { root.innerHTML = `<p class="muted stt-small">${esc(errMsg(e))}</p>`; return; } }
        render();
    }
    render();
    refresh();
    window.addEventListener('tm:test-sent', () => setTimeout(refresh, 400));
    // جاي من تنبيه «الطالب جاوب»
    const want = new URLSearchParams(location.search).get('test');
    if (want && /^[0-9a-f-]{36}$/i.test(want)) setTimeout(() => openDetail(want, { onChange: refresh }), 300);
    return { refresh };
}

/** تفاصيل اختبار + إجابات الطالب */
export async function openDetail(testId, { onChange } = {}) {
    const w = modal('<p class="muted">بنحمّل…</p>', 'stt-wide');
    const box = w.querySelector('.modal-content');
    let d;
    try { d = await api.studentTests('get', { test_id: testId }); } catch (e) { box.querySelector('p').textContent = errMsg(e); return; }
    const t = d.test;
    const ext = parseExternalTest(t);
    const answers = d.answers || [];
    let pick = 0;
    const draw = () => {
        const a = answers[pick] || null;
        const qs = (a && a.snapshot && a.snapshot.questions) || (t.payload && t.payload.questions) || [];
        const edited = a && t.kind === 'quiz' && JSON.stringify(a.snapshot && a.snapshot.questions) !== JSON.stringify(t.payload && t.payload.questions);
        box.innerHTML = `<button type="button" class="stt-x" data-close aria-label="قفل">${icon('x', { size: 18 })}</button>
            <h3>${esc(t.title)}</h3>
            <p class="muted stt-small">اتبعت ${esc(when(t.created_at))}${t.updated_at ? ` · اتعدّل ${esc(when(t.updated_at))}` : ''}</p>
            <div class="stt-actions">
                <button type="button" class="btn btn-sm" data-edit>${icon('edit', { size: 15 })} تعديل</button>
                <button type="button" class="btn btn-sm btn-outline stt-danger" data-del>${icon('trash', { size: 15 })} مسح</button>
            </div>
            ${answers.length > 1 ? `<div class="stt-attempts" role="tablist">${answers.map((x, i) => `<button type="button" role="tab" data-a="${i}" class="${i === pick ? 'on' : ''}" aria-selected="${i === pick}">${i === 0 ? 'آخر محاولة' : `محاولة ${answers.length - i}`}${x.total ? ` · ${x.score}/${x.total}` : ''}</button>`).join('')}</div>` : ''}
            ${a ? `<div class="stt-result ${t.kind === 'quiz' ? (a.score / (a.total || 1) >= 0.8 ? 'ok' : a.score / (a.total || 1) >= 0.5 ? 'mid' : 'low') : ''}">
                    ${t.kind === 'quiz' ? `<b>${a.score} من ${a.total}</b>` : '<b>إجابة الطالب</b>'}<span>${esc(when(a.at))}</span></div>`
                : '<div class="stt-result wait"><b>الطالب لسه ماجاوبش</b><span>أول ما يجاوب من صفحة المتابعة هيوصلك تنبيه وتشوف إجاباته هنا.</span></div>'}
            ${edited ? '<p class="stt-note">الأسئلة دي زي ما كانت وقت ما الطالب جاوب (الاختبار اتعدّل بعدها).</p>' : ''}
            ${t.kind === 'quiz' ? `<ol class="stt-qs">${qs.map((q, i) => {
                const mine = a && a.answers ? a.answers[i] : null;
                return `<li class="stt-q"><p>${esc(q.q)}</p><div class="stt-opts">${q.options.map((op, j) => {
                    const right = j === q.answer; const chosen = mine === j;
                    return `<div class="stt-opt ${right ? 'right' : ''} ${chosen && !right ? 'wrong' : ''}"><span class="stt-let">${LET[j] || j + 1}</span><span>${esc(op)}</span>${right ? '<em>✓ الصح</em>' : ''}${chosen ? `<em class="pick">${right ? 'اختيار الطالب ✓' : 'اختيار الطالب ✗'}</em>` : ''}</div>`;
                }).join('')}${a && mine == null ? '<small class="muted">ماجاوبش السؤال ده</small>' : ''}</div></li>`;
            }).join('')}</ol>`
            : `${ext ? `<a class="stt-link" href="${esc(ext.url)}" target="_blank" rel="noopener noreferrer">${icon('externalLink', { size: 18 })}<span><b>افتح الاختبار</b><small dir="ltr">${esc(ext.host)}</small></span></a>` : ''}
               ${ext && !ext.note ? '' : `<details class="stt-text-q" ${a ? '' : 'open'}><summary>${ext ? 'ملاحظتك للطالب' : 'نص الاختبار'}</summary><div>${esc(ext ? ext.note : (t.payload && t.payload.text) || '').replace(/\n/g, '<br>')}</div></details>`}
               ${a ? `<div class="stt-answer">${esc(a.text || '').replace(/\n/g, '<br>')}</div>
                 <form class="stt-grade"><b>تصحيحك (بيوصل للطالب)</b>
                    <label>الدرجة (اختياري)<input name="score" type="number" min="0" max="1000" step="any" inputmode="decimal" value="${a.teacher_score == null ? '' : esc(a.teacher_score)}"></label>
                    <label>ملاحظتك<textarea name="note" rows="3" maxlength="1000" placeholder="مثلًا: ممتاز، راجع النقطة التانية">${esc(a.teacher_note || '')}</textarea></label>
                    <button type="submit" class="btn btn-sm">${a.graded_at ? 'تحديث التصحيح' : 'حفظ التصحيح'}</button></form>` : ''}`}`;
        box.querySelectorAll('[data-a]').forEach((b) => { b.onclick = () => { pick = Number(b.dataset.a); draw(); }; });
        box.querySelector('[data-edit]').onclick = () => openEditor(t, { answered: answers.length > 0, onSaved: () => { w.close(); if (onChange) onChange(); openDetail(t.id, { onChange }); } });
        box.querySelector('[data-del]').onclick = async (e) => {
            if (!await tmConfirm(`«${t.title}» هيتشال من صفحة الطالب${answers.length ? ' ومن هنا (إجابات الطالب مش هتظهر تاني)' : ''}.`, { title: 'تمسح الاختبار؟', ok: 'أيوه، امسحه', danger: true })) return;
            busy(e.target, async () => { await api.studentTests('delete', { test_id: t.id }); ErrorHandler.showSuccess('الاختبار اتمسح'); w.close(); if (onChange) onChange(); });
        };
        const g = box.querySelector('.stt-grade');
        if (g) g.onsubmit = (e) => {
            e.preventDefault();
            busy(g.querySelector('button'), async () => {
                await api.studentTests('grade', { test_id: t.id, answer_id: a.id, score: g.score.value, note: g.note.value.trim() });
                a.teacher_score = g.score.value === '' ? null : Number(g.score.value); a.teacher_note = g.note.value.trim(); a.graded_at = new Date().toISOString();
                ErrorHandler.showSuccess('التصحيح اتحفظ ووصل للطالب'); if (onChange) onChange(); draw();
            });
        };
    };
    draw();
}

// خانات الاختبار الخارجي: مشتركة بين الإضافة والتعديل
const extFields = ({ url = '', note = '' } = {}) => `
    <label class="stt-lbl">لينك الاختبار<input name="url" inputmode="url" dir="ltr" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://forms.gle/…" value="${esc(url)}"></label>
    <label class="stt-lbl">الأسئلة أو ملاحظة للطالب<textarea name="note" rows="5" maxlength="6000" placeholder="الزق أسئلتك هنا، أو اكتب ملاحظة زي: الاختبار 20 دقيقة">${esc(note)}</textarea></label>`;
/** بيقرا الخانات ← نص الاختبار، أو null بعد ما يوضّح الغلط */
function readExtFields(f) {
    const stop = (msg, el) => { ErrorHandler.showError(msg); el.focus(); return null; };
    if (!f.title.value.trim()) return stop('اكتب اسم للاختبار.', f.title);
    const raw = f.url.value.trim();
    if (!raw && !f.note.value.trim()) return stop('حط لينك الاختبار أو اكتب الأسئلة.', f.url);
    const link = raw ? cleanTestLink(raw) : { url: '' };
    return link.error ? stop(link.error, f.url) : packTest({ url: link.url, note: f.note.value });
}

// اللي اتكتب ولسه مااتبعتش (لو النافذة اتقفلت بالغلط)
const extDrafts = {};
/** إضافة اختبار من برّه البرنامج وبعته لصفحة الطالب */
export function openExternalTest(student) {
    const w = modal(`<h3>اختبار من عندك لـ${esc(student.name || 'الطالب')}</h3>
        <p class="muted stt-small">حط لينك اختبار جاهز (Google Forms أو أي موقع)، أو الزق أسئلتك. هيظهر في صفحة الطالب، ولما يرد هيوصلك تنبيه وتحط درجته.</p>
        <form class="stt-edit" novalidate>
            <label class="stt-lbl">اسم الاختبار<input name="title" maxlength="120" placeholder="مثلًا: اختبار الوحدة التانية"></label>
            ${extFields()}
            <div class="stt-actions stt-save"><button type="submit" class="btn">ابعت للطالب</button><button type="button" class="btn btn-outline" data-close>إلغاء</button></div>
        </form>`);
    const f = w.querySelector('form');
    const names = ['title', 'url', 'note'];
    const draft = extDrafts[student.id];
    if (draft) names.forEach((n) => { f[n].value = draft[n]; });
    f.oninput = () => { extDrafts[student.id] = Object.fromEntries(names.map((n) => [n, f[n].value])); };
    f.title.focus();
    f.onsubmit = (e) => {
        e.preventDefault();
        const text = readExtFields(f);
        if (!text) return;
        busy(f.querySelector('[type=submit]'), async () => {
            await api.studentPortal({ action: 'test_send', student_id: student.id, title: f.title.value.trim(), kind: 'text', text });
            delete extDrafts[student.id];
            ErrorHandler.showSuccess('الاختبار اتبعت لصفحة الطالب');
            w.close();
            window.dispatchEvent(new CustomEvent('tm:test-sent', { detail: { student_id: student.id } }));
        });
    };
}

/** تعديل الاختبار */
export function openEditor(t, { answered = false, onSaved } = {}) {
    const qs = JSON.parse(JSON.stringify((t.payload && t.payload.questions) || []));
    const ext = parseExternalTest(t);
    const w = modal('', 'stt-wide');
    const box = w.querySelector('.modal-content');
    const draw = () => {
        box.innerHTML = `<button type="button" class="stt-x" data-close aria-label="قفل">${icon('x', { size: 18 })}</button>
            <h3>تعديل الاختبار</h3>
            ${answered ? '<p class="stt-note">الطالب جاوب قبل كده — إجاباته القديمة هتفضل محفوظة زي ما هي، والتعديل بيظهر له في المرة الجاية.</p>' : ''}
            <form class="stt-edit">
                <label class="stt-lbl">اسم الاختبار<input name="title" maxlength="120" required value="${esc(t.title)}"></label>
                ${t.kind === 'quiz' ? `<div class="stt-eqs">${qs.map((q, i) => `<fieldset class="stt-eq" data-i="${i}">
                    <legend>سؤال ${i + 1}</legend>
                    <textarea data-q rows="2" maxlength="600" aria-label="نص السؤال ${i + 1}">${esc(q.q)}</textarea>
                    ${q.options.map((op, j) => `<div class="stt-eopt"><input type="radio" name="ans${i}" value="${j}" ${q.answer === j ? 'checked' : ''} aria-label="الإجابة الصح"><input data-o="${j}" maxlength="300" value="${esc(op)}" aria-label="اختيار ${j + 1}">${q.options.length > 2 ? `<button type="button" class="btn btn-sm btn-ghost" data-rmo="${j}" aria-label="شيل الاختيار">${icon('x', { size: 14 })}</button>` : ''}</div>`).join('')}
                    <div class="stt-eq-act">${q.options.length < 6 ? '<button type="button" class="btn btn-sm btn-ghost" data-addo>+ اختيار</button>' : ''}
                        ${qs.length > 1 ? `<button type="button" class="btn btn-sm btn-ghost stt-danger" data-rmq>${icon('trash', { size: 14 })} شيل السؤال</button>` : ''}</div>
                    <small class="muted">علّم الدايرة جنب الإجابة الصح.</small>
                </fieldset>`).join('')}</div>
                ${qs.length < 40 ? '<button type="button" class="btn btn-sm btn-outline" data-addq>+ سؤال جديد</button>' : ''}`
                : ext ? extFields(ext) : `<label class="stt-lbl">الاختبار<textarea name="text" rows="12" maxlength="8000">${esc((t.payload && t.payload.text) || '')}</textarea></label>`}
                <div class="stt-actions stt-save"><button type="submit" class="btn">حفظ التعديل</button><button type="button" class="btn btn-outline" data-close>إلغاء</button></div>
            </form>`;
        const f = box.querySelector('form');
        // نحفظ اللي اتكتب قبل أي إعادة رسم
        const sync = () => {
            box.querySelectorAll('.stt-eq').forEach((fs) => {
                const i = Number(fs.dataset.i);
                qs[i].q = fs.querySelector('[data-q]').value;
                fs.querySelectorAll('[data-o]').forEach((o) => { qs[i].options[Number(o.dataset.o)] = o.value; });
                const c = fs.querySelector(`input[name="ans${i}"]:checked`);
                qs[i].answer = c ? Number(c.value) : -1;
            });
            t.__title = f.title.value;
        };
        box.querySelectorAll('.stt-eq').forEach((fs) => {
            const i = Number(fs.dataset.i);
            const ao = fs.querySelector('[data-addo]'); if (ao) ao.onclick = () => { sync(); qs[i].options.push(''); redraw(); };
            fs.querySelectorAll('[data-rmo]').forEach((b) => { b.onclick = () => { sync(); const j = Number(b.dataset.rmo); qs[i].options.splice(j, 1); if (qs[i].answer === j) qs[i].answer = -1; else if (qs[i].answer > j) qs[i].answer--; redraw(); }; });
            const rq = fs.querySelector('[data-rmq]'); if (rq) rq.onclick = () => { sync(); qs.splice(i, 1); redraw(); };
        });
        const aq = box.querySelector('[data-addq]');
        if (aq) aq.onclick = () => { sync(); qs.push({ q: '', options: ['', ''], answer: -1 }); redraw(); const l = box.querySelectorAll('[data-q]'); if (l.length) l[l.length - 1].focus(); };
        f.onsubmit = (e) => {
            e.preventDefault();
            const title = f.title.value.trim();
            if (!title) return ErrorHandler.showError('اكتب اسم للاختبار.');
            const p = { test_id: t.id, title };
            if (t.kind === 'quiz') {
                sync();
                const bad = qs.findIndex((q) => !q.q.trim() || q.options.filter((o) => o.trim()).length < 2 || q.answer < 0 || !String(q.options[q.answer] || '').trim());
                if (bad >= 0) {
                    ErrorHandler.showError(`سؤال ${bad + 1}: اكتب السؤال واختيارين على الأقل وعلّم الإجابة الصح.`);
                    const fs = box.querySelectorAll('.stt-eq')[bad]; if (fs) fs.scrollIntoView({ block: 'center' });
                    return;
                }
                // نشيل الاختيارات الفاضية من غير ما الإجابة الصح تتلخبط
                p.questions = qs.map((q) => {
                    const keep = q.options.map((o, j) => ({ o: o.trim(), j })).filter((x) => x.o);
                    return { q: q.q.trim(), options: keep.map((x) => x.o), answer: keep.findIndex((x) => x.j === q.answer) };
                });
            } else if (ext) {
                p.text = readExtFields(f);
                if (!p.text) return;
            } else {
                p.text = f.text.value;
                if (!p.text.trim()) return ErrorHandler.showError('الاختبار فاضي.');
            }
            busy(f.querySelector('[type=submit]'), async () => {
                await api.studentTests('update', p);
                ErrorHandler.showSuccess('الاختبار اتعدّل');
                w.close();
                if (onSaved) onSaved();
            });
        };
    };
    const redraw = () => { const keepTitle = t.__title; draw(); if (keepTitle != null) box.querySelector('[name=title]').value = keepTitle; };
    draw();
}
