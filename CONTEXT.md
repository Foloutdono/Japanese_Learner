# CONTEXT

Shared vocabulary for this codebase. A glossary and nothing else — no
implementation detail, no design decisions (those live in `docs/adr/`), no
task list (that lives in `plans/`).

When a term here has a definition, use it in code, comments, API fields and
UI copy. When you need a term that isn't here, add it.

---

## Content and study

**Card** — one studiable item. Either an *app card* (a reference into the
app's own read-only decks, identified by a `raw_id` from `kanji_to_id` /
`vocab_to_id` / `grammar_to_id`) or a *custom card* (content the user typed).
SRS progress attaches to the card, not to the deck, so a card in three decks
has one shared progress.

**Deck** — a user-owned collection of cards. Holds exactly **one** structure
(`decks.type`), so a deck of vocab cards cannot also hold cloze cards.

**Structure** — the field shape of a card: `standard`, `kanji`, `vocab`,
`grammar`. Defined in `study/structures.py`. Not the same as *mode*.

**Mode** — one way of studying a card (recognition, recall, writing…).
Progress is tracked per `(card, mode)` pair, which is why "do I know this
word" is answered by merging across every graded mode rather than picking one.

**Level** — ambiguous on its own; never use it bare.
- **JLPT level** — N5…N1. A property of content, and (once onboarding
  exists) of the learner.
- **XP level** — the gamification level from `srs/xp.py`. Unrelated to JLPT.

**Learner level** — the user's own JLPT level, stored in
`user_profiles.jlpt_level`. Set by the onboarding flow (みどりの窓口 —
self-declaration or the placement test), adjustable from Settings. Always
read it through the resolver seam (`core/user_level.resolve_level`) rather
than the column: an explicit per-request choice still beats the stored
value — see `docs/adr/0005`.

**Placement test** (実力診断) — since plan 224, the climb: asked at N5, a
level up each time one is cleared (three right in a row, or four right;
a second miss ends the level), the first level not cleared where the
learner boards. Offered at the boarding beside choosing the level, and
in Settings › Level. Stateless: `study/placement.walk` replays it from
its seed over the answers so far.

**Assumed card** — a card the level rule marked known because the learner
stands at a level above its stop (`study/level_rule.py`): a mastered row
`SRSEngine.seed_known` wrote and no answer has touched since
(`SRSEngine.is_assumed`). An assumption, never history: a move down gives
the ones from the new level up back as new cards (`forget_assumed`).

**Check** — the first answer to an assumed card, marked `review_log.assumed`
(plan 224). Passed, the card stays known and spends nothing of the day's
pace; missed, the card starts as new, never as a lapse.

**Level fit** — whether the learner level fits the answers
(`study/level_fit.py`, `GET /api/profile/level-fit`): a stop behind the
level whose checks mostly fail is where to board, and words known the
first time they are asked at the level point to the next. A suggestion;
nothing moves the level but the learner.

**First ride** — the lesson after the boarding (wave 21): the card ride and
the reading ride, then the guide on each gate. Its state is on the profile
row — `tutorial_at`, when the rides ended (finished or skipped), and
`guided`, a map of gate id → when its guide ended — read back as
`tutorialAt` and `guided` on `GET /api/profile`, written only by
`routes/onboarding.py`. A lesson is the real component fed a literal and
writes nothing else — see `docs/adr/0017`.

**First sight** (初見) — the tour a kana or a kanji opens on the first
time it comes up, in the card's place: what it reads, its strokes traced
from the dot to the ring, a few words it is met in. Once per character,
never per mode; a combination (きゃ) has none. Carried on the card as
`glyph_tour` while `tutorial` says it is due (`study/glyph_tour.py`),
recorded in `glyph_tours`. The grammar point's counterpart is its tour
(発見).

**Ration** — the day's new cards on the daily queue: what is left of
`daily_new_target` after today's first-ever reviews, offered beside the
reviews (`study/daily_queue.ration`). Kana first for a learner who does not
yet read them, then the chosen lines in turn; none without a stored target.
A lane reports `due` and `new` apart.

**Clip** — one recorded line in the listening collection
(`backend/content/listening_clips.py`), and the mp3 it resolves to. Its id IS
the content key of that audio (`study/dictation.clip_id`), so the same line
always names the same file and no manifest exists to drift. Not a *card*:
nothing is scheduled on it.

**Dictation** (書取) — the practice mode where a Clip is played, at most
twice, and the learner writes down what was said, in romaji. The one sentence
mode whose prompt is not text; the learner grades their own answer as in every
other one, and the server only *measures* it — see `docs/adr/0011` and `0013`.
Say *dictation*, never "listening mode": the exam's 聴解 section is also
listening and is a different thing.

**Accuracy** — the server's measurement of a transcription, 0–100, stored in
`dictation_log.accuracy`. Not a **grade**: the grade is the learner's own
rating (`quality`, 0–5, as everywhere else). The two sit side by side and are
never merged — one is measured, one is an opinion.

**Composition** (作文) — the practice mode where the learner is handed a
grammar point and writes a sentence that uses it (plan 125). Three opinions
about the sentence, kept apart in `composition_log`: the server *detects* the
point (`study/grammar_detect.can_find` decides whether it may say so at all),
the tutor *reviews* it (`study/tutor_review`, the shape translation's tutor
answers in, rationed by the day through `core/daily_limit`), and the learner
*grades* it — `docs/adr/0013`'s split, a third time. Say *composition*, never
"writing mode": 書取 is writing too.

**Conversation** (会話) — the practice mode where someone speaks to the
learner in a place and they answer (plan 217). A *scenario* is ridden one
of four ways: **Choose** (pick the reply among three, graded by the
pick), **Translate** (write what you are told to say: measured, read by
the tutor, graded by the learner), **Speak** (say every reply out loud,
the scene never stopping, then listen back and mark them yourself: plan
375) or **Free talk** (the other person
played by the model, every line reviewed by the tutor and graded by the
learner). Say *conversation*, never "chat" or "dialogue mode": the exam's
聴解 has dialogues too, and a grammar tour has its scene.

**Scenario** — one exchange of the conversation bank
(`backend/content/conversation/N5.json` …): a place, the person who
speaks to the learner there, the learner's errand (`goal`), and four to
seven *turns*, each the other person's line, the model reply with its
alternatives and two wrong replies with why. Its `id` keys the learner's
history (`conversation_log`) and is never renamed.

**Pace** — the learner's chosen number of NEW items per day
(`user_profiles.daily_new_target`), set at onboarding as a service type
(各駅停車 5 / 快速 10 / 特急 20) and adjustable from Settings. Today it
feeds only the onboarding projection; nothing schedules by it yet — say so
rather than implying otherwise.

---

## Analysis

**Passage** — what the user submits for analysis, as one act: typed text, a
photo, a video window, or a reading-practice phrase. A Passage has a
**source** naming where it came from. It is a container; it is not the unit
that gets explained.

**Sentence** — the atom of analysis. One Sentence is segmented, colour-coded,
graded, explained and mined as a unit. A Passage splits into one or more
Sentences. Everything the user acts on acts on a Sentence.

> Supersedes **phrase**. The word survives in existing table names
> (`phrase_history`, `phrase_analysis_cache`), the `/api/phrase/*` routes and
> the screen's UI title, because renaming those costs a migration and buys
> nothing visible. Do not use "phrase" for anything new.

**Token** — one morpheme of a Sentence as the analyzer segments it: surface,
position, dictionary form, reading, part of speech. A Token may or may not
resolve to a Card.

**Local tier** — the analysis computable without a language model:
segmentation, readings, furigana, deck matches, SRS status, grammar points,
JLPT grading. Instant, free, works offline and with no provider configured.

**Deep tier** — the analysis that requires a language model: the contextual
gloss of each word *in this sentence*, and the prose explanation. Bought
explicitly, per Sentence, never automatically. See `docs/adr/0001`.

**Off-deck** — a Token that resolves to no card in any app deck: a proper
noun, JMdict-only vocabulary, slang. Distinct from *unknown*. The app cannot
teach an off-deck word, so it is never counted as something the learner has
failed to learn.

**Unknown** — a Token that resolves to a card the learner has not learned:
content-word part of speech, status `not_started` or `new`. Particles and
auxiliaries are never unknown. Off-deck tokens are never unknown.

**i+1** — a Sentence with exactly one unknown Token: comprehensible except
for a single step. The highest-value thing to study, and the signal the
Sentence bank is sorted by.

**Mining** — turning something found in a Sentence into a Card: a word, a
kanji, a grammar point, or a cloze built from the Sentence itself.

**Sentence bank** — the learner's collection of kept Sentences, with their
provenance. Stores the text, not a frozen analysis — badges are re-derived on
open so they always reflect current SRS state. See `docs/adr/0002`.

---

## Video

**Cue** — one timed caption unit: a start time, an end time, and text.
The unit a subtitle *file* is made of. Cue boundaries are a display artifact
and do **not** correspond to Sentence boundaries.

**Track** — an ordered list of Cues from one source. Three produce one: an
uploaded `.srt` / `.vtt` / `.ass` file, the 字幕取り bookmarklet's grab, or a
YouTube link the server fetches itself (which needs a residential proxy and is
off unless one is configured). The pipeline is source-agnostic; nothing
downstream knows which it was, which is why adding and removing that third
source has twice cost nothing. See `docs/adr/0003`.

**Window** — the bounded time range of a video a learner asks to analyze.
Bounded on purpose: analysis cost scales with it.

---

## Measurement

**足跡 (ashiato)** — the trail of screens a learner walked: which screen was
opened and when, how far the boarding got, whether a run was finished or left.
Recorded first-party (`frontend/src/lib/track.js` → `POST /api/events` →
`event_log`), never by a third party, and it carries **nothing a learner
typed** — no dictation answer, no analysed sentence, no deck or theme name.
Paths are reduced to route patterns before they are stored
(`lib/routePattern.js`), so `/learn/vocab/theme/animaux/…` is recorded as
`/learn/vocab/theme/:theme/…`. See `docs/adr/0012`.

> Not the same as *review history*. `review_log` is what a learner ANSWERED
> and is load-bearing — the XP, the level and the 番付 are sums over it. 足跡
> is what they DID, is read by nothing on the request path, and can be deleted
> without moving a figure anyone sees.

---

## Station and signage

**発車標 (hassha-hyō)** — the departure board on the home screen. Lists every
section as a service leaving from its own platform. `components/station/DepartureBoard.jsx`.

**駅名標 (ekimei-hyō)** — the station plate that used to head a screen: the
hanging sign giving the screen's name in Japanese and Latin. Retired with the
mobile chrome (plan 068) in favour of the compact `components/chrome/Bar.jsx`
header that now opens every tab screen.

**のりば (noriba)** — the platform-count register on a plate, naming how many
choices (platforms) a screen offers. `components/selection/SelectionScreen.jsx`.

**番線 (bansen)** — a platform number on a choice card: the numeral identifying
one option within a selection screen. `components/selection/ModeSelector.jsx`.

**種別 (shubetsu)** — the service type a screen or mode belongs to (各駅停車 /
快速 / 急行 / 特急). `config/stations.js:173-184`.

**定期券 (teiki-ken)** — the commuter pass: the user's profile screen, styled as
an IC/commuter card. `components/profile/CommuterPass.jsx`. Also the pass
for sale (not yet), whose platforms the reading ride's plate lists from
`domain/paywall.PASS_PLATFORMS`.

**Pro / Max** — the two paid plans the offer sells, each yearly or monthly
(`domain/paywall.PLANS`). A free learner is offered Pro yearly -- its 7-day
trial, or, when the credits stopped a run, their own week against the
refill; a Pro learner is offered Max yearly, at one of Pro's four ceilings
or from Settings (plan 172, `domain/paywall.offerScreen`). Pro is printed
on soft-touch charcoal (墨), Max on satin platinum (梨地). The server knows
one paid plan yet, the pass, whose limits are Max's.
`components/offers/`.

**試乗 (shijō)** — the test ride: the learner's first two flashcards and one
sentence, on the real stage, writing nothing. `screens/RideRun.jsx`,
`screens/RideReading.jsx`; `/ride/cards`, `/ride/reading`.

**入門 (nyūmon)** — the introduction: six screens before the test ride for a
learner who reads no kana yet (the boarding's « Pas encore »): the three
scripts, the five vowels, the table, the katakana, how a sentence is built
and the ride ahead, all hung on one sentence of the N5 reading bank,
駅でコーヒーを飲みます。 It writes nothing, and the reading ride is then its
plate alone. `screens/RideIntro.jsx`, `components/intro/`,
`domain/nyumon.js`; `/ride/intro`.

**案内 (annai)** — the guide: a spot on the live screen and one sentence
beside it, once per gate on its first opening. `components/guide/`,
`hooks/useGuide.js`; the stops in `components/guide/guides.js`.

**路線色 (rosen-shoku)** — the line pigments, one per section, that colour that
section's stripes, rails, rings and numerals. `index.css:3189-3213`.
