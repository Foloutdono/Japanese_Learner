# ── /api/recap — a week's or a month's study, shared (plan 345) ──────
# The recap is read off the day each card was first met, so what is
# worth pinning is what would print a wrong figure rather than fail:
#
#   * a week starts on Monday and a month on its first, UTC, and `back`
#     walks whole periods (a month back from March 31st is February)
#   * the gains count every card of a kind met in the period, any level,
#     and nothing met before it or after it
#   * the level's share is floored, before and after, and the cards of
#     its own level and of the ones after it move it, never a lower one's
#   * as many cards met as the level holds pass it, whichever are unmet
#     (plan 354), and what is over is the next level's share
#   * a day still ahead is None, a day with nothing is 0
#   * a card met again is not met twice; a passed check of an assumed
#     card is no meeting at all (the pace's own rule)
import uuid
from datetime import date, datetime, timedelta, timezone

import pytest

from core.db import db_conn
from routes.account import delete_user_rows
from study import recap
from tests.conftest import acting_as


# ── The periods ───────────────────────────────────────────────

def test_a_week_runs_monday_to_sunday():
    wed = date(2026, 11, 25)
    assert recap.bounds("week", 0, wed) == (date(2026, 11, 23), date(2026, 11, 30))
    assert recap.bounds("week", 1, wed) == (date(2026, 11, 16), date(2026, 11, 23))
    monday = date(2026, 11, 23)
    assert recap.bounds("week", 0, monday)[0] == monday


def test_a_month_back_walks_whole_months_across_a_year():
    assert recap.bounds("month", 0, date(2026, 3, 31)) == (date(2026, 3, 1), date(2026, 4, 1))
    assert recap.bounds("month", 1, date(2026, 3, 31)) == (date(2026, 2, 1), date(2026, 3, 1))
    assert recap.bounds("month", 3, date(2026, 2, 10)) == (date(2025, 11, 1), date(2025, 12, 1))
    assert recap.bounds("month", 0, date(2026, 12, 5)) == (date(2026, 12, 1), date(2027, 1, 1))


def test_the_next_stop():
    assert recap.next_level("N4") == "N3"
    assert recap.next_level("N1") is None


# ── The figures ───────────────────────────────────────────────

START, END = date(2026, 11, 23), date(2026, 11, 30)
TOTALS = {lvl: {"vocab": 600, "kanji": 150, "grammar": 100} for lvl in recap.LEVELS}


def _summary(rows, today=date(2026, 11, 26), first_day=date(2026, 5, 2)):
    return recap.summarise(rows, level="N4", start=START, end=END, today=today,
                           first_day=first_day, totals=TOTALS)


def test_gains_count_every_level_and_the_share_none_below_the_learners():
    rows = [
        (None, "vocab", "N4", 300),            # met before the week
        (date(2026, 11, 23), "vocab", "N4", 12),
        (date(2026, 11, 24), "vocab", "N5", 5),  # a lower level: a gain, not N4's share
        (date(2026, 11, 24), "vocab", "jmdict", 2),  # a pool word is a word
        (date(2026, 11, 25), "kanji", "N4", 3),
        (date(2026, 11, 25), "kana", "hiragana", 9),  # not a kind the recap counts
    ]
    s = _summary(rows)
    kinds = {k["kind"]: k for k in s["kinds"]}
    assert kinds["vocab"] == {"kind": "vocab", "gain": 19, "before": 50, "after": 52}
    assert kinds["kanji"] == {"kind": "kanji", "gain": 3, "before": 0, "after": 2}
    assert kinds["grammar"]["gain"] == 0
    # 300 of 850 is 35.29 -> 35; 315 of 850 is 37.06 -> 37.
    assert (s["before"], s["after"]) == (35, 37)


def test_the_share_is_floored_and_never_over_a_hundred():
    s = recap.summarise([(None, "grammar", "N4", 199), (date(2026, 11, 23), "grammar", "N4", 5)],
                        level="N4", start=START, end=END, today=date(2026, 11, 29),
                        first_day=None, totals={lvl: {"vocab": 0, "kanji": 0, "grammar": 200} for lvl in ("N4", "N3", "N2", "N1")})
    grammar = s["kinds"][2]
    # 199 of N4's 200, then 204: N4 is passed and four are N3's.
    assert s["level"] == "N3"
    assert (grammar["before"], grammar["after"]) == (0, 2)


def test_the_next_levels_cards_fill_the_level():
    s = _summary([
        (None, "vocab", "N4", 580),
        (date(2026, 11, 23), "vocab", "N3", 50),  # N4's words are full with them
    ])
    assert (s["level"], s["nextLevel"]) == ("N4", "N3")
    assert (s["before"], s["after"]) == (68, 74)  # 580 and 630 of 850
    assert (s["kinds"][0]["before"], s["kinds"][0]["after"]) == (96, 100)


def test_a_level_is_passed_with_cards_of_it_unmet():
    rows = [
        (None, "vocab", "N4", 590), (None, "kanji", "N4", 145), (None, "grammar", "N4", 95),
        (None, "vocab", "N3", 100),
        (date(2026, 11, 24), "vocab", "N3", 60), (date(2026, 11, 24), "kanji", "N3", 11),
    ]
    s = _summary(rows)
    assert (s["level"], s["nextLevel"]) == ("N3", "N2")
    # 930 and 1001 met, less N4's 850: 80 and 151 of N3's 850.
    assert (s["before"], s["after"]) == (9, 17)
    kinds = {k["kind"]: (k["before"], k["after"]) for k in s["kinds"]}
    # Each kind is counted past N4's own; one still short of it is at nought.
    assert kinds == {"vocab": (15, 25), "kanji": (0, 4), "grammar": (0, 0)}


def test_a_period_that_passes_a_level_starts_the_next_from_nothing():
    s = _summary([(None, "vocab", "N4", 840), (date(2026, 11, 24), "vocab", "N3", 95)])
    assert (s["level"], s["before"], s["after"]) == ("N3", 0, 10)


def test_exactly_the_level_passes_it_and_n1_is_the_last_stop():
    sizes = {lvl: 850 for lvl in recap.LEVELS}
    assert recap.standing(849, "N4", sizes) == "N4"
    assert recap.standing(850, "N4", sizes) == "N3"
    assert recap.standing(1700, "N4", sizes) == "N2"
    assert recap.standing(9999, "N4", sizes) == "N1"
    s = recap.summarise([(None, "vocab", "N1", 5000)], level="N1", start=START, end=END,
                        today=END, first_day=None, totals=TOTALS)
    assert (s["level"], s["nextLevel"], s["after"]) == ("N1", None, 100)


def test_the_days_say_ahead_from_empty():
    s = _summary([(date(2026, 11, 24), "vocab", "N4", 4), (date(2026, 11, 24), "kanji", "N4", 1)])
    assert [d["cards"] for d in s["days"]] == [0, 5, 0, 0, None, None, None]
    assert s["days"][0]["date"] == "2026-11-23"
    assert s["end"] == "2026-11-29"


def test_day_on_tsuji_counts_to_the_periods_last_day_or_today():
    assert _summary([], today=date(2026, 11, 26), first_day=date(2026, 11, 20))["dayOnTsuji"] == 7
    past = recap.summarise([], level="N4", start=START, end=END, today=date(2026, 12, 15),
                           first_day=date(2026, 11, 20), totals=TOTALS)
    assert past["dayOnTsuji"] == 10
    assert _summary([], first_day=None)["dayOnTsuji"] is None


# ── The route, over a real history ────────────────────────────

VOCAB = "vocab.flashcard.f2b"


def _seed(uid, rows):
    """rows: (raw_id, mode, at, quality, assumed)."""
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            for raw_id, mode, at, quality, assumed in rows:
                card = f"{uid}:{raw_id}"
                cur.execute("INSERT INTO cards(id) VALUES (%s) ON CONFLICT DO NOTHING", (card,))
                cur.execute(
                    "INSERT INTO review_log(card_id, mode, quality, xp_earned, reviewed_at, assumed) "
                    "VALUES (%s, %s, %s, 1, %s, %s)",
                    (card, mode, quality, at, assumed),
                )
        conn.commit()
    finally:
        conn.close()


@pytest.fixture
def uid():
    u = f"recap-test-{uuid.uuid4()}"
    yield u
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            delete_user_rows(cur, u)
        conn.commit()
    finally:
        conn.close()


def _at(day: date, hour=12):
    return datetime(day.year, day.month, day.day, hour, tzinfo=timezone.utc)


def test_the_route_counts_a_card_once_on_the_day_it_was_first_met(client, uid):
    today = datetime.now(timezone.utc).date()
    monday = today - timedelta(days=today.weekday())
    _seed(uid, [
        ("vocab_N5_水_みず", VOCAB, _at(monday - timedelta(days=3)), 4, False),  # last week
        ("vocab_N5_水_みず", VOCAB, _at(monday), 4, False),                       # again: not new
        ("vocab_N5_火_ひ", VOCAB, _at(monday), 4, False),
        ("vocab_N5_火_ひ", VOCAB, _at(monday, 13), 2, False),
        ("vocab_N5_木_き", VOCAB, _at(monday), 5, True),                          # a check kept
    ])
    with acting_as(uid):
        week = client.get("/api/recap").json()
        last = client.get("/api/recap?back=1").json()
    assert week["start"] == monday.isoformat()
    assert week["kinds"][0]["gain"] == 1
    assert week["days"][0]["cards"] == 1
    assert last["kinds"][0]["gain"] == 1
    assert week["level"] in recap.LEVELS
    assert week["dayOnTsuji"] == (today - (monday - timedelta(days=3))).days + 1


def test_the_route_is_bounded(client):
    assert client.get("/api/recap?period=year").status_code == 422
    assert client.get("/api/recap?back=-1").status_code == 422
    assert client.get(f"/api/recap?back={max(recap.MAX_BACK.values()) + 1}").status_code == 422
    month = client.get("/api/recap?period=month&back=24")
    assert month.status_code == 200
    # A month can go back less far than a week: the bound is the week's,
    # and a month asked past its own is its furthest.
    assert client.get("/api/recap?period=month&back=40").json()["back"] == recap.MAX_BACK["month"]


# ── Today's offer (the owner's pick T3) ───────────────────────

def _utc(y, m, d, h=12, minute=0):
    return datetime(y, m, d, h, minute, tzinfo=timezone.utc)


def test_a_week_is_offered_from_sunday_evening_to_the_end_of_monday():
    # Sunday 29 Nov 2026, 17:59 and 18:00 in Paris (UTC+60).
    assert recap.offer_candidates(_utc(2026, 11, 29, 16, 59), 60) == []
    assert recap.offer_candidates(_utc(2026, 11, 29, 17, 0), 60) == [("week", 0, date(2026, 11, 23))]
    # Monday: the week just ended is last week.
    assert recap.offer_candidates(_utc(2026, 11, 30, 20), 60) == [("week", 1, date(2026, 11, 23))]
    # Tuesday the 1st: the month just ended, and no week. A Tuesday
    # mid-month: nothing.
    assert recap.offer_candidates(_utc(2026, 12, 1, 23, 30), 0) == [("month", 1, date(2026, 11, 1))]
    assert recap.offer_candidates(_utc(2026, 12, 8, 12), 0) == []


def test_the_window_is_the_learners_own_time_either_side_of_utc():
    # Sunday 18:00 in Los Angeles (UTC-480) is Monday 02:00 UTC: the
    # week offered is still the one that Sunday ends, a week back now.
    assert recap.offer_candidates(_utc(2026, 11, 30, 2), -480) == [("week", 1, date(2026, 11, 23))]
    # Monday 00:30 in Tokyo (UTC+540) is Sunday 15:30 UTC: the week
    # just ended is the UTC week still running.
    assert recap.offer_candidates(_utc(2026, 11, 29, 15, 30), 540) == [("week", 0, date(2026, 11, 23))]


def test_a_month_comes_first_and_crosses_a_year():
    # Monday 1 February 2027: the month and the week are both open.
    assert recap.offer_candidates(_utc(2027, 2, 1), 0) == [("month", 1, date(2027, 1, 1)), ("week", 1, date(2027, 1, 25))]
    assert recap.offer_candidates(_utc(2027, 1, 2), 0)[0] == ("month", 1, date(2026, 12, 1))


def _profile(uid, **cols):
    from routes.profile import ensure_profile_row
    ensure_profile_row(uid)
    if cols:
        conn = db_conn()
        try:
            with conn.cursor() as cur:
                sets = ", ".join(f"{k} = %s" for k in cols)
                cur.execute(f"UPDATE user_profiles SET {sets} WHERE user_id = %s", (*cols.values(), uid))
            conn.commit()
        finally:
            conn.close()


def test_the_offer_needs_new_cards_and_ends_once_seen(client, uid):
    from routes.recap import offer_open
    now = datetime.now(timezone.utc)
    this_monday = now.date() - timedelta(days=now.date().weekday())
    sunday_evening = datetime.combine(this_monday + timedelta(days=6), datetime.min.time(), timezone.utc).replace(hour=19)
    _profile(uid, tz_offset_min=0)
    assert offer_open(uid, sunday_evening) is None  # nothing met that week
    _seed(uid, [("vocab_N5_火_ひ", VOCAB, _at(this_monday), 4, False)])
    offer = offer_open(uid, sunday_evening)
    assert offer == {"period": "week", "back": 0, "start": this_monday.isoformat()}
    with acting_as(uid):
        assert client.post("/api/recap/seen", json={"period": "week", "start": offer["start"]}).status_code == 200
        # An older period never moves the mark back.
        client.post("/api/recap/seen", json={"period": "week", "start": "2020-01-06"})
    assert offer_open(uid, sunday_evening) is None


def test_the_profile_says_whether_there_is_an_offer(client, uid):
    _profile(uid)
    with acting_as(uid):
        body = client.get("/api/profile").json()
    assert "recapOffer" in body


def test_seen_is_bounded(client):
    assert client.post("/api/recap/seen", json={"period": "year", "start": "2026-11-23"}).status_code == 422
    assert client.post("/api/recap/seen", json={"period": "week", "start": "not a day"}).status_code == 422
