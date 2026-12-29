"""
The lines and the words the voice reads otherwise than the engine would, and
the clips that has to make again (plans 373 and 376).

    python -m scripts.respoken           # what moved since the file was written
    python -m scripts.respoken --write   # and write it: datas/voice/respoken.json
    python -m scripts.respoken --pool    # with the dictionary's words too (about half an hour)

study/spoken.py makes the voice say what the page prints. A change to it, to
the page's own reading (study/reading_context.py) or to a bank's kana moves
what some clips say, and those are on the server's disk and in browsers for
a year. Run this against a voice engine (VOICEVOX_URL) after such a change:

  - it asks for the reading of every line the app says and holds it against
    the file's `said`, which has each line that is not said as the engine
    first reads it, its sounds in katakana and ' where the voice drops;
  - --write puts the clips of the lines that moved under the current
    spoken.READING_REV in the file's `clips`, and the server makes each of
    them again the next time it is asked for (exam_tts.is_current), or
    ahead of that with scripts/prewarm_all_audio and revoice_audio. A
    revision the server has already stamped keeps its date, so bump
    READING_REV first, and SAID_REV in lib/audio/speech.js with it.

A word on its own (さつ on the card of 冊, spoken.word_right) is filed in
`said` as さつ|冊, a reading with no kanji as しゅつ|. The decks' are always
looked at; the 200,000 of the dictionary's pool with --pool, and of those
only the ones whose sounds were wrong are named, not the ones whose accent
alone moved. Without it, what the file has of them stays.

It asks a question a line and makes no sound: the 31,000 lines and the
decks' 17,000 readings take a few minutes beside the engine. Lines a learner
writes are not in it: the device says them.
"""
import argparse
import copy
import json
import logging
import os
import re
import sys
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
from functools import partial
from pathlib import Path

from content.listening_clips import all_clips
from study import dictation, exam_seed, grammar_audio, spoken, voice_engine, word_tts
from study.exam_audio_repair import questions_with_audio, turns_from_script
from study.exam_tts import RESPOKEN, content_key

logging.getLogger("httpx").setLevel(logging.WARNING)
WORKERS = 4


def lines() -> dict[str, set[str]]:
    """Every line the app has said by the engine, and the clips it is in."""
    from scripts.prewarm_all_audio import LEVELS, _tatoeba

    out: dict[str, set[str]] = defaultdict(set)
    for who, said in grammar_audio.catalog().items():
        for text in said:
            out[text].add(grammar_audio.clip_name(text, who).removesuffix(".mp3"))
    for level in LEVELS:
        for clip in _tatoeba(level):
            out[clip.text].add(grammar_audio.clip_name(clip.text, "reader").removesuffix(".mp3"))
    for row in all_clips():
        out[row["jp"]].add(dictation.clip_id(row["jp"]))
    for exam_id in _exam_ids():
        for paper in (exam_seed.load(exam_id) or {}).get("papers", []):
            for question in questions_with_audio(paper.get("paper", paper)):
                turns = turns_from_script(question.get("scriptJp") or "")
                for turn in turns or []:
                    out[turn["textJp"]].add(content_key(turns))
    return out


def words(pool: bool) -> dict[str, set[str]]:
    """Every reading the app has said on its own, with the word it reads,
    and its clip: the decks', or the dictionary's pool's."""
    from content import vocab_jmdict_data as jmdict

    if pool:
        rows = jmdict.every_form()
        pairs = {(word_tts.spoken_form(kana), word_tts.spoken_form(kanji)) for kanji, kana in rows if kana}
    else:
        pairs = {(reading, written) for written, reading in word_tts._deck_words()}
    pairs |= {(reading, "") for reading, _ in pairs}
    if not pool:
        pairs |= {(form, "") for form in word_tts._catalog()}
    out = {}
    for reading, written in pairs:
        if not reading or spoken.is_line(reading) or voice_engine.lone_kana_notation(reading):
            continue
        written = written if written != reading and word_tts._KANJI.search(written) else ""
        out[f"{reading}|{written}"] = {os.path.basename(word_tts.clip_path(reading, written or None)).removesuffix(".mp3")}
    return out


def _exam_ids() -> list[str]:
    return sorted(path.stem for path in exam_seed.seed_path("x").parent.glob("*.json"))


def notation(query: dict) -> str:
    """A reading as it is said: ニホ'ンニ スンデ_ (a word that never drops
    ends on _)."""
    out = []
    for phrase in query.get("accent_phrases") or []:
        moras, accent = [m["text"] for m in phrase["moras"]], phrase["accent"]
        out.append("".join(moras[:accent]) + ("'" + "".join(moras[accent:]) if accent < len(moras) else "_"))
    return " ".join(out)


def said_otherwise(text: str, style: int) -> str | None:
    """How `text` is said, where that is not how the engine reads it."""
    ask = partial(voice_engine.first_reading, style=style)
    first = ask(text)
    alone = notation(first)
    said = notation(spoken.put_right(text, copy.deepcopy(first), ask)[0])
    return said if said != alone else None


def word_said_otherwise(word: str, style: int, sounds_only: bool = False) -> str | None:
    """The same of a word: the engine reads its kana, in the accent of its
    kanji where that says the very same sounds (plan 358)."""
    reading, _, kanji = word.partition("|")
    known: dict[str, dict] = {}

    def ask(text):
        if text not in known:
            known[text] = voice_engine.first_reading(text, style)
        return copy.deepcopy(known[text])

    first = ask(reading)
    if kanji and voice_engine.moras_of(ask(kanji)) == voice_engine.moras_of(first):
        first = ask(kanji)
    query, spelled = spoken.word_right(reading, kanji or None, ask)
    said = _as_filed(spelled) if spelled else notation(query)
    if said == notation(first) or (sounds_only and _LONG.sub("", _bare(said)) == _LONG.sub("", _bare(notation(first)))):
        return None
    return said


# The engine's two ways to write one long sound (セイ, セエ) are no misreading.
_LONG = re.compile(r"(?<=[エケセテネヘメレゲゼデベペェ])[イエ]")


def _bare(said: str) -> str:
    return re.sub(r"[ '_/]", "", said)


def _as_filed(spelled: str) -> str:
    """The engine's kana notation (サツ') as notation() writes it (サツ_)."""
    return " ".join(p[:-1] + "_" if p.endswith("'") else p for p in spelled.split("/"))


def written() -> dict:
    try:
        return json.loads(Path(RESPOKEN).read_text(encoding="utf-8"))
    except FileNotFoundError:
        return {"clips": {}, "said": {}}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[1])
    parser.add_argument("--write", action="store_true", help="write the file")
    parser.add_argument("--pool", action="store_true", help="look at the dictionary's words too")
    args = parser.parse_args()
    if not voice_engine.configured():
        print("No voice engine: set VOICEVOX_URL.", file=sys.stderr)
        return 1
    style = voice_engine.style_for_slot(0)      # any voice: they all read alike
    decks = words(pool=False)
    banks = [(lines(), partial(said_otherwise, style=style)), (decks, partial(word_said_otherwise, style=style))]
    if args.pool:
        rest = {word: clip for word, clip in words(pool=True).items() if word not in decks}
        banks.append((rest, partial(word_said_otherwise, style=style, sounds_only=True)))
    every, now = {}, {}
    with ProcessPoolExecutor(WORKERS) as workers:    # (most of the time is the tokenizer's)
        for bank, look in banks:
            found = workers.map(look, bank, chunksize=200)
            now |= {text: said for text, said in zip(bank, found) if said}
            every |= bank
    if not args.pool:
        now = {text: said for text, said in written()["said"].items() if "|" in text and text not in every} | now
    return report(every, now, args.write)


def report(every: dict[str, set[str]], now: dict[str, str], write: bool) -> int:
    was = written()
    moved = sorted(text for text in every if was["said"].get(text) != now.get(text))
    clips = sorted({key for text in moved for key in every[text]})
    print(f"{len(every)} lines and words, {len(now)} not said as the engine reads them; {len(moved)} moved, in {len(clips)} clips")
    for text in moved[:40]:
        print(f"  {text}\n    {was['said'].get(text) or '(as the engine reads it)'} -> {now.get(text) or '(as the engine reads it)'}")
    if write and moved:
        rev = spoken.READING_REV
        kept = dict(was["clips"])
        kept[rev] = sorted({*kept.get(rev, []), *clips})
        os.makedirs(os.path.dirname(RESPOKEN), exist_ok=True)
        Path(RESPOKEN).write_text(json.dumps({"clips": kept, "said": dict(sorted(now.items()))},
                                             ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
        print(f"written, under {rev}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
