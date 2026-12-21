# تقرير جاهزية DevOps — Teachers Manager
تاريخ: 2026-12-21 · الفرعين: `teachers_manager` (البرنامج) و `monitor` (المونيتور) · كل التغييرات على `test` بس

## القرار: 🟡 جاهز لـ DevOps بشروط
الـ CI والفحص بعد النشر والمراقبة الدورية كلهم موجودين ومجرّبين. فاضل 3 حاجات يدوية **قبل** نقل test ← main (الجدول تحت: 1، 2، 3).

## 1) اللي اتعمل
### فرع البرنامج
| الملف | الوظيفة |
|---|---|
| `.gitignore` (اتقوّى) | منع ‎.dev.vars‎، المفاتيح، الشهادات، النسخ الاحتياطية |
| `.env.example` | أسماء متغيرات CI بس — من غير قيم |
| `.assetsignore` (اتقوّى) | معاينة Cloudflare مابتنشرش `.github` و `scripts` و `ops` و `_config.yml` |
| `_config.yml` (جديد) | **الإنتاج (GitHub Pages)** مابينشرش `scripts` و `ops` و `worker.js` و `wrangler.jsonc` |
| `scripts/ci/scan-secrets.mjs` | فحص أسرار للملفات + كل سطر جديد في الـ commits (anon مسموح) |
| `scripts/ci/check-app.mjs` | صياغة 114 ملف JS، توحيد رقم النسخة، حراسة SEO (robots/sitemap/canonical/noindex)، الملفات المخفية، العزل عن المونيتور، رؤوس الحماية |
| `scripts/ci/deps-audit.mjs` + `audit-allowlist.json` | مكتبات CDN مثبّتة على نسخة + npm audit. استثناء مؤقت مشروط (لحد 2027-03-31) لثغرة pdfjs |
| `scripts/ci/smoke.mjs` | بعد النشر: النسخة، الصفحات، الأرشفة، الملفات المخفية، `/s/`، و16 endpoint لازم يرفضوا من غير تسجيل |
| `scripts/ops/rollback-app.sh` | `prod` = revert على main (GitHub Pages) · `preview` = wrangler rollback |
| `.github/workflows/app-ci.yml` | على كل PR/push لـ test و main |
| `.github/workflows/app-smoke.yml` | بعد كل نشر + كل 6 ساعات على الإنتاج. لو فشل: Issue بخطوات الرجوع + تليجرام |
| `.github/workflows/app-db-backup.yml` | نسخة ليلية مشفّرة AES-256 (14 يوم) + تأكيد إنها بترجع + نسخة workflows الـ n8n (اختياري) |
| `ops/INTEGRATION_CONTRACT.md` · `ops/RESTORE.md` | العقد الكامل · خطوات الاسترجاع |
| `ops/sql/05_backup_role.sql` · `ops/sql/06_audit_and_health.sql` | مستخدم قراءة للنسخ · سجل الأحداث + جدول الصحة |

### فرع المونيتور (مستقل تمامًا)
| الملف | الوظيفة |
|---|---|
| `.gitignore` (جديد) · `.env.example` · `_config.yml` | عزل الأسرار + عدم نشر scripts/ops |
| `scripts/ci/check-monitor.mjs` | صياغة، config.js جوه العقد (owner-*/academy/payment-request + anon بس)، **العزل عن البرنامج**، حماية CSV |
| `scripts/ci/scan-secrets.mjs` · `deps-audit.mjs` | نسخ مستقلة |
| `scripts/ci/smoke-monitor.mjs` | الصفحة، السكربتات، noindex، الملفات المخفية، 9 endpoints لازم يرفضوا |
| `.github/workflows/monitor-ci.yml` · `monitor-smoke.yml` | CI + فحص بعد النشر وكل 6 ساعات |
| `ops.js` | قسمين جداد: 🩺 صحة النظام · 🧾 سجل الأحداث الحرجة |
| `ops/MONITOR_CONTRACT.md` | جزء المونيتور من العقد |

### n8n (مش في أي فرع)
| Workflow | الحالة |
|---|---|
| **TM Health Watch** `zdKgtOuUXKefxKVw` | ✅ شغال كل 15 دقيقة: الموقع، النسخة = main، الأرشفة، المونيتور، Supabase Auth، حماية الـ API، قاعدة البيانات، التذكيرات، الإشعارات، النشاط، الأخطاء، الأوفلاين. الفشل ← TM Error Handler ← تليجرام (تنبيه كل 3 ساعات لنفس المشكلة). مابيحفظش تشغيلات النجاح. **عقدة الحفظ متوقفة لحد SQL 06.** |
| runners المؤقتة | اتأرشفت |

## 2) نتايج الفحص الفعلي (2026-12-21)
- CI محليًا: البرنامج ✅ كله · المونيتور ✅ كله · فحص الأسرار في تاريخ الفرعين كله (378 commit): **مفيش أسرار**.
- اختبارات سلبية: رقم نسخة مختلف، noindex، مفتاح تليجرام، مفتاح GATE_KEY، endpoint برنامج جوه المونيتور، رابط n8n غريب ← كلهم اتمسكوا ✅.
- Health Watch على الإنتاج: 16 فحص ✅، تحذير واحد (رؤوس الحماية).
- من غير تسجيل دخول: 16 endpoint برنامج + 9 مونيتور كلهم 401/403 ✅. الـ endpoints المقيّدة بالباقة 403 USE_PLAN_GATE ✅.

## 3) اكتشافات مهمة
| # | الاكتشاف | الخطورة | الحل |
|---|---|---|---|
| D1 | المستودعين **عامّين** مش خاصّين | P1 | أي حد يقدر يقرا الكود. مفيش أسرار فيهم دلوقتي، والـ CI بيمنع أي سر جديد. لو عايزة تخليهم خاصّين: يدوي 6 |
| D2 | 3 مفاتيح مكتوبة جوه كود n8n: مفتاح plan-gate (9 workflows)، مفتاح wallet-sms، **توكن بوت تليجرام** (TM Error Handler) | P1 | يدوي 1 |
| D3 | الإنتاج على **GitHub Pages** (مش Cloudflare Workers): `_headers` مش متطبق ← مفيش nosniff / X-Frame-Options على الموقع الحقيقي | P1 | يدوي 2 |
| D4 | الإنتاج كان بينشر `worker.js` و `wrangler.jsonc` للعامة، وأي `ops/*.md` كان هيتنشر ويتأرشف | P2 | اتحل بـ `_config.yml` (بيتفعّل لما يتنقل على main) |
| D5 | ثغرة pdfjs-dist 5.6.205 (CVE-2026-16633: JavaScript من PDF) | P2 (محمي) | البرنامج بيفتح الملفات بـ enableScripting:false. الترقية لـ 6.2.108+ قبل 2027-03-31 |
| D6 | Cloudflare بيضيف robots مُدار (بيمنع بوتات تدريب الذكاء الاصطناعي) | معلومة | جوجل مسموح والـ Sitemap موجود ✅ — الفحوصات بقت تفهم ده |
| D7 | تغييرات `subscriptions` المباشرة وإضافة أدمن مابتتسجلش | P2 | SQL 06 (مستني موافقتك) |

## 4) مطلوب يدويًا (بالترتيب)
| # | الخطوة | فين | ليه |
|---|---|---|---|
| **1** | **غيّر الـ 3 مفاتيح (rotate) وانقلهم لـ Credentials:** (أ) بوت تليجرام: @BotFather ← /revoke ← توكن جديد ← n8n Credentials ← Telegram API، وعدّل «Telegram Text» في TM Error Handler يستخدمه. (ب) wallet-sms: Credential من نوع Header Auth (اسم `X-TM-Key`، قيمة جديدة) على عقدة الـ Webhook (Authentication = Header Auth) + نفس القيمة في تطبيق SMS Forwarder، وامسح «Check Key». (ج) plan-gate: Header Auth Credential `X-TM-Gate` على Webhook الـ 9 workflows المقيّدة + نفسها في عقدة الإرسال في plan-gate | n8n | أداتي مابتقدرش تعمل Credentials. المفاتيح دي ظاهرة لأي حد عنده دخول على n8n أو نسخة منه |
| **2** | **رؤوس الحماية للإنتاج:** Cloudflare ← teachers-manager.online ← Rules ← Transform Rules ← Modify Response Header ← Set static: `X-Content-Type-Options: nosniff` · `X-Frame-Options: SAMEORIGIN` · `Referrer-Policy: strict-origin-when-cross-origin` (لكل الطلبات) | Cloudflare | GitHub Pages بيتجاهل `_headers` |
| **3** | **موافقة على SQL 06** (سجل الأحداث + جدول الصحة). بعدها: تشغيله + تفعيل عقدة «Save Health» في TM Health Watch + تحديث owner_ops_api (فيه قسمين health و audit) | قاعدة البيانات | auto mode وقف تشغيله لأنه بيضيف جداول و triggers على الإنتاج |
| 4 | **Secrets للـ GitHub Actions** (كل فرع لوحده): البرنامج: `TELEGRAM_BOT_TOKEN`، `TELEGRAM_CHAT_ID` (التوكن الجديد من 1)، `SUPABASE_DB_URL`، `BACKUP_PASSPHRASE` (32 حرف عشوائي — احفظيه في مكان آمن، من غيره النسخ مابترجعش)، اختياري `N8N_API_KEY`. المونيتور: `TELEGRAM_BOT_TOKEN`، `TELEGRAM_CHAT_ID` | GitHub ← Settings ← Secrets and variables ← Actions | من غيرهم: الـ CI شغال عادي، بس مفيش تنبيه تليجرام من GitHub ومفيش نسخ احتياطي |
| 5 | **حماية main** في الفرعين: Settings ← Branches ← Add rule ← `main` ← Require a pull request + Require status checks: `فحص الأسرار`، `الصياغة والنسخة و SEO والعزل` (أو `الصياغة والعقد والعزل` للمونيتور)، `الاعتماديات` | GitHub | ده اللي بيخلّي الـ CI «بوابة» فعلًا. الـ proxy عندي بيمنع إعدادها |
| 6 | (اختياري) نسخ احتياطي: نفّذ `ops/sql/05_backup_role.sql` في Supabase SQL Editor (مش n8n) | Supabase | مستخدم قراءة بس للنسخ |
| 7 | (اختياري) لو عايزة المستودعين خاصّين: Settings ← Danger Zone ← Change visibility. ⚠️ GitHub Pages المجاني بيقف على المستودعات الخاصة (الإنتاج والمونيتور هيقعوا) — محتاج GitHub Pro أو نقل الإنتاج لـ Cloudflare Workers الأول | GitHub | |

## 5) أول خطوات اختبار
1. افتحي PR البرنامج و PR المونيتور على GitHub ← تبويب Checks ← لازم كله أخضر (أول تشغيل لـ Actions).
2. بعد الدمج على test: Actions ← **app-smoke** هيشتغل لوحده على المعاينة ويستنى v123.
3. Actions ← **app-db-backup** ← Run workflow: من غير Secrets هيعدّي بتحذير (ده المتوقع). بعد يدوي 4: لازم يطلع Artifact.
4. n8n ← TM Health Watch ← Executions: الفشل بس بيتحفظ. تجربة التنبيه: افتحي الـ workflow ← Execute (يدوي مابيبعتش تليجرام؛ التنبيه الحقيقي من التشغيل المجدول بس).
5. بعد «انقل على الرئيسي»: app-smoke على main لازم يعدّي، و `/worker.js` على الإنتاج لازم يرجّع 404 (بسبب `_config.yml`).

## 6) الرجوع
| التغيير | الرجوع |
|---|---|
| ملفات الفرعين | Revert للـ PR (مفيش أي تغيير في كود التشغيل نفسه غير `ops.js` في المونيتور) |
| `_config.yml` على الإنتاج | امسحه (GitHub Pages يرجع للإعداد الافتراضي) |
| TM Health Watch | n8n ← Unpublish |
| SQL 06 (لو اتنفذ) | سطور ROLLBACK في أول الملف |
