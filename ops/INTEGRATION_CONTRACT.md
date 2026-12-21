# عقد التكامل — البرنامج ↔ n8n ↔ المونيتور

> آخر تحقق فعلي على الإنتاج: 2026-12-21 (TM Health Watch + فحص بدون تسجيل دخول على 25 endpoint).
> المستودعين **عامّين** على GitHub: الملف ده مافيهوش ولا هيكون فيه أي مفتاح.

## 1) البيئات
| البيئة | الرابط | الاستضافة | بيتنشر من |
|---|---|---|---|
| البرنامج — إنتاج | https://teachers-manager.online | GitHub Pages ورا Cloudflare (proxy) | `main` (تلقائي) |
| البرنامج — معاينة | https://test-teachers-manager.tasneemahmed2112005.workers.dev | Cloudflare Workers Builds (`worker.js` + Assets) | `test` (تلقائي) |
| المونيتور | https://tasneem-oda.github.io/monitor/ | GitHub Pages | `main` (مستودع المونيتور) |
| الـ API | https://vmi3639126.contaboserver.net/webhook/* | n8n (Contabo) | يدوي |
| قاعدة البيانات/الدخول | qdpnupgqvjxlrmwwgmij.supabase.co | Supabase (schema `teachers_manager`) | ملفات SQL في `ops/sql` |

⚠️ الإنتاج على GitHub Pages: ملف `_headers` **مابيتطبقش** هناك (بيتطبق على المعاينة بس). رؤوس الحماية للإنتاج لازم تتظبط من Cloudflare (شوف READINESS.md).

## 2) الحدود (مين يكلّم مين)
```
البرنامج (المتصفح) ──JWT المدرس──▶ n8n /webhook/{app endpoints} ──postgres──▶ teachers_manager.*
البرنامج (المتصفح) ──anon + RLS──▶ Supabase: auth، Storage (teacher-books، payment-proofs)، public.tm_sync (realtime)
المونيتور (المتصفح) ──JWT الأدمن──▶ n8n /webhook/owner-* | academy | payment-request ──▶ دوال owner_* (بتشيك tm_is_admin)
n8n (jobs) ──▶ OneSignal / Telegram / OpenAI (المفاتيح في n8n Credentials بس)
```
- **مفيش** كود ولا ملفات ولا متغيرات مشتركة بين الفرعين. الحاجة الوحيدة اللي الاتنين شايفينها: رابط Supabase ومفتاح `anon` (عامّين بطبيعتهم).
- المونيتور **ممنوع** يكلّم endpoints البرنامج (`get-*`، `create-*`، `plan-gate`…) — `check-monitor.mjs` بيوقف الدمج.
- البرنامج **ممنوع** يكلّم `owner-*` — `check-app.mjs` بيوقف الدمج.

## 3) الحماية لكل نوع endpoint
| النوع | أمثلة | التحقق | لو فشل |
|---|---|---|---|
| مدرس | get-students، save-lesson، export-data… | JWT من Supabase (`/auth/v1/user`، كاش 15 دقيقة) — TM-AUTH v30 | 401 UNAUTHORIZED |
| مقيّد بالباقة | create-student، ai-chat، prepare-lesson، ask-sources، create-book-source، monthly-income، teacher_assistant، group-ai-chat | لازم ييجي من `plan-gate` بهيدر `X-TM-Gate` (مفتاح مشترك داخلي) + JWT | 403 USE_PLAN_GATE |
| أدمن (المونيتور) | owner-ops، owner-dashboard، owner-billing، owner-admin، owner-metrics، owner-nudges، owner-reminders | JWT + `tm_is_admin(uid)` جوه دالة قاعدة البيانات | 401 / 403 FORBIDDEN |
| طالب (رابط) | student-public، student-portal، student-test-answer، game-public | token الرابط (`/s/<token>`) — بيتلغي من المدرس | 404/خطأ |
| خارجي | wallet-sms (رسايل المحفظة) | هيدر `X-TM-Key` (مفتاح مشترك ثابت) + رقم المرسل لازم (vf-cash/ahly) + لازم يطابق طلب دفع معلّق | `{ok:false}` |
| تليجرام | tm-telegram-admin | chat id الأدمن بس | تجاهل |

ملاحظات:
- **HMAC:** مفيش طرف خارجي بيدعم توقيع HMAC هنا (تطبيق SMS Forwarder بيبعت هيدر ثابت بس). الحماية = مفتاح مشترك + مطابقة الطلب. المطلوب: نقل المفتاحين (`X-TM-Gate`، `X-TM-Key`) لـ n8n Credentials (READINESS.md ← يدوي 1).
- آخر تحقق (من غير تسجيل دخول): 16 endpoint برنامج + 9 مونيتور كلهم رفضوا (401/403). `app-smoke` و `monitor-smoke` و TM Health Watch بيعيدوا الفحص ده تلقائي.

## 4) الأحداث الحرجة وفين بتتسجّل
| الحدث | الجدول | فيه مين عمله؟ |
|---|---|---|
| تفعيل/تجديد/إلغاء اشتراك يدوي | `subscription_payments` | ✅ created_by / cancelled_by + القيم القديمة (prev_*) |
| مراجعة طلب دفع | `payment_requests` | ✅ reviewed_by / reviewed_at |
| أي تغيير مباشر في `subscriptions` (wallet-sms، jobs، الأدمن) | `audit_log` | ✅ بعد تشغيل `ops/sql/06` (**لسه مستني الموافقة**) |
| إضافة/شيل أدمن | `audit_log` | ✅ بعد 06 |
| حذف حساب | `account_deletions` (+ `audit_log` لتغيير الحالة بعد 06) | ✅ |
| عمليات الأكاديمية | `academy_log` | ✅ actor |
| رفض الباقة / الـ Outbox / استخدام AI | `app_events` (plan_denied، outbox_*، plan_ai_use) | ✅ teacher_id |
| أعطال n8n | `n8n_errors` + تليجرام | ✅ (TM Error Handler) |
| صحة النظام كل 15 دقيقة | `ops_health` | ✅ بعد 06 (الـ workflow شغال، الحفظ متوقف لحد 06) |

المونيتور بيقرا كل ده من `owner-ops` (أقسام `errors`، `audit`، `health`…) — قراءة بس.

## 5) الإصدارات
- البرنامج: `APP_VERSION` في `sw.js` = رقم `?v=N` على كل js/css (الـ CI بيتأكد). Health Watch بيقارن النسخة المنشورة بـ `main` كل 15 دقيقة، ولو فضلوا مختلفين 30 دقيقة ← تنبيه (النشر وقع).
- أي تغيير في endpoint (اسم/طريقة/شكل الرد) = PR في الفرع المعني + تحديث الجدول ده + `scripts/ci/smoke.mjs` في نفس الـ PR.
