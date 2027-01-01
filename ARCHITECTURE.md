# ARCHITECTURE — فرع البرنامج (`teachers_manager`)

> المرجع الحي للفرع. أي تعديل جوهري (endpoint، جدول، صلاحية، webhook، استضافة) لازم يحدّث الملف ده في نفس الـ PR — `scripts/ci/check-docs.mjs` بيتأكد.
> التفاصيل الكاملة للحماية: [`ops/INTEGRATION_CONTRACT.md`](ops/INTEGRATION_CONTRACT.md) · القرارات وسببها: [`docs/ADR/001-baseline.md`](docs/ADR/001-baseline.md) · قواعد التعديل: [`AGENTS.md`](AGENTS.md)

## 1) دور الفرع وحدوده
| بيعمل | ممنوع يعمل |
|---|---|
| تطبيق المدرس (PWA ثابت): الطلاب، الجدول، الحصص، المجموعات، الحسابات، الكتب، الذكاء الاصطناعي، الإشعارات | أي كود أو endpoint خاص بالمونيتور (`owner-*`، `TM_DASH_CONFIG`) |
| صفحة الطالب `/s/<token>` وصفحات عامة (مصحف، تفسير، تجويد) | يقرا/يكتب قاعدة البيانات مباشرة (غير auth و Storage و `public.tm_sync`) |
| يبعت أحداث التشغيل (`/track-events`) اللي المونيتور بيقراها | يثق في uid أو plan جاي من المتصفح |

## 2) البيئات والنشر
| البيئة | الرابط | الاستضافة | من فرع |
|---|---|---|---|
| إنتاج | teachers-manager.online | GitHub Pages ورا Cloudflare · رؤوس الحماية من Cloudflare Transform Rule «TM security headers» · Cache Rule بتمنع تخزين `sw.js`/`OneSignalSDKWorker.js` | `main` |
| معاينة | test-teachers-manager.tasneemahmed2112005.workers.dev | Cloudflare Workers Builds (`worker.js` + `_headers` + `.assetsignore`) | `test` |
| API | vmi3639126.contaboserver.net/webhook | n8n (Contabo) | يدوي |
| بيانات | Supabase `qdpnupgqvjxlrmwwgmij` · schema `teachers_manager` | — | `ops/sql/*` |

## 3) الملفات الحرجة
| الملف | الدور |
|---|---|
| `js/config.js` | رابط n8n + Supabase URL + مفتاح anon (عام) |
| `js/api.js` | `apiCall` (كل الطلبات)، `SWR_PATHS`/`SWR_TODAY` (الفتح من الجهاز — ADR-002)، الـ Outbox للأوفلاين + Background Sync، `LOCK_ALLOWED` + `SUBSCRIPTION_LOCKED` |
| `js/offline-store.js` | IndexedDB `tm-offline` (data/outbox/meta) مشترك مع `sw.js` — نفس الاسم مكتوب في الملفين |
| `js/auth.js` · `js/session.js` | تسجيل الدخول وتجديد JWT |
| `js/sidebar.js` | `enforceSubscriptionLock` · `computeSubscriptionState` (لازم يطابق `tm_sub_locked`) |
| `js/plan.js` · `js/pricing.js` · `js/pay-manual.js` | الباقات + طلب الدفع ورفع الإيصال (`payment-proofs`) · قبل الإرسال بيراجع `/check-subscription`: المشترك فعلًا بيأكّد إنه تحويل جديد |
| `js/realtime-sync.js` | Supabase realtime على `public.tm_sync` |
| `js/notifications.js` · `js/push-health.js` · `OneSignalSDKWorker.js` | الإشعارات (OneSignal مدموج في `sw.js`) + إصلاح الربط |
| `js/growth.js` · `css/growth.css` | «وقت لنفسك» ([ADR-005](docs/ADR/005-growth-and-event-reminders.md)): كارت على الرئيسية ونافذة الإضافة. لو وقع الرئيسية بتكمّل عادي |
| `js/schedule-image.js` | «صورة الجدول» (v130): الأسبوع المعروض (حصص + مواعيد شخصية + «وقت لنفسك») صورة على الجهاز، من غير سيرفر. نافذة المعاينة والمشاركة مشتركة مع `js/report-image.js` |
| `js/local-reminders.js` | تذكير الحصص والمواعيد الشخصية من على الجهاز (`dueEventReminders` لازم يطابق `event_reminders_fire`) |
| `js/track.js` | `track()` و `window.__tmTrackEvent` ← `/track-events` |
| `js/book-libs.js` | pdf.js بـ `enableScripting:false` و `isEvalSupported:false` (شرط استثناء الثغرة في `scripts/ci/audit-allowlist.json`) |
| `worker.js` · `404.html` · `s/index.html` · `js/student-portal.js` | رابط الطالب `/s/<32 hex>`: المعاينة بـ `worker.js`، الإنتاج بـ `404.html` ← `/s/?t=` |
| `js/external-test.js` | شكل الاختبار الخارجي: `student_tests` بـ `kind=text` وأول سطر «🔗 لينك الاختبار: …» (من غير تغيير في السيرفر). تغيير السطر ده بيخلّي الاختبارات القديمة تظهر كنص عادي |
| `sw.js` | `APP_VERSION` = رقم `?v=N` على كل js/css (كاش immutable) · الصفحات من الجهاز أولًا · `sync`/`periodicsync` ← إرسال الطابور في الخلفية · `tm:warm` بيخزّن الصفحات وملفاتها |
| `tests/e2e/` | اختبار Chrome حقيقي للأوفلاين (`bash tests/e2e/run.sh`) |
| `robots.txt` · `sitemap.xml` · `CNAME` · canonical في الصفحات | أرشفة جوجل — ممنوع تتكسر |
| `_config.yml` · `.assetsignore` · `_headers` | اللي يتنشر واللي لأ (إنتاج / معاينة) + رؤوس المعاينة |
| `ops/sql/*.sql` | تغييرات قاعدة البيانات (كل ملف فيه ROLLBACK) |

## 4) الـ endpoints اللي البرنامج بيكلمها (n8n `/webhook/…`)
> `check-docs` بيوقف الدمج لو endpoint اتضاف في الكود ومش مكتوب هنا.

| المجموعة | endpoints |
|---|---|
| الجلسة والحساب | `/bootstrap-session` `/initialize-teacher` `/onboarding-status` `/check-subscription` `/update-profile` `/teacher-settings` `/teacher-prefs` `/teacher-tz` `/export-data` `/delete-account` `/app-hub` |
| الطلاب | `/get-students` `/get-student` `/update-student` `/update-student-info` `/delete-student` `/student-overview` `/student-billing` `/student-tests` |
| الجدول والحصص | `/get-schedules` `/create-schedule` `/update-schedule` `/delete-schedule` `/get-today-lessons` `/start-lesson` `/save-lesson` `/finalize-lesson` `/cancel-lesson` `/postpone-lesson` `/get-lesson` `/get-lesson-history` `/lesson-summary` `/lesson-tools` `/get-personal-events` `/save-personal-event` |
| وقت لنفسك + تذكير المواعيد الشخصية | `/growth` (actions: growth_get، growth_save، growth_status، growth_mark، event_rem_list، event_rem_save) |
| المجموعات | `/groups` `/group-session` `/group-billing` |
| الفلوس | `/monthly-income` `/billing-due` `/payment-request` |
| الكتب | `/list-books` `/book-uploaded` `/process-book` `/book-index` `/book-ocr` `/get-book-content` `/finish-book` `/delete-book` `/update-book-access` |
| الذكاء الاصطناعي والمقيّد بالباقة | `/plan-gate` (بيوجّه لـ create-student، ai-chat، group-ai-chat، prepare-lesson، ask-sources، create-book-source، monthly-income، teacher_assistant) `/copilot2` |
| ملاحظات وإشعارات | `/get-notes` `/create-note` `/get-notifications` `/mark-notifications-read` `/submit-suggestion` `/track-events` `/get-teaching-profile` `/update-teaching-profile` `/get-dashboard` |
| الأكاديمية | `/academy` |
| عامة (token مش JWT) | `/student-public` `/student-portal` `/student-test-answer` `/game-public` |

> **إشعارات الموبايل (داخلي في n8n، البرنامج مابيكلموش):** كل workflows الإشعارات (الصبح، قبل الحصة، 9 بالليل، الحصة خلصت/الدفع، اختبار الشهر، التجديد، owner-nudges، step-nudges، تذكير الطلاب، تذكير المواعيد الشخصية `send-event-reminders`) بتبعت لـ `http://n8n:5678/webhook/tm-push-send` (workflow `jfMJjEibDhL9ejHy`، محمي بمفتاح OneSignal) اللي بيجيب اشتراكات المدرس الشغالة ويبعت لها بالـ subscription id. ممنوع الرجوع لـ `include_aliases` مباشرة — [ADR-003](docs/ADR/003-push-delivery.md). إشعار الصبح و9 بالليل (200–300 مدرس في المرة) بيتبعتوا على دفعات: 5 كل ثانيتين (Batching في نود الإرسال)، لأن الإرسال كله في لحظة واحدة بيخلّص اتصالات قاعدة n8n وجزء من الإشعارات بيضيع — أي workflow جديد بيبعت لعدد كبير لازم يعمل كده.

## 5) قاعدة البيانات (اللي البرنامج معتمد عليه)
| العنصر | ملاحظة |
|---|---|
| `tm_sub_locked(uid)` + trigger `trg_tm_sub_lock` على 19 جدول | الاشتراك المنتهي ← `TM_SUB_LOCKED` (ماعدا `student_tests`) · bypass: `tm.sub_bypass` |
| `academy_student_private` + `trg_tm_acad_hide_phones` | أرقام طلاب الأكاديمية مابتتخزنش في `students` |
| `audit_log` + `tm_audit_row()` | subscriptions، app_admins، payment_requests.status، account_deletions.status — مابيوقفش العملية أبدًا |
| `ops_health` | نتايج TM Health Watch |
| `owner_ops_api(uid, req)` | قراءة المونيتور (أدمن بس): errors، jobs، plan_denials، push، ai، books، deletions، **deletion_requests**، outbox، links، health، audit · آخر نسخة: `ops/sql/07_deletion_requests.sql` (الرجوع: `02_owner_ops_api.sql`) |
| `pro_lock_until(uid)` · `payreq_price_for(uid, plan, period)` | سعر 99 ثابت 12 شهر لمشتركي ديسمبر 2026 في `payment_request_api` · `ops/sql/08_dec_price_lock.sql` · [ADR-004](docs/ADR/004-december-price-lock.md) |
| `wallet_sms_parse(text)` · `wallet_sms_ingest(…)` | قراءة رسايل المحفظة للتفعيل التلقائي (الصيغتين: «من رقم 01…» و«من 01…») · رسالة استلام مش مفهومة = إشعار للأدمن مش تجاهل · `ops/sql/09_wallet_sms_wording.sql` |
| `growth_goals` · `growth_log` · `growth_api(uid, req)` | «وقت لنفسك»: بيانات خاصة بالمدرس (لا الأكاديمية ولا المونيتور بيقروها) · عليهم `trg_tm_sub_lock` · `ops/sql/10_growth_and_event_reminders.sql` · ADR-005 |
| `event_reminders` · `event_reminders_log` · `event_reminders_fire(now)` | «فكّرني» للمواعيد الشخصية: كل 5 دقايق من `send-event-reminders`، مرة واحدة لكل ميعاد · نفس ملف الـ SQL |
| `wallet_name_match(typed, sms)` | مطابقة إنستاباي بالاسم (عربي أو إنجليزي): أول اسم هو هو + كلمتين مشتركين على الأقل · `ops/sql/11_instapay_arabic_name.sql` |
| `wallet_amount_ok` · `wallet_pair_ok` · `payreq_settle` | إمتى التحويل يفعّل لوحده (المبلغ أو أزيد لحد 5 جنيه، وقبل الطلب لحد 14 يوم)، وأي تأكيد باليد بيقفل طلب المدرس وتحويله · `ops/sql/12_payment_settle.sql` · [ADR-006](docs/ADR/006-payment-settlement.md) |
| `account_deletions` | طلبات حذف الحساب (reason بنفس أكواد `DELETE_REASONS` في `js/account-delete.js`) · المسح: purge-deleted-accounts 3:30 الفجر |

<!-- CONTRACT:BEGIN — الجدول ده لازم يفضل متطابق حرفيًا في ARCHITECTURE.md في الفرعين (check-docs بينبّه لو اختلف) -->
## عقد التكامل المشترك (البرنامج ↔ n8n ↔ المونيتور)

| البند | البرنامج بيوفّر | المونيتور بيستهلك | الصلاحية (RBAC) | السجل (Audit) |
|---|---|---|---|---|
| بيانات التشغيل | `app_events` (plan_denied، plan_ai_use، outbox_dropped، outbox_retry، page views) عن طريق `/track-events` | `owner-ops` ← أقسام plan_denials، ai، outbox | الكتابة: JWT المدرس · القراءة: `tm_is_admin` | `app_events` |
| حالة الإشعارات | `teacher_settings.push_*` (من `js/push-health.js`) | `owner-ops` ← push | نفس فوق | — |
| الاشتراكات والدفع | `/payment-request` (طلب + إيصال في Storage `payment-proofs`) · `/check-subscription` | `owner-billing`، `payment-request` (مراجعة)، `owner-admin` | المدرس: طلباته بس · المراجعة: `tm_is_admin` | `payment_requests.reviewed_by` · `subscription_payments` (created_by، cancelled_by، prev_*) · `audit_log` |
| قفل الاشتراك | واجهة: `js/sidebar.js` + `LOCK_ALLOWED` في `js/api.js` · قاعدة: trigger `trg_tm_sub_lock` | `owner-ops` ← health.locked_now | `tm_sub_locked(uid)` = نفس منطق plan-gate | `audit_log` (subscriptions) |
| الأكاديميات | `/academy` (أرقام الطلاب في `academy_student_private`) | `ACADEMY_ENDPOINT` = `academy` | JWT + دور الأكاديمية / أدمن | `academy_log` |
| حذف الحسابات | `/delete-account` ← `account_deletions` (السبب، التفاصيل، الأعداد) + `profiles.deletion_scheduled_for` · المسح النهائي: purge-deleted-accounts كل يوم 3:30 الفجر | `owner-ops` ← deletion_requests (قراءة بس) | المدرس: حسابه بس · القراءة: `tm_is_admin` | `account_deletions` (بيفضل من غير بيانات شخصية بعد المسح) · `audit_log` |
| الأعطال والصحة | — | `owner-ops` ← errors، jobs، health، audit | `tm_is_admin` | `n8n_errors` · `ops_health` (TM Health Watch كل 15 د) |
| الأدمن | — | كل `owner-*` | جدول `app_admins` + `tm_is_admin()` داخل دوال `owner_*` | `audit_log` (app_admins) |

**قواعد العقد:** (1) مفيش استدعاء مباشر بين الفرعين: كل حاجة عبر n8n `/webhook/*` أو دوال قاعدة البيانات. (2) الـ uid دايمًا من JWT اللي n8n اتحقق منه، أبدًا من الـ body. (3) أي تغيير في اسم/طريقة/شكل رد endpoint في الجدول ده = PR في الفرعين + تحديث الجدول في الاتنين + `ops/INTEGRATION_CONTRACT.md`. (4) `owner-ops` قراءة بس.
<!-- CONTRACT:END -->
