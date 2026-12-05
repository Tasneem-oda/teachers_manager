/**
 * meet-link.js — v52: فتح رابط الحصة (زوم / جوجل ميت / تيمز …) مع «ابدأ الحصة»
 *
 * ليه الرابط ماكانش بيفتح:
 *  - الرابط متسجّل من غير https:// (مثلًا meet.google.com/abc) ← المتصفح كان بيفتحه كصفحة جوه البرنامج
 *  - الرابط مكتوب جنبه كلام (مثلًا «رابط الحصة: https://…»)
 *  - الفتح كان بيحصل بعد انتظار (رسالة «في حصة تانية شغالة» أو طلب للخادم) ← المتصفح بيمنع النوافذ الجديدة
 *  - حصة المجموعة: «ابدأ الحصة» ماكانش بيفتح الرابط خالص
 * والحل: الرابط بيتنضف، وبيتفتح مع الضغطة نفسها، ولو المتصفح منعه بيظهر زرار كبير «افتح رابط الحصة».
 */

/** نضّف الرابط: أول رابط في الكلام، ولو من غير بروتوكول نضيف https:// */
export function normalizeLink(raw) {
    let s = String(raw == null ? '' : raw).trim();
    if (!s) return '';
    s = s.replace(/[‎‏‪-‮]/g, '');
    const m = s.match(/(https?:\/\/|zoommtg:\/\/|msteams:\/\/)[^\s<>"'،]+/i) || s.match(/(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[^\s<>"'،]*)?/i);
    if (!m) return '';
    let url = m[0].replace(/[).,،؛;!؟?]+$/, '');
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) url = `https://${url}`;
    try {
        const u = new URL(url);
        if (!/^(https?|zoommtg|msteams):$/.test(u.protocol)) return '';
        if (/^https?:$/.test(u.protocol) && !/\./.test(u.hostname)) return '';
        return u.href;
    } catch (e) { return ''; }
}

let cssDone = false;
function css() {
    if (cssDone) return; cssDone = true;
    const st = document.createElement('style');
    st.id = 'meet-css';
    st.textContent = `.meet-bar{position:fixed;inset-inline:12px;top:calc(12px + env(safe-area-inset-top));z-index:100000;display:flex;align-items:center;gap:10px;padding:12px 14px;border-radius:16px;background:#1F4D3A;color:#fff;box-shadow:0 12px 30px rgba(0,0,0,.28);max-width:560px;margin:0 auto;animation:meetIn .25s ease-out}
    @keyframes meetIn{from{transform:translateY(-20px);opacity:0}to{transform:none;opacity:1}}
    .meet-bar .t{flex:1;min-width:0;font-size:.92rem;line-height:1.5}
    .meet-bar .t small{display:block;opacity:.8;font-size:.78rem;direction:ltr;text-align:right;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .meet-bar a.go{flex:0 0 auto;background:#fff;color:#1F4D3A;font-weight:800;border-radius:12px;padding:10px 16px;text-decoration:none;white-space:nowrap}
    .meet-bar button.x{flex:0 0 auto;background:none;border:0;color:#fff;opacity:.75;font-size:1.2rem;cursor:pointer;padding:4px 6px}`;
    document.head.appendChild(st);
}

/** زرار كبير لفتح الرابط (لو المتصفح منع الفتح التلقائي، أو للرجوع للرابط) */
export function showMeetBar(raw, { title = 'افتح رابط الحصة' } = {}) {
    const url = normalizeLink(raw);
    if (!url) return null;
    css();
    document.querySelectorAll('.meet-bar').forEach((x) => x.remove());
    const bar = document.createElement('div');
    bar.className = 'meet-bar';
    bar.setAttribute('role', 'status');
    let host = url;
    try { host = new URL(url).host; } catch (e) { /* تجاهل */ }
    bar.innerHTML = `<div class="t"><b>🔗 ${title}</b><small></small></div><a class="go" target="_blank" rel="noopener">افتح</a><button type="button" class="x" aria-label="إخفاء">✕</button>`;
    bar.querySelector('small').textContent = host;
    bar.querySelector('a.go').href = url;
    bar.querySelector('a.go').addEventListener('click', () => setTimeout(() => bar.remove(), 400));
    bar.querySelector('button.x').addEventListener('click', () => bar.remove());
    document.body.appendChild(bar);
    setTimeout(() => { if (bar.isConnected) bar.remove(); }, 45000);
    return bar;
}

/**
 * افتح رابط الحصة دلوقتي (لازم تتنادي جوه ضغطة المستخدم)
 * @returns {boolean} اتفتح ولا لأ (لو لأ بيظهر زرار «افتح رابط الحصة»)
 */
export function openMeetLink(raw, { fallback = true } = {}) {
    const url = normalizeLink(raw);
    if (!url) return false;
    let w = null;
    try { w = window.open(url, '_blank'); } catch (e) { w = null; }
    if (w) { try { w.opener = null; } catch (e) { /* تجاهل */ } }
    try { sessionStorage.setItem(`tm_meet_opened_${url}`, String(Date.now())); } catch (e) { /* تجاهل */ }
    if (!w && fallback) showMeetBar(url, { title: 'المتصفح منع فتح الرابط — دوس «افتح»' });
    return !!w;
}

/** اتفتح من شوية (عشان مانعرضش زرار الرابط تاني) */
export function openedRecently(raw, ms = 5 * 60000) {
    const url = normalizeLink(raw);
    try { const t = Number(sessionStorage.getItem(`tm_meet_opened_${url}`)); return !!t && Date.now() - t < ms; } catch (e) { return false; }
}

/** أي عنصر عليه data-meet="الرابط": الضغط عليه بيفتح الرابط في تاب جديد (والعنصر نفسه يكمّل شغله) */
export function installMeetLinks(root = document) {
    if (root.__meetInstalled) return;
    root.__meetInstalled = true;
    root.addEventListener('click', (e) => {
        const a = e.target.closest && e.target.closest('[data-meet]');
        if (!a || a.getAttribute('aria-disabled') === 'true') return;
        const link = a.getAttribute('data-meet');
        if (link) openMeetLink(link, { fallback: false });
    }, true);
}
