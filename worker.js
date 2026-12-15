/**
 * worker.js — v53.1: رابط صفحة الطالب (teachers-manager.online/s/<الرابط>/)
 * ------------------------------------------------------------------
 * الـ Worker ده مابيشتغلش غير لما الطلب مالوش ملف على الموقع (كل الصفحات والملفات الحالية بتتخدم زي ما هي من غير ما يعدّي عليه).
 *  - /s/<الرابط>/                    ← نفس صفحة الطالب (s/index.html)
 *  - /s/<الرابط>/manifest.webmanifest ← ملف التثبيت بتاع الطالب ده بالذات (عشان «الإضافة للشاشة الرئيسية» تفتح صفحته هو)
 *  - /s/<الرابط>  (من غير / في الآخر) ← تحويل للشكل الصح
 * (بدل ملف _redirects اللي Cloudflare ماكانش بيطبّقه)
 */
const TOKEN_RE = /^\/s\/([0-9a-f]{32})(\/(manifest\.webmanifest)?)?$/i;

export default {
    async fetch(request, env) {
        const url = new URL(request.url);
        const m = url.pathname.match(TOKEN_RE);
        if (!m) return env.ASSETS.fetch(request);
        const tok = m[1].toLowerCase();
        const base = `/s/${tok}/`;
        if (!m[2]) return Response.redirect(`${url.origin}${base}${url.search}`, 301);
        if (m[3]) {
            const manifest = {
                name: 'حصصي - Teachers Manager',
                short_name: 'حصصي',
                description: 'مواعيد حصصك وتذكير قبل الحصة ورسايل المدرس',
                id: base,
                start_url: base,
                scope: base,
                display: 'standalone',
                background_color: '#FAF9F6',
                theme_color: '#2E6B5A',
                dir: 'rtl',
                lang: 'ar',
                icons: [
                    { src: '/assets/icons/student/owl-icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
                    { src: '/assets/icons/student/owl-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
                    { src: '/assets/icons/student/owl-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
                ]
            };
            return new Response(JSON.stringify(manifest), {
                headers: { 'content-type': 'application/manifest+json; charset=utf-8', 'cache-control': 'public, max-age=3600', 'x-robots-tag': 'noindex' }
            });
        }
        if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method Not Allowed', { status: 405 });
        const page = await env.ASSETS.fetch(new Request(new URL('/s/', url).toString(), { method: request.method, headers: request.headers }));
        const headers = new Headers(page.headers);
        headers.set('cache-control', 'no-cache');
        headers.set('x-robots-tag', 'noindex, nofollow');
        headers.set('referrer-policy', 'no-referrer');
        return new Response(page.body, { status: page.status, statusText: page.statusText, headers });
    }
};
