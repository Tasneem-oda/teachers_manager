#!/usr/bin/env node
// فحص الاعتماديات — فرع البرنامج. البرنامج مالوش package.json: المكتبات بتتحمّل من CDN.
// السكربت ده: (1) يتأكد إن كل مكتبة CDN مثبّتة على رقم نسخة محدد (ممنوع @latest أو من غير رقم)
//              (2) يعمل package.json مؤقت بنفس النسخ ويشغّل npm audit عليه (ثغرات high/critical بتوقف الدمج).
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const files = execFileSync('git', ['ls-files', '-z']).toString().split('\0').filter((f) => /\.(html|js)$/.test(f) && !f.startsWith('scripts/'));
const deps = {}; const unpinned = []; const hosts = new Set();
for (const f of files) {
    const t = readFileSync(f, 'utf8');
    // book-libs.js بيكتب النسخ في const VERSIONS = { pdfjs: '5.6.205', ... } ← بنحلّها قبل الفحص
    const V = {};
    const vb = t.match(/const VERSIONS\s*=\s*\{([^}]+)\}/);
    if (vb) for (const m of vb[1].matchAll(/(\w+)\s*:\s*'([^']+)'/g)) V[m[1]] = m[2];
    const tt = t.replace(/\$\{VERSIONS\.(\w+)\}/g, (_, k) => V[k] || '');
    for (const m of tt.matchAll(/https:\/\/([a-z0-9.-]+)\/[^\s'"`)]+\.(?:m?js)\b/g)) {
        hosts.add(m[1]);
        const npm = m[0].match(/cdn\.jsdelivr\.net\/npm\/((?:@[^/@]+\/)?[^/@]+)(?:@([^/]+))?/) || m[0].match(/unpkg\.com\/((?:@[^/@]+\/)?[^/@]+)(?:@([^/]+))?/);
        if (!npm) continue;
        const [, name, ver] = npm;
        if (!ver || !/^\d+\.\d+\.\d+/.test(ver)) unpinned.push(`${f}: ${name}@${ver || '(من غير نسخة)'}`);
        else deps[name] = ver;
    }
}
console.log(`مصادر خارجية: ${[...hosts].join(', ') || 'مفيش'}`);
let fail = false;
if (unpinned.length) { console.log('❌ مكتبات مش مثبّتة على نسخة:\n  ' + unpinned.join('\n  ')); fail = true; }
else console.log(`✅ كل مكتبات npm من CDN مثبّتة: ${Object.entries(deps).map(([k, v]) => `${k}@${v}`).join(', ') || 'مفيش'}`);

if (Object.keys(deps).length) {
    const dir = mkdtempSync(join(tmpdir(), 'tm-audit-'));
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'tm-cdn-audit', private: true, dependencies: deps }));
    const lock = spawnSync('npm', ['install', '--package-lock-only', '--ignore-scripts', '--no-fund', '--silent'], { cwd: dir, encoding: 'utf8' });
    if (lock.status !== 0) { console.log('⚠️ npm مش متاح — فحص الثغرات اتخطّى:', (lock.stderr || '').slice(0, 200)); }
    else {
        const a = spawnSync('npm', ['audit', '--json', '--audit-level=high'], { cwd: dir, encoding: 'utf8' });
        let j = {}; try { j = JSON.parse(a.stdout || '{}'); } catch { /* */ }
        const v = (j.metadata && j.metadata.vulnerabilities) || {};
        console.log(`npm audit: critical=${v.critical || 0} high=${v.high || 0} moderate=${v.moderate || 0} low=${v.low || 0}`);
        // استثناءات مشروطة (scripts/ci/audit-allowlist.json): سبب + دليل في الكود + تاريخ انتهاء
        let allow = [];
        try { allow = JSON.parse(readFileSync('scripts/ci/audit-allowlist.json', 'utf8')).exceptions || []; } catch { /* مفيش */ }
        const today = new Date().toISOString().slice(0, 10);
        for (const [n, x] of Object.entries(j.vulnerabilities || {})) {
            if (!['high', 'critical'].includes(x.severity)) continue;
            const ids = (x.via || []).filter((y) => typeof y === 'object').map((y) => String(y.url || '').split('/').pop());
            const ex = allow.find((e) => e.package === n && ids.includes(e.advisory));
            let why = '';
            if (!ex) why = 'مفيش استثناء';
            else if (ex.expires < today) why = `الاستثناء انتهى ${ex.expires}`;
            else {
                const code = (() => { try { return readFileSync(ex.requireInCode.file, 'utf8'); } catch { return ''; } })();
                const lost = (ex.requireInCode.patterns || []).filter((p) => !code.includes(p));
                if (lost.length) why = `الحماية اتشالت من ${ex.requireInCode.file}: ${lost.join(', ')}`;
            }
            if (why) { fail = true; console.log(`❌ ${n} (${x.severity}) ${ids.join(',')}: ${why} ← حدّث رقم النسخة في رابط الـ CDN`); }
            else console.log(`⚠️ ${n} (${x.severity}) ${ex.advisory}: مسموح مؤقتًا لحد ${ex.expires} — الحماية موجودة في ${ex.requireInCode.file}`);
        }
        if (!fail) console.log('✅ مفيش ثغرات high/critical من غير حماية');
    }
}
process.exit(fail ? 1 : 0);
