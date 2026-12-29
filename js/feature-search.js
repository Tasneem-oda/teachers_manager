/**
 * feature-search.js — v45: البحث جوه البرنامج نفسه
 * مش بس عن الطلاب: عن أي ميزة في البرنامج ("إزاي أعمل تقرير؟"، "المصحف"، "الغياب"...) + الشروحات + الطلاب
 *  - searchFeatures(q): بحث في فهرس المزايا (عربي من غير تشكيل/همزات، وكلمات مرادفة)
 *  - openSearch(q): نافذة بحث سريعة (من زرار 🔍 في الهيدر، أو Ctrl+K، أو "/")
 */
import { icon } from './icons.js?v=130';
import { CONFIG } from './config.js?v=130';
import { hasSubject } from './subjects.js?v=130';

export const normAr = (t) => String(t || '').toLowerCase()
    .replace(/[ً-ْـٰ]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * فهرس مزايا البرنامج: العنوان + شرح سطر + كلمات بيدوّر بيها المدرس + المكان
 * pro: true = الباقة الاحترافية (بيظهر عليها علامة)
 */
export const FEATURES = [
    // الطلاب والحصص
    { t: 'إضافة طالب جديد', d: 'اسمه ورقم ولي الأمر ومواعيده ونظام الدفع', k: 'طالب جديد ضيف اضيف اضافه تسجيل طالب', h: 'students.html?action=add', ic: 'userCheck' },
    { t: 'حصة تجريبية لطالب جديد', d: 'سجّله تجريبي وحدد ميعاد التجربة، وبعدها قرّر يكمل ولا لأ', k: 'تجربه تجريبي اول حصه طالب محتمل', h: 'students.html?action=trial', ic: 'target' },
    { t: 'إضافة طلاب كتير مرة واحدة', d: 'الصق الأسامي والأرقام وهتتضاف كلها', k: 'جماعي استيراد لصق اسماء كتير', h: 'students.html?action=bulk', ic: 'users' },
    { t: 'الطلاب', d: 'كل طلابك وملف كل طالب وحصصه وحسابه', k: 'طلابي قائمه ملف طالب ارشيف', h: 'students.html', ic: 'users' },
    { t: 'حصص النهارده وتسجيل الحصة', d: 'ابدأ الحصة بالمؤقت وسجّل الحضور والتقييم والواجب', k: 'حصه النهارده سجل حصه ابدأ مؤقت حضور تقييم واجب', h: 'dashboard.html?pending=1', ic: 'clock' },
    { t: 'جدولي والمواعيد', d: 'المواعيد الثابتة كل أسبوع والتعارضات', k: 'جدول مواعيد ميعاد اسبوع تعارض متكرر', h: 'schedule.html', ic: 'calendar' },
    { t: 'صورة الجدول', d: 'الأسبوع كله في صورة تحفظها أو تبعتها', k: 'صوره تصدير حفظ تحميل طباعه جدول اسبوع مواعيد', h: 'schedule.html?image=1', ic: 'calendar' },
    { t: 'ميعاد شخصي أو مناسبة', d: 'حط مواعيدك الشخصية في نفس الجدول', k: 'شخصي مناسبه حدث مشوار تذكير', h: 'schedule.html?add=event', ic: 'calendar' },
    { t: 'وقت لنفسك', d: 'حاجات تطوّر بيها نفسك وتظهرلك في وقتك الفاضي', k: 'تطوير الذات طور نفسي اهداف هدف عاده قرايه كورس رياضه ورد مراجعه وقت لنفسي', h: 'dashboard.html?growth=1', ic: 'sparkles' },
    { t: 'اقترح ميعاد فاضي', d: 'مواعيد فاضية من مواعيد شغلك، تنسخها وتبعتها للطالب يختار', k: 'ميعاد فاضي متاح اقترح مواعيد حجز طالب جديد وقت فاضي', h: 'schedule.html?free=1', ic: 'sparkles' },
    { t: 'مواعيد شغلي', d: 'الأيام والساعات اللي بتشتغل فيها', k: 'مواعيد شغل ساعات عمل ايام الشغل', h: 'settings.html#sec-work', ic: 'clock' },
    { t: 'اختبار الشهر', d: 'اختبار تلقائي للطلاب كل شهر وتذكير في المواعيد اللي تختارها', k: 'اختبار امتحان شهري تقييم تسميع مراجعه تذكير', h: 'settings.html#sec-test', ic: 'fileText' },
    { t: 'المواد اللي بدرّسها', d: 'ضيف مادة أو غيّر مادتك، والمحتوى بيظهر حسب موادك', k: 'ماده مواد اضافه ماده تغيير الماده قران عربي', h: 'settings.html#sec-subjects', ic: 'bookOpen' },
    { t: 'الغياب والتأجيل والإلغاء', d: 'غياب بعذر أو من غير عذر، وتأجيل حصة لميعاد تاني', k: 'غياب غايب عذر تاجيل الغاء ميعاد تاني اجازه', h: 'schedule.html', ic: 'userX' },
    { t: 'المجموعات', d: 'حصص جماعية: حضور الكل والواجب مرة واحدة وحساب المجموعة', k: 'مجموعه جماعي جروب حلقه سنتر', h: 'groups.html', ic: 'group', pro: true },
    { t: 'مجموعة جديدة', d: 'اعمل مجموعة واختار طلابها ومواعيدها', k: 'انشاء مجموعه جديده جروب', h: 'groups.html?action=new', ic: 'plus', pro: true },
    // الفلوس والتقارير
    { t: 'متابعة الدفع (مين عليه فلوس)', d: 'باقة مدفوعة مقدمًا أو كل كام حصة، والبرنامج يفكّرك', k: 'فلوس دفع حساب باقه مستحق متاخر عليه فلوس تحصيل', h: 'students.html', ic: 'creditCard', tip: 'من ملف الطالب ← تاب "الحساب"' },
    { t: 'رسالة تذكير بالدفع لولي الأمر', d: 'رسالة واتساب جاهزة بالمبلغ والحصص', k: 'تذكير دفع رساله واتساب ولي الامر فلوس', h: 'students.html', ic: 'messageCircle', tip: 'من ملف الطالب ← "الحساب"' },
    { t: 'ملخص فلوس الشهر', d: 'دخلك الشهر ده ومين دفع ومين لأ', k: 'دخل فلوس الشهر ملخص ارباح حسابات مكسب', h: 'dashboard.html?income=1', ic: 'creditCard', pro: true },
    { t: 'تقرير الحصة لولي الأمر', d: 'بعد ما تحفظ الحصة: رسالة واتساب جاهزة بكل اللي حصل', k: 'تقرير حصه ولي الامر رساله واتساب', h: 'students.html', ic: 'fileText', tip: 'بعد حفظ الحصة ← "ابعت تقرير"' },
    { t: 'تقرير الشهر لولي الأمر', d: 'الحضور والتقييم والواجبات في الشهر كله', k: 'تقرير شهري الشهر ولي الامر', h: 'students.html', ic: 'fileText', tip: 'من ملف الطالب ← "تقرير الشهر"' },
    { t: 'التقرير كصورة', d: 'ابعت التقرير صورة شيك بلوجو البرنامج', k: 'صوره تقرير صوره لوجو', h: 'students.html', ic: 'image', pro: true, tip: 'في نافذة التقرير ← "كصورة"' },
    // المكتبة والشرح
    { t: 'مكتبتي (كتبك ومذكراتك)', d: 'ارفع كتبك وافتحها وقت الحصة', k: 'مكتبه كتب كتاب مذكره ملفات pdf', h: 'books.html', ic: 'bookOpen' },
    { t: 'رفع كتاب أو مذكرة', d: 'PDF أو Word أو PowerPoint أو صور', k: 'رفع كتاب ارفع ملف pdf وورد صور مذكره', h: 'books.html?upload=1', ic: 'upload', pro: true },
    { t: 'المكتبة العامة', d: 'كتب جاهزة تضيفها لمكتبتك بضغطة', k: 'مكتبه عامه كتب جاهزه مجاني', h: 'books.html?tab=public', ic: 'globe', pro: true },
    { t: '«اسأل الكتاب»', d: 'اسأل أي سؤال والإجابة من كتابك', k: 'اسال الكتاب سؤال ذكاء اصطناعي شات كتاب', h: 'books.html', ic: 'messageSquare', pro: true },
    { t: 'أدوات الشرح والسبورة', d: 'قلم وهايلايتر وليزر وزوم وسبورة بيضا على الكتاب أو المصحف', k: 'سبوره قلم ليزر هايلايتر زوم شرح ادوات رسم', h: 'books.html', ic: 'pen', pro: true, tip: 'افتح أي كتاب ← "أدوات الشرح"' },
    { t: 'أكتر من كتاب جنب بعض', d: 'افتح كتابين وبدّل بينهم أو اعرضهم جنب بعض', k: 'كتابين تبويب جنب بعض تقسيم شاشه', h: 'books.html', ic: 'grid', tip: 'افتح كتاب ← "كتاب كمان"' },
    { t: 'تفسير القرآن', d: 'التفسير الميسر والجلالين والسعدي جوه المصحف: دوس «تفسير» أو المس أي آية', k: 'تفسير تفسير الايه معنى الايه الميسر الجلالين السعدي شرح الايات', h: 'mushaf.html', ic: 'bookOpen', s: ['quran', 'islamic'] },
    { t: 'تفسير القرآن للأطفال', d: 'كتاب تفسير مبسط مقسم بالأجزاء، تبعته للطالب', k: 'تفسير اطفال اولاد جزء عم معاني السور قصص القران للاطفال كتاب', h: 'kids-tafsir.html', ic: 'star', s: ['quran', 'islamic'] },
    { t: 'القرآن المصوّر للأطفال', d: 'الفاتحة وجزء عمّ: كارت برسمة ومعنى بسيط لكل آية، يتطبع أو يتبعت للطالب', k: 'مصور صور رسومات اطفال جزء عم كروت معنى السوره بالصور طباعه', h: 'kids-cards.html', ic: 'star', s: ['quran', 'islamic'] },
    { t: 'المصحف الشريف', d: 'المصحف بخط المدينة وتقليب الصفحات', k: 'مصحف قران سوره ايه حفظ تسميع', h: 'mushaf.html', ic: 'star', s: ['quran'] },
    { t: 'البحث في الآيات والسور', d: 'اكتب كلمة أو رقم آية وروح لها على طول', k: 'بحث ايه سوره رقم ايه قران', h: 'mushaf.html', ic: 'search', tip: 'في المصحف ← "الآيات"', s: ['quran'] },
    { t: 'المصحف في تاب منفصل', d: 'افتحه في تاب لوحده وانت شغال في الحصة', k: 'مصحف تاب جديد نافذه منفصله', h: 'mushaf.html?tab=1', ic: 'externalLink', s: ['quran'] },
    // الألعاب والذكاء
    { t: 'الألعاب التعليمية', d: 'ألعاب جاهزة للحصة (قرآن، عربي، أسئلة...)', k: 'العاب لعبه مسابقه تحفيز اطفال', h: 'games.html', ic: 'gamepad' },
    { t: 'ألعاب «نور البيان» الجاهزة', d: 'حروف الهجاء والحركات والمدود والتنوين والسكون والشدة واللام الشمسية', k: 'نور البيان تاسيس حروف حركات مدود تنوين نورانيه بغداديه اطفال', h: 'games.html#public', ic: 'star', s: ['quran', 'arabic'] },
    { t: 'اعمل لعبة من تصميمك', d: 'لعبة بأسئلتك أو آياتك وشاركها مع طلابك', k: 'انشاء لعبه تصميم لعبه اسئله', h: 'games.html', ic: 'plus', pro: true },
    { t: 'المساعد الذكي', d: 'اسأله عن طلابك وحصصك وفلوسك', k: 'مساعد ذكي ذكاء اصطناعي شات اسال ai', h: 'dashboard.html?ai=1', ic: 'sparkles' },
    { t: '«حضّرلي الحصة»', d: 'خطة الحصة الجاية من آخر حصص الطالب', k: 'حضرلي تحضير خطه الحصه الجايه', h: 'students.html', ic: 'sparkles', pro: true, tip: 'من ملف الطالب ← "حضّرلي الحصة"' },
    // الحساب والإعدادات
    { t: 'بياناتي والمادة', d: 'الاسم والمادة ورقمك', k: 'ملف شخصي بياناتي اسمي ماده رقم', h: 'settings.html#sec-profile', ic: 'userCheck' },
    { t: 'الإشعارات والتذكيرات', d: 'تذكير قبل كل حصة وملخص الصبح', k: 'اشعارات تذكير منبه قبل الحصه', h: 'settings.html#sec-notif', ic: 'bell' },
    { t: 'رسايل واتساب', d: 'طريقة إرسال الرسايل والتقارير', k: 'واتساب رسائل ارسال', h: 'settings.html#wa-section', ic: 'messageCircle' },
    { t: 'كلمة السر والأمان', d: 'غيّر كلمة السر', k: 'كلمه السر باسورد امان دخول', h: 'settings.html#sec-security', ic: 'lock' },
    { t: 'تثبيت التطبيق ونسخة من بياناتك', d: 'ثبّت البرنامج على الموبايل ونزّل ملف ببياناتك', k: 'تثبيت تطبيق موبايل تحميل نسخه احتياطيه تصدير بيانات excel', h: 'settings.html#sec-app', ic: 'download' },
    { t: 'حذف الحساب', d: 'طلب مسح الحساب وكل البيانات', k: 'حذف الحساب مسح', h: 'settings.html#sec-account', ic: 'trash' },
    { t: 'الاشتراك والباقات', d: 'الأسعار والعرض والفرق بين البداية والاحترافية', k: 'اشتراك باقه سعر اسعار دفع عرض احترافيه بدايه تجديد', h: 'subscription.html', ic: 'crown' },
    { t: 'فيديوهات الشرح', d: 'فيديوهات قصيرة بتشرح كل جزء في البرنامج', k: 'شروحات فيديو شرح تعليم ازاي', h: 'learn.html', ic: 'play' },
    { t: 'تواصل مع الدعم', d: 'كلّمنا على واتساب في أي مشكلة أو اقتراح', k: 'دعم مساعده مشكله تواصل اقتراح شكوي', a: 'contact', ic: 'headset' },
    { t: 'مجموعة المدرسين على واتساب', d: 'نصايح وتحديثات ومدرسين زيك', k: 'جروب مجموعه واتساب مدرسين مجتمع', h: CONFIG.COMMUNITY_URL, ext: true, ic: 'users' }
];
FEATURES.forEach((f) => { f._t = normAr(f.t); f._k = normAr(`${f.k} ${f.t}`); f._d = normAr(f.d); });

/** بحث في المزايا: كل كلمة لازم تتلاقي (في العنوان أو الكلمات أو الشرح) */
export function searchFeatures(q, limit = 8) {
    const n = normAr(q);
    if (!n) return [];
    // كلمات السؤال نفسه ("إزاي أعمل تقرير؟") مابتدخلش في البحث
    const STOP = new Set(['ازاي', 'ازيي', 'اعمل', 'اعمله', 'عايز', 'عاوز', 'عايزه', 'فين', 'كيف', 'كيفيه', 'ممكن', 'في', 'على', 'علي', 'من', 'عن', 'الي', 'لل', 'هل', 'ايه', 'انا', 'اقدر', 'يعني', 'طريقه', 'ازي']);
    const words = n.split(' ').filter((w) => (w.length > 1 || /\d/.test(w)) && !STOP.has(w));
    if (!words.length) return [];
    const scored = [];
    for (const f of FEATURES) {
        if (f.s && !hasSubject(...f.s)) continue;   // v47: محتوى مادة مش بتاعته
        let score = 0; let all = true;
        for (const w of words) {
            const stem = w.length > 4 ? w.replace(/^ال/, '') : w;
            if (f._t.includes(w) || f._t.includes(stem)) score += 5;
            else if (f._k.includes(w) || f._k.includes(stem)) score += 3;
            else if (f._d.includes(w) || f._d.includes(stem)) score += 1;
            else { all = false; break; }
        }
        if (!all) continue;
        if (f._t.startsWith(words[0])) score += 3;
        scored.push([score, f]);
    }
    return scored.sort((a, b) => b[0] - a[0]).slice(0, limit).map((x) => x[1]);
}

/** HTML لنتيجة ميزة (مشترك بين البحث في الرئيسية ونافذة البحث) */
export function featureHtml(f, i, sel) {
    const href = f.a ? '#' : f.h;
    return `<a role="option" class="fs-it ${i === sel ? 'is-sel' : ''}" id="fs-o${i}" href="${esc(href)}" ${f.a ? `data-fs-act="${esc(f.a)}"` : ''} ${f.ext ? 'target="_blank" rel="noopener"' : ''}>
        <span class="fs-ic">${icon(f.ic || 'sparkles', { size: 16 })}</span>
        <span class="fs-tx"><b>${esc(f.t)}${f.pro ? ' <em class="fs-pro">الاحترافية</em>' : ''}</b><small>${esc(f.tip ? `${f.d} · ${f.tip}` : f.d)}</small></span>
        <span class="fs-go" aria-hidden="true">${icon('chevronLeft', { size: 14 })}</span></a>`;
}

/** تنفيذ ضغطة على نتيجة ميزة ليها action (مش لينك) */
export function runFeatureAction(act) {
    if (act === 'contact') {
        import('./hub.js?v=130').then((m) => m.openContact()).catch(() => { window.open(`https://wa.me/${CONFIG.SUPPORT_WHATSAPP}`, '_blank', 'noopener'); });
    }
}

let cssDone = false;
export function ensureSearchCss() {
    if (cssDone || document.getElementById('fs-css')) { cssDone = true; return; }
    cssDone = true;
    const st = document.createElement('style');
    st.id = 'fs-css';
    st.textContent = `
.fs-it{display:flex;align-items:center;gap:.65rem;min-height:52px;padding:.45rem .6rem;border-radius:12px;color:var(--text-primary,#2B2238);text-decoration:none}
.fs-it.is-sel,.fs-it:hover{background:var(--bg-secondary,#F5F1F8)}
.fs-ic{width:34px;height:34px;border-radius:10px;background:#F1EBF7;color:var(--primary,#4B3A5A);display:inline-flex;align-items:center;justify-content:center;flex-shrink:0}
.fs-tx{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}
.fs-tx b{font-size:.92rem;font-weight:700;line-height:1.45}
.fs-tx small{color:var(--text-secondary,#6b6475);font-size:.76rem;line-height:1.5;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.fs-go{color:var(--text-light,#a39cab);flex-shrink:0;display:inline-flex}
.fs-pro{font-style:normal;font-size:.64rem;font-weight:800;background:#F5E7C6;color:#7A5413;border-radius:999px;padding:0 .4rem;margin-inline-start:.3rem;vertical-align:middle}
.fs-h{font-size:.72rem;font-weight:800;color:var(--text-light,#8A8494);padding:.5rem .6rem .2rem;letter-spacing:.2px}
.fs-ov{position:fixed;inset:0;z-index:1250;background:rgba(30,20,40,.42);display:flex;align-items:flex-start;justify-content:center;padding:max(6vh,12px) 12px 12px}
.fs-box{width:100%;max-width:600px;max-height:min(80vh,640px);background:var(--card-bg,#fff);border-radius:18px;box-shadow:0 24px 60px rgba(30,20,40,.28);display:flex;flex-direction:column;overflow:hidden}
.fs-top{display:flex;align-items:center;gap:.55rem;padding:.75rem .9rem;border-bottom:1px solid var(--border,#ECE7F2)}
.fs-top .fs-si{color:var(--text-light,#8A8494);display:inline-flex}
.fs-top input,.fs-top input:focus{flex:1;min-width:0;border:0 !important;outline:0;box-shadow:none !important;background:transparent;font:inherit;font-size:1rem;padding:.35rem 0 !important;margin:0;height:auto !important}
.fs-top button{border:0;background:var(--bg-secondary,#F5F1F8);color:var(--text-secondary,#6b6475);border-radius:10px;min-width:40px;height:36px;cursor:pointer;font:inherit;font-size:.78rem;padding:0 .6rem}
.fs-res{overflow-y:auto;padding:.35rem;flex:1}
.fs-empty{padding:1.2rem .8rem;color:var(--text-secondary,#6b6475);font-size:.9rem;text-align:center;line-height:1.8}
.fs-hint{display:flex;gap:.4rem;flex-wrap:wrap;padding:.3rem .6rem .6rem}
.fs-hint button{border:1px solid var(--border,#E7E1EE);background:#fff;border-radius:999px;padding:.3rem .75rem;font:inherit;font-size:.8rem;cursor:pointer;color:var(--text-primary,#2B2238)}
.fs-av{width:34px;height:34px;border-radius:50%;background:#EFE7F6;color:var(--primary,#4B3A5A);font-weight:800;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0}
.fs-thumb{width:56px;aspect-ratio:16/9;border-radius:8px;object-fit:cover;flex-shrink:0;background:#2A2133}
@media (max-width:640px){.fs-ov{padding:0;align-items:stretch}.fs-box{max-width:none;max-height:none;border-radius:0;height:100%}}
.bell-btn.header-search{font:inherit;cursor:pointer}`;
    document.head.appendChild(st);
}

// ------------------------------------------------------------------ نافذة البحث
let students = null; let studentsLoading = null;
function loadStudents() {
    if (students || studentsLoading) return studentsLoading || Promise.resolve();
    studentsLoading = import('./api.js?v=130').then(({ api }) => api.getStudents(1, 500))
        .then((d) => { students = ((d && d.students) || []).map((s) => ({ ...s, _n: normAr(s.name) })); })
        .catch(() => { students = []; }).finally(() => { studentsLoading = null; });
    return studentsLoading;
}
let videos = null;
function loadVideos() {
    if (videos) return Promise.resolve();
    return import('./tutorials.js?v=130').then((m) => m.getVideos().then((items) => { videos = (items || []).filter((v) => m.fitsDevice(v)).map((v) => ({ ...v, _n: normAr(`${v.title} ${v.description || ''}`), _yt: m.youtubeId(v.youtube_id || v.url) })); }))
        .catch(() => { videos = []; });
}

const SUGGEST = ['تقرير', 'الغياب', 'المصحف', 'مجموعة', 'الدفع', 'رفع كتاب', 'سبورة', 'لعبة'];

export function openSearch(initial = '') {
    ensureSearchCss();
    if (document.getElementById('fs-ov')) { const i = document.querySelector('#fs-ov input'); if (i) { i.focus(); if (initial) { i.value = initial; i.dispatchEvent(new Event('input')); } } return; }
    const ov = document.createElement('div');
    ov.id = 'fs-ov';
    ov.className = 'fs-ov';
    ov.innerHTML = `<div class="fs-box" role="dialog" aria-modal="true" aria-label="ابحث في البرنامج">
        <div class="fs-top"><span class="fs-si">${icon('search', { size: 18 })}</span>
            <input type="search" placeholder="ابحث عن طالب أو ميزة… (مثلًا: تقرير، المصحف، الغياب)" autocomplete="off" aria-label="ابحث في البرنامج" aria-controls="fs-res" aria-autocomplete="list">
            <button type="button" data-fs-x aria-label="قفل البحث">إغلاق</button></div>
        <div class="fs-res" id="fs-res" role="listbox"></div></div>`;
    document.body.appendChild(ov);
    const inp = ov.querySelector('input');
    const res = ov.querySelector('#fs-res');
    let opts = []; let sel = -1;
    const close = () => { ov.remove(); document.removeEventListener('keydown', onKey, true); try { document.body.style.overflow = ''; } catch (e) { /* تجاهل */ } };
    const go = (a) => {
        if (!a) return;
        const act = a.getAttribute('data-fs-act');
        try { window.tmTrack && window.tmTrack('feature_search_go', { q: inp.value.trim().slice(0, 40), to: act || a.getAttribute('href') }); } catch (e) { /* تجاهل */ }
        if (act) { close(); runFeatureAction(act); return; }
        if (a.dataset.fsVideo) { close(); import('./tutorials.js?v=130').then((m) => m.openPlayer(videos.filter((v) => v.id === a.dataset.fsVideo || v._yt === a.dataset.fsVideo), a.dataset.fsVideo)).catch(() => { location.href = 'learn.html'; }); return; }
        if (a.target === '_blank') { window.open(a.href, '_blank', 'noopener'); close(); return; }
        location.href = a.href;
    };
    const render = () => {
        const q = inp.value.trim();
        const n = normAr(q);
        if (!n) {
            res.innerHTML = `<div class="fs-h">جرّب تدوّر على</div><div class="fs-hint">${SUGGEST.map((s) => `<button type="button" data-fs-q="${esc(s)}">${esc(s)}</button>`).join('')}</div>
                <div class="fs-h">أماكن كتير بتتفتح</div>${FEATURES.filter((f) => ['students.html?action=add', 'schedule.html?free=1', 'books.html', 'mushaf.html', 'subscription.html'].includes(f.h) && (!f.s || hasSubject(...f.s))).map((f, i) => featureHtml(f, i, -1)).join('')}`;
            opts = [...res.querySelectorAll('.fs-it')]; sel = -1;
            return;
        }
        const feats = searchFeatures(q, 7);
        const studs = (students || []).filter((s) => s._n.includes(n)).slice(0, 5);
        const vids = (videos || []).filter((v) => n.split(' ').every((w) => v._n.includes(w))).slice(0, 4);
        let i = 0; let html = '';
        if (studs.length) html += `<div class="fs-h">الطلاب</div>${studs.map((s) => `<a role="option" class="fs-it" id="fs-o${i++}" href="student.html?id=${encodeURIComponent(s.id)}"><span class="fs-av">${esc((s.name || '؟').trim().charAt(0))}</span><span class="fs-tx"><b>${esc(s.name)}</b><small>${s.status && s.status !== 'active' ? (s.status === 'paused' ? 'متوقف' : 'أرشيف') : 'ملف الطالب'}</small></span></a>`).join('')}`;
        if (feats.length) html += `<div class="fs-h">في البرنامج</div>${feats.map((f) => featureHtml(f, i++, -1)).join('')}`;
        if (vids.length) html += `<div class="fs-h">فيديوهات الشرح</div>${vids.map((v) => `<a role="option" class="fs-it" id="fs-o${i++}" href="learn.html?v=${encodeURIComponent(v.id || v._yt)}" data-fs-video="${esc(v.id || v._yt)}"><img class="fs-thumb" src="https://i.ytimg.com/vi/${esc(v._yt)}/mqdefault.jpg" alt="" loading="lazy"><span class="fs-tx"><b>${esc(v.title)}</b><small>▶ ${v.duration ? esc(v.duration) : 'فيديو شرح'}</small></span></a>`).join('')}`;
        if (!html) html = `<div class="fs-empty">مالقيناش "${esc(q)}".<br>جرّب كلمة تانية، أو <a href="learn.html">شوف فيديوهات الشرح</a>، أو <a href="#" data-fs-act="contact">اسألنا على واتساب</a>.</div>`;
        res.innerHTML = html;
        opts = [...res.querySelectorAll('.fs-it')];
        sel = opts.length ? 0 : -1;
        opts.forEach((o, k) => o.classList.toggle('is-sel', k === sel));
    };
    const onKey = (e) => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            if (!opts.length) return;
            e.preventDefault();
            sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length;
            opts.forEach((o, k) => o.classList.toggle('is-sel', k === sel));
            opts[sel].scrollIntoView({ block: 'nearest' });
            inp.setAttribute('aria-activedescendant', opts[sel].id || '');
        } else if (e.key === 'Enter' && document.activeElement === inp) {
            e.preventDefault();
            go(opts[sel] || opts[0]);
        }
    };
    document.addEventListener('keydown', onKey, true);
    ov.addEventListener('mousedown', (e) => { if (e.target === ov) close(); });
    ov.querySelector('[data-fs-x]').addEventListener('click', close);
    res.addEventListener('click', (e) => {
        const qb = e.target.closest('[data-fs-q]');
        if (qb) { inp.value = qb.dataset.fsQ; render(); inp.focus(); return; }
        const actA = e.target.closest('[data-fs-act]');
        if (actA && !actA.classList.contains('fs-it')) { e.preventDefault(); close(); runFeatureAction(actA.dataset.fsAct); return; }
        const a = e.target.closest('.fs-it');
        if (!a) return;
        if (e.ctrlKey || e.metaKey || e.shiftKey) return;   // فتح في تاب جديد عادي
        e.preventDefault();
        go(a);
    });
    inp.addEventListener('input', render);
    try { if (window.matchMedia('(max-width: 640px)').matches) document.body.style.overflow = 'hidden'; } catch (e) { /* تجاهل */ }
    if (initial) inp.value = initial;
    render();
    Promise.all([loadStudents(), loadVideos()]).then(() => { if (ov.isConnected) render(); });
    setTimeout(() => inp.focus(), 30);
    try { window.tmTrack && window.tmTrack('feature_search_open', {}); } catch (e) { /* تجاهل */ }
}

/** اختصارات الكيبورد: Ctrl+K أو "/" (مرة واحدة في الصفحة) */
let keysOn = false;
export function installSearchKeys() {
    if (keysOn) return;
    keysOn = true;
    document.addEventListener('keydown', (e) => {
        const tag = (e.target && e.target.tagName) || '';
        const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable);
        if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K' || e.code === 'KeyK')) { e.preventDefault(); openSearch(); return; }
        if (!typing && e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !document.querySelector('.bv:not([hidden]), .ms-root, .modal.active')) { e.preventDefault(); openSearch(); }
    });
}
