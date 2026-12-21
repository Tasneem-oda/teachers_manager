#!/usr/bin/env node
// فحص «عقد النظام الحي» — فرع البرنامج. بيتأكد إن التوثيق ماشي مع الكود.
//   node scripts/ci/check-docs.mjs [--base <ref>]     (الافتراضي origin/test؛ بيقارن الملفات المعدّلة بالنسبة له)
// ❌ بيوقف: endpoint في الكود مش في ARCHITECTURE.md · ملف SQL اتغيّر من غير ARCHITECTURE/ADR · ملفات التوثيق ناقصة
// ⚠️ بينبّه: ملف حرج اتغيّر من غير تحديث التوثيق · جدول العقد المشترك مختلف عن فرع المونيتور
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync, appendFileSync } from 'node:fs';

const OTHER = 'https://raw.githubusercontent.com/Tasneem-oda/monitor/test/ARCHITECTURE.md';
const CRITICAL = ['js/api.js', 'js/auth.js', 'js/session.js', 'js/sidebar.js', 'js/plan.js', 'js/pay-manual.js', 'js/realtime-sync.js', 'js/track.js', 'js/config.js',
    'worker.js', '404.html', 's/index.html', 'wrangler.jsonc', '_headers', '_config.yml', '.assetsignore', 'CNAME', 'robots.txt'];
const DOCS = (f) => f === 'ARCHITECTURE.md' || f.startsWith('docs/ADR/') || f === 'ops/INTEGRATION_CONTRACT.md';

const i = process.argv.indexOf('--base');
const base = i > 0 ? process.argv[i + 1] : (process.env.DOCS_BASE || 'origin/test');
const errors = []; const warns = []; const oks = [];
const gh = !!process.env.GITHUB_ACTIONS;
const err = (t, m) => { errors.push(`${t}: ${m}`); if (gh) console.log(`::error title=${t}::${m}`); };
const warn = (t, m) => { warns.push(`${t}: ${m}`); if (gh) console.log(`::warning title=${t}::${m}`); };
const read = (f) => readFileSync(f, 'utf8');

// 0) ملفات التوثيق موجودة
for (const f of ['ARCHITECTURE.md', 'AGENTS.md', 'CLAUDE.md', 'docs/ADR/001-baseline.md', '.github/pull_request_template.md']) if (!existsSync(f)) err('توثيق ناقص', `${f} مش موجود`);
if (existsSync('CLAUDE.md') && !read('CLAUDE.md').includes('@AGENTS.md')) err('CLAUDE.md', 'لازم يستورد @AGENTS.md (مصدر واحد للقواعد)');
const arch = existsSync('ARCHITECTURE.md') ? read('ARCHITECTURE.md') : '';
const block = (t) => { const m = String(t).match(/<!-- CONTRACT:BEGIN[\s\S]*?<!-- CONTRACT:END -->/); return m ? m[0].trim() : null; };
if (!block(arch)) err('العقد المشترك', 'ARCHITECTURE.md مافيهوش علامات CONTRACT:BEGIN / CONTRACT:END');

// 1) كل endpoint في الكود لازم يكون مكتوب في ARCHITECTURE.md (والعكس تنبيه)
const tracked = execFileSync('git', ['ls-files', '-z']).toString().split('\0').filter(Boolean);
const pages = new Set(tracked.filter((f) => f.endsWith('.html')).map((f) => '/' + f.replace(/\.html$/, '').replace(/\/index$/, '')));
const code = tracked.filter((f) => (/^js\/.*\.js$/.test(f) || f === 's/index.html' || f === '404.html'));
const used = new Set();
for (const f of code) for (const m of read(f).matchAll(/['"`](\/[a-z][a-z0-9_-]+)['"`]/g)) if (!pages.has(m[1]) && !/^\/(js|css|assets|s|games)$/.test(m[1])) used.add(m[1]);
const documented = new Set([...arch.matchAll(/`(\/[a-z][a-z0-9_-]+)`/g)].map((m) => m[1]));
const missing = [...used].filter((e) => !documented.has(e)).sort();
const stale = [...documented].filter((e) => !used.has(e) && !pages.has(e) && !/^\/(s|webhook)$/.test(e)).sort();
missing.length ? err('endpoint مش موثّق', `${missing.join(' ')} ← ضيفهم في ARCHITECTURE.md §4`) : oks.push(`كل الـ ${used.size} endpoint اللي في الكود موثّقين`);
if (stale.length) warn('توثيق قديم', `${stale.join(' ')} مكتوبين في ARCHITECTURE.md ومش مستخدمين في الكود`);

// 2) الملفات المعدّلة (بالنسبة للـ base + أي تعديل لسه ماتعملوش commit)
let changed = [];
try { const mb = execFileSync('git', ['merge-base', base, 'HEAD']).toString().trim(); changed = execFileSync('git', ['diff', '--name-only', mb]).toString().split('\n').filter(Boolean); }
catch { warn('base', `مش قادر أقارن بـ ${base} — الفحوصات المعتمدة على الفرق اتخطّت`); }
const docsTouched = changed.some(DOCS);
const sql = changed.filter((f) => f.startsWith('ops/sql/'));
if (sql.length && !changed.some((f) => f === 'ARCHITECTURE.md' || f.startsWith('docs/ADR/'))) err('SQL من غير توثيق', `${sql.join(', ')} اتغيّر ← حدّث ARCHITECTURE.md §5 أو ضيف docs/ADR/NNN`);
const crit = changed.filter((f) => CRITICAL.includes(f));
if (crit.length && !docsTouched) warn('ملف حرج اتغيّر', `${crit.join(', ')} ← راجع ARCHITECTURE.md (§2/§3) و docs/ADR وحدّثهم لو العقد أو القرار اتغيّر`);
if (changed.length) oks.push(`${changed.length} ملف معدّل بالنسبة لـ ${base}`);

// 3) العقد المشترك لازم يطابق فرع المونيتور
const mine = block(arch);
if (mine) {
    try {
        const r = await fetch(OTHER, { signal: AbortSignal.timeout(10000) });
        if (r.status === 200) {
            const theirs = block(await r.text());
            if (!theirs) warn('العقد المشترك', 'فرع المونيتور لسه مافيهوش جدول العقد');
            else if (theirs !== mine) warn('العقد المشترك مختلف', 'الجدول هنا مش زي اللي في ARCHITECTURE.md بتاع المونيتور (test) ← حدّث الاتنين في نفس الوقت');
            else oks.push('العقد المشترك مطابق لفرع المونيتور');
        } else warn('العقد المشترك', `مش قادر أقرا نسخة المونيتور (${r.status})`);
    } catch (e) { warn('العقد المشترك', `مش قادر أقرا نسخة المونيتور (${e.name}) — اتخطّى`); }
    if (changed.includes('ARCHITECTURE.md')) {
        try { const old = block(execFileSync('git', ['show', `${execFileSync('git', ['merge-base', base, 'HEAD']).toString().trim()}:ARCHITECTURE.md`], { stdio: ['ignore', 'pipe', 'ignore'] }).toString()); if (old && old !== mine) warn('العقد المشترك اتغيّر', 'افتكر تعمل نفس التعديل في فرع المونيتور'); } catch { /* ملف جديد */ }
    }
}

const out = [...oks.map((x) => '✅ ' + x), ...warns.map((x) => '⚠️ ' + x), ...errors.map((x) => '❌ ' + x)].join('\n');
console.log(out);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### فحص التوثيق\n${out.split('\n').map((l) => '- ' + l).join('\n')}\n`);
process.exit(errors.length ? 1 : 0);
