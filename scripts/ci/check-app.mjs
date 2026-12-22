#!/usr/bin/env node
// فحوصات فرع البرنامج قبل الدمج (مافيش مكتبات خارجية). كل فحص بيطبع ✅ أو ❌ والسبب.
// node scripts/ci/check-app.mjs
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';

const PROD = 'https://teachers-manager.online';
const files = execFileSync('git', ['ls-files', '-z']).toString().split('\0').filter(Boolean);
const read = (f) => readFileSync(f, 'utf8');
const fails = [];
const ok = (m) => console.log('✅ ' + m);
const bad = (m) => { fails.push(m); console.log('❌ ' + m); };

// 1) صياغة كل ملفات JavaScript
const js = files.filter((f) => f.endsWith('.js') && !f.startsWith('scripts/'));
const synErr = js.filter((f) => spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' }).status !== 0);
synErr.length ? bad(`أخطاء صياغة في: ${synErr.join(', ')}`) : ok(`صياغة ${js.length} ملف JS سليمة`);

// 2) رقم النسخة: كل ?v=N لازم يبقى واحد ويساوي APP_VERSION في sw.js (الكاش immutable)
const sw = read('sw.js').match(/const APP_VERSION = (\d+);/);
const vers = new Map();
for (const f of files.filter((x) => /\.(html|js)$/.test(x) && !x.startsWith('scripts/'))) {
    for (const m of read(f).matchAll(/\.(?:js|css)\?v=(\d+)/g)) vers.set(m[1], (vers.get(m[1]) || 0) + 1);
}
if (!sw) bad('APP_VERSION مش موجود في sw.js');
else if (vers.size !== 1 || !vers.has(sw[1])) bad(`أرقام نسخ مختلفة: ${JSON.stringify(Object.fromEntries(vers))} و APP_VERSION=${sw[1]}`);
else ok(`رقم النسخة موحّد: v${sw[1]} (${vers.get(sw[1])} مرجع)`);

// 3) كل ملف js/css محلي متنادي في صفحة لازم يكون موجود
const missing = [];
for (const f of files.filter((x) => x.endsWith('.html'))) {
    for (const m of read(f).matchAll(/(?:src|href)="(\/?(?:js|css|assets)\/[^"?#]+)/g)) {
        const p = m[1].replace(/^\//, '');
        if (!existsSync(p)) missing.push(`${f} → ${p}`);
    }
}
missing.length ? bad(`ملفات متنادية ومش موجودة: ${missing.slice(0, 10).join(' | ')}`) : ok('كل ملفات js/css/assets المتنادية موجودة');

// 4) حراسة أرشفة جوجل (ممنوع تتكسر في أي نسخة)
const robots = read('robots.txt');
if (/^Disallow:\s*\/\s*$/m.test(robots)) bad('robots.txt بيمنع الموقع كله');
else if (!robots.includes(`Sitemap: ${PROD}/sitemap.xml`)) bad('robots.txt مافيهوش سطر Sitemap الصحيح');
else ok('robots.txt سليم');
if (read('CNAME').trim() !== 'teachers-manager.online') bad('CNAME اتغيّر');
const locs = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
if (!read('sitemap.xml').includes('</urlset>') || !locs.length) bad('sitemap.xml مكسور');
const seo = [];
for (const loc of locs) {
    if (!loc.startsWith(PROD + '/')) { seo.push(`${loc}: دومين غلط`); continue; }
    const path = loc.slice(PROD.length + 1) || 'index';
    const f = `${path}.html`;
    if (!existsSync(f)) { seo.push(`${loc}: الصفحة ${f} مش موجودة`); continue; }
    const h = read(f);
    if (/<meta[^>]+noindex/i.test(h)) seo.push(`${f}: فيها noindex`);
    if (!h.includes(`rel="canonical" href="${loc}"`)) seo.push(`${f}: canonical مش مطابق لـ ${loc}`);
    if (!/<title>[^<]{3,}<\/title>/.test(h)) seo.push(`${f}: من غير <title>`);
}
seo.length ? bad(`SEO: ${seo.join(' | ')}`) : ok(`SEO: ${locs.length} صفحة في الـ sitemap كلها قابلة للأرشفة و canonical صح`);

// 5) ملفات مش لازم تتنشر على الموقع (assets directory = ".")
const ai = read('.assetsignore').split('\n').map((s) => s.trim());
const need = ['*.md', '.env', '.env.*', '.git', 'wrangler.jsonc', 'worker.js', '.github', 'scripts', 'ops', '.env.example', '_config.yml'];
const lack = need.filter((x) => !ai.includes(x));
lack.length ? bad(`.assetsignore ناقصه: ${lack.join(', ')}`) : ok('.assetsignore بيمنع نشر ملفات التشغيل والأسرار');
let jk = '';
try { jk = read('_config.yml'); } catch { /* */ }
const jNeed = ['scripts', 'ops', 'worker.js', 'wrangler.jsonc', 'docs', 'ARCHITECTURE.md', 'AGENTS.md', 'CLAUDE.md'];
const jLack = jNeed.filter((x) => !new RegExp('^\\s*-\\s*' + x.replace('.', '\\.') + '\\s*$', 'm').test(jk));
jLack.length ? bad(`_config.yml (GitHub Pages = الإنتاج) ناقصه exclude: ${jLack.join(', ')}`) : ok('_config.yml بيمنع نشر ملفات التشغيل على GitHub Pages (الإنتاج)');
const envTracked = files.filter((f) => /(^|\/)\.env($|\.)/.test(f) && !f.endsWith('.env.example') || /\.dev\.vars/.test(f));
envTracked.length ? bad(`ملفات env متتبعة: ${envTracked.join(', ')}`) : ok('مفيش ملفات .env متتبعة');

// 6) العزل: مفيش كود أو endpoints خاصة بالمونيتور جوه البرنامج
const MON_FILES = ['ops.js', 'billing.js', 'payreq.js', 'nudges.js', 'reminders.js', 'academies.js', 'admin.js', 'config.js', 'search.js'];
const leak = files.filter((f) => MON_FILES.includes(f));
const monRefs = [];
for (const f of files.filter((x) => /\.(html|js)$/.test(x) && !x.startsWith('scripts/'))) {
    const t = read(f);
    if (/TM_DASH_CONFIG|webhook\/owner-|['"`]\/owner-(?:ops|dashboard|billing|admin|metrics|nudges|reminders)/.test(t)) monRefs.push(f);
}
leak.length || monRefs.length ? bad(`عزل: ملفات/مراجع مونيتور في البرنامج: ${[...leak, ...monRefs].join(', ')}`) : ok('عزل: مفيش أي كود أو endpoint خاص بالمونيتور');

// 7) رؤوس الحماية والكاش
const hd = read('_headers');
const H = ['X-Content-Type-Options: nosniff', 'X-Frame-Options: SAMEORIGIN', 'Referrer-Policy:', '/sw.js'];
const hl = H.filter((x) => !hd.includes(x));
hl.length ? bad(`_headers ناقصه: ${hl.join(', ')}`) : ok('_headers فيه رؤوس الحماية وكاش sw.js');

// 8) ملفات JSON
for (const f of ['manifest.json', 's/manifest.webmanifest', 'wrangler.jsonc']) {
    try { JSON.parse(read(f).replace(/^\s*\/\/.*$/gm, '')); } catch (e) { bad(`${f}: JSON مكسور (${e.message})`); continue; }
}
const wr = JSON.parse(read('wrangler.jsonc').replace(/^\s*\/\/.*$/gm, ''));
wr.main === 'worker.js' && wr.assets?.directory === '.' ? ok('wrangler.jsonc + manifest سليمين') : bad('wrangler.jsonc اتغيّر (main/assets)');

if (fails.length) { console.log(`\n${fails.length} فحص فشل.`); process.exit(1); }
console.log('\nكل فحوصات البرنامج عدّت.');
