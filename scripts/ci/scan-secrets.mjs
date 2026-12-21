#!/usr/bin/env node
// فحص الأسرار — فرع البرنامج. بدون أي مكتبات خارجية.
// الاستخدام:
//   node scripts/ci/scan-secrets.mjs                 ← الملفات المتتبعة دلوقتي
//   node scripts/ci/scan-secrets.mjs --range A..B    ← كمان كل سطر اتضاف في الـ commits دي
// بيفشل (exit 1) لو لقى أي مفتاح حقيقي. مفتاح Supabase بدور anon مسموح (عام بطبيعته).
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';

const RULES = [
    ['Supabase service_role / أي JWT مش anon', /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, 'jwt'],
    ['Supabase secret key', /sb_secret_[A-Za-z0-9_-]{16,}/g],
    ['OpenAI key', /\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{24,}/g],
    ['Anthropic key', /\bsk-ant-[A-Za-z0-9_-]{24,}/g],
    ['Google API key', /\bAIza[0-9A-Za-z_-]{35}\b/g],
    ['Telegram bot token', /\b\d{8,10}:AA[A-Za-z0-9_-]{30,}\b/g],
    ['GitHub token', /\b(?:ghp|gho|ghs|ghu|ghr)_[A-Za-z0-9]{30,}\b|\bgithub_pat_[A-Za-z0-9_]{40,}\b/g],
    ['OneSignal REST key', /\bos_v2_app_[a-z0-9]{40,}\b/g],
    ['Cloudflare API token (قيمة مكتوبة)', /CLOUDFLARE_API_TOKEN\s*[:=]\s*['"]?[A-Za-z0-9_-]{30,}/g],
    ['n8n API key', /\bn8n_api_[A-Za-z0-9]{20,}\b/g],
    ['Postgres URI بكلمة سر', /postgres(?:ql)?:\/\/[^:\s'"]+:[^@\s'"]{6,}@[^\s'"]+/g],
    ['Private key', /-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/g],
    ['مفتاح مشترك مكتوب في الكود (KEY/SECRET/TOKEN = قيمة طويلة)', /\b(?:[A-Z0-9_]*(?:SECRET|TOKEN|PASSWORD|PASSWD|PRIVATE|GATE_KEY|API_KEY|X_TM_KEY))\s*[:=]\s*['"`][A-Za-z0-9_\-+/=]{20,}['"`]/g],
];
// ملفات مش بتتفحص (صور/خطوط/مكتبات مضغوطة طرف تالت)
const SKIP = /\.(png|jpe?g|gif|webp|ico|svg|woff2?|ttf|otf|mp3|mp4|webm|pdf|zip)$|^assets\/kids\/LICENSE/i;

function jwtRole(tok) {
    try { return JSON.parse(Buffer.from(tok.split('.')[1], 'base64url').toString()).role || ''; } catch { return ''; }
}
function check(text, where, out) {
    for (const [name, re, kind] of RULES) {
        re.lastIndex = 0;
        let m;
        while ((m = re.exec(text))) {
            if (kind === 'jwt' && jwtRole(m[0]) === 'anon') continue;
            const line = text.slice(0, m.index).split('\n').length;
            out.push(`${where}:${line}  ${name}  (${m[0].slice(0, 8)}…)`);
        }
    }
}
const out = [];
const files = execFileSync('git', ['ls-files', '-z']).toString().split('\0').filter(Boolean);
for (const f of files) {
    if (SKIP.test(f)) continue;
    try { if (statSync(f).size > 3_000_000) continue; check(readFileSync(f, 'utf8'), f, out); } catch { /* ملف اتمسح */ }
}
const i = process.argv.indexOf('--range');
if (i > 0 && process.argv[i + 1]) {
    const diff = execFileSync('git', ['log', '-p', '--no-color', '--format=@@commit %h', process.argv[i + 1]], { maxBuffer: 1 << 28 }).toString();
    let commit = '';
    const added = [];
    for (const l of diff.split('\n')) {
        if (l.startsWith('@@commit ')) commit = l.slice(9);
        else if (l.startsWith('+') && !l.startsWith('+++')) added.push(`${l.slice(1)}\u0000${commit}`);
    }
    for (const a of added) { const [t, c] = a.split('\u0000'); check(t, `commit ${c}`, out); }
}
if (out.length) {
    console.error(`❌ لقيت ${out.length} سر محتمل:\n` + [...new Set(out)].map((x) => '  - ' + x).join('\n'));
    console.error('\nالحل: شيل القيمة من الكود وحطها في n8n Credentials أو GitHub Secrets، وغيّر المفتاح نفسه (rotate) لأنه بقى مكشوف.');
    process.exit(1);
}
console.log(`✅ فحص الأسرار: ${files.length} ملف — مفيش أسرار.`);
