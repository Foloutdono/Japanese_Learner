# ── A finished level never dries the day up (plan 357) ─────────────
# A learner riding to N3 had met every N5 word and kanji with their level
# still N5: Today dealt two rules a day and nothing else, their pace of
# 21 unspent, and the arrival slipped a day every day. And the second
# review of a kana the boarding marked known read as a card met for the
# first time, and took a new card's place.
from core.db import db_conn
from core.srs_instance import srs
from study import basics, card_index, level_rule

from tests.test_today_ration import RATION_USER, client  # noqa: F401  (fixture)

WORD = "vocab.flashcard.f2b"


def _sql(query, args):
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute(query, args)
        conn.commit()
    finally:
        conn.close()


def _board(client, goal, target=6, lines=("vocab", "kanji")):
    r = client.post("/api/onboarding/complete", json={
        "jlptLevel": "N5", "dailyNewTarget": target, "kanaKnown": "both", "lines": list(lines),
    })
    assert r.status_code == 200, r.text
    _sql("UPDATE user_profiles SET goal_level = %s, goal_start_level = 'N5', goal_set_at = NOW() - INTERVAL '30 days' "
         "WHERE user_id = %s", (goal, RATION_USER))


def _meet(source, level):
    mode = level_rule.primary_mode(source)
    ids = [f"{RATION_USER}:{raw}" for raw in card_index.raw_ids(source, level, mode)]
    srs.seed_known(ids, mode)


def _meet_the_course():
    """The basics come before the lines at N5 (plan 186e)."""
    for source in ("vocab", "kanji"):
        srs.seed_known([f"{RATION_USER}:{raw}" for raw in basics.course_ids(source)], level_rule.primary_mode(source))


def _new(client):
    return {(lane["source"], lane["deck"]): lane["new"] for lane in client.get("/api/today").json()["lanes"]}


def test_a_line_whose_level_is_met_goes_on_to_the_next_stop(client):  # noqa: F811
    _board(client, "N3")
    _meet_the_course()
    _meet("vocab", "N5")
    # Each line on its own: the words are at N4, the kanji still at N5.
    assert _new(client) == {("vocab", "N4"): 3, ("kanji", "N5"): 3}
    _meet("kanji", "N5")
    assert _new(client) == {("vocab", "N4"): 3, ("kanji", "N4"): 3}
    # The run serves what the gate counts.
    cards = client.get("/api/today/cards?count=10").json()["cards"]
    assert len(cards) == 6 and all("_N4_" in c["card_id"] for c in cards)


def test_the_ration_stops_at_the_goal(client):  # noqa: F811
    _board(client, "N5")
    _meet("vocab", "N5")
    _meet("kanji", "N5")
    assert _new(client) == {}


def _answer(card, quality, days_ago, assumed):
    _sql("INSERT INTO review_log (card_id, mode, quality, xp_earned, reviewed_at, assumed) "
         "VALUES (%s, %s, %s, 0, NOW() - make_interval(days => %s), %s)",
         (f"{RATION_USER}:{card}", WORD, quality, days_ago, assumed))


def test_a_known_card_reviewed_again_is_not_a_new_one(client):  # noqa: F811
    _board(client, "N3")
    kept, missed, met = card_index.raw_ids("vocab", "N5", WORD)[:3]
    _answer(kept, 4, 20, True)      # the check, passed
    _answer(kept, 4, 0, False)      # its second review, today
    _answer(missed, 1, 1, True)     # a check missed: met that day
    _answer(missed, 4, 0, False)
    _answer(met, 4, 0, False)       # met today
    assert srs.get_new_items_today(RATION_USER) == 1
    # A mode begun today on the known card is that mode's own first.
    assert srs.get_mode_firsts_today(RATION_USER, [WORD]) == set()
    _sql("INSERT INTO review_log (card_id, mode, quality, xp_earned) VALUES (%s, 'vocab.word_reading', 4, 0)",
         (f"{RATION_USER}:{kept}",))
    assert srs.get_new_items_today(RATION_USER) == 1
    assert srs.get_mode_firsts_today(RATION_USER, ["vocab.word_reading"]) == {
        (f"{RATION_USER}:{kept}", "vocab.word_reading")}
    # The journey: known and confirmed is done, and no part of the rate.
    status = client.get("/api/journey/status").json()
    assert (status["itemsDone"], status["actual14"]) == (3, 2)


# ── A day is its main cards ───────────────────────────────────────
def test_the_other_modes_never_hold_the_day_back(client):  # noqa: F811
    _board(client, "N3")
    _sql("UPDATE user_profiles SET daily_new_target = NULL WHERE user_id = %s", (RATION_USER,))
    a, b = card_index.raw_ids("vocab", "N5", "vocab.word_reading")[:2]
    _answer(a, 4, 0, False)

    def due(card, mode):
        _sql("INSERT INTO cards (id) VALUES (%s) ON CONFLICT DO NOTHING", (f"{RATION_USER}:{card}",))
        _sql("INSERT INTO card_modes (card_id, mode, interval_days, repetitions, is_learning, next_review, "
             "total_reviews, correct_reviews, last_quality) "
             "VALUES (%s, %s, 3, 2, FALSE, NOW() - INTERVAL '1 hour', 2, 2, 4)", (f"{RATION_USER}:{card}", mode))

    due(a, "vocab.word_reading")
    due(b, WORD)
    today = client.get("/api/today").json()
    assert (today["total"], today["main_total"]) == (2, 1)
    assert "reviewed" not in today
    left = client.post("/api/today/clear").json()
    assert (left["cleared"], left["remaining"]) == (False, 1)

    _sql("DELETE FROM card_modes WHERE card_id = %s", (f"{RATION_USER}:{b}",))
    today = client.get("/api/today").json()
    assert (today["total"], today["main_total"]) == (1, 0)
    assert today["reviewed"]["total"] == 1 and "tomorrow" in today
    assert client.post("/api/today/clear").json()["cleared"] is True
    _sql("DELETE FROM day_clears WHERE user_id = %s", (RATION_USER,))
    _sql("DELETE FROM xp_ledger WHERE user_id = %s", (RATION_USER,))
