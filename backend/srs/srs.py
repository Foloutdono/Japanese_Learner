import copy
import itertools
import logging
import math
import threading
from collections import OrderedDict
from datetime import date, datetime, timedelta, timezone
from psycopg2.extras import execute_values
from typing import Any

from core.rls import enable_rls

from .models import CardState
from .scheduler import LEARNING_STEPS, Scheduler, clamp_quality
from .storage import Storage
from . import xp as xp_math
from . import ladder

logger = logging.getLogger(__name__)

# ── 所要 — how long a review takes (plan 135) ─────────────────
# The fare gate prints what a run will take beside what it holds. A gap
# of PACE_BREAK or more between two reviews is a pause, not a card, and
# under PACE_MIN_GAPS short gaps the figure would be a guess.
PACE_DAYS = 14
PACE_SAMPLE = 400
PACE_BREAK = 120
PACE_MIN_GAPS = 20

# ── 走行 — the runs the pace is read from (plan 175) ──────────
# The gap pace above is the learner's speed card to card, and a real run
# is slower than that: a pause of a few minutes to look something up, a
# kanji drawn rather than tapped, a phone put down. review_log has no
# run id either, so a run is a SITTING: reviews less than RUN_BREAK
# apart. The last RUNS_KEPT of them, each at least RUN_MIN_CARDS long (a
# shorter one is a lookup, not a run), say what a card really costs
# this learner over a whole run. The figure the gate prints is the two
# paces blended, leaning on the runs as there are more of them: with
# PACE_PRIOR_RUNS runs it is half each, with none it is the gap pace.
RUN_BREAK = 600
RUNS_KEPT = 20
RUN_MIN_CARDS = 10
# review_log is trimmed to no fewer than 35 days of rows
# (scripts/compact_review_log.py's MIN_RETENTION_DAYS), so no further
# back than that can be read.
RUN_DAYS = 35
RUN_SAMPLE = 2000
PACE_PRIOR_RUNS = 3

# The interval, in days, at which a card counts as mastered. The SQL
# counts below spell the same 21 out inline.
MASTERED_DAYS = 21

# How many misses, over a card's life in a mode, make it stuck there
# until it is mastered (plan 367): recall a day later has fallen from
# 97% to about 70% by then, and showing the same bare card sooner has
# been tried that many times. Read off card_modes.lapses, which counts
# every miss, in the learning steps too; never stored.
STUCK_MISSES = 4

# The grade an answer to the level rule's check must reach to keep the
# card known (plan 224): the scheduler's pass, and the ladder's.
CHECK_PASS = 3

# A card's first sighting, for the pace and the journey, is never a
# check it passed (plan 224): a word the learner already knew, confirmed,
# was learnt on no day here, and counted as met it spent the day's new
# cards -- an N3 boarder answering the morning's N5 checks was then
# served no N3 card at all. A check MISSED is met that day: the card
# starts as new (review above) and is the pace's like any other.
_NOT_A_KEPT_CHECK = f" AND NOT (assumed AND quality >= {CHECK_PASS})"

# The same rule for a reader that takes a card's FIRST answer (plan 357).
# Dropping the kept check's row alone left the card's next review as its
# earliest: a kana known since the boarding, checked in October, read as
# met for the first time at its second review in December and spent a
# new card's place (16 of one learner's 21 in a day). So the rows carry
# whether each is a kept check, and a card (or a pair) that opened on
# one was never met: group by it, with this HAVING.
_KEPT = f"(assumed AND quality >= {CHECK_PASS}) AS kept"
_MET = ("HAVING (MIN(at) FILTER (WHERE kept) IS NULL "
        "OR MIN(at) FILTER (WHERE NOT kept) < MIN(at) FILTER (WHERE kept))")


def seconds_per_review(times) -> int | None:
    """The median gap, in whole seconds, between consecutive reviews
    under PACE_BREAK apart; None under PACE_MIN_GAPS of them. `times` in
    any order."""
    ordered = sorted(times)
    gaps = sorted(
        (b - a).total_seconds() for a, b in zip(ordered, ordered[1:])
        if 0 < (b - a).total_seconds() < PACE_BREAK
    )
    if len(gaps) < PACE_MIN_GAPS:
        return None
    mid = len(gaps) // 2
    median = gaps[mid] if len(gaps) % 2 else (gaps[mid - 1] + gaps[mid]) / 2
    return max(1, round(median))


def runs_of(times) -> list[list]:
    """The sittings in `times` (any order), oldest first: a gap of
    RUN_BREAK or more closes one."""
    runs: list[list] = []
    for t in sorted(times):
        if runs and (t - runs[-1][-1]).total_seconds() < RUN_BREAK:
            runs[-1].append(t)
        else:
            runs.append([t])
    return runs


def run_paces(times) -> list[float]:
    """Seconds a card took in each of the learner's last RUNS_KEPT runs,
    newest last: first review to last, over the cards after the first
    (the first has no start to measure from). A sitting under
    RUN_MIN_CARDS reviews is not a run and is left out before the twenty
    are counted."""
    runs = [r for r in runs_of(times) if len(r) >= RUN_MIN_CARDS]
    return [
        (r[-1] - r[0]).total_seconds() / (len(r) - 1)
        for r in runs[-RUNS_KEPT:]
    ]


def personal_pace(times, recent=None) -> int | None:
    """What a review takes this learner, in whole seconds: the median of
    the last runs' seconds a card, blended with the gap pace
    (seconds_per_review) by how many runs there were -- PACE_PRIOR_RUNS
    runs weigh as much as the gap pace. Either alone when the other is
    missing; None when neither can say. `times` is every review the runs
    are read from, `recent` the ones the gap pace is (all of `times` when
    not given); both in any order."""
    gap_pace = seconds_per_review(times if recent is None else recent)
    paces = sorted(run_paces(times))
    if not paces:
        return gap_pace
    mid = len(paces) // 2
    run_pace = paces[mid] if len(paces) % 2 else (paces[mid - 1] + paces[mid]) / 2
    if gap_pace is None:
        return max(1, round(run_pace))
    k = len(paces)
    return max(1, round((k * run_pace + PACE_PRIOR_RUNS * gap_pace) / (k + PACE_PRIOR_RUNS)))


# ── 終着 — the day cleared (plan 191) ─────────────────────────
# The xp_ledger source the day's bonus is paid under. Not a day studied
# (_studied_days) nor a practice answer (get_daily_practice_counts).
DAY_CLEAR_SOURCE = "day_clear"
# What a mission pays in XP (plan 331, study/missions.py): a bonus, like
# the day's clear, so neither is a day studied nor a practice answer.
MISSION_SOURCE = "mission"
# What a referral pays a learner on the pass in XP (plan 332, study/referral.py):
# a bonus too, and more: it counts for the level and never on the 番付 (the
# owner's rule, "the referral gives no ranking XP"), so the board's sums read
# the ledger without it (BOARD_LEDGER).
REFERRAL_SOURCE = "referral"
NOT_STUDY_SOURCES = [DAY_CLEAR_SOURCE, MISSION_SOURCE, REFERRAL_SOURCE]
BOARD_LEDGER = f"(SELECT user_id, xp, awarded_at FROM xp_ledger WHERE source <> '{REFERRAL_SOURCE}') AS board_ledger"

# The week row's day names, Monday first (date.weekday()).
WEEKDAY_KANJI = "月火水木金土日"


def streak_of(studied: set, rested: set, today) -> dict[str, int]:
    """The current and longest streak over `studied` days, walking
    through the `rested` ones -- days a rest ticket bridged (plan 191),
    which keep a streak unbroken but are not counted in it.

    The current streak is walked back from today, or from yesterday
    while today is not yet studied: a streak is alive until tonight."""
    if not studied:
        return {"current": 0, "longest": 0}
    one = timedelta(days=1)
    current = 0
    cursor = today if today in studied else today - one
    while cursor in studied or cursor in rested:
        if cursor in studied:
            current += 1
        cursor -= one
    longest = run = 0
    prev = None
    for day in sorted(studied | rested):
        if prev is None or day - prev != one:
            run = 0
        if day in studied:
            run += 1
        longest = max(longest, run)
        prev = day
    return {"current": current, "longest": longest}


def _not_set_aside(column: str) -> str:
    """SQL: the card in `column` (a namespaced id) is not set aside
    (card_set_aside, plan 328). Spliced into every reader that serves a
    card or counts what is owed -- due, new, the forecast, the next due
    -- so a card set aside is gone from the gate, the run, every section
    session and tomorrow alike, and back in all of them once taken back.
    `column` is always a literal of this module, never input."""
    return f"NOT EXISTS (SELECT 1 FROM card_set_aside sa WHERE sa.card_id = {column})"


class SRSEngine:
    """Database-backed SRS engine that uses the scheduler and storage helpers."""

    def __init__(self, database_url: str, servable_modes: list[str] | None = None):
        self.database_url = database_url
        self.storage = Storage(database_url)
        self.scheduler = Scheduler()
        # The modes the app can actually put in front of a learner. See
        # _servable_filter for what it is for and why it arrives as an
        # argument rather than an import.
        self._servable_modes = list(servable_modes) if servable_modes is not None else None
        self._history_lock = threading.Lock()
        self._history_gen: dict[str, int] = {}
        self._history: OrderedDict[tuple, tuple[int, Any]] = OrderedDict()
        self._init_db()

    # -- The learner's history, read once per change (plan 212) ----
    #
    # Lifetime XP, the total of reviews, the days studied and the best
    # run are each an aggregate over the learner's whole history, and
    # Today and the profile asked them on every open -- the best run a
    # window function over every review ever, ~40 ms at 40k reviews.
    # None of them moves until the learner writes to that history, so
    # each is kept under the learner's GENERATION, which every write
    # moves on once it has committed (_history_changed): a write
    # committed while a value was being read leaves it under a
    # generation already gone, so it is never served.
    #
    # The writes are review_log (_log_review), xp_ledger (award_xp,
    # record_day_clear), and the erasures (forget_history: the stats
    # reset, the account's deletion). scripts/compact_review_log moves
    # rows without changing any of these figures, so a value kept
    # across it is still true. In process: the API is one worker
    # (render.yaml's start command); a second would need this moved.
    _HISTORY_MAX = 8192
    _gen_counter = itertools.count(1)

    def _remembered(self, user_id: str, name: tuple, compute):
        with self._history_lock:
            gen = self._history_gen.get(user_id, 0)
            hit = self._history.get((user_id, *name))
            if hit is not None and hit[0] == gen:
                self._history.move_to_end((user_id, *name))
                return hit[1]
        value = compute()
        with self._history_lock:
            self._history[(user_id, *name)] = (gen, value)
            self._history.move_to_end((user_id, *name))
            while len(self._history) > self._HISTORY_MAX:
                self._history.popitem(last=False)
        return value

    def _history_changed(self, user_id: str) -> None:
        with self._history_lock:
            if len(self._history_gen) >= self._HISTORY_MAX:
                # Forgetting the generations forgets what they guarded.
                self._history_gen.clear()
                self._history.clear()
            self._history_gen[user_id] = next(self._gen_counter)

    def forget_all_history(self) -> None:
        """Every learner's kept history (the tests, which write the
        tables directly between requests)."""
        with self._history_lock:
            self._history_gen.clear()
            self._history.clear()

    def forget_history(self, user_id: str) -> None:
        """The learner's history was erased or rewritten outside a
        review or an award (the stats reset, the account's deletion)."""
        self._history_changed(user_id)

    # -- Servable modes ----------------------------------------
    #
    # Not every row in card_modes has a session behind it. The reading
    # and translation screens schedule the vocabulary word their
    # sentence practises under a mode of their own (sentence.reading /
    # sentence.translation) that no queue offers -- those tracks are
    # cleared opportunistically, the next time a sentence happens to
    # feature that word.
    #
    # /api/stats already dropped them from its per-section bars (its
    # `if loc is None: continue`), so without this the same screen
    # counted them in the interval ladder and not in the bars beside it,
    # and the mastery count moved for progress the learner could neither
    # see nor act on.
    #
    # The rule this draws, in two halves:
    #
    #   card_modes is DECK PROGRESS -- filtered to what can be served.
    #
    #   review_log is read for two different things, and only one of
    #   them is ACTIVITY. What the learner DID (reviews, XP, streak,
    #   best day, perfect runs) is not filtered: reading a sentence is
    #   real study and counts everywhere effort counts. But the
    #   first-ever-review query behind the daily new-card pace is not a
    #   record of effort, it is a BUDGET the deck queue spends
    #   (core/pace.py -> new_card_limit -> how many new cards vocab,
    #   kanji, kana and grammar will introduce today). A sentence review
    #   resolves to the very card id the vocab deck uses, so leaving it
    #   unfiltered let one reading session zero a learner's new-card
    #   allowance for the day -- and the tracks that spent it were
    #   invisible in Today, the stats bars and the ladder. A budget is
    #   filtered to whoever spends it.
    #
    # Passed in rather than imported because srs/ sits below study/ and
    # imports nothing from it; core/srs_instance.py, the one place this
    # engine is constructed, supplies study.modes.SRS_MODES. Left as
    # None the engine counts every mode, which is the old behaviour.
    def _servable_filter(self) -> tuple[str, tuple]:
        """SQL fragment and params restricting a card_modes read.

        Returns ("", ()) when no set was supplied, so a caller can splice
        both in unconditionally.
        """
        if self._servable_modes is None:
            return "", ()
        return " AND mode = ANY(%s)", (self._servable_modes,)

    def _log_sql(self, label: str, sql: str, params: Any = None) -> None:
        # logger.info("SRS SQL %s sql=%s params=%r", label, sql, params)
        pass

    @staticmethod
    def _user_prefix_pattern(user_id: str) -> str:
        """Build a safe LIKE pattern matching '{user_id}:%' (escapes %, _, \\)."""
        safe_user_id = user_id.replace("\\", "\\\\").replace("%", r"\%").replace("_", r"\_")
        return f"{safe_user_id}:%"

    def _init_db(self) -> None:
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                self._log_sql("create_cards_table", """
                    CREATE TABLE IF NOT EXISTS cards (
                        id TEXT PRIMARY KEY
                    )
                """)
                cur.execute("""
                    CREATE TABLE IF NOT EXISTS cards (
                        id TEXT PRIMARY KEY
                    )
                """)
                enable_rls(cur, "cards")

                self._log_sql("drop_stale_data_col", "ALTER TABLE cards DROP COLUMN IF EXISTS data")
                cur.execute("ALTER TABLE cards DROP COLUMN IF EXISTS data")

                self._log_sql("create_card_modes_table", """
                    CREATE TABLE IF NOT EXISTS card_modes (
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
                        FOREIGN KEY(card_id) REFERENCES cards(id) ON DELETE CASCADE
                    )
                """)
                cur.execute("""
                    CREATE TABLE IF NOT EXISTS card_modes (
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
                        FOREIGN KEY(card_id) REFERENCES cards(id) ON DELETE CASCADE
                    )
                """)
                enable_rls(cur, "card_modes")

                self._log_sql("create_due_index", """
                    CREATE INDEX IF NOT EXISTS idx_due_reviews
                    ON card_modes(mode, next_review)
                """)
                cur.execute("""
                    CREATE INDEX IF NOT EXISTS idx_due_reviews
                    ON card_modes(mode, next_review)
                """)
                self._log_sql("create_due_lookup_index", """
                    CREATE INDEX IF NOT EXISTS idx_due_lookup
                    ON card_modes(mode, total_reviews, next_review)
                """)
                cur.execute("""
                    CREATE INDEX IF NOT EXISTS idx_due_lookup
                    ON card_modes(mode, total_reviews, next_review)
                """)

                self._log_sql("create_review_log_table", """
                    CREATE TABLE IF NOT EXISTS review_log (
                        id BIGSERIAL PRIMARY KEY,
                        card_id TEXT NOT NULL,
                        mode TEXT NOT NULL,
                        quality SMALLINT NOT NULL,
                        reviewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                    )
                """)
                cur.execute("""
                    CREATE TABLE IF NOT EXISTS review_log (
                        id BIGSERIAL PRIMARY KEY,
                        card_id TEXT NOT NULL,
                        mode TEXT NOT NULL,
                        quality SMALLINT NOT NULL,
                        reviewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                    )
                """)
                enable_rls(cur, "review_log")

                self._log_sql("create_review_log_card_index", """
                    CREATE INDEX IF NOT EXISTS idx_review_log_card_id
                    ON review_log(card_id, reviewed_at)
                """)
                cur.execute("""
                    CREATE INDEX IF NOT EXISTS idx_review_log_card_id
                    ON review_log(card_id, reviewed_at)
                """)

                self._log_sql("add_review_log_xp_earned", """
                    ALTER TABLE review_log
                    ADD COLUMN IF NOT EXISTS xp_earned INTEGER NOT NULL DEFAULT 0
                """)
                cur.execute("""
                    ALTER TABLE review_log
                    ADD COLUMN IF NOT EXISTS xp_earned INTEGER NOT NULL DEFAULT 0
                """)

                # The level rule's check (plan 224): the row is the first
                # answer to a card seed_known marked known. A constant
                # default, so Postgres adds it without rewriting the table.
                self._log_sql("add_review_log_assumed", """
                    ALTER TABLE review_log
                    ADD COLUMN IF NOT EXISTS assumed BOOLEAN NOT NULL DEFAULT FALSE
                """)
                cur.execute("""
                    ALTER TABLE review_log
                    ADD COLUMN IF NOT EXISTS assumed BOOLEAN NOT NULL DEFAULT FALSE
                """)

                # The key the device gave the answer (plan 368): an answer
                # whose reply was lost is posted again, minutes or a day
                # later, and this is what says it is already written
                # (core/answers.py). Null for one that came without a key.
                # The index is not unique: _save_state has moved the card
                # by the time the row is written, so a violation there
                # would lose the row and keep the move.
                self._log_sql("add_review_log_client_key", """
                    ALTER TABLE review_log
                    ADD COLUMN IF NOT EXISTS client_key TEXT
                """)
                cur.execute("""
                    ALTER TABLE review_log
                    ADD COLUMN IF NOT EXISTS client_key TEXT
                """)
                self._log_sql("create_review_log_client_key_index", """
                    CREATE INDEX IF NOT EXISTS idx_review_log_client_key
                    ON review_log(client_key) WHERE client_key IS NOT NULL
                """)
                cur.execute("""
                    CREATE INDEX IF NOT EXISTS idx_review_log_client_key
                    ON review_log(client_key) WHERE client_key IS NOT NULL
                """)

                # XP that isn't a review. review_log.xp_earned used to
                # *be* lifetime XP, so anything else worth rewarding had
                # nowhere to live except a fake review row — which would
                # have inflated review counts and streaks. A separate
                # ledger keeps the two kinds of XP apart at the source;
                # the three places that add them back up (get_lifetime_xp,
                # get_leaderboard, get_user_rank) union the tables
                # explicitly.
                sql = """
                    CREATE TABLE IF NOT EXISTS xp_ledger (
                        id BIGSERIAL PRIMARY KEY,
                        user_id TEXT NOT NULL,
                        source TEXT NOT NULL,
                        ref TEXT,
                        xp INTEGER NOT NULL,
                        awarded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                    )
                """
                self._log_sql("create_xp_ledger_table", sql)
                cur.execute(sql)
                enable_rls(cur, "xp_ledger")

                sql = "CREATE INDEX IF NOT EXISTS idx_xp_ledger_user ON xp_ledger(user_id)"
                self._log_sql("create_xp_ledger_index", sql)
                cur.execute(sql)

                # ── The prefix indexes (plan 078) ────────────────────
                # Every per-user read on these two tables is
                # `card_id LIKE 'uuid:%'` — the card id namespacing from
                # core/auth.py is the only thing that scopes a row to a
                # learner. A plain btree cannot serve that: under any
                # collation but C, LIKE 'x%' is not a range the default
                # operator class can walk, so idx_review_log_card_id
                # above is skipped and the planner reads the WHOLE table
                # to answer "what is this learner's XP". Measured on
                # 200k rows: seq scan 27ms, 196k rows discarded, and it
                # grows with every OTHER learner's history.
                #
                # text_pattern_ops is the operator class that does index
                # a prefix. Kept ALONGSIDE the plain index rather than
                # replacing it: the plain one still serves the equality
                # lookups (card_id = %s) that scripts/ and the id
                # migration use, and text_pattern_ops does not.
                sql = """
                    CREATE INDEX IF NOT EXISTS idx_review_log_card_prefix
                    ON review_log(card_id text_pattern_ops, reviewed_at)
                """
                self._log_sql("create_review_log_prefix_index", sql)
                cur.execute(sql)

                sql = """
                    CREATE INDEX IF NOT EXISTS idx_card_modes_card_prefix
                    ON card_modes(card_id text_pattern_ops)
                """
                self._log_sql("create_card_modes_prefix_index", sql)
                cur.execute(sql)

                # ── The rollup (plan 078) ───────────────────────────
                # review_log is not an audit log: lifetime XP, level,
                # total reviews, the streak, the 番付 standing and the
                # daily-new budget are all SUM/COUNT/MIN over it, so
                # trimming it by date would visibly reset every
                # learner's profile. These three tables are what makes
                # trimming safe — the old rows are FOLDED IN here
                # before they are deleted, and the readers below add
                # the two halves back together.
                #
                # Empty, they contribute nothing and every figure is
                # exactly what it was: the compaction is opt-in, and
                # runs only from scripts/compact_review_log.py.

                # One row per (learner, UTC day, UTC hour): what
                # get_lifetime_xp, get_total_reviews, _studied_days,
                # get_daily_review_counts, get_review_hours,
                # get_quality_mix and the two leaderboard sums each need
                # from a compacted day. The hour is in the key because
                # get_review_hours buckets by it; that still bounds the
                # table at 24 rows per learner per day, against the
                # hundreds of reviews a real day holds.
                sql = """
                    CREATE TABLE IF NOT EXISTS review_daily (
                        user_id TEXT NOT NULL,
                        day DATE NOT NULL,
                        hour SMALLINT NOT NULL,
                        reviews INTEGER NOT NULL DEFAULT 0,
                        xp INTEGER NOT NULL DEFAULT 0,
                        q0 INTEGER NOT NULL DEFAULT 0,
                        q1 INTEGER NOT NULL DEFAULT 0,
                        q2 INTEGER NOT NULL DEFAULT 0,
                        q3 INTEGER NOT NULL DEFAULT 0,
                        q4 INTEGER NOT NULL DEFAULT 0,
                        q5 INTEGER NOT NULL DEFAULT 0,
                        PRIMARY KEY (user_id, day, hour)
                    )
                """
                self._log_sql("create_review_daily_table", sql)
                cur.execute(sql)
                enable_rls(cur, "review_daily")

                # The first time each (card, mode) was ever answered.
                # get_new_items_today and get_journey_item_counts are
                # MIN(reviewed_at) queries: without this, compacting a
                # card's only review would make a card met two years ago
                # count as NEW again — spending the learner's daily
                # new-card allowance on cards they already know, and
                # moving the journey's promised total. Kept per
                # (card, mode) because both queries filter to servable
                # modes BEFORE taking the minimum.
                sql = """
                    CREATE TABLE IF NOT EXISTS card_first_review (
                        card_id TEXT NOT NULL,
                        mode TEXT NOT NULL,
                        first_at TIMESTAMPTZ NOT NULL,
                        PRIMARY KEY (card_id, mode)
                    )
                """
                self._log_sql("create_card_first_review_table", sql)
                cur.execute(sql)
                enable_rls(cur, "card_first_review")

                sql = """
                    CREATE INDEX IF NOT EXISTS idx_card_first_review_prefix
                    ON card_first_review(card_id text_pattern_ops)
                """
                self._log_sql("create_card_first_review_index", sql)
                cur.execute(sql)

                # How far compaction has run per learner, plus the one
                # figure that cannot be rebuilt from a daily rollup:
                # get_best_quality_streak counts consecutive ROWS, so a
                # run is only visible while the rows are. best_run is
                # the longest run wholly inside compacted history and
                # best_run_min the threshold it was measured at (the
                # stored figure is ignored for any other threshold,
                # rather than quietly answering the wrong question).
                # A run STRADDLING the cut is counted as its two halves
                # — the one documented loss, and only ever downward.
                sql = """
                    CREATE TABLE IF NOT EXISTS review_compaction (
                        user_id TEXT PRIMARY KEY,
                        compacted_through TIMESTAMPTZ NOT NULL,
                        best_run INTEGER NOT NULL DEFAULT 0,
                        best_run_min SMALLINT NOT NULL DEFAULT 4,
                        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                    )
                """
                self._log_sql("create_review_compaction_table", sql)
                cur.execute(sql)
                enable_rls(cur, "review_compaction")

                # ── 終着 — the day cleared (plan 191) ───────────────
                # One row per day a learner emptied the day's queue,
                # written once: the primary key is what pays the day's
                # bonus once (record_day_clear inserts first, and a
                # conflict is a day already paid). It is also the ticket
                # book -- a row with a milestone is a ticket earned
                # (get_day_tickets). The XP itself is an xp_ledger row
                # (source 'day_clear'), which _studied_days and
                # get_daily_practice_counts leave out: being paid for a
                # day is not studying on it.
                sql = """
                    CREATE TABLE IF NOT EXISTS day_clears (
                        user_id TEXT NOT NULL,
                        day DATE NOT NULL,
                        streak INTEGER NOT NULL,
                        bonus INTEGER NOT NULL,
                        jackpot INTEGER NOT NULL,
                        milestone INTEGER,
                        cleared_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                        PRIMARY KEY (user_id, day)
                    )
                """
                self._log_sql("create_day_clears_table", sql)
                cur.execute(sql)
                enable_rls(cur, "day_clears")

                # 運休 — rest days. A ticket per milestone day of seven
                # or more cleared, REST_HELD_MAX held at most; used_on
                # is the missed day it bridged (bridge_rest_days), and
                # seen_at when the learner was told so on Today.
                sql = """
                    CREATE TABLE IF NOT EXISTS rest_tickets (
                        id SERIAL PRIMARY KEY,
                        user_id TEXT NOT NULL,
                        earned_on DATE NOT NULL,
                        milestone INTEGER NOT NULL,
                        used_on DATE,
                        seen_at TIMESTAMPTZ
                    )
                """
                self._log_sql("create_rest_tickets_table", sql)
                cur.execute(sql)
                enable_rls(cur, "rest_tickets")

                sql = "CREATE INDEX IF NOT EXISTS idx_rest_tickets_user ON rest_tickets(user_id)"
                self._log_sql("create_rest_tickets_index", sql)
                cur.execute(sql)

                # 回送 — the cards a learner set aside (plan 328): a
                # word they do not want to learn (テープレコーダー, old
                # tech), never served again in any mode until they take
                # it back. Keyed by the namespaced card id, as card_modes
                # is, so every reader below excludes it on the primary
                # key; user_id is beside it for the listing and the
                # account's deletion. The schedule is not touched: taken
                # back, a card resumes where it stood.
                sql = """
                    CREATE TABLE IF NOT EXISTS card_set_aside (
                        card_id TEXT PRIMARY KEY,
                        user_id TEXT NOT NULL,
                        set_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                    )
                """
                self._log_sql("create_card_set_aside_table", sql)
                cur.execute(sql)
                enable_rls(cur, "card_set_aside")

                sql = "CREATE INDEX IF NOT EXISTS idx_card_set_aside_user ON card_set_aside(user_id, set_at)"
                self._log_sql("create_card_set_aside_index", sql)
                cur.execute(sql)


    def _ensure_card(self, card_id: str) -> None:
        with self.storage.cursor() as cur:
            sql = "INSERT INTO cards(id) VALUES (%s) ON CONFLICT(id) DO NOTHING"
            self._log_sql("ensure_card", sql, (card_id,))
            cur.execute(sql, (card_id,))

    # ensure_cards(card_ids, mode) used to live here. It bulk-inserted a
    # `cards` row and a 13-column `card_modes` row per deck card per mode,
    # purely so get_new_cards' old `FROM cards` JOIN had rows to find —
    # 3,476 + 3,476 inserts to open N1 vocab and serve ten cards.
    #
    # Both halves are gone. get_new_cards now selects over the id list its
    # caller already has, so nothing needs materialising to be served, and
    # `_ensure_card` above covers the one row the FK genuinely requires,
    # on the review that creates the scheduler state. Removed rather than
    # kept unused: a bulk row-writer sitting on the engine with no callers
    # is an invitation to put the pre-write back.

    def _state_from_row(self, row: Any) -> CardState:
        return CardState(
            card_id=row['card_id'],
            mode=row['mode'],
            difficulty=float(row['difficulty'] or 2.5),
            stability=float(row['stability'] or 0.0),
            interval_days=int(row['interval_days'] or 0),
            repetitions=int(row['repetitions'] or 0),
            lapses=int(row['lapses'] or 0),
            learning_step=int(row['learning_step'] or 0),
            is_learning=bool(row['is_learning']),
            next_review=row['next_review'] or datetime.now(timezone.utc),
            total_reviews=int(row['total_reviews'] or 0),
            correct_reviews=int(row['correct_reviews'] or 0),
            last_quality=int(row['last_quality'] or -1),
        )

    def _load_state(self, card_id: str, mode: str) -> CardState:
        self._ensure_card(card_id)
        with self.storage.cursor() as cur:
            sql = """
                SELECT card_id, mode, difficulty, stability, interval_days,
                       repetitions, lapses, learning_step, is_learning,
                       next_review, total_reviews, correct_reviews, last_quality
                FROM card_modes
                WHERE card_id = %s AND mode = %s
            """
            self._log_sql("load_state", sql, (card_id, mode))
            cur.execute(sql, (card_id, mode))
            row = cur.fetchone()
        if row is None:
            return CardState(card_id=card_id, mode=mode)
        return self._state_from_row(row)

    def _save_state(self, state: CardState) -> None:
        self._ensure_card(state.card_id)
        with self.storage.cursor() as cur:
            sql = """
                INSERT INTO card_modes(
                        card_id, mode, difficulty, stability, interval_days,
                        repetitions, lapses, learning_step, is_learning,
                        next_review, total_reviews, correct_reviews, last_quality
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    ON CONFLICT(card_id, mode) DO UPDATE SET
                        difficulty = EXCLUDED.difficulty,
                        stability = EXCLUDED.stability,
                        interval_days = EXCLUDED.interval_days,
                        repetitions = EXCLUDED.repetitions,
                        lapses = EXCLUDED.lapses,
                        learning_step = EXCLUDED.learning_step,
                        is_learning = EXCLUDED.is_learning,
                        next_review = EXCLUDED.next_review,
                        total_reviews = EXCLUDED.total_reviews,
                        correct_reviews = EXCLUDED.correct_reviews,
                        last_quality = EXCLUDED.last_quality
                """
            params = (
                state.card_id,
                state.mode,
                state.difficulty,
                state.stability,
                state.interval_days,
                state.repetitions,
                state.lapses,
                state.learning_step,
                state.is_learning,
                state.next_review or datetime.now(timezone.utc),
                state.total_reviews,
                state.correct_reviews,
                state.last_quality,
            )
            self._log_sql("save_state", sql, params)
            cur.execute(sql, params)

    def _to_dict(self, state: CardState) -> dict[str, Any]:
        return {
            "card_id": state.card_id,
            "mode": state.mode,
            "difficulty": state.difficulty,
            "stability": state.stability,
            "interval": state.interval_days,
            "interval_days": state.interval_days,
            "repetitions": state.repetitions,
            "lapses": state.lapses,
            "learning_step": state.learning_step,
            "is_learning": state.is_learning,
            "next_review": state.next_review.isoformat() if state.next_review else None,
            "total_reviews": state.total_reviews,
            "correct_reviews": state.correct_reviews,
            "last_quality": state.last_quality,
        }

    def review(self, card_id: str, mode: str, quality: int, *,
               key: str | None = None, at: datetime | None = None) -> dict[str, Any]:
        """Schedule the card on the answer, log it, and say what moved.

        `key` is the device's name for this answer and `at` the instant it
        was given, for one that reached the server late (plan 368,
        core/answers.py, which is what decides whether to call this at
        all). The card is scheduled from `at` and the row dated by it;
        without one, now."""
        # Clamped before the card is touched, not inside the scheduler
        # alone: review_log.quality is a SMALLINT, so a grade past 32767
        # raised on the INSERT below — after _save_state had already
        # rescheduled the card, leaving a review that moved the card but
        # logged no row and paid no XP. An in-range-but-invalid grade was
        # quieter and worse: stored as-is, it skewed get_daily_quality's
        # `quality >= 3` for good, and compute_review_xp paid the streak
        # bonus it carried then on a grade whose base XP was 0.
        quality = clamp_quality(quality)
        state = self._load_state(card_id, mode)
        # Read before the scheduler moves the state in place: whether
        # this review is a learning step's repeat, which rides free
        # (core/credits.py, fare). Every review route prices on it.
        repeat = self.is_repeat(state.total_reviews, state.is_learning)
        # And whether it is the card's first answer in this mode: a new
        # card met, which is a fare of its own (plan 342, credits.card_fare).
        # An assumption's check is no first sight (KNOWN_STATE counts one).
        first = state.total_reviews == 0
        # The level rule's check (plan 224): a card the app assumed known
        # and the learner does not know was never learned, so it is not
        # a lapse. It starts as a new card met today and answered wrong:
        # no difficulty added for good, no mastered interval kept to
        # show it full on every bar, and on the grammar ladder the whole
        # walk rather than the relapse's two steps back to mastered.
        assumed = self.is_assumed(state)
        if assumed and quality < CHECK_PASS:
            state = CardState(card_id=card_id, mode=mode)
        updated = self._schedule(state, quality, at)
        if assumed and quality >= CHECK_PASS:
            # The check passed: the real answer takes the virtual one's
            # place (plan 300), so the row counts what was answered and a
            # card's accuracy reads 1 of 1, not 2 of 2. Taken out after
            # the scheduling, which reads a row with no reviews as new
            # (the ladder's step_of). The pass grew repetitions past
            # KNOWN_STATE's, which is what tells the row from an untouched
            # one now that the count is back at one; a pass that grew
            # none (a ladder step short of mastered, under an interval
            # moved by hand) keeps the virtual check rather than read as
            # never answered and be asked again.
            if not self._virtual_checks(updated.total_reviews - 1, updated.repetitions,
                                        updated.lapses, updated.is_learning):
                updated.total_reviews -= 1
                updated.correct_reviews -= 1
        self._save_state(updated)
        xp_info = self._log_review(card_id, mode, quality, assumed=assumed, key=key, at=at)
        result = self._to_dict(updated)
        result.update(xp_info)  # xp_earned, leveled_up, new_level
        # updated.total_reviews/interval_days are already in hand from
        # the save above, so the post-review stage (new/learning/
        # mastered — same classification get_bulk_stats uses) can be
        # included here for free. Callers that used to run a second
        # get_bulk_stats([card_id], mode) just to learn this — see
        # kana.py/kanji.py/vocab.py's post_*_review — can drop that
        # extra round trip entirely and read result["stage"] instead.
        result["stage"] = self._classify_stage(updated.total_reviews, updated.interval_days)
        result["repeat"] = repeat
        result["first"] = first
        return result

    def _schedule(self, state: CardState, quality: int, now: datetime | None = None) -> CardState:
        """The row after a review: the grammar ladder walks its own steps
        (srs/ladder.py, plan 194), every other track the scheduler's."""
        if state.mode == ladder.LADDER_MODE:
            return ladder.review(state, quality, now)
        return self.scheduler.review(state, quality, now)

    @staticmethod
    def is_repeat(total_reviews: int, is_learning: bool) -> bool:
        """Whether a review of a card in this state is a learning step's
        repeat -- met before, and not graduated (or relearning a lapse).
        A repeat rides free (core/credits.py, fare); the first sight and
        every graduated review are paid."""
        return total_reviews > 0 and bool(is_learning)

    @staticmethod
    def _classify_stage(total_reviews: int, interval_days: int) -> str:
        """Single source of truth for the new/learning/mastered split
        — used by both review() (above, from an in-memory CardState)
        and get_bulk_stats() (below, from a SQL row) so the two can
        never drift apart."""
        if total_reviews == 0:
            return "new"
        if interval_days >= MASTERED_DAYS:
            return "mastered"
        return "learning"

    @staticmethod
    def _progress(total_reviews: int, interval_days: int,
                  is_learning: bool, learning_step: int) -> float:
        """How far a card is from new (0.0) to mastered (1.0), for the
        bar on a study card (plan 147). The learning steps fill the
        first half, a step each; a graduated card's interval fills the
        second, on a log scale from one day to MASTERED_DAYS, so a card
        going 2 -> 5 -> 13 days keeps visibly moving instead of
        crawling along a linear bar. Classified off the same two fields
        as _classify_stage first, so a mastered card relearning a lapse
        (its interval survives the lapse) still reads full."""
        stage = SRSEngine._classify_stage(total_reviews, interval_days)
        if stage == "new":
            return 0.0
        if stage == "mastered":
            return 1.0
        steps = len(LEARNING_STEPS)
        if is_learning:
            return round(0.5 * min(max(learning_step, 0), steps) / steps, 3)
        days = max(1, interval_days)
        return round(0.5 + 0.5 * math.log(days) / math.log(MASTERED_DAYS), 3)

    @staticmethod
    def _stuck(misses: int, interval_days: int) -> bool:
        """Whether a card missed `misses` times is stuck: it has been
        missed STUCK_MISSES times and is not mastered. A mastered card
        that slips keeps its interval, so it is not."""
        return misses >= STUCK_MISSES and interval_days < MASTERED_DAYS

    @staticmethod
    def whole_cards(progresses) -> int:
        """How many cards a set of progresses adds up to, as a figure to
        print (plan 184). A card in progress counts for how far it has
        come (_progress: 0.0 new, 1.0 mastered), so a week of work shows
        on every bar instead of reading 0 until a first card has held
        for 21 days -- and the sum is shown without its fraction, 11.5
        cards' worth reading 11, so a figure never claims a card that is
        only half known. Summed in thousandths, the precision _progress
        rounds to, so float drift cannot leave a sum that is exactly 12
        reading 11."""
        return sum(round(p * 1000) for p in progresses) // 1000

    def get_bulk_progress(self, card_ids: list[str], mode: str) -> dict[str, float]:
        """_progress for each of `card_ids` in `mode`, 0.0 for a card
        with no row yet. Same shape and scope as get_bulk_stats, for the
        handful of cards a study batch serves."""
        return self._progress_of(card_ids, self._progress_rows(card_ids, mode))

    def _progress_rows(self, card_ids: list[str], mode: str) -> dict[str, Any]:
        """The rows a card's bar and its stuckness are read off, by id."""
        if not card_ids:
            return {}
        with self.storage.cursor() as cur:
            sql = """
                SELECT card_id, total_reviews, interval_days, is_learning, learning_step, lapses
                FROM card_modes
                WHERE mode = %s AND card_id = ANY(%s)
            """
            self._log_sql("get_bulk_progress", sql, (mode, card_ids))
            cur.execute(sql, (mode, card_ids))
            return {row['card_id']: row for row in cur.fetchall()}

    def _progress_of(self, card_ids: list[str], rows: dict[str, Any]) -> dict[str, float]:
        result: dict[str, float] = {}
        for card_id in card_ids:
            row = rows.get(card_id)
            result[card_id] = 0.0 if not row else self._progress(
                int(row['total_reviews'] or 0), int(row['interval_days'] or 0),
                bool(row['is_learning']), int(row['learning_step'] or 0),
            )
        return result

    def get_bulk_learned(self, card_ids: list[str], mode: str) -> int:
        """What `card_ids` add up to in `mode` as a figure to print --
        whole_cards over get_bulk_progress (plan 184). The `learned` of
        every scoped stats route, so a platform's figure moves with the
        work and reads what the stop's figure reads."""
        return self.whole_cards(self.get_bulk_progress(card_ids, mode).values())

    def _log_review(self, card_id: str, mode: str, quality: int, assumed: bool = False,
                    key: str | None = None, at: datetime | None = None) -> dict[str, Any]:
        # card_id is always "{user_id}:{raw_id}" (see auth.prefixed) and
        # user_id itself is assumed colon-free everywhere else in this
        # codebase (e.g. _user_prefix_pattern's LIKE '{user_id}:%'), so
        # splitting on the first colon is safe.
        user_id = card_id.split(":", 1)[0]

        # Read lifetime XP *before* logging this review so the level
        # right before/after can be compared — this is the only way to
        # tell "just another review" apart from "that one crossed a
        # level threshold", which is the actual reward moment worth
        # calling out on the frontend (see XpToast's level-up variant).
        prior_xp = self.get_lifetime_xp(user_id)
        xp_earned = self._compute_review_xp(user_id, quality, at)

        with self.storage.cursor() as cur:
            sql = (
                "INSERT INTO review_log(card_id, mode, quality, xp_earned, assumed, client_key, reviewed_at) "
                "VALUES (%s, %s, %s, %s, %s, %s, COALESCE(%s, NOW()))"
            )
            params = (card_id, mode, quality, xp_earned, assumed, key, at)
            self._log_sql("log_review", sql, params)
            cur.execute(sql, params)
        self._history_changed(user_id)
        # A day gone by that turns out studied was not a missed one (plan
        # 374): the rest ticket spent on it comes back, and the days missed
        # before it are bridged as they would have been that day.
        if at is not None and at.date() < datetime.now(timezone.utc).date():
            self.give_back_rest(user_id, at.date())
            self.bridge_rest_days(user_id, on=at.date())

        prior_level = xp_math.level_from_xp(prior_xp)
        new_level = xp_math.level_from_xp(prior_xp + xp_earned)

        return {
            "xp_earned": xp_earned,
            "leveled_up": new_level != prior_level,
            "new_level": new_level,
        }

    def answer_known(self, user_id: str, key: str) -> bool:
        """Whether this learner's answer named `key` is already written."""
        with self.storage.cursor() as cur:
            sql = "SELECT 1 FROM review_log WHERE client_key = %s AND card_id LIKE %s LIMIT 1"
            params = (key, self._user_prefix_pattern(user_id))
            self._log_sql("answer_known", sql, params)
            cur.execute(sql, params)
            return cur.fetchone() is not None

    def answered_since(self, card_id: str, mode: str, at: datetime) -> bool:
        """Whether this card was answered in this mode after `at`."""
        with self.storage.cursor() as cur:
            sql = "SELECT 1 FROM review_log WHERE card_id = %s AND mode = %s AND reviewed_at > %s LIMIT 1"
            params = (card_id, mode, at)
            self._log_sql("answered_since", sql, params)
            cur.execute(sql, params)
            return cur.fetchone() is not None

    def get_reviews_today(self, user_id: str) -> int:
        pattern = self._user_prefix_pattern(user_id)
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                sql = """
                    SELECT COUNT(*) FROM review_log
                    WHERE card_id LIKE %s
                      AND reviewed_at >= date_trunc('day', NOW())
                """
                self._log_sql("reviews_today", sql, (pattern,))
                cur.execute(sql, (pattern,))
                row = cur.fetchone()
        return int(row[0]) if row else 0

    def get_reviews_before(self, user_id: str, at: datetime) -> int:
        """The reviews of `at`'s own UTC day given before it: what a late
        answer's daily bonus counts from (plan 374), or a day brought
        back from a phone would pay its every card the first card's
        bonus."""
        at = at.astimezone(timezone.utc)
        params = (self._user_prefix_pattern(user_id),
                  datetime.combine(at.date(), datetime.min.time(), tzinfo=timezone.utc), at)
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                sql = """
                    SELECT COUNT(*) FROM review_log
                    WHERE card_id LIKE %s AND reviewed_at >= %s AND reviewed_at < %s
                """
                self._log_sql("reviews_before", sql, params)
                cur.execute(sql, params)
                return int(cur.fetchone()[0])

    # The four lines a review can be counted on, by its mode's family.
    REVIEW_LINES = ("kana", "vocab", "kanji", "grammar")

    def get_reviews_today_by_line(self, user_id: str) -> dict[str, Any]:
        """What today's reviews were (plan 199): the day's count, and the
        same split by line -- the family the mode names (kana.*, vocab.*,
        kanji.*, grammar.*), which is the line a personal deck's card is
        reviewed on too. The cleared gate draws its ring from it. Same
        day as get_reviews_today."""
        pattern = self._user_prefix_pattern(user_id)
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                sql = """
                    SELECT split_part(mode, '.', 1) AS line, COUNT(*)
                    FROM review_log
                    WHERE card_id LIKE %s
                      AND reviewed_at >= date_trunc('day', NOW())
                    GROUP BY 1
                """
                self._log_sql("reviews_today_by_line", sql, (pattern,))
                cur.execute(sql, (pattern,))
                rows = cur.fetchall()
        counts = {line: int(n) for line, n in rows}
        return {
            "total": sum(counts.values()),
            "by_line": {line: counts[line] for line in self.REVIEW_LINES if counts.get(line)},
        }

    def _compute_review_xp(self, user_id: str, quality: int, at: datetime | None = None) -> int:
        # No streak in it any more: the streak is paid once a day, when
        # the day is cleared (plan 191, xp_math.day_clear_bonus).
        given = self.get_reviews_today(user_id) if at is None else self.get_reviews_before(user_id, at)
        return xp_math.compute_review_xp(quality, given)

    def get_lifetime_xp(self, user_id: str) -> int:
        return self._remembered(user_id, ("lifetime_xp",), lambda: self._lifetime_xp(user_id))

    def _lifetime_xp(self, user_id: str) -> int:
        pattern = self._user_prefix_pattern(user_id)
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                # Three sums, not two: review_daily carries the XP of
                # every review whose row has since been compacted away.
                # It is empty until scripts/compact_review_log.py runs,
                # and adds 0 until then.
                sql = """
                    SELECT
                        (SELECT COALESCE(SUM(xp_earned), 0) FROM review_log WHERE card_id LIKE %s)
                      + (SELECT COALESCE(SUM(xp), 0) FROM review_daily WHERE user_id = %s)
                      + (SELECT COALESCE(SUM(xp), 0) FROM xp_ledger WHERE user_id = %s)
                """
                self._log_sql("get_lifetime_xp", sql, (pattern, user_id, user_id))
                cur.execute(sql, (pattern, user_id, user_id))
                row = cur.fetchone()
        return int(row[0]) if row else 0

    def award_xp(self, user_id: str, source: str, ref: str, xp: int, cur=None, at=None) -> dict[str, Any]:
        """Grant XP that didn't come from answering a card. Returns the
        same {xp_earned, leveled_up, new_level} shape review() does, so
        a reward can drop straight into the frontend's existing XpToast
        level-up celebration with no second code path.

        `cur` joins a transaction the caller holds open -- the day's
        clear (record_day_clear) pays in the same one that marks the day
        cleared, so a failure can never leave a day cleared and unpaid.
        Without it the row is written and committed on its own.

        `at` dates the row when the XP was earned earlier than it is
        written: a duel's run, paid by the read that finds it over
        (study/duels), counts on the day it was run. Now otherwise."""
        prior_xp = self.get_lifetime_xp(user_id)

        if at is None:
            sql = "INSERT INTO xp_ledger(user_id, source, ref, xp) VALUES (%s, %s, %s, %s)"
            params = (user_id, source, ref, xp)
        else:
            sql = "INSERT INTO xp_ledger(user_id, source, ref, xp, awarded_at) VALUES (%s, %s, %s, %s, %s)"
            params = (user_id, source, ref, xp, at)
        self._log_sql("award_xp", sql, params)
        if cur is not None:
            # Committed by the caller, which moves the generation on
            # once it has (record_day_clear).
            cur.execute(sql, params)
        else:
            with self.storage.cursor() as own:
                own.execute(sql, params)
            self._history_changed(user_id)

        prior_level = xp_math.level_from_xp(prior_xp)
        new_level = xp_math.level_from_xp(prior_xp + xp)
        return {
            "xp_earned": xp,
            "leveled_up": new_level != prior_level,
            "new_level": new_level,
        }

    def award_practice(self, user_id: str, source: str, ref: str, qualities: list[int]) -> dict[str, Any]:
        """The fare for a practice answer — reading, translation,
        comprehension, dictation, the mock exam — which is graded but
        schedules no card. One ledger row for the run's event (a rated
        sentence, a submitted exercise, a finished paper) at the base
        rate per quality of a card review (xp.BASE_XP_BY_QUALITY: a
        correct answer pays 7, a wrong one 1) and none of a review's
        bonus: the daily multiplier is counted off review_log, which
        these rows never enter, so a practice answer would otherwise pay
        the day's-first rate every time.

        Returns review()'s {xp_earned, leveled_up, new_level} shape, so
        every run turns it into the same fare and level board. A run
        with nothing gradable awards nothing and writes no row."""
        xp = sum(xp_math.BASE_XP_BY_QUALITY.get(q, 0) for q in qualities)
        if xp <= 0:
            return {"xp_earned": 0, "leveled_up": False, "new_level": xp_math.level_from_xp(self.get_lifetime_xp(user_id))}
        return self.award_xp(user_id, source, ref, xp)

    def get_due_cards(self, mode: str, limit: int | None = None, card_ids: list[str] | None = None) -> list[str]:
        # An empty pool is no cards, never every learner's: only None
        # means unscoped.
        if card_ids is not None and not card_ids:
            return []
        now = datetime.now(timezone.utc)
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                sql = f"""
                    SELECT card_id
                    FROM card_modes
                    WHERE mode = %s
                      AND total_reviews > 0
                      AND next_review <= %s
                      AND {_not_set_aside("card_modes.card_id")}
                """
                params: list[Any] = [mode, now]
                if card_ids:
                    sql += " AND card_id = ANY(%s)"
                    params.append(card_ids)
                sql += " ORDER BY next_review ASC"
                if limit is not None:
                    sql += " LIMIT %s"
                    params.append(limit)
                self._log_sql("get_due_cards", sql, tuple(params))
                cur.execute(sql, tuple(params))
                rows = cur.fetchall()
        return [row[0] for row in rows]

    def get_new_cards(self, mode: str, limit: int = 20, card_ids: list[str] | None = None,
                      ordered: bool = False) -> list[str]:
        """
        Cards in this mode the user has never actually reviewed.

        `ordered` keeps the caller's own `card_ids` order instead of
        shuffling. Off by default: for a level, a deck or a frequency
        tier the pool is one undifferentiated bag and random is right.
        It exists for themes, whose pool arrives sorted commonest-first
        (content/theme_data.py) — `ORDER BY random()` was silently
        discarding that, so opening "Fruits" drew マンゴー as readily as
        りんご. Ignored when `card_ids` is None; that branch has no
        caller order to preserve.

        When `card_ids` is given — which every production caller does, one
        per study endpoint — the caller's own deck list IS the universe, so
        this no longer reads the `cards` table at all. That matters because
        `FROM cards` was the ONLY reason the read path needed rows to exist
        up front: every study endpoint used to call
        `ensure_cards(card_ids, mode)` before selecting, writing one `cards`
        row and one 13-column `card_modes` row per deck card per mode purely
        so this JOIN would find something. Opening N1 vocab meant 3,476 +
        3,476 inserts for a single mode, on a request that then served ten
        cards. Selecting over the passed ids instead makes "new" a *negative*
        fact — no reviewed row exists — so nothing has to be materialised
        before a card can be served, and a row is written on first review
        instead (see review() -> _save_state).

        `total_reviews > 0` rather than `= 0` inside the NOT EXISTS: a row
        that exists but has never been reviewed still counts as new, which
        keeps the pre-existing rows in the database behaving exactly as they
        did before this change.

        The `card_ids is None` branch keeps the old whole-table scan. Its
        only caller is build_session, which is not reachable from a route
        today. (get_due_count was the other, and was deleted: it counted
        every user's due cards with no scoping at all.)
        """
        # As in get_due_cards: an empty pool is no cards, not the table.
        if card_ids is not None and not card_ids:
            return []
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                if card_ids:
                    sql = f"""
                        SELECT ids.id
                        FROM unnest(%s::text[]) WITH ORDINALITY AS ids(id, ord)
                        WHERE NOT EXISTS (
                            SELECT 1 FROM card_modes cm
                            WHERE cm.card_id = ids.id
                              AND cm.mode = %s
                              AND cm.total_reviews > 0
                        )
                          AND {_not_set_aside("ids.id")}
                        ORDER BY {"ids.ord" if ordered else "random()"}
                    """
                    params: list[Any] = [card_ids, mode]
                else:
                    sql = f"""
                        SELECT c.id
                        FROM cards c
                        LEFT JOIN card_modes cm
                          ON cm.card_id = c.id AND cm.mode = %s
                        WHERE (cm.card_id IS NULL OR cm.total_reviews = 0)
                          AND {_not_set_aside("c.id")}
                        ORDER BY random()
                    """
                    params = [mode]
                if limit is not None:
                    sql += " LIMIT %s"
                    params.append(limit)
                self._log_sql("get_new_cards", sql, tuple(params))
                cur.execute(sql, tuple(params))
                rows = cur.fetchall()
        return [row[0] for row in rows]

    def delete_cards(self, card_ids: list[str]) -> None:
        if not card_ids:
            return
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                sql_modes = "DELETE FROM card_modes WHERE card_id = ANY(%s)"
                self._log_sql("delete_cards_modes", sql_modes, (card_ids,))
                cur.execute(sql_modes, (card_ids,))
                sql_cards = "DELETE FROM cards WHERE id = ANY(%s)"
                self._log_sql("delete_cards_rows", sql_cards, (card_ids,))
                cur.execute(sql_cards, (card_ids,))

    def get_deck_stats(self, mode: str) -> dict[str, Any]:
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                sql = """
                    SELECT
                        COUNT(*) AS total,
                        COUNT(*) FILTER (WHERE cm.card_id IS NULL OR cm.total_reviews = 0) AS new,
                        COUNT(*) FILTER (WHERE cm.card_id IS NOT NULL AND cm.total_reviews > 0 AND cm.interval_days < 21) AS learning,
                        COUNT(*) FILTER (WHERE cm.card_id IS NOT NULL AND cm.total_reviews > 0 AND cm.interval_days >= 21) AS mastered,
                        COUNT(*) FILTER (WHERE cm.card_id IS NOT NULL AND cm.total_reviews > 0 AND cm.next_review <= NOW()) AS due_now
                    FROM cards c
                    LEFT JOIN card_modes cm
                      ON cm.card_id = c.id AND cm.mode = %s
                """
                self._log_sql("get_deck_stats", sql, (mode,))
                cur.execute(sql, (mode,))
                row = cur.fetchone()
        if not row:
            return {"total": 0, "new": 0, "learning": 0, "mastered": 0, "due_now": 0}
        return {
            "total": int(row[0] or 0),
            "new": int(row[1] or 0),
            "learning": int(row[2] or 0),
            "mastered": int(row[3] or 0),
            "due_now": int(row[4] or 0),
        }

    def build_session(self, mode: str, new_limit: int = 10, review_limit: int = 100) -> list[str]:
        due = self.get_due_cards(mode, limit=review_limit)
        if len(due) < review_limit:
            new = self.get_new_cards(mode, limit=max(0, new_limit))
        else:
            new = []
        session = due + new
        return session[: review_limit + new_limit]

    def get_bulk_stats(self, card_ids: list[str], mode: str) -> dict[str, str]:
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                sql = """
                    SELECT cm.card_id, cm.total_reviews, cm.interval_days
                    FROM card_modes cm
                    WHERE cm.mode = %s AND cm.card_id = ANY(%s)
                """
                self._log_sql("get_bulk_stats", sql, (mode, card_ids))
                cur.execute(sql, (mode, card_ids))
                rows = {row[0]: row for row in cur.fetchall()}
        result: dict[str, str] = {}
        for card_id in card_ids:
            row = rows.get(card_id)
            if not row:
                result[card_id] = "new"
            else:
                result[card_id] = self._classify_stage(row[1], row[2])
        return result

    def attach_progress(self, cards: list[dict], user_id: str) -> list[dict]:
        """Set `progress` on each served card payload in place (plan 147),
        one get_bulk_progress per mode among them -- so the Today queue's
        mixed batch costs a query per mode, like its stages do. A card
        payload names itself by its raw `card_id` and its `mode`; one
        without both is left as it is.

        Off the same row, `stuck` on a card whose next miss would be its
        fourth or a later one, short of mastered (plan 367): what opens
        the page after the miss (frontend hooks/useMissPage). Absent
        everywhere else."""
        by_mode: dict[str, list[dict]] = {}
        for card in cards:
            if card.get("card_id") and card.get("mode"):
                by_mode.setdefault(card["mode"], []).append(card)
        for mode, group in by_mode.items():
            ids = [f"{user_id}:{c['card_id']}" for c in group]
            rows = self._progress_rows(ids, mode)
            found = self._progress_of(ids, rows)
            for card, card_id in zip(group, ids):
                card["progress"] = found.get(card_id, 0.0)
                row = rows.get(card_id)
                if row and self._stuck(int(row['lapses'] or 0) + 1, int(row['interval_days'] or 0)):
                    card["stuck"] = True
        return cards

    def _load_states_bulk(self, card_ids: list[str], mode: str) -> dict[str, CardState]:
        """Like _load_state, but for many cards in one query. An id with no
        row yet falls back to the same default CardState _load_state itself
        would hand back — which is now the COMMON case, not the exception:
        callers no longer pre-materialise the deck, so a card carries no
        card_modes row until its first review."""
        if not card_ids:
            return {}
        with self.storage.cursor() as cur:
            sql = """
                SELECT card_id, mode, difficulty, stability, interval_days,
                       repetitions, lapses, learning_step, is_learning,
                       next_review, total_reviews, correct_reviews, last_quality
                FROM card_modes
                WHERE mode = %s AND card_id = ANY(%s)
            """
            self._log_sql("load_states_bulk", sql, (mode, card_ids))
            cur.execute(sql, (mode, card_ids))
            rows = cur.fetchall()
        found = {row['card_id']: self._state_from_row(row) for row in rows}
        return {cid: found.get(cid, CardState(card_id=cid, mode=mode)) for cid in card_ids}

    def preview_reviews_bulk(
        self, card_ids: list[str], mode: str, user_id: str,
        qualities: list[int] | None = None,
    ) -> dict[str, dict[int, dict[str, Any]]]:
        """
        Dry-run review() for every card in `card_ids`, across each of
        `qualities` (default 0-5), against each card's *current* saved
        state — without persisting anything or touching review_log.
        Lets kana.py/kanji.py/vocab.py attach the exact xp/level/stage
        outcome of every possible rating directly onto each card's
        batch payload (see _build_*_card's "review_preview" field), so
        the frontend never has to guess at — or wait on a round trip
        for — what a rating is about to do. That guessing (an
        optimistic client-side XP estimate, reconciled once the real
        review POST resolved) is what was letting the XP toast finish
        and release its "safe to advance" gate well before a slow or
        cold-starting backend had actually confirmed a stage promotion
        — which is why the card stamp could silently never show. With
        the outcome known up front, nothing on screen has to wait on
        that request at all.

        prior_xp/reviews_today are read once for the whole
        batch, not once per card — they're per-user, not per-card, and
        this is a hypothetical preview, so "reviewing" one card here
        never actually changes them for the next.

        One caveat worth knowing: because this is computed once at
        batch-fetch time, the *stage* prediction for a given card stays
        exactly correct however long it sits in the queue (it only
        depends on that card's own saved state), but the *xp_earned*
        figure can drift by a few points if the user racks up several
        other reviews — moving reviews_today along — before
        finally rating this particular card. Same order of inaccuracy
        the old client-side guess had, just anchored to a real number
        instead of a blind estimate, and it no longer affects whether
        the stamp shows.
        """
        qualities = qualities if qualities is not None else [0, 1, 2, 3, 4, 5]
        states = self._load_states_bulk(card_ids, mode)
        now = datetime.now(timezone.utc)

        prior_xp = self.get_lifetime_xp(user_id)
        reviews_today = self.get_reviews_today(user_id)
        prior_level = xp_math.level_from_xp(prior_xp)

        result: dict[str, dict[int, dict[str, Any]]] = {}
        for card_id in card_ids:
            base_state = states[card_id]
            per_quality: dict[int, dict[str, Any]] = {}
            for quality in qualities:
                # A fresh copy per quality — every hypothetical rating
                # branches off the same saved state, never off the
                # previous quality's hypothetical outcome.
                updated = self._schedule(copy.deepcopy(base_state), quality)
                xp_earned = xp_math.compute_review_xp(quality, reviews_today)
                new_level = xp_math.level_from_xp(prior_xp + xp_earned)
                entry = {
                    "xp_earned": xp_earned,
                    "leveled_up": new_level != prior_level,
                    "new_level": new_level,
                    "stage": self._classify_stage(updated.total_reviews, updated.interval_days),
                    # Where this rating leaves the card's bar (plan 147),
                    # so the band moves the moment a rating presses.
                    "progress": self._progress(updated.total_reviews, updated.interval_days,
                                               updated.is_learning, updated.learning_step),
                    # The forecast (plan 126): when this rating brings the
                    # card back, in seconds from now -- what the desk's card
                    # panel prints on each verdict's tile before the learner
                    # presses it.
                    "due_in": max(0, int((updated.next_review - now).total_seconds())),
                }
                if updated.mode == ladder.LADDER_MODE:
                    # A ladder card (plan 198): where this rating leaves the
                    # point on its line, in the shape the card's own `step`
                    # has, and whether it passes. The desk's card panel
                    # groups the verdicts by what they do to the point and
                    # draws that on its walk, so the client compares this
                    # step with the card's own and never learns the pass
                    # rule (ladder.PASS_QUALITY) by heart.
                    entry["step"] = ladder.position(updated)
                    entry["passed"] = quality >= ladder.PASS_QUALITY
                per_quality[quality] = entry
            result[card_id] = per_quality
        return result

    def close(self) -> None:
        self.storage.close()


    def get_user_states(self, user_id: str) -> dict[tuple[str, str], dict]:
        """
        Returns:
            {
                (card_id, mode): _state_row(...)  -- a dict whose "state"
                                 is "new" | "learning" | "mastered"
            }
        """

        with self.storage.connection() as conn:
            with conn.cursor() as cur:

                mode_sql, mode_params = self._servable_filter()
                sql = f"""
                    SELECT
                        card_id,
                        mode,
                        total_reviews,
                        interval_days,
                        next_review,
                        correct_reviews,
                        is_learning,
                        learning_step,
                        repetitions,
                        lapses
                    FROM card_modes
                    WHERE card_id LIKE %s{mode_sql}
                """

                pattern = self._user_prefix_pattern(user_id)

                self._log_sql(
                    "get_user_states",
                    sql,
                    (pattern,) + mode_params
                )

                cur.execute(sql, (pattern,) + mode_params)

                rows = cur.fetchall()

        return {(row[0], row[1]): self._state_row(*row[2:]) for row in rows}

    def get_states_for(self, card_ids: list[str], modes) -> dict[tuple[str, str], dict]:
        """get_user_states' rows for `card_ids` in `modes` alone -- a
        deck's cards on its page (plan 154) -- rather than every row the
        learner has. A card with no row in a mode is simply absent, as
        there."""
        if not card_ids or not modes:
            return {}
        with self.storage.cursor() as cur:
            sql = """
                SELECT card_id, mode, total_reviews, interval_days, next_review,
                       correct_reviews, is_learning, learning_step, repetitions, lapses
                FROM card_modes
                WHERE card_id = ANY(%s) AND mode = ANY(%s)
            """
            self._log_sql("get_states_for", sql, (card_ids, list(modes)))
            cur.execute(sql, (card_ids, list(modes)))
            rows = cur.fetchall()
        return {
            (row['card_id'], row['mode']): self._state_row(
                row['total_reviews'], row['interval_days'], row['next_review'],
                row['correct_reviews'], row['is_learning'], row['learning_step'],
                row['repetitions'], row['lapses'],
            )
            for row in rows
        }

    def _state_row(self, total_reviews, interval_days, next_review,
                   correct_reviews, is_learning, learning_step,
                   repetitions, lapses) -> dict:
        """One (card, mode) row as get_user_states serves it."""
        if total_reviews == 0:
            state = "new"
        elif interval_days >= 21:
            state = "mastered"
        else:
            state = "learning"
        # An untouched assumption's one check of one (KNOWN_STATE, plan
        # 224) is what makes it read met and mastered here, and no answer
        # (plan 300): a figure of answers -- a card's reviews and
        # accuracy, a deck's -- reads `answers`, never `total_reviews`.
        virtual = self._virtual_checks(total_reviews, repetitions, lapses, is_learning)

        return {
            "state": state,
            "due": total_reviews > 0 and next_review is not None and next_review <= datetime.now(timezone.utc),
            "total_reviews": total_reviews,
            "correct_reviews": correct_reviews,
            "answers": total_reviews - virtual,
            "correct_answers": correct_reviews - virtual,
            "interval_days": interval_days,
            # interval_days is 0 for the whole of the learning
            # steps — it is only written on graduation — so a
            # caller scoring progress needs the step to tell a card
            # halfway up the ladder from one never touched.
            "is_learning": is_learning,
            "learning_step": learning_step,
            # The card's bar, new to mastered (plan 147), for the
            # dictionary's catalogue tiles.
            "progress": self._progress(total_reviews, interval_days or 0,
                                       bool(is_learning), learning_step or 0),
            "next_review": next_review.isoformat() if next_review else None,
        }

    def get_daily_review_counts(self, user_id: str, days: int = 30) -> list[dict[str, Any]]:
        """Reviews per day for the last `days` days (oldest first), for streak/trend charts."""
        pattern = self._user_prefix_pattern(user_id)
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                sql = """
                    SELECT day, SUM(n)::bigint FROM (
                        SELECT date_trunc('day', reviewed_at)::date AS day, COUNT(*) AS n
                        FROM review_log
                        WHERE card_id LIKE %s
                          AND reviewed_at >= NOW() - (%s || ' days')::interval
                        GROUP BY 1
                        UNION ALL
                        SELECT day, SUM(reviews) AS n
                        FROM review_daily
                        WHERE user_id = %s
                          AND day >= (NOW() - (%s || ' days')::interval)::date
                        GROUP BY 1
                    ) both_halves
                    GROUP BY day
                    ORDER BY day ASC
                """
                self._log_sql("get_daily_review_counts", sql, (pattern, days, user_id, days))
                cur.execute(sql, (pattern, days, user_id, days))
                rows = cur.fetchall()
        return [{"date": day.isoformat(), "count": int(count)} for day, count in rows]

    def get_daily_practice_counts(self, user_id: str, days: int = 30) -> list[dict[str, Any]]:
        """Practice answers per day for the last `days` days (oldest
        first): the reading, translation, dictation, composition and
        comprehension answers and the mock-exam papers that were graded
        without scheduling a card (plan 178).

        They are xp_ledger rows -- award_practice writes one per graded
        answer -- and never review_log rows, so get_daily_review_counts
        cannot see them. Kept as its own figure rather than added to the
        review counts: "reviews" is a card figure everywhere it is read
        (retention, the stamp book's tooltips), and a sentence is not a
        card. A rating that DID schedule a card (a reading sentence
        whose word is in the deck) is paid by that review and has no
        ledger row, so it is counted by the review side, not here.

        The day's clear (plan 191) and a mission's reward (plan 331) are
        ledger rows too, and no answer: left out by their sources."""
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                sql = """
                    SELECT date_trunc('day', awarded_at)::date AS day, COUNT(*)
                    FROM xp_ledger
                    WHERE user_id = %s
                      AND source <> ALL(%s)
                      AND awarded_at >= NOW() - (%s || ' days')::interval
                    GROUP BY 1
                    ORDER BY 1 ASC
                """
                params = (user_id, NOT_STUDY_SOURCES, days)
                self._log_sql("get_daily_practice_counts", sql, params)
                cur.execute(sql, params)
                rows = cur.fetchall()
        return [{"date": day.isoformat(), "count": int(count)} for day, count in rows]

    def _studied_days(self, user_id: str, cur=None) -> set:
        """Every day this user showed up -- a card review, or (plan 178)
        a graded practice answer -- which is what "showed up" means for
        streak purposes. Not the day's clear (plan 191): its bonus is an
        xp_ledger row, and being paid for a day is not studying on it.

        `cur` reads on a connection the caller holds (bridge_rest_days,
        under its lock). Kept per change (_remembered); a copy is
        handed out, so a caller's union never reaches the kept set."""
        return set(self._remembered(user_id, ("studied_days",),
                                    lambda: frozenset(self._read_studied_days(user_id, cur))))

    def _read_studied_days(self, user_id: str, cur=None) -> set:
        if cur is None:
            with self.storage.connection() as conn:
                with conn.cursor() as own:
                    return self._read_studied_days(user_id, own)
        pattern = self._user_prefix_pattern(user_id)
        # UNION (not UNION ALL): a day the learner studied is a
        # day whether it is still a row, already a rollup, or —
        # on the day compaction ran — both. xp_ledger is the
        # practice modes' trail (see get_daily_practice_counts):
        # a day spent reading sentences, with no card due, was
        # a day that broke the streak before this.
        sql = """
            SELECT DISTINCT date_trunc('day', reviewed_at)::date AS day
            FROM review_log
            WHERE card_id LIKE %s
            UNION
            SELECT day FROM review_daily WHERE user_id = %s
            UNION
            SELECT DISTINCT date_trunc('day', awarded_at)::date AS day
            FROM xp_ledger
            WHERE user_id = %s AND source <> ALL(%s)
        """
        params = (pattern, user_id, user_id, NOT_STUDY_SOURCES)
        self._log_sql("studied_days", sql, params)
        cur.execute(sql, params)
        return {row[0] for row in cur.fetchall()}

    def _rest_days(self, user_id: str, cur=None) -> set:
        """The missed days a rest ticket bridged (plan 191)."""
        if cur is None:
            with self.storage.connection() as conn:
                with conn.cursor() as own:
                    return self._rest_days(user_id, own)
        sql = "SELECT used_on FROM rest_tickets WHERE user_id = %s AND used_on IS NOT NULL"
        self._log_sql("rest_days", sql, (user_id,))
        cur.execute(sql, (user_id,))
        return {row[0] for row in cur.fetchall()}

    def streak_figures(self, user_id: str) -> dict[str, int]:
        """get_streak's two figures and a third: `today`, the streak
        today will carry once it is studied (plan 191) -- what clearing
        it would pay on. Equal to `current` once today is studied."""
        studied = self._studied_days(user_id)
        rested = self._rest_days(user_id)
        today = datetime.now(timezone.utc).date()
        figures = streak_of(studied, rested, today)
        figures["today"] = streak_of(studied | {today}, rested, today)["current"]
        return figures

    def studied_on(self, user_id: str, day) -> bool:
        """Whether the learner showed up on `day` (_studied_days' meaning)."""
        return day in self._studied_days(user_id)

    def streak_on(self, user_id: str, day) -> int:
        """The streak as it stood on `day`, a day studied: what clearing
        it late pays on (plan 374)."""
        studied = {d for d in self._studied_days(user_id) if d <= day}
        return streak_of(studied, self._rest_days(user_id), day)["current"]

    def give_back_rest(self, user_id: str, day) -> bool:
        """運休 undone (plan 374): a rest ticket spent on `day` is the
        learner's again when `day` turns out studied -- its answers were
        on a phone with no connection, and a visit on another device, or
        the first request of the return, had bridged it as missed. A
        declared absence's own row (milestone 0) is only a mark on the
        day, and goes. Whether there was one."""
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                sql = "DELETE FROM rest_tickets WHERE user_id = %s AND used_on = %s AND milestone = 0"
                self._log_sql("rest_away_undone", sql, (user_id, day))
                cur.execute(sql, (user_id, day))
                away = cur.rowcount
                sql = "UPDATE rest_tickets SET used_on = NULL, seen_at = NULL WHERE user_id = %s AND used_on = %s"
                self._log_sql("rest_give_back", sql, (user_id, day))
                cur.execute(sql, (user_id, day))
                given_back = bool(away or cur.rowcount)
        if given_back:
            self._history_changed(user_id)
        return given_back

    def last_studied_day(self, user_id: str):
        """The latest day this learner showed up (a review or a practice
        answer, _studied_days' meaning), or None for one who never has:
        what the comeback sheet counts the days away from (plan 217)."""
        studied = self._studied_days(user_id)
        return max(studied) if studied else None

    def first_studied_day(self, user_id: str):
        """The first day this learner showed up, or None for one who never
        has: the ration opens no new rule before a day of study is behind
        them (plan 222, daily_queue.grammar_allowance)."""
        studied = self._studied_days(user_id)
        return min(studied) if studied else None

    def get_first_study_day(self, user_id: str):
        """The first UTC day this user studied (_studied_days), or None
        before their first answer: the recap's "day N" (plan 345)."""
        days = self._studied_days(user_id)
        return min(days) if days else None

    def get_streak(self, user_id: str) -> dict[str, int]:
        """Current and longest consecutive-day streak of having at least
        one review, a day a rest ticket bridged keeping it unbroken
        without counting (streak_of)."""
        today = datetime.now(timezone.utc).date()
        return streak_of(self._studied_days(user_id), self._rest_days(user_id), today)

    # ── 運休 — rest days (plan 191) ───────────────────────────────

    def bridge_rest_days(self, user_id: str, on=None) -> list:
        """Spend rest tickets on the days missed since the learner last
        showed up, if they hold enough: the missed days are those strictly
        between the latest day studied or already bridged before today
        and today, and one to `held` of them take a ticket each (used_on
        that day). More than the tickets held, and nothing is spent -- the
        streak is broken, and a ticket saved for one that can be kept.

        Lazy and idempotent: called by GET /api/today, POST
        /api/today/clear and GET /api/profile, and a second call finds
        nothing missed. The learner's unused tickets are locked first,
        so two of those requests at once cannot spend one twice. Returns
        the days bridged now, oldest first.

        `on` is the day it is asked as, today by default: a day studied
        offline that lands late (plan 374) keeps the streak over the days
        missed before it as it would have on the day itself."""
        today = on or datetime.now(timezone.utc).date()
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                sql = """
                    SELECT id FROM rest_tickets
                    WHERE user_id = %s AND used_on IS NULL
                    ORDER BY earned_on, id
                    FOR UPDATE
                """
                self._log_sql("rest_held_lock", sql, (user_id,))
                cur.execute(sql, (user_id,))
                held = [row[0] for row in cur.fetchall()]
                if not held:
                    return []
                shown = {d for d in self._studied_days(user_id, cur) | self._rest_days(user_id, cur)
                         if d < today}
                if not shown:
                    return []
                last = max(shown)
                missed = [last + timedelta(days=n) for n in range(1, (today - last).days)]
                if not 1 <= len(missed) <= len(held):
                    return []
                sql = "UPDATE rest_tickets SET used_on = %s WHERE id = %s"
                for ticket, day in zip(held, missed):
                    self._log_sql("rest_use", sql, (day, ticket))
                    cur.execute(sql, (day, ticket))
        return missed

    def bridge_away_days(self, user_id: str, start, until) -> list:
        """A declared absence (plan 217): the days of [start, until] that
        have passed (before today) and were neither studied nor already
        bridged, each written as a rest day of its own -- a rest_tickets
        row with milestone 0, earned and used on that day and seen at
        once, so the streak walks through it, the week draws its 運休
        stub, and no ticket the learner earned is spent on it, nor any
        notice shown. Earned on the missed day itself, which no
        day_clears row can name (nothing was studied), so no clear reads
        it as a ticket kept. Lazy and idempotent like bridge_rest_days,
        and run before it, so a ticket is never spent on a day the
        absence covers. Returns the days written, oldest first."""
        today = datetime.now(timezone.utc).date()
        last = min(until, today - timedelta(days=1))
        if last < start:
            return []
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                # The same lock bridge_rest_days takes, so the two never
                # bridge one day twice.
                cur.execute("SELECT id FROM rest_tickets WHERE user_id = %s AND used_on IS NULL FOR UPDATE",
                            (user_id,))
                shown = self._studied_days(user_id, cur) | self._rest_days(user_id, cur)
                days = [start + timedelta(days=n) for n in range((last - start).days + 1)]
                days = [d for d in days if d not in shown]
                sql = """
                    INSERT INTO rest_tickets (user_id, earned_on, milestone, used_on, seen_at)
                    VALUES (%s, %s, 0, %s, NOW())
                """
                for day in days:
                    self._log_sql("away_day", sql, (user_id, day, day))
                    cur.execute(sql, (user_id, day, day))
        return days

    def get_rest_days(self, user_id: str, days: int = 30) -> list[str]:
        """The days a rest ticket bridged in the last `days` days, oldest
        first, as YYYY-MM-DD: the 運休 the profile's week and stamp book
        draw in a missed day's place (plan 191). The same window as
        get_daily_review_counts, so the two read off one calendar."""
        since = datetime.now(timezone.utc).date() - timedelta(days=days)
        return sorted(d.isoformat() for d in self._rest_days(user_id) if d >= since)

    def rest_held(self, user_id: str) -> int:
        """How many rest tickets the learner holds unused."""
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                sql = "SELECT COUNT(*) FROM rest_tickets WHERE user_id = %s AND used_on IS NULL"
                self._log_sql("rest_held", sql, (user_id,))
                cur.execute(sql, (user_id,))
                return int(cur.fetchone()[0])

    def rest_unseen(self, user_id: str) -> list[str]:
        """The days a rest ticket bridged that the learner has not been
        told of yet, oldest first."""
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                sql = """
                    SELECT used_on FROM rest_tickets
                    WHERE user_id = %s AND used_on IS NOT NULL AND seen_at IS NULL
                    ORDER BY used_on
                """
                self._log_sql("rest_unseen", sql, (user_id,))
                cur.execute(sql, (user_id,))
                return [row[0].isoformat() for row in cur.fetchall()]

    def mark_rest_seen(self, user_id: str) -> int:
        """The bridged days the learner has now been told of. Returns how
        many were marked."""
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                sql = """
                    UPDATE rest_tickets SET seen_at = NOW()
                    WHERE user_id = %s AND used_on IS NOT NULL AND seen_at IS NULL
                """
                self._log_sql("rest_seen", sql, (user_id,))
                cur.execute(sql, (user_id,))
                return cur.rowcount

    # ── 終着 — the day cleared (plan 191) ─────────────────────────

    def get_day_clear(self, user_id: str, day) -> dict[str, Any] | None:
        """The day's clear as it was recorded, or None: {streak, bonus,
        jackpot, milestone, rest_earned} -- rest_earned whether a rest
        ticket was kept from it."""
        with self.storage.cursor() as cur:
            sql = """
                SELECT c.streak, c.bonus, c.jackpot, c.milestone,
                       EXISTS (SELECT 1 FROM rest_tickets r
                               WHERE r.user_id = c.user_id AND r.earned_on = c.day) AS rest_earned
                FROM day_clears c
                WHERE c.user_id = %s AND c.day = %s
            """
            self._log_sql("get_day_clear", sql, (user_id, day))
            cur.execute(sql, (user_id, day))
            row = cur.fetchone()
        return dict(row) if row else None

    def record_day_clear(self, user_id: str, day, streak: int, bonus: int,
                         jackpot: int, milestone: int | None) -> dict[str, Any] | None:
        """Mark `day` cleared and pay it, once (plan 191).

        The day_clears row is inserted first and its primary key is the
        guard: a conflict is a day already cleared -- by a second tab, a
        retried request -- and returns None, paying nothing. Otherwise,
        in the same transaction, the bonus and the jackpot are paid as
        one xp_ledger row (award_xp, source DAY_CLEAR_SOURCE, ref the
        day) and, on a milestone day of REST_FROM or more, a rest ticket
        is kept while fewer than REST_HELD_MAX are held. Returns
        {"xp": award_xp's result, "rest_earned": bool}."""
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                sql = """
                    INSERT INTO day_clears (user_id, day, streak, bonus, jackpot, milestone)
                    VALUES (%s, %s, %s, %s, %s, %s)
                    ON CONFLICT (user_id, day) DO NOTHING
                    RETURNING day
                """
                params = (user_id, day, streak, bonus, jackpot, milestone)
                self._log_sql("record_day_clear", sql, params)
                cur.execute(sql, params)
                if cur.fetchone() is None:
                    return None
                xp = self.award_xp(user_id, DAY_CLEAR_SOURCE, day.isoformat(), bonus + jackpot, cur=cur)
                rest_earned = False
                if milestone is not None and milestone >= xp_math.REST_FROM:
                    cur.execute(
                        "SELECT COUNT(*) FROM rest_tickets WHERE user_id = %s AND used_on IS NULL",
                        (user_id,),
                    )
                    if int(cur.fetchone()[0]) < xp_math.REST_HELD_MAX:
                        sql = "INSERT INTO rest_tickets (user_id, earned_on, milestone) VALUES (%s, %s, %s)"
                        self._log_sql("rest_earn", sql, (user_id, day, milestone))
                        cur.execute(sql, (user_id, day, milestone))
                        rest_earned = True
        self._history_changed(user_id)
        return {"xp": xp, "rest_earned": rest_earned}

    def get_day_tickets(self, user_id: str) -> list[dict[str, Any]]:
        """The milestone tickets the learner has earned, oldest first: a
        day cleared on a milestone (plan 191's ticket book)."""
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                sql = """
                    SELECT milestone, day FROM day_clears
                    WHERE user_id = %s AND milestone IS NOT NULL
                    ORDER BY day
                """
                self._log_sql("get_day_tickets", sql, (user_id,))
                cur.execute(sql, (user_id,))
                return [{"days": int(m), "day": d.isoformat()} for m, d in cur.fetchall()]

    def week_row(self, user_id: str, days: int = 7) -> list[dict[str, str]]:
        """The seven UTC days ending today, oldest first, as the week row
        under a cleared day draws them (plan 191): each {day, kanji,
        state}, the state "studied", "rest" (a rest ticket bridged it),
        "missed", or "today" for today not yet studied. `days` widens it
        to the month's sheet (30) the month's ceremony inks."""
        today = datetime.now(timezone.utc).date()
        studied = self._studied_days(user_id)
        rested = self._rest_days(user_id)
        row = []
        for back in range(days - 1, -1, -1):
            day = today - timedelta(days=back)
            if day in studied:
                state = "studied"
            elif day in rested:
                state = "rest"
            elif day == today:
                state = "today"
            else:
                state = "missed"
            row.append({"day": day.isoformat(), "kanji": WEEKDAY_KANJI[day.weekday()], "state": state})
        return row

    def get_due_forecast(self, user_id: str, days: int = 7) -> list[dict[str, Any]]:
        """
        Cards due per day for the next `days` days, today first.

        Overdue cards (next_review in the past) are folded into "today" rather
        than appearing under their original due date, and every day in the
        range is included (zero-filled) so the result is always exactly
        `days` entries in chronological order.
        """
        pattern = self._user_prefix_pattern(user_id)
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                mode_sql, mode_params = self._servable_filter()
                sql = f"""
                    WITH day_range AS (
                        SELECT generate_series(0, %s - 1) AS day_offset
                    ),
                    due AS (
                        SELECT
                            (GREATEST(next_review, NOW())::date - CURRENT_DATE) AS day_offset,
                            COUNT(*) AS cnt
                        FROM card_modes
                        WHERE card_id LIKE %s
                          AND total_reviews > 0
                          AND next_review <= NOW() + (%s || ' days')::interval{mode_sql}
                          AND {_not_set_aside("card_modes.card_id")}
                        GROUP BY 1
                    )
                    SELECT day_range.day_offset, COALESCE(due.cnt, 0)
                    FROM day_range
                    LEFT JOIN due ON due.day_offset = day_range.day_offset
                    ORDER BY day_range.day_offset ASC
                """
                self._log_sql("get_due_forecast", sql, (days, pattern, days) + mode_params)
                cur.execute(sql, (days, pattern, days) + mode_params)
                rows = cur.fetchall()

        today = datetime.now(timezone.utc).date()
        return [
            {"date": (today + timedelta(days=offset)).isoformat(), "count": int(count)}
            for offset, count in rows
        ]

    @staticmethod
    def _xp_window(days: int | None) -> tuple[str, str, str, tuple]:
        """WHERE fragments for review_log, review_daily and xp_ledger,
        plus their params, clipping an XP total to the last `days` days;
        all empty for lifetime. The 番付's 今週 side is the same sums the
        lifetime board adds up, just windowed — never a separate ledger
        that could drift from them.

        The rollup clips by whole DAY where the other two clip by
        timestamp. That cannot skew a board in practice: compaction only
        ever folds away rows older than its retention window, which is
        far longer than any window the board offers, so the rollup
        contributes nothing at all to a windowed total.
        """
        if days is None:
            return "", "", "", ()
        return (
            " WHERE reviewed_at >= NOW() - (%s || ' days')::interval",
            " WHERE day >= (NOW() - (%s || ' days')::interval)::date",
            " WHERE awarded_at >= NOW() - (%s || ' days')::interval",
            (days, days, days),
        )

    def get_leaderboard(self, limit: int = 20, days: int | None = None) -> list[dict[str, Any]]:
        """Top users by XP — lifetime, or earned within the last `days`
        days. Returns raw user_id — profile.py joins this against
        user_profiles for display names."""
        log_where, daily_where, ledger_where, window = self._xp_window(days)
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                sql = f"""
                    SELECT user_id, SUM(xp) AS xp FROM (
                        SELECT split_part(card_id, ':', 1) AS user_id, xp_earned AS xp FROM review_log{log_where}
                        UNION ALL
                        SELECT user_id, xp FROM review_daily{daily_where}
                        UNION ALL
                        SELECT user_id, xp FROM {BOARD_LEDGER}{ledger_where}
                    ) all_xp
                    GROUP BY user_id
                    ORDER BY xp DESC
                    LIMIT %s
                """
                params = window + (limit,)
                self._log_sql("get_leaderboard", sql, params)
                cur.execute(sql, params)
                rows = cur.fetchall()
        return [{"user_id": user_id, "xp": int(xp)} for user_id, xp in rows]

    def xp_totals(self, since: datetime | None = None, until: datetime | None = None) -> dict[str, int]:
        """Every learner's XP, lifetime or earned in [since, until): the
        番付's one sum since plan 262 (study/banzuke.py), which ranks the
        whole board from it rather than asking a top and a rank apart.
        The rollup clips by whole day, as _xp_window's does."""
        log_where, daily_where, ledger_where, params = [], [], [], []
        for col, where in (("reviewed_at", log_where), ("day", daily_where), ("awarded_at", ledger_where)):
            if since is not None:
                where.append(f"{col} >= %s")
            if until is not None:
                where.append(f"{col} < %s")
        bounds = [b for b in (since, until) if b is not None]
        days = [b.date() for b in bounds]

        def clause(parts):
            return f" WHERE {' AND '.join(parts)}" if parts else ""

        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                sql = f"""
                    SELECT user_id, SUM(xp) AS xp FROM (
                        SELECT split_part(card_id, ':', 1) AS user_id, xp_earned AS xp FROM review_log{clause(log_where)}
                        UNION ALL
                        SELECT user_id, xp FROM review_daily{clause(daily_where)}
                        UNION ALL
                        SELECT user_id, xp FROM {BOARD_LEDGER}{clause(ledger_where)}
                    ) all_xp
                    GROUP BY user_id
                """
                params = (*bounds, *days, *bounds)
                self._log_sql("xp_totals", sql, params)
                cur.execute(sql, params)
                rows = cur.fetchall()
        return {user_id: int(xp) for user_id, xp in rows}

    def get_user_rank(self, user_id: str, days: int | None = None) -> dict[str, Any]:
        """This user's XP and 1-based rank among everyone with at least
        one review — lifetime, or within the last `days` days — used so
        the leaderboard can show "you're #47" even when only the top N
        are listed."""
        log_where, daily_where, ledger_where, window = self._xp_window(days)
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                sql = f"""
                    WITH totals AS (
                        SELECT user_id, SUM(xp) AS xp FROM (
                            SELECT split_part(card_id, ':', 1) AS user_id, xp_earned AS xp FROM review_log{log_where}
                            UNION ALL
                            SELECT user_id, xp FROM review_daily{daily_where}
                            UNION ALL
                            SELECT user_id, xp FROM {BOARD_LEDGER}{ledger_where}
                        ) all_xp
                        GROUP BY user_id
                    )
                    SELECT t1.xp, (SELECT COUNT(*) + 1 FROM totals t2 WHERE t2.xp > t1.xp)
                    FROM totals t1
                    WHERE t1.user_id = %s
                """
                params = window + (user_id,)
                self._log_sql("get_user_rank", sql, params)
                cur.execute(sql, params)
                row = cur.fetchone()
        if not row:
            return {"xp": 0, "rank": None}
        return {"xp": int(row[0]), "rank": int(row[1])}

    def get_total_reviews(self, user_id: str) -> int:
        return self._remembered(user_id, ("total_reviews",), lambda: self._total_reviews(user_id))

    def _total_reviews(self, user_id: str) -> int:
        pattern = self._user_prefix_pattern(user_id)
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                sql = """
                    SELECT (SELECT COUNT(*) FROM review_log WHERE card_id LIKE %s)
                         + (SELECT COALESCE(SUM(reviews), 0) FROM review_daily WHERE user_id = %s)
                """
                self._log_sql("get_total_reviews", sql, (pattern, user_id))
                cur.execute(sql, (pattern, user_id))
                row = cur.fetchone()
        return int(row[0]) if row else 0

    def get_due_rows(self, user_id: str, limit: int | None = None,
                     until: datetime | None = None) -> list[dict[str, Any]]:
        """
        Every (card, mode) this user owes a review on right now, most
        overdue first, across every section at once.

        `until` moves "now" forward: the rows that WILL be owed by then
        if nothing is reviewed in between -- what the day ahead reads to
        say what a notification at 19:00 will find (plan 156).

        get_due_cards answers the same question one mode and one deck at
        a time, which is what a section session needs and what made a
        cross-section view impossible without 17 round trips. This is one
        query over the user's own rows; the caller maps each card_id back
        to its section with study/card_index.

        `total_reviews > 0` matches get_due_cards: a card that has never
        been answered is NEW, not due. Nothing owes you a review on
        something you have not met -- that distinction is the whole
        reason "today" is a finite number rather than the deck size.
        """
        pattern = self._user_prefix_pattern(user_id)
        now = until or datetime.now(timezone.utc)
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                mode_sql, mode_params = self._servable_filter()
                sql = f"""
                    SELECT card_id, mode, next_review, interval_days, lapses, is_learning
                    FROM card_modes
                    WHERE card_id LIKE %s
                      AND total_reviews > 0
                      AND next_review <= %s{mode_sql}
                      AND {_not_set_aside("card_modes.card_id")}
                    ORDER BY next_review ASC
                """
                params: list[Any] = [pattern, now, *mode_params]
                if limit is not None:
                    sql += " LIMIT %s"
                    params.append(limit)
                self._log_sql("get_due_rows", sql, tuple(params))
                cur.execute(sql, tuple(params))
                rows = cur.fetchall()
        return [
            {
                "card_id": card_id, "mode": mode, "next_review": next_review,
                "interval_days": interval_days, "lapses": lapses,
                # Whether its review will be a learning step's repeat,
                # which rides free (core/credits.py, fare): the gate
                # prices the run on it. total_reviews > 0 above.
                "repeat": self.is_repeat(1, is_learning),
            }
            for card_id, mode, next_review, interval_days, lapses, is_learning in rows
        ]

    def get_stale(self, pairs: list[tuple[str, str]]) -> list[tuple[str, str]]:
        """
        Of these (card_id, mode) pairs, the ones no session could serve
        right now: answered at least once, and not due again yet.

        Exactly the complement of what every batch endpoint hands out --
        a due card (get_due_cards / get_due_rows) or a new one
        (get_new_cards) -- so a pair this returns was served, and has
        been answered since. What asks is the client's saved queue
        (frontend/src/hooks/useCardSession.js): it is kept per screen
        and per device, and replayed as it was saved, so a card cleared
        in Today, on another device, or during the stamp that holds the
        queue after a rating came straight back out of it. The review
        endpoints take a review whenever one arrives, so without this
        nothing stood between that replay and a second, early review.
        """
        if not pairs:
            return []
        now = datetime.now(timezone.utc)
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                sql = """
                    SELECT cm.card_id, cm.mode
                    FROM card_modes cm
                    JOIN unnest(%s::text[], %s::text[]) AS p(card_id, mode)
                      ON cm.card_id = p.card_id AND cm.mode = p.mode
                    WHERE cm.total_reviews > 0
                      AND cm.next_review > %s
                """
                params = ([p[0] for p in pairs], [p[1] for p in pairs], now)
                self._log_sql("get_stale", sql, params)
                cur.execute(sql, params)
                rows = cur.fetchall()
        return [(card_id, mode) for card_id, mode in rows]

    def get_next_due_at(self, user_id: str):
        """When the soonest not-yet-due card comes due, or None if the
        user has nothing scheduled ahead. Lets a cleared queue say "next
        review in 3 hours" instead of just "nothing due", which is the
        difference between a finished day and an empty app.

        Restricted to servable modes (see _servable_filter): counting
        the rest made a cleared Today promise "next review in 10
        minutes" for a track it would never present."""
        pattern = self._user_prefix_pattern(user_id)
        now = datetime.now(timezone.utc)
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                mode_sql, mode_params = self._servable_filter()
                sql = f"""
                    SELECT MIN(next_review) FROM card_modes
                    WHERE card_id LIKE %s
                      AND total_reviews > 0
                      AND next_review > %s{mode_sql}
                      AND {_not_set_aside("card_modes.card_id")}
                """
                self._log_sql("get_next_due_at", sql, (pattern, now) + mode_params)
                cur.execute(sql, (pattern, now) + mode_params)
                row = cur.fetchone()
        return row[0] if row else None

    def reviewed_since(self, user_id: str, since: datetime) -> bool:
        """Whether this learner has answered anything since `since` --
        the learner's own midnight, which the device knows and the
        server does not. The daily nudge stays silent on a day already
        ridden (plan 156)."""
        pattern = self._user_prefix_pattern(user_id)
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                sql = """
                    SELECT EXISTS (
                        SELECT 1 FROM review_log
                        WHERE card_id LIKE %s AND reviewed_at >= %s
                    )
                """
                self._log_sql("reviewed_since", sql, (pattern, since))
                cur.execute(sql, (pattern, since))
                row = cur.fetchone()
        return bool(row and row[0])

    def get_settled_cards(self, user_id: str, after: datetime, salt: str,
                          limit: int, kinds: tuple[str, ...] = ()) -> list[tuple[str, str]]:
        """(card_id, one of its modes) for cards the learner knows and
        will not be asked for before `after` in ANY mode -- the words a
        widget may print with their answer (plan 156). A card due
        sooner is left out, because seeing its answer on the lock
        screen is a free pass on the review that tests it.

        Ordered by a hash of the id and `salt` (the day), so the choice
        holds still for a day and moves on the next, with no state kept.

        `kinds` narrows to raw ids starting with one of these prefixes
        ("vocab_", "kanji_"): the kana a boarding marks known are
        hundreds of rows, and a limit spent on them finds no word.
        """
        pattern = self._user_prefix_pattern(user_id)
        patterns = [
            pattern[:-1] + kind.replace("\\", "\\\\").replace("%", r"\%").replace("_", r"\_") + "%"
            for kind in kinds
        ] or [pattern]
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                mode_sql, mode_params = self._servable_filter()
                sql = f"""
                    SELECT card_id, MIN(mode)
                    FROM card_modes
                    WHERE card_id LIKE ANY(%s)
                      AND total_reviews > 0{mode_sql}
                      AND {_not_set_aside("card_modes.card_id")}
                    GROUP BY card_id
                    HAVING MIN(next_review) > %s
                    ORDER BY md5(card_id || %s)
                    LIMIT %s
                """
                params = (patterns, *mode_params, after, salt, limit)
                self._log_sql("get_settled_cards", sql, params)
                cur.execute(sql, params)
                rows = cur.fetchall()
        return [(card_id, mode) for card_id, mode in rows]

    def get_mastered_count(self, user_id: str) -> int:
        """Mastered (card, mode) pairs across every category — a
        simpler, unscoped version of the per-category counts /api/stats
        already computes, good enough for a whole-account figure."""
        pattern = self._user_prefix_pattern(user_id)
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                mode_sql, mode_params = self._servable_filter()
                sql = f"""
                    SELECT COUNT(*) FROM card_modes
                    WHERE card_id LIKE %s AND total_reviews > 0
                      AND interval_days >= 21{mode_sql}
                """
                self._log_sql("get_mastered_count", sql, (pattern,) + mode_params)
                cur.execute(sql, (pattern,) + mode_params)
                row = cur.fetchone()
        return int(row[0]) if row else 0

    def get_retention(self, user_id: str) -> float | None:
        """Correct answers over all answers -- the profile's 正答率, a
        grade of 3 or more being correct as the scheduler counts it. None
        until the first answer, so the screen can leave the figure out
        rather than print 0%.

        Read off the answers themselves, review_log and its rollup, as
        the review total printed beside it is and as the statistics
        screen's retention by week is (get_daily_quality). Never off
        card_modes' counters: every card the level rule marks known
        carries KNOWN_STATE's virtual check, one of one (plan 224), so a
        learner who declared N4 at boarding and had answered nothing
        read 100%, and every check they passed counted twice (plan 300)."""
        pattern = self._user_prefix_pattern(user_id)
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                sql = """
                    SELECT COALESCE(SUM(good), 0), COALESCE(SUM(n), 0) FROM (
                        SELECT COUNT(*) FILTER (WHERE quality >= 3) AS good, COUNT(*) AS n
                        FROM review_log
                        WHERE card_id LIKE %s
                        UNION ALL
                        SELECT SUM(q3 + q4 + q5), SUM(reviews)
                        FROM review_daily
                        WHERE user_id = %s
                    ) both_halves
                """
                self._log_sql("get_retention", sql, (pattern, user_id))
                cur.execute(sql, (pattern, user_id))
                row = cur.fetchone()
        correct, total = (int(row[0]), int(row[1])) if row else (0, 0)
        return (correct / total) if total else None

    def get_best_quality_streak(self, user_id: str, min_quality: int = 4) -> int:
        return self._remembered(user_id, ("best_run", min_quality),
                                lambda: self._best_quality_streak(user_id, min_quality))

    def _best_quality_streak(self, user_id: str, min_quality: int = 4) -> int:
        """Longest run of consecutive reviews (by time, across all cards/
        modes) with quality >= min_quality — a classic gaps-and-islands
        query: the difference between two row-number sequences is
        constant within an unbroken run and changes at every break."""
        pattern = self._user_prefix_pattern(user_id)
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                # The one figure a daily rollup cannot rebuild: a run
                # is consecutive ROWS, and compacted rows are gone. The
                # best run measured inside compacted history is kept as
                # a high-water mark instead, and only for the threshold
                # it was measured at — GREATEST of the two halves, so a
                # record already earned can never fall.
                sql = """
                    WITH ordered AS (
                        SELECT
                            quality,
                            ROW_NUMBER() OVER (ORDER BY reviewed_at) -
                            ROW_NUMBER() OVER (PARTITION BY (quality >= %s) ORDER BY reviewed_at) AS grp
                        FROM review_log
                        WHERE card_id LIKE %s
                    ),
                    runs AS (
                        SELECT COUNT(*) AS cnt FROM ordered WHERE quality >= %s GROUP BY grp
                    )
                    SELECT GREATEST(
                        (SELECT COALESCE(MAX(cnt), 0) FROM runs),
                        (SELECT COALESCE(MAX(best_run), 0) FROM review_compaction
                          WHERE user_id = %s AND best_run_min = %s)
                    )
                """
                params = (min_quality, pattern, min_quality, user_id, min_quality)
                self._log_sql("get_best_quality_streak", sql, params)
                cur.execute(sql, params)
                row = cur.fetchone()
        return int(row[0]) if row else 0

    def get_weakest_by_source(self, user_id: str, per_source: int = 8) -> list[dict[str, Any]]:
        """The cards each line keeps missing (plan 138): up to
        `per_source` per source -- the raw id's first segment, kana_,
        vocab_, kanji_, grammar_ -- lapses first, then accuracy.

        Ranked within each source rather than overall, because the
        statistics draw a plate per line: twelve overall went eight to
        kanji and none to a line whose cards are missed less often but
        are missed all the same. And only a card that has been missed
        at all: a line with nothing wrong has no weakest card, and a
        card at 100% is not one to review.

        Sorted by source, then rank; the caller places each card in its
        deck and drops what it cannot place.
        """
        pattern = self._user_prefix_pattern(user_id)
        # 1-based: the character after "{user_id}:".
        raw_from = len(user_id) + 2
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                mode_sql, mode_params = self._servable_filter()
                sql = f"""
                    SELECT card_id, mode, total_reviews, correct_reviews, lapses FROM (
                        SELECT card_id, mode, total_reviews, correct_reviews, lapses,
                               split_part(substr(card_id, %s), '_', 1) AS source,
                               ROW_NUMBER() OVER (
                                   PARTITION BY split_part(substr(card_id, %s), '_', 1)
                                   ORDER BY lapses DESC,
                                            correct_reviews::float / total_reviews ASC,
                                            card_id, mode
                               ) AS rank
                        FROM card_modes
                        WHERE card_id LIKE %s
                          AND total_reviews > 0
                          AND correct_reviews < total_reviews{mode_sql}
                    ) ranked
                    WHERE rank <= %s
                    ORDER BY source, rank
                """
                params = (raw_from, raw_from, pattern) + mode_params + (per_source,)
                self._log_sql("get_weakest_by_source", sql, params)
                cur.execute(sql, params)
                rows = cur.fetchall()
        return [
            {
                "card_id": card_id,
                "mode": mode,
                "total_reviews": total_reviews,
                "correct_reviews": correct_reviews,
                "accuracy": round(correct_reviews / total_reviews * 100, 1),
                "lapses": lapses,
            }
            for card_id, mode, total_reviews, correct_reviews, lapses in rows
        ]

    # ── Rhythm: how you study, not how much ───────────────────
    # Three aggregates the stats screen explores. All three read
    # something the app has always recorded and never shown: the clock
    # on review_log, the rating on review_log, and the interval the
    # scheduler landed on in card_modes.

    def get_review_hours(self, user_id: str, tz_offset: int = 0) -> list[int]:
        """Reviews per hour of the *local* day — 24 buckets, 0..23.

        `tz_offset` is minutes east of UTC (`-new Date().getTimezoneOffset()`
        on the client). reviewed_at is stored in UTC, so without the shift a
        Paris user's 21:00 session is filed under 19:00 and the whole
        chart is quietly wrong for everyone who isn't on UTC.
        """
        pattern = self._user_prefix_pattern(user_id)
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                # The rollup half stores a UTC HOUR rather than a
                # timestamp, so the same shift is arithmetic on the
                # bucket: minutes east, wrapped into the day, back to an
                # hour. Exact for every whole-hour zone; a half-hour zone
                # (India, +5:30) can put a compacted hour in the
                # neighbouring bucket, which is the documented cost of
                # keeping 24 rows a day instead of hundreds.
                sql = """
                    SELECT hour, SUM(n)::bigint FROM (
                        SELECT
                            EXTRACT(HOUR FROM reviewed_at + (%s || ' minutes')::interval)::int AS hour,
                            COUNT(*) AS n
                        FROM review_log
                        WHERE card_id LIKE %s
                        GROUP BY 1
                        UNION ALL
                        SELECT
                            ((((hour::int * 60 + %s) %% 1440) + 1440) %% 1440) / 60 AS hour,
                            SUM(reviews) AS n
                        FROM review_daily
                        WHERE user_id = %s
                        GROUP BY 1
                    ) both_halves
                    GROUP BY hour
                """
                self._log_sql("get_review_hours", sql, (tz_offset, pattern, tz_offset, user_id))
                cur.execute(sql, (tz_offset, pattern, tz_offset, user_id))
                rows = cur.fetchall()

        hours = [0] * 24
        for hour, count in rows:
            hours[int(hour) % 24] = int(count)
        return hours

    def get_quality_mix(self, user_id: str) -> dict[str, int]:
        """How many times each rating has been given, all time."""
        pattern = self._user_prefix_pattern(user_id)
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                # The rollup keeps the six ratings as six columns;
                # LATERAL VALUES turns them back into the (quality,
                # count) rows the live half already produces.
                sql = """
                    SELECT quality, SUM(n)::bigint FROM (
                        SELECT quality::int AS quality, COUNT(*) AS n
                        FROM review_log
                        WHERE card_id LIKE %s
                        GROUP BY 1
                        UNION ALL
                        SELECT v.quality, SUM(v.n) AS n
                        FROM review_daily d,
                             LATERAL (VALUES (0, d.q0), (1, d.q1), (2, d.q2),
                                             (3, d.q3), (4, d.q4), (5, d.q5)) AS v(quality, n)
                        WHERE d.user_id = %s
                        GROUP BY 1
                    ) both_halves
                    GROUP BY quality
                    -- The rollup keeps a counter per rating whether or
                    -- not it was ever given, and unpivoting those emits
                    -- ratings with a count of zero. The live half never
                    -- does, so neither may the union: a compacted
                    -- learner would otherwise grow rating buckets they
                    -- never earned.
                    HAVING SUM(n) > 0
                    ORDER BY quality
                """
                self._log_sql("get_quality_mix", sql, (pattern, user_id))
                cur.execute(sql, (pattern, user_id))
                rows = cur.fetchall()
        return {str(int(quality)): int(count) for quality, count in rows}

    def get_daily_quality(self, user_id: str, days: int = 84) -> list[dict[str, Any]]:
        """Reviews per day and how many of them were rated good or better
        (quality >= 3), for the last `days` days, oldest first, sparse.

        The statistics screen's one chart (plan 085): retention by week
        is a fold over these rows, and the fold lives on the client so
        the week boundary and the window are display decisions. Both
        halves add back together the way get_daily_review_counts adds
        them — the rollup keeps the six ratings as six counters, so
        "good" there is q3 + q4 + q5.
        """
        pattern = self._user_prefix_pattern(user_id)
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                sql = """
                    SELECT day, SUM(n)::bigint, SUM(good)::bigint FROM (
                        SELECT date_trunc('day', reviewed_at)::date AS day,
                               COUNT(*) AS n,
                               COUNT(*) FILTER (WHERE quality >= 3) AS good
                        FROM review_log
                        WHERE card_id LIKE %s
                          AND reviewed_at >= NOW() - (%s || ' days')::interval
                        GROUP BY 1
                        UNION ALL
                        SELECT day, SUM(reviews) AS n, SUM(q3 + q4 + q5) AS good
                        FROM review_daily
                        WHERE user_id = %s
                          AND day >= (NOW() - (%s || ' days')::interval)::date
                        GROUP BY 1
                    ) both_halves
                    GROUP BY day
                    ORDER BY day ASC
                """
                self._log_sql("get_daily_quality", sql, (pattern, days, user_id, days))
                cur.execute(sql, (pattern, days, user_id, days))
                rows = cur.fetchall()
        return [
            {"date": day.isoformat(), "reviews": int(n), "good": int(good)}
            for day, n, good in rows
        ]

    def get_review_pace(self, user_id: str) -> int | None:
        """Seconds a review takes this learner, or None before there is
        enough to say (plans 135, 175).

        review_log keeps no duration, so the pace is read off the gaps
        between consecutive reviews, two ways (see personal_pace): the
        median of the gaps short enough to be two cards of one sitting,
        over the last PACE_SAMPLE reviews of the last PACE_DAYS days --
        the pace now, not the pace of a first week -- and what a card
        cost in each of the last RUNS_KEPT runs, which carries the
        pauses a run really holds.

        Kept per change and per UTC day (plan 212): the windows are days
        long, so a day-old reading of an unchanged history is the same
        figure, and Today asks it on every open.
        """
        today = datetime.now(timezone.utc).date()
        return self._remembered(user_id, ("review_pace", today), lambda: self._review_pace(user_id))

    def _review_pace(self, user_id: str) -> int | None:
        pattern = self._user_prefix_pattern(user_id)
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                sql = """
                    SELECT reviewed_at FROM review_log
                    WHERE card_id LIKE %s
                      AND reviewed_at >= NOW() - (%s || ' days')::interval
                    ORDER BY reviewed_at DESC
                    LIMIT %s
                """
                self._log_sql("get_review_pace", sql, (pattern, RUN_DAYS, RUN_SAMPLE))
                cur.execute(sql, (pattern, RUN_DAYS, RUN_SAMPLE))
                rows = [r[0] for r in cur.fetchall()]
        # Newest first, so the gap pace's window is a prefix: the last
        # PACE_SAMPLE reviews, none older than PACE_DAYS.
        horizon = datetime.now(timezone.utc) - timedelta(days=PACE_DAYS)
        recent = [t for t in rows[:PACE_SAMPLE] if t >= horizon]
        return personal_pace(rows, recent)

    def get_interval_histogram(self, user_id: str) -> list[dict[str, int]]:
        """(interval, number of card-modes sitting at it) for every card
        that has been reviewed at least once.

        Returned raw rather than pre-bucketed: the buckets are a display
        choice, and keeping them on the client means the screen can
        re-cut them without a backend change.
        """
        pattern = self._user_prefix_pattern(user_id)
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                mode_sql, mode_params = self._servable_filter()
                sql = f"""
                    SELECT interval_days, COUNT(*)
                    FROM card_modes
                    WHERE card_id LIKE %s
                      AND total_reviews > 0{mode_sql}
                    GROUP BY 1
                    ORDER BY 1
                """
                self._log_sql("get_interval_histogram", sql, (pattern,) + mode_params)
                cur.execute(sql, (pattern,) + mode_params)
                rows = cur.fetchall()
        return [{"days": int(days), "count": int(count)} for days, count in rows]

    def get_new_items_today(self, user_id: str, source: str | None = None) -> int:
        """
        Distinct ITEMS (card ids, not card×mode pairs) whose first-ever
        review happened today — the number the onboarding pace
        (user_profiles.daily_new_target, see core/pace.py) is spent
        against. Day boundary is UTC, matching get_reviews_today / get_streak /
        the stats screen — "today" means one thing app-wide.

        `source` counts one line's items alone, by the raw id's first
        segment (`grammar` for grammar_N5_は): the rules the day has
        opened, which the ration holds to daily_queue.GRAMMAR_PER_DAY
        (plan 222).
        """
        pattern = self._user_prefix_pattern(user_id)
        if source:
            safe = source.replace("\\", "\\\\").replace("%", r"\%").replace("_", r"\_")
            pattern = f"{pattern[:-1]}{safe}\\_%"
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                # Servable modes only: this is the deck queue's budget, not
                # a record of effort. See the rule at the top of the class.
                # Filtering inside `firsts` (rather than around it) is what
                # makes a card's "first" mean its first review in a mode a
                # deck actually serves -- so a word met first in a sentence
                # still counts as new on the day its deck introduces it.
                # card_first_review is unioned in BEFORE the minimum is
                # taken, so a card whose only review has been compacted
                # away still reports the day it was really met. Without
                # it, an old card would read as new and spend today's
                # allowance a second time.
                mode_sql, mode_params = self._servable_filter()
                sql = f"""
                    WITH events AS (
                        SELECT card_id, reviewed_at AS at, {_KEPT}
                        FROM review_log
                        WHERE card_id LIKE %s{mode_sql}
                        UNION ALL
                        SELECT card_id, first_at AS at, FALSE AS kept
                        FROM card_first_review
                        WHERE card_id LIKE %s{mode_sql}
                    ),
                    firsts AS (
                        SELECT card_id, MIN(at) AS first_at FROM events GROUP BY card_id {_MET}
                    )
                    SELECT COUNT(*) FROM firsts
                    WHERE first_at >= date_trunc('day', NOW())
                """
                params = (pattern,) + mode_params + (pattern,) + mode_params
                self._log_sql("get_new_items_today", sql, params)
                cur.execute(sql, params)
                (count,) = cur.fetchone()
        return int(count)

    def get_new_items_by_day(self, user_id: str, since: date) -> dict[date, int]:
        """
        get_new_items_today's count for every UTC day from `since` to
        today, as {day: items first met that day}; a day nothing was met
        is absent. What 増発 (plan 343, core/rush.py) reads: the new
        cards a pause left unmet, and what a rush has brought since.
        Same servable modes, kept checks and compacted firsts as the
        day's own count, so a day reads here as the pace read it.
        """
        pattern = self._user_prefix_pattern(user_id)
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                mode_sql, mode_params = self._servable_filter()
                sql = f"""
                    WITH events AS (
                        SELECT card_id, reviewed_at AS at, {_KEPT}
                        FROM review_log
                        WHERE card_id LIKE %s{mode_sql}
                        UNION ALL
                        SELECT card_id, first_at AS at, FALSE AS kept
                        FROM card_first_review
                        WHERE card_id LIKE %s{mode_sql}
                    ),
                    firsts AS (
                        SELECT card_id, MIN(at) AS first_at FROM events GROUP BY card_id {_MET}
                    )
                    SELECT (first_at AT TIME ZONE 'UTC')::date AS day, COUNT(*) FROM firsts
                    WHERE first_at >= %s::date AT TIME ZONE 'UTC'
                    GROUP BY day
                """
                params = (pattern,) + mode_params + (pattern,) + mode_params + (since,)
                self._log_sql("get_new_items_by_day", sql, params)
                cur.execute(sql, params)
                rows = cur.fetchall()
        return {day: int(count) for day, count in rows}

    def get_firsts_by_kind(self, user_id: str, start: date, end: date) -> list[tuple]:
        """The cards first met before `end` (a UTC day, exclusive), as
        (day, kind, level, count) rows: `day` the UTC day it was met, or
        None for every card met before `start`; `kind` and `level` the
        raw id's first two segments (vocab N4, grammar N5, a pool word's
        vocab jmdict). What the recap (plan 345, study/recap.py) reads:
        the period's new cards by day, and how much of a level was met
        at its start and at its end. Same servable modes, kept checks
        and compacted firsts as get_new_items_by_day, so a card counts
        here on the day the pace spent it."""
        pattern = self._user_prefix_pattern(user_id)
        skip = len(user_id) + 2  # substr() is 1-based: past "{user_id}:"
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                mode_sql, mode_params = self._servable_filter()
                sql = f"""
                    WITH events AS (
                        SELECT card_id, reviewed_at AS at, {_KEPT}
                        FROM review_log
                        WHERE card_id LIKE %s{mode_sql}
                        UNION ALL
                        SELECT card_id, first_at AS at, FALSE AS kept
                        FROM card_first_review
                        WHERE card_id LIKE %s{mode_sql}
                    ),
                    firsts AS (
                        SELECT substr(card_id, %s) AS raw, MIN(at) AS first_at
                        FROM events GROUP BY card_id {_MET}
                    )
                    SELECT CASE WHEN first_at < %s::date AT TIME ZONE 'UTC' THEN NULL
                                ELSE (first_at AT TIME ZONE 'UTC')::date END AS day,
                           split_part(raw, '_', 1) AS kind,
                           split_part(raw, '_', 2) AS level,
                           COUNT(*)
                    FROM firsts
                    WHERE first_at < %s::date AT TIME ZONE 'UTC'
                    GROUP BY 1, 2, 3
                """
                params = (pattern,) + mode_params + (pattern,) + mode_params + (skip, start, end)
                self._log_sql("get_firsts_by_kind", sql, params)
                cur.execute(sql, params)
                return [(day, kind, level, int(count)) for day, kind, level, count in cur.fetchall()]

    def get_mode_firsts_today(self, user_id: str, modes) -> set[tuple[str, str]]:
        """
        The (card_id, mode) pairs, `mode` among `modes`, first reviewed
        in that mode today on a card met before today (plan 273). What
        a mode the learner added to Today, or a main mode they chose,
        spends of the day's pace beside get_new_items_today, which
        counts a card once, on the day it was first met in any mode: a
        kanji known by its meaning since May and drawn for the first
        time today is new to the drawing, and the ration that dealt it
        has to see it spent. Same day, same servable modes, same kept
        checks left out and same compacted firsts as that count.
        """
        modes = list(modes)
        if not modes:
            return set()
        pattern = self._user_prefix_pattern(user_id)
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                mode_sql, mode_params = self._servable_filter()
                sql = f"""
                    WITH events AS (
                        SELECT card_id, mode, reviewed_at AS at, {_KEPT}
                        FROM review_log
                        WHERE card_id LIKE %s{mode_sql}
                        UNION ALL
                        SELECT card_id, mode, first_at AS at, FALSE AS kept
                        FROM card_first_review
                        WHERE card_id LIKE %s{mode_sql}
                    ),
                    pair_first AS (
                        SELECT card_id, mode, MIN(at) AS first_at FROM events
                        WHERE mode = ANY(%s) GROUP BY card_id, mode {_MET}
                    ),
                    met_today AS (
                        SELECT card_id FROM events GROUP BY card_id {_MET}
                        AND MIN(at) >= date_trunc('day', NOW())
                    )
                    SELECT card_id, mode FROM pair_first
                    WHERE first_at >= date_trunc('day', NOW())
                      AND card_id NOT IN (SELECT card_id FROM met_today)
                """
                params = (pattern,) + mode_params + (pattern,) + mode_params + (modes,)
                self._log_sql("get_mode_firsts_today", sql, params)
                cur.execute(sql, params)
                return {(row[0], row[1]) for row in cur.fetchall()}

    def get_taught_new(self, mode: str, taught: str, card_ids: list[str], limit: int) -> list[str]:
        """Cards never reviewed in `mode` whose row in `taught` has
        graduated -- reviewed, out of its learning steps -- in the order
        given, at most `limit`: what a mode the learner added to Today
        deals, each card once its line's main mode has taught it (plan
        273). get_new_cards' negative fact, with one positive beside it."""
        if not card_ids or limit <= 0:
            return []
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                sql = f"""
                    SELECT ids.id
                    FROM unnest(%s::text[]) WITH ORDINALITY AS ids(id, ord)
                    WHERE NOT EXISTS (
                        SELECT 1 FROM card_modes cm
                        WHERE cm.card_id = ids.id AND cm.mode = %s AND cm.total_reviews > 0
                    )
                    AND {_not_set_aside("ids.id")}
                    AND EXISTS (
                        SELECT 1 FROM card_modes cm
                        WHERE cm.card_id = ids.id AND cm.mode = %s
                          AND cm.total_reviews > 0 AND NOT cm.is_learning
                    )
                    ORDER BY ids.ord
                    LIMIT %s
                """
                self._log_sql("get_taught_new", sql, (mode, taught, len(card_ids), limit))
                cur.execute(sql, (list(card_ids), mode, taught, limit))
                return [row[0] for row in cur.fetchall()]

    # -- 回送 — cards set aside (plan 328) ----------------------
    #
    # A card the learner does not want to learn (the tape recorder,
    # old tech). Set aside, it is served in no mode and counted in
    # nothing owed (_not_set_aside); its schedule and its history stay
    # as they were, so taken back it resumes where it stood, and no
    # figure summed over review_log moves.
    SET_ASIDE_MAX = 2000

    def set_aside(self, user_id: str, raw_id: str) -> bool:
        """Set one card aside. False when the learner already holds
        SET_ASIDE_MAX, a bound so the list a page reads stays a page."""
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT COUNT(*) FROM card_set_aside WHERE user_id = %s", (user_id,))
                if cur.fetchone()[0] >= self.SET_ASIDE_MAX:
                    return False
                cur.execute(
                    "INSERT INTO card_set_aside (card_id, user_id) VALUES (%s, %s) ON CONFLICT (card_id) DO NOTHING",
                    (f"{user_id}:{raw_id}", user_id),
                )
        return True

    def take_back(self, user_id: str, raw_id: str) -> bool:
        """Serve a card set aside again. False when it was not set aside."""
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                cur.execute("DELETE FROM card_set_aside WHERE card_id = %s AND user_id = %s",
                            (f"{user_id}:{raw_id}", user_id))
                gone = cur.rowcount > 0
        return gone

    def get_set_aside(self, user_id: str, limit: int = SET_ASIDE_MAX) -> list[tuple[str, datetime]]:
        """(raw id, when) for every card this learner set aside, the
        latest first."""
        prefix = len(user_id) + 1
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT card_id, set_at FROM card_set_aside WHERE user_id = %s ORDER BY set_at DESC, card_id LIMIT %s",
                    (user_id, limit),
                )
                return [(card_id[prefix:], set_at) for card_id, set_at in cur.fetchall()]

    def get_reviewed_today(self, user_id: str) -> tuple[set, set]:
        """
        What today has already spent of a review ceiling (plan 217): the
        (card_id, mode) pairs reviewed today, and the card ids first met
        today -- the same day, the same servable modes and the same
        `firsts` as get_new_items_today, whose budget those are. A pair
        counts once however often it came back today (a lapse is one
        card, not four), and a card met today is the pace's, never the
        ceiling's.
        """
        pattern = self._user_prefix_pattern(user_id)
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                mode_sql, mode_params = self._servable_filter()
                sql = f"""
                    SELECT DISTINCT card_id, mode FROM review_log
                    WHERE card_id LIKE %s{mode_sql}
                      AND reviewed_at >= date_trunc('day', NOW())
                """
                params = (pattern,) + mode_params
                self._log_sql("get_reviewed_today", sql, params)
                cur.execute(sql, params)
                pairs = {(row[0], row[1]) for row in cur.fetchall()}
                if not pairs:
                    return set(), set()
                sql = f"""
                    WITH events AS (
                        SELECT card_id, reviewed_at AS at, {_KEPT}
                        FROM review_log
                        WHERE card_id LIKE %s{mode_sql}
                        UNION ALL
                        SELECT card_id, first_at AS at, FALSE AS kept
                        FROM card_first_review
                        WHERE card_id LIKE %s{mode_sql}
                    ),
                    firsts AS (
                        SELECT card_id, MIN(at) AS first_at FROM events GROUP BY card_id {_MET}
                    )
                    SELECT card_id FROM firsts
                    WHERE first_at >= date_trunc('day', NOW())
                """
                params = (pattern,) + mode_params + (pattern,) + mode_params
                self._log_sql("get_met_today", sql, params)
                cur.execute(sql, params)
                met = {row[0] for row in cur.fetchall()}
        return pairs, met

    # ── The level rule (plan 074) ───────────────────────────────
    # A card marked KNOWN gets the state of a card that graduated and
    # was checked once at the mastered interval: a first real review
    # that passes grows it exactly as it would a card the learner
    # earned that state on (scheduler.py's _handle_review). One that
    # fails does not lapse it (plan 224, review above): the card was
    # assumed, never learned, and starts as new. The single virtual
    # check is what get_bulk_stats and _classify_stage read -- a row
    # with no reviews is "new", whatever its interval -- and it is a
    # card_modes count only: the review log, and so the profile's
    # reviews, retention and XP, never sees it.
    KNOWN_STATE = {
        "difficulty": 2.5, "stability": 4.0, "interval_days": 21,
        "repetitions": 3, "lapses": 0, "learning_step": 0, "is_learning": False,
        "total_reviews": 1, "correct_reviews": 1, "last_quality": 4,
    }

    # An imported assumption (plan 243): a card the learner's old app
    # (Anki, WaniKani, Renshuu) says they know, written by seed_imported
    # with that app's own interval and ease. It carries the same signature, so its first
    # answer is the same check (is_assumed reads no further), and one
    # mark the level rule's never has: `learning_step`, which nothing
    # reads on a graduated row of a scheduler track, holds IMPORTED_STEP,
    # a step no answer writes. The level rule's give-back passes it by
    # (forget_assumed): a move down says the level was misjudged, not
    # the learner's own deck. The first answer breaks the signature, so
    # the mark it leaves on the row means nothing after it.
    IMPORTED_STEP = -1

    @classmethod
    def is_assumed(cls, state: CardState) -> bool:
        """Whether a row is still an assumption: written by seed_known
        (or seed_imported) and never answered since (plan 224). Read off
        the row itself, which nothing else can write: a card met from
        new has no graduated repetition after its first review, and
        KNOWN_STATE has three after one. The first answer, pass or miss,
        changes both."""
        return cls._virtual_checks(state.total_reviews, state.repetitions, state.lapses,
                                   state.is_learning) > 0

    @classmethod
    def _virtual_checks(cls, total_reviews, repetitions, lapses, is_learning) -> int:
        """How many of a row's counted reviews are KNOWN_STATE's virtual
        check: one on an untouched assumption, none on anything else. A
        check passed takes it out as it is answered (review), so an
        answered row counts only its answers (plan 300)."""
        k = cls.KNOWN_STATE
        untouched = (
            total_reviews == k["total_reviews"]
            and repetitions == k["repetitions"]
            and lapses == 0
            and not is_learning
        )
        return k["total_reviews"] if untouched else 0

    # The same signature as a SQL condition over card_modes, `{t}` the
    # table's name where a statement needs it: any untouched assumption,
    # the level rule's alone (what a move down gives back,
    # forget_assumed), and an import's alone (what its undo takes back,
    # forget_imported).
    _UNTOUCHED = (
        "{t}total_reviews = %d AND {t}repetitions = %d AND {t}lapses = 0 AND NOT {t}is_learning"
        % (KNOWN_STATE["total_reviews"], KNOWN_STATE["repetitions"])
    )
    _UNTOUCHED_SQL = _UNTOUCHED.format(t="")
    _ASSUMED_SQL = f"{_UNTOUCHED_SQL} AND learning_step <> {IMPORTED_STEP}"
    _IMPORTED_SQL = f"{_UNTOUCHED_SQL} AND learning_step = {IMPORTED_STEP}"

    def seed_known(self, card_ids: list[str], mode: str, spread_days: int = 42,
                   now: datetime | None = None) -> int:
        """Mark cards KNOWN. Inserts a mastered row for every (card, mode)
        that has none, its first check spread evenly over the next
        `spread_days` (the i-th of n cards at day spread * (i + 1) / n,
        so the last lands exactly on the horizon and no day is
        flooded). A row that exists is never touched -- ON CONFLICT DO
        NOTHING, not an upsert -- so a card already being learned keeps
        its place. Returns how many rows were written."""
        if not card_ids:
            return 0
        now = now or datetime.now(timezone.utc)
        n = len(card_ids)
        k = self.KNOWN_STATE
        rows = [
            (
                cid, mode, k["difficulty"], k["stability"], k["interval_days"],
                k["repetitions"], k["lapses"], k["learning_step"], k["is_learning"],
                now + timedelta(days=spread_days * (i + 1) / n),
                k["total_reviews"], k["correct_reviews"], k["last_quality"],
            )
            for i, cid in enumerate(card_ids)
        ]
        with self.storage.cursor() as cur:
            self._log_sql("seed_known_cards", "INSERT INTO cards(id) VALUES %s ON CONFLICT(id) DO NOTHING", (n,))
            execute_values(
                cur, "INSERT INTO cards(id) VALUES %s ON CONFLICT(id) DO NOTHING",
                [(cid,) for cid in card_ids], page_size=1000,
            )
            sql = """
                INSERT INTO card_modes(
                    card_id, mode, difficulty, stability, interval_days,
                    repetitions, lapses, learning_step, is_learning,
                    next_review, total_reviews, correct_reviews, last_quality
                )
                VALUES %s
                ON CONFLICT (card_id, mode) DO NOTHING
                RETURNING card_id
            """
            self._log_sql("seed_known", sql, (mode, n))
            written = execute_values(cur, sql, rows, page_size=1000, fetch=True)
        return len(written)

    def forget_assumed(self, card_ids: list[str], mode: str, dry_run: bool = False) -> int:
        """Give back the level rule's assumptions (plan 224): delete the
        rows among these that seed_known wrote and no answer has touched
        since (is_assumed), so each is a new card again -- served by the
        day's ration in its deck's order, where a mastered row it was
        never asked about kept it out for good. A row the learner has
        answered is history, and is never touched. `dry_run` counts
        instead. Returns how many rows went (or would go)."""
        if not card_ids:
            return 0
        if dry_run:
            sql = f"SELECT COUNT(*) FROM card_modes WHERE mode = %s AND card_id = ANY(%s) AND {self._ASSUMED_SQL}"
            with self.storage.connection() as conn:
                with conn.cursor() as cur:
                    self._log_sql("count_assumed", sql, (mode, len(card_ids)))
                    cur.execute(sql, (mode, list(card_ids)))
                    row = cur.fetchone()
            return int(row[0]) if row else 0
        sql = f"DELETE FROM card_modes WHERE mode = %s AND card_id = ANY(%s) AND {self._ASSUMED_SQL}"
        with self.storage.cursor() as cur:
            self._log_sql("forget_assumed", sql, (mode, len(card_ids)))
            cur.execute(sql, (mode, list(card_ids)))
            return cur.rowcount

    # ── 乗換 — another app's progress (plan 243) ────────────────
    def seed_imported(self, rows: list[tuple[str, str, float, int, datetime]]) -> int:
        """Write the cards another app says the learner knows:
        (card id, mode, difficulty, interval in days, next review) each,
        as study/transfer.rows builds them. A card is written as an
        imported assumption -- KNOWN_STATE's signature, the app's interval
        and ease, IMPORTED_STEP -- where it has no row, or only an
        untouched assumption: the old app knows the card better than a
        level's guess, and a newer export better than an older one. A row with
        an answer behind it is history and is never touched. Returns
        how many rows were written."""
        if not rows:
            return 0
        k = self.KNOWN_STATE
        values = [
            (
                cid, mode, difficulty, k["stability"], interval,
                k["repetitions"], k["lapses"], self.IMPORTED_STEP, k["is_learning"],
                when, k["total_reviews"], k["correct_reviews"], k["last_quality"],
            )
            for cid, mode, difficulty, interval, when in rows
        ]
        with self.storage.cursor() as cur:
            execute_values(
                cur, "INSERT INTO cards(id) VALUES %s ON CONFLICT(id) DO NOTHING",
                [(cid,) for cid in dict.fromkeys(r[0] for r in rows)], page_size=1000,
            )
            sql = f"""
                INSERT INTO card_modes(
                    card_id, mode, difficulty, stability, interval_days,
                    repetitions, lapses, learning_step, is_learning,
                    next_review, total_reviews, correct_reviews, last_quality
                )
                VALUES %s
                ON CONFLICT (card_id, mode) DO UPDATE SET
                    difficulty = EXCLUDED.difficulty,
                    stability = EXCLUDED.stability,
                    interval_days = EXCLUDED.interval_days,
                    learning_step = EXCLUDED.learning_step,
                    next_review = EXCLUDED.next_review,
                    last_quality = EXCLUDED.last_quality
                WHERE {self._UNTOUCHED.format(t="card_modes.")}
                RETURNING card_id
            """
            self._log_sql("seed_imported", sql, (len(values),))
            written = execute_values(cur, sql, values, page_size=1000, fetch=True)
        return len(written)

    def with_history(self, card_ids: list[str], mode: str) -> set[str]:
        """Those of these cards whose row in `mode` has an answer behind
        it -- what seed_imported leaves alone."""
        if not card_ids:
            return set()
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                sql = f"SELECT card_id FROM card_modes WHERE mode = %s AND card_id = ANY(%s) AND NOT ({self._UNTOUCHED_SQL})"
                self._log_sql("with_history", sql, (mode, len(card_ids)))
                cur.execute(sql, (mode, list(card_ids)))
                return {row[0] for row in cur.fetchall()}

    def count_imported(self, user_id: str) -> int:
        """How many of the learner's imported cards still wait for their
        first answer here."""
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                sql = f"SELECT COUNT(*) FROM card_modes WHERE card_id LIKE %s AND {self._IMPORTED_SQL}"
                pattern = self._user_prefix_pattern(user_id)
                self._log_sql("count_imported", sql, (pattern,))
                cur.execute(sql, (pattern,))
                row = cur.fetchone()
        return int(row[0]) if row else 0

    def forget_imported(self, user_id: str) -> int:
        """Take back an import: delete the learner's imported rows no
        answer has touched, so each card is what it was before the app's
        word -- new, unless the route seeds the level's assumptions back
        over it. A card answered here since is history and stays.
        Returns how many rows went."""
        sql = f"DELETE FROM card_modes WHERE card_id LIKE %s AND {self._IMPORTED_SQL}"
        pattern = self._user_prefix_pattern(user_id)
        with self.storage.cursor() as cur:
            self._log_sql("forget_imported", sql, (pattern,))
            cur.execute(sql, (pattern,))
            return cur.rowcount

    def get_level_checks(self, user_id: str, days: int) -> list[tuple[str, int]]:
        """The level rule's checks the learner answered in the last
        `days` days (plan 224): (raw card id, quality), one per card --
        a check is a card's first answer, and only ever one. What
        study/level_fit reads, stop by stop."""
        pattern = self._user_prefix_pattern(user_id)
        prefix_len = len(user_id) + 1
        sql = """
            SELECT card_id, quality FROM review_log
            WHERE card_id LIKE %s AND assumed
              AND reviewed_at >= NOW() - make_interval(days => %s)
        """
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                self._log_sql("get_level_checks", sql, (pattern, days))
                cur.execute(sql, (pattern, days))
                return [(row[0][prefix_len:], int(row[1])) for row in cur.fetchall()]

    def get_first_answers(self, user_id: str, mode: str, raw_prefix: str, days: int) -> list[int]:
        """The grade of each card's FIRST answer in `mode`, for the cards
        whose raw id starts with `raw_prefix` (a deck: 'vocab_N4_') and
        first met in the last `days` days -- never a check, which is the
        level rule's question about a card it assumed, not a card met
        (plan 224)."""
        safe = (self._user_prefix_pattern(user_id)[:-1]
                + raw_prefix.replace("\\", "\\\\").replace("%", r"\%").replace("_", r"\_") + "%")
        # A card whose first rows were compacted away (scripts/
        # compact_review_log.py) has a first sighting older than any row
        # left, so it is no first answer in the window.
        sql = """
            SELECT quality FROM (
                SELECT DISTINCT ON (card_id) card_id, quality, assumed, reviewed_at
                FROM review_log
                WHERE card_id LIKE %s AND mode = %s
                ORDER BY card_id, reviewed_at, id
            ) firsts
            WHERE NOT assumed AND reviewed_at >= NOW() - make_interval(days => %s)
              AND NOT EXISTS (
                SELECT 1 FROM card_first_review f
                WHERE f.card_id = firsts.card_id AND f.mode = %s
              )
        """
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                self._log_sql("get_first_answers", sql, (safe, mode, days, mode))
                cur.execute(sql, (safe, mode, days, mode))
                return [int(row[0]) for row in cur.fetchall()]

    def count_cards_with_history(self, card_ids: list[str]) -> int:
        """How many of these cards have a row under any mode that is more
        than the level rule's untouched assumption -- the cards a move
        down sets aside once forget_assumed has given the rest back (plan
        224). An imported card is not given back (plan 243), so it is set
        aside with them."""
        if not card_ids:
            return 0
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                sql = f"SELECT COUNT(DISTINCT card_id) FROM card_modes WHERE card_id = ANY(%s) AND NOT ({self._ASSUMED_SQL})"
                self._log_sql("count_cards_with_history", sql, (len(card_ids),))
                cur.execute(sql, (list(card_ids),))
                row = cur.fetchone()
        return int(row[0]) if row else 0

    def count_rows(self, card_ids: list[str], mode: str) -> int:
        """How many of these (card, mode) pairs already have a scheduler
        row -- what seed_known would leave alone."""
        if not card_ids:
            return 0
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                sql = "SELECT COUNT(*) FROM card_modes WHERE mode = %s AND card_id = ANY(%s)"
                self._log_sql("count_rows", sql, (mode, len(card_ids)))
                cur.execute(sql, (mode, list(card_ids)))
                row = cur.fetchone()
        return int(row[0]) if row else 0

    def mastered_among(self, card_ids: list[str], mode: str) -> list[str]:
        """The cards among these mastered in `mode` (_classify_stage's
        "mastered": reviewed, an interval of MASTERED_DAYS or more), in
        the order given -- what a change of a line's main mode marks
        known in the new one (plan 273)."""
        if not card_ids:
            return []
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                sql = """
                    SELECT card_id FROM card_modes
                    WHERE mode = %s AND card_id = ANY(%s)
                      AND total_reviews > 0 AND interval_days >= %s
                """
                self._log_sql("mastered_among", sql, (mode, len(card_ids)))
                cur.execute(sql, (mode, list(card_ids), MASTERED_DAYS))
                found = {row[0] for row in cur.fetchall()}
        return [cid for cid in card_ids if cid in found]

    def count_cards_with_rows(self, card_ids: list[str]) -> int:
        """How many of these cards have a row under ANY mode -- the
        cards a move down sets aside, counted once each."""
        if not card_ids:
            return 0
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                sql = "SELECT COUNT(DISTINCT card_id) FROM card_modes WHERE card_id = ANY(%s)"
                self._log_sql("count_cards_with_rows", sql, (len(card_ids),))
                cur.execute(sql, (list(card_ids),))
                row = cur.fetchone()
        return int(row[0]) if row else 0

    def get_journey_item_counts(
        self,
        user_id: str,
        since,
        levels: list[str],
        include_kana: bool,
        window_days: int = 14,
        lines: list[str] | None = None,
    ) -> dict[str, int]:
        """
        The ghost train's two facts (plan 063): distinct ITEMS whose
        first-ever review happened (a) since `since` and (b) inside the
        last `window_days` calendar days. Same firsts CTE, servable-modes
        budget and UTC day boundary as get_new_items_today — "new" means
        one thing app-wide.

        Restricted to the content a journey promise actually covers:
        vocab/kanji/grammar cards of the given `levels` (the id grammar
        is category_level_...: a card's category is the first
        underscore-token of its raw id), plus kana glyph cards when `include_kana`. Custom decks and
        off-journey levels never move the train — otherwise the promise
        would be payable in coin it never priced.

        A card marked known and confirmed by its check (plan 357) is done
        -- the total prices it, so leaving it out left the train short by
        every kana the learner boarded with, for good -- and is not in
        the window: it says nothing of the rate new cards are met at.

        `since` may be None (no goal set): the since-count then means
        "ever", which is what the pace-only pass back reports against.

        `lines` narrows the three sections to the ones the learner chose
        to ride (core/lines.py); None is all three.
        """
        pattern = self._user_prefix_pattern(user_id)
        raw = "split_part(card_id, ':', 2)"
        cat = f"split_part({raw}, '_', 1)"
        lvl = f"split_part({raw}, '_', 2)"
        # A ride to the novice's stop covers no level at all -- the kana
        # are the whole promise -- so the level clause is dropped rather
        # than asked with an empty list (routes/journey.py's
        # _journey_levels answers [] for that destination).
        clauses: list[str] = []
        scope_params: tuple = ()
        if levels:
            clauses.append(f"({cat} = ANY(%s) AND {lvl} = ANY(%s))")
            scope_params = (list(lines) if lines else ["vocab", "kanji", "grammar"], list(levels))
        if include_kana:
            clauses.append(f"{cat} = 'kana'")
        scope = " OR ".join(clauses) or "FALSE"
        with self.storage.connection() as conn:
            with conn.cursor() as cur:
                mode_sql, mode_params = self._servable_filter()
                # Same union as get_new_items_today, and for the same
                # reason: the promised item total is counted from each
                # card's FIRST sighting, which has to outlive the row.
                sql = f"""
                    WITH events AS (
                        SELECT card_id, reviewed_at AS at, {_KEPT}
                        FROM review_log
                        WHERE card_id LIKE %s{mode_sql}
                          AND ({scope})
                        UNION ALL
                        SELECT card_id, first_at AS at, FALSE AS kept
                        FROM card_first_review
                        WHERE card_id LIKE %s{mode_sql}
                          AND ({scope})
                    ),
                    firsts AS (
                        SELECT card_id, MIN(at) AS first_at,
                               MIN(at) FILTER (WHERE kept) AS kept_at
                        FROM events GROUP BY card_id
                    )
                    SELECT
                      COUNT(*) FILTER (WHERE first_at >= COALESCE(%s, '-infinity'::timestamptz)),
                      COUNT(*) FILTER (WHERE (kept_at IS NULL OR first_at < kept_at) AND first_at >=
                        date_trunc('day', NOW()) - make_interval(days => %s))
                    FROM firsts
                """
                # window_days calendar days INCLUDING today's partial one
                # — 13 full past days + today for the default 14, matching
                # how the UTC day boundary makes "today" mean one thing.
                params = (
                    (pattern,) + mode_params + scope_params
                    + (pattern,) + mode_params + scope_params
                    + (since, window_days - 1)
                )
                self._log_sql("get_journey_item_counts", sql, params)
                cur.execute(sql, params)
                items_done, new_in_window = cur.fetchone()
        return {"items_done": int(items_done), "new_in_window": int(new_in_window)}
