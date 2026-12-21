# تقرير جاهزية DevOps — Teachers Manager
تاريخ: 2026-12-21 · الفرعين: `teachers_manager` (البرنامج) و `monitor` (المونيتور) · كل التغييرات على `test` بس

## القرار: 🟢 جاهز لـ DevOps (تحديث 2026-12-21 مساءً)
- **المستودعات تفضل عامة**: الإنتاج والمونيتور على GitHub Pages المجاني، وده متاح للمستودعات العامة بس. تحويلهم خاص = الموقع والمونيتور يقعوا (إلا باشتراك GitHub Pro)، وفحص «النسخة = main» في Health Watch يقف، ودقائق Actions تبقى محدودة. ومفيش داعي: الفحص أثبت إن مفيش ولا سر في الكود، والـ CI بيمنع أي سر جديد.
- **مفيش تغيير مفاتيح**: المفاتيح الـ 3 موجودة جوه n8n بس (مش في GitHub ولا على الموقع)، فمااتكشفتش. اتسابت زي ما هي عشان مايحصلش تعارض مع تطبيق SMS Forwarder أو البوت.
- **SQL 06 اتنفذ** + Health Watch بيحفظ كل فحص في ops_health + المونيتور بيعرض صحة النظام وسجل الأحداث.
- **مفيش أسرار مطلوبة في GitHub**: تنبيهات تليجرام بتيجي من Health Watch في n8n (كل 15 دقيقة) بالبوت الموجود. فشل CI/الفحص في GitHub بيفتح Issue (وإيميل من GitHub).
- **حماية main**: مش مفعّلة عن قصد — كل نقل للرئيسي بيتم بـ PR بعد ما الفحوصات تبقى خضرا، فمفيش تعارض مع النقل السريع لو فيه إصلاح عاجل.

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
| `ops/sql/05_backup_role.sql` · `ops/sql/06_audit_and_health.sql` | مستخدم قراءة للنسخ (اختياري) · سجل الأحداث + جدول الصحة (✅ اتنفذ) |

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
| D1 | المستودعين **عامّين** | معلومة | لازم يفضلوا عامّين عشان GitHub Pages المجاني. مفيش أسرار فيهم، والـ CI بيمنع أي سر جديد |
| D2 | 3 مفاتيح مكتوبة جوه كود n8n (plan-gate، wallet-sms، بوت تليجرام) | P2 | موجودة في n8n بس ومااتكشفتش ← اتسابت زي ما هي (قرار: مفيش تغيير مفاتيح) |
| D3 | الإنتاج على **GitHub Pages**: `_headers` مش متطبق هناك | P2 | ✅ اتحل 2026-12-21: Cloudflare Transform Rule «TM security headers» (nosniff + SAMEORIGIN + Referrer-Policy) — Health Watch بينبّه لو اتشالت |
| D4 | الإنتاج كان بينشر `worker.js` و `wrangler.jsonc` للعامة، وأي `ops/*.md` كان هيتنشر ويتأرشف | P2 | اتحل بـ `_config.yml` (بيتفعّل لما يتنقل على main) |
| D5 | ثغرة pdfjs-dist 5.6.205 (CVE-2026-16633: JavaScript من PDF) | P2 (محمي) | البرنامج بيفتح الملفات بـ enableScripting:false. الترقية لـ 6.2.108+ قبل 2027-03-31 |
| D6 | Cloudflare بيضيف robots مُدار (بيمنع بوتات تدريب الذكاء الاصطناعي) | معلومة | جوجل مسموح والـ Sitemap موجود ✅ — الفحوصات بقت تفهم ده |
| D7 | تغييرات `subscriptions` المباشرة وإضافة أدمن مابتتسجلش | P2 | ✅ اتحل (SQL 06 + audit_log) |

## 4) مطلوب يدويًا
**مفيش حاجة إجبارية.** اختياري:
| # | الخطوة | ليه |
|---|---|---|
| أ | ~~رؤوس الحماية~~ | ✅ اتعملت من Cloudflare |
| ب | نسخ احتياطي من GitHub: Secrets `SUPABASE_DB_PASSWORD` (كلمة السر زي ما هي) + `BACKUP_PASSPHRASE` | GitHub مابيسمحش بإضافة Secrets من أداة Claude. عنوان السيرفر بيتلاقي لوحده. من غيرهم الـ job بيعدّي بتحذير. الجدولة الليلية بتشتغل بعد النقل على main (GitHub بيشغّل الجدولة من الفرع الرئيسي بس) |

## 5) أول خطوات اختبار
1. افتحي PR البرنامج و PR المونيتور على GitHub ← تبويب Checks ← لازم كله أخضر (أول تشغيل لـ Actions).
2. بعد الدمج على test: Actions ← **app-smoke** هيشتغل لوحده على المعاينة ويستنى v123.
3. Actions ← **app-db-backup** ← Run workflow: من غير Secrets هيعدّي بتحذير (ده المتوقع). بعد يدوي 4: لازم يطلع Artifact.
4. المونيتور ← 🛠️ التشغيل ← 🩺 صحة النظام (بيتحدث كل 15 دقيقة). في n8n الفشل بس بيتحفظ في Executions. تجربة التنبيه: افتحي الـ workflow ← Execute (يدوي مابيبعتش تليجرام؛ التنبيه الحقيقي من التشغيل المجدول بس).
5. بعد «انقل على الرئيسي»: app-smoke على main لازم يعدّي، و `/worker.js` على الإنتاج لازم يرجّع 404 (بسبب `_config.yml`).

## 6) الرجوع
| التغيير | الرجوع |
|---|---|
| ملفات الفرعين | Revert للـ PR (مفيش أي تغيير في كود التشغيل نفسه غير `ops.js` في المونيتور) |
| `_config.yml` على الإنتاج | امسحه (GitHub Pages يرجع للإعداد الافتراضي) |
| TM Health Watch | n8n ← Unpublish |
| SQL 06 (اتنفذ 2026-12-21) | سطور ROLLBACK في أول الملف |
