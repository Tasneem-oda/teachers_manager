# AGENTS.md — قواعد أي مطوّر أو ذكاء اصطناعي في فرع البرنامج

> اقرا بالترتيب قبل أي تعديل: هذا الملف ← [`ARCHITECTURE.md`](ARCHITECTURE.md) ← [`docs/ADR/`](docs/ADR/). الرد على صاحبة المشروع بالعربي (مصري).

## 1) قواعد غير قابلة للتفاوض
1. **العزل:** ممنوع إضافة أو نسخ أي ملف أو كود أو endpoint خاص بالمونيتور (`owner-*`، `TM_DASH_CONFIG`، ملفات `monitor`). الربط عبر n8n وقاعدة البيانات بس، حسب «عقد التكامل المشترك» في `ARCHITECTURE.md`.
2. **الأسرار:** ممنوع أي مفتاح أو كلمة سر أو token في الكود أو الـ workflows أو التوثيق. المسموح الوحيد: Supabase URL ومفتاح `anon`. المستودع **عام**.
3. **الصلاحيات (Auth/IDOR):** الـ uid والباقة وصلاحية الأدمن بتتحدد في n8n/قاعدة البيانات من JWT، **أبدًا** من الـ body أو localStorage. أي استعلام لازم يتقيّد بـ `teacher_id` بتاع صاحب الـ JWT. أي endpoint مقيّد بالباقة يتنادى عن طريق `/plan-gate` بس.
4. **المدخلات:** أي نص من المستخدم بيتعرض في HTML يتعمله escape. أي قيمة رايحة SQL في n8n تبقى parameter (Postgres node 2.4 بصيغة `{{a}},{{b}}`)، مش string concatenation.
5. **أخطاء الإنتاج:** ممنوع مسح بيانات أو تعطيل trigger لإصلاح مشكلة. الخطأ يتسجّل (`n8n_errors`)، والمستخدم يشوف رسالة واضحة، والـ Outbox مايرميش حصص (`SUBSCRIPTION_LOCKED` ← break مش drop).
6. **جوجل:** ممنوع `noindex` على صفحة في `sitemap.xml`، أو تغيير canonical، أو `Disallow: /` لـ `*`، أو تغيير `CNAME`.
7. **الكاش:** أي تعديل في js/css = رفع `APP_VERSION` في `sw.js` و`?v=N` في كل المراجع بنفس الرقم.
8. **الفروع:** الشغل على `test` بس. النقل على `main` لما صاحبة المشروع تقول «انقل على الرئيسي».

## 2) التنفيذ المحدود (Minimal Diff)
- عدّل أقل عدد ملفات يحقق الطلب. ممنوع إعادة تسمية أو تنسيق أو «تحسين» ملفات مش مطلوبة.
- ممنوع اختراع ميزة مش مطلوبة أو كسر قرار في `docs/ADR/` — لو القرار محتاج يتغيّر: ADR جديد الأول.
- أي تغيير حساس (auth، القفل، الدفع، SQL، الاستضافة، رؤوس الحماية) لازم يكون معاه **خطة Rollback** في وصف الـ PR (وفي أول ملف SQL).

## 3) التحديث الإلزامي
ممنوع إنهاء أي تعديل جوهري من غير تحديث التوثيق في نفس الـ PR:
| لو غيّرت | حدّث |
|---|---|
| endpoint جديد/اتشال/اتغيّر اسمه أو طريقته | `ARCHITECTURE.md` §4 + `scripts/ci/smoke.mjs` (لو محمي) + `ops/INTEGRATION_CONTRACT.md` |
| جدول/دالة/trigger (`ops/sql/*`) | `ARCHITECTURE.md` §5 + ADR جديد لو القرار جديد |
| أي بند في «العقد المشترك» | الجدول في **الفرعين** (متطابق) + PR في المونيتور |
| الاستضافة أو `_headers` | `ARCHITECTURE.md` §2 + Cloudflare rule «TM security headers» |
| قرار معماري | `docs/ADR/NNN-عنوان.md` جديد (مابنعدّلش ADR قديم، بنكتب واحد يحل محله) |

## 4) فحص الدلتا (شغّل اللي يخص الملف اللي اتغيّر بس)
| الملف المعدّل | الأوامر |
|---|---|
| أي ملف | `node scripts/ci/scan-secrets.mjs` · `node scripts/ci/check-docs.mjs --base origin/test` |
| `js/*.js` · `css/*` · `*.html` | `node scripts/ci/check-app.mjs` (صياغة، النسخة، الملفات المتنادية، العزل، SEO) |
| مكتبة CDN | `node scripts/ci/deps-audit.mjs` |
| `js/api.js` · `js/auth.js` · `js/session.js` · `js/sidebar.js` | + بعد الدمج على test: `app-smoke` (16 endpoint لازم يرفضوا من غير تسجيل) + تجربة حساب مشترك وحساب منتهي على المعاينة |
| `js/api.js` (القراءة/الطابور) · `js/offline-store.js` · `sw.js` · `js/pwa-install.js` · `js/auto-refresh.js` | + `bash tests/e2e/run.sh` (20 فحص أوفلاين + 4 تحديث النسخة على Chrome) — وأي endpoint يتضاف لـ `SWR_PATHS` أو للطابور يتراجع على ADR-002 |
| `worker.js` · `404.html` · `s/*` | + `app-smoke` (فحص `/s/`) + فتح رابط طالب حقيقي على المعاينة |
| `robots.txt` · `sitemap.xml` · canonical/meta | `check-app.mjs` (حراسة SEO) |
| `_config.yml` · `.assetsignore` · `_headers` | `check-app.mjs` + `app-smoke` (الملفات المخفية) + Health Watch (`app_headers`) |
| `ops/sql/*` | تجربة داخل transaction بتتلغي (`RAISE EXCEPTION 'ROLLBACK_OK'`) قبل التنفيذ + Health Watch بعده |
| workflow في n8n | تشغيل يدوي + فحص الـ endpoint من غير JWT (لازم 401/403) + TM Health Watch يدوي |

GitHub Actions بيشغّل الفحوصات دي تلقائي: `app-ci.yml` (كل PR/push) · `app-smoke.yml` (بعد النشر + كل 6 ساعات) · `app-db-backup.yml` (ليلي).

## 5) أوامر مفيدة
```bash
node scripts/ci/check-app.mjs && node scripts/ci/scan-secrets.mjs && node scripts/ci/check-docs.mjs --base origin/test
bash scripts/ops/rollback-app.sh prod   # revert آخر merge على main (بقرار بشري بس)
```
