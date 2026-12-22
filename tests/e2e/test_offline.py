"""اختبار حقيقي على Chrome: الفتح الفوري من الجهاز + من غير نت + إرسال الطابور في الخلفية (Background Sync)."""
import asyncio, base64, json, time, urllib.request
from playwright.async_api import async_playwright

SITE = 'http://127.0.0.1:8770'
MOCK = 'http://127.0.0.1:8766'
N8N = 'https://vmi3639126.contaboserver.net/webhook'
REF = 'qdpnupgqvjxlrmwwgmij'
results = []

def ok(name, cond, extra=''):
    results.append((name, bool(cond), extra))
    print(('✅ ' if cond else '❌ ') + name + (f'  — {extra}' if extra else ''))

def jwt(exp):
    enc = lambda o: base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip('=')
    return enc({'alg': 'HS256', 'typ': 'JWT'}) + '.' + enc({'sub': 'u1', 'exp': exp, 'role': 'authenticated'}) + '.sig'

def mock_log():
    return json.loads(urllib.request.urlopen(MOCK + '/__log').read())

hits = {}
version = {'students': 1}

async def api_route(route):
    url = route.request.url
    path = url.split('/webhook')[1].split('?')[0]
    hits[path] = hits.get(path, 0) + 1
    await asyncio.sleep(1.2)   # السيرفر بطيء
    if path == '/get-students':
        body = {'success': True, 'data': {'students': [{'id': 's1', 'name': 'طالب v%d' % version['students']}], 'total': 1}}
    elif path == '/get-dashboard':
        body = {'success': True, 'data': {'todayLessonsCount': 3}}
    else:
        body = {'success': True, 'data': {}}
    await route.fulfill(status=200, headers={'content-type': 'application/json', 'access-control-allow-origin': '*'}, body=json.dumps(body))

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await browser.new_context(service_workers='allow')
        # أي طلب خارجي (CDN، OneSignal…) بيتقفل؛ n8n بيروح للسيرفر الوهمي البطيء
        async def other(route):
            u = route.request.url
            if u.startswith(SITE) or u.startswith(MOCK):
                await route.continue_()
            elif u.startswith(N8N):
                await api_route(route)
            else:
                await route.abort()
        await ctx.route('**/*', other)
        exp = int(time.time()) + 3600
        await ctx.add_init_script(f"""
            try {{
              localStorage.setItem('user_profile', JSON.stringify({{ id: 'u1', name: 'مدرس اختبار' }}));
              localStorage.setItem('sb-{REF}-auth-token', JSON.stringify({{ access_token: '{jwt(exp)}', refresh_token: 'r', expires_at: {exp}, user: {{ id: 'u1' }} }}));
            }} catch (e) {{}}
        """)
        page = await ctx.new_page()
        page.on('pageerror', lambda e: print('   [pageerror]', str(e)[:160]))

        async def fresh_page(q=''):
            # صفحة جديدة = جلسة جديدة (ReadCache في sessionStorage بيتمسح) — زي ما المدرس يفتح البرنامج تاني
            nonlocal page
            await page.close()
            page = await ctx.new_page()
            page.on('pageerror', lambda e: print('   [pageerror]', str(e)[:160]))
            await page.goto(SITE + '/e2e.html' + q)
            await page.evaluate('window.__ready')

        async def timed(expr):
            return await page.evaluate("""async (expr) => { const t0 = performance.now(); let v, err = null;
                try { v = await eval(expr); } catch (e) { err = (e && e.error && e.error.code) || String(e); }
                return { ms: Math.round(performance.now() - t0), v, err }; }""", expr)

        await page.goto(SITE + '/e2e.html')
        await page.evaluate('window.__ready')

        # ---------------- 1) أول فتحة: من السيرفر (بطيء) وبتتحفظ على الجهاز
        r1 = await timed("T.api.getStudents(1, 20)")
        ok('أول فتحة بتيجي من السيرفر', r1['err'] is None and r1['ms'] >= 1100 and hits.get('/get-students') == 1, f"{r1['ms']}ms، طلبات={hits.get('/get-students')}, err={r1['err']}")
        await page.wait_for_timeout(300)

        # ---------------- 2) فتح البرنامج تاني: فوري من الجهاز + تحديث في الخلفية
        version['students'] = 2
        await fresh_page()
        r2 = await timed("T.api.getStudents(1, 20)")
        s2 = json.dumps(r2['v'], ensure_ascii=False)
        ok('الفتحة التانية فورية من الجهاز', r2['err'] is None and r2['ms'] < 400 and 'v1' in s2, f"{r2['ms']}ms")
        await page.wait_for_timeout(2200)
        ok('اتحدّث في الخلفية من السيرفر', hits.get('/get-students') == 2, f"طلبات={hits.get('/get-students')}")
        ok('الصفحة اتبلّغت إن فيه بيانات جديدة (tm:swr-updated)', await page.evaluate('window.__swr') == 1)
        r2b = await timed("T.api.getStudents(1, 20)")
        ok('الرسم التاني بالبيانات الجديدة ومن غير طلب', 'v2' in json.dumps(r2b['v'], ensure_ascii=False) and hits.get('/get-students') == 2, f"{r2b['ms']}ms")

        # ---------------- 3) من غير نت خالص: البيانات موجودة
        await fresh_page()
        await ctx.set_offline(True)
        r3 = await timed("T.api.getStudents(1, 20)")
        ok('من غير نت: الطلاب بيتعرضوا من الجهاز', r3['err'] is None and 'v2' in json.dumps(r3['v'], ensure_ascii=False), f"{r3['ms']}ms err={r3['err']}")
        await ctx.set_offline(False)

        # ---------------- 4) بيانات «النهارده» من يوم تاني مابتتعرضش والنت شغال
        await timed("T.api.getDashboard()")
        await page.evaluate("""async () => { const k = '/get-dashboard'; const e = await T.store.get('u1', k); e.day = '2000-01-01';
            await T.store.put('u1', k, e.data, null);
            const d = await new Promise((res) => { const r = indexedDB.open('tm-offline', 1); r.onsuccess = () => res(r.result); });
            await new Promise((res) => { const t = d.transaction('data', 'readwrite'); t.objectStore('data').put({ ...e, day: '2000-01-01' }, 'u1|' + k); t.oncomplete = res; }); }""")
        await fresh_page()
        before = hits.get('/get-dashboard', 0)
        r4 = await timed("T.api.getDashboard()")
        ok('الرئيسية المحفوظة من يوم تاني بتستنى السيرفر (مش بتعرض حصص امبارح)', r4['ms'] >= 1100 and hits.get('/get-dashboard') == before + 1, f"{r4['ms']}ms")
        await fresh_page()
        await ctx.set_offline(True)
        await page.evaluate("""async () => { const d = await new Promise((res) => { const r = indexedDB.open('tm-offline', 1); r.onsuccess = () => res(r.result); });
            await new Promise((res) => { const t = d.transaction('data', 'readwrite'); const s = t.objectStore('data'); const q = s.get('u1|/get-dashboard');
              q.onsuccess = () => { s.put({ ...q.result, day: '2000-01-01' }, 'u1|/get-dashboard'); }; t.oncomplete = res; }); }""")
        r4b = await timed("T.api.getDashboard()")
        ok('…لكن من غير نت بتتعرض (أحسن من شاشة فاضية)', r4b['err'] is None and r4b['v'] is not None, f"{r4b['ms']}ms err={r4b['err']}")
        await ctx.set_offline(False)

        # ---------------- 5) الطابور: Background Sync من الـ Service Worker والبرنامج مقفول
        urllib.request.urlopen(MOCK + '/__reset')
        await fresh_page()
        await page.evaluate("navigator.serviceWorker.register('sw.js')")
        await page.evaluate("navigator.serviceWorker.ready")
        await page.evaluate(f"""async () => {{
            T.Outbox.add({{ endpoint: '/save-lesson', body: {{ client_request_id: 'req-1', student_id: 's1', action: 'complete' }}, label: 'الحصة' }});
            await new Promise((r) => setTimeout(r, 300));
            await T.store.setAuth({{ token: 'tok-sw', exp: {exp}, uid: 'u1', base: '{MOCK}/webhook', at: Date.now() }});
        }}""")
        idb_list = await page.evaluate("""async () => { const d = await new Promise((res) => { const r = indexedDB.open('tm-offline', 1); r.onsuccess = () => res(r.result); });
            return await new Promise((res) => { const q = d.transaction('outbox').objectStore('outbox').get('list'); q.onsuccess = () => res(q.result); }); }""")
        ok('الطابور اتنسخ لـ IndexedDB عشان sw.js يشوفه', isinstance(idb_list, list) and len(idb_list) == 1 and idb_list[0]['uid'] == 'u1')
        cdp = await ctx.new_cdp_session(page)
        await cdp.send('ServiceWorker.enable')
        regs = []
        cdp.on('ServiceWorker.workerRegistrationUpdated', lambda e: regs.extend(e['registrations']))
        await page.wait_for_timeout(500)
        reg_id = next((r['registrationId'] for r in regs if r['scopeURL'].startswith(SITE)), None)
        # المدرس قفل البرنامج (مفيش صفحة مفتوحة من الموقع)
        await page.goto('about:blank')
        await page.wait_for_timeout(300)
        await cdp.send('ServiceWorker.dispatchSyncEvent', {'origin': SITE, 'registrationId': reg_id, 'tag': 'tm-outbox', 'lastChance': False})
        await page.wait_for_timeout(1500)
        log = mock_log()
        sent = [x for x in log if x['path'] == '/webhook/save-lesson']
        ok('sw.js بعت الحصة في الخلفية والبرنامج مقفول', len(sent) == 1 and sent[0]['auth'] == 'Bearer tok-sw' and 'req-1' in sent[0]['body'], f"طلبات={len(sent)}")
        # المدرس فتح البرنامج: الطابور بيتنضّف من غير ما يتبعت تاني
        await page.goto(SITE + '/e2e.html')
        await page.evaluate('window.__ready')
        await page.evaluate("T.Outbox.flush()")
        cnt = await page.evaluate("T.Outbox.count()")
        log2 = [x for x in mock_log() if x['path'] == '/webhook/save-lesson']
        ok('فتح البرنامج بعدها: الطابور فاضي ومفيش إرسال مكرر', cnt == 0 and len(log2) == 1, f"في الطابور={cnt}، إرسال={len(log2)}")

        # ---------------- 6) الصفحة مفتوحة قدام المدرس: sw.js بيسيبها هي تبعت (معاها توكن متجدد)
        await page.evaluate("window.__msgs = []")
        await cdp.send('ServiceWorker.dispatchSyncEvent', {'origin': SITE, 'registrationId': reg_id, 'tag': 'tm-outbox', 'lastChance': False})
        await page.wait_for_timeout(800)
        ok('الصفحة مفتوحة: sw.js بيطلب منها تبعت بدل ما يبعت هو', 'tm:outbox-flush' in (await page.evaluate('window.__msgs')))

        # ---------------- 7) التوكن خلص: sw.js مابيبعتش ومابيمسحش (الصفحة هتبعت لما تتفتح)
        urllib.request.urlopen(MOCK + '/__reset')
        await page.evaluate(f"""async () => {{ await T.store.setOutbox([{{ id: 'req-2', endpoint: '/save-lesson', method: 'POST', body: {{ client_request_id: 'req-2' }}, uid: 'u1' }}]);
            await T.store.setAuth({{ token: 'old', exp: {int(time.time()) - 60}, uid: 'u1', base: '{MOCK}/webhook' }}); }}""")
        await page.goto('about:blank')
        await cdp.send('ServiceWorker.dispatchSyncEvent', {'origin': SITE, 'registrationId': reg_id, 'tag': 'tm-outbox', 'lastChance': False})
        await page.wait_for_timeout(800)
        await page.goto(SITE + '/e2e.html')
        await page.evaluate('window.__ready')
        left = await page.evaluate("""async () => { const d = await new Promise((res) => { const r = indexedDB.open('tm-offline', 1); r.onsuccess = () => res(r.result); });
            return await new Promise((res) => { const q = d.transaction('outbox').objectStore('outbox').get('list'); q.onsuccess = () => res(q.result); }); }""")
        ok('توكن منتهي: sw.js مابعتش والطلب لسه محفوظ', len([x for x in mock_log() if x['path'] == '/webhook/save-lesson']) == 0 and any(x['id'] == 'req-2' for x in (left or [])))

        # ---------------- 8) تحضير الصفحات: ملفات students.html نفسها بتتخزن (تتفتح من غير نت لأول مرة)
        await page.evaluate("navigator.serviceWorker.controller && navigator.serviceWorker.controller.postMessage({ type: 'tm:warm', pages: ['students.html'] })")
        await page.wait_for_timeout(2500)
        cached = await page.evaluate("""async () => { const keys = []; for (const n of await caches.keys()) { const c = await caches.open(n); for (const r of await c.keys()) keys.push(r.url); } return keys; }""")
        page_js = [k for k in cached if '/js/' in k and 'v=125' in k]
        ok('تحضير صفحة الطلاب خزّن الصفحة وملفاتها', any(k.rstrip('/').endswith('/students.html') or k.endswith('/students') for k in cached) and len(page_js) >= 3, f"ملفات js={len(page_js)}")
        await ctx.set_offline(True)
        await page.goto(SITE + '/students.html')
        title = await page.title()
        ok('صفحة الطلاب بتفتح من غير نت', 'مفيش نت' not in title and len(title) > 0, title)
        await ctx.set_offline(False)

        # ---------------- 9) بعد حفظ من الجهاز: القراءة الجاية من السيرفر (مش النسخة القديمة)
        await fresh_page()
        await timed("T.api.getStudents(1, 20)")          # فوري من الجهاز
        await page.wait_for_timeout(1500)
        await timed("T.api.updateStudent ? T.api.updateStudent('s1', { name: 'x' }) : null")
        await fresh_page()
        n0 = hits.get('/get-students', 0)
        r9 = await timed("T.api.getStudents(1, 20)")
        ok('بعد حفظ: القراءة الجاية بتستنى السيرفر (مابتعرضش القديم)', r9['ms'] >= 1100 and hits.get('/get-students') == n0 + 1, f"{r9['ms']}ms")
        await fresh_page()
        r9b = await timed("T.api.getStudents(1, 20)")
        ok('…وبعدها الفتح الفوري يرجع تاني', r9b['ms'] < 400, f"{r9b['ms']}ms")

        # ---------------- 10) صفحة مابتتحدّثش لوحدها (زي الكتب/الإعدادات): السيرفر الأول، والمحفوظ من غير نت بس
        await fresh_page('?swr=0')
        r10 = await timed("T.api.getStudents(1, 20)")
        ok('صفحة من غير تحديث تلقائي: البيانات من السيرفر', r10['ms'] >= 1100, f"{r10['ms']}ms")
        await fresh_page('?swr=0')
        await ctx.set_offline(True)
        r10b = await timed("T.api.getStudents(1, 20)")
        ok('…ومن غير نت بتتعرض من الجهاز', r10b['err'] is None and r10b['v'] is not None, f"{r10b['ms']}ms err={r10b['err']}")
        await ctx.set_offline(False)

        # ---------------- 11) تسجيل الخروج بيمسح البيانات المحفوظة
        await page.goto(SITE + '/e2e.html')
        await page.evaluate('window.__ready')
        await page.evaluate("T.store.clear()")
        gone = await page.evaluate("T.store.get('u1', '/get-students?page=1&limit=20')")
        ok('المسح بيشيل البيانات المحفوظة', gone is None)
        await browser.close()

    bad = [r for r in results if not r[1]]
    print(f"\n{len(results) - len(bad)}/{len(results)} عدّوا")
    raise SystemExit(1 if bad else 0)

asyncio.run(main())
