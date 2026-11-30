"""増発 — the new cards a catch-up left behind (plan 342).

A catch-up pauses the new cards until the learner is up to date; the
day it ends, what the pause and the days away before it left unmet is
offered on Today, priced per figure a day, and taken it adds that many
to the pace until the cards are brought.

The pure parts first (the count, the choices, the scheduler's first
reviews), then the whole path on a learner of each test's own, whose
catch-up is moved back in time by its columns.
"""
from datetime import date, datetime, timedelta, timezone

from core import rush
from core.db import db_conn
from core.events import EVENTS
from core.pace import resolve_pace
from core.srs_instance import srs
from tests.test_review_plan import F2B, _backlog, _cards, _review_now, _today, learner  # noqa: F401

D = date(2026, 11, 30)


# ── The pure parts ───────────────────────────────────────────────

def test_missed_counts_what_each_day_lacked_and_never_a_day_past_the_pace():
    met = {D - timedelta(days=3): 4, D - timedelta(days=2): 25}
    # Ten days at ten a day, one with four met; the day with twenty-five
    # pays nothing back for the others.
    assert rush.missed(10, D - timedelta(days=10), met, D) == 100 - 4 - 10
    # Today is not counted: the new cards are back today.
    assert rush.missed(10, D, {}, D) == 0


def test_missed_counts_at_most_max_days_of_the_pace():
    assert rush.missed(10, D - timedelta(days=200), {}, D) == rush.MAX_DAYS * 10


def test_the_choices_are_half_the_pace_the_pace_and_twice_it_bounded():
    assert rush.choices(10) == [5, 10, 20]
    assert rush.choices(5) == [3, 5, 10]
    assert rush.choices(30) == [15, 30, rush.EXTRA_MAX]
    assert rush.choices(1) == [1, 2]


def test_the_first_reviews_are_read_off_the_scheduler():
    first_day, later = rush.first_reviews()
    # The learning steps under a day, then the day step and the
    # graduation: what the projection counts as a new card's cost.
    assert first_day == 3
    assert later[:2] == (1, 3)
    assert all(0 < d < rush.HORIZON for d in later)


def test_a_schedule_brings_the_cards_per_day_until_none_are_left():
    assert rush.schedule(23, 10, days=4) == [10, 10, 3, 0]


def test_what_a_rush_brought_is_each_day_past_the_pace_up_to_its_figure():
    running = rush.Rush(extra=5, total=40, start=D - timedelta(days=3))
    met = {D - timedelta(days=3): 15, D - timedelta(days=2): 7, D - timedelta(days=1): 2, D: 9}
    # 5 (capped), 2, 0 -- and today's 4 counted only once today is in.
    assert rush.brought(running, 5, met, D) == 7
    assert rush.brought(running, 5, met, D + timedelta(days=1)) == 11


def test_the_events_are_declared():
    assert EVENTS["rush_offer"] == {"missed"}
    assert EVENTS["rush_choice"] == {"per_day", "total"}
    assert EVENTS["rush_done"] == {"days"}


# ── The path ─────────────────────────────────────────────────────

def _set(uid, **cols):
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute(f"UPDATE user_profiles SET {', '.join(f'{k} = %s' for k in cols)} WHERE user_id = %s",
                        (*cols.values(), uid))
        conn.commit()
    finally:
        conn.close()


def _profile(uid, *cols):
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute(f"SELECT {', '.join(cols)} FROM user_profiles WHERE user_id = %s", (uid,))
            return cur.fetchone()
    finally:
        conn.close()


def _met(uid, cards, when):
    """`cards` first met at `when`: a review_log row each."""
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            for raw in cards:
                cur.execute("INSERT INTO review_log (card_id, mode, quality, reviewed_at) VALUES (%s, %s, 4, %s)",
                            (f"{uid}:{raw}", F2B, when))
        conn.commit()
    finally:
        conn.close()
    srs.forget_history(uid)


def _events(uid, name):
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT props FROM event_log WHERE user_id = %s AND name = %s", (uid, name))
            return [row[0] for row in cur.fetchall()]
    finally:
        conn.close()


def _catch_up_and_finish(client, uid, away_days=9, catchup_days=5):
    """A hundred overdue, a spread chosen, then moved back in time: the
    learner was away `away_days` days and has been catching up for
    `catchup_days`, and answers enough today to end it."""
    _backlog(uid, _cards(100))
    r = client.post("/api/review-plan/catchup", json={"choice": "spread", "days": 5})
    assert r.status_code == 200, r.text
    today = datetime.now(timezone.utc).date()
    # Last studied a month ago (the backlog's answers): the new cards
    # have been missing since the day after.
    assert _profile(uid, "rush_since")[0] == today - timedelta(days=29)
    _set(uid, catchup_from=today - timedelta(days=catchup_days - 1),
         rush_since=today - timedelta(days=away_days + catchup_days - 1))
    _review_now(uid, _cards(100)[:85])
    return _today(client)


def test_a_catch_up_ending_offers_the_new_cards_it_paused_priced_per_choice(client, learner):
    today = _catch_up_and_finish(client, learner)
    assert today["review"]["catchup"] is None
    offer = today["review"]["rush"]["offer"]
    # Thirteen days before today without a new card, at five a day.
    assert offer["missed"] == 65
    assert offer["pace"] == 5
    assert offer["default_per_day"] == 5
    assert [c["per_day"] for c in offer["choices"]] == [3, 5, 10]
    five = next(c for c in offer["choices"] if c["per_day"] == 5)
    assert five["days"] == 13
    assert len(five["new"]) == len(five["reviews"]) == len(offer["base"]) == rush.HORIZON
    assert five["new"][:2] == [5, 5] and five["reviews"][0] == 0 and five["reviews"][1] == 5
    assert today["review"]["rush"]["running"] is None
    assert _profile(learner, "rush_since")[0] is None


def test_taking_the_offer_adds_to_the_pace_until_the_cards_are_brought(client, learner):
    _catch_up_and_finish(client, learner)
    r = client.post("/api/review-plan/rush", json={"perDay": 5})
    assert r.status_code == 200, r.text
    assert r.json()["rush"] == {"per_day": 5, "left": 65, "total": 65}
    assert _events(learner, "rush_choice") == [{"per_day": 5, "total": 65}]

    today = _today(client)
    assert today["review"]["rush"] == {"offer": None, "running": {"per_day": 5, "left": 65, "total": 65}}
    assert today["pace"]["target"] == 10 and today["pace"]["rush"] == 5
    assert sum(lane["new"] for lane in today["lanes"]) == 10

    # Yesterday brought five past the pace, the day before none; eight
    # met today bring three so far.
    now = datetime.now(timezone.utc)
    _set(learner, rush_from=now.date() - timedelta(days=2))
    _met(learner, _cards(12, skip=100), now - timedelta(days=1))
    _met(learner, _cards(3, skip=112), now - timedelta(days=2))
    _met(learner, _cards(8, skip=115), now)
    assert client.get("/api/review-plan").json()["rush"] == {"per_day": 5, "left": 65 - 5 - 3, "total": 65}

    # The last of them brought: the rush ends, and says so once.
    _set(learner, rush_total=8)
    today = _today(client)
    assert today["review"]["rush"] == {"offer": None, "running": None}
    # Today's three were the rush's to the end of the day; after it, the
    # pace is the learner's own.
    assert today["pace"]["rush"] == 3 and resolve_pace(learner).target == 5
    assert _events(learner, "rush_done") == [{"days": 3}]
    assert _profile(learner, "rush_extra", "rush_total", "rush_from") == (None, None, None)


def test_a_short_pause_is_an_ordinary_week_and_offers_nothing(client, learner):
    today = _catch_up_and_finish(client, learner, away_days=0, catchup_days=2)
    assert today["review"]["rush"]["offer"] is None     # five missed, under two days of the pace


def test_a_catch_up_stopped_from_settings_forgets_the_pause(client, learner):
    _backlog(learner, _cards(100))
    client.post("/api/review-plan/catchup", json={"choice": "gentle"})
    assert _profile(learner, "rush_since")[0] is not None
    client.delete("/api/review-plan/catchup")
    assert _profile(learner, "rush_since")[0] is None


def test_an_offer_lapses_after_its_days(client, learner):
    _catch_up_and_finish(client, learner)
    today = datetime.now(timezone.utc).date()
    _set(learner, rush_offered_on=today - timedelta(days=rush.OFFER_DAYS))
    assert _today(client)["review"]["rush"]["offer"] is None
    assert _profile(learner, "rush_offer", "rush_offered_on") == (None, None)


def test_a_pause_ending_during_a_rush_adds_to_it(client, learner):
    today = datetime.now(timezone.utc).date()
    _set(learner, rush_extra=5, rush_total=20, rush_from=today)
    _catch_up_and_finish(client, learner)
    assert _profile(learner, "rush_total", "rush_offer") == (20 + 65, None)


def test_the_rush_bodies_are_bounded(client, learner):
    # No offer stands.
    assert client.post("/api/review-plan/rush", json={"perDay": 5}).status_code == 409
    _catch_up_and_finish(client, learner)
    assert client.post("/api/review-plan/rush", json={"perDay": 4}).status_code == 422
    assert client.post("/api/review-plan/rush", json={"perDay": 0}).status_code == 422
    assert client.post("/api/review-plan/rush", json={"perDay": 1000}).status_code == 422
    assert client.post("/api/review-plan/rush", json={"perDay": 10}).status_code == 200
    # Taken: it stands no longer, and Settings stops the rush.
    assert client.post("/api/review-plan/rush", json={"perDay": 10}).status_code == 409
    assert client.delete("/api/review-plan/rush").json()["rush"] is None
    assert _today(client)["pace"]["rush"] == 0
