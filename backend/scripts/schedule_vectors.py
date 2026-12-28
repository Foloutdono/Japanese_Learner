"""The scheduler's answers, for the device's copy of it (plan 371).

A phone with no connection schedules an answer by itself
(frontend/src/domain/schedule.js), by the rules of srs/scheduler.py,
srs/ladder.py and srs.SRSEngine.review. This writes what those rules
answer, row by row, to frontend/src/domain/schedule.vectors.json:
tests/test_schedule_vectors.py holds the file to the server's rules, and
src/domain/schedule.test.js the device's copy to the file.

    python -m scripts.schedule_vectors            # rewrite the file
    python -m scripts.schedule_vectors --check    # say whether it is stale
"""
from __future__ import annotations

import copy
import json
import random
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

from srs import ladder
from srs import xp as xp_math
from srs.models import CardState
from srs.scheduler import Scheduler, clamp_quality

FILE = Path(__file__).resolve().parents[2] / "frontend" / "src" / "domain" / "schedule.vectors.json"
NOW = datetime(2026, 1, 1, 12, tzinfo=timezone.utc)
FLASHCARD = "vocab.flashcard.f2b"


def row(state: CardState) -> list:
    return [state.difficulty, state.stability, state.interval_days, state.repetitions, state.lapses,
            state.learning_step, int(state.is_learning), state.total_reviews, state.correct_reviews,
            state.last_quality]


def answer(engine, state: CardState, quality: int) -> tuple[CardState, int]:
    """SRSEngine.review without its tables: the assumption's check, the
    scheduler or the ladder, and the count a passed check leaves."""
    quality = clamp_quality(quality)
    state = copy.copy(state)
    assumed = engine.is_assumed(state)
    if assumed and quality < 3:
        state = CardState(card_id=state.card_id, mode=state.mode, next_review=NOW)
    if state.mode == ladder.LADDER_MODE:
        after = ladder.review(state, quality, NOW)
    else:
        after = Scheduler().review(state, quality, NOW)
    if assumed and quality >= 3 and not engine._virtual_checks(
            after.total_reviews - 1, after.repetitions, after.lapses, after.is_learning):
        after.total_reviews -= 1
        after.correct_reviews -= 1
    return after, int((after.next_review - NOW) / timedelta(seconds=1))


def build() -> dict:
    from srs.srs import SRSEngine
    rng = random.Random(369)
    out = []
    for mode in (FLASHCARD, ladder.LADDER_MODE):
        starts = [CardState(card_id="c", mode=mode, next_review=NOW)]
        known = CardState(card_id="c", mode=mode, next_review=NOW)
        for name, value in SRSEngine.KNOWN_STATE.items():
            setattr(known, name, value)
        starts.append(known)
        # Every grade once from the new card and from the assumption, then
        # walks at random, which is how a card reaches the odd corners.
        walks = [(start, [q]) for start in starts for q in range(6)]
        walks += [(starts[n % 7 == 0], [rng.choice((0, 1, 2, 3, 3, 4, 4, 4, 4, 5)) for _ in range(rng.randint(4, 14))])
                  for n in range(60)]
        for start, grades in walks:
            state, steps = start, []
            for quality in grades:
                state, due = answer(SRSEngine, state, quality)
                steps.append({
                    "q": quality, "s": row(state), "due": due,
                    "stage": SRSEngine._classify_stage(state.total_reviews, state.interval_days),
                    "progress": SRSEngine._progress(state.total_reviews, state.interval_days,
                                                    state.is_learning, state.learning_step),
                    **({"step": ladder.position(state)} if mode == ladder.LADDER_MODE else {}),
                })
            out.append({"mode": mode, "from": row(start), "answers": steps})
    xp = [[q, n, xp_math.compute_review_xp(q, n)] for q in range(6) for n in (0, 1, 2, 5, 9, 14, 30, 75, 200)]
    return {"walks": out, "xp": xp}


def text() -> str:
    data = build()
    lines = ",\n".join(json.dumps(w, separators=(",", ":")) for w in data["walks"])
    return f'{{"xp":{json.dumps(data["xp"], separators=(",", ":"))},\n"walks":[\n{lines}\n]}}\n'


def main() -> int:
    if "--check" in sys.argv:
        same = FILE.exists() and FILE.read_text(encoding="utf-8") == text()
        print("up to date" if same else "stale: run python -m scripts.schedule_vectors")
        return 0 if same else 1
    FILE.write_text(text(), encoding="utf-8")
    print(f"{FILE}: {FILE.stat().st_size} bytes")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
