"""
Write down the melody of every line shadowing can ask (plan 372): when each
of its sounds is said in the app's own clip, and how high, into
content/melodies.json.

    python -m scripts.build_melodies          # measure the lines the file lacks, drop the ones nobody asks
    python -m scripts.build_melodies --force  # measure them all again
    python -m scripts.build_melodies --check  # report what the file lacks; no engine needed

Needs the voice engine (VOICEVOX_URL), which it asks for a reading and
never for a sound: a minute for all of it. Run it after a change to the
conversation bank or to the catalogue's examples, and after any change of
voice or of what it reads (voice_engine.SAID_REV), which makes every melody again by itself.
A line the engine reads another way than the page prints it has none, and
is listed: shadowing does not ask it (study/melody.py says why).
"""
import argparse
import json
import sys
from concurrent.futures import ThreadPoolExecutor

from study import melody, shadowing, voice_engine

WORKERS = 4


def wanted() -> list[tuple[str, str, str]]:
    """The lines of a length to shadow."""
    return [line for line in shadowing.candidates()
            if melody.MIN_SOUNDS <= len(melody.sounds_of(line[1])) <= melody.MAX_SOUNDS]


def is_current(row: dict | None, line: tuple[str, str, str]) -> bool:
    """Whether a stored melody is still this line's: same reading, same
    voice."""
    jp, kana, who = line
    return row is not None and row["who"] == who and row["sounds"].split(" ") == melody.sounds_of(kana)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[1])
    parser.add_argument("--check", action="store_true", help="report what is missing and write nothing")
    parser.add_argument("--force", action="store_true", help="measure every line again")
    args = parser.parse_args()

    lines = wanted()
    try:
        was = json.loads(melody.FILE.read_text(encoding="utf-8"))
    except FileNotFoundError:
        was = {"voice": None, "lines": [], "unread": []}
    current = was["voice"] == voice_engine.SAID_REV and not args.force
    kept = {row["jp"]: row for row in was["lines"]} if current else {}
    unread = set(was["unread"]) if current else set()
    owed = [line for line in lines if not is_current(kept.get(line[0]), line) and line[0] not in unread]
    print(f"{len(lines)} lines to shadow, {len(owed)} without a melody")
    if args.check:
        for jp, _, who in owed[:20]:
            print(f"  {who}: {jp}")
        return 1 if owed else 0
    if owed and not voice_engine.configured():
        print("No voice engine: set VOICEVOX_URL.", file=sys.stderr)
        return 1

    with ThreadPoolExecutor(WORKERS) as pool:
        found = list(pool.map(lambda line: melody.measure(*line), owed))
    made = {line[0]: row for line, row in zip(owed, found) if row}
    rows = [made.get(jp) or kept.get(jp) for jp, _, _ in lines]
    missed = sorted(jp for (jp, _, _), row in zip(lines, rows) if row is None)
    body = ",\n".join("  " + json.dumps(row, ensure_ascii=False, separators=(",", ":")) for row in rows if row)
    melody.FILE.write_text(
        f'{{"voice": {json.dumps(voice_engine.SAID_REV)},\n "unread": {json.dumps(missed, ensure_ascii=False)},\n'
        f' "lines": [\n{body}\n ]}}\n',
        encoding="utf-8",
    )
    print(f"{sum(1 for r in rows if r)} melodies written; {len(missed)} lines the voice reads another way:")
    for jp in missed:
        print(f"  {jp}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
