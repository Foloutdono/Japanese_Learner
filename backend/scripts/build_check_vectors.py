"""Construire's verdicts, for the device's copy of the check (plan 371).

A phone with no connection judges a Construire by itself
(frontend/src/domain/buildCheck.js) from the right forms its card was
packed with (grammar_ladder.build_answers), by the rules of
grammar_ladder.check_build. This writes what those rules say of a spread
of points and of what a learner may type for each -- the point as written
and as read, its other forms, the letters, a kana off, another word -- to
frontend/src/domain/buildCheck.vectors.json: tests/test_schedule_vectors.py
holds the file to the server's rules, and src/domain/buildCheck.test.js the
device's copy to the file.

    python -m scripts.build_check_vectors            # rewrite the file
    python -m scripts.build_check_vectors --check    # say whether it is stale
"""
from __future__ import annotations

import itertools
import json
import random
import sys
from pathlib import Path

from content.grammar_points_data import LEVELS, get_grammar_points
from study import grammar_ladder
from study.romaji import to_romaji

FILE = Path(__file__).resolve().parents[2] / "frontend" / "src" / "domain" / "buildCheck.vectors.json"
PER_LEVEL = 14


def typed(forms: list[dict], rng: random.Random) -> list[str]:
    """What a learner may type for one hole."""
    read = forms[0]["r"]
    at = rng.randrange(len(read))
    out = [forms[0]["w"], read, to_romaji(read), read[:-1], read[:at] + rng.choice("なりかと") + read[at + 1:],
           read + "。", "ねこ", ""]
    for form in forms[1:]:
        out += [form["w"], form["r"], to_romaji(form["r"])]
    return list(dict.fromkeys(out))


def build() -> list[dict]:
    rng = random.Random(369)
    out = []
    for level in LEVELS:
        points = [p["pattern"] for p in get_grammar_points(level)]
        rng.shuffle(points)
        # Lazily: reading a point's sentences is what this costs.
        with_items = (p for p in points if grammar_ladder._build_items(level, p))
        for pattern in itertools.islice(with_items, PER_LEVEL):
            key = rng.choice([item[0] for item in grammar_ladder._build_items(level, pattern)])
            answers = grammar_ladder.build_answers(level, pattern, key, "en")
            right = [forms[0]["w"] for forms in answers["gaps"]]
            cases = []
            for n, forms in enumerate(answers["gaps"]):
                for text in typed(forms, rng):
                    given = [*right[:n], text, *right[n + 1:]]
                    said = grammar_ladder.check_build(level, pattern, key, given, "en")
                    cases.append([given, said["verdict"], [
                        [g["verdict"], g["answer"], g["reading"], g.get("said"), g.get("register")]
                        for g in said["gaps"]]])
            out.append({"point": f"{level} {pattern}", "gaps": answers["gaps"], "cases": cases})
    return out


def text() -> str:
    rows = ",\n".join(json.dumps(row, ensure_ascii=False, separators=(",", ":")) for row in build())
    return f"[\n{rows}\n]\n"


def main() -> int:
    fresh = text()
    if "--check" in sys.argv:
        stale = not FILE.exists() or FILE.read_text(encoding="utf-8") != fresh
        print("stale" if stale else "up to date")
        return int(stale)
    FILE.write_text(fresh, encoding="utf-8")
    print(f"{FILE}: {len(fresh) // 1024} KB")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
