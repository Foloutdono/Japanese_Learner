"""The register a card names where its face is shared (plan 376)."""
import re
from collections import Counter
from pathlib import Path

import pytest

from content.vocab_data import VOCAB_BY_LEVEL
from content.word_register import REGISTERS, WORD_REGISTER, register_of, registers_of
from routes.vocab import _build_vocab_card
from study.modes import MODES

DECK = {f"{e['kanji']}::{e['kana']}": e for level in VOCAB_BY_LEVEL.values() for e in level}
LOCALES = Path(__file__).resolve().parents[2] / "frontend" / "src" / "locales"


def test_every_marked_word_is_a_card():
    assert [k for k in WORD_REGISTER if k not in DECK] == []


def test_the_register_tells_the_cards_of_a_face_apart():
    marks = Counter((k.split("::")[0], r) for k, r in WORD_REGISTER.items())
    assert [m for m, n in marks.items() if n > 1] == []
    faces = Counter(k.split("::")[0] for k in WORD_REGISTER)
    assert [f for f, n in faces.items() if n < 2] == []
    for entry in (DECK[k] for k in WORD_REGISTER):
        assert registers_of(entry)[0] == "neutral"


@pytest.mark.parametrize("mode", [
    "vocab.flashcard.f2b", "vocab.flashcard.b2f", "vocab.word_reading"])
def test_the_card_carries_it(mode):
    def card(key):
        return _build_vocab_card("id", DECK[key], list(DECK.values())[:50], MODES[mode], "fr", None)
    assert card("明日::あす")["register"] == "formal"
    assert card("明日::あした")["register"] == "neutral"
    assert card("明日::あす")["registers"] == ["neutral", "formal"]
    # Told apart by their meaning, not by their register.
    assert card("辛い::からい")["registers"] is None


def test_a_third_card_of_the_face_stays_unmarked():
    assert register_of(DECK["一日::ついたち"]) is None


@pytest.mark.parametrize("lang", ["en", "fr", "es", "id"])
def test_every_language_names_every_register(lang):
    source = (LOCALES / lang / "index.js").read_text(encoding="utf-8")
    table = re.search(r"cardRegister:\s*\{(.*?)\}", source, re.S).group(1)
    assert tuple(re.findall(r"(\w+):", table)) == REGISTERS
