"""手札 — the day's new cards, taken or left (plan 362).

A learner asked to pause the new cards and see to their reviews. The
day starts with its ration in it; POST /api/today/new leaves it out,
for that day alone, and everything that counts or serves the day agrees:
the gate, the run, the clear and the day ahead the reminder is planned
from. On a learner of each test's own, with N5 words overdue.
"""
from datetime import date, datetime, timedelta, timezone

from core import review_plan
from core.db import db_conn
from tests.test_review_plan import _backlog, _cards, _review_now, _today, learner  # noqa: F401

PACE = 5


def _choose(client, taken):
    r = client.post("/api/today/new", json={"taken": taken})
    assert r.status_code == 200, r.text
    assert r.json() == {"taken": taken}


def _new_in(today):
    return sum(lane["new"] for lane in today["lanes"])


def _declined_on(uid, day):
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("UPDATE user_profiles SET new_declined_on = %s WHERE user_id = %s", (day, uid))
        conn.commit()
    finally:
        conn.close()


def test_a_plan_declines_one_day_and_no_other():
    day = date(2026, 12, 24)
    plan = review_plan.Plan(new_declined_on=day)
    assert plan.new_declined(day) and plan.no_new(day)
    assert not plan.new_declined(day + timedelta(days=1)) and not plan.no_new(day + timedelta(days=1))
    # Not a pause: the learner may still take them.
    assert not plan.new_paused(day)
    assert not review_plan.NO_PLAN.new_declined(day)
    # A catch-up pauses them whoever chose what.
    assert review_plan.Plan(catchup_cap=20).no_new(day)


def test_the_day_starts_with_its_new_cards_in_it_and_offers_the_choice(client, learner):  # noqa: F811
    _backlog(learner, _cards(8))
    today = _today(client)
    assert today["total"] == today["main_total"] == 8 + PACE
    choice = today["new_cards"]
    assert (choice["count"], choice["taken"]) == (PACE, True)
    # Its lanes are the queue's own, so the gate can take them out itself.
    by_id = {lane["id"]: lane for lane in today["lanes"]}
    assert sum(lane["new"] for lane in choice["lanes"]) == PACE
    for lane in choice["lanes"]:
        assert by_id[lane["id"]]["new"] == lane["new"]
        assert lane["main"] is True


def test_left_out_the_gate_the_run_and_the_day_ahead_hold_the_reviews_alone(client, learner):  # noqa: F811
    _backlog(learner, _cards(8))
    _choose(client, False)
    today = _today(client)
    assert today["total"] == today["main_total"] == 8
    assert _new_in(today) == 0
    # ... and still says what taking them back would add.
    assert (today["new_cards"]["count"], today["new_cards"]["taken"]) == (PACE, False)
    assert sum(lane["new"] for lane in today["new_cards"]["lanes"]) == PACE
    # The fare is the reviews', the pace unspent.
    assert today["pace"]["remaining"] == PACE

    served = client.get("/api/today/cards?count=25").json()
    assert len(served["cards"]) == 8 and served["beyond"] == 0
    assert all(card["stage"] != "new" for card in served["cards"])

    now = datetime.now(timezone.utc)
    later = now + timedelta(minutes=1)
    points = client.get("/api/today/ahead", params={
        "at": ",".join(t.isoformat() for t in (later, now + timedelta(days=1)))}).json()["points"]
    if later.date() == now.date():
        assert points[0]["new"] == 0 and points[0]["total"] == 8
    # Tomorrow brings its own ration, and only its own.
    assert points[1]["new"] == PACE


def test_taken_back_the_day_is_what_it_was(client, learner):  # noqa: F811
    _backlog(learner, _cards(8))
    before = _today(client)
    _choose(client, False)
    _choose(client, True)
    after = _today(client)
    assert after["total"] == before["total"]
    assert after["lanes"] == before["lanes"]
    assert after["new_cards"] == before["new_cards"]


def test_a_day_without_its_new_cards_is_a_whole_day_and_they_can_still_be_taken(client, learner):  # noqa: F811
    _backlog(learner, _cards(8))
    _choose(client, False)
    _review_now(learner, _cards(8))
    today = _today(client)
    assert today["main_total"] == 0
    assert today["tomorrow"]["cards"] >= PACE
    clear = client.post("/api/today/clear").json()
    assert clear["cleared"] is True and clear["already"] is False and clear["bonus"] > 0

    # The cleared day offers them, and taken they are the day's to do.
    assert (today["new_cards"]["count"], today["new_cards"]["taken"]) == (PACE, False)
    _choose(client, True)
    today = _today(client)
    assert today["day_clear"]["done"] is True
    assert today["main_total"] == _new_in(today) == PACE
    ids = ",".join(lane["id"] for lane in today["new_cards"]["lanes"])
    served = client.get("/api/today/cards", params={"count": 25, "lanes": ids}).json()["cards"]
    assert len(served) == PACE and all(card["stage"] == "new" for card in served)
    # Paid once, whatever the learner takes after.
    assert client.post("/api/today/clear").json()["cleared"] is False


def test_with_the_reviews_done_and_the_new_cards_left_the_choice_stands(client, learner):  # noqa: F811
    _backlog(learner, _cards(8))
    _review_now(learner, _cards(8))
    today = _today(client)
    assert today["main_total"] == PACE and today["new_cards"]["taken"] is True
    assert client.post("/api/today/clear").json()["cleared"] is False
    _choose(client, False)
    assert client.post("/api/today/clear").json()["cleared"] is True


def test_a_day_that_is_nothing_but_new_cards_asks_nothing(client, learner):  # noqa: F811
    today = _today(client)
    assert today["total"] == PACE
    assert today["new_cards"] is None


def test_nothing_to_choose_while_the_plan_pauses_them_or_with_no_pace(client, learner):  # noqa: F811
    _backlog(learner, _cards(8))
    today = datetime.now(timezone.utc).date()
    span = {"start": (today + timedelta(days=1)).isoformat(), "until": (today + timedelta(days=3)).isoformat()}
    assert client.put("/api/review-plan/away", json=span).status_code == 200
    assert _today(client)["new_cards"] is None
    assert client.delete("/api/review-plan/away").status_code == 200
    assert _today(client)["new_cards"] is not None
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("UPDATE user_profiles SET daily_new_target = NULL WHERE user_id = %s", (learner,))
        conn.commit()
    finally:
        conn.close()
    assert _today(client)["new_cards"] is None


def test_yesterday_s_answer_is_yesterday_s(client, learner):  # noqa: F811
    _backlog(learner, _cards(8))
    _declined_on(learner, datetime.now(timezone.utc).date() - timedelta(days=1))
    today = _today(client)
    assert today["new_cards"]["taken"] is True
    # One day's ration, never two: nothing left is owed.
    assert today["new_cards"]["count"] == _new_in(today) == PACE


def test_a_run_saved_before_the_answer_gives_its_new_cards_back(client, learner):  # noqa: F811
    _backlog(learner, _cards(8))
    served = client.get("/api/today/cards?count=25").json()["cards"]
    saved = [{"card_id": c["card_id"], "mode": c["mode"], "new": c["stage"] == "new"} for c in served]
    fresh = {(c["card_id"], c["mode"]) for c in saved if c["new"]}
    assert len(fresh) == PACE

    def stale(cards):
        r = client.post("/api/today/stale", json={"cards": cards})
        assert r.status_code == 200, r.text
        return {(c["card_id"], c["mode"]) for c in r.json()["stale"]}

    assert stale(saved) == set()
    _choose(client, False)
    assert stale(saved) == fresh
    # Another screen's saved queue is its own: a unit's new cards stay.
    assert stale([{**c, "new": False} for c in saved]) == set()


def test_the_body_is_the_choice_and_nothing_else(client, learner):  # noqa: F811
    assert client.post("/api/today/new", json={}).status_code == 422
    assert client.post("/api/today/new", json={"taken": "later"}).status_code == 422
