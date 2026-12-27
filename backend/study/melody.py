"""
節 — a line's melody, sound by sound (plan 367): when each of its sounds is
said in the app's own clip, and how high.

Shadowing (study/shadowing.py) draws it as a wide band over the line's
kana, and the learner's voice as a thin line over the band. Everything
that listens is on the learner's device (frontend/src/lib/audio/melody.js):
this module says what the app's own voice does, which the voice engine
knows before it says a word (voice_engine.timeline).

── Written down, not asked for ──
content/melodies.json holds a melody per line, made by
`python -m scripts.build_melodies` against a running engine, so a run needs
no engine to draw one and never waits for it. A melody is a clip's: it
holds for the voice that says it, so the file carries the VOICE_REV it was
made at, and tests/test_melody.py fails on one the voice has left behind.

── A line is kept only where the engine says what the page prints ──
The kana under the band are the line's own reading, and the melody is the
engine's. Where the two are not the same sounds, one by one (a kanji the
engine reads another way), the learner would be shown a height under the
wrong kana, and heard a reading the furigana denies: the line has no
melody, and shadowing does not ask it. `build_melodies` lists them.
"""
import json
import math
import re
from functools import lru_cache
from pathlib import Path

from study import voice_engine as engine
from study.exam_tts import FIXED_SLOTS
from study.grammar_audio import SPEAKERS

FILE = Path(__file__).resolve().parent.parent / "content" / "melodies.json"

# What a learner can hold after one hearing, and see on a phone: two rows
# of twelve. Under five sounds there is no melody to speak of.
MIN_SOUNDS, MAX_SOUNDS = 5, 24
# One row of a phone holds this many; past it the line is cut in two.
ROW = 13

_SEMITONE = math.log(2) / 12
_MARKS = re.compile(r"[、。，．・…〜～？！?!「」『』（）()\s]")
_SOUND = re.compile(r".[ぁぃぅぇぉゃゅょゎァィゥェォャュョヮ]?")

# What a kana is said as, where it is not said as itself.
_AS_SAID = {"は": "ワ", "へ": "エ", "を": "オ", "ヲ": "オ", "ぢ": "ジ", "ヂ": "ジ", "づ": "ズ", "ヅ": "ズ",
            "ゐ": "イ", "ゑ": "エ"}
_ROWS = {
    "ア": "アカサタナハマヤラワガザダバパァャヮ", "イ": "イキシチニヒミリギジヂビピィ",
    "ウ": "ウクスツヌフムユルグズヅブプゥュヴ", "エ": "エケセテネヘメレゲゼデベペェ",
    "オ": "オコソトノホモヨロヲゴゾドボポォョ",
}
_VOWEL = {kana: vowel for vowel, row in _ROWS.items() for kana in row}


def sounds_of(kana: str) -> list[str]:
    """A reading cut into its sounds (モーラ): きっぷはもう is き っ ぷ は も
    う, and しゃ is one."""
    return _SOUND.findall(_MARKS.sub("", kana))


def _said(sound: str, before: str | None) -> set[str]:
    """Every way the engine may write what `sound` is said as, after a
    sound that ended on the vowel `before`."""
    kata = engine.to_katakana(sound)
    out = {kata, _AS_SAID.get(sound, kata)}
    if kata == "ー" and before:
        out = {before}
    # A long vowel: おう is said オオ, えい エエ.
    if kata == "ウ" and before == "オ":
        out.add("オ")
    if kata == "イ" and before == "エ":
        out.add("エ")
    return out


def same_sounds(sounds: list[str], heard: list[str]) -> bool:
    """Whether the engine says these sounds, one for one."""
    if len(sounds) != len(heard):
        return False
    before = None
    for sound, said in zip(sounds, heard):
        if said not in _said(sound, before):
            return False
        before = _VOWEL.get(said[-1])
    return True


def _cut(phrases: list[int]) -> int | None:
    """Where a line too long for one row is cut: at the accent phrase
    nearest its middle that leaves two rows a phone holds, so no word is
    broken; in the middle where none does."""
    count = len(phrases)
    if count <= ROW:
        return None
    starts = [i for i in range(1, count)
              if phrases[i] != phrases[i - 1] and i <= ROW and count - i <= ROW]
    return min(starts, key=lambda i: abs(i - count / 2)) if starts else (count + 1) // 2


def measure(jp: str, kana: str, who: str) -> dict | None:
    """The melody of `jp`, read `kana`, as `who` says it: asked of the
    engine. None where the line is not one to shadow."""
    sounds = sounds_of(kana)
    if not MIN_SOUNDS <= len(sounds) <= MAX_SOUNDS:
        return None
    slot = FIXED_SLOTS[SPEAKERS[who]]
    moras, seconds = engine.timeline(jp, engine.style_for_slot(slot), speed=engine.tempo_for_slot(slot))
    if not same_sounds(sounds, [m.text for m in moras]):
        return None
    said = sorted(m.pitch for m in moras if m.pitch > 0)
    if len(said) < 4:
        return None
    # A vowel the voice half whispers comes with a pitch near nothing: no
    # sound of a line is said an octave from its middle one.
    usual = said[len(said) // 2]
    voiced = {i: m.pitch for i, m in enumerate(moras) if m.pitch > 0 and abs(m.pitch - usual) < math.log(2)}
    middle = sum(voiced.values()) / len(voiced)
    return {
        "who": who,
        "jp": jp,
        "sounds": " ".join(sounds),
        "cut": _cut([m.phrase for m in moras]),
        "ms": round(seconds * 1000),
        # Per sound: its vowel's start and its end in ms, then its pitch in
        # tenths of a semitone round the line's own middle, - where it is
        # whispered. One string: two thousand lines of lists are megabytes
        # of a small server's memory, and a run reads five.
        "at": " ".join(
            f"{round(m.vowel * 1000)}/{round(m.end * 1000)}/"
            f"{round((voiced[i] - middle) / _SEMITONE * 10) if i in voiced else '-'}"
            for i, m in enumerate(moras)
        ),
    }


@lru_cache(maxsize=1)
def _file() -> dict:
    return json.loads(FILE.read_text(encoding="utf-8"))


def rev() -> str:
    """The VOICE_REV the melodies were made at."""
    return _file()["voice"]


@lru_cache(maxsize=1)
def bank() -> dict[str, dict]:
    """Every melody by its line."""
    return {row["jp"]: row for row in _file()["lines"]}


def payload(jp: str) -> dict:
    """A line's melody as the screen draws and measures it: seconds and
    semitones."""
    row = bank()[jp]
    at = [sound.split("/") for sound in row["at"].split(" ")]
    return {
        "sounds": row["sounds"].split(" "),
        "cut": row["cut"],
        "seconds": row["ms"] / 1000,
        "vowel": [int(vowel) / 1000 for vowel, _, _ in at],
        "end": [int(end) / 1000 for _, end, _ in at],
        "pitch": [None if tenths == "-" else int(tenths) / 10 for _, _, tenths in at],
    }


__all__ = ["FILE", "MIN_SOUNDS", "MAX_SOUNDS", "ROW", "bank", "measure", "payload", "rev", "same_sounds", "sounds_of"]
