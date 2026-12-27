"""
発話 — the Speaking platform's API (plan 366). Its first exercise is
即答, quick answer: study/speaking.py says what it asks and why.

    GET  /api/speaking/batch   five sentences to say, and the seconds
                               each round gives them
    POST /api/speaking/finish  the set is over: its figures kept, its XP
                               paid
    POST /api/speaking/mark    the learner's own mark on one sentence,
                               given or taken back while they listen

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
from study import speaking
from translations import spoken

logger = logging.getLogger(__name__)

router = APIRouter()

Level = Literal["N5", "N4", "N3", "N2", "N1"]

# The longest silence a round can report: its eight seconds, and room for
# a clock that ran late. A figure past it is no wait.
MAX_WAIT_MS = 10_000


# ── The log ──────────────────────────────────────────────────────────
# One row per sentence of a finished set. `first_ms` and `last_ms` are
# the silences before the learner spoke, in the first and in the last
# round: NULL where nothing was heard, or where they said it without the
# microphone. `correct` is the learner's own mark, NULL until they give
# one (most never will: it is asked where they listen back, and never
# required), so a reader counts COUNT(correct), not COUNT(*), under a
# share.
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

def _said(user_id: str, level: str) -> list[tuple]:
    """The learner's latest row for each sentence of the level, the one
    said longest ago first."""
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT sentence_id, correct FROM (
                    SELECT DISTINCT ON (sentence_id) sentence_id, correct, id
                    FROM speaking_log
                    WHERE user_id = %s AND level = %s
                    ORDER BY sentence_id, id DESC
                ) latest
                ORDER BY id
                """,
                (user_id, level),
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
    ids = speaking.pick(level, speaking.SET, _said(user_id, level), done)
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
    rows = speaking.bank()[payload.level]
    ids = [s.id for s in payload.sentences]
    if len(set(ids)) != len(ids) or any(sid not in rows for sid in ids):
        raise HTTPException(status_code=422, detail="speaking_set_invalid")
    log_ids = []
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            for said in payload.sentences:
                cur.execute(
                    """
                    INSERT INTO speaking_log
                        (user_id, level, exercise, sentence_id, phrase, first_ms, last_ms)
                    VALUES (%s, %s, 'quick', %s, %s, %s, %s)
                    RETURNING id
                    """,
                    (user_id, payload.level, said.id, rows[said.id]["jp"], said.first_ms, said.last_ms),
                )
                log_ids.append(cur.fetchone()[0])
        conn.commit()
    finally:
        conn.close()
    fare = srs.award_practice(
        user_id, "speaking", f"set:{log_ids[0]}", [4 if s.heard else 1 for s in payload.sentences],
    )
    return {**fare, "rows": log_ids}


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
