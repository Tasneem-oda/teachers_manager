"""اختبار: نسخة جديدة من البرنامج بتوصل للمدرس اللي البرنامج مفتوح عنده (ومش بيفضل على القديمة)."""
import asyncio, os, re, sys
from playwright.async_api import async_playwright
SITE_DIR = sys.argv[1]; SITE = 'http://127.0.0.1:8770'
res = []
def ok(n, c, x=''): res.append(c); print(('✅ ' if c else '❌ ') + n + (f'  — {x}' if x else ''))
def bump(old, new):
    # «نشر» نسخة جديدة: نفس اللي بيحصل في أي PR (APP_VERSION + ?v=)
    for root, _, files in os.walk(SITE_DIR):
        for f in files:
            if f.endswith(('.html', '.js')):
                p = os.path.join(root, f); t = open(p, encoding='utf8').read()
                t2 = t.replace(f'?v={old}', f'?v={new}').replace(f'const APP_VERSION = {old};', f'const APP_VERSION = {new};')
                if t2 != t: open(p, 'w', encoding='utf8').write(t2)
async def main():
    cur = int(re.search(r'const APP_VERSION = (\d+);', open(os.path.join(SITE_DIR, 'sw.js')).read()).group(1))
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(service_workers='allow')
        async def rt(r):
            u = r.request.url
            if u.startswith(SITE): await r.continue_()
            elif 'cdn.onesignal.com' in u: await r.fulfill(status=200, headers={'content-type': 'application/javascript'}, body='/* OneSignal (بديل للاختبار) */')
            else: await r.abort()
        await ctx.route('**/*', rt)
        pg = await ctx.new_page()
        await pg.goto(SITE + '/students.html')
        await pg.evaluate("navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready)")
        await pg.reload(); await pg.wait_for_timeout(800)
        v1 = await pg.evaluate("fetch('sw.js').then(r => r.text()).then(t => t.match(/APP_VERSION = (\\d+)/)[1])")
        html1 = await pg.content()
        ok('النسخة الحالية شغالة ومتخزنة', f'v={cur}' in html1, f'v{v1}')
        await pg.evaluate("window.__upd = null; navigator.serviceWorker.addEventListener('message', (e) => { if (e.data && e.data.type === 'tm:sw-updated') window.__upd = e.data.version; })")
        bump(cur, cur + 1)
        # المدرس رجع للبرنامج من الخلفية ← js/pwa-install.js بيسأل عن نسخة جديدة (هنا بنعمل نفس الطلب)
        await pg.evaluate("navigator.serviceWorker.getRegistration().then((r) => r.update())")
        for _ in range(30):
            if await pg.evaluate('window.__upd'): break
            await pg.wait_for_timeout(300)
        ok('الصفحة المفتوحة عرفت إن فيه نسخة جديدة', await pg.evaluate('window.__upd') == cur + 1, str(await pg.evaluate('window.__upd')))
        await pg.reload(); await pg.wait_for_timeout(500)
        ok('بعد التحديث: الصفحة بالنسخة الجديدة (مش القديمة المحفوظة)', f'v={cur + 1}' in await pg.content())
        keys = await pg.evaluate("caches.keys()")
        ok('كاش صفحات النسخة القديمة اتمسح', f'tm-pages-v{cur}' not in keys and f'tm-pages-v{cur + 1}' in keys, ','.join(keys))
        bump(cur + 1, cur)
        await b.close()
    raise SystemExit(0 if all(res) else 1)
asyncio.run(main())
