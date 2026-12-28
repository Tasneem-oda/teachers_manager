#!/usr/bin/env node
// اختبارات الدخان بعد النشر — فرع البرنامج. قراءة بس: مابيكتبش أي بيانات.
// node scripts/ci/smoke.mjs --url https://teachers-manager.online [--expect-version 123] [--wait 600] [--api https://.../webhook]
// --wait: يستنى لحد ما sw.js يوصل للنسخة المتوقعة (Cloudflare بياخد دقيقة أو اتنين بعد الـ push).
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const BASE = String(arg('--url', '')).replace(/\/$/, '');
const API = String(arg('--api', 'https://vmi3639126.contaboserver.net/webhook')).replace(/\/$/, '');
const WANT = arg('--expect-version', '');
const WAIT = Number(arg('--wait', '0'));
if (!BASE) { console.error('لازم --url'); process.exit(2); }

const fails = [];
const ok = (m) => console.log('✅ ' + m);
const bad = (m) => { fails.push(m); console.log('❌ ' + m); };
const get = async (p, opt = {}) => {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 20000);
    try { return await fetch(p.startsWith('http') ? p : BASE + p, { redirect: 'manual', ...opt, signal: ctl.signal, headers: { 'user-agent': 'tm-smoke/1', ...(opt.headers || {}) } }); }
    finally { clearTimeout(t); }
};
// robots.txt: بيرجّع true لو مجموعة User-agent: * أو Googlebot فيها Disallow: / (يعني جوجل ممنوع)
const googleBlocked = (txt) => {
    let agents = []; let inRules = false; let blocked = false;
    for (const raw of String(txt).split('\n')) {
        const l = raw.replace(/#.*/, '').trim(); if (!l) continue;
        const [k, ...v] = l.split(':'); const key = k.trim().toLowerCase(); const val = v.join(':').trim();
        if (key === 'user-agent') { if (inRules) { agents = []; inRules = false; } agents.push(val.toLowerCase()); continue; }
        inRules = true;
        if (key === 'disallow' && val === '/' && agents.some((a) => a === '*' || a === 'googlebot')) blocked = true;
    }
    return blocked;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 0) النسخة المنشورة
let live = '';
const t0 = Date.now();
for (;;) {
    try { live = ((await (await get('/sw.js?smoke=' + Date.now())).text()).match(/const APP_VERSION = (\d+);/) || [])[1] || ''; } catch { live = ''; }
    if (!WANT || live === WANT || Date.now() - t0 > WAIT * 1000) break;
    console.log(`… النسخة المنشورة ${live || '؟'} — مستنيين ${WANT}`); await sleep(20000);
}
!live ? bad('sw.js مش بيرد أو مافيهوش APP_VERSION') : WANT && live !== WANT ? bad(`النسخة المنشورة v${live} مش v${WANT} بعد ${WAIT} ثانية`) : ok(`النسخة المنشورة v${live}`);

// 1) الصفحات الأساسية
for (const p of ['/', '/signup', '/login', '/privacy', '/terms', '/mushaf', '/kids-tafsir', '/dashboard', '/subscription', '/students', '/schedule']) {
    try {
        let r = await get(p);
        if ([301, 302, 307, 308].includes(r.status)) r = await get(new URL(r.headers.get('location'), BASE + p).toString());
        const ct = r.headers.get('content-type') || '';
        r.status === 200 && ct.includes('text/html') ? ok(`${p} 200`) : bad(`${p} رجّع ${r.status} ${ct}`);
    } catch (e) { bad(`${p} مابيردش (${e.name})`); }
}

// 2) رؤوس الحماية + الأرشفة
try {
    const r = await get('/');
    const h = (k) => r.headers.get(k) || '';
    h('x-content-type-options') === 'nosniff' && h('x-frame-options') === 'SAMEORIGIN' ? ok('رؤوس الحماية موجودة')
        : (process.argv.includes('--strict-headers') ? bad('رؤوس الحماية ناقصة على /') : console.log('⚠️ رؤوس الحماية ناقصة على / (GitHub Pages مابيقراش _headers — تتظبط من Cloudflare Transform Rules)'));
    const html = await r.text();
    /<meta[^>]+noindex/i.test(html) ? bad('الصفحة الرئيسية فيها noindex') : ok('الرئيسية من غير noindex');
    const rb = await (await get('/robots.txt')).text();
    rb.includes('Sitemap: https://teachers-manager.online/sitemap.xml') && !googleBlocked(rb) ? ok('robots.txt سليم (جوجل مسموح + Sitemap)') : bad('robots.txt بيمنع جوجل أو من غير Sitemap');
    const sm = await get('/sitemap.xml');
    sm.status === 200 && (await sm.text()).includes('<urlset') ? ok('sitemap.xml 200') : bad(`sitemap.xml ${sm.status}`);
} catch (e) { bad('فحص الرؤوس/الأرشفة: ' + e.message); }

// 3) ملفات التشغيل مش لازم تكون متاحة على الرابط
for (const p of ['/worker.js', '/wrangler.jsonc', '/.env.example', '/.gitignore', '/scripts/ci/smoke.mjs', '/ARCHITECTURE.html', '/AGENTS.html', '/docs/ADR/001-baseline.html', '/.github/workflows/app-ci.yml', '/ops/INTEGRATION_CONTRACT.md', '/ops/INTEGRATION_CONTRACT.html', '/ops/READINESS.html']) {
    try {
        const r = await get(p);
        const body = r.status === 200 ? await r.text() : '';
        // Cloudflare ممكن يرجّع 404.html بكود 404، أو صفحة الـ SPA؛ المهم إن محتوى الملف نفسه مايطلعش
        const leaked = r.status === 200 && !/<html/i.test(body.slice(0, 400));
        leaked ? bad(`${p} متاح للعامة!`) : ok(`${p} مخفي (${r.status})`);
    } catch (e) { bad(`${p}: ${e.message}`); }
}

// 4) رابط الطالب (/s/) بيشتغل ومابيوقعش
try { const r = await get('/s/smoke-test-invalid-token-000000'); r.status < 500 ? ok(`/s/ بيرد ${r.status}`) : bad(`/s/ رجّع ${r.status}`); } catch (e) { bad('/s/: ' + e.message); }

// 5) الصلاحيات: أي webhook محمي لازم يرفض طلب من غير تسجيل دخول. (طلبات قراءة فاضية — مافيش كتابة)
// اتأكدنا من طريقة كل واحد على السيرفر (2026-12-21): get-*/check-subscription/bootstrap-session = GET، الباقي POST
const PROTECTED = [
    ['GET', 'get-students'], ['GET', 'get-dashboard'], ['GET', 'get-schedules'], ['GET', 'check-subscription'], ['GET', 'get-notifications'],
    ['GET', 'get-today-lessons'], ['GET', 'bootstrap-session'], ['POST', 'export-data'], ['POST', 'plan-gate'], ['POST', 'growth'],
    ['POST', 'owner-ops'], ['POST', 'owner-dashboard'], ['POST', 'owner-billing'], ['POST', 'owner-admin'],
];
const GATED = [['POST', 'create-student'], ['POST', 'ai-chat'], ['POST', 'prepare-lesson']];   // لازم ترفض أي طلب مش جاي من plan-gate (403 USE_PLAN_GATE)
for (const [method, w] of [...PROTECTED, ...GATED]) {
    try {
        const r = await get(`${API}/${w}`, { method, headers: { 'content-type': 'application/json', origin: 'https://teachers-manager.online' }, ...(method === 'POST' ? { body: '{}' } : {}) });
        const txt = await r.text();
        if (r.status === 404) { bad(`❓ ${w} (${method}) مش موجود على n8n (404) — الـ workflow متوقف أو الاسم اتغيّر`); continue; }
        r.status === 401 || r.status === 403 ? ok(`🔒 ${w} بيرفض من غير تسجيل (${r.status})`) : bad(`🔓 ${w} رجّع ${r.status} من غير تسجيل دخول: ${txt.slice(0, 120)}`);
    } catch (e) { bad(`${w} مابيردش (${e.name})`); }
}

console.log(fails.length ? `\n❌ ${fails.length} فحص فشل` : '\n✅ كل اختبارات الدخان عدّت');
process.exit(fails.length ? 1 : 0);
