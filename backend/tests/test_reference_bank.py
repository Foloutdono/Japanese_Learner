"""The reference pages' bank (plan 365, scripts/reference_bank.py): the
committed file is what the content says today, and every point has the
name and the address its pages are served at."""
import json
import re

from content.grammar_points_data import GRAMMAR_POINTS_BY_LEVEL
from scripts import reference_bank as rb
from study.romaji import to_romaji

PATTERNS = [e["pattern"] for level in rb.LEVELS for e in GRAMMAR_POINTS_BY_LEVEL[level]]
NAMES = json.loads(rb.POINTS.read_text(encoding="utf-8"))


def test_the_committed_bank_is_what_the_content_says():
    assert rb.OUT.read_text(encoding="utf-8") == rb.text(rb.build()), \
        "stale: run python -m scripts.reference_bank"


def test_a_ruby_text_says_its_sentence():
    parts = [{"text": "駅", "reading": "えき"}, {"text": "まで"}, {"text": "行", "reading": "い", "highlight": True},
             {"text": "く", "highlight": True}, {"text": "。"}]
    marked = rb.ruby(parts)
    assert marked == "{駅|えき}まで<{行|い}く>。"
    assert rb.plain(marked) == "駅まで行く。"


def test_every_point_has_its_name_and_its_own_address():
    assert list(NAMES) == PATTERNS, "a point gained, renamed or moved: its line in frontend/reference/points.json"
    slugs = [n["slug"] for n in NAMES.values()]
    assert len(set(slugs)) == len(slugs)
    for slug in slugs:
        assert re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", slug), slug


# A particle is written as it is said, wherever it stands.
_SAID = {"ha": "wa", "wo": "o", "he": "e"}


def _letters(text: str) -> str:
    return re.sub(r"[^a-z]", "", text.lower())


def test_every_name_is_how_its_pattern_is_read():
    """The romaji is the pattern's own reading: letter for letter, a
    particle said its way, a remark in brackets (gyakusetsu) left out."""
    for level in rb.LEVELS:
        for entry in GRAMMAR_POINTS_BY_LEVEL[level]:
            name = NAMES[entry["pattern"]]["romaji"]
            read = _letters(to_romaji(entry.get("reading") or entry["pattern"]))
            want = re.escape(read)
            for kana, said in _SAID.items():
                want = want.replace(kana, f"(?:{kana}|{said})")
            assert re.fullmatch(want, _letters(name)), (entry["pattern"], name, read)
