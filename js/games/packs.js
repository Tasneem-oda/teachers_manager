/**
 * games/packs.js — v33: ألعاب جاهزة (لغة عربية + تجويد) — المدرس يلعبها على طول أو ينسخها ويعدّلها
 */

const LETTERS = ['ا', 'ب', 'ت', 'ث', 'ج', 'ح', 'خ', 'د', 'ذ', 'ر', 'ز', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ع', 'غ', 'ف', 'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'و', 'ي'];
// الحروف اللي بتتوصل من الناحيتين (ليها شكل في وسط الكلمة)
const JOINING = ['ب', 'ت', 'ث', 'ج', 'ح', 'خ', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ع', 'غ', 'ف', 'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'ي'];
const pick = (arr, n, not) => arr.filter((x) => x !== not).sort(() => Math.random() - 0.5).slice(0, n);
const pickN = (arr, n) => arr.slice().sort(() => Math.random() - 0.5).slice(0, n);
// v54: أسماء الحروف بالإنجليزي (للطلاب الأجانب)
const LETTER_NAMES_EN = [['ا', 'Alif'], ['ب', 'Baa'], ['ت', 'Taa'], ['ث', 'Thaa'], ['ج', 'Jeem'], ['ح', 'Ḥaa (from the middle of the throat)'], ['خ', 'Khaa'], ['د', 'Daal'], ['ذ', 'Dhaal'], ['ر', 'Raa'], ['ز', 'Zay'], ['س', 'Seen'], ['ش', 'Sheen'], ['ص', 'Ṣaad'], ['ض', 'Ḍaad'], ['ط', 'Ṭaa (heavy)'], ['ظ', 'Ẓaa (heavy)'], ['ع', '\'Ayn'], ['غ', 'Ghayn'], ['ف', 'Faa'], ['ق', 'Qaaf'], ['ك', 'Kaaf'], ['ل', 'Laam'], ['م', 'Meem'], ['ن', 'Noon'], ['ه', 'Haa (soft h)'], ['و', 'Waw'], ['ي', 'Yaa']];
// كلمات من القرآن ومعناها
const QURAN_WORDS_EN = [['اللَّه', 'Allah'], ['رَبّ', 'Lord'], ['كِتَاب', 'Book'], ['صَلَاة', 'Prayer'], ['جَنَّة', 'Paradise'], ['نَار', 'Fire'], ['شَمْس', 'Sun'], ['قَمَر', 'Moon'], ['سَمَاء', 'Sky'], ['أَرْض', 'Earth'], ['مَاء', 'Water'], ['نَاس', 'People'], ['يَوْم', 'Day'], ['لَيْل', 'Night'], ['نُور', 'Light'], ['قَلْب', 'Heart'], ['رَحْمَة', 'Mercy'], ['عِلْم', 'Knowledge'], ['بَيْت', 'House'], ['جَبَل', 'Mountain']];

const FIRST_LETTER = [
    ['🦁', 'أسد', 'أ'], ['🏠', 'بيت', 'ب'], ['🍎', 'تفاحة', 'ت'], ['🐫', 'جمل', 'ج'], ['🐴', 'حصان', 'ح'], ['🐑', 'خروف', 'خ'],
    ['🐻', 'دب', 'د'], ['🌸', 'زهرة', 'ز'], ['🐟', 'سمكة', 'س'], ['☀️', 'شمس', 'ش'], ['🐦', 'عصفور', 'ع'], ['🐘', 'فيل', 'ف'],
    ['🌙', 'قمر', 'ق'], ['📖', 'كتاب', 'ك'], ['🍋', 'ليمون', 'ل'], ['🔑', 'مفتاح', 'م'], ['⭐', 'نجمة', 'ن'], ['🌹', 'وردة', 'و']
];

const FIRST_LETTER_EN = ['lion', 'house', 'apple', 'camel', 'horse', 'sheep', 'bear', 'flower', 'fish', 'sun', 'bird', 'elephant', 'moon', 'book', 'lemon', 'key', 'star', 'rose'];

export const PACKS = [
    // -------------------------------------------------- تأسيس
    {
        id: 'p-letters-order', cat: 'تأسيس', title: 'رتّب الحروف الهجائية', template: 'order', subject: 'arabic',
        build: () => {
            const rounds = [];
            for (let i = 0; i < LETTERS.length; i += 7) rounds.push({ prompt: 'رتّب الحروف زي الترتيب الهجائي', items: LETTERS.slice(i, i + 7) });
            return { rounds };
        }
    },
    {
        id: 'p-first-letter', cat: 'تأسيس', title: 'بأي حرف تبدأ الكلمة؟', template: 'quiz', subject: 'arabic',
        build: () => ({ questions: FIRST_LETTER.map(([em, w, l]) => ({ q: `${em}  ${w}`, options: [l, ...pick(LETTERS.map((x) => (x === 'ا' ? 'أ' : x)), 3, l)], answer: 0 })) })
    },
    {
        id: 'p-letter-forms', cat: 'تأسيس', title: 'شكل الحرف في وسط الكلمة', template: 'match', subject: 'arabic',
        build: () => ({ pairs: JOINING.sort(() => Math.random() - 0.5).slice(0, 12).map((l) => [l, `ـ${l}ـ`]) })
    },
    {
        id: 'p-build-words', cat: 'تأسيس', title: 'كوّن الكلمة', template: 'letters', subject: 'arabic',
        build: () => ({ words: ['قلم', 'كتاب', 'بيت', 'شمس', 'قمر', 'وردة', 'باب', 'ولد', 'نجمة', 'سمكة', 'شجرة', 'مدرسة'], hints: { قلم: '✏️', كتاب: '📖', بيت: '🏠', شمس: '☀️', قمر: '🌙', وردة: '🌹', باب: '🚪', ولد: '👦', نجمة: '⭐', سمكة: '🐟', شجرة: '🌳', مدرسة: '🏫' } })
    },
    {
        id: 'p-letters-flash', cat: 'تأسيس', title: 'بطاقات الحروف (اقرأ الحرف)', template: 'flash', subject: 'arabic',
        build: () => ({ cards: FIRST_LETTER.map(([em, w, l]) => [l, `${em} ${w}`]) })
    },
    // -------------------------------------------------- لغة عربية
    {
        id: 'p-ism-fil-harf', cat: 'لغة عربية', title: 'اسم ولا فعل ولا حرف؟', template: 'sort', subject: 'arabic',
        build: () => ({ prompt: 'الكلمة دي: اسم ولا فعل ولا حرف؟', groups: [
            { name: 'اسم', items: ['كتاب', 'مدرسة', 'محمد', 'قلم', 'شجرة', 'بيت'] },
            { name: 'فعل', items: ['كتبَ', 'يقرأُ', 'ذهبَ', 'يلعبُ', 'اشربْ', 'جلسَ'] },
            { name: 'حرف', items: ['في', 'من', 'إلى', 'على', 'عن', 'لم'] }
        ] })
    },
    {
        id: 'p-singular-plural', cat: 'لغة عربية', title: 'المفرد والجمع', template: 'match', subject: 'arabic',
        build: () => ({ pairs: [['كتاب', 'كُتُب'], ['قلم', 'أقلام'], ['ولد', 'أولاد'], ['بيت', 'بيوت'], ['شجرة', 'أشجار'], ['مدرسة', 'مدارس'], ['نجم', 'نجوم'], ['طالب', 'طلاب']] })
    },
    {
        id: 'p-opposites', cat: 'لغة عربية', title: 'الأضداد', template: 'memory', subject: 'arabic',
        build: () => ({ pairs: [['كبير', 'صغير'], ['طويل', 'قصير'], ['فوق', 'تحت'], ['ليل', 'نهار'], ['حار', 'بارد'], ['سريع', 'بطيء'], ['قريب', 'بعيد'], ['جديد', 'قديم']] })
    },
    {
        id: 'p-lam', cat: 'لغة عربية', title: 'اللام الشمسية والقمرية', template: 'sort', subject: 'arabic',
        build: () => ({ prompt: 'اللام هنا شمسية ولا قمرية؟', groups: [
            { name: 'لام شمسية ☀️', hint: 'مابتتنطقش', items: ['الشمس', 'النجم', 'الدرس', 'الطالب', 'الزهرة', 'الليل', 'الرجل', 'الصباح'] },
            { name: 'لام قمرية 🌙', hint: 'بتتنطق', items: ['القمر', 'الكتاب', 'البيت', 'الولد', 'الفيل', 'الجمل', 'الأرض', 'الماء'] }
        ] })
    },
    {
        id: 'p-gender', cat: 'لغة عربية', title: 'المذكر والمؤنث', template: 'sort', subject: 'arabic',
        build: () => ({ groups: [
            { name: 'مذكر', items: ['ولد', 'رجل', 'قمر', 'كتاب', 'جمل', 'معلم'] },
            { name: 'مؤنث', items: ['بنت', 'امرأة', 'شمس', 'شجرة', 'ناقة', 'معلمة'] }
        ] })
    },
    {
        id: 'p-taa', cat: 'لغة عربية', title: 'التاء المربوطة والمفتوحة', template: 'sort', subject: 'arabic',
        build: () => ({ groups: [
            { name: 'تاء مربوطة (ة)', items: ['مدرسة', 'شجرة', 'فاطمة', 'سمكة', 'وردة', 'حديقة'] },
            { name: 'تاء مفتوحة (ت)', items: ['بيت', 'بنت', 'زيت', 'سكت', 'نبات', 'أخت'] }
        ] })
    },
    // -------------------------------------------------- تجويد
    {
        id: 'p-noon-sakina', cat: 'تجويد', title: 'أحكام النون الساكنة والتنوين', template: 'sort', subject: 'quran',
        build: () => ({ prompt: 'لو جه الحرف ده بعد نون ساكنة أو تنوين: الحكم إيه؟', groups: [
            { name: 'إظهار حلقي', hint: 'ء هـ ع ح غ خ', items: ['ء', 'هـ', 'ع', 'ح', 'غ', 'خ'] },
            { name: 'إدغام', hint: 'يرملون', items: ['ي', 'ر', 'م', 'ل', 'و', 'ن'] },
            { name: 'إقلاب', hint: 'ب', items: ['ب'] },
            { name: 'إخفاء', hint: 'باقي الحروف (15)', items: ['ت', 'ث', 'ج', 'د', 'ذ', 'ز', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ف', 'ق', 'ك'] }
        ] })
    },
    {
        id: 'p-qalqala', cat: 'تجويد', title: 'حروف القلقلة (قطب جد)', template: 'truefalse', subject: 'quran',
        build: () => ({ items: [
            ...['ق', 'ط', 'ب', 'ج', 'د'].map((l) => ({ q: `حرف «${l}» من حروف القلقلة`, a: true })),
            ...['ك', 'م', 'س', 'ت', 'ر', 'ن'].map((l) => ({ q: `حرف «${l}» من حروف القلقلة`, a: false, note: 'حروف القلقلة: قطب جد' }))
        ] })
    },
    {
        id: 'p-tafkheem', cat: 'تجويد', title: 'حروف التفخيم (خص ضغط قظ)', template: 'truefalse', subject: 'quran',
        build: () => ({ items: [
            ...['خ', 'ص', 'ض', 'غ', 'ط', 'ق', 'ظ'].map((l) => ({ q: `حرف «${l}» حرف مفخّم دايمًا`, a: true })),
            ...['س', 'ت', 'ك', 'د', 'ه'].map((l) => ({ q: `حرف «${l}» حرف مفخّم دايمًا`, a: false, note: 'حروف التفخيم: خص ضغط قظ' }))
        ] })
    },
    {
        id: 'p-noon-quiz', cat: 'تجويد', title: 'سؤال وجواب: النون الساكنة', template: 'quiz', subject: 'quran',
        build: () => ({ questions: [
            { q: 'حروف الإظهار الحلقي كام حرف؟', options: ['6', '4', '15', '1'], answer: 0 },
            { q: 'حروف الإدغام مجموعة في كلمة…', options: ['يرملون', 'قطب جد', 'خص ضغط قظ', 'أبجد'], answer: 0 },
            { q: 'الإقلاب بيكون مع حرف…', options: ['الباء', 'الميم', 'النون', 'الياء'], answer: 0 },
            { q: 'حروف الإخفاء كام حرف؟', options: ['15', '6', '4', '28'], answer: 0 },
            { q: 'في الإقلاب النون الساكنة بتتقلب…', options: ['ميم', 'باء', 'لام', 'راء'], answer: 0 }
        ] })
    },
    // -------------------------------------------------- v54: English — للطلاب اللي بيتكلموا إنجليزي (كل الكلام والأزرار بالإنجليزي)
    {
        id: 'en-letter-names', cat: 'English', title: 'Arabic letters: what is its name?', template: 'quiz', subject: 'arabic',
        build: () => ({ lang: 'en', questions: pickN(LETTER_NAMES_EN, 14).map(([l, n]) => ({ q: `Which letter is "${n}"?`, options: [l, ...pick(LETTER_NAMES_EN.map((x) => x[0]), 3, l)], answer: 0 })) })
    },
    {
        id: 'en-letter-match', cat: 'English', title: 'Match the letter to its name', template: 'match', subject: 'arabic',
        build: () => ({ lang: 'en', pairs: pickN(LETTER_NAMES_EN, 8).map(([l, n]) => [l, n]) })
    },
    {
        id: 'en-letters-order', cat: 'English', title: 'Put the Arabic alphabet in order', template: 'order', subject: 'arabic',
        build: () => {
            const rounds = [];
            for (let i = 0; i < LETTERS.length; i += 7) rounds.push({ prompt: 'Put the letters in alphabetical order (alif, baa, taa…)', items: LETTERS.slice(i, i + 7) });
            return { lang: 'en', rounds };
        }
    },
    {
        id: 'en-first-letter', cat: 'English', title: 'Which letter does the word start with?', template: 'quiz', subject: 'arabic',
        build: () => ({ lang: 'en', questions: FIRST_LETTER.map(([em, w, l], i) => ({ q: `${em}  ${w}  (${FIRST_LETTER_EN[i]})`, options: [l, ...pick(LETTERS.map((x) => (x === 'ا' ? 'أ' : x)), 3, l)], answer: 0 })) })
    },
    {
        id: 'en-harakat', cat: 'English', title: 'Short vowels: how do we read it?', template: 'quiz', subject: 'arabic',
        build: () => ({ lang: 'en', questions: [
            { q: 'How do we read  بَ ?', options: ['ba', 'bi', 'bu', 'b'], answer: 0 },
            { q: 'How do we read  بِ ?', options: ['bi', 'ba', 'bu', 'bin'], answer: 0 },
            { q: 'How do we read  بُ ?', options: ['bu', 'ba', 'bi', 'bun'], answer: 0 },
            { q: 'How do we read  بْ  (with sukoon)?', options: ['b (no vowel)', 'ba', 'bi', 'bu'], answer: 0 },
            { q: 'How do we read  بٌ ?', options: ['bun', 'ban', 'bin', 'bu'], answer: 0 },
            { q: 'How do we read  بًا ?', options: ['ban', 'bun', 'bin', 'baa'], answer: 0 },
            { q: 'How do we read  بٍ ?', options: ['bin', 'ban', 'bun', 'bi'], answer: 0 },
            { q: 'What does the shaddah (  ّ ) do?', options: ['Doubles the letter', 'Makes it silent', 'Makes it long', 'Makes it heavy'], answer: 0 },
            { q: 'Which sign is the fatha?', options: ['  َ  (a line above)', '  ِ  (a line below)', '  ُ  (a small waw)', '  ْ  (a small circle)'], answer: 0 },
            { q: 'How do we read  تَا ?', options: ['taa (long)', 'ta (short)', 'ti', 'tu'], answer: 0 }
        ] })
    },
    {
        id: 'en-numbers', cat: 'English', title: 'Arabic numbers 1–10', template: 'memory', subject: 'arabic',
        build: () => ({ lang: 'en', pairs: [['واحد', 'one (1)'], ['اثنان', 'two (2)'], ['ثلاثة', 'three (3)'], ['أربعة', 'four (4)'], ['خمسة', 'five (5)'], ['ستة', 'six (6)'], ['سبعة', 'seven (7)'], ['ثمانية', 'eight (8)'], ['تسعة', 'nine (9)'], ['عشرة', 'ten (10)']].sort(() => Math.random() - 0.5).slice(0, 8) })
    },
    {
        id: 'en-quran-words', cat: 'English', title: 'Quran words and their meanings', template: 'memory', subject: 'quran',
        build: () => ({ lang: 'en', pairs: pickN(QURAN_WORDS_EN, 8) })
    },
    {
        id: 'en-quran-words-quiz', cat: 'English', title: 'What does this Quran word mean?', template: 'quiz', subject: 'quran',
        build: () => ({ lang: 'en', questions: pickN(QURAN_WORDS_EN, 12).map(([ar, en]) => ({ q: ar, quran: true, options: [en, ...pick(QURAN_WORDS_EN.map((x) => x[1]), 3, en)], answer: 0 })) })
    },
    {
        id: 'en-noon-sakinah', cat: 'English', title: 'Tajweed: rules of noon sakinah and tanween', template: 'sort', subject: 'quran',
        build: () => ({ lang: 'en', prompt: 'If this letter comes after noon sakinah or tanween, what is the rule?', groups: [
            { name: 'Izhar (say it clearly)', hint: 'ء ه ع ح غ خ', items: ['ء', 'هـ', 'ع', 'ح', 'غ', 'خ'] },
            { name: 'Idgham (merge it)', hint: 'يرملون', items: ['ي', 'ر', 'م', 'ل', 'و', 'ن'] },
            { name: 'Iqlab (change to meem)', hint: 'ب', items: ['ب'] },
            { name: 'Ikhfa (hide it)', hint: 'the other 15 letters', items: ['ت', 'ث', 'ج', 'د', 'ذ', 'ز', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ف', 'ق', 'ك'] }
        ] })
    },
    {
        id: 'en-noon-examples', cat: 'English', title: 'Tajweed: which rule is in this example?', template: 'quiz', subject: 'quran',
        build: () => ({ lang: 'en', questions: [
            { q: 'مَنْ آمَنَ', quran: true, options: ['Izhar', 'Idgham', 'Iqlab', 'Ikhfa'], answer: 0 },
            { q: 'مِن شَرِّ', quran: true, options: ['Ikhfa', 'Izhar', 'Idgham', 'Iqlab'], answer: 0 },
            { q: 'مِنۢ بَعْدِ', quran: true, options: ['Iqlab', 'Ikhfa', 'Izhar', 'Idgham'], answer: 0 },
            { q: 'مَن يَقُولُ', quran: true, options: ['Idgham with ghunnah', 'Idgham without ghunnah', 'Izhar', 'Ikhfa'], answer: 0 },
            { q: 'مِن رَّبِّهِمْ', quran: true, options: ['Idgham without ghunnah', 'Idgham with ghunnah', 'Iqlab', 'Ikhfa'], answer: 0 },
            { q: 'أَنتُمْ', quran: true, options: ['Ikhfa', 'Izhar', 'Iqlab', 'Idgham'], answer: 0 },
            { q: 'عَذَابٌ أَلِيمٌ', quran: true, options: ['Izhar', 'Ikhfa', 'Idgham', 'Iqlab'], answer: 0 },
            { q: 'سَمِيعٌۢ بَصِيرٌ', quran: true, options: ['Iqlab', 'Idgham', 'Ikhfa', 'Izhar'], answer: 0 },
            { q: 'لَهُم مَّا', quran: true, options: ['Idgham of meem', 'Ikhfa shafawi', 'Izhar shafawi', 'Iqlab'], answer: 0 },
            { q: 'تَرْمِيهِم بِحِجَارَةٍ', quran: true, options: ['Ikhfa shafawi', 'Idgham of meem', 'Izhar shafawi', 'Iqlab'], answer: 0 }
        ] })
    },
    {
        id: 'en-qalqalah', cat: 'English', title: 'Tajweed: is it a qalqalah letter?', template: 'truefalse', subject: 'quran',
        build: () => ({ lang: 'en', items: [
            ...['ق', 'ط', 'ب', 'ج', 'د'].map((l) => ({ q: `"${l}" is a qalqalah letter`, a: true })),
            ...['ك', 'م', 'س', 'ت', 'ر', 'ن'].map((l) => ({ q: `"${l}" is a qalqalah letter`, a: false, note: 'The qalqalah letters are ق ط ب ج د (قطب جد)' }))
        ] })
    },
    {
        id: 'en-heavy', cat: 'English', title: 'Tajweed: heavy or light letter?', template: 'sort', subject: 'quran',
        build: () => ({ lang: 'en', prompt: 'Is this letter always heavy or light?', groups: [
            { name: 'Always heavy', hint: 'خص ضغط قظ', items: ['خ', 'ص', 'ض', 'غ', 'ط', 'ق', 'ظ'] },
            { name: 'Light', hint: 'most other letters', items: ['س', 'ت', 'ك', 'د', 'ه', 'ب', 'ف'] }
        ] })
    },
    {
        id: 'en-sun-moon', cat: 'English', title: 'Tajweed: sun letters and moon letters', template: 'sort', subject: 'quran',
        build: () => ({ lang: 'en', prompt: 'After "al" (ال), is this a sun letter or a moon letter?', groups: [
            { name: '☀️ Sun letter (lam is silent)', hint: 'الشَّمْس', items: ['ت', 'ث', 'د', 'ذ', 'ر', 'ز', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ل', 'ن'] },
            { name: '🌙 Moon letter (say the lam)', hint: 'الْقَمَر', items: ['أ', 'ب', 'ج', 'ح', 'خ', 'ع', 'غ', 'ف', 'ق', 'ك', 'م', 'و', 'ه', 'ي'] }
        ] })
    },
    {
        id: 'en-tajweed-quiz', cat: 'English', title: 'Tajweed quiz: madd and ghunnah', template: 'quiz', subject: 'quran',
        build: () => ({ lang: 'en', questions: [
            { q: 'How many counts is the natural madd (as in قَالَ)?', options: ['2', '4', '6', '1'], answer: 0 },
            { q: 'How many counts is the madd in الضَّآلِّينَ?', options: ['6', '2', '4', '1'], answer: 0 },
            { q: 'Madd muttasil (hamza in the same word, as in جَآءَ) is…', options: ['4 or 5 counts', '2 counts', '6 counts', 'not stretched'], answer: 0 },
            { q: 'Which are the madd letters?', options: ['ا و ي', 'ق ط ب', 'ن م', 'ل ر'], answer: 0 },
            { q: 'How long is the ghunnah in إِنَّ and ثُمَّ?', options: ['2 counts', '4 counts', '6 counts', 'no ghunnah'], answer: 0 },
            { q: 'Where does the ghunnah come from?', options: ['The nose', 'The throat', 'The lips', 'The chest'], answer: 0 },
            { q: 'The lam in بِسْمِ اللَّهِ is…', options: ['Light (after kasra)', 'Heavy', 'Silent', 'Doubled'], answer: 0 },
            { q: 'The lam in قَالَ اللَّهُ is…', options: ['Heavy (after fatha)', 'Light', 'Silent', 'Hidden'], answer: 0 },
            { q: 'How many letters of ikhfa are there?', options: ['15', '6', '4', '28'], answer: 0 },
            { q: 'Which letter causes iqlab?', options: ['ب', 'م', 'ن', 'ي'], answer: 0 }
        ] })
    },
    {
        id: 'en-pillars', cat: 'English', title: 'The five pillars of Islam (in order)', template: 'order', subject: 'islamic',
        build: () => ({ lang: 'en', rounds: [{ prompt: 'Put the five pillars of Islam in order', items: ['Shahadah (testimony of faith)', 'Salah (prayer)', 'Zakah (charity)', 'Sawm (fasting Ramadan)', 'Hajj (pilgrimage)'], vertical: true }] })
    },
    {
        id: 'en-islam-quiz', cat: 'English', title: 'Islam basics quiz', template: 'quiz', subject: 'islamic',
        build: () => ({ lang: 'en', questions: [
            { q: 'How many daily prayers do Muslims pray?', options: ['5', '3', '7', '2'], answer: 0 },
            { q: 'In which month do Muslims fast?', options: ['Ramadan', 'Shawwal', 'Muharram', 'Rajab'], answer: 0 },
            { q: 'Who was the first prophet?', options: ['Adam', 'Nuh', 'Ibrahim', 'Musa'], answer: 0 },
            { q: 'Who is the last prophet?', options: ['Muhammad ﷺ', 'Isa', 'Musa', 'Ibrahim'], answer: 0 },
            { q: 'Which angel brought the Quran to the Prophet ﷺ?', options: ['Jibril', 'Mika\'il', 'Israfil', 'Malik'], answer: 0 },
            { q: 'How many surahs are in the Quran?', options: ['114', '30', '99', '286'], answer: 0 },
            { q: 'What is the longest surah?', options: ['Al-Baqarah', 'Al-Fatihah', 'Yasin', 'Al-Kahf'], answer: 0 },
            { q: 'What is the shortest surah?', options: ['Al-Kawthar', 'Al-Ikhlas', 'An-Nas', 'Al-Asr'], answer: 0 },
            { q: 'Which way do Muslims face when they pray?', options: ['The Ka\'bah in Makkah', 'Jerusalem', 'Madinah', 'The east'], answer: 0 },
            { q: 'Which surah do we recite in every unit (rak\'ah) of prayer?', options: ['Al-Fatihah', 'Al-Ikhlas', 'Al-Baqarah', 'Yasin'], answer: 0 },
            { q: 'Into how many parts (juz) is the Quran divided?', options: ['30', '114', '60', '7'], answer: 0 },
            { q: 'What was the first word revealed of the Quran?', options: ['Iqra\' (Read)', 'Qul (Say)', 'Alhamdu', 'Bismillah'], answer: 0 }
        ] })
    },
    {
        id: 'en-prophets', cat: 'English', title: 'Prophets and their stories', template: 'match', subject: 'islamic',
        build: () => ({ lang: 'en', pairs: pickN([
            ['Nuh (Noah)', 'Built the ark'], ['Ibrahim (Abraham)', 'Built the Ka\'bah with his son'], ['Musa (Moses)', 'His staff split the sea'],
            ['Yunus (Jonah)', 'Was inside the whale'], ['Yusuf (Joseph)', 'Thrown in a well by his brothers'], ['Sulayman (Solomon)', 'Understood the ant and the hoopoe'],
            ['Isa (Jesus)', 'Son of Maryam'], ['Muhammad ﷺ', 'The last prophet'], ['Ayyub (Job)', 'Very patient when he was sick'], ['Dawud (David)', 'Was given the Zabur']
        ], 8) })
    },
    {
        id: 'en-surah-names', cat: 'English', title: 'What do the surah names mean?', template: 'match', subject: 'quran',
        build: () => ({ lang: 'en', pairs: pickN([
            ['Al-Fil', 'The Elephant'], ['An-Naml', 'The Ant'], ['Al-Fajr', 'The Dawn'], ['Ash-Shams', 'The Sun'], ['Al-Qamar', 'The Moon'], ['Al-Kahf', 'The Cave'],
            ['An-Nahl', 'The Bee'], ['Al-\'Ankabut', 'The Spider'], ['Al-Layl', 'The Night'], ['At-Tin', 'The Fig'], ['An-Nas', 'Mankind'], ['Al-Falaq', 'The Daybreak'], ['Al-Asr', 'The Time'], ['Al-Baqarah', 'The Cow']
        ], 8) })
    },
    {
        id: 'en-adhkar', cat: 'English', title: 'Everyday Islamic phrases', template: 'flash', subject: 'islamic',
        build: () => ({ lang: 'en', cards: [
            ['بِسْمِ اللَّهِ', 'Bismillah — In the name of Allah (before we start anything)'], ['الْحَمْدُ لِلَّهِ', 'Alhamdulillah — All praise is for Allah'],
            ['سُبْحَانَ اللَّهِ', 'SubhanAllah — Glory be to Allah'], ['اللَّهُ أَكْبَرُ', 'Allahu Akbar — Allah is the Greatest'],
            ['أَسْتَغْفِرُ اللَّهَ', 'Astaghfirullah — I ask Allah for forgiveness'], ['إِنْ شَاءَ اللَّهُ', 'In sha Allah — If Allah wills (for the future)'],
            ['مَا شَاءَ اللَّهُ', 'Masha Allah — What Allah has willed (when we like something)'], ['جَزَاكَ اللَّهُ خَيْرًا', 'Jazak Allahu khayran — May Allah reward you with good'],
            ['السَّلَامُ عَلَيْكُمْ', 'Assalamu \'alaykum — Peace be upon you'], ['لَا إِلَٰهَ إِلَّا اللَّهُ', 'La ilaha illallah — There is no god but Allah']
        ] })
    }
];

/** لعبة جاهزة كاملة (المحتوى بيتولّد كل مرة عشان الترتيب يتغيّر) */
export function packGame(id) {
    const p = PACKS.find((x) => x.id === id);
    return p ? { title: p.title, template: p.template, subject: p.subject, content: p.build(), pack: p.id } : null;
}
