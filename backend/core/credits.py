"""
回数券 — the credits ledger (plan 069), priced by plan since plan 342.

The economy is the owner's (docs/business/strategie-monetisation.md,
"L'offre"; docs/business/tsuji-costs.xlsx, "Credit shop"), and every
figure of it is one table below: what each plan refills (REFILL,
REFILL_CAP), what a card costs (CARD_FARES), what a practice unit costs
(PRACTICE_FARES). Three plans: `free`, `pro` and `max`, Max riding
everything at no fare; a `pass` set by hand before plan 342 reads as
`max` (PLAN_ALIASES). A plan with an expiry (`plan_until`) past it is
`free` again. `plan` is set by hand or by a referral's week of Max; what
a store sold is apart, in `store_plan`/`store_until` (plan 354,
core/store_billing.py), and the learner rides the better of the two
(_plan_of). Nothing is offered for sale until the app's store is on
(HAS_STORE in the frontend's domain/credits.js).

A card is paid twice in its life's worth of fares: once when it is met
(`new_card`, its first answer in a mode) and once each time it comes back
graduated (`review`); a learning step's repeat rides free on every plan
(fare below). Pro rides its due reviews free; the kana line rides its
due reviews free on every plan (FREE_REVIEW_SOURCES). A practice unit is
paid when it is graded (`practice`), and nothing a mission asks costs
anything while the mission is open (study/missions.waives_on).

A new account is handed a full card: its plan's REFILL_CAP, once, on its
first read (`grant`/`arrival`). SIGNUP_BONUS is paid when the first ride
ends (`grant`/`welcome`, welcome() below, from routes/onboarding.py) --
not when it is skipped, and once an account: the row itself is what
says it was paid, so no change of plan, replayed ride or kept guest card
pays it twice, and an account welcomed before plan 342 (at its first
read, the old rule) is never welcomed again.

After that a plan's card fills itself through the day (plan 141):
REFILL[plan] a day, one credit every refill_every(plan), up to at most
REFILL_CAP[plan] -- a balance still above it (credits earned, bought or
granted) simply takes nothing until it has been spent down. The cap
stops the refill and nothing else: what is earned goes above it and
never expires. The fare gate prices a run against the balance before
departure, and a run longer than the balance stops at the balance -- at
the balance's worth of PAID cards, that is: the free ones ride on past
it.

-- The balance is a SUM, never a column ----------------------
credit_ledger is append-only, modelled on xp_ledger: every refill, every
fare, every grant is a signed row, and the balance is SUM(delta) over
the learner's rows. A balance column that could drift from its own
history is exactly the bug a ledger exists to make impossible. The sum
is cached per worker for a minute (the HUD asks often) and evicted on
every write from this process.

-- 補充 — the refill fills, and waits to be claimed (plan 141) ----
It used to land in one go at the learner's local midnight. It lands as
the day goes now: one credit every refill_every(plan), counted from
user_profiles.credits_accrued_at -- the refill's clock. What has landed
since the clock is PENDING: owed, not yet in the ledger. Reading the
balance never moves it; claiming it (POST /api/credits/claim, sent as
the card the app charges on arrival goes back to its pocket, plan 278)
writes it as one `refill` row and moves the clock on by exactly the credits it paid,
so the minutes towards the next one are kept.

The tank holds its plan's cap. Pending stops growing at the room under
it, and a tank that fills is full: the minutes past the last credit are
not banked, and while the balance sits at or above the cap the clock
does not run at all. It starts again, from that moment, on the fare that
takes the balance back under -- the energy bar every idle game has, and
the only rule under which a learner who was away a week comes back to
the same full tank as one who was away a day.

A clock set under an older rule (credits_rule below RULE: the 30 a day
and 50 of plan 141) is moved to the moment it is first read under this
one, and the refill starts from the learner's balance there (the
owner's call, plan 342): nobody is paid at once what the old rule owed
them, nor what the bigger tank has room for.

Nothing waits on the claim to be spendable: a fare claims what is
pending first (spend below), so an unclaimed credit is never a refusal,
and balance() -- what the queue trims a batch to -- counts it.

-- Shadow mode ----------------------------------------------
The ledger runs and the HUD prints the balance, but nothing is blocked
until CREDITS_ENFORCE=1 is set in the environment: a fare on an empty
balance is recorded as what there was (never below zero), as a
`fare_blocked` event and, for a card or a practice unit, a row of
credit_stops, the "would have blocked" read before enforcement.
Enforcement flips one flag, after a grace announcement; the 402 shapes
below are what the client already knows how to read.

-- What a plan entitles ---------------------------------------
Every door is open on every plan (the strategy's "le crédit rythme
l'usage, il ne ferme aucune porte"): the pass gate the practice routers
stood behind until plan 342 is gone. A plan sets the refill, the fares,
the deck and card counts (DECK_LIMITS, CARD_LIMITS) and the model
features' daily allowances (core/ai_limits.py).

-- Local midnight --------------------------------------------
The refill no longer waits for one, but the rest of the app's daily
allowances do (the OCR limit, the asking):
user_profiles.tz_offset_min is the device's offset (minutes EAST of
UTC, PATCHed on boot by the app), and resets_at below computes the
learner's day boundary from it. Without it, UTC.
"""
import logging
import os
import time
from datetime import date, datetime, timedelta, timezone

logger = logging.getLogger(__name__)

# ── The plans (plan 342, the owner's decisions) ───────────────────
PLANS = ("free", "pro", "max")
# A value of user_profiles.plan written before there were two paid plans:
# the one pass there was is what Max is now.
PLAN_ALIASES = {"pass": "max"}
# The plan whose credits are unlimited: no refill, no fare, no balance.
UNLIMITED = "max"

# 補充 — what a plan's card refills a day, continuously, and where the
# refill stops. Max has no entry: it holds no balance to refill.
REFILL = {"free": 90, "pro": 180}
REFILL_CAP = {"free": 120, "pro": 250}
# The free plan's figures, the ones a summary served before the plan is
# known, and the client's constants, print.
DAILY_REFILL = REFILL["free"]
CAP = REFILL_CAP["free"]


def refill_every(plan: str = "free") -> timedelta:
    """One credit at a time, a plan's day spread evenly over it: 16 minutes
    on Free, 8 on Pro. Derived rather than written, so the rate and the
    daily figure the copy prints cannot disagree."""
    return timedelta(days=1) / REFILL.get(plan, DAILY_REFILL)


REFILL_EVERY = refill_every("free")


def cap_of(plan: str) -> int:
    """Where a plan's refill stops; Max, which has none, reads Free's."""
    return REFILL_CAP.get(plan, CAP)


# The rule a refill's clock was last set under (user_profiles.credits_rule):
# a clock from before it is moved to its first read under this one (the
# module docstring). The plan's number, so a later change of the refill
# that must not pay out an old clock bumps it to its own.
RULE = 342

# 開通祝い — what the first ride's end pays an account, once, ever
# (welcome() below). Above the cap on purpose: the cap is a ceiling on the
# REFILL, not on what a learner may hold, so it sits on top of the full
# card the account arrived with and is simply spent down.
SIGNUP_BONUS = 200

# ── 運賃 — what a card costs, by plan ───────────────────────────────
# `new` is a card's first answer in a mode (srs.review's `first`), `due`
# a graduated review. A learning step's repeat rides free whatever the
# plan (fare below). Pro rides its due reviews free and pays its new
# cards; Max pays nothing at all.
CARD_FARES = {
    "free": {"new": 1, "due": 1},
    "pro": {"new": 1, "due": 0},
    "max": {"new": 0, "due": 0},
}
COST_PER_REVIEW = CARD_FARES["free"]["due"]

# ── 仮名 — a kana card is paid when it is met, and its reviews ride free ──
# Until plan 342 the whole kana line rode free (FREE_SOURCES): it is
# where every learner starts and the one thing nothing else in the app is
# legible without, so metering it priced the app out of being tried. The
# owner changed that (plan 342, docs/business/strategie-monetisation.md:
# "Kana : 1 crédit par nouvelle carte, révisions gratuites"): a new kana
# card costs what any new card does, on Free and Pro, so the forty-six
# syllables of each set are paid once, and the reviews that teach them
# stay free on every plan -- the door is still free to walk back through.
#
# Keyed by SOURCE -- the first segment of a mode key, `<source>.<base>
# [.<direction>]` (study/modes.py) -- rather than by card id, because it
# is the whole LINE whose reviews are free, met in its own section and in
# the daily queue alike. A personal deck can carry a kanji, vocab or
# grammar structure but never a kana one (study/structures.py), so there
# is no free review to be minted by hand; the callers that take a mode
# key straight from a client check the card against the index first
# (routes/today.py) rather than trusting the key alone.
FREE_REVIEW_SOURCES = frozenset({"kana"})

# ── 練習 — what a practice unit costs (plan 342) ─────────────────────
# Paid when the unit is graded (pay_practice), on Free and Pro alike;
# Max rides it, and a mission that asks for it waives it while it is
# open. A sentence of reading, dictation, translation or composition; a
# comprehension text; a conversation's scenario, once a mode and a local
# day (the first graded turn pays it); a mock exam's paper, at its
# submission. Duels price themselves (study/duels.py: RANKED_PRICE 2, a
# friend's duel 0, REVIEW_PRICE 1), and the owner's table says the same.
PRACTICE_FARES = {
    "reading": 1, "dictation": 1, "translation": 1, "composition": 1,
    "comprehension": 2, "conversation": 2, "exam": 2,
}

# A plan's decks and cards (Pro and Max both have the pass's, the
# owner's call of plan 342).
DECK_LIMITS = {"free": 7, "pro": 100, "max": 100}
CARD_LIMITS = {"free": 200, "pro": 10000, "max": 10000}
FREE_DECKS, FREE_CARDS = DECK_LIMITS["free"], CARD_LIMITS["free"]
PASS_DECKS, PASS_CARDS = DECK_LIMITS["max"], CARD_LIMITS["max"]

# Read once at import, like DEV_USER_ID: a flag that could flip
# mid-process would make one request block and the next not.
ENFORCE = os.environ.get("CREDITS_ENFORCE") == "1"

REASONS = ("refill", "review", "new_card", "practice", "grant", "adjust", "duel", "duel_review",
           "mission", "referral")
# What a fare is charged for. A card's are spend_review()'s: `review`, a
# graduated card back, and `new_card`, a card met (plan 342). A practice
# unit is `practice`, its ref `<platform>:<what>` (pay_practice). The
# duels (plan 279) pay through pay(): `duel`, a ranked duel's departure,
# and `duel_review`, a duel's corrections. Each its own reason, so the
# ledger and shadow mode's refusals say what was paid for.
FARES = ("review", "new_card", "practice", "duel", "duel_review")
CARD_REASONS = ("review", "new_card")
# What a credit_stops row says waited (plan 342): a card (`review`,
# `new_card`) or a practice unit (`practice`). The offer's week counts
# the cards.
STOP_KINDS = ("review", "new_card", "practice")
# What credits are GIVEN for, apart from a hand-out (grant): a mission, a
# discovery or an achievement (plan 331, study/missions.py), a referral
# (plan 332, study/referral.py). Each its own
# reason, so the ledger says what paid and the day's income can be summed
# against the target the missions were sized for.
AWARDS = ("mission", "referral")


class OutOfCredits(Exception):
    """A fare the balance cannot cover, under enforcement — 402.
    `next_credit_at` is when the refill lands its next credit."""
    def __init__(self, balance: int, next_credit_at: str | None):
        super().__init__("out_of_credits")
        self.balance = balance
        self.next_credit_at = next_credit_at


class LimitReached(Exception):
    """A plan's count (decks, cards) at its ceiling, under enforcement — 402."""
    def __init__(self, what: str, limit: int):
        super().__init__("limit_reached")
        self.what = what
        self.limit = limit


# ── Time ──────────────────────────────────────────────────────

def local_today(tz_offset_min: int | None, now: datetime | None = None) -> date:
    now = now or datetime.now(timezone.utc)
    return (now + timedelta(minutes=tz_offset_min or 0)).date()


def _midnight_starting(day: date, tz_offset_min: int | None) -> datetime:
    """The local midnight that opens `day`, as a UTC instant."""
    offset = timedelta(minutes=tz_offset_min or 0)
    return (datetime.combine(day, datetime.min.time()) - offset).replace(tzinfo=timezone.utc)


def next_midnight(tz_offset_min: int | None, now: datetime | None = None) -> datetime:
    """The next local midnight, as a UTC instant."""
    now = now or datetime.now(timezone.utc)
    return _midnight_starting(local_today(tz_offset_min, now) + timedelta(days=1), tz_offset_min)


def resets_at(user_id: str) -> datetime:
    """When this learner's day rolls over, as a UTC instant.

    The learner's midnight, looked up by user id -- which is what a
    daily cap somewhere else in the app (the OCR limit, the
    comprehension ceiling) needs in order to say WHEN an allowance
    comes back. The credits' own refill used to land on the same
    boundary and no longer does (plan 141), but the offset and the day
    rule are still this module's business, and every one of those caps
    would otherwise carry the same four lines.

    Falls back to UTC for a learner with no profile row or no reported
    offset, exactly as local_today does."""
    from core.db import db_conn

    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT tz_offset_min FROM user_profiles WHERE user_id = %s",
                (user_id,),
            )
            row = cur.fetchone()
        return next_midnight(row[0] if row else None)
    finally:
        conn.close()


# ── 補充 — the refill's clock (plan 141) ───────────────────────
# Pure arithmetic, apart from the rows: what has landed by `now` on a
# clock, and when the next credit and a full tank come. Kept free of
# the database so the rule the module docstring states is the whole of
# what these do, and so the tests can put a clock anywhere.

def accrual(balance: int, clock: datetime, now: datetime, plan: str = "free") -> tuple[int, datetime]:
    """(credits landed, the clock after taking them).

    One credit per whole refill_every(plan) since `clock`, at most the
    room under the plan's cap. While the balance holds the cap or more
    nothing lands and the clock is not read at all -- spend() restarts
    it when a fare takes the balance back under. A tank the credits fill
    is full: its clock moves to `now`, and the minutes past the last
    credit that fitted are dropped rather than banked. Otherwise the
    clock moves on by exactly the credits taken, keeping the minutes
    towards the next.
    """
    room = cap_of(plan) - balance
    if room <= 0 or clock >= now:
        return 0, clock
    every = refill_every(plan)
    landed = (now - clock) // every
    if landed >= room:
        return room, now
    return landed, clock + landed * every


def schedule(balance: int, pending: int, clock: datetime,
             plan: str = "free") -> tuple[datetime | None, datetime | None]:
    """(the next credit, the tank full) as instants -- both None when
    nothing more is coming. `clock` is the one after `pending` was
    taken off it (accrual's second value)."""
    room = cap_of(plan) - balance - pending
    if room <= 0:
        return None, None
    every = refill_every(plan)
    return clock + every, clock + room * every


# ── The cache ─────────────────────────────────────────────────
# user_id -> (state, expires_at). Only a full, consistent state is ever
# cached; every write from this process evicts, so a spend is visible
# on the very next read here and within a minute on other workers.
_CACHE_TTL_S = 60.0
_cache: dict[str, tuple[dict, float]] = {}

# A user who is never read again leaves a stale entry behind forever --
# forget() only fires on a write BY that user, and eviction-on-expiry
# only happens to a key that gets looked up again. Swept every N
# insertions rather than on every one: the cache is read far more than
# it is refilled, so this is cheap over the process's life and still
# keeps a long-running worker's dict bounded by recently-active users
# rather than by every user it has ever seen.
_SWEEP_EVERY = 200
_writes_since_sweep = 0


def _sweep_cache(now: float) -> None:
    global _writes_since_sweep
    _writes_since_sweep += 1
    if _writes_since_sweep < _SWEEP_EVERY:
        return
    _writes_since_sweep = 0
    expired = [uid for uid, (_, expires_at) in _cache.items() if expires_at <= now]
    for uid in expired:
        _cache.pop(uid, None)


def forget(user_id: str) -> None:
    _cache.pop(user_id, None)


# ── The rows ──────────────────────────────────────────────────

# The plans in order, so the better of two can be told (plan 354).
PLAN_RANK = {"free": 0, "pro": 1, "max": 2}
# How long a bought plan is still read past its expiry: a renewal's
# webhook can land after the moment the old period ends (RevenueCat
# retries for some eighty minutes), and a learner who paid is not
# dropped to Free in between. A refund or a lapse is read a day late,
# which costs nothing worth a learner's trust.
STORE_SLACK = timedelta(days=1)


def store_plan_on(raw: str | None, until: datetime | None, now: datetime) -> str:
    """The plan a store sold, now (user_profiles.store_plan and
    store_until, written by core/store_billing.sync)."""
    if raw not in PLANS or raw == "free":
        return "free"
    if until is not None and until + STORE_SLACK <= now:
        return "free"
    return raw


def plan_on(raw: str | None, until: datetime | None, now: datetime) -> str:
    """The plan a profile's two columns say, now: a known plan (a `pass`
    read as `max`), and `free` for anything else or a paid plan whose
    expiry has passed."""
    plan = PLAN_ALIASES.get(raw or "free", raw or "free")
    if plan not in PLANS:
        return "free"
    if plan != "free" and until is not None and until <= now:
        return "free"
    return plan


def _profile_bits(cur, user_id: str) -> dict:
    cur.execute(
        "SELECT plan, plan_until, credits_accrued_at, credits_refilled_on, tz_offset_min, credits_rule, "
        "store_plan, store_until FROM user_profiles WHERE user_id = %s",
        (user_id,),
    )
    row = cur.fetchone()
    if row is None:
        return {"plan": "free", "plan_until": None, "clock": None, "refilled_on": None,
                "tz": None, "rule": None, "store_plan": None, "store_until": None, "exists": False}
    # In UTC whatever the connection's TimeZone: the instants built on
    # it go out as ISO strings, and the client reads them as the same
    # moment either way, but one zone keeps them comparable at a glance.
    clock = row[2].astimezone(timezone.utc) if row[2] else None
    return {"plan": row[0] or "free", "plan_until": row[1], "clock": clock,
            "refilled_on": row[3], "tz": row[4], "rule": row[5],
            "store_plan": row[6], "store_until": row[7], "exists": True}


def _ledger_sum(cur, user_id: str) -> int | None:
    """SUM(delta), or None when the learner has no ledger yet."""
    cur.execute("SELECT SUM(delta), COUNT(*) FROM credit_ledger WHERE user_id = %s", (user_id,))
    total, n = cur.fetchone()
    return None if not n else int(total)


def _plan_of(bits: dict, now: datetime) -> str:
    """The better of the plan given (by hand, by a referral) and the
    plan bought (core/store_billing.py, plan 354): two columns each, so
    a week of Max over a paid Pro lapses back to Pro, and a purchase
    never overwrites a plan given."""
    given = plan_on(bits["plan"], bits["plan_until"], now)
    bought = store_plan_on(bits.get("store_plan"), bits.get("store_until"), now)
    return bought if PLAN_RANK[bought] > PLAN_RANK[given] else given


def _move_clock(cur, user_id: str, seen: datetime | None, to: datetime) -> bool:
    """Move the refill's clock from where this transaction SAW it to
    `to`, once: the conditional UPDATE is the lock, so two workers
    settling the same learner at once cannot both pay out the same
    credits (or both welcome the same account). A loser's UPDATE waits
    on the winner's row lock, then finds the clock moved and matches
    nothing. True for the one that won. The clock is set under RULE."""
    cur.execute(
        "UPDATE user_profiles SET credits_accrued_at = %s, credits_rule = %s "
        "WHERE user_id = %s AND credits_accrued_at IS NOT DISTINCT FROM %s",
        (to, RULE, user_id, seen),
    )
    return cur.rowcount == 1


def _clock_start(bits: dict, now: datetime) -> datetime:
    """Where a clock that has never run starts.

    An account from before the refill filled through the day took its
    last one in one go, on the local day credits_refilled_on records.
    Its clock starts at the midnight after that day -- when the next
    lump would have landed -- so a learner away since is owed what the
    old rule would have paid them, landed the new way (and capped the
    same). Never later than now: a learner refilled this very day
    starts filling from the deploy rather than waiting out a midnight
    that no longer means anything. Everyone else starts now."""
    day = bits["refilled_on"]
    if day is None:
        return now
    return min(_midnight_starting(day + timedelta(days=1), bits["tz"]), now)


def _insert(cur, user_id: str, delta: int, reason: str, ref: str | None) -> None:
    assert reason in REASONS, reason
    cur.execute(
        "INSERT INTO credit_ledger (user_id, delta, reason, ref) VALUES (%s, %s, %s, %s)",
        (user_id, delta, reason, ref),
    )


def _settle(cur, user_id: str, now: datetime, claim: bool = False) -> dict:
    """Read the learner's state, seeding a new account and starting a
    clock that has never run (or was set under an older RULE). With
    `claim`, what the refill has landed is written to the ledger as
    well; without it, it is only counted. Returns {balance, pending,
    claimed, clock, unlimited, plan, tz}; `clock` is the one after
    `pending` was taken off it, so schedule() reads the next credit off
    it either way. The caller commits."""
    bits = _profile_bits(cur, user_id)
    if not bits["exists"]:
        # A first read before any profile row (a brand-new sign-in that
        # has not reached the onboarding yet): the row is the seat the
        # refill's clock sits on, so it is made here, the same way
        # routes/profile.py makes it lazily for every other reader.
        from routes.profile import ensure_profile_row
        ensure_profile_row(user_id)
        bits = _profile_bits(cur, user_id)

    plan = _plan_of(bits, now)
    unlimited = plan == UNLIMITED
    claimed = 0
    # Twice at most: a race lost on the clock is re-read once, and the
    # second read finds the winner's rows committed (READ COMMITTED --
    # the lost UPDATE waited for them).
    for _attempt in range(2):
        total = _ledger_sum(cur, user_id)
        clock = bits["clock"]
        if total is None:
            # A new account arrives with a full card (plan 342): its
            # plan's cap, and its clock starts with it -- idle while the
            # card is full. `total is None` means an empty ledger, so
            # this is once per account; the clock's lock keeps two
            # workers racing a first read from filling the same card
            # twice. The welcome itself waits for the first ride's end.
            if _move_clock(cur, user_id, clock, now):
                fill = cap_of(plan)
                _insert(cur, user_id, fill, "grant", "arrival")
                total, clock = fill, now
            else:
                bits = _profile_bits(cur, user_id)
                continue
        elif clock is None:
            start = _clock_start(bits, now)
            if not _move_clock(cur, user_id, None, start):
                bits = _profile_bits(cur, user_id)
                continue
            clock = start
        elif (bits["rule"] or 0) < RULE:
            # A clock set under an older refill: the new one starts from
            # the balance, here (the module docstring).
            if not _move_clock(cur, user_id, clock, now):
                bits = _profile_bits(cur, user_id)
                continue
            clock = now

        pending, after = (0, clock) if unlimited else accrual(total, clock, now, plan)
        if claim and pending > 0:
            if not _move_clock(cur, user_id, clock, after):
                bits = _profile_bits(cur, user_id)
                continue
            _insert(cur, user_id, pending, "refill", None)
            total += pending
            claimed, pending = pending, 0
        break
    else:
        # Lost twice in a row: someone else is settling this learner
        # right now. Their rows are the truth; count, and claim nothing.
        total = _ledger_sum(cur, user_id) or 0
        pending, after = 0, bits["clock"] or now

    return {"balance": total, "pending": pending, "claimed": claimed, "clock": after,
            "unlimited": unlimited, "plan": plan, "tz": bits["tz"]}


def _restart_if_under_cap(cur, user_id: str, s: dict, after: int, now: datetime) -> None:
    """A balance that held its cap or more has just gone under it: the
    refill's clock starts now, not from whenever it last moved -- the
    hours the tank sat full are not owed to anybody."""
    cap = cap_of(s["plan"])
    if s["balance"] >= cap > after:
        _move_clock(cur, user_id, s["clock"], now)


def _state(user_id: str, fresh: bool = False) -> dict:
    now = time.monotonic()
    if not fresh:
        cached = _cache.get(user_id)
        if cached is not None and cached[1] > now:
            return cached[0]
    from core.db import db_conn
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            state = _settle(cur, user_id, datetime.now(timezone.utc))
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
    _cache[user_id] = (state, now + _CACHE_TTL_S)
    _sweep_cache(now)
    return state


# ── The price of a card ───────────────────────────────────────

def _source(source_or_mode: str | None) -> str:
    return (source_or_mode or "").split(".", 1)[0]


def is_free_review(source_or_mode: str | None) -> bool:
    """Whether a graduated review on this line rides free on every plan
    (FREE_REVIEW_SOURCES above).

    Takes either a bare source name ("kana") or a whole mode key
    ("kana.flashcard.f2b"): the source is the key's first segment, so
    one function answers for a section endpoint that knows its source
    outright and for the daily queue, which carries the mode.
    """
    return bool(source_or_mode) and _source(source_or_mode) in FREE_REVIEW_SOURCES


# ── 折り返し — a learning step's repeat rides free ──────────────
# A card is paid for twice in its life's worth of fares: once when it
# is met (its first-ever review in a mode) and once each time it comes
# back after it has graduated. The reviews in between -- the learning
# steps a new card climbs (90 s, 10 min, 1 h, 1 day) and the ones a
# lapsed card climbs again -- are the same card being taught, not a new
# ride, and they are free.
#
# Measured on the scheduler itself: at 10 new cards a day, charging
# every review cost a learner answering everything right 70 credits a
# day by the end of the first month and 100 by the end of the year, 40
# of them the learning steps; a learner at 80-87% paid 130 -> 213, the
# misses priced twice over, since a miss is what sends a card back
# through the steps. Charging only the first sight and the graduated
# reviews, the same two learners pay 46 -> 70 and 46 -> 98 -- and a
# wrong answer no longer costs more than a right one.
#
# The graduated review that lapses is still paid (the card was
# graduated when it was asked); the relearning it sends the card into
# is not. Decided from the card's state BEFORE the review -- the
# scheduler has moved it by the time the fare is charged -- so
# SRSEngine.review hands it over as `repeat` and `first` (SRSEngine.
# is_repeat is the rule), and a due row carries `repeat` for the gate's
# price.

def card_fare(plan: str, source_or_mode: str | None, first: bool, repeat: bool) -> int:
    """One card answer's fare on `plan`: nothing on a learning step's
    repeat; a new card's price when it is met (`first`); a graduated
    review's otherwise, nothing on a line whose reviews ride free."""
    if repeat:
        return 0
    prices = CARD_FARES.get(plan, CARD_FARES["free"])
    if first:
        return prices["new"]
    if is_free_review(source_or_mode):
        return 0
    return prices["due"]


def practice_fare(plan: str, platform: str) -> int:
    """A practice unit's price on `plan` (PRACTICE_FARES): Max rides it."""
    if plan == UNLIMITED:
        return 0
    return PRACTICE_FARES[platform]


def prices(plan: str) -> dict:
    """What the plan pays, for the client: the card fares (a kana review
    named apart) and the practice units'. The client's copy of the
    tables (frontend/src/domain/credits.js) is checked against it."""
    cards = CARD_FARES.get(plan, CARD_FARES["free"])
    return {
        "new": cards["new"],
        "due": cards["due"],
        "freeReviewSources": sorted(FREE_REVIEW_SOURCES),
        "practice": {k: practice_fare(plan, k) for k in PRACTICE_FARES},
    }


# ── The public surface ────────────────────────────────────────

def _iso(at: datetime | None) -> str | None:
    return at.isoformat() if at else None


def _summary_of(s: dict) -> dict:
    plan = s["plan"]
    next_at, full_at = (None, None) if s["unlimited"] else schedule(s["balance"], s["pending"], s["clock"], plan)
    return {
        "balance": None if s["unlimited"] else s["balance"],
        # 補充 — landed since the last claim and not yet in the balance
        # (plan 141): what the card is charged with on arrival (plan 278).
        "pending": 0 if s["unlimited"] else s["pending"],
        "cap": cap_of(plan),
        "dailyRefill": REFILL.get(plan, DAILY_REFILL),
        "refillEvery": int(refill_every(plan).total_seconds()),
        "nextCreditAt": _iso(next_at),
        "fullAt": _iso(full_at),
        "signupBonus": SIGNUP_BONUS,
        "plan": plan,
        "unlimited": s["unlimited"],
        "enforced": ENFORCE,
        # What the plan pays, stated rather than mirrored: the client
        # keeps its own copy for the figures it prints before the API
        # has answered (frontend/src/domain/credits.js), and this is
        # what that copy is checked against at runtime.
        "prices": prices(plan),
    }


def summary(user_id: str) -> dict:
    """GET /api/credits — and what /api/today prints beside the fare.
    Counts what the refill has landed without claiming it."""
    return _summary_of(_state(user_id))


def claim(user_id: str) -> dict:
    """POST /api/credits/claim — what the refill has landed, written to
    the ledger: the summary after it, and `claimed`, the credits this
    call moved (0 when another worker, or a fare, got there first)."""
    from core.db import db_conn
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            s = _settle(cur, user_id, datetime.now(timezone.utc), claim=True)
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
    forget(user_id)
    return {**_summary_of(s), "claimed": s["claimed"]}


def entitlement(user_id: str) -> str:
    """The learner's plan, now: `free`, `pro` or `max`."""
    return _state(user_id)["plan"]


plan_of = entitlement


def plan_on_cur(cur, user_id: str) -> str:
    """The learner's plan, read on the caller's cursor."""
    bits = _profile_bits(cur, user_id)
    return _plan_of(bits, datetime.now(timezone.utc))


def unlimited_on(cur, user_id: str) -> bool:
    """Whether the learner rides on Max, read on the caller's cursor: a
    price shown in a transaction that already holds one."""
    return plan_on_cur(cur, user_id) == UNLIMITED


def balance(user_id: str) -> int | None:
    """What a fare can draw on, or None on Max (nothing to count): the
    balance AND what the refill has landed unclaimed, because spend()
    claims that before it charges."""
    s = _state(user_id)
    return None if s["unlimited"] else s["balance"] + s["pending"]


def read_fresh(user_id: str) -> dict:
    """The state, bypassing the cache — the tests. Claims nothing."""
    return _state(user_id, fresh=True)


def _balance_shape(s: dict) -> dict:
    return {"balance": None if s["unlimited"] else s["balance"], "unlimited": s["unlimited"]}


def spend_review(user_id: str, source_or_mode: str | None, review: dict, ref: str | None = None) -> dict:
    """Charge a card answer the scheduler has already accepted: `review`
    is srs.review()'s result, whose `first` and `repeat` say what kind of
    answer it was, and the price is the learner's plan's (card_fare),
    read in the same transaction as the charge.

    Never called before srs.review() returns: a rejected review is not a
    fare. What the refill has landed is claimed first, so a credit not
    yet charged onto the card is never a refusal. A fare of nothing
    writes nothing. In shadow mode a fare the balance cannot cover
    records what there is (never below zero) and logs it; under
    enforcement it raises OutOfCredits and writes nothing. Returns
    {balance, unlimited} for the response."""
    first, repeat = bool(review.get("first")), bool(review.get("repeat"))
    reason = "new_card" if first else "review"
    # The cached plan answers the common case without a connection: a
    # repeat, a Pro or kana review and every answer on Max cost nothing.
    cached = _state(user_id)
    if card_fare(cached["plan"], source_or_mode, first, repeat) <= 0:
        return _balance_shape(cached)
    return _charge(user_id, lambda plan: card_fare(plan, source_or_mode, first, repeat), ref, reason)[0]


def spend(user_id: str, n: int = COST_PER_REVIEW, ref: str | None = None) -> dict:
    """Charge n credits for a card review, priced by the caller. Kept for
    the callers that price a fixed fare; a card answer is spend_review's."""
    return _charge(user_id, n, ref, "review")[0]


def pay(user_id: str, n: int, reason: str, ref: str | None = None, cur=None) -> int:
    """A fare that is not a card (FARES): a ranked duel's departure, a
    duel's corrections, a practice unit. The same rules as spend() -- the
    refill claimed first, nothing written on Max, shadow mode recording
    what there is, OutOfCredits under enforcement -- and it returns the
    credits actually taken: n, fewer in shadow mode on a short balance, 0
    on Max. That is what refund() gives back.

    With `cur`, in the caller's transaction (a duel's departure, so a
    fare is never taken for a run that failed to start): the caller
    commits, and forget()s the learner once it has."""
    assert reason in FARES and reason not in CARD_REASONS, reason
    if cur is not None:
        return _charge_on(cur, user_id, n, ref, reason)[1] if n > 0 else 0
    return _charge(user_id, n, ref, reason)[1]


def pay_practice(user_id: str, platform: str, ref: str) -> dict:
    """A practice unit's fare, once it is graded (plan 342): its price on
    the learner's plan (PRACTICE_FARES), nothing while a mission of the
    day asks for it (study/missions.waives_on, the unit just logged
    counted in), and nothing twice for one `ref` (`<platform>:<ref>`):
    a log row's id, an exam attempt's, or a conversation's scenario,
    mode and local day, so a scenario met again that day is not paid
    again. Never raises but OutOfCredits under enforcement: a fare that
    could not be written is the learner's, never a lost answer. Under
    enforcement a unit's fare is refused after it was graded: the run
    is to check the balance at its departure before CREDITS_ENFORCE is
    set (the gate's price, as a card run does). Returns {balance,
    unlimited, paid}."""
    assert platform in PRACTICE_FARES, platform
    full_ref = f"{platform}:{ref}"[:200]
    cached = _state(user_id)
    if cached["unlimited"]:
        return {**_balance_shape(cached), "paid": 0}
    from core.db import db_conn
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            # The profile's row is the learner's lock: two posts of one
            # result at once cannot both find the ref unpaid.
            cur.execute("SELECT 1 FROM user_profiles WHERE user_id = %s FOR UPDATE", (user_id,))
            cur.execute("SELECT 1 FROM credit_ledger WHERE user_id = %s AND reason = 'practice' AND ref = %s",
                        (user_id, full_ref))
            if cur.fetchone() is not None:
                conn.rollback()
                return {**_balance_shape(cached), "paid": 0}
            from study import missions
            if missions.waives_on(cur, user_id, platform, counted=True):
                conn.rollback()
                return {**_balance_shape(cached), "paid": 0}
            out, paid = _charge_on(cur, user_id, lambda plan: practice_fare(plan, platform), full_ref, "practice")
        conn.commit()
    except OutOfCredits:
        conn.rollback()
        forget(user_id)
        raise
    except Exception:
        conn.rollback()
        logger.exception("credits: the %s fare could not be written for user_id=%s", platform, user_id)
        return {**_balance_shape(cached), "paid": 0}
    finally:
        conn.close()
    forget(user_id)
    return {**out, "paid": paid}


def refund(user_id: str, n: int, reason: str, ref: str | None = None, cur=None) -> None:
    """Give back a fare the app did not deliver (a ranked duel whose run
    waited out its 48 hours with nobody to meet): a positive row of the
    fare's own reason, so the reason sums to what was really paid.

    With `cur`, in the caller's transaction (the expiry or the closing
    that owes it, so it is given back once and never lost between the
    two): the caller commits, and forget()s the learner once it has.

    A fare is paid from a profile row, so none means the learner was
    erased since (the account's deletion, or one orphan purge erasing
    both players of a duel): they are owed nothing, least of all the
    account _settle would make again, full card and all."""
    if n <= 0:
        return
    assert reason in FARES and reason not in CARD_REASONS, reason
    if cur is not None:
        _refund_on(cur, user_id, n, reason, ref)
        return
    from core.db import db_conn
    conn = db_conn()
    try:
        with conn.cursor() as own:
            _refund_on(own, user_id, n, reason, ref)
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
    forget(user_id)


def _refund_on(cur, user_id: str, n: int, reason: str, ref: str | None) -> None:
    cur.execute("SELECT 1 FROM user_profiles WHERE user_id = %s FOR UPDATE", (user_id,))
    if cur.fetchone() is None:
        return
    _settle(cur, user_id, datetime.now(timezone.utc), claim=True)
    _insert(cur, user_id, n, reason, ref)


def _charge(user_id: str, n, ref: str | None, reason: str) -> tuple[dict, int]:
    """spend(), spend_review() and pay(): ({balance, unlimited}, the
    credits taken). `n` is a number, or a function of the plan read in
    the charge's own transaction."""
    if not callable(n) and n <= 0:
        return _balance_shape(_state(user_id)), 0
    from core.db import db_conn
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            out = _charge_on(cur, user_id, n, ref, reason)
        conn.commit()
    except OutOfCredits:
        conn.rollback()
        forget(user_id)
        raise
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
    forget(user_id)
    return out


def _charge_on(cur, user_id: str, n, ref: str | None, reason: str) -> tuple[dict, int]:
    """_charge's work on an open cursor; the caller commits, or rolls
    back on OutOfCredits, which writes nothing."""
    now = datetime.now(timezone.utc)
    s = _settle(cur, user_id, now, claim=True)
    if s["unlimited"]:
        return {"balance": None, "unlimited": True}, 0
    if callable(n):
        n = n(s["plan"])
    if n <= 0:
        return {"balance": s["balance"], "unlimited": False}, 0
    have = s["balance"]
    if have < n:
        if ENFORCE:
            next_at, _full = schedule(have, 0, s["clock"], s["plan"])
            raise OutOfCredits(have, _iso(next_at))
        logger.info("credits: would have blocked user_id=%s balance=%d fare=%d reason=%s ref=%s",
                    user_id, have, n, reason, ref)
        # ...and again where it can be counted. That log line goes to
        # stdout, which on Render is not queryable and does not outlive
        # the instance, so the one signal this whole shadow mode exists
        # to produce -- who wants more than the free allowance gives --
        # was being thrown away. On `cur`, inside the transaction
        # already open, so a fare and its refusal cannot disagree. `ref`
        # is a card id and stays out of it: the question is how often
        # and to whom, never which card.
        from core import events
        props = {"balance": have, "fare": n, "kind": reason, "plan": s["plan"]}
        if reason == "practice" and ref:
            props["platform"] = ref.split(":", 1)[0]
        events.record(user_id, "fare_blocked", props, cur=cur)
        # And as the learner's own record: what would have waited (plan
        # 172, its kind since plan 342), for the offer's week, which
        # counts the cards. A duel is not a unit that waited.
        if reason in STOP_KINDS:
            cur.execute("INSERT INTO credit_stops (user_id, cards, kind) VALUES (%s, %s, %s)",
                        (user_id, max(1, n - have) if reason in CARD_REASONS else 1, reason))
    charge = min(n, have)
    if charge > 0:
        _insert(cur, user_id, -charge, reason, ref)
    new_balance = have - charge
    _restart_if_under_cap(cur, user_id, s, new_balance, now)
    return {"balance": new_balance, "unlimited": False}, charge


# ── 止 — where the credits stopped the learner (plan 172) ─────
# The offer a free learner is shown when a run stops at zero draws
# their last seven days: what they reviewed (the ledger's fares) and
# what waited because the balance ran out (credit_stops). A stop is
# written in two places, never both for the same review: shadow mode
# writes one for each card or practice unit it would have refused
# (_charge_on above, `kind` saying which, plan 342), and
# under enforcement -- where the server refuses the first fare and
# never sees the rest of the run -- the app posts what was left of the
# run it stopped (POST /api/credits/stop).
STOP_MAX = 500
WEEK_DAYS = 7


def record_stop(user_id: str, cards: int) -> int:
    """One stop, `cards` reviews kept waiting, clamped to 1..STOP_MAX."""
    cards = max(1, min(STOP_MAX, int(cards)))
    from core.db import db_conn
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("INSERT INTO credit_stops (user_id, cards, kind) VALUES (%s, %s, 'review')",
                        (user_id, cards))
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
    return cards


def week(user_id: str, now: datetime | None = None) -> dict:
    """The learner's last WEEK_DAYS local days, oldest first: each day's
    paid cards (graduated reviews and new cards alike, plan 342) and
    the cards that waited for the balance, beside the day's refill (the
    ceiling the offer draws them against)."""
    now = now or datetime.now(timezone.utc)
    from core.db import db_conn
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            bits = _profile_bits(cur, user_id)
            tz = bits["tz"] or 0
            plan = _plan_of(bits, now)
            today = local_today(tz, now)
            first = today - timedelta(days=WEEK_DAYS - 1)
            since = _midnight_starting(first, tz)
            day = "((at AT TIME ZONE 'UTC') + make_interval(mins => %s))::date"
            cur.execute(
                f"SELECT {day} AS d, SUM(-delta) FROM credit_ledger "
                "WHERE user_id = %s AND reason = ANY(%s) AND at >= %s GROUP BY d",
                (tz, user_id, list(CARD_REASONS), since),
            )
            reviewed = {d: int(n) for d, n in cur.fetchall()}
            cur.execute(
                f"SELECT {day} AS d, SUM(cards) FROM credit_stops "
                "WHERE user_id = %s AND COALESCE(kind, 'review') = ANY(%s) AND at >= %s GROUP BY d",
                (tz, user_id, list(CARD_REASONS), since),
            )
            waited = {d: int(n) for d, n in cur.fetchall()}
    finally:
        conn.close()
    days = []
    for i in range(WEEK_DAYS):
        d = first + timedelta(days=i)
        days.append({"date": d.isoformat(), "reviewed": reviewed.get(d, 0), "waited": waited.get(d, 0)})
    return {
        "days": days,
        "cap": REFILL.get(plan, DAILY_REFILL),
        "stops": sum(1 for d in days if d["waited"] > 0),
        "waited": sum(d["waited"] for d in days),
    }


def grant(user_id: str, n: int, ref: str | None = None) -> int:
    """Credits given outside the refill (support, a promotion). Returns
    the new balance."""
    from core.db import db_conn
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            now = datetime.now(timezone.utc)
            s = _settle(cur, user_id, now, claim=True)
            _insert(cur, user_id, n, "grant", ref)
            total = _ledger_sum(cur, user_id) or 0
            _restart_if_under_cap(cur, user_id, s, total, now)
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
    forget(user_id)
    return total


def award(user_id: str, n: int, reason: str, ref: str | None = None, cur=None) -> None:
    """Credits given for something done (AWARDS): a mission, a discovery,
    an achievement. A positive row of its own reason, appended after the
    refill has been claimed -- grant()'s way, so the clock's rules hold:
    a balance that this takes to its cap or above stops the refill until it
    is spent back under (the cap stops only the refill, never what was
    earned). Nothing is written for n <= 0.

    With `cur`, in the caller's transaction (a mission is marked paid in
    the same one that pays it, so it is never paid twice nor marked paid
    unpaid): the caller commits, and forget()s the learner once it has."""
    if n <= 0:
        return
    assert reason in AWARDS, reason
    if cur is not None:
        _award_on(cur, user_id, n, reason, ref)
        return
    from core.db import db_conn
    conn = db_conn()
    try:
        with conn.cursor() as own:
            _award_on(own, user_id, n, reason, ref)
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
    forget(user_id)


def _award_on(cur, user_id: str, n: int, reason: str, ref: str | None) -> None:
    now = datetime.now(timezone.utc)
    s = _settle(cur, user_id, now, claim=True)
    _insert(cur, user_id, n, reason, ref)
    _restart_if_under_cap(cur, user_id, s, s["balance"] + n, now)


def welcome(user_id: str) -> dict | None:
    """開通祝い — SIGNUP_BONUS for the first ride's end (plan 342): a
    `grant`/`welcome` row, once an account. The row is the record: an
    account that has one (welcomed at its first read before plan 342, or
    at a first ride's end since) is paid nothing, whatever its plan, a
    replayed ride or a guest card kept under a new sign-in -- the user id
    is the card's. The profile's row is locked first, so two ends of the
    ride at once pay once. Returns the summary after it, or None when
    nothing was owed."""
    from core.db import db_conn
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            now = datetime.now(timezone.utc)
            # Settled first: an account read for the first time here is
            # seeded (its full card) before it is welcomed.
            _settle(cur, user_id, now, claim=False)
            cur.execute("SELECT 1 FROM user_profiles WHERE user_id = %s FOR UPDATE", (user_id,))
            cur.execute("SELECT 1 FROM credit_ledger WHERE user_id = %s AND reason = 'grant' AND ref = 'welcome'",
                        (user_id,))
            if cur.fetchone() is not None:
                conn.rollback()
                return None
            s = _settle(cur, user_id, now, claim=True)
            _insert(cur, user_id, SIGNUP_BONUS, "grant", "welcome")
            _restart_if_under_cap(cur, user_id, s, s["balance"] + SIGNUP_BONUS, now)
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
    forget(user_id)
    return summary(user_id)


# ── The counts ────────────────────────────────────────────────

def deck_limit(user_id: str) -> int:
    return DECK_LIMITS.get(entitlement(user_id), FREE_DECKS)


def card_limit(user_id: str) -> int:
    return CARD_LIMITS.get(entitlement(user_id), FREE_CARDS)


def _count(cur) -> int:
    """The single number a COUNT query returned, whatever cursor ran it.

    All three call sites in routes/decks.py hand these helpers a
    RealDictCursor, on which `row[0]` raises KeyError instead of giving
    the count. That was invisible for as long as the counts sat behind
    `if not ENFORCE: return` -- they never ran. The first
    CREDITS_ENFORCE=1 deploy would have met it on the first deck anyone
    created, with a 500 where a 402 was meant.
    """
    row = cur.fetchone()
    if row is None:
        return 0
    if isinstance(row, dict):
        return int(next(iter(row.values())))
    return int(row[0])


def check_deck_limit(cur, user_id: str) -> None:
    """Before INSERT INTO decks. Refuses only under enforcement; in
    shadow mode it still counts, and records the crossing."""
    limit = deck_limit(user_id)
    # withdrawn_at IS NULL: a deck the author deleted while other
    # learners followed it is kept alive for them alone (see
    # routes/decks.delete_deck). It has left this shelf, so it must not
    # go on occupying a slot on it.
    cur.execute(
        "SELECT COUNT(*) FROM decks WHERE user_id = %s AND withdrawn_at IS NULL",
        (user_id,),
    )
    have = _count(cur)
    if have < limit:
        return
    if ENFORCE:
        raise LimitReached("decks", limit)
    _shadow_limit(cur, user_id, "decks", limit, have == limit)


def _shadow_limit(cur, user_id: str, kind: str, limit: int, crossing: bool) -> None:
    """Record a limit a free learner has just walked past, once.

    Only on the crossing -- the deck that would have been the first one
    refused -- because after it every further add is also past the limit
    and would say the same thing again. One row per learner per limit is
    the shape the question wants ("how many people want more than seven
    decks"), and the alternative is a learner with three hundred cards
    writing a hundred identical rows.

    The count above used to sit behind `if not ENFORCE: return`, so
    shadow mode never even looked. That made the pass's own value
    proposition the one thing the app could not measure.
    """
    if not crossing:
        return
    from core import events
    events.record(user_id, "limit_reached", {"kind": kind, "at": limit}, cur=cur)


def check_card_limit(cur, user_id: str, adding: int = 1) -> None:
    """Before a card lands in any of the learner's decks — hand-written
    or browsed in. Refuses only under enforcement; in shadow mode it
    still counts, and records the crossing."""
    limit = card_limit(user_id)
    cur.execute(
        "SELECT (SELECT COUNT(*) FROM custom_cards WHERE user_id = %s)"
        " + (SELECT COUNT(*) FROM deck_cards WHERE user_id = %s)",
        (user_id, user_id),
    )
    have = _count(cur)
    if have + adding <= limit:
        return
    if ENFORCE:
        raise LimitReached("cards", limit)
    # The crossing is the batch that takes them past it, so a learner
    # already over the line does not re-report on every card after.
    _shadow_limit(cur, user_id, "cards", limit, have <= limit)
