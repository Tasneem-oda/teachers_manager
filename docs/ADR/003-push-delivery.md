# ADR-003: إشعارات الموبايل بتتبعت لاشتراكات OneSignal الشغالة (مش بالـ external_id)
- **الحالة:** مقبول · **التاريخ:** 2026-12-25 · بيكمّل ADR-001

## السياق (قياس فعلي)
- الإشعارات كانت بتتسجل في الجرس كل يوم (إشعار الصبح ~250 مدرس، تذكيرات الحصص، 9 بالليل، التذكيرات التلقائية) لكن **إشعار الموبايل مابيوصلش لأغلب المدرسين**: `push_server_status = not_subscribed` عند 225 من 275 مدرس اتبعتلهم في آخر يومين.
- السبب: كل الـ workflows كانت بتبعت لـ OneSignal بـ `include_aliases.external_id = teacher_id`. OneSignal بيرجّع `invalid_aliases` (والإشعار مابيروحش لأي جهاز) **حتى لو المدرس عنده اشتراك شغال**، لما يكون عنده جنبه اشتراكات قديمة متعطلة (موبايل اتغيّر، متصفح اتمسح، إذن اتشال). مثال حقيقي: حساب صاحبة البرنامج عنده 4 اشتراكات (2 شغالين + 2 متعطلين) ← الإرسال بالـ external_id رجّع `invalid_aliases`، والإرسال لنفس الاشتراكين بالـ id وصل للجهازين (successful = 2).
- المدرسين اللي عندهم اشتراك واحد بس كانت الإشعارات بتوصلهم عادي، فالمشكلة كانت شكلها «عشوائية».

## القرارات
| # | القرار | ليه | ممنوع |
|---|---|---|---|
| 1 | workflow واحد `tm-push-send` (`jfMJjEibDhL9ejHy`) بياخد نفس body بتاع OneSignal، يجيب المستخدم بـ `GET /apps/{app}/users/by/external_id/{id}`، ويبعت لـ `include_subscription_ids` = الاشتراكات اللي `enabled` و`notification_types > 0` | الإرسال يوصل لكل جهاز شغال مهما كان عنده اشتراكات قديمة | إرسال `include_aliases` لـ OneSignal مباشرة من أي workflow |
| 2 | لو مفيش ولا اشتراك شغال، الطلب بيتبعت زي ما هو ← OneSignal يرجّع `invalid_aliases` ← `push_server_status = not_subscribed` | نفس تصنيف v32 بيفضل صح في المونيتور | — |
| 3 | الـ webhook محمي بـ header auth بنفس credential بتاع OneSignal (`imJ9tem7j2phtiky`)، والـ workflows بتكلمه على `http://n8n:5678` | مفيش سر جديد، واللي معاه المفتاح أصلًا يقدر يبعت إشعارات | webhook من غير حماية |
| 4 | التغيير في الـ workflows = الـ URL بس (body والتصنيف ومكان الجرس زي ما هم) | Minimal diff | — |

## الرجوع (Rollback)
في كل workflow من دول رجّع URL نود الإرسال لـ `https://onesignal.com/api/v1/notifications` وانشر: send-daily-lesson-notifications، send-lesson-reminders، send-evening-lesson-reminders، send-teacher-alerts، send-monthly-test-reminders، renew-reminders، owner-nudges، step-nudges، send-student-reminders. بعدها Unpublish لـ `tm-push-send`.

## اللي لسه
- المدرسين اللي ماعندهمش أي اشتراك في OneSignal (ماوافقوش على الإشعارات من الأول) مش هيوصلهم إشعار موبايل غير لما يفعّلوه من البرنامج؛ الجرس بيفضل شغال لهم.
