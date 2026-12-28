"""A card's answer is counted once, however often it arrives (plan 368).

The client keeps an answer on the device before it sends it
(lib/outbox.js), and sends it again until something here says it is
written: a beat later when the first try failed, or minutes or a day
later, once the connection is back. The first try may well have landed
with only its reply lost, so every try carries the same key, and the
second must not schedule the card, log the row or charge the fare again.

core/once.py answers the retry a beat later, from memory. That is not
enough here: its memory dies with the process, and a restart is when
answers are left waiting on phones. So the key is also written in the
answer's own row (review_log.client_key), and a key found there is
answered `already`. That holds for an answer whose row was written
before the request failed on something after it, too.

A late answer is dated when it was given, not when it landed: the
schedule starts there, and so does the day it counts for. The device says
how long ago that was (`late_s`), measured on its own clock, rather than
at what time: a phone whose clock is a day wrong still counts forty
seconds right.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any, Callable

from core import once
from core.srs_instance import srs

# Under this, the answer is simply now: a slow request is not a late one.
LATE_FLOOR_S = 60
# The longest an answer waits. The device lets go of one at the same age
# (lib/outbox.js, KEEP_MS; its test holds the two equal). Two weeks (plan
# 369): the seven days a phone holds with no connection (routes/offline.py)
# and as many to come back. A client says its own `late_s`, so it can date
# a day in that window it did not study; two days let it do as much for a
# streak, each such day still costs its own answers, and a referral reads
# only the days after it was accepted.
LATE_MAX_S = 1_209_600
# What a payload may say at all (a year); answered_at clamps it.
LATE_BOUND_S = 31_536_000


def answered_at(late_s: int | None) -> datetime | None:
    """The instant a late answer was given, None for one given now."""
    if late_s is None or late_s < LATE_FLOOR_S:
        return None
    return datetime.now(timezone.utc) - timedelta(seconds=min(late_s, LATE_MAX_S))


def answer_once(user_id: str, route: str, key: str | None, card_id: str, mode: str, late_s: int | None,
                write: Callable[[str | None, datetime | None], dict[str, Any]]) -> dict[str, Any]:
    """`write(key, at)` for an answer not written yet, {"already": True}
    for one that is, or that a newer answer to the same card has passed:
    an old answer replayed over a new one would move the card back.

    `card_id` is the learner's own, prefixed. A request with no key, or a
    key of another shape, is an older client's, and is written as it was."""
    named = key if key and once.KEY_RE.match(key) else None

    def body() -> dict[str, Any]:
        if named and srs.answer_known(user_id, named):
            return {"already": True}
        at = answered_at(late_s)
        if at and srs.answered_since(card_id, mode, at):
            return {"already": True}
        return write(named, at)

    return once.run_once(user_id, route, named, body)
