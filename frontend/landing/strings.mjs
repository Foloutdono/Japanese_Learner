// ── The landing page's words, in each language (plan 167) ──
// French first, as the app is: the English page, and the Spanish one
// (plan 302), are translations of this one, never pages of their own. The titles and descriptions are
// docs/seo/keywords.md's, character for character; change them there
// first. French typography (the space before : ; ? !) is set by the
// renderer, so the strings below are written with plain spaces.
//
// Every figure comes in through `facts` (content.mjs), counted from
// the decks; nothing here states a number the content does not.
import { arrivals, spanOf } from './content.mjs'

const FR_NUM = new Intl.NumberFormat('fr-FR')
const EN_NUM = new Intl.NumberFormat('en-GB')
// Latin-American Spanish (plan 302, the owner's choice of variety): a
// comma between thousands, as the app writes them (lib/locale.js, es-419).
const ES_NUM = new Intl.NumberFormat('es-419')

// The demo cards (the method's trial). Each carries the forecast the
// app's scheduler gives it, in seconds, for Missed, Almost, Correct
// and Easy (qualities 1, 2, 4, 5: the app's four-button bar), and its progress band: backend/srs/scheduler.py and
// srs.py's _progress, run on the state each card stands in (new; the
// third and fourth learning steps; graduated at 30 days).
const NEW = [90, 90, 600, 3600]
const STEP_3 = [90, 600, 86400, 172800]
const STEP_4 = [90, 3600, 172800, 259200]
const KNOWN = [90, 600, 80 * 86400, 90 * 86400]

export const CARDS = [
  { glyph: '駅', serif: true, reading: 'えき', example: '駅はどこですか。', stage: 'new', progress: 0, due: NEW, kind: 'kanji' },
  { glyph: '電車', reading: 'でんしゃ', example: '電車で行きます。', stage: 'learning', progress: 0.375, due: STEP_4, kind: 'vocab' },
  // `sound` is the kana deck's clip (public/sounds/kanas/), heard as the card turns, as the app plays it.
  { glyph: 'ぬ', reading: '', example: 'いぬ', stage: 'learning', progress: 0.25, due: STEP_3, kind: 'kana', sound: 'nu' },
  { glyph: '〜ている', reading: '', example: '雨が降っている。', stage: 'new', progress: 0, due: NEW, kind: 'grammar' },
  { glyph: '友達', reading: 'ともだち', example: '友達を待っています。', stage: 'mastered', progress: 1, due: KNOWN, kind: 'vocab' },
]

// The analyser's sentence, a token each: 駅で友達を待っています。
// `point` is the numbered grammar point the word carries (the tools'
// `points`, from 1), 0 for none: the sentence is numbered as the app's
// analyser numbers it.
export const TOKENS = [
  { surface: '駅', reading: 'えき', dict: '駅', dictReading: 'えき', gram: false, point: 0 },
  { surface: 'で', reading: '', dict: '〜で', dictReading: '', gram: true, point: 1 },
  { surface: '友達', reading: 'ともだち', dict: '友達', dictReading: 'ともだち', gram: false, point: 0 },
  { surface: 'を', reading: '', dict: '〜を', dictReading: '', gram: true, point: 2 },
  { surface: '待っています', reading: 'まっています', dict: '待つ', dictReading: 'まつ', gram: false, point: 3 },
]

// The mock exam's item: この駅はとても大きいです, 駅 underlined.
// The replies of the conversation drawn, the first the right one, and the
// duel's question. The words of the crossword drawn, each from its first
// square, [row, column, across]; the last is the one being written.
export const REPLIES = ['はい、大丈夫です。', 'はい、あります。', 'お邪魔します。']
export const DUEL = { kanji: '川', choices: ['かわ', 'かさ', 'かう'] }
export const CROSSWORD = [['まいにち', 0, 3, false], ['いくら', 0, 5, false], ['だいがく', 1, 2, true], ['こんにちは', 3, 0, true], ['こんしゅう', 2, 1, false]]
export const SHELF = [['店', 'お店に行ってみました。', 'vocab'], ['湖', '今日は湖を見ます。', 'kaiwa'], ['駅', '駅で待っています。', 'exam'], ['川', '川のそばを歩いて、', 'grammar'], ['友', '友達とお店に行きます。', 'kanji'], ['車', '電車で行きます。', 'kana']]

export const EXAM_OPTIONS = ['えき', 'えい', 'いき', 'えっき']

/** "dans 10 min", "demain", "dans 2 mois": domain/forecast.js's dueText. */
function dueWith(t) {
  return seconds => {
    const s = Math.max(0, seconds)
    if (s < 3600) return t.minutes(Math.max(1, Math.round(s / 60)))
    if (s < 86400) return t.hours(Math.max(1, Math.round(s / 3600)))
    const days = Math.round(s / 86400)
    if (days <= 1) return t.tomorrow
    if (days < 14) return t.days(days)
    if (days < 60) return t.weeks(Math.round(days / 7))
    return t.months(Math.round(days / 30))
  }
}

const fr = facts => {
  const n = x => FR_NUM.format(x)
  const span = ({ months, years, half }) => months != null
    ? `≈ ${months} mois`
    : `≈ ${years} an${years > 1 ? 's' : ''}${half ? ' ½' : ''}`
  const n5At10 = spanOf(arrivals(facts, 10)[0].days)
  return {
    lang: 'fr',
    num: n,
    title: 'Apprendre le japonais : kana, kanji, JLPT N5 à N1 | Tsuji',
    description: "L'application pour apprendre le japonais un peu chaque jour : kana, vocabulaire, kanji et grammaire revus au bon moment, dictées et examens blancs du JLPT.",
    ogTitle: 'Tsuji — apprendre le japonais, du premier kana au JLPT N1',
    ogAlt: 'Le nom Tsuji au-dessus d’un lac la nuit, un train aux fenêtres allumées passant devant le mont Fuji.',
    skip: 'Aller au contenu',
    home: 'Tsuji, accueil',
    ids: { lines: 'lignes', line: 'ligne', method: 'methode', features: 'fonctionnalites', jlpt: 'jlpt', tools: 'outils', fare: 'tarif', faq: 'faq', presentation: 'presentation', way: 'depart' },
    // Every section is a stop on the gold line: its sign names the next.
    next: 'Suivant',
    nextTo: name => `Suivant : ${name}`,
    terminus: 'Terminus',
    nav: [['lines', 'Apprendre'], ['line', 'Ta ligne'], ['method', 'La méthode'], ['features', 'Fonctionnalités'], ['jlpt', 'Examen JLPT'], ['fare', 'Tarif'], ['faq', 'FAQ']],
    navLabel: 'Sections',
    langLabel: 'Langue',
    signIn: 'Se connecter',
    // The switch for the demos' sounds, which is the app's own mute.
    sound: 'Sons',

    hero: {
      kicker: "L'application pour apprendre le japonais",
      h1: 'Apprendre le japonais, du premier kana au JLPT N1.',
      lead: 'Chaque jour, Tsuji te rend les cartes que tu allais oublier, puis de vraies phrases à lire, écouter et écrire. Kana, vocabulaire, kanji et grammaire, de N5 à N1.',
      stations: { kana: 'Kana', vocab: 'Vocabulaire', kanji: 'Kanji', grammar: 'Grammaire', reading: 'Lecture', honyaku: 'Traduction', kakitori: 'Dictée' },
      rolls: [['あ', 'Kana'], ['電車', 'Vocabulaire'], ['駅', 'Kanji'], ['〜ている', 'Grammaire'], ['ア', 'Kana'],
        ['読む', 'Lecture'], ['訳す', 'Traduction'], ['書く', 'Dictée'], ['解析', 'Analyseur'], ['模試', 'Examen blanc']],
      tagline: 'Un trajet taillé pour toi.',
      cue: 'Découvrir',
      watch: 'Voir la présentation',
      note: ({ appStore, googlePlay }) => appStore && googlePlay
        ? "Gratuit pendant l'accès anticipé · iPhone, Android et navigateur"
        : googlePlay
          ? "Gratuit pendant l'accès anticipé · Android et navigateur, bientôt sur iPhone"
          : "Gratuit pendant l'accès anticipé · dans ton navigateur, bientôt sur iPhone et Android",
    },
    board: 'Embarquer',
    // The gate's second line (page.mjs, gate()): the fare, said where the visitor presses.
    boardSub: 'Gratuit · sans compte',
    boardAria: 'Embarquer : gratuit, sans compte, dans le navigateur',
    badges: {
      appStore: ['Télécharger dans', "l'App Store"],
      googlePlay: ['Disponible sur', 'Google Play'],
      soon: { appStore: 'Bientôt sur', googlePlay: 'Bientôt sur' },
    },

    figuresLabel: 'Tsuji en chiffres',
    figures: [
      [n(facts.words), 'mots, de N5 à N1'],
      [n(facts.kanji), 'kanji et leurs traits'],
      [n(facts.grammar), 'points de grammaire'],
      ['N5 → N1', 'les cinq niveaux du JLPT'],
      ['7', 'façons de pratiquer'],
    ],

    presentation: {
      kicker: 'Présentation',
      h2: 'Tout Tsuji en 90 secondes',
      body: "Du premier kana à l'examen blanc, la présentation de l'app, sous-titrée en français et en anglais.",
      play: 'Lire la présentation de Tsuji',
      chapters: ["Aujourd'hui", 'Kana et kanji', 'Grammaire', 'Pratique', 'Analyseur', 'Examen blanc'],
      chaptersLabel: 'Chapitres',
      captions: 'Sous-titres',
      videoName: 'Tsuji, la présentation',
      videoDescription: "Tsuji en une minute et demie : le trajet du jour, les kana et les kanji, la grammaire, la pratique, l'analyseur et l'examen blanc du JLPT.",
    },

    lines: {
      kicker: 'Apprendre',
      h2: 'Hiragana, vocabulaire, kanji et grammaire japonaise : quatre lignes, de N5 à N1',
      body: "Chaque ligne s'arrête à chaque niveau du JLPT. Tu montes à la bonne station, Tsuji dose les nouvelles cartes et te dit quand tu arrives à la suivante.",
      plates: {
        kana: { reading: 'かな', h3: 'Hiragana et katakana', count: [n(facts.kana), 'kana'], short: 'Entendus, reconnus, puis écrits à la main.', body: "Son par son, chaque kana lu par une voix enregistrée. Les reconnaître d'abord, les écrire à la main ensuite : le sol sur lequel tout le reste repose.", chips: ['Hiragana', 'Katakana'], stage: 'En cours', gloss: 'a' },
        vocab: { reading: 'ごい', h3: 'Vocabulaire du JLPT', count: [n(facts.words), 'mots'], short: 'Par niveau, fréquence ou thème.', body: `Les ${n(facts.words)} mots du programme, par niveau, par fréquence ou par thème, tous glosés en français. De la forme au sens, puis du sens à la forme.`, stops: 'De N5 à N1', stage: 'Nouveau', gloss: 'train' },
        kanji: { reading: 'かんじ', h3: 'Kanji', count: [n(facts.kanji), 'kanji'], short: 'Leur tracé animé, puis écrits de mémoire.', body: `${n(facts.kanji)} caractères par niveau, avec l'ordre des traits animé. Chaque lecture, chaque sens ; les lire, puis les tracer de mémoire.`, chips: ['Ordre des traits', `${n(facts.radicals)} radicaux`], stage: 'Maîtrisé', strokes: 'エキ · 14 traits', gloss: 'gare' },
        grammar: { reading: 'ぶんぽう', h3: 'Grammaire japonaise', count: [n(facts.grammar), 'points'], short: 'Une leçon chacun, avec de vraies phrases.', body: `${n(facts.grammar)} points, de N5 à N1, chacun avec sa leçon : ce à quoi le point s'accroche, ce qu'il fait, ses rivaux, et des phrases qui l'emploient vraiment.`, chips: ['Leçons en français', `${n(facts.examples)} exemples`], gloss: 'Il pleut (en ce moment).' },
      },
    },

    line: {
      kicker: 'Ta ligne',
      h2: 'Combien de temps pour apprendre le japonais ? Du premier kana au JLPT N1, à ton rythme',
      body: "Tsuji te demande d'où tu pars et combien de minutes tu as chaque jour, place ton départ et calcule ton arrivée à chaque station. Choisis un rythme :",
      rhythmsLabel: 'Minutes par jour',
      rhythm: m => `${m} min`,
      note: 'Estimation de Tsuji : un mot, un kanji ou un point nouveau par minute, en partant de zéro. Les révisions s’ajoutent au trajet.',
      plate: 'Ta ligne',
      at: m => `À ${m} min par jour`,
      kana: `${n(facts.kana)} kana`,
      here: 'tu es ici',
      start: 'départ',
      counts: l => `${n(l.words)} mots · ${n(l.kanji)} kanji · ${n(l.grammar)} points`,
      countsShort: l => `${n(l.words)} mots · ${n(l.kanji)} kanji`,
      span,
    },

    method: {
      kicker: 'La méthode',
      h2: 'La répétition espacée, sans rien régler : essaie',
      body: "Retourne la carte, puis dis comment ça s'est passé : Tsuji décide quand elle reviendra. Chaque jour, tout ce qui est dû sur toutes tes lignes t'attend dans une seule file, avec le temps qu'elle prendra.",
      day: { count: '42', unit: 'cartes · ≈ 14 min', lengthLabel: 'Longueur du trajet', lengths: ['20', '50', '100', 'Tout'], sharesLabel: 'La part de chaque ligne' },
      stamps: '月火水木金土日',
      stampsLabel: 'Six jours de trajet sur sept',
      stampsNote: 'Un tampon par jour de trajet',
      reminder: "Dans l'app mobile, un rappel à ton heure, jamais plus d'un par jour, et un widget avec le compte du jour.",
      trial: 'Essai : une révision',
      trialPos: (i, total) => `Essai · carte ${i} / ${total}`,
      flip: 'Touche pour retourner',
      flipAria: 'Retourner la carte',
      rateLabel: "Comment ça s'est passé ?",
      ratings: ['Raté', 'Presque', 'Correct', 'Facile'],
      level: 'Niv. 3',
      xp: x => `+${x} XP`,
      kinds: { kanji: 'Kanji', vocab: 'Vocabulaire', kana: 'Kana', grammar: 'Grammaire' },
      stages: { new: 'Nouveau', learning: 'En cours', mastered: 'Maîtrisé' },
      cards: [
        { meaning: 'gare', translation: 'Où est la gare ?' },
        { meaning: 'train', translation: "J'y vais en train." },
        { meaning: 'nu', translation: 'chien' },
        { meaning: 'une action en cours', translation: 'Il pleut en ce moment.' },
        { meaning: 'ami', translation: "J'attends un ami." },
      ],
      due: dueWith({ minutes: x => `${x} min`, hours: x => `${x} h`, tomorrow: 'demain', days: x => `${x} j`, weeks: x => `${x} sem.`, months: x => `${x} mois` }),
    },

    features: {
      kicker: 'Fonctionnalités',
      h2: 'Kana, kanji, grammaire, analyseur : chaque fonctionnalité en action',
      body: "Choisis une fonctionnalité : voici l'app telle qu'elle est, sans retouche.",
      tabsLabel: 'Fonctionnalités',
      devicesLabel: 'Appareil',
      devices: { phone: 'Téléphone', desk: 'Ordinateur' },
      play: name => `Lire l'extrait : ${name}`,
      items: {
        aujourdhui: { name: "Aujourd'hui", line: "Toutes tes révisions dans une seule file, avec le temps qu'elle prendra.", what: 'Le guichet du jour : les cartes dues sur toutes les lignes, puis le départ.' },
        kana: { name: 'Kana', line: 'Hiragana et katakana, son par son, puis tracés du doigt.', what: "Reconnaître un kana, l'entendre, puis le tracer." },
        vocabulaire: { name: 'Vocabulaire', line: `${n(facts.words)} mots du JLPT, glosés en français, dans les deux sens.`, what: 'Une carte retournée, notée, et la suivante qui arrive.' },
        kanji: { name: 'Kanji', line: "L'ordre des traits animé, puis le kanji tracé de mémoire.", what: 'Le tracé animé, puis le kanji écrit de mémoire.' },
        grammaire: { name: 'Grammaire', line: 'Une leçon par point, puis la phrase à compléter.', what: "La leçon d'un point, puis la phrase qui l'emploie." },
        pratique: { name: 'Lecture et dictée', line: 'De vraies phrases à lire, à écouter et à écrire, à ton niveau.', what: 'Une phrase lue, une phrase entendue, chacune vérifiée.' },
        conversation: { name: 'Conversation', line: `${n(facts.scenes)} scènes à jouer, du konbini à l'entretien d'embauche, chaque réplique dite à voix haute.`, what: 'Une commande au comptoir : la réplique entendue, puis ta réponse parmi trois.' },
        analyseur: { name: 'Analyseur', line: 'Une vidéo YouTube, une photo ou un texte, décortiqués mot à mot.', what: 'Un sous-titre YouTube découpé, sa grammaire numérotée.' },
        bibliotheque: { name: 'Vidéothèque', line: "Les vidéos YouTube déjà analysées par d'autres, rangées par genre et prêtes à étudier.", what: "Des vidéos d'exemple, puis l'une d'elles ouverte sur ses sous-titres." },
        examen: { name: 'Examen blanc', line: 'Une épreuve au format du JLPT, chronométrée et notée sur 180.', what: 'Une épreuve chronométrée, puis la note et la correction.' },
        duels: { name: 'Duels', line: 'Deux minutes de course contre un apprenant de ton niveau, ou contre un ami.', what: 'Trois choix par question, et un combo qui multiplie les points.' },
        jeux: { name: 'Jeux', line: 'Mots croisés, mot mystère, karuta, shiritori : six jeux gratuits, avec des mots du cours.', what: 'Une grille de mots croisés, remplie en kana.' },
      },
    },

    jlpt: {
      kicker: 'Examen JLPT',
      h2: 'Des examens blancs du JLPT, de N5 à N1',
      body: `Vocabulaire, grammaire, lecture et écoute, chronométrés et notés sur 180 avec les seuils de réussite officiels. Au N5, ${facts.exam.questions} questions en ${facts.exam.minutes} minutes : tu sais où tu en es avant de t'inscrire.`,
      note: "Au format officiel, notation non officielle. Aucune question copiée d'une vraie session.",
      head: 'N5 · Lecture des kanji · Question 1',
      timer: `${facts.exam.minutes - 1}:12`,
      optionsLabel: 'Choisis la lecture',
      ask: 'Choisis une lecture.',
      right: 'Juste : 駅 se lit えき.',
      wrong: 'Pas tout à fait : 駅 se lit えき.',
    },

    tools: {
      kicker: 'Les outils',
      h2: 'Un dictionnaire japonais-français et un analyseur de phrases',
      body: "Tape, photographie ou colle un lien YouTube : Tsuji découpe la phrase mot à mot et numérote sa grammaire. La photo n'est pas conservée.",
      stage: 'En cours',
      sense: '1. gare, station',
      compounds: [['駅', '員', 'えきいん', 'employé de gare'], ['駅', '前', 'えきまえ', 'devant la gare'], ['東京', '駅', 'とうきょうえき', 'gare de Tokyo']],
      intakes: ['Texte', 'Photo', 'YouTube'],
      tap: 'Touche un mot',
      translation: "J'attends un ami à la gare.",
      tokens: [
        { meaning: 'gare, station', kind: 'Nom · N5', note: 'Le lieu : il porte la particule で.' },
        { meaning: "le lieu de l'action", kind: 'Particule · point 1', note: 'Là où se passe ce que fait le verbe.' },
        { meaning: 'ami', kind: 'Nom · N5', note: "Ce qu'on attend : il porte を." },
        { meaning: "l'objet de l'action", kind: 'Particule · point 2', note: 'Ce sur quoi porte le verbe.' },
        { meaning: 'attendre', kind: 'Verbe · N5 · point 3', note: '待つ à la forme 〜ています : une action en cours.' },
      ],
      points: [['〜で', 'le lieu'], ['〜を', "l'objet"], ['〜ている', 'en cours']],
      pointsLabel: 'La grammaire de la phrase',
    },

    fare: {
      kicker: 'Tarif',
      h2: "Gratuit pendant l'accès anticipé",
      body: "Toutes les lignes, tous les exercices, l'analyseur et le dictionnaire, ouverts à tous. Un abonnement viendra plus tard pour réviser sans compter ; les kana resteront toujours gratuits.",
      promises: [
        ['Sans publicité, sans traqueur', 'Aucune revente de données. Nos statistiques ne contiennent jamais ce que tu tapes.'],
        ['Une grammaire passée au crible', "Rédigée avec l'IA, puis relue en continu par des agents IA qui y traquent les erreurs. Chaque exemple est vérifié."],
        ['Tout se lit à voix haute', 'Les kana par une voix humaine enregistrée, le reste par une voix japonaise de synthèse.'],
        ["Tes données t'appartiennent", 'Exporte ta progression en CSV, supprime ton compte en deux gestes.'],
      ],
    },

    faq: {
      kicker: 'Questions',
      h2: 'Apprendre le japonais avec Tsuji',
      // Each: the question, its answer, and the stop that shows it (its
      // key in ids), which the answer ends on (page.mjs, faq()).
      items: [
        ['Combien de temps faut-il pour apprendre le japonais ?', `Jusqu'au N5, ${span(n5At10).replace('≈ ', 'environ ')} à dix minutes par jour en partant de zéro, kana compris, selon l'estimation de Tsuji. Il te montre ta propre date d'arrivée et la recalcule quand ton rythme change.`, 'line'],
        ['Par où commencer : hiragana, katakana ou kanji ?', 'Par les hiragana puis les katakana : ils écrivent tout le reste. Tsuji te demande ce que tu sais déjà et te fait monter à la bonne station.', 'lines'],
        ["Qu'est-ce que la répétition espacée ?", "Chaque carte revient à l'intervalle où tu étais sur le point de l'oublier : quelques minutes après une erreur, des jours puis des semaines quand tu la sais. C'est ce que fait la carte d'essai plus haut.", 'method'],
        ['Tsuji est-il gratuit ?', "Oui, pendant l'accès anticipé, sans compte pour commencer. Un abonnement viendra plus tard pour réviser sans compter ; les kana resteront gratuits.", 'fare'],
        ['Tsuji remplace-t-il Anki ?', "La même répétition espacée, sans rien à configurer, avec le programme du JLPT déjà écrit. Tu peux y reprendre ta progression depuis Anki, WaniKani ou Renshuu, et ajouter tes propres cartes.", 'method'],
        ['Mes données sont-elles revendues ?', 'Non. Aucune publicité, aucun traqueur, aucune revente ; ta progression s’exporte et ton compte se supprime en deux gestes.', 'fare'],
      ],
    },

    pass: {
      h2: 'Ton pass t’attend.',
      body: 'Un trajet taillé pour toi : écris ton prénom, embarque, et Tsuji imprime ta ligne.',
      nameLabel: 'Ton prénom',
      name: 'Ton prénom',
      aria: 'Aperçu de ton pass',
      // The app's card face (src/locales: ofrCardBrand, cardFareFree, cardFree).
      brand: 'Pass',
      fare: 'Crédit du jour',
      tier: 'Free',
    },

    // The feature screens drawn where a clip is not yet filmed: each is
    // the app's own screen, in its words (the Today button, Check,
    // Explain), at phone size.
    mock: {
      depart: 'Embarquer',
      check: 'Vérifier',
      explain: 'Expliquer',
      question: (i, n) => `Question ${i} / ${n}`,
      lanes: 'Lignes du jour',
      typed: 'eki de tomodachi o matte imasu',
      field: 'En rōmaji',
      fill: 'Complète la phrase',
      subtitle: 'Sous-titre',
      strokes: n => `${n} traits`,
      readings: 'Lectures',
      traced: 'Ordre des traits',
      you: 'Toi',
      combo: '×1,5',
      clue: 'cette semaine',
      squares: k => `${k} cases`,
    },

    footer: {
      look: 'Style',
      looks: { dream: 'Lac de rêve', station: 'Gare' },
      privacy: 'Confidentialité',
      contact: 'Contact',
      credits: 'Voix : VOICEVOX Nemo · 波音リツ. Tracés des kanji : KanjiVG (CC BY-SA 3.0). JLPT est une marque de la Japan Foundation et de JEES, sans lien avec Tsuji.',
    },
    appCategory: 'EducationalApplication',
  }
}

const en = facts => {
  const n = x => EN_NUM.format(x)
  const span = ({ months, years, half }) => months != null
    ? `≈ ${months} month${months > 1 ? 's' : ''}`
    : `≈ ${years}${half ? '½' : ''} year${years > 1 || half ? 's' : ''}`
  const n5At10 = spanOf(arrivals(facts, 10)[0].days)
  return {
    lang: 'en',
    num: n,
    title: 'Learn Japanese: kana, kanji and JLPT N5 to N1 | Tsuji',
    description: 'The app to learn Japanese a little every day: kana, vocabulary, kanji and grammar reviewed at the right moment, with dictation and JLPT mock exams.',
    ogTitle: 'Tsuji — learn Japanese, from your first kana to JLPT N1',
    ogAlt: 'The name Tsuji over a lake at night, a train with lit windows passing Mount Fuji.',
    skip: 'Skip to content',
    home: 'Tsuji, home',
    ids: { lines: 'lines', line: 'your-line', method: 'method', features: 'features', jlpt: 'jlpt', tools: 'tools', fare: 'pricing', faq: 'faq', presentation: 'presentation', way: 'board' },
    next: 'Next',
    nextTo: name => `Next: ${name}`,
    terminus: 'Last stop',
    nav: [['lines', 'Learn'], ['line', 'Your line'], ['method', 'The method'], ['features', 'Features'], ['jlpt', 'JLPT exam'], ['fare', 'Pricing'], ['faq', 'FAQ']],
    navLabel: 'Sections',
    langLabel: 'Language',
    signIn: 'Sign in',
    sound: 'Sound',

    hero: {
      kicker: 'The app to learn Japanese',
      h1: 'Learn Japanese, from your first kana to JLPT N1.',
      lead: 'Every day, Tsuji brings back the cards you were about to forget, then real sentences to read, hear and write. Kana, vocabulary, kanji and grammar, from N5 to N1.',
      stations: { kana: 'Kana', vocab: 'Vocabulary', kanji: 'Kanji', grammar: 'Grammar', reading: 'Reading', honyaku: 'Translation', kakitori: 'Dictation' },
      rolls: [['あ', 'Kana'], ['電車', 'Vocabulary'], ['駅', 'Kanji'], ['〜ている', 'Grammar'], ['ア', 'Kana'],
        ['読む', 'Reading'], ['訳す', 'Translation'], ['書く', 'Dictation'], ['解析', 'Analyser'], ['模試', 'Mock exam']],
      tagline: 'A ride cut to fit you.',
      cue: 'Explore',
      watch: 'Watch the overview',
      note: ({ appStore, googlePlay }) => appStore && googlePlay
        ? 'Free during early access · iPhone, Android and the web'
        : googlePlay
          ? 'Free during early access · Android and the web, soon on iPhone'
          : 'Free during early access · in your browser, soon on iPhone and Android',
    },
    board: 'Board',
    boardSub: 'Free · no account',
    boardAria: 'Board: free, no account, in your browser',
    badges: {
      appStore: ['Download on the', 'App Store'],
      googlePlay: ['Get it on', 'Google Play'],
      soon: { appStore: 'Coming to the', googlePlay: 'Coming to' },
    },

    figuresLabel: 'Tsuji in figures',
    figures: [
      [n(facts.words), 'words, N5 to N1'],
      [n(facts.kanji), 'kanji and their strokes'],
      [n(facts.grammar), 'grammar points'],
      ['N5 → N1', 'all five JLPT levels'],
      ['7', 'ways to practise'],
    ],

    presentation: {
      kicker: 'Overview',
      h2: 'All of Tsuji in 90 seconds',
      body: 'From your first kana to the mock exam: the app in one film, with French and English subtitles.',
      play: 'Play the Tsuji overview',
      chapters: ['Today', 'Kana and kanji', 'Grammar', 'Practice', 'Analyser', 'Mock exam'],
      chaptersLabel: 'Chapters',
      captions: 'Subtitles',
      videoName: 'Tsuji, the overview',
      videoDescription: "Tsuji in a minute and a half: the day's ride, kana and kanji, grammar, practice, the analyser and the JLPT mock exam.",
    },

    lines: {
      kicker: 'Learn',
      h2: 'Hiragana, vocabulary, kanji and Japanese grammar: four lines, N5 to N1',
      body: 'Each line stops at every JLPT level. You board at the right station; Tsuji paces the new cards and tells you when you reach the next.',
      plates: {
        kana: { reading: 'かな', h3: 'Hiragana and katakana', count: [n(facts.kana), 'kana'], short: 'Heard, recognised, then written by hand.', body: 'Sound by sound, every kana read by a recorded voice. Recognise them first, then write them by hand: the ground everything else stands on.', chips: ['Hiragana', 'Katakana'], stage: 'Learning', gloss: 'a' },
        vocab: { reading: 'ごい', h3: 'JLPT vocabulary', count: [n(facts.words), 'words'], short: 'By level, frequency or theme.', body: `All ${n(facts.words)} words of the syllabus, by level, by frequency or by theme, each with its meaning in English. From the form to the meaning, then back.`, stops: 'N5 to N1', stage: 'New', gloss: 'train' },
        kanji: { reading: 'かんじ', h3: 'Kanji', count: [n(facts.kanji), 'kanji'], short: 'Animated strokes, then written from memory.', body: `${n(facts.kanji)} characters by level, with animated stroke order. Every reading, every meaning; read them, then write them from memory.`, chips: ['Stroke order', `${n(facts.radicals)} radicals`], stage: 'Mastered', strokes: 'エキ · 14 strokes', gloss: 'station' },
        grammar: { reading: 'ぶんぽう', h3: 'Japanese grammar', count: [n(facts.grammar), 'points'], short: 'A lesson each, with real sentences.', body: `${n(facts.grammar)} points, N5 to N1, each with its lesson: what the point attaches to, what it does, its rivals, and sentences that really use it.`, chips: ['Lessons in English', `${n(facts.examples)} examples`], gloss: "It's raining (right now)." },
      },
    },

    line: {
      kicker: 'Your line',
      h2: 'How long does it take to learn Japanese? From your first kana to JLPT N1, at your pace',
      body: 'Tsuji asks where you start and how many minutes you have each day, then places your departure and works out your arrival at every station. Pick a pace:',
      rhythmsLabel: 'Minutes a day',
      rhythm: m => `${m} min`,
      note: "Tsuji's estimate: one new word, kanji or point a minute, from zero. Reviews ride along.",
      plate: 'Your line',
      at: m => `At ${m} min a day`,
      kana: `${n(facts.kana)} kana`,
      here: 'you are here',
      start: 'start',
      counts: l => `${n(l.words)} words · ${n(l.kanji)} kanji · ${n(l.grammar)} points`,
      countsShort: l => `${n(l.words)} words · ${n(l.kanji)} kanji`,
      span,
    },

    method: {
      kicker: 'The method',
      h2: 'Spaced repetition, nothing to set up: try it',
      body: 'Flip the card, then say how it went: Tsuji decides when it comes back. Every day, everything due on all your lines waits in a single queue, with the time it will take.',
      day: { count: '42', unit: 'cards · ≈ 14 min', lengthLabel: 'Length of the ride', lengths: ['20', '50', '100', 'All'], sharesLabel: "Each line's share" },
      stamps: '月火水木金土日',
      stampsLabel: 'Six days of riding out of seven',
      stampsNote: 'A stamp for every day you ride',
      reminder: 'In the mobile app, a reminder at your hour, never more than one a day, and a widget with the day’s count.',
      trial: 'Try it: one review',
      trialPos: (i, total) => `Try it · card ${i} / ${total}`,
      flip: 'Tap to flip',
      flipAria: 'Flip the card',
      rateLabel: 'How did it go?',
      ratings: ['Missed', 'Almost', 'Correct', 'Easy'],
      level: 'Lv. 3',
      xp: x => `+${x} XP`,
      kinds: { kanji: 'Kanji', vocab: 'Vocabulary', kana: 'Kana', grammar: 'Grammar' },
      stages: { new: 'New', learning: 'Learning', mastered: 'Mastered' },
      cards: [
        { meaning: 'station', translation: 'Where is the station?' },
        { meaning: 'train', translation: "I'm going by train." },
        { meaning: 'nu', translation: 'dog' },
        { meaning: 'an action in progress', translation: "It's raining right now." },
        { meaning: 'friend', translation: "I'm waiting for a friend." },
      ],
      due: dueWith({ minutes: x => `${x} min`, hours: x => `${x} h`, tomorrow: 'tomorrow', days: x => `${x} d`, weeks: x => `${x} wk`, months: x => `${x} mo` }),
    },

    features: {
      kicker: 'Features',
      h2: 'Kana, kanji, grammar, the analyser: every feature in action',
      body: 'Pick a feature: this is the app as it is, unedited.',
      tabsLabel: 'Features',
      devicesLabel: 'Device',
      devices: { phone: 'Phone', desk: 'Computer' },
      play: name => `Play the clip: ${name}`,
      items: {
        aujourdhui: { name: 'Today', line: 'All your reviews in a single queue, with the time it will take.', what: "The day's gate: the cards due on every line, then departure." },
        kana: { name: 'Kana', line: 'Hiragana and katakana, sound by sound, then traced with a finger.', what: 'Recognise a kana, hear it, then trace it.' },
        vocabulaire: { name: 'Vocabulary', line: `${n(facts.words)} JLPT words, glossed, in both directions.`, what: 'A card flipped, rated, and the next one arriving.' },
        kanji: { name: 'Kanji', line: 'Animated stroke order, then the kanji written from memory.', what: 'The strokes animated, then the kanji written from memory.' },
        grammaire: { name: 'Grammar', line: 'A lesson per point, then the sentence to complete.', what: 'The lesson for a point, then the sentence that uses it.' },
        pratique: { name: 'Reading and dictation', line: 'Real sentences to read, hear and write, at your level.', what: 'A sentence read, a sentence heard, each one checked.' },
        conversation: { name: 'Conversation', line: `${n(facts.scenes)} scenes to act out, from the konbini to the job interview, every line said out loud.`, what: 'An order at the counter: hear the line, then pick your reply from three.' },
        analyseur: { name: 'Analyser', line: 'A YouTube video, a photo or a text, taken apart word by word.', what: 'A YouTube subtitle taken apart, its grammar numbered.' },
        bibliotheque: { name: 'Video library', line: 'YouTube videos other learners have already analysed, sorted by kind and ready to study.', what: 'Sample videos, then one of them opened on its subtitles.' },
        examen: { name: 'Mock exam', line: 'A paper in the JLPT format, timed and scored out of 180.', what: 'A timed paper, then the score and the answers.' },
        duels: { name: 'Duels', line: 'A two-minute race against a learner at your level, or against a friend.', what: 'Three choices a question, and a combo that multiplies your points.' },
        jeux: { name: 'Games', line: 'Crossword, mystery word, karuta, shiritori: six free games, played with words from the course.', what: 'A crossword grid, filled in with kana.' },
      },
    },

    jlpt: {
      kicker: 'JLPT exam',
      h2: 'JLPT mock exams, N5 to N1',
      body: `Vocabulary, grammar, reading and listening, timed and scored out of 180 against the official pass marks. At N5, ${facts.exam.questions} questions in ${facts.exam.minutes} minutes: you know where you stand before you register.`,
      note: 'Official format, unofficial scoring. No question copied from a real session.',
      head: 'N5 · Kanji reading · Question 1',
      timer: `${facts.exam.minutes - 1}:12`,
      optionsLabel: 'Pick the reading',
      ask: 'Pick a reading.',
      right: 'Right: 駅 reads えき.',
      wrong: 'Not quite: 駅 reads えき.',
    },

    tools: {
      kicker: 'The tools',
      h2: 'A Japanese dictionary and a sentence analyser',
      body: 'Type, photograph or paste a YouTube link: Tsuji takes the sentence apart word by word and numbers its grammar. The photo is not kept.',
      stage: 'Learning',
      sense: '1. station',
      compounds: [['駅', '員', 'えきいん', 'station attendant'], ['駅', '前', 'えきまえ', 'in front of the station'], ['東京', '駅', 'とうきょうえき', 'Tokyo Station']],
      intakes: ['Text', 'Photo', 'YouTube'],
      tap: 'Tap a word',
      translation: "I'm waiting for a friend at the station.",
      tokens: [
        { meaning: 'station', kind: 'Noun · N5', note: 'The place: it carries the particle で.' },
        { meaning: 'the place of the action', kind: 'Particle · point 1', note: 'Where what the verb does happens.' },
        { meaning: 'friend', kind: 'Noun · N5', note: 'Who is waited for: it carries を.' },
        { meaning: 'the object of the action', kind: 'Particle · point 2', note: 'What the verb acts on.' },
        { meaning: 'to wait', kind: 'Verb · N5 · point 3', note: '待つ in the 〜ています form: an action in progress.' },
      ],
      points: [['〜で', 'the place'], ['〜を', 'the object'], ['〜ている', 'in progress']],
      pointsLabel: "The sentence's grammar",
    },

    fare: {
      kicker: 'Pricing',
      h2: 'Free during early access',
      body: 'Every line, every exercise, the analyser and the dictionary, open to all. A subscription will come later for unlimited reviews; the kana will always stay free.',
      promises: [
        ['No ads, no trackers', 'No sale of data. Our statistics never contain what you type.'],
        ['Grammar under constant review', 'Drafted with AI, then reviewed continually by AI agents that hunt for its errors. Every example is checked.'],
        ['Everything read aloud', 'The kana by a recorded human voice, the rest by a synthesised Japanese voice.'],
        ['Your data is yours', 'Export your progress as CSV, delete your account in two taps.'],
      ],
    },

    faq: {
      kicker: 'Questions',
      h2: 'Learning Japanese with Tsuji',
      items: [
        ['How long does it take to learn Japanese?', `To N5, ${span(n5At10).replace('≈ ', 'about ')} at ten minutes a day from zero, kana included, by Tsuji's estimate. It shows you your own arrival date and works it out again when your pace changes.`, 'line'],
        ['Where to start: hiragana, katakana or kanji?', 'With hiragana, then katakana: they write everything else. Tsuji asks what you already know and boards you at the right station.', 'lines'],
        ['What is spaced repetition?', "Each card comes back at the interval where you were about to forget it: minutes after a miss, days then weeks once you know it. It is what the trial card above does.", 'method'],
        ['Is Tsuji free?', 'Yes, during early access, with no account needed to start. A subscription will come later for unlimited reviews; the kana will stay free.', 'fare'],
        ['Does Tsuji replace Anki?', 'The same spaced repetition, with nothing to configure and the JLPT syllabus already written. You can bring your progress over from Anki, WaniKani or Renshuu, and add cards of your own.', 'method'],
        ['Is my data sold?', 'No. No ads, no trackers, no sale of data; your progress exports and your account deletes in two taps.', 'fare'],
      ],
    },

    pass: {
      h2: 'Your pass is waiting.',
      body: 'A ride cut to fit you: write your first name, board, and Tsuji prints your line.',
      nameLabel: 'Your first name',
      name: 'Your name',
      aria: 'Preview of your pass',
      // The app's card face (src/locales: ofrCardBrand, cardFareFree, cardFree).
      brand: 'Pass',
      fare: 'Daily credits',
      tier: 'Free',
    },

    mock: {
      depart: 'Depart',
      check: 'Check',
      explain: 'Explain',
      question: (i, n) => `Question ${i} / ${n}`,
      lanes: "Today's lines",
      typed: 'eki de tomodachi o matte imasu',
      field: 'In rōmaji',
      fill: 'Complete the sentence',
      subtitle: 'Subtitle',
      strokes: n => `${n} strokes`,
      readings: 'Readings',
      traced: 'Stroke order',
      you: 'You',
      combo: '×1.5',
      clue: 'this week',
      squares: k => `${k} squares`,
    },

    footer: {
      look: 'Style',
      looks: { dream: 'Dream lake', station: 'Station' },
      privacy: 'Privacy',
      contact: 'Contact',
      credits: 'Voices: VOICEVOX Nemo · 波音リツ. Kanji strokes: KanjiVG (CC BY-SA 3.0). JLPT is a trademark of the Japan Foundation and JEES, not affiliated with Tsuji.',
    },
    appCategory: 'EducationalApplication',
  }
}

const es = facts => {
  const n = x => ES_NUM.format(x)
  const span = ({ months, years, half }) => months != null
    ? `≈ ${months} mes${months > 1 ? 'es' : ''}`
    : `≈ ${years}${half ? '½' : ''} año${years > 1 || half ? 's' : ''}`
  const n5At10 = spanOf(arrivals(facts, 10)[0].days)
  return {
    lang: 'es',
    num: n,
    title: 'Aprender japonés: kana, kanji y JLPT del N5 al N1 | Tsuji',
    description: 'La app para aprender japonés un poco cada día: kana, vocabulario, kanji y gramática repasados en el momento justo, con dictados y exámenes de prueba del JLPT.',
    ogTitle: 'Tsuji — aprender japonés, del primer kana al JLPT N1',
    ogAlt: 'El nombre Tsuji sobre un lago de noche, un tren con las ventanas encendidas pasando ante el monte Fuji.',
    skip: 'Saltar al contenido',
    home: 'Tsuji, inicio',
    ids: { lines: 'lines', line: 'your-line', method: 'method', features: 'features', jlpt: 'jlpt', tools: 'tools', fare: 'pricing', faq: 'faq', presentation: 'presentation', way: 'board' },
    next: 'Siguiente',
    nextTo: name => `Siguiente: ${name}`,
    terminus: 'Última parada',
    nav: [['lines', 'Aprender'], ['line', 'Tu línea'], ['method', 'El método'], ['features', 'Funciones'], ['jlpt', 'Examen JLPT'], ['fare', 'Precio'], ['faq', 'Preguntas']],
    navLabel: 'Secciones',
    langLabel: 'Idioma',
    signIn: 'Iniciar sesión',
    sound: 'Sonido',

    hero: {
      kicker: 'La app para aprender japonés',
      h1: 'Aprender japonés, del primer kana al JLPT N1.',
      lead: 'Cada día, Tsuji te trae las tarjetas que estabas a punto de olvidar y, después, frases reales para leer, escuchar y escribir. Kana, vocabulario, kanji y gramática, del N5 al N1.',
      stations: { kana: 'Kana', vocab: 'Vocabulario', kanji: 'Kanji', grammar: 'Gramática', reading: 'Lectura', honyaku: 'Traducción', kakitori: 'Dictado' },
      rolls: [['あ', 'Kana'], ['電車', 'Vocabulario'], ['駅', 'Kanji'], ['〜ている', 'Gramática'], ['ア', 'Kana'],
        ['読む', 'Lectura'], ['訳す', 'Traducción'], ['書く', 'Dictado'], ['解析', 'Analizador'], ['模試', 'Examen de prueba']],
      tagline: 'Un trayecto hecho a tu medida.',
      cue: 'Descubrir',
      watch: 'Ver la presentación',
      // Its first part is fare.h2, word for word (page.mjs, fare()).
      note: ({ appStore, googlePlay }) => appStore && googlePlay
        ? 'Gratis durante el acceso anticipado · en iPhone, Android y el navegador'
        : googlePlay
          ? 'Gratis durante el acceso anticipado · en Android y el navegador, pronto en iPhone'
          : 'Gratis durante el acceso anticipado · en tu navegador, pronto en iPhone y Android',
    },
    board: 'Embarcar',
    boardSub: 'Gratis · sin cuenta',
    boardAria: 'Embarcar: gratis, sin cuenta, en tu navegador',
    badges: {
      appStore: ['Descárgalo en el', 'App Store'],
      googlePlay: ['Disponible en', 'Google Play'],
      soon: { appStore: 'Próximamente en el', googlePlay: 'Próximamente en' },
    },

    figuresLabel: 'Tsuji en cifras',
    figures: [
      [n(facts.words), 'palabras, del N5 al N1'],
      [n(facts.kanji), 'kanji y sus trazos'],
      [n(facts.grammar), 'puntos de gramática'],
      ['N5 → N1', 'los cinco niveles del JLPT'],
      ['7', 'formas de practicar'],
    ],

    presentation: {
      kicker: 'Presentación',
      h2: 'Todo Tsuji en 90 segundos',
      body: 'Del primer kana al examen de prueba: la app en un solo video, con subtítulos en francés e inglés.',
      play: 'Reproducir la presentación de Tsuji',
      chapters: ['Hoy', 'Kana y kanji', 'Gramática', 'Práctica', 'Analizador', 'Examen de prueba'],
      chaptersLabel: 'Capítulos',
      captions: 'Subtítulos',
      videoName: 'Tsuji, la presentación',
      videoDescription: 'Tsuji en un minuto y medio: el trayecto del día, los kana y los kanji, la gramática, la práctica, el analizador y el examen de prueba del JLPT.',
    },

    lines: {
      kicker: 'Aprender',
      h2: 'Hiragana, vocabulario, kanji y gramática japonesa: cuatro líneas, del N5 al N1',
      body: 'Cada línea tiene parada en cada nivel del JLPT. Subes en la estación que te corresponde; Tsuji dosifica las tarjetas nuevas y te avisa cuando llegas a la siguiente.',
      plates: {
        kana: { reading: 'かな', h3: 'Hiragana y katakana', count: [n(facts.kana), 'kana'], short: 'Escuchados, reconocidos y escritos a mano.', body: 'Sonido a sonido, cada kana con una voz grabada. Primero los reconoces, luego los escribes a mano: la base sobre la que se apoya todo lo demás.', chips: ['Hiragana', 'Katakana'], stage: 'En curso', gloss: 'a' },
        vocab: { reading: 'ごい', h3: 'Vocabulario del JLPT', count: [n(facts.words), 'palabras'], short: 'Por nivel, frecuencia o tema.', body: `Las ${n(facts.words)} palabras del temario, por nivel, por frecuencia o por tema, todas con su significado en español. De la forma al significado y del significado a la forma.`, stops: 'Del N5 al N1', stage: 'Nuevo', gloss: 'tren' },
        kanji: { reading: 'かんじ', h3: 'Kanji', count: [n(facts.kanji), 'kanji'], short: 'Su trazo animado, luego escritos de memoria.', body: `${n(facts.kanji)} caracteres por nivel, con el orden de trazos animado. Cada lectura, cada significado; primero los lees y luego los trazas de memoria.`, chips: ['Orden de trazos', `${n(facts.radicals)} radicales`], stage: 'Dominado', strokes: 'エキ · 14 trazos', gloss: 'estación' },
        grammar: { reading: 'ぶんぽう', h3: 'Gramática japonesa', count: [n(facts.grammar), 'puntos'], short: 'Una lección cada uno, con frases reales.', body: `${n(facts.grammar)} puntos, del N5 al N1, cada uno con su lección: a qué se une, qué hace, con qué no confundirlo y frases que lo usan de verdad.`, chips: ['Lecciones en español', `${n(facts.examples)} ejemplos`], gloss: 'Está lloviendo (ahora mismo).' },
      },
    },

    line: {
      kicker: 'Tu línea',
      h2: '¿Cuánto tiempo se tarda en aprender japonés? Del primer kana al JLPT N1, a tu ritmo',
      body: 'Tsuji te pregunta desde dónde partes y cuántos minutos tienes cada día, sitúa tu salida y calcula tu llegada a cada estación. Elige un ritmo:',
      rhythmsLabel: 'Minutos al día',
      rhythm: m => `${m} min`,
      note: 'Estimación de Tsuji: una palabra, un kanji o un punto nuevo por minuto, partiendo de cero. Los repasos se suman al trayecto.',
      plate: 'Tu línea',
      at: m => `A ${m} min al día`,
      kana: `${n(facts.kana)} kana`,
      here: 'estás aquí',
      start: 'salida',
      counts: l => `${n(l.words)} palabras · ${n(l.kanji)} kanji · ${n(l.grammar)} puntos`,
      countsShort: l => `${n(l.words)} palabras · ${n(l.kanji)} kanji`,
      span,
    },

    method: {
      kicker: 'El método',
      h2: 'Repetición espaciada sin configurar nada: pruébala',
      body: 'Dale la vuelta a la tarjeta y di cómo te fue: Tsuji decide cuándo vuelve. Cada día, todo lo pendiente de todas tus líneas te espera en una sola cola, con el tiempo que te llevará.',
      day: { count: '42', unit: 'tarjetas · ≈ 14 min', lengthLabel: 'Duración del trayecto', lengths: ['20', '50', '100', 'Todas'], sharesLabel: 'La parte de cada línea' },
      stamps: '月火水木金土日',
      stampsLabel: 'Seis días de trayecto de cada siete',
      stampsNote: 'Un sello por cada día de trayecto',
      reminder: 'En la app móvil, un recordatorio a la hora que elijas, nunca más de uno al día, y un widget con el recuento del día.',
      trial: 'Pruébalo: un repaso',
      trialPos: (i, total) => `Prueba · tarjeta ${i} / ${total}`,
      flip: 'Toca para dar la vuelta',
      flipAria: 'Dar la vuelta a la tarjeta',
      rateLabel: '¿Cómo te fue?',
      ratings: ['Fallado', 'Casi', 'Correcto', 'Fácil'],
      level: 'Nv. 3',
      xp: x => `+${x} XP`,
      kinds: { kanji: 'Kanji', vocab: 'Vocabulario', kana: 'Kana', grammar: 'Gramática' },
      stages: { new: 'Nuevo', learning: 'En curso', mastered: 'Dominado' },
      cards: [
        { meaning: 'estación', translation: '¿Dónde está la estación?' },
        { meaning: 'tren', translation: 'Voy en tren.' },
        { meaning: 'nu', translation: 'perro' },
        { meaning: 'una acción en curso', translation: 'Está lloviendo ahora mismo.' },
        { meaning: 'amigo', translation: 'Estoy esperando a un amigo.' },
      ],
      due: dueWith({ minutes: x => `${x} min`, hours: x => `${x} h`, tomorrow: 'mañana', days: x => `${x} d`, weeks: x => `${x} sem.`, months: x => `${x} mes${x > 1 ? 'es' : ''}` }),
    },

    features: {
      kicker: 'Funciones',
      h2: 'Kana, kanji, gramática, analizador: cada función en acción',
      body: 'Elige una función: esta es la app tal como es, sin editar.',
      tabsLabel: 'Funciones',
      devicesLabel: 'Dispositivo',
      devices: { phone: 'Teléfono', desk: 'Computadora' },
      play: name => `Ver el video: ${name}`,
      items: {
        aujourdhui: { name: 'Hoy', line: 'Todos tus repasos en una sola cola, con el tiempo que te llevará.', what: 'El torniquete del día: las tarjetas pendientes de todas las líneas y, luego, la salida.' },
        kana: { name: 'Kana', line: 'Hiragana y katakana, sonido a sonido, y luego trazados con el dedo.', what: 'Reconocer un kana, oírlo y luego trazarlo.' },
        vocabulaire: { name: 'Vocabulario', line: `${n(facts.words)} palabras del JLPT, con su significado en español, en ambos sentidos.`, what: 'Una tarjeta volteada y calificada, y la siguiente que llega.' },
        kanji: { name: 'Kanji', line: 'El orden de trazos animado y luego el kanji trazado de memoria.', what: 'Los trazos animados y luego el kanji escrito de memoria.' },
        grammaire: { name: 'Gramática', line: 'Una lección por punto y luego la frase que hay que completar.', what: 'La lección de un punto y luego la frase que lo usa.' },
        pratique: { name: 'Lectura y dictado', line: 'Frases reales para leer, escuchar y escribir, a tu nivel.', what: 'Una frase leída, otra escuchada, y cada una corregida.' },
        conversation: { name: 'Conversación', line: `${n(facts.scenes)} escenas para interpretar, del konbini a la entrevista de trabajo, con cada frase en voz alta.`, what: 'Un pedido en la barra: oyes la frase y eliges tu respuesta entre tres.' },
        analyseur: { name: 'Analizador', line: 'Un video de YouTube, una foto o un texto, desglosados palabra por palabra.', what: 'Un subtítulo de YouTube desglosado, con su gramática numerada.' },
        bibliotheque: { name: 'Videoteca', line: 'Los videos de YouTube que otros ya analizaron, ordenados por tipo y listos para estudiar.', what: 'Videos de ejemplo y, luego, uno abierto en sus subtítulos.' },
        examen: { name: 'Examen de prueba', line: 'Un examen con el formato del JLPT, cronometrado y puntuado sobre 180.', what: 'Un examen cronometrado y, después, la nota y la corrección.' },
        duels: { name: 'Duelos', line: 'Dos minutos de carrera contra alguien de tu nivel o contra un amigo.', what: 'Tres opciones por pregunta y un combo que multiplica los puntos.' },
        jeux: { name: 'Juegos', line: 'Crucigrama, palabra misteriosa, karuta, shiritori: seis juegos gratis con palabras del curso.', what: 'Un crucigrama que se completa en kana.' },
      },
    },

    jlpt: {
      kicker: 'Examen JLPT',
      h2: 'Exámenes de prueba del JLPT, del N5 al N1',
      body: `Vocabulario, gramática, lectura y comprensión auditiva, cronometrados y puntuados sobre 180 con los mínimos oficiales para aprobar. En el N5, ${facts.exam.questions} preguntas en ${facts.exam.minutes} minutos: sabes en qué punto estás antes de inscribirte.`,
      note: 'Formato oficial, puntuación no oficial. Ninguna pregunta está copiada de un examen real.',
      head: 'N5 · Lectura de kanji · Pregunta 1',
      timer: `${facts.exam.minutes - 1}:12`,
      optionsLabel: 'Elige la lectura',
      ask: 'Elige una lectura.',
      right: 'Correcto: 駅 se lee えき.',
      wrong: 'No del todo: 駅 se lee えき.',
    },

    tools: {
      kicker: 'Herramientas',
      h2: 'Un diccionario de japonés y un analizador de frases',
      body: 'Escribe, fotografía o pega un enlace de YouTube: Tsuji desglosa la frase palabra por palabra y numera su gramática. La foto no se guarda.',
      stage: 'En curso',
      sense: '1. estación',
      compounds: [['駅', '員', 'えきいん', 'empleado de estación'], ['駅', '前', 'えきまえ', 'delante de la estación'], ['東京', '駅', 'とうきょうえき', 'estación de Tokio']],
      intakes: ['Texto', 'Foto', 'YouTube'],
      tap: 'Toca una palabra',
      translation: 'Estoy esperando a un amigo en la estación.',
      tokens: [
        { meaning: 'estación', kind: 'Sustantivo · N5', note: 'El lugar: lleva la partícula で.' },
        { meaning: 'el lugar de la acción', kind: 'Partícula · punto 1', note: 'Donde ocurre lo que hace el verbo.' },
        { meaning: 'amigo', kind: 'Sustantivo · N5', note: 'A quien se espera: lleva を.' },
        { meaning: 'el objeto de la acción', kind: 'Partícula · punto 2', note: 'Aquello sobre lo que actúa el verbo.' },
        { meaning: 'esperar', kind: 'Verbo · N5 · punto 3', note: '待つ en la forma 〜ています: una acción en curso.' },
      ],
      points: [['〜で', 'el lugar'], ['〜を', 'el objeto'], ['〜ている', 'en curso']],
      pointsLabel: 'La gramática de la frase',
    },

    fare: {
      kicker: 'Precio',
      h2: 'Gratis durante el acceso anticipado',
      // Its first sentence is the ticket, the rest its stub (page.mjs, fare()).
      body: 'Todas las líneas, todos los ejercicios, el analizador y el diccionario, abiertos a todo el mundo. Más adelante llegará una suscripción para repasar sin límite; los kana seguirán siendo gratis para siempre.',
      promises: [
        ['Sin anuncios ni rastreadores', 'No vendemos datos. Nuestras estadísticas nunca contienen lo que escribes.'],
        ['Una gramática revisada con lupa', 'Redactada con IA y luego releída sin pausa por agentes de IA que buscan sus errores. Cada ejemplo se comprueba.'],
        ['Todo se lee en voz alta', 'Los kana, con una voz humana grabada; el resto, con una voz japonesa sintética.'],
        ['Tus datos son tuyos', 'Exporta tu progreso en CSV o borra tu cuenta en dos toques.'],
      ],
    },

    faq: {
      kicker: 'Preguntas',
      h2: 'Aprender japonés con Tsuji',
      items: [
        ['¿Cuánto tiempo se tarda en aprender japonés?', `Hasta el N5, ${span(n5At10).replace('≈ ', 'alrededor de ')} a diez minutos al día partiendo de cero, kana incluidos, según la estimación de Tsuji. Te muestra tu propia fecha de llegada y la recalcula si cambias de ritmo.`, 'line'],
        ['¿Por dónde empezar: hiragana, katakana o kanji?', 'Por los hiragana y luego los katakana: con ellos se escribe todo lo demás. Tsuji te pregunta qué sabes ya y te hace subir en la estación que te corresponde.', 'lines'],
        ['¿Qué es la repetición espaciada?', 'Cada tarjeta vuelve justo cuando estabas a punto de olvidarla: a los pocos minutos si fallas, a los días y luego a las semanas cuando ya te la sabes. Es lo que hace la tarjeta de prueba de más arriba.', 'method'],
        ['¿Es gratis Tsuji?', 'Sí, durante el acceso anticipado, y sin cuenta para empezar. Más adelante llegará una suscripción para repasar sin límite; los kana seguirán siendo gratis.', 'fare'],
        ['¿Tsuji sustituye a Anki?', 'La misma repetición espaciada, sin nada que configurar y con el temario del JLPT ya escrito. Puedes traer tu progreso de Anki, WaniKani o Renshuu y sumar tus propias tarjetas.', 'method'],
        ['¿Venden mis datos?', 'No. Ni anuncios, ni rastreadores, ni venta de datos; tu progreso se exporta y tu cuenta se borra en dos toques.', 'fare'],
      ],
    },

    pass: {
      h2: 'Tu pase te espera.',
      body: 'Un trayecto hecho a tu medida: escribe tu nombre, embarca y Tsuji imprime tu línea.',
      nameLabel: 'Tu nombre',
      name: 'Tu nombre',
      aria: 'Vista previa de tu pase',
      // The app's card face (src/locales/es: ofrCardBrand, cardFareFree, cardFree).
      brand: 'Pase',
      fare: 'Créditos diarios',
      tier: 'Gratis',
    },

    mock: {
      depart: 'Embarcar',
      check: 'Comprobar',
      explain: 'Explicar',
      question: (i, n) => `Pregunta ${i} / ${n}`,
      lanes: 'Líneas de hoy',
      typed: 'eki de tomodachi o matte imasu',
      field: 'En rōmaji',
      fill: 'Completa la frase',
      subtitle: 'Subtítulo',
      strokes: n => `${n} trazos`,
      readings: 'Lecturas',
      traced: 'Orden de trazos',
      you: 'Tú',
      combo: '×1.5',
      clue: 'esta semana',
      squares: k => `${k} casillas`,
    },

    footer: {
      look: 'Estilo',
      looks: { dream: 'Lago de ensueño', station: 'Estación' },
      privacy: 'Privacidad',
      contact: 'Contacto',
      credits: 'Voces: VOICEVOX Nemo · 波音リツ. Trazos de los kanji: KanjiVG (CC BY-SA 3.0). JLPT es una marca de la Japan Foundation y de JEES, sin relación con Tsuji.',
    },
    appCategory: 'EducationalApplication',
  }
}

export const STRINGS = { fr, en, es }
