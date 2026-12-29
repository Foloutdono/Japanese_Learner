# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

**Tsuji** (辻) — a Japanese-learning web app (kana, vocab, kanji, grammar, reading, listening, SRS review, mock exams, and a library of decks learners publish to each other). FastAPI backend + React/Vite frontend, Postgres storage, Supabase for auth.

The name is the glyph: 辻 is the masthead, the icon and the plate at the origin station (辻駅). `Tsuji` is its name in Latin letters — the store name, the PWA `short_name` and the bundle id `app.tsuji`. See `DESIGN.md`, "The idea".

## Visual design

**Before touching any CSS or building any screen, read `DESIGN.md`.** It is the
single source of truth for the app's visual language: the station metaphor, the
pigment rules, "say less", and the size/space/radius/tracking scales.

Two rules that cause the most damage when missed:

- **All CSS lives in `frontend/src/index.css`.** One file, on purpose. Do not
  create a per-feature stylesheet — that is how two features ended up inventing
  private spacing token families. Namespace your selectors instead
  (`.exam-*`, `.anl-*`, `.onb-*`).
- **Never invent a size, space, radius or tracking value.** Use the tokens in
  `:root`. If none fits, that is a design decision — raise it rather than
  adding a 95th font size.

See `DESIGN.md` for the full specification: colour families, type, surfaces,
space, motion, structure and the density contract.

**The app has two styles (plan 360):** the station, which is what a rule
writes when nothing is said, and Dream lake, one section of `index.css`
under `:root[data-skin="dream"]` (and its share of the desk's). Write a new
screen on the tokens, with no `data-skin` outside those two stretches
(`src/skin/skin.css.test.js`), then **look at it in both styles, by night and
by day**, on a phone and at the desk: a colour written by hand is right in
one of the four. `DESIGN.md`, "Dream lake", has the rest.

## Plans

`plans/` is intentionally untracked — the plan documents are large and have no
runtime purpose.

- **Plan numbers are cited in source comments**, so a number is never reused.
  The next free number is **378** (331 is the missions', 332 the referral's, 333 the readings', 334 the Indonesian branch's source fixes, 335 the lyric breakdown's gaps, 336 the missions' second pool, 337 the import's match to the app's cards, 338 the lookalike reading's romaji: 二's ニ, 339 the missions' pill, 340 the grammar cards' breakdown and asking, 341 the widget's main cards, 342 the credits' economy by plan, 343 the rush of new cards after a catch-up, 344 the duels' answer: its speed curve and its timing, 345 the recap, 346 the content audit's six issues: respelled cards, 箸 at N5, six new cards, 347 the mailbox, 348 the subtitles' tidy, 349 the personalize switches, 350 the grammar points said short: わけない and 〜というと／〜といえば, 351 the content audit's claimed deals, 352 the content audit's #661 #669 #670 #672: the seeds' levels, お邪魔します, ください, 353 the kanji drill sheet, 354 the review log kept whole and the recap's levels, 355 the content audit's #674 #676 #678 #679 #684, 356 the exam study's allowance, 357 the day past the level: the ration to the goal, a day done on its main cards, 358 the server's voice first and the accent of a word's kanji, 359 the solo games: Practice's Play side, 360 the second style: Dream lake, 361 the phone's two bars: the HUD's two doors, the run's hints under the thumb, 362 the day's new cards, a choice: in it or left out, 363 every part of a line lights and opens its card, 364 the points that group others, and the catalogue's holes, 365 the search plan and the public reference, 366 the guest asked to keep the card, 367 the stuck cards, 368 the answers that land: the device's outbox and the server's key, 369 the first style's remaster and what it mends in Dream lake (its commits say 368), 370 the desk redrawn: the folding screen, the spread and the slim rail, 371 Speaking, and its first exercise, the quick answer, 372 Speaking's shadowing: one line until it matches, 373 the page's readings by their sentence, and the voice held to them, 374 the offline days: the pack, the device's own schedule and the days brought back, 375 the quiz's reasons, one under each answer, 376 the words the voice says alone: さつ, キョウ, 使う, 377 the register a card names where two share its face, its first commits saying 376). `git ls-tree HEAD plans/` under-reports
  what is taken (earlier plan files were lost to a working-tree cleanup), and
  `plans/README.md` has fallen behind before: grep the source for `plan NNN`
  before claiming a number, and claim it before the first commit, so the
  commit messages and the code carry the same one.
- **No summary per plan here.** A finished plan is recorded by its commits,
  its PR and the comments that cite it, not by an entry in this file. When a
  plan teaches something every later change must respect, write it as a rule
  in the section it belongs to (below, or in `DESIGN.md`), not as history.

### Rules learned from past plans

- **A redesign is drawn before it is built.** Draw the options on a canvas,
  let the owner pick, then build the pick as drawn. Do not build a direction
  the owner has not chosen.
- **A change to an id is a migration.** A card id (vocab, kanji, grammar
  pattern, pool card) is the key of every learner's SRS rows: a rename goes
  through the renames module and its `migrate_*` script, never an edit in
  place. A card whose reading was wrong is retired (`RETIRED`) rather than
  moved, so its learners start the corrected card fresh.
- **A card's level moves on two signals, and only down (plan 260).** The
  community lists (`datas/vocab/sources/jlpt_tanos.json`, the deck's own
  ancestor) must put the word lower, and the app must too: a lesson of
  that level teaches it, or a sentence of that level has it, read by hand
  (a breakdown's badge of a kana word as some kanji card is no evidence),
  in any text the app shows: the comprehension and exam seeds count too
  (plan 352: plan 260 left those two out, and 21 cards waited on them).
  It goes to the level both support; a word the lists lack, to the lowest
  level whose sentences use it, when its subtitle rank sits in that
  level's range. One signal is the content audit's, not a move.
  `docs/vocab-deck-review.md`, "260", has the rule and what it left.
- **Bump the revision when the output changes.** Anything cached or stored
  per output carries a revision: `LOCAL_REV` in `study/analysis.py` (the
  breakdown), the `phrase_analysis_cache` version (the deep tier),
  `TOUR_REV` in `study/grammar_tour.py`, `VOICE_REV` and `KANA_REV` (audio),
  `READING_REV` in `study/spoken.py` (what the voice makes of a line, plan
  373; `SAID_REV` in `lib/audio/speech.js` is held equal),
  `REV` in `frontend/scripts/today-print/build.py` (Today's print, plan 205),
  `REV` in `frontend/scripts/ambiance/build.py` (the ambiance, plan 219),
  `REV` in `frontend/scripts/sceneries/build.py` (the reading challenge's
  sceneries, plan 309; `PRINTS_REV` in `carousel/sceneries.js` is held equal),
  `SORT_REV` in `study/lyrics_sort.py` (which lines of a song are sung,
  plan 264), `CUT_REV` in `study/line_cut.py` (what a stored video
  session's lines are, tidied and cut, plan 348), `PAPER_REV` in `study/duel_paper.py`
  (a duel's sprint, plan 279: a duel keeps the paper it was dealt),
  `REV` in `frontend/scripts/duel-music/build.mjs` (a duel's music and
  sounds, plan 285),
  `REV` in `frontend/scripts/dream-lake/build.mjs` (Dream lake's pictures,
  plan 360; `DREAM_REV` in `src/skin/art.js` and the paths in `index.css`
  are held equal),
  `REV` in `frontend/scripts/station-art/build.mjs` (the station's views,
  papers and patterns, plan 369; `STATION_REV` in `src/skin/art.js`, the
  paths in `index.css` and `components/chrome/views.json` are held equal by
  `src/skin/station.test.js`).
  An exam id's `generator_version` (`study/exam_catalogue.py`) is one too: a bump
  retires the papers it made without deleting them (plan 257 bumped `vocab-gen`).
  A change to what any of them produces bumps it, or learners keep the old.
- **The grammar detector and the lookups change by counter-case.** Every new
  rule or refusal is pinned in `tests/test_grammar_precision.py` /
  `tests/test_lookup_precision.py` with the sentence it must find and the one
  it must not, and the change is diffed over every sentence the app teaches
  before it ships.
- **A quiz question is one only understanding answers.** The tour's quiz
  (plan 196) is written per point (`tour.quiz`: read a sentence, build a
  form, say the right thing in a situation) and is never "which of these
  uses it?" (the eye answers that), never a translation printed over the
  question it answers (a twist's and a meaning's `tr` is held back until it
  is answered), and never a sentence or a question twice in a tutorial.
  Nor may a bank's choices let length answer: written with care, the
  right reply drifts to the longest (the conversation bank's first draft
  won 42-75% on "pick the longest"), so across a bank the right one is
  the longest about as often as a blind pick (plan 217, `LENGTH_TELL`).
  The tours are held to it too (plan 319: a twist's right reading was the
  longer of the two 64-73% of the time): no right answer stands out by
  its size (`STANDS_OUT`, half again as long as the longest wrong one
  shown and ten characters longer), and across a level, per kind of
  question and per language, the longest (of three, the shortest too)
  wins as a blind pick does (`TOUR_LENGTH_TELL`): a wrong reading says its
  belief as fully as the right one says its own, and the right one says
  what the `why` does not.
  Checked, a quiz question says one reason per answer (plan 375, the
  owner's pick A): `reasons`, in the choices' order, the right one's and
  the one taken's shown under them, any other on a press. A reason is
  about its own answer alone, in a line (`MAX_REASON_CHARS`), true of the
  sentence asked, and never names an answer by its place. Every
  level is in `REASONED`, so a new question is written with its reasons,
  in every spoken language, in the same change; it keeps its one `why`
  too, which the carousels read.
  `study/grammar_check.py` holds it; `content/grammar/README.md`, "The
  quiz", is the style guide. Draft with `python -m scripts.check_tour_quiz`.
- **A mock-exam choice is told apart by understanding, never by its look
  (plan 257).** `study/exam_tells.py` is what four choices give away: a
  minimal pair among unlike choices (たいです / たくです, 午前 / 午後), or a
  star -- every wrong choice one edit from the right one, which is then the
  choice nearest to the rest (picked blind it won 96% of the old 漢字読み
  and 60% of the 表記 items). `study/exam_seed.problems` refuses both on
  every seed paper but listening's, whose choices are the figures the
  recording gives; symmetry is not a tell (a shared frame, a 2×2 grid).
  Across an exam id's ten papers the choice nearest to the others may win
  no more than 36% (`likeness_tells`; a blind pick of four wins 25%, and the
  N4 and N3 grammar seeds' answers were that choice 45% and 43% of the
  time), as the longest and the shortest may not either (`length_tells`).
  Nor may the keys step through the slots, 1 2 3 4 1 2 (`rotation_tells`: the
  balance check passes it and the next answer is known from the last; seed
  mondai had it 98% of the time): `python -m scripts.exam_seed reslot EXAM_ID`
  re-places them, position only.
  A wrong choice is a real form or expression the learner could choose,
  never a corruption of the right one (ないければなりません). The
  漢字読み / 表記 choices are made by `study/exam_kanji_choices.py`: the
  readings the course's own words give a kanji, in the word's own okurigana
  (しめる offered for a printed 閉じる is wrong at a glance: `fits_prompt`),
  and the sound changes of a compound, set as a grid; wrong spellings from
  lookalike kanji of the paper's own level. `exam_kanji_gen` still builds the placement test's
  items, replayed from a seed (`study/placement.py`): leave it.
- **A paper shows only its level's kanji and grammar (plan 257).**
  `study/exam_levels.py` holds every text a paper prints to
  `kanji_set_for_level` (a grammar paper may spell its own patterns, に伴って),
  so 漢字読み and 表記 ask only the words the level has taught in the kanji it
  has taught, and a word above it is printed in kana
  (`exam_vocab_gen._display(word, level)`). A word the course reads two ways
  (一月 ひとつき / いちがつ) is not asked alone. What a paper says is held to
  the catalogue's levels too: a stem with its blank filled by the key, a
  passage, a script, read without the spaces that mark phrases, uses no point
  the catalogue files above the paper (`paper_grammar_above`; the choices of
  a blank are pieces of its stem, not read alone). The detector's misreadings
  of ordinary text (noun と, 持って来る, ならんで) are named in
  `_NOT_THE_POINT` and pinned in `tests/test_exam_levels.py` with the
  sentence that must still be found; a new exemption brings its counter-case.
  Comprehension is held to the same gate since plan 261 (`level_mix`'s
  `grammar_over`, a hard rule for the seeds), so a misreading is named once
  for both, and no rule may hide its point's own lessons
  (`test_every_rule_leaves_its_points_lessons_found`).
  A fill-in stem keeps its one ＿＿＿＿ and a paraphrase its underlined word
  (`item_shape_problems`): a stem edited by hand can lose either, and no
  other check notices.
- **Every grammar point is asked in Choisir.** The contrast drill needs a
  sentence the matcher or the detector can blank and a rival that is
  certainly wrong in the gap; a point with neither (は, も, ない形, 〜て（理由）)
  carries `choose`, questions written by hand (`study/grammar_choose.py`,
  plan 201; `content/grammar/README.md`, "Choisir's own questions") and
  never falls back to the flashcard. `study/grammar_check.py` fails a point
  with neither. What the gate cannot see is a second right answer, the
  commonest defect there: write every wrong filling out in the sentence, let
  the translation printed under it carry what the grammar does not, keep the
  stem outside the hole (悲し＿＿＿ + み), and let an independent reviewer
  attack the batch before it ships. A rival the lesson calls the same in
  meaning (だろう beside でしょう, から beside ので) is marked `"same": true`
  in the compare entry and is never offered (plan 319); a point whose
  rivals take another stem (雨がふっ＿＿ offered ば), or are all the same
  in meaning (につれて, whose fillers the eye told apart), is asked from
  `choose`.
  Answered, the hole holds what the sentence has there (the payload's
  `fill`, `grammar_examples.span_parts`), never the pattern poured back
  in: a point is blanked on one piece of it (から of から〜まで, ます of
  〜ます／〜ません), so the pattern doubled the sentence (plan 245,
  `tests/test_contrast_fill.py`). Asked, each option prints the one
  form its rule would take in the hole (`study/grammar_forms.py`, plan
  254): あの beside あれ, never この／その／あの／どの against
  これ／それ／あれ／どれ, the payload's `rules` naming the rule behind each.
  A rule no lone piece can stand for (〜か〜か, whose か fits
  電話＿＿メール; お〜になる, whose になる is "become") stays whole, and
  no two options print alike (`tests/test_choice_forms.py`).
- **Construire takes what the translation cannot tell apart (plan 241).**
  A translation never says polite or plain, so where Construire's hole
  closes its sentence the ending in the other register is right too
  (`study/plain_polite.other_register`: です for だ, ている for ています,
  たい for たいです), and a kanji the keyboard put in is read before it is
  judged. Never inside the sentence (学生だと思います), never before か
  polite to plain, never where the point is the polite ending or a form.
  Nor does it say では or じゃ: before a negative each is right for the
  other (`plain_polite.contracted`, plan 295), and never the voiced ては.
  A new rule or refusal there is pinned in `tests/test_plain_polite.py`
  with the sentence it reads both ways and the one it must not, and
  diffed over every sentence Construire asks. A hole may stop where a
  word's ending begins (てしまい + ました), never inside the ending
  (せいで|す, が分かりま|せん) nor inside ありません, which is ない said
  politely (`grammar_ladder._word_kept`, plan 295): typed whole, the
  word was marked a kana off. A point's other spelling is right too
  (なきゃ for なくちゃ, によらず for にかかわらず, a う-verb's され for せられ:
  `grammar_ladder._variants`, plan 319), and a twist or a scene line is
  cut only where the detector reads the point: a tour sets the point
  against its rivals, and the stems' match cut the rival's sentence.
- **A line's register is read off how it ends (plan 329).** The analysis
  carries `register`, `plain`, `polite`, `keigo` or `None`
  (`plain_polite.register_of`), and the breakdown prints it once, as a
  pill under the translation. です／ます in the closing run of endings
  makes a sentence polite, a bare finite predicate plain; a noun, a
  greeting, a て-form or a line that says it two ways is `None`, never a
  guess. Keigo is not a second word list: it is a sentence whose closing
  predicate is written on one of the catalogue's keigo points
  (`KEIGO_POINTS`, held to the catalogue by `tests/test_plain_polite.py`,
  so a rename of one is made there too), and a plain ending counts only
  お〜になる, since the detector reads お祝いした as お〜する. A change to
  these rules bumps `LOCAL_REV` and is pinned with the sentence it reads
  and the one it must not.
- **A translation's review reads the answer as Japanese, and weighs what
  it flags (plan 330, the owner's pick C).** A romaji answer is the
  learner's to choose, so it is read as the kana it spells
  (`romaji.kana_of`, `translation.read_answer`) before the tutor sees it
  and the review never remarks on the script; the reply carries that
  `answer_kana`, the line the marks are drawn on, and the typed letters
  stay under it, quiet and unmarked. The reference is judged against
  nothing the answer did not say: a form only the reference has is never
  praised. Each fix names `given` (the learner's own text, copied exactly,
  dropped by `tutor_review.keep_given` where it is not in the answer),
  `fix`, `issue` and a `severity`, `error` (the Japanese is wrong) or
  `natural` (right, and a native would say it otherwise: an optional
  particle, a dropped topic marker), the errors first and numbered first.
  The screen marks them on the learner's line (`correctionFixes`: an error
  struck with the right word over it, a natural one in the near ink and
  never struck, a word left out at a caret), never on the reference, and
  leads with the errors as cards, the natural ones a line each
  (`TutorReview`). A final mark the learner did not write is not a word
  left out (`tutor_review.corrected`). A review whose fixes carry no
  severity (composition's) keeps its rows. Détail is one more question
  of the asking: `explain` on `/api/ask` answers it in parts
  (`explain_fix`, `AskDetail`: what happened, the forms, examples, a line
  to remember), counted, refunded and language-checked as any question is,
  on the desk in the asking's thread on the right page and on a phone in the asking's
  page, which the button raises (`AskEntry`'s `control`); the asking opens
  once the review is in, since the reference already stands on the card.
- **Every part of a breakdown says what it is (plan 266).** A word row
  carries its card's meaning, a particle or an ending the point written
  on it, a number its figure and a name the word "name" (the token's
  `gloss`, `{en, fr, es}`); a part with none of these is a gap, and
  `python -m scripts.breakdown_gaps` lists them over every sentence the
  app teaches. A function word reaches the deck's kana card through
  `card_lookup`'s breakdown-only resolvers ("the words that hold a
  sentence together"), never through `resolve_morpheme`, so no card a
  particle or a suffix gains grades a sentence's level; a set phrase is
  folded only where it is a whole utterance and a part of it said
  nothing, and a marker read inside a folded word is dropped. A missing
  meaning still beats a guessed one: the copula's に after a noun and
  〜らしい after one stay unlit (`test_grammar_precision.py` pins both).
- **No part of a line is dark, and none is guessed (plan 363).** What
  the cards, the points and `particle_glosses` leave without a word is
  read by `study/part_senses.py`, the last reader: a particle, an ending,
  an affix or a cry said in general, the token's `broad`, whose line names
  every use its letters have and never picks one; a verb in kana that may
  be several cards carries them (`maybe`), each a door. Broad is a floor,
  not an answer: `scripts/breakdown_gaps` lists each such part as
  `broad_<pos>`, and one met often is owed a rule of its own (a gloss in
  `particle_glosses`, a point in the catalogue). An expression whose words
  do not say it (きりがない, 何と言っても, もしかすると) is a line of
  `card_lookup._EXPRESSIONS`, a deck kana card or a JMdict entry with its
  French and its Spanish: it keeps its `parts` for the counts and drops
  the points written inside it. One that is a clause as often (何でもない,
  この前) stays in its words. Every lit part opens: a word its card, a
  point its lesson, anything else its own page (`PartFrame`).
  A point of speech (〜の（文末）, 〜って, 〜わ, 〜じゃ／〜のう（役割語）,
  〜や／〜へん／〜ねん（関西弁）: `grammar_detect.SPOKEN_POINTS`) is read
  off the use `particle_glosses.key_at` finds, never off its letters,
  which ordinary words hold everywhere; it is blind to the substring gate
  (`difficulty.GATE_BLIND`), does not stop a set phrase from folding
  (どうしたの), and carries the use it has on the line (`use`, printed for
  the lesson's own gloss by `grammarGloss`, on the line's cards and on the
  lesson a tap opens from it). A structure of two constructions
  ("A + X ／ B + Y") is a formula a line (`lessonText.formulaLines`).
- **Points that belong together have a point of their own (plan 364).**
  A chain a learner meets whole (んですけど, ていただけませんか, ばいいのに)
  is a catalogue point with `parts`, the exact patterns it is made of, and
  its `rule` says whether the meaning is the sum of them or changes once
  they are joined (てくれない？ asks a favor, it denies nothing). The single
  points stay, with their lessons and their cards. Grouping is a reading of
  what the detector found, never a detection: `study/grammar_groups.py`
  (`GROUPS`) reads the parts already on the line, so a group moves no
  level, folds no word and explains no part, and the analyser prints the
  whole with its parts under it, never both side by side. A chain is
  grouped because learners meet it (the tally over real subtitle lines),
  not because it can be written. A point that letters cannot find (a
  conjunction at a sentence's head, an adverb and the negative that closes
  it) has its rule in `study/grammar_rules.py`, `RULE_ONLY` where the
  letters mislead, pinned in `tests/test_grammar_rules.py` with its
  lookalike; one whose letters ordinary words hold is blind to the
  substring gate too (`difficulty.GATE_BLIND`). An adverb or a conjunction
  that gains a point is still one word with its card
  (`analysis._CONJUNCTION_POINTS`, `_ADVERB_POINTS`): a point written on
  its pieces stops the fold, and the word's card went dark. A word that
  links two sentences and is also an ordinary phrase (そこで, "so" or
  "there"; なのに at a sentence's head or after a noun) is read off what
  stands before it, and is refused where that names a place or ends no
  sentence. An adverb that asks for an ending (ほとんど〜ない, つい〜てしまう)
  is the point only where the ending closes its own clause. A `why` names a
  choice by what it says, since every choice is shuffled.
- **A breakdown rule is held to text it was not written for (plan
  272).** A rule found on one sentence is decided by what any sentence
  says (its clause, the verb that governs it, the word it modifies),
  never by one neighbour that happened to be there; it is pinned on
  sentences written for it, beside the lookalike it must leave alone, and
  never only on the line that showed the gap. A list of words is the
  last resort and is tried on its variants before it ships.
  `tests/test_breakdown_invariants.py` holds what no line may break, over
  outside lines (Tatoeba's) and odd input: the parts cover the text, a
  reading is kana, a final or half-width mark and a subtitle's spaces
  change no card, the same line reads the same twice, every gloss has its
  French and its Spanish. A rule the catalogue's own tour contradicts is
  wrong, however right it looks (〜のに's "for (doing)" is its second
  use). A word or a
  saying read whole takes the particles and the forms inside it, never a
  construction the catalogue teaches: 昼夜を問わず and 若気の至り are
  〜を問わず's and 〜の至り's own examples, and stay in their pieces.
- **A line of a song is a fragment, and a space is a stop (plan 335).**
  A lyric or a subtitle sets its phrases apart with a space (the tagger drops
  an ASCII one and leaves a gap in the offsets, and keeps a wide one as a
  symbol): a space closes the phrase before it, so a final の explains
  (`_explaining_no`, `particle_glosses.closes_sentence`) whichever phrase it
  ends, and a modifier may stop a line (わたしと同じ様な) for its noun on the
  next. よう is 様 on a page as often as it is kana: the likeness points
  (`_YOU_POINTS`) read the kanji only where the tokenizer reads it よう, and
  only on the pieces they are written on. A word every learner meets in a
  song and that no lesson taught (ほど, より, の for が) is a point of its own,
  not a gloss: its refusals are its counter-cases, pinned in
  `tests/test_grammar_precision.py`.
- **A subtitle is tidied before it is studied (plan 348).**
  `study/cue_tidy.py` reads a track as the lines it means to show, in
  `routes/video._materialize` and, once a `CUT_REV`, over a stored
  session in `_current`: a note in square brackets ([音楽], anywhere,
  inside a word too) or a sound in round ones (（笑）) is taken out, and a
  cue left with nothing is no line; a space is closed only where it cuts
  a word or a chain (郵便 局, 知って いる), never a phrase's breath (plan
  335); a romaji tail that spells its line out is dropped. Two cues are
  one line again where their boundary cuts a word: a STRONG cut (a form
  only an ending completes, an ending or a chain's verb opening the
  line, two nouns the dictionary writes as one, a figure and its
  counter, a mark) on any track, a WEAK one (a particle opening the line,
  a modifier closing one) only on a recogniser's track, which the link
  fetch marks (`recognised`) and a stored one shows by its strong cuts; a
  song's lines (`_sung`) are never joined. A rule is believed only where
  the line joined and its pieces read apart agree on the words either
  side (なるんだ | からくり is no だから), and is pinned in
  `tests/test_cue_tidy.py` beside the lyric it must leave alone.
- **A run of the deck's nouns is the dictionary's word (plan 280).**
  Where JMdict writes a run of deck nouns as one word (電話番号, 観光客,
  記者会見), the breakdown reads that word, as the dictionary reads it
  (腕時計 うでどけい), and keeps its cards as the token's `parts`, which
  every count reads (`level_mix`, the reading bank): a fold moves no
  level. It folds only where the French layer has the word
  (`jmdict_fr.pool_line`), so a word to fold is first a line in
  `fr_source/pool_lines.json`; never over a point written on one of the
  nouns (仕事中; a shorter word may stand before it: 数年 + 〜まえに's 前),
  a counter after its number or 何 (五年後, 何分), a person said of
  several or politely (人たち, 弟さん), nor in a spelling the page did not
  write (三社とも is no 社共), nor cutting a commoner word its last noun
  makes with what follows (最終 + 報告書, where 原材料 + 費 keeps 原材料).
  `DeckNounCompoundTests` holds both sides.
- **A mission pays study, once, and is neither study nor chance (plan 331,
  its pool replaced by plan 336).**
  `study/missions.py` holds the figures, and `tests/test_missions.py` pins
  them: a free learner who does their missions earns about 35 credits a day
  (3 × 8 and a bonus of 6 a day, 3 × 12 a week), which is what the refill's
  90 was sized beside. The day's three come from a pool of thirteen
  (`DAILY`: an exercise on each practice platform, one to take in and one
  to make, the analyser, a duel, the tutor's asking and explaining, and
  Nous écrire), by a rotation of the date over the learner's eligible
  kinds (`pick_day`: nothing random; a duel only for a learner who has met
  them, the message at most once a fortnight). Each asks a small fixed goal
  (`DAY_TARGETS`), never a score, and the exercise it asks costs nothing
  while it is open (`missions.waives_on`: a ranked duel's departure reads
  it today, the practice fare will). The retired five (`LEGACY_DAILY`:
  due, new, practice, accuracy, write) are still read and paid on a row
  assigned before. The week's volume goal asks a learner to beat
  themselves, so it is computed from their own history, capped
  (`VOLUME_MAX_GAIN`) and frozen on the row when assigned: studying
  earlier in the day never raises it, and a change of the figures never
  touches a mission already assigned. Progress is never stored, only
  `done_at` and `paid_at`: it is read again from the logs (the practice
  logs, `phrase_history`, `pvp_entries`, `daily_usage` for the asking, and
  `tick()` for an explanation, which the shared cache can serve without
  claiming a slot). Nous écrire's mission counts messages of the kinds a
  learner writes (`MESSAGE_KINDS`, not a card's flag nor a rating) by
  their length alone (`MESSAGE_MIN_CHARS`) and reads none of their words:
  those stay for `scripts/read_feedback`. The reward is credits through
  the ledger (`credits.award`, reason `mission`) and XP through `award_xp`
  (source `mission`, written in the transaction whose conditional
  `UPDATE ... paid_at` is what pays once), and on the pass, which has no
  use for credits, the same number as XP. Nothing is paid to an account
  that has not studied. `mission` is in `srs.NOT_STUDY_SOURCES`: it is
  neither a day studied nor a practice answer, so a new reader of
  `xp_ledger` that counts rows as practice excludes it as it does
  `day_clear`. The repeatable XP counts on the 番付 up to `XP_DAY_CAP` a
  local day, clipped when written; discoveries (40-80 credits, 30 XP) and
  achievements (45-250 credits, 80-600 XP, plan 336) are paid once and
  bounded by the catalogue. A discovery read off a table counts only what
  was done after `SINCE`; the three that leave no trace (a photo, an
  arrival date, an import) are `missions.note()`d at the act. A new
  mission, discovery or achievement is a new id in `missions.KINDS`,
  `events._MISSION_KINDS`, `track.js`'s `VALUES`, the route's `Kind`, the
  four locales' `msnLabel` or `msnMark`, and `domain/missions.js`
  (`PLATES`, `GLYPHS`, `PLATFORM_LINE`), all held equal by tests.
- **A credit's price is a plan's table, and every door is open (plan
  342).** `core/credits.py` holds the owner's economy: three plans
  (`free`, `pro`, `max`; a `pass` set by hand reads as `max`), each
  plan's refill and where it stops (`REFILL`, `REFILL_CAP`: 90 and 120,
  180 and 250, Max none), what a card costs (`CARD_FARES`: a card met,
  `new_card`, and a card back, `review`; Pro rides its reviews, the
  kana line rides its reviews on every plan, a learning step's repeat
  rides free everywhere) and what a practice unit costs
  (`PRACTICE_FARES`, paid by `pay_practice` once graded, its ref
  `<platform>:<what>` paid once). A card answer is charged through
  `spend_review(user, source, review)` with srs.review's `first` and
  `repeat`, never a price written at the route. There is no pass gate:
  a plan sets fares, counts and the model allowances, never a door.
  A new account arrives with its plan's full card (`grant`/`arrival`)
  and is welcomed by the first ride's end, not skipped (`welcome()`,
  `grant`/`welcome`, the row being the record, so once an account). A
  clock set under an older refill is moved to its first read under
  `RULE` (`credits_rule`): a change of the refill that must not pay out
  an old clock bumps it. A mission asking for a unit waives it while
  the logs say it is short of its goal (`missions.waives_on(counted=)`,
  never `done_at` alone). The model features' allowances by plan and
  the cost ceiling a day (`core/ai_limits.py`) are read through
  `daily_limit.ceiling`, which answers the route's own constant until
  `CREDITS_ENFORCE=1`: in shadow, `ai_use`'s `plan_limit`/`plan_over`
  and `ai_ceiling` say what they would have done. Every call inside
  `refund_unbilled` is priced from its usage block
  (`study/llm_prices.py`, the one table of model prices) into
  `daily_usage`'s `ai_cost`, in micro-dollars. No paper or text is
  generated on a learner's request: the seeds are served, then again.
  `frontend/src/domain/credits.js` copies the tables, held equal to
  `core/credits.py`'s by `src/domain/credits.test.js`.
- **A referral pays study, never a place (plan 332).** `study/referral.py`
  holds the owner's option B and `tests/test_referral.py` pins it: a
  learner names a parrain by username, once, in their first three days,
  and the parrain accepts (three places, a quiet filleul let go for good);
  three days of study in the first fourteen, on an account with an
  address, convert, paying the filleul 300 and the parrain 100, then 25
  each week the filleul studies three days and the parrain one, for eight
  weeks, the parrain's credits capped at 500 a month (clipped, not
  carried). A filleul's first payment gives a week of the pass
  (`grant_max_week`, for the payment's webhook), four a year. Credits go
  through the ledger (reason `referral`); on the pass the same number is
  XP of source `referral`, which `srs.BOARD_LEDGER` keeps off every 番付
  sum and `NOT_STUDY_SOURCES` off the days studied: a new reader of
  `xp_ledger` that ranks reads `BOARD_LEDGER`. Nothing runs in the
  background (`settle()` on every read), no device is fingerprinted (ADR
  0022): the guards are study, the address, the cap and a person reading
  `scripts/read_referrals`, never a dashboard. Today says a word only
  while `/api/profile`'s `referralNotice` does, so a learner it has
  nothing for asks `/api/referral` nothing.
- **A pasted row may be the app's own card, and the learner decides (plan
  337, the owner's pick A).** The import dialog of a deck that holds app
  cards (every structure but `standard`) asks `POST /api/decks/{id}/import/match`
  once the paste has rested, and `study/import_match.py` answers per row
  with the cards it may mean: a written form matches the card whose face it
  is (width, case, spaces and a pattern's leading 〜 folded); a word typed
  in kana matches a kana-only card outright and a kanji card as a *reading*
  only; a reading the row gives holds the card to it; the meaning ranks
  homographs and never matches alone. A match is `exact` only when one card
  stands alone at the top. The dialog says it once, in one notice over the
  preview (`MatchNotice`): "N cards match the app's built-in cards. Use
  them instead of your own copies?", N counting only the exact ones, with
  Details, No and Yes. Nothing is taken without an answer: ignored, every
  row is written as before. Yes puts the exact rows on the app's card
  (`importMatches.defaultPick`); a guess, a tie or a reading hit is only
  ever taken by the learner's own pick in the details, and a pick made there
  outlasts the answer. The open details are the answer being worked out,
  so they show what Yes would do and what is on the screen is what is
  sent. Asking reads and adds nothing. The answer splits the import: the
  chosen refs go to `/cards/app` (a card the deck already holds counts as
  skipped), the rest to `/cards/batch` as before, and a failed ask leaves
  the import exactly as it was. The sources are the browse picker's table
  (`decks.SOURCE_FOR_TYPE`, held equal by `tests/test_import_match.py`), so
  a new source is added to both. A linked card is the app's, in its own
  gloss and sentences: the learner's pasted meaning is not kept beside it.
- **A grammar card that says a sentence is taken apart and asked about (plan
  340).** Construire, Choisir, fill-in and Écrire cards, in Today's run and in
  the grammar run alike, carry the sentence's breakdown in the reveal corner
  and a question once answered: `hooks/useGrammarCardAsk` is the one
  definition of the card's sentence, its breakdown and its thread
  (`domain/ask.grammarCardAsk`, key `card:<id>`, sealed until the answer is in
  because before it the sentence is the key), asked as mode `grammar_card`
  (`routes/ask.py`, its own wording: an exercise answered, not the tour's first
  meeting). The desk has no place of its own for it: the point's walk lies along the
  card's foot and the right page holds the entry (plan 370), so the door is a 問 in
  the card's corner (`RevealActions`' `onAsk`) and the page a centred reading
  column, where a phone has the button in the card. A card that says no
  sentence (a flip card of a rule) has nothing to ask about. A new run that
  draws a grammar card through `CardPrompt` gets both by passing `breakdown`
  and `ask`.
- **The recap is read off the day each card was first met (plan 345).**
  Profile › Recap (`/api/recap`, `study/recap.py`) is the owner's pick
  C4 of the canvas: the period's new words, kanji and grammar points,
  and the share of the learner's level met at the period's start and
  at its end, floored. The cards of the levels after it count too (plan
  354, `recap.standing`): once as many are met as the level holds, the
  recap stands at the next one on what is over, whichever cards of the
  first are unmet; the declared level itself never moves. Every figure is a count of first meetings
  (`srs.get_firsts_by_kind`, the pace's own servable modes, kept checks
  and compacted firsts), never `srs._progress`, so a week gone by reads
  today what it read then; a figure the logs cannot rebuild for a past
  day does not go on it. The image is drawn by `lib/recapCard.js` at
  the board's sizes and inks, as the share ticket is, and shared
  through the system's sheet (`recap_share`: the period and the look,
  never the image). Today offers the period just ended once, as a stub
  under the run (the owner's pick T3, `station/RecapLine`): only while
  `/api/profile`'s `recapOffer` names it (`routes/recap.offer_open`:
  Sunday from 18:00 to the end of Monday, a month's first two days, in
  the learner's own offset; not yet seen; new cards in it), and opened
  or closed it is seen on the account (`POST /api/recap/seen`).
- **The mailbox tells what the app does, and counts what is news (plan
  347, the owner's pick A+ and its featured-card list).** A letter is a row
  of `content/mailbox.json` (an update, an event dated by `opens` and
  `closes`, or news), written in every spoken language and held to
  `study/mailbox.problems` by `tests/test_mailbox.py`; an action leads to
  a path App.jsx declares. A letter is unread only where it is news: an
  update or news published on or after the day the account was made, an
  event until it closes. The dot on the HUD's plate and the pass sheet's
  row (plan 361; the rail's envelope on the desk) read `/api/profile`'s
  `mailboxUnread`, so nothing on every screen asks `/api/mailbox` until
  the sheet opens; a letter read, or all of them marked, is a row of
  `mailbox_reads`, and opening the sheet alone reads nothing. A letter's id is never reused: its readers have read it.
  A plan that gives learners something new to do, or changes how
  something they use works, adds its letter in the same change (an
  update, dated the day it merges, its action the screen it is on); a
  fix, a content correction or internal work does not, and an event is
  written only when the owner names one, with its real dates.
- **One progress number.** A card's progress is `srs._progress`, 0 (new) to
  1 (mastered); every `learned / total`, bar and figure sums it. Never add a
  second curve beside it.
- **The grammar ladder walks its steps in its own row.** A
  `grammar.ladder` card's step (Choisir ×3, Construire ×4, mastered, the
  relapse) is read from its `card_modes` fields by `srs/ladder.py`, which
  sets them so `srs._progress` and the stage read the walk unchanged, and
  which both the review and its forecast run through, the forecast
  saying where each rating leaves the point (`review_preview[q].step`,
  plan 198) so the client never copies the pass rule. Never store the
  step beside the row; a row written before plan 194 reads onto the walk.
- **A write to a learner's history goes through the engine (plan 212).**
  Lifetime XP, the total of reviews, the days studied, the best run and
  the review pace are kept per learner in `SRSEngine` until a write moves
  them: `review_log` is written by `_log_review`, `xp_ledger` by
  `award_xp`/`record_day_clear`, and anything else that writes or erases
  those tables in the server (the stats reset, the account's deletion)
  calls `srs.forget_history(user_id)` after it commits. The cache is in
  process: the API runs one worker.
- **An answer is kept until it lands, and counted once (plan 368).** A
  card's answer is sent by `postReview` alone (`lib/reviews.js`): it is
  written on the device first (`lib/outbox.js`, one localStorage item an
  answer, under its learner's id), leaves when the server has said it
  heard it or refused it, and otherwise goes again with the next answer
  that lands, the connection's return or the minute's look
  (`watchResends`), for two weeks (`KEEP_MS`, `core/answers.LATE_MAX_S`,
  held equal: plan 374). A route that writes an answer takes the `Idempotency-Key`
  and `late_s` and does its writing inside `core/answers.answer_once`,
  never around it: a key already in `review_log.client_key` answers
  `{"already": true}` and writes nothing, as does an old answer to a card
  answered since, and a late one is scheduled and dated from when it was
  given. What asks the server for cards leaves out the ones whose answer
  still waits (`parkedPairs`, in `useCardSession`), and what counts the
  day sends them first (`stores/dayClear.js`).
- **With no connection the device answers in the server's place, and a
  page says which side it is on (plan 374, the owner's pick A, "the
  quiet one").** `apiFetch` asks a stand-in (`lib/standIn.js`,
  `lib/offline.js`) before the server while it is known to be out
  (`lib/reach.js`, asked at `/api/health`, never `navigator.onLine`
  alone), and after a request that got no answer: the day, its cards, its
  end and a deck in a mode the days are in come from the pack
  (`stores/pack.js`, `/api/offline/pack` and `/cards`: seven days), four
  solo games from their deals (`stores/gameDeals.js`), what a gate reads
  from its last copy (`lib/device/kept.js`). A screen knows nothing of it.
  The device schedules by the server's own rules, copied
  (`domain/schedule.js`, `domain/buildCheck.js`) and held to it by
  vectors its functions write: a change to `srs/scheduler.py`, the
  ladder, the ration or Construire's reading reruns
  `python -m scripts.schedule_vectors` and `scripts.build_check_vectors`,
  and moves the copy in the same change; a change to what the pack holds
  bumps `offline_pack.REV`. While answers are still on their way up
  (`hasBacklog`) the pack goes on speaking for the day. Nothing is added
  to a screen: the top bar's word says it, in the bar's own ink, since
  nothing is wrong, and a door to what the device has not got is dimmed
  where it stands (`useDoors`, `shutProps`) and says why when pressed.
  Every address is on one side in `domain/doors.js`, and
  `domain/doors.test.js` fails on a new route that is on neither: a page
  that needs the server is listed there with its name in the four locales
  (`shutNames`), its doors take `shutProps`, and reached all the same it
  says the one sentence (`chrome/Reached.jsx`) instead of an empty list.
  A new request a gate opens on joins `kept.js` and `gatesFor`, a file a
  card shows or says joins `lib/packFiles.js`, and what the device keeps
  for a learner is under their id and goes with the sign-out.
- **The gate counts the day's share (plan 217).** A learner's ceiling
  or catch-up (`core/review_plan.py`) cuts the due reviews to the day's
  share before the ration joins them (`review_plan.cut`, over
  `study/review_cap.share`): `_day_queue` (the gate and the clear),
  `/api/today/cards` and `/api/today/ahead` all cut, and anything new
  that counts or serves the day's reviews cuts too, or a learner on a
  catch-up is shown, served or notified the wall again. The cut never
  writes a schedule: lifted, the gate is what it was.
- **What a catch-up paused is offered back, after it (plan 343, the
  owner's pick A).** A catch-up pauses the new cards; the day it ends
  (`review_plan.settle`), `core/rush.after_catchup` counts what the
  pause and the days away before it left unmet (each day short of the
  pace counts what it lacked, over `rush.MAX_DAYS` at most) and Today
  offers it for `OFFER_DAYS` (`RushLine`, `RushSheet`), never during the
  catch-up, so the two loads never stack. Taken, its figure is added to
  the pace in `resolve_pace` (`Pace.rush`), so every ration and batch
  deals the rush as the pace's own cards and the day is cleared on them;
  grammar keeps its own allowance. Progress is never stored: each day
  since `rush_from` brought what it met past the pace, up to the figure
  (`srs.get_new_items_by_day`). The sheet's fortnight is priced by the
  server (`rush.price`, a new card's reviews read off the scheduler,
  `rush.first_reviews`) and only summed and drawn by the client
  (`domain/rushProjection`); the goal's date is the journey's straight
  line, never a promise.
- **The day's new cards are the learner's choice, for the day (plan 362,
  the owner's pick: a hand of cards, lit).** A day starts with its ration
  in it; Today's corner, the services' switch (on the desk, the run's panel's)
  or a day done's board leaves it out or takes it back (`POST /api/today/new`,
  `user_profiles.new_declined_on`: the queue's own UTC day, so tomorrow
  starts with its own and nothing carries over or is owed). What serves or
  counts a day's new cards leaves them out on a plan's pause and on the
  learner's answer alike (`Plan.no_new`), never on `new_paused` alone: the
  gate, the run, the ahead and the saved run's check (`/api/today/stale`,
  whose cards say they are `new`) all do, so the widget, the reminder and
  the badges follow. A day without them is a whole day: cleared, stamped and paid as
  any other. Whether there is a choice, and what it holds, is the server's
  to say (`/api/today`'s `new_cards`, `_new_choice`; null while a plan
  pauses them or when the day is nothing else), and the client moves the
  gate on the tap from the lanes it names (`domain/lanes.withNewCards`,
  `stores/newCards`: one request at a time, the last answer the one that
  stands, a run waiting for it).
- **The ration goes on to the goal, and a day is its main cards (plan
  357).** Only the learner moves their level, so the ration never stops at
  it: a line whose level holds no unmet card deals the next stop's, up to
  the goal (`_hold_line`, the line whose reviews the day already serves),
  each line on its own. A day is cleared when no main card is left
  (`DayQueue.main_total`, the lanes `_label` marks `main`: a line's main
  mode and the modes added to Today); the other modes are a bonus, counted
  in `total` and in `main_total` never, so what says whether the day is
  done, or badges what it owes, reads `main_total` (`lanes.mainLeft`). A
  day whose main cards were done without a run's end (a run left) is
  cleared by the gate itself (`TodayScreen`'s `dayUnasked`). A reader of a
  card's *first* answer groups by it with `srs._KEPT` and `srs._MET`: a
  kept check's row dropped alone made the known card's second review a
  first one, and it spent a new card's place. The journey counts a kept
  check as done and not in its rate.
- **A lesson waits its turn (plan 222).** A never-met rule opens on its
  tour, minutes long, so the day's ration opens at most
  `daily_queue.GRAMMAR_PER_DAY` rules, none before the learner has a
  day of study behind them, and deals them after the other new cards
  (`space_rules`: a few quick cards before each). The allowance is read
  in one place, `_grammar_allowance` in `routes/today.py`: the gate, the
  run, tomorrow and the ahead all spend it, and anything new that counts
  or serves the ration does too. A tour can always be skipped for its
  card; a run the learner boards on purpose (a grammar run, a unit) is
  not capped.
- **A line's main mode is the learner's (plan 273).** Réglages › Modes
  principaux chooses the mode kana, words and kanji are ridden in
  (`user_profiles.main_modes`, `study/main_modes.py`), and Today's
  services add a line's other modes beside it (`extra_modes`). Whatever
  deals a new card or marks one known reads `level_rule.primary_mode(source,
  modes)` with `core/learner_modes.read(user_id)`, never the bare default;
  an added mode deals only cards its line's main mode has taught, and
  its first answers spend the pace (`srs.get_mode_firsts_today`). A new
  main mode marks what the old one mastered known in it, the level
  rule's way, unless the learner starts it from zero (`carryKnown`), and
  deletes nothing either way; a chosen main mode deals its new cards
  from the lowest stop that has any, the default one from the level.
  Grammar rides its ladder.
- **A place on the 番付 is read off one list (plan 262).** `study/banzuke.py`
  ranks each board (all time, the calendar week from Monday 00:00 UTC, a
  division) from one sum, `srs.xp_totals`, a minute old at most, a tie
  broken by the user id: a page, the learner's own place, the rows around
  it, the gap to the next and the move since the day began are all read
  off it, never off a second count. The divisions (序ノ口 … 幕内) are
  settled lazily by the week's first board, once (`banzuke_marks`). A
  learner who keeps off the board (`board_hidden`) is in no list another
  learner reads and still sees their own place; a row's card shows what
  the board already does (XP, level, places, division) and published
  decks, never the streak, the JLPT level or the card's name.
- **A duel is timed by the server and told by its replies (plan 279).**
  `study/duels.py` serves a sprint one question at a time, notes when,
  and scores each answer as it arrives; a reply says right or wrong and
  never which choice was right, and the corrections open only once the
  duel is settled, or the first player could hand the second the keys
  (a paper whose corrections were sold is never dealt again as a ghost).
  A ranked run's score to beat is the player's once their own run has
  started (`duels._score_kept`): before, an unstarted seat is free to give
  back, so whatever another learner's figures reach (the cover, the hall,
  the live read) keeps them until « Partir ».
  The hall offers only the strangers' runs a ranked sprint could deal
  (plan 315): `_seek`, the hall's list (`duels.waiting`) and the seat
  picked there (`duels.take`) read one rule, `duels._SEEKABLE`, so a
  change to who meets whom is made there, once, and a learner holds
  one unstarted seat at a time.
  Nothing runs in the background: `settle()` brings a duel up to date
  from its stored instants on every read (a run past its sprint paid, a
  duel resolved, expired and its ranked fare refunded, a seat left
  unstarted given back), so anything new that reads a duel settles it
  first. A sprint is two minutes, and a duel keeps the length its paper
  was dealt with (`duels.sprint_ms`, by `paper_rev`, plan 284), so a duel
  dealt before a change runs and is raced at its own. Its scoring goes by
  `paper_rev` too (plan 285, `duels.combo_on`; the speed curve, plan 344,
  `duels.curve`: from sprint-8 a right answer is worth the full hundred
  for two seconds and 25 at seven, sent to the screen as `speed`): a sprint-2 answer pays
  its speed, the combo of right answers in a row (`COMBO_TIERS`: ×1.5 from
  five, ×2 from ten, ×3 from twenty) and the rush (the last `RUSH_MS` pay
  a right answer twice), a sprint-1 answer its speed alone. The server
  scores and the client draws: a reply carries the streak and the
  multiplier, the cover the rules, the result each run's lines and grade
  (`duels.lines`, `duels.grade`), and the timeline the points as scored,
  so a recorded run sums to its score. An answer is timed when its
  request reached the route (`routes/pvp._arrived`), and the next
  question is served from the reply's leaving, so the pool and the locks
  cost the learner nothing; the screen sends it as the finger lands and
  holds the worth where the tap left it while the server answers. A paper stands where the Elo does
  (plan 286, the owner's B): built at a mix (`duel_paper.mix_of`, tenths
  of a level, each level's starting Elo a whole one) that asks the two
  levels it stands between in their share, at the lower Elo of two
  friends and at a ranked player's own, whose stranger is met on a paper
  whose mix is near (half the Elo window, `duels._reach`); the declared
  level keeps everything else in the app. A sprint question has three
  choices (plan 288, `duel_paper.CHOICES`): a 漢字読み or 表記 item is
  the exam's symmetric four with one wrong choice left out, the cut
  chosen so that over a paper the key is the centre, the outlier, the
  longest and the shortest as often as a blind pick of three
  (`_left_out`), and `tests/test_duel_paper.py` holds the exam's margins
  over that blind pick. A third of a paper is kanji, and each level it
  asks brings the levels below it, in their share of the words from
  there down, the duel's level (`level_of`) never under `OWN_FLOOR`,
  30% (`duel_paper.shares`). The line starts a stop before N5 (plan
  289): the beginner's (`duel_elo.NOVICE`, 800 Elo, mix -10, so a mix
  stored before keeps its meaning), a learner riding to the kana
  (`goal_level` the novice's, `duels.duel_level`), asked the basics
  course's words in kana and the kana for their romaji where the others
  ask kanji; N5 brings it below it by its kana alone (its words are
  N5's), and the client names it in words (`levelName`). The hall's platform leads to that platform
  alone: the ranked one to its departure, the duel's ticket before it is
  bought, read off the hall's `ranked` (`duels.departure`: the mix, the
  first Elo window, the stake against an equal); a friend's to its sheet. The music and the sounds are scored
  to the same clock (`scripts/duel-music/`, plan 285: its 80 bars are
  sprint-2's two minutes, its rush is `RUSH_MS`, its layers turn on at the
  tiers, and `src/duelAudio.test.js` holds them to the server). A run started has
  its sprint: nothing expires or is declined
  under it, and whatever closes a duel (a block, a friendship ended, an
  account erased: `duels.close_between`, `leave_all`) finishes and pays
  the runs under way. The Elo (`study/duel_elo.py`) is apart from the
  番付: it starts from the learner's level at their first ranked sprint
  (`duel_elo.start`, written then and once; no test is asked first, plan
  282), and only a ranked duel moves it. A duel's fare goes through
  `credits.pay` with its own reason (`duel`, `duel_review`), a refund is
  a positive row of the same reason, both on the duel's own cursor
  (`cur=`), so no fare is taken for a run that failed to start and no
  refund lost after its expiry; a duel's XP is practice XP
  (`source = 'duel'`), dated when the run ended (`award_xp(at=)`) and
  capped that local day (`duels.XP_CAP`). Who reported whom is read with
  `scripts/read_reports`, never on a dashboard.
- **A line has one reading, the page's, and the voice says it (plan 373).**
  The furigana is what a line is read as: the hand's where a bank writes the
  kana (会話, 書取), `reading_context.correct_readings` everywhere else, which
  reads a compound as the dictionary does (水道管 すいどうかん) and a word by
  its sentence (種をまく たね, この種の昆虫 しゅ). A reading that is wrong is
  corrected there, by what the sentence says, pinned in
  `tests/test_furigana_context.py` beside its lookalike and diffed over every
  line the app says; never in the voice alone. The engine reads each line
  again on its own, and `study/spoken.py` holds what it said against the page:
  a word it misread is spelled out for it, in the spelling its dictionary
  knows (`_KNOWN_AS`) and with its own accent (`_ACCENT`: アメ spelled out is
  飴, never 雨), in one phrase; a particle は said ハ is put right in place.
  Nothing passes a text to the engine but through `voice_engine._query`,
  which does this; a card's bare reading (はな) is said as it is. A change to
  any of it, or to a bank's kana, bumps `READING_REV` (and `SAID_REV`), then
  `python -m scripts.respoken --write` names the clips it moved in
  `datas/voice/respoken.json`, and only those are made again; `VOICE_REV` is
  for a change of voice, which retires all of them.
  A word on its own is held to its card's reading too (plan 376,
  `spoken.word_right`): the engine is asked for the kanji, then the kana,
  and where neither says the reading sound for sound (さつ came out サッ,
  つかう ツカア) it is spelled in the engine's own notation, its accent the
  nearest answer's or `_ACCENT_ALONE`'s. A long オ is never said オ-ウ
  (キョウ, ぼうし: `held_at`, which leaves 思う and 小売 their う), and a short
  word in kana is never broken in two (まど: `_broken`). A change to these
  runs `scripts.respoken` with `--pool`, which looks at the dictionary's
  words as well.
- **A learner's voice stays on their device (plans 371, 372).** Speaking
  (`/practice/speaking`, `study/speaking.py`, `routes/speaking.py`)
  records the learner so they can hear themselves beside Tsuji.
  `lib/audio/recorder.js` is the one module that opens the microphone,
  asked for by the learner's tap and let go with the run; a recording is
  kept in memory, never written to a disk and never sent, and no route
  takes a sound (`tests/test_speaking.py`). The server is told which
  sentences were said, the silence before each (`onset.js`, read after
  the take, from the room's own noise), how much of Tsuji's melody was
  followed and the learner's own mark. Every
  exercise of it works without the microphone, said or refused: the learner
  is then taken at their word. An exercise that would send a voice to be
  heard is a new promise (`privacy.html`, `docs/release.md`'s store forms,
  the ask's own words, which say it stays here), so it is the owner's
  call before it is a line of code. The browser's echo cancelling, noise
  suppression and gain stay off (they are for calls, and eat what is
  measured), so the app is silent while it records.
  Quick answer, the first exercise, is five short sentences of the
  reading bank in three rounds (`ROUNDS`: 8, 5, 3 seconds). It costs no
  credit, as the drill does, and pays practice XP once a set
  (`speaking_log`, a row a sentence). `speaking.sayable` is what may be
  asked: short enough to say in three seconds, and in one register.
  Shadowing, the second (`study/shadowing.py`, `ShadowRun`, the owner's
  pick A), is five lines, each said by Tsuji, then by the learner, whose
  melody is drawn over Tsuji's until the two meet: a conversation's lines
  in their order first, then quick answer's. How high the app's voice says
  each kana, and when, is measured ahead (`content/melodies.json`,
  `study/melody.py`); the learner's is read on their device
  (`lib/audio/melody.js`, plain arithmetic, no model). It measures the
  melody alone: it cannot hear whether the words were the right ones, so
  no screen says a line was right or wrong, a figure is a share and never
  a mark, and where too little was heard it says so in place of one. A line
  the voice reads another way than the page prints it has no melody and is
  not asked. A change to `melody.js` is held to a take of the same line
  said well, said flat and said the wrong way (`melody.test.js`). A
  platform of several exercises is one line of `domain/practiceGate.EXERCISES`,
  each with a record and a run of its own.
- **A solo game costs nothing, pays nothing, and is never thin (plan
  359).** `study/games.py` deals the six (crossword, mystery, karuta,
  shiritori, pieces, cross) from the course's own words and kanji, the
  learner's met ones first, at the levels in `OFFERED` alone
  (`domain/games.js` holds the same list, `tests/test_games.py` holds them
  equal and deals each at every level in every language): a level joins a
  game when it deals full games there. A game takes no credit, writes no
  XP and makes no studied day, so nothing of it touches `review_log`,
  `xp_ledger` or a mission; what is kept is `game_records`, a best per
  game and level and the day's word, and never a word the learner typed.
  The mystery's day is the learner's own date, the same word for everyone
  at that level. A new game is a new id in `GAMES`,
  `OFFERED`, `events._GAMES`, `track.js`, the four locales' `games` and
  `stations.js`. DESIGN.md, "The solo games", has how one is drawn.
- **What a learner posts to another is read first (plan 310).** A
  username, a deck's name and description and a written card's text go
  through `core/content_filter.py` before another learner can read them:
  a deck at `publish_deck` and at every write while others read it
  (published, or followed since), a username at `PATCH /api/profile` and
  at `claim_handle`. A private deck is never read. Slurs are refused
  everywhere (`refused(text)`), vulgarity only in a name or a
  description (`name=True`): a card may say what くそ means. A refusal is
  the code `content_refused` and the field, never the text, and nothing
  it reads is kept. The deck page says it where it was asked (the
  owner's pick B, `DeckDetailScreen`): the More sheet stays open with
  the reason, a refused name brings its field (no other screen renames
  a deck), a refused card opens in its editor, which says so, as does
  a refused save. A word is matched whole after folding, a Japanese
  term in katakana or kanji with its lookalike guarded; a new rule is
  pinned in `tests/test_content_filter.py` with the text it refuses and
  the lookalike it leaves, and every text the app teaches, and every
  deck reading's romaji as a handle, must still pass (the test runs
  them: `pique-nique`, `kike` for 聞け and 把's gloss "faggot" each
  removed a rule). A new place another learner reads learner text is
  read the same way, and a new place that lists another learner's
  content reads the blocks (`routes/decks._APART`, both ways). A deck's
  author is blocked from the deck's page (the owner's pick C): the
  library's page carries ··· in its corner (`PublicDeckPage`, report
  and block), a followed deck's unfollow sheet the second way out
  (`DeckDetailScreen`), and both ask first, since a block ends follows.
- **A learner's song is heard once and forgotten (plan 317).** The
  analyser's song is decoded on the device to a 16 kHz mono WAV
  (`lib/songAudio.js`, cut at `MAX_SECONDS`, which
  `study/song_transcribe.py` holds equal) and sent once to a model that
  hears (`llm_shared.chat(audio=True)`, a provider's `audio_models`;
  `hears_audio()` refuses the route up front where none does). A song
  is megabytes where every other ingest is text, so the songs one
  process holds, heard or waiting, are bounded (`song_transcribe.hold()`,
  given back by the worker), and a full house is refused before the
  body is read or the allowance counted. The server keeps the timed
  lines it made and the file's name, never the audio, and the lyrics a
  learner pasted only as the lines they become.
  What plays is the learner's own file, kept on the device
  (`lib/songStore.js`, the last five), so a song reopened elsewhere asks
  for its file again, and anything new that plays a song plays it from
  there. A song is a session whose `source` is `song`: a closed set of
  sources (`phrase.KeepRequest`, `video._SOURCE_NAMES`,
  `passages.kindOf`) takes it in the same change, or a line pinned from
  a song is refused.
- **A video the server fetched belongs to everybody, and to nobody (plan
  322).** Every whole YouTube video a learner's link fetch made ready is
  kept once in `video_library` (`routes/video_library.py`), anonymous: no
  learner is on a row, an entry shows how many have studied it and never
  who. Only what the server fetched itself joins (`video_library.joins`:
  source `youtube`, no window): an upload or a grab only *names* a video
  id, so its text is the learner's and stays private, as does a paste, a
  song and a window of a video. The next learner who pastes that link or
  picks it from the library opens a session of their own over the copy
  (`open_for`, `from_library`): no fetch, none of the link allowance
  (`_fetch_refusal` leaves it out), at most `OPEN_DAILY_CAP` a day. These
  sessions are not on the analyser's shelf and do not count toward its
  thirty (`core/history.LIBRARY_SESSION`, read by the listing and the
  limit alike); "Mine" is the learner's own sessions of library videos.
  A video's kind (`study/video_category.CATEGORIES`) is told once by a
  model from a sample of its lines, on the learner's `video_category`
  ration, and a video no model sorted is NULL, under "all" alone, and
  sorted when next opened; a change to the prompt or the set bumps
  `CATEGORY_REV`. A new thing the library keeps per video is read by
  every learner, so it holds nothing a learner typed, and what a learner
  adds to their own session (a model's translations, a lyrics sort)
  never copies back. `python -m scripts.backfill_video_library` brings in
  the videos analysed before it, once, after the deploy; `privacy.html`
  says it in the three languages.
- **A card's strip says what the dictionary says, and never answers the
  card (plan 326).** Réglages › Card contents (`user_profiles.card_contents`,
  `study/card_contents.py`) adds rows under a flip card's answer, served by
  `/api/card-extras` from the dictionary's own data in the learner's
  language (`study/card_extras.py`); a piece the content lacks is absent,
  never invented. What may stand over the QUESTION is the client's rule,
  `domain/cardContents.fieldsFor`: only on word → meaning, and a sentence
  there never with its translation. A verb's pair comes from
  `datas/vocab/verb_pairs.json`, written by hand and held to JMdict's
  vt/vi tags (`tests/test_card_extras.py`), never guessed from a shared
  kanji; a deck rename moves its key there too. A new field is added to
  both `FIELDS` (the test holds them equal) with its locale lines. A
  run changes the choice in a panel over the card (`CardContentsSheet`,
  plan 327), never by leaving the queue, and the strip's sentence opens
  its breakdown only once the card is turned.
- **A card missed four times has a page of its own (plan 367, the owner's
  pick B).** The server says which: `stuck`, on a run's card alone
  (`SRSEngine.attach_progress`), when the next miss would be the card's
  fourth or a later one in that mode (`STUCK_MISSES`) and it is not
  mastered; read off its row, never stored, and it moves no schedule.
  Missed, a word or a kanji of Today's, the vocabulary's or the kanji's
  run opens the page (`hooks/useMissPage`, `study/MissPage`) before the
  next card comes, once a day a card (`stores/missedToday`, on the
  device): the word, its reading and its meaning, its sentence and its
  kanji, a one-kanji word its sentence alone, a kanji its words
  (`card_extras.help_for`), and Continue. It never counts the misses nor
  names them. That day the word comes back over its sentence, without its
  translation; the next day it is asked bare. The page is asked for while
  the card is in hand and never waited for. A gate a screen opens
  (`useReviewGates`' `hold`: this page, the writing drill) is the
  learner's to close, and no timer closes it. Whether it helps is
  `06-seances-contenu.sql`'s question, read two months after it shipped:
  if the recall after four misses has not moved, it goes.
- **Two cards of one face and one meaning name their register (plan 377).**
  明日 is あした and あす: `content/word_register.py` gives each its register,
  the payload carries it (`register`) and the card prints it under its
  question, both ways (`CardRegister`). A word the deck gains or renames
  beside such a twin gets its line there; two told apart by their meaning,
  or by nothing a register says, get none.
- **A card set aside is gone from every queue, and only from the
  queues (plan 328).** A learner sets a card aside from a run (the eye
  beside an answered card's flag, on a phone the run's ⋯) and takes it
  back in Réglages › De côté: `card_set_aside`, one row per namespaced
  card id, all its modes.
  The engine excludes it (`srs._not_set_aside`) in every reader that
  serves a card or counts what is owed (due rows, new picks, a mode's
  taught cards, the forecast, the next due, the settled words), so
  Today, a section run and the gate agree without knowing it; a new
  reader of that kind splices it too. Setting aside is not an answer:
  the schedule and `review_log` stay as they were, and the card taken
  back resumes where it stood. The run drops it in every mode it holds
  (`stores/setAside`, read by `useCardSession`), unanswered.
- **XP and studied days are separate.** A card review goes to `review_log`, a
  practice answer pays through `srs.award_practice` into `xp_ledger`; both
  make a studied day. A bonus (`day_clear`) never does.
- **Model calls are rationed and costed.** A new feature that calls a model
  goes through `core/daily_limit.py` (`daily_usage`) for its daily ceiling,
  read through `daily_limit.ceiling` (its plan's allowance in
  `core/ai_limits.py` once enforced, plan 342), and into
  `scripts/llm_cost_model.py` for its cost. Nothing the learner typed is
  kept. The slot is claimed before the call, and the call is made inside
  `daily_limit.refund_unbilled(user_id, feature)`, which gives the slot
  back when it fails with `LLMUnavailable` and `llm_shared`'s meter says
  no model was paid (2026-11-11): an outage costs nothing, while a reply
  that was refused, unreadable or timed out mid-answer keeps its slot. A
  worker off the request opens it in its own thread.
  `tests/test_ai_refund.py` fails on a module that claims without it,
  and the feature goes in `events._AI_FEATURES` (and `track.js`), or its
  `ai_use` and `ai_refund` rows lose their `feature`.
- **No learner can flood the server (plan 211).** The API is one worker:
  `core/concurrency.py` runs a learner's requests a few at a time, and
  both DB pools wait for a connection (`core/pool.py`) rather than fail.
  What a route does is bounded by its parameters, never by the client:
  a size, page, list or text param has a bound or an allowed set
  (`tests/test_query_bounds.py`), learner-independent work is computed
  once (`lru_cache`), an `async def` never blocks (blocking work is a
  plain `def`), a model call counts against a daily ceiling, and a `lang`
  that keys a cache goes through `reading.known_lang`. On the client a
  selector's fetch goes through `lib/cachedJson.js`, a held arrow key
  checks no radio, and a write that creates guards against a second press.
- **A learner's message is read by a person, never by a dashboard
  (plan 222).** What is written through Nous écrire, a card's flag or
  the link under a failure is the one text kept on purpose: it lives in
  `feedback` (`routes/feedback.py`), is counted by the digest and
  `10-messages.sql`, and its words are read with `scripts/read_feedback`
  alone (`tests/test_metabase_sync.py` refuses a question that selects
  them). The context beside it is the trail's closed classes, shown to
  the learner before sending, and a reply's address is read from the
  account, never taken from the request. Each message rings the owner's
  private Discord forum (`core/bell.py`, plan 278), tagged by its kind:
  the post carries the kind, the row's number and the closed classes,
  and is handed the count of characters, never the words, the address
  or the author (`tests/test_bell.py`, and `privacy.html` says so).
  Whether a message is handled is its `triage` (new, seen, done,
  dropped), set by `read_feedback --done ID`, never in Discord.
- **A new per-learner table is erased with the account.** Add it to
  `DELETE /api/account` (`routes/account.py`) in the same change.
- **One table's self-migration per transaction.** A failing `ALTER` must not
  roll back another table's.
- **A table is born closed to the Data API.** Supabase serves `public` to
  the anon key, which ships in the bundle, and grants it every new table
  there, so the transaction that creates a table closes it:
  `core/rls.enable_rls(cur, table)` right after the CREATE, and an
  `ALTER TABLE … ENABLE ROW LEVEL SECURITY` after its CREATE TABLE in
  `srs/data_structure.sql` (`tests/test_rls.py`). No policy, never FORCE:
  the backend reads as the tables' owner, which RLS leaves alone, and
  nothing reads them through the Data API. A table made by hand in
  `public` is closed by hand (`scripts/sql/close_data_api.sql`).
- **Explain is the line's frame, held to the line (plan 311).** The
  deep tier says how a line is built as `frame`, its parts in order, each a
  role and one line (`study/frame.py`), never a paragraph: a part is a run
  of the line and prints the line's own text, a part carried from a line
  around is kept only where that line holds its words, and a word the line
  leaves out only from `frame.DROPPED` (a copula or a particle). Nothing
  else the line lacks is ever supplied ("the unstated negative"), and the
  lines around are named in no other way. `explanation` is the frame as
  text (`frame_text`), for what reads it as text. A role is added to
  `frame.ROLES` and to `frameRoles` in the three locales together, and a
  change to the prompt or to the frame's rules bumps `CACHE_VERSION`. A
  translation that is the line spelled out in romaji is none
  (`romaji.spells_out`): wherever a translation is kept or shown, it is
  checked (the deep tier's, the per-line blocks').
- **A comprehension question answers its own miss (plan 301b).** Every
  seed question names the breakdown sentence(s) its right option rests
  on (`at`) and says in one line why (`why`, `{en, fr}`), quoting the
  text verbatim from those sentences and never naming an option by its
  letter or place, since the options are shuffled for every serving
  (`tests/test_comprehension_seed.py`). The generator is asked for both
  and keeps them only when well formed (`reading._clean_answer_line`), so
  a pool row without them still serves and the screen falls back to the
  sentence the question quotes (`domain/quotedFragments.answerSentences`).
- **The reading bank is held at its level from both sides.** A row of
  `content/reading_sentences.py` (which reading and translation share) has
  nothing above its level and, at N4–N1, two deck words of its own level
  besides its grammar point, its focus one of them, its point found by the
  detector and a French and a Spanish translation (`row_problems`). Draft new rows
  through `python -m scripts.reading_bank_report --check FILE.json`.
- **A French learner reads French end to end.** Every new learner-facing
  text carries its French beside its English: a content field has its
  `fr` (or `structure_fr`, the reading bank's `fr`, the dictation bank's
  `fr`), a screen string its locale key in both tables, and an error a
  screen prints is a code mapped to a locale key — never a server's
  English `detail`, a third party's message or an API path printed raw.
  JMdict and Tatoeba text has its French in `datas/vocab/jmdict_fr.sqlite3`
  (plan 215); a pool word is glossed from it (`jmdict_fr.pool_meaning`),
  never from `VOCAB_FR`, which is the course's and keyed by written form.
- **A Spanish learner reads Spanish where it is written, English where it
  is not yet (plan 302, ADR 0023).** Never French, never blank. The
  interface is whole: a screen string is written in `es` too
  (`locales.test.js`). The decks and the grammar points' glosses are whole:
  a deck card gains its line in `datas/vocab/vocab_es.json` (keyed
  `"{kanji}::{kana}"`, moved with the card on a rename), a kanji its
  Spanish (`kanji_meanings_es.json`, then `build_kanji_db --lang es`),
  a grammar point every text it has (`meaning.es`, `structure_es`, its
  lesson, its tour and its own Choisir questions), in the same change
  (`tests/test_languages.py`); a reading-bank row its `es` (`row_problems`),
  a dictation line its `es` (`listening_clips.problems`), a comprehension
  seed every string (its `LANGS`, so the pool serves a Spanish learner
  the seeds before any model call), a conversation scenario every text
  (`conversation.LANGS`, `check_conversation`) and a sentence a deck card
  shows its Spanish: a correction's or a written sentence's `es`
  (`vocab_examples check`, `check-added`), a Tatoeba sentence's line in
  `datas/vocab/jmdict_es.sqlite3` (`build_jmdict_fr --lang es`), so a card
  the deck gains has its sentences in Spanish too; a basics unit its
  title's `es` (`test_basics`); a gloss the breakdown writes itself (a
  word of speech, an affix, a unit, a figure, a date) its `es`, a tuple
  table's row its Spanish last (`test_breakdown_invariants`); a
  dictionary chip its label and tooltip (`_SHORT_LABELS_ES`,
  `_TOOLTIPS_ES`), a radical its meaning (`RADICAL_ES`), every theme
  word its `| español` in `content/theme_lists.py`, in the theme's own
  sense (the build refuses one without), a duel's word item its choices in every language
  (`duel_paper.CHOICE_LANGS`, a `PAPER_REV` move), and search matches
  every gloss in each (`routes/dictionary.py`), and the JMdict layer is
  the French one's twin: a line `jmdict_fr.sqlite3` gains (a sense, a
  sentence, a pool word's gloss) has its Spanish in `jmdict_es.sqlite3`
  in the same change
  (`test_the_spanish_layer_holds_every_line_the_french_one_does`).
  Nothing is left to a later wave: `python -m scripts.language_coverage --lang es`
  shows every part whole, and a part that grows takes its Spanish with
  it. A catalogue text is read through
  `grammar_points_data.texts()`, never a hand-built `{en, fr}` pair. A deck gloss is read by `get_meaning(entry, lang, VOCAB_GLOSSES)` for a
  word and `KANJI_GLOSSES` for a kanji (`translations/course.py`; never
  the two merged, which keeps only the kanji maps), a date or a number is
  written in `intlLocale(lang)` (`lib/locale.js`, es-419 for Spanish): never a
  `lang === 'fr' ? … : …` that sends a third language to English or French
  by accident. Latin-American neutral Spanish (the owner's choice, ADR
  0023): the Latin-American word where the two differ (boleto, auto,
  celular, computadora, jugo, estacionar; never coger), the preterite for
  a finished past, no leísmo, tú, «…» quotes with the period after the
  closing one, figures as es-419 writes them. A deck kanji's Spanish is
  KANJIDIC2's unless `kanji_meanings_es.json` has the line, which then
  wins (`build_kanji_db --lang es`): correct a kanji there.
  Spain's Spanish is an interface over that one Spanish, not a fourth
  table (plan 303): `locales/es-ES` holds only the screen strings Spain
  says otherwise (añadir, billete, ordenador, vídeo, pulsar, en
  directo), merged over the Spanish one, and its figures are es-ES
  (`lib/locale.js`); the account keeps `es-ES` in `ui_lang` while every
  request and every content lookup asks for `es` (`contentLang`), so
  nothing on the server forks. A new screen string with one of those
  words gains its line there (`locales.test.js`), and a query typed in
  one of Spain's words asks the Latin-American one too
  (`search_match.SPAIN_WORDS`: móvil finds 携帯, whose gloss says
  celular).
- **A language is a line (plan 312).** The languages the app speaks are
  `translations.SPOKEN` (the client's copy is `lib/locale.js`'s
  `SUPPORTED_LANGS`, held equal by `tests/test_languages.py`), and the
  parts each is written whole in beside English and French are
  `translations.WRITTEN` (a part with a list of its own keeps it:
  `reading_sentences.LANGS`, `comprehension_seed.LANGS`,
  `conversation.LANGS`, `duel_paper.CHOICE_LANGS`,
  `line_translate.TRACK_LANGS`). A language joins a part in the commit
  that writes the part whole, and `tests/test_languages.py` then holds
  the part whole in it; `python -m scripts.language_coverage --lang LANG`
  counts what is left. A route reads a language it was handed through
  `translations.spoken` (`reading.known_lang` where a model answers or a
  cache is keyed), never `lang if lang in (…) else "fr"`: every route that
  takes `lang` is held by the test's stand-in, a spoken language with
  nothing written, to answer as English does, and a new one joins its
  cases. What a language writes its own way is one line of a table, a
  figure or an ordinal in `study/figures.py`, the first of a month in
  `lib/locale.js` (`firstOfMonth`), never `lang === 'es' ? … : …`.
  Indonesian is `id` everywhere (the owner's pick): an `id` beside a
  text's languages is that text's Indonesian, never an identifier
  (`test_no_content_holds_an_identifier_beside_a_texts_languages`).
  A language spoken to a few accounts while its parts are written is in
  `translations.PREVIEW` (the client's `PREVIEW_LANGS`, held equal): the
  picker offers it to the accounts `PREVIEW_LANG_USERS` names on the
  server (`/api/profile`'s `previewLangs`), no device starts in it, a
  choice of it is kept, and the store shells declare it only the day it
  leaves the list (`native.shells.test.js`'s `DECLARED`), since a store
  prints what a shell declares. Indonesian left the preview for everyone
  (plan 312, the owner's call: its unwritten parts, the card sentences,
  the dictionary layer, the basics' titles and the breakdown's own
  glosses, read English until they are written), declared in both shells
  (Android's `values-in`, the code its runtime keeps; an `in-ID` device
  is read as `id`, `lib/locale.js`'s `LEGACY_CODES`). It is whole since
  plan 312b in the interface, the decks, the kanji and the grammar
  points' glosses and formations, since 312c in their lessons, since 312d
  in their tours and own Choisir questions (`WRITTEN`, `locales.test.js`),
  since 312e in the reading bank and the comprehension seeds (their own
  `LANGS`), since 312f in the dictation and conversation banks
  (`listening_clips.problems`, `conversation.LANGS`): a new screen string,
  deck card, kanji, point (its gloss, formation, lesson, tour and Choisir
  questions), reading-bank row, seed, dictation line or scenario is
  written in `id` in the same change, in
  standard Indonesian (EYD, KBBI; never Malay), the learner `kamu`, with
  the app's words `locales/id`'s head names (an SRS review a
  *pengulangan*, a mock exam a *tryout*). An example's translation, in any
  language, is read under its Japanese with the point blanked (Choisir,
  Construire): it tells what the hole holds (a past, a negative, a form,
  what rules out each rival printed) and adds nothing the Japanese leaves
  out, which matters most in a language that marks no tense
  (`grammar_lesson.contrast_payload` and `grammar_ladder._build_items`
  show the holes). A tour's question is answered by understanding in
  every language (plan 312d): readings that differ by a tense or a number
  say it, no ask or notion shares a word with the right reading alone
  where the English does not, a why names a choice by what it says, never
  by its place (every choice is shuffled), and length says nothing in it
  either: the gate reads every language a learner reads (`STANDS_OUT`,
  `TOUR_LENGTH_TELL`). A text whose English, French or Spanish changes
  has its Indonesian read again in the same change, or rewritten where
  the source's sense moved: an `id` left beside a corrected `en` still
  says the old one, and no test sees it (plans 318-319 changed 4,899
  texts; the Indonesian followed them in its own pass).
- **The kanji deck is the course's and the gates'.** `datas/kanji/kanji_deck.json`
  is what each level teaches and what every kanji gate admits
  (`llm_shared.kanji_set_for_level`), so it holds the whole jōyō list
  (plan 226 added the 171 it lacked, 的・無・身・誰 among them). After any
  change to it run `python -m scripts.build_kanji_db --deck-only` (the
  database's `in_deck` and every `kanji_meanings_*.json`) and `python -m scripts.build_frequency_index
  --kanji-db` (the teaching order); a new character carries its French in
  `kanji_meanings_fr.json` where KANJIDIC2 has none, and a French
  KANJIDIC2 has wrong (誠 given 誡's « avertir ») is corrected there too:
  the file wins, as the Spanish one does (plan 319). Adding is free;
  moving a character between levels is a migration (`kanji_renames`).
- **An example sentence is corrected in the layer, not in JMdict (plan
  227).** The deck's Tatoeba sentences are read through
  `content/example_fixes.py` (`datas/vocab/example_fixes.json`): a
  correction keeps every course word the sentence showed, carries its
  `en`, `fr`, `es` and `why`, and is drafted and checked with
  `python -m scripts.vocab_examples check`. A word JMdict gives no
  sentence has two written for it (`datas/vocab/example_added.json`,
  `check-added`: its course spelling, no kanji above its level, its three
  translations), so every card shows one; a word the deck gains is written for in the same change.
  A sentence sits under the sense it uses (plan 296): JMdict files one
  whose link names no sense under the first (渡す "to ferry across"
  showed a relay's baton), so a sentence under the wrong sense is filed
  under its own in the same layer (`datas/vocab/example_senses.json`, per
  word and by the sentence shown, with the sense's gloss), drafted and
  checked with `python -m scripts.example_senses check`. A correction
  that rewrites a sentence keeps the sense it is filed under, or files it
  anew: the rewritten sentence's old move no longer matches, and
  `tests/test_example_senses.py` fails on it. A card shows only
  sentences its word is in, where the page marks it (plan 297,
  `test_every_sentence_a_card_shows_carries_its_word`): one in another
  spelling of the same word is corrected to the card's (どちら's beside
  どっち), one of another word read alike is dropped (開く under 空く),
  and a kana card whose curated row holds another word's entry before
  its own keeps its own (`vocab_extras._OWN_ENTRY`, ママ behind まま).
  The word marked is the card's, not a card read alike: written with
  the card's kanji (速い under 早い, 作る under 造る were dropped,
  `test_no_card_marks_another_cards_spelling`), read its way (一日 read
  いちにち under いちじつ), or in kana where the card's kanji is the
  usual one (値段をつける is 付ける's, not 着ける's); a card the drops
  leave bare is written for, and one whose gloss reaches a second JMdict
  entry lists its senses (`_SENSES_ALSO`, 回り's surroundings).
- **A width change is held on both sides.** A desk change keeps the phone's
  DOM unchanged (`src/deskfree.phone.test.jsx`), and the short desk
  (1280×600, the `short` lane) is checked too. A phone bug fixed gets its own
  phone test.
- **The store shells ask for what they use and name what they call.**
  The Android manifest asks for the network, notifications and, for
  Speaking (plan 371), the microphone, which no phone is refused the app
  for lacking (`required="false"`) and iOS explains in the four languages
  (`InfoPlist.strings`): a
  photo comes from the system photo picker (`PhotoChromeClient`), a shot
  from the camera app, a reminder is an inexact alarm
  (`isExactNotification: false`), and a permission a plugin brings that
  the app does not need is taken out (`tools:node="remove"`). The release
  is shrunk and renamed by R8 (`android/app/proguard-rules.pro`): a class
  reached by its name needs a keep rule, and CI runs R8 on every pull
  request. An iOS target that calls one of Apple's required-reason APIs
  (UserDefaults, file dates) names it in its `PrivacyInfo.xcprivacy`.
  `src/native.shells.test.js` holds all of it.
- **On the iPhone, Apple stands beside Google (plan 321).** App Review's
  4.8 refuses an iPhone app that offers Google alone, so every place a
  provider button is drawn maps over `providersHere()` (`lib/oauth.js`):
  Apple first, in the iOS shell only, through the system's sheet
  (`TsujiAppleSignInPlugin.swift`) and `signInWithIdToken` or
  `linkIdentity` with its token, never a redirect. A new door that offers
  Google offers Apple the same way. The sign-in's one-use code is kept as
  a grant the account's deletion revokes (`core/apple_signin.py`,
  `apple_grants`), as Apple asks; `docs/oauth.md` has the dashboards.
- **An assumption is not history (plan 224).** A card the level rule
  marked known and nobody has asked about (`SRSEngine.is_assumed`) is
  the app's guess about a self-declared level. Its first answer is a
  check (`review_log.assumed`): missed, the card starts as new, never as
  a lapse; passed, it spends nothing of the day's pace, so anything new
  that counts a card's first sighting excludes a kept check
  (`srs._NOT_A_KEPT_CHECK`). A move down gives the untouched ones from
  the new level up back as new cards (`forget_assumed`) and deletes no
  answered row; a new seeding path writes `KNOWN_STATE` or it is not
  read as an assumption. `KNOWN_STATE`'s one check of one is a
  `card_modes` count only: a learner's total of answers (the review
  total, retention, XP) reads `review_log` and its rollup, never a sum
  of `card_modes`' counters, or every assumption is an answer (plan
  300: a learner who boarded at N4 read 100% retention before answering
  once). A card's and a deck's figures read `_state_row`'s `answers`,
  which leave an untouched assumption's check out, and a check passed
  takes the virtual one's place in the row (`SRSEngine.review`), so the
  row counts what was answered; `total_reviews` still says met or new.
- **An import is an assumption the level does not give back (plans
  243, 243b).** `SRSEngine.seed_imported` writes `KNOWN_STATE`'s
  signature with the source's interval and ease and `IMPORTED_STEP` in
  `learning_step`, only over no row or an untouched assumption: its
  first answer is the same check, but `forget_assumed` (a move down)
  passes it by, and its undo (`forget_imported`) seeds the level's
  assumptions back over the holes. A source (`routes/transfer.SOURCES`:
  Anki, WaniKani, Renshuu) is read on the device and never through our
  server: Anki's file by `frontend/src/lib/anki/`, never uploaded; a
  keyed app by `frontend/src/lib/transfer/`, straight from its own API
  with the learner's key, which goes nowhere else and is never stored.
  Only the chosen notes, cut to their short Japanese fields, and their
  strongest card's schedule reach `/api/transfer`, and
  `tests/test_transfer.py` holds the two sides' bounds and sources
  equal. A new source is a reader in `lib/transfer/` that returns
  `kindCollection`'s shape, a `SOURCES` entry on both sides and a value
  of `transfer_import.source` in `events.VALUES` and `track.js`. A new
  learner is offered it once on Today (`TransferSheet`), after their
  first answer, never before it (`routes/transfer.offer_open`), while
  `transferOffer` says so (`transfer_offered_at`).
- **The boot asks for the screen first (2026-10-18).** The API runs a
  learner's requests six at a time (`core/concurrency.py`), so whatever
  is mounted for the whole session -- a sheet, a store, the chrome --
  reads nothing while it draws nothing: a closed `RunOutSheet` asking for
  `/api/today` put the day's queue ahead of the first ride's card. A
  store's fetch shares the one in flight (`stores/remote.js`,
  `profileSummary`'s `fetchIfStale`).
- **A gate is drawn on its first frame (plan 292).** What Today and
  the four other gates open on is asked before they are opened, by
  `lib/warm.js`: Today by the first ride once its sentence is up
  (`warmToday`), the others by Today once the day has come, once a
  visit, two at a time when idle (`warmGates`), never ahead of the
  screen in front of the learner. A gate reads a store, or asks for
  itself, keeps the answer (`keepCachedJson`) and draws the last one
  kept (`lastCachedJson`) while it asks again, never a spinner over an
  answer in hand. A new gate, or a new request one opens on, goes in
  `GATE_PATHS` and `warmGates` in the same change. A tab tap lights its
  gate at once and moves a frame later (`TabBar`): the router renders
  as a transition, but nothing paints until it commits. What a gate
  builds at great cost is kept between visits, not rebuilt: Today's
  print layers are put back as they stood, their loops paused while
  away (`TodayPrint`). A page of cards taller than the screen leaves
  the ones below the fold unlaid (`content-visibility: auto`), each
  standing in at its own content height written from its tokens (the
  Dictionary's `.dict-entry-card`, the desk's `.desk-word`), so nothing moves when one is drawn;
  and React draws a screenful of them first, the rest a frame later as
  unseen places of the same size (`useScreenfulFirst`).
  Measure a switch on the production build at phone width with the
  CPU slowed 4×, before and after.
- **Today's print stays in the compositor's budget (2026-12-02).**
  Every moving part of a print is a texture a phone keeps; past five
  frames of them a WebView drops tiles and the whole of Today flickers
  (the winter's evening snow did, from the night the season turned, with
  no deploy behind it). `liftPrint.budget.browser.test.js` holds every
  print of the year to it; a crowd is drawn on few dense boxes
  (`scripts/today-print/README.md`). Dream lake's train did it again
  (2026-12-26), and a first fix that measured the lake alone, by its
  layout, at a computer's density, shipped and changed nothing: measure
  the whole screen, by Chromium's own layers, at a phone's density
  (`src/screens/TodayScreen.textures.phone.test.jsx`, which holds Today in
  Dream lake to it; `DreamLake.browser.test.jsx` the lake at the desk
  too). Any layer that comes near in a perspective is drawn again as large
  as it is ever seen, a screen or two for a car, but for one that is a
  single picture and nothing else (no background, mask, border or
  radius), laid out with no more points than its file has and in the
  file's proportions: that one costs its file's size wherever it is. So a
  picture there is laid out at half or less and drawn up by `scale`, and
  its file is cut to the size it is seen at (`scripts/dream-lake/fit.py`).
  A layer hidden by an animated opacity still costs all it is: it is moved
  far aside while it is not wanted and back a second before it is
  (`dreamTrain.js`, `AWAY`). What turns
  or glides is a box, never an `<svg>`: Chromium moves an `<svg>` on the
  main thread, and the lake's mills and gulls had the page handed over at
  every frame, its layers kept twice (the train's cars lost their sides on
  a phone, 2026-12-26). Measure with the train running, never held still.
  What moves behind a
  screen moves by a transform or an opacity, never by a script's frame,
  stands still under reduced motion, and stops on a stage, where a card is
  being read.
- **No browser translates the app (2026-11-25).** `index.html` carries
  `translate="no"` and Google's `notranslate`: a translated page swaps
  React's text nodes for `<font>`, and the next change of text threw
  `removeChild` and blanked the whole app on every card turned.
  `lib/domGuard.js`, run before the first render, keeps React standing
  when an extension rewrites the page anyway; `src/notranslate.test.js`
  holds both. A new document that mounts React carries the same.
- **Nothing moves by top or left (2026-10-18).** A highlight or a note
  that glides between anchors is placed by a transform (`guide/Spot.jsx`),
  and one that moves to a new anchor is a new element (`guide/Callout.jsx`'s
  key): a glide of top/left is a layout shift on every frame, and a first
  ride read CLS 1.3 from the ride's own notes. A tap that changes the
  screen renders it as a transition (`BoardingFlow`'s `go()`), so the tap
  paints before the screen does.
- **Sound wakes on a lift, and on every one (2026-10-25).** A browser
  lets a page play on a key, a mouse button going down or a finger
  lifting (touchend, click), never on a finger landing:
  `lib/audio/context.js` makes the AudioContext on the first of those
  and wakes it on every later one, `interrupted` (Safari's, after a call
  or a locked screen) as well as `suspended`. A sound asked for from a
  finger's pointerdown is silent on a phone until it lifts, and a fade
  that waits on `resume()` can wait for good (the lake's did): schedule
  it on the audio clock instead. On iOS the session is `playback`, the
  owner's choice: sound plays through the silent switch, and pauses
  another app's music while it does. A word or line is said through
  `lib/audio/speech.js`, whose turn is what lets a stop reach a clip
  still on its way and keeps the app's own cancels from reading as a
  device that failed.
- **No sound leaves clipped, and none is asked for at the last moment
  (2026-12-26).** The context is made with `latencyHint: 'balanced'`
  (`lib/audio/context.js`): the default is an Android phone's smallest
  buffer, 3 ms, and every busier moment of the page was a hole in the
  voice. The output stage (`mixer.js`) ends in a ceiling after its
  limiter, since the browser's compressor lets a loud clip past full
  scale by itself; a change to its figures, to a trim or to `MAX_VOLUME`
  is held by `mixer.browser.test.js`, rendered at every slider's top.
- **The placement test is replayed from its seed (plan 224).** The climb
  (`study/placement.walk`) keeps nothing between two answers: it is
  rebuilt from the seed at each one, in whatever process answers it. So
  every builder it calls is a pure function of (seed, content) across
  processes -- a set, or anything built by iterating one, is sorted
  before a seeded random touches it (`tests/test_placement.py` builds
  the climb under two hash seeds).
- **The card's name is not the handle (plan 247).** `user_profiles.card_name`
  is the first name a learner's own card prints: any script, up to 24
  characters (`routes/profile.clean_card_name`), `''` for none and NULL
  for never asked, which prints the username as before. The username
  stays the public handle (番付, the library), unique and in Latin
  letters. Whatever prints the holder of a learner's own card or gate
  reads `holderName` (`domain/passCard.js`); whatever another learner
  can see prints the username, never the card's name. The two start
  alike (plan 247b): a learner's first boarding makes the username the
  Latin letters of the name if nobody holds them (in any case), the name
  and the first number free if somebody does (Tifa, Tifa2;
  `routes/profile.claim_handle`, `handle_from_name`). Only over the
  handle the app drew, and only once: a name with no Latin letters, a
  handle the learner chose, a replay or a later rename of the card leaves
  the username where it is, as it is on the 番付 and under every
  published deck. Accounts that boarded before it are brought in line by
  `scripts/migrate_handles.py`, once, by hand.

- **A new feature is told once, to whoever met the app without it
  (plan 287).** An announcement over Today is a `user_profiles` column
  stamped by `POST /api/onboarding/news/{item}` (`onboarding.NEWS`, a
  closed set) whichever way its sheet is shut, and the profile says
  whether to show it (`duelsNews`), only to a learner who met the screen
  before the feature did. Whatever teaches it to a new learner (Today's
  guide shows the duels' key) stamps it too, so nobody is told twice,
  and it waits its turn in Today's queue of sheets.

- **The style is the account's, and is a look and its sounds (plan 360).**
  `station` (the default, no attribute) or `dream`, asked by the boarding's
  first question and in Réglages › Affichage, kept as the interface language
  is (below): `user_profiles.ui_skin` and localStorage `jp-skin`, written by
  the learner's own pick alone (`stores/skin.js`: `rememberSkin` keeps it,
  `previewSkin` only draws it, `syncSkin` settles the two at boot), and put
  on before the first paint by `index.html`'s script. The styles are named in
  four places held equal by tests: `domain/skin.js`, `routes/profile.UI_SKINS`,
  `events.VALUES` and `track.js`. A sound added to the palette
  (`lib/audio/recipes.js`) gets its Dream lake voice in `recipesDream.js`, or
  its reason to keep the station's (`voicesDream.test.js`); a face or a
  picture of the style is fetched only by who wears it, never precached
  (`pwa.workbox.js`). A test that walks the boarding passes its first question
  with `testing/boardingStyle.pastStyle()`.

- **A public address is a promise, and a public page has something to read
  (plan 365).** The reference (`frontend/reference/`: a page per grammar
  point and per N5-N4 kanji, the JLPT lists, the kana charts, in four
  languages) is written by the web build from the content, never committed
  and never typed by hand. A grammar point's slug in
  `reference/points.json` never changes: a renamed pattern moves its line
  and keeps its slug, a point or kanji that leaves the course leaves a
  permanent redirect in `vercel.json`, and a new point brings its romaji
  and its slug in the same change. A change to `content/grammar/*.json` or
  the kanji deck reruns `python -m scripts.reference_bank`
  (`tests/test_reference_bank.py`). No page is made to rank alone: a new
  kind of page, or a new group of an old one, opens on the figures of
  `docs/seo/plan.md`, "The waves", and one with nothing of ours on it is
  not made. The app's own document is `noindex`, and an address under a
  language with no page is a 404. `src/reference.test.js` reads every page
  as a crawler does.
- **The interface language is the account's, and only the learner moves it.**
  A choice made in Réglages › Affichage is kept in `user_profiles.ui_lang`
  (NULL = never chosen: French on a French device, Spanish on a Spanish one,
  Spain's on one set to Spain, English otherwise) as well as in
  localStorage `lang`, which stays because the first paint reads it
  synchronously. `lib/langChoice.js` writes both (`rememberLang`) and, at
  boot, copies the account's answer onto the device (`syncLang`, from
  App.jsx) or carries a choice only the device holds up. A browser forgets
  (Safari's storage cap, a WebView purge, a second device) and English
  learners were switched back to French; nothing may write `lang` but the
  learner's click, and no default may be saved as if it were a choice.

## Commands

### Backend (`backend/`)
```bash
cp .env.example .env          # then fill in DATABASE_URL / DEV_USER_ID
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
pytest                        # run all tests
pytest -n auto --dist loadfile            # the same as CI runs it, a worker per core (pip install pytest-xdist)
pytest tests/test_scheduler.py            # single file
pytest tests/test_scheduler.py::test_name # single test
```

### Speech — the voice engine (plan 121, ADR 0019)

Every voice the server makes (exam listening, dictation, the `/api/tts` card
readings) and the kana deck's clips come from a **self-hosted VOICEVOX Nemo
engine**, reached over HTTP by `study/voice_engine.py`. On Render it is the
`voicevox-nemo` private service in `render.yaml`, in Frankfurt beside the
backend, and the backend's `VOICEVOX_URL` is its internal address
(`host:port`). Locally, run the same image and
set `VOICEVOX_URL=http://localhost:50121` in `backend/.env`:

```bash
docker run -d --name voicevox-nemo -p 127.0.0.1:50121:50121 voicevox/voicevox_nemo_engine:cpu-0.23.0
```

Port **50121**, not VOICEVOX's usual 50021. Without an engine nothing breaks:
listening sections are skipped (before any model call is paid for), dictation
and `/api/tts` answer 503, and the tests never need one.

The licence's one condition is the credit **"VOICEVOX Nemo"** (Credits page
and `THIRD_PARTY_NOTICES.md`). It also **forbids using the audio for machine
learning**: never publish a generated clip as, or feed it into, a dataset.

**Changing the voice is a code change, not an env var**: edit
`voice_engine.DEFAULT_VOICES` (plan 121b, the owner's choice: slot 0, the
reader of words, dictation and lone kana, is 女声6; 1 and 2 are dialogue
speakers A, a woman, 女声6, and B, a man, 男声1; 3 is the exam narrator,
女声1) or a voice's pace in `VOICE_TEMPO` (男声1 speaks at 0.9), and bump
`VOICE_REV` in `voice_engine.py` **and** `lib/audio/speech.js`
(`tests/test_kana_audio.py` holds them equal). A clip made before the current
revision is never served; it is remade in place, under the name
`dictation_log`/`exam_papers` already store. Then run `revoice_audio`
(below) so nobody waits for it, and `build_melodies`, whose file says how
high that voice says each line (`tests/test_melody.py` fails until it is
made again).

```bash
python -m scripts.audition_voices                 # every voice, as a sample file each
python -m scripts.audition_voices --roles 女声6,女声6,男声1,女声1  # one exam item: reader,A,B,narrator
python -m scripts.audition_voices --tempo 男声1   # one voice at four speeds, for VOICE_TEMPO
python -m scripts.build_melodies                  # shadowing's melodies, on the engine: --check reports (plan 372)
python -m scripts.respoken                        # the lines whose reading aloud moved, on the engine: --write names their clips (plan 373)
python -m scripts.build_kana_audio --check        # kana clips missing, stray, off-spec or unsourced
python -m scripts.build_kana_audio --force        # remake frontend/public/sounds/kanas/ on the engine
python -m scripts.build_kana_audio --from-bank datas/kana_source/ritsu/strong --pitch A3 --credit namine-ritsu --force
```

The kana clips are committed, and `kanas/sources.json` records which voice
made each one, as its row id in `domain/attributions.js`;
`tests/test_kana_audio.py` fails on a voice without its Credits row and
`THIRD_PARTY_NOTICES.md` section. The deck is cut from a recorded voice,
波音リツ's UTAU bank 強連続音 Ver1.5.1 at A3 (plan 121c, ADR 0020,
`scripts/kana_bank.py`), whose terms ask for no credit, report or
permission (the app credits him anyway). The owner chose it by ear, as
"good for now": a better kana voice is a known follow-up. To remake it,
unzip `https://www.canon-voice.com/voice/r73_strong_ren0151.zip` (names in
Shift_JIS) under `backend/datas/kana_source/ritsu/strong/`, which is
gitignored, and run the `--from-bank … --pitch A3` line above; a trial
set for listening goes to `--out datas/kana_source/trial-…`. A remade set
needs a new `KANA_REV` in `lib/audio/playback.js` (`ritsu1` now), or
returning learners keep the old one for a year.

**The server's voice is heard first (plan 358, ADR 0024).** What the app
teaches is said by the server's clip on every device, and by the device's
own voice only where the clip fails or is late (`lib/audio/speech.js`).
What a learner wrote (a line in the analyser, a card of their own deck) is
said by the device first and passes `own`, so it is not sent for a clip.
A word is always asked for with its kanji (`speakJapanese(card.kana,
spokenAs(card))`, `/api/tts/word`): its pitch accent is read from
the kanji and its reading from the kana, or 橋 is said as 箸.

The one optional warm-up, and it needs no database:

```bash
python -m scripts.build_dictation_audio --check   # what is missing
python -m scripts.build_dictation_audio           # synthesize it
python -m scripts.build_grammar_audio --tours     # the grammar tours' scenes (plan 187d)
python -m scripts.prewarm_word_audio               # the card readings, N5-N3: report only (plan 209)
python -m scripts.prewarm_word_audio --yes         # ... and make the missing ones
python -m scripts.prewarm_all_audio                # everything above, N5-N1, conversation too: report (plan 235)
python -m scripts.prewarm_all_audio --yes          # ... and make it (--part, --level to narrow)
```

`prewarm_all_audio` gathers the three warm-ups into one run over every
line the app can say, at every level: the card readings (`words`),
dictation, the catalogue's examples, the reading bank's sentences
(`reading`), the tours and the 会話 bank (`conversation`). All of it is about 19,800 clips and 19 hours on the
engine at Starter. The words, N5 to N1, fit their store's cap, and
the grammar store (examples, tours, conversation) fits its 500 MB; it
still makes the examples first, so if the store ever filled, the
conversation lines, made last, would be the last it evicted.

The grammar tours (plan 187d) speak through `GET /api/grammar/audio`,
which voices only lines the catalogue says, by who says them: the reader
for an example, a twist, a reading-bank sentence or a Tatoeba sentence
the French layer holds (reading practice's voice; the deck words' Tatoeba sentences are prewarmed only by
`prewarm_all_audio --part tatoeba`, ~10,000 clips and twelve hours, and
a pool word's are made on request), speaker A for the other person in a scene and
B for the learner. `build_grammar_audio` makes them ahead of the first
learner, as `build_dictation_audio` does for dictation; without it each
line is made on the request that wants it. Without `--tours` it also
voices every example sentence in the catalogue (~2,400 lines).
A new sentence a card or a tour says out loud joins
`grammar_audio.catalog()` and a part of `prewarm_all_audio` in the same
change: one left out is a 404, said by whatever voice the device has or
by nothing (2026-12-26: every Choisir question and Construire's scene
lines were).

`prewarm_word_audio` does the same for the `/api/tts` card readings (plan
209): the first reading of every vocab and kanji entry at the levels asked
for, a word's with its kanji, N5 to N3 by default, which is what a card
sends. That is about 3,400
clips, two hours on the voice service at Starter and
about 34 MB of the 100 MB the word store is capped at. It reports and
makes nothing without `--yes`, resumes where an interrupted run stopped,
and stops after five failures in a row, so run it from the backend's
Render Shell in a quiet hour. Run it again after any change of voice:
`revoice_audio` deletes the word clips.

書取 (dictation, `/practice/dictation`) plays a clip per line of
`content/listening_clips.py`. Nothing depends on having run this — a missing
clip is synthesized on the request that wants it, and again by
`study/exam_audio_repair.py` if the file is later lost — but the first learner
of the day otherwise waits for five syntheses on the voice engine before the
screen can show anything. Running it twice costs nothing: a clip the current
voice already made is skipped without a call to the engine.

**Changing `study/dictation.RATE` renames every clip in the collection**, and
deliberately: the speaking rate is part of the audio's content key, so a clip
read at a new speed is a new file. The old ones become garbage the next run of
`prune`-nothing will collect — delete `datas/exam_audio/*.mp3` (or the mounted
`EXAM_AUDIO_DIR`) by hand after such a change, then re-run the script.
Local Postgres (schema is `backend/srs/data_structure.sql` — a reference snapshot kept honest by `backend/tests/test_schema_declared.py`; the real source of truth is each module's own `CREATE TABLE IF NOT EXISTS` self-migration, run at import time):
```bash
docker run -d --name jp-db -e POSTGRES_PASSWORD=dev -p 5432:5432 postgres:16
docker exec -i jp-db psql -U postgres -c "CREATE DATABASE jp;"
docker exec -i jp-db psql -U postgres -d jp < backend/srs/data_structure.sql
```

### Database maintenance

Five operator scripts, none of them on the request path (six with
`prune_withdrawn`). **All of them report and change nothing without `--yes`**,
so the first run of any of them is safe:

```bash
cd backend
python -m scripts.purge_orphans        # rows whose Supabase auth user is gone
python -m scripts.compact_review_log   # roll old review rows up, then trim (--yes needs --drop-history, plan 354)
python -m scripts.compact_events       # same, for the 足跡 trail (event_log)
python -m scripts.prune_logs           # cap the logs nothing reads past a point
python -m scripts.prune_withdrawn      # decks an author deleted, past their grace
python -m scripts.drop_legacy_tables   # tables a removed feature left behind
```

These are read-only and need no flag, so they are safe to run at any time
(`read_feedback` writes only a message's status, and only the ids named
after `--seen`, `--done`, `--drop` or `--reopen`):

```bash
python -m scripts.weekly_digest        # the four numbers, as markdown
python -m scripts.read_feedback        # what learners wrote to us (plan 222), the open ones by kind (plan 278)
python -m scripts.read_feedback --id 412   # one message; --done 412 marks it handled
python -m scripts.discord_bell         # the Discord bell's webhook and forum tags: report; --yes creates the tags, --test rings
python -m scripts.read_reports         # the duels' reports, who reported whom (plan 279)
python -m scripts.learner_trail <user_id>  # one learner's visits, where they left, and why it may have been (plan 249)
```

`learner_trail` merges the 足跡 trail with the study tables onto one
clock, visit by visit, and names the patterns that have cost learners
before (a boarding left, the first ride begun again, a dead-end sheet,
a failed request, a slow page, no first answer). It never reads a text
column a learner wrote into and reads nobody who objected
(`analytics_off`); run it by hand, never from a workflow.

Two others fill a shared cache ahead of demand rather than maintaining
one. Neither is required — both caches fill themselves from real traffic
— and both cost model calls, so both report first:

```bash
python -m scripts.prewarm_phrase_cache --dry-run        # the ~520 curated sentences
python -m scripts.prewarm_comprehension_pool --dry-run  # exercises per (level, lang)
python -m scripts.prewarm_exam_papers --dry-run         # one paper per exam id
```

None of the three is what makes a fresh deploy usable: the comprehension
pool is never empty, because `content/comprehension/*.json` (plan 111,
thirty hand-written exercises per level since plan 259, sixty at N4
and eighty at N5 since plan 298 (N5 has eighty-one), in each of the
app's languages (Spanish since plan 302),
held to the same checks as a model answer by
`tests/test_comprehension_seed.py`, and served before any generated one) is
upserted into `comprehension_pool` when `routes/reading.py` is imported,
keyed on `seed_key` so a corrected seed updates its row. The prewarm
scripts grow the pools past that floor; `prewarm_comprehension_pool`
reports the seeded and the generated rows apart. Exam papers have
seeds too (plan 228): `content/exam_seed/<exam_id>.json`, ten papers
per exam id (kind × level), stored into `exam_papers` as ordinary
revisions of the current `generator_version` when `routes/exams.py` is
imported (`study/exam_seed.py`, keyed on `seed_key`; a changed seed
rewrites its row while nobody has sat it, and otherwise retires that
revision and is stored as a new one). They are made by the generators
themselves, with the model's replies written by Claude rather than
bought: `scripts/exam_seed.py` replays an exam id's generator with every
model call answered from a file, so a seed passes every check a
generated paper does, and `tests/test_exam_seed.py` holds each exam id
to ten complete papers whose choices' length says nothing. **A bump of
an exam id's `generator_version` retires its seeds with its papers**:
the test fails until they are rebuilt.

```bash
cd backend
python -m scripts.exam_seed status                # seeds per exam id
python -m scripts.exam_seed run n4-grammar-01     # replay; prints the next prompt to answer
python -m scripts.exam_seed check n4-grammar-01   # what the test holds the file to
```

No seed ships its audio: a listening question's `audioSrc` names the
clip of its own script, made on first request
(`study/exam_audio_repair.py`); `python -m scripts.revoice_audio --yes`
makes them all ahead of the first learner.

Three are one-shots, each run once after a deploy that changed the ids a
content set serves — `content/grammar/renames.py` for grammar points,
`content/vocab_renames.py` for vocab entries, `content/kanji_renames.py`
for kanji (plan 112, the 23 characters the deck taught at two levels).
Each renames the learner's card rows to the new ids, merges on collision,
and leaves anything it does not recognise in place and reported. Vocab
alone can also **retire** an id that has no card to move to
(`vocab_renames.RETIRED`, the N5 より、ほう). It drops the schedule
(`cards`, `card_modes`) and the deck rows, pins and favourites that name
the card, and keeps `review_log` and `card_first_review`, so no figure
summed over them moves. Grammar's `RETIRED` only reports.

```bash
python -m scripts.migrate_grammar_ids  # report; --yes to apply, --user to scope
python -m scripts.migrate_vocab_ids    # report; --yes to apply, --user to scope
python -m scripts.migrate_kanji_ids    # report; --yes to apply, --user to scope
python -m scripts.migrate_pool_cards   # same, for a pool card whose word the deck now teaches
python -m scripts.migrate_grammar_ladder  # plan 187e: each studied point onto the ladder
```

The last is run once, after the deploy that carries the grammar ladder
(plan 187e), which makes `grammar.ladder` grammar's primary track: it
writes each studied point a ladder row with the schedule of its best
grammar mode and folds the old `grammar.flashcard.f2b` row (Today's main
lane before it) into it. Until it runs, Today deals already-studied points
as new on the ladder. **After any change to `content/grammar/*.json`, run
`python -m scripts.build_ladder_flags`**: `content/grammar/ladder.json`
writes down which points Construire (`grammar.build`, typed since plan 194)
and write can be asked on, and
`tests/test_grammar_ladder.py` fails while it disagrees.

The fourth reads `datas/vocab/pool_moves.json`, which
`scripts/prune_pool_overlap.py` appends to for every pool row it takes
out (plan 110b): a learner who studied 母 from the pool before it was an
N5 card keeps that history on the N5 card.

One more one-shot, run once after the deploy that carries plan 097's
columns (`user_profiles.tutorial_at`, `guided`) and before the frontend that
reads them: it stamps the first ride as seen on every account that boarded
before the ride existed, so nobody with three thousand reviews is shown
how to flip a card. Same shape as the others — reports first.

```bash
python -m scripts.backfill_first_ride  # report; --yes to apply, --user to scope
```

And one after the deploy that carries plan 247b: it gives every account that
boarded before it the username its card name spells (the name if nobody holds
it, then Tifa2, Tifa3), oldest account first, over the handles the app drew
only. A username is public (the 番付, the author of every published deck), and
those learners typed the name for their card, so read the report before
`--yes`: it is the run, rolled back, and the old handle is kept nowhere.

```bash
python -m scripts.migrate_handles      # report; --yes to apply, --user to scope (repeatable)
```

And one after the deploy that carries plan 300: a check passed before it
counted on top of the level rule's virtual one, so those cards read 2 of
2 for one answer. It sets every row that is exactly one check of one over
its logged history to the log's count, and leaves alone a row whose
history was folded into the rollup.

```bash
python -m scripts.recount_known_checks  # report; --yes to apply, --user to scope
```

And one after the deploy that carries plan 320, which moved the OCR and
comprehension ceilings onto `core/daily_limit.py`: it folds the rows of
their old tables (`ocr_usage`, `comprehension_usage`) into `daily_usage`
as `ocr` and `comprehension`, adding a day counted in both, and drops
the two tables, which nothing reads or erases any more.

```bash
python -m scripts.migrate_daily_usage  # report (the run, rolled back); --yes to apply
```

And one after the deploy that carries plan 322, which takes whole YouTube
videos off the analyser's shelf and into the public library: without it a
video a learner fetched before is on neither. It adds the oldest ready,
whole, link-fetched session of each video the library lacks, with no kind
(a model sorts a video as it is next opened, so the script spends nothing).

```bash
python -m scripts.backfill_video_library  # report; --yes to apply
```

And one after any deploy that changes the voice (plan 121 did, from edge-tts
to VOICEVOX Nemo). Run it from the backend's Render Shell, since it needs the
database and the disk the clips live on. It remakes every dictation clip and
every clip a stored paper refers to, in place and in the current voice. Then
it deletes the clips that cannot be remade: stale files only, never one the
current voice made. A second run resumes where the first stopped.

```bash
python -m scripts.revoice_audio        # report; --yes to remake and delete
```

A vocab card id is `vocab_{level}_{kanji}_{kana}`, so **correcting either
surface field of a deck entry orphans its SRS rows** — and the deck key
`"{kanji}::{kana}"` that `frequency_overrides.item_key` stores along with
them. Plan 091 corrected 34 entries and `migrate_vocab_ids.py` is what
carries the progress across; a future deck correction needs its own entries
in `vocab_renames.MOVES` for the same reason, or, for residue that was
never a word and has no card to fold into, one in `vocab_renames.RETIRED`
with its reason. **After any deck change, run
`python -m scripts.audit_vocab_deck --write-snapshot`,
`python -m scripts.placement_report --rebuild-order --write-lists` (two
runs; each flag is its own) and, for an added
word, `python -m scripts.prune_pool_overlap --yes`** (the JMdict pool is
"everything not in the deck"; this takes the new word's pool row out,
senses moved to `curated_senses`, ids untouched — never rebuild the pool
from another JMdict edition, a pool card's id is its row's position in
the export) and commit `datas/vocab/vocab_served.json`,
`vocab_frequency.json` and `vocab_jmdict.sqlite3` with it: `tests/test_vocab_deck.py` fails
on an id that left the deck without a `MOVES` line, and on a served id
the snapshot has not seen.

The French layer over JMdict (plan 215, `content/jmdict_fr.py`) is its
own small SQLite file, `datas/vocab/jmdict_fr.sqlite3`: the French of the
deck's dictionary senses, of the Tatoeba sentences the dictionary and
reading/translation practice serve, and a one-line gloss for the ~20k
commonest pool words and for every compound of the deck's nouns JMdict
holds, which is what lets the breakdown fold it (plan 280). It sits
beside `vocab_jmdict.sqlite3` rather than in it, so a correction never
re-commits the 76 MB pool. The Spanish layer (plan 302) is the same, in
`datas/vocab/jmdict_es.sqlite3`: every line the French one has, its
senses, its sentences and its pool lines. To correct a
line, dump it to JSON, edit, rebuild (the JSON is gitignored):

```bash
python -m scripts.build_jmdict_fr --export   # -> datas/vocab/fr_source/
python -m scripts.build_jmdict_fr            # -> datas/vocab/jmdict_fr.sqlite3
python -m scripts.build_jmdict_fr --lang es --export  # -> datas/vocab/es_source/
python -m scripts.build_jmdict_fr --lang es           # -> datas/vocab/jmdict_es.sqlite3
python -m scripts.build_kanji_db --lang fr      # kanji_meanings_fr.json into kanji.sqlite3
python -m scripts.build_kanji_db --lang es      # kanji_meanings_es.json into kanji.sqlite3 (plan 302); any LANG (plan 312)
python -m scripts.language_coverage --lang es   # what reads a language, and what still reads English (plan 312)
```

Two things are worth knowing before reaching for any of them:

- **`review_log` is not an audit log.** Lifetime XP, the level, total reviews,
  the streak, the 番付 standing and the daily-new budget are every one of them
  a `SUM`/`COUNT`/`MIN` over that table — there is no other copy. A plain
  `DELETE ... WHERE reviewed_at < ...` is therefore a partial account reset,
  not a retention policy. `compact_review_log.py` is the way to bound it: it
  folds the rows into `review_daily` / `card_first_review` (declared in
  `data_structure.sql`) *before* deleting them, and `srs.py`'s readers add the
  two halves back together, so no figure the learner sees moves. Those tables
  being empty is exactly today's behaviour, so nothing changes until the
  script is run.
- **`review_log` is the scheduler's training data, and is kept whole (plan
  354).** A recall model learns from each learner's answers card by card,
  which the rollup does not keep, so no workflow compacts or trims
  `review_log`, and `compact_review_log --yes` is refused without
  `--drop-history`. At about 400 bytes a row with its indexes it grows
  some 400 MB a year at the winter of 2026's pace, on a Pro project: if
  disk ever matters more, the rows go to an archive table before any
  delete (plan 354's option B), never into the rollup alone.
- **Deleting a user outside the app does not delete their data.** Nothing can
  foreign-key to `auth.users` here — the card tables scope rows by a
  `"{user_id}:{card_id}"` string prefix rather than a column — so a deletion
  from the Supabase dashboard leaves every app row standing.
  `DELETE /api/account` is the path that erases properly; `purge_orphans.py`
  is the repair for deletions that bypassed it. See
  `docs/adr/0010-learner-rows-are-reconciled-with-auth-not-cascaded-from-it.md`.

- **A withdrawn deck is not a deleted one yet.** Deleting a deck other
  learners follow does not delete it: `routes/decks.delete_deck` sets
  `withdrawn_at` instead, so the deck leaves the author's shelf and their deck
  limit but stays readable for its followers, who are shown a warning and can
  take a copy. `prune_withdrawn.py` is what finally collects it. Without that
  script the grace period is not a grace period — it is content an author asked
  to delete, kept forever because somebody once followed it. See
  `docs/adr/0014-a-published-deck-is-a-link-not-a-copy.md`.

`prune_logs`, `compact_events` and `prune_withdrawn` also
run weekly from `.github/workflows/db-maintenance.yml` (and on demand — the workflow's Run
button defaults to a dry run). It needs a `DATABASE_URL` repo secret, set to
Supabase's **session**-mode pooler URI on port 5432: the transaction pooler
(6543) cannot hold `compact_events`' rollup and delete in one transaction. The
other three scripts are deliberately not scheduled — `compact_review_log`
deletes the training history (above), dropping tables is a one-shot, and
`purge_orphans` needs the Supabase service key, which is too broad a secret to
park in CI for an occasional job.

For a one-time cleanup with nothing to install,
`backend/scripts/sql/cleanup_orphans_and_legacy.sql` does the orphan purge and
the legacy-table drop in the Supabase SQL Editor. It can find orphans by
joining `auth.users` directly, which `purge_orphans.py` cannot — the editor
runs as `postgres`, whereas the app's role is not assumed to see the `auth`
schema. It reports before it deletes, skips tables that do not exist yet, and
is a one-shot, so it cannot drift from the scripts.

### Analytics (足跡)

Behaviour is recorded **first-party or not at all** — there is no third-party
SDK, and `frontend/public/privacy.html`'s "No advertising, no trackers, no sale
of data" is a promise the design keeps rather than a line to amend. See
`docs/adr/0012`, and `docs/adr/0022` for what plan 218 added (time, every
run, visit context, feature counts) and the CNIL consent-exempt frame the
whole trail stays inside: first-party, one purpose, coarse classes and no
fingerprint, an objection honoured everywhere, 25 months at most. Anything
that would need consent (replay, heatmaps, a third-party SDK) is out.

Three rules matter more than the rest:

- **Never record anything a learner typed.** Not a dictation answer, not an
  analysed sentence, not a deck or theme name. `backend/core/events.py` holds a
  closed set of event names, each with the property keys it may carry, and
  applies it to whatever a browser posts. `frontend/src/lib/track.js` mirrors
  that set, and `backend/tests/test_events.py` fails if the two drift. Since
  plan 218 the VALUES are closed too: a string-valued key is either listed in
  `events.VALUES` (mirrored in `track.js`, held equal by the same test), a
  `route` or `path` (held to a pattern's shape), or it is a design question —
  never a free string.
- **Never store a pathname.** `/learn/vocab/theme/animaux/…` names a theme the
  learner chose and `/learn/decks/:deck_id` a deck they named.
  `frontend/src/lib/routePattern.js` reduces a path to the route App.jsx
  declared, and a path matching none is not recorded at all. Adding a screen
  means adding its pattern to `ROUTES` there — a node-lane test fails otherwise.
- **Never store an API path either.** `/api/decks/<id>` carries what a
  learner named. `lib/apiTrail.js` records a failed request (`api_error`:
  a 5xx or no answer, never a 4xx the endpoint meant) as its area alone,
  `/api/decks`, through `apiArea` in `lib/routePattern.js`.

Since plan 218, too:

- **Time is engaged time.** A duration a screen, a run or a step reports
  comes from `lib/dwell.js` (hidden tabs do not count), never wall-clock.
  Screen time is `lib/screenTrail.js`'s, sent on leaving; a run's is the
  tally's (`stores/runTally.js` → `lib/runTrail.js`), which every run,
  practice included, already goes through — a new run screen that calls
  `startTally` is counted without knowing it.
- **A small feature is counted, not logged.** `countUse(feature, action)`
  from `lib/screenTrail.js` adds to the screen's tally and sends one
  `feature_use` per pair when the screen is left; add the pair to
  `VALUES.feature_use` on both sides first.
- **The objection is the account's.** `user_profiles.analytics_off`, read
  by both write paths (`events.opted_out`); a server-side `events.record`
  needs no check of its own. Never record the switch itself.
- **Bounded.** Raw rows 30 days (`compact_events`), the once-per-account
  families a year, `event_daily` 25 months (`prune_logs`); the learner reads
  theirs at `GET /api/profile/export/trail`. A new event that should outlive
  30 days goes in `KEEP_LONG`, and in `privacy.html`'s list.
- **The dashboards are code.** Ten Metabase dashboards, each a file in
  `docs/analytics/metabase/` (`-- ==== question` blocks), built and updated
  by `python -m scripts.metabase_sync` (report, `--check`, `--yes`; needs
  `MB_API_KEY`). Change a question there, not only in Metabase's UI. Accounts
  to leave out live in the Metabase snippet `internal_users`, not in the repo.
  A screen added to `ROUTES` goes in `02-fonctionnalites.sql`'s list too (a
  node-lane test holds them equal), an event added to `EVENTS` gets a
  question that reads it (`tests/test_metabase_sync.py`, or a reason in its
  `UNREAD`), and a new model feature's daily cap goes in
  `08-ia-plafonds.sql`'s `caps` list.

Call `track(name, props)` from `lib/track.js`; never `fetch` an analytics
endpoint from a screen. `track` also stamps each event with the visit's random
session id (`event_log.sid`, shape-checked by `events.clean_sid`, never a
property) and opens a visit with `session_start`. Reading the data: `scripts/weekly_digest.py` (weekly,
from `.github/workflows/weekly-digest.yml`, into the run's step summary:
boarding, return, who is active (DAU/WAU/MAU), sessions (length, screens, a day), the boot, the fare gate, the
offer door by door, the ride and guides, runs by kind and level, failed
requests and the install prompt; `tests/test_weekly_digest.py` reads each
back), or
Metabase/the Supabase SQL editor pointed at the same database.

### Content audit

Every gate in this repo asks whether the content is well-formed;
`check_grammar` asks whether a sentence contains its pattern and stays
inside the level's kanji, `test_listening_clips` whether the kana
transcribes the jp. **Nothing in CI asks whether what we teach is true.**
A wrong gloss passes every check and is then memorised by someone who has
no way to know better, which is why it is worth a scheduled job of its own.

A Routine ("Tsuji content audit", Tuesdays and Fridays, and run by hand
as often as the owner likes) wakes a session that takes one slice of the
taught content, tries to disprove it, and files a single GitHub issue
labelled `content-audit`. **The audit never edits content** — a wrong
correction arriving with a citation attached is worse than the original
error. `docs/content-audit/PLAYBOOK.md` is the method, including the
evidence bar and what must never be filed.

```bash
cd backend
python -m scripts.audit_claim                  # the ledger: filed, claimed, abandoned, the next free deals
python -m scripts.audit_claim --claim          # take the next free deal (opens its issue)
python -m scripts.audit_slice --deal 27 --dump # what a deal audits, and its entries, as JSON
python -m scripts.audit_slice --schedule 12    # twelve deals from the first claimed one
python -m scripts.audit_slice --on 2026-10-06  # reproduce a calendar run's slice
```

**Any number of runs can audit at once (plan 351).** The slices are
dealt in one order, the rotation's (deal n is `audit_slice.slice_for(n)`);
before deal 27 the calendar took one a Tuesday or Friday, and from it a
run claims the lowest deal no other run holds (`scripts/audit_claim.py`).
The claim is the run's own issue, opened at once as a stub whose first
line is a marker (`<!-- content-audit deal=27 state=claimed -->`) and
filled with the report at the end (`state=filed`): the issues are the
whole ledger, so a run that dies leaves its deal free for the next, and a
race between two runs costs a closed stub, never a slice audited twice.
An issue's first line is not edited by hand. A new area joins `JOINS` at
a deal number past the highest one taken.

The basics course (plan 186, `content/basics.json`) has a read-only
report of its own: every lesson example of a course point, with what it
asks of a learner who has met only the course so far. A reason to look,
never a gate, and the audit's to act on:

```bash
cd backend
python -m scripts.basics_report          # the examples that stray
python -m scripts.basics_report --json   # the same, as JSON
```

The reading bank (plan 192) has one too: per level, its rows, the points
covered and the words and kanji of the level it uses, each row's level
words and problems, and candidate rows run through every rule with their
furigana, romaji, detected points and tagged words:

```bash
cd backend
python -m scripts.reading_bank_report               # the figures, per level
python -m scripts.reading_bank_report --rows N2     # each row's level words and problems
python -m scripts.reading_bank_report --check rows.json  # candidate rows, before they enter the bank
```

The comprehension seeds (plan 230) have one as well: every seed run
through the checks a model answer must pass, plus a review of what lets
a reader answer without reading (a right option far longer or more
specific than the wrong ones, an option echoing its question, a quoted
fragment the text lacks); `--draft` cuts a new text into sentences and
glossed words to correct. It imports `routes/reading`, which opens
`DATABASE_URL` and upserts the seeds, so point that at a scratch
database:

```bash
cd backend
python -m scripts.comprehension_seed_report               # every seed, and what to look at
python -m scripts.comprehension_seed_report --check new.json  # candidates, before they enter a level file
python -m scripts.comprehension_seed_report --draft new.json  # a breakdown to correct, as new.draft.json
```

The conversation bank (plan 217, `content/conversation/N5.json` … `N1.json`,
its schema and style guide in that directory's README) holds itself to
`study/conversation.problems`: every line's reading written by hand and
checked against the line, every reply's romaji against its reading, two
wrong replies a turn, and a level whose Choose length cannot answer.
Draft a scenario against it:

```bash
cd backend
python -m scripts.check_conversation            # every level; exit 1 on a problem
python -m scripts.check_conversation --level N4
```

The breakdown has one too (plan 266): every part of the app's own
sentences that says nothing -- a word row with no meaning, a particle no
point is written on -- grouped by kind, each with a sentence that shows
it. A reason to look; a gap is closed in the lookups or the detector by
counter-case:

```bash
cd backend
python -m scripts.breakdown_gaps                          # the gaps, by kind
python -m scripts.breakdown_gaps --kind silent_particle   # one kind, longer
python -m scripts.breakdown_gaps --json                   # every gap, as JSON
```

One more read-only report measures the vocab deck itself (plan 103) —
its shape, duplicates, readings, glosses, and every content word in the
taught sentences that resolves to no card, split into the present cards
the lookups miss and the real gaps. `tests/test_audit_vocab_deck.py`
holds its figures as ratchets; lower a bound when a plan lowers the
figure, never raise one. `docs/vocab-deck-review.md` is the review it
measures for.

```bash
cd backend
python -m scripts.audit_vocab_deck                # the report
python -m scripts.audit_vocab_deck --dump         # the figures and lists, as JSON
python -m scripts.audit_vocab_deck --skip-corpus  # without the tokenizer half
```

A second report puts the deck beside two outside lists (plan 109,
`datas/vocab/sources/`): cards placed above the level the community
JLPT lists give the word, list words with no card, and frequent words
(a subtitle corpus, lemmatised through the tokenizer) with no card.
Three candidate lists for the audit's slices — it changes no card. The
one thing it rewrites is `vocab_frequency.json`, the deck's keys in the
ranking's order; **after any deck change run it with
`--rebuild-order`**, since a test holds the file equal to what it would
write.

```bash
cd backend
python -m scripts.placement_report                  # the three lists, forty each
python -m scripts.placement_report --slice 2        # the next forty of each
python -m scripts.placement_report --rebuild-order  # vocab_frequency.json, in ranking order
python -m scripts.placement_report --write-lists    # placement_lists.json, for the audit's rotation
```

The slice is a pure function of the deal — grammar, vocab, sentences,
since plan 109 placement (the three candidate lists, read from
`datas/vocab/placement_lists.json`, which `placement_report --write-lists`
writes), since plan 187g tours (each grammar point's written twist and
scene) and since plan 217 conversation (the 会話 bank's scenarios) in
rotation, each area walking its own list — so `audit_slice` keeps no
ledger and no state (who took a deal is the issues', above). Read-only, no database, no `.env`, no network:
it parses the content modules with `ast` rather than importing them, so it
runs in a fresh clone (`content/listening_clips.py` needs pykakasi; this does
not). `tests/test_audit_slice.py` holds the rotation to the playbook's
promises. Vocab is the one bank too big to walk exhaustively — 7,979 entries
at 40 a run — so its slices are ordered risk-first by the disagreements with
JMdict the script can find on its own, and the `flags` it prints are a reason
to look rather than findings.

### Frontend (`frontend/`)
```bash
npm install
npm run dev       # Vite dev server, proxies /api -> localhost:8000
npm run build
npm run lint
npm test          # vitest's eight lanes in CI's three groups, one after another (scripts/test-lanes.mjs)
npm run build:native  # the Capacitor bundle (dist-native/, reads .env.native)
npm run icons     # rasterise brand/*.svg and regenerate the icon set in public/ (the mark: scripts/build-mark.py)
npm run landing   # the landing page (plan 167): public/landing/, sitemap.xml, robots.txt
npm run landing:og  # its three share cards, rendered in Chromium
npm run landing:footage  # its feature clips, filmed on a seeded learner (plan 283)
npm run landing:stills   # the same screens photographed in Dream lake, by language and hour (plan 360)
python3 scripts/today-print/build.py  # Today's print of the hour (plan 205; numpy, Pillow)
python3 scripts/ambiance/build.py     # the ambiance of the hour (plan 219; numpy, ffmpeg)
python3 scripts/sceneries/build.py    # the reading challenge's sceneries (plan 309)
node scripts/duel-music/build.mjs     # a duel's music and sounds (plan 285; Chromium, ffmpeg)
node scripts/station-art/build.mjs    # the station's views, papers and patterns (plan 369; Chromium, sharp, numpy, scipy, Pillow)
node scripts/dream-lake/build.mjs     # Dream lake's pictures (plan 360; g++, Blender's bpy, numpy, scipy, Pillow, Chromium, and what sources.py fetches)
```

Today's gate stands on a print drawn ahead of time (plan 205):
`scripts/today-print/` is its generator and writes `public/today/print/<REV>/`
and `src/components/station/print/print.json`. Never edit those by hand;
`scripts/today-print/README.md` has the modules and the rules.

The ambiance is that print heard (plan 219): a two-minute loop per
hour of the lake under Fuji, behind Today and every station page,
generated by `scripts/ambiance/` into `public/sounds/ambiant/<REV>/`
and `src/lib/audio/ambiance.json`. Same rules: never by hand, and
`scripts/ambiance/README.md` has them. Keep it sparse.

A duel's race is the one other place with music (plan 285, the owner's
pick of the canvas "C1, le son retenu"): four layers the combo turns on,
the rush and the last chord, scored to sprint-2's eighty bars and played
on the server's clock (`src/lib/audio/duel.js`), with the race's and the
result's sounds. `scripts/duel-music/` renders them in Chromium into
`public/sounds/duel/<REV>/` and `src/lib/audio/duel.json`. Same rules,
and one more: the render is not byte-deterministic, so rebuild only with
a change to the score, under a new `REV` (`scripts/duel-music/README.md`).

The landing page is the site's **`/`** (and `/en`, `/es`), and the app's front
door is **`/app`**: on the web the app's document is built as `app.html`
(`appShell.js`) so that `vercel.json` can rewrite `/` to the page, and the
page sends a signed-in learner and every sign-in's return on to `/app`
before it paints (`frontend/landing/README.md`, "`/` and the app").
**`npm run dev` and `npm run preview` route by `vercel.json` too**
(`appShell.js`'s `siteRoutes`), so locally `/` is the landing page as well:
open **`/app`** (or any app route) for the app. It is a
**static page outside `src/`** (`frontend/landing/`,
built into `public/landing/` and committed, like `public/privacy.html`):
none of the app's CSS rules or guards apply to it, so it copies the
tokens it uses (`landing/tokens.mjs`, held equal to `index.css` by
`src/landing.test.js`). **After a change under `frontend/landing/`, to a
deck it counts, to the conversation bank (its scenes are counted), or to the
sound palette (`src/lib/audio/recipes.js`, the
trims in `settings.js`), run `npm run landing`**: the same test fails on a
committed page, or demos' `voices.js`, that differs from what the build
writes. It opens in Dream lake (plan 360, `landing/dream.css`), the station
(plan 369, `landing/station.css`) in its footer's switch, and shows the app in photographs
(`public/landing/app/`): after a change to a screen they show, retake them
with `npm run landing:stills`. Its footage is uploaded to a
public Supabase Storage bucket by file name and needs no rebuild;
`frontend/landing/README.md` has the slots, the bucket and what changes
when the page goes live.

The **reference** (plan 365, `frontend/reference/`, its README) is what a
search engine finds beside the landing page: about 4,000 static pages
outside `src/`, written into the build by a Vite plugin
(`reference/plugin.mjs`) and drawn on request by `npm run dev`
(`/fr/jlpt`, `/en/grammar/te-wa-ikemasen`; restart it after a change
there). It borrows the landing page's tokens, styles and pieces.
`docs/seo/plan.md` is the search plan: the waves, the figures and the
owner's own steps.

The **carousel studio** (plans 229–229n, `frontend/carousel/`,
its README) draws what the app teaches (a reading-bank sentence, its
translation, a grammar lesson, a word, a kanji, a kana, a comprehension
passage; since plan 229m a theme's words in pictures, lookalike kanji, a
conversation to answer and a tour's trap) as a photo carousel for a
social feed, as one of its types (the guided walk, a mock exam, this or
that, build it, a top five, a conversation, kanji spelling, find the
impostor), and exports the PNGs. Since plan 231 it also draws the app
itself as 9:16 promo stories (`promo.js`), with the app's own parts
measured in the running app (`app.js`) and Today on the real print of
the hour, each story's cover and its call to action also a seven-second MP4 clip,
and since plan 281 the duels' story played whole as one clip (a real N5
paper's opening raced, the result, the Elo, the board: `bank/duel.json`);
since plan 232 the word echo (`echo.js`), a pictured word said over and
over for ten seconds by the app's reader, livelier (`carousel/voices/`, written
by `python -m scripts.carousel_voices --yes`, which needs the voice
engine: rerun it after a change of voice or of the themes); since plan 233
ten-minute 16:9 videos for YouTube (`long.js`, made by
`node carousel/long/render.mjs`: a vocabulary or kanji drill, one grammar
point whole, a quiz), voiced line by line by the app's voices and mixed
with the app's sounds (`scripts/long_video_audio.py`; no video carries
music since plan 273, the owner's call), each also a source in the studio
that previews it and gives its page and the command that makes it, and
each also a 9:16 short under a minute, as any carousel can be too
(`short.js`: its slides held and swiped, its line voiced); since plan
247 reading challenges (`challenge.js`): a comprehension text read as a
9:16 video over Today's print, going slowly up the screen as a film's
credits do, in ink on the print washed pale, or read along by the app's
reader, each word lit on the voice's own syllables; since plan 249 reply videos: the conversations
answered against a timer, six questions a video at least, every line
said, drawn since plan 249b as a chat thread in the Fiche look, a
short one scene whole and ending on the carousel's call to action,
and asking since plan 250 the 会話 station's own scenes (six turns
each, `bank/conversation.json`, every reading the bank's own kana). Since plan 251 a 9:16 video's page is three posts,
YouTube Shorts', Instagram Reels' and TikTok's (`feeds.js`: a caption
opens on the hook, links "in bio", keeps every credit, five hashtags at
most). Since plan 252 vocabulary shorts have their own source
(`words.js`: nine words, as a card on washi or a quiz on sumi, every
wrong meaning one that shares no word with the word's); since plan 253 a sentence can be
posted as "Read it" (`funnel.js`: the sentence, its words a card each,
the answer with a bonus, the app), since plan 254 set large, its bonus
the sentence said the other way (`plain_polite.other_register`'s, never
written by hand), with a bank of its own short sentences
(`content/short.json`, a noun, a particle and a verb, N5 deck words),
since plan 256 each word an ink of its own on every slide (`readInks`,
the app's tokens: the one place a line's pigment names a word); since
plan 257 a vocabulary short's card turns over at the reveal onto the
word's own picture where `frontend/carousel/content/pictures/` has one
(the owner's illustrations, keyed by `written::kana`); since plan 260 a
reading challenge asks the question chosen (`--question`), its answers
dealt so the right one stands at A, B, C or D alike (or, since plan
275, never answered by default: the comments are asked, `--show` gives it), and since plan 266
ends on the app's own reader, the text rolling, slowed and its furigana
shown, over the run's three stops; since plan 267 the studio's Today's
print is the season's too, the day's as the app's gate shows it unless
one is chosen (`--season`); since plan 268 the 会話 station's scenes, the
ones the reply videos ask, are answered as carousels too (返事, beside the
carousel's own conversations); since plan 269 a reply short of a scene
the owner pictured (two pictures a turn, asked and answered,
`frontend/carousel/content/pictures/scenes/`) draws each turn as a
game's screen: the picture large, the line in a box, the replies a menu
over it, the answer's picture only once the reply is said; since plan
270 each feature of the Practice tab is a 9:16 video of the app itself
doing one exercise (実践, `feature.js`): the real app recorded as it runs
(`long/record.mjs`: Vite in the render's process, a phone-sized browser
signed in, its API answered from `bank/promo.json`, which
`carousel_bank.promo` makes from the backend's own functions on the
banks' own content, only a tutor's reply written by hand), a caption a
beat over it saying what the screen and the app's own description say,
and the stories' gate at its end; when a screen it records changes, its
script's selectors are what to check; since plan 271 every promo
story's frame stands on Today's print of the hour, its sky washed
behind the words, its title in the serif, its parts lifted on shadows,
and each story and feature video ends on the print's sun ringed by the
four lines, the mark in it, drawn round as the clip begins; since plan 272
a feature video's screen fills the frame as a phone shows it, its
caption on a slip of the print's washi at the foot of the safe box;
since plan 273 it is filmed through a camera that moves only to show
something (`feature.js`, `camFor`: what a part shows framed, a text read
down, a page pushed in, a sheet risen), and shows past the exercise what
a first run would not find (the roll, the breakdown, Ask answered from
`content/promo.json`'s `ask`, a lesson, a flag, a wrong reply's why;
since plan 274 comprehension's word and point in the dictionary). Since plan 248 every number a maker may set per
post (a video's timing and pace, the export's quality) is one line of `tune.js`, set in the studio's Tune panel and
written into the render command, so the video rendered is the one
previewed. Since plan
234 a carousel is drawn by default on one path that converts
(`funnel.js`): the hook, the answer as the app shows it, a call to
action that draws the feature the item comes from as a schema (never a
figure) with two more beside it, the detail, the key points, three to
five slides, in one of three looks (Clarté, Défi, Fiche; "Classic"
keeps the station-plate walk); a key point is a line the bank already
says, never one written there; a
word in its breakdown is glossed from the deck or left bare, never
guessed: when the app redraws one of those parts, measure it again and
follow it, and a story promises only what the app does today. Its hand-written content (the pictures,
the lookalike sets, the conversations) is `frontend/carousel/content/`;
a conversation's every line carries its furigana and its romaji. A point is explained in its own
sentence, a particle by the one sense it has there (`explain.js`); its
questions (`quizzes.js`) deal a wrong answer only where it cannot be
right too, and none is answered on the slide that asks it; a sentence's
carousel asks none after its call to action, where every word of the
sentence is glossed instead. A slide fits its text to the format's safe area rather than
let it overflow (its README, "Nothing leaves the frame"): a new slide
kind, ending or label is fitted the same way. Like the landing page it
is a static page outside `src/` and never ships. Its data is `frontend/carousel/bank/*.json`, written by
`python -m scripts.carousel_bank` (backend, needs the tokenizer and the
JMdict database): rerun it after a change to the reading bank, the deck,
the kanji, the catalogue or its tours, the comprehension seeds, the
theme decks, the duels' paper (`duel_paper.PAPER_REV`) or
`frontend/carousel/content/`, and commit the files.

`npm run lint` is not the whole lint story: `npm run lint:css` (stylelint,
ratcheted against a checked-in baseline) and `npm run lint:scale` (a
source-level ratchet on font-size/border-radius/gap/padding literals against
`frontend/src/design-scale.json`) both run in CI right after `npm run lint`.
See `frontend/README.md`, "Design conformance guards", for what each one
catches and why violations are baselined/allowlisted rather than fixed
outright.

### Frontend env vars

`frontend/.env.production` is tracked (Vercel reads it), but **Vite does not
load it for `npm run dev`** — dev mode reads `.env.local` /
`.env.development.local`, which are gitignored. Without them the app falls back
to a placeholder Supabase project and every auth call fails with
`ERR_NAME_NOT_RESOLVED`.

One-time setup in a fresh clone or a new git worktree:

```bash
cd frontend && grep -E '^VITE_SUPABASE' .env.production > .env.development.local
```

See `frontend/.env.example` for the full variable list.

## Auth in local dev

Set `DEV_USER_ID` in `backend/.env` and every request is treated as that user with no token check (see `backend/core/auth.py`). This is opt-in only — it must never be set in a deployed environment, and the backend prints a loud warning banner on startup when it's active. Without it, `SUPABASE_URL`/`SUPABASE_SERVICE_KEY` are required and every request does a round trip to Supabase to verify the bearer token.

## Architecture

### Backend layout
- `main.py` — FastAPI app setup: loads `backend/.env`, mounts routers, CORS (deployed frontend origin + `CORS_ORIGINS` env list), static mounts for `kanjivg` (stroke-order diagrams) and `datas/exam_audio` (generated TTS).
- `routes/` — one file per feature area (kana, vocab, kanji, grammar, phrase, reading, translation, dictation, composition, speaking, practice, dictionary, decks, exams, today, stats, profile, frequency, theme_vocab, translations, onboarding, journey, tts, station, transfer, pvp, games). Thin FastAPI routers; business logic lives in `srs/` and `study/`.
- `core/` — cross-cutting singletons: `auth.py` (identity), `db.py` (raw psycopg2 connections), `srs_instance.py` / `frequency_store_instance.py` (module-level singletons constructed once at import time from `DATABASE_URL`, imported by routes needing SRS/frequency state).
- `srs/` — the spaced-repetition engine (`srs.py` is the large one — scheduling, review submission, card state), `scheduler.py` (interval/difficulty math), `storage.py` (DB access), `models.py` (`CardState`/`ReviewResult` dataclasses), `xp.py` (XP curve), `batch_cache.py`, `frequency_store.py`.
- `study/` — content-generation and evaluation logic that sits above the SRS layer: exam generation (`exam_blueprint.py`, `exam_*_gen.py` per section — vocab/kanji/grammar/reading/listening — `exam_validation.py`, `exam_scoring.py`, `exam_tts.py`), card selection/lookup (`card_index.py`, `card_lookup.py`, `daily_queue.py` for the "Today" queue), difficulty modeling (`difficulty.py`), grammar detection (`grammar_detect.py` — which catalogue points a sentence actually uses, over the tokenizer and the catalogue's own example sentences; `difficulty.points_in` is its name to the rest of the app), a point's own Choisir questions (`grammar_choose.py`, plan 201), Japanese text processing (`furigana.py`, `morphology.py`, `grammar_match.py`, `sound.py`, `romaji.py` — Hepburn conversion and the fold two romanizations are compared under), dictation (`dictation.py` — clip identity and the transcription measure), speech (`voice_engine.py` — the only client of the VOICEVOX Nemo engine; `exam_tts.py` — the clip store, content keys, the voice epoch and dialogue assembly; `word_tts.py` — the `/api/tts` card-reading clips), and study `modes.py`/`structures.py` defining the review-mode taxonomy per content type.
- `content/` — static/generated reference data (grammar points, vocab, kanji readings/meanings, frequency lists, reading sentences, the dictation bank in `listening_clips.py`) as Python modules or JSON, built/refreshed by scripts in `scripts/`. **The grammar catalogue is `content/grammar/N5.json … N1.json`** (plan 087, ADR 0016): one list per level, every text in both languages, the lesson (`steps`, `compare`, four examples) beside the gloss at the levels in `RICH_LEVELS`. Its text was drafted with an AI model and is audited by AI agents (the content audit below), never copied — no sentence from a published list — and it is held to `study/grammar_check.py`: run `python -m scripts.check_grammar --report` before every content commit. A pattern string is a card id, so a rename or a level move goes through `content/grammar/renames.py` and the migration script; `content/grammar/README.md` has the schema and the style guide. `content/grammar_data.py` is a dead scrape kept only as the provenance test's negative corpus. **The two big reference sets are SQLite, not JSON, and deliberately so**: `datas/vocab/vocab_jmdict.sqlite3` (212k JMdict entries, via `vocab_jmdict_data.py`) and `datas/kanji/kanji.sqlite3` (all 13,108 KANJIDIC2 characters, via `kanji_pool_data.py`). A dict held at import costs RSS on every worker for the whole process lifetime; SQLite reads only the pages a query touches. Do not "simplify" either back into a `json.load` at module scope — that is what the 512 MB Render budget cannot take. The JSON they are built from is gitignored (`backend/.gitignore`); restore the upstream export beside them and re-run `scripts/build_jmdict_db.py` / `scripts/build_kanji_db.py` to refresh.
- `scripts/` — one-off data-pipeline scripts (build JMDict/frequency/theme/radical indexes, generate grammar sentences, migrate card IDs, wipe SRS data) and the database-maintenance tools below. Not part of the request path.
- `translations/` — i18n string tables served to the frontend.

Card IDs are namespaced per user as `"{user_id}:{card_id}"` (`core/auth.py:prefixed`/`unprefixed`) so SRS state for the same content differs per learner in the same tables.

### Frontend layout (`frontend/src/`)
- `App.jsx` — top-level router; gates all routes behind Supabase session state (`lib/supabase.js`). Every screen renders under one of two layout routes: the `Shell` (HUD + tab bar below 1100px; the desk's rail at 1100px and up) for the five tab trees (`/today`, `/learn`, `/practice`, `/dictionary`, `/profile`) or the `StageFrame` (no chrome) for runs and sessions; the old top-level paths (`/kana`, `/decks/:id`, `/exam/:id` …) redirect to their place behind a gate. `/dev/rewards`, `/dev/onboarding`, `/dev/sounds` and `/dev/ride` are dev-only routes (tree-shaken out of production builds via `import.meta.env.DEV`).
- `screens/` — one file per route/page (largely 1:1 with `App.jsx` routes).
- `components/` — shared UI grouped by feature area (`chrome`, `decks`, `dictionary`, `profile`, `rewards`, `selection`, `station`, `stats`, `study`, `ui`). `components/chrome/` is the chrome (plan 068; the desk, plan 113): the `Shell` and `StageFrame` layout routes, the `Hud`, the `TabBar`, the `DeskRail` (the computer's chrome, drawn instead of both at 1100px and up), the `Bar` (and `ScreenBar`, the transitional header for screens the redesign has not reached), `Sheet`, `Console`/`Chip`/`Seg`, `StageHead` — the class map from the canvas is `docs/design/mobile/README.md`. `components/station/` holds cross-cutting screen-transition UI (`DepartureGate`, `TrainDoor`) rendered outside `<Routes>` in `App.jsx` so their animations survive the navigation that would otherwise unmount them.
- `domain/` — pure client-side domain logic: card shape helpers, kana sets, level titles, reward tiers, stats modeling, study-mode definitions, XP curve. Mirrors backend concepts but has no network calls.
- `stores/` — small client-side state modules (boarding/departure transition state, profile summary, rating scale) — not Redux, just modules with subscribable state.
- `exam/` — mock-exam UI: question rendering, exam kind definitions, `examService.js` for the exam API calls. Pairs with `screens/Exam*.jsx`.
- `hooks/useCardSession.js` — shared review-session state machine used by the study screens.
- `hooks/useDesk.js` — the one line between the two chromes (`DESK_QUERY`, `(min-width: 1100px)`). Below it every screen renders exactly the phone's DOM; above it the Shell draws the rail and a few screens lay themselves out for the width. **Never write a desk rule outside the last section of `index.css`, and never write the width anywhere else** — `src/desk.css.test.js` fails on both. See ADR 0018 and `docs/design/desk/README.md`.
- `lib/api.js` — fetch wrapper. `apiFetch` returns the raw `Response`; `apiJson`/`apiJsonWithTimeout` add `ApiError` on non-2xx and an owned `AbortController` — prefer these over hand-rolled fetch+timeout in new screens.
- `lib/supabase.js` — Supabase client; falls back to a placeholder project if env vars are unset (keeps builds/tests that don't touch auth from crashing on construction).
- `config/` — static config: `tabs.js` (the five gates and the section registry behind them: paths, line colours, titles), `stations.js` (codes and readings per route), `identity.js` (the two pass routes).
- `locales/` + `i18n.jsx` + `LangContext.jsx` — French/English string tables and language context.

### Data flow
Frontend calls same-origin `/api/*` FastAPI routes in both dev and prod (Vite proxy in dev, Vercel rewrites in prod; there is no backend-origin env var — see Deployment below) with a Supabase bearer token → `core/auth.get_user_id` resolves the user → routes use `core/srs_instance.srs` (the shared `SRSEngine`) and `study/` helpers to read/write per-user card state in Postgres, and static `content/` data for card content itself.

## Deployment

- **Two branches, one release a day.** `main` is where work lands and is
  tested; `production` is what Render and Vercel deploy, moved by
  `.github/workflows/promote.yml` once a night (as 01:00 UTC opens the quiet
  window, a scheduled run waiting for it) to the newest `main`
  commit whose CI passed. A merge to `main` ships to no learner, because each backend
  restart shows learners the boot gate. Never push to `production` by hand;
  a hotfix is a merge to `main` and a manual run of the workflow
  (`docs/release.md`, "Web: the daily release").
- Backend: Render (`render.yaml`), root `backend/`, persistent disk mounted at `/data` for SRS storage. The running service is the dashboard's `Japanese_Learner`, in Frankfurt, which `render.yaml` did not create (the names differ): a Blueprint made from the file would add a second backend beside it, so the live services are changed in the dashboard and the file is kept saying the same.
- Voice engine: a second service in `render.yaml`, `voicevox-nemo`, a
  **private** service running the stock `voicevox/voicevox_nemo_engine` image
  pinned by digest. It has no auth, so it must never be made public; only the
  backend reaches it, through `VOICEVOX_URL` (its internal `host:port`),
  over the private network, in the same region: Frankfurt, pinned in
  `render.yaml`. It holds no state. Starter's 512 MB
  fits it (343 MB at peak with the three voices) at the cost of slow first
  syntheses; Standard halves them. See ADR 0019.
- Frontend: Vercel (`frontend/vercel.json`), SPA rewrite to `app.html` (the
  app's document under its web name, `appShell.js`; `/` and `/en` are the
  landing page, plan 167), plus
  proxy rewrites for `/api`, `/kanjivg` and `/exam-audio` to the Render
  backend. The browser never calls `onrender.com` directly — some mobile
  carriers cannot reach that shared zone at all (diagnosed 2026-09-01: every
  CORS preflight died in transit on 4G), and same-origin also removes the
  preflight round trip. `VITE_API_URL` is retired — the code no longer reads
  it (a leftover copy in the Vercel dashboard once out-prioritised the tracked
  `.env.production` and silently rebaked the direct URL). A new backend static
  mount needs a matching rewrite in `vercel.json` (and in `vite.config.js`'s
  dev proxy).
- The one exception is the native shell (Capacitor): its WebView origin is
  `capacitor://localhost` / `https://localhost`, so `npm run build:native`
  (`vite build --mode native`, output `dist-native/`) reads the tracked
  `frontend/.env.native`, whose `VITE_API_ORIGIN` is the **Vercel** origin —
  never Render — so the proxy stays in the path. `vite.config.js` refuses
  any other mode that carries the variable; `backend/main.py` lists the two
  WebView origins in CORS. See `docs/adr/0008-native-shells-reach-the-api-through-the-web-origin.md`.
