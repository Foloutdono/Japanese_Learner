"""
復唱 — shadowing: the sets of lines a learner says after Tsuji (plan 372, the
second exercise of 発話, the Speaking platform; the owner's pick A of the
canvas "Tsuji: shadowing (復唱), options").

Five lines, one at a time. Tsuji says one, the learner says it back, and
their voice is drawn over Tsuji's; again until the two meet, then the
next. What is trained is the melody of a sentence, which a learner's ear
corrects only once their eye has seen it.

Nothing here listens: the voice is recorded, measured and drawn on the
learner's own device (CLAUDE.md, "A learner's voice stays on their
device"). The server is told which lines were said and, of each, two
figures: how closely the first try and the best one followed.

── Where the lines come from ──
The scenes of the 会話 bank first: five lines of one exchange, in their
order, both people's, each in its own voice. Then the catalogue's short
examples, the ones quick answer asks (study/speaking.bank), in the
reader's: at N2 and N1 a line of conversation runs thirty sounds and more,
past what a learner holds after one hearing, and the scenes alone would
be over in a day. Every line has a melody (study/melody.py), which holds
it to a length and to a reading the voice says.
"""
import random
from functools import lru_cache

from content.grammar_points_data import localise
from study import conversation, melody, speaking

LEVELS = speaking.LEVELS
SET = 5


def _scene_lines(row: dict) -> list[tuple[str, dict]]:
    """A scenario's lines in the order they are said: (who, line)."""
    lines = [(who, turn[who]) for turn in row["turns"] for who in ("them", "me")]
    if row.get("close"):
        lines.append(("them", row["close"]))
    return lines


def candidates() -> list[tuple[str, str, str]]:
    """Every line shadowing could ask, as (jp, its reading, who says it),
    once each: what scripts/build_melodies measures."""
    out, seen = [], set()

    def add(jp: str, kana: str, who: str) -> None:
        if jp not in seen:
            seen.add(jp)
            out.append((jp, kana, who))

    for level in LEVELS:
        for row in conversation.bank()[level]:
            for who, line in _scene_lines(row):
                add(line["jp"], line["kana"], who)
        for row in speaking.bank()[level].values():
            add(row["jp"], "".join(p.get("reading") or p["text"] for p in speaking._parts(row["jp"])), "reader")
    return out


@lru_cache(maxsize=1)
def bank() -> dict[str, dict]:
    """Per level, `lines` by id and `sets`, each {title, lines}: a scene's
    lines five by five, under the scene's title, then the examples' five
    by five, under none. What is left over under five is not asked."""
    known = melody.bank()
    out: dict[str, dict] = {}
    seen: set[str] = set()

    def fives(rows: list[dict], title: dict | None, into: dict) -> None:
        rows = [row for row in rows if row["jp"] in known and row["jp"] not in seen]
        for at in range(0, len(rows) - SET + 1, SET):
            five = rows[at:at + SET]
            # A scene that says a line twice.
            if len({row["jp"] for row in five}) < SET:
                continue
            ids = [speaking.sentence_id(row["jp"]) for row in five]
            into["sets"].append({"title": title, "lines": ids})
            into["lines"].update(zip(ids, five))
            seen.update(row["jp"] for row in five)

    for level in LEVELS:
        own = {"sets": [], "lines": {}}
        for row in conversation.bank()[level]:
            fives([{"jp": line["jp"], "who": who, "line": line} for who, line in _scene_lines(row)], row["title"], own)
        fives([{"jp": row["jp"], "who": "reader", "tr": row["tr"]} for row in speaking.bank()[level].values()], None, own)
        out[level] = own
    return out


def payload(level: str, sid: str, lang: str) -> dict:
    """A line as the run says it, draws it and measures it."""
    row = bank()[level]["lines"][sid]
    line = row.get("line")
    texts = line if line else row["tr"]
    return {
        "id": sid,
        "jp": row["jp"],
        "who": row["who"],
        "parts": conversation._parts(line) if line else list(speaking._parts(row["jp"])),
        "translation": conversation.text(line, conversation.bank_lang(lang)) if line else localise(row["tr"], lang),
        "translation_lang": lang if texts.get(lang) else "en",
        "melody": melody.payload(row["jp"]),
    }


def title(chosen: dict, lang: str) -> str | None:
    return conversation.text(chosen["title"], conversation.bank_lang(lang)) if chosen["title"] else None


def pick(level: str, said: list[str], exclude: set[str], rng=random) -> dict:
    """The next five: a scene no line of which has been said, then examples
    none of which have, then the five said longest ago. `said` is every
    line of the level this learner has said, the one said longest ago
    first; `exclude` what this sitting has asked, back only when nothing
    else is left."""
    when = {sid: at for at, sid in enumerate(said, 1)}
    fresh = [s for s in bank()[level]["sets"] if not exclude.intersection(s["lines"])] or bank()[level]["sets"]
    new = [s for s in fresh if not any(sid in when for sid in s["lines"])]
    if new:
        return rng.choice([s for s in new if s["title"]] or new)
    return min(fresh, key=lambda s: max(when.get(sid, 0) for sid in s["lines"]))


__all__ = ["LEVELS", "SET", "bank", "candidates", "payload", "pick", "title"]
