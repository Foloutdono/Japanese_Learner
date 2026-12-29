"""離線 -- the days a phone carries (plan 374).

Pure functions, no database and no HTTP, beside study/daily_queue.py:
routes/offline.py reads what they need.

A learner with no connection studies from a pack made ahead: the reviews
that fall due over the coming days, with the scheduler's own state of
each, and the new cards of each of those days. The device deals a day out
of it, schedules an answer by the same rules (frontend
src/domain/schedule.js, held equal by schedule.vectors.json), and sends
everything back when the connection returns.
"""
from collections import OrderedDict

from study import daily_queue

# What a device's kept cards are made of (routes/offline.py, post_cards): a
# change to a card's payload the run reads bumps it, or a phone goes on
# showing the cards it kept before.
REV = "7"  # 7: plan 376 -- a word card names its register; 6: plan 375 -- N1's questions too; 5: plan 375 -- N2's questions too; 4: plan 375 -- N3's questions too; 3: plan 375 -- N4's questions too; 2: plan 375 -- a tour's quiz question carries a reason per answer

# The days a pack covers, today first. A week: the longest most trips
# without a connection are, and past it the reviews a week of answers
# would have moved are too many to say ahead.
DAYS = 7
# The most reviews one pack holds, the most urgent first. Nine learners in
# ten have fewer due over the week; the rest have more than a week's work
# in these.
MAX_REVIEWS = 600
# The deals of each game at each level a device keeps to play on
# (routes/offline.get_games): one a day or nearly, about 700 KB in all.
DEALS = 5


def rations_ahead(pools, budgets: list[int], allowances: list[int | None], deal) -> list["OrderedDict"]:
    """Each coming day's new cards: `budgets[d]` cards on day d, at most
    `allowances[d]` new rules among them, dealt by `deal(pools, budget,
    allowance)` (routes/today._ration) from what the days before it left.
    A lane key -> raw ids per day; a day with nothing left is empty."""
    out = []
    for budget, allowance in zip(budgets, allowances):
        day = deal(pools, budget, allowance) if budget > 0 else OrderedDict()
        out.append(day)
        dealt = {(key, raw_id) for key, ids in day.items() for raw_id in ids}
        if dealt:
            pools = _without(pools, dealt)
    return out


def _without(pools, dealt: set):
    def left(lanes):
        if lanes is None:
            return None
        kept = OrderedDict()
        for key, ids in lanes.items():
            rest = [raw_id for raw_id in ids if (key, raw_id) not in dealt]
            if rest:
                kept[key] = rest
        return kept
    course = None if pools.course is None else [item for item in pools.course if tuple(item[:2]) not in dealt]
    return pools._replace(kana=left(pools.kana), lines=left(pools.lines), course=course, extra=left(pools.extra))


def day_order(lanes, new_rules: set) -> list[tuple]:
    """A day's new cards in the order a run deals them: the round robin
    and the spaced rules of the online queue (daily_queue)."""
    return daily_queue.space_rules(daily_queue.interleave(lanes, sum(len(v) for v in lanes.values())), new_rules)
