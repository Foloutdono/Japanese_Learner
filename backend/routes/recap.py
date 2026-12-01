"""
GET /api/recap -- a week's or a month's study, as the card a learner
shares (plan 345). study/recap.py says what each figure is; this reads
the learner's level and their first meetings and hands them over.

Today offers the period just ended, once (the owner's pick T3):
GET /api/profile's `recapOffer` (offer_open below) names it while it is
offered, so a learner it has nothing for asks /api/recap nothing, and
POST /api/recap/seen ends it on the account, whichever way the learner
leaves it, opened or closed.
"""
from datetime import date, datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel

from core.auth import get_user_id
from core.db import db_conn
from core.srs_instance import srs
from core.user_level import resolve_level
from study import recap

router = APIRouter()

_SEEN = {"week": "recap_week_seen", "month": "recap_month_seen"}


def _summary(user_id: str, period: str, back: int, today: date) -> dict:
    start, end = recap.bounds(period, back, today)
    rows = srs.get_firsts_by_kind(user_id, start, end)
    return recap.summarise(
        rows,
        level=resolve_level(user_id),
        start=start,
        end=end,
        today=today,
        first_day=srs.get_first_study_day(user_id),
    )


@router.get("/api/recap")
def get_recap(
    period: Literal["week", "month"] = "week",
    back: int = Query(0, ge=0, le=max(recap.MAX_BACK.values())),
    user_id: str = Depends(get_user_id),
):
    back = min(back, recap.MAX_BACK[period])
    today = datetime.now(timezone.utc).date()
    return {"period": period, "back": back, **_summary(user_id, period, back, today)}


def offer_open(user_id: str, now: datetime | None = None) -> dict | None:
    """The period Today offers this learner now, as {period, back,
    start}, or None: inside its window (study/recap.offer_candidates),
    not yet seen, and with new cards in it. Asked by GET /api/profile;
    the cards are counted only inside a window."""
    now = now or datetime.now(timezone.utc)
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT tz_offset_min, recap_week_seen, recap_month_seen FROM user_profiles WHERE user_id = %s",
                (user_id,),
            )
            row = cur.fetchone()
    finally:
        conn.close()
    if row is None:
        return None
    tz, seen_week, seen_month = (row[k] for k in ("tz_offset_min", "recap_week_seen", "recap_month_seen")) \
        if isinstance(row, dict) else row
    seen = {"week": seen_week, "month": seen_month}
    today = now.date()
    for period, back, first in recap.offer_candidates(now, tz):
        if back > recap.MAX_BACK[period]:
            continue
        if seen[period] is not None and seen[period] >= first:
            continue
        start, end = recap.bounds(period, back, today)
        if any(day is not None and kind in recap.KINDS
               for day, kind, _level, _count in srs.get_firsts_by_kind(user_id, start, end)):
            return {"period": period, "back": back, "start": start.isoformat()}
    return None


class Seen(BaseModel):
    period: Literal["week", "month"]
    start: date


@router.post("/api/recap/seen")
def mark_seen(body: Seen, user_id: str = Depends(get_user_id)):
    """The offer of the period starting `start` was opened or closed:
    it ends on the account (never moving the mark back)."""
    column = _SEEN[body.period]
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute(
                f"UPDATE user_profiles SET {column} = GREATEST(COALESCE({column}, %s), %s) WHERE user_id = %s",
                (body.start, body.start, user_id),
            )
        conn.commit()
    finally:
        conn.close()
    return {"ok": True}
