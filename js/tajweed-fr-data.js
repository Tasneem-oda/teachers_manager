/**
 * tajweed-fr-data.js — v104: livres de tajwid en français (pour les élèves francophones)
 *  Même structure et mêmes identifiants de leçons que tajweed-en-data.js (le bouton de langue garde la même leçon).
 *  Livre 1 : « Le tajwid pour les enfants — Premiers pas » · Livre 2 : « Les règles du tajwid — Guide complet » (lecture de Hafs d'après 'Asim)
 *  Texte écrit pour l'application (aucun texte extérieur n'est reproduit).
 */
import { A, exs, letters, tip, signs } from './tajweed-html.js?v=120';

export const BOOKS = [
    {
        id: 'kids',
        title: "Le tajwid pour les enfants — Premiers pas",
        sub: "Des leçons courtes et simples, avec des exemples du Coran",
        em: '🌱',
        cv: 'linear-gradient(135deg,#F59E0B,#EC4899)',
        chapters: [
            {
                id: 'what', em: '📖', title: "Qu'est-ce que le tajwid ?",
                intro: "Tajwid veut dire « rendre une chose belle ». Quand nous lisons le Coran avec le tajwid, nous prononçons chaque lettre correctement et joliment — comme le Prophète ﷺ le récitait, et comme Jibril le lui a enseigné.",
                blocks: [
                    { h: "Pourquoi apprendre le tajwid ?", html: "<p>Allah dit dans le Coran : « et récite le Coran lentement et clairement » (73:4). Quand nous apprenons le tajwid :</p><ul><li>nous prononçons chaque lettre depuis sa bonne place,</li><li>nous ne changeons pas le sens par erreur,</li><li>notre récitation devient belle.</li></ul>" },
                    { h: "Avant de commencer à lire", html: `<p>Avant de lire le Coran, nous disons l'<b>isti'adha</b> (demander la protection d'Allah contre Satan) :</p>${exs(['أَعُوذُ بِاللَّهِ مِنَ الشَّيْطَانِ الرَّجِيمِ', "Je cherche refuge auprès d'Allah contre Satan le maudit."])}<p>Puis, au début d'une sourate, nous disons la <b>basmala</b> :</p>${exs(['بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ', "Au nom d'Allah, le Tout Miséricordieux, le Très Miséricordieux."])}${tip("La sourate At-Tawba (9) est la seule sourate qui ne commence pas par la basmala.")}` },
                ],
                keys: ["Tajwid = lire chaque lettre correctement et joliment", "On dit l'isti'adha avant de lire", "On dit la basmala au début de chaque sourate sauf At-Tawba"],
                check: [["Quelle sourate ne commence pas par la basmala ?", "La sourate At-Tawba (sourate 9)."], ["Que veut dire « tajwid » ?", "Rendre une chose belle — lire chaque lettre correctement."]],
            },
            {
                id: 'places', em: '👄', title: "D'où sortent les lettres ?",
                intro: "Chaque lettre arabe sort d'un endroit précis de la bouche ou de la gorge. Cet endroit s'appelle son makhraj. Pose ta main sur ta gorge, puis sur tes lèvres, et sens la différence !",
                blocks: [
                    { h: "Les 5 grandes zones", html: `<ol class="tj-steps">
                        <li><b>Le vide</b> de la bouche et de la gorge — pour les voyelles longues ${A('ا و ي')} (comme « aa », « ou », « ii »).</li>
                        <li><b>La gorge</b> — six lettres : ${A('ء ه ع ح غ خ')}</li>
                        <li><b>La langue</b> — la plupart des lettres, comme ${A('ق ك ج ش ي ل ن ر ت د ط')}</li>
                        <li><b>Les lèvres</b> — ${A('ف ب م و')}</li>
                        <li><b>Le nez</b> — le son nasal appelé <b>ghunna</b>, dans ${A('ن')} et ${A('م')}</li></ol>` },
                    { h: "Essaie !", html: `<p>Dis ${A('أَبْ')} puis ${A('أَمْ')} : les deux lèvres se ferment. Maintenant dis ${A('أَفْ')} : les dents du haut touchent la lèvre du bas.</p>${tip("Pour trouver la place d'une lettre, mets une hamza avec fatha devant elle et rends-la sakin : أَبْ، أَتْ، أَقْ. L'endroit où le son s'arrête est son makhraj.")}` },
                ],
                keys: ["Chaque lettre a sa place (makhraj)", "Il y a 5 grandes zones : le vide, la gorge, la langue, les lèvres, le nez", "La ghunna sort du nez"],
                check: [["Quelles lettres sortent des lèvres ?", 'ف ب م و'], ["D'où sort la ghunna (le son nasal) ?", "Du nez."]],
            },
            {
                id: 'heavy', em: '🏋️', title: "Les lettres lourdes et légères",
                intro: "Certaines lettres sont toujours lourdes (bouche pleine) — on les prononce avec un son grand et rond. La plupart des autres lettres sont légères (fines).",
                blocks: [
                    { h: "Les 7 lettres lourdes", html: `${letters('خ ص ض غ ط ق ظ', "On les retient avec la phrase خُصَّ ضَغْطٍ قِظْ (khuṣṣa ḍaghṭin qiẓ).")}${exs(['قَالَ', 'qāla — ق lourd'], ['الصِّرَاطَ', 'aṣ-ṣirāṭa — ص et ط lourds'], ['خَلَقَ', 'khalaqa — خ et ق lourds'])}` },
                    { h: "Les lettres légères", html: `<p>Compare une lettre lourde avec sa « partenaire » légère :</p>${exs(['سَ / صَ', 'sa (léger) / ṣa (lourd)'], ['تَ / طَ', 'ta (léger) / ṭa (lourd)'], ['كَ / قَ', 'ka (léger) / qa (lourd)'])}${tip("Si tu prononces une lettre lourde de façon légère, le mot peut changer ! قَلْب (cœur) n'est pas la même chose que كَلْب (chien).")}` },
                ],
                keys: ["7 lettres sont toujours lourdes : خص ضغط قظ", "La plupart des autres lettres sont légères", "Confondre lourd et léger peut changer le sens"],
                check: [["Quelle phrase aide à retenir les lettres lourdes ?", 'خُصَّ ضَغْطٍ قِظْ'], ["La lettre ت est-elle lourde ou légère ?", "Légère. Sa partenaire lourde est ط."]],
            },
            {
                id: 'qalqalah', em: '🏀', title: "La qalqala — les lettres qui rebondissent",
                intro: "Qalqala veut dire « secousse » ou « rebond ». Cinq lettres font un petit rebond, comme un écho, quand elles portent un soukoun.",
                blocks: [
                    { h: "Les 5 lettres de la qalqala", html: `${letters('ق ط ب ج د', "On les retient avec la phrase قُطْبُ جَدٍّ (quṭbu jadd).")}` },
                    { h: "Petit et grand rebond", html: `<p><b>Petit rebond</b> — la lettre porte un soukoun au milieu du mot :</p>${exs(['يَدْعُو', "yad'ū — rebond sur د"], ['أَقْرَبُ', 'aqrabu — rebond sur ق'], ['يَجْعَلُ', "yaj'alu — rebond sur ج"])}<p><b>Grand rebond</b> — on s'arrête sur la lettre à la fin d'un verset :</p>${exs(['الْفَلَقْ', 'al-falaq — fort rebond sur ق'], ['أَحَدْ', 'aḥad — fort rebond sur د'], ['مُحِيطْ', 'muḥīṭ — fort rebond sur ط'])}` },
                ],
                keys: ["Lettres de la qalqala : ق ط ب ج د (قطب جد)", "Elles rebondissent quand elles portent un soukoun", "Le rebond est plus fort quand on s'arrête à la fin d'un verset"],
                check: [["Cite les 5 lettres de la qalqala.", 'ق ط ب ج د'], ["Dans أَحَدْ à la fin de la sourate Al-Ikhlas, le rebond est-il petit ou grand ?", "Grand — on s'arrête sur la lettre."]],
            },
            {
                id: 'noon', em: '🔤', title: "Le noun sakin et le tanwin",
                intro: "Le noun sakin est un noun avec un soukoun (نْ). Le tanwin est la double voyelle à la fin d'un mot (ـًـٍـٌ) — il se prononce comme un « n ». Les deux suivent les mêmes 4 règles, selon la lettre qui vient après.",
                blocks: [
                    { h: "1. Izhar — le dire clairement", html: `<p>Quand la lettre suivante est une lettre de la gorge, on prononce le noun clairement, sans son nasal.</p>${letters('ء ه ع ح غ خ')}${exs(['مَنْ آمَنَ', 'man āmana'], ['أَنْعَمْتَ', "an'amta"])}` },
                    { h: "2. Idgham — le fondre", html: `<p>Quand la lettre suivante est l'une de ${A('ي ر م ل و ن')} (à retenir : يَرْمَلُون), le noun se fond dans la lettre suivante.</p><p>Avec ${A('ي ن م و')} on fait la ghunna :</p>${exs(['مَن يَقُولُ', 'may-yaqūlu'], ['مِن نِّعْمَةٍ', "min-ni'matin"])}<p>Avec ${A('ل ر')} il n'y a pas de ghunna :</p>${exs(['مِن رَّبِّهِمْ', 'mir-rabbihim'])}` },
                    { h: "3. Iqlab — le changer", html: `<p>Quand la lettre suivante est ${A('ب')}, le noun se change en ${A('م')} avec ghunna. Un petit mim est écrit au-dessus.</p>${exs(['مِنۢ بَعْدِ', "mim ba'di"], ['أَنۢبِئْهُم', "ambi'hum"])}` },
                    { h: "4. Ikhfa — le cacher", html: `<p>Avec les 15 autres lettres, on cache le noun et on fait la ghunna pendant deux temps.</p>${letters('ص ذ ث ك ج ش ق س د ط ز ف ت ض ظ')}${exs(['مِن شَرِّ', 'min sharri (nasalisé)'], ['أَنتُمْ', 'antum (nasalisé)'], ['عَنكُمْ', "'ankum (nasalisé)"])}` },
                ],
                keys: ["Izhar : le dire clairement (lettres de la gorge)", "Idgham : le fondre (يرملون)", "Iqlab : le changer en mim (ب)", "Ikhfa : le cacher avec ghunna (15 lettres)"],
                check: [["Que devient le noun sakin devant ب ?", "Iqlab — il se change en mim avec ghunna."], ["Quelle règle y a-t-il dans مِن شَرِّ ?", "Ikhfa — ش est une lettre de l'ikhfa."], ["Quelle règle y a-t-il dans مَنْ آمَنَ ?", "Izhar — la hamza est une lettre de la gorge."]],
            },
            {
                id: 'meem', em: '💋', title: "Le mim sakin",
                intro: "Le mim sakin (مْ) a 3 règles, selon la lettre qui vient après.",
                blocks: [
                    { h: "1. Ikhfa shafawi — devant ب", html: `<p>On cache doucement le mim avec ghunna.</p>${exs(['تَرْمِيهِم بِحِجَارَةٍ', 'tarmīhim biḥijāratin'])}` },
                    { h: "2. Idgham — devant م", html: `<p>On fond les deux mim avec ghunna.</p>${exs(['لَهُم مَّا', 'lahum-mā'])}` },
                    { h: "3. Izhar shafawi — devant toutes les autres lettres", html: `<p>On prononce le mim clairement. Fais très attention devant ${A('و')} et ${A('ف')}.</p>${exs(['هُمْ فِيهَا', 'hum fīhā'], ['عَلَيْهِمْ وَلَا', "'alayhim wa lā"])}` },
                ],
                keys: ["Devant ب : le cacher (ikhfa shafawi)", "Devant م : le fondre (idgham)", "Devant les autres lettres : le dire clairement"],
                check: [["Quelle règle y a-t-il dans لَهُم مَّا ?", "Idgham — un mim sakin suivi d'un mim."]],
            },
            {
                id: 'ghunnah', em: '🎵', title: "La ghunna — le son nasal",
                intro: "La ghunna est un joli son qui sort du nez. Chaque fois que nous voyons un noun ou un mim avec une chadda (نّ مّ), nous faisons la ghunna pendant 2 temps.",
                blocks: [
                    { h: "Exemples", html: `${exs(['إِنَّ', 'inna — ghunna sur نّ'], ['ثُمَّ', 'thumma — ghunna sur مّ'], ['النَّاسِ', 'an-nāsi — ghunna sur نّ'])}${tip("Compte comme ceci : tape deux fois lentement avec ton doigt pendant la ghunna.")}` },
                ],
                keys: ["نّ et مّ ont toujours une ghunna", "La ghunna dure 2 temps"],
                check: [["Combien de temps dure la ghunna dans إِنَّ ?", "2 temps."]],
            },
            {
                id: 'madd', em: '〰️', title: "Le madd — allonger le son",
                intro: "Madd veut dire allonger une voyelle. Les 3 lettres du madd sont ا و ي quand ce sont des « voyelles longues ».",
                blocks: [
                    { h: "Le madd naturel — 2 temps", html: `<p>Alif après fatha, waw sakin après damma, ya sakin après kasra. On allonge pendant 2 temps.</p>${exs(['قَالَ', 'qā-la'], ['يَقُولُ', 'ya-qū-lu'], ['قِيلَ', 'qī-la'])}` },
                    { h: "Le madd plus long", html: `<p>Quand une lettre de madd rencontre une hamza ou un soukoun, on l'allonge davantage. Un signe ondulé (ٓ) au-dessus de la lettre indique qu'il faut allonger plus.</p>${exs(['جَآءَ', 'jāāā-a — 4 ou 5 temps'], ['الضَّآلِّينَ', 'aḍ-ḍāāāāl-līn — 6 temps'])}` },
                ],
                keys: ["Lettres du madd : ا و ي", "Madd naturel = 2 temps", "Le signe ondulé ٓ veut dire allonger plus"],
                check: [["Combien de temps dure le madd dans قَالَ ?", "2 temps (madd naturel)."], ["Que nous indique le signe ondulé ٓ ?", "Qu'il faut allonger plus que 2 temps."]],
            },
            {
                id: 'lam', em: '☀️', title: "Le « Al » — lettres solaires et lunaires",
                intro: "Quand un mot commence par « al » (ال), parfois on prononce le lam et parfois non !",
                blocks: [
                    { h: "Lettres lunaires — on prononce le lam", html: `${letters('ا ب غ ح ج ك و خ ف ع ق ي م ه', "On les retient avec : ابْغِ حَجَّكَ وَخَفْ عَقِيمَهُ")}${exs(['الْقَمَرُ', 'al-qamaru'], ['الْحَمْدُ', 'al-ḥamdu'])}` },
                    { h: "Lettres solaires — le lam disparaît", html: `<p>Le lam est muet et la lettre suivante prend une chadda.</p>${letters('ت ث د ذ ر ز س ش ص ض ط ظ ل ن')}${exs(['الشَّمْسُ', 'ash-shamsu'], ['النَّاسِ', 'an-nāsi'])}` },
                    { h: "Le lam de « Allah »", html: `<p>Lourd après fatha ou damma ; léger après kasra.</p>${exs(['قَالَ اللَّهُ', 'qāla-llāhu — lourd'], ['عَبْدُ اللَّهِ', "'abdu-llāhi — lourd"], ['بِسْمِ اللَّهِ', 'bismi-llāhi — léger'])}` },
                ],
                keys: ["Lettres lunaires : on prononce le lam", "Lettres solaires : le lam est muet et la lettre suivante est doublée", "Le lam de « Allah » est lourd, sauf après une kasra"],
                check: [["ش est-elle une lettre solaire ou lunaire ?", "Une lettre solaire — الشَّمْسُ."], ["Le lam d'Allah est-il lourd ou léger dans بِسْمِ اللَّهِ ?", "Léger, à cause de la kasra avant lui."]],
            },
            {
                id: 'stop', em: '🛑', title: "Les signes d'arrêt",
                intro: "De petits signes au-dessus des mots nous indiquent où l'on peut s'arrêter et où il vaut mieux continuer.",
                blocks: [
                    { h: "Les signes les plus courants", html: signs([['مـ', "Il faut s'arrêter ici."], ['لا', "Ne t'arrête pas ici."], ['ج', "Tu peux t'arrêter ou continuer."], ['صلى', "Il vaut mieux continuer."], ['قلى', "Il vaut mieux s'arrêter."], ['∴ ∴', "Arrête-toi à l'un des deux endroits, pas aux deux."]]) },
                    { h: "Comment s'arrêter sur un mot ?", html: `<p>On rend la dernière lettre sakin. Si le mot se termine par un tanwin fath (ـً), on le lit comme un « aa » long.</p>${exs(['عَلِيمًا ← عَلِيمَا', "'alīman → 'alīmā"], ['الرَّحِيمِ ← الرَّحِيمْ', 'ar-raḥīmi → ar-raḥīm'])}` },
                ],
                keys: ["مـ = arrêt obligatoire, لا = ne pas s'arrêter", "En s'arrêtant, la dernière lettre devient sakin", "Le tanwin fath devient un « aa » long à l'arrêt"],
                check: [["Que veut dire le signe لا ?", "Ne t'arrête pas ici."]],
            },
        ],
    },
    {
        id: 'guide',
        title: "Les règles du tajwid — Guide complet",
        sub: "Les règles de la récitation selon la lecture de Hafs d'après 'Asim, avec des exemples",
        em: '📘',
        cv: 'linear-gradient(135deg,#0F5E7A,#2E8DB0)',
        chapters: [
            {
                id: 'intro', em: '📖', title: "Introduction au tajwid",
                intro: "Le tajwid est la science qui donne à chaque lettre son droit : la prononcer depuis son point d'articulation (makhraj) avec toutes ses caractéristiques (sifat), et appliquer les règles qui apparaissent quand les lettres se rencontrent.",
                blocks: [
                    { h: "Son statut", html: "<p>Les savants s'accordent à dire qu'apprendre la théorie détaillée du tajwid est une obligation collective (fard kifaya), tandis que réciter le Coran correctement — sans changer de lettres ni de voyelles — est une obligation pour tout musulman qui le récite.</p>" },
                    { h: "Deux sortes de fautes (lahn)", html: "<ul><li><b>Faute évidente (lahn jali) :</b> changer une lettre, une voyelle ou un soukoun, par exemple lire أَنْعَمْتَ comme أَنْعَمْتُ. Elle peut changer le sens et doit être évitée.</li><li><b>Faute cachée (lahn khafi) :</b> oublier une règle du tajwid, comme supprimer une ghunna ou raccourcir un madd. Elle ne change pas le sens mais abîme la récitation.</li></ul>" },
                    { h: "L'isti'adha et la basmala", html: `<p>On demande refuge avant de commencer la récitation : ${A('أَعُوذُ بِاللَّهِ مِنَ الشَّيْطَانِ الرَّجِيمِ')}. La basmala est récitée au début de chaque sourate sauf At-Tawba. Quand on commence au milieu d'une sourate, on a le choix de la dire ou non.</p><p>Entre deux sourates, le récitateur peut (1) s'arrêter après la fin de la sourate et après la basmala, (2) s'arrêter après la sourate puis lier la basmala à la sourate suivante, ou (3) tout lier. Lier la fin de la sourate à la basmala puis s'arrêter n'est pas permis.</p>` },
                ],
                keys: ["Tajwid = bon makhraj + bonnes sifat + application des règles", "Le lahn jali change les lettres ou les voyelles ; le lahn khafi oublie les règles du tajwid", "Trois façons permises de passer d'une sourate à l'autre"],
                check: [["Donne un exemple de lahn jali.", "Lire أَنْعَمْتَ comme أَنْعَمْتُ (changer une voyelle)."], ["Quelle façon de lier deux sourates n'est pas permise ?", "Lier la fin de la sourate à la basmala puis s'arrêter."]],
            },
            {
                id: 'makharij', em: '👄', title: "Les points d'articulation (makharij)",
                intro: "Il y a cinq grandes zones d'articulation, qui contiennent dix-sept points précis.",
                blocks: [
                    { h: "1. Le vide (al-jawf)", html: `<p>Les trois lettres du madd : alif après fatha, waw sakin après damma, ya sakin après kasra — comme dans ${A('نُوحِيهَا')}.</p>` },
                    { h: "2. La gorge (al-halq)", html: `<ul><li>Le fond : ${A('ء ه')}</li><li>Le milieu : ${A('ع ح')}</li><li>La partie la plus proche de la bouche : ${A('غ خ')}</li></ul>` },
                    { h: "3. La langue (al-lisan)", html: `<p>Dix points pour dix-huit lettres :</p><ul><li>Le fond de la langue : ${A('ق')}, puis un peu plus en avant ${A('ك')}</li><li>Le milieu de la langue : ${A('ج ش ي')}</li><li>Le côté de la langue avec les molaires supérieures : ${A('ض')}</li><li>Le bord de la langue avec les gencives des dents de devant : ${A('ل')}</li><li>La pointe de la langue : ${A('ن')}, puis ${A('ر')}</li><li>La pointe de la langue avec la racine des incisives supérieures : ${A('ط د ت')}</li><li>La pointe de la langue avec les incisives inférieures : ${A('ص ز س')}</li><li>La pointe de la langue avec le bord des incisives supérieures : ${A('ظ ذ ث')}</li></ul>` },
                    { h: "4. Les lèvres (ash-shafatan)", html: `<ul><li>L'intérieur de la lèvre inférieure avec le bout des incisives supérieures : ${A('ف')}</li><li>Les deux lèvres : ${A('ب م')} (fermées) et ${A('و')} (arrondies, non fermées)</li></ul>` },
                    { h: "5. La cavité nasale (al-khayshum)", html: `<p>La place de la ghunna, qui accompagne ${A('ن')} et ${A('م')}.</p>${tip("Teste n'importe quelle lettre en plaçant devant elle une hamza avec voyelle et en lui donnant un soukoun : أَقْ، أَكْ، أَضْ. L'endroit où le son s'arrête est son makhraj.")}` },
                ],
                keys: ["5 zones, 17 points", "Lettres de la gorge : ء ه / ع ح / غ خ", "Les lèvres : ف, puis ب م و", "La ghunna sort de la cavité nasale"],
                check: [["Quelle lettre sort du côté de la langue avec les molaires supérieures ?", 'ض'], ["Quelles lettres de la gorge sont les plus proches de la bouche ?", "غ et خ"]],
            },
            {
                id: 'sifat', em: '🧩', title: "Les caractéristiques des lettres (sifat)",
                intro: "Deux lettres peuvent avoir le même makhraj mais un son différent à cause de leurs caractéristiques. Certaines caractéristiques vont par paires opposées ; d'autres n'ont pas d'opposé.",
                blocks: [
                    { h: "Les caractéristiques qui ont un opposé", html: `<ul>
                        <li><b>Hams</b> (chuchotement — le souffle s'écoule) : ${A('فحثه شخص سكت')} — opposé : <b>jahr</b> (le souffle est retenu).</li>
                        <li><b>Shidda</b> (force — le son est retenu) : ${A('أجد قط بكت')} · <b>Tawassut</b> (entre les deux) : ${A('لن عمر')} · les autres ont la <b>rakhawa</b> (le son s'écoule).</li>
                        <li><b>Isti'la</b> (l'arrière de la langue s'élève — lettres lourdes) : ${A('خص ضغط قظ')} — opposé : <b>istifal</b>.</li>
                        <li><b>Itbaq</b> (la langue se colle au palais) : ${A('ص ض ط ظ')} — opposé : <b>infitah</b>.</li>
                        <li><b>Idhlaq</b> (prononcées facilement avec les lèvres ou la pointe de la langue) : ${A('فر من لب')} — opposé : <b>ismat</b>.</li></ul>` },
                    { h: "Les caractéristiques sans opposé", html: `<ul><li><b>Safir</b> (sifflement) : ${A('ص ز س')}</li><li><b>Qalqala</b> (écho) : ${A('قطب جد')}</li><li><b>Lin</b> (douceur) : و et ي sakin après fatha, comme dans ${A('خَوْف')} et ${A('بَيْت')}</li><li><b>Inhiraf</b> (déviation) : ${A('ل ر')}</li><li><b>Takrir</b> (répétition — à éviter quand elle est excessive) : ${A('ر')}</li><li><b>Tafashshi</b> (diffusion) : ${A('ش')}</li><li><b>Istitala</b> (prolongement) : ${A('ض')}</li></ul>` },
                ],
                keys: ["Hams/jahr, shidda/tawassut/rakhawa, isti'la/istifal, itbaq/infitah, idhlaq/ismat", "Les lettres lourdes ont l'isti'la", "La qalqala, le safir et le lin n'ont pas d'opposé"],
                check: [["Quelles lettres ont l'itbaq ?", 'ص ض ط ظ'], ["Quelle lettre a la caractéristique du tafashshi ?", 'ش']],
            },
            {
                id: 'noon', em: '🔤', title: "Le noun sakin et le tanwin",
                intro: "Le noun sakin est un noun sans voyelle, au milieu ou à la fin d'un mot. Le tanwin est un noun supplémentaire prononcé à la fin d'un nom mais non écrit. Les deux ont quatre règles selon la lettre qui suit.",
                blocks: [
                    { h: "1. Izhar halqi (prononciation claire)", html: `<p>Devant les six lettres de la gorge ${A('ء ه ع ح غ خ')}, le noun est prononcé clairement, sans ghunna prolongée.</p>${exs(['مَنْ آمَنَ', 'man āmana'], ['مِنْهُمْ', 'minhum'], ['عَذَابٌ أَلِيمٌ', "'adhābun alīm"], ['مِنْ خَوْفٍ', 'min khawf'])}` },
                    { h: "2. Idgham (fusion)", html: `<p>Devant les lettres de ${A('يَرْمَلُونَ')}, entre deux mots.</p><p><b>Avec ghunna</b> — ${A('ي ن م و')} :</p>${exs(['مَن يَعْمَلْ', "may-ya'mal"], ['مِن نِّعْمَةٍ', "min-ni'mah"], ['مِن مَّالٍ', 'mim-māl'], ['مِن وَالٍ', 'miw-wāl'])}<p><b>Sans ghunna</b> — ${A('ل ر')} :</p>${exs(['مِن لَّدُنْهُ', 'mil-ladunh'], ['مِن رَّبِّهِمْ', 'mir-rabbihim'])}${tip("L'idgham ne se fait qu'entre deux mots. Dans un seul mot, le noun est lu clairement : الدُّنْيَا، صِنْوَانٌ، قِنْوَانٌ، بُنْيَانٌ.")}` },
                    { h: "3. Iqlab (conversion)", html: `<p>Devant ${A('ب')}, le noun se change en mim, caché avec une ghunna de deux temps. Un petit mim est imprimé dans le moushaf.</p>${exs(['مِنۢ بَعْدِ', "mim ba'di"], ['سَمِيعٌۢ بَصِيرٌ', "samī'um baṣīr"], ['أَنۢبِئْهُم', "ambi'hum"])}` },
                    { h: "4. Ikhfa haqiqi (dissimulation)", html: `<p>Devant les quinze autres lettres, le noun est caché, entre l'izhar et l'idgham, avec une ghunna de deux temps. La langue se prépare vers le makhraj de la lettre suivante.</p>${letters('ص ذ ث ك ج ش ق س د ط ز ف ت ض ظ')}${exs(['أَنتُمْ', 'antum'], ['مِن قَبْلِ', 'min qabli'], ['مَنضُودٍ', 'manḍūd'], ['رِيحًا صَرْصَرًا', 'rīḥan ṣarṣarā'])}` },
                ],
                keys: ["Izhar : 6 lettres de la gorge", "Idgham avec ghunna : ي ن م و · sans ghunna : ل ر", "Iqlab : ب", "Ikhfa : les 15 autres lettres"],
                check: [["Pourquoi n'y a-t-il pas d'idgham dans الدُّنْيَا ?", "Le noun et le ya sont dans un seul mot ; l'idgham ne se fait qu'entre deux mots."], ["Quelle règle y a-t-il dans سَمِيعٌۢ بَصِيرٌ ?", "Iqlab."], ["Quelle règle y a-t-il dans مِن لَّدُنْهُ ?", "Idgham sans ghunna."]],
            },
            {
                id: 'meem', em: '💋', title: "Le mim sakin",
                intro: "Le mim sakin a trois règles.",
                blocks: [
                    { h: "1. Ikhfa shafawi", html: `<p>Devant ${A('ب')} : le mim est caché avec ghunna, les lèvres fermées doucement.</p>${exs(['تَرْمِيهِم بِحِجَارَةٍ', 'tarmīhim biḥijārah'], ['وَهُم بِالْآخِرَةِ', 'wa hum bil-ākhirah'])}` },
                    { h: "2. Idgham mithlayn saghir", html: `<p>Devant ${A('م')} : les deux mim fusionnent avec ghunna.</p>${exs(['لَهُم مَّا يَشَاءُونَ', "lahum-mā yashā'ūn"], ['كَم مِّن فِئَةٍ', "kam-min fi'ah"])}` },
                    { h: "3. Izhar shafawi", html: `<p>Devant toutes les autres lettres : le mim est prononcé clairement. Fais très attention devant ${A('و')} et ${A('ف')}, dont le makhraj est le même ou voisin.</p>${exs(['أَمْ لَمْ', 'am lam'], ['هُمْ فِيهَا خَالِدُونَ', 'hum fīhā khālidūn'], ['عَلَيْهِمْ وَلَا الضَّالِّينَ', "'alayhim wa laḍ-ḍāllīn"])}` },
                ],
                keys: ["Ikhfa shafawi devant ب", "Idgham devant م", "Izhar shafawi devant toutes les autres lettres, surtout و et ف"],
                check: [["Quelle règle y a-t-il dans كَم مِّن فِئَةٍ ?", "Idgham mithlayn saghir (mim dans mim)."]],
            },
            {
                id: 'ghunnah', em: '🎵', title: "La ghunna et les lettres avec chadda",
                intro: "La ghunna est un son nasal qui fait partie de chaque noun et de chaque mim. Elle est la plus complète quand le noun ou le mim porte une chadda.",
                blocks: [
                    { h: "Le noun et le mim avec chadda", html: `<p>Toujours lus avec une ghunna complète de deux temps.</p>${exs(['إِنَّ', 'inna'], ['ثُمَّ', 'thumma'], ['جَنَّةٍ', 'jannah'], ['عَمَّ يَتَسَاءَلُونَ', "'amma yatasā'alūn"])}` },
                    { h: "Les degrés de la ghunna", html: "<p>Du plus complet au plus léger : (1) noun/mim avec chadda et idgham complet, (2) ikhfa et iqlab, (3) noun/mim sakin lu clairement, (4) noun/mim avec voyelle.</p>" },
                ],
                keys: ["نّ et مّ : ghunna complète de 2 temps", "La ghunna est la plus complète avec la chadda, l'idgham, l'ikhfa et l'iqlab"],
                check: [["Combien de temps dure la ghunna sur un noun avec chadda ?", "Deux temps."]],
            },
            {
                id: 'idgham', em: '🔗', title: "Les types d'idgham entre les lettres",
                intro: "Quand une lettre sakin rencontre une lettre avec voyelle, elles peuvent fusionner. Le type dépend du lien entre les deux lettres.",
                blocks: [
                    { h: "Mithlayn — la même lettre", html: `${exs(['اضْرِب بِّعَصَاكَ', "iḍrib-bi'aṣāk"], ['قَد دَّخَلُوا', 'qad-dakhalū'])}` },
                    { h: "Mutajanisayn — même makhraj, sifat différentes", html: `${exs(['قَد تَّبَيَّنَ', 'qat-tabayyana (د dans ت)'], ['وَدَّت طَّائِفَةٌ', "waddaṭ-ṭā'ifah (ت dans ط)"], ['إِذ ظَّلَمُوا', 'iẓ-ẓalamū (ذ dans ظ)'], ['ارْكَب مَّعَنَا', "irkam-ma'anā (ب dans م)"])}` },
                    { h: "Mutaqaribayn — makhraj proche", html: `${exs(['قُل رَّبِّ', 'qur-rabbi (ل dans ر)'], ['أَلَمْ نَخْلُقكُّم', 'alam nakhlukkum (ق dans ك)'])}${tip("Dans بَسَطتَ et أَحَطتُ, le ط fusionne dans le ت mais garde sa lourdeur (idgham incomplet).")}` },
                ],
                keys: ["Mithlayn : lettres identiques", "Mutajanisayn : même makhraj", "Mutaqaribayn : makhraj voisin"],
                check: [["Quel type d'idgham y a-t-il dans قَد تَّبَيَّنَ ?", "Mutajanisayn (د et ت ont le même makhraj)."]],
            },
            {
                id: 'lam', em: '☀️', title: "Les règles du lam",
                intro: "Le lam a des règles dans l'article défini (al-), dans le nom d'Allah, et dans les verbes et les particules.",
                blocks: [
                    { h: "Le lam de l'article défini", html: `<p><b>Izhar qamari</b> (prononcé) devant les 14 lettres de ${A('ابْغِ حَجَّكَ وَخَفْ عَقِيمَهُ')} :</p>${exs(['الْقَمَرِ', 'al-qamari'], ['الْكِتَابُ', 'al-kitābu'])}<p><b>Idgham shamsi</b> (muet) devant les 14 autres lettres : ${A('ت ث د ذ ر ز س ش ص ض ط ظ ل ن')}</p>${exs(['الشَّمْسِ', 'ash-shamsi'], ['الرَّحْمَٰنِ', 'ar-raḥmāni'])}` },
                    { h: "Le lam du nom d'Allah", html: `<p><b>Lourd (tafkhim)</b> après fatha ou damma, et quand on commence par lui :</p>${exs(['قَالَ اللَّهُ', 'qāla-llāh'], ['رُسُلُ اللَّهِ', 'rusulu-llāh'], ['اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ', 'allāhu lā ilāha illā huw'])}<p><b>Léger (tarqiq)</b> après kasra :</p>${exs(['بِسْمِ اللَّهِ', 'bismi-llāh'], ['قُلِ اللَّهُمَّ', 'quli-llāhumma'])}` },
                    { h: "Le lam des verbes et des particules", html: `<p>Le lam sakin d'un verbe ou de ${A('هَلْ')} et ${A('بَلْ')} est prononcé clairement, sauf devant ${A('ل')} et ${A('ر')}, où il fusionne.</p>${exs(['قُلْنَا', 'qulnā (clair)'], ['بَلْ رَفَعَهُ', "bar-rafa'ahu (fusionné)"], ['هَلْ لَّكَ', 'hal-laka (fusionné)'])}` },
                ],
                keys: ["Lettres qamari : ابغ حجك وخف عقيمه", "Lettres shamsi : le lam est muet", "Lam d'Allah : lourd après fatha/damma, léger après kasra"],
                check: [["Le lam d'Allah est-il lourd ou léger dans قُلِ اللَّهُمَّ ?", "Léger — il vient après une kasra."], ["Que se passe-t-il dans بَلْ رَفَعَهُ ?", "Le lam fusionne dans le ra (idgham)."]],
            },
            {
                id: 'ra', em: '🔁', title: "Le ra lourd et léger",
                intro: "Le ra est parfois lourd (tafkhim) et parfois léger (tarqiq).",
                blocks: [
                    { h: "Le ra est lourd quand", html: `<ul><li>il porte une fatha ou une damma : ${A('رَبَّنَا')} ${A('رُزِقُوا')}</li><li>il est sakin après une fatha ou une damma : ${A('الْأَرْضِ')} ${A('الْقُرْآنُ')}</li><li>il est sakin après une kasra non originelle : ${A('ارْجِعِي')} ${A('أَمِ ارْتَابُوا')}</li><li>il est sakin après une kasra originelle et suivi d'une lettre lourde dans le même mot : ${A('قِرْطَاسٍ')} ${A('مِرْصَادًا')}</li></ul>` },
                    { h: "Le ra est léger quand", html: `<ul><li>il porte une kasra : ${A('رِجَالٌ')} ${A('الْغَارِمِينَ')}</li><li>il est sakin après une kasra originelle dans le même mot, sans lettre lourde après lui : ${A('فِرْعَوْنَ')} ${A('مِرْيَةٍ')}</li><li>quand on s'arrête sur lui après une kasra ou un ya sakin : ${A('قُدِرَ ← قُدِرْ')} ${A('خَبِيرٌ ← خَبِيرْ')}</li></ul>` },
                    { h: "Les deux sont permis", html: `<p>Dans quelques mots, les deux lectures sont permises, par exemple ${A('فِرْقٍ')} (26:63), où la lettre lourde qui suit porte une kasra.</p>` },
                ],
                keys: ["Fatha ou damma sur le ra : lourd", "Kasra sur le ra : léger", "Le ra sakin suit la voyelle qui le précède, avec quelques exceptions"],
                check: [["Le ra de فِرْعَوْنَ est-il lourd ou léger ?", "Léger — sakin après une kasra originelle, sans lettre lourde après lui."], ["Le ra de قِرْطَاسٍ est-il lourd ou léger ?", "Lourd — une lettre lourde (ط) le suit."]],
            },
            {
                id: 'qalqalah', em: '🏀', title: "La qalqala",
                intro: "La qalqala est un léger écho produit quand l'une des cinq lettres ق ط ب ج د (retenues avec قُطْبُ جَدٍّ) est sakin.",
                blocks: [
                    { h: "Les degrés", html: `<ul><li><b>Petite (sughra) :</b> la lettre est sakin au milieu d'un mot ou d'une phrase : ${A('يَقْطَعُونَ')} ${A('أَبْوَابٌ')} ${A('يَجْعَلُ')}</li><li><b>Grande (kubra) :</b> quand on s'arrête sur la lettre à la fin d'un mot : ${A('الْفَلَقْ')} ${A('بَهِيجْ')} ${A('الْحَقّْ')} — la plus forte quand la lettre de l'arrêt porte aussi une chadda.</li></ul>${tip("L'écho doit pencher vers la voyelle qui précède la lettre, sans ajouter une vraie voyelle.")}` },
                ],
                keys: ["Lettres : ق ط ب ج د", "Petite : sakin à l'intérieur du mot", "Grande : à l'arrêt"],
                check: [["Quel degré de qalqala y a-t-il dans الْحَقّْ à l'arrêt ?", "La grande — la plus forte, car la lettre porte aussi une chadda."]],
            },
            {
                id: 'madd', em: '〰️', title: "Les types de madd",
                intro: "Le madd est l'allongement du son d'une lettre de madd. Un temps (haraka) correspond à peu près au temps qu'il faut pour plier ou déplier un doigt. Les durées ci-dessous sont celles de la lecture de Hafs par la voie de la Shatibiyya.",
                blocks: [
                    { h: "Le madd naturel (tabi'i) — 2 temps", html: `<p>Une lettre de madd sans hamza ni soukoun après elle.</p>${exs(['قَالَ', 'qāla'], ['يَقُولُ', 'yaqūlu'], ['قِيلَ', 'qīla'])}` },
                    { h: "Le madd causé par une hamza", html: `<ul><li><b>Muttasil (lié, obligatoire) :</b> la hamza est dans le même mot — 4 ou 5 temps : ${A('جَآءَ')} ${A('السَّمَآءِ')} ${A('سُوٓءَ')}</li><li><b>Munfasil (séparé, permis) :</b> lettre de madd à la fin d'un mot, hamza au début du suivant — 4 ou 5 temps : ${A('يَٰٓأَيُّهَا')} ${A('قُوٓا۟ أَنفُسَكُمْ')} ${A('فِىٓ أَنفُسِكُمْ')}</li><li><b>Badal :</b> la hamza vient avant la lettre de madd — 2 temps : ${A('آمَنُوا')} ${A('إِيمَانًا')} ${A('أُوتُوا')}</li></ul>${tip("Garde la même durée pour tous les muttasil et tous les munfasil dans une même récitation.")}` },
                    { h: "Le madd causé par un soukoun", html: `<ul><li><b>Lazim (nécessaire) — toujours 6 temps :</b><ul><li>dans un mot, avec chadda : ${A('الضَّآلِّينَ')} ${A('الطَّآمَّةُ')} ${A('الْحَآقَّةُ')}</li><li>dans un mot, sans chadda : ${A('ءَآلْـَٰٔنَ')} (Yunus 51 et 91)</li><li>dans les lettres isolées au début des sourates : les lettres de ${A('نقص عسلكم')} s'allongent de 6 temps (ع : 4 ou 6), les lettres de ${A('حي طهر')} de 2 temps, et l'alif ne s'allonge pas — par exemple ${A('الٓمٓ')} ${A('كٓهيعٓصٓ')}</li></ul></li><li><b>'Arid lis-sukun (soukoun passager à l'arrêt) — 2, 4 ou 6 :</b> ${A('الْعَالَمِينْ')} ${A('نَسْتَعِينْ')}</li><li><b>Lin — 2, 4 ou 6 à l'arrêt :</b> و ou ي sakin après fatha : ${A('خَوْفْ')} ${A('الْبَيْتْ')}</li></ul>` },
                    { h: "Les autres madd", html: `<ul><li><b>Sila sughra — 2 temps :</b> le pronom هـ entre deux lettres avec voyelle est allongé : ${A('إِنَّهُۥ كَانَ')}</li><li><b>Sila kubra — 4 ou 5 :</b> pareil, mais suivi d'une hamza : ${A('مَالَهُۥٓ أَخْلَدَهُ')}</li><li><b>'Iwad — 2 temps :</b> l'arrêt sur un tanwin fath : ${A('عَلِيمًا ← عَلِيمَا')}</li></ul>${tip("Chez Hafs, il n'y a pas de sila dans يَرْضَهُ لَكُمْ (39:7), et il y a une sila dans فِيهِۦ مُهَانًا (25:69).")}` },
                ],
                keys: ["Madd naturel : 2", "Muttasil et munfasil : 4 ou 5", "Lazim : 6 · 'arid et lin : 2, 4 ou 6 · badal et 'iwad : 2"],
                check: [["Combien de temps dure le madd dans الضَّآلِّينَ ?", "6 temps — madd lazim kalimi muthaqqal."], ["Quel type de madd y a-t-il dans يَٰٓأَيُّهَا ?", "Madd munfasil — 4 ou 5 temps."], ["Quel type de madd y a-t-il dans آمَنُوا ?", "Madd badal — 2 temps."]],
            },
            {
                id: 'waqf', em: '🛑', title: "L'arrêt et la reprise (waqf et ibtida)",
                intro: "Le récitateur doit s'arrêter là où le sens est complet et reprendre là où le sens est correct.",
                blocks: [
                    { h: "Les signes d'arrêt dans le moushaf", html: signs([['مـ', "Arrêt nécessaire — continuer peut changer le sens."], ['لا', "Ne pas s'arrêter ici (si tu t'arrêtes, reviens en arrière et continue)."], ['ج', "S'arrêter ou continuer, c'est égal."], ['صلى', "Il vaut mieux continuer."], ['قلى', "Il vaut mieux s'arrêter."], ['∴ ∴', "S'arrêter à un seul des deux endroits."]]) },
                    { h: "La sakta chez Hafs", html: `<p>Une courte pause sans reprendre son souffle, à quatre endroits :</p>${exs(['عِوَجًا ۜ قَيِّمًا', 'Al-Kahf 1–2'], ['مِن مَّرْقَدِنَا ۜ هَٰذَا', 'Ya-Sin 52'], ['وَقِيلَ مَنْ ۜ رَاقٍ', 'Al-Qiyama 27'], ['كَلَّا بَلْ ۜ رَانَ', 'Al-Mutaffifin 14'])}` },
                    { h: "La hamzat al-wasl", html: `<p>Une hamza que l'on prononce quand on commence par elle et que l'on supprime quand on lie. Quand on commence par elle :</p><ul><li>avec ال : on commence avec fatha — ${A('الْحَمْدُ')}</li><li>dans les verbes : avec damma si la troisième lettre porte une damma originelle — ${A('اُدْخُلُوا')}, sinon avec kasra — ${A('اِذْهَبْ')} ${A('اِرْجِعِي')}</li><li>dans les noms sans ال : avec kasra — ${A('اِبْنَ')} ${A('اِمْرَأَةٌ')}</li></ul>` },
                ],
                keys: ["Suivre les signes d'arrêt", "Hafs a quatre endroits de sakta", "La hamzat al-wasl n'est prononcée que quand on commence par elle"],
                check: [["Cite les quatre endroits de sakta chez Hafs.", "Al-Kahf 1–2, Ya-Sin 52, Al-Qiyama 27 et Al-Mutaffifin 14."], ["Comment commence-t-on par اُدْخُلُوا ?", "Avec une damma, car la troisième lettre (خ) porte une damma."]],
            },
        ],
    },
];
