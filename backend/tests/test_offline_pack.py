"""離線 — the days a device studies with no connection (plan 371).

GET /api/offline/pack is what the coming days hold and POST
/api/offline/cards the cards themselves; frontend domain/pack.js deals a
day from them. What comes back from such a day is late: answers dated
when they were given (core/answers.py), then the day's end, dated too.

Each test runs as a learner of its own, erased after it.
"""
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

import core.user_level as user_level
from core import answers, once
from core.auth import get_user_id
from core.db import db_conn
from core.srs_instance import srs
from main import app
from routes import offline
from routes.account import delete_user_rows
from srs import ladder
from srs import xp as xp_math
from study import games, offline_pack

F2B = "vocab.flashcard.f2b"
WATER, TUESDAY = "vocab_N5_水_みず", "vocab_N5_火曜日_かようび"
DAY_S = 86_400


@pytest.fixture
def learner():
    uid = f"offline-test-{uuid.uuid4()}"
    once.forget_all()
    app.dependency_overrides[get_user_id] = lambda: uid
    yield uid
    app.dependency_overrides.pop(get_user_id, None)
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            delete_user_rows(cur, uid)
            cur.execute("DELETE FROM event_log WHERE user_id = %s", (uid,))
        conn.commit()
    finally:
        conn.close()
    user_level._cache.pop(uid, None)


@pytest.fixture
def http(learner):
    client = TestClient(app)
    assert client.patch("/api/profile/learning", json={"jlptLevel": "N5", "dailyNewTarget": 5}).status_code == 200
    return client


def _sql(sql, *params):
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute(sql, params)
            rows = cur.fetchall() if cur.description else None
        conn.commit()
        return rows
    finally:
        conn.close()


def _answer(http, card, *, quality=4, mode=F2B, late_s=None):
    r = http.post("/api/today/review", json={
        "card_id": card, "mode": mode, "quality": quality, **({"late_s": late_s} if late_s else {}),
    }, headers={"Idempotency-Key": str(uuid.uuid4())})
    assert r.status_code == 200, r.text
    return r.json()


def _today():
    return datetime.now(timezone.utc).date()


def _pack(http):
    r = http.get("/api/offline/pack")
    assert r.status_code == 200, r.text
    return r.json()


# ── The pack ──────────────────────────────────────────────────

def test_the_pack_says_what_the_gate_says_of_today(http, learner):
    _answer(http, WATER, late_s=3 * DAY_S)
    gate, pack = http.get("/api/today").json(), _pack(http)
    now = pack["issued_at"]
    owed = [r for r in pack["rows"] if r["due"] <= now]
    lanes = {}
    for r in owed:
        lanes.setdefault(r["lane"], [0, 0])[1] += 1
    for f in pack["days"][0]["fresh"]:
        lanes.setdefault(f["lane"], [0, 0])[0] += 1
    assert lanes == {lane["id"]: [lane["new"], lane["due"]] for lane in gate["lanes"]}
    assert {i for i, label in pack["lanes"].items() if label["main"]} >= {
        lane["id"] for lane in gate["lanes"] if lane["main"]}
    assert (WATER, F2B) in {(r["id"], r["mode"]) for r in owed}
    assert pack["rev"] == offline_pack.REV and pack["cleared"] is False


def test_a_week_of_new_cards_is_dealt_ahead_and_none_twice(http, learner):
    pack = _pack(http)
    assert [d["day"] for d in pack["days"]] == [(_today() + timedelta(days=n)).isoformat() for n in range(offline_pack.DAYS)]
    fresh = [(f["id"], f["mode"]) for d in pack["days"] for f in d["fresh"]]
    assert [len(d["fresh"]) for d in pack["days"]] == [5] * offline_pack.DAYS
    assert len(set(fresh)) == len(fresh)


def test_the_streaks_payments_are_the_servers(http, learner):
    _answer(http, WATER)
    clears = _pack(http)["streak"]["clears"]
    for streak in ("1", "2", "3", "7"):
        if streak not in clears:
            continue
        said, n = clears[streak], int(streak)
        assert said["bonus"] == xp_math.day_clear_bonus(n)
        assert said["jackpot"] == xp_math.jackpot_for(xp_math.milestone_at(n))
        assert said["earns_rest"] == (n >= xp_math.REST_FROM and xp_math.milestone_at(n) is not None)
    assert {"1", "2", "7"} <= set(clears)


def test_reading_the_pack_writes_nothing_of_the_learners(http, learner):
    before = _sql("SELECT COUNT(*) FROM card_modes WHERE card_id LIKE %s", f"{learner}:%")
    _pack(http)
    assert _sql("SELECT COUNT(*) FROM card_modes WHERE card_id LIKE %s", f"{learner}:%") == before


def test_the_cards_are_the_runs_own(http, learner):
    served = http.get("/api/today/cards?lang=fr&count=5").json()["cards"]
    kept = http.post("/api/offline/cards", json={
        "lang": "fr", "cards": [{"card_id": c["card_id"], "mode": c["mode"]} for c in served]}).json()
    by_id = {(c["card_id"], c["mode"]): c for c in kept["cards"]}
    for card in served:
        mine = {k: v for k, v in by_id[(card["card_id"], card["mode"])].items() if k != "steps"}
        assert set(mine) == set(card)
        for field in ("kanji", "kana", "grammar", "lane", "stage", "progress", "tutorial"):
            assert mine.get(field) == card.get(field), field


def test_a_word_comes_with_its_strip_and_the_page_after_a_miss(http, learner):
    http.patch("/api/profile/learning", json={"cardContents": {"vocab": ["example", "kanji"]}})
    cards = [{"card_id": card, "mode": F2B} for card in (WATER, TUESDAY)]
    kept = http.post("/api/offline/cards", json={"lang": "fr", "cards": cards}).json()
    ids = f"{WATER},{TUESDAY}"
    for field, asked in (("extras", ""), ("help", "&help=1")):
        said = http.get(f"/api/card-extras?ids={ids}&lang=fr{asked}").json()["extras"]
        assert said and kept[field] == said


def test_a_card_comes_with_its_entry_in_the_dictionary(http, learner):
    """What the page facing a run looks up, as the dictionary answers it."""
    asked = [
        (WATER, F2B, {"category": "vocab", "q": "水", "kana": "みず", "one": "true"}),
        ("kanji_N5_水", "kanji.flashcard.f2b", {"category": "kanji", "q": "水"}),
        ("grammar_N5_〜てください", ladder.LADDER_MODE, {"category": "grammar", "id": "grammar_N5_〜てください"}),
        ("kana_ア", "kana.flashcard.f2b", {"category": "katakana", "q": "ア"}),
    ]
    kept = http.post("/api/offline/cards", json={
        "lang": "es", "cards": [{"card_id": card, "mode": mode} for card, mode, _ in asked]}).json()["entries"]
    assert set(kept) == {card for card, _, _ in asked}
    for card, _, params in asked:
        said = http.get("/api/dictionary", params={**params, "lang": "es"}).json()["results"]
        assert kept[card] == next(e for e in said if e.get("raw_id", params.get("q")) in (card, e.get("kanji") or e.get("kana")))


def test_a_ladder_card_carries_its_week_and_its_answers(http, learner):
    kept = http.post("/api/offline/cards", json={
        "lang": "es", "cards": [{"card_id": "grammar_N5_〜てください", "mode": ladder.LADDER_MODE}]}).json()
    [card] = kept["cards"]
    assert set(card["steps"]) == {str(s) for s in offline._WEEK_OF_STEPS[0]}
    built = [s for s in card["steps"].values() if s["exercise"] == "grammar.build"]
    assert built
    for step in built:
        assert step["build"]["answers"]["gaps"][0][0]["r"].endswith("ください")
        assert step["build"]["answers"]["tr"] == step["build"]["tr"]


def test_what_is_asked_for_is_bounded(http, learner):
    one = {"card_id": WATER, "mode": F2B}
    assert http.post("/api/offline/cards", json={"cards": []}).status_code == 422
    assert http.post("/api/offline/cards", json={"cards": [one] * (offline.MAX_CARDS + 1)}).status_code == 422
    assert http.post("/api/offline/cards", json={"cards": [{**one, "card_id": "x" * 5000}]}).status_code == 422
    # A mode the app has not, and a card that is gone, are left out.
    r = http.post("/api/offline/cards", json={"cards": [{**one, "mode": "no.such"}, {"card_id": "vocab_N5_無_む", "mode": F2B}]})
    assert r.status_code == 200 and r.json()["cards"] == []


# ── The day that comes back ───────────────────────────────────

def _clear(http, late_s=None):
    r = http.post("/api/today/clear", json={"late_s": late_s} if late_s else {})
    assert r.status_code == 200, r.text
    return r.json()


def test_a_day_finished_offline_is_paid_on_its_own_streak(http, learner):
    for back in (3, 2):
        _answer(http, WATER if back == 3 else TUESDAY, late_s=back * DAY_S)
    said = _clear(http, late_s=2 * DAY_S)
    day = _today() - timedelta(days=2)
    assert said == {"cleared": True, "already": False, "day": day.isoformat(), "streak": 2,
                    "bonus": xp_math.day_clear_bonus(2), "jackpot": 0, "milestone": None, "late": True}
    assert _clear(http, late_s=2 * DAY_S)["already"] is True
    assert _sql("SELECT day, streak FROM day_clears WHERE user_id = %s", learner) == [(day, 2)]
    # Today is its own day still.
    assert http.get("/api/today").json()["day_clear"]["done"] is False


def test_a_day_nobody_studied_is_not_cleared(http, learner):
    _answer(http, WATER, late_s=DAY_S)
    assert _clear(http, late_s=3 * DAY_S)["cleared"] is False
    assert _sql("SELECT COUNT(*) FROM day_clears WHERE user_id = %s", learner) == [(0,)]


def test_todays_own_day_finished_an_hour_ago_is_not_refused_over_a_card_due_again(http, learner):
    if datetime.now(timezone.utc).hour < 1:
        pytest.skip("an hour ago was yesterday")
    _answer(http, WATER, quality=1, late_s=3600)   # missed: due again in minutes, so due now
    said = _clear(http, late_s=3590)
    assert said["cleared"] is True and said["day"] == _today().isoformat()


def test_a_rest_ticket_spent_on_a_day_studied_offline_comes_back(http, learner):
    _sql("INSERT INTO rest_tickets (user_id, earned_on, milestone) VALUES (%s, %s, 7)", learner, _today() - timedelta(days=9))
    _answer(http, WATER, late_s=2 * DAY_S)
    # The return's first request finds yesterday missed, and bridges it.
    http.get("/api/today")
    assert srs.rest_held(learner) == 0
    _answer(http, TUESDAY, late_s=DAY_S)
    assert srs.rest_held(learner) == 1
    assert srs.streak_on(learner, _today() - timedelta(days=1)) == 2


def test_a_late_answer_is_paid_as_it_was_given(http, learner):
    """The day's bonus falls card by card: a day brought back counts from
    its own cards, not from today's nor from none."""
    base = [_answer(http, card, quality=5, late_s=2 * DAY_S - n)["xp_earned"]
            for n, card in enumerate((WATER, TUESDAY, "vocab_N5_木_き", "vocab_N5_金曜日_きんようび", "vocab_N5_土曜日_どようび"))]
    assert base == [xp_math.compute_review_xp(5, n) for n in range(5)]


def test_a_day_past_the_window_is_the_windows_edge(http, learner):
    _answer(http, WATER, late_s=answers.LATE_MAX_S)
    assert _clear(http, late_s=answers.LATE_BOUND_S)["day"] == (
        _today() - timedelta(seconds=answers.LATE_MAX_S)).isoformat()


def test_the_health_check_asks_nobody_who_they_are(monkeypatch):
    app.dependency_overrides.pop(get_user_id, None)
    assert TestClient(app).get("/api/health").json() == {"status": "ok"}


@pytest.mark.parametrize("path", [
    "/api/tts?text=みず&made=1", "/api/tts/word?text=みず&written=水&made=1",
    "/api/grammar/audio?text=水を飲む。&who=reader&made=1",
])
def test_a_clip_nobody_made_is_not_made_for_a_pack(http, monkeypatch, path):
    from study import voice_engine
    monkeypatch.setattr(voice_engine, "synthesize", lambda *a, **k: pytest.fail("a pack asked for a voice"), raising=False)
    assert http.get(path).status_code in (400, 404)


# ── The games ─────────────────────────────────────────────────

@pytest.mark.parametrize("level", ["N5", "N3"])
def test_the_games_a_device_plays_are_dealt_ahead(http, learner, level):
    got = http.get(f"/api/offline/games?level={level}&lang=fr")
    assert got.status_code == 200, got.text
    dealt = got.json()["games"]
    assert set(dealt) == {g for g in games.OFFLINE if level in games.OFFERED[g]}
    for game, deals in dealt.items():
        assert len(deals) == offline_pack.DEALS
        assert set(deals[0]) == set(http.get(f"/api/games/{game}/{level}?lang=fr").json())
        assert len({str(d) for d in deals}) == len(deals), f"{game}: the same deal twice"


def test_dealing_ahead_starts_no_game(http, learner):
    http.get("/api/offline/games?level=N5&lang=fr")
    assert _sql("SELECT COUNT(*) FROM event_log WHERE user_id = %s AND name = 'game_start'", learner) == [(0,)]


def test_a_level_the_course_has_not_is_refused(http, learner):
    assert http.get("/api/offline/games?level=N6").status_code == 422
