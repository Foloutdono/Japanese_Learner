"""
発話 — the Speaking platform's API. Its first exercise is 即答, quick
answer (plan 369), its second 復唱, shadowing (plan 370): study/speaking.py
and study/shadowing.py say what each asks and why.

    GET  /api/speaking/batch   five sentences to say, and the seconds
                               each round gives them
    POST /api/speaking/finish  the set is over: its figures kept, its XP
                               paid
    POST /api/speaking/mark    the learner's own mark on one sentence,
                               given or taken back while they listen
    GET  /api/speaking/shadow/batch   five lines to say after Tsuji, each
                               with its melody (study/melody.py)
    POST /api/speaking/shadow/finish  the same, for those five

The learner's voice never comes here. It is recorded, measured and
played back on the device (frontend/src/lib/audio/recorder.js) and is
gone when they leave the run; no route of this file takes a sound, and
none may (CLAUDE.md, "A learner's voice stays on their device").

A set costs nothing on any plan, as a kanji drill sheet does
(routes/drill.py): there is no fare in credits.PRACTICE_FARES, and no
model is called. It pays XP as any practice answer does and makes a
studied day (srs.award_practice, source `speaking`), and schedules no
card.
"""
import logging
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from core.auth import EXCLUDE_MAX, get_user_id
from core.db import db_conn
from core.rls import enable_rls
from core.srs_instance import srs
from study import shadowing, speaking
from translations import spoken

logger = logging.getLogger(__name__)

router = APIRouter()

Level = Literal["N5", "N4", "N3", "N2", "N1"]

# The longest silence a round can report: its eight seconds, and room for
# a clock that ran late. A figure past it is no wait.
MAX_WAIT_MS = 10_000


# ── The log ──────────────────────────────────────────────────────────
# One row per sentence of a finished set, of either `exercise`: 'quick' or
# 'shadow'. Quick answer's figures are `first_ms` and `last_ms`,
# the silences before the learner spoke, in the first and in the last
# round: NULL where nothing was heard, or where they said it without the
# microphone. `correct` is the learner's own mark, NULL until they give
# one (most never will: it is asked where they listen back, and never
# required), so a reader counts COUNT(correct), not COUNT(*), under a
# share. Shadowing's are `first_match` and `best_match`: how closely the
# first try followed Tsuji's melody and how closely the best one did, 0 to
# 100, NULL where nothing was measured.
def _init_db() -> None:
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS speaking_log (
                    id BIGSERIAL PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    level TEXT NOT NULL,
                    exercise TEXT NOT NULL,
                    sentence_id TEXT NOT NULL,
                    phrase TEXT NOT NULL,
                    first_ms INTEGER,
                    last_ms INTEGER,
                    correct BOOLEAN,
                    first_match SMALLINT,
                    best_match SMALLINT,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                )
                """
            )
            enable_rls(cur, "speaking_log")
            cur.execute(
                "CREATE INDEX IF NOT EXISTS idx_speaking_log_user ON speaking_log(user_id, created_at)"
            )
        conn.commit()
    finally:
        conn.close()


try:
    _init_db()
except Exception:  # pragma: no cover - a missing DB must not stop import
    logger.exception("speaking_log could not be initialised")


# ── Five to say ──────────────────────────────────────────────────────

def _said(user_id: str, level: str, exercise: str) -> list[tuple]:
    """The learner's latest row for each sentence of the level in this
    exercise, the one said longest ago first."""
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT sentence_id, correct FROM (
                    SELECT DISTINCT ON (sentence_id) sentence_id, correct, id
                    FROM speaking_log
                    WHERE user_id = %s AND level = %s AND exercise = %s
                    ORDER BY sentence_id, id DESC
                ) latest
                ORDER BY id
                """,
                (user_id, level, exercise),
            )
            return cur.fetchall()
    finally:
        conn.close()


@router.get("/api/speaking/batch")
def speaking_batch(
    level: Level = Query(..., description="N5..N1"),
    # The ids this sitting has said, "|"-separated, as dictation's.
    exclude: str = Query("", max_length=EXCLUDE_MAX),
    lang: str = Query("en", max_length=8),
    user_id: str = Depends(get_user_id),
):
    lang = spoken(lang)
    done = {part for part in exclude.split("|") if part}
    ids = speaking.pick(level, speaking.SET, _said(user_id, level, "quick"), done)
    return {
        "level": level,
        "rounds": list(speaking.ROUNDS),
        "sentences": [speaking.payload(level, sid, lang) for sid in ids],
    }


# ── The set, said ────────────────────────────────────────────────────

class Said(BaseModel):
    id: str = Field(min_length=1, max_length=24)
    first_ms: int | None = Field(default=None, ge=0, le=MAX_WAIT_MS)
    last_ms: int | None = Field(default=None, ge=0, le=MAX_WAIT_MS)
    # Heard in one round at least. A learner without the microphone is
    # taken at their word.
    heard: bool = True


class FinishPayload(BaseModel):
    level: Level
    sentences: list[Said] = Field(min_length=1, max_length=speaking.SET)


@router.post("/api/speaking/finish")
def speaking_finish(payload: FinishPayload, user_id: str = Depends(get_user_id)):
    """The set's rows, and its fare: one ledger row for the set, a
    correct answer's rate for a sentence said and a wrong one's for a
    sentence met with silence in all three rounds. The marks change
    nothing of it: they are given after, and a mark that paid would be a
    reason to give the better one."""
    return _keep(
        user_id, payload.level, "quick", speaking.bank()[payload.level], payload.sentences,
        ("first_ms", "last_ms"),
    )


def _keep(user_id: str, level: str, exercise: str, bank: dict, said: list, figures: tuple[str, str]) -> dict:
    """A finished set of either exercise: a row a sentence, and one ledger
    row for them all. `figures` names the two columns the exercise fills,
    which are the names its request gives them: literals of this file."""
    ids = [s.id for s in said]
    if len(set(ids)) != len(ids) or any(sid not in bank for sid in ids):
        raise HTTPException(status_code=422, detail="speaking_set_invalid")
    log_ids = []
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            for s in said:
                cur.execute(
                    f"""
                    INSERT INTO speaking_log
                        (user_id, level, exercise, sentence_id, phrase, {figures[0]}, {figures[1]})
                    VALUES (%s, %s, %s, %s, %s, %s, %s)
                    RETURNING id
                    """,
                    (user_id, level, exercise, s.id, bank[s.id]["jp"], *(getattr(s, f) for f in figures)),
                )
                log_ids.append(cur.fetchone()[0])
        conn.commit()
    finally:
        conn.close()
    fare = srs.award_practice(user_id, "speaking", f"set:{log_ids[0]}", [4 if s.heard else 1 for s in said])
    return {**fare, "rows": log_ids}


# ── Shadowing (plan 370) ─────────────────────────────────────────────

@router.get("/api/speaking/shadow/batch")
def shadow_batch(
    level: Level = Query(..., description="N5..N1"),
    exclude: str = Query("", max_length=EXCLUDE_MAX),
    lang: str = Query("en", max_length=8),
    user_id: str = Depends(get_user_id),
):
    lang = spoken(lang)
    done = {part for part in exclude.split("|") if part}
    chosen = shadowing.pick(level, [sid for sid, _ in _said(user_id, level, "shadow")], done)
    return {
        "level": level,
        "title": shadowing.title(chosen, lang),
        "lines": [shadowing.payload(level, sid, lang) for sid in chosen["lines"]],
    }


class Shadowed(BaseModel):
    id: str = Field(min_length=1, max_length=24)
    # How closely the first try followed, and the best one: the device's
    # own measure, 0 to 100. Neither moves the fare.
    first_match: int | None = Field(default=None, ge=0, le=100)
    best_match: int | None = Field(default=None, ge=0, le=100)
    heard: bool = True


class ShadowPayload(BaseModel):
    level: Level
    lines: list[Shadowed] = Field(min_length=1, max_length=shadowing.SET)


@router.post("/api/speaking/shadow/finish")
def shadow_finish(payload: ShadowPayload, user_id: str = Depends(get_user_id)):
    """The five lines' rows, and their fare: quick answer's, one ledger row
    for the set. How close they came pays nothing, or the easy line would
    be the one worth saying."""
    return _keep(
        user_id, payload.level, "shadow", shadowing.bank()[payload.level]["lines"], payload.lines,
        ("first_match", "best_match"),
    )


class MarkPayload(BaseModel):
    row: int = Field(ge=1, le=2**63 - 1)
    # None takes the mark back.
    correct: bool | None = None


@router.post("/api/speaking/mark")
def speaking_mark(payload: MarkPayload, user_id: str = Depends(get_user_id)):
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "UPDATE speaking_log SET correct = %s WHERE id = %s AND user_id = %s",
                (payload.correct, payload.row, user_id),
            )
            found = cur.rowcount
        conn.commit()
    finally:
        conn.close()
    if not found:
        raise HTTPException(status_code=404, detail="speaking_row_unknown")
    return {"correct": payload.correct}
