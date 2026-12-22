"""練習帳, the kanji drill sheet (plan 353): which kanji a sheet is
dealt, and what a sheet written pays and keeps."""
import uuid

import pytest

from core.db import db_conn
from routes import drill
from routes.account import delete_user_rows
from tests.conftest import acting_as


@pytest.fixture
def uid():
    u = f"drill-test-{uuid.uuid4()}"
    yield u
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            delete_user_rows(cur, u)
        conn.commit()
    finally:
        conn.close()


def _met(uid, chars, level="N5"):
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            for i, c in enumerate(chars):
                card = f"{uid}:kanji_{level}_{c}"
                cur.execute("INSERT INTO cards(id) VALUES (%s) ON CONFLICT DO NOTHING", (card,))
                cur.execute(
                    "INSERT INTO review_log(card_id, mode, quality, xp_earned, reviewed_at) "
                    "VALUES (%s, 'kanji.flashcard.f2b', 4, 1, NOW() - make_interval(mins => %s))",
                    (card, len(chars) - i),
                )
        conn.commit()
    finally:
        conn.close()


def test_a_list_keeps_the_decks_kanji_in_their_order(client, uid):
    with acting_as(uid):
        body = client.get("/api/drill/kanji", params={"source": "list", "chars": "耳xA人人口"}).json()
    assert [k["char"] for k in body["kanji"]] == ["耳", "人", "口"]
    first = body["kanji"][0]
    assert first["meaning"] and first["readings"]
    assert len(first["strokes"]) == 6
    # The words the sheet prints under the readings (plan 353c).
    assert first["words"] and all(w["kanji"] and w["kana"] for w in first["words"])
    assert len(first["words"]) <= 3
    assert body["cells"] == 16 and body["traced"] == 2


def test_a_list_holds_five_at_most(client, uid):
    with acting_as(uid):
        body = client.get("/api/drill/kanji", params={"source": "list", "chars": "一二三四五六七"}).json()
    assert [k["char"] for k in body["kanji"]] == list("一二三四五")


def test_recent_is_the_kanji_answered_last(client, uid):
    _met(uid, ["日", "月", "火"])
    with acting_as(uid):
        body = client.get("/api/drill/kanji", params={"source": "recent"}).json()
    assert [k["char"] for k in body["kanji"]] == ["火", "月", "日"]


def test_a_level_deals_the_met_first_then_the_deck(client, uid):
    _met(uid, ["木"])
    with acting_as(uid):
        body = client.get("/api/drill/kanji", params={"source": "level", "level": "N5"}).json()
    chars = [k["char"] for k in body["kanji"]]
    assert chars[0] == "木" and len(chars) == 5
    assert all(k["level"] == "N5" for k in body["kanji"])


def test_a_sheet_holds_as_many_kanji_as_asked(client, uid):
    """One to five (plan 353b): the deal stops at the count asked."""
    _met(uid, ["木", "水"])
    with acting_as(uid):
        one = client.get("/api/drill/kanji", params={"source": "level", "level": "N5", "count": 1}).json()
        three = client.get("/api/drill/kanji", params={"source": "level", "level": "N5", "count": 3}).json()
    # The met, the latest answered first, both never on a sheet.
    assert [k["char"] for k in one["kanji"]] == ["水"]
    assert len(three["kanji"]) == 3


def test_the_picker_lists_the_met_first_and_says_so(client, uid):
    _met(uid, ["木"])
    with acting_as(uid):
        body = client.get("/api/drill/candidates", params={"source": "level", "level": "N5"}).json()
    tiles = body["kanji"]
    assert body["most"] == 5
    assert tiles[0] == {**tiles[0], "char": "木", "met": True}
    assert tiles[0]["meaning"] and "strokes" not in tiles[0]
    assert not any(t["met"] for t in tiles[1:])
    assert len({t["char"] for t in tiles}) == len(tiles) > 20
    assert len(tiles) <= drill.CANDIDATES


def test_the_picker_of_a_learner_with_nothing_met_recently_is_empty(client, uid):
    with acting_as(uid):
        assert client.get("/api/drill/candidates", params={"source": "recent"}).json()["kanji"] == []


def test_a_sheet_pays_xp_and_keeps_its_figures(client, uid):
    with acting_as(uid):
        r = client.post("/api/drill/finish", json={
            "kanji": "人口", "redone": [0, 2], "cells": 32, "seconds": 400, "strokes": 80,
        })
    assert r.status_code == 200
    body = r.json()
    assert body["xp_earned"] > 0
    assert body["sheet"] == 1
    assert "week" not in body
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT kanji, cells, redone FROM drill_log WHERE user_id = %s", (uid,))
            assert cur.fetchall() == [("人口", 32, 2)]
            cur.execute("SELECT source FROM xp_ledger WHERE user_id = %s", (uid,))
            assert [r[0] for r in cur.fetchall()] == ["drill"]
            # Free on every plan: no fare is written.
            cur.execute("SELECT COUNT(*) FROM credit_ledger WHERE user_id = %s AND reason = 'practice'", (uid,))
            assert cur.fetchone()[0] == 0
    finally:
        conn.close()


def test_a_clean_kanji_is_worth_more_than_a_hesitant_one():
    assert drill.quality(0) > drill.quality(3)


@pytest.mark.parametrize("payload", [
    {"kanji": "人口", "redone": [0], "cells": 32, "seconds": 400, "strokes": 80},          # a figure short
    {"kanji": "xy", "redone": [0, 0], "cells": 32, "seconds": 400, "strokes": 80},          # not the deck's
    {"kanji": "人", "redone": [0], "cells": 81, "seconds": 400, "strokes": 80},             # past a sheet
    {"kanji": "人", "redone": [0], "cells": 16, "seconds": 999999, "strokes": 80},          # past any sheet
])
def test_a_sheet_is_bounded(client, uid, payload):
    with acting_as(uid):
        assert client.post("/api/drill/finish", json=payload).status_code == 422


def test_the_kanji_route_is_bounded(client, uid):
    with acting_as(uid):
        assert client.get("/api/drill/kanji", params={"source": "list", "chars": "人" * 40}).status_code == 422
        assert client.get("/api/drill/kanji", params={"source": "nope"}).status_code == 422
        assert client.get("/api/drill/kanji", params={"source": "level", "count": 0}).status_code == 422
        assert client.get("/api/drill/kanji", params={"source": "level", "count": 6}).status_code == 422
        assert client.get("/api/drill/candidates", params={"source": "list"}).status_code == 422
