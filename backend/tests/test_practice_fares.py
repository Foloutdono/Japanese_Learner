"""運賃 — what a practice unit costs, through the routes that grade it
(plan 342, core/credits.PRACTICE_FARES).

A sentence of reading, dictation, translation or composition is a
credit, a comprehension text two, a conversation's scenario two (once a
mode and a local day), a mock exam's paper two; Max pays none of them, a
mission that asks for one waives it while it is open, and each is paid
once its grade is in, never before. Every response carries the balance
it left, the HUD's to reconcile against, in a review's own shape.
"""
import uuid

import pytest

from core import credits
from core.db import db_conn
from routes import dictation as dictation_route
from routes.account import delete_user_rows
from tests.conftest import acting_as


@pytest.fixture
def uid():
    user = f"fare-{uuid.uuid4().hex[:10]}"
    credits.summary(user)
    yield user
    credits.forget(user)
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            delete_user_rows(cur, user)
        conn.commit()
    finally:
        conn.close()


def _practice(user):
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT delta, ref FROM credit_ledger WHERE user_id = %s AND reason = 'practice' ORDER BY id",
                        (user,))
            return cur.fetchall()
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


READING = {
    "source": "mastery", "level": None, "phrase": "駅で会いました",
    "romaji": "eki de aimashita", "answer": "eki de aimashita",
    "correct": True, "quality": 4, "source_word": None,
}


def test_the_table_is_the_owners():
    assert credits.PRACTICE_FARES == {
        "reading": 1, "dictation": 1, "translation": 1, "composition": 1,
        "comprehension": 2, "conversation": 2, "exam": 2,
    }
    for platform in credits.PRACTICE_FARES:
        assert credits.practice_fare("max", platform) == 0
        assert credits.practice_fare("pro", platform) == credits.PRACTICE_FARES[platform]


def test_a_sentence_read_costs_a_credit_once_it_is_rated(client, uid):
    with acting_as(uid):
        start = credits.read_fresh(uid)["balance"]
        body = client.post("/api/reading/result", json=READING).json()
        assert body["credits"]["balance"] == start - 1 and body["credits"]["paid"] == 1
        body = client.post("/api/translation/result", json={
            **READING, "translation_prompt": "I met at the station", "answer": "駅で会いました"}).json()
        assert body["credits"]["balance"] == start - 2
        clip = next(iter(dictation_route.dictation._index()))
        body = client.post("/api/dictation/result", json={
            "clip_id": clip, "answer": "", "quality": 4, "accuracy": 90, "plays": 1}).json()
        assert body["credits"]["balance"] == start - 3
    assert [d for d, _ref in _practice(uid)] == [-1, -1, -1]
    assert [ref.split(":")[0] for _d, ref in _practice(uid)] == ["reading", "translation", "dictation"]


def test_a_scenario_costs_two_credits_once_a_mode_and_a_day(client, uid):
    from tests.test_conversation import KONBINI
    with acting_as(uid):
        start = credits.read_fresh(uid)["balance"]
        for turn in (0, 1, 2):
            r = client.post("/api/conversation/result",
                            json={"scenario": KONBINI, "mode": "choose", "turn": turn, "correct": True})
            assert r.status_code == 200, r.text
        assert r.json()["credits"]["balance"] == start - 2
        # The same scenario again that day: paid already.
        client.post("/api/conversation/result", json={"scenario": KONBINI, "mode": "choose", "turn": 0, "correct": True})
    (row,) = _practice(uid)
    assert row[0] == -2 and row[1].startswith(f"conversation:{KONBINI}:choose:")


def _spoken(client):
    from study import conversation
    from tests.test_conversation import KONBINI
    r = client.post("/api/conversation/spoken", json={
        "scenario": KONBINI, "heard": [True] * len(conversation.find(KONBINI)[1]["turns"]),
    })
    assert r.status_code == 200, r.text
    return r.json()["credits"]["balance"]


def test_a_spoken_scene_costs_the_same_two_credits_when_it_is_over(client, uid):
    from tests.test_conversation import KONBINI
    with acting_as(uid):
        start = credits.read_fresh(uid)["balance"]
        assert _spoken(client) == start - 2
        assert _spoken(client) == start - 2
    (row,) = _practice(uid)
    assert row[0] == -2 and row[1].startswith(f"conversation:{KONBINI}:speak:")


def test_a_spoken_scene_its_mission_asks_for_costs_nothing(client, uid):
    # Its replies are all in the log before it is priced, more of them
    # than the mission's goal: they are the unit, not what came before it.
    from datetime import datetime, timezone
    from study import missions
    from tests.test_missions import _assign
    with acting_as(uid):
        start = credits.read_fresh(uid)["balance"]
        _assign(uid, ["conversation", "ask", "explain"], datetime.now(timezone.utc))
        assert missions.DAY_TARGETS["conversation"] < 6
        assert _spoken(client) == start
    assert _practice(uid) == []


def test_max_rides_practice_and_a_short_balance_pays_what_it_has(client, uid):
    with acting_as(uid):
        _plan(uid, "max")
        body = client.post("/api/reading/result", json=READING).json()
        assert body["credits"] == {"balance": None, "unlimited": True, "paid": 0}
        assert _practice(uid) == []
        # Free, one credit left, a text of two: shadow mode takes the one.
        _plan(uid, "free")
        credits.grant(uid, 1 - credits.read_fresh(uid)["balance"], "test")
        assert credits.pay_practice(uid, "comprehension", "t1")["paid"] == 1
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT kind, cards FROM credit_stops WHERE user_id = %s", (uid,))
            assert cur.fetchall() == [("practice", 1)]
    finally:
        conn.close()


def test_a_mission_open_for_it_waives_the_sentence(client, uid):
    from study import missions as m
    from datetime import datetime, timezone
    now = datetime.now(timezone.utc)
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            day, _, _ = m.day_window(None, now)
            m._insert_mission(cur, uid, "day", day, "read", 0, m.DAY_TARGETS["read"], None,
                              m.DAY_CREDITS, m.DAY_XP, m.DAY_PLATFORM["read"])
        conn.commit()
    finally:
        conn.close()
    with acting_as(uid):
        start = credits.read_fresh(uid)["balance"]
        for _ in range(m.DAY_TARGETS["read"]):
            assert client.post("/api/reading/result", json=READING).json()["credits"]["paid"] == 0
        # The mission's sentences read: the next one pays.
        assert client.post("/api/reading/result", json=READING).json()["credits"]["paid"] == 1
        assert credits.read_fresh(uid)["balance"] == start - 1
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM reading_log WHERE user_id = %s", (uid,))
            cur.execute("DELETE FROM missions WHERE user_id = %s", (uid,))
        conn.commit()
    finally:
        conn.close()
