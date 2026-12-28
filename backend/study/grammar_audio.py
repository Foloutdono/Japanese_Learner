# ── 発見の声 — the tour's voices (plan 187d) ──────────────────────
# A grammar point's tour plays its sentences: the examples it opens on
# (in the reader's voice, as a card's reading is) and the scene, where the
# other person and the learner each speak in a voice of their own -- the
# two dialogue speakers exam listening already uses (exam_tts's A and B,
# voice_engine.DEFAULT_VOICES' slots 1 and 2).
#
# Not an open speech endpoint, for study/word_tts.py's reasons (ADR
# 0006): a line is accepted only if the catalogue says it, by that
# speaker -- an example sentence, a twist, a line of a scene or one of
# the learner's replies -- so the clips that can ever exist are the
# content set, every one worth keeping. The store is capped on top of
# that, like the word store beside it, and a clip an earlier voice made
# is remade by the request that finds it (exam_tts's voice epoch).
#
# The clip is named by content_key over (speaker label, text), the same
# derivation the exam and dictation clips use, so
# scripts/build_grammar_audio.py and the request derive one name.
#
# Since plan 217 the catalogue holds the conversation bank's scenes too
# (content/conversation): the other person's lines in A's voice, and in
# B's every reply the learner can give -- the model reply, its
# alternatives and the two wrong ones, as a tour's scene voices every
# choice. The same two voices, the same store: a scene is a scene.
#
# And the reading bank's sentences (content/reading_sentences.py), in the
# reader's voice: reading practice says its sentence once the answer is
# out, from this store on every device since plan 358 (lib/audio/speech.js,
# speakSentence; docs/adr/0024). Hand-written and finite, like the rest.
#
# And the sentences a point's questions say once they are answered, in the
# reader's voice too (2026-12-26): Choisir's own, with the hole filled
# (`choose`), and the ones the tour's quiz asks the meaning of. They were
# left out, so each was a 404: said by whatever voice the phone had, or
# by nothing. Construire asks a scene's lines as well, and a card's
# sentence is asked of the reader: such a line is answered with the
# scene's own clip (`voice_of`), which is made already, rather than with
# a second one.
#
# And the Tatoeba sentences reading serves past the bank (a deck word's
# examples, a pool word's): the reader says any sentence the French layer
# holds (content/jmdict_fr.example, which also answers for a sentence the
# course corrected or wrote, content/example_fixes). Some 28k sentences,
# too many for a set held in memory, so they are asked of the layer's
# indexed SQLite rather than added to catalog(); still a fixed list, never
# what a learner typed. They are made on the request that wants them; the
# ~10,000 under the deck's words can also be made ahead, by name only
# (prewarm_all_audio --part tatoeba), and a pool word's never are: all of
# them would fill the store past its cap, which evicts the oldest first.
import logging
import os
import threading
from functools import lru_cache

from content import jmdict_fr, reading_sentences
from content.grammar_points_data import GRAMMAR_POINTS_BY_LEVEL
from study import conversation
from study import voice_engine as engine
from study.grammar_choose import choose_items
from study.grammar_examples import BLANK
from study.exam_tts import (  # noqa: F401 -- TTSFailed: clip_for's contract
    FIXED_SLOTS, READER_SLOT, TTSFailed, audio_dir, content_key, is_current, write_clip,
)

logger = logging.getLogger(__name__)

# Who says a line, and the exam speaker label (so the voice slot) that
# speaks it: the reader for the examples and the twist, A for the other
# person in a scene, B for the learner.
SPEAKERS = {"reader": "reader", "them": "A", "me": "B"}

_SUBDIR = "grammar"
# The catalogue's lines and the reading bank come to a few thousand clips
# of ~20 KB.
_MAX_BYTES = 500 * 1024 * 1024
_EVICT_TO = int(_MAX_BYTES * 0.75)

_locks_guard = threading.Lock()
_locks: dict[str, threading.Lock] = {}


def _lock_for(key: str) -> threading.Lock:
    with _locks_guard:
        return _locks.setdefault(key, threading.Lock())


@lru_cache(maxsize=1)
def catalog() -> dict[str, frozenset[str]]:
    """Every line the tours, the 会話 bank and the reading bank say, by
    who says it."""
    said: dict[str, set[str]] = {who: set() for who in SPEAKERS}
    for entries in GRAMMAR_POINTS_BY_LEVEL.values():
        for entry in entries:
            for example in entry.get("examples", []):
                if example.get("jp"):
                    said["reader"].add(example["jp"])
            said["reader"].update(question_lines(entry))
            tour = entry.get("tour")
            if not tour:
                continue
            said["reader"].update(twist["jp"] for twist in tour["twists"])
            scene = tour["scene"]
            for line in [*scene["lines"], scene["ask"]["cue"]]:
                said[line["who"]].add(line["jp"])
            # The learner's reply, whichever they pick, is heard in
            # their own voice.
            said["me"].update(scene["ask"]["choices"])
    for them, me in conversation_lines():
        said["them"].update(them)
        said["me"].update(me)
    said["reader"].update(reading_lines())
    return {who: frozenset(lines) for who, lines in said.items()}


def question_lines(entry: dict) -> list[str]:
    """The sentences a point's own questions say: Choisir's, the right
    filling in the hole, and the ones its tour's quiz asks the meaning
    of. (The quiz's other kinds say nothing.)"""
    quiz = (entry.get("tour") or {}).get("quiz") or []
    return [
        *(item["jp"].replace(BLANK, item["choices"][0], 1) for item in choose_items(entry)),
        *(q["jp"] for q in quiz if q["kind"] == "meaning"),
    ]


def reading_lines(levels=None) -> list[str]:
    """The reading bank's sentences, said by the reader."""
    return [row["jp"]
            for level, rows in reading_sentences.BY_LEVEL.items()
            if levels is None or level in levels
            for row in rows if row.get("jp")]


def conversation_lines() -> list[tuple[list[str], list[str]]]:
    """Each conversation scenario's lines as (said to the learner, said
    by the learner): its turns' `them` and its closing line, then every
    reply of every turn."""
    out = []
    for rows in conversation.bank().values():
        for row in rows:
            them = [turn["them"]["jp"] for turn in row["turns"]]
            if row.get("close"):
                them.append(row["close"]["jp"])
            me = [
                reply["jp"]
                for turn in row["turns"]
                for reply in (turn["me"], *turn["me"].get("alt", []), *turn["wrong"])
            ]
            out.append((them, me))
    return out


def voice_of(text: str, who: str) -> str | None:
    """Who says `text` when `who` is asked for it, or None if nobody
    does. A speaker says their own lines; the reader, asked for a line of
    a scene (Construire's card), leaves it to the one who says it there."""
    if who not in SPEAKERS or not isinstance(text, str) or not text:
        return None
    said = catalog()
    if text in said[who]:
        return who
    if who != "reader":
        return None
    if is_corpus_sentence(text):
        return who
    return next((speaker for speaker in ("them", "me") if text in said[speaker]), None)


def speakable(text: str, who: str) -> bool:
    return voice_of(text, who) is not None


def is_corpus_sentence(text: str) -> bool:
    """A Tatoeba sentence the app serves: one the French layer holds, or
    one the course corrected or wrote (both answered by jmdict_fr.example)."""
    return jmdict_fr.example(text) is not None


def clip_dir() -> str:
    return os.path.join(audio_dir(), _SUBDIR)


def clip_name(text: str, who: str) -> str:
    return content_key([{"speaker": SPEAKERS[who], "textJp": text}]) + ".mp3"


def _evict_if_over_cap(directory: str) -> None:
    try:
        entries, total = [], 0
        with os.scandir(directory) as it:
            for entry in it:
                if entry.is_file():
                    stat = entry.stat()
                    entries.append((stat.st_mtime, stat.st_size, entry.path))
                    total += stat.st_size
        if total <= _MAX_BYTES:
            return
        entries.sort()
        for _mtime, size, path in entries:
            if total <= _EVICT_TO:
                break
            os.remove(path)
            total -= size
        logger.info("Grammar-audio store trimmed to %d bytes", total)
    except OSError as e:
        logger.warning("Could not trim the grammar-audio store: %s", e)


def clip_for(text: str, who: str, *, force: bool = False, made_only: bool = False) -> str:
    """Path to the mp3 of `text` said by `who`, made if it is missing or
    an earlier voice made it. ValueError if the catalogue does not say
    it, or, `made_only`, if it is not made yet (word_tts.clip_for);
    TTSFailed if it cannot be made."""
    speaker = voice_of(text, who)
    if speaker is None:
        raise ValueError(f"not a line the tours say: {who} {text!r}")
    who = speaker
    directory = clip_dir()
    path = os.path.join(directory, clip_name(text, who))
    if not force and is_current(path):
        return path
    if made_only:
        raise ValueError(f"no clip made yet: {who} {text!r}")
    key = os.path.basename(path)
    with engine.place_in_line(), _lock_for(key):
        if not force and is_current(path):
            return path
        slot = FIXED_SLOTS[SPEAKERS[who]]
        pcm = engine.say(text, engine.style_for_slot(slot), speed=engine.tempo_for_slot(slot))
        write_clip(directory, path, engine.encode_mp3(pcm, kbps=engine.DIALOGUE_KBPS))
        _evict_if_over_cap(directory)
    return path


__all__ = ["SPEAKERS", "READER_SLOT", "TTSFailed", "catalog", "conversation_lines", "question_lines", "voice_of", "speakable", "is_corpus_sentence", "clip_for", "clip_dir", "clip_name"]
