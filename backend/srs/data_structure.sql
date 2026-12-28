-- This file is NOT the source of truth for the schema -- every table
-- here is self-migrated at import time by the module that owns it
-- (CREATE TABLE IF NOT EXISTS, run on every startup; see the
-- comments throughout this file for which module owns which table).
-- It exists as a fast way to stand up a fresh dev/test database in
-- one shot (see CLAUDE.md's Local Postgres section) and as a single
-- place to read the whole schema at a glance. backend/tests/
-- test_schema_declared.py keeps it honest: it fails if a table any
-- module creates isn't declared here.
--
-- Every table declared here is also classified in routes/account.py —
-- the learner's own rows (PLAN, erased by DELETE /api/account) or
-- shared content (SHARED, never touched). tests/test_account.py fails
-- when a table is declared here and classified in neither list.
--
-- Every table declared here is closed to Supabase's Data API: the
-- ALTER after each CREATE TABLE turns Row Level Security on, as the
-- owning module's self-migration does (core/rls.py). With no policy,
-- that refuses the anon key every row and leaves the owner -- the
-- backend -- reading as before. tests/test_rls.py fails on a table
-- declared without it.

CREATE TABLE cards (
    id TEXT PRIMARY KEY
);
ALTER TABLE cards ENABLE ROW LEVEL SECURITY;

CREATE TABLE card_modes (

    card_id TEXT NOT NULL,
    mode TEXT NOT NULL,

    difficulty REAL NOT NULL DEFAULT 2.5,
    stability REAL NOT NULL DEFAULT 0,

    interval_days INTEGER NOT NULL DEFAULT 0,

    repetitions INTEGER NOT NULL DEFAULT 0,
    lapses INTEGER NOT NULL DEFAULT 0,

    learning_step INTEGER NOT NULL DEFAULT 0,
    is_learning BOOLEAN NOT NULL DEFAULT TRUE,

    next_review TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    total_reviews INTEGER NOT NULL DEFAULT 0,
    correct_reviews INTEGER NOT NULL DEFAULT 0,

    last_quality SMALLINT NOT NULL DEFAULT -1,

    PRIMARY KEY(card_id, mode),

    FOREIGN KEY(card_id)
    REFERENCES cards(id)
    ON DELETE CASCADE
);
ALTER TABLE card_modes ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_due_reviews
ON card_modes(mode, next_review);

-- Created at runtime by srs/srs.py alongside idx_due_reviews; declared
-- here late, so this file shows the same shape a running install has.
-- (total_reviews in the middle: the new-card queue asks for a mode's
-- never-reviewed rows, which is a range on next_review under an
-- equality on the first two columns.)
CREATE INDEX idx_due_lookup
ON card_modes(mode, total_reviews, next_review);

CREATE TABLE review_log (
    id BIGSERIAL PRIMARY KEY,
    card_id TEXT NOT NULL,
    mode TEXT NOT NULL,
    quality SMALLINT NOT NULL,
    -- XP awarded for this specific review, computed once at write time
    -- (base_xp(quality) * that day's diminishing multiplier — see
    -- srs/xp.py; rows before plan 191 also carry the first good
    -- review's streak bonus, since folded into the day's clear) and
    -- stored rather than recomputed, so lifetime/leaderboard totals are
    -- just SUM(xp_earned) and never drift if the formula's constants
    -- change later.
    xp_earned INTEGER NOT NULL DEFAULT 0,
    reviewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    -- The first answer to a card the level rule marked known (plan 224):
    -- a check, not a first sighting. A check passed spends no new card
    -- of the day's pace, and the level-fit watch reads the checks per
    -- stop (study/level_fit.py).
    assumed BOOLEAN NOT NULL DEFAULT FALSE,
    -- The key the device gave the answer (plan 368): one whose reply was
    -- lost is posted again, and this says it is already written
    -- (core/answers.py). Null for an answer that came without one.
    client_key TEXT
);
ALTER TABLE review_log ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_review_log_card_id
ON review_log(card_id, reviewed_at);

-- Not unique: the card has moved by the time its row is written, so a
-- violation here would lose the row and keep the move.
CREATE INDEX idx_review_log_client_key
ON review_log(client_key) WHERE client_key IS NOT NULL;

-- Every per-user read of review_log and card_modes is
-- `card_id LIKE 'uuid:%'` — the id namespacing in core/auth.py is the
-- only thing scoping a row to a learner. Under any collation but C a
-- plain btree cannot serve a LIKE prefix, so idx_review_log_card_id
-- above is SKIPPED and "what is this learner's XP" reads the whole
-- table (measured on 200k rows: 27ms, 196k rows discarded, growing
-- with every other learner's history). text_pattern_ops is the
-- operator class that does index a prefix. Both are kept: the plain
-- index still serves the equality lookups in scripts/.
CREATE INDEX idx_review_log_card_prefix
ON review_log(card_id text_pattern_ops, reviewed_at);

CREATE INDEX idx_card_modes_card_prefix
ON card_modes(card_id text_pattern_ops);

-- ── The review rollup (plan 078) ─────────────────────────────
-- review_log is NOT an audit log that can be trimmed by date:
-- lifetime XP, level, total reviews, the streak, the 番付 standing
-- and the daily-new budget are all SUM/COUNT/MIN over it. These
-- three tables are what makes trimming it safe — old rows are folded
-- in here before they are deleted, and srs.py's readers add the two
-- halves back together. Empty (the state until an operator runs
-- scripts/compact_review_log.py --yes) they contribute nothing and
-- every figure is exactly what it was.
--
-- Owned by srs/srs.py's _init_db, same self-migrating pattern as
-- cards/card_modes/review_log above.

-- One row per (learner, UTC day, UTC hour). The hour is in the key
-- because get_review_hours buckets by it; that still bounds this at
-- 24 rows per learner per day against the hundreds a real day holds.
CREATE TABLE review_daily (
    user_id TEXT NOT NULL,
    day DATE NOT NULL,
    hour SMALLINT NOT NULL,
    reviews INTEGER NOT NULL DEFAULT 0,
    xp INTEGER NOT NULL DEFAULT 0,
    -- The six ratings kept as six counters rather than six rows;
    -- get_quality_mix turns them back into rows with LATERAL VALUES.
    q0 INTEGER NOT NULL DEFAULT 0,
    q1 INTEGER NOT NULL DEFAULT 0,
    q2 INTEGER NOT NULL DEFAULT 0,
    q3 INTEGER NOT NULL DEFAULT 0,
    q4 INTEGER NOT NULL DEFAULT 0,
    q5 INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, day, hour)
);
ALTER TABLE review_daily ENABLE ROW LEVEL SECURITY;

-- The first time each (card, mode) was ever answered. get_new_items_today
-- and get_journey_item_counts are MIN(reviewed_at) queries: without this,
-- compacting a card's only review would make a card met two years ago
-- count as NEW again — spending the learner's daily new-card allowance on
-- cards they already know, and moving the journey's promised total. Per
-- (card, mode) because both queries filter to servable modes BEFORE
-- taking the minimum.
CREATE TABLE card_first_review (
    card_id TEXT NOT NULL,
    mode TEXT NOT NULL,
    first_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (card_id, mode)
);
ALTER TABLE card_first_review ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_card_first_review_prefix
ON card_first_review(card_id text_pattern_ops);

-- How far compaction has run per learner, plus the one figure a daily
-- rollup cannot rebuild: get_best_quality_streak counts consecutive
-- ROWS, so a run is only visible while the rows are. best_run is the
-- longest run wholly inside compacted history and best_run_min the
-- threshold it was measured at (the stored figure is ignored for any
-- other threshold rather than quietly answering a different question).
-- A run STRADDLING the cut is counted as its two halves — the one
-- documented loss, and only ever downward.
CREATE TABLE review_compaction (
    user_id TEXT PRIMARY KEY,
    compacted_through TIMESTAMPTZ NOT NULL,
    best_run INTEGER NOT NULL DEFAULT 0,
    best_run_min SMALLINT NOT NULL DEFAULT 4,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE review_compaction ENABLE ROW LEVEL SECURITY;

-- Display identity for the Profile screen / leaderboard. Deliberately
-- separate from Supabase's own auth.users table rather than reading/
-- writing it directly: keeps this app's schema self-contained and not
-- dependent on the DB role having access to the auth schema. Seeded
-- lazily (random username) the first time a user hits /api/profile if
-- no row exists yet — see profile.py.
CREATE TABLE user_profiles (
    user_id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    -- Onboarding (routes/onboarding.py): the learner's own JLPT level
    -- ('N5'..'N1' — validated in code, read through core/user_level.py's
    -- resolver per docs/adr/0005), their chosen daily new-item pace, and
    -- when they completed the flow. All NULL until onboarding runs;
    -- NULL onboarded_at is the signal that shows the flow.
    jlpt_level TEXT,
    daily_new_target INTEGER,
    onboarded_at TIMESTAMPTZ,
    -- The journey contract (plan 063, routes/onboarding.py +
    -- routes/journey.py): destination + validity date printed on the
    -- pass (both NULL = "just ride"). goal_start_level remembers where
    -- the line began — jlpt_level moves as the learner levels up, and
    -- the promised item total must not drift with it. goal_set_at
    -- anchors the itemsDone window. daily_departure is the optional
    -- habit hour ('am'|'noon'|'pm', NULL = flexible), validated in
    -- code like jlpt_level.
    goal_start_level TEXT,
    goal_level TEXT,
    goal_target_date DATE,
    goal_set_at TIMESTAMPTZ,
    daily_departure TEXT,
    -- Which rating bar the learner grades with: 'simple' (wrong /
    -- almost / difficult / correct — the default), 'binary' (just wrong
    -- and correct) or 'full' (the four plus blackout and perfect).
    -- NULL = never chosen, which reads as the default.
    -- Not a change of scale — both bars send the same canonical 0..5
    -- quality, so switching leaves the learner's own history meaning
    -- exactly what it meant. See routes/profile.py's RATING_SCALES and
    -- frontend/src/domain/ratingScales.js.
    rating_scale TEXT,
    -- The credits (plan 069, core/credits.py): the local day the last
    -- lump refill or the seed was taken under the midnight rule (read
    -- only to start a clock that has never run, plan 141), the
    -- refill's clock -- the instant the next credit is counted from,
    -- and the lock on paying it out --, the entitlement ('free' |
    -- 'pro' | 'max', a 'pass' read as 'max', with an optional expiry --
    -- set by hand until a purchase flow exists), the refill rule the
    -- clock was set under (plan 342) and the device's UTC offset in
    -- minutes east, so the learner's day is theirs.
    credits_refilled_on DATE,
    credits_accrued_at TIMESTAMPTZ,
    plan TEXT DEFAULT 'free',
    plan_until TIMESTAMPTZ,
    credits_rule INTEGER,
    tz_offset_min INTEGER,
    -- The boarding's own answers (plan 075, routes/onboarding.py): why
    -- the learner is here ('studies' | 'fun' | 'trip' | 'live' |
    -- 'friends' | 'other'), which kana they already read ('hiragana' |
    -- 'katakana' | 'both' | 'none' -- the sets marked known at the
    -- boarding, study/level_rule.py), the daily nudge's hour ('HH:MM',
    -- NULL = none; routes/journey.py's reprint moves it with the ride's
    -- hour) and whether they said yes to the nudge. All validated in
    -- code; NULL/false until the boarding runs.
    motive TEXT,
    kana_known TEXT,
    reminder_time TEXT,
    notifications BOOLEAN NOT NULL DEFAULT FALSE,
    -- Which lines the learner chose to ride (core/lines.py): a
    -- non-empty subset of {'vocab','kanji','grammar'}, in that order.
    -- NULL is an account boarded before the question and reads as all
    -- three. The kana are not listed: every ticket rides them.
    lines TEXT[],
    -- 試乗 -- the first ride (plan 097, routes/onboarding.py): when the
    -- two rides after the boarding ended, finished or skipped (NULL =
    -- not yet; the index route shows the ride), and a map of gate id
    -- ('today' | 'learn' | 'practice' | 'dictionary' | 'profile') to
    -- the time its guide ended ({} = none seen). Accounts that boarded
    -- before the ride existed are stamped by scripts/backfill_first_ride.py.
    tutorial_at TIMESTAMPTZ,
    guided JSONB NOT NULL DEFAULT '{}'::jsonb,
    -- How long the reading exercises leave the text up: 'standard',
    -- 'relaxed' (x1.5), 'slow' (x2) or 'untimed' -- for a slow or a
    -- dyslexic reader. NULL = never chosen, which reads as standard.
    -- The clock runs in the browser, which scales the server's
    -- standard figures; see routes/profile.py's READING_PACES and
    -- frontend/src/domain/readingPace.js.
    reading_pace TEXT,
    -- 回復運転 — the review plan (plan 217, core/review_plan.py): a
    -- ceiling on the day's reviews (NULL none), a catch-up chosen on
    -- the comeback sheet (its share a day, its days -- NULL for gentle,
    -- which has no end -- and its first day; all NULL when none runs),
    -- the day "all of them now" was answered, an absence declared
    -- ahead, and the last day whose new cards the learner left out of
    -- it (plan 362). All NULL is the gate as it always was.
    review_cap INTEGER,
    catchup_cap INTEGER,
    catchup_days SMALLINT,
    catchup_from DATE,
    comeback_declined_on DATE,
    away_from DATE,
    away_until DATE,
    new_declined_on DATE,
    -- 増発 — the new cards a catch-up left behind (plan 343,
    -- core/rush.py): the pause's first day without new cards, the
    -- offer made the day the catch-up ended (the cards missed, and
    -- when), and the rush taken (its cards a day on top of the pace,
    -- its total and its first day). All NULL is no rush.
    rush_since DATE,
    rush_offer INTEGER,
    rush_offered_on DATE,
    rush_extra INTEGER,
    rush_total INTEGER,
    rush_from DATE,
    -- 足跡を残さない (plan 218): the account asked not to be counted.
    -- core/events.opted_out reads it on both of the trail's write paths.
    analytics_off BOOLEAN NOT NULL DEFAULT FALSE,
    -- 乗換 (plan 243b): when Today asked whether the learner studied
    -- elsewhere, or an import made it moot. routes/transfer.py.
    transfer_offered_at TIMESTAMPTZ,
    -- Early access (plan 269): when Today asked how the learner finds the
    -- app, once 400 XP were earned. routes/feedback.py.
    feedback_asked_at TIMESTAMPTZ,
    -- Google Play (plan 307): when the Android shell's sheet asked for a
    -- rating on the store, its own question. routes/feedback.py.
    store_asked_at TIMESTAMPTZ,
    -- 新しい (plan 287): when the learner was told the duels' key stands
    -- beside Today's gate, by its sheet or Today's guide.
    -- routes/onboarding.py writes it, routes/profile.py reads it.
    duels_news_at TIMESTAMPTZ,
    -- 週報 · 月報 (plan 345): the first day of the last week and of the
    -- last month whose recap Today offered and the learner opened or
    -- closed. routes/recap.py writes and reads them.
    recap_week_seen DATE,
    recap_month_seen DATE,
    -- 主 (plan 273): the mode each line is ridden in, {line: mode}, and
    -- the modes added to Today beside it, {line: [mode]}. NULL = never
    -- chosen (study/main_modes.py).
    main_modes JSONB,
    extra_modes JSONB,
    -- 札の中身 (plan 326): what a flip card shows besides its answer,
    -- {line: [field]}. NULL = never chosen, today's card
    -- (study/card_contents.py).
    card_contents JSONB,
    -- 好み — the learner's choices, {key: value} (plan 349,
    -- study/study_prefs.py). NULL is never chosen: every default.
    study_prefs JSONB,
    -- 署名 (plan 247): the first name the card prints, in any script, up
    -- to 24 characters -- not the username, which stays the public
    -- handle (番付, the library). NULL = never asked (an account boarded
    -- before the card was the form: the card prints its username), ''
    -- = asked and left empty (the card prints no name).
    card_name TEXT,
    -- 番付に載らない (plan 262): the learner keeps off the board, left out
    -- of every list another learner reads (study/banzuke.py).
    board_hidden BOOLEAN NOT NULL DEFAULT FALSE,
    -- The interface language the learner chose ('fr' | 'en'); NULL = never
    -- chosen, the device's language applies. Copied back onto the device
    -- on boot (frontend/src/lib/langChoice.js).
    ui_lang TEXT,
    -- 衣替え (plan 360): the app's style ('station' | 'dream'), its look
    -- and its sounds; NULL = never chosen, the station. Copied back onto
    -- the device on boot (frontend/src/stores/skin.js).
    ui_skin TEXT,
    -- 前回 (plan 291): the last ride a Learn station boarded, {path, at},
    -- a line's stop in a graded mode; the phone's Learn gate offers it
    -- again. NULL = none yet. routes/profile.py (clean_ride).
    learn_ride JSONB
);
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;

-- The Sentence bank: what the learner submitted, plus where it came
-- from. Does NOT store the analysis itself -- badges would go stale the
-- moment SRS state changes underneath a stored snapshot. Re-derived on
-- read instead; see routes/phrase.py's get_phrase_history_entry and
-- docs/adr/0002-sentence-bank-stores-text-not-results.md.
--
-- `result` is nullable and unused by any code path (routes/phrase.py's
-- _migrate_history_schema drops its NOT NULL at import time) -- kept
-- rather than dropped so pre-2026-08 rows are left alone.
-- `kept` marks a Sentence the learner deliberately pinned (保存), as
-- opposed to a Passage/Sentence that merely passed through as history.
CREATE TABLE phrase_history (
    id BIGSERIAL PRIMARY KEY,
    user_id TEXT NOT NULL,
    phrase TEXT NOT NULL,
    result JSONB,
    source TEXT NOT NULL DEFAULT 'typed',
    source_ref TEXT NOT NULL DEFAULT '',
    kept BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    -- Each sentence's translation (plan 235), {lang: {sentence: translation}}.
    translations JSONB NOT NULL DEFAULT '{}'::jsonb
);
ALTER TABLE phrase_history ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_phrase_history_user
ON phrase_history(user_id, created_at DESC);

-- Makes a pin idempotent: only one kept row per (user_id, phrase); an
-- ordinary (non-kept) history row for the same text may still repeat.
CREATE UNIQUE INDEX idx_phrase_history_kept_unique
ON phrase_history(user_id, phrase) WHERE kept;

CREATE TABLE reading_log (
    id BIGSERIAL PRIMARY KEY,
    user_id TEXT NOT NULL,
    level TEXT NOT NULL,
    phase TEXT NOT NULL,
    phrase TEXT NOT NULL,
    romaji TEXT NOT NULL,
    answer TEXT NOT NULL,
    correct BOOLEAN NOT NULL,
    -- The rating the learner gave on the six-segment bar, 0..5 worst to
    -- best, as RatingBar emits it. NULL on every row written before the
    -- screen graded that way -- which means "graded, resolution
    -- unknown", not a score of zero. `correct` is derived from it
    -- (q > 2 is a pass) and kept so existing readers still work.
    quality     SMALLINT,
    -- How much of the line the learner's transcription caught, 0..100,
    -- as the screen showed it to them while they rated (the same
    -- measure 書取 stores in dictation_log.accuracy --
    -- study/dictation.measure_forms). NOT a grade: `quality` is the
    -- grade and it is the learner's. NULL on every row written before
    -- the figure existed, and on any row whose measurement never
    -- landed -- which means "unmeasured", not "caught none of it".
    accuracy    SMALLINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE reading_log ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_reading_log_user
ON reading_log(user_id, created_at DESC);

CREATE TABLE comprehension_log (
    id BIGSERIAL PRIMARY KEY,
    user_id TEXT NOT NULL,
    level TEXT NOT NULL,
    text TEXT NOT NULL,
    translation TEXT NOT NULL,
    questions JSONB NOT NULL,
    answers JSONB NOT NULL,
    score INTEGER NOT NULL,
    total INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    -- The grammar points the exercise was written around, as a JSON
    -- list of catalogue patterns (plan 084). NULL on every row before
    -- the seeds existed. Added at runtime by routes/reading.py's
    -- _migrate_reading_log_schema, read back so the next exercise is
    -- written around points the learner has not just seen.
    grammar JSONB
);
ALTER TABLE comprehension_log ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_comprehension_log_user
ON comprehension_log(user_id, created_at DESC);
-- Frequency-tier study mode (frequency_data.py / frequency.py): lets a
-- user pin a specific kanji/vocab to a different tier than its standard
-- frequency-rank tier. item_key is the kanji character itself for
-- domain='kanji', or "kanji::kana" for domain='vocab' — see
-- frequency_data.py's resolve()/tier_keys() for how that key gets
-- resolved back to a deck entry. tier is always relative to
-- frequency_data.DEFAULT_TIER_SIZE regardless of what tier_size a given
-- /tiers request asks for — see that module's docstring.
--
-- Created at runtime by FrequencyOverrideStore._init_db()
-- (srs/frequency_store.py), same self-migrating pattern SRSEngine uses
-- for cards/card_modes/review_log — listed here for reference, not as a
-- migration you need to run by hand.
CREATE TABLE frequency_overrides (
    user_id TEXT NOT NULL,
    domain TEXT NOT NULL,
    item_key TEXT NOT NULL,
    tier INTEGER NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, domain, item_key)
);
ALTER TABLE frequency_overrides ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_frequency_overrides_user_domain
ON frequency_overrides(user_id, domain);

-- decks, custom_cards, deck_cards, deck_subscriptions and
-- deck_reports — the whole custom-deck and library schema — are
-- self-migrated by decks.py at import time
-- (_ensure_deck_schema), same pattern SRSEngine uses for cards/
-- card_modes/review_log. Listed here for reference, not a migration
-- you need to run by hand. (Earlier versions of this file assumed
-- decks/custom_cards already existed elsewhere and only self-migrated
-- deck_cards — they didn't, which crashed every /api/decks request
-- with UndefinedTable. All three are created together now, in
-- dependency order, so decks.py is fully self-contained.)

-- `visibility` and `description` are the library (publish a deck,
-- follow someone else's). Publication lives here rather than in a side
-- table because it is 1:1 with a deck and every deck query already
-- selects from this one.
--
-- `withdrawn_at` is a different question and deliberately a different
-- column: it is set when an author DELETES a deck other learners
-- follow. The deck then leaves the author's shelf and their deck limit
-- (core/credits.check_deck_limit) and survives only so its followers
-- can still copy it, until scripts/prune_withdrawn.py collects it.
-- Unpublishing, by contrast, only delists — it changes nothing for the
-- people already following.
CREATE TABLE decks (
    id BIGSERIAL PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'standard',
    description TEXT NOT NULL DEFAULT '',
    visibility TEXT NOT NULL DEFAULT 'private',   -- 'private' | 'public'
    published_at TIMESTAMPTZ,
    withdrawn_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE decks ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_decks_user
ON decks(user_id);

-- Partial: published decks are a small minority of the table, and the
-- library's only ordering is by publication date.
CREATE INDEX idx_decks_public
ON decks(published_at DESC) WHERE visibility = 'public';

-- The user's own hand-authored cards. deck_cards below only ever
-- holds *references* into the read-only app decks — never a copy of
-- them — so this table is the one place actual card content the user
-- typed lives.
-- front/back/kana are legacy (pre-structure) columns, kept nullable
-- for old rows; a card's real content lives in `fields`, keyed by
-- `structure`'s own field names -- see study/structures.py and
-- routes/decks.py:302's migration comment for why.
CREATE TABLE custom_cards (
    id BIGSERIAL PRIMARY KEY,
    deck_id BIGINT NOT NULL REFERENCES decks(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL,
    front TEXT,
    back TEXT,
    kana TEXT,
    notes TEXT NOT NULL DEFAULT '',
    structure TEXT NOT NULL DEFAULT 'standard',
    fields JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE custom_cards ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_custom_cards_deck
ON custom_cards(deck_id, user_id);

-- Membership links between a user's custom deck and cards sourced
-- from the app's own built-in decks (kanji/vocab/grammar today — see
-- decks.py's SOURCES registry for where kana or a fuller dictionary
-- source would plug in next). raw_id is whatever that source's own id
-- function produces (kanji_to_id / vocab_to_id / grammar_to_id) and
-- is deliberately NOT scoped to this deck: a card added to several
-- decks, or studied directly from the Kanji/Vocab/Grammar screens,
-- shares one SRS progress everywhere — same behaviour the deck
-- feature's old mix_levels parameter gave, just persisted now instead
-- of recomputed from whole JLPT levels on every request.
CREATE TABLE deck_cards (
    deck_id BIGINT NOT NULL REFERENCES decks(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL,
    source TEXT NOT NULL,        -- 'kanji' | 'vocab' | 'grammar' (kana/dictionary: future)
    level TEXT NOT NULL,         -- JLPT level the entry lives under, e.g. 'N5'
    raw_id TEXT NOT NULL,        -- kanji_to_id / vocab_to_id / grammar_to_id output
    added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (deck_id, source, raw_id)
);
ALTER TABLE deck_cards ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_deck_cards_deck
ON deck_cards(deck_id, user_id);

-- Who follows whose deck. A subscription is a LINK, never a copy: the
-- deck, its custom_cards and its deck_cards all stay the author's, and
-- a follower's own SRS state is keyed on the same deck-scoped raw id
-- ("custom_{deck_id}_{card_id}") under their own user prefix — so two
-- followers of one deck never share progress, and neither shares the
-- author's. POST /api/decks/{id}/detach is what turns a link into a
-- real copy, carrying the follower's progress across the new ids.
CREATE TABLE deck_subscriptions (
    deck_id BIGINT NOT NULL REFERENCES decks(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL,
    subscribed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    -- When the follower last opened the deck (plan 132): the library's
    -- Abonnements counts the author's cards added since.
    seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (deck_id, user_id)
);
ALTER TABLE deck_subscriptions ENABLE ROW LEVEL SECURITY;

-- The PK already indexes (deck_id, ...); this is the other direction --
-- "which decks does this learner follow" -- asked by GET /api/decks and
-- by routes/today.py on every queue build.
CREATE INDEX idx_deck_subscriptions_user
ON deck_subscriptions(user_id);

-- Moderation is a queue, not a mechanism: a report records that someone
-- objected and nothing is hidden automatically. UNIQUE(deck_id,
-- user_id) makes reporting idempotent. `reason` is a closed enum
-- (routes/decks.REPORT_REASONS), never free text -- a free-text field
-- here would be learner-typed content on a path with no way to refuse
-- it.
CREATE TABLE deck_reports (
    id BIGSERIAL PRIMARY KEY,
    deck_id BIGINT NOT NULL REFERENCES decks(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL,
    reason TEXT NOT NULL,
    reported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (deck_id, user_id)
);
ALTER TABLE deck_reports ENABLE ROW LEVEL SECURITY;

-- One row per video/subtitle analysis request. `sentences` holds the
-- LOCAL tier only (study/analysis.py's analyze_local, no per-user
-- stats) -- routes/video.py's GET attaches live SRS state at read
-- time, same principle as docs/adr/0002. created and updated by
-- routes/video.py; see that module's _migrate_video_schema.
CREATE TABLE video_sessions (
    id            BIGSERIAL PRIMARY KEY,
    user_id       TEXT NOT NULL,
    source        TEXT NOT NULL,               -- 'upload' | 'paste'
    source_ref    TEXT NOT NULL,                -- video id, or the uploaded filename
    -- Both nullable: NULL means "no bound that side", and both NULL
    -- (the default) is the whole Track. The Window used to be required
    -- and capped at 5 minutes; MAX_SENTENCES already bounds the work,
    -- so it was a second cap on the same thing. See docs/adr/0003's
    -- 2026-08-27 amendment.
    window_start  DOUBLE PRECISION,
    window_end    DOUBLE PRECISION,
    -- Retained so existing rows read back; nothing sets it any more.
    window_capped BOOLEAN NOT NULL DEFAULT FALSE,
    status        TEXT NOT NULL DEFAULT 'generating',  -- 'generating' | 'ready' | 'failed'
    error         TEXT,                         -- why it failed, in English: for the logs
    -- ... and as the stable snake_case code the client words in the
    -- learner's language (plan 215). NULL on a row failed before it.
    error_code    TEXT,
    sentences     JSONB,
    truncated     INTEGER NOT NULL DEFAULT 0,
    -- Optional YouTube id to embed alongside the transcript. Independent
    -- of `source`: an uploaded .srt can name a video to play too. NULL
    -- means transcript-only, with no player.
    video_id      TEXT,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    -- Removed from the analyser's shelf, by the learner's ✕ or past the
    -- history's limit, and erased a day later (core/history.py). NULL is
    -- a session on the shelf.
    deleted_at    TIMESTAMPTZ,
    -- Each line's translation (plan 235), {lang: {line text: translation}},
    -- filled a block of lines at a time as the learner reaches them.
    translations  JSONB NOT NULL DEFAULT '{}'::jsonb,
    -- Which lines are the song (plan 264, study/lyrics_sort.py),
    -- {"rev", "kinds": {line text: kind}}; NULL until a lyrics deck is
    -- made of the session.
    lyrics_sort   JSONB,
    -- A session opened from the public library (plan 322) rather than
    -- fetched: it spent none of the link allowance, so the fetch budget
    -- (routes/video.py's _fetch_refusal) does not count it.
    from_library  BOOLEAN NOT NULL DEFAULT FALSE
);
ALTER TABLE video_sessions ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_video_sessions_user
ON video_sessions(user_id, created_at DESC);

CREATE INDEX idx_video_sessions_video
ON video_sessions(video_id) WHERE source = 'youtube';

-- 動画の図書館 (plan 322): every YouTube video a learner's link fetch
-- has analysed, once, for everybody. One row per video, the whole
-- track, with no learner on it: it is anonymous on purpose. Owned by
-- routes/video_library.py. `category` is one of
-- study/video_category.CATEGORIES, NULL until the model has sorted it.
CREATE TABLE video_library (
    video_id     TEXT PRIMARY KEY,
    category     TEXT,
    sentences    JSONB NOT NULL,
    translations JSONB NOT NULL DEFAULT '{}'::jsonb,
    truncated    INTEGER NOT NULL DEFAULT 0,
    line_count   INTEGER NOT NULL DEFAULT 0,
    first_line   TEXT,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE video_library ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_video_library_category
ON video_library(category, created_at DESC);

-- The claim lock -- same pattern as exam_generation_jobs
-- (study/exam_schema.py), one row per session while work is running or
-- has recently failed, deleted on success. See routes/exams.py's
-- comment on why the primary key IS the lock.
CREATE TABLE video_session_jobs (
    session_id  BIGINT PRIMARY KEY REFERENCES video_sessions(id) ON DELETE CASCADE,
    status      TEXT NOT NULL,
    error       TEXT,
    retry_after TIMESTAMPTZ,
    started_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE video_session_jobs ENABLE ROW LEVEL SECURITY;

-- Owned by study/exam_schema.py -- generated mock exams (one row per
-- exam_id/revision, papers regenerated wholesale rather than patched),
-- learner attempts against a specific revision, and the claim-lock job
-- table for exam generation (same pattern as video_session_jobs above).
-- 読解 — the shared pool of comprehension exercises, owned by
-- routes/reading.py (plan 093). An exercise is a property of its
-- (level, lang), not of who asked for it: the most expensive model
-- call in this app used to be paid once per learner per exercise, and
-- is now paid once for everybody. `generator_version` retires the
-- whole pool in one edit when the prompt or the served shape changes
-- (routes/reading._POOL_VERSION), the way exam_papers' own version
-- string does.
CREATE TABLE comprehension_pool (
    id                BIGSERIAL PRIMARY KEY,
    level             TEXT NOT NULL,
    lang              TEXT NOT NULL,
    generator_version TEXT NOT NULL,
    -- The catalogue patterns the exercise was written around, so a
    -- learner can be served one that keeps clear of what they just read.
    grammar           JSONB NOT NULL,
    -- The model's answer, before any per-learner decoration: text,
    -- questions, the per-sentence breakdown WITH its word lists, and
    -- the grammar points the checks found.
    exercise          JSONB NOT NULL,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    -- The identity of a hand-written seed exercise (plan 111,
    -- content/comprehension_seed.seed_key): "seed:<id>:<lang>", NULL
    -- for every row the model wrote. routes/reading.py upserts the
    -- seeds on it at import, so a corrected seed updates its row
    -- rather than adding a copy.
    seed_key          TEXT
);
ALTER TABLE comprehension_pool ENABLE ROW LEVEL SECURITY;

CREATE INDEX comprehension_pool_bucket
    ON comprehension_pool (level, lang, generator_version);

CREATE UNIQUE INDEX comprehension_pool_seed
    ON comprehension_pool (seed_key);

-- Which learner has already read which pooled exercise. Written on
-- every SERVE, not on completion: an exercise that was opened and
-- abandoned has still been read. comprehension_log records only the
-- finished ones, which is a different question.
CREATE TABLE comprehension_served (
    user_id   TEXT NOT NULL,
    pool_id   BIGINT NOT NULL REFERENCES comprehension_pool(id) ON DELETE CASCADE,
    served_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, pool_id)
);
ALTER TABLE comprehension_served ENABLE ROW LEVEL SECURITY;

CREATE TABLE exam_papers (
    exam_id           TEXT NOT NULL,
    revision          INT NOT NULL DEFAULT 1,
    level             TEXT NOT NULL,
    seed              BIGINT NOT NULL,
    generator_version TEXT NOT NULL,
    paper             JSONB NOT NULL,
    section_count     INTEGER NOT NULL,
    question_count    INTEGER NOT NULL,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    -- The identity of a seed paper (plan 228, study/exam_seed.seed_key):
    -- "{exam_id}#{n}@{hash}", NULL for every paper generated on demand.
    -- study/exam_seed.py stores the seeds at import, a new hash being a
    -- changed paper; NULLed when a changed seed retires a sat revision.
    seed_key          TEXT,
    PRIMARY KEY (exam_id, revision)
);
ALTER TABLE exam_papers ENABLE ROW LEVEL SECURITY;

CREATE UNIQUE INDEX exam_papers_seed ON exam_papers (seed_key);

CREATE TABLE exam_attempts (
    id          BIGSERIAL PRIMARY KEY,
    user_id     TEXT NOT NULL,
    exam_id     TEXT NOT NULL,
    revision    INT NOT NULL DEFAULT 1,
    section_id  TEXT NOT NULL,
    answers     JSONB NOT NULL,
    review      JSONB NOT NULL,
    per_section JSONB NOT NULL,
    correct     INTEGER NOT NULL,
    total       INTEGER NOT NULL,
    started_at  TIMESTAMPTZ NOT NULL,
    finished_at TIMESTAMPTZ NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT exam_attempts_paper_fkey
        FOREIGN KEY (exam_id, revision)
        REFERENCES exam_papers(exam_id, revision)
);
ALTER TABLE exam_attempts ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_exam_attempts_user
ON exam_attempts(user_id, created_at DESC);

-- Likewise created at runtime, by study/exam_schema.py: the result
-- screen re-fetches one learner's attempt at a specific paper revision.
CREATE INDEX idx_exam_attempts_paper
ON exam_attempts(exam_id, revision, user_id);

CREATE TABLE exam_generation_jobs (
    exam_id     TEXT PRIMARY KEY,
    revision    INT NOT NULL DEFAULT 1,
    status      TEXT NOT NULL,
    error       TEXT,
    retry_after TIMESTAMPTZ,
    started_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE exam_generation_jobs ENABLE ROW LEVEL SECURITY;

-- Created by study/exam_schema.py, read and written by
-- study/exam_study.py: a sat question's sentence, choices and passage
-- translated for the result screen, keyed by a hash of the text and
-- the language so a shared paper is translated once per language.
CREATE TABLE exam_translations (
    key        TEXT PRIMARY KEY,
    payload    JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE exam_translations ENABLE ROW LEVEL SECURITY;

-- Owned by study/grammar_sentence_store.py -- generated example
-- sentences for one grammar point, cached wholesale per (level,
-- pattern) and regenerated in full rather than patched.
CREATE TABLE grammar_sentences (
    level             TEXT NOT NULL,
    pattern           TEXT NOT NULL,
    sentences         JSONB NOT NULL,
    generator_version TEXT NOT NULL,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (level, pattern)
);
ALTER TABLE grammar_sentences ENABLE ROW LEVEL SECURITY;

-- Owned by routes/phrase.py -- the deep-tier (LLM) analysis cache for
-- the phrase analyzer, keyed by phrase+lang (see _phrase_key /
-- CACHE_VERSION). No expiry: permanent and shared across all callers
-- of the same (phrase, lang) pair.
CREATE TABLE phrase_analysis_cache (
    phrase_key TEXT PRIMARY KEY,
    phrase     TEXT NOT NULL,
    result     JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE phrase_analysis_cache ENABLE ROW LEVEL SECURITY;

-- Owned by srs/srs.py -- xp_ledger is the append-only source of truth
-- for XP awarded outside a review (source/ref identify what earned it).
CREATE TABLE xp_ledger (
    id          BIGSERIAL PRIMARY KEY,
    user_id     TEXT NOT NULL,
    source      TEXT NOT NULL,
    ref         TEXT,
    xp          INTEGER NOT NULL,
    awarded_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE xp_ledger ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_xp_ledger_user
ON xp_ledger(user_id);

-- ── 終着 — the day cleared (plan 191) ──────────────────────────────
-- Owned by srs/srs.py, beside xp_ledger. One row per UTC day a learner
-- emptied the day's queue with at least one card reviewed, written once:
-- the primary key is what pays the day's bonus once (record_day_clear
-- inserts first; a conflict is a day already paid). The XP itself is an
-- xp_ledger row, source 'day_clear', which is neither a day studied nor
-- a practice answer. A row with a milestone (3, 7, 14, 30, ...) is a
-- ticket in the learner's ticket book. No cascade from auth (ADR 0010):
-- DELETE /api/account and scripts/purge_orphans.py clear it.
CREATE TABLE day_clears (
    user_id     TEXT NOT NULL,
    day         DATE NOT NULL,
    streak      INTEGER NOT NULL,
    bonus       INTEGER NOT NULL,
    jackpot     INTEGER NOT NULL,
    milestone   INTEGER,
    cleared_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, day)
);
ALTER TABLE day_clears ENABLE ROW LEVEL SECURITY;

-- 運休 — rest days. A ticket is earned on clearing a milestone day of
-- seven or more, two held at most; used_on is the missed day it bridged
-- (srs.bridge_rest_days, lazily, on the next visit), which keeps the
-- streak unbroken without counting in it, and seen_at when Today told
-- the learner so.
CREATE TABLE rest_tickets (
    id          SERIAL PRIMARY KEY,
    user_id     TEXT NOT NULL,
    earned_on   DATE NOT NULL,
    milestone   INTEGER NOT NULL,
    used_on     DATE,
    seen_at     TIMESTAMPTZ
);
ALTER TABLE rest_tickets ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_rest_tickets_user
ON rest_tickets(user_id);

-- Owned by srs/srs.py (plan 328) -- 回送, the cards a learner set
-- aside: served in no mode and counted in nothing owed until taken
-- back. Keyed by the namespaced card id, as card_modes is; the
-- schedule stays in card_modes untouched.
CREATE TABLE card_set_aside (
    card_id  TEXT PRIMARY KEY,
    user_id  TEXT NOT NULL,
    set_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE card_set_aside ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_card_set_aside_user
ON card_set_aside(user_id, set_at);

-- Owned by core/credits.py (plan 069) -- the credit ledger, append-only
-- like xp_ledger: a signed row per refill ('refill'), fare ('review',
-- 'new_card', 'practice', 'duel', 'duel_review'), grant ('grant': the
-- full card a new account arrives with, the welcome, or a hand-out),
-- award ('mission', 'referral') or correction ('adjust'). The balance is SUM(delta) and never a column of its own.
-- ref names what the row is about (a card id, a day). Shadow mode by
-- default: nothing is blocked until CREDITS_ENFORCE=1.
CREATE TABLE credit_ledger (
    id       BIGSERIAL PRIMARY KEY,
    user_id  TEXT NOT NULL,
    delta    INTEGER NOT NULL,
    reason   TEXT NOT NULL,
    ref      TEXT,
    at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE credit_ledger ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_credit_ledger_user
ON credit_ledger(user_id);

-- Owned by routes/profile.py's migration, beside the ledger (plan 172)
-- -- 止, where the credits stopped a learner: a row a stop, `cards`
-- the reviews it kept waiting (one per refused review in shadow mode,
-- what was left of the stopped run under enforcement), and since plan
-- 342 its kind: 'review', 'new_card' or 'practice'. Read by
-- core/credits.week for the offer's week.
CREATE TABLE credit_stops (
    id       BIGSERIAL PRIMARY KEY,
    user_id  TEXT NOT NULL,
    cards    INTEGER NOT NULL,
    at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    kind     TEXT NOT NULL DEFAULT 'review'
);
ALTER TABLE credit_stops ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_credit_stops_user
ON credit_stops(user_id, at);

-- Owned by routes/translation.py -- translation-mode study log,
-- mirrors reading_log/comprehension_log's shape for the same feature
-- family.
CREATE TABLE translation_log (
    id                  BIGSERIAL PRIMARY KEY,
    user_id             TEXT NOT NULL,
    level               TEXT NOT NULL DEFAULT '',
    phase               TEXT NOT NULL,
    translation_prompt  TEXT NOT NULL,
    phrase              TEXT NOT NULL,
    romaji              TEXT NOT NULL,
    answer              TEXT NOT NULL,
    correct             BOOLEAN NOT NULL,
    -- The rating the learner gave on the six-segment bar, 0..5 worst to
    -- best, as RatingBar emits it. NULL on every row written before the
    -- screen graded that way -- which means "graded, resolution
    -- unknown", not a score of zero. `correct` is derived from it
    -- (q > 2 is a pass) and kept so existing readers still work.
    quality             SMALLINT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE translation_log ENABLE ROW LEVEL SECURITY;

-- Created at runtime by routes/translation.py alongside the table --
-- declared here late, so this file shows the same shape a running
-- install actually has. (created_at ascending: a btree scans either
-- way, so it serves /api/translation/history's ORDER BY ... DESC.)
CREATE INDEX idx_translation_log_user
ON translation_log(user_id, created_at);

-- 書取 (dictation): one row per clip transcribed. Owned by
-- routes/dictation.py, created there at import time.
--
-- Two columns the other practice logs do not have. `accuracy` is the
-- SERVER's measurement of the transcription, 0..100 (difflib's ratio
-- over the folded text -- see study/dictation.measure), and it sits
-- beside `quality`, the learner's own rating, rather than instead of
-- it: one is measured and one is an opinion, they are different facts,
-- and the interesting question over a month is where they disagree.
-- `correct` is derived from `quality` (q > 2 is a pass), the way every
-- other practice log derives it. `plays` is how many times the clip was
-- heard, as the player reports it; the mode allows two.
--
-- clip_id is the audio's content key (study/dictation.clip_id), which
-- is derived from the line's own text -- so a row survives the bank
-- being reordered, and stops resolving rather than silently resolving
-- to a DIFFERENT line if that line is ever reworded. `phrase` is stored
-- beside it so the history reads without a lookup either way.
CREATE TABLE dictation_log (
    id          BIGSERIAL PRIMARY KEY,
    user_id     TEXT NOT NULL,
    level       TEXT NOT NULL DEFAULT '',
    clip_id     TEXT NOT NULL,
    phrase      TEXT NOT NULL,
    answer      TEXT NOT NULL,
    correct     BOOLEAN NOT NULL,
    accuracy    SMALLINT NOT NULL,
    -- The rating the learner gave on the bar, 0..5 worst to best.
    -- NULL on a row written while the server was the grader, which
    -- means "graded by the machine alone", not a score of zero.
    quality     SMALLINT,
    plays       SMALLINT NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE dictation_log ENABLE ROW LEVEL SECURITY;

-- created_at ascending: a btree scans either way, so it serves
-- /api/dictation/history's ORDER BY ... DESC.
CREATE INDEX idx_dictation_log_user
ON dictation_log(user_id, created_at);

-- 発話 (Speaking, plans 371, 372): one row per sentence of a finished set,
-- of quick answer (`exercise` quick) or of shadowing (shadow).
-- Owned by routes/speaking.py. The learner's voice stays on their device:
-- what is kept is the sentence the app dealt, the silence before they
-- spoke in the first and in the last round (NULL where nothing was heard,
-- or where they said it without the microphone) and the mark they gave
-- themselves, NULL where they gave none. Shadowing keeps how closely the
-- first try and the best one followed Tsuji, 0 to 100, NULL unmeasured.
CREATE TABLE speaking_log (
    id          BIGSERIAL PRIMARY KEY,
    user_id     TEXT NOT NULL,
    level       TEXT NOT NULL,
    exercise    TEXT NOT NULL,
    sentence_id TEXT NOT NULL,
    phrase      TEXT NOT NULL,
    first_ms    INTEGER,
    last_ms     INTEGER,
    correct     BOOLEAN,
    first_match SMALLINT,
    best_match  SMALLINT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE speaking_log ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_speaking_log_user
ON speaking_log(user_id, created_at);

-- 練習帳 (the kanji drill sheet, plan 353): one row per sheet written.
-- Owned by routes/drill.py. Figures and the kanji the app dealt, never a
-- line the learner drew: those stay on the device, in the sheet. `redone`
-- is the strokes begun away from their start or lifted short, summed.
CREATE TABLE drill_log (
    id          BIGSERIAL PRIMARY KEY,
    user_id     TEXT NOT NULL,
    kanji       TEXT NOT NULL,
    cells       SMALLINT NOT NULL,
    seconds     INTEGER NOT NULL,
    strokes     INTEGER NOT NULL,
    redone      INTEGER NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE drill_log ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_drill_log_user
ON drill_log(user_id, created_at);

-- 作文 (composition, plan 125): one row per sentence the learner wrote
-- from a grammar point and graded. Owned by routes/composition.py,
-- created there at import time.
--
-- Three opinions about one sentence, side by side and never merged --
-- dictation's accuracy-beside-quality reasoning, one column further:
--   found         the detector's (study/grammar_detect): the point is
--                 visibly in the sentence, or is not, or NULL where the
--                 matcher is not trusted to say on this point
--                 (grammar_detect.can_find)
--   verdict,      the tutor's, as the model answered; NULL where there
--   grammar_used  was no review -- the day's ceiling, an outage, a
--                 reply that was prose
--   quality       the learner's rating on the bar, 0..5: the grade, and
--                 the only one. NOT NULL, unlike translation's: there is
--                 no pre-rating history here to be honest about, and a
--                 row exists only because the learner rated.
-- `correct` is derived from quality (q > 2 is a pass), as everywhere.
-- raw_id is the card id (grammar_{level}_{pattern}); `pattern` is kept
-- beside it so a row still reads after a rename stops the id resolving
-- (content/grammar/renames.py), dictation's clip_id + phrase reasoning.
CREATE TABLE composition_log (
    id           BIGSERIAL PRIMARY KEY,
    user_id      TEXT NOT NULL,
    level        TEXT NOT NULL DEFAULT '',
    raw_id       TEXT NOT NULL,
    pattern      TEXT NOT NULL,
    sentence     TEXT NOT NULL,
    found        BOOLEAN,
    verdict      TEXT,
    grammar_used BOOLEAN,
    correct      BOOLEAN NOT NULL,
    quality      SMALLINT NOT NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE composition_log ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_composition_log_user
ON composition_log(user_id, created_at);

-- 会話 (conversation, plan 217): one row per answered turn of a scenario
-- (content/conversation), however it was ridden. Owned by
-- routes/conversation.py, created there at import time.
--
-- Nothing the learner typed: which scenario, which turn, the mode and
-- how it went, never the words -- the free talk's lines live on the
-- learner's screen and in one request, and nowhere else.
--   mode       choose | translate | speak | free
--   turn       the scenario's turn (choose, translate, speak), or the
--              line of the free talk, from 0
--   accuracy   translate: the measure the learner saw, 0..100; NULL
--              elsewhere and where the check never answered
--   verdict    translate and free: the tutor's, as the model answered;
--              NULL where there was no review
--   quality    choose: 4 for the reply, 1 for a wrong one (a question's
--              rates, comprehension's); speak (plan 375): 4 for a reply
--              heard, 1 for a silence; else the learner's rating 0..5
-- `correct` is derived from quality (q > 2 is a pass), as everywhere, but
-- in speak, where it is the learner's own mark, NULL until they give one:
-- a share is over COUNT(correct), never COUNT(*).
CREATE TABLE conversation_log (
    id         BIGSERIAL PRIMARY KEY,
    user_id    TEXT NOT NULL,
    level      TEXT NOT NULL DEFAULT '',
    scenario   TEXT NOT NULL,
    mode       TEXT NOT NULL,
    turn       SMALLINT NOT NULL,
    accuracy   SMALLINT,
    verdict    TEXT,
    correct    BOOLEAN,
    quality    SMALLINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE conversation_log ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_conversation_log_user
ON conversation_log(user_id, created_at);

-- ── The daily counters, one table (plan 125) ────────────────────────
-- Owned by core/daily_limit.py. One row per (learner, feature, local
-- day); `feature` names the ceiling (the routes' *_FEATURE constants:
-- "composition", "ask", "ocr", "comprehension" ...). The third counter
-- this app needed and the first shared one; plan 320 moved the two
-- older ones in (ocr_usage, comprehension_usage, dropped by
-- scripts/migrate_daily_usage.py). "comprehension" counts pool misses
-- only: an exercise served from comprehension_pool was already paid for.
CREATE TABLE daily_usage (
    user_id TEXT NOT NULL,
    feature TEXT NOT NULL,
    day     DATE NOT NULL,
    count   INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, feature, day)
);
ALTER TABLE daily_usage ENABLE ROW LEVEL SECURITY;

-- ── お気に入り — the dictionary's shelf of kept entries ─────────────
-- Owned by routes/favorites.py (plan 093). A REFERENCE per row, never a
-- copy of the entry: `kind` is the collection and `key` what it files
-- the entry under (a kanji's character, a word's "{kanji}::{kana}", a
-- grammar point's card id, a kana). Reading the shelf back resolves
-- each against its collection, so a favourite is always the catalogue's
-- own row. No cascade from auth (ADR 0010): DELETE /api/account and
-- scripts/purge_orphans.py clear it.
CREATE TABLE dictionary_favorites (
    user_id  TEXT NOT NULL,
    kind     TEXT NOT NULL,
    key      TEXT NOT NULL,
    added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, kind, key)
);
ALTER TABLE dictionary_favorites ENABLE ROW LEVEL SECURITY;

-- ── 郵便受け — the mailbox's letters read ─────────────────────────
-- Owned by routes/mailbox.py (plan 347). One row per letter a learner
-- has read; the letters themselves are content/mailbox.json. No cascade
-- from auth (ADR 0010): DELETE /api/account and
-- scripts/purge_orphans.py clear it.
CREATE TABLE mailbox_reads (
    user_id   TEXT NOT NULL,
    letter_id TEXT NOT NULL,
    read_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, letter_id)
);
ALTER TABLE mailbox_reads ENABLE ROW LEVEL SECURITY;

-- ── 遊び — the solo games' records ────────────────────────────────
-- Owned by routes/games.py (plan 359). One row per game and level a
-- learner has finished: the best figure (null while a mystery word has
-- never been found), the games played, and the day's word last played
-- with its tries (0 = not found). No word a learner spelt is kept.
CREATE TABLE game_records (
    user_id    TEXT NOT NULL,
    game       TEXT NOT NULL,
    level      TEXT NOT NULL,
    best       INTEGER,
    plays      INTEGER NOT NULL DEFAULT 0,
    day        DATE,
    day_score  INTEGER,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, game, level)
);
ALTER TABLE game_records ENABLE ROW LEVEL SECURITY;

-- ── 時間割 — the learner's weekly agenda ───────────────────────────
-- Owned by routes/agenda.py (plan 181). One row per study block: a
-- subject, the weekdays it repeats on (a bit mask, Monday = bit 0) and
-- the minutes after midnight it spans, on the learner's own wall clock,
-- and whether and how many minutes ahead the phone announces it. The
-- list is replaced whole by PUT /api/agenda. No cascade from auth
-- (ADR 0010): DELETE /api/account and scripts/purge_orphans.py clear it.
CREATE TABLE agenda_blocks (
    id         BIGSERIAL PRIMARY KEY,
    user_id    TEXT NOT NULL,
    subject    TEXT NOT NULL,
    days_mask  INTEGER NOT NULL,
    start_min  INTEGER NOT NULL,
    end_min    INTEGER NOT NULL,
    notify     BOOLEAN NOT NULL DEFAULT TRUE,
    lead_min   INTEGER NOT NULL DEFAULT 10,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE agenda_blocks ENABLE ROW LEVEL SECURITY;
CREATE INDEX agenda_blocks_user ON agenda_blocks (user_id);

-- ── 発見 — how a grammar point's first tour went ─────────────────────
-- Owned by routes/grammar.py (plan 187b). One row per point a learner was
-- toured through before its first card, the first tour only: the wrong
-- guesses it took and whether the rule had to be given. Read by the
-- plate, never by the scheduler. No cascade from auth (ADR 0010):
-- DELETE /api/account and scripts/purge_orphans.py clear it.
CREATE TABLE grammar_tours (
    user_id  TEXT NOT NULL,
    card_id  TEXT NOT NULL,
    tries    SMALLINT NOT NULL,
    helped   BOOLEAN NOT NULL,
    done_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    quiz_right SMALLINT,   -- the tutorial's closing quiz (plan 194)
    quiz_total SMALLINT,
    PRIMARY KEY (user_id, card_id)
);
ALTER TABLE grammar_tours ENABLE ROW LEVEL SECURITY;

-- ── 初見 — how a kana or a kanji's first tour went ──────────────────
-- Owned by study/glyph_tour.py (plan 216). One row per character a learner
-- was toured through before its first card, the first tour only: the
-- traces that missed and whether the board drew the strokes for them.
-- Read by nothing the scheduler runs. No cascade from auth (ADR 0010):
-- DELETE /api/account and scripts/purge_orphans.py clear it.
CREATE TABLE glyph_tours (
    user_id  TEXT NOT NULL,
    card_id  TEXT NOT NULL,
    misses   SMALLINT NOT NULL,
    shown    BOOLEAN NOT NULL,
    done_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, card_id)
);
ALTER TABLE glyph_tours ENABLE ROW LEVEL SECURITY;

-- ── 足跡 — the trail of screens a learner walked ─────────────────────
-- Owned by core/events.py, written by routes/events.py (a batch the
-- client queues and flushes) and by core/credits.py (the fare gate's
-- shadow-mode refusals, which used to reach stdout and nothing else).
--
-- Nothing a learner TYPED is ever in here. `props` carries enums,
-- numbers and route PATTERNS -- never a path with a theme or deck name
-- in it, never a dictation answer, never an analysed sentence. That is
-- enforced by a closed name set and a per-name key allowlist in
-- core/events.py, applied to whatever a browser posts rather than
-- trusted to it. See docs/adr/0012.
CREATE TABLE event_log (
    id      BIGSERIAL PRIMARY KEY,
    user_id TEXT NOT NULL,
    name    TEXT NOT NULL,
    props   JSONB NOT NULL DEFAULT '{}'::jsonb,
    at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    -- The client's own id for the event (frontend/src/lib/track.js), so
    -- a batch the page sends twice is kept once. NULL for the server's
    -- own rows and an older client's.
    cid     TEXT,
    -- The client's random id for the visit (frontend/src/lib/track.js):
    -- how long a session lasted and how many a day. NULL for the
    -- server's own rows and an older client's.
    sid     TEXT
);
ALTER TABLE event_log ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX idx_event_log_user_cid ON event_log(user_id, cid) WHERE cid IS NOT NULL;

-- (user_id, at) reads one learner's trail in order; (name, at) is what
-- the weekly digest counts across everyone.
CREATE INDEX idx_event_log_user_at ON event_log(user_id, at);
CREATE INDEX idx_event_log_name_at ON event_log(name, at);

-- The rolled-up half, on review_daily's model and for the same reason:
-- screen_view is the volume driver and this database is shared with the
-- review history. scripts/compact_events.py folds raw rows in here and
-- then deletes them past thirty days, except the once-per-learner
-- families (boarding, the fare gate) which a rollup cannot answer --
-- "did the people who stopped at the level step ever come back" needs
-- the rows, not the counts. Empty until that script is run, which is
-- exactly today's behaviour.
CREATE TABLE event_daily (
    user_id TEXT NOT NULL,
    day     DATE NOT NULL,
    name    TEXT NOT NULL,
    n       INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, day, name)
);
ALTER TABLE event_daily ENABLE ROW LEVEL SECURITY;

-- A learner's message to the people who make the app (plan 222): a
-- problem, an idea, a fault in what is taught, or a card reported from
-- its flag. Self-migrated by routes/feedback.py. Unlike event_log, `body`
-- IS what the learner typed -- the one table that keeps words on
-- purpose, which is why it is its own table and route: the dashboards
-- and the weekly digest count it, scripts/read_feedback.py is what reads
-- it, by hand. Every other column is a closed class or a
-- shape (core/events.VALUES, events.SHAPES): `route` a pattern App.jsx
-- declared, `area`/`status` a failure's API area and HTTP status,
-- `platform`/`vp`/`os`/`lang` the visit's classes. `card_id` is
-- unprefixed (the content key), `reasons` a card's, from
-- feedback.CARD_REASONS. `reply_to` is read from the account when the
-- learner asks for an answer, never from the request. `rating` is the
-- early-access sheet's one to five (plan 269). `exam_id`/`revision`/
-- `question_id` name a mock-exam question reported from its flag (plan
-- 258). `triage` is the message's place in the owner's queue (plan 278,
-- feedback.TRIAGE: new, seen, done, dropped), set by read_feedback, and
-- `triaged_at` when it left new. Erased with the account
-- (routes/account.py).
CREATE TABLE feedback (
    id         BIGSERIAL PRIMARY KEY,
    user_id    TEXT NOT NULL,
    kind       TEXT NOT NULL,
    body       TEXT NOT NULL DEFAULT '',
    reasons    TEXT[] NOT NULL DEFAULT '{}',
    card_id    TEXT,
    exam_id    TEXT,
    revision   INT,
    question_id TEXT,
    rating     SMALLINT,
    route      TEXT,
    area       TEXT,
    status     SMALLINT,
    platform   TEXT,
    vp         TEXT,
    os         TEXT,
    lang       TEXT,
    reply      BOOLEAN NOT NULL DEFAULT FALSE,
    reply_to   TEXT,
    triage     TEXT NOT NULL DEFAULT 'new',
    triaged_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE feedback ENABLE ROW LEVEL SECURITY;
CREATE INDEX feedback_user_at ON feedback (user_id, created_at);

-- 番付 -- the board's divisions and its days (plan 262, study/banzuke.py).
-- banzuke_division: the 段 (0 序ノ口 .. 5 幕内) a learner rides for the
-- week starting `week` (a Monday, UTC), and `moved`, the step the week
-- before put them there (+1 up, -1 down, 0 stayed). Written once a week
-- by the first board to settle it; the current and the previous week
-- are kept. Erased with the account.
CREATE TABLE banzuke_division (
    user_id  TEXT NOT NULL,
    week     DATE NOT NULL,
    division SMALLINT NOT NULL,
    moved    SMALLINT NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, week)
);
ALTER TABLE banzuke_division ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_banzuke_division_week ON banzuke_division(week, division);

-- banzuke_rank: each learner's place on a global board ('all' |
-- 'week') at the start of `day`, written by the day's first board:
-- what a row's ▲3 is measured from. One row per learner and board,
-- replaced daily. Erased with the account.
CREATE TABLE banzuke_rank (
    user_id TEXT NOT NULL,
    period  TEXT NOT NULL,
    day     DATE NOT NULL,
    rank    INTEGER NOT NULL,
    PRIMARY KEY (user_id, period)
);
ALTER TABLE banzuke_rank ENABLE ROW LEVEL SECURITY;

-- banzuke_marks: which week has been settled ('week') and which day's
-- places taken ('rank:all', 'rank:week'): whoever inserts the mark
-- does the write. No learner's rows.
CREATE TABLE banzuke_marks (
    kind TEXT NOT NULL,
    at   DATE NOT NULL,
    PRIMARY KEY (kind, at)
);
ALTER TABLE banzuke_marks ENABLE ROW LEVEL SECURITY;

-- ── 対戦 — the duels (plan 279, study/duel_schema.py) ─────────────────
-- The sprint between two learners: sixty seconds, the same questions.
-- Every table here is erased with the account (routes/account.py).

-- pvp_friends: a friendship, one row per direction, so "my friends" is
-- WHERE user_id = me.
CREATE TABLE pvp_friends (
    user_id   TEXT NOT NULL,
    friend_id TEXT NOT NULL,
    since     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, friend_id)
);
ALTER TABLE pvp_friends ENABLE ROW LEVEL SECURITY;
CREATE INDEX pvp_friends_friend ON pvp_friends (friend_id);

-- pvp_requests: a request waiting (refused_at NULL) or refused, which
-- keeps the same learner from asking again for 30 days.
CREATE TABLE pvp_requests (
    user_id    TEXT NOT NULL,
    target_id  TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    refused_at TIMESTAMPTZ,
    PRIMARY KEY (user_id, target_id)
);
ALTER TABLE pvp_requests ENABLE ROW LEVEL SECURITY;
CREATE INDEX pvp_requests_target ON pvp_requests (target_id);

CREATE TABLE pvp_blocks (
    user_id    TEXT NOT NULL,
    blocked_id TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, blocked_id)
);
ALTER TABLE pvp_blocks ENABLE ROW LEVEL SECURITY;
CREATE INDEX pvp_blocks_blocked ON pvp_blocks (blocked_id);

-- pvp_reports: a profile reported, for a closed reason and never a
-- word typed; one row per pair. Read by a person (scripts/read_reports).
CREATE TABLE pvp_reports (
    id          BIGSERIAL PRIMARY KEY,
    user_id     TEXT NOT NULL,
    reported_id TEXT NOT NULL,
    reason      TEXT NOT NULL,
    duel_id     BIGINT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, reported_id)
);
ALTER TABLE pvp_reports ENABLE ROW LEVEL SECURITY;
CREATE INDEX pvp_reports_reported ON pvp_reports (reported_id);

-- pvp_duels: a duel's paper (its questions and keys, stored: an
-- asynchronous duel outlives a release) and its state. No learner id:
-- the players are its pvp_entries rows.
CREATE TABLE pvp_duels (
    id          BIGSERIAL PRIMARY KEY,
    kind        TEXT NOT NULL,
    mode        TEXT NOT NULL,
    level       TEXT NOT NULL,
    seed        BIGINT NOT NULL,
    paper_rev   TEXT NOT NULL,
    paper       JSONB NOT NULL,
    status      TEXT NOT NULL,
    ghost       BOOLEAN NOT NULL DEFAULT FALSE,
    live_start  TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at  TIMESTAMPTZ NOT NULL,
    resolved_at TIMESTAMPTZ,
    -- the mix its paper was built at (plan 286): tenths of a level above
    -- N5, where the Elo stood; null for a paper built at a level before it
    mix         SMALLINT
);
ALTER TABLE pvp_duels ENABLE ROW LEVEL SECURITY;
CREATE INDEX pvp_duels_seek ON pvp_duels (status, kind, level);

-- pvp_entries: a player in a duel -- the question served and when, the
-- answers as the server timed them, the score, the Elo before and
-- after, the credits it paid. A ghost is a copy of a recorded run,
-- under its author's id (role 'ghost'), and goes with their account.
CREATE TABLE pvp_entries (
    duel_id         BIGINT NOT NULL REFERENCES pvp_duels(id) ON DELETE CASCADE,
    user_id         TEXT NOT NULL,
    role            TEXT NOT NULL,
    answers         JSONB NOT NULL DEFAULT '[]',
    served_q        SMALLINT,
    served_at       TIMESTAMPTZ,
    score           INTEGER,
    rights          SMALLINT,
    started_at      TIMESTAMPTZ,
    finished_at     TIMESTAMPTZ,
    rating_before   INTEGER,
    rating_after    INTEGER,
    opponent_rating INTEGER,
    result          REAL,
    paid            SMALLINT NOT NULL DEFAULT 0,
    reviewed        BOOLEAN NOT NULL DEFAULT FALSE,
    xp              INTEGER NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (duel_id, user_id)
);
ALTER TABLE pvp_entries ENABLE ROW LEVEL SECURITY;
CREATE INDEX pvp_entries_user ON pvp_entries (user_id, finished_at);
-- One player meets a duel's first: two seekers never share one seat.
CREATE UNIQUE INDEX pvp_entries_one_opponent ON pvp_entries (duel_id) WHERE role = 'opponent';

-- pvp_ratings: the Elo, apart from the 番付's XP. Written at the
-- learner's first ranked sprint, from their level (placed_level and
-- placed_at: the level it started from, and when); no test asked first
-- (plan 282).
CREATE TABLE pvp_ratings (
    user_id      TEXT PRIMARY KEY,
    rating       INTEGER NOT NULL,
    games        INTEGER NOT NULL DEFAULT 0,
    wins         INTEGER NOT NULL DEFAULT 0,
    draws        INTEGER NOT NULL DEFAULT 0,
    losses       INTEGER NOT NULL DEFAULT 0,
    peak         INTEGER NOT NULL,
    placed_level TEXT NOT NULL,
    placed_at    TIMESTAMPTZ NOT NULL,
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE pvp_ratings ENABLE ROW LEVEL SECURITY;
CREATE INDEX pvp_ratings_rating ON pvp_ratings (rating DESC, user_id);

-- ── 林檎 — the Sign in with Apple grant ─────────────────────────────
-- Owned by core/apple_signin.py (plan 321). The refresh token a sign-in's
-- authorization code was exchanged for, kept for one purpose: revoking
-- the learner's grant with Apple when the account is deleted, as Apple
-- asks of an app that offers Sign in with Apple. Nothing else of Apple's
-- answer is kept. No cascade from auth (ADR 0010): DELETE /api/account
-- revokes it and clears the row; scripts/purge_orphans.py clears it.
CREATE TABLE apple_grants (
    user_id       TEXT PRIMARY KEY,
    refresh_token TEXT NOT NULL,
    kept_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE apple_grants ENABLE ROW LEVEL SECURITY;

-- Owned by study/missions.py (plan 331) -- 任務. A row a mission assigned to
-- a learner for a local day or week ('bonus' is the day's three done): the
-- goal, the credits and the XP are written on it and never change, so the
-- goal is the one the learner's history gave when it was assigned.
-- Progress is never stored, only `done_at` (the logs say the rest) and
-- `paid_at` (the conditional UPDATE that sets it is what pays once).
CREATE TABLE missions (
    user_id  TEXT NOT NULL,
    scope    TEXT NOT NULL,
    period   DATE NOT NULL,
    kind     TEXT NOT NULL,
    slot     SMALLINT NOT NULL,
    target   INTEGER NOT NULL,
    baseline INTEGER,
    credits  SMALLINT NOT NULL,
    xp       SMALLINT NOT NULL,
    platform TEXT,
    done_at  TIMESTAMPTZ,
    paid_at  TIMESTAMPTZ,
    PRIMARY KEY (user_id, scope, period, kind)
);
ALTER TABLE missions ENABLE ROW LEVEL SECURITY;

-- Owned by study/missions.py, beside it: a discovery (a feature seen once)
-- or an achievement (a milestone), once a learner, ever. A station's plate
-- is this row.
CREATE TABLE mission_marks (
    user_id    TEXT NOT NULL,
    key        TEXT NOT NULL,
    class      TEXT NOT NULL,
    credits    SMALLINT NOT NULL,
    xp         SMALLINT NOT NULL,
    reached_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    paid_at    TIMESTAMPTZ,
    PRIMARY KEY (user_id, key)
);
ALTER TABLE mission_marks ENABLE ROW LEVEL SECURITY;

-- Owned by study/referral.py (plan 332) -- 縁. A row per filleul: the parrain
-- they named, when it was asked, accepted or refused, when the account was
-- found to have an address, when the filleul converted (three days of study
-- in the first fourteen), when the parrain let them go, when they were told.
-- Erased with either learner's account.
CREATE TABLE referrals (
    filleul_id   TEXT PRIMARY KEY,
    sponsor_id   TEXT NOT NULL,
    asked_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    accepted_at  TIMESTAMPTZ,
    refused_at   TIMESTAMPTZ,
    verified_at  TIMESTAMPTZ,
    converted_at TIMESTAMPTZ,
    released_at  TIMESTAMPTZ,
    told_at      TIMESTAMPTZ
);
ALTER TABLE referrals ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_referrals_sponsor
ON referrals(sponsor_id);

-- Owned by study/referral.py, beside it: a reward a parrain earned through a
-- filleul (the conversion, an active week, a week of the pass), stamped when
-- paid, with what the month's cap left of it.
CREATE TABLE referral_rewards (
    sponsor_id   TEXT NOT NULL,
    filleul_id   TEXT NOT NULL,
    kind         TEXT NOT NULL,
    period       DATE NOT NULL,
    credits      SMALLINT NOT NULL,
    done_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    paid_at      TIMESTAMPTZ,
    paid         SMALLINT,
    PRIMARY KEY (filleul_id, kind, period)
);
ALTER TABLE referral_rewards ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_referral_rewards_sponsor
ON referral_rewards(sponsor_id);
