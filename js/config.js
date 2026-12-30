/**
 * إعدادات التطبيق المركزية
 * يجب حماية هذه المفاتيح في بيئة الإنتاج
 */

export const CONFIG = {
    // Supabase Configuration
    SUPABASE_URL: 'https://qdpnupgqvjxlrmwwgmij.supabase.co',
    SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFkcG51cGdxdmp4bHJtd3dnbWlqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njk5NjczMjUsImV4cCI6MjA4NTU0MzMyNX0.gaWPEgrhIQJzZLVoo7x1hnS-63ZJPZN96Xb3WpqApik',
    
    // n8n Webhook Base URL
    N8N_WEBHOOK_BASE: 'https://vmi3639126.contaboserver.net/webhook',

    // إعدادات إشعارات Push (OneSignal) - لإرسال تذكير يومي للمعلم بحصص اليوم
    // 1) أنشئ حساب مجاني على https://onesignal.com
    // 2) أنشئ تطبيق ويب جديد (Web Push) واختار "Typical Site"
    // 3) هتلاقي الـ App ID في Settings > Keys & IDs، حطّه بدل القيمة تحت
    // 4) لازم الموقع يبقى شغال على HTTPS (مش مشكلة هنا لأنه منشور بالفعل على دومين)
    PUSH_NOTIFICATIONS: {
        ONESIGNAL_APP_ID: '8cba05cf-844b-4e83-a7e7-8dbce1264ae3',
        // v115 (P0-4): OneSignal بيقبل الدومين الرسمي بس ← على أي دومين تاني (رابط الاختبار) مابنحمّلهوش خالص
        OFFICIAL_HOSTS: ['teachers-manager.online', 'www.teachers-manager.online']
    },
    
    // ------------------------------------------------------------------
    // الأسعار والفترة المجانية (مكان واحد تتغيّر منه في كل البرنامج)
    // الفترة المجانية: FREE_DAYS يوم من يوم التسجيل. التاريخ نفسه بيتقري من trial_ends_at في قاعدة البيانات بس
    // ------------------------------------------------------------------
    PRICING: {
        // v44: كل مدرس جديد بياخد شهر مجاني على الأقل من يوم التسجيل (لازم يطابق apply_free_period في قاعدة البيانات)
        FREE_DAYS: 30,
        PLANS: [
            { id: 'starter', name: 'البداية', price: 99, students: 10, desc: 'لحد 10 طلاب' },
            { id: 'pro', name: 'الاحترافية', price: 150, students: null, desc: 'طلاب بلا حد وكل المزايا' }
        ],
        // سعر السنة العادي للاحترافية (بيظهر مشطوب جنب سعر العرض). بعد العرض الدفع السنوي بيختفي لو null
        PRO_ANNUAL_REGULAR: 1800,
        PRO_ANNUAL_AFTER_OFFER: null,
        // عرض نوفمبر وديسمبر 2026: بيختفي لوحده بعد UNTIL والأسعار بترجع عادية
        OFFER: {
            UNTIL: '2026-12-31',
            PRO_MONTHLY: 99,          // الاحترافية بسعر البداية…
            PRO_MONTHLY_MONTHS: 12,   // …لمدة 12 شهر
            PRO_ANNUAL: 799           // أو سنة كاملة مرة واحدة
        },
        // v109: الدفع من جوه البرنامج (صفحة الاشتراك). طريقة رقمها فاضي مابتظهرش للمدرس.
        // الأسعار نفسها لازم تطابق payreq_price في قاعدة البيانات (DB_payment_requests.sql)
        PAY: {
            VODAFONE_CASH: '01037728764',
            INSTAPAY_PHONE: '01118074929',
            INSTAPAY_ADDRESS: 'tasneemahmedmohammed@instapay',
            INSTAPAY_LINK: 'https://ipn.eg/S/tasneemahmedmohammed/instapay/4Ujbpx',
            PROOF_BUCKET: 'payment-proofs',
            MAX_IMAGE_MB: 15
        }
    },
    SUPPORT_WHATSAPP: '201037728764',
    // v46: «أبرز الكتب» في المكتبة العامة (بالترتيب) + أي كتاب منشور عنوانه فيه كلمة من FEATURED_TITLES بيظهر فيها لوحده
    LIBRARY: {
        FEATURED_TITLES: ['نور البيان'],
        FEATURED_IDS: [
            'd7f69209-9701-463b-8f2d-65e288189f97',   // القاعدة البغدادية
            '1ecc9ba0-333e-4023-a3d5-72c64bb71ce6',   // تحفة الأطفال
            'd7d9ffab-167d-457d-b5ab-6f0b26935031',   // أحكام التجويد للمبتدئين
            '3d55a39a-f1de-4ba4-bb64-fb681e9f1152',   // الأربعون النووية
            '8d303f9e-9d1c-4f55-bee4-5247c0bbe1cf',   // قصص الأنبياء
            '8f28b6e4-4828-4375-a6da-5515cb9e459c'    // المقدمة الجزرية
        ]
    },
    // v46: ألعاب مميزة في ألعاب المدرسين (بتظهر الأول وعليها ⭐)
    GAMES: { FEATURED_TITLES: ['نور البيان'] },
    // v35: كتب المدرس على جوجل درايف بتاعه. حطّي هنا OAuth Client ID (نوع Web) من Google Cloud Console
    // (مع تفعيل Google Drive API وإضافة دومين البرنامج في Authorized JavaScript origins). فاضي = الخاصية مخفية.
    GOOGLE_DRIVE: {
        CLIENT_ID: '1080016211274-vfo4pkf9raf5r53sk5kghf73tnbs05gj.apps.googleusercontent.com',
        FOLDER_NAME: 'Teachers Manager - كتبي'
    },
    // v35: الشروحات (فيديوهات يوتيوب بتتضاف من المونيتور وبتظهر في أماكنها في البرنامج)
    TUTORIALS: { ENABLED: true },
    // v33: مجموعة واتساب المدرسين (بتظهر تلقائي بعد أول حصة) — غيّريها هنا لو اللينك اتغيّر
    COMMUNITY_URL: 'https://chat.whatsapp.com/LRWtf3mTrmBK6CA0FBwg3I',
    SITE_URL: 'https://teachers-manager.online',

    // API Endpoints تجميع لسهولة الصيانة
    API_ENDPOINTS: {
        AUTH: {
            INITIALIZE_TEACHER: '/initialize-teacher',
            BOOTSTRAP_SESSION: '/bootstrap-session'
        },
        DASHBOARD: {
            GET: '/get-dashboard'
        },
        STUDENTS: {
            CREATE: '/plan-gate?t=create-student',   // v36: عن طريق بوابة الباقات (البداية لحد 10 طلاب)
            GET_ALL: '/get-students',
            GET_ONE: '/get-student',
            UPDATE: '/update-student',
            DELETE: '/delete-student',
            // ملف الطالب الجديد: ملخص + حصص + دفع في طلب واحد، وتعديل البيانات الأساسية
            OVERVIEW: '/student-overview',
            UPDATE_INFO: '/update-student-info',
            BILLING: '/student-billing',
            // حالة خطوات البداية (عدد الطلاب/المواعيد/الحصص) لدليل المستخدم الجديد
            ONBOARDING: '/onboarding-status',
            // الطلاب اللي متابعة دفعهم مفعّلة (الرئيسية بتعرض اللي محتاجين تذكير)
            BILLING_DUE: '/billing-due'
        },
        SCHEDULES: {
            CREATE: '/create-schedule',
            UPDATE: '/update-schedule',
            DELETE: '/delete-schedule',
            GET_ALL: '/get-schedules'
        },
        LESSONS: {
            START: '/start-lesson',
            FINALIZE: '/finalize-lesson',
            GET: '/get-lesson',
            GET_HISTORY: '/get-lesson-history',
            // مواعيد اليوم بحالتها (فات ميعادها/قيد التنفيذ/تمت/اتلغت) + إلغاء حصة اليوم يدويًا
            GET_TODAY: '/get-today-lessons',
            CANCEL: '/cancel-lesson',
            // حفظ الحصة (تحديث الحصة الجارية أو تسجيل حصة مكتملة) + حذف حصة بدأت بالغلط
            SAVE: '/save-lesson'
        },
        NOTES: {
            CREATE: '/create-note',
            GET: '/get-notes'
        },
        TEACHING_PROFILE: {
            GET: '/get-teaching-profile',
            UPDATE: '/update-teaching-profile'
        },
        SUBSCRIPTIONS: {
            CHECK: '/check-subscription'
        },
        ADMIN: {
            GET_USERS: '/admin/get-users'
        },
        // ملخص فلوس الشهر (كام طالب دفع وإجمالي المحصّل) - n8n/monthly-income.json
        INCOME: {
            MONTHLY: '/plan-gate?t=monthly-income'   // v36: الاحترافية بس
        },
        // اقتراحات المدرسين (زرار "عندك اقتراح؟") - n8n/submit-suggestion.json
        PROFILE: {
            UPDATE: '/update-profile'            // n8n/update-profile.json
        },
        TRACKING: {
            EVENTS: '/track-events'              // n8n/track-events.json (تتبع الاستخدام)
        },
        SUGGESTIONS: {
            SUBMIT: '/submit-suggestion'
        },
        // المواعيد الشخصية في الجدول (مش حصص) - n8n/get-personal-events.json + n8n/save-personal-event.json
        EVENTS: {
            GET_ALL: '/get-personal-events',
            SAVE: '/save-personal-event'
        },
        // v26/v27: المجموعات - n8n/groups.json + group-session.json + group-billing.json + group-ai-chat.json
        GROUPS: {
            API: '/groups',
            SESSION: '/group-session',
            // v27: الاشتراك الشهري للمجموعة + مساعد حصة المجموعة
            BILLING: '/group-billing',
            AI_CHAT: '/plan-gate?t=group-ai-chat'   // v36: حد يومي حسب الباقة
        },
        // v28: إعدادات المدرس (التذكيرات + رسايل الواتساب) - n8n/teacher-settings.json
        SETTINGS: {
            API: '/teacher-settings'
        },
        // v33: المكتبة (الفولدرات + المكتبة العامة) + ألعاب الحصة + إشعاراتك من المونيتور + رحلة المدرس
        HUB: '/app-hub',
        // v36: بوابة الباقات (n8n: plan-gate) — بتتأكد من الباقة وبعدين بتوصّل الطلب للـ workflow الأصلي
        PLAN_GATE: '/plan-gate',
        // v47: تفضيلات المدرس (مواعيد الشغل + المواد + تذكير اختبار الشهر)
        TEACHER_PREFS: '/teacher-prefs',
        // v129: «وقت لنفسك» + تذكير المواعيد الشخصية (n8n: growth)
        GROWTH: '/growth',
        // v54.3: توقيت المدرس (profiles.tz) — n8n: teacher-tz
        TEACHER_TZ: '/teacher-tz',
        // v53: رابط الطالب + تذكير الطالب قبل الحصة + رسايل المدرس للطلاب (n8n: student-portal / student-public)
        STUDENT_PORTAL: '/student-portal',
        STUDENT_PUBLIC: '/student-public',
        // v33: لعبة متشاركة مع الطالب (من غير تسجيل دخول)
        GAME_PUBLIC: '/game-public',
        // v28: تأجيل حصة ليوم/ساعة تانية - n8n/postpone-lesson.json
        POSTPONE: '/postpone-lesson',
        // v28: حذف حساب المدرس بنفسه (مع مهلة رجوع) - n8n/delete-account.json
        ACCOUNT: {
            DELETE: '/delete-account'
        },
        // v29: أدوات الحصة (رسم المدرس على الكتاب + السبورة + لينك تسجيل الحصة) - n8n/lesson-tools.json
        LESSON_TOOLS: '/lesson-tools',
        // v29: تصدير كل البيانات - n8n/export-data.json
        EXPORT: '/export-data',
        // مركز الإشعارات (نافذة زر الجرس 🔔) - مقروءة / غير مقروءة
        NOTIFICATIONS: {
            GET_ALL: '/get-notifications',
            MARK_READ: '/mark-notifications-read'
        },
        // v99: الأكاديميات (مشرف/صاحب أكاديمية يتابع مدرسينه) — كل الصلاحيات بتتأكد في القاعدة
        ACADEMY: '/academy',
        // v109: طلبات الدفع اليدوي (المدرس يبعت إثبات التحويل، وصاحبة البرنامج تأكّد من لوحة المتابعة)
        PAYMENT_REQUEST: '/payment-request',
        // v101: اختبارات الطالب — المدرس يشوف/يعدّل/يمسح ويشوف الإجابات، والطالب بيبعت إجاباته
        STUDENT_TESTS: '/student-tests',
        STUDENT_TEST_ANSWER: '/student-test-answer',
        AI: {
            ASSISTANT: '/plan-gate?t=teacher-assistant',
            LESSON_SUMMARY: '/lesson-summary',
            // مساعد الذكاء الاصطناعي التفاعلي (شات بذاكرة خاصة بكل طالب) - منفصل
            // عن ASSISTANT اللي بيستخدمه زرار "طلب ملخص ذكي" الموجود بالفعل
            CHAT: '/plan-gate?t=ai-chat',   // v36: حد يومي حسب الباقة
            // "✨ حضّرلي الحصة" في صفحة الطالب - خطة حصة مبنية على بيانات
            // الطالب + مصادر مكتبة المعلم المرتبطة به
            PREPARE_LESSON: '/plan-gate?t=prepare-lesson',   // v36: الاحترافية بس
            // v92: «مساعد تيتشرز مانجر» (شات للتطبيق كله: إضافة طلاب/حصص/أرقام). مستقل، والكتابة بعد تأكيد المدرس
            COPILOT: '/copilot2'
        },
        // 📚 مكتبتي: رفع كتب/مذكرات، تحليلها بالذكاء الاصطناعي، والسؤال عنها
        BOOKS: {
            CREATE_SOURCE: '/plan-gate?t=create-book-source',   // v36: «مكتبتي» الاحترافية بس
            // خط معالجة الكتاب (المتصفح بيستخرج النص، والسيرفر بيعمل OCR + فهرسة):
            //   PROCESS (start) → OCR (اختياري للصفحات الممسوحة) → INDEX (فهرسة دفعات) → FINISH
            PROCESS: '/process-book',
            OCR: '/book-ocr',
            INDEX: '/book-index',
            FINISH: '/finish-book',
            // v43: الكتاب اترفع وجاهز للعرض على طول (التحليل اختياري بعدين)
            MARK_UPLOADED: '/book-uploaded',
            // نص الكتاب المفهرس (عرض نصي بديل + تحديد مكان الاستشهادات)
            CONTENT: '/get-book-content',
            LIST: '/list-books',
            DELETE: '/delete-book',
            UPDATE_ACCESS: '/update-book-access',
            ASK: '/plan-gate?t=ask-sources'   // v36: الاحترافية بس
        }
    },
    
    // Application Settings
    APP: {
        NAME: 'Teachers Manager',
        VERSION: '1.0.0',
        TRIAL_DAYS: 7,
        TIMEZONE_DEFAULT: 'Africa/Cairo'
    },
    
    // Limits
    LIMITS: {
        MAX_STUDENTS_TRIAL: 10,
        API_TIMEOUT: 30000,
        AI_TIMEOUT: 60000
    },

    // 📚 إعدادات مكتبة الكتب
    BOOKS_SETTINGS: {
        BUCKET: 'teacher-books',
        // لازم يطابق نموذج الـ embedding المستخدم في n8n (ask-sources / book-index / prepare-lesson) - و vector(768) في قاعدة البيانات
        EMBEDDING_MODEL: 'gemini-embedding-001',   // بأبعاد 768 (outputDimensionality) - text-embedding-004 مش شغال
        // حد Supabase المجاني لحجم الملف الواحد 50MB
        MAX_FILE_MB: 50,
        // أقصى عدد صفحات للقراءة بالذكاء الاصطناعي (OCR) في كتاب واحد (بيحمي حصة Gemini)
        MAX_OCR_PAGES: 400,
        // أقصى عدد صفحات/وحدات للكتاب الواحد
        MAX_UNITS: 1500,
        // عدد صفحات الـ OCR في الطلب الواحد وعدد المقاطع في طلب الفهرسة الواحد
        OCR_BATCH_PAGES: 5,
        INDEX_BATCH_CHUNKS: 12,
        // بعد كام دقيقة من غير أي تقدم نعتبر المعالجة "متوقفة" (المتصفح اتقفل مثلًا)
        STALE_PROCESSING_MINUTES: 8,
        // أقصى طول لسؤال الشات وعدد الرسائل السابقة المرسلة كسياق
        MAX_QUESTION_CHARS: 1000,
        HISTORY_MESSAGES: 8
    },
    
    // Validation Patterns
    PATTERNS: {
        EMAIL: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
        // نمط الهاتف المصري القديم - ما عاد يُستخدم في الفحص الفعلي (احتفظنا
        // بيه هنا للمرجعية فقط)، لأن الفحص كان بيرفض أي رقم غير مصري
        PHONE_EG: /^(\+?20|0)?1[0125]\d{8}$/,
        // نمط عام لأي رقم هاتف دولي (مش مقتصر على مصر فقط): يسمح بعلامة "+"
        // اختيارية في الأول، وبعدين أرقام، وممكن تتخللها مسافات أو "-" أو
        // أقواس للتنسيق (زي +1 (212) 555-0100). طول الأرقام الفعلي (من غير
        // رموز التنسيق) بيتفحص بعدين في Validators.phone
        PHONE: /^\+?[0-9\s\-()]{7,20}$/,
        // اسم المستخدم: أحرف إنجليزية (كبيرة/صغيرة) وأرقام و "_" و "-" فقط، بدون مسافات
        // أو أحرف عربية أو رموز خاصة أخرى، بطول من 3 إلى 20 حرفًا
        USERNAME: /^[a-zA-Z0-9_-]{3,20}$/,
        STRONG_PASSWORD: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/,
        URL: /^https?:\/\/.+\..+/
    }
};

// لو مكتبة Supabase ماتحمّلتش (نت ضعيف / حاجب إعلانات): رسالة واضحة بدل صفحة واقفة من غير سبب
if (typeof window !== 'undefined' && !window.supabase && !window.__tmNoSupabase) {   // v33: صفحة لعبة الطالب (play.html) مش محتاجة Supabase
    const showLoadError = () => {
        if (document.getElementById('tm-load-error')) return;
        const bar = document.createElement('div');
        bar.id = 'tm-load-error';
        bar.setAttribute('role', 'alert');
        bar.style.cssText = 'position:fixed;inset:0 0 auto 0;z-index:99999;background:#7A2323;color:#fff;padding:14px 16px;font:600 15px/1.6 Tahoma,Arial,sans-serif;text-align:center;direction:rtl';
        bar.innerHTML = 'الصفحة ماتحمّلتش كاملة بسبب ضعف النت. <button type="button" style="margin-inline-start:8px;background:#fff;color:#7A2323;border:0;border-radius:8px;padding:6px 14px;font:inherit;cursor:pointer">حمّل تاني</button>';
        bar.querySelector('button').addEventListener('click', () => location.reload());
        document.body.appendChild(bar);
    };
    if (document.body) showLoadError(); else document.addEventListener('DOMContentLoaded', showLoadError);
}

// تهيئة وتصدير الكائن بالاسم الذي تعتمد عليه باقي الملفات
// إضافة هذا الكود في نهاية ملف config.js أسفل كائن CONFIG
// ---------------------------------------------------------------------------
// رابط استعادة كلمة المرور
// Supabase بيرجّع المستخدم من رابط الإيميل ومعاه التوكن في الرابط (#access_token=...&type=recovery
// أو ?token_hash=...&type=recovery). بنحفظ الرابط الأصلي قبل ما مكتبة Supabase تقرأه وتمسحه،
// عشان صفحة reset-password تعرف إن المستخدم جاي من رابط استعادة.
// ولو الرابط وصل لصفحة تانية (مثلًا لو Site URL في Supabase مضبوط على الصفحة الرئيسية
// أو الرابط مش موجود في Redirect URLs) بنحوّله لصفحة الاستعادة بنفس التوكن.
// ---------------------------------------------------------------------------
let __redirectingToReset = false;
if (typeof window !== 'undefined') {
    window.__authUrlAtLoad = window.location.href;
    const h = window.location.hash || '';
    const q = window.location.search || '';
    const isRecoveryLink = /(^|[#&])type=recovery(&|$)/.test(h) || (/[?&]type=recovery(&|$)/.test(q) && /[?&]token_hash=/.test(q));
    const onResetPage = /\/reset-password(\.html)?$/.test(window.location.pathname);
    if (isRecoveryLink && !onResetPage) {
        __redirectingToReset = true;
        window.location.replace(new URL('reset-password.html', window.location.href).pathname + q + h);
    }
}

if (typeof window !== 'undefined' && window.supabase && !window.supabaseClient && !__redirectingToReset) {
    // إنشاء العميل مرة واحدة فقط وتخزينه في window.supabaseClient
    // v30: لو ساعة الموبايل فرقها كبير عن الوقت الحقيقي (أكتر من 5 دقايق، زي التوقيت الصيفي الغلط)
    // التجديد التلقائي بتاع المكتبة بيمشي بساعة الموبايل فبيجدّد في الوقت الغلط (أو كل 30 ثانية).
    // في الحالة دي js/session.js هو اللي بيجدّد بالوقت الحقيقي قبل كل طلب.
    let clockOff = 0;
    try { const c = JSON.parse(localStorage.getItem('tm_clock_v1') || 'null'); clockOff = c && Number.isFinite(c.offset) ? c.offset : 0; } catch (e) { clockOff = 0; }
    window.supabaseClient = window.supabase.createClient(
        CONFIG.SUPABASE_URL,
        CONFIG.SUPABASE_ANON_KEY,
        { auth: { autoRefreshToken: Math.abs(clockOff) < 5 * 60 * 1000, persistSession: true, detectSessionInUrl: true } }
    );
}
