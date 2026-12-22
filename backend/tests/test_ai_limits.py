"""The model features' allowances by plan and the cost ceiling (plan 342,
core/ai_limits.py, core/daily_limit.py).

In shadow mode a route holds a call to its own ceiling and records what
the plan's allowance would say; under enforcement the plan's allowance
is the ceiling, and a day whose calls cost past the plan's ceiling is
past every allowance. Each billed reply is priced from its usage block
(study/llm_prices.py) onto the meter refund_unbilled holds, and summed
into the learner's day.
"""
import uuid

import pytest

from core import ai_limits, credits, daily_limit, events
from core.db import db_conn
from routes.account import delete_user_rows
from study import llm_prices, llm_shared


@pytest.fixture
def uid():
    user = f"ai-{uuid.uuid4().hex[:10]}"
    from routes.profile import ensure_profile_row
    ensure_profile_row(user)
    yield user
    credits.forget(user)
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM event_log WHERE user_id = %s", (user,))
            delete_user_rows(cur, user)
        conn.commit()
    finally:
        conn.close()


def _events(user, name):
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT props FROM event_log WHERE user_id = %s AND name = %s ORDER BY id", (user, name))
            return [r[0] for r in cur.fetchall()]
    finally:
        conn.close()


def _plan(user, plan):
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("UPDATE user_profiles SET plan = %s WHERE user_id = %s", (plan, user))
        conn.commit()
    finally:
        conn.close()
    credits.forget(user)


def test_the_table_is_the_owners():
    assert ai_limits.AI_LIMITS == {
        "composition": {"free": 3, "pro": 15, "max": 25},
        "translation_review": {"free": 3, "pro": 15, "max": 25},
        "conversation_talk": {"free": 6, "pro": 18, "max": 30},
        "conversation_review": {"free": 2, "pro": 8, "max": 15},
        "ask": {"free": 5, "pro": 20, "max": 40},
        "deep_analysis": {"free": 5, "pro": 15, "max": 30},
        "ocr": {"free": 1, "pro": 5, "max": 15},
        "line_translation": {"free": 2, "pro": 8, "max": 20},
        "lyrics_sort": {"free": 0, "pro": 2, "max": 5},
        "exam_study": {"free": 15, "pro": 40, "max": 80},
    }
    assert ai_limits.COST_CEILING_USD == {"free": 0.01, "pro": 0.08, "max": 0.10}
    # Every feature named is one daily_limit counts, and every plan is one.
    assert set(ai_limits.AI_LIMITS) <= events._AI_FEATURES
    for row in ai_limits.AI_LIMITS.values():
        assert set(row) == set(credits.PLANS)
    assert events._PLANS == frozenset(credits.PLANS)


def test_in_shadow_a_route_keeps_its_ceiling(uid, monkeypatch):
    monkeypatch.setattr(credits, "ENFORCE", False)
    assert daily_limit.ceiling(uid, "composition", 30) == 30
    monkeypatch.setattr(credits, "ENFORCE", True)
    assert daily_limit.ceiling(uid, "composition", 30) == 3
    _plan(uid, "pro")
    assert daily_limit.ceiling(uid, "composition", 30) == 15
    # A feature the table does not name keeps the route's on every plan.
    assert daily_limit.ceiling(uid, "song_transcribe", 5) == 5


def test_a_claim_records_what_the_plans_allowance_would_say(uid):
    for _ in range(2):
        daily_limit.claim(uid, "ocr", 20)
    assert _events(uid, "ai_use") == [
        {"feature": "ocr", "count": 1, "limit": 20, "over": False, "plan": "free", "plan_limit": 1, "plan_over": False},
        {"feature": "ocr", "count": 2, "limit": 20, "over": False, "plan": "free", "plan_limit": 1, "plan_over": True},
    ]


def test_a_call_is_priced_from_its_usage():
    # 1,000 in (400 of them cached) and 500 out on the primary.
    cost = llm_prices.call_cost("gemini-3.1-flash-lite", 1000, 500, 400)
    assert cost == pytest.approx((600 * 0.25 + 400 * 0.25 * 0.10 + 500 * 1.50) / 1e6)
    # A provider's prefix is no part of the id, and an unknown model is
    # priced as the primary, never as nothing.
    assert llm_prices.call_cost("models/gemini-3.1-flash-lite", 10, 0) == llm_prices.call_cost("gemini-3.1-flash-lite", 10, 0)
    assert llm_prices.call_cost("someone/new-model", 1000, 500) == llm_prices.call_cost("gemini-3.1-flash-lite", 1000, 500)


def test_the_meter_sums_what_its_calls_cost():
    usage = {"usage": {"prompt_tokens": 2000, "completion_tokens": 1000}}
    with llm_shared.metered() as outer:
        with llm_shared.metered() as inner:
            llm_shared._log_usage("t", "google:gemini-3.1-flash-lite", usage, 10, ok=True)
        llm_shared._log_usage("t", "google:gemini-3.1-flash-lite", {"choices": []}, 10, ok=False)
    one = llm_prices.call_cost("gemini-3.1-flash-lite", 2000, 1000)
    assert inner.cost == pytest.approx(one)
    assert outer.cost == pytest.approx(one)      # a reply with no usage block is priced as nothing


def test_the_days_cost_is_counted_and_its_ceiling_crossed_once(uid):
    with daily_limit.refund_unbilled(uid, "ask"):
        llm_shared._cost(0.006)
    assert daily_limit.spent_today(uid) == 6000
    assert _events(uid, "ai_ceiling") == []
    with daily_limit.refund_unbilled(uid, "composition"):
        llm_shared._cost(0.005)
    with daily_limit.refund_unbilled(uid, "ask"):
        llm_shared._cost(0.005)
    assert daily_limit.spent_today(uid) == 16000
    assert _events(uid, "ai_ceiling") == [{"plan": "free", "feature": "composition"}]


def test_under_enforcement_a_day_past_the_ceiling_is_past_every_allowance(uid, monkeypatch):
    daily_limit.add_cost(uid, "ask", 0.02)
    # In shadow nothing changes.
    assert daily_limit.claim(uid, "ask", 40) == 1
    monkeypatch.setattr(credits, "ENFORCE", True)
    assert daily_limit.claim(uid, "ask", 5) == 6
    # Max's ceiling is ten cents: two cents spent leave it under.
    _plan(uid, "max")
    assert daily_limit.claim(uid, "ask", 40) == 3
