"""
The reference pages' bank (plan 365). Read-only over the content, no
database, no network; needs the tokenizer (fugashi + unidic-lite).

frontend/reference/ writes the site's public reference -- the kana
charts, the JLPT lists, a page a grammar point and a page a kanji -- in
the web build, straight from the content's own JSON. The build is Node,
and what only the server's Python knows is written here once, into
frontend/reference/bank.json: every pattern, formation and example of
the catalogue with its furigana, as the app's lessons print them
(study/grammar_examples.py), a deck kanji's facts and its meaning in
each language (kanji.sqlite3, translations.get_meaning), the exam's
format (study/exam_blueprint.py), and the kana with the clip each is
said by.

    python -m scripts.reference_bank            # writes frontend/reference/bank.json
    python -m scripts.reference_bank --check    # exits 1 when the file is stale

Run it after a change to content/grammar/*.json, to the kanji deck or a
kanji's meaning, to the kana, or to what furigana reads, and commit the
file (tests/test_reference_bank.py fails until then).

A ruby text is one string: "{" base "|" reading "}" for a run with a
reading over it, "<" ... ">" round what the point is written on, every
other character itself.
"""
import argparse
import json
import sys
from pathlib import Path

from content import kana_data
from content import kanji_pool_data
from content.grammar_points_data import GRAMMAR_POINTS_BY_LEVEL
from content.kanji_data import KANJI_BY_LEVEL
from study.exam_blueprint import LEVEL_BLUEPRINT, PASS_THRESHOLDS
from study.grammar_examples import example_payload, pattern_furigana, structure_furigana
from translations import SPOKEN, get_meaning
from translations.course import KANJI_GLOSSES

BACKEND = Path(__file__).resolve().parent.parent
REFERENCE = BACKEND.parent / "frontend" / "reference"
OUT = REFERENCE / "bank.json"
# Each point's name in Latin letters and its address, written by hand.
POINTS = REFERENCE / "points.json"

LEVELS = ("N5", "N4", "N3", "N2", "N1")
_MARKS = set("{}|<>")

_CHARTS = {
    "hiragana": {"basic": kana_data.HIRAGANA_BASIC, "combos": kana_data.HIRAGANA_COMBINATIONS,
                 "long": kana_data.HIRAGANA_LONG},
    "katakana": {"basic": kana_data.KATAKANA_BASIC, "combos": kana_data.KATAKANA_COMBINATIONS,
                 "long": kana_data.KATAKANA_LONG},
}


def ruby(parts: list[dict]) -> str:
    """`parts` ([{text, reading?, highlight?}]) as one marked string."""
    out, lit = [], False
    for part in parts:
        text, reading = part["text"], part.get("reading")
        if _MARKS & set(text + (reading or "")):
            raise ValueError(f"a mark of the bank's own in {text!r}")
        if bool(part.get("highlight")) != lit:
            lit = not lit
            out.append("<" if lit else ">")
        out.append(f"{{{text}|{reading}}}" if reading else text)
    return "".join(out) + (">" if lit else "")


def point(entry: dict) -> dict:
    pattern = entry["pattern"]
    out = {
        "p": ruby(pattern_furigana(pattern, entry.get("reading"))),
        "s": {lang: ruby(structure_furigana(entry, lang)) for lang in SPOKEN},
        "e": [ruby(example_payload(ex, pattern, "en")["furigana"]) for ex in entry["examples"]],
    }
    for jp, marked in zip((ex["jp"] for ex in entry["examples"]), out["e"]):
        if plain(marked) != jp:
            raise ValueError(f"{pattern}: {marked!r} does not say {jp!r}")
    return out


def plain(marked: str) -> str:
    """The text a marked string prints, without its readings."""
    out, i = [], 0
    while i < len(marked):
        c = marked[i]
        if c == "{":
            end = marked.index("}", i)
            out.append(marked[i + 1:end].split("|")[0])
            i = end
        elif c not in "<>":
            out.append(c)
        i += 1
    return "".join(out)


def _split(readings: str | None) -> list[str]:
    return [r for r in (readings or "").split("・") if r]


def kanji(entry: dict) -> dict:
    row = kanji_pool_data.get(entry["kanji"])
    return {
        "code": row["codepoint"],
        "strokes": row["stroke_count"],
        "on": _split(row["on_readings"]),
        "kun": _split(row["kun_readings"]),
        **{lang: get_meaning(entry, lang, KANJI_GLOSSES) for lang in SPOKEN},
    }


def _most_used(entries: list[dict]) -> list[dict]:
    """A level's kanji, the most used first, as the app teaches them."""
    return sorted(entries, key=lambda e: kanji_pool_data.get(e["kanji"])["sort_rank"])


def exam(level: str) -> dict:
    """The real test's format: its papers' minutes, and what passes it."""
    marks = PASS_THRESHOLDS[level]
    return {
        "papers": [[s["id"], s["timeLimitMin"]] for s in LEVEL_BLUEPRINT[level]["sections"]],
        "pass": marks["total_min"], "of": marks["total_max"], "each": marks["section_mins"],
    }


def build() -> dict:
    return {
        "points": {e["pattern"]: point(e) for level in LEVELS for e in GRAMMAR_POINTS_BY_LEVEL[level]},
        "kanji": {e["kanji"]: {"level": level, **kanji(e)}
                  for level in LEVELS for e in _most_used(KANJI_BY_LEVEL[level])},
        "exam": {level: exam(level) for level in LEVELS},
        "kana": {name: {part: [{"kana": k["kana"], "romaji": k["romaji"], "group": k["group"],
                                "sound": kana_data.sound_of(k)} for k in rows]
                        for part, rows in chart.items()} for name, chart in _CHARTS.items()},
    }


def text(bank: dict) -> str:
    """The file: an entry a line, so a change to one reads as one."""
    def block(name: str) -> str:
        rows = ",\n".join(f"    {json.dumps(k, ensure_ascii=False)}: "
                          f"{json.dumps(v, ensure_ascii=False, separators=(',', ':'))}"
                          for k, v in bank[name].items())
        return f'  "{name}": {{\n{rows}\n  }}'
    return "{\n" + ",\n".join(block(n) for n in ("points", "kanji", "exam", "kana")) + "\n}\n"


def main() -> int:
    ap = argparse.ArgumentParser(description="The reference pages' bank (plan 365).")
    ap.add_argument("--check", action="store_true", help="exit 1 when the committed file is stale")
    args = ap.parse_args()
    new = text(build())
    if args.check:
        if not OUT.exists() or OUT.read_text(encoding="utf-8") != new:
            print("frontend/reference/bank.json is stale: run python -m scripts.reference_bank")
            return 1
        print("frontend/reference/bank.json is up to date")
        return 0
    OUT.write_text(new, encoding="utf-8")
    print(f"wrote {OUT} ({len(new.encode()) // 1024} KB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
