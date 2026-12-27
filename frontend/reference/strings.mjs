// ── 辞書 — the reference's own words, in its four languages (plan 365) ──
// The content's words (a gloss, a lesson, a translation) are the
// catalogue's and the decks'; these are the pages': titles, section
// names, the few sentences round a list. The names of a lesson's
// sections are the app's own (src/locales, gl*): reference.test.js holds
// them equal. French spacing is put in by typo() as a string is printed,
// and a title or a description gives its forms longest first: the page
// takes the first that fits a search result.

const en = {
  skip: 'Skip to content',
  home: 'Tsuji, home',
  langLabel: 'Language',
  crumbs: 'You are here',
  reference: 'JLPT',
  kinds: { kanji: 'Kanji', vocab: 'Vocabulary', grammar: 'Grammar' },
  charts: { hiragana: 'Hiragana', katakana: 'Katakana' },
  board: 'Start learning',
  boardAria: 'Start learning with Tsuji: free, no account, in your browser',
  boardSub: 'Free, no account, in your browser.',
  badges: { appStore: ['Download on the', 'App Store'], googlePlay: ['Get it on', 'Google Play'] },
  before: 'Previous',
  after: 'Next',
  privacy: 'Privacy',
  contact: 'Contact',
  official: 'Since 2010 the JLPT publishes no official list of words, kanji or grammar: this is the list Tsuji teaches.',
  credits: 'Kanji readings and meanings: KANJIDIC2, EDRDG (CC BY-SA 4.0). Kanji and kana strokes: KanjiVG, Ulrich Apel (CC BY-SA 3.0). Kana voice: 波音リツ. JLPT is a trademark of the Japan Foundation and JEES, not affiliated with Tsuji.',
  registers: { neutral: 'Neutral', casual: 'Casual', polite: 'Polite', formal: 'Formal', written: 'Written' },
  gl: { structure: 'Structure', rule: 'Rule', use: 'Use', careful: 'Careful', confuse: 'Not to be confused with', madeOf: 'Made of', combines: 'Goes into' },

  index: {
    title: ['JLPT N5 to N1: kanji, vocabulary and grammar lists | Tsuji'],
    description: (n) => [`Every JLPT level as Tsuji teaches it: ${n.kanji} kanji, ${n.words} words and ${n.points} grammar points, with readings, meanings and example sentences.`],
    h1: 'Japanese for the JLPT, level by level',
    lead: 'The kanji, words and grammar points Tsuji teaches, from N5, the first level, to N1, the last.',
    level: 'Level',
    kana: 'Start with the kana',
    kanaLead: 'The two syllabaries Japanese is written with, before the first kanji.',
  },

  level: {
    title: l => [`JLPT ${l}: kanji, vocabulary, grammar and exam format | Tsuji`],
    description: (l, n) => [`What JLPT ${l} asks for: ${n.kanji} kanji, ${n.words} words and ${n.points} grammar points to know, how long each paper lasts and the score that passes.`],
    h1: l => `JLPT ${l}`,
    leads: {
      N5: 'The first level: simple sentences in kana and basic kanji, and slow, everyday conversation.',
      N4: 'Basic Japanese: familiar topics in simple words and kanji, and everyday conversation spoken a little slowly.',
      N3: 'The bridge between the basics and the upper levels: most of what everyday life says and writes.',
      N2: 'Everyday Japanese and beyond it: newspaper and magazine articles, and conversation at a natural speed.',
      N1: 'The last level: Japanese on almost any subject, from editorials and essays to lectures and debates.',
    },
    exam: 'The exam',
    paper: 'Paper',
    minutes: n => `${n} min`,
    time: 'Time',
    papers: { vocabulary: 'Vocabulary', grammar_reading: 'Grammar and reading', vocabulary_grammar_reading: 'Vocabulary, grammar and reading', listening: 'Listening' },
    pass: (score, of) => `To pass: ${score} points out of ${of}.`,
    each: { two: 'At least 38 of them in vocabulary, grammar and reading, and 19 in listening.', three: 'At least 19 in each of the three parts: vocabulary, grammar and reading, listening.' },
    all: { kanji: n => `All ${n} kanji`, vocab: n => `All ${n} words`, grammar: n => `All ${n} points` },
  },

  list: {
    kanji: {
      title: (l, n) => [`JLPT ${l} kanji list: ${n} kanji, readings, meanings | Tsuji`],
      description: (l, n) => [`The ${n} kanji of JLPT ${l}, the most used first, each with its on and kun readings and its meaning in English.`],
      h1: (l, n) => `The ${n} JLPT ${l} kanji`,
      lead: 'The most used first, with their readings and meanings.',
      heads: ['Kanji', 'On reading', 'Kun reading', 'Meaning'],
    },
    vocab: {
      title: (l, n) => [`JLPT ${l} vocabulary list: ${n} words with meanings | Tsuji`],
      description: (l, n) => [`The ${n} words of JLPT ${l}, the most used first, each with its kanji, its reading in kana and its meaning in English.`],
      h1: (l, n) => `The ${n} JLPT ${l} words`,
      lead: 'The most used first, with their readings and meanings.',
      heads: ['Word', 'Reading', 'Meaning'],
      part: (a, b) => `Words ${a} to ${b}`,
    },
    grammar: {
      title: (l, n) => [`JLPT ${l} grammar list: ${n} points explained | Tsuji`],
      description: (l, n) => [`The ${n} grammar points of JLPT ${l}, each with its meaning, how it is formed, the mistakes to avoid and example sentences with furigana.`],
      h1: (l, n) => `The ${n} JLPT ${l} grammar points`,
      lead: 'Each one opens on its rule, its uses, its traps and example sentences.',
      heads: ['Point', 'Romaji', 'Meaning'],
    },
  },

  point: {
    title: (p, r, l) => [`${p} (${r}): meaning, use, examples | JLPT ${l}`, `${p} (${r}): JLPT ${l} grammar`, `${p}: meaning and use | JLPT ${l}`, `${p} | JLPT ${l}`],
    description: (p, r, l, m, n) => [`${p} (${r}): ${m}. How it is formed, when to use it, the mistakes to avoid and ${n} example sentences with furigana.`, `${p}: ${m}. How to form it, when to use it and ${n} example sentences with furigana.`, `${p} in Japanese: how to form it, when to use it, and ${n} example sentences with furigana.`],
    examples: 'Example sentences',
    list: l => `All JLPT ${l} grammar`,
  },

  kanji: {
    title: (c, m) => [`${c} kanji: ${m}, readings and stroke order | Tsuji`, `${c} kanji: ${m}, readings and strokes`, `${c}: ${m} | Kanji`],
    description: (c, m, on, kun, s, l) => [`The kanji ${c} means ${m}. ${kun ? `Readings: ${on}; ${kun}. ` : on ? `Reading: ${on}. ` : ''}${s} strokes, drawn in order, with the JLPT ${l} words and sentences that use it.`, `The kanji ${c} means ${m}. Its readings, its ${s} strokes in order, and the words and sentences that use it.`],
    on: 'On reading', kun: 'Kun reading', meaning: 'Meaning', strokes: 'Strokes', level: 'Level',
    order: 'Stroke order',
    orderAria: (c, n) => `The ${n} strokes of ${c}, in order`,
    words: c => `Words with ${c}`,
    sentences: c => `Sentences with ${c}`,
    list: l => `All JLPT ${l} kanji`,
  },

  chart: {
    title: { hiragana: ['Hiragana chart: all signs, sounds, stroke order | Tsuji'], katakana: ['Katakana chart: all signs, sounds, stroke order | Tsuji'] },
    description: {
      hiragana: ['The full hiragana chart: the 46 basic signs, the voiced ones and the combinations, each with its romaji and its sound, and the stroke order.'],
      katakana: ['The full katakana chart: the 46 basic signs, the voiced ones and the combinations, each with its romaji and its sound, and the stroke order.'],
    },
    h1: { hiragana: 'Hiragana', katakana: 'Katakana' },
    lead: {
      hiragana: 'One sign, one syllable. Hiragana writes the grammar of Japanese and every word that has no kanji, so it comes first.',
      katakana: 'The same sounds as hiragana in sharper strokes. Katakana writes words from other languages, foreign names and sound effects: コーヒー is koohii, coffee.',
    },
    tap: 'Tap a sign to hear it.',
    basic: 'The 46 basic signs',
    basicNote: {
      hiragana: 'Four break the pattern: し is shi, ち is chi, つ is tsu and ふ is fu. As particles, は is said wa and へ is said e; を is always said o.',
      katakana: 'Two pairs look alike. シ (shi) and ン (n) are drawn from the left, their long stroke going up; ツ (tsu) and ソ (so) from the top, their long stroke coming down.',
    },
    voiced: 'With two dots or a circle',
    voicedNote: { hiragana: 'Two dots voice a sign, か ka becoming が ga. A small circle, only on the h row, makes it p: は ha, ぱ pa.', katakana: 'Two dots voice a sign, カ ka becoming ガ ga. A small circle, only on the h row, makes it p: ハ ha, パ pa.' },
    combos: 'Combinations',
    combosNote: { hiragana: 'A small ゃ, ゅ or ょ joins the sign before it into one syllable: き and ゃ make きゃ, kya. A small っ is no sound of its own: it doubles the consonant after it, as in きって kitte, a stamp.', katakana: 'A small ャ, ュ or ョ joins the sign before it into one syllable. The small vowels write sounds Japanese borrowed: ファ fa, ティ ti.' },
    long: 'Long vowels',
    longNote: { hiragana: 'A long vowel is held for two beats. A long o is most often written おう, a long e えい.', katakana: 'In katakana a bar makes any vowel long: コーヒー.' },
    order: 'Stroke order',
    orderNote: 'The numbers say where each stroke starts, and in which order.',
    other: { hiragana: 'Next: katakana', katakana: 'Back to hiragana' },
  },

  cta: {
    point: 'Tsuji teaches this point in a short lesson, asks it in real sentences, then brings it back just before you forget it.',
    kanji: 'Tsuji shows this kanji stroke by stroke, then brings it back just before you forget it.',
    list: 'Tsuji deals this list a few cards a day and brings each one back just before you forget it.',
    chart: 'Tsuji deals the kana a few at a time, with their sound, and brings each one back just before you forget it.',
    title: 'Remember it for good',
  },

  missing: { title: 'Page not found', body: 'There is nothing at this address.', link: 'Japanese for the JLPT, level by level' },
}

const fr = {
  skip: 'Aller au contenu',
  home: 'Tsuji, accueil',
  langLabel: 'Langue',
  crumbs: 'Tu es ici',
  reference: 'JLPT',
  kinds: { kanji: 'Kanji', vocab: 'Vocabulaire', grammar: 'Grammaire' },
  charts: { hiragana: 'Hiragana', katakana: 'Katakana' },
  board: 'Commencer',
  boardAria: 'Commencer avec Tsuji : gratuit, sans compte, dans le navigateur',
  boardSub: 'Gratuit, sans compte, dans ton navigateur.',
  badges: { appStore: ['Télécharger dans', "l'App Store"], googlePlay: ['Disponible sur', 'Google Play'] },
  before: 'Précédent',
  after: 'Suivant',
  privacy: 'Confidentialité',
  contact: 'Contact',
  official: "Depuis 2010, le JLPT ne publie plus de liste officielle de mots, de kanji ni de grammaire : celle-ci est la liste qu'enseigne Tsuji.",
  credits: 'Lectures et sens des kanji : KANJIDIC2, EDRDG (CC BY-SA 4.0). Tracés des kanji et des kana : KanjiVG, Ulrich Apel (CC BY-SA 3.0). Voix des kana : 波音リツ. JLPT est une marque de la Japan Foundation et de JEES, sans lien avec Tsuji.',
  registers: { neutral: 'Neutre', casual: 'Familier', polite: 'Poli', formal: 'Soutenu', written: 'Écrit' },
  gl: { structure: 'Construction', rule: 'Règle', use: 'Emploi', careful: 'Attention', confuse: 'À ne pas confondre', madeOf: 'Composé de', combines: 'Se combine en' },

  index: {
    title: ['JLPT N5 à N1 : kanji, vocabulaire et grammaire | Tsuji'],
    description: (n) => [`Chaque niveau du JLPT tel que Tsuji l'enseigne : ${n.kanji} kanji, ${n.words} mots et ${n.points} points de grammaire, avec lectures, sens et phrases d'exemple.`],
    h1: 'Le japonais du JLPT, niveau par niveau',
    lead: "Les kanji, les mots et les points de grammaire qu'enseigne Tsuji, du N5, le premier niveau, au N1, le dernier.",
    level: 'Niveau',
    kana: 'Commencer par les kana',
    kanaLead: "Les deux syllabaires avec lesquels s'écrit le japonais, avant le premier kanji.",
  },

  level: {
    title: l => [`JLPT ${l} : kanji, vocabulaire, grammaire et épreuves | Tsuji`],
    description: (l, n) => [`Ce que demande le JLPT ${l} : ${n.kanji} kanji, ${n.words} mots et ${n.points} points de grammaire à connaître, la durée des épreuves et le score pour réussir.`],
    h1: l => `JLPT ${l}`,
    leads: {
      N5: 'Le premier niveau : des phrases simples en kana et en kanji de base, et des conversations lentes de tous les jours.',
      N4: 'Le japonais de base : des sujets familiers en mots et en kanji simples, et des conversations courantes dites un peu lentement.',
      N3: "Le pont entre les bases et les niveaux supérieurs : l'essentiel de ce qui se dit et s'écrit au quotidien.",
      N2: 'Le japonais du quotidien et au-delà : des articles de journaux et de magazines, et des conversations à un débit naturel.',
      N1: 'Le dernier niveau : le japonais sur presque tous les sujets, des éditoriaux et des essais aux conférences et aux débats.',
    },
    exam: "L'examen",
    paper: 'Épreuve',
    minutes: n => `${n} min`,
    time: 'Durée',
    papers: { vocabulary: 'Vocabulaire', grammar_reading: 'Grammaire et lecture', vocabulary_grammar_reading: 'Vocabulaire, grammaire et lecture', listening: 'Écoute' },
    pass: (score, of) => `Pour réussir : ${score} points sur ${of}.`,
    each: { two: "Dont au moins 38 en vocabulaire, grammaire et lecture, et 19 à l'écoute.", three: 'Dont au moins 19 dans chacune des trois parties : vocabulaire, grammaire et lecture, écoute.' },
    all: { kanji: n => `Les ${n} kanji`, vocab: n => `Les ${n} mots`, grammar: n => `Les ${n} points` },
  },

  list: {
    kanji: {
      title: (l, n) => [`Kanji JLPT ${l} : liste des ${n} kanji, lectures et sens | Tsuji`],
      description: (l, n) => [`Les ${n} kanji du JLPT ${l}, du plus courant au plus rare, avec leurs lectures on et kun et leur sens en français.`],
      h1: (l, n) => `Les ${n} kanji du JLPT ${l}`,
      lead: 'Du plus courant au plus rare, avec leurs lectures et leur sens.',
      heads: ['Kanji', 'Lecture on', 'Lecture kun', 'Sens'],
    },
    vocab: {
      title: (l, n) => [`Vocabulaire JLPT ${l} : liste de ${n} mots traduits | Tsuji`],
      description: (l, n) => [`Les ${n} mots du JLPT ${l}, du plus courant au plus rare, avec leur écriture en kanji, leur lecture en kana et leur sens en français.`],
      h1: (l, n) => `Les ${n} mots du JLPT ${l}`,
      lead: 'Du plus courant au plus rare, avec leur lecture et leur sens.',
      heads: ['Mot', 'Lecture', 'Sens'],
      part: (a, b) => `Mots ${a} à ${b}`,
    },
    grammar: {
      title: (l, n) => [`Grammaire JLPT ${l} : ${n} points expliqués | Tsuji`],
      description: (l, n) => [`Les ${n} points de grammaire du JLPT ${l} : le sens, la construction, les pièges et des phrases d'exemple avec furigana et traduction.`],
      h1: (l, n) => `Les ${n} points de grammaire du JLPT ${l}`,
      lead: "Chacun s'ouvre sur sa règle, ses emplois, ses pièges et des phrases d'exemple.",
      heads: ['Point', 'Romaji', 'Sens'],
    },
  },

  point: {
    title: (p, r, l) => [`${p} (${r}) : sens, emploi, exemples | JLPT ${l}`, `${p} (${r}) : grammaire JLPT ${l}`, `${p} : sens et emploi | JLPT ${l}`, `${p} | JLPT ${l}`],
    description: (p, r, l, m, n) => [`${p} (${r}) : ${m}. Comment le construire, quand l'employer, les pièges à éviter et ${n} phrases d'exemple avec furigana.`, `${p} : ${m}. Comment le construire, quand l'employer et ${n} phrases d'exemple avec furigana.`, `${p} en japonais : comment le construire, quand l'employer et ${n} phrases d'exemple avec furigana.`],
    examples: "Phrases d'exemple",
    list: l => `Toute la grammaire du JLPT ${l}`,
  },

  kanji: {
    title: (c, m) => [`Kanji ${c} (${m}) : lectures et ordre des traits | Tsuji`, `Kanji ${c} (${m}) : lectures et traits`, `Kanji ${c} : ${m}`],
    description: (c, m, on, kun, s, l) => [`Le kanji ${c} : ${m}. ${kun ? `Lectures : ${on} ; ${kun}. ` : on ? `Lecture : ${on}. ` : ''}Ses ${s} traits dans l'ordre, et les mots et les phrases du JLPT ${l} qui l'emploient.`, `Le kanji ${c} : ${m}. Ses lectures, ses ${s} traits dans l'ordre, et les mots et les phrases qui l'emploient.`],
    on: 'Lecture on', kun: 'Lecture kun', meaning: 'Sens', strokes: 'Traits', level: 'Niveau',
    order: 'Ordre des traits',
    orderAria: (c, n) => `Les ${n} traits de ${c}, dans l'ordre`,
    words: c => `Mots avec ${c}`,
    sentences: c => `Phrases avec ${c}`,
    list: l => `Tous les kanji du JLPT ${l}`,
  },

  chart: {
    title: { hiragana: ['Hiragana : tableau complet, sons et ordre des traits | Tsuji'], katakana: ['Katakana : tableau complet, sons et ordre des traits | Tsuji'] },
    description: {
      hiragana: ['Le tableau complet des hiragana : les 46 signes de base, les sons voisés et les combinaisons, avec le romaji, le son et l’ordre des traits.'],
      katakana: ['Le tableau complet des katakana : les 46 signes de base, les sons voisés et les combinaisons, avec le romaji, le son et l’ordre des traits.'],
    },
    h1: { hiragana: 'Les hiragana', katakana: 'Les katakana' },
    lead: {
      hiragana: "Un signe, une syllabe. Les hiragana écrivent la grammaire du japonais et tous les mots sans kanji : c'est par eux qu'on commence.",
      katakana: "Les mêmes sons que les hiragana, en traits plus anguleux. Les katakana écrivent les mots venus d'autres langues, les noms étrangers et les bruits : コーヒー se lit koohii, le café.",
    },
    tap: "Touche un signe pour l'entendre.",
    basic: 'Les 46 signes de base',
    basicNote: {
      hiragana: 'Quatre sortent de la règle : し se lit shi, ち chi, つ tsu et ふ fu. Employés comme particules, は se dit wa et へ se dit e ; を se dit toujours o.',
      katakana: 'Deux paires se ressemblent. シ (shi) et ン (n) se tracent depuis la gauche, leur grand trait vers le haut ; ツ (tsu) et ソ (so) depuis le haut, leur grand trait vers le bas.',
    },
    voiced: 'Avec deux points ou un rond',
    voicedNote: { hiragana: 'Deux points voisent un signe : か ka devient が ga. Un petit rond, sur la ligne des h seulement, donne un p : は ha, ぱ pa.', katakana: 'Deux points voisent un signe : カ ka devient ガ ga. Un petit rond, sur la ligne des h seulement, donne un p : ハ ha, パ pa.' },
    combos: 'Les combinaisons',
    combosNote: { hiragana: "Un petit ゃ, ゅ ou ょ s'unit au signe qui le précède en une seule syllabe : き et ゃ donnent きゃ, kya. Un petit っ n'a pas de son à lui : il double la consonne qui suit, comme dans きって kitte, un timbre.", katakana: "Un petit ャ, ュ ou ョ s'unit au signe qui le précède en une seule syllabe. Les petites voyelles écrivent des sons empruntés à d'autres langues : ファ fa, ティ ti." },
    long: 'Les voyelles longues',
    longNote: { hiragana: "Une voyelle longue se tient deux temps. Un o long s'écrit le plus souvent おう, un e long えい.", katakana: "En katakana, une barre allonge n'importe quelle voyelle : コーヒー." },
    order: 'Ordre des traits',
    orderNote: 'Les numéros disent où commence chaque trait, et dans quel ordre.',
    other: { hiragana: 'Ensuite : les katakana', katakana: 'Revoir les hiragana' },
  },

  cta: {
    point: "Tsuji enseigne ce point en une courte leçon, le fait travailler dans de vraies phrases, puis te le rend juste avant que tu l'oublies.",
    kanji: "Tsuji te montre ce kanji trait par trait, puis te le rend juste avant que tu l'oublies.",
    list: "Tsuji distribue cette liste en quelques cartes par jour et te rend chacune juste avant que tu l'oublies.",
    chart: "Tsuji distribue les kana petit à petit, avec leur son, et te rend chacun juste avant que tu l'oublies.",
    title: 'Le retenir pour de bon',
  },

  missing: { title: 'Page introuvable', body: "Il n'y a rien à cette adresse.", link: 'Le japonais du JLPT, niveau par niveau' },
}

const es = {
  skip: 'Saltar al contenido',
  home: 'Tsuji, inicio',
  langLabel: 'Idioma',
  crumbs: 'Estás aquí',
  reference: 'JLPT',
  kinds: { kanji: 'Kanji', vocab: 'Vocabulario', grammar: 'Gramática' },
  charts: { hiragana: 'Hiragana', katakana: 'Katakana' },
  board: 'Empezar',
  boardAria: 'Empezar con Tsuji: gratis, sin cuenta, en tu navegador',
  boardSub: 'Gratis, sin cuenta, en tu navegador.',
  badges: { appStore: ['Descárgalo en el', 'App Store'], googlePlay: ['Disponible en', 'Google Play'] },
  before: 'Anterior',
  after: 'Siguiente',
  privacy: 'Privacidad',
  contact: 'Contacto',
  official: 'Desde 2010 el JLPT no publica ninguna lista oficial de palabras, kanji ni gramática: esta es la lista que enseña Tsuji.',
  credits: 'Lecturas y significados de los kanji: KANJIDIC2, EDRDG (CC BY-SA 4.0). Trazos de los kanji y los kana: KanjiVG, Ulrich Apel (CC BY-SA 3.0). Voz de los kana: 波音リツ. JLPT es una marca de la Japan Foundation y de JEES, sin relación con Tsuji.',
  registers: { neutral: 'Neutro', casual: 'Coloquial', polite: 'Cortés', formal: 'Formal', written: 'Escrito' },
  gl: { structure: 'Estructura', rule: 'Regla', use: 'Uso', careful: 'Cuidado', confuse: 'No confundir con', madeOf: 'Compuesto de', combines: 'Se combina en' },

  index: {
    title: ['JLPT del N5 al N1: kanji, vocabulario y gramática | Tsuji'],
    description: (n) => [`Cada nivel del JLPT como lo enseña Tsuji: ${n.kanji} kanji, ${n.words} palabras y ${n.points} puntos de gramática, con lecturas, significados y ejemplos.`],
    h1: 'El japonés del JLPT, nivel por nivel',
    lead: 'Los kanji, las palabras y los puntos de gramática que enseña Tsuji, del N5, el primer nivel, al N1, el último.',
    level: 'Nivel',
    kana: 'Empieza por los kana',
    kanaLead: 'Los dos silabarios con los que se escribe el japonés, antes del primer kanji.',
  },

  level: {
    title: l => [`JLPT ${l}: kanji, vocabulario, gramática y examen | Tsuji`],
    description: (l, n) => [`Lo que pide el JLPT ${l}: ${n.kanji} kanji, ${n.words} palabras y ${n.points} puntos de gramática, cuánto dura cada prueba y el puntaje para aprobar.`],
    h1: l => `JLPT ${l}`,
    leads: {
      N5: 'El primer nivel: frases sencillas en kana y kanji básicos, y conversaciones cotidianas dichas despacio.',
      N4: 'El japonés básico: temas familiares con palabras y kanji sencillos, y conversaciones cotidianas dichas un poco despacio.',
      N3: 'El puente entre lo básico y los niveles superiores: la mayor parte de lo que se dice y se escribe a diario.',
      N2: 'El japonés cotidiano y más allá: artículos de periódicos y revistas, y conversaciones a velocidad natural.',
      N1: 'El último nivel: el japonés sobre casi cualquier tema, de editoriales y ensayos a conferencias y debates.',
    },
    exam: 'El examen',
    paper: 'Prueba',
    minutes: n => `${n} min`,
    time: 'Duración',
    papers: { vocabulary: 'Vocabulario', grammar_reading: 'Gramática y lectura', vocabulary_grammar_reading: 'Vocabulario, gramática y lectura', listening: 'Escucha' },
    pass: (score, of) => `Para aprobar: ${score} puntos de ${of}.`,
    each: { two: 'Al menos 38 de ellos en vocabulario, gramática y lectura, y 19 en la escucha.', three: 'Al menos 19 en cada una de las tres partes: vocabulario, gramática y lectura, escucha.' },
    all: { kanji: n => `Los ${n} kanji`, vocab: n => `Las ${n} palabras`, grammar: n => `Los ${n} puntos` },
  },

  list: {
    kanji: {
      title: (l, n) => [`Kanji del JLPT ${l}: lista de ${n} con significado | Tsuji`],
      description: (l, n) => [`Los ${n} kanji del JLPT ${l}, del más usado al más raro, con sus lecturas on y kun y su significado en español.`],
      h1: (l, n) => `Los ${n} kanji del JLPT ${l}`,
      lead: 'Del más usado al más raro, con sus lecturas y su significado.',
      heads: ['Kanji', 'Lectura on', 'Lectura kun', 'Significado'],
    },
    vocab: {
      title: (l, n) => [`Vocabulario JLPT ${l}: lista de ${n} palabras | Tsuji`],
      description: (l, n) => [`Las ${n} palabras del JLPT ${l}, de la más usada a la más rara, con su escritura en kanji, su lectura en kana y su significado en español.`],
      h1: (l, n) => `Las ${n} palabras del JLPT ${l}`,
      lead: 'De la más usada a la más rara, con su lectura y su significado.',
      heads: ['Palabra', 'Lectura', 'Significado'],
      part: (a, b) => `Palabras ${a} a ${b}`,
    },
    grammar: {
      title: (l, n) => [`Gramática JLPT ${l}: ${n} puntos explicados | Tsuji`],
      description: (l, n) => [`Los ${n} puntos de gramática del JLPT ${l}: su significado, su estructura, los errores que evitar y ejemplos con furigana y traducción.`],
      h1: (l, n) => `Los ${n} puntos de gramática del JLPT ${l}`,
      lead: 'Cada uno se abre con su regla, sus usos, sus trampas y frases de ejemplo.',
      heads: ['Punto', 'Romaji', 'Significado'],
    },
  },

  point: {
    title: (p, r, l) => [`${p} (${r}): significado, uso y ejemplos | JLPT ${l}`, `${p} (${r}): gramática JLPT ${l}`, `${p}: significado y uso | JLPT ${l}`, `${p} | JLPT ${l}`],
    description: (p, r, l, m, n) => [`${p} (${r}): ${m}. Cómo se forma, cuándo se usa, los errores que evitar y ${n} frases de ejemplo con furigana.`, `${p}: ${m}. Cómo se forma, cuándo se usa y ${n} frases de ejemplo con furigana.`, `${p} en japonés: cómo se forma, cuándo se usa y ${n} frases de ejemplo con furigana.`],
    examples: 'Frases de ejemplo',
    list: l => `Toda la gramática del JLPT ${l}`,
  },

  kanji: {
    title: (c, m) => [`Kanji ${c} (${m}): lecturas y orden de trazos | Tsuji`, `Kanji ${c} (${m}): lecturas y trazos`, `Kanji ${c}: ${m}`],
    description: (c, m, on, kun, s, l) => [`El kanji ${c}: ${m}. ${kun ? `Lecturas: ${on}; ${kun}. ` : on ? `Lectura: ${on}. ` : ''}Sus ${s} trazos en orden, y las palabras y frases del JLPT ${l} que lo usan.`, `El kanji ${c}: ${m}. Sus lecturas, sus ${s} trazos en orden, y las palabras y frases que lo usan.`],
    on: 'Lectura on', kun: 'Lectura kun', meaning: 'Significado', strokes: 'Trazos', level: 'Nivel',
    order: 'Orden de los trazos',
    orderAria: (c, n) => `Los ${n} trazos de ${c}, en orden`,
    words: c => `Palabras con ${c}`,
    sentences: c => `Frases con ${c}`,
    list: l => `Todos los kanji del JLPT ${l}`,
  },

  chart: {
    title: { hiragana: ['Hiragana: tabla completa, sonidos y trazos | Tsuji'], katakana: ['Katakana: tabla completa, sonidos y trazos | Tsuji'] },
    description: {
      hiragana: ['La tabla completa de hiragana: los 46 signos básicos, los sonoros y las combinaciones, con su romaji, su sonido y el orden de los trazos.'],
      katakana: ['La tabla completa de katakana: los 46 signos básicos, los sonoros y las combinaciones, con su romaji, su sonido y el orden de los trazos.'],
    },
    h1: { hiragana: 'Hiragana', katakana: 'Katakana' },
    lead: {
      hiragana: 'Un signo, una sílaba. El hiragana escribe la gramática del japonés y todas las palabras sin kanji: por eso se aprende primero.',
      katakana: 'Los mismos sonidos que el hiragana, con trazos más angulosos. El katakana escribe las palabras de otros idiomas, los nombres extranjeros y los ruidos: コーヒー se lee koohii, café.',
    },
    tap: 'Toca un signo para oírlo.',
    basic: 'Los 46 signos básicos',
    basicNote: {
      hiragana: 'Cuatro se salen de la regla: し se lee shi, ち chi, つ tsu y ふ fu. Como partículas, は se dice wa y へ se dice e; を siempre se dice o.',
      katakana: 'Dos pares se parecen. シ (shi) y ン (n) se trazan desde la izquierda, con el trazo largo hacia arriba; ツ (tsu) y ソ (so) desde arriba, con el trazo largo hacia abajo.',
    },
    voiced: 'Con dos puntos o un círculo',
    voicedNote: { hiragana: 'Dos puntos vuelven sonoro un signo: か ka pasa a が ga. Un círculo pequeño, solo en la fila de la h, da una p: は ha, ぱ pa.', katakana: 'Dos puntos vuelven sonoro un signo: カ ka pasa a ガ ga. Un círculo pequeño, solo en la fila de la h, da una p: ハ ha, パ pa.' },
    combos: 'Combinaciones',
    combosNote: { hiragana: 'Un ゃ, ゅ o ょ pequeño se une al signo anterior en una sola sílaba: き y ゃ forman きゃ, kya. Un っ pequeño no tiene sonido propio: duplica la consonante que sigue, como en きって kitte, una estampilla.', katakana: 'Un ャ, ュ o ョ pequeño se une al signo anterior en una sola sílaba. Las vocales pequeñas escriben sonidos tomados de otros idiomas: ファ fa, ティ ti.' },
    long: 'Vocales largas',
    longNote: { hiragana: 'Una vocal larga dura dos tiempos. Una o larga se escribe casi siempre おう, una e larga えい.', katakana: 'En katakana, una barra alarga cualquier vocal: コーヒー.' },
    order: 'Orden de los trazos',
    orderNote: 'Los números dicen dónde empieza cada trazo, y en qué orden.',
    other: { hiragana: 'Después: katakana', katakana: 'Volver al hiragana' },
  },

  cta: {
    point: 'Tsuji enseña este punto en una lección corta, lo hace practicar en frases reales y te lo devuelve justo antes de que lo olvides.',
    kanji: 'Tsuji te muestra este kanji trazo por trazo y te lo devuelve justo antes de que lo olvides.',
    list: 'Tsuji reparte esta lista en unas pocas tarjetas al día y te devuelve cada una justo antes de que la olvides.',
    chart: 'Tsuji reparte los kana de a pocos, con su sonido, y te devuelve cada uno justo antes de que lo olvides.',
    title: 'Recuérdalo para siempre',
  },

  missing: { title: 'Página no encontrada', body: 'No hay nada en esta dirección.', link: 'El japonés del JLPT, nivel por nivel' },
}

const id = {
  skip: 'Langsung ke isi',
  home: 'Tsuji, beranda',
  langLabel: 'Bahasa',
  crumbs: 'Kamu di sini',
  reference: 'JLPT',
  kinds: { kanji: 'Kanji', vocab: 'Kosakata', grammar: 'Tata bahasa' },
  charts: { hiragana: 'Hiragana', katakana: 'Katakana' },
  board: 'Mulai belajar',
  boardAria: 'Mulai belajar dengan Tsuji: gratis, tanpa akun, di browser',
  boardSub: 'Gratis, tanpa akun, langsung di browser.',
  badges: { appStore: ['Unduh di', 'App Store'], googlePlay: ['Dapatkan di', 'Google Play'] },
  before: 'Sebelumnya',
  after: 'Berikutnya',
  privacy: 'Privasi',
  contact: 'Kontak',
  official: 'Sejak 2010 JLPT tidak menerbitkan daftar resmi kosakata, kanji, maupun tata bahasa: ini daftar yang diajarkan Tsuji.',
  credits: 'Cara baca dan arti kanji: KANJIDIC2, EDRDG (CC BY-SA 4.0). Goresan kanji dan kana: KanjiVG, Ulrich Apel (CC BY-SA 3.0). Suara kana: 波音リツ. JLPT adalah merek dagang Japan Foundation dan JEES, tidak berafiliasi dengan Tsuji.',
  registers: { neutral: 'Netral', casual: 'Santai', polite: 'Sopan', formal: 'Resmi', written: 'Tulisan' },
  gl: { structure: 'Struktur', rule: 'Aturan', use: 'Penggunaan', careful: 'Hati-hati', confuse: 'Jangan tertukar dengan', madeOf: 'Tersusun dari', combines: 'Bergabung menjadi' },

  index: {
    title: ['JLPT N5 sampai N1: kanji, kosakata, tata bahasa | Tsuji'],
    description: (n) => [`Setiap level JLPT seperti yang diajarkan Tsuji: ${n.kanji} kanji, ${n.words} kata, dan ${n.points} poin tata bahasa, lengkap dengan cara baca, arti, dan contoh kalimat.`],
    h1: 'Bahasa Jepang untuk JLPT, level demi level',
    lead: 'Kanji, kosakata, dan poin tata bahasa yang diajarkan Tsuji, dari N5, level pertama, sampai N1, level terakhir.',
    level: 'Level',
    kana: 'Mulai dari kana',
    kanaLead: 'Dua aksara suku kata yang dipakai menulis bahasa Jepang, sebelum kanji pertama.',
  },

  level: {
    title: l => [`JLPT ${l}: kanji, kosakata, tata bahasa, format ujian | Tsuji`],
    description: (l, n) => [`Yang diminta JLPT ${l}: ${n.kanji} kanji, ${n.words} kata, dan ${n.points} poin tata bahasa, lama tiap bagian ujian, serta nilai untuk lulus.`],
    h1: l => `JLPT ${l}`,
    leads: {
      N5: 'Level pertama: kalimat sederhana dengan kana dan kanji dasar, serta percakapan sehari-hari yang diucapkan pelan.',
      N4: 'Bahasa Jepang dasar: topik yang akrab dengan kata dan kanji sederhana, serta percakapan sehari-hari yang diucapkan agak pelan.',
      N3: 'Jembatan antara tingkat dasar dan tingkat atas: sebagian besar yang diucapkan dan ditulis dalam keseharian.',
      N2: 'Bahasa Jepang sehari-hari dan lebih dari itu: artikel koran dan majalah, serta percakapan dengan kecepatan alami.',
      N1: 'Level terakhir: bahasa Jepang tentang hampir semua topik, dari tajuk rencana dan esai sampai kuliah dan debat.',
    },
    exam: 'Ujiannya',
    paper: 'Bagian',
    minutes: n => `${n} menit`,
    time: 'Waktu',
    papers: { vocabulary: 'Kosakata', grammar_reading: 'Tata bahasa dan membaca', vocabulary_grammar_reading: 'Kosakata, tata bahasa, dan membaca', listening: 'Menyimak' },
    pass: (score, of) => `Untuk lulus: ${score} poin dari ${of}.`,
    each: { two: 'Sedikitnya 38 di antaranya dari kosakata, tata bahasa, dan membaca, serta 19 dari menyimak.', three: 'Sedikitnya 19 di masing-masing dari tiga bagian: kosakata, tata bahasa dan membaca, serta menyimak.' },
    all: { kanji: n => `Semua ${n} kanji`, vocab: n => `Semua ${n} kata`, grammar: n => `Semua ${n} poin` },
  },

  list: {
    kanji: {
      title: (l, n) => [`Daftar ${n} kanji JLPT ${l}: cara baca dan arti | Tsuji`],
      description: (l, n) => [`${n} kanji JLPT ${l}, mulai dari yang paling sering dipakai, lengkap dengan cara baca on dan kun serta artinya dalam bahasa Indonesia.`],
      h1: (l, n) => `${n} kanji JLPT ${l}`,
      lead: 'Mulai dari yang paling sering dipakai, dengan cara baca dan artinya.',
      heads: ['Kanji', 'Bacaan on', 'Bacaan kun', 'Arti'],
    },
    vocab: {
      title: (l, n) => [`Daftar ${n} kosakata JLPT ${l} dan artinya | Tsuji`],
      description: (l, n) => [`${n} kosakata JLPT ${l}, mulai dari yang paling sering dipakai, dengan tulisan kanji, cara baca dalam kana, dan artinya dalam bahasa Indonesia.`],
      h1: (l, n) => `${n} kosakata JLPT ${l}`,
      lead: 'Mulai dari yang paling sering dipakai, dengan cara baca dan artinya.',
      heads: ['Kata', 'Cara baca', 'Arti'],
      part: (a, b) => `Kata ${a} sampai ${b}`,
    },
    grammar: {
      title: (l, n) => [`Tata bahasa JLPT ${l}: ${n} poin dijelaskan | Tsuji`],
      description: (l, n) => [`${n} poin tata bahasa JLPT ${l}: arti, struktur, kesalahan yang perlu dihindari, dan contoh kalimat dengan furigana dan terjemahan.`],
      h1: (l, n) => `${n} poin tata bahasa JLPT ${l}`,
      lead: 'Setiap poin membuka aturan, penggunaan, jebakan, dan contoh kalimatnya.',
      heads: ['Poin', 'Romaji', 'Arti'],
    },
  },

  point: {
    title: (p, r, l) => [`${p} (${r}): arti, penggunaan, contoh | JLPT ${l}`, `${p} (${r}): tata bahasa JLPT ${l}`, `${p}: arti dan penggunaan | JLPT ${l}`, `${p} | JLPT ${l}`],
    description: (p, r, l, m, n) => [`${p} (${r}): ${m}. Cara membentuknya, kapan dipakai, kesalahan yang perlu dihindari, dan ${n} contoh kalimat dengan furigana.`, `${p}: ${m}. Cara membentuknya, kapan dipakai, dan ${n} contoh kalimat dengan furigana.`, `${p} dalam bahasa Jepang: cara membentuknya, kapan dipakai, dan ${n} contoh kalimat dengan furigana.`],
    examples: 'Contoh kalimat',
    list: l => `Semua tata bahasa JLPT ${l}`,
  },

  kanji: {
    title: (c, m) => [`Kanji ${c} (${m}): cara baca dan urutan goresan | Tsuji`, `Kanji ${c} (${m}): cara baca dan goresan`, `Kanji ${c}: ${m}`],
    description: (c, m, on, kun, s, l) => [`Kanji ${c}: ${m}. ${kun ? `Cara baca: ${on}; ${kun}. ` : on ? `Cara baca: ${on}. ` : ''}${s} goresannya secara berurutan, serta kata dan kalimat JLPT ${l} yang memakainya.`, `Kanji ${c}: ${m}. Cara baca, ${s} goresannya secara berurutan, serta kata dan kalimat yang memakainya.`],
    on: 'Bacaan on', kun: 'Bacaan kun', meaning: 'Arti', strokes: 'Goresan', level: 'Level',
    order: 'Urutan goresan',
    orderAria: (c, n) => `${n} goresan ${c}, secara berurutan`,
    words: c => `Kata dengan ${c}`,
    sentences: c => `Kalimat dengan ${c}`,
    list: l => `Semua kanji JLPT ${l}`,
  },

  chart: {
    title: { hiragana: ['Tabel hiragana lengkap: bunyi, urutan goresan | Tsuji'], katakana: ['Tabel katakana lengkap: bunyi, urutan goresan | Tsuji'] },
    description: {
      hiragana: ['Tabel hiragana lengkap: 46 huruf dasar, huruf dengan dakuten, dan gabungannya, masing-masing dengan romaji, bunyi, dan urutan goresannya.'],
      katakana: ['Tabel katakana lengkap: 46 huruf dasar, huruf dengan dakuten, dan gabungannya, masing-masing dengan romaji, bunyi, dan urutan goresannya.'],
    },
    h1: { hiragana: 'Hiragana', katakana: 'Katakana' },
    lead: {
      hiragana: 'Satu huruf, satu suku kata. Hiragana dipakai menulis tata bahasa Jepang dan semua kata tanpa kanji, jadi dipelajari paling awal.',
      katakana: 'Bunyinya sama dengan hiragana, goresannya lebih kaku. Katakana dipakai menulis kata dari bahasa lain, nama asing, dan tiruan bunyi: コーヒー dibaca koohii, kopi.',
    },
    tap: 'Ketuk satu huruf untuk mendengarnya.',
    basic: '46 huruf dasar',
    basicNote: {
      hiragana: 'Empat huruf keluar dari pola: し dibaca shi, ち chi, つ tsu, dan ふ fu. Sebagai partikel, は diucapkan wa dan へ diucapkan e; を selalu diucapkan o.',
      katakana: 'Ada dua pasang yang mirip. シ (shi) dan ン (n) ditulis dari kiri, goresan panjangnya naik; ツ (tsu) dan ソ (so) ditulis dari atas, goresan panjangnya turun.',
    },
    voiced: 'Dengan dua titik atau lingkaran',
    voicedNote: { hiragana: 'Dua titik membuat bunyinya bersuara: か ka menjadi が ga. Lingkaran kecil, hanya di baris h, membuatnya menjadi p: は ha, ぱ pa.', katakana: 'Dua titik membuat bunyinya bersuara: カ ka menjadi ガ ga. Lingkaran kecil, hanya di baris h, membuatnya menjadi p: ハ ha, パ pa.' },
    combos: 'Gabungan',
    combosNote: { hiragana: 'ゃ, ゅ, atau ょ kecil menyatu dengan huruf di depannya menjadi satu suku kata: き dan ゃ menjadi きゃ, kya. っ kecil tidak punya bunyi sendiri: huruf ini menggandakan konsonan sesudahnya, seperti きって kitte, prangko.', katakana: 'ャ, ュ, atau ョ kecil menyatu dengan huruf di depannya menjadi satu suku kata. Vokal kecil dipakai menulis bunyi serapan: ファ fa, ティ ti.' },
    long: 'Vokal panjang',
    longNote: { hiragana: 'Vokal panjang ditahan dua ketukan. Vokal o panjang paling sering ditulis おう, vokal e panjang えい.', katakana: 'Dalam katakana, garis memanjangkan vokal apa pun: コーヒー.' },
    order: 'Urutan goresan',
    orderNote: 'Angka menunjukkan tempat mulai tiap goresan dan urutannya.',
    other: { hiragana: 'Berikutnya: katakana', katakana: 'Kembali ke hiragana' },
  },

  cta: {
    point: 'Tsuji mengajarkan poin ini lewat pelajaran singkat, melatihnya dalam kalimat nyata, lalu menampilkannya lagi tepat sebelum kamu lupa.',
    kanji: 'Tsuji menunjukkan kanji ini goresan demi goresan, lalu menampilkannya lagi tepat sebelum kamu lupa.',
    list: 'Tsuji membagikan daftar ini beberapa kartu sehari dan menampilkan tiap kartu lagi tepat sebelum kamu lupa.',
    chart: 'Tsuji membagikan kana sedikit demi sedikit, lengkap dengan bunyinya, dan menampilkannya lagi tepat sebelum kamu lupa.',
    title: 'Ingat untuk seterusnya',
  },

  missing: { title: 'Halaman tidak ditemukan', body: 'Tidak ada apa-apa di alamat ini.', link: 'Bahasa Jepang untuk JLPT, level demi level' },
}

export const STRINGS = { en, fr, es, id }
