"""
即答 — quick answer: the sentences a learner says against the clock
(plan 365, the first exercise of 発話, the Speaking platform; the owner's
pick C of the canvas "Tsuji — Quick answer").

Five sentences in the learner's language, each said in Japanese before
the ring empties, in three rounds of eight, five and three seconds. The
same five every round: what the exercise trains is the wait before the
first word, which only shortens on a sentence already found once.

Nothing here listens. The learner's voice is recorded, measured and
played back on their own device and never reaches the server, which is
handed two figures a sentence (how long the first and the last round's
silence was) and the mark the learner gave themselves (ADR 0013: the
machine measures, the learner grades).

── Where the sentences come from ──
The grammar catalogue's own examples, the short ones a learner can hold
in one breath: written in every language the app speaks, voiced by the
grammar reader (study/grammar_audio, whose catalog() holds every
example), and tied to a point the level teaches. Four kinds are left
out, because a prompt has to be one thing to say:

  too long     over MAX_CHARS characters, punctuation aside -- three
               seconds are the last round's;
  two parts    雨ですね。でも、出かけましょう。 is two answers;
  a quotation  母は「行きます」と言いました。, whose translation does not say
               where the quotes fall;
  written      許可なく立ち入るを禁ず is read, never said.
"""
import hashlib
import random
import re
from functools import lru_cache

from content.grammar_points_data import GRAMMAR_POINTS_BY_LEVEL, localise, texts
from study.furigana import align_sentence

LEVELS = ("N5", "N4", "N3", "N2", "N1")

# A set, and the seconds each of its rounds gives a sentence. Stated
# here and sent with the batch, so the screen counts against the same.
SET = 5
ROUNDS = (8, 5, 3)

MAX_CHARS = 16
_MARKS = re.compile(r"[。、！？!?・…〜\s]")
_STOPS = re.compile(r"[。！？!?]")
_QUOTES = re.compile(r"[「」『』（）()／/]")

# How many of a set's sentences may be ones the learner marked missed.
# The rest are new, so a set is never only what went badly.
MISSED_MAX = 2


def sentence_id(jp: str) -> str:
    """A sentence by its own text, as a dictation clip is by its line: a
    log row survives the catalogue being reordered, and stops resolving
    rather than resolving to another sentence if this one is reworded."""
    return hashlib.sha1(jp.encode("utf-8")).hexdigest()[:12]


def sayable(example: dict) -> bool:
    """Whether an example is one thing to say, short enough to say in
    the last round."""
    jp = example.get("jp") or ""
    return (
        bool(jp)
        and len(_MARKS.sub("", jp)) <= MAX_CHARS
        and len(_STOPS.findall(jp)) <= 1
        and not _QUOTES.search(jp)
        and example.get("register") != "written"
        and bool(example.get("en"))
    )


@lru_cache(maxsize=1)
def bank() -> dict[str, dict[str, dict]]:
    """Per level, its sentences by id: the example and the point it is
    written for. A sentence two points share is the first one's, and one
    two levels share is the lower's."""
    out: dict[str, dict[str, dict]] = {}
    seen: set[str] = set()
    for level in LEVELS:
        rows: dict[str, dict] = {}
        for entry in GRAMMAR_POINTS_BY_LEVEL.get(level, []):
            for example in entry.get("examples", []):
                if not sayable(example) or example["jp"] in seen:
                    continue
                seen.add(example["jp"])
                rows[sentence_id(example["jp"])] = {
                    "jp": example["jp"], "tr": texts(example), "point": entry["pattern"],
                }
        out[level] = rows
    return out


@lru_cache(maxsize=2048)
def _parts(jp: str) -> tuple:
    return tuple(align_sentence(jp))


def payload(level: str, sid: str, lang: str) -> dict:
    """A sentence as the run asks it, then shows it."""
    row = bank()[level][sid]
    return {
        "id": sid,
        "jp": row["jp"],
        "parts": list(_parts(row["jp"])),
        "translation": localise(row["tr"], lang),
        "translation_lang": lang if row["tr"].get(lang) else "en",
    }


def pick(level: str, count: int, said: list[tuple], exclude: set[str], rng=random) -> list[str]:
    """`count` sentence ids of the level. `said` is the learner's latest
    row per sentence, oldest first, as (id, correct): the ones they
    marked missed come back, MISSED_MAX of them at most, then the ones
    never said, then the ones said longest ago. `exclude` is what this
    sitting has already asked, served again only when nothing else is
    left."""
    rows = bank().get(level, {})
    said = [(sid, correct) for sid, correct in said if sid in rows]
    met = {sid for sid, _ in said}
    missed = [sid for sid, correct in said if correct is False and sid not in exclude][:MISSED_MAX]
    new = [sid for sid in rows if sid not in met and sid not in exclude]
    rng.shuffle(new)
    old = [sid for sid, _ in said if sid not in exclude]
    again = [sid for sid in rows if sid in exclude]
    out = list(dict.fromkeys([*missed, *new, *old, *again]))[:count]
    # Asked in no telling order: the ones that come back are not first.
    rng.shuffle(out)
    return out


__all__ = ["LEVELS", "SET", "ROUNDS", "MISSED_MAX", "bank", "payload", "pick", "sayable", "sentence_id"]
