# استرجاع نسخة احتياطية (فرع البرنامج)

> ⚠️ الاسترجاع على قاعدة الإنتاج بيمسح البيانات الحالية في الجداول اللي بترجعها. جرّبه الأول على مشروع Supabase تاني (مجاني).

1. GitHub ← Actions ← **app-db-backup** ← آخر تشغيل أخضر ← نزّل `tm-backup-…` (zip).
2. فك التشفير (محتاج `BACKUP_PASSPHRASE`):
   ```bash
   gpg --pinentry-mode loopback -d tm-YYYYMMDD-HHMM.dump.gpg > tm.dump
   sha256sum -c tm-YYYYMMDD-HHMM.sha256   # (على الملف المشفّر)
   pg_restore --list tm.dump | head        # تأكيد إنها سليمة
   ```
3. استرجاع جدول واحد بس (الأأمن):
   ```bash
   pg_restore -d "$TARGET_DB_URL" --data-only -t students -n teachers_manager tm.dump
   ```
4. استرجاع كامل على مشروع جديد:
   ```bash
   psql "$TARGET_DB_URL" -c 'create extension if not exists vector with schema extensions'   # قبل الاسترجاع، وإلا book_chunks مش هيرجع
   pg_restore -d "$TARGET_DB_URL" --no-owner --no-privileges tm.dump
   pg_restore -d "$TARGET_DB_URL" --no-owner --no-privileges tm-sync.dump   # من tm-sync-….dump.gpg بنفس خطوة 2
   ```
5. بعد أي استرجاع على الإنتاج: شغّل `app-smoke` يدوي، وافتح تبويب 🛠️ التشغيل في المونيتور.

ملاحظات:
- النسخة ملفين: `tm-….dump.gpg` (schema `teachers_manager` كله) و`tm-sync-….dump.gpg` (`public.tm_sync`). حسابات الدخول (`auth.users`) وملفات Storage مش فيها — Supabase نفسه بيحتفظ بـ auth، والكتب/إيصالات الدفع في Storage.
- على مشروع جديد من غير `auth.users`، الخطأ الوحيد المتوقع هو `profiles_id_fkey` (القيد بس، البيانات بترجع كلها). اتجرّب 31 ديسمبر 2026: 72 جدول من 72 بنفس عدد الصفوف.
- نسخة workflows الـ n8n (`n8n-….json.gpg`) بتترجع من n8n ← Import from file لكل workflow محتاجه.
