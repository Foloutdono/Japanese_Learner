"""
GET /api/recap -- a week's or a month's study, as the card a learner
shares (plan 345). study/recap.py says what each figure is; this reads
the learner's level and their first meetings and hands them over.
"""
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, Query

from core.auth import get_user_id
from core.srs_instance import srs
from core.user_level import resolve_level
from study import recap

router = APIRouter()


@router.get("/api/recap")
def get_recap(
    period: Literal["week", "month"] = "week",
    back: int = Query(0, ge=0, le=max(recap.MAX_BACK.values())),
    user_id: str = Depends(get_user_id),
):
    back = min(back, recap.MAX_BACK[period])
    today = datetime.now(timezone.utc).date()
    start, end = recap.bounds(period, back, today)
    rows = srs.get_firsts_by_kind(user_id, start, end)
    summary = recap.summarise(
        rows,
        level=resolve_level(user_id),
        start=start,
        end=end,
        today=today,
        first_day=srs.get_first_study_day(user_id),
    )
    return {"period": period, "back": back, **summary}
