"""復唱, shadowing (plan 372): which five lines a set asks, and what a set said
keeps and pays."""
import random
import uuid

import pytest

from core.db import db_conn
from routes.account import delete_user_rows
from study import shadowing, speaking
from tests.conftest import acting_as
from translations import SPOKEN


@pytest.fixture
def uid():
    u = f"shadow-test-{uuid.uuid4()}"
    yield u
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            delete_user_rows(cur, u)
        conn.commit()
    finally:
        conn.close()


def _set(level="N5", at=0):
    return shadowing.bank()[level]["sets"][at]["lines"]


def _finish(client, ids, level="N5", first=40, best=82, heard=True):
    return client.post("/api/speaking/shadow/finish", json={
        "level": level,
        "lines": [{"id": i, "first_match": first, "best_match": best, "heard": heard} for i in ids],
    })


# ── The lines ──

def test_a_line_is_written_in_every_language_and_its_kana_are_its_melodys():
    for level, own in shadowing.bank().items():
        for sid in own["lines"]:
            for lang in SPOKEN:
                line = shadowing.payload(level, sid, lang)
                assert line["translation"].strip() and line["translation_lang"] == lang, (line["jp"], lang)
            assert "".join(p["text"] for p in line["parts"]) == line["jp"]
            assert len(line["melody"]["sounds"]) == len(line["melody"]["pitch"])


def test_a_scenes_set_has_its_title_and_an_examples_none():
    for level, own in shadowing.bank().items():
        for chosen in own["sets"]:
            whos = {own["lines"][sid]["who"] for sid in chosen["lines"]}
            assert whos == {"reader"} if chosen["title"] is None else whos <= {"them", "me"}
            for lang in SPOKEN:
                assert bool(shadowing.title(chosen, lang)) == bool(chosen["title"])


# ── The deal ──

def test_a_scene_first_then_examples_then_the_longest_ago():
    sets = shadowing.bank()["N5"]["sets"]
    scenes = [s for s in sets if s["title"]]
    rest = [s for s in sets if not s["title"]]
    rng = random.Random(1)
    assert shadowing.pick("N5", [], set(), rng) in scenes
    # Every scene said: an example.
    said = [sid for s in scenes for sid in s["lines"]]
    assert shadowing.pick("N5", said, set(), rng) in rest
    # Everything said: the set whose lines were said longest ago.
    said += [sid for s in rest for sid in s["lines"]]
    assert shadowing.pick("N5", said, set(), rng) == scenes[0]
    # Never one this sitting has said, until nothing else is left.
    assert shadowing.pick("N5", said, set(scenes[0]["lines"]), rng) == scenes[1]
    assert shadowing.pick("N5", said, set(said), rng) in sets


def test_a_batch_is_five_lines_with_their_melody(client, uid):
    with acting_as(uid):
        body = client.get("/api/speaking/shadow/batch", params={"level": "N4", "lang": "fr"}).json()
        assert client.get("/api/speaking/shadow/batch", params={"level": "N6"}).status_code == 422
    assert body["title"]
    assert len({line["id"] for line in body["lines"]}) == 5
    for line in body["lines"]:
        assert set(line) == {"id", "jp", "who", "parts", "translation", "translation_lang", "melody"}
        assert set(line["melody"]) == {"sounds", "cut", "seconds", "vowel", "end", "pitch"}


# ── A set said ──

def test_a_set_said_keeps_both_figures_and_pays_as_quick_answer_does(client, uid):
    with acting_as(uid):
        body = _finish(client, _set()).json()
        silent = _finish(client, _set(at=1), first=None, best=None, heard=False).json()
    assert (body["xp_earned"], silent["xp_earned"]) == (35, 5)
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT exercise, first_match, best_match, first_ms, correct FROM speaking_log WHERE user_id = %s ORDER BY id",
                (uid,),
            )
            rows = cur.fetchall()
    finally:
        conn.close()
    assert rows == [("shadow", 40, 82, None, None)] * 5 + [("shadow", None, None, None, None)] * 5


def test_what_is_no_set_is_refused(client, uid):
    ids = _set()
    with acting_as(uid):
        assert _finish(client, [ids[0], ids[0]]).status_code == 422
        assert _finish(client, [ids[0], _set("N4")[0]]).status_code == 422
        assert _finish(client, ids, best=101).status_code == 422
        assert _finish(client, [*ids, _set(at=1)[0]]).status_code == 422


def test_the_two_exercises_keep_records_of_their_own(client, uid):
    with acting_as(uid):
        _finish(client, _set(), best=52)
        _finish(client, _set(at=1), best=91)
        quick = list(speaking.bank()["N5"])[:5]
        client.post("/api/speaking/finish", json={
            "level": "N5", "sentences": [{"id": i, "first_ms": 3000, "last_ms": 900} for i in quick],
        })
        record = client.get("/api/practice/record").json()
        assert (record["speaking"]["N5"]["done"], record["speaking"]["N5"]["wait"]) == (5, 900)
        assert (record["shadowing"]["N5"]["done"], record["shadowing"]["N5"]["match"]) == (10, 91)
        assert "match" not in record["speaking"]["N5"] and "wait" not in record["shadowing"]["N5"]
        stop = client.get("/api/practice/stop/shadowing", params={"stop": "N5"}).json()
        assert stop["record"] == record["shadowing"]["N5"]
        # The lines still far from Tsuji's, and not the ones that met it.
        lines = shadowing.bank()["N5"]["lines"]
        assert {m["jp"] for m in stop["misses"]} == {lines[sid]["jp"] for sid in _set()}
        assert {tuple(m["score"]) for m in stop["misses"]} == {(52, 100)}
        # Said again and closer, a line leaves the list.
        _finish(client, _set(), best=88)
        assert client.get("/api/practice/stop/shadowing", params={"stop": "N5"}).json()["misses"] == []
        # Quick answer's deal does not take a line shadowed for one it asked.
        batch = client.get("/api/speaking/batch", params={"level": "N5"}).json()
        assert not {s["id"] for s in batch["sentences"]} & set(quick)
        # Without the microphone: a record with no figure to print.
        _finish(client, _set("N3"), level="N3", first=None, best=None)
        assert "match" not in client.get("/api/practice/record").json()["shadowing"]["N3"]
