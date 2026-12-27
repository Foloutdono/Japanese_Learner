"""発話, the Speaking platform's quick answer (plan 366): which sentences
a set asks, what a set said keeps and pays, and that no route of the
platform takes a sound. Shadowing is tests/test_shadowing.py's."""
import random
import uuid

import pytest

from core.db import db_conn
from routes import speaking as routes_speaking
from routes.account import delete_user_rows
from study import grammar_audio, speaking
from tests.conftest import acting_as
from translations import SPOKEN


@pytest.fixture
def uid():
    u = f"speaking-test-{uuid.uuid4()}"
    yield u
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            delete_user_rows(cur, u)
        conn.commit()
    finally:
        conn.close()


def _rows(uid):
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT sentence_id, phrase, first_ms, last_ms, correct FROM speaking_log WHERE user_id = %s ORDER BY id",
                (uid,),
            )
            return cur.fetchall()
    finally:
        conn.close()


def _finish(client, ids, level="N5", first=3200, last=900, heard=True):
    return client.post("/api/speaking/finish", json={
        "level": level,
        "sentences": [{"id": i, "first_ms": first, "last_ms": last, "heard": heard} for i in ids],
    })


# ── The sentences ──

def test_every_level_has_sentences_to_last(client):
    for level in speaking.LEVELS:
        assert len(speaking.bank()[level]) >= 100, level


def test_a_sentence_is_one_thing_to_say_and_the_reader_says_it():
    for level, rows in speaking.bank().items():
        for sid, row in rows.items():
            jp = row["jp"]
            assert len(speaking._MARKS.sub("", jp)) <= speaking.MAX_CHARS, jp
            assert sid == speaking.sentence_id(jp)
            assert grammar_audio.voice_of(jp, "reader") == "reader", (level, jp)
            for lang in SPOKEN:
                asked = speaking.payload(level, sid, lang)
                assert asked["translation"].strip() and asked["translation_lang"] == lang, (level, jp, lang)
                assert "".join(p["text"] for p in asked["parts"]) == jp


@pytest.mark.parametrize("jp, register", [
    ("雨ですね。でも、出かけましょう。", "polite"),      # two answers
    ("母は「行きます」と言いました。", "polite"),        # a quotation
    ("許可なく立ち入るを禁ず。", "written"),              # read, never said
    ("きのう友だちと新しい映画を見に行きました。", "polite"),  # too long for three seconds
])
def test_what_is_never_asked(jp, register):
    assert not speaking.sayable({"jp": jp, "en": "x", "register": register})


def test_a_short_sentence_is_asked():
    assert speaking.sayable({"jp": "この水を飲んでもいいですか。", "en": "May I drink this water?", "register": "polite"})


# ── The deal ──

def test_a_batch_is_five_with_the_rounds_and_both_sides(client, uid):
    with acting_as(uid):
        body = client.get("/api/speaking/batch", params={"level": "N5", "lang": "fr"}).json()
    assert body["rounds"] == [8, 5, 3]
    assert len(body["sentences"]) == 5
    assert len({s["id"] for s in body["sentences"]}) == 5
    for s in body["sentences"]:
        assert s["translation_lang"] == "fr" and s["translation"]
        assert "".join(p["text"] for p in s["parts"]) == s["jp"]


def test_a_level_there_is_none_of_is_refused(client, uid):
    with acting_as(uid):
        assert client.get("/api/speaking/batch", params={"level": "N6"}).status_code == 422


def test_the_deal_brings_two_missed_back_then_new_ones():
    ids = list(speaking.bank()["N5"])
    said = [(ids[0], False), (ids[1], False), (ids[2], False), (ids[3], True), (ids[4], None)]
    got = speaking.pick("N5", 5, said, set(), random.Random(1))
    assert {ids[0], ids[1]} < set(got)
    assert not set(got) & set(ids[2:5])
    assert len(set(got)) == 5


def test_a_sentence_said_this_sitting_waits_until_nothing_else_is_left():
    ids = list(speaking.bank()["N5"])
    said = [(i, None) for i in ids]
    # Everything met: the ones said longest ago, never this sitting's.
    assert set(speaking.pick("N5", 5, said, set(ids[:3]), random.Random(1))) == set(ids[3:8])
    # All of it said this sitting: asked again rather than nothing.
    assert len(speaking.pick("N5", 5, said, set(ids), random.Random(1))) == 5


# ── A set said ──

def test_a_set_said_keeps_its_figures_and_pays_once(client, uid):
    ids = list(speaking.bank()["N5"])[:5]
    with acting_as(uid):
        body = _finish(client, ids).json()
    # Five correct answers at the practice rate, and no fare of credits.
    assert body["xp_earned"] == 35
    assert "credits" not in body
    assert len(body["rows"]) == 5
    rows = _rows(uid)
    assert [r[0] for r in rows] == ids
    assert all(r[1] == speaking.bank()["N5"][r[0]]["jp"] for r in rows)
    assert all(r[2:] == (3200, 900, None) for r in rows)


def test_a_sentence_met_with_silence_pays_a_wrong_answers_rate(client, uid):
    ids = list(speaking.bank()["N5"])[:5]
    with acting_as(uid):
        body = _finish(client, ids, first=None, last=None, heard=False).json()
    assert body["xp_earned"] == 5


def test_a_set_of_another_level_or_twice_the_same_is_refused(client, uid):
    n5, n4 = list(speaking.bank()["N5"]), list(speaking.bank()["N4"])
    with acting_as(uid):
        assert _finish(client, [n5[0], n4[0]]).status_code == 422
        assert _finish(client, [n5[0], n5[0]]).status_code == 422
        assert _finish(client, n5[:6]).status_code == 422
        assert _finish(client, n5[:1], last=60_000).status_code == 422
    assert _rows(uid) == []


def test_a_mark_is_given_and_taken_back_and_only_on_ones_own(client, uid):
    ids = list(speaking.bank()["N5"])[:2]
    with acting_as(uid):
        row = _finish(client, ids).json()["rows"][0]
        assert client.post("/api/speaking/mark", json={"row": row, "correct": False}).status_code == 200
        assert _rows(uid)[0][4] is False
        # Marked missed, it comes back in the next five.
        batch = client.get("/api/speaking/batch", params={"level": "N5"}).json()
        assert ids[0] in {s["id"] for s in batch["sentences"]}
        assert client.post("/api/speaking/mark", json={"row": row, "correct": None}).status_code == 200
        assert _rows(uid)[0][4] is None
    with acting_as(f"{uid}-other"):
        assert client.post("/api/speaking/mark", json={"row": row, "correct": True}).status_code == 404
    assert _rows(uid)[0][4] is None


def test_the_record_counts_the_marked_ones_and_the_last_sets_wait(client, uid):
    ids = list(speaking.bank()["N5"])
    with acting_as(uid):
        _finish(client, ids[:5], last=2000)
        rows = _finish(client, ids[5:10], last=900).json()["rows"]
        record = client.get("/api/practice/record").json()["speaking"]["N5"]
        assert (record["done"], record["right"], record["of"]) == (10, 0, 0)
        assert record["wait"] == 900
        client.post("/api/speaking/mark", json={"row": rows[0], "correct": True})
        client.post("/api/speaking/mark", json={"row": rows[1], "correct": False})
        record = client.get("/api/practice/record").json()["speaking"]["N5"]
        assert (record["done"], record["right"], record["of"]) == (10, 1, 2)
        stop = client.get("/api/practice/stop/speaking", params={"stop": "N5"}).json()
        assert [m["jp"] for m in stop["misses"]] == [speaking.bank()["N5"][ids[6]]["jp"]]
        # The station's page says what the list beside it says.
        assert stop["record"]["wait"] == record["wait"] == 900
        # Said without the microphone: a record with no wait to print.
        _finish(client, list(speaking.bank()["N4"])[:5], level="N4", first=None, last=None)
        assert "wait" not in client.get("/api/practice/record").json()["speaking"]["N4"]
        assert "wait" not in client.get("/api/practice/stop/speaking", params={"stop": "N4"}).json()["record"]


# ── The voice stays on the device ──

def test_no_route_of_it_takes_a_sound(client):
    """Figures and ids as JSON, never a file and never a free text: a
    learner's voice is theirs (CLAUDE.md, the Speaking rule)."""
    paths = {p: ops for p, ops in client.app.openapi()["paths"].items() if p.startswith("/api/speaking/")}
    assert set(paths) == {
        "/api/speaking/batch", "/api/speaking/finish", "/api/speaking/mark",
        "/api/speaking/shadow/batch", "/api/speaking/shadow/finish",
    }
    for path, ops in paths.items():
        for op in ops.values():
            assert set(op.get("requestBody", {}).get("content", {})) <= {"application/json"}, path
    text = {
        name for model in (
            routes_speaking.Said, routes_speaking.FinishPayload, routes_speaking.MarkPayload,
            routes_speaking.Shadowed, routes_speaking.ShadowPayload,
        )
        for name, field in model.model_fields.items() if field.annotation is str
    }
    assert text == {"id"}
