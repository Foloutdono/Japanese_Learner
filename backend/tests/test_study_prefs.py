"""好み — the learner's switches of how a run behaves (plan 348).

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

def test_never_chosen_is_every_switch_on():
    assert study_prefs.resolve(None) == {k: True for k in study_prefs.KEYS}
    assert all(study_prefs.DEFAULTS.values())


def test_a_choice_is_read_over_the_defaults_and_a_stale_key_dropped():
    got = study_prefs.resolve({"kanji_tour": False, "gone": False, "kana_tour": "no"})
    assert got == {"stage_before_reveal": True, "kanji_tour": False, "kana_tour": True}


def test_clean_refuses_what_is_not_on_offer():
    assert study_prefs.clean(None) is None
    assert study_prefs.clean({"kana_tour": False}) == {"kana_tour": False}
    with pytest.raises(ValueError):
        study_prefs.clean({"nope": True})
    with pytest.raises(ValueError):
        study_prefs.clean({"kana_tour": "false"})
    with pytest.raises(ValueError):
        study_prefs.clean({"kana_tour": 0})
    with pytest.raises(ValueError):
        study_prefs.clean(["kana_tour"])


def test_the_client_offers_the_same_switches():
    text = FRONT.read_text(encoding="utf-8")
    keys = re.search(r"PREF_KEYS\s*=\s*\[([^\]]*)\]", text).group(1)
    assert re.findall(r"'([a-z_]+)'", keys) == list(study_prefs.KEYS)


# ── the account ──

def _reset(client):
    client.patch("/api/profile/learning", json={"studyPrefs": dict(study_prefs.DEFAULTS)})


def test_a_switch_is_kept_and_served(client):
    try:
        r = client.patch("/api/profile/learning", json={"studyPrefs": {"stage_before_reveal": False}})
        assert r.status_code == 200
        assert r.json()["studyPrefs"] == {"stage_before_reveal": False, "kanji_tour": True, "kana_tour": True}
        # A switch sent changes that switch alone.
        client.patch("/api/profile/learning", json={"studyPrefs": {"kanji_tour": False}})
        got = client.get("/api/profile").json()["studyPrefs"]
        assert got == {"stage_before_reveal": False, "kanji_tour": False, "kana_tour": True}
        assert client.patch("/api/profile/learning", json={"studyPrefs": {"nope": True}}).status_code == 422
        assert client.patch("/api/profile/learning", json={"studyPrefs": {"kana_tour": "off"}}).status_code == 422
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
