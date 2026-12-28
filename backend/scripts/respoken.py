"""
The lines the voice reads otherwise than the engine would, and the clips
that has to make again (plan 373).

    python -m scripts.respoken           # what moved since the file was written
    python -m scripts.respoken --write   # and write it: datas/voice/respoken.json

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

It asks a question a line and makes no sound: the 31,000 lines take a few
minutes beside the engine. Lines a learner writes are not in it: the device
says them.
"""
import argparse
import copy
import json
import logging
import os
import sys
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
from functools import partial
from pathlib import Path

from content.listening_clips import all_clips
from study import dictation, exam_seed, grammar_audio, spoken, voice_engine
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


def written() -> dict:
    try:
        return json.loads(Path(RESPOKEN).read_text(encoding="utf-8"))
    except FileNotFoundError:
        return {"clips": {}, "said": {}}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[1])
    parser.add_argument("--write", action="store_true", help="write the file")
    args = parser.parse_args()
    if not voice_engine.configured():
        print("No voice engine: set VOICEVOX_URL.", file=sys.stderr)
        return 1
    style = voice_engine.style_for_slot(0)      # any voice: they all read alike
    every = lines()
    with ProcessPoolExecutor(WORKERS) as pool:       # (most of the time is the tokenizer's)
        found = pool.map(partial(said_otherwise, style=style), every, chunksize=200)
        now = {text: said for text, said in zip(every, found) if said}
    return report(every, now, args.write)


def report(every: dict[str, set[str]], now: dict[str, str], write: bool) -> int:
    was = written()
    moved = sorted(text for text in every if was["said"].get(text) != now.get(text))
    clips = sorted({key for text in moved for key in every[text]})
    print(f"{len(every)} lines, {len(now)} not said as the engine reads them; {len(moved)} moved, in {len(clips)} clips")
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
