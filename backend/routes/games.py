"""
遊び — the solo games (plan 359), on the Practice gate's « Jouer » side.

  GET  /api/games                       the learner's records, by game
                                        and level, and the day's word
                                        where they have played it;
  GET  /api/games/{game}/{level}        a deal (study/games.py);
  GET  /api/games/word                  whether some kana spell a word
                                        (the mystery's tries, shiritori);
  POST /api/games/{game}/{level}/done   a game finished: its figure.

A game costs nothing and pays nothing: no credit, no XP, no studied day.
What it keeps is one row per game and level (`game_records`): the best
figure, how many were played, and the day's word's result -- never a
word a learner spelt. A record is the learner's alone (no board reads
it), so the figure is the client's, held to what the game can give.
"""
import logging
import random
from datetime import date, datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from core import events
from core.auth import get_user_id
from core.db import db_conn
from core.rls import enable_rls
from study import games
from translations import spoken

logger = logging.getLogger(__name__)

router = APIRouter()

Game = Literal["crossword", "mystery", "karuta", "shiritori", "pieces", "cross"]
Level = Literal["N5", "N4", "N3", "N2", "N1"]


def _init_db() -> None:
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS game_records (
                    user_id TEXT NOT NULL,
                    game TEXT NOT NULL,
                    level TEXT NOT NULL,
                    best INTEGER,
                    plays INTEGER NOT NULL DEFAULT 0,
                    day DATE,
                    day_score INTEGER,
                    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                    PRIMARY KEY (user_id, game, level)
                )
                """
            )
            enable_rls(cur, "game_records")
        conn.commit()
    finally:
        conn.close()


try:
    _init_db()
except Exception:  # pragma: no cover - a missing DB must not stop import
    logger.exception("game_records could not be initialised")


def _offered(game: str, level: str) -> None:
    if level not in games.OFFERED[game]:
        raise HTTPException(status_code=404, detail="game_level_not_offered")


def _day(day: date | None) -> date | None:
    """The learner's own day, which is never more than one from ours."""
    if day is not None and abs(day - datetime.now(timezone.utc).date()) > timedelta(days=1):
        raise HTTPException(status_code=422, detail="game_day_invalid")
    return day


def _met(user_id: str, game: str, level: str) -> set[str]:
    """What the learner has met of a level: the ids of its words, or for
    `pieces` its kanji. A card the level marked known counts; one set
    aside does not."""
    source = "kanji" if game == "pieces" else "vocab"
    # Shiritori draws on every level up to the learner's.
    prefix = f"{user_id}:vocab_" if game in ("shiritori", "cross") else f"{user_id}:{source}_{level}_"
    escaped = prefix.replace("\\", r"\\").replace("%", r"\%").replace("_", r"\_")
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT DISTINCT card_id FROM card_modes
                WHERE card_id LIKE %s AND total_reviews > 0
                  AND NOT EXISTS (SELECT 1 FROM card_set_aside sa WHERE sa.card_id = card_modes.card_id)
                """,
                (escaped + "%",),
            )
            ids = [row[0][len(user_id) + 1:] for row in cur.fetchall()]
    finally:
        conn.close()
    return {i.rsplit("_", 1)[-1] for i in ids} if source == "kanji" else set(ids)


# ── The records ──────────────────────────────────────────────────

@router.get("/api/games")
def get_games(user_id: str = Depends(get_user_id)):
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT game, level, best, plays, day, day_score FROM game_records WHERE user_id = %s",
                (user_id,),
            )
            rows = cur.fetchall()
    finally:
        conn.close()
    out: dict[str, dict] = {}
    for game, level, best, plays, day, score in rows:
        row = {"best": best, "plays": plays}
        if day is not None:
            row["day"] = {"date": day.isoformat(), "score": score}
        out.setdefault(game, {})[level] = row
    return {"records": out}


# ── A word? ──────────────────────────────────────────────────────

@router.get("/api/games/word")
def get_word(
    kana: str = Query(min_length=2, max_length=games.SPELT_MAX, pattern=r"^[ぁ-ゖー]+$"),
    lang: str = Query("en", max_length=8),
    user_id: str = Depends(get_user_id),  # noqa: ARG001 -- a learner's, never open
):
    return {"word": games.find(games.cells(kana), spoken(lang))}


# ── A deal ───────────────────────────────────────────────────────

@router.get("/api/games/{game}/{level}")
def get_deal(
    game: Game,
    level: Level,
    lang: str = Query("en", max_length=8),
    day: date | None = None,
    user_id: str = Depends(get_user_id),
):
    _offered(game, level)
    day = _day(day) if game == "mystery" else None
    met = set() if day else _met(user_id, game, level)
    body = games.deal(game, level, spoken(lang), met, random.Random(), day)
    events.record(user_id, "game_start", {"game": game, "level": level})
    return body


# ── A game finished ──────────────────────────────────────────────

class Done(BaseModel):
    # The game's figure: seconds, tries (0 = not found), points, words.
    score: int = Field(ge=0, le=max(games.MOST.values()))
    # The day of the mystery's word, when it was the day's.
    day: date | None = None


@router.post("/api/games/{game}/{level}/done")
def post_done(game: Game, level: Level, payload: Done, user_id: str = Depends(get_user_id)):
    _offered(game, level)
    if payload.score > games.MOST[game]:
        raise HTTPException(status_code=422, detail="game_score_invalid")
    day = _day(payload.day) if game == "mystery" else None
    lower = game in games.LOWER
    # A word not found is played, and is no best.
    score = None if lower and payload.score == 0 else payload.score
    keep = "LEAST" if lower else "GREATEST"
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT best FROM game_records WHERE user_id = %s AND game = %s AND level = %s FOR UPDATE",
                        (user_id, game, level))
            row = cur.fetchone()
            before = row[0] if row else None
            # The day's word counts once: sent again, its row stands.
            cur.execute(
                f"""
                INSERT INTO game_records AS g (user_id, game, level, best, plays, day, day_score)
                VALUES (%(user)s, %(game)s, %(level)s, %(score)s, 1, %(day)s, %(day_score)s)
                ON CONFLICT (user_id, game, level) DO UPDATE SET
                    best = {keep}(g.best, EXCLUDED.best),
                    plays = g.plays + 1,
                    day = COALESCE(EXCLUDED.day, g.day),
                    day_score = CASE WHEN EXCLUDED.day IS NULL THEN g.day_score ELSE EXCLUDED.day_score END,
                    updated_at = NOW()
                WHERE EXCLUDED.day IS NULL OR g.day IS DISTINCT FROM EXCLUDED.day
                RETURNING best, plays
                """,
                {"user": user_id, "game": game, "level": level, "score": score,
                 "day": day, "day_score": payload.score if day else None},
            )
            kept = cur.fetchone()
        conn.commit()
    finally:
        conn.close()
    if kept is None:
        return {"best": before, "record": False}
    events.record(user_id, "game_done", {"game": game, "level": level})
    beaten = score is not None and before is not None and (score < before if lower else score > before)
    return {"best": kept[0], "record": beaten}
