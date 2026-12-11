/**
 * tajweed-en-data.js — v54: built-in English tajweed books (for English-speaking students)
 *  Book 1: "Tajweed for Kids — First Steps"  ·  Book 2: "Tajweed Rules — A Complete Guide" (riwayah of Hafs 'an 'Asim)
 *  Each chapter: { id, title, em, intro, blocks:[ {h, html} ], keys:[...], check:[ [question, answer] ] }
 *  Arabic examples are wrapped in <q-ar> … </q-ar> (rendered right-to-left in the Quran font).
 *  This is static content written for the app (no outside text is reproduced).
 */
const A = (s) => `<span class="tj-ar" lang="ar" dir="rtl">${s}</span>`;
const ex = (ar, en) => `<li>${A(ar)}<span class="tj-exn">${en}</span></li>`;
const exs = (...rows) => `<ul class="tj-ex">${rows.map((r) => ex(r[0], r[1])).join('')}</ul>`;
const letters = (s, note = '') => `<div class="tj-letters" lang="ar" dir="rtl">${s.split(' ').map((l) => `<span>${l}</span>`).join('')}</div>${note ? `<p class="tj-note">${note}</p>` : ''}`;
const tip = (s) => `<div class="tj-tip">💡 ${s}</div>`;

export const BOOKS = [
    {
        id: 'kids',
        title: 'Tajweed for Kids — First Steps',
        sub: 'Short, simple lessons with examples from the Quran',
        em: '🌱',
        cv: 'linear-gradient(135deg,#F59E0B,#EC4899)',
        chapters: [
            {
                id: 'what', em: '📖', title: 'What is Tajweed?',
                intro: 'Tajweed means "making something beautiful". When we read the Quran with tajweed, we say every letter correctly and beautifully — the way the Prophet ﷺ recited it, and the way Jibril taught him.',
                blocks: [
                    { h: 'Why do we learn tajweed?', html: '<p>Allah says in the Quran: "and recite the Quran with measured recitation" (73:4). When we learn tajweed we:</p><ul><li>say each letter from its correct place,</li><li>don\'t change the meaning by mistake,</li><li>make our recitation sound beautiful.</li></ul>' },
                    { h: 'Before we start reading', html: `<p>Before reading the Quran we say the <b>isti'adhah</b> (seeking Allah's protection from Shaytan):</p>${exs(['أَعُوذُ بِاللَّهِ مِنَ الشَّيْطَانِ الرَّجِيمِ', 'I seek refuge in Allah from Shaytan, the outcast.'])}<p>Then, at the start of a surah, we say the <b>basmalah</b>:</p>${exs(['بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ', 'In the name of Allah, the Most Gracious, the Most Merciful.'])}${tip('Surah At-Tawbah (9) is the only surah that does not start with the basmalah.')}` },
                ],
                keys: ['Tajweed = reading every letter correctly and beautifully', 'We say the isti\'adhah before reading', 'We say the basmalah at the start of every surah except At-Tawbah'],
                check: [['Which surah does not start with the basmalah?', 'Surah At-Tawbah (surah 9).'], ['What does "tajweed" mean?', 'Making something beautiful — reading every letter correctly.']],
            },
            {
                id: 'places', em: '👄', title: 'Where do the letters come from?',
                intro: 'Every Arabic letter comes out of a special place in our mouth or throat. This place is called its makhraj. Put your hand on your throat, then on your lips, and feel the difference!',
                blocks: [
                    { h: 'The 5 main places', html: `<ol class="tj-steps">
                        <li><b>The empty space</b> in the mouth and throat — for the long vowel letters ${A('ا و ي')} (like "aa", "oo", "ee").</li>
                        <li><b>The throat</b> — six letters: ${A('ء ه ع ح غ خ')}</li>
                        <li><b>The tongue</b> — most letters, like ${A('ق ك ج ش ي ل ن ر ت د ط')}</li>
                        <li><b>The lips</b> — ${A('ف ب م و')}</li>
                        <li><b>The nose</b> — the humming sound we call <b>ghunnah</b>, in ${A('ن')} and ${A('م')}</li></ol>` },
                    { h: 'Try it!', html: `<p>Say ${A('أَبْ')} then ${A('أَمْ')}: both lips close. Now say ${A('أَفْ')}: your top teeth touch your bottom lip.</p>${tip('To find a letter\'s place, put a hamza with fatha before it and make the letter sakin: أَبْ، أَتْ، أَقْ. Where the sound stops is its makhraj.')}` },
                ],
                keys: ['Each letter has its own place (makhraj)', 'There are 5 main areas: empty space, throat, tongue, lips, nose', 'Ghunnah comes from the nose'],
                check: [['Which letters come from the lips?', 'ف ب م و'], ['Where does ghunnah (humming) come from?', 'From the nose.']],
            },
            {
                id: 'heavy', em: '🏋️', title: 'Heavy and light letters',
                intro: 'Some letters are always heavy (full-mouth) — we say them with a big, round sound. Most other letters are light (thin).',
                blocks: [
                    { h: 'The 7 heavy letters', html: `${letters('خ ص ض غ ط ق ظ', 'Remember them in the phrase خُصَّ ضَغْطٍ قِظْ (khuṣṣa ḍaghṭin qiẓ).')}${exs(['قَالَ', 'qāla — heavy ق'], ['الصِّرَاطَ', 'aṣ-ṣirāṭa — heavy ص and ط'], ['خَلَقَ', 'khalaqa — heavy خ and ق'])}` },
                    { h: 'Light letters', html: `<p>Compare a heavy letter with its light "partner":</p>${exs(['سَ / صَ', 'sa (light) / ṣa (heavy)'], ['تَ / طَ', 'ta (light) / ṭa (heavy)'], ['كَ / قَ', 'ka (light) / qa (heavy)'])}${tip('If you say a heavy letter light, it can change the word! قَلْب (heart) is not the same as كَلْب (dog).')}` },
                ],
                keys: ['7 letters are always heavy: خص ضغط قظ', 'Most other letters are light', 'Mixing heavy and light can change the meaning'],
                check: [['What phrase helps us remember the heavy letters?', 'خُصَّ ضَغْطٍ قِظْ'], ['Is the letter ت heavy or light?', 'Light. Its heavy partner is ط.']],
            },
            {
                id: 'qalqalah', em: '🏀', title: 'Qalqalah — the bouncing letters',
                intro: 'Qalqalah means "shaking" or "bouncing". Five letters make a small bounce or echo when they have a sukoon.',
                blocks: [
                    { h: 'The 5 qalqalah letters', html: `${letters('ق ط ب ج د', 'Remember them in the phrase قُطْبُ جَدٍّ (quṭbu jadd).')}` },
                    { h: 'Small and big bounce', html: `<p><b>Small bounce</b> — the letter has a sukoon in the middle of a word:</p>${exs(['يَدْعُو', 'yad\'ū — bounce on د'], ['أَقْرَبُ', 'aqrabu — bounce on ق'], ['يَجْعَلُ', 'yaj\'alu — bounce on ج'])}<p><b>Big bounce</b> — we stop on the letter at the end of a verse:</p>${exs(['الْفَلَقْ', 'al-falaq — strong bounce on ق'], ['أَحَدْ', 'aḥad — strong bounce on د'], ['مُحِيطْ', 'muḥīṭ — strong bounce on ط'])}` },
                ],
                keys: ['Qalqalah letters: ق ط ب ج د (قطب جد)', 'They bounce when they have a sukoon', 'The bounce is stronger when we stop at the end of a verse'],
                check: [['Name the 5 qalqalah letters.', 'ق ط ب ج د'], ['In أَحَدْ at the end of Surah Al-Ikhlas, is the bounce small or big?', 'Big — we are stopping on the letter.']],
            },
            {
                id: 'noon', em: '🔤', title: 'Noon sakinah and tanween',
                intro: 'Noon sakinah is a noon with a sukoon (نْ). Tanween is the double vowel at the end of a word (ـًـٍـٌ) — it sounds like an "n". Both follow the same 4 rules, depending on the letter that comes next.',
                blocks: [
                    { h: '1. Izhar — say it clearly', html: `<p>When the next letter is a throat letter, say the noon clearly with no humming.</p>${letters('ء ه ع ح غ خ')}${exs(['مَنْ آمَنَ', 'man āmana'], ['أَنْعَمْتَ', 'an\'amta'])}` },
                    { h: '2. Idgham — merge it', html: `<p>When the next letter is one of ${A('ي ر م ل و ن')} (remember: يَرْمَلُون), the noon merges into the next letter.</p><p>With ${A('ي ن م و')} we hum (ghunnah):</p>${exs(['مَن يَقُولُ', 'may-yaqūlu'], ['مِن نِّعْمَةٍ', 'min-ni\'matin'])}<p>With ${A('ل ر')} there is no humming:</p>${exs(['مِن رَّبِّهِمْ', 'mir-rabbihim'])}` },
                    { h: '3. Iqlab — change it', html: `<p>When the next letter is ${A('ب')}, the noon changes into a hummed ${A('م')}. A small meem is written above it.</p>${exs(['مِنۢ بَعْدِ', 'mim ba\'di'], ['أَنۢبِئْهُم', 'ambi\'hum'])}` },
                    { h: '4. Ikhfa — hide it', html: `<p>With the remaining 15 letters, we hide the noon and hum for two counts.</p>${letters('ص ذ ث ك ج ش ق س د ط ز ف ت ض ظ')}${exs(['مِن شَرِّ', 'min sharri (hummed)'], ['أَنتُمْ', 'antum (hummed)'], ['عَنكُمْ', '\'ankum (hummed)'])}` },
                ],
                keys: ['Izhar: say it clearly (throat letters)', 'Idgham: merge it (يرملون)', 'Iqlab: change it to meem (ب)', 'Ikhfa: hide it with humming (15 letters)'],
                check: [['What happens to noon sakinah before ب?', 'Iqlab — it changes to a hummed meem.'], ['Which rule is in مِن شَرِّ?', 'Ikhfa — ش is an ikhfa letter.'], ['Which rule is in مَنْ آمَنَ?', 'Izhar — the hamza is a throat letter.']],
            },
            {
                id: 'meem', em: '💋', title: 'Meem sakinah',
                intro: 'Meem sakinah (مْ) has 3 rules, depending on the next letter.',
                blocks: [
                    { h: '1. Ikhfa shafawi — before ب', html: `<p>Hide the meem gently with humming.</p>${exs(['تَرْمِيهِم بِحِجَارَةٍ', 'tarmīhim biḥijāratin'])}` },
                    { h: '2. Idgham — before م', html: `<p>Merge the two meems with humming.</p>${exs(['لَهُم مَّا', 'lahum-mā'])}` },
                    { h: '3. Izhar shafawi — before all other letters', html: `<p>Say the meem clearly. Be extra careful before ${A('و')} and ${A('ف')}.</p>${exs(['هُمْ فِيهَا', 'hum fīhā'], ['عَلَيْهِمْ وَلَا', '\'alayhim wa lā'])}` },
                ],
                keys: ['Before ب: hide it (ikhfa shafawi)', 'Before م: merge it (idgham)', 'Before other letters: say it clearly'],
                check: [['Which rule is in لَهُم مَّا?', 'Idgham — meem sakinah followed by meem.']],
            },
            {
                id: 'ghunnah', em: '🎵', title: 'Ghunnah — the humming sound',
                intro: 'Ghunnah is a lovely humming sound from the nose. Whenever we see a noon or meem with a shaddah (نّ مّ), we hum for 2 counts.',
                blocks: [
                    { h: 'Examples', html: `${exs(['إِنَّ', 'inna — hum on نّ'], ['ثُمَّ', 'thumma — hum on مّ'], ['النَّاسِ', 'an-nāsi — hum on نّ'])}${tip('Count like this: tap your finger twice slowly while humming.')}` },
                ],
                keys: ['نّ and مّ always have ghunnah', 'Ghunnah lasts 2 counts'],
                check: [['How long is the ghunnah in إِنَّ?', '2 counts.']],
            },
            {
                id: 'madd', em: '〰️', title: 'Madd — making the sound longer',
                intro: 'Madd means stretching a vowel. The 3 madd letters are ا و ي when they are "long vowels".',
                blocks: [
                    { h: 'Natural madd — 2 counts', html: `<p>Alif after fatha, waw sakinah after damma, ya sakinah after kasra. Stretch for 2 counts.</p>${exs(['قَالَ', 'qā-la'], ['يَقُولُ', 'ya-qū-lu'], ['قِيلَ', 'qī-la'])}` },
                    { h: 'Longer madd', html: `<p>When a madd letter meets a hamza or a sukoon, we stretch it more. A wavy sign (ٓ) above the letter tells you to stretch longer.</p>${exs(['جَآءَ', 'jāāā-a — 4 or 5 counts'], ['الضَّآلِّينَ', 'aḍ-ḍāāāāl-līn — 6 counts'])}` },
                ],
                keys: ['Madd letters: ا و ي', 'Natural madd = 2 counts', 'The wavy sign ٓ means stretch longer'],
                check: [['How long is the madd in قَالَ?', '2 counts (natural madd).'], ['What does the wavy sign ٓ tell us?', 'To stretch longer than 2 counts.']],
            },
            {
                id: 'lam', em: '☀️', title: 'The "Al" — sun and moon letters',
                intro: 'When a word starts with "al" (ال), sometimes we say the lam and sometimes we don\'t!',
                blocks: [
                    { h: 'Moon letters — say the lam', html: `${letters('ا ب غ ح ج ك و خ ف ع ق ي م ه', 'Remember them in: ابْغِ حَجَّكَ وَخَفْ عَقِيمَهُ')}${exs(['الْقَمَرُ', 'al-qamaru'], ['الْحَمْدُ', 'al-ḥamdu'])}` },
                    { h: 'Sun letters — the lam disappears', html: `<p>The lam is silent and the next letter gets a shaddah.</p>${letters('ت ث د ذ ر ز س ش ص ض ط ظ ل ن')}${exs(['الشَّمْسُ', 'ash-shamsu'], ['النَّاسِ', 'an-nāsi'])}` },
                    { h: 'The lam in "Allah"', html: `<p>Heavy after fatha or damma; light after kasra.</p>${exs(['قَالَ اللَّهُ', 'qāla-llāhu — heavy'], ['عَبْدُ اللَّهِ', '\'abdu-llāhi — heavy'], ['بِسْمِ اللَّهِ', 'bismi-llāhi — light'])}` },
                ],
                keys: ['Moon letters: we say the lam', 'Sun letters: the lam is silent and the next letter is doubled', 'Lam of "Allah" is heavy unless a kasra comes before it'],
                check: [['Is ش a sun or moon letter?', 'A sun letter — الشَّمْسُ.'], ['Is the lam of Allah heavy or light in بِسْمِ اللَّهِ?', 'Light, because of the kasra before it.']],
            },
            {
                id: 'stop', em: '🛑', title: 'Stopping signs',
                intro: 'Small signs above the words tell us where we can stop and where we should keep going.',
                blocks: [
                    { h: 'Common signs', html: `<ul class="tj-signs"><li>${A('مـ')} <span>You must stop here.</span></li><li>${A('لا')} <span>Don't stop here.</span></li><li>${A('ج')} <span>You may stop or continue.</span></li><li>${A('صلى')} <span>Continuing is better.</span></li><li>${A('قلى')} <span>Stopping is better.</span></li><li>${A('∴ ∴')} <span>Stop at one of the two places, not both.</span></li></ul>` },
                    { h: 'How do we stop on a word?', html: `<p>We make the last letter sakin. If the word ends with tanween fath (ـً), we read it as a long "aa".</p>${exs(['عَلِيمًا ← عَلِيمَا', '\'alīman → \'alīmā'], ['الرَّحِيمِ ← الرَّحِيمْ', 'ar-raḥīmi → ar-raḥīm'])}` },
                ],
                keys: ['مـ = must stop, لا = don\'t stop', 'When stopping, the last letter becomes sakin', 'Tanween fath turns into a long "aa" when stopping'],
                check: [['What does the sign لا mean?', 'Don\'t stop here.']],
            },
        ],
    },
    {
        id: 'guide',
        title: 'Tajweed Rules — A Complete Guide',
        sub: 'The rules of recitation in the riwayah of Hafs \'an \'Asim, with examples',
        em: '📘',
        cv: 'linear-gradient(135deg,#0F5E7A,#2E8DB0)',
        chapters: [
            {
                id: 'intro', em: '📖', title: 'Introduction to Tajweed',
                intro: 'Tajweed is the science of giving every letter its right: pronouncing it from its correct point of articulation (makhraj) with all of its characteristics (sifat), and applying the rules that arise when letters meet.',
                blocks: [
                    { h: 'Its ruling', html: '<p>Scholars agree that learning the detailed theory of tajweed is a communal obligation (fard kifayah), while reciting the Quran correctly — without changing letters or vowels — is required of every Muslim who recites it.</p>' },
                    { h: 'Two kinds of mistakes (lahn)', html: '<ul><li><b>Clear mistake (lahn jali):</b> changing a letter, a vowel or a sukoon, e.g. reading أَنْعَمْتَ as أَنْعَمْتُ. This can change the meaning and must be avoided.</li><li><b>Hidden mistake (lahn khafi):</b> missing a rule of tajweed, such as dropping a ghunnah or shortening a madd. It does not change the meaning but spoils the recitation.</li></ul>' },
                    { h: 'Isti\'adhah and basmalah', html: `<p>Seeking refuge is said before beginning recitation: ${A('أَعُوذُ بِاللَّهِ مِنَ الشَّيْطَانِ الرَّجِيمِ')}. The basmalah is recited at the start of every surah except At-Tawbah. When starting in the middle of a surah, the reciter may choose to say it or not.</p><p>Between two surahs, a reciter may (1) stop after both the end of the surah and the basmalah, (2) stop after the surah then join the basmalah with the next surah, or (3) join all three. Joining the end of a surah to the basmalah and then stopping is not allowed.</p>` },
                ],
                keys: ['Tajweed = correct makhraj + correct sifat + applying the rules', 'Lahn jali changes letters or vowels; lahn khafi misses tajweed rules', 'Three allowed ways to move between two surahs'],
                check: [['Give an example of lahn jali.', 'Reading أَنْعَمْتَ as أَنْعَمْتُ (changing a vowel).'], ['Which way of joining two surahs is not allowed?', 'Joining the end of the surah to the basmalah and then stopping.']],
            },
            {
                id: 'makharij', em: '👄', title: 'Points of articulation (Makharij)',
                intro: 'There are five main areas of articulation, containing seventeen specific points.',
                blocks: [
                    { h: '1. The empty space (al-jawf)', html: `<p>The three madd letters: alif after fatha, waw sakinah after damma, ya sakinah after kasra — as in ${A('نُوحِيهَا')}.</p>` },
                    { h: '2. The throat (al-halq)', html: `<ul><li>Deepest part: ${A('ء ه')}</li><li>Middle: ${A('ع ح')}</li><li>Nearest to the mouth: ${A('غ خ')}</li></ul>` },
                    { h: '3. The tongue (al-lisan)', html: `<p>Ten points for eighteen letters:</p><ul><li>Back of the tongue: ${A('ق')}, then a little forward ${A('ك')}</li><li>Middle of the tongue: ${A('ج ش ي')}</li><li>Side of the tongue with the upper molars: ${A('ض')}</li><li>Edge of the tongue with the gums of the front teeth: ${A('ل')}</li><li>Tip of the tongue: ${A('ن')}, then ${A('ر')}</li><li>Tip of the tongue with the roots of the upper front teeth: ${A('ط د ت')}</li><li>Tip of the tongue with the lower front teeth: ${A('ص ز س')}</li><li>Tip of the tongue with the edges of the upper front teeth: ${A('ظ ذ ث')}</li></ul>` },
                    { h: '4. The lips (ash-shafatan)', html: `<ul><li>Inside of the lower lip with the tips of the upper front teeth: ${A('ف')}</li><li>Both lips: ${A('ب م')} (closed) and ${A('و')} (rounded, not closed)</li></ul>` },
                    { h: '5. The nasal passage (al-khayshum)', html: `<p>The place of ghunnah, which accompanies ${A('ن')} and ${A('م')}.</p>${tip('Test any letter by placing a voweled hamza before it and giving it a sukoon: أَقْ، أَكْ، أَضْ. The point where the sound stops is its makhraj.')}` },
                ],
                keys: ['5 areas, 17 points', 'Throat letters: ء ه / ع ح / غ خ', 'Lips: ف, then ب م و', 'Ghunnah comes from the nasal passage'],
                check: [['Which letter comes from the side of the tongue with the upper molars?', 'ض'], ['Which throat letters are nearest to the mouth?', 'غ and خ']],
            },
            {
                id: 'sifat', em: '🧩', title: 'Characteristics of the letters (Sifat)',
                intro: 'Two letters may share a makhraj but sound different because of their characteristics. Some characteristics come in opposite pairs; others have no opposite.',
                blocks: [
                    { h: 'Characteristics with opposites', html: `<ul>
                        <li><b>Hams</b> (whisper — the breath flows): ${A('فحثه شخص سكت')} — opposite: <b>jahr</b> (the breath is held).</li>
                        <li><b>Shiddah</b> (strength — the sound is held): ${A('أجد قط بكت')} · <b>Tawassut</b> (in between): ${A('لن عمر')} · the rest have <b>rakhawah</b> (the sound flows).</li>
                        <li><b>Isti'la</b> (the back of the tongue rises — heavy letters): ${A('خص ضغط قظ')} — opposite: <b>istifal</b>.</li>
                        <li><b>Itbaq</b> (the tongue closes against the palate): ${A('ص ض ط ظ')} — opposite: <b>infitah</b>.</li>
                        <li><b>Idhlaq</b> (said easily from the lips or tongue tip): ${A('فر من لب')} — opposite: <b>ismat</b>.</li></ul>` },
                    { h: 'Characteristics without opposites', html: `<ul><li><b>Safir</b> (whistling): ${A('ص ز س')}</li><li><b>Qalqalah</b> (echo): ${A('قطب جد')}</li><li><b>Leen</b> (softness): و and ي sakinah after fatha, as in ${A('خَوْف')} and ${A('بَيْت')}</li><li><b>Inhiraf</b> (deviation): ${A('ل ر')}</li><li><b>Takrir</b> (repetition — to be avoided in excess): ${A('ر')}</li><li><b>Tafashshi</b> (spreading): ${A('ش')}</li><li><b>Istitalah</b> (extension): ${A('ض')}</li></ul>` },
                ],
                keys: ['Hams/jahr, shiddah/tawassut/rakhawah, isti\'la/istifal, itbaq/infitah, idhlaq/ismat', 'Heavy letters have isti\'la', 'Qalqalah, safir and leen have no opposites'],
                check: [['Which letters have itbaq?', 'ص ض ط ظ'], ['Which letter has the characteristic of tafashshi?', 'ش']],
            },
            {
                id: 'noon', em: '🔤', title: 'Noon sakinah and tanween',
                intro: 'Noon sakinah is a noon without a vowel, in the middle or end of a word. Tanween is an extra noon pronounced at the end of a noun but not written. Both have four rules depending on the following letter.',
                blocks: [
                    { h: '1. Izhar halqi (clear pronunciation)', html: `<p>Before the six throat letters ${A('ء ه ع ح غ خ')} the noon is pronounced clearly without extended ghunnah.</p>${exs(['مَنْ آمَنَ', 'man āmana'], ['مِنْهُمْ', 'minhum'], ['عَذَابٌ أَلِيمٌ', '\'adhābun alīm'], ['مِنْ خَوْفٍ', 'min khawf'])}` },
                    { h: '2. Idgham (merging)', html: `<p>Before the letters of ${A('يَرْمَلُونَ')}, in two words.</p><p><b>With ghunnah</b> — ${A('ي ن م و')}:</p>${exs(['مَن يَعْمَلْ', 'may-ya\'mal'], ['مِن نِّعْمَةٍ', 'min-ni\'mah'], ['مِن مَّالٍ', 'mim-māl'], ['مِن وَالٍ', 'miw-wāl'])}<p><b>Without ghunnah</b> — ${A('ل ر')}:</p>${exs(['مِن لَّدُنْهُ', 'mil-ladunh'], ['مِن رَّبِّهِمْ', 'mir-rabbihim'])}${tip('Idgham only happens across two words. Within one word the noon is read clearly: الدُّنْيَا، صِنْوَانٌ، قِنْوَانٌ، بُنْيَانٌ.')}` },
                    { h: '3. Iqlab (conversion)', html: `<p>Before ${A('ب')} the noon is changed to a meem, hidden with ghunnah for two counts. A small meem is printed in the mushaf.</p>${exs(['مِنۢ بَعْدِ', 'mim ba\'di'], ['سَمِيعٌۢ بَصِيرٌ', 'samī\'um baṣīr'], ['أَنۢبِئْهُم', 'ambi\'hum'])}` },
                    { h: '4. Ikhfa haqiqi (concealment)', html: `<p>Before the remaining fifteen letters the noon is concealed between izhar and idgham, with ghunnah for two counts. The tongue moves towards the next letter's makhraj.</p>${letters('ص ذ ث ك ج ش ق س د ط ز ف ت ض ظ')}${exs(['أَنتُمْ', 'antum'], ['مِن قَبْلِ', 'min qabli'], ['مَنضُودٍ', 'manḍūd'], ['رِيحًا صَرْصَرًا', 'rīḥan ṣarṣarā'])}` },
                ],
                keys: ['Izhar: 6 throat letters', 'Idgham with ghunnah: ي ن م و · without: ل ر', 'Iqlab: ب', 'Ikhfa: the other 15 letters'],
                check: [['Why is there no idgham in الدُّنْيَا?', 'The noon and the ya are in one word; idgham only happens across two words.'], ['Which rule is in سَمِيعٌۢ بَصِيرٌ?', 'Iqlab.'], ['Which rule is in مِن لَّدُنْهُ?', 'Idgham without ghunnah.']],
            },
            {
                id: 'meem', em: '💋', title: 'Meem sakinah',
                intro: 'Meem sakinah has three rules.',
                blocks: [
                    { h: '1. Ikhfa shafawi', html: `<p>Before ${A('ب')}: the meem is concealed with ghunnah, the lips closed gently.</p>${exs(['تَرْمِيهِم بِحِجَارَةٍ', 'tarmīhim biḥijārah'], ['وَهُم بِالْآخِرَةِ', 'wa hum bil-ākhirah'])}` },
                    { h: '2. Idgham mithlayn saghir', html: `<p>Before ${A('م')}: the two meems merge with ghunnah.</p>${exs(['لَهُم مَّا يَشَاءُونَ', 'lahum-mā yashā\'ūn'], ['كَم مِّن فِئَةٍ', 'kam-min fi\'ah'])}` },
                    { h: '3. Izhar shafawi', html: `<p>Before all other letters: the meem is pronounced clearly. Take extra care before ${A('و')} and ${A('ف')}, which share or neighbour its makhraj.</p>${exs(['أَمْ لَمْ', 'am lam'], ['هُمْ فِيهَا خَالِدُونَ', 'hum fīhā khālidūn'], ['عَلَيْهِمْ وَلَا الضَّالِّينَ', '\'alayhim wa laḍ-ḍāllīn'])}` },
                ],
                keys: ['Ikhfa shafawi before ب', 'Idgham before م', 'Izhar shafawi before all other letters, especially و and ف'],
                check: [['Which rule is in كَم مِّن فِئَةٍ?', 'Idgham mithlayn saghir (meem into meem).']],
            },
            {
                id: 'ghunnah', em: '🎵', title: 'Ghunnah and the mushaddad letters',
                intro: 'Ghunnah is a nasal sound that is part of every noon and meem. It is fullest when the noon or meem carries a shaddah.',
                blocks: [
                    { h: 'Noon and meem mushaddad', html: `<p>Always read with a complete ghunnah of two counts.</p>${exs(['إِنَّ', 'inna'], ['ثُمَّ', 'thumma'], ['جَنَّةٍ', 'jannah'], ['عَمَّ يَتَسَاءَلُونَ', '\'amma yatasā\'alūn'])}` },
                    { h: 'Levels of ghunnah', html: '<p>From the most complete to the least: (1) mushaddad noon/meem and full idgham, (2) ikhfa and iqlab, (3) noon/meem sakinah read clearly, (4) noon/meem with a vowel.</p>' },
                ],
                keys: ['نّ and مّ: complete ghunnah for 2 counts', 'Ghunnah is fullest with shaddah, idgham, ikhfa and iqlab'],
                check: [['How long is the ghunnah on a mushaddad noon?', 'Two counts.']],
            },
            {
                id: 'idgham', em: '🔗', title: 'Types of idgham between letters',
                intro: 'When a sakin letter meets a voweled letter, they may merge. The type depends on how the two letters are related.',
                blocks: [
                    { h: 'Mithlayn — the same letter', html: `${exs(['اضْرِب بِّعَصَاكَ', 'iḍrib-bi\'aṣāk'], ['قَد دَّخَلُوا', 'qad-dakhalū'])}` },
                    { h: 'Mutajanisayn — same makhraj, different sifat', html: `${exs(['قَد تَّبَيَّنَ', 'qat-tabayyana (د into ت)'], ['وَدَّت طَّائِفَةٌ', 'waddaṭ-ṭā\'ifah (ت into ط)'], ['إِذ ظَّلَمُوا', 'iẓ-ẓalamū (ذ into ظ)'], ['ارْكَب مَّعَنَا', 'irkam-ma\'anā (ب into م)'])}` },
                    { h: 'Mutaqaribayn — close makhraj', html: `${exs(['قُل رَّبِّ', 'qur-rabbi (ل into ر)'], ['أَلَمْ نَخْلُقكُّم', 'alam nakhlukkum (ق into ك)'])}${tip('In بَسَطتَ and أَحَطتُ the ط merges into ت but keeps its heaviness (incomplete idgham).')}` },
                ],
                keys: ['Mithlayn: identical letters', 'Mutajanisayn: same makhraj', 'Mutaqaribayn: neighbouring makhraj'],
                check: [['What type of idgham is in قَد تَّبَيَّنَ?', 'Mutajanisayn (د and ت share a makhraj).']],
            },
            {
                id: 'lam', em: '☀️', title: 'Rules of lam',
                intro: 'Lam has rules in the definite article (al-), in the name of Allah, and in verbs and particles.',
                blocks: [
                    { h: 'Lam of the definite article', html: `<p><b>Izhar qamari</b> (pronounced) before the 14 letters of ${A('ابْغِ حَجَّكَ وَخَفْ عَقِيمَهُ')}:</p>${exs(['الْقَمَرِ', 'al-qamari'], ['الْكِتَابُ', 'al-kitābu'])}<p><b>Idgham shamsi</b> (silent) before the other 14 letters: ${A('ت ث د ذ ر ز س ش ص ض ط ظ ل ن')}</p>${exs(['الشَّمْسِ', 'ash-shamsi'], ['الرَّحْمَٰنِ', 'ar-raḥmāni'])}` },
                    { h: 'Lam of the name of Allah', html: `<p><b>Heavy (tafkhim)</b> after fatha or damma, and when starting with it:</p>${exs(['قَالَ اللَّهُ', 'qāla-llāh'], ['رُسُلُ اللَّهِ', 'rusulu-llāh'], ['اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ', 'allāhu lā ilāha illā huw'])}<p><b>Light (tarqiq)</b> after kasra:</p>${exs(['بِسْمِ اللَّهِ', 'bismi-llāh'], ['قُلِ اللَّهُمَّ', 'quli-llāhumma'])}` },
                    { h: 'Lam of verbs and particles', html: `<p>Lam sakinah in a verb or in ${A('هَلْ')} and ${A('بَلْ')} is pronounced clearly, except before ${A('ل')} and ${A('ر')}, where it merges.</p>${exs(['قُلْنَا', 'qulnā (clear)'], ['بَلْ رَفَعَهُ', 'bar-rafa\'ahu (merged)'], ['هَلْ لَّكَ', 'hal-laka (merged)'])}` },
                ],
                keys: ['Qamari letters: ابغ حجك وخف عقيمه', 'Shamsi letters: the lam is silent', 'Lam of Allah: heavy after fatha/damma, light after kasra'],
                check: [['Is the lam of Allah heavy or light in قُلِ اللَّهُمَّ?', 'Light — it comes after a kasra.'], ['What happens in بَلْ رَفَعَهُ?', 'The lam merges into the ra (idgham).']],
            },
            {
                id: 'ra', em: '🔁', title: 'Heavy and light ra',
                intro: 'Ra is sometimes heavy (tafkhim) and sometimes light (tarqiq).',
                blocks: [
                    { h: 'Ra is heavy when', html: `<ul><li>it has a fatha or damma: ${A('رَبَّنَا')} ${A('رُزِقُوا')}</li><li>it is sakin after a fatha or damma: ${A('الْأَرْضِ')} ${A('الْقُرْآنُ')}</li><li>it is sakin after a temporary kasra: ${A('ارْجِعِي')} ${A('أَمِ ارْتَابُوا')}</li><li>it is sakin after an original kasra and followed by a heavy letter in the same word: ${A('قِرْطَاسٍ')} ${A('مِرْصَادًا')}</li></ul>` },
                    { h: 'Ra is light when', html: `<ul><li>it has a kasra: ${A('رِجَالٌ')} ${A('الْغَارِمِينَ')}</li><li>it is sakin after an original kasra in the same word, with no heavy letter after it: ${A('فِرْعَوْنَ')} ${A('مِرْيَةٍ')}</li><li>when stopping on it after a kasra or a ya sakinah: ${A('قُدِرَ ← قُدِرْ')} ${A('خَبِيرٌ ← خَبِيرْ')}</li></ul>` },
                    { h: 'Either is allowed', html: `<p>In a few words both are allowed, e.g. ${A('فِرْقٍ')} (26:63), where the heavy letter after it has a kasra.</p>` },
                ],
                keys: ['Fatha or damma on ra: heavy', 'Kasra on ra: light', 'Sakin ra follows the vowel before it, with some exceptions'],
                check: [['Is the ra in فِرْعَوْنَ heavy or light?', 'Light — sakin after an original kasra with no heavy letter after it.'], ['Is the ra in قِرْطَاسٍ heavy or light?', 'Heavy — a heavy letter (ط) follows it.']],
            },
            {
                id: 'qalqalah', em: '🏀', title: 'Qalqalah',
                intro: 'Qalqalah is a slight echo produced when one of the five letters ق ط ب ج د (remembered as قُطْبُ جَدٍّ) is sakin.',
                blocks: [
                    { h: 'Levels', html: `<ul><li><b>Minor (sughra):</b> the letter is sakin in the middle of a word or of a phrase: ${A('يَقْطَعُونَ')} ${A('أَبْوَابٌ')} ${A('يَجْعَلُ')}</li><li><b>Major (kubra):</b> when stopping on the letter at the end of a word: ${A('الْفَلَقْ')} ${A('بَهِيجْ')} ${A('الْحَقّْ')} — strongest when the stopped letter also has a shaddah.</li></ul>${tip('The echo should lean towards the vowel before the letter, without adding a real vowel.')}` },
                ],
                keys: ['Letters: ق ط ب ج د', 'Minor: sakin within the word', 'Major: when stopping'],
                check: [['Which qalqalah level is in الْحَقّْ when stopping?', 'Major — the strongest, because the letter is also mushaddad.']],
            },
            {
                id: 'madd', em: '〰️', title: 'The types of madd',
                intro: 'Madd is lengthening the sound of a madd letter. One count (harakah) is roughly the time it takes to fold or unfold a finger. The lengths below are for the riwayah of Hafs by way of ash-Shatibiyyah.',
                blocks: [
                    { h: 'Natural madd (tabi\'i) — 2 counts', html: `<p>A madd letter with no hamza or sukoon after it.</p>${exs(['قَالَ', 'qāla'], ['يَقُولُ', 'yaqūlu'], ['قِيلَ', 'qīla'])}` },
                    { h: 'Madd caused by a hamza', html: `<ul><li><b>Muttasil (connected, obligatory):</b> hamza in the same word — 4 or 5 counts: ${A('جَآءَ')} ${A('السَّمَآءِ')} ${A('سُوٓءَ')}</li><li><b>Munfasil (separated, permissible):</b> madd letter at the end of a word, hamza at the start of the next — 4 or 5 counts: ${A('يَٰٓأَيُّهَا')} ${A('قُوٓا۟ أَنفُسَكُمْ')} ${A('فِىٓ أَنفُسِكُمْ')}</li><li><b>Badal:</b> hamza before the madd letter — 2 counts: ${A('آمَنُوا')} ${A('إِيمَانًا')} ${A('أُوتُوا')}</li></ul>${tip('Keep the same length for every muttasil and munfasil in one recitation session.')}` },
                    { h: 'Madd caused by a sukoon', html: `<ul><li><b>Lazim (necessary) — always 6 counts:</b><ul><li>in a word, with shaddah: ${A('الضَّآلِّينَ')} ${A('الطَّآمَّةُ')} ${A('الْحَآقَّةُ')}</li><li>in a word, without shaddah: ${A('ءَآلْـَٰٔنَ')} (Yunus 51 and 91)</li><li>in the opening letters of surahs: letters of ${A('نقص عسلكم')} are stretched 6 counts (ع: 4 or 6), letters of ${A('حي طهر')} 2 counts, and alif is not stretched — e.g. ${A('الٓمٓ')} ${A('كٓهيعٓصٓ')}</li></ul></li><li><b>'Arid lil-sukun (temporary sukoon when stopping) — 2, 4 or 6:</b> ${A('الْعَالَمِينْ')} ${A('نَسْتَعِينْ')}</li><li><b>Leen — 2, 4 or 6 when stopping:</b> و or ي sakinah after fatha: ${A('خَوْفْ')} ${A('الْبَيْتْ')}</li></ul>` },
                    { h: 'Other madds', html: `<ul><li><b>Silah sughra — 2 counts:</b> the pronoun هـ between two voweled letters is lengthened: ${A('إِنَّهُۥ كَانَ')}</li><li><b>Silah kubra — 4 or 5:</b> the same, but followed by a hamza: ${A('مَالَهُۥٓ أَخْلَدَهُ')}</li><li><b>'Iwad — 2 counts:</b> stopping on tanween fath: ${A('عَلِيمًا ← عَلِيمَا')}</li></ul>${tip('In Hafs there is no silah in يَرْضَهُ لَكُمْ (39:7), and there is silah in فِيهِۦ مُهَانًا (25:69).')}` },
                ],
                keys: ['Natural madd: 2', 'Muttasil and munfasil: 4 or 5', 'Lazim: 6 · \'arid and leen: 2, 4 or 6 · badal and \'iwad: 2'],
                check: [['How long is the madd in الضَّآلِّينَ?', '6 counts — madd lazim kalimi muthaqqal.'], ['What type of madd is in يَٰٓأَيُّهَا?', 'Madd munfasil — 4 or 5 counts.'], ['What type of madd is in آمَنُوا?', 'Madd badal — 2 counts.']],
            },
            {
                id: 'waqf', em: '🛑', title: 'Stopping and starting (Waqf and Ibtida)',
                intro: 'A reciter should stop where the meaning is complete and start where the meaning makes sense.',
                blocks: [
                    { h: 'Stopping signs in the mushaf', html: `<ul class="tj-signs"><li>${A('مـ')} <span>Necessary stop — continuing may change the meaning.</span></li><li>${A('لا')} <span>Do not stop here (if you do, go back and continue).</span></li><li>${A('ج')} <span>Stopping and continuing are equal.</span></li><li>${A('صلى')} <span>Continuing is preferred.</span></li><li>${A('قلى')} <span>Stopping is preferred.</span></li><li>${A('∴ ∴')} <span>Stop at one of the two places only.</span></li></ul>` },
                    { h: 'Saktah in Hafs', html: `<p>A short pause without taking a breath, in four places:</p>${exs(['عِوَجًا ۜ قَيِّمًا', 'Al-Kahf 1–2'], ['مِن مَّرْقَدِنَا ۜ هَٰذَا', 'Ya-Sin 52'], ['وَقِيلَ مَنْ ۜ رَاقٍ', 'Al-Qiyamah 27'], ['كَلَّا بَلْ ۜ رَانَ', 'Al-Mutaffifin 14'])}` },
                    { h: 'Hamzat al-wasl', html: `<p>A hamza that is pronounced when starting and dropped when joining. When starting with it:</p><ul><li>with ال: start with fatha — ${A('الْحَمْدُ')}</li><li>in verbs: start with damma if the third letter has an original damma — ${A('اُدْخُلُوا')}, otherwise with kasra — ${A('اِذْهَبْ')} ${A('اِرْجِعِي')}</li><li>in nouns without ال: start with kasra — ${A('اِبْنَ')} ${A('اِمْرَأَةٌ')}</li></ul>` },
                ],
                keys: ['Follow the stopping signs', 'Hafs has four places of saktah', 'Hamzat al-wasl is pronounced only when starting'],
                check: [['Name the four places of saktah in Hafs.', 'Al-Kahf 1–2, Ya-Sin 52, Al-Qiyamah 27 and Al-Mutaffifin 14.'], ['How do you start with اُدْخُلُوا?', 'With a damma, because the third letter (خ) has a damma.']],
            },
        ],
    },
];

export const bookById = (id) => BOOKS.find((b) => b.id === id) || null;
