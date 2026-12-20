"""
練習帳 — the kanji drill sheet (plan 353).

Five kanji, each watched, traced twice with the board's help and written
fourteen times from memory on the blind board, sixteen cells a kanji;
the learner's own lines are drawn into a sheet they keep and share. The
owner's pick A on the canvas "Tsuji — Kanji drill sheet options",
refined on its second page.

Two routes:

  GET  /api/drill/kanji    the sheet's kanji, with what the run prints
                           (gloss, readings) and what the board judges
                           (KanjiVG's strokes, in order);
  POST /api/drill/finish   the sheet written: pays its XP and a studied
                           day (srs.award_practice, source `drill`) and
                           keeps its figures in `drill_log`.

A sheet costs nothing on any plan (the owner's call): no fare is asked
of it and none is in credits.PRACTICE_FARES. It schedules no card.

What the log keeps is figures and the kanji the app dealt: never a line
the learner drew (the lines stay on the device, in the sheet they make)
and nothing typed.
"""
import logging
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from content.kanji_data import DECK_BY_CHAR, LEVELS, get_kanji
from core.auth import get_user_id
from core.db import db_conn
from core.rls import enable_rls
from core.srs_instance import srs
from study.glyph_tour import strokes
from translations import get_meaning, spoken
from translations.course import KANJI_GLOSSES

logger = logging.getLogger(__name__)

router = APIRouter()

# A sheet's kanji, and its cells: two traced with help, fourteen blind.
# A sheet holds one to SHEET kanji, as many as the learner asks for
# (plan 353b): dealt by the app, or chosen in the picker.
SHEET = 5
# The picker's tiles at most: a level's met kanji first, then its others.
CANDIDATES = 120
TRACED, BLIND = 2, 14
CELLS = TRACED + BLIND

# The figures a finished sheet may report, bounded (plan 211): a sheet
# is 80 cells at most, and an hour is longer than any sheet is written.
MAX_SECONDS = 3 * 60 * 60
MAX_STROKES = SHEET * CELLS * 40

# How far back the week the effort image draws reaches: eight days, so
# that the learner's own Monday is in it whatever their offset.
WEEK_DAYS = 8


def _init_db() -> None:
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS drill_log (
                    id BIGSERIAL PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    kanji TEXT NOT NULL,
                    cells SMALLINT NOT NULL,
                    seconds INTEGER NOT NULL,
                    strokes INTEGER NOT NULL,
                    redone INTEGER NOT NULL,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                )
                """
            )
            enable_rls(cur, "drill_log")
            cur.execute(
                "CREATE INDEX IF NOT EXISTS idx_drill_log_user ON drill_log(user_id, created_at)"
            )
        conn.commit()
    finally:
        conn.close()


try:
    _init_db()
except Exception:  # pragma: no cover - a missing DB must not stop import
    logger.exception("drill_log could not be initialised")


# ── The kanji ────────────────────────────────────────────────────────

def _card(char: str, lang: str) -> dict | None:
    """What a sheet's row needs of a deck kanji, or None for a character
    the deck does not teach or KanjiVG cannot draw."""
    found = DECK_BY_CHAR.get(char)
    paths = strokes(char)
    if found is None or not paths:
        return None
    level, entry = found
    return {
        "char": char,
        "level": level,
        "meaning": get_meaning(entry, lang, KANJI_GLOSSES),
        # The deck's packed field, as a kanji card's reveal reads it.
        "readings": entry.get("kana", ""),
        "strokes": list(paths),
    }


def _met(user_id: str, level: str | None = None) -> list[str]:
    """The deck kanji the learner has answered, the most recent first
    (of `level` alone, where one is named)."""
    prefix = f"{user_id}:kanji_{level}_" if level else f"{user_id}:kanji_"
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT card_id, MAX(reviewed_at) AS last
                FROM review_log
                WHERE card_id LIKE %s
                GROUP BY card_id
                ORDER BY last DESC
                LIMIT 400
                """,
                (prefix.replace("_", r"\_") + "%",),
            )
            rows = cur.fetchall()
    finally:
        conn.close()
    out: list[str] = []
    for card_id, _ in rows:
        char = card_id.rsplit("_", 1)[-1]
        if char in DECK_BY_CHAR and char not in out:
            out.append(char)
    return out


def _drilled(user_id: str) -> dict[str, datetime]:
    """When each kanji was last on a sheet of the learner's."""
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT kanji, created_at FROM drill_log WHERE user_id = %s ORDER BY created_at DESC LIMIT 200",
                (user_id,),
            )
            rows = cur.fetchall()
    finally:
        conn.close()
    last: dict[str, datetime] = {}
    for kanji, at in rows:
        for char in kanji:
            last.setdefault(char, at)
    return last


def pick(user_id: str, source: str, level: str | None, chars: str, count: int = SHEET) -> list[str]:
    """The sheet's kanji, `count` of them at most (SHEET at most).

    `list`   the characters asked for (a kanji run's, a dictionary
             entry's), the deck's alone, in their order;
    `recent` the kanji the learner answered last;
    `level`  the level's kanji the learner has met, the ones longest off
             a sheet first, then the level's others in the deck's order.
    """
    count = max(1, min(count, SHEET))
    if source == "list":
        out = [c for c in dict.fromkeys(chars) if c in DECK_BY_CHAR and strokes(c)]
        return out[:SHEET]
    return [c for c, _ in candidates(user_id, source, level)][:count]


def candidates(user_id: str, source: str, level: str | None) -> list[tuple[str, bool]]:
    """The kanji a sheet may be dealt from, in the order it deals them,
    each with whether the learner has met it: `recent`, the kanji
    answered last; `level`, the level's met ones longest off a sheet
    first, then its others in the deck's order."""
    if source == "recent":
        return [(c, True) for c in _met(user_id) if strokes(c)][:CANDIDATES]
    lv = level if level in LEVELS else "N5"
    met = [c for c in _met(user_id, lv) if strokes(c)]
    drilled = _drilled(user_id)
    never = datetime.min.replace(tzinfo=timezone.utc)
    met.sort(key=lambda c: drilled.get(c, never))
    rest = [e["kanji"] for e in get_kanji(lv) if e["kanji"] not in met and strokes(e["kanji"])]
    return ([(c, True) for c in met] + [(c, False) for c in rest])[:CANDIDATES]


@router.get("/api/drill/kanji")
def drill_kanji(
    source: Literal["recent", "level", "list"] = "level",
    level: Literal["N5", "N4", "N3", "N2", "N1"] | None = None,
    chars: str = Query("", max_length=SHEET * 4),
    count: int = Query(SHEET, ge=1, le=SHEET),
    lang: str = Query("en", max_length=8),
    user_id: str = Depends(get_user_id),
):
    lang = spoken(lang)
    cards = [c for c in (_card(ch, lang) for ch in pick(user_id, source, level, chars, count)) if c]
    return {"kanji": cards, "cells": CELLS, "traced": TRACED}


@router.get("/api/drill/candidates")
def drill_candidates(
    source: Literal["recent", "level"] = "level",
    level: Literal["N5", "N4", "N3", "N2", "N1"] | None = None,
    lang: str = Query("en", max_length=8),
    user_id: str = Depends(get_user_id),
):
    """The picker's tiles (plan 353b): each kanji's glyph, its gloss and
    whether it was met, never its strokes, which the sheet asks for once
    chosen."""
    lang = spoken(lang)
    out = []
    for char, met in candidates(user_id, source, level):
        found = DECK_BY_CHAR.get(char)
        if found is None:
            continue
        lv, entry = found
        out.append({"char": char, "level": lv, "meaning": get_meaning(entry, lang, KANJI_GLOSSES), "met": met})
    return {"kanji": out, "most": SHEET}


# ── A sheet written ──────────────────────────────────────────────────

class FinishPayload(BaseModel):
    # The kanji the sheet was dealt, in its order.
    kanji: str = Field(min_length=1, max_length=SHEET * 2)
    # Strokes redone a kanji (a stroke begun away from its start, or
    # lifted before its end), one figure per kanji, in the same order.
    redone: list[int] = Field(min_length=1, max_length=SHEET)
    cells: int = Field(ge=1, le=SHEET * CELLS)
    seconds: int = Field(ge=0, le=MAX_SECONDS)
    strokes: int = Field(ge=0, le=MAX_STROKES)


def quality(redone: int) -> int:
    """A kanji's grade, for its XP: every stroke right first time is a
    correct answer, a kanji with strokes redone a hesitant one."""
    return 4 if redone == 0 else 3


@router.post("/api/drill/finish")
def drill_finish(payload: FinishPayload, user_id: str = Depends(get_user_id)):
    chars = [c for c in payload.kanji if c in DECK_BY_CHAR]
    if not chars or len(chars) != len(payload.kanji) or len(chars) != len(payload.redone):
        raise HTTPException(status_code=422, detail="drill_sheet_invalid")
    redone = [max(0, min(r, 999)) for r in payload.redone]
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO drill_log (user_id, kanji, cells, seconds, strokes, redone)
                VALUES (%s, %s, %s, %s, %s, %s)
                RETURNING id
                """,
                (user_id, "".join(chars), payload.cells, payload.seconds, payload.strokes, sum(redone)),
            )
            log_id = cur.fetchone()[0]
            cur.execute("SELECT COUNT(*) FROM drill_log WHERE user_id = %s", (user_id,))
            sheet = cur.fetchone()[0]
            since = datetime.now(timezone.utc) - timedelta(days=WEEK_DAYS)
            cur.execute(
                "SELECT created_at, seconds FROM drill_log WHERE user_id = %s AND created_at >= %s ORDER BY created_at",
                (user_id, since),
            )
            week = [{"at": at.isoformat(), "seconds": s} for at, s in cur.fetchall()]
        conn.commit()
    finally:
        conn.close()
    fare = srs.award_practice(user_id, "drill", f"sheet:{log_id}", [quality(r) for r in redone])
    return {**fare, "sheet": sheet, "week": week}
