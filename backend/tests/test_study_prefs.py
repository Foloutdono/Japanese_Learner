"""好み — the learner's switches of how a run behaves (plan 349).

A closed set of switches, each on until the learner turns it off, kept
on the account, served on /api/profile, and read by the server where it
acts on one (the discovery tours, study/glyph_tour.py).
"""
import re
from pathlib import Path

import pytest

from study import study_prefs
from study.glyph_tour import tour_payload
from tests.test_glyph_tour import _kana_card, _wipe

FRONT = Path(__file__).resolve().parents[2] / "frontend" / "src" / "domain" / "studyPrefs.js"


# ── the choice ──

def test_never_chosen_is_every_default():
    assert study_prefs.resolve(None) == study_prefs.DEFAULTS
    # Every default is the app as it was before the page.
    assert study_prefs.DEFAULTS["breakdown_romaji"] is False and study_prefs.DEFAULTS["auto_reveal"] == 0


def test_a_choice_is_read_over_the_defaults_and_a_stale_value_dropped():
    got = study_prefs.resolve({"kanji_tour": False, "gone": False, "kana_tour": "no", "auto_reveal": 7})
    assert got == {**study_prefs.DEFAULTS, "kanji_tour": False}
    assert study_prefs.resolve({"auto_reveal": 10})["auto_reveal"] == 10


def test_clean_refuses_what_is_not_on_offer():
    assert study_prefs.clean(None) is None
    assert study_prefs.clean({"kana_tour": False, "auto_reveal": 5}) == {"kana_tour": False, "auto_reveal": 5}
    for bad in ({"nope": True}, {"kana_tour": "false"}, {"kana_tour": 0},
                {"auto_reveal": True}, {"auto_reveal": 7}, {"auto_reveal": "5"}, ["kana_tour"]):
        with pytest.raises(ValueError):
            study_prefs.clean(bad)


def test_the_client_offers_the_same_choices():
    text = FRONT.read_text(encoding="utf-8")
    body = re.search(r"PREF_DEFAULTS = Object\.freeze\(\{([^}]*)\}\)", text).group(1)
    pairs = dict(re.findall(r"(\w+):\s*(true|false|\d+)", body))
    as_py = {k: (v == "true") if v in ("true", "false") else int(v) for k, v in pairs.items()}
    assert list(as_py) == list(study_prefs.KEYS)
    assert as_py == study_prefs.DEFAULTS
    seconds = re.search(r"AUTO_REVEAL_SECONDS = \[([^\]]*)\]", text).group(1)
    assert tuple(int(n) for n in re.findall(r"\d+", seconds)) == study_prefs.CHOICES["auto_reveal"]


# ── the account ──

def _reset(client):
    client.patch("/api/profile/learning", json={"studyPrefs": dict(study_prefs.DEFAULTS)})


def test_a_switch_is_kept_and_served(client):
    try:
        r = client.patch("/api/profile/learning", json={"studyPrefs": {"stage_before_reveal": False}})
        assert r.status_code == 200
        assert r.json()["studyPrefs"] == {**study_prefs.DEFAULTS, "stage_before_reveal": False}
        # A switch sent changes that switch alone.
        client.patch("/api/profile/learning", json={"studyPrefs": {"kanji_tour": False}})
        got = client.get("/api/profile").json()["studyPrefs"]
        assert got == {**study_prefs.DEFAULTS, "stage_before_reveal": False, "kanji_tour": False}
        client.patch("/api/profile/learning", json={"studyPrefs": {"auto_reveal": 10}})
        assert client.get("/api/profile").json()["studyPrefs"]["auto_reveal"] == 10
        assert client.patch("/api/profile/learning", json={"studyPrefs": {"nope": True}}).status_code == 422
        assert client.patch("/api/profile/learning", json={"studyPrefs": {"kana_tour": "off"}}).status_code == 422
        assert client.patch("/api/profile/learning", json={"studyPrefs": {"auto_reveal": 3}}).status_code == 422
    finally:
        _reset(client)


def test_a_line_whose_tour_is_off_tours_nothing(client):
    _wipe("kana_あ")
    try:
        client.patch("/api/profile/learning", json={"studyPrefs": {"kana_tour": False}})
        card = _kana_card(client, "kana.flashcard.f2b", "kana_あ")
        assert card is not None and card["stage"] == "new"
        assert card["tutorial"] is False and "glyph_tour" not in card
        # The other line's switch leaves this one alone.
        client.patch("/api/profile/learning", json={"studyPrefs": {"kana_tour": True, "kanji_tour": False}})
        card = _kana_card(client, "kana.flashcard.f2b", "kana_あ")
        assert card["tutorial"] is True and card["glyph_tour"] == tour_payload("kana_あ", "fr")
    finally:
        _reset(client)
        _wipe("kana_あ")


def test_a_kanji_whose_tour_is_off_goes_straight_to_its_card(client):
    url = "/api/kanji/cards?level=N5&mode=kanji.flashcard.f2b&lang=en&count=25&beyond_target=true"
    new = [c for c in client.get(url).json()["cards"] if c["stage"] == "new"]
    assert new
    raw_id = new[0]["card_id"]
    _wipe(raw_id)
    try:
        client.patch("/api/profile/learning", json={"studyPrefs": {"kanji_tour": False}})
        card = next(c for c in client.get(url).json()["cards"] if c["card_id"] == raw_id)
        assert card["tutorial"] is False and "glyph_tour" not in card
    finally:
        _reset(client)
        _wipe(raw_id)


def test_a_grammar_point_whose_tour_is_off_goes_straight_to_its_card(client):
    from core.auth import DEV_USER_ID
    from core.db import db_conn
    from routes.grammar import mark_tutorials

    raw_id = "grammar_N5_か"
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM grammar_tours WHERE user_id = %s AND card_id = %s", (DEV_USER_ID, raw_id))
            cur.execute("DELETE FROM card_modes WHERE card_id = %s", (f"{DEV_USER_ID}:{raw_id}",))
        conn.commit()
    finally:
        conn.close()
    card = lambda: [{"raw_id": raw_id, "lesson": {"steps": []}}]
    try:
        client.get("/api/profile")   # seeds the row
        assert mark_tutorials(card(), DEV_USER_ID)[0]["tutorial"] is True
        client.patch("/api/profile/learning", json={"studyPrefs": {"grammar_tour": False}})
        assert mark_tutorials(card(), DEV_USER_ID)[0]["tutorial"] is False
    finally:
        _reset(client)
