# ── 増発 — the new cards a pause left behind (plan 343) ───────────
# A catch-up (core/review_plan.py, plan 217) pauses the new cards until
# the learner is up to date, on top of the days away that piled the
# reviews up. The reviews come back; the new cards never did: a learner
# at ten a day, nine days away and five days catching up, ended the
# catch-up 140 words behind the line their pace had drawn, and the pass
# said they were late without saying why.
#
# 増発 is the extra service a railway puts on to clear a crowd. The day
# a catch-up ends (review_plan.settle), the new cards it and the absence
# before it left unmet are counted (`missed`) and offered on Today
# (components/station/RushLine): a few more new cards a day, on top of
# the pace, until they are made up. The owner's pick A of the canvas:
# never during the catch-up, so the two loads never stack, and the
# extra cards are the pace's own -- the ration deals them in the order
# it would have, they count in the day and the day is cleared on them.
#
#   missed   per day of the pause, what the pace asked less what was met
#            (a learner who rode the extra train during it owes less),
#            over at most MAX_DAYS: a long pause is not a wall of new
#            cards either.
#   offer    standing on Today for OFFER_DAYS after the catch-up ended,
#            priced here (choices, and the fortnight each one draws),
#            so the sheet copies no arithmetic.
#   running  `extra` a day added to the pace (core/pace.resolve_pace)
#            until `total` are brought. Progress is never stored: each
#            day since `start` brought what it met past the pace, up to
#            `extra` (srs.get_new_items_by_day), so a day missed brings
#            nothing and the rush simply lasts a day longer.
#
# Grammar is never rushed: the ration's daily allowance of rules
# (daily_queue.GRAMMAR_PER_DAY) does not move, so the extra places go to
# the other lines. Like the review plan, every read is a comfort: a
# failed lookup is no rush at all, never a 500.
import logging
import math
from dataclasses import dataclass, replace
from datetime import date, datetime, timedelta, timezone
from functools import lru_cache

from core import events
from core.db import db_conn

logger = logging.getLogger(__name__)

# An offer stands this many days after the catch-up that made it.
OFFER_DAYS = 7
# Fewer than this many days of the pace missed is an ordinary week.
OFFER_MIN_DAYS = 2
# The missed are counted over at most this many days of the pace.
MAX_DAYS = 30
# No choice adds more than this a day, whatever the pace.
EXTRA_MAX = 40
# The projection's span: the days a new card's first reviews fall in.
HORIZON = 14

# The columns, in the order read() selects them. Declared by
# routes/profile.py's self-migration with every other user_profiles
# column.
COLUMNS = (
    ("rush_since", "DATE"),
    ("rush_offer", "INTEGER"),
    ("rush_offered_on", "DATE"),
    ("rush_extra", "INTEGER"),
    ("rush_total", "INTEGER"),
    ("rush_from", "DATE"),
)
NAMES = tuple(name for name, _ in COLUMNS)


def _today() -> date:
    # The queue's day: UTC, as the pace's and the review plan's.
    return datetime.now(timezone.utc).date()


@dataclass(frozen=True)
class Rush:
    since: date | None = None        # the pause's first day without new cards
    offer: int | None = None         # the missed, offered on Today
    offered_on: date | None = None
    extra: int | None = None         # a day, on top of the pace, while it runs
    total: int | None = None
    start: date | None = None

    @property
    def running(self) -> bool:
        return bool(self.extra and self.total and self.start)

    def offer_open(self, today: date) -> bool:
        return bool(self.offer) and self.offered_on is not None and \
            (today - self.offered_on).days < OFFER_DAYS and not self.running


NO_RUSH = Rush()


def from_row(values) -> Rush:
    """A Rush from the COLUMNS' values, in their order."""
    return Rush(*values) if values else NO_RUSH


def read(user_id: str) -> tuple[Rush, int | None]:
    """(the rush, the learner's pace), or (NO_RUSH, None) when there is no
    row or the read fails."""
    try:
        conn = db_conn()
        try:
            with conn.cursor() as cur:
                cur.execute(
                    f"SELECT {', '.join(NAMES)}, daily_new_target FROM user_profiles WHERE user_id = %s",
                    (user_id,),
                )
                row = cur.fetchone()
        finally:
            conn.close()
    except Exception:
        logger.exception("rush lookup failed")
        return NO_RUSH, None
    if not row:
        return NO_RUSH, None
    target = row[-1] if row[-1] and row[-1] > 0 else None
    return from_row(row[:-1]), target


def _write(user_id: str, sets: dict) -> None:
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute(
                f"UPDATE user_profiles SET {', '.join(f'{k} = %s' for k in sets)} WHERE user_id = %s",
                (*sets.values(), user_id),
            )
        conn.commit()
    finally:
        conn.close()


def _met_by_day(user_id: str, since: date) -> dict:
    from core.srs_instance import srs
    return srs.get_new_items_by_day(user_id, since)


# ── The pause ───────────────────────────────────────────────────
def note_pause(user_id: str, days_away: int) -> None:
    """A catch-up starts (POST /api/review-plan/catchup): the new cards
    have been missing since the learner last studied, `days_away` whole
    days ago. A pause already noted keeps its first day -- a catch-up
    chosen again is the same pause."""
    try:
        _write_since = _today() - timedelta(days=max(0, days_away))
        conn = db_conn()
        try:
            with conn.cursor() as cur:
                cur.execute(
                    "UPDATE user_profiles SET rush_since = COALESCE(rush_since, %s) WHERE user_id = %s",
                    (_write_since, user_id),
                )
            conn.commit()
        finally:
            conn.close()
    except Exception:
        logger.exception("rush pause note failed")


def forget_pause(user_id: str) -> None:
    """A catch-up stopped from Settings: the new cards are back, and the
    learner said they wanted the gate as it was. Nothing is offered."""
    try:
        _write(user_id, {"rush_since": None})
    except Exception:
        logger.exception("rush pause forget failed")


def missed(target: int, since: date, met: dict, today: date) -> int:
    """The new cards the pace asked for from `since` up to today, less
    those met: each day short of the pace counts what it lacked, a day
    past it counts nothing (never a debt paid back by another day), over
    the last MAX_DAYS days at most."""
    first = max(since, today - timedelta(days=MAX_DAYS))
    days = (today - first).days
    return sum(max(0, target - met.get(first + timedelta(days=n), 0)) for n in range(days))


def after_catchup(user_id: str, catchup_from: date | None) -> None:
    """A catch-up just ended (review_plan.settle): count what it and the
    days away before it left unmet, and offer it on Today -- or, while a
    rush already runs, add it to that rush. Always forgets the pause."""
    try:
        rush, target = read(user_id)
        since = rush.since or catchup_from
        today = _today()
        count = missed(target, since, _met_by_day(user_id, since), today) if target and since else 0
        sets = {"rush_since": None}
        if count and rush.running:
            sets["rush_total"] = rush.total + count
        elif target and count >= OFFER_MIN_DAYS * target:
            sets.update({"rush_offer": count, "rush_offered_on": today})
        _write(user_id, sets)
    except Exception:
        logger.exception("rush offer failed user_id=%s", user_id)


# ── The choices and their fortnight ─────────────────────────────
def choices(target: int) -> list[int]:
    """What a day may add: half the pace, the pace itself (the double)
    and twice it, never more than EXTRA_MAX, each once."""
    raw = (math.ceil(target / 2), target, 2 * target)
    return sorted({max(1, min(EXTRA_MAX, n)) for n in raw})


@lru_cache(maxsize=1)
def first_reviews() -> tuple[int, tuple[int, ...]]:
    """(answers on its first day, the days after it its next reviews
    fall on within HORIZON) for a new card answered Correct every time,
    read off the scheduler itself rather than copied from it: a change
    to the learning steps or the graduating interval moves the
    projection with it. The floor of what a card costs: a miss adds."""
    from srs.models import CardState
    from srs.scheduler import Scheduler

    scheduler = Scheduler()
    state = CardState(card_id="rush", mode="projection")
    elapsed = timedelta(0)
    first_day, later = 0, []
    while True:
        before = datetime.now(timezone.utc)
        scheduler.review(state, 4)
        day = elapsed.days
        if day == 0:
            first_day += 1
        else:
            later.append(day)
        elapsed += state.next_review - before
        if elapsed.days >= HORIZON:
            return first_day, tuple(later)


def _reviews(fresh: list[int], offsets: tuple[int, ...]) -> list[int]:
    return [sum(fresh[k - o] for o in offsets if k - o >= 0) for k in range(len(fresh))]


def schedule(count: int, per_day: int, days: int = HORIZON) -> list[int]:
    """`count` new cards brought `per_day` at a time, day by day."""
    out, left = [], count
    for _ in range(days):
        n = min(per_day, left)
        out.append(n)
        left -= n
    return out


def price(user_id: str, rush: Rush, target: int) -> dict:
    """GET /api/today's `review.rush.offer`: the cards missed, and for
    each choice how long it takes and what it adds to the next fortnight
    (its new cards and the reviews they bring), beside the fortnight
    already drawn: what falls due, and the pace's own new cards and
    theirs. The sheet sums and draws; the minutes are its own, from the
    learner's seconds a review."""
    from core.srs_instance import srs
    try:
        due = [d["count"] for d in srs.get_due_forecast(user_id, HORIZON)]
    except Exception:
        logger.exception("rush forecast failed")
        due = [0] * HORIZON
    _, offsets = first_reviews()
    pace = [target] * HORIZON
    pace_reviews = _reviews(pace, offsets)
    base = [due[k] + pace[k] + pace_reviews[k] for k in range(HORIZON)]
    count = rush.offer or 0
    priced = []
    for per_day in choices(target):
        fresh = schedule(count, per_day)
        priced.append({
            "per_day": per_day,
            "days": math.ceil(count / per_day),
            "new": fresh,
            "reviews": _reviews(fresh, offsets),
        })
    return {
        "missed": count,
        "pace": target,
        "base": base,
        "choices": priced,
        "default_per_day": target if target in choices(target) else priced[len(priced) // 2]["per_day"],
    }


# ── The rush under way ──────────────────────────────────────────
def brought(rush: Rush, target: int, met: dict, until: date) -> int:
    """What the rush has brought on the days from its start to `until`
    (excluded): each day what it met past the pace, up to `extra`."""
    if not rush.running:
        return 0
    days = (until - rush.start).days
    return sum(
        min(rush.extra, max(0, met.get(rush.start + timedelta(days=n), 0) - target))
        for n in range(max(0, days))
    )


def extra_today(user_id: str, rush: Rush, target: int) -> int:
    """What the rush adds to today's pace: `extra`, or what is left of
    its total when less is. 0 with no rush, or when the read fails."""
    if not rush.running or not target:
        return 0
    try:
        met = _met_by_day(user_id, rush.start)
    except Exception:
        logger.exception("rush progress failed")
        return 0
    left = rush.total - brought(rush, target, met, _today())
    return max(0, min(rush.extra, left))


def start(user_id: str, per_day: int) -> None:
    """The offer taken: `per_day` more new cards a day from today until
    the cards offered are brought."""
    rush, _ = read(user_id)
    _write(user_id, {"rush_extra": per_day, "rush_total": rush.offer, "rush_from": _today(),
                     "rush_offer": None, "rush_offered_on": None})


def stop(user_id: str) -> None:
    """Settings › Reviews: the pace is the learner's own again. What the
    rush has not brought is not offered again."""
    _write(user_id, {"rush_extra": None, "rush_total": None, "rush_from": None,
                     "rush_offer": None, "rush_offered_on": None})


def settle(user_id: str) -> tuple[Rush, int | None, dict | None]:
    """Bring the rush up to date on a reading of the gate: a rush whose
    cards are all brought ends (its event says in how many days), an
    offer past OFFER_DAYS lapses. Returns (rush, pace, today's progress
    as GET /api/today prints it -- {per_day, left, total} -- or None)."""
    rush, target = read(user_id)
    today = _today()
    try:
        if rush.offer and not rush.offer_open(today) and not rush.running:
            _write(user_id, {"rush_offer": None, "rush_offered_on": None})
            rush = replace(rush, offer=None, offered_on=None)
        if not rush.running or not target:
            return rush, target, None
        met = _met_by_day(user_id, rush.start)
        done = brought(rush, target, met, today + timedelta(days=1))
        if done >= rush.total:
            stop(user_id)
            events.record(user_id, "rush_done", {"days": (today - rush.start).days + 1})
            return NO_RUSH, target, None
        before = brought(rush, target, met, today)
        return rush, target, {
            "per_day": max(0, min(rush.extra, rush.total - before)),
            "left": rush.total - done,
            "total": rush.total,
        }
    except Exception:
        logger.exception("rush settle failed user_id=%s", user_id)
        return rush, target, None
