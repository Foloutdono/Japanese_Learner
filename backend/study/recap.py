"""
The recap (plan 345): a week's or a month's study, as the card a learner
shares with a friend.

The owner's pick of the canvas is C4: the learner's name, the period,
their JLPT level as a ring whose share of the level moved from the
period's start to its end, the new words, kanji and grammar points
with a bar each for their share of the level, and the new cards day by
day. Everything on it is read off one thing, the day each card was
first met (srs.get_firsts_by_kind), so a past period reads today what it
read then:

  gains    the cards of each kind first met in the period, whatever
           their level (a pool word is a word);
  level    the share of the level met by the period's start and by its
           end, per kind and over the three together: met, not mastered
           -- the only progress the logs can give for a day gone by.
           Floored, so a figure never claims a card. The cards of the
           levels after it count too (plan 354): they fill what is left
           of the learner's level, and once as many are met as it holds
           the recap stands at the next one, on what is over, whichever
           cards of the first are still unmet (standing() below). The
           declared level is only where the count starts, and is never
           moved by it;
  days     the cards first met each day, None for a day still ahead.

Days are UTC, as everywhere ("today" means one thing app-wide); a week
starts on Monday, as the 番付's does.
"""
from __future__ import annotations

from datetime import date, datetime, timedelta

from study import card_index
from study.modes import GRAMMAR, KANJI, VOCAB

KINDS = (VOCAB, KANJI, GRAMMAR)
LEVELS = ("N5", "N4", "N3", "N2", "N1")
PERIODS = ("week", "month")

# How far back a recap can be asked for: a year of weeks, two of months.
MAX_BACK = {"week": 52, "month": 24}


def bounds(period: str, back: int, today: date) -> tuple[date, date]:
    """The period `back` periods before the one holding `today`, as
    (first day, the day after its last)."""
    if period == "week":
        start = today - timedelta(days=today.weekday() + 7 * back)
        return start, start + timedelta(days=7)
    months = today.year * 12 + today.month - 1 - back
    start = date(months // 12, months % 12 + 1, 1)
    after = months + 1
    return start, date(after // 12, after % 12 + 1, 1)


# ── Today's offer (the owner's pick T3) ────────────────────────
# Today offers the period just ended, once: a week from Sunday at
# OFFER_HOUR to the end of Monday, a month on its next month's first
# OFFER_MONTH_DAYS days, in the learner's own time (their device's
# offset, user_profiles.tz_offset_min); a month first where both are
# open. The period is then the one the recap serves (UTC days), found
# by its first day.
OFFER_HOUR = 18
OFFER_MONTH_DAYS = 2


def offer_candidates(now: datetime, tz_offset_min: int | None) -> list[tuple[str, int, date]]:
    """The periods Today may offer at `now` (UTC), as (period, back,
    first day), the month first."""
    local = now + timedelta(minutes=tz_offset_min or 0)
    day = local.date()
    today = now.date()
    found = []
    if day.day <= OFFER_MONTH_DAYS:
        first = (day.replace(day=1) - timedelta(days=1)).replace(day=1)
        back = (today.year * 12 + today.month) - (first.year * 12 + first.month)
        found.append(("month", max(0, back), first))
    if day.weekday() == 6 and local.hour >= OFFER_HOUR:
        monday = day - timedelta(days=6)
    elif day.weekday() == 0:
        monday = day - timedelta(days=7)
    else:
        monday = None
    if monday is not None:
        this_monday = today - timedelta(days=today.weekday())
        found.append(("week", max(0, (this_monday - monday).days // 7), monday))
    return found


def next_level(level: str) -> str | None:
    """The stop after `level` on the way to N1, None past it."""
    i = LEVELS.index(level)
    return LEVELS[i + 1] if i + 1 < len(LEVELS) else None


def _percent(met: int, total: int) -> int:
    return min(100, met * 100 // total) if total else 0


def standing(met: int, level: str, sizes: dict[str, int]) -> str:
    """The level `met` cards, counted from `level` up, stand at (plan
    354): each level is passed once as many cards are met as it holds.
    N1 is the last stop."""
    while (after := next_level(level)) and met >= sizes[level] > 0:
        met -= sizes[level]
        level = after
    return level


def summarise(rows, *, level: str, start: date, end: date, today: date,
              first_day: date | None, totals: dict[str, dict[str, int]] | None = None) -> dict:
    """The recap's figures from get_firsts_by_kind's rows, for a learner
    whose level is `level`. `totals` is each kind's card count at each
    level (card_index's, by default). The level answered is the one the
    period's end stands at; a period that passed one started the next
    from nothing."""
    if totals is None:
        totals = {lvl: {kind: card_index.item_total(kind, lvl) for kind in KINDS} for lvl in LEVELS}
    ahead = LEVELS[LEVELS.index(level):]

    gains = dict.fromkeys(KINDS, 0)
    before = dict.fromkeys(KINDS, 0)
    during = dict.fromkeys(KINDS, 0)
    per_day: dict[date, int] = {}
    for day, kind, lvl, count in rows:
        if kind not in KINDS:
            continue
        if day is None:
            if lvl in ahead:
                before[kind] += count
            continue
        gains[kind] += count
        per_day[day] = per_day.get(day, 0) + count
        if lvl in ahead:
            during[kind] += count

    met_before = sum(before.values())
    met_after = met_before + sum(during.values())
    sizes = {lvl: sum(totals[lvl].values()) for lvl in ahead}
    shown = standing(met_after, level, sizes)
    # What the levels passed on the way hold, taken off every count.
    passed = ahead[:ahead.index(shown)]

    def share(met: int, size) -> int:
        return _percent(max(0, met - sum(size(lvl) for lvl in passed)), size(shown))

    kinds = [
        {
            "kind": kind,
            "gain": gains[kind],
            "before": share(before[kind], lambda lvl: totals[lvl][kind]),
            "after": share(before[kind] + during[kind], lambda lvl: totals[lvl][kind]),
        }
        for kind in KINDS
    ]

    last = min(end - timedelta(days=1), today)
    days = []
    day = start
    while day < end:
        days.append({"date": day.isoformat(), "cards": None if day > today else per_day.get(day, 0)})
        day += timedelta(days=1)

    return {
        "start": start.isoformat(),
        "end": (end - timedelta(days=1)).isoformat(),
        "level": shown,
        "nextLevel": next_level(shown),
        "before": share(met_before, sizes.get),
        "after": share(met_after, sizes.get),
        "kinds": kinds,
        "days": days,
        "dayOnTsuji": (last - first_day).days + 1 if first_day and first_day <= last else None,
    }
