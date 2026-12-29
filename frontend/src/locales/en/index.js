// ── App / Auth ────────────────────────────────────────────
const auth = {
  appTitle:          '辻',
  learnJapanese:     'Learn Japanese',
  appDesc:           'Spaced repetition (SM-2) · Hiragana · Katakana · JLPT Vocabulary',
  login:             'Login',
  signup:            'Sign up',
  email:             'Email',
  password:          'Password',
  loginBtn:          'Log in',
  signupBtn:         'Sign up',
  signupSuccess:     'Check your email to confirm your account.',
  signOut:           'Sign out',
  usernameInvalid:   'Username must be 3-20 characters (letters, numbers, underscore).',
  usernameTaken:     'This username is already taken.',
  usernameRefused:   'This username is not allowed.',
  // 改札 — sign-in refusals, named by their code (lib/authErrors.js)
  // rather than by Supabase's English sentence (plan 215). The ones the
  // guest claim shares (address taken, weak password, too many tries)
  // say the claim* lines.
  authBadCredentials:    'Wrong email address or password.',
  authEmailNotConfirmed: 'Confirm your address first: the link is in your inbox.',
  authEmailInvalid:      'That email address is not valid. Check it, or try another one.',
  authCheckFields:       'Check your email address and your password.',
  authSignupDisabled:    'Sign-ups are closed for now.',
  authLinkExpired:       'This link has expired or was already used. Try signing in; if that fails, start again to get a new one.',
  // A sign-in link (plan 247): a card kept by a link has no password, and
  // a forgotten password finds its door here.
  authLinkSend:          'Email me a sign-in link',
  authLinkSent:          (email) => `Link sent to ${email}. Open it on this device.`,
  authLinkNoAccount:     'No card is kept at that address.',
  authLinkNeedsEmail:    'Type your address, then ask for the link.',
}

// ── Landing screen ────────────────────────────────────────
// Shown to signed-out visitors before AuthScreen. landingCta is
// reused for both the hero button and the closing footer button
// rather than duplicated under a second key.
const landing = {
}

// ── Navigation ────────────────────────────────────────────
// These used to carry their own glyph baked into the string (e.g.
// save: '✓ Save') — the glyph is now a real <Icon/> rendered by
// whatever button shows the label, not text, so every language gets
// the same icon instead of a font-dependent character.
const nav = {
  menu:              'Menu',
  back:              'Back',
  skipToContent:     'Skip to content',
  cancel:            'Cancel',
  save:              'Save',
  delete:            'Delete',
  edit:              'Edit',
  close:             'Close',
  loading:           'Loading…',
  waitingServer:     'Waking the server…',
  errorTitle:        'That didn’t work',
  errorHint:         'Check your connection — your progress is safe.',
  // The two refusals a session has a line of its own for
  // (components/study/SessionError.jsx): a pass the server no longer
  // recognises, a deck that is no longer there. Everything else says
  // errorHint.
  sessionExpired:    'Your session has expired. Sign in again to carry on — your progress is safe.',
  deckGone:          'This deck is no longer on your shelf.',
  // ── The chrome (plan 068): the five gates and the HUD ──
  tabLearn:          'Learn',
  tabPractice:       'Practice',
  tabToday:          'Today',
  tabDictionary:     'Dictionary',
  tabProfile:        'Profile',
  tabBarLabel:       'Sections',
  // The desk rail's second list (plan 269): the analyser, the library,
  // the statistics and the settings, as places beside the gates.
  deskPlacesLabel:   'Places',
  hudStatusLabel:    'Goal status',
  hudOffline:        'Offline',
  // With no connection (plan 374): the days the device holds, and for a
  // moment after it what went up.
  hudOfflineDays:    n => `Offline · ${n} day${n === 1 ? '' : 's'}`,
  hudBack:           n => `Back online · ${n} answer${n === 1 ? '' : 's'} sent`,
  // A door that needs a connection, pressed, and the page behind it.
  shutLine:          (name, many) => `${name} ${many ? 'come' : 'comes'} back with the connection.`,
  shutNames: {
    board: 'The leaderboard',
    catalogue: 'The rest of the dictionary',
    exam: 'The mock exam',
    reading: 'Reading practice',
    comprehension: 'Reading comprehension',
    translation: 'Translation',
    dictation: 'Dictation',
    composition: 'Composition',
    conversation: 'Conversation',
    speaking: 'Speaking',
    drill: 'The kanji drill',
    duels: 'The duels',
    decks: 'Your decks',
    library: 'The library',
    basics: 'The basics',
    analyzer: 'The analyzer',
    tiers: 'Frequency',
    themes: 'The themes',
    radicals: 'The radicals',
  },
  hudDays:           (n) => `${n}d`,
  // The HUD's goal door says the drift in full (plan 361).
  hudAhead:          (n) => `${n} ${n === 1 ? 'day' : 'days'} ahead`,
  hudLate:           (n) => `${n} ${n === 1 ? 'day' : 'days'} late`,
  // The pass, opened: its credits row, and the climb under the level.
  passCredits:       'Credits',
  passXpLeft:        (xp, level) => `${xp} XP to level ${level}`,
  // The station panel's word. Late twice on purpose: the days beside
  // it and the ink tell running behind from delayed.
  hudStatus: {
    ahead:          'Ahead',
    onTime:         'On time',
    slightlyBehind: 'Late',
    delayed:        'Late',
    suspended:      'Suspended',
  },
  // ── 回数券 — the credits (plan 069) ──
  creditsUnit:       'credits',
  balanceLabel:      'Balance',
  balanceTitle:      'Balance',
  balanceOf:         (cap) => `of ${cap}`,
  balanceRefillEvery: (min) => `every ${min} min`,
  balanceNext:       (at) => `next at ${at}`,
  balanceHolds:      (cap) => `holds up to ${cap}`,
  balanceKanaFree:   'Kana reviews cost nothing',
  balanceStepsFree:  'A card you are still learning repeats for free: you pay when you first meet it, then for each review once it has stuck',
  gateShort:         (rides, due) => `Only ${rides} of the ${due} can board`,
  gateNoCredits:     (at) => (at ? `No credits left — +1 at ${at}` : 'No credits left'),
  runOutTitle:       'Out of credits',
  runOutCleared:     (n) => `${n} cleared`,
  runOutWaiting:     (n) => `${n} wait${n === 1 ? 's' : ''} for the refill`,
  runOutWaits:       'waiting',
  // 補充 — what the refill landed while the app was closed, told as the
  // card is charged with it (plans 141, 278), to a screen reader
  refillLanded:      (n, to, cap) => `${n} credit${n === 1 ? '' : 's'} landed while you were away · ${to} of ${cap}`,
  // 無料 — a lane that costs nothing (domain/credits.js).
  freeFare:          'free',
  laneNew:           n => `${n} new`,
  // 区間 — the desk gate's run length and fare foot (plan 135)
  gateTake:          'Run length',
  gateTakeAll:       n => `All · ${n}`,
  gateTakeOf:        n => `of ${n}`,
  gateModes:         'Cards to board',
  gateModesAll:      n => `Every mode · ${n}`,
  gateModesMain:     n => `Main cards · ${n}`,
  gateWhich:         'Which cards',
  gateHowMany:       'How many',
  gateServices:      'Choose the services',
  gateServicesOf:    (on, all) => `${on} of ${all}`,
  gateServicesTitle: "Today's services",
  gateMinutes:       'min',
  gateMinutesLabel:  n => `about ${n} minute${n === 1 ? '' : 's'}`,
  gateRides:         'board',
  gateWaits:         (at) => (at ? `wait · +1 at ${at}` : 'wait'),
  gateBalance:       'credits',
  laneWaits:         at => `waits ${at}`,
  weekAhead:         'The next seven days',
  weekTitle:         'This week',
  weekLeft:          'Left for tomorrow',
  gateRidesFree:     'board · free',
  // 一目 — Today at a glance (plan 199)
  gateModesMainName: 'Main cards',
  gateModesAllName:  'Every mode',
  // 手札 — the day's new cards, taken or left (plan 362): the hand of
  // cards at Today's corner, the services' switch, a day done's row.
  newCardsName:      'New cards',
  newCardsLabel:     n => `Today’s new cards: ${n}`,
  newCardsWord:      () => 'new',
  newCardsLeave:     'Leave them out for today',
  newCardsTake:      'Add them to today',
  newCardsWith:      'With new cards',
  newCardsOnly:      'Reviews only',
  newCardsRow:       'New cards',
  newCardsGo:        'Learn',
  gateTakeWord:      'All',
  gateTakeAllWord:   'all',
  gateEndsAt:        at => `done by ${at}`,
  gateAdjust:        'Adjust',
  // 浮世絵 (plan 205): the print's title slip, said whole -- the day and
  // the view of the print the hour and the season show (plan 261), as
  // the print's series would name it.
  printTitle:        (day, view) => `${day} — ${view}`,
  // 夢の湖 (plan 360): the view Dream lake's Today stands on.
  dreamView:         'the lake of dreams',
  printViews: {
    'spring-dawn': 'the spring dawn', 'spring-day': 'the cherries in their haze',
    'spring-dusk': 'the geese going home', 'spring-night': 'the hazy moon',
    'summer-dawn': 'the south wind', 'summer-day': 'the cloud peaks',
    'summer-dusk': 'the evening calm', 'summer-night': 'the fireflies', 'summer-hanabi': 'the fireworks',
    'autumn-dawn': 'dawn', 'autumn-day': 'sails coming home',
    'autumn-dusk': 'geese coming down', 'autumn-night': 'the autumn moon',
    'winter-dawn': 'the cold dawn', 'winter-day': 'clear after snow',
    'winter-dusk': 'the evening snow', 'winter-night': 'the winter moon',
  },
  gateServicesN:     n => (n === 1 ? '1 service' : `${n} services`),
  gateLineModes:     name => `Modes: ${name}`,
  gateLineNone:      'No service today',
  // 主 (plan 273): the modes of a line, added to Today or taken off.
  gateLineAdd:       'Also in Today',
  gateModeAdd:       mode => `Add “${mode}” to Today`,
  gateModeRemove:    mode => `Take “${mode}” off Today`,
  gateOpensAt:       at => `Opens at ${at}`,
  gateOpensIn:       when => `Opens ${when}`,
  todayDayLabel:     'Your day',
  todayStreakDays:   n => (n === 1 ? 'day in a row' : 'days in a row'),
  todayNewToday:     'new today',
  todayLesson:       'unit',
  todayReviewed:     n => (n === 1 ? '1 card today' : `${n} cards today`),
  // The same, its figure set apart on the print (plan 206).
  todayReviewedUnit: n => (n === 1 ? 'card today' : 'cards today'),
  todayCardsUnit:    n => (n === 1 ? 'card' : 'cards'),
  todayWeekStamps:   n => `${n} day${n === 1 ? '' : 's'} in a row, the last seven stamped`,
  // 基礎 — the basics course on the gate and in Settings › Level (plan 186f)
  basicsUnit:        (n, of) => `Unit ${n} of ${of}`,
  basicsMet:         (n, of) => `${n} of ${of} units met`,
  basicsDone:        'Basics done — the rest of N5 is open.',
  basicsSkip:        'Skip the basics',
  basicsSkipLabel:   'Basics',
  basicsSkipAct:     'I know them',
  basicsSkipped:     n => `${n} basic card${n === 1 ? '' : 's'} marked known.`,
  // 基礎 — the course's station on the Learn gate (plan 186g)
  basicsTitle:       'Basics',
  basicsDesc:        'N5 from its first lesson\nOne unit at a time\nIts rules, its words, its kanji',
  basicsUnits:       'Units',
  basicsPoints:      'Grammar',
  basicsWords:       'Words',
  basicsKanji:       'Kanji',
  basicsSentences:   'Sentences',
  basicsMetOf:       (met, total) => `${met} of ${total} met`,
  // ── 定期券 — the offer's doors and its thanks (domain/paywall.js) ──
  paywallName_pro:    'Tsuji Pro',
  paywallThanks:      'Noted — we’ll tell you when it opens.',
  paywallOpen:        'See Pro',
  paywallRowValue:    'Soon',
  // ── 定期券 — the three offers (plan 172, components/offers/) ──
  ofrLabel:           'Tsuji plans',
  ofrCardBrand:       'Pass',
  ofrCardPro:         'Pro',
  ofrCardMax:         'Max',
  ofrCardFarePro:     'Practice · 1 credit',
  ofrCardFareMax:     'Practice · no credit',
  // ── 定期券 — the card, face and back (plan 173) ──
  cardFree:           'Free',
  cardPaid:           'Pass',
  cardFareFree:       'Daily credits',
  cardTurn:           'Turn the card over',
  cardLevelTo:        (a, b) => `Level ${a} → ${b}`,
  cardJourney:        'Journey',
  cardIssued:         (when) => `Issued ${when}`,
  cardPerExercise:    '1 per exercise',
  cardNoCredit:       'Practice free of credits',
  cardNoCreditShort:  'no credit',
  cardUnlimited:      'Unlimited',
  cardDriftAhead:     (n) => `${n} d ahead`,
  cardDriftLate:      (n) => `${n} d late`,
  cardLines:          (names) => `Lines: ${names}`,
  ofrPlatforms: { reading: 'Reading', comprehension: 'Comprehension', translation: 'Translation', dictation: 'Dictation', composition: 'Composition', exam: 'Mock exam' },
  ofrPerMonth:        '/ month',
  // The 7-day trial (DISCOVER)
  ofrDiscEyebrow: { trip: 'For your trip to Japan', studies: 'For your studies', fun: 'For the fun of it', live: 'For living in Japan', friends: 'For your Japanese friends', other: 'Tsuji Pro' },
  ofrDiscLede: {
    trip: 'Read the signs and the menus, understand what you’re told, write your first sentences.',
    studies: 'Train for the JLPT: timed mock exams, reading, listening and writing.',
    fun: 'Read your manga, understand your anime, write your own sentences.',
    live: 'Read what you come across, understand speech, write your everyday messages.',
    friends: 'Write them your own sentences, understand their answers, translate without hesitating.',
    other: 'Reading, comprehension, translation, dictation, composition and mock exams: your cards become Japanese.',
  },
  ofrDiscTitle:       (days) => `${days} days of practice, on us.`,
  ofrTrialKind:       'Free trial · Pro yearly',
  ofrTrialUnit:       (days) => `for ${days} days`,
  ofrTrialBill:       (year, month) => `then ${year} a year, ${month} a month`,
  ofrTrialStub:       (days) => `${days} d`,
  ofrTrialStubCap:    'free',
  ofrDiscLater:       'Keep it free',
  ofrDiscCta:         (days) => `Try ${days} days`,
  ofrDiscFine:        (days) => `Cancel before day ${days}: you pay nothing.`,
  ofrDemoQuestion:    'Where is the coffee drunk?',
  ofrDemoHome:        'At home',
  ofrDemoStation:     'At the station',
  ofrDemoSentence:    'I drink a coffee at the station.',
  ofrDemoPrompt:      'A sentence with で, the place:',
  ofrDemoTutor:       'The tutor: natural and correct.',
  // The week the credits stopped (WEEK)
  ofrWeekCap:         'Your last 7 days',
  ofrWeekDone:        'reviewed',
  ofrWeekWaiting:     'waiting',
  ofrWeekCeiling:     (n) => `limit: ${n} credits / day`,
  ofrWeekGain:        (n) => `+${n} card${n === 1 ? '' : 's'} reviewed with Pro`,
  ofrWeekChart:       (stops, waited) => `Your last 7 days: ${stops} day${stops > 1 ? 's' : ''} when cards waited, ${waited} card${waited > 1 ? 's' : ''} in all.`,
  ofrWeekEyebrow:     'Your week',
  ofrWeekTitle:       (n) => (n === 1 ? 'Your credits stopped you once this week.' : `Your credits stopped you ${n} times this week.`),
  ofrWeekLede:        (n) => `${n === 1 ? '1 card' : `${n} cards`} waited for the next day. With Pro, you review everything that’s due, the same day.`,
  ofrProYearKind:     'Pro · yearly',
  ofrBilledYearly:    (price) => `${price} billed once a year`,
  ofrSave:            (pct) => `−${pct}`,
  ofrSaveCap:         'vs monthly',
  ofrWeekLater:       (time) => (time ? `Wait · +1 credit at ${time}` : 'Wait for the refill'),
  ofrWeekCta:         'Review without limits',
  ofrWeekFine:        (monthly) => `Cancel anytime · or ${monthly} a month`,
  // The step up to Max (MAX)
  ofrMaxKind:         'Max · yearly',
  ofrMaxBill:         'The difference with your Pro, prorated',
  ofrMaxCta:          'Upgrade to Max',
  ofrMaxFine:         'Takes effect now · Cancel anytime',
  ofrStayPro:         (when) => `Stay on Pro · ${when}`,
  ofrNextCredit:      (time) => `+1 credit at ${time}`,
  ofrTomorrow:        'again tomorrow',
  ofrNextMonth:       (n, date) => `${n} more on ${date}`,
  ofrInstead:         (n) => `instead of ${n}`,
  ofrFareEyebrow:     'No credits left today',
  ofrFareTitle:       'With Max, practice costs no credits.',
  ofrFareWithPro:     'With Pro',
  ofrFareWithMax:     'With Max',
  ofrFareCredits:     'Credits:',
  ofrFareIncluded:    'Practice included',
  ofrFareOne:         '1 credit',
  ofrFareFree:        'Included',
  ofrFareOut:         'No credits left',
  ofrFareStubCap:     'credits per exercise',
  ofrValPhotos:       'photos a day',
  ofrValExplains:     'explanations a day',
  ofrValPapers:       'new mock exams a month',
  ofrPhotosCount:     'Photos today',
  ofrPhotosEyebrow:   (n) => `${n} of ${n} photos today`,
  ofrPhotosTitle:     'Read everything you come across.',
  ofrPhotosLede:      (max, pro) => `With Max, ${max} photos a day instead of ${pro}, and practice costs no credits.`,
  ofrPhotosShut:      'Today’s limit reached',
  ofrPhotosGloss:     'soy sauce',
  ofrPhotosStubCap:   'photos / day',
  ofrExplCount:       'Explanations today',
  ofrExplEyebrow:     (n) => `${n} of ${n} explanations today`,
  ofrExplTitle:       'Understand every sentence.',
  ofrExplLede:        (max, pro) => `With Max, ${max} explanations a day instead of ${pro}, and practice costs no credits.`,
  ofrExplWait:        'Explaining',
  ofrExplTranslation: '“I drink a coffee at the station.”',
  ofrExplNotes:       ['“at the station”: where it happens', '“a coffee”: what is drunk', 'the polite form of “to drink”'],
  ofrExplStubCap:     'explanations / day',
  ofrExamCount:       'New mock exams this month',
  ofrExamEyebrow:     (n) => `${n} of ${n} new mock exams this month`,
  ofrExamTitle:       'A new mock exam whenever you want.',
  ofrExamLede:        (max, pro) => `With Max, ${max} new mock exams a month instead of ${pro}, and every exam without credits.`,
  ofrExamPaper:       (level, n) => `${level} · exam ${n}`,
  ofrExamNext:        'Next new exam',
  ofrExamOn:          (date) => `on ${date}`,
  ofrExamNew:         'New',
  ofrExamSections:    ['Vocabulary', 'Grammar', 'Reading', 'Listening'],
  ofrExamStubCap:     'exams / month',
  ofrUpEyebrow:       'Your plan: Pro yearly',
  ofrUpTitle:         'Go from Pro to Max.',
  ofrUpChanges:       'What changes',
  ofrUpPractice:      'Practice and mock exams',
  ofrUpPhotos:        'Photos analysed a day',
  ofrUpExplains:      'Explanations a day',
  ofrUpPapers:        'New mock exams a month',
  ofrUpDecks:         'Decks · cards',
  ofrUpCredit:        '1 credit',
  ofrUpNoCredit:      'No credit',
  ofrUpKeep:          'Keep Pro',
  import:            'Import',
  export:            'Export',
  exportFailed:      'Export failed',
  select:            'Select',
}

// ── Home screen ───────────────────────────────────────────
const home = {
  // ── 辻駅 — the station ───────────────────────────────────
  // The home screen is the gate hall and every section is a line with
  // a plate behind a gate (see config/stations.js and
  // components/station/LinePlate.jsx). Station
  // and line names themselves are Japanese proper nouns and live in
  // that config, not here — these are the labels that genuinely
  // translate. `routeMap` (the masthead's caption) already exists
  // further down, shared with the analyzer's route diagram.
  platforms:   'Platforms',
  // The wall map's two group captions: the sentence-practice lines,
  // and the halls you use rather than ride.
  mapPractice:   'Practice',
  mapFacilities: 'Facilities',
  // The fare gate's filled action, and its phone-only disclosure.
  depart:      'Depart',
  breakdown:   'Breakdown',
  // Hover text on a 種別 badge. Deliberately not "Local"/"Rapid" —
  // that is the railway word for the pips, and repeating it explains
  // nothing to somebody choosing a study mode. Each one says what the
  // rung actually asks of you.
  serviceLabel: {
    local:   'Every stop — the answer is on screen',
    rapid:   'One support removed',
    express: 'From memory, self-graded',
    ltd:     'Written by hand, nothing given',
    review:  'Ungraded browse, at your own pace',
  },
  tip:               'Short, regular sessions (15–20 min) — the scheduler does the rest.',
  homeFeedDown:      'Today’s data could not be loaded — tap to retry.',
  start:             'Start',
  homeTitle:         'Home',
  homeDesc:          'Back to the main menu',
  kanaTitle:         'Kana',
  kanaDesc:          'Hiragana and katakana, sound by sound\nRecognition first, then written by hand\nThe ground everything else stands on',
  vocabTitle:        'Vocabulary JLPT',
  kanjiTitle:        'Kanji',
  dictionaryTitle:   'Dictionary',
  dictionaryDesc:    'Kanji, kana, or any word\nReadings, radicals, stroke order, examples\nAnd whether you have met it before',
  grammarTitle:      'Grammar',
  grammarDesc:       'Every JLPT pattern, N5 through N1\nWhat it attaches to and what it does\nWith sentences that use it properly',
  statsTitle:        'Statistics',
  statsDesc:         'Is it holding, week by week\nHow far ahead each card sits\nAnd where it leaks',
  decksTitle:        'My Decks',
  decksDesc:         'Your own cards, scheduled like the rest\nWrite them here or import a spreadsheet\nMixed in with the built-in material',
}

// ── Quiz shared ───────────────────────────────────────────
const quiz = {
  // Kana sets
  hiraganaBase:         'Hiragana (basic)',
  hiraganaCombinations: 'Hiragana (combinations)',
  katakanaBase:         'Katakana (basic)',
  katakanaCombinations: 'Katakana (combinations)',

  // Selection prompts
  selectLevel:       'Choose your JLPT level',
  selectMode:        'Choose how to study',
  selectKanaSet:     'Choose a kana set',
  selectPhase:       'Choose your training phase',

  byLevel:           'JLPT',
  byLevelDesc:       'The exam\'s own five grades, N5 up to N1',
  byFrequency:       'Word frequency',
  byFrequencyDesc:   'Ranked by how often they actually appear in print',
  // The same axis one line over, where what is ranked is the
  // characters rather than the words (see KanjiScreen.jsx).
  byFrequencyKanji:     'Kanji frequency',
  byFrequencyKanjiDesc: 'Ranked by how often they appear in print',
  // Kanji's third study source (plan 086): the 214 Kangxi radicals as
  // a way in — a lesson on the radical, then its family of kanji. See
  // KanjiScreen.jsx / RadicalLesson.jsx.
  byRadical:            'Radicals',
  byRadicalDesc:        'The building blocks — a radical, then every kanji built on it',
  byMastery:         'My cards',
  byMasteryDesc:     'Built only from words you have already met',
  // Vocabulary's third study-source option — every JMdict word outside
  // the JLPT curriculum, ranked by frequency (see VocabScreen.jsx).
  byJmdict:          'Beyond JLPT',
  byJmdictDesc:      'Everything past the syllabus, commonest first',
  selectStudySource: 'Choose your study source',
  selectTier:        'Choose a frequency tier',
  kanjiUnit:         'kanji',
  loadError:         'The tiers couldn’t be loaded. Try again.',
  // Label for the Top 100/200/500/1000 size toggle above a tier list
  // (see TierSelector.jsx) — aria-label only, not visible text.
  tierSizeLabel:     'Tier size',

  // Vocabulary's third study-source option, alongside byLevel/
  // byFrequency — thematic decks (Fruits, Jobs, Body parts, ...), see
  // ThemeSelector.jsx / theme_data.py.
  byTheme:           'By theme',
  byThemeDesc:       'Grouped by subject — food, work, travel, the body',
  selectTheme:       'Choose a theme',
  // Placeholder/aria-label for ThemeSelector's filter box (only shown
  // once there are more than a handful of themes to scroll through).
  filterThemes:      'Filter themes…',
  // Shown when a theme filter query matches nothing — distinct from
  // dictionary's `noResults` above, which is followed by the query
  // term ("No results for {query}") rather than standing alone.
  themeNoResults:    'No themes match your filter',

  // The four levels inside a theme, placed by difficulty (see
  // backend/content/theme_data.py). The Japanese half of each name lives
  // in domain/themes.js — it is the same in every language.
  themeLevelBasic:    'Basic',
  themeLevelMedium:   'Medium',
  themeLevelAdvanced: 'Advanced',
  themeLevelExpert:   'Expert',
  selectThemeLevel:   'Choose a level',
  leaveThemeLevels:   'Levels',

  // Theme display labels — key is `theme_data.list_themes()`'s `key`
  // camelCased and prefixed with `theme` (see ThemeSelector.jsx's
  // _translationKey), so a theme added to build_theme_db.py only
  // needs its matching line added here (and in every other language
  // file) to get a real label instead of ThemeSelector's raw-key
  // fallback.
  themeFruits:           'Fruits',
  themeVegetables:       'Vegetables',
  themeBodyParts:        'Body parts',
  themeRooms:            'Rooms',
  themeBuildings:        'Buildings',
  themeFurniture:        'Furniture',
  themeSchool:           'School',
  themeTravel:           'Travel',
  themeJobs:             'Jobs',
  themeDishes:           'Dishes',
  themeAnimals:          'Animals',
  themeColors:           'Colors',
  themeClothing:         'Clothing',
  themeWeather:          'Weather',
  themeFamily:           'Family',
  themeEmotions:         'Emotions',
  themeNature:           'Nature',
  themeVehicles:         'Vehicles',
  themeTechnology:       'Technology',
  themeSports:           'Sports',
  themeMusic:            'Music',
  themeKitchenItems:     'Kitchen items',
  themeOfficeSupplies:   'Office supplies',
  themeShoppingMoney:    'Shopping & money',
  themeGeography:        'Geography',
  themeInsectsBugs:      'Insects & bugs',
  themeBirds:            'Birds',
  themeSeafood:          'Seafood',
  themeDrinks:           'Drinks',
  themeShapes:           'Shapes',
  themeMaterials:        'Materials',
  themeTools:            'Tools',
  themeMedical:          'Medical',
  themePlantsTrees:      'Plants & trees',
  themeHouseholdItems:   'Household items',
  themeHolidaysEvents:   'Holidays & events',

  levelHintN5:       'Beginner level',
  levelHintN4:       'Elementary level',
  levelHintN3:       'Intermediate level',
  levelHintN2:       'Advanced level',
  levelHintN1:       'Proficiency level',

  // Input
  submit:            'Submit',
  typeRomaji:        'Type the romaji…',
  tapToFlip:          'Tap to flip',
  tapToReveal:         'Tap to reveal',
  // A Kanji → meaning card's front says what it asks (plan 276).
  askKanjiMeaning:     'What does it mean?',
  // The register a word card expects, where its face is shared (plan 376:
  // 明日 is あした or あす). The keys are content/word_register.py's.
  cardRegister: {
    neutral: 'Everyday',
    casual: 'Casual',
    formal: 'Formal',
    literary: 'Literary',
    humble: 'Humble',
  },
  // What a screen reader says for the pair, whose eye sees one underlined.
  cardRegisterAsk: name => `Register asked: ${name}`,
  // The desk's hint (plan 113): a key cap, then the words after it.
  keySpace:            'Space',
  revealByKey:         'to reveal',
  // The run's panel, beside a card on the desk (plan 114).
  deskRunLabel:        'This run',
  deskEarned:          'Earned',
  deskEntryWait:       'The dictionary entry opens here once the card is revealed.',
  deskMissesTitle:     'To look at again',
  deskBreakdownLabel:  'Breakdown',
  deskPassageLabel:    'The text',
  // The run on three panels (plan 126): the session panel, the card panel
  // (what each verdict decides, the rhythm, the keys), and the details
  // sealed before the reveal.
  forecastIn:          span => `in ${span}`,
  forecastTomorrow:    'tomorrow',
  forecastMinutes:     n => `${n} min`,
  forecastHours:       n => `${n} h`,
  forecastDays:        n => `${n} d`,
  forecastWeeks:       n => `${n} wk`,
  forecastMonths:      n => `${n} mo`,
  forecastYears:       n => `${n} yr`,
  // The wait as a figure, on the tile: the unit beside the number.
  forecastUnit:        (unit, n) => ({ minute: 'min', hour: 'h', day: n > 1 ? 'days' : 'day', week: 'wk', month: 'mo', year: 'yr' })[unit],
  deskKeysTitle:       'The keys',
  deskKeysHelp:        'Help',
  deskKeyTurn:         'turns the card',
  deskKeyChoices:      'shows the choices',
  deskKeyLeave:        'leaves the run',
  deskKeyAddReading:   'adds a reading',
  deskKeyCheck:        'checks',
  keyEnter:            'Enter',
  keyEscape:           'Esc',
  // A percentage (the HUD's status, an exam's score, the report): French
  // sets a no-break space before the sign, English none.
  percent:             n => `${n}%`,
  deskWayUp:           'Way up',
  deskStations:        'Stations of this line',
  deskBreakdownWait:   'The sentence’s breakdown appears here once you have graded your answer.',
  // An exercise on three panels (plan 129): the run's sentences, each with
  // the grade it got, and an exercise's keys.
  deskLinesRated:      n => (n === 1 ? 'sentence' : 'sentences'),
  deskQuestionsRated:  n => (n === 1 ? 'question' : 'questions'),
  deskKeyCheckNext:    'checks, then next',
  deskKeyRate:         'grades your answer',
  deskKeyListen:       'plays the line',
  deskKeyReveal:       'shows the sentence',
  deskKeyPick:         'picks an answer',
  deskKeyNext:         'next question',
  // 問 — a question about the exercise, on the desk (plan 131) and, on a
  // phone, on a page of its own (plan 197): open once the answer is graded,
  // short, precise, about this exercise only.
  askTitle:            'A question',
  askOpen:             'Ask a question',
  askPlaceholder:      'Your question…',
  askSealed:           'Questions open once your answer is graded.',
  askSealedText:       'Questions open with the results.',
  askSealedTour:       'Questions open once this stop is answered.',
  askHint:             'A short, precise answer, about this exercise.',
  askSend:             'Ask',
  askThinking:         'Answering',
  askOffTopic:         'I only answer questions about this exercise.',
  askUnavailable:      'Answers are unavailable right now.',
  askFailed:           'The answer didn’t arrive. Try again.',
  askSpent:            at => (at ? `No more questions today: they come back at ${at}.` : 'No more questions today.'),
  askLeft:             n => `${n} question${n > 1 ? 's' : ''} left today`,
  askFull:             'That’s all for this sentence.',
  askSuggestLabel:     'Suggested questions',
  askSugContrast:      (a, b) => `Why ${a} and not ${b}?`,
  askSugMarks:         p => `What does ${p} mark here?`,
  askSugPoint:         p => `How is ${p} used?`,
  askSugExample:       w => `Another example with ${w}?`,
  askSugPolite:        'How would I say it more politely?',
  askSugCasual:        'And casually, between friends?',
  askSugWhyRight:      'Why is this the right answer?',
  askSugWhere:         'Where does the text say it?',

  // Feedback — the ❌/✅/← glyphs these used to carry inline are now
  // real <Icon/>s rendered by whatever shows the text (see
  // QuizComponents.jsx's TypeInput/DoneMessage), not baked into the
  // string.
  wrong:             'Answer:',
  quizComplete:      'All cards are up to date!',
  backToMenu:        'Back to menu',

  // Rating bar. The plain-language captions; the Japanese quality terms
  // that pair with them (plan 045's rebuilt bar) are `ratingJp` below —
  // the term itself, identical in every language. Plan 045's
  // mockup restates wrongSeen as ALMOST (clearer against 惜しい than the
  // original "Wrong (seen)"). Easy (5), Missed (1) and Forgot (0) replaced
  // Perfect, Wrong and Blackout when the four-button bar became
  // Missed / Difficult / Correct / Easy.
  to:                'to',
  easy:              'Easy',
  correctHesit:      'Correct',
  difficult:         'Difficult',
  wrongSeen:         'Almost',
  wrongRated:        'Missed',
  forgot:            'Forgot',
  ratingJp: {
    easy:            '簡単',
    correctHesit:    '正解',
    difficult:       '難しい',
    wrongSeen:       '惜しい',
    wrongRated:      '不正解',
    forgot:          '忘れた',
  },

  // Mode labels
  modeQCM:           'MCQ',
  modeFlashcard:     'Flashcard',
  modeFill:          'Fill in',
  // Extended mode labels used by vocab/kanji screens
  modeWrite:         'Writing',
  // Stats format axis: typed on a keyboard, as against drawn by hand.
  modeType:          'Typing',
  radicalNumber:       'Radical',
  // grammar b2f: the meaning is shown, recall the rule.
  revealGrammarRule:   'Which rule is this?',
  revealGrammarBtn:    'Show the rule',
  standardType:        'Standard',
  standardDesc:        'A front and a back, written by you.',
  // ── Personal card fields (generated form, see study/structures.py) ──
  field_front:      'Front',
  field_back:       'Back',
  field_kanji:      'Kanji',
  field_meaning:    'Meaning',
  field_readings:   'Readings',
  field_radical:    'Radical',
  field_word:       'Word',
  field_reading:    'Reading',
  field_kana:       'Kana',
  field_romaji:     'Rōmaji',
  field_rule:       'Grammar rule',
  field_sentences:  'Example sentence',
  field_sentences_group: 'Example sentences',
  field_sentences_jp: 'Japanese sentence',
  field_sentences_tr: 'Translation',
  field_rule_reading: 'Reading of the rule',
  field_structure:  'Formation',
  field_register:   'Register',
  field_explanation: 'Explanation',
  field_usage:      'Uses',
  field_careful:    'Watch out',
  field_compare:    'Similar rule',
  field_compare_group: 'Similar rules',
  field_compare_pattern: 'Similar rule',
  field_compare_text: 'What sets them apart',
  field_notes:      'Notes',
  fieldHint_rule_reading: 'Its reading, in kana — e.g. 〜のなかで (optional)',
  fieldOff_rule_reading: 'This doesn’t spell the rule: write each kanji in kana and the rest as it is.',
  fieldHint_structure:   'Formation — e.g. verb て-form + ください',
  fieldHint_explanation: 'What the rule does. **bold** to stress.',
  fieldHint_usage:       'One use per line, starting with "- "',
  fieldHint_careful:     'What it gets confused with, what to avoid',
  pickRadical:      'Choose a radical',
  // ── 読み入力 (kanji.readings) ──
  readingsOn:          'On (Chinese-derived)',
  readingsKun:         'Kun (native Japanese)',
  // The two fields' labels on a car's face (plan 251, LinePlatforms).
  readingsOnTag:       'On',
  readingsKunTag:      'Kun',
  readingsAdd:         'add a reading',
  readingsRemove:      (r) => `Remove ${r}`,
  readingsFound:       'found',
  readingsWrong:       'wrong',
  readingsMissed:      'missed',
  readingsPlaceholder: 'kana or romaji',
  readingsCap:         '15 readings is the most this card will take.',
  modeWriteDesc:     'Meaning only. Draw the character stroke by stroke.',
  // Parameterised on what the studied item is called ("kanji" or
  // "word" — see kanjiNoun/wordCount below and vocabKanjiModes in
  // quizModes.js). These were fixed strings saying "kanji" no matter
  // which screen showed them, so the vocabulary mode picker announced
  // "MCQ (kanji → meaning)" for a deck of words.
  modeQcmKjM:        (noun) => `MCQ (${noun} → meaning)`,
  modeQcmKjMDesc:    (noun) => `The ${noun} is shown. Pick its meaning from four.`,
  modeQcmMKj:        (noun) => `MCQ (meaning → ${noun})`,
  modeQcmMKjDesc:    (noun) => `The meaning is shown. Pick the ${noun} from four.`,
  modeFcKjM:         (noun) => `Flashcard (${noun} → meaning)`,
  modeFcKjMDesc:     (noun) => `The ${noun} alone. Recall the meaning, then check.`,
  modeFcMKj:         (noun) => `Flashcard (meaning → ${noun})`,
  modeFcMKjDesc:     (noun) => `The meaning alone. Recall the ${noun}, then check.`,

  // ── Merged recall modes (deck study) ──
  // A deck offers one entry per direction instead of an MCQ one and a
  // flashcard one, because those were the same question asked with two
  // different amounts of help — and the help is now a switch on the
  // card itself. See StudyScreen's MERGED_MODES.
  modeRecallKjM:     'Word → meaning',
  modeRecallMKj:     'Meaning → word',
  modeRecallGrammar: 'Pattern → meaning',
  modeRecallDesc:    'Recall it, or show four choices — switch at any time.',
  assistOff:         'Show choices',
  assistOn:          'Hide choices',
  assistUnavailable: 'Your own card — recall and grade yourself',

  modeFcKanaDesc:     'The kana alone. Say the sound, then check.',
  modeQcmKanaDesc:    'The kana is shown. Pick its sound from four.',
  modeWriteKanaDesc:   'The sound is given. Draw the kana.',

  modeFcGrammarDesc:   'The pattern alone. Recall what it does, then check.',
  modeQcmGrammarDesc:  'The pattern is shown. Pick what it does from four.',
  modeFillGrammarDesc: 'A sentence with the pattern taken out. Put it back.',

  // "Review your cards" — a self-paced, ungraded browse over cards
  // already studied in this deck (see ReviewDeck.jsx). Appended to
  // every mode picker alongside modeQCM/modeFlashcard/etc.
  modeReview:        'Review',
  modeReviewDesc:    'Browse what you already know. Nothing graded, nothing rescheduled.',
  reviewEmpty:       "You haven't studied any of these cards yet — come back after your first session.",
  reviewPrev:        'Previous',
  reviewNext:        'Next',

  // Writing practice
  writingPractice:   'Practice writing this kanji',
  toggleWriting:     'Toggle writing practice',
  // ⋯ in a run's head, on a phone (plan 361): its two groups.
  runMore:           'This card and this run',
  runMoreCard:       'This card',
  runMoreReport:     'Report a mistake',
  runMoreWriting:    'Write the kanji you miss',
  // The desk's run (plan 370): its head's figures, the turn, a card's record.
  runOf:             n => `of ${n}`,
  runRight:          'right',
  runMinutesLeft:    n => `about ${n} min left`,
  runTurn:           'Turn the card',
  runSeen:           (n, right) => `Seen ${n === 1 ? 'once' : `${n} times`}, ${right} right`,
  // The translation's hint key: shows the grammar point to use.
  hintPoint:         'Hint',
  yourDrawing:       'Your drawing',
  strokeOrder:       'Stroke order',
  strokeZoom:        'Enlarge the stroke order',
  strokeWatch:       'Watch',
  strokeGuided:      'Guided',
  strokeFree:        'Free',
  strokeAgain:       'Trace again',
  continueBtn:       'Got it, continue',
  eraseBtn:          'Erase',

  // Misc
  strokes:           'strokes',
  notAvailable:      'Not available',
  noMeaningRecorded: 'No meaning recorded',
  vocabulary:        'Vocabulary',
  kanji:             'Kanji',

  // Grammar screen
  revealMeaning:     'What does this rule mean?',
  revealSentence:    'Complete the sentence below',
  revealMeaningBtn:  'Reveal meaning',
  showExamples:      'Show examples',
  hideExamples:      'Hide examples',

  // XpToast
  levelUp:          'Level up!',
  levelShort:       'Lv',
  // 上下 (plan 174): the run's meter under the head, for a screen reader.

}

// ── Stats ─────────────────────────────────────────────────
const stats = {
  statistics:        'Statistics',
  // ── 本日の運行 — the daily queue (screens/TodayScreen) ──────
  todayTitle:         "Today's run",
  tonightTitle:       "Tonight's run",
  todayDesc:          'Every review due, across every section, in one queue.',
  todayBoard:         'Today',
  todayPickHint:      'Choose what to run',
  todayLines:         'Today’s lines',
  todayPickSomething: 'Pick at least one',
  todayStart:         n => `Run ${n} ${n === 1 ? 'card' : 'cards'}`,
  todayAllTypes:      'All',
  todaySearchPlaceholder: 'Find a lane…',
  todayLaneCount:     n => `${n} ${n === 1 ? 'service' : 'services'}`,
  todayNoMatch:       'No lane matches that.',
  todayNoMatchHint:   'Try another name, or clear the filters.',
  todayClearFilters:  'Clear filters',
  todayDue:           n => `${n} due`,
  todayNothingDueShort: 'All clear',
  todayRemaining:     'Left in this run',
  todayNothingDue:    'Nothing is due right now.',
  todayNextReview:    when => `Next review ${when}.`,
  backToStation:      'Back to the station',
  fareGate:           'Fare gate',
  dueUnit:            'due',
  newUnit:            'new',
  learningUnit:       'in progress',
  learnedLabel:       'Learned',   // a platform's figure, read out (plan 184)
  // The sources on the desk (plan 267): the gate at the end of JLPT's
  // line, and what is left to see of the level it resumes.
  sourcesResume:      'Resume',
  unseenNote:         n => `${n} never seen`,
  tierWords:          range => `Words ${range}`,
  // The origin of every Learn line: where you stand before a level is
  // finished (domain/lineProgress.js's ORIGIN_STOP).
  originStop:         'Novice',
  stageGate:          'Gate',
  nothingGraded:      'Nothing is graded',
  stationJlpt:        'JLPT',
  // The sub over vocabulary's and kanji's source page. Terse, like
  // every other sub on a station: it names the page you are on, and
  // the cards under it do the asking. (The practice sections put the
  // whole question up there instead -- selectStudySource -- because
  // their bar carries no other sub to be consistent with.)
  stationSources:     'Sources',
  // The same, over かな's set list: the sets are the line's stops, so
  // the sub names them and the bar's other end is the way out.
  stationSets:        'Sets',
  byFrequencyShort:   'By frequency',
  byThemeShort:       'By theme',
  byRadicalShort:     'By radical',
  leaveLevels:        'Levels',
  leaveRadicals:      'Radicals',
  // ── The radical lesson (plan 086) ──
  radLesson:          'The radical',
  radFamily:          'Kanji built on this radical',
  radForms:           'Forms',
  // Where the component usually sits in a character, by the seven
  // traditional positions (backend/content/radical_info.py).
  radPosition: {
    hen:     'on the left',
    tsukuri: 'on the right',
    kanmuri: 'across the top',
    ashi:    'along the bottom',
    kamae:   'around the outside',
    tare:    'over the top and down the left',
    nyou:    'down the left and along the bottom',
  },
  radPositionJp: { hen: '偏', tsukuri: '旁', kanmuri: '冠', ashi: '脚', kamae: '構', tare: '垂', nyou: '繞' },
  radPositionNote:    where => `As a component it usually sits ${where} of a kanji`,
  radNoPositionNote:  'As a component it has no fixed place in a kanji.',
  radFamilyShort:     'Kanji built on it',
  radNoKanji:         'The course teaches no kanji built on it yet.',
  leaveSets:          'Sets',
  leaveTiers:         'Tiers',
  leaveThemes:        'Themes',
  leaveDecks:         'Decks',
  leaveDeck:          'Deck',
  // ── Practice (plan 072) ──
  leaveSources:       'Sources',
  leaveExam:          'Exam',
  compBackToQuestions: 'Back to the questions',
  practiceResult:     'Result',
  reference:          'Reference',
  // ── Dictionary and the analyzer (plan 073) ──
  dictCollections:    'Collections',
  analyzerDoorSub:    'Text, a photo, a video, a song',
  passagesCount: (n) => `${n} ${n === 1 ? 'passage' : 'passages'}`,
  sentencesCount: (n) => `${n} ${n === 1 ? 'sentence' : 'sentences'}`,
  leaveAnalyzer:      'Analyzer',
  furiganaCap:        'Furigana',
  newDeck:            'New deck',
  cardsUnit: (n) => `${n} ${n === 1 ? 'card' : 'cards'}`,
  // ── Profile, statistics and settings (plan 074) ──
  // ── 統計, the service record (plan 085) ──
  reportRetention:    'Retention',
  reportThisWeek:     'this week',
  reportWeeksAgo:     w => `${w} wk ago`,
  reportDelta:        (n, w) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${Math.abs(n)} · ${w} wk`,
  reportWeekOf:       (date, n) => `week of ${date} · ${n} ${n === 1 ? 'review' : 'reviews'}`,
  reportRungs:        ['<1 d', '1 w', '1 m', '3 m', '3 m+'],
  reportStrengthSummary: n => (n === 1 ? `${n} card by how far ahead it sits` : `${n} cards by how far ahead they sit`),
  reportMisses:       (n, d) => `${n === 1 ? 'miss' : 'misses'} · ${d} d`,
  // ── 路線別, the record's lines (plan 138) ──
  reportWeekStart:    d => `week of ${d}`,
  reportReviewsCap:   'reviews',
  reportPointOf:      (when, n) => `${when} · ${n} ${n === 1 ? 'review' : 'reviews'}`,
  reportLineReviews:  n => `${n} rev.`,
  reportToReview:     'To review',
  reportNoMiss:       'Nothing missed',
  reportLineEmpty:    'No reviews yet',
  reportCell:         (mode, deck, pct, n) => `${mode} · ${deck} · ${pct}% · ${n} ${n === 1 ? 'review' : 'reviews'}`,
  reportCellNone:     (mode, deck) => `${mode} · ${deck} · not reviewed yet`,
  reportTile:         (head, deck, mode, pct, lapses) => `${head} · ${deck} · ${mode} · ${pct}% · ${lapses} ${lapses === 1 ? 'lapse' : 'lapses'}`,
  reportEmpty:        'No reviews yet',
  reportEmptyHint:    'The first week of reviews draws the line.',
  startedNote:     n => `${n} started`,
  reportError:        'The record could not be read',
  daysUnit:           n => (n === 1 ? 'day' : 'days'),
  balanceRefillLine:  (at) => `+1 at ${at}`,
  balanceRefillRate:  (min) => `+1 every ${min} min`,
  perDayUnit:         '/ day',
  // ── The status sheet's head and its two comparison rows ──
  // The four-figure lattice (Last 14 days / Promised / At this pace /
  // On the pass) retired with the 進捗が主役 round: two of its cells
  // were one comparison and two were another, and it left both
  // subtractions to the reader. These say the same four numbers as
  // two rows that carry their own difference.
  statusPace:         'Pace',
  statusArrival:      'Arrival',
  statusPromisedPace: (p) => `promised ${p} / day · last 14 days`,
  statusOnPassDate:   (d) => `on the pass, ${d}`,
  statusDaysDelta:    (n) => `${n > 0 ? '+' : '−'}${Math.abs(n)} d`,
  statusNextStop:     (stop) => `Next stop ${stop}`,
  statusArrived:      'Line complete',
  statusBehindPlan:   (n) => `${n} behind plan`,
  statusAheadPlan:    (n) => `${n} ahead of plan`,
  settingsGoalNoneShort: 'No destination',
  soundPresets:       'Presets',
  soundValueQuiet:    'Station muted',
  soundValueFull:     'Full station',
  soundValueMixed:    'Custom',
  soundQuietHint:     'no ambiance, no jingles',
  soundFullHint:      'ambiance and announcements',
  soundOn:            'Sound on',
  soundOff:           'Sound off',
  soundOffHint:       'Nothing plays, whatever the settings.',
  soundMixer:         'Mixer',
  levelName:          { N5: 'Beginner', N4: 'Elementary', N3: 'Intermediate', N2: 'Advanced', N1: 'Proficient' },
  settingsPaceCap:    'New items a day',
  settingsPaceOwn: 'Custom',
  settingsPaceLess: 'One fewer a day',
  settingsPaceMore: 'One more a day',
  settingsPaceCustom: n => `Your pace is set to ${n} a day.`,
  paceName:           { local: 'Local', rapid: 'Rapid', express: 'Express' },
  levelUpTitle:       l => `Move up to ${l}?`,
  levelUpBody:        (to, weeks) => `The stops behind ${to} are marked **known**: their cards start mastered, with a first check spread over the next ${weeks} weeks. Cards you are already learning keep their place. **Nothing is deleted.**`,
  levelDownTitle:     l => `Move down to ${l}?`,
  levelDownBody:      (to, returned) => (returned > 0
    ? `What you studied beyond ${to} is set aside, not deleted. The cards marked known from ${to} up that you were never asked about become **new** again.`
    : `The cards beyond ${to} are set aside, not deleted: they keep their history and rejoin the run when you move up again. Today's run shrinks to the ${to} stops.`),
  levelMarkedKnown:   'Marked known',
  levelSpreadOver:    'Spread over',
  levelWeeks:         n => `${n} week${n === 1 ? '' : 's'}`,
  levelSetAside:      'Set aside',
  levelDeleted:       'Deleted',
  levelBackToNew:     'Back to new',
  levelUpGo:          l => `Move up to ${l}`,
  levelDownGo:        l => `Move down to ${l}`,
  levelStay:          l => `Stay at ${l}`,
  // 主 — the mode each line is ridden in (plan 273), Settings › Main
  // modes and its confirm sheet.
  // 札の中身 — Réglages › Card contents and the strip under a card (plan 326)
  settingsCards:      'Card contents',
  settingsCardsValueNone: 'As they are',
  settingsCardsValue: n => `${n} added`,
  // 回送 — a card set aside (plan 328): the eye on an answered card,
  // its sheet, and Settings › Set aside.
  asideAsk:           'Set this card aside',
  asideTitle:         'Set this card aside',
  asideBody:          'It leaves your reviews and your new cards, in every mode. Its progress is kept: take it back whenever you like in Settings › Set aside.',
  asideConfirm:       'Set it aside',
  asideError:         'The card couldn’t be set aside. Try again.',
  asideFull:          'You have set aside as many cards as you can. Take some back first.',
  settingsAside:      'Set aside',
  settingsAsideValue: 'The cards you don’t study',
  // 好み — Réglages › Personalize (plan 349)
  settingsPrefs:      'Personalize',
  prefGroup:          { card: 'On the card', meet: 'New cards', read: 'Breakdown', sound: 'Volume', soundLang: 'Sound and language' },
  prefName: {
    stage_before_reveal: 'Progress before the answer',
    auto_reveal: 'Turn the card by itself',
    kanji_tour: 'Tour of a new kanji',
    kana_tour: 'Tour of a new kana',
    tour_trace: 'Trace in the tour',
    grammar_tour: 'Tour of a new grammar point',
    breakdown_romaji: 'Rōmaji in the breakdown',
    ambiance: 'Background sound',
  },
  prefHint: {
    stage_before_reveal: 'Its stage, bar or ring while you answer. Off: once answered.',
    auto_reveal: 'A flip card shows its answer after a few seconds.',
    kanji_tour: 'Read it, trace it, meet its words first. Off: straight to the card.',
    kana_tour: 'Hear it, trace it, meet its words first. Off: straight to the card.',
    tour_trace: 'Write the strokes on the board. Off: read it, then its words.',
    grammar_tour: 'Its lesson before its first card. Off: straight to the card, the lesson a tap away.',
    breakdown_romaji: 'Each word’s sound in Latin letters, beside its reading.',
    ambiance: 'The lake behind Today and the stations, and a duel’s music.',
  },
  prefOff:            'Off',
  prefSeconds:        n => `${n} s`,
  prefOn:             'On',
  prefPreset:         { guided: 'Guided', balanced: 'Balanced', focused: 'Focused' },
  prefPresetLine: {
    guided: 'Every tour, and rōmaji beside each word of a breakdown.',
    balanced: 'The app as it comes: every tour, the progress on the card, no timer.',
    focused: 'No tours, the progress once answered, the card turns after 10 s.',
  },
  prefCustom:         'Custom',
  prefFineTune:       'Fine-tune',
  prefOtherPresets:   'Other presets',
  prefAsPreset:       'As preset',
  prefChanges:        n => n === 1 ? '1 change' : `${n} changes`,
  asideEmpty:         'No card set aside. Once a card shows its answer, set it aside with the eye beside the flag, or from ⋯ on a phone.',
  asideCount:         n => `${n} ${n === 1 ? 'card' : 'cards'} set aside`,
  asideTakeBack:      'Take back',
  asideTakeBackLabel: jp => `Take back ${jp}`,
  asideLoadError:     'The cards set aside couldn’t be loaded.',
  ccQuestion:         'The question',
  ccAnswer:           'The answer',
  ccHint:             'The question only offers what cannot give the answer away.',
  ccField: {
    furigana: 'Furigana', sentence: 'A sentence', example: 'Example', kanji: 'Its kanji',
    meanings: 'Other meanings', pair: 'Its pair', verb: 'Verb type',
    words: 'Words with it', radical: 'Radical', strokes: 'Strokes',
  },
  ccSample: {
    sentence: 'In Japanese only, never its translation',
    kanji: 'deliver · reach · arrive',
    meanings: 'to report (to the authorities)',
    pair: 'to reach, by itself',
    verb: 'Ichidan verb · transitive',
    words: 'to send · broadcast',
    radical: 'walk',
  },
  ccAlso:             'Also',
  ccForms:            'Forms',
  ccStrokes:          n => `${n} strokes`,
  ccPlaySentence:     'Play the sentence',
  settingsModes:      'Main modes',
  settingsModesValue: 'One per line',
  settingsModesHint:  'Today teaches each line in its main mode. Add more of its modes beside it, here or from Today.',
  settingsModesAlso:  'Also in Today',
  modeSwitchTitle:    mode => `Learn in “${mode}”?`,
  modeSwitchBody:     (from, to, weeks) => `Keep what you have mastered in **${from}**: those cards are marked known in **${to}**, with a first check spread over the next ${weeks} weeks. Or start from zero: every card is new in **${to}**. Either way, **nothing is deleted.**`,
  modeSwitchBodyNone: to => `Every card is new in **${to}**, and Today starts with the ones you have not met. **Nothing is deleted.**`,
  modeSwitchGo:       mode => `Switch to “${mode}”`,
  modeSwitchKeep:     'Keep what I know',
  modeSwitchFresh:    'Start from zero',
  fitDown: (to, passed, answered) => `${to} · ${passed} of ${answered} checks known`,
  fitUp: (level, known, met) => `${level} · ${known} of ${met} new words already known`,
  fitDownGo: to => `Board at ${to}`,
  fitUpGo: to => `Try ${to}`,
  destOnPass:         'On the pass',
  destService:        'Service',
  destDailyRide:      'Daily ride',
  destOptional:       'Optional',
  destHour:           { am: 'Morning', noon: 'Noon', pm: 'Evening' },
  destFlexible:       'Flexible',
  destAnyTime:        'any time',
  destValidUntil:     'Valid until',
  destMovesTo:        date => `moves to ${date} at today's pace`,
  destReprint:        'Reprint',
  compNote: (you, right) => `You · ${you} — correct · ${right}`,
  // A text handed back past the day's ceiling on new ones (plan 301).
  compReadBefore: 'Read before',
  examPart: (n) => `Part ${n}`,
  serviceName: {
    local:   'Local',
    rapid:   'Rapid',
    express: 'Express',
    ltd:     'Ltd. exp.',
    review:  'Review',
  },
  deckMore:           'More',
  deleteDeck:         'Delete deck',
  cardsCount:         n => `${n} ${n === 1 ? 'card' : 'cards'}`,
  freqDomainDeck:     'JLPT words',
  freqDomainJmdict:   'Beyond JLPT',
  resetStats:        'Reset all',
  resetConfirm:      'Erase all progress? This cannot be undone.',
  kana:              'Kana',
  jlptVocab:         'JLPT Vocabulary',
  globalSummary:     'Global summary',
  new:               'New',
  learning:          'In progress',
  mastered:          'Mastered',
  dueNow:            'Due now',
  // The same state as dueNow, in the record cell that owns the
  // schedule: a figure, so one word rather than a phrase (plan 089).
  dueValue:          'Now',
  reviewThisCard:    'Review this card',
  // The entry's record (plan 235): the schedule's cell, when the card is
  // due, is the door to its review; and the word that replaces JMdict's
  // star on a common word.
  dictReview:        'Review',
  dictCommon:        'common',
  total:             'Total',
  overview:        'Overview',
  streak:          'Streak',
  resultNotSaved:  "This answer could not be saved to your record and will not appear in it.",
  accuracy:        'Accuracy',
  dueToday:        'Due today',






}

// ── Phrases analyser ────────────────────────────────────────────
const phraseAnalyzer = {
  // 解析駅 — the merged analyser (plan 027). One station, three
  // platforms: 文字 / 写真 / 動画. The phraseAnalyzer* keys below are
  // kept for now; they still name the section wherever the old copy
  // has not been retired yet.
  analyzerTitle:       'Analyzer',
  analyzerDesc:        'Anything Japanese you ran into\nTyped, photographed, or captioned\nTaken apart word by word',
  sourceText:          'Text',
  sourcePhoto:         'Photo',
  sourceVideo:         'Video',
  sourceTextHint:      'Type or paste Japanese',
  sourcePhotoHint:     'Shoot or upload a picture',
  sourceVideoHint:     'A YouTube link and its subtitles',
  sourceSong:          'Song',
  sourceSongHint:      'An audio file, transcribed into lyrics',
  // 運行履歴 (plan 040) — the stamp and count for a session row in the
  // merged history list.
  sourceVideoShort:    'From a video',
  sessionSentenceCount: n => `${n} ${n === 1 ? 'sentence' : 'sentences'}`,
  platformUnit:        'Platform',
  platformNumber:      n => `platform ${n}`,
  // 路線図 (plan 028) — the Passage drawn as a line whose stops are its
  // Sentences, one of them open at a time.
  routeMap:            'Route map',
  stopsInPassage:      n => `${n} ${n === 1 ? 'sentence' : 'sentences'}`,
  stopNumber:          (i, n) => `Sentence ${i} of ${n}`,
  // 追従 (plan 034) — following the video's clock along the line.
  followPlayback:      'Follow the video',
  // 改札口 (plan 029) — the three intakes.
  intakeTextLead:      'Type or paste anything Japanese.',
  intakePhotoLead:     'A page, a sign, a screenshot — anything with Japanese on it.',
  intakeVideoLead:     'Paste the link, let the 字幕取り bookmark fetch the subtitles — or drop a file.',
  intakeSongLead:      'Choose a song: its lyrics arrive, each line at its time.',
  shootPhoto:          'Shoot',
  pickPhoto:           'Choose',
  charCount:           n => `${n} character${n === 1 ? '' : 's'}`,
  // Must agree with routes/video.py:50 (_MAX_UPLOAD_BYTES = 1 MB).
  subtitleAccepted:    'SRT, VTT, ASS, LRC and TXT · up to 1 MB',
  windowLabel:         'Section',
  windowFrom:          'From',
  windowTo:            'To',
  windowFormatHint:    'mm:ss or seconds',
  // 改札口 / mining copy (2026-08-27). "Mine" and "cloze" were both
  // jargon on the primary action of the screen; these say what the
  // buttons do instead.
  notJapaneseLine:     'Not Japanese — shown as it appears in the subtitles, with no breakdown.',
  notJapaneseShort:    'not Japanese',
  addToDeck:           'Add to deck',
  cardOptions:         'Options',
  clozeExplain:        'A fill-in-the-blank card hides this word in the sentence, so you recall it from context rather than from a list.',
  addCloze:            'Add fill-in-the-blank',
  changeSource:        'Change what you are studying',
  // The stub strip and the working rail (the control-room redesign).
  // Navigation is plain-language-first on this screen: Japanese stays
  // on the content and the small accents, the controls speak the
  // learner's own language.
  reopenIntake:        'Add another passage',
  searchPassage:       'Search the passage…',
  filterStops:         'Filter the sentences',
  filterAll:           'All',
  filterKept:          'Kept',
  filterHasNew:        'New words',
  stopsShown:          (n, total) => `${n} of ${total} sentences shown`,
  keepAllIPlusOne:     'Keep all i+1',
  // The smart furigana's three settings.
  furiganaAll:         'All',
  // "only" is what makes the three exclusive, and being one of three
  // segments already says that. The word cost 60px of a 271px control
  // on a phone -- enough to break the dial onto two lines.
  furiganaUnknown:     'Unknown',
  furiganaNone:        'None',
  tokensCount:         n => `${n} ${n === 1 ? 'token' : 'tokens'}`,
  // The concourse cards' record column, and the player's transport.
  passagesCap:         'Passages',
  lastUsedCap:         'Last used',
  playVideo:           'Play',
  pauseVideo:          'Pause',
  muteVideo:           'Mute the video',
  unmuteVideo:         'Unmute the video',
  videoVolume:         'Volume',
  videoVolumePct:      pct => `${pct}%`,
  // The keyboard map under the stage.
  kbdToken:            'token',
  kbdSentence:         'sentence',
  kbdPlay:             'play',
  dockNoEntry:         'No dictionary entry for this word.',
  // 部品 — the card of a part of a line no entry explains (plan 363).
  partWord:            'Word',
  partParticle:        'Particle',
  partEnding:          'Ending',
  partInterjection:    'Interjection',
  partPronoun:         'Pronoun',
  partConjunction:     'Conjunction',
  partAdverb:          'Adverb',
  partPrefix:          'Prefix',
  partSuffix:          'Suffix',
  partVerb:            'Verb',
  partAdjective:       'Adjective',
  partInLine:          'In the sentence',
  partMaybe:           'The words it may be',
  partUnexplained:     'No explanation in the app yet.',
  // 机 — the analyser on three columns (plan 134).
  prevSentence:        'Previous sentence',
  nextSentence:        'Next sentence',
  replaySentence:      'Replay the sentence',
  loopSentence:        'Loop the sentence',
  pauseEachSentence:   'Pause at the end of each sentence',
  playbackRate:        r => `${r}×`,
  playbackSpeed:       r => `Speed: ${r}×`,
  showVideo:           'Show the video',
  hideVideo:           'Hide the video',
  // The video folded away, the Passage as lyrics (plan 316).
  lyricsLines:         n => (n === 1 ? 'The passage\'s sentence' : `The passage's ${n} sentences`),
  playFromLine:        'Play from this line',
  // 歌: a song, its audio transcribed (plan 317).
  songChoose:          'Choose a song',
  songChange:          'Change',
  songAccepted:        'MP3, M4A, WAV… · up to 7 min',
  songCut:             'Only the first 7 minutes will be transcribed.',
  songLyrics:          'Lyrics',
  songLyricsOptional:  'optional',
  songLyricsHint:      'Paste them here: they become the lines you study, and the song only gives their timing.',
  songTranscribe:      'Transcribe',
  songTranscribing:    'Transcribing',
  songPrivacy:         'Google transcribes the audio, then it’s forgotten.',
  songStays:           'The song stays on this device.',
  songRefile:          'Choose the file to listen',
  songRefileNote:      name => `${name} stayed on the device it was added on.`,
  songUnreadable:      'This audio file can’t be read on this device.',
  songTooLong:         'This song is too long.',
  songTooShort:        'This file is too short for a song.',
  songAllowance:       'You’ve added today’s songs. Come back tomorrow.',
  songUnavailable:     'Songs can’t be transcribed right now.',
  songBusy:            'Too many songs are being transcribed right now. Try again in a minute.',
  songUnheard:         'No sung lyrics were heard in this song.',
  songNotJapanese:     'This song has no Japanese lyrics.',
  songLyricsUnmatched: 'The lyrics pasted don’t match the song.',
  songFailed:          'The song couldn’t be transcribed. Try again.',
  furiganaNow:         label => `Furigana: ${label}`,
  wordsInSentence:     'The words in the sentence',
  // The text desk: the words list folded to one line (plan 235).
  wordsFoldCap:        'Words in the sentence',
  explanationTitle:    'The sentence explained',
  // The desk's panel, its three faces (plan 242).
  panelFaces:          'What the panel shows',
  faceWord:            'Word',
  facePoint:           'Point',
  faceGrammar:         'Grammar',
  faceExplain:         'Construction',
  explainThisSentence: 'Explain the sentence',
  explanationOpen:     'Explanation open',
  writtenHere:         s => `here: ${s}`,
  dictAnalyseSentence: 'Analyze this sentence',
  windowWhole:         'whole video',
  windowSpan:          m => `${m} selected`,
  windowBackwards:     'The end must come after the start.',
  historyTitle:        'History',
  dateToday:           'today',
  dateYesterday:       'yesterday',
  dateDaysAgo:         n => `${n} days ago`,
  phraseAnalyzerTitle: 'Phrase analyzer',
  phraseAnalyzerDesc:  'Paste a sentence, see it taken apart\nEvery word, its reading, your history with it\nFor the one you almost understood',
  phraseAnalyzer:      'Phrase analyzer',
  phrasePlaceholder:   'Type or paste a Japanese phrase…',
  analyze:             'Analyze',
  showHistory:         'History',
  hideHistory:         'Hide history',
  // ── 帳 — the passages first (plan 136) ──
  shelfAll:            'All',
  shelfKept:           'Kept',
  passageKept:         'Kept',
  shelfFilter:         'Show',
  shelfSearch:         'Search your passages…',
  shelfEmpty:          'No passages yet: what you analyze on the right will show here.',
  shelfNoMatch:        'No passage matches.',
  shelfEmptyPhone:     'Your passages will show here: paste Japanese or a YouTube link above, or take a photo.',
  newPassage:          'New passage',
  entryPlaceholder:    'Paste Japanese or a link…',
  dropHere:            'Drop it here: subtitles or a picture',
  phraseAnalyzeError:  "Couldn't analyze this phrase. Try again.",
  clickForDetails:     'Click for the definition and stats',
  inThisPhrase:        'In this phrase',
  appDefinition:       'Definition in the app',
  cardStats:           'Card stats',
  totalReviews:        'Reviews',
  correctReviews:      'Correct',
  interval:            'Interval',
  days:                'days',
  nextReview:          'Next review',
  status_mastered:     'Mastered',
  status_learning:     'Learning',
  status_new:          'New',
  status_not_started:  'Not in deck',
  status_due:          'Due now',
  sentenceLevel:       level => `Estimated level: ${level}`,
  unknownWords:        'unknown words',
  offDeckWords:        'not taught by the app',
  iPlusOne:            'One step beyond you',
  alreadyExplained:    'already explained',
  // 保存 (plan 039) — pinning a Sentence into the bank.
  keepSentence:        'Keep this sentence',
  unkeepSentence:      'Stop keeping this sentence',
  // 歌 (plan 215) — a song's own deck, from the analyser's result.
  songDeckOpen:        'Make a deck of this song',
  songDeckShort:       'Deck',
  dockGrammar:         'Grammar',
  dockWords:           'Words',
  dockExplain:         'Explain',
  dockKeep:            'Keep',
  dockKept:            'Kept',
  // 表示 (plan 263) — the phone result's Display sheet.
  displayOpen:         'Display',
  displayFurigana:     'Furigana',
  displayRomaji:       'Rōmaji',
  displayRomajiOff:    'Hidden',
  displayRomajiOn:     'Shown',
  displayTranslation:  'Translation',
  displayTranslationOff: 'Hidden',
  displayTranslationOn:  'Shown',
  displayTranslationExplain: 'Explain translates a line',
  displayDone:         'OK',
  // 保存 (plan 263) — keeping a line puts it in a deck.
  keepTitle:           'Keep',
  keepIn:              'Keep in',
  keepChange:          'Change',
  keepDeckChange:      name => `Deck ${name}. Change deck`,
  keepNewDeck:         'New deck',
  keepNewSongDeck:     'New deck · this song',
  keepThisSong:        'This song’s deck',
  keepNew:             'New',
  keepTakesBoth:       'Words and lines',
  keepTakesWords:      'Words only',
  keepTakesLines:      'Lines only',
  keepLine:            'The line',
  keepLines:           n => `The lines · ${n}`,
  keepAndOthers:       n => `and ${n} more`,
  keepMoreLines:       n => `Pick more lines · ${n}`,
  keepEditLines:       'Change the lines',
  keepItsWords:        n => `Its words · ${n}`,
  keepTheirWords:      n => `Their words · ${n}`,
  keepKnown:           'known',
  keepMoreWords:       n => `Show ${n} more word${n === 1 ? '' : 's'}`,
  keepDeckWordsOnly:   'This deck only takes words.',
  keepDeckLinesOnly:   'This deck only takes lines.',
  keepCards:           n => `Keep · ${n} card${n === 1 ? '' : 's'}`,
  keepNothing:         'Nothing to add',
  keepNoDeck:          'Keep without a deck',
  keepUseDeck:         name => `Keep in ${name}`,
  keepNameOk:          'OK',
  keepLinesTitle:      'Lines',
  keepLinesOf:         (n, total) => `${n} of ${total}`,
  keepAll:             'Tick all',
  keepPickKept:        n => `Kept · ${n}`,
  keepPickUnknown:     'With an unknown word',
  keepPickNone:        'None',
  keepHeld:            'already in the deck',
  keepValidate:        n => `Done · ${n} line${n === 1 ? '' : 's'}`,
  songDeckTitle:       'Make it yours',
  songDeckName:        'Deck name',
  songDeckHolds:       'What the deck holds',
  songDeckWords:       'Words',
  songDeckLines:       'Lyrics',
  wordsSheetTitle:     'The words',
  wordsSheetCount:     (n, fresh) => `${n} word${n > 1 ? 's' : ''}${fresh ? ` · ${fresh} new` : ''}`,
  songDeckWordsDesc:   'To understand the song, word by word',
  songDeckLinesDesc:   'Every line and its reading, to sing it',
  songDeckCreate:      n => `Create the deck · ${n} card${n > 1 ? 's' : ''}`,
  explainCap:          'Explanation',
  explainFailedTitle:  'No explanation for now',
  askHintSentence:     'A question about this line? A short, precise answer.',
  askOffTopicSentence: 'I only answer questions about this sentence.',
  songDeckMaking:      'Making it',
  songDeckFailed:      "Couldn't make the deck. Try again.",
  songDeckLimit:       "Your plan's deck or card limit is reached: part of the song is left out.",
  grammarSpotted:      'Grammar spotted',
  explainSentence:     'Explain',
  explainAgain:        'Explain again',
  // The level of politeness a line is said in (plan 329), read from how it
  // ends: the badge under a sentence's translation.
  registerPlain:       'Plain form',
  registerPolite:      'Polite form',
  registerKeigo:       'Keigo',
  // 骨組み (plan 311): the line's frame -- what each part does, the
  // roles of study/frame.ROLES, and what the line leaves unsaid.
  frameLabel:          'How the line is built',
  frameRoles: {
    topic: 'Topic', subject: 'Subject', object: 'Object', target: 'Target',
    time: 'Time', place: 'Place', means: 'Means', reason: 'Reason',
    condition: 'Condition', contrast: 'Contrast', purpose: 'Purpose', quote: 'Quote',
    modifier: 'Modifier', predicate: 'Predicate',
  },
  frameFrom:           { before: 'from the line before', after: 'from the line after' },
  frameLeftOut:        word => `${word}, left out`,
  explaining:          'Explaining…',
  explainFailed:       'The explanation did not come through. Try again.',
  explainUnavailable:  'Explanations are unavailable right now. Try again shortly.',
  explainLimitReached: "That's every explanation for today. They're back tomorrow.",
  passageTruncated:    n => `Only the first ${n} ${n === 1 ? 'sentence was' : 'sentences were'} analyzed.`,
  sentenceAnalysisUnavailable: 'Analysis is temporarily unavailable for this sentence.',
  mineToDeck:          'Mine',
  inDeck:              'In deck',
  alreadyInDeck:       'Already there',
  chooseDeck:          'Choose a deck',
  noDeckOfType:        'No deck of this type yet',
  clozeCreated:        'Cloze card created',
  mineFailed:          "Couldn't add this card. Try again.",
  cannotMineOffDeck:   'Not in the app deck',
  // The same fact at legend length. The key sits beside MASTERED,
  // LEARNING and NEW and has to read as one of them; the sentence
  // above stays where it explains a dead control (MineButton's
  // title), which is the one place it earns its words.
  offDeckKey:          'Not in a deck',
  takePhoto:           'Take a photo',
  chooseImage:         'Choose an image',
  ocrRecognizing:      'Reading the image…',
  ocrReading:          'Reading the image…',
  cropHint:            'Drag a box around the text you want. Arrow keys nudge it.',
  useThisArea:         'Read this area',
  useWholeImage:       'Use the whole image',
  ocrLocalOption:      'Read on my device instead (private, much less accurate)',
  ocrTooLarge:         'That image is too large. Try cropping to a smaller area.',
  ocrLimitReached:     "You've hit today's image limit. Try again tomorrow.",
  ocrUnavailable:      "Image reading isn't available right now. Try again shortly.",
  ocrCheckText:        'Check the text before analyzing — OCR is not always right.',
  ocrFailed:           "Couldn't read this image. Try another, or type it in.",
  imageTooLarge:       'This image is too large.',
  hearThis:            'Hear this',
  hearSentence:        'Hear this sentence',
  hearToken:           s => `Hear ${s}`,
  entryDeleted:        'Removed from your history',
  undo:                'Undo',
  addToAnotherDeck:    'Add to another deck',
  mineAdded:           'Added to your deck',
  mineAlready:         'That card was already in the deck',
}

// ── Video ─────────────────────────────────────────────────
const video = {
  videoTitle:          'Video',
  videoDesc:           "Study a video's Japanese subtitles\nLive, colour-coded by what you already know\nA photo of the world with a soundtrack",
  videoUrlOptional:    'Video link',
  // Shown only where the server can fetch a link itself. It names the
  // subtitles rather than the mechanism -- the learner does not need to
  // know a proxy is involved, only what they get.
  analyzeThisLink:     'Get the subtitles',
  // ── The video intake as a column (plan 136) ──
  // One filled action: set up the bookmark until it has been used, then
  // open the video on YouTube, where it is tapped.
  grabInstall:         'Set up the 字幕取り bookmark',
  grabInstallSay:      'One minute, once: after that it brings the subtitles of any YouTube video here.',
  grabThenSay:         'Then tap your 字幕取り bookmark: the subtitles arrive here.',
  grabInstallLink:     'Set up the bookmark',
  chooseSubtitles:     'Choose a subtitle file',
  // 足す (plan 317b, the owner's pick E3): the entry line's one ＋ and
  // the sheet of every way in it opens.
  entryWays:           'Add a photo, a video, a song or subtitles',
  entryWaysTitle:      'Add',
  entrySubtitles:      'Subtitle file',
  copyBookmarklet:     'Copy the 字幕取り bookmark',
  bookmarkletCopied:   'Copied! Now do step 2',
  downsubHint:         'Downloads a .vtt file to choose here — useful when the bookmark will not work.',
  grabEmpty:           'The grabbed subtitles were empty — try again from the video page.',
  // The bookmark's own alerts, on youtube.com: baked in the learner's
  // language at the moment of copying (lib/captionGrab.js). tutTrouble1
  // quotes the first sentences of grabAlertNoJapanese and
  // grabAlertNotReady -- a test holds them in step.
  grabAlertNotYoutube:  'Open the YouTube video first.',
  grabAlertNoVideo:     'No video on this page.',
  grabAlertNotReady:    'Page not ready: reload it and try again.',
  grabAlertNoSubtitles: 'This video has no subtitles.',
  grabAlertNoJapanese:  'No Japanese subtitles. Available: ',
  grabAlertEmpty:       'The subtitles came back empty: try again.',
  grabAlertFailed:      'Subtitle grab failed: ',
  // ── The bookmark tutorial ──
  tutTitle:            'Set up the 字幕取り bookmark',
  tutWhat:             'The idea: we save a small "magic address" as a bookmark in your browser. Opening that bookmark while you are on a YouTube video grabs its Japanese subtitles and brings you back here with the analysis started. Nothing to install, no extension, no account.',
  tutStep1Title:       'Copy the bookmark address',
  tutStep1Body:        'This button puts the address in your clipboard. It starts with "javascript:" — that is normal; it is the part that does the work.',
  tutStep2Title:       'Create the bookmark in your browser',
  tutStep2Body:        'The gesture depends on the device — pick yours:',
  tutDeviceLabel:      'Device',
  tutDeviceDesktop:    'Computer',
  tutDesktop1:         'Show the bookmarks bar: Ctrl+Shift+B (⌘+Shift+B on Mac).',
  tutDesktop2:         'Right-click the bar → "Add page…" (Chrome/Edge) or "New bookmark…" (Firefox).',
  tutDesktop3:         'Name: 字幕取り. In the URL field, paste the copied address, then save.',
  tutAndroid1:         'In Chrome, on any page, tap ⋮ then the star ☆: a bookmark is created.',
  tutAndroid2:         'Reopen ⋮ → Bookmarks, long-press that new bookmark → Edit.',
  tutAndroid3:         'Name: 字幕取り. Clear the URL, paste the copied address, save.',
  tutIphone1:          'In Safari, on any page, tap Share (the square with an arrow) → "Add Bookmark" → Save.',
  tutIphone2:          'Open Bookmarks (the book icon) → Edit, then tap that bookmark.',
  tutIphone3:          'Name: 字幕取り. Replace the address with the copied one, tap Done.',
  tutStep3Title:       'Use it on a video',
  tutStep3a:           'Open the video on the youtube.com site, in the browser — not in the YouTube app, which cannot see your bookmarks',
  tutStep3b:           'Computer: click 字幕取り in the bookmarks bar. Phone: type 字幕取り in the address bar and tap the bookmark it offers.',
  tutStep3c:           'The page comes back here on its own and the analysis starts with the Japanese subtitles — the video playable beside it.',
  tutTroubleTitle:     'If it does not work',
  tutTrouble1:         'The bookmark tells you itself: "No Japanese subtitles" means the video has no Japanese track — there is nothing to grab. "Page not ready": reload the video page and try again.',
  tutTrouble2:         'As a last resort, this page\'s DownSub link downloads a .vtt file: drop it in the 字幕 zone below, the result is the same.',
  uploadSubtitles:     'Upload a subtitle file (.srt, .vtt, .ass)',
  openOnYoutube:       'Open on YouTube',
  windowStart:         'Start (seconds)',
  windowEnd:           'End (seconds)',
  windowCapped:        'The window was capped at 5 minutes.',
  // The busy line is per-source: the same string said "Analyzing the
  // subtitles…" over a typed Sentence, because a 動画 string was being
  // rendered for all three platforms.
  analyzingText:       'Reading what you wrote…',
  analyzingPhoto:      'Reading the text from your photo…',
  analyzingVideo:      'Analyzing the subtitles…',
  analyzingSong:       'Transcribing the song — this can take a minute.',
  captionsUnavailable: "Couldn't get this video's captions.",
  subtitleTooLarge:    'This subtitle file is too large.',
  transcriptTooLong:   'This transcript is too long. Paste a shorter part of it.',
  videoStillPreparing: 'A video is still being prepared. Wait for it, then add the next one.',
  // 動画 — why a video did not open (plan 215). The server names each
  // refusal with a code; these say it in the learner's language
  // (components/analysis/videoErrors.js), never the server's English.
  subtitleNotUtf8:     'This file is not UTF-8. Japanese .srt files are often Shift-JIS: save it again as UTF-8 (any text editor can), then try again.',
  subtitleParseFailed: 'This subtitle file is malformed and could not be read.',
  subtitleUnknownFormat: 'Unrecognised subtitle format. Choose an SRT, VTT, ASS, LRC or TXT file.',
  subtitleNoCues:      'There are no lines to read in these subtitles.',
  transcriptNoTimestamps: 'No timestamps found. Copy the whole transcript panel from YouTube (each line should start with a time, like 0:18).',
  videoNotYoutube:     'That link is not a YouTube video.',
  videoLinkFetchOff:   'This server cannot fetch subtitles from a link. Use the 字幕取り bookmark, or add a subtitle file.',
  videoLinkAllowanceMine: 'You have used today’s link allowance. Add a subtitle file, or come back tomorrow.',
  videoLinkAllowanceApp: 'Today’s link allowance for the whole app is used up. Add a subtitle file, or come back tomorrow.',
  // ── 図書館 — the public library of analysed videos (plan 322) ──
  videoLibraryAllowance: 'You have opened today’s allowance of library videos. Come back tomorrow.',
  vlibTitle:        'Video library',
  vlibAllKinds:     'All kinds',
  vlibKind:         'Kind of video',
  vlibMine:         'My videos',
  vlibKinds: {
    music: 'Music', podcast: 'Podcast', drama: 'Drama & film', variety: 'Variety', news: 'News',
    vlog: 'Vlog', lesson: 'Lesson', gaming: 'Gaming', other: 'Other',
  },
  vlibEmpty:        'No video yet: the ones you analyze from a link will be added for everyone.',
  vlibEmptyMine:    'You have not opened a library video yet.',
  vlibError:        'The library did not load.',
  vlibMore:         'Show more',
  videoNoJapanese:     'This video has no Japanese subtitles. Try another video, or add a subtitle file yourself.',
  videoSubtitlesOff:   'This video has its subtitles turned off.',
  videoSubtitlesEmpty: 'This video’s Japanese subtitle track is empty.',
  videoUnavailable:    'This video is unavailable.',
  videoYoutubeRefused: 'YouTube refused to hand over this video’s subtitles. The 字幕取り bookmark or a subtitle file will get through.',
  videoYoutubeUnreachable: 'Could not reach YouTube. Try again in a moment.',
  videoTranscriptFailed: 'Reading these subtitles went wrong. Try again.',
  videoStalled:        'Preparing the subtitles stalled on the way. Try again.',
  breakThisDown:       'Break this down',
  seekToSentence:      'Jump to this sentence',
  // 案内表示 — the notices under the intake. An `info` notice is a fact
  // about the Passage, not a failure, and must never wear --danger.
  passageReady:        n => `${n} ${n === 1 ? 'sentence' : 'sentences'} ready`,
  analysisFailed:      'That did not work',
  noticeDismiss:       'Dismiss',
  analysisResult:      'Analysis',
  clearPassage:        'Clear',
  clearPassageHint:    'Empty the analyser and start again',
}

// ── Reading ───────────────────────────────────────────────
const reading = {
  readingTitle:         'Reading practice',
  readingDesc:          'Real sentences, pitched at your level\nBy grade, by frequency, or from your own cards\nRead first, check after',

  // Frequency source: which word list (byLevel/byFrequency/byMastery,
  // selectStudySource, selectTier, loadError live in `quiz` above —
  // shared with the other frequency-tier pickers in the app).
  selectDomain:          'Choose a word list',
  domainVocabDeck:       'Curated deck',
  domainVocabDecDesc:    'The graded deck, N5 through N1',
  domainVocabJmdict:     'Full dictionary',
  domainVocabJmdictDesc: 'The whole dictionary, commonest first',
  tierLabel:             'Tier {n}',
  jumpToTier:            'Jump to tier…',


  // Mastery source: shown instead of a phrase when the learner doesn't
  // have enough learning/mastered vocabulary yet for a full sentence.
  notEnoughMasteryWords: 'Not enough words in learning or mastered state yet — keep studying and check back for this mode.',

  readingFetchError:    "Couldn't load a phrase. Try again.",
  writeWhatYouSaw:      'Write what you saw, in romaji',
  // The clock at the "No limit" pace (Settings › Reading pace).
  readingUntimed:       'No time limit',
  romajiPlaceholder:    'e.g. konnichiwa',
  // The play button a phrase arrives behind (ReadingPieces' PlayButton).
  readingPlay:          'Show the sentence and start the timer',
  // The reading's clock (ReadingTimer): "4.5s".
  timerSeconds:         s => `${s.toFixed(1)}s`,
  correct:              'Correct!',
  incorrect:            'Not quite',
  correctRomaji:        'Correct romaji',
  // The practice card (plan 185): the grammar point's tag at the card's
  // top, on the answer and (translation) on the prompt; and, for a screen
  // reader, what the figure in the answer's well counts and the name of
  // the words missed under it.
  pcardPoint:           'Point',
  pcardUse:             'Use',
  pcardMatched:         'matched',
  pcardMissed:          'Words missed',
  nextPhrase:           'Next phrase',
  translation:          'Translation',

  // Word-by-word breakdown toggle + its per-word navigation
  // (ReadingRun.jsx, DictationRun.jsx) — shown once a phrase has been
  // graded.
  showBreakdown:        'Show breakdown',
  breakdownSentence:    'Break down the sentence',
  hideBreakdown:        'Hide breakdown',
  preparingBreakdown:   'Preparing breakdown…',
  // The settled failure, which 書取 can actually reach: its breakdown
  // is only asked for at the reveal (the sentence does not exist on
  // the client before that), so a dead model is visible here in a way
  // reading practice's own long prefetch window hides. 読解 shows it
  // too, for the slow or retrying call its prefetch does not outrun.
  breakdownUnavailable: 'Breakdown unavailable',
  // The comprehension passage, sentence by sentence (PassageBreakdown):
  // the chevron's name, and the caption over the points the text was
  // written around.
  openSentence:         'Open this sentence',
  closeSentence:        'Close this sentence',
  grammarInText:        'Grammar in this text',
  jumpToTokenNamed:      s => `Go to ${s}`,
  detailsForToken:       s => `Details for ${s}`,
  detailsForKanji:       k => `Details for the kanji ${k}`,
}
// ── Reading comprehension ────────────────────────────────────────────
const readingComprehension = {
  readingComprehensionTitle: 'Reading comprehension',
  readingComprehensionDesc:  'Short passages, then questions\nThe reading half of the exam, rehearsed\nN5 through N1',
  
  question:                   'Question',
  yourAnswer:                 'Your answer',
  gradeCorrect:               'I got it right',
  gradeIncorrect:             'I got it wrong',
  questionTypeComprehension: "Comprehension",
  questionTypeVocabulary: "Vocabulary",
  questionTypeGrammar: "Grammar",
  questionTypeInference: "Inference",
}
// ── Translation mode ──────────────────────────────────────────────
// TranslationRun.jsx reuses reading/quiz's existing keys wholesale
// for everything the two screens share (byLevel*, byFrequency*,
// byMastery*, selectStudySource, selectLevel, selectDomain, selectTier,
// domainVocabDeck*/domainVocabJmdict*, tierLabel, jumpToTier, submit,
// loadError, retry, score, streak, translation,
// yourAnswer, gradeCorrect/gradeIncorrect, nextPhrase) — only the
// genuinely new keys live here.
const translationMode = {
  translationTitle:      'Translation',
  translationDesc:       'Put it into Japanese yourself\nA reference answer, and a read on yours\nThe hard direction, on purpose',
  translationFetchError: "Couldn't load a phrase. Try again.",
  japanesePlaceholder:   'Write it in Japanese…',
  // The tutor's review as a shape, not a paragraph (routes/translation.py).
  reviewCorrect:         'Correct',
  reviewAcceptable:      'Acceptable',
  reviewPartial:         'Partly right',
  reviewIncorrect:       'Incorrect',
  reviewGood:            'What worked',
  reviewFix:             'To fix',
  // The review's weights and its Détail (plan 330): a real error and a
  // correct line a native would say otherwise, and the button that asks the
  // asking for the fuller explanation of one of them.
  reviewNatural:         'More natural',
  reviewDetail:          'Detail',
  reviewExplain:         'Explain in detail',
  reviewInChat:          'In the chat',
  // The question the button puts to the asking, in the learner's voice.
  reviewAsk: (n, given, fix) => (given && fix
    ? `Explain point ${n}: «${given}» → «${fix}»`
    : given ? `Explain point ${n}: why «${given}» goes` : `Explain point ${n}: why «${fix}» is added`),
  askDetailWhat:         'What happened',
  askDetailRule:         'The rule',
  askDetailExamples:     'Examples',
  reviewGrammarUsed:     'used',
  reviewGrammarMissed:   'not used',
  analyzingTranslation:  'Analyzing your translation…',
  analysisUnavailable:   'Analysis unavailable — judge against the reference above.',
}
// ── 書取 — dictation ──────────────────────────────────────────
// DictationRun.jsx reuses the shared study/quiz keys wholesale
// (selectLevel, leaveLevels, stationJlpt, submit, retry, yourAnswer,
// translation, nextPhrase, examAudioPause/
// examAudioPending/examAudioUnavailable) — only the genuinely new
// keys live here.
//
// The answer is written in romaji, and the copy says so everywhere it
// asks for one: a Japanese keyboard is a separate install on a laptop
// and a separate keyboard on a phone, so "in Japanese" was asking most
// learners for something they cannot type. Kana and kanji answers still
// measure full — the backend tries all three forms — the field just
// names the one they have.
const dictationMode = {
  dictationTitle:        'Dictation',
  dictationDesc:         'Write down what you hear, in romaji\nTwo listens, and no more\nN5 through N1',
  dictationFetchError:   "Couldn't load a clip. Try again.",
  dictationCheckError:   "Couldn't mark your answer. Try again.",
  dictationPlaceholder:  'Write what you heard, in romaji…',
  dictationPrompt:       'Write what you heard, in romaji',
  dictationListen:       'Listen',
  dictationListensLeft:  n => (n === 1 ? '1 listen left' : `${n} listens left`),
}

// ── 作文 — composition (plan 125) ───────────────────────────────
// CompositionRun.jsx reuses the shared keys wholesale (selectLevel,
// leaveLevels, stationJlpt, submit, retry, yourAnswer,
// japanesePlaceholder, analysisUnavailable, nextPhrase,
// pcardPoint, glLesson, the review* keys, the breakdown and
// explain keys) — only the genuinely new keys live here.
const compositionMode = {
  compositionTitle:        'Composition',
  compositionDesc:         'Write a sentence with the point you are shown\nA tutor reads it back to you\nN5 through N1',
  compositionFetchError:   "Couldn't load a grammar point. Try again.",
  compositionPrompt:       'Write a sentence using',
  analyzingComposition:    'Reading your sentence…',
  // The day's reviews are spent (routes/composition.py, 429). The run
  // goes on: the check still prints and the rating still counts.
  compositionLimitReached: "That's every review for today — your check and your grade still count. The tutor is back tomorrow.",
}

// ── 会話 — conversation (plan 217) ──────────────────────────────
// Someone speaks to the learner in a place (a konbini's till, a
// station's gate, a client's office) and they answer: by choosing among
// three replies, by writing what they are told to say, or freely, the
// other person played by the model. ConversationStation lists the
// scenes, ConversationRun rides one; the tutor's review, the practice
// card and the rating bar keep their own shared keys.
const conversationMode = {
  conversationTitle:   'Conversation',
  conversationDesc:    'Someone speaks to you: answer them\nChoose, translate or speak freely\nN5 through N1',
  cvsFetchError:       "Couldn't load the conversation. Try again.",
  cvsModeLabel:        'How you answer',
  cvsLevelLabel:       'Grade',
  cvsModes:            { choose: 'Choose', translate: 'Translate', free: 'Free talk' },
  cvsEmpty:            'No conversation at this grade yet.',
  // The station's search (plan 246): the well, its count, and what it
  // says when the grade holds nothing of the query.
  cvsSearchPlaceholder: 'Find a scene…',
  cvsCount:            n => (n === 1 ? '1 scene' : `${n} scenes`),
  cvsNoMatchHere:      level => `No ${level} scene matches that.`,
  cvsFoundAt:          levels => `Found at ${levels.length < 2 ? levels.join('') : `${levels.slice(0, -1).join(', ')} and ${levels.at(-1)}`}.`,
  cvsGoTo:             level => `Go to ${level}`,
  cvsNoMatch:          'No scene matches that.',
  cvsNoMatchHint:      'Try a place, a person or a word from the scene.',
  cvsClearSearch:      'Clear the search',
  cvsRecordAria:       (right, done) => `${right} of ${done} replies right`,
  cvsLeave:            'Scenes',
  cvsRepliesRated:     n => (n === 1 ? 'reply' : 'replies'),
  cvsStart:            'Start',
  cvsGoal:             'Your errand',
  cvsRouteAria:        (place, n, total) => `${place}, reply ${n} of ${total}`,
  cvsSay:              'Say',
  cvsTheReply:         'The reply',
  cvsRightMark:        'Right',
  cvsWrongMark:        'Wrong',
  cvsNext:             'Next',
  cvsFinish:           'Finish',
  cvsReplyLabel:       'Your reply',
  cvsReplyPlaceholder: 'Your reply, in Japanese or rōmaji…',
  cvsSend:             'Send',
  cvsAnswering:        who => `${who} is answering…`,
  cvsReading:          'Reading your reply…',
  // The day's tutor is spent (routes/conversation.py, 429): the run
  // goes on, measured and graded.
  cvsReviewLimit:      "That's every review for today — the measure and your grade still count. The tutor is back tomorrow.",
  cvsTalkLimit:        "That's every free-talk line for today. Choose and Translate still work — the free talk is back tomorrow.",
  cvsTalkOff:          'The free talk needs the tutor, and it is not available right now. Choose and Translate still work.',
  cvsTalkFailed:       'No answer came. Try again.',
  cvsTalkOver:         'Eight replies: the conversation ends here.',
  cvsOver:             'The conversation is over',
  cvsAgain:            'Again',
  cvsOther:            'Another scene',
}

// ── Dictionary ────────────────────────────────────────────
const dictionary = {
  dictionaryPlaceholder: 'Search a kanji, a kana or a meaning…',
  noResults:         'No results for',
  reading:           'Reading',
  romaji:            'Romaji',
  meaning:           'Meaning',
  examples:          'Examples',
  level:             'Level',
  listen:            'Listen',
  displayedKanji:    'kanji displayed',
  displayedEntries:  'entries displayed',
  displayedWords:   'words displayed',
  displayedPoints:  'points displayed',
  radical:           'Radical',
  // Additional dictionary keys used by screens
  dictAll:           'All',
  dictKanji:         'Kanji',
  dictVocab:         'Vocabulary',
  dictHiragana:      'Hiragana',
  dictKatakana:      'Katakana',
  // 文法 — the grammar collection: the 355 points of the JLPT line as
  // entries, narrowed by level in a second row of chips.
  dictGrammar:       'Grammar',
  dictLevels:        'Levels',
  dictLevelAll:      'All',
  // How the search reads the query: how strictly, and where.
  dictMatch:         'Match',
  dictMatchOptions:  { word: 'Whole word', start: 'Starts with', any: 'Anywhere' },
  dictSearchOptions: 'Search options',
  dictField:         'Search in',
  dictFieldOptions:  { all: 'All', japanese: 'Japanese', meaning: 'Meaning' },
  // The search was retried against a word the catalogue holds, because
  // what was typed found nothing. A statement, not a question.
  dictCorrectedFor:  'Results for',
  dictionaryPlaceholderGrammar: 'Search a point, a structure or a meaning…',
  // お気に入り — the shelf of kept entries (plan 093): the sixth chip,
  // the star on the plate in both states, and the shelf with nothing
  // on it yet.
  dictAdd:             'Add',
  dictAddToDeck:       'Add to a deck',
  dictFavorites:       'Favourites',
  dictFavorite:        'Favourite',
  dictFavoriteAdd:     'Keep in favourites',
  dictFavoriteRemove:  'Remove from favourites',
  dictFavoriteFailed:  "Couldn't save that.",
  dictFavoriteFull:    'Favourites are full — remove one first.',
  dictFavoritesEmpty:  'No favourites yet',
  dictFavoritesHint:   'The star on an entry keeps it here.',
  // 発見 — a grammar point's tour (plan 187b)
  tourLookQ:         p => `What does ${p} do?`,
  tourLookHint:      n => `${n === 2 ? 'Two' : 'Three'} sentences. Look where it sits, and what the translations say.`,
  tourIdea:          'I have an idea',
  tourSkip:          'Skip the lesson',
  tourGuessQ:        p => `What does ${p} mean?`,
  tourCheck:         'Check',
  tourThatIs:        p => `That one is ${p}.`,
  tourNotThis:       'That is not what these sentences do.',
  tourHint:          'Look at what the translations say.',
  tourGiven:         'Here it is.',
  tourGivenNote:     'Keep it in mind: it comes back at the end.',
  tourFound:         n => (n === 0 ? 'Well spotted, first time.' : n === 1 ? 'Well spotted, on the second try.' : `Well spotted, on try ${n + 1}.`),
  tourTerminus:      'What you found',
  tourNotLike:       p => `Not ${p}`,
  tourBoard:         'Board',
  tourReadLesson:    'Read the full lesson',
  tourRight:         'Yes.',
  tourNotQuite:      'Not quite.',
  tourMe:            'You',
  tourPlayScene:     'Play the scene',
  tourYourTurn:      'Your turn',
  tourYourLine:      'Your line',
  // 書く — the write (plan 187e).
  wrtAsk: 'Say it in Japanese',
  wrtWith: 'Using',
  wrtWords: 'Words to use',
  wrtField: 'Your sentence (kana or rōmaji)',
  wrtHint: 'kana · rōmaji',
  wrtCheck: 'Check',
  wrtFound: 'The pattern is there.',
  wrtMissing: 'The pattern is not there.',
  wrtModel: 'One way to say it',
  tourRecord: (date, tries, helped) => `Found on ${date} · ${helped ? 'rule given' : tries ? `${tries} miss${tries > 1 ? 'es' : ''}` : 'first time'}`,
  tourReplay: 'Redo the tour',
  tourReplayScene: 'Replay the scene',
  tourBackToLesson: 'Back to the lesson',
  // 発見 on the desk (plan 187f): the stops at the left, the plate at the right.
  tourStops: { look: 'Look', guess: 'Guess', found: 'Found', scene: 'In a scene', twist: "That's not all!", quiz: 'The quiz', terminus: 'Results' },
  tourNotionCount: (n, total) => `${n} of ${total}`,
  tourTries: n => `${n} miss${n > 1 ? 'es' : ''}`,
  tourRuleGiven: 'rule given',
  tourMissed: 'missed',
  tourToFind: 'To find',
  tourLedgerLater: 'The examples and the neighbours open at the terminus.',
  tourRouteAria: 'The tour\'s stops',
  tourLedgerAria: 'What you have found',
  tourAria:          p => `Discover ${p}`,
  // 194 — the ladder as steps, the plate, Construire typed, the tutorial's quiz
  glLadderBoard: 'Climb the ladder',
  lineAria: (group, at, of) => `This point: ${group}, step ${at} of ${of}`,
  lineMasteredAria: 'This point: mastered',
  lineChoose: 'Choose',
  lineBuild: 'Build',
  lineMastered: 'Mastered',
  lineAgain: 'again',
  lineRelapse: 'Relapse',
  chooseAsk: 'Which one fits?',
  chooseTrap: p => `${p}, the trap`,
  chooseRight: 'right',
  bldField: 'Your answer',
  bldFieldN: n => `Your answer, gap ${n}`,
  bldHint: 'kana or rōmaji',
  bldCheck: 'Check',
  bldRight: 'Right.',
  bldClose: 'Almost.',
  bldWrong: 'Not quite.',
  // How the sentence says the hole when another form was taken as right:
  // its register (plan 241), では in full or contracted (plan 295), or the
  // point's other spelling (plan 319: なきゃ for なくちゃ, され for せられ).
  bldOther: (said, register) => `The sentence says ${said}: the same, ${({
    plain: 'in plain speech',
    polite: 'in polite speech',
    full: 'with では in full',
    contracted: 'with では contracted, as speech says it',
    variant: 'in its other form',
  })[register] ?? 'in polite speech'}.`,
  mapAria: "The point's line",
  mapTutorial: 'Tutorial',
  mapNow: 'now',
  mapDone: 'done',
  mapAfter: days => `+${days} d`,
  mapSealed: 'its name opens with the answer',
  tourUsageHead: "That's not all!",
  tourQuizCount: (n, total) => `Question ${n} of ${total}`,
  tourQuizGap: 'Which one fits?',
  tourQuizKinds: { gap: 'The gap', meaning: 'The meaning', form: 'The form', use: 'The reply' },
  tourTrap: 'Trap',
  tourResults: 'Results',
  tourScore: (r, n) => `${r} of ${n}`,
  tourSheet: "The point's sheet",
  tourStart: 'Start: Choose 1',
  // 初見 — a kana or a kanji met for the first time (plan 216)
  glyphAria:         g => `Meet ${g}`,
  glyphNew:          { kana: 'New kana', kanji: 'New kanji' },
  glyphTwin:         { hiragana: 'in hiragana', katakana: 'in katakana' },
  glyphStops:        { read: 'Read', write: 'Write', use: 'In words' },
  glyphTraceQ:       'Trace each stroke from the dot to the ring.',
  glyphGiven:        'This stroke is drawn for you.',
  glyphTraced:       misses => (misses ? 'Traced.' : 'Traced first time.'),
  glyphShowMe:       'Show me',
  glyphShown:        'That is how it is written.',
  glyphBoardAria:    (g, n, total) => `Trace ${g}, stroke ${n} of ${total}`,
  glyphStart:        'Start',
  // 文法 — the lesson (plan 087): the pair marks over the steps, the
  // door on every card and the station's index, the gate's one button.
  glLesson:          'Lesson',
  glPoints:          'The points',
  glRule:            'Rule',
  glUse:             'Use',
  glCareful:         'Careful',
  glCompare:         'Compare',
  // The lesson's section heads (plan 235): each part found at a glance.
  glStructure:       'Structure',
  glForms:           'Forms',
  glConfuse:         'Not to be confused with',
  glMadeOf:          'Made of',
  glCombines:        'Goes into',
  glAll:             n => `All ${n}`,
  glFewer:           'Fewer',
  glBoard:           'Understood — board',
  glBlank:           'gap',
  glRegister: { neutral: 'Neutral', casual: 'Casual', polite: 'Polite', formal: 'Formal', written: 'Written' },
  dictBackToRadicals:'Back to radicals',
  dictModeSearch:    'Search',
  dictModeRadical:   'Radical',
  dictionaryPlaceholderRadical: 'Filter these results by radical…',
  dictionaryResults: n => `${n} result${n === 1 ? '' : 's'}`,
  dictRadicalNumber: (n) => `radical #${n}`,
  dictStrokesPlural: 'strokes',
  dictStrokeSingular: 'stroke',
  dictStrokeIndex:   'Stroke count index',
  // The entry while it opens (DictionaryDetail.jsx).
  loadingDictionary: 'Opening the entry…',
  dictStrokePrev:    'Fewer strokes',
  dictStrokeNext:    'More strokes',
  syllabaryMain:     'Main syllabary',
  syllabaryNSolo:    'ん',
  syllabaryVoiced:   'Voiced sounds',
  syllabaryYoon:     'Contracted sounds',
  syllabaryForeign:  'Foreign sounds',
  syllabaryLong:     'Long vowels',
  composingKanji:    'Made of these kanji',
  vocabExamples:     'Used in these words',
  kanaExamples:      'Read in these words',
  allReadings:       'All readings',
  readingsNoWords:   'No example words yet',
  // 割合 (plan 177): the share of the words that use each reading.
  readingsScopeLabel:  'Scope of the count',
  readingsScopeCourse: 'Course',
  readingsScopeAll:    'JMdict',
  readingsScopeHintCourse: (n) => `Share of the course's ${n} words that use each reading.`,
  readingsScopeHintAll:    (n) => `Share of JMdict's ${n} words that use each reading.`,
  readingsTier:      { core: 'Common', usual: 'Usual', rare: 'Rare' },
  readingsOfWords:   (n, total) => `${n} of ${total.toLocaleString('en-US')} word${total > 1 ? 's' : ''}`,
  readingsExamples:  (n) => `${n} example${n > 1 ? 's' : ''}`,
  readingsWholeShare: 'Word read as a whole',
  readingsShareLoading: 'Counting…',
  readingsShareError:   'The count could not be loaded.',
  readingsCourseEmpty:  (kanji) => `No word in the JLPT course uses ${kanji}.`,
  readingsCourseEmptyBody: 'The course count is empty. The full dictionary has words with this kanji.',
  readingsCountAll:  'Count over all of JMdict',
  // The two gates on the readings sheet. The Japanese half is the
  // heading and the plain-language half its caption (DESIGN.md, "Every
  // name is a pair") — never "ON'YOMI", which is the Japanese written
  // twice. The sheet's old 音 / 訓 squares said this to nobody who
  // could not already read them.
  readingsOnName:    'Chinese reading',
  readingsKunName:   'Japanese reading',
  // The 熟 on a word row whose reading belongs to the whole word
  // (今朝 けさ, 時計 とけい), not to the kanji the row is about.
  readingsWhole:     'Read as a whole word',
  // Plan 276: the sheet a kanji card's two register names open
  // (components/study/ReadingsHelp, domain/readingsHelp).
  readingsHelpCap:   'The two readings',
  readingsHelpOn:    'It came from China with the kanji and is written in katakana. It is mostly the reading of words of several kanji.',
  readingsHelpKun:   'The Japanese word the kanji came to write, in hiragana. Often the kanji alone, or followed by kana.',
  readingsHelpShare: (kanji) => `The share of the course's words that read ${kanji} this way: start with the highest.`,
  readingsHelpTilde: (kanji, side, word) => `A reading ${kanji} takes ${side === 'after' ? 'after' : 'before'} another part of the word${word ? `: ${word.kanji}, ${word.kana}` : ''}.`,
  readingsHelpDot:   (written) => `After the dot come kana: ${written}.`,
  // Icon-button title/aria-label on the dictionary-lookup action that
  // sits on a revealed card (RevealActions in QuizComponents.jsx).
  openDictionary:    'Open dictionary entry',
}

// Reading-comprehension / generic reading labels
const comprehension = {
  comprehensionTitle:       'Reading comprehension',
  comprehensionFetchError:  "Couldn't load a text. Try again.",
  comprehensionLimitReached: "That's every new text for today. Come back tomorrow.",
  comprehensionGenerating:  'Writing a text for you…',
  comprehensionSubmitError:  "Couldn't submit answers. Try again.",
  doneReading:              'Done reading',
  reReadText:               'Re-read the text',
  showTranslation:          'Show translation',
  hideTranslation:          'Hide translation',
  timeRemaining:           'Time remaining',
  // Rolling the text up the card instead of showing it whole (plan 258).
  rollText:                 'Roll text',
  rollWhole:                'Whole text',
  rollLabel:                'Text rolling up the card',
  rollPause:                'Pause the roll',
  rollResume:               'Resume the roll',
  rollSpeedLabel:           'Scroll speed',
  rollSlower:               'Slower',
  rollFuriganaOn:           'Hide furigana',
  rollFuriganaOff:          'Show furigana',
  rollFaster:               'Faster',
  rollSpeed:                n => `${n} char/s`,
  tryAgain:                'Try again',
  changeLevel:             'Change level',
  score:                   'Score',
}

const progress = {
  progressNew:       'To learn',
  progressLearning:  'In progress',
  progressMastered:  'Mastered',
  cardProgress:      'Card progress',
}

const misc = {
  mute:    'Mute',
  unmute:  'Unmute',
  readingsMore: (n) => `${n} more reading${n > 1 ? 's' : ''} — the dictionary card has them all`,
  kanjiNoun: 'kanji',
  wordCount: (n) => `${n} word${n === 1 ? '' : 's'}`,
  // Shown by components/study/SessionError when a study session has
  // nothing to show AND the last fetch failed — previously this state
  // rendered an empty box with no explanation and no way to recover.
  // ── Hints (indice_1/2/3) ──
  // A hint is opt-in per card and never forks the SRS — see
  // components/study/HintBar.jsx. These replace the old "MCQ mode"
  // labels, because multiple choice is a help level now, not an
  // exercise.
  hintChoicesShow:    'Choices',
  hintChoicesHide:    'Choices',
  hintSentencesShow:  'Sentence',
  hintSentencesHide:  'Sentence',
  hintFuriganaShow:   'Furigana',
  hintFuriganaHide:   'Furigana',
  // The speak-on-reveal switch beside them (components/study/SpeakToggle.jsx):
  // the name stays, the title says what a tap does.
  speakOnReveal:      'Speak on reveal',
  speakOnRevealOn:    'Speak the answer when it is revealed',
  speakOnRevealOff:   'Stop speaking the answer when it is revealed',
  // The translation run's point hint (components/study/PointHintToggle.jsx).
  pointHint:          'Grammar point hint',
  pointHintOn:        'Show the grammar point to use',
  pointHintOff:       'Hide the grammar point to use',

  // ── Study modes (domain/studyModes.js) ──
  // One label + description per mode key. Namespacing means these need no
  // `noun` parameter: the old modeQcmKjM(noun) shape existed because
  // `flashcard-kj-m` meant "kanji" on one screen and "word" on another,
  // and a single translation key had to serve both — which it could only
  // ever get right for one of them.
  mode_kana_flashcard_f2b:        'Kana → romaji',
  mode_kana_flashcard_f2b_desc:   'The kana is shown. Recall how it sounds.',
  mode_kana_flashcard_b2f:        'Romaji → kana',
  mode_kana_flashcard_b2f_desc:   'The sound is given. Recall the kana.',
  mode_kana_write_romaji:         'Write the romaji',
  mode_kana_write_romaji_desc:    'The kana is shown. Type how it sounds.',
  mode_kana_write_kana:           'Draw the kana',
  mode_kana_write_kana_desc:      'The sound is given. Draw the kana by hand.',

  mode_kanji_flashcard_f2b:       'Kanji → meaning',
  mode_kanji_flashcard_f2b_desc:  'The kanji is shown. Recall what it means.',
  mode_kanji_flashcard_b2f:       'Meaning → kanji',
  mode_kanji_flashcard_b2f_desc:  'The meaning is shown. Recall the kanji.',
  mode_kanji_write_kanji:         'Draw the kanji',
  mode_kanji_write_kanji_desc:    'The meaning is given. Draw the kanji by hand.',
  mode_kanji_readings:            'Readings',
  mode_kanji_readings_desc:       "The kanji is shown. Type its on'yomi and kun'yomi.",
  mode_kanji_radical:             'Radical',
  mode_kanji_radical_desc:        'The kanji is shown. Recall which radical it is built on.',

  mode_vocab_flashcard_f2b:       'Word → meaning',
  mode_vocab_flashcard_f2b_desc:  'The word is shown. Recall what it means.',
  mode_vocab_flashcard_b2f:       'Meaning → word',
  mode_vocab_flashcard_b2f_desc:  'The meaning is shown. Recall the word.',
  mode_vocab_word_reading:        'Reading',
  mode_vocab_word_reading_desc:   'The word is shown. Recall how it reads in kana.',

  mode_grammar_flashcard_f2b:      'Rule → meaning',
  mode_grammar_flashcard_f2b_desc: 'The pattern is shown. Recall what it does.',
  mode_grammar_flashcard_b2f:      'Meaning → rule',
  mode_grammar_flashcard_b2f_desc: 'The meaning is shown. Recall the pattern.',
  mode_grammar_fill_in:            'Name the rule',
  mode_grammar_fill_in_desc:       'A Japanese sentence, no translation. Name the pattern at work in it.',
  mode_grammar_contrast:           'Which one fits',
  mode_grammar_contrast_desc:      'A sentence with a gap. Pick the pattern from the ones it is confused with.',
  mode_grammar_ladder:             'The ladder',
  mode_grammar_ladder_desc:        'One exercise that climbs with you: recognise, choose, build, then write.',
  mode_grammar_build:              'Build',
  mode_grammar_build_desc:         'The sentence in pieces. Put the pattern and its word back in place.',
  mode_grammar_write:              'Write it',
  mode_grammar_write_desc:         'Something to say in Japanese with the pattern. You rate yourself.',

  mode_standard_flashcard_f2b:      'Front → back',
  mode_standard_flashcard_f2b_desc: 'Your card, the way you wrote it.',
  mode_standard_flashcard_b2f:      'Back → front',
  mode_standard_flashcard_b2f_desc: 'Your card, the other way round.',

  mode_fast_review:                'Fast review',
  mode_fast_review_desc:           'Flip through what you have already studied. Nothing is graded.',
  retry:              'Try again',
}

// ── Profile ───────────────────────────────────────────────
const profile = {
  // ── Profile ──
  thisWeek:          'This week',
  records:           'Records',
  currentStreak:     'Current streak',
  longestStreak:     'Longest',
  perfectRun:        'Best run',
  perfectRunUnit:    'in a row',
  dayUnit:           'days',
  chaseNext:         (xp, who) => `${xp} XP behind ${who}`,
  // ── 定期入れ — the pass-holder profile ──
  retention:         'Retention',
  daysStamped:       'Stamped',
  // 机 — the learner's page on the desk (plan 370)
  selfStreak:        n => (n === 1 ? 'day in a row' : 'days in a row'),
  selfReviews:       n => (n === 1 ? 'review' : 'reviews'),
  selfKept:          'remembered',
  selfLines:         'How far you have come',
  selfRecap:         'Share my recap',
  ranking:           'Ranking',
  periodWeek:        'This week',
  periodAll:         'All time',
  // ── 番付 — the whole board (plan 262) ──
  periodDivision:    'Division',
  // The whole board's three tabs, short enough for a phone's width.
  bzTabWeek:         'Week',
  bzTabAll:          'All time',
  bzWhole:           'The whole board',
  bzGapTo:           (xp, who) => `${xp} XP to pass ${who}`,
  bzMoveUp:          (n) => `Up ${n} since yesterday`,
  bzMoveDown:        (n) => `Down ${n} since yesterday`,
  bzRowAria:         (who) => `Open ${who}'s card`,
  bzScopeLabel:      'Who to show',
  bzScopeAll:        'Everyone',
  bzScopeLevel:      (level) => `My level · ${level}`,
  bzMovedUp:         'Promoted last Monday',
  bzMovedDown:       'Moved down last Monday',
  bzDivisionBelow:   'The division below',
  bzDivisionAbove:   'The division above',
  bzEarlier:         'Earlier places',
  bzMore:            'More places',
  bzJumpToMe:        'My place',
  bzEmpty:           'No one on this board yet.',
  bzLoadFailed:      "Couldn't load the board.",
  bzShownHint:       'Other learners see your name and your XP.',
  bzHiddenHint:      'Other learners no longer see you. You still see your place.',
  bzCardAria:        (who) => `${who}'s card`,
  bzCardFailed:      "Couldn't load this card.",
  bzCardLevel:       'Level',
  bzCardDecks:       'Published decks',
  // The A1 board (plan 262, the owner's pick of the canvas).
  bzEndsIn:          (d, h) => (d > 0 ? `Ends in ${d}d ${h}h` : `Ends in ${h}h`),
  bzPodiumCap:       'Last week',
  bzUpHead:          'Up on Monday',
  bzDownHead:        'Down on Monday',
  bzInUp:            'In the promotion zone',
  bzLadder:          'The divisions',
  // The foot as F2 (plan 262): the learner's card and the switch row.
  bzToUpRest:        'to go up on Monday',
  bzToStayRest:      'to stay in this division',
  bzOrdinal:         (n) => (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th')),
  bzAppear:          'Show me on the board',
  bzLearners:        (n) => `${n} learner${n === 1 ? '' : 's'}`,
  east:              'East',
  west:              'West',
  passLabel:         'Commuter pass',
  passSince:         (when) => `Since ${when}`,
  noActivityWeek:    'Nothing studied this week yet',
  profileTitle:      'Profile',
  profileStale:      "Couldn't reach the server — showing your last known data.",
  leaderboard:       'Leaderboard',
  done:              'Done',
  genericError:      'Something went wrong. Try again.',

  // ── 定期券の裏 — the journey on the pass back (plan 063) ──
  // The Japanese status words (定刻, 遅延…) are signage and live in
  // the component; these are their plain-language captions and the
  // honest sentences beside the track.
  jourStatus: {
    suspended:      'Suspended',
    ahead:          'Running ahead',
    onTime:         'On schedule',
    slightlyBehind: 'Running behind',
    delayed:        'Delayed',
  },
  // The track's YOU / PLAN caption tags and its day-bracket label
  // retired with the two-lane drawing (see GhostTrack.jsx): the marks
  // now say which is which by their own form, and the day count is a
  // delta on the arrival row.
  jourYourLine:      'Your line',
  jourTurnOver:      'Turn over',
  jourFootOnTime:    (a, p, dest, date) =>
    `**${a} a day**, right on the promised **${p}**. ${dest} arrival holds at **${date}**.`,
  jourFootAhead:     (a, p, dest, days, date) =>
    `**${a} a day** against the promised **${p}** — ${dest} comes **${days} day${days === 1 ? '' : 's'} early**, around **${date}**.`,
  jourFootBehind:    (a, p, dest, date, days) =>
    `Last 14 days: **${a} a day** against the promised **${p}**. At today's rhythm ${dest} arrives **${date}** — **${days} day${days === 1 ? '' : 's'}** behind the date on your pass.`,
  jourFootSuspended: (date) =>
    `No study in 14 days. The **${date}** on your pass no longer means anything — resume, or reprint it with a date that does.`,
  jourFootPaceKept:  (a, p) =>
    `Last 14 days: **${a} a day** against your promised **${p}**. No fixed arrival — the pace is the whole promise.`,
  jourFootPaceSuspended: (p) =>
    `No study in 14 days against a promise of **${p} a day**. The line waits — the gate opens with one card.`,
  // 定期券の裏 (plan 174): the line alone on the card's back. The drift
  // in days, signed and wordless -- the colour says the rest; the ghost
  // train is labelled "promised".
  jourDrift:         (n) => `${n > 0 ? '+' : '−'}${Math.abs(n)} day${Math.abs(n) > 1 ? 's' : ''}`,
  jourRoute:         (from, to) => `${from} → ${to}`,
  jourNoDest:        'No destination on this pass.',
  jourNoDestLink:    'Set one at the office',
  // The two moves are ONE choice, so they are written as one: the
  // first line is what you change, the second is the same sentence on
  // both — the date you then arrive. A reader compares two dates and
  // two paces, with no prose in between to hold the difference in.
  // The pace carries perDayUnit's own "/ day", which is what the PACE
  // row above these buttons already prints: the button and the figure
  // it is offering to change say the unit the same way, and it is two
  // characters rather than six on a 165px button.
  jourActRecover:    (pace) => `Run ${pace} / day`,
  jourActRecoverSub: (date) => `arrive ${date}`,
  jourActReprint:    'Reprint the pass',
  jourActReprintSub: (date) => `arrive ${date}`,
  jourActResume:     'Resume the line',
  jourActResumeSub:  'the pass is unchanged',
  jourActSlow:       (pace) => `Reprint at ${pace} / day`,
  jourActSlowSub:    (date) => `arrive ${date}`,
  jourReprintError:  "Couldn't reprint — try again.",

  // Offline fallback content shown only when /api/profile is
  // unreachable (see ProfileScreen.jsx's MOCK_PROFILE) — these used to
  // be hardcoded French strings baked into the mock object itself, so
  // an English-language user hitting a backend outage would see
  // French goal/badge names. Routed through `t` instead so the
  // fallback screen still respects the UI language like everything
  // else does.
}

// ── Settings ──────────────────────────────────────────────
const settings = {
  settings:          'Settings',
  preferences:       'Preferences',
  sound:             'Sound',
  ambiance:          'Ambiance',
  theme:             'Theme',
  // 衣替え (plan 360): the app's two styles, offered in the boarding and
  // on Display; a name, and what it is made of.
  skin:              'Style',
  skinHint:          'Changes how the app looks and sounds, nothing else.',
  skinName:          { station: 'Station', dream: 'Dream lake' },
  skinSays:          { station: 'Woodblock prints, paper and gold', dream: 'Glass, light and a Y2K console' },
  language:          'Language',
  // Each language's row in the picker shows a sample in that language, the
  // words that tell it from its neighbours: the two Spanishes say add
  // differently, so theirs is that word (plan 303).
  languageSample:    'Today · Dictionary',
  account:           'Account',
  signOutDesc:       'Sign out of your account on this device.',
  // A guest holds no key: signing out ends the journey for good. The
  // row says so rather than letting it be discovered.
  signOutGuestDesc:  'Without an account your progress lives only on this device: signing out will erase it for good.',
  guestLabel:        'Guest pass',
  guestCap:          'No address',
  guestClaimDesc:    'Your progress is already here. Add an address and a password to keep it — nothing moves, it is the same account.',
  guestClaimConfirm: 'Almost: confirm the address from the link we just sent you.',
  guestClaimDone:    'Account created. Your progress is kept.',
  // 相互乗り入れ — Google on a pass that already has a key. Named
  // plainly, because the row has to answer the question the learner
  // arrives with: "why did signing in with Google not open my
  // account?" See components/settings/AccountPage.jsx.
  linkGoogleLabel:   'Google',
  linkGoogleCap:     'Not connected',
  linkGoogleDesc:    'Add Google to this account, and “Continue with Google” will open it rather than a new, empty one.',
  // The same offer for Apple, on the iPhone alone (plan 321).
  linkAppleLabel:    'Apple',
  linkAppleCap:      'Not connected',
  linkAppleDesc:     'Add Apple to this account, and “Continue with Apple” will open it rather than a new, empty one.',

  // Only ever surfaces as title/aria-label text (NavControls.jsx) —
  // the visible toggle is already a real IconSun/IconMoon SVG.

  volumeKana:         'Kana volume',
  volumeVoice:        'Voice volume',
  volumeEffects:      'Effects volume',
  volumeUi:           'Interface volume',
  volumeAmbiance:     'Ambiance volume',
  volumeJingle:       'Jingle volume',
  // The station announcements (playAnnouncement). This key was the one
  // channel in SLIDER_LABELS with nothing behind it in either locale,
  // so its row in the mixer drew a slider with no label at all.
  volumeAnnouncement: 'Announcements volume',
  volumeAnnouncements: 'Announcements volume',
}

// ── Decks ─────────────────────────────────────────────────
const decks = {
  decks:             'My Decks',
  createDeck:        'Create deck',
  deckNamePlaceholder: 'Deck name…',
  noDecks:           'No decks yet.',
  createFirstDeck:   'Create your first deck.',
  // The shelf's own index — a search field and a row of type filters
  // (DecksScreen.jsx), modelled on the dictionary's console. `{n}` is
  // the count that survived both filters, following the same
  // placeholder convention browseSelectedCount uses.
  decksSearchPlaceholder: 'Find a deck…',
  decksAllTypes:     'All',
  decksCount:        '{n} decks',
  decksCountOne:     '1 deck',
  decksNoMatch:      'No deck matches that.',
  decksNoMatchHint:  'Try another name, or clear the filters.',
  decksClearFilters: 'Clear filters',
  // Asked in place on the card/toolbar rather than through the
  // browser's own confirm() dialog — short, because it sits inline.
  deleteDeckConfirm: 'Delete this deck?',
  deleteCardsConfirm: 'Delete selected?',
  deleteCardConfirm: 'Delete this card?',
  study:             'Study',
  deckEdit:          'Edit',
  deckAddCards:      'Add cards',
  deckWriteCard:     'Write a card',
  deckAllCards:      n => (n === 1 ? 'The card' : `All ${n} cards`),
  deckFigs:          { due: 'Due', new: 'New', learning: 'Learning', mastered: 'Mastered' },
  deckCardState:     { due: 'Due', new: 'New', learning: 'Learning', mastered: 'Mastered' },
  deckToday:         'Today',
  deckTodayDesc:     'This deck’s cards for today, across every mode.',
  deckToStudy:       n => (n === 1 ? 'card to study today' : 'cards to study today'),
  addCard:           '+ Add card',
  newCard:           'New card',
  editCard:          'Edit card',
  noCards:           'No cards in this deck.',
  addFirstCard:      'Add your first card above.',
  frontPlaceholder:  'Front',
  backPlaceholder:   'Back / Meaning',
  hintPlaceholder:   'Hint (optional)',
  notesPlaceholder:  'Notes (optional)',
  // Front-field placeholder specific to kanji-type custom decks
  // (DeckDetailScreen.jsx) — used to be a hardcoded, untranslated
  // "Kanji (ex: 日)" string.
  kanjiFrontPlaceholder: 'Kanji (e.g. 日)',
  // Shown in the TopBar title if a deck's own name isn't available
  // yet (e.g. this screen opened directly instead of via DecksScreen,
  // so router state carrying the deck is missing) — used to be a
  // hardcoded "Deck" string.
  deckFallbackTitle: 'Deck',

  // Deck types — each one (besides "Mixed") now restricts what can be
  // added to it (see DeckDetailScreen/BrowseCardsMenu and decks.py's
  // SOURCE_FOR_TYPE), so the description is the actual rule, not just
  // a feature note.
  flashcardType:     'Flashcard',
  flashcardDesc:     'Your own cards only — any language',
  kanaType:          'Kana',
  vocabType:         'Vocabulary',
  vocabDesc:         'Words graded N5 to N1\nOr by frequency, by theme, or past the syllabus\nForm to meaning, and back again',
  deckKanaDesc:      'Kana only — with stroke order',
  deckVocabDesc:     'Vocabulary only — from JLPT levels',
  kanjiType:         'Kanji',
  kanjiDesc:         'Characters by level, with stroke order\nRead them, then write them from memory\nEvery reading, every meaning',
  deckKanjiDesc:     'Kanji only — with stroke order',
  grammarType:       'Grammar',
  deckGrammarDesc:   'Grammar points only — from JLPT levels',
  mixedType:         'Mixed',
  mixedDesc:         'Words, kanji, grammar and your own cards, in one deck',
  lyricsType:        'Lyrics',
  lyricsDesc:        'A song, from a subtitle file, its lyrics or a YouTube link',
  // 歌 (plan 264) — a song's lyrics into a deck, from the shelf.
  lyricsImport:           'Import the lyrics',
  lyricsImportTitle:      'A song into a deck',
  lyricsSource:           'Where the lyrics come from',
  lyricsFromFile:         'File',
  lyricsFromLink:         'YouTube',
  lyricsFromPaste:        'Paste',
  lyricsPastePlaceholder: 'Paste the song’s Japanese lyrics',
  lyricsLinkOff:          'This server cannot fetch subtitles from a link right now. Add a file, or paste the lyrics.',
  lyricsStart:            'Read the lyrics',
  lyricsReading:          'Reading the lyrics',
  lyricsSorting:          'Sorting the sung lines',
  lyricsSortSpent:        'The automatic sort is used up for today: check the lines yourself.',
  lyricsSortOff:          'The automatic sort is unavailable right now: check the lines yourself.',
  lyricsNoLines:          'No Japanese line to put in a deck.',
  lyricsSung:             'Sung',
  lyricsNotSung:          'Not the song',
  lyricsKindSpoken:       'Spoken',
  lyricsKindCredit:       'Credit',
  lyricsKindSound:        'Sound',

  // Browse existing cards (BrowseCardsMenu.jsx)
  browseBtn:              'Browse',
  browseTitle:            'Browse existing cards',
  browseTabKanji:         'Kanji',
  browseTabVocab:         'Vocabulary',
  browseTabGrammar:       'Grammar',
  browseAllLevels:        'All',
  browseSearchPlaceholder: 'Search (kanji, kana, meaning…)',
  browseResults:          'Results',
  // {n} follows the same placeholder convention as andMore above.
  browseSelectedCount:    '{n} selected',
  searching:              'Searching…',
  browseNoResults:        'No results.',
  alreadyAdded:           'already added',
  adding:                 'Adding…',
  addSelected:            'Add ({n})',
  browseAddFailed:        "These cards weren't added. Try again.",
  // Bulk select
  selectAll:         'Select all',
  deselectAll:       'Deselect all',

  // Import modal
  importTitle:       'Import your data',
  importSubtitle:    'Paste your data here — from Word, Excel, Google Docs, anywhere.',
  importPreview:     'Preview',
  noPreview:         'Nothing to preview yet',
  termSep:           'Between term and definition',
  cardSep:           'Between cards',
  tab:               'Tab',
  comma:             'Comma',
  custom:            'Custom',
  newRow:            'New row',
  semicolon:         'Semicolon',
  importBtn:         'Import',
  importing:         'Importing…',
  cards:             'cards',
  andMore:           '… and {n} more',
  importColumns:     'Columns:',
  importRepeat:      'then {cols}, as many times as you like',
  importHeaderHint:  'A first row of headers (Rule, Meaning, Example, Translation…) reads the columns in your sheet’s order. Put a cell in quotes "…" to hold a comma or a line break.',
  importExample:     'Insert an example',
  importHeaderFound: 'Headers recognised',
  importIgnoredCols: 'Ignored columns: {cols}',
  importSkipped:     '{n} skipped',
  importMissing:     'missing: {fields}',
  importOwn:         'Mine',
  importMatchLabel:  'Card for {word}',
  importLinked:      '{n} from the app',
  importMatchAsk:     '{n} cards match the app’s built-in cards. Use them instead of your own copies?',
  importMatchYes:     'Yes, use them',
  importMatchNo:      'No',
  importDetails:      'Details',
  importHideDetails:  'Hide details',
  importMatchUsing:   '{n} cards will use the app’s cards',
  importMatchKept:    'Your cards stay as written',
  importChange:       'Change',
  importAppCard:      'App card',

  // Study screen
  studyMode:         'Study mode',
  mixWithJLPT:       'Mix in JLPT content (optional)',
  startSession:      'Start',
  writePractice:     'Writing practice',
  revealAnswer:      'Reveal answer',
  typeAnswer:        'Type your answer…',
  // Custom vocab/kanji deck phase labels (StudyScreen.jsx) — K+K→S is
  // Kanji+Kana → Sens (meaning), same three-phase progression as the
  // built-in vocab/kanji decks.
  studyPhase1:       'Phase 1 — K+K→S',
  studyPhase2:       'Phase 2 — K→S',
  studyPhase3:       'Phase 3 — S→K',

  // ── The library ───────────────────────────────────────────
  // "Library" alone, with no Japanese pair: owner's call, and the one
  // section in the app that reads Latin-only by design. See DESIGN.md.
  library:               'Library',
  // The door beside Create deck on the shelf: the verb, because it
  // sits next to one and the roundel beside it already says books.
  libraryBrowse:         'Browse',
  librarySeeAll:         'See all',
  libraryMore:           'Show more',
  librarySort:           'Order',
  librarySortNew:        'Newest',
  librarySortFollowed:   'Most followed',
  // The console's chip row, named for a screen reader. Its FIELD says
  // what 教材's own console says (decksSearchPlaceholder): one console
  // everywhere means the same words in it, and the longer sentence
  // ("Search the library…") was cut by the tally on a phone before
  // anything had been typed into it.
  libraryTypes:          'Deck types',
  libraryBy:             name => `by ${name}`,
  // The shelf and the library beside the lines on the desk, and the
  // library's three sections (plan 132).
  librarySeeCards:       n => (n === 1 ? 'See the card' : `See the ${n} cards`),
  libraryFeatured:       'Featured',
  libraryFeaturedWhen:   'this week',
  libraryFollowing:      'Following',
  libraryFollowingCount: n => `${n} deck${n === 1 ? '' : 's'} followed`,
  libraryFollowingNone:  'You follow no decks. Follow one: the cards its author adds reach you.',
  libraryNewCards:       n => `+${n} card${n === 1 ? '' : 's'}`,
  libraryUpToDate:       'Up to date',
  libraryMine:           'Your publications',
  libraryMineCount:      n => `${n} deck${n === 1 ? '' : 's'} published`,
  libraryMineNone:       'No published decks. Publish one from its page: it appears here with its followers.',
  libraryWeeksLabel:     list => `New followers a week, over eight weeks: ${list}`,
  libraryFollowers:      n => (n === 1 ? '1 follower' : `${n} followers`),
  libraryAndMore:        n => (n === 1 ? 'and 1 more card' : `and ${n} more cards`),
  libraryEmpty:          'Nothing published yet',
  libraryEmptyHint:      'When other learners publish a deck, it appears here.',
  libraryFailed:         'The library could not be reached',
  libraryFailedHint:     'Check your connection and try again.',
  libraryGone:           'This deck is no longer available',
  libraryGoneHint:       'Its author may have taken it down.',
  libraryOpen:           'Open',
  libraryFollow:         'Follow',
  libraryPublish:        'Publish to the library',
  libraryPublishHint:    'Other learners can find and follow it.',
  libraryPublished:      'This deck is in the library.',
  // Plan 310: the library reads a deck before it takes it in. The
  // refusal names the field, never the word.
  libraryRefusedName:        'The name has a word the library does not accept.',
  libraryRefusedDescription: 'The description has a word the library does not accept.',
  libraryRefusedCard:        front => (front ? `A card has a word the library does not accept: ${front}.` : 'A card has a word the library does not accept.'),
  libraryOpenCard:           'Open the card',
  libraryRename:             'Rename and publish',
  cardRefused:               'This card has a word the library does not accept.',
  libraryUnpublish:      'Remove from the library',
  libraryMakeMine:       'Make it mine',
  libraryMakeMineConfirm: 'This makes your own editable copy of the deck, keeping the progress you have already made. You stop following the original.',
  libraryUnfollow:       'Unfollow',
  libraryUnfollowConfirm: 'The deck leaves your shelf. Your progress on it is kept, so following again picks up where you left off.',
  libraryRemove:         'Remove',
  libraryRemoveConfirm:  'The deck leaves your shelf for good. Make your own copy first if you want to keep it.',
  libraryWithdrawn:      'Withdrawn.',
  libraryWithdrawnHint:  ' Its author has deleted this deck. For a while yet, you can still study it and make your own copy.',
  libraryDeleteFollowed: n => (n === 1
    ? '1 learner follows this deck. Deleting it takes it off their shelf too — they will be told, and given a while to copy it.'
    : `${n} learners follow this deck. Deleting it takes it off their shelves too — they will be told, and given a while to copy it.`),
  libraryReport:         'Report',
  // Plan 310: blocking a deck's author, from its page (the pick C).
  libraryReportDeck:     'Report the deck',
  libraryBlockAuthor:    name => `Block ${name}`,
  libraryBlockHint:      name => `You won't see their decks, and ${name} won't see yours.`,
  libraryBlockConfirm:   name => `Block ${name}? You won't see their decks, ${name} won't see yours, and the follows between you end.`,
  libraryUnfollowBlock:  name => `Unfollow and block ${name}`,
  libraryReported:       'Reported',
  libraryReportNote:     'This flags the deck for review. Nothing is hidden automatically.',
  libraryReasonSpam:      'Spam or advertising',
  libraryReasonOffensive: 'Offensive content',
  libraryReasonWrong:     'Incorrect Japanese',
  libraryReasonCopyright: 'Copied without permission',
  libraryReasonOther:     'Something else',
}

// ── Mock exam ─────────────────────────────────────────────
// Was entirely untranslated until now — every string below only ever
// rendered through its own inline `?? 'English default'` fallback
// (see ExamScreen/ExamRunner/ExamResult/QuestionRenderer), so a
// French-language user saw English exam text while the rest of the app
// stayed in French.
//
// This app has no affiliation with JEES or the Japan Foundation and
// makes no claim to reproduce or score against their official
// material — every exam is generated to the public JLPT format
// (section counts, timing, task types), never copied from a past
// paper. Keep that distinction in mind if you touch this copy again.
const exam = {
  examTitle:           'Mock Exam',
  examDesc:            'Full-length practice exams, timed and scored\nVocabulary, grammar, reading, listening\nBuilt to the official JLPT format — unofficial scoring',
  examQuestions:       'questions',
  examNoneAvailable:   'No exams available yet.',

  // ── Paper kinds ──
  // The four generators (backend/study/exam_*_gen.py), named in the
  // reader's own language with the Japanese kept alongside as the
  // specimen line — the picker used to show only "N5 語彙", which told
  // a beginner nothing about what was behind the card.
  examKindVocab:       'Vocabulary',
  examKindGrammar:     'Grammar',
  examKindReading:     'Reading',
  examKindListening:   'Listening',
  examNotGeneratedYet: 'Written on first open',
  examGenerating:      'Writing your exam…',
  examGeneratingHint:  'A paper is written fresh only when there is none you haven’t already sat — that takes a minute or two. Once written, it loads instantly, for you and for everyone else.',
  examLoadFailed:      "This paper couldn't be generated right now.",
  examLoadFailedHint:  'The question writer may be temporarily unavailable. Try again in a moment.',
  // Shown instead of examLoadFailedHint (and instead of the retry
  // button) while the server is refusing new attempts: a paper that
  // just failed costs minutes and dozens of model calls to retry, so
  // the wait is deliberate rather than something to click through.
  examLoadFailedCooldown: (minutes) =>
    `The question writer is taking a break after a failed attempt. Try again in about ${minutes} minute${minutes === 1 ? '' : 's'}.`,
  examRetry:           'Try again',

  examSectionEmpty:    'This section has no questions yet.',
  examFinishSection:   'Finish',
  examQuestionAbbrev:  'Q',
  examResultMissing:   "This result isn't available — start the exam again.",
  examBackToExams:     'Back to exams',
  // The picker's per-paper secondary action, and the primary action on
  // the result screen. Both ask for a DIFFERENT paper rather than the
  // same one again — see backend/study/exam_schema.py on revisions.
  examFreshPaper:      'Different paper',
  examFreshPaperHint:  'Swap this paper for another one. If nobody has written one yet, it takes a minute or two.',
  examNewPaper:        'New paper',
  examStarHint:        'Which piece belongs in the starred position?',
  examFullSentence:    'Full sentence:',
  examAudioPending:    'The audio for this question hasn’t been generated yet.',
  examAudioUnavailable: 'The audio for this question couldn’t be loaded.',

  // ── Result ──
  // Never call this a JLPT score. The real one is an IRT-scaled 尺度得点
  // computed from official item parameters no third party has, so the
  // honest thing to show is raw proportion correct plus a practice
  // target — and to say plainly that that is what it is.
  examPracticeTarget:  'Target',
  // The line the score's bar lands on (plan 254): the target met, or how
  // many more right answers it wanted.
  examTargetReached:   'Target reached',
  examTargetShort: n => `${n} ${n > 1 ? 'answers' : 'answer'} short of the target`,
  // Wrong answers are what a review is for, so that's what opens by
  // default — a 21-question paper otherwise lists 21 identical rows to
  // click through before finding the two that went wrong.
  examShowAll:         'All questions',
  examAllCorrect:      'Nothing missed — every question correct.',
  // Colour alone can't carry which row was picked and which was right
  // (they're the same row on a correct answer, and ~8% of learners
  // can't separate the two hues), so both are said in words.
  examYourAnswer:      'Your answer',
  examCorrectAnswer:   'Correct answer',
  examNotAnswered:     'Left blank',
  // The listening script ships inside every paper already (see
  // exam_listening_gen.py) and is exactly what makes a missed
  // listening question learnable — withheld during the exam, offered
  // in review.
  examTranscript:      'Transcript',
  // The study under a reviewed question (exam/ExamStudy.jsx): its
  // sentence and choices translated, and the sentence's breakdown.
  examStudyOpen:       'Translation & breakdown',
  examStudyHide:       'Hide translation',
  examStudyFailed:     'The translation is unavailable right now. Try again shortly.',
  examStudyRetry:      'Try again',
  examStudySentence:   'The sentence',
  examStudyChoices:    'The choices',
  examStudyPassage:    'The text',
  examStudyNoWord:     'not a word',
  examStudyLater:      'Today’s translations are used up: they come back tomorrow. The sentence and its breakdown are here.',

  // ── Answer sheet ──
  // The numbered grid under the question. Named for the real thing it
  // stands in for: on a paper JLPT the answer sheet is what tells you
  // at a glance what you still owe.
  examSheetTitle:      'Answer sheet',
  // aria-label for one chip — the visual states (fill, outline, corner
  // mark) are meaningless to a screen reader, so each chip spells out
  // its own.
  examSheetChip: (n, answered, flagged) =>
    `Question ${n}, ${answered ? 'answered' : 'blank'}${flagged ? ', flagged' : ''}`,
  examFlag:            'Flag for review',
  examUnflag:          'Remove flag',

  // ── Finishing ──
  // Submitting with blanks scores them wrong, so it asks first and
  // says how many — and offers to go to them rather than only offering
  // to go through with it.
  examConfirmTitle:    'Finish with unanswered questions?',
  examConfirmBody: (n) =>
    `${n} question${n === 1 ? ' is' : 's are'} still blank. Blank answers are scored as wrong.`,
  examReviewBlanks:    'Go to first blank',
  examSubmitAnyway:    'Finish anyway',
  examKeepGoing:       'Keep working',
  // A failed submit used to strand a finished exam with no message and
  // no way out. The draft is kept until the POST succeeds, so a retry
  // is genuinely a retry.
  examSubmitFailed:    "Couldn't submit your answers — your progress is safe.",
  examSubmitRetry:     'Try submitting again',
  examSubmitting:      'Submitting…',

  // ── Leaving mid-exam ──
  examLeaveTitle:      'Leave this exam?',
  examLeaveBody:       'Your answers and the clock are saved — reopening this paper picks up where you left off.',
  examLeaveConfirm:    'Leave',
  examLeaveStay:       'Stay',

  // ── Per-question chrome ──
  // The mondai instructions are identical for every question inside a
  // mondai, so they open on the first one and collapse behind this
  // afterwards rather than re-reading the same four lines of kana each
  // time.
  examShowInstructions: 'Show instructions',
  examHideInstructions: 'Hide instructions',
  // Announced, not just coloured — a learner who isn't watching the
  // corner gets no warning at all today.
  examTimeWarning: (minutes) =>
    `${minutes} minute${minutes === 1 ? '' : 's'} remaining.`,

  // ── Audio player ──
  examAudioPlay:       'Play',
  examAudioPause:      'Pause',
  examAudioReplay:     'Play from the start',
  examAudioPlayed: (n) => `Played ${n}×`,
  examAudioProgress:   'Audio position',
}

// ── みどりの窓口 — onboarding ──────────────────────────────
// ── 乗車 — the boarding (plan 075) ──────────────────────────
// The canvas's boarding: Welcome → name → why → the kana check → (the
// reveal | the level) → goal → rhythm → the hour → the nudge →
// building → the plan → the pass. The interface speaks the learner's
// language; the kana, the cards and the seal are content and stay
// Japanese (components/boarding/*, screens/BoardingFlow.jsx).
const boarding = {
  authFoot: 'Everything can be changed later in Settings.',
  authModeAria: 'Login or sign up',
  brdDocumentTitle: 'Boarding',
  // Welcome: the sign, the rolling stock, the promise.
  brdTagline: 'A ride built around you.',
  brdBoard: 'Board',
  // 辻 (plan 163): the desk's front door, its corner and the way back to it.
  brdHaveAccountQ: 'Have an account?',
  brdNoAccountYet: 'No account yet?',
  brdBackHome: 'Back to the start',
  // Google: "continue", never "sign up" or "sign in" — a provider does
  // not tell the two apart. You simply arrive.
  continueWithGoogle: 'Continue with Google',
  // Apple's own title for its button, in its own words (plan 321).
  continueWithApple: 'Continue with Apple',
  orWithEmail: 'or with an email address',
  // 改札 — a round trip that came back refused (lib/authRedirect.js).
  // Both name what happened rather than "something went wrong": on the
  // web these are read off the URL after the page has already been to
  // Google and back, and a learner who has just done that is owed the
  // reason, not a shrug.
  oauthAlreadyLinked: 'That Google account already belongs to another pass.',
  oauthSignInInstead: 'Sign in with that Google account',
  oauthAlreadyLinkedApple: 'That Apple Account already belongs to another pass.',
  oauthLinkingOffApple: 'Apple cannot be added to this pass right now. An email address can.',
  nativeReturnNote:  'Signed in. Returning to the app…',
  nativeReturnOpen:  'Open Tsuji',
  oauthLinkingOff: 'Google cannot be added to this pass right now. An email address can.',
  // 本乗車券 — putting an address on the pass (lib/guest.js). Same
  // rule as the two above: name what happened, and name the road that
  // is still open. Supabase's own sentences are developers' English,
  // and on the claim one of them quotes an empty address instead of
  // the one in the field — see lib/authErrors.js.
  claimEmailTaken: 'That address already has a pass. Sign in with it instead.',
  claimEmailUnreachable: 'The confirmation could not be sent to that address. Try another one, or keep your progress with Google.',
  claimWeakPassword: 'That password is too easy to guess. Try a longer one.',
  claimTooSoon: 'Too many attempts just now. Wait a minute and try again.',
  // A guest's account, kept from Settings › Account: the progress
  // already exists, this only puts a key on it (lib/guest.js).
  brdAccountCreate: 'Create my account',
  // The card (plan 247): the credits it is issued with, on its back,
  // and the service named on the rhythm's sheet.
  brdCreditsOffered: 'credits, on us',
  brdTermService: 'Service',
  // The Welcome: each demo's tag.
  brdDemoTag: { kanji: 'Kanji', vocab: 'Vocabulary', grammar: 'Grammar', dictation: 'Dictation', reading: 'Reading', kana: 'Kana', translation: 'Translation', analyzer: 'Analyzer', exam: 'Mock exam' },
  // The questions.
  brdStyleQ: 'Pick your style',
  brdStyleHint: 'Same app, two looks, each with its own sounds. You can switch any time in Settings.',
  brdKanaQ: 'Can you read this?',
  brdKana: { hiragana: 'Hiragana', katakana: 'Katakana', both: 'Both', none: 'Not yet' },
  brdKanaWord: { sushi: 'sushi', hotel: 'hotel', station: 'station' },
  brdRevealQ: 'Soon you’ll read both.',
  // 辻 (plan 163): the desk's kana question and reveal, drawn as the
  // owner's D03 -- each answer says what it reads, then its name.
  brdKanaHint: 'Pick what you can already read.',
  brdKanaOnly: (jp) => `Only ${jp}`,
  brdKanaSays: { hiragana: 'The hiragana', katakana: 'The katakana', both: 'Hiragana and katakana', none: 'That’s where we start' },
  brdRevealLead: 'Two scripts of 46 signs each. Here is how these two words are read.',
  brdRevealKanji: 'Kanji',
  brdRevealLater: 'Later, one word at a time.',
  brdRevealMeans: 'means',
  brdRevealWord: (word) => `“${word}”`,
  brdRevealFirst: (date, min) => `Your first stop: **the kana**, read by **${date}** at ${min} min a day.`,
  brdLevelQ: 'Nice! What’s your level?',
  brdLevelHint: 'The stops behind you will be marked known.',
  brdTestQ: 'Let’s find your stop',
  brdTestPick: 'I’ll choose it',
  brdPlacedQ: level => `Your answers stop at ${level}`,
  brdNovice: 'Novice',
  // The kanji figure is the app's own count through that stop (~, rounded).
  brdLevelDesc: {
    novice: 'Kana and a few words',
    N5: (k) => `Simple phrases · ~${k} kanji`,
    N4: (k) => `Everyday talk · ~${k} kanji`,
    N3: (k) => `Daily life with ease · ~${k} kanji`,
    N2: (k) => `News and work · ~${k} kanji`,
    N1: (k) => `Almost anything · ~${k} kanji`,
  },
  // The lines: what to learn. The kana are not a row -- every ticket
  // rides them -- so the lines' sheet says so (components/boarding/CardSheets.jsx).
  brdLinesNone: 'Pick at least one line.',
  brdLine: { vocab: 'Vocabulary', kanji: 'Kanji', grammar: 'Grammar' },
  // 入門 (plan 170): when the lines start, for a learner short of
  // both scripts.
  brdLinesHintNovice: 'They start after the kana.',
  // The lines' sheet: the kana's strip and what each line carries on
  // the ride to its goal.
  brdOnEveryTicket: 'On every ticket',
  brdLineCarries: {
    vocab: (stop) => `words to ${stop}`,
    kanji: (stop) => `kanji to ${stop}`,
    grammar: (stop) => `points to ${stop}`,
  },
  brdLinesArrive: (n, stop, date) => `${n === 1 ? 'With this line' : n === 2 ? 'With these two lines' : 'With these three lines'}, you reach ${stop} by **${date}**.`,
  // The rhythm's departure board: a train's minutes and its service,
  // and the days its ride takes; the hour's board.
  brdADay: 'a day',
  brdRhythmName: { 5: 'Local', 10: 'Rapid', 15: 'Special rapid', 20: 'Express' },
  brdRideDays: (n) => (n === 1 ? '1 day' : `${n} days`),
  brdNewItems: (n) => `~${n} new items`,
  brdDeparture: 'Departure',
  brdDayAria: 'Departure time',
  // The notification as the app sends it. brdAppName is the store
  // name, the one the notification header shows; keep it in step with
  // capacitor.config.json's appName.
  brdAppName: 'Tsuji',
  brdNotifText: 'Your cards are waiting at the gate.',
  // ── 発車案内 — the daily nudge from the day's queue, the widget and
  // Settings › Notifications (plan 156). The nudge's title and body are
  // written from what the gate will hold at the learner's hour; the
  // title leads with the hour, as a departure board's row (plan 293).
  nudgeTitle: (time, n) => `${time} · ${n} ${n === 1 ? 'card' : 'cards'}`,
  nudgeMinutes: (m) => (m <= 1 ? 'About a minute' : `About ${m} min`),
  nudgeNew: (n) => `${n} new`,
  // The reminders' channel, as Android's settings name it (lib/native.js).
  nudgeChannel: 'Reminders',
  nudgeLine: { kana: 'Kana', vocab: 'Vocabulary', kanji: 'Kanji', grammar: 'Grammar' },
  nudgeWhen: { today: 'Today', tomorrow: 'Tomorrow' },
  widgetTitle: 'Today’s train',
  widgetUnit: (n) => (n === 1 ? 'card' : 'cards'),
  widgetMinutes: (m) => `${m} min`,
  widgetClear: 'Line clear',
  settingsNotif: 'Notifications',
  notifOff: 'Off',
  notifDaily: 'The daily train',
  notifDailyCap: 'One a day',
  notifRemind: 'Remind me',
  notifOnOff: { on: 'On', off: 'Off' },
  notifRule: 'Only on a day with cards due, and never once you’ve ridden.',
  notifNoHour: 'Choose a departure hour to be reminded.',
  notifDenied: 'Notifications are off for Tsuji in your phone’s settings.',
  notifQuiet: 'Nothing due at your hour this week, so no train to announce.',
  notifNextAria: 'The next reminder',
  notifFailed: 'The next reminder could not be worked out.',
  notifWidget: 'The widget',
  notifWidgetCap: { ios: 'Lock screen', android: 'Home screen' },
  notifWidgetHow: {
    ios: 'Touch and hold the lock screen, tap Customize, then add Tsuji.',
    android: 'Touch and hold your home screen, tap Widgets, then drag Tsuji onto it.',
  },
  notifWidgetWhat: 'It shows the day’s cards and a word you know, never one due this week.',
  // 時間割 (plan 181): the week's agenda.
  settingsAgenda: 'Agenda',
  agdRowEmpty: 'No blocks',
  agdRowValue: (n) => `${n} ${n === 1 ? 'block' : 'blocks'}`,
  agdEveryDay: 'Every day',
  agdWeek: 'My week',
  agdWeekAria: 'Your week, day by day',
  agdEmpty: 'Plan your week: a block for each subject, and Tsuji tells you when it starts.',
  agdAdd: 'Add a block',
  agdNew: 'New block',
  agdEdit: 'Edit block',
  agdNow: 'Now',
  agdSubject: 'Subject',
  agdDays: 'Days',
  agdFrom: 'From',
  agdTo: 'To',
  agdPresets: { weekdays: 'Weekdays', weekend: 'Weekend', all: 'Every day' },
  agdRemind: 'Reminder',
  agdLeadLabel: 'Tell me',
  agdLead: (m) => (m === 0 ? 'On time' : `${m} min before`),
  agdBell: (m) => (m === 0 ? 'On time' : `${m} min before`),
  agdNoBell: 'No reminder',
  agdSave: 'Save',
  agdDelete: 'Delete',
  agdProblem: {
    days: 'Choose at least one day.',
    time: 'Choose a start and an end.',
    length: 'A block lasts 15 minutes at least.',
  },
  agdClash: (name, days, from, to) => `This block overlaps ${name} (${days}, ${from}–${to}).`,
  agdSaveFailed: 'The block could not be saved. Try again.',
  agdLoadFailed: 'Your agenda could not be loaded.',
  agdWebNote: 'Reminders come on the mobile app: on the web, the agenda is a guide.',
  agdDenied: 'Notifications are off for Tsuji in your phone’s settings, so blocks won’t announce anything.',
  agdBlockAria: (name, day, from, to) => `${name}, ${day} from ${from} to ${to}`,
  agdNotifTitle: (name, lead) => (lead === 0 ? `${name} starts now` : `${name} in ${lead} min`),
  agdNotifBody: (from, to, lead) => (lead === 0 ? `${from}–${to}` : `At ${from}, until ${to}`),
  agdSubjectName: {
    review: 'Reviews', kana: 'Kana', vocab: 'Vocabulary', kanji: 'Kanji', grammar: 'Grammar',
    reading: 'Reading', translation: 'Translation', dictation: 'Dictation', composition: 'Writing',
    conversation: 'Conversation', comprehension: 'Comprehension', exam: 'Mock exam',
  },
  agdGo: 'Start',
  agdUntil: (end) => `until ${end}`,
  agdDayEmpty: (day) => `Nothing planned on ${day}.`,
  agdAddOn: (day) => `Add on ${day}`,
  agdDuration: (h, m) => (h && m ? `${h} h ${m} min` : h ? `${h} h` : `${m} min`),
  agdLasts: (d) => `Lasts ${d}`,
  agdLeadCaption: 'minutes before it starts',
  agdDayAria: (day, n) => `${day}, ${n} ${n === 1 ? 'block' : 'blocks'}`,
  agdHoursAria: 'Hours of the day',
  agdProgressAria: (name) => `${name}, time gone`,
  agdThen: 'Then',
  agdStartWith: 'To start with',
  agdWeekTotalLabel: 'Each week',
  // 机 (plan 140): the desk's column, its name for a screen reader and
  // its stops, one per question -- the part of the boarding each
  // answers, as the line prints it.
  brdBuildingAria: 'Building your journey',
  brdStop: { style: 'Style', kana: 'Kana', level: 'Level', card: 'Card' },
  // The first ride's end (screens/RideReading.jsx).
  brdEnter: 'Enter the station',
  // 辻 on a phone (plan 168): the kana over the lines' hub, the board's
  // arrival column and first stop, the hour's arrows and first train.
  brdKanaFirstShort: 'Kana first',
  brdArriveAt: (stop) => `Arrival at ${stop}`,
  brdFirstStop: (date) => `First stop: the kana, read by **${date}**`,
  brdHourLater: 'An hour later',
  brdHourEarlier: 'An hour earlier',
  brdHalfLater: 'Half an hour later',
  brdHalfEarlier: 'Half an hour earlier',
  brdTrainAt: (today, time) => `Your train · ${today ? 'today' : 'tomorrow'}, **${time}**, then every day`,
  // The card is the form (plan 247): the card filled in, its fields
  // doors, a sheet a field.
  brdCardQ: 'Your card, filled in for you.',
  brdCardHint: 'Tap a field to change it.',
  brdIssue: 'Issue my card',
  brdLevelTest: 'Not sure? The test places you',
  brdKeepDevice: 'On this device only',
  brdKeepGo: 'Keep my card',
  brdKeepSent: (email) => `Link sent to ${email}`,
  brdKeepChange: 'Change',
  brdKeptGoogle: 'Kept on your Google account',
  brdKeptApple: 'Kept on your Apple Account',
  brdKeptEmail: (email) => `Kept · ${email}`,
  brdKeptAccount: 'Kept on your account',
  brdKeptSwitch: 'Switch account',
  brdSheetGoal: 'Destination',
  brdSheetRhythm: 'Pace',
  brdSheetHour: 'Departure',
  brdSheetLines: 'Lines',
  brdSheetName: 'Name',
  brdSheetAccount: 'Account',
  brdSheetDone: 'Done',
  // The list under the card (plan 247): each field in words, a door to
  // the same sheet as the card's own.
  brdRowsAria: 'Change your card',
  brdRowGoal: (stop, date) => (date ? `${stop} · arriving ${date}` : stop),
  brdRowRhythm: (name, min) => `${name} · ${min} min a day`,
  brdGoalCap: (min) => `at ${min} min a day`,
  brdNameOptional: 'Optional',
  brdNamePlaceholder: 'Your first name',
  brdNameNote: 'It is printed on your card. In Latin letters, it is also your public name on the leaderboard.',
  brdNameSave: 'Save',
  cardNameTooLong: (n) => `${n} characters at most.`,
  brdAccountLede: 'Without an account, your card lives on this device alone.',
  brdLater: 'Later',
  // Plan 270: the account sheet, raised to ask before the card issues and on
  // Today; an address and a password typed twice, no mail to follow.
  brdStayGuest: 'Continue as a guest',
  brdAccountAsk: 'Create your account to find your card and your progress on any device.',
  brdPasswordNew: (min) => `Password (at least ${min} characters)`,
  brdPasswordAgain: 'Confirm the password',
  brdPasswordMismatch: 'The two passwords are not the same.',
  brdAccountSentNote: (email) => `Almost: confirm ${email} from the link we just sent you.`,
  brdRemindAt: (time) => `Remind me at **${time}**`,
  // Plan 294: the reminder, a step after the card (in the app alone).
  brdRemindQ: 'Shall we announce your train?',
  brdRemindHint: 'Every day, at the hour on your card.',
  brdRemindYes: (time) => `Yes, at ${time}`,
  brdRemindLater: 'Not now',
  brdRemindNow: 'now',
  brdAgendaAdd: 'Add to my calendar',
  brdAgendaTitle: 'Tsuji · your Japanese train',
  brdAgendaBody: (min) => `${min} min of Japanese, every day.`,
  // Boarding inside another app's browser (lib/inAppBrowser.js): a card
  // made there stays there.
  brdSheetOutside: 'Browser',
  brdOutsideLede: (app) => `A card made inside ${app} stays inside ${app}: your browser won’t see it.`,
  brdOutsideMenu: 'Or use the ⋯ menu at the top of the screen to open this page in your browser.',
  brdOutsideSafari: 'Open in Safari',
  brdOutsideChrome: 'Open in Chrome',
  brdOutsideStay: (app) => `Stay in ${app}`,
}

const ride = {
  // 試乗 — the test ride (plan 098): the first two cards, on the real
  // stage. One sentence per step, beside the thing it is about; the
  // pair names the place (the stage head), the notes do not repeat it.
  rideDocumentTitle: 'Test ride',
  rideJp: '試乗',
  rideCap: 'Test ride',
  rideSkip: 'Skip',
  rideKnownFront: 'Here’s your first card. Tap it to flip it over.',
  rideKnownBack: 'Did you know it? Be honest: you grade yourself.',
  rideUnknownFront: 'This one’s new to you. Flip it over.',
  rideUnknownBack: 'Choose Wrong. It’s not a failure: the card just comes back sooner. That’s the whole trick.',
  // 机 (plan 115): the same notes, teaching the desk's keys.
  rideKnownFrontDesk: 'Here’s your first card. Click it or press Space to flip it over.',
  rideKnownBackDesk: 'Did you know it? Be honest: you grade yourself, on the bar or with the number keys.',
  rideUnknownFrontDesk: 'This one’s new to you. Flip it over: click or Space.',
  rideUnknownBackDesk: 'Choose Wrong, on the bar or with its key. It’s not a failure: the card just comes back sooner. That’s the whole trick.',
  rideGuessed: 'Got the new one right? If it was a guess, choose Wrong next time, or it won’t come back for days.',
  rideDoneBody: n => `That’s it! **${n} new words a day**, each one back right before you’d forget it.`,
  rideContinue: 'Continue',
  // The reading ride (plan 099): the sentence, the field, the measure;
  // the grade enters the station (its plate went in plan 292).
  rideReadFront: 'Read it quick! It disappears in a moment.',
  rideReadFrontUntimed: 'Read it, then type it out in romaji or kana.',
  rideReadType: 'Type what you read, in romaji or kana.',
  rideReadMeasure: 'The score shows how much you caught. Now grade yourself.',
  rideReadMeasureDesk: 'The score shows how much you caught. Now grade yourself: on the bar, or with the number keys.',
  // Plan 133. On a phone: the known card is not graded until its entry
  // has been opened from the 🔍 and closed again.
  rideKnownDict: 'Every card has a dictionary entry. Tap 🔍 to open this one, then close it.',
}

const guide = {
  // 案内 — the guide over each gate (plan 100): one sentence a stop,
  // beside the thing it is about. The note carried a Japanese eyebrow
  // naming the stop until 2026-09-21; the sentence is the note now.
  guideLabel: 'Guide',
  guideNext: 'Next',
  guideDone: 'Done',
  guideSkip: 'Skip',
  // The desk rail's Help: the lit gate's guide, played again on demand.
  guideHelp: 'Help',
  guideHelpTour: gate => `Guided tour: ${gate}`,
  guideTodayGate: 'Today’s reviews and the time they take. Adjust picks the cards and the lines, then hit Depart.',
  guideTabBar: 'Your five tabs: Learn, Practice, Today, Dictionary and your profile.',
  guideTodayDuels: 'Duels: two minutes against a friend or a traveller at your level. A gold number means a challenge is waiting.',
  guideLearnPlate: 'A line. Tap it to open it. The badge shows what’s due today.',
  guideLearnStops: 'Your stop on the line, and how much of it you already know.',
  guideLearnShelf: 'Your own decks, plus a library of decks shared by other learners.',
  guidePracticePass: 'These modes come with the pass.',
  // Practice's plates (plan 254): a platform, its foot (your level,
  // what you did there) and the mock exam.
  guidePracticePlate: 'A practice mode: read, understand, translate, listen, write or talk. Tap it to open it at your level.',
  guidePracticeStops: 'Your level, with what you have done there and how much of it you got right.',
  guidePracticeExam: 'The mock exam: a JLPT-style test at the level you pick, graded when you hand it in.',
  guideDictConsole: 'Search by word, reading or meaning.',
  guideDictOptions: 'Fine-tune your search: exact word, starts with or contains. Search the Japanese, the meaning or both.',
  guideDictChips: 'Browse by collection. Your saved entries are at the end.',
  guideDictEntry: 'Tap an entry to open it. Its ＋ saves it or adds it to one of your decks.',
  guideDictAnalyzer: 'The analyzer: paste, snap or film any Japanese and see it broken down.',
  guideProfilePass: 'Your pass: your name, your level and your balance.',
  guideProfileStamps: 'Your stamp card: one stamp for every day you study.',
  guideProfileRecords: 'Your numbers: total reviews, what you remember, your best perfect run.',
  guideProfileLedger: 'Each line, and how far you’ve come.',
  guideProfileSettings: 'Settings: your level, your pace, how you grade, and this guide anytime.',
  guideLearnLibrary: 'The library: decks shared by other learners. Open one to preview it; follow it to study it.',
  guideDictActions: 'Listen to it, or use ＋ to save it or add it to one of your decks.',
  guideProfileStats: 'Statistics: what sticks and what slips, line by line.',
  guideProfileBoard: 'The leaderboard, in XP: this week and all time.',
  // 机 (plan 115): the notes that teach the desk's keys and doors.
  guideTabBarDesk: 'Your five sections, down the left. Press / anywhere to search the dictionary.',
  guideTodayGateDesk: 'Today’s reviews and the time they take. Pick the cards and the lines on the right, then depart. Enter works from anywhere here.',
  guideLearnStopsDesk: 'The whole line. Click any stop to study it.',
  // Worded for a pointer (plan 123): the notes that said "tap".
  guideLearnPlateDesk: 'A line. Click it to open it. The badge shows what’s due today.',
  // Practice's plates on the desk (plans 165, 254): each carries its exercise.
  guidePracticePlateDesk: 'A practice mode, and what it asks of you at your level. Click it to open it.',
  guideDictEntryDesk: 'An entry, open beside the list. ← and → move through the list.',
  // 机 (plan 248): on the desk the stamp book's figures open the profile's record.
  guideProfileRecordsDesk: 'Your numbers: your streak, total reviews, what you remember, your best perfect run.',
  // Settings, the two ways back.
  settingsFirstRide: 'First ride',
  settingsRideAgain: 'Take the test ride again',
  settingsIntroAgain: 'See the introduction again',
  settingsGuideAgain: 'Show the guide again',
  settingsGuideAgainDone: 'It’ll show again the next time you open each section.',
}

const onboarding = {
  durDays: (n) => `${n} days`,
  durMonths: (n) => `${n} mo`,
  durYears: (n) => `${n} yr`,
  onbContinue: 'Continue',
  onbStepsAria: (n, total) => `Step ${n} of ${total}`,
  onbTestKind: {
    reading: 'How is this word read?',
    orthography: 'Which is the correct kanji spelling?',
    context: 'Which word completes the sentence?',
    grammar: 'Which grammar rule is at work?',
  },
  onbTestStop: 'Too hard? Stop here',
  onbClimbLabel: 'Levels: cleared, being asked, ahead',
  onbTestError: 'The test could not be loaded. Try again in a moment.',
  onbTestRetake: 'Take the test',
  onbTestResult: (level, correct, total) => `${correct} of ${total} correct — we recommend boarding at ${level}.`,
  onbPaceRecommended: 'Recommended',
  onbPassError: 'Saving failed — check your connection and try again.',
  // The other half of a failed save: the office ANSWERED and refused
  // it. Sending the learner to check a connection that is plainly
  // working is a wrong turn they cannot take -- and "try again" is a
  // false promise, since the same contract earns the same refusal.
  brdPassRefused: 'The office could not issue this pass — that is on our side, not your connection. Nothing was saved.',
  brdPassBusy: 'The office is not answering just now. Nothing was saved: try again in a moment.',
  // The daily pace, lived: the concourse 新規 gauge and the study
  // screens' session terminus (see components/study/usePace.js).
  paceDoneTitle: 'Today’s target reached',
  paceDoneOf: target => `of ${target}`,
  paceDoneLabel: 'new cards today',
  paceDoneBody: 'That is today’s share of new cards. Reviews keep running as usual.',
  paceExtraTrain: 'Keep the new cards coming',
  paceGaugeLabel: 'New items',
  paceGaugeAria: (n, target) => `${n} of ${target} new items learned today`,
  settingsLearning: 'Learning',
  settingsJlptLevel: 'JLPT level',
  settingsPace: 'Daily pace',
  // The lines to ride (backend core/lines.py): the Learn gate hangs
  // these first and the plan is priced at them. The kana are not a
  // toggle -- every ticket rides them.
  settingsLines: 'Your lines',
  settingsLinesCap: 'What you are learning',
  settingsLinesHint: 'The kana ride on every ticket. At least one line stays on.',
  settingsLineOn: 'On your route',
  settingsLineOff: 'Off your route',
  plateOffRoute: 'Off your route',
  // A grade's record on a Practice platform (plan 130; at the foot of
  // its plate on the phone since plan 254): what was done at that grade,
  // then the share of it that went right.
  practiceDone: {
    sentences: n => `${n} sentence${n === 1 ? '' : 's'}`,
    texts: n => `${n} text${n === 1 ? '' : 's'}`,
    papers: n => `${n} paper${n === 1 ? '' : 's'}`,
    replies: n => `${n} repl${n === 1 ? 'y' : 'ies'}`,
  },
  practiceRight: pct => `${pct}% right`,
  practiceNotYet: 'Not yet',
  // The phone's Practice gate (plan 290): the modes in three groups,
  // the last ride to resume, and the sheet a plate raises, a page a mode.
  practiceGroups: { understand: 'Understand', express: 'Express', test: 'Test yourself' },
  practiceResume: 'Resume',
  practiceSheet: 'Practice modes',
  practicePct: pct => `${pct}%`,
  practiceAllPapers: 'All papers',
  practiceAllScenes: 'All scenes',
  // The desk's gate (plan 370): its head, the open leaf's way to its station.
  practiceHeadNote: 'Put to use what you have learned',
  practiceMore: 'More choices',
  practiceMission: 'Today’s mission',
  // A platform's name on its leaf, one word where it can be: a closed leaf
  // is a hundred pixels wide.
  // The soft hyphen is where a leaf's name breaks when the leaf is too
  // thin for it (the desk at its narrowest).
  practiceLeaf: {
    reading: 'Reading', comprehension: 'Compre\u00ADhension', dictation: 'Dictation', translation: 'Translation',
    composition: 'Compo\u00ADsition', conversation: 'Conver\u00ADsation', drill: 'Kanji drill', exam: 'Mock exam',
    speaking: 'Speaking',
  },
  practiceLeafSay: {
    reading: 'A sentence, read before the clock covers it',
    comprehension: 'A short text, then its questions',
    dictation: 'Two listens, then write what you heard',
    translation: 'A sentence to say in Japanese',
    composition: 'A grammar point to put in a sentence',
    conversation: 'Someone speaks to you, and you answer',
    drill: 'A kanji traced, then written from memory',
    exam: 'A section in the JLPT’s own format',
    speaking: 'A sentence to say before the ring empties',
    shadowing: 'A line said by Tsuji, then by you',
  },
  // The phone's Learn gate (plan 291): the sheet a line raises, a page
  // a line -- the stop and the mode chosen before departing -- and the
  // shelf of decks under the lines.
  learnSheet: 'Lines',
  learnStop: 'Stop',
  learnMode: 'Mode',
  learnAllDecks: n => `All my decks (${n})`,
  // The Learn gate on the desk (plan 370).
  learnHeadAt: (level, share) => `${level}, ${share} of the way`,
  learnNoDecks: 'None yet',
  learnLibrarySay: 'Decks other learners share',
  learnSearch: 'Find a word or a kanji',
  // ── A practice station, on the desk (plan 159) ────────────────
  // The source as a switch at the list's head (the JLPT grades, word
  // frequency, your own cards), then the open stop's page: what the
  // exercise asks, its shape, four figures, your latest misses and the
  // grade's points.
  practiceSourceFrequency: 'Frequency',
  practiceHow: {
    reading: 'Read the sentence before the clock covers it, then write its reading in rōmaji.',
    translation: 'A sentence to say in Japanese, then a reference answer and the tutor’s view of yours.',
    comprehension: 'A short text, then its questions — the exam’s reading section, rehearsed.',
    dictation: 'Two listens, no more: write in rōmaji what you hear.',
    composition: 'You are given a grammar point: write a sentence that uses it, and a tutor reads it.',
    conversation: 'Someone speaks to you in a scene: choose your reply, write it, or answer freely.',
    speaking: 'Say the sentence in Japanese before the ring empties: in eight seconds, then five, then three.',
    shadowing: 'Tsuji says a line and you say it back. Your melody is drawn over Tsuji’s: again until the two meet.',
    drill: 'One to five kanji, chosen or dealt, sixteen cells each: traced twice, then written from memory, and a sheet to share.',
    // On its plate, on the desk (plans 165, 254): the question its well
    // shows.
    exam: 'A question in the JLPT’s format, here 漢字読み: the reading of the underlined word.',
  },
  practiceBank: {
    sentences: n => `${n} sentences written for the grade.`,
    texts: n => `${n} questions a text.`,
    clips: n => `${n} sentences recorded for the grade.`,
    points: n => `${n} points to use.`,
    examples: n => `${n} short sentences to say.`,
    echoes: n => `${n} lines to say back.`,
  },
  practiceSpecTag: {
    sentence: 'A sentence of the grade',
    text: 'A text of the grade',
    clip: 'A sentence of the grade, by ear',
    point: 'A point of the grade',
    paper: 'A question of the grade',
    scene: 'A scene of the grade',
    tier: 'Words of the tier',
    mine: 'Your words',
  },
  practiceFig: {
    sentences: 'Sentences',
    texts: 'Texts',
    right: 'Right',
    questions: 'Questions right',
    words: 'Words of the grade',
    tierWords: 'Words of the tier met',
    met: 'Words met',
    wait: 'Before you speak',
    match: 'Of Tsuji’s melody',
    last: 'Last ride',
  },
  practiceMisses: 'Your missed sentences',
  practiceMissedPoints: 'Your missed points',
  practiceTexts: 'Your texts',
  practiceNoMisses: 'No missed sentence yet.',
  practiceNoTexts: 'No text read yet.',
  practicePoints: 'The grade’s points',
  practiceTextPoints: 'The texts’ points',
  practicePointsStudied: (n, of) => `${n} / ${of} studied`,
  practicePointStudied: 'studied',
  practiceTierTitle: (tier, from, to) => `Tier ${tier} · words ${from} to ${to}`,
  practiceTierDesc: list => `Sentences around this tier’s words (${list}), ranked by how often they are written.`,
  practiceTierWords: 'The tier’s words',
  practiceTierSeen: (n, of) => `${n} / ${of} met`,
  practiceMineDesc: 'Sentences in which every word is one you have already met.',
  practiceMineNote: 'Only words you have already seen',
  // The mock exam on the desk: each paper a row (plan 159).
  examGradeDesc: 'Four papers in the JLPT format, timed and scored — unofficial scoring.',
  examNext: label => `Next · ${label}`,
  examLastScore: 'Your last score',
  // ── 模試 on a phone (plan 171) ──
  examGrade:           'Grade',
  examNextPaper:       'Next paper',
  examThisPaper:       'This paper',
  examToWrite:         'To be written',
  examMinutesShort: n => `${n} min`,
  examStart:           'Start',
  examPapers:          'Papers',
  examMinutesUnit:     'minutes',
  examPartsUnit: n => (n > 1 ? 'parts' : 'part'),
  examCoverClock:      'The clock starts when you do.',
  examCoverBlank:      'A question left blank counts as wrong: flag the ones you want to come back to.',
  examSheetShort:      'Sheet',
  examPrevious:        'Previous',
  examNextQuestion:    'Next',
  examFinishPaper:     'Finish the paper',
  examAnsweredOf: (n, total) => `${n} / ${total} answered`,
  examBlanks: n => `${n} blank`,
  examAudioReplayShort: 'Replay',
  examUnofficial:      'unofficial',
  examTimeOf: (time, limit) => `${time} of ${limit}`,
  examScoreAgainst: (pct, target) => `${pct}% against a target of ${target}%`,
  examByPart:          'Part by part',
  examSeeAll:          'See all',
  examMissesOnly:      'Mistakes only',
  examTimeLabel:       'Time',
  examMisses: n => `${n} ${n > 1 ? 'mistakes' : 'mistake'}`,
  examMondai: {
    '漢字読み': 'Reading the kanji',
    '表記': 'Writing in kanji',
    '語形成': 'Word formation',
    '文脈規定': 'The word in context',
    '言い換え類義': 'Paraphrase',
    '用法': 'Using the word',
    '文の文法1': 'Sentence grammar',
    '文の文法2': 'Put the sentence in order',
    '文章の文法': 'Text grammar',
    '内容理解（短文）': 'Short texts',
    '内容理解（中文）': 'Mid-length texts',
    '内容理解（長文）': 'A long text',
    '統合理解': 'Texts to compare',
    '主張理解（長文）': 'An opinion piece',
    '情報検索': 'Finding information',
    '課題理解': 'Understanding the task',
    'ポイント理解': 'Catching the point',
    '概要理解': 'Getting the gist',
    '発話表現': 'What to say',
    '即時応答': 'Quick response',
  },
  // What a part asks you to do, in plain words, in place of its Japanese instruction (plan 171).
  examMondaiHow: {
    '漢字読み': 'Choose how the underlined word is read.',
    '表記': 'Choose how the underlined word is written in kanji.',
    '語形成': 'Choose what completes the word.',
    '文脈規定': 'Choose the word that fits the blank.',
    '言い換え類義': 'Choose the sentence closest in meaning.',
    '用法': 'Choose the sentence that uses the word correctly.',
    '文の文法1': 'Choose what fits the blank.',
    '文の文法2': 'Put the pieces in order and choose the one that goes in ★.',
    '文章の文法': 'Read the text and choose what fits each blank.',
    '内容理解（短文）': 'Read the text and answer the question.',
    '内容理解（中文）': 'Read the text and answer the question.',
    '内容理解（長文）': 'Read the text and answer the question.',
    '統合理解': 'Read both texts and answer the question.',
    '主張理解（長文）': 'Read the text and answer the question.',
    '情報検索': 'Find what the question asks for in the document.',
    '課題理解': 'Listen, then choose what the person has to do.',
    'ポイント理解': 'Read the question, listen, then choose the answer.',
    '概要理解': 'Listen, then choose what the speaker means.',
    '発話表現': 'Look at the situation and choose what to say.',
    '即時応答': 'Listen to the line and choose the best reply.',
  },
  examMinutes: n => `≈\u00a0${n}\u00a0min`,
  // ── The mock exam at a desk (plan 200) ───────────────────────
  // The booklet on the left, the answer sheet on the right; the page
  // turns in its foot.
  examQuit:            'Leave',
  examMark:            'Flag',
  examToAnswer:        'to answer',
  examLastQuestion:    'Last question',
  examThisText:        'This text',
  examLikeThePaper:    'As on the paper',
  examYourSheet:       'Your sheet',
  examBlanksLeft: n => `${n} question${n > 1 ? 's' : ''} left blank`,
  examBlankCounts:     'A blank question counts as wrong.',
  examGoTo: n => `Go to ${n}`,
  examHandIn:          'Hand it in anyway',
  examMissOf: (i, n) => `mistake ${i} of ${n}`,
  examPapersSat:       'papers',
  examRightCap:        'right',
  examLastSitting:     'the last',
  examSheetRow: (n, answered) => `Question ${n}${answered ? '' : ', blank'}`,
  examOval: (n, choice) => `Question ${n}, answer ${choice}`,
  examAnsweredCap:     'answered',
  examSheetResult: (n, state) => `Question ${n}, ${state === 'ok' ? 'right' : state === 'x' ? 'wrong' : 'left blank'}`,
  examPlayPause:       'play, pause',
  settingsRedoDesc: 'Take it again once you’ve progressed — your level moves with you.',
  // ── Which rating bar to grade with ──────────────────────────
  // Two buttons, four or six. All three send the same rating to the
  // scheduler — each shorter bar is a longer one with buttons left off
  // — so this changes what you are offered, never what your answers
  // mean.
  settingsRatingScale: 'Rating buttons',
  settingsRatingScaleOption: { binary: '2 grades', simple: '4 grades', full: '6 grades' },
  settingsRedoApply: (level) => `Switch to ${level}?`,
  levelCurrentMark: 'You are here',

  // ── 窓口 — settings as the service counter ─────────────────
  // The counter names, then each control's second voice: what the
  // button DOES, in plain words under its name — on a settings screen
  // nothing may need guessing.
  settingsEnvironment: 'Display & language',
  // The short word a rail chip carries; the slip prints the full title.
  settingsEnvShort: 'Display',
  // Settings › Offline (plan 374): the coming days kept on the device.
  offRowReady: n => `${n} day${n === 1 ? '' : 's'} ready`,
  offUntil: date => `Ready until ${date}`,
  offDays: n => `${n} day${n === 1 ? '' : 's'}`,
  offCards: n => `${n} card${n === 1 ? '' : 's'}, with sound and stroke order`,
  offNone: 'Not ready yet',
  offNoneHint: 'The coming days are prepared as soon as you are connected.',
  offUpdated: 'Updated',
  offJustNow: 'Just now',
  offUpdate: 'Update now',
  offUpdating: 'Updating…',
  offFailed: 'That did not work. Try again in a moment.',
  settingsData: 'Data',
  settingsRedo: 'Placement test',
  settingsCredits: 'Credits',
  // The pass's contract and the rows under it (plan 140).
  passFieldHour: 'Daily ride',
  passFieldLines: 'Lines',
  settingsRatingShort: 'Rating',
  // ── The reading pace ────────────────────────────────────────
  // How long Reading leaves a sentence up and Comprehension a text:
  // for a slow reader, a dyslexic one, anyone the clock gets in the
  // way of rather than helps.
  settingsReadingPace: 'Reading pace',
  settingsReadingPaceHint: 'How long a sentence in Reading and a text in Comprehension stay up before they hide. Take more time if you read slowly or have dyslexia.',
  readingPaceOption: { standard: 'Standard', relaxed: 'Relaxed', slow: 'Slow', untimed: 'No limit' },
  // The chip at the clock's end, in Reading and Comprehension: each
  // press moves to the next pace.
  readingPaceShort: { standard: '×1', relaxed: '×1.5', slow: '×2', untimed: '∞' },
  readingPaceChip: name => `Reading pace: ${name}. Press to change`,
  readingPaceDesc: {
    standard: 'The usual time',
    relaxed: 'Half as long again',
    slow: 'Twice as long',
    untimed: 'Nothing hides before you answer',
  },
  settingsHelp: 'Help',
  settingsHelpValue: 'Ride · Guide',
  // Write to us (plan 222): a problem, an idea, a mistake in what is
  // taught, and a card reported from its flag. Nothing leaves the
  // device without being written out here first.
  settingsWrite: 'Write to us',
  settingsWriteValue: 'A problem, an idea',
  fbKindLabel: 'What it is',
  fbKind: { problem: 'Problem', idea: 'Idea', fault: 'Mistake' },
  fbPlaceholder: {
    problem: 'What happened, and where.',
    idea: 'What you would like to find here.',
    fault: 'The word or sentence, and what is wrong.',
  },
  fbTextLabel: 'Your message',
  fbJoin: 'Attach the screen and the device',
  fbJoinFailure: 'Attach the error, the screen and the device',
  fbScreen: 'this screen',
  fbFailure: (status, area) => `error ${status} (${area})`,
  fbDevice: { phone: 'phone', tablet: 'tablet', desk: 'computer', wide: 'computer' },
  fbPlatform: { web: 'web', native: 'app' },
  fbReply: 'Answer me by e-mail, from',
  fbSend: 'Send',
  fbSent: 'Received, thank you.',
  fbSentNote: 'Every message is read by a person.',
  fbSentReply: 'Every message is read by a person. The answer will come by e-mail.',
  fbErrLimit: 'Five messages a day: more tomorrow.',
  fbErrSend: 'The message did not go. Try again.',
  // Early access (plan 269): asked once, from 400 XP.
  rateCap: 'Early access',
  rateQ: 'How would you rate Tsuji?',
  rateLead: 'The app is in early access. Is there something you would like us to change?',
  rateLabel: 'Your rating',
  rateStar: n => `${n} out of 5`,
  ratePlaceholder: 'What you would change, if anything.',
  rateTextLabel: 'What you would change',
  rateLater: 'Not now',
  // Google Play (plan 307): the rating sheet, on Android.
  storeQ: 'A rating on Google Play?',
  storeLead: 'Your rating helps other learners find Tsuji.',
  storeGo: 'Rate on Google Play',
  storeWrite: 'Tell us what you would change instead',
  cardReport: 'Report this card',
  cardReportReasons: 'What is wrong',
  cardReason: { reading: 'Reading', meaning: 'Meaning', audio: 'Audio', example: 'Example', other: 'Other' },
  questionReport: 'Report this question',
  questionReason: { answer: 'Wrong answer', ambiguous: 'Ambiguous', audio: 'Audio', other: 'Other' },
  cardReportNote: 'A word more, if you like.',
  cardReportNoteLabel: 'A word more',
  reportProblem: 'Report this problem',
  settingsCreditsCount: n => `${n} sources`,
  settingsPaceMinutes: m => `≈ ${m} min`,
  settingsYourPace: 'Your pace',
  settingsYourPaceSub: n => `${n} / day · last 14 days`,
  settingsInsteadOf: d => `instead of ${d}`,
  creditsWhat: { dictionary: 'Dictionary', kanji: 'Kanji', strokes: 'Stroke order', sentences: 'Example sentences', voice: 'Station voice', speech: 'Japanese speech', kana: 'Kana voice', type: 'Typefaces', pictures: 'Lake scenery' },
  // The licence of a source with terms of its own (domain/attributions.js).
  creditsTerms: name => `${name} terms`,
  themeDark: 'Dark',
  themeLight: 'Light',
  themeAuto: 'System',
  themeAutoHint: 'Follows your device setting',
  // Each button carries its own caption — no row label. Quiet means
  // ambiance, jingle and announcements; study sounds never move.
  soundQuietPreset: 'station muted',
  soundFullPreset: 'full station',
  volumeMaster: 'Master volume',
  settingsPerDay: '/ day',
  settingsTrail: 'Usage statistics',
  settingsTrailHint: 'Which screens and features you use and for how long, never what you write. On our own server, never shared, gone within 25 months.',
  settingsTrailExportBtn: 'Download mine',
  settingsTrailOn: 'Counted',
  settingsTrailOff: 'Not counted',
  settingsExport: 'Export your progress',
  settingsExportHint: 'One CSV file — every card, its schedule, its review counts.',
  settingsExportBtn: 'Export',
  settingsReset: 'Reset your progress',
  settingsResetHint: 'Every review, your XP and your streak. Decks, level and settings stay.',
  settingsResetBtn: 'Reset',
  settingsResetConfirmQ: 'Erase everything? This cannot be undone.',
  settingsResetYes: 'Erase everything',
  settingsResetDone: 'Progress reset. The map starts fresh.',
  settingsDeleteAccount: 'Delete your account',
  settingsDeleteAccountHint: 'Every review, deck, card, setting and your sign-in. Export first to keep a copy.',
  settingsDeleteAccountBtn: 'Delete',
  settingsDeleteAccountConfirmQ: 'Delete your account and everything in it? This cannot be undone.',
  settingsDeleteAccountYes: 'Delete my account',
  settingsDeleteAccountFailed: 'Your account couldn’t be deleted. Try again.',
  privacyPolicy: 'Privacy policy',
  // ── The installed app (plan 065) ──
  pwaUpdateReady: 'A new timetable is in effect.',
  pwaUpdateBtn: 'Reload',
  pwaUpdateLater: 'Later',
  releaseNoticeAt: (time) => `Update at ${time}: the app may stall for a few minutes.`,
  releaseNoticeNow: 'Update under way: the app may stall for a few minutes.',
  releaseNoticeOk: 'Got it',
  installApp: 'Install the app',
  installAppHint: 'On your home screen, full screen, with the kana audio kept for offline use.',
  installAppBtn: 'Install',
  installIosTitle: 'Add to your home screen',
  installIosStep1: 'Tap Share in Safari\'s toolbar.',
  installIosStep2: 'Choose "Add to Home Screen", then Add.',
  installIosBody: 'iPhone and iPad install web apps from Safari\'s share sheet — there is no button for it.',
  settingsIssuedTo: 'Card issued to',

  // ── 行先 — the destination counter ────────────────────────
  // The office's own words, reused where the office is not: the
  // counter borrows the departure board whole, so it only needs the
  // sentences the board cannot draw — what a button will do, and what
  // it costs.
  settingsGoal: 'Destination',
  settingsGoalNoneDesc: 'No destination on this pass. You ride the open line — the pass still keeps score, on rhythm alone.',
  settingsGoalChangeDesc: 'Reprint the pass with a different destination, date or service.',
  settingsGoalSet: 'Choose a destination',
  settingsGoalChange: 'Change',
  settingsGoalTerminus: 'You board at N1 — the end of the line. There is no station further on to promise.',
  settingsGoalIssue: 'Issue',
  settingsGoalIssueHint: (dest, date, perDay) =>
    `Prints ${dest} for ${date}, and sets your daily pace to ${perDay}. The date is measured from today, so today is when the promise starts.`,
  settingsGoalPickHint: 'Pick a destination and the board prices it — or keep riding the open line.',
  settingsGoalDrop: 'Hand it back',
  settingsGoalDropHint: 'Hands the destination back. Your pace and your hour stay, and the pass reports on rhythm alone — you can buy another destination whenever you like.',
  settingsGoalIssued: 'Pass issued. Your line is on the back of it.',
  settingsGoalDropped: 'Destination handed back. The line runs on without one.',
  settingsGoalDepartHint: 'The hour you plan to ride — optional, and never a reminder. It is printed on the pass because a promise with a time of day is likelier to survive its first rainy week.',
}

const nyumon = {
  // 入門 — the introduction (plan 170): six screens before the first
  // card, for a learner who answered "Not yet" to the kana question. The
  // map of the language, not its knowledge: nothing here is memorised.
  nyuDocumentTitle: 'Introduction',
  nyuSkip: 'Skip introduction',
  nyuStop: { scripts: 'Scripts', sounds: 'Sounds', table: 'Table', katakana: 'Katakana', sentence: 'Sentence', route: 'Route' },
  nyuStripAria: 'The 6 screens of the introduction',
  nyuQuote: s => `“${s}”`,
  nyuTranslation: '“I drink a coffee at the station.”',
  // 1 · Scripts
  nyuScriptsQ: 'Japanese mixes 3\u00a0scripts.',
  nyuScriptsHint: 'Tap one to see it in the sentence.',
  nyuScript: {
    hira: { name: 'Hiragana', desc: 'The little words and the endings' },
    kata: { name: 'Katakana', desc: 'Words from abroad' },
    kanji: { name: 'Kanji', desc: 'A meaning per sign, for later' },
  },
  nyuScriptsLit: (name, signs) => `${name}: ${signs}`,
  // 2 · Sounds
  nyuSoundsQ: 'It all starts with 5\u00a0vowels.',
  nyuSoundsHint: 'Tap a sign to hear it.',
  // A vowel's sound, where writing it in letters would mislead.
  nyuSoundsLike: { a: 'ah', i: 'ee', u: 'oo', e: 'eh', o: 'oh' },
  nyuSoundsFoot: 'They always sound the same.',
  nyuVowelsAria: 'The 5 vowels',
  // 3 · Table
  nyuTableQ: '46\u00a0signs, 10\u00a0rows of\u00a05.',
  nyuTableHint: 'Where is “ke”? Cross row k and column e.',
  nyuTableFound: '**k + e = ke.** You just read a sign nobody showed you.',
  nyuTableAria: 'The table of the 46 signs',
  // 4 · Katakana
  nyuPairsQ: 'The same sounds, 2\u00a0ways to write them.',
  nyuPairsLead: 'Katakana writes words from abroad. You already know some:',
  nyuHearWord: 'Hear the word',
  nyuWords: { hotel: 'hotel', coffee: 'coffee', tv: 'TV' },
  // 5 · Sentence
  nyuSentenceQ: 'The verb comes last.',
  nyuSentenceHint: 'No “I”, no “a” or “the”, no plural.',
  nyuGhost: '(I)',
  nyuMeans: { station: 'station', coffee: 'coffee', drink: 'drink' },
  nyuRoles: { where: 'where', what: 'what' },
  nyuVerb: 'verb',
  nyuSwap: 'Swap station and coffee',
  nyuSwapped: '**Same meaning:** the tag carries the role, not the place.',
  // 6 · Route
  nyuRouteQ: date => `By ${date}, you’ll read these signs.`,
  nyuRouteQSoon: 'Soon, you’ll read these signs.',
  nyuRouteStops: { start: 'Start', kana: 'The kana', n5: 'N5' },
  nyuRouteDay: n => `Every day: **${n}\u00a0new items** and your reviews.`,
  nyuTryCard: 'Try a card',
}


// ══ 終着 — the day cleared (plan 191) ══════════════════════════════
// The copy of the canvas "Tsuji — the day cleared" (drawn in French),
// in English. One group per screen (the same region names as
// index.css's), each written by the screen that owns it. The Japanese
// captions are names, not copy: the components print them as they are.

// ── 191:primitives ──
const clrPrimitives = {
  clrXpUnit: 'xp',
  clrWeekAria: parts => `Week: ${parts.join(', ')}`,
  clrWeekStamped: (from, to) => (from === to ? `${from} stamped` : `${from} to ${to} stamped`),
  clrWeekMissed: day => `${day} missed`,
  clrWeekRest: day => `${day} covered by a rest day`,
  clrWeekToday: day => `${day} today`,
  clrSealAria: date => `Today’s stamp: Tsuji station, ${date}`,
  clrTicketCaption: days => (days === 30 ? 'A month in a row' : days === 365 ? 'A year in a row' : `${days} days in a row`),
}
// ── 191:primitives end ──




// ── 191:piles ──
// See the French table.
const clrDay = {
  clrPiles: ['To review', 'Correct', 'Easy'],
  clrPileCount: n => `${n} card${n === 1 ? '' : 's'}`,
  clrPileEmpty: 'No cards',
  clrPileOpen: term => `Open ${term} in the dictionary`,
}
// ── 191:piles end ──




// ── 250:finish ──
// See the French table.
const clrFinish = {
  finFareOf: 'including',
  finFarePrime: 'streak bonus',
  finMissGo: 'See them',
  finTicketName: days => (days === 7 ? 'The week’s ticket' : days === 30 ? 'The month’s ticket' : days === 365 ? 'The year’s ticket' : `The ${days}-day ticket`),
  finTicketAria: (days, jackpot, rest) => `${days === 7 ? 'The week’s ticket' : `The ${days}-day ticket`}: +${jackpot} xp${rest ? ', +1 rest day' : ''}`,
  finShare: 'Share the ticket',
  finShareGo: 'Image',
  finRestLine: held => `+1 rest day · ${held} in reserve`,
  finMonthTicketAria: (days, jackpot) => `${days === 30 ? 'The month’s ticket' : days === 365 ? 'The year’s ticket' : `The ${days}-day ticket`}, ${days === 30 ? 'a month in a row' : days === 365 ? 'a year in a row' : `${days} days in a row`}: +${jackpot} xp`,
  finCranesAria: n => `${n} crane${n === 1 ? '' : 's'} cross${n === 1 ? 'es' : ''} the sky, one for each day in a row`,
  finLanternsAria: n => (n >= 365 ? 'A river of lanterns on the lake, a year of days' : `${n} lanterns on the lake, one for each day`),
  finStake: 'to today’s stamp',
  finThreadDone: () => 'done',
  finThreadLeft: () => 'left',
  finContinue: 'Continue',
}
// ── 250:finish end ──




// ── 191:restday ──
const clrRestday = {
  rstTitle: 'Your streak holds',
  rstWeekAria: parts => `The week: ${parts.join(', ')}`,
  rstStreakWord: n => (n === 1 ? 'day in a row' : 'days in a row'),
  rstUsed: days => (days.length === 1
    ? `Rest day used on ${days[0]}`
    : `Rest days used on ${days.slice(0, -1).join(', ')} and ${days.at(-1)}`),
  rstHeld: 'in reserve',
  rstNextPre: 'the next on day',
  rstNextPost: '',
  rstTodayAria: (n, min) => `Today: ${n} card${n === 1 ? '' : 's'}${min ? `, about ${min} minute${min === 1 ? '' : 's'}` : ''}`,
  rstCards: n => (n === 1 ? 'card' : 'cards'),
  rstMin: 'min',
  rstDepart: 'Depart',
}
// ── 191:restday end ──




// ── 191:tickets ──
const clrTickets = {
  tkbTitle: 'Tickets',
  tkbDoor: 'Tickets',
  tkbBack: 'Back to the profile',
  tkbChosenAria: 'Chosen ticket',
  tkbRecord: 'Record',
  tkbBookAria: (n, total) => `Tickets: ${n} earned of ${total}`,
  tkbIn: n => `in ${n} d`,
  tkbDaysShort: n => `${n} d`,
  tkbRange: (from, to) => `${from} to ${to}`,
  tkbTicketAria: (days, no, range, record) => `${days}-day ticket, number ${no}, ${range}${record ? ', record' : ''}`,
  tkbCellAria: (days, record) => `${days}-day ticket${record ? ', record' : ''}`,
  tkbLockedAria: (days, inDays) => `${days}-day ticket, not earned yet${inDays ? `, in ${inDays} day${inDays === 1 ? '' : 's'}` : ''}`,
  tkbShareTicket: 'Share this ticket',
  tkbShareFigures: { reviews: 'cards reviewed', words: 'words learned', level: 'on the way' },
  tkbShareAria: (days, no, range, stamped) => `${days}-day ticket, number ${no}, ${range}, stamped ${stamped}`,
  tkbShareRouteAria: 'The journey',
  tkbShareText: days => `${days} days in a row on Tsuji`,
  tkbShareSaved: 'Image saved.',
  tkbShareFailed: 'Sharing did not go through.',
  tkbToday: 'today',
  tkbEmpty: 'Your first ticket',
  tkbEmptyAria: (days, inDays) => `No ticket yet. The first, ${days} days in a row, ${inDays ? `in ${inDays} day${inDays === 1 ? '' : 's'}` : 'today'}`,
  tkbEmptyGo: 'Depart',
}
// ── 191:tickets end ──


// ── 345:recap ──
// 週報 · 月報 — the recap (plan 345): Profile › Recap, the image a
// learner shares of their week or month (lib/recapCard.js).
const recap = {
  rcpDoor: 'Recap',
  rcpTitle: 'Recap',
  rcpWeek: 'Week',
  rcpMonth: 'Month',
  rcpLight: 'Light',
  rcpDark: 'Dark',
  rcpPeriodLabel: 'Period',
  rcpThemeLabel: 'Look',
  rcpEarlier: 'Earlier',
  rcpLater: 'Later',
  rcpShare: 'Share my recap',
  rcpFailedLoad: 'The recap could not be loaded.',
  rcpWeekNo: n => `Week ${n}`,
  rcpKinds: { vocab: 'Words', kanji: 'Kanji', grammar: 'Grammar' },
  rcpFoot: (day, next) => day != null
    ? (next ? `Day ${day} on Tsuji · next stop ${next}` : `Day ${day} on Tsuji`)
    : (next ? `Next stop ${next}` : 'Tsuji'),
  rcpShareText: period => (period === 'month' ? 'My month learning Japanese on Tsuji' : 'My week learning Japanese on Tsuji'),
  rcpAlt: (when, level, before, after, gains) => `${when}: ${level}, ${before ? `${before} → ${after}` : after}. New: ${gains}.`,
  rcpOfferWeek: 'Your week',
  rcpOfferMonth: 'Your month',
  rcpOfferWords: 'words',
  rcpOfferKanji: 'kanji',
  rcpOfferGo: 'Share it',
  rcpOfferHide: 'Hide until the next one',
  rcpOfferAria: (when, level, share, words, kanji, grammar) => `${when}: ${level} ${share}, ${words} new words, ${kanji} new kanji, ${grammar} new grammar points. Open the recap to share it.`,
}
// ── 345:recap end ──


// ── 347:mailbox ──
// 郵便受け — the mailbox (plan 347): the row of the pass's sheet (plan 361)
// and its sheet of letters.
const mailbox = {
  mbxTitle: 'Mailbox',
  mbxUnread: n => `${n} unread`,
  mbxAllRead: 'All read',
  mbxFailed: 'The mailbox could not be loaded.',
  mbxNew: 'New',
  mbxNewOne: 'unread',
  mbxEarlier: 'Earlier',
  mbxMarkAll: 'Mark all read',
  mbxRead: 'Read',
  mbxKinds: { update: 'Update', event: 'Event', news: 'News' },
  mbxOpensIn: n => (n === 1 ? 'Opens tomorrow' : `${n} days to go`),
  mbxClosesIn: n => (n === 1 ? 'Ends tomorrow' : `Ends in ${n} days`),
  mbxClosesToday: 'Ends today',
  mbxOpens: 'Opens',
  mbxCloses: 'Ends',
}
// ── 347:mailbox end ──


// ── 217:reviews ──
// 回復運転 — the review plan (plan 217): the comeback notice on Today
// and its sheet (plan 254), the catch-up's figure in the day, the run
// past the share, Settings › Reviews and the notification that invites
// back.
const reviewPlan = {
  cbJp: '運転再開',
  cbCap: 'Service resumes',
  cbLabel: 'Resume at your pace',
  cbAway: n => `Welcome back — ${n} day${n === 1 ? '' : 's'} away.`,
  cbPiled: 'Your reviews have piled up.',
  cbOwed: n => `${n} cards are waiting. No need to do them all today — pick your pace.`,
  cbChoices: 'Your pace',
  cbSpread: 'Spread out',
  cbGentle: 'Gently',
  cbAll: 'All now',
  cbPerDay: n => `${n} a day`,
  cbOverDays: n => `over ${n} days`,
  cbNoEnd: 'no end date',
  cbCards: n => `${n} card${n === 1 ? '' : 's'}`,
  cbMinutes: m => `≈ ${m} min`,
  cbDays: 'Over how many days',
  cbDaysN: n => `${n} days`,
  cbNewPaused: 'New cards come back as soon as you’re caught up.',
  cbGo: 'Let’s go',
  cbError: 'Your choice couldn’t be saved. Try again.',
  cbLinePiled: n => (n === 1 ? 'card piled up' : 'cards piled up'),
  cbLineGo: 'Spread out',
  cbHide: 'Hide for today',
  todayCatchupDay: 'catch-up day',
  todayCatchupGentle: 'a day, catching up',
  todayHeld: 'Waiting',
  todayHeldGo: 'Review',
  todayBonus: 'Other modes',
  // A guest's card, on the first finished day's board (plan 366).
  keepRow: 'Your card lives on this device alone',
  keepRowGo: 'Keep it',
  settingsReviews: 'Reviews',
  rvRowNone: 'No ceiling',
  rvRowCap: n => `${n} at most a day`,
  rvRowCatchup: 'Catching up',
  rvRowAway: from => `Away from ${from}`,
  rvCapLabel: 'Reviews a day',
  rvCapHint: 'Past it, cards wait for the next day, and your day is cleared on your share.',
  rvCapNone: 'None',
  rvCapUnder: load => `About ${load} cards fall due each day: under this ceiling, the backlog will grow.`,
  rvCatchupLabel: 'Catch-up',
  rvCatchupSpread: (perDay, day, of) => `${perDay} cards a day · day ${day} of ${of}`,
  rvCatchupGentle: perDay => `${perDay} cards a day, no end date`,
  rvCatchupNew: 'New cards are paused until it ends.',
  rvCatchupStop: 'Stop catching up',
  rvAwayLabel: 'Time away',
  rvAwayHint: n => `Your days away keep your streak, and new cards stop two days before you leave. ${n} days at most.`,
  rvAwayFrom: 'From',
  rvAwayUntil: 'Until',
  rvAwaySave: 'Save',
  rvAwayCancel: 'Cancel time away',
  rvAwaySet: (from, until) => `${from} to ${until}`,
  rvAwayErr: {
    past: 'The first day can’t be in the past.',
    order: 'The last day comes after the first.',
    long: n => `${n} days at most.`,
  },
  rvError: 'The change couldn’t be saved.',
  nudgeComebackTitle: time => `Your ${time} train · ease back in?`,
  nudgeComebackBody: 'A few minutes are enough to get going again.',
}
// ── 217:reviews end ──

// ── 343:rush ──
// 増発 — the new cards a catch-up left behind (plan 343): Today's
// notice once the catch-up ends, its sheet (a figure a day on top of
// the pace, and the fortnight each one draws), and Settings › Reviews'
// row while the rush runs.
const rush = {
  rushCap: 'Catch up on new words',
  rushLabel: 'The new words left at the station',
  rushHello: 'You’re all caught up.',
  rushMissed: n => `${n} new word${n === 1 ? '' : 's'} stayed at the station during your break. They’re waiting in the order you’d have learned them.`,
  rushChoices: 'How many more a day',
  rushGentle: 'Gently',
  rushDouble: 'Double',
  rushGallop: 'Full speed',
  rushPlus: n => `+${n} a day`,
  rushOverDays: n => `over ${n} day${n === 1 ? '' : 's'}`,
  rushWithout: goal => `${goal} · without catching up`,
  rushWith: goal => `${goal} · catching up`,
  rushSooner: n => `${n} day${n === 1 ? '' : 's'} sooner`,
  rushBase: 'Reviews ahead',
  rushAdded: 'What catching up adds',
  rushPeak: 'Busiest day',
  rushPeakFig: (n, m) => `${n} cards · ≈ ${m} min`,
  rushChart: (days, peak) => `Cards a day over ${days} days, ${peak} at most`,
  rushToday: 'today',
  rushOnTop: pace => `On top of your ${pace} new cards a day. They count toward your day.`,
  rushGo: n => `Add ${n} a day`,
  rushLater: 'Not now',
  rushError: 'Your choice couldn’t be saved. Try again.',
  rushLineMissed: n => (n === 1 ? 'word behind' : 'words behind'),
  rushLineGo: 'Catch up',
  rushHide: 'Hide for today',
  rvRowRush: 'Catching up on new words',
  rvRushLabel: 'New words catch-up',
  rvRushRunning: (perDay, left) => `+${perDay} a day · ${left} to go`,
  rvRushHint: 'On top of your pace, until the words you missed are caught up.',
  rvRushStop: 'Stop the catch-up',
}
// ── 343:rush end ──

// ── 243b:transfer ──
// 乗換 (plans 243, 243b): Settings › Transfer, another app's progress
// brought across on a transfer ticket -- the source, the file or the
// key, what the course finds, the stamp, and the way back while the
// imported cards wait for their first answer; and the sheet over Today
// that asks a new learner, once.
const trCount = n => n.toLocaleString('en-US')
const transfer = {
  settingsTransfer: 'Transfer',
  trRowValue: 'Anki, WaniKani, Renshuu',
  trCap: 'Transfer',
  trTicketLabel: 'Transfer ticket',
  trFrom: 'From',
  trTo: 'To',
  trSource: { anki: 'Anki', wanikani: 'WaniKani', renshuu: 'Renshuu' },
  trFileHint: 'Your **.apkg** or **.colpkg** file',
  trChooseFile: 'Choose my Anki file',
  trKeyLabel: { wanikani: 'Your WaniKani API token', renshuu: 'Your Renshuu API key' },
  trKeyPlaceholder: { wanikani: 'Paste it here', renshuu: 'Paste it here' },
  trReadKey: { wanikani: 'Read my WaniKani cards', renshuu: 'Read my Renshuu cards' },
  trPages: n => `${trCount(n)} page${n === 1 ? '' : 's'} read`,
  trHowQ: { anki: 'How do I export it from Anki?', wanikani: 'Where do I find my token?', renshuu: 'Where do I find my key?' },
  trHow: {
    anki: ['**File › Export…**', 'Tick **Include scheduling information**', 'Untick **Include media**: the file stays light'],
    wanikani: ['On WaniKani, **Settings › API Tokens**', 'Create a token **with no permissions**: it can only read', 'Paste it here'],
    renshuu: ['In Renshuu’s settings, find your **API key**', 'Copy it', 'Paste it here'],
  },
  trPrivacyFile: 'Read on your device. Only the words leave it.',
  trPrivacyKey: name => `Your device reads ${name} itself: your key is never sent to us, and is not kept.`,
  trFound: n => `card${n === 1 ? '' : 's'} carried over`,
  trLine: { vocab: 'Vocabulary', kanji: 'Kanji', kana: 'Kana' },
  trDecks: 'Decks',
  trDue: (n, weeks) => `${trCount(n)} ${n === 1 ? 'was overdue: it comes' : 'were overdue: they come'} back over ${weeks} weeks.`,
  trKept: n => `${trCount(n)} already studied here ${n === 1 ? 'stays as it is' : 'stay as they are'}.`,
  trAbove: n => `${trCount(n)} ${n === 1 ? 'is' : 'are'} past your level and destination: ${n === 1 ? 'it comes' : 'they come'} back into your day when your level gets there.`,
  trCheck: 'Each card is checked the first time it comes back.',
  trPunch: 'Stamp the ticket',
  trAllKept: 'You have studied every one of these cards here already: nothing to carry over.',
  trNone: 'None of these notes has a card in the course.',
  trMissing: n => `${trCount(n)} note${n === 1 ? '' : 's'} with no card in the course`,
  trMissingSample: sample => `For example: ${sample}.`,
  trReadFrom: list => `Words read from ${list}.`,
  trRestart: 'Start over',
  trImported: n => `card${n === 1 ? '' : 's'} imported`,
  trImportedHint: 'They join your day on their date. The first time, each one is checked.',
  trPunched: 'Stamped',
  trGoToday: 'Go to Today',
  trWaiting: n => `${trCount(n)} imported card${n === 1 ? ' is' : 's are'} still waiting for your first answer.`,
  trUndo: 'Undo the import',
  trUndoConfirmQ: 'Remove the imported cards you have not reviewed yet? Those you have reviewed here stay.',
  trUndoYes: 'Remove',
  trUndone: n => `${trCount(n)} card${n === 1 ? '' : 's'} removed.`,
  trErr: {
    notAnki: 'This file is not an Anki deck (.apkg or .colpkg).',
    unreadable: 'This file could not be read.',
    noSchedule: 'This deck was exported without its scheduling: export it again with “Include scheduling information”.',
    nothing: 'Nothing to carry over: no card the app has taught you yet.',
    tooMany: 'Too many notes at once: choose fewer decks.',
    badKey: 'This key was not accepted. Check it and paste it again.',
    network: 'Could not reach the app. Check your connection.',
    rate: 'The app asks us to wait a little. Try again in a minute.',
    unreachable: 'The app did not answer as expected. Try again later.',
    server: 'The import could not go through. Try again.',
  },
  trSheetQ: 'Have you studied somewhere else?',
  trSheetLead: 'The words you know don’t start from zero: they keep their rhythm.',
  trSheetGo: 'Bring my progress across',
  trSheetLater: 'I’m starting here',
  trSheetFoot: 'Always possible later, in Settings.',
}
// ── 243b:transfer end ──

// ── 対戦 — duels (plan 279) ─────────────────────────────────────
// The sprint: two minutes, the same questions for both players.
const pvp = {
  pvpTitle:        'Duels',
  pvpChallenges:   n => (n === 1 ? '1 challenge to play' : `${n} challenges to play`),
  pvpFriendsN:     n => (n === 1 ? '1 friend' : `${n} friends`),
  pvpRequestsN:    n => (n === 1 ? '1 request' : `${n} requests`),
  pvpElo:          'Elo',
  pvpRecordLong:   (w, d, l) => `${w} wins · ${d} draws · ${l} losses`,
  pvpRankOf:       (r, n) => `#${r} of ${n}`,
  pvpSprints:      'sprints',
  pvpBeat:         s => `${s} to beat`,
  pvpHoursLeft:    h => `${h} h left`,
  pvpDefies:       who => `${who} challenges you`,
  pvpLiveDefies:   who => `${who} is waiting for you, live`,
  pvpPlay:         'Play',
  pvpBeatUnit:     'to beat',
  pvpDefy:         'Challenge',
  // 新しい (plan 287): the duels announced once, on Today, to whoever
  // knew it before their key stood there.
  newsCap:         'New',
  newsDuelsTitle:  'Duels are now on Today',
  newsDuelsLead:   depart => `Two minutes of questions against a friend or a traveller at your level, and speed counts. The ⇄ key beside “${depart}” opens the duels.`,
  newsDuelsGo:     'See the duels',
  newsDuelsLater:  'Later',
  pvpRanked:       'Ranked sprint',
  pvpRankedDesc:   'A stranger near your Elo, or their recorded run.',
  pvpFriendDuel:   'Challenge a friend',
  pvpFriendDesc:   'Later or live. Unranked.',
  pvpCredits:      n => (n === 1 ? '1 credit' : `${n} credits`),
  pvpFree:         'Free',
  // The pass pays for everything (the hall's and the ticket's price).
  pvpIncluded:     'Included',
  pvpTabToPlay:    'To play',
  pvpTabRunning:   'Running',
  pvpTabDone:      'Done',
  pvpFriendTag:    'friend',
  pvpWin:          'Won',
  pvpLoss:         'Lost',
  pvpDraw:         'Draw',
  pvpTraveller:    'Traveller',
  pvpFriendsTitle: 'Friends',
  pvpSearchCap:    'Their username, exactly',
  pvpAsk:          'Add as a friend',
  pvpAccept:       'Accept',
  pvpRefuse:       'Decline',
  pvpRequest:      'friend request',
  pvpYourDuels:    (w, l) => `your duels: ${w} W · ${l} L`,
  pvpAddFriend:    'Add a friend by username',
  pvpWhom:         'Whom to challenge',
  pvpHow:          'How',
  pvpLater:        'Later · 48 h',
  pvpLive:         'Live',
  pvpLaterHelp:    who => `The same run for you both; ${who} has 48 h to ride it.`,
  pvpLiveHelp:     who => `You leave together, three seconds after ${who} arrives.`,
  pvpChallenge:    who => `Challenge ${who}`,
  pvpInvite:       who => `Invite ${who}`,
  pvpSprintOf:     ms => (ms >= 120_000 && ms % 60_000 === 0 ? `Sprint · ${ms / 60_000} minutes` : `Sprint · ${ms / 1000} seconds`),
  pvpDuelLevel:    'Duel level',
  pvpQuestions:    'Questions',
  pvpWordsKanji:   'words and kanji',
  pvpWordsKana:    'words and kana',
  pvpWordsKanaKanji: 'words, kana and kanji',
  pvpEloOf:        n => `Elo ${n}`,
  pvpEloRange:     (a, b) => `Elo ${a} – ${b}`,
  pvpChoicesN:     n => `${n} choices`,
  pvpLength:       'Length',
  pvpMinutes:      n => `${n} min`,
  pvpStake:        'At stake',
  pvpStakeElo:     n => `± ${n} Elo`,
  pvpNovice:       'Beginner',
  pvpPrice:        'Price',
  pvpFreeFriends:  'free between friends',
  pvpGo:           'Depart',
  pvpRankedFoot:   'If nobody near your Elo is free, you race a real player’s recorded run, their username shown.',
  pvpGoPaid:       n => `Depart · ${n} credits`,
  pvpYou:          'You',
  pvpKind:         { word: 'Word', reading: 'Reading', writing: 'Writing', kana: 'Kana' },
  pvpQuit:         'Leave the sprint',
  pvpReady:        'Ready?',
  pvpOver:         'Over',
  // The race as a game (plan 285, the owner's C1) and its result (E4).
  pvpGoBand:       'Go!',
  pvpArrival:      'Finish!',
  pvpRush:         'Rush',
  pvpCombo:        'Combo',
  pvpComboLost:    n => `${n} lost`,
  pvpPassMe:       'Ahead!',
  pvpPassThem:     who => `${who} ahead`,
  pvpNote:         { flash: 'Flash', quick: 'Quick' },
  pvpLines:        { speed: 'Speed', combo: 'Combo', rush: 'Rush', accuracy: 'Accuracy', flashes: 'Flashes' },
  pvpInARow:       (a, b) => `${a} / ${b} in a row`,
  pvpVerdict:      { win: 'Victory!', loss: 'Defeat', draw: 'Draw' },
  pvpAhead:        n => `ahead by ${n.toLocaleString('en')} point${n === 1 ? '' : 's'}`,
  pvpBehind:       n => `${n.toLocaleString('en')} point${n === 1 ? '' : 's'} behind`,
  pvpGrade:        g => `Grade ${g}`,
  pvpBy:           n => `by ${n} point${n === 1 ? '' : 's'}`,
  pvpWaitingFor:   who => `Waiting for ${who}`,
  pvpRightsOf:     (r, n) => `${r} right of ${n}`,
  pvpCorrections:  'Details and corrections',
  pvpNewSprint:    'New sprint',
  pvpRematch:      'Rematch',
  pvpXpLeft:       n => `${n} more today`,
  pvpEloBoard:     'Elo ranking',
  pvpAll:          n => `All · ${n}`,
  pvpFriendsOnly:  n => `Friends · ${n}`,
  pvpGapTo:        (n, r) => `${n} Elo points from #${r}`,
  pvpBilan:        'record',
  pvpOrdinal:      r => `#${r}`,
  pvpOutOf:        n => `of ${n}`,
  pvpDuelWith:     who => `Duel · ${who}`,
  pvpToBeat:       'To beat',
  pvpNoneToPlay:   'No challenge to play.',
  pvpNoneRunning:  'Nothing under way.',
  pvpNoneDone:     'No duel played yet.',
  pvpLiveWaits:    'Live · waiting for you',
  pvpLiveNow:      'Live',
  pvpRunning:      'Your sprint is still running',
  pvpResume:       'Resume',
  pvpNobodyYet:    'waiting for an opponent',
  pvpWaitingCap:   'Ranked sprint · waiting for an opponent',
  pvpNowFriends:   'You are friends now.',
  pvpClosedRow:    'closed',
  pvpEnter:        'Walk in',
  pvpOpen:         'Open',
  pvpEloFrom:      level => `It starts from your ${level} level, then moves with every ranked sprint.`,
  pvpNotRanked:    'not ranked yet',
  pvpProvisional:  'Provisional: fewer than 15 ranked duels',
  pvpCurveLabel:   n => `Your Elo over the last ${n} ranked duels`,
  pvpStartAt:      n => `start ${n}`,
  pvpPeak:         n => `peak ${n}`,
  pvpRacedLater:   who => `${who} will race your recording.`,
  pvpVerdictLater: who => `The verdict comes once ${who} has run.`,
  pvpShut:         { expired: 'Expired', declined: 'Declined', cancelled: 'Cancelled' },
  pvpRefunded:     'Nobody came: your credits are back.',
  pvpNoVerdict:    'No verdict for this duel.',
  pvpNoVerdictRefunded: 'No verdict for this duel: your credits are back.',
  pvpDecline:      'Decline the challenge',
  pvpCancel:       'Cancel the challenge',
  pvpNotMet:       'not reached',
  pvpRightShort:   'right',
  pvpWrongShort:   'wrong',
  pvpBetweenYou:   'between you',
  pvpCardStranger: 'Before you are friends, only the username shows.',
  pvpReport:       'Report',
  pvpReasons:      { name: 'Inappropriate username', cheat: 'Cheating', spam: 'Repeated requests or challenges', other: 'Something else' },
  pvpReportSend:   'Send the report',
  pvpReported:     'Report sent. A person will read it.',
  pvpRemoved:      'You are no longer friends.',
  pvpBlocked:      'Blocked: you will no longer find each other.',
  pvpRemoveFriend: 'Remove from friends',
  pvpBlock:        'Block',
  pvpFind:         'Search',
  pvpRelation:     { me: 'That’s you', friend: 'Friend', sent: 'Requested', received: 'Asked you', none: '' },
  pvpChallengeShort: 'Challenge',
  pvpSentN:        n => (n === 1 ? '1 request sent' : `${n} requests sent`),
  pvpWithdraw:     'Withdraw',
  pvpBlockedN:     n => (n === 1 ? '1 blocked' : `${n} blocked`),
  pvpUnblock:      'Unblock',
  pvpNoFriends:    'No friend yet: search an exact username.',
  // The server's refusals, by their code (domain/duel.js, errorKey).
  pvpErrNotFound:     'Nobody has that username.',
  pvpErrSelf:         'That is your own username.',
  pvpErrNotFriends:   'You are not friends.',
  pvpErrCooldown:     'You can ask again later.',
  pvpErrFriendLimit:  'The book is full: 200 friends at most.',
  pvpErrPendingLimit: 'Too many requests are already waiting for an answer.',
  pvpErrRequestLimit: 'Enough requests for today.',
  pvpErrSearchLimit:  'Too many searches in a row. Try again in a few minutes.',
  pvpErrNoRequest:    'That request is no longer waiting.',
  pvpErrNotBlocked:   'That username is not blocked.',
  pvpErrTooMany:      'Too many duels under way. Finish one first.',
  pvpErrClosed:       'This duel is closed.',
  pvpErrDuelGone:     'This duel is no longer there.',
  pvpErrRunGone:      'Someone took this run first.',
  pvpErrRunning:      'Your friend is running this duel right now: you can decline once their sprint is over.',
  pvpErrPlayed:       'You have already run this duel.',
  pvpErrWaiting:      'Your friend has not walked in yet.',
  pvpErrNotStarted:   'The sprint has not started.',
  pvpErrTooEarly:     'One moment: the question is coming.',
  pvpErrNotSettled:   'The corrections open once the duel is settled.',
  pvpErrUnpaid:       'The corrections cost 1 credit.',
  pvpErrCredits:      'Not enough credits left.',
  pvpErrFailed:       'That did not work. Try again.',
}

const missions = {
  // 任務 (plan 331): the day's missions, the week's, the discoveries and the
  // plates. A mission's goal and reward come from the server; its words are here.
  msnTitle:       'Missions',
  msnPillLabel:   done => `Daily missions, ${done} of 3 done`,
  msnSubDay:      done => `${done} of 3 today`,
  msnWeek:        'This week',
  msnCollectAll:  'Collect all',
  msnCollect:     'Collect',
  msnCollected:   'Collected',
  msnFirsts:      'Discoveries',
  msnPlates:      'Plates',
  msnFound:       (a, b) => `${a}/${b}`,
  msnTapCollect:  'Tap to collect',
  msnLabel: {
    due:          () => 'Finish your reviews',
    new:          m => `Learn ${m.of} new cards`,
    practice:     m => ({
      reading: 'A reading exercise', comprehension: 'A comprehension exercise',
      translation: 'A translation exercise', conversation: 'A conversation exercise',
    })[m.platform] ?? 'A practice exercise',
    // The pool of plan 336, in the pool's own order.
    duel:          () => 'Play a duel',
    explain:       () => 'Have a sentence explained',
    analyze:       () => 'Break a sentence down in the analyzer',
    comprehension: () => 'Do a comprehension exercise',
    dictation:     m => `Write ${m.of} dictation lines`,
    read:          m => `Read ${m.of} sentences`,
    conversation:  m => `Answer ${m.of} lines of a conversation`,
    message:       () => 'Write to us: a problem or an idea',
    translation:   m => `Translate ${m.of} sentences`,
    composition:   m => `Write ${m.of} sentences in composition`,
    exam:          () => 'Finish a section of a mock exam',
    in_out:        () => 'One exercise to understand, one to express yourself',
    ask:           () => 'Ask a question about a sentence',
    accuracy:     m => `Reach ${m.goal}% over ${m.of} answers`,
    write:        () => 'A dictation or a sentence in composition',
    days5:        () => 'Study 5 days out of 7',
    volume:       m => `Review ${m.of} cards`,
    new_mode:     () => 'Try a mode, or the next level in one you know',
    exam_section: () => 'Finish a section of a mock exam',
    duels5:       () => 'Play 5 duels',
    all3:         () => 'All three done',
    write10:      () => 'Write 10 sentences in composition',
  },
  msnMark: {
    first_dictation: 'First dictation', first_photo: 'First photo', first_conversation: 'First conversation',
    first_exam: 'First mock exam', first_deck: 'First published deck', first_friend: 'First friend',
    first_duel: 'First duel', arrival_date: 'Arrival date', first_import: 'An import', first_video: 'Video or song',
    kana_done: 'All the kana', words_100: '100 words', words_500: '500 words', words_1000: '1,000 words',
    grammar_n5: 'N5 grammar', days_7: '7 days', days_30: '30 days', days_100: '100 days',
    exam_passed: 'Exam passed', ranked_win: 'Ranked win',
  },
  msnNewsTitle:   'Missions are on Today',
  msnNewsLead:    'Three small goals a day, each paying a few credits, and the exercise a mission asks costs nothing. The pill under the legend opens them.',
  msnNewsGo:      'See the missions',
  msnNewsLater:   'Later',
  msnClaimError:  'The reward could not be collected. Try again.',
}

const referral = {
  // 縁 (plan 332): the referral. Never a username the server did not send.
  refTitle:          'Referral',
  refNoticeChoose:   'Choose your sponsor',
  refNoticeWelcome:  'Welcome aboard',
  refNoticeRequests: n => (n === 1 ? '1 request' : `${n} requests`),
  refNoticeAsked:    'waiting for their answer',
  refDaysShort:      n => `${n} d`,
  refDoorOwed:       reward => `${reward} to collect`,
  refYourSponsor:    'Your sponsor',
  refChooseRow:      'Got a link? Choose your sponsor',
  refDaysLeft:       n => (n === 1 ? '1 day left' : `${n} days left`),
  refAsked:          'Waiting for their answer',
  refRefused:        'Said no: you can choose someone else',
  refAboard:         'You are aboard',
  refStudyDays:      (n, of) => `${n}/${of} days of study`,
  refWindowDay:      (d, of) => `day ${d} of ${of}`,
  refWeek:           (n, of) => `week ${n} of ${of}`,
  refWeeksDone:      n => `${n} weeks done`,
  refRequests:       'Requests',
  refRequest:        'wants you as their sponsor',
  refAccept:         'Accept',
  refRefuse:         'Refuse',
  refRelease:        'Free the place',
  refReleaseSure:    'Free it for good?',
  refFilleuls:       (n, of) => `Your people · ${n}/${of}`,
  refFree:           n => (n === 1 ? '1 free place' : `${n} free places`),
  refFreeSub:        'Invite someone with your link',
  refInviteTitle:    'Invite a friend',
  refFareThem:       'for them, after 3 days of study',
  refFareMe:         'for you, when they arrive',
  refFareWeek:       n => `each active week, ${n} weeks`,
  refShare:          'Share my link',
  refCopy:           'Copy',
  refCopied:         'Link copied',
  refShareText:      'Learn Japanese with me on Tsuji:',
  refChooseTitle:    'Choose your sponsor',
  refChooseSub:      'Did someone send you a link?',
  refFindCap:        "Your sponsor's username",
  refFind:           'Search',
  refSuggested:      'From the link you followed',
  refGift:           xp => `${xp ? 'XP' : 'credits'} for you after 3 days of study`,
  refChoose:         name => `Choose ${name}`,
  refChooseEmpty:    'Choose my sponsor',
  refSure:           name => `${name} will be your sponsor for good. You cannot choose another.`,
  refConfirm:        'Confirm',
  refBack:           'Back',
  refLater:          'Later',
  refWelcomeLead:    (n, xp, name) => `Three days of study: your ${n} ${xp ? 'XP are' : 'credits are'} yours. ${name} has been told.`,
  refThanks:         'Thank you',
  refErrors: {
    referral_not_found: 'Nobody has this username.',
    referral_full: 'This sponsor already has three people.',
    referral_self: 'You cannot sponsor yourself.',
    referral_closed: 'The time to choose a sponsor has passed.',
    referral_active: 'This person is still studying.',
    other: 'That did not work. Try again.',
  },
}

const soloGames = {
  // 遊び (plan 359): the solo games, on Practice's other side.
  games: {
    title: 'Games',
    practise: 'Practise',
    play: 'Play',
    solo: 'On your own',
    all: 'All games',
    names: { crossword: 'Crossword', mystery: 'Mystery word', karuta: 'Karuta', shiritori: 'Shiritori', pieces: 'Kanji pieces', cross: 'Kanji cross' },
    lines: {
      crossword: 'Clues to answer in kana',
      mystery: 'Four kana, six tries',
      karuta: 'Listen, take the right card',
      shiritori: 'A word’s end starts the next',
      pieces: 'Put the parts together',
      cross: 'One kanji, four words',
    },
    rules: {
      crossword: 'Tap a square, read its clue and write the word in kana. A right word locks.',
      mystery: 'Find the hidden word. After each try, the marks guide you. One word a day is the same for everyone, then play as many as you like.',
      karuta: 'A voice says a word. Take its card before the time runs out: the faster, the more points. Ten words.',
      shiritori: 'Answer with a word that starts with the last kana of the one before. Eight words take you to the terminus, and a word ending in ん loses.',
      pieces: 'From its meaning and its readings, tap the parts that make the kanji. Eight kanji, three mistakes allowed.',
      cross: 'Find the kanji in the middle: following the arrows, it makes a word with each of the four others. Eight crosses, three mistakes allowed.',
    },
    fullSize: 'Small kana are written full size: しゃしん becomes しやしん.',
    best: fig => `Best: ${fig}`,
    dayPlayed: tries => (tries ? `Today’s word: ${tries}/6` : 'Today’s word: not found'),
    dayWord: 'Word of the day',
    freeWord: 'Another word',
    again: { any: 'Play again', crossword: 'Another grid', mystery: 'Another word' },
    newBest: 'New best',
    over: 'Game over',
    copy: 'Copy my result',
    copied: 'Copied',
    copyFailed: 'Couldn’t copy',
    // The kana keyboard.
    keys: 'Kana keyboard',
    erase: 'Erase',
    dakuten: 'Add or remove ゛',
    handakuten: 'Add or remove ゜',
    plainFirst: (plain, worn) => `Type the plain kana first: ${plain}, then ${worn}`,
    notAWord: 'That word isn’t in the dictionary',
    noDictionary: 'The dictionary isn’t answering. Try again.',
    // The crossword.
    across: 'Across',
    down: 'Down',
    clueAt: (n, across, size) => `${n} ${across ? 'across' : 'down'} · ${size} squares`,
    clueBefore: 'Previous clue',
    clueNext: 'Next clue',
    allClues: 'All clues',
    giveCell: 'Fill this square',
    cellAt: (row, col, kana) => `Row ${row}, column ${col}${kana ? `: ${kana}` : ', empty'}`,
    gridDone: 'Grid complete',
    noHelp: 'With no help',
    helped: n => (n === 1 ? '1 square filled for you' : `${n} squares filled for you`),
    // The mystery word.
    marks: { right: 'Right kana, right place', near: 'Elsewhere in the word', accent: 'Right place, wrong mark: は, ば or ぱ', none: 'Not in the word' },
    tryIt: 'Submit',
    showSense: 'Show the meaning',
    found: 'Found it',
    missed: 'So close',
    wordWas: 'The word was:',
    // Karuta.
    wordIs: 'The word is',
    aloud: 'Said aloud',
    written: 'Written in kana',
    cardsIn: 'The cards show',
    japanese: 'Japanese',
    meaning: 'The meaning',
    look: 'Look at the cards',
    startsSoon: 'It starts in 4 seconds',
    listen: 'Listen…',
    hearAgain: 'Listen again',
    of: (n, all) => `${n} of ${all}`,
    points: n => `${n} pts`,
    wrongCard: 'Wrong card',
    tooLate: 'Too late',
    fineHand: 'A fine hand',
    took: (n, all) => `${n} cards of ${all}`,
    hearBack: 'To hear again',
    // Shiritori.
    lay: 'Play it',
    toStart: 'to start with',
    appThinks: 'The app is thinking…',
    helpLeft: n => `Help ×${n}`,
    noIdea: 'I can’t find one either',
    startOn: kana => `Write a word starting with ${kana}`,
    mustStart: kana => `It has to start with ${kana}`,
    already: 'That word has been played',
    words: n => (n === 1 ? '1 word' : `${n} words`),
    lostOnN: 'Lost on a ん',
    endsInN: word => `${word} ends in ん: the line stops there.`,
    terminus: 'Terminus',
    wholeLine: 'You rode the whole line.',
    appStuck: 'The app is stuck',
    noWordOn: kana => `It has no word left in ${kana}: you win.`,
    // The two kanji games.
    lives: n => (n === 1 ? '1 mistake allowed' : `${n} mistakes allowed`),
    kanji: n => `${n} kanji`,
    piece: name => `Part ${name}`,
    kanjiToMake: 'The kanji to make',
    noMistake: 'Not one mistake',
    mistakes: n => (n === 1 ? '1 mistake' : `${n} mistakes`),
    threeMistakes: 'Three mistakes',
    crossLabel: (top, left, right, foot) => `${top} and ${left} before the middle, ${right} and ${foot} after it`,
    goOn: 'Continue',
    seeResult: 'See the result',
  },
}

const speaking = {
  // 発話 (plan 371): Speaking, and its first exercise, 即答.
  speakingTitle: 'Speaking',
  speakingDesc: 'Say it in Japanese before the ring empties\nSay it back the way Tsuji says it\nListen to yourself beside Tsuji',
  speakingQuick: 'Quick answer',
  speakingShadow: 'Shadowing',
  speakingExercise: 'Exercise',
  speakingMicTitle: 'Tsuji records you so you can hear yourself',
  speakingMicNote: 'Your recordings stay on this device and are erased when you leave the run.',
  speakingMicUse: 'Use the microphone',
  speakingMicSkip: 'Go on without recording',
  speakingMicRefused: 'The microphone is blocked. Allow it for Tsuji in your browser’s or your phone’s settings. You can go on without it.',
  speakingMicMissing: 'No microphone answered. You can go on without it.',
  speakingRounds: 'The three rounds',
  speakingStart: 'Start',
  speakingDone: 'Done',
  speakingGoOn: 'Next sentence',
  speakingFirst: s => `Say each sentence in Japanese before the ring empties. You have ${s} seconds.`,
  speakingAgain: s => `The same five, in ${s} seconds each.`,
  speakingResume: 'Ready when you are.',
  speakingWait: 'before you speak',
  speakingWaitFrom: s => `before you speak, from ${s}`,
  speakingListen: 'Listen back',
  speakingTimes: 'Your times',
  speakingNext: 'Next five',
  speakingYou: 'You',
  speakingCompare: 'Listen to both, and mark the ones you missed: they come back in a later five.',
  speakingMark: 'Did you have it?',
  speakingGot: 'I had it',
  speakingMissed: 'I missed it',
  speakingSilent: 'Nothing was heard this time. Speak closer to the microphone, or go on without recording.',
  speakingNotSaved: 'This set was not saved.',
  // 復唱 — shadowing (plan 372)
  shadowReady: 'Tsuji says a line. Say it back the same way: your melody is drawn over Tsuji’s.',
  shadowUnmute: 'Turn the sound on',
  shadowListen: 'Listen',
  shadowTurn: 'Your turn',
  shadowSkip: 'Go to my turn',
  shadowFirst: '1st try',
  shadowMatch: 'of Tsuji’s melody',
  shadowMatchFrom: pct => `of Tsuji’s melody, from ${pct}%`,
  shadowAgain: 'Again',
  shadowNext: 'Next',
  shadowSaid: n => `${n} lines said.`,
  shadowUnread: 'Your melody could not be read this time. Try again a little louder.',
  shadowUnplayable: 'This device could not play the recording back.',
  shadowFaint: 'Part of your voice was not heard. Come closer to the microphone for a truer figure.',
  shadowFollowed: pct => `${pct}% of the melody`,
  shadowFar: 'Furthest from Tsuji',
  shadowNoFar: 'The lines furthest from Tsuji’s melody will be listed here.',
}

const drill = {
  // 練習帳 (plan 353): the kanji drill sheet.
  drillTitle:        'Kanji drill',
  drillDesc:         'One to five kanji, sixteen times each\nTraced twice, then from memory\nA sheet to keep and share',
  drillWatch:        'Watch',
  drillTrace:        'Trace',
  drillMemory:       'From memory',
  drillStart:        'Trace it',
  drillReplay:       'Watch again',
  drillRedo:         'Start the cell again',
  drillCell:         (n, total) => `Cell ${n} of ${total}`,
  drillKanjiOf:      (n, total) => `Kanji ${n} of ${total}`,
  drillMemoryAria:   (g, n, total) => `Write ${g} from memory, stroke ${n} of ${total}`,
  drillWatchAria:    g => `The strokes of ${g}, in order`,
  drillTraceHint:    'Start at the dot and follow the arrows',
  drillMemoryHint:   'Nothing to follow: write it as you remember it',
  drillTime:         'Time written',
  drillNone:         'No kanji to write here yet. Meet a few on the kanji line first.',
  drillLeave:        'Leave the sheet',
  drillDoneTitle:    'Sheet complete',
  drillFigTime:      'Time',
  drillFigCells:     'Cells',
  drillFigStrokes:   'Strokes',
  drillFigStreak:    'Day of streak',
  drillMin:          'min',
  drillRowStrokes:   n => `${n} strokes`,
  drillRowRedone:    n => `${n} redone`,
  drillSheetImage:   'The drill sheet, written',
  drillMarks:        "Teacher's marks",
  drillWhitePaper:   'White paper, for printing',
  drillShare:        'Share',
  drillSave:         'Save image',
  drillPrint:        'Print',
  drillAgain:        'Another sheet',
  drillShareText:    'My kanji drill sheet on Tsuji',
  drillSheetName:    'Kanji drill',
  drillSheetNo:      n => `sheet ${n}`,
  drillPaidFailed:   'Your sheet is here, but its XP could not be counted.',
  drillThese:        'Drill these kanji',
  drillThis:         'Drill this kanji',
  drillRecent:       'Your latest kanji',
  drillRecentSub:    'The ones you answered last',
  drillLevelSub:     'Of the level, the ones you met first',
  drillCountLabel:  'Kanji on the sheet',
  drillKanjiCount:  n => `${n} kanji`,
  drillSourceLabel: 'Where the kanji come from',
  drillPickHint:    'Tap kanji to choose up to five, or let Tsuji deal them.',
  drillPicked:      (n, most) => `${n} of ${most} chosen`,
  drillFull:        'Five chosen: a sheet holds no more.',
  drillWriteChosen: n => (n === 1 ? 'Write this kanji' : `Write these ${n} kanji`),
  drillDeal:        n => (n === 1 ? 'Deal me one kanji' : `Deal me ${n} kanji`),
  drillClear:       'Clear',
  drillBlankPrint:  'Print a blank sheet',
  drillBlankSave:   'Save a blank sheet',
  drillBlankFailed: 'The blank sheet could not be made. Try again.',
  drillChoose:      'Choose the kanji',
  drillMetMark:     'met',
}

export default {
  ...auth,
  ...landing,
  ...nav,
  ...home,
  ...quiz,
  ...stats,
  ...phraseAnalyzer,
  ...video,
  ...reading,
  ...readingComprehension,
  ...translationMode,
  ...dictationMode,
  ...compositionMode,
  ...conversationMode,
  ...dictionary,
  ...comprehension,
  ...progress,
  ...misc,
  ...profile,
  ...settings,
  ...decks,
  ...exam,
  ...onboarding,
  ...boarding,
  ...ride,
  ...nyumon,
  ...guide,
  ...clrPrimitives,
  ...clrDay,
  ...clrFinish,
  ...clrRestday,
  ...clrTickets,
  ...recap,
  ...mailbox,
  ...reviewPlan,
  ...rush,
  ...transfer,
  ...pvp,
  ...missions,
  ...referral,
  ...drill,
  ...speaking,
  ...soloGames,
}
