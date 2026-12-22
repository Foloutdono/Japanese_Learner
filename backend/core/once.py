"""A result posted twice is written once.

lib/postResult.js posts a practice result a second time when the first
answer did not come back (a dropped connection, a 5xx, a proxy's
timeout): the row may well have landed before the reply was lost, and
the second post would then write the history row again, schedule its
card again and charge its fare again. So the client names each result
with a key of its own, sent on both tries as `Idempotency-Key`, and the
route runs its body through `run_once`: the first try runs it, a second
try with the same key is answered what the first was, and a second try
that arrives while the first is still running waits for it.

Held in process (the API runs one worker, as srs's cache is): the retry
comes a second and a half after the first, and a key is forgotten after
TTL_S or once MAX_KEYS newer ones are held. A body that raised is not
kept, so its retry runs it again. A request with no key, or a key of
another shape, runs as before.
"""
from __future__ import annotations

import re
import threading
import time
from collections import OrderedDict
from typing import Any, Callable

TTL_S = 600
MAX_KEYS = 5000
KEY_MAX = 64
KEY_RE = re.compile(r"^[A-Za-z0-9_-]{8,64}$")


class _Entry:
    __slots__ = ("lock", "done", "result", "at")

    def __init__(self, at: float) -> None:
        self.lock = threading.Lock()
        self.done = False
        self.result: Any = None
        self.at = at


_lock = threading.Lock()
_entries: OrderedDict[tuple[str, str, str], _Entry] = OrderedDict()


def _entry(scope: tuple[str, str, str]) -> _Entry:
    now = time.monotonic()
    with _lock:
        while _entries:
            oldest_key, oldest = next(iter(_entries.items()))
            if len(_entries) < MAX_KEYS and now - oldest.at < TTL_S:
                break
            del _entries[oldest_key]
        entry = _entries.get(scope)
        if entry is None:
            entry = _entries[scope] = _Entry(now)
        return entry


def run_once(user_id: str, route: str, key: str | None, fn: Callable[[], Any]) -> Any:
    """`fn()`, or what it returned for this learner, route and key."""
    if not key or not KEY_RE.match(key):
        return fn()
    entry = _entry((user_id, route, key))
    with entry.lock:
        if entry.done:
            return entry.result
        result = fn()
        entry.result = result
        entry.done = True
        return result


def forget_all() -> None:
    """For the tests."""
    with _lock:
        _entries.clear()
