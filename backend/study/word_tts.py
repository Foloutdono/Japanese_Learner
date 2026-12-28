# ── 単語の音声 — audio for a card's reading ──────────────────────
# docs/adr/0006 sent study audio to the browser's own SpeechSynthesis
# and kept server synthesis for exams, on three grounds: an endpoint for
# ARBITRARY text is an unbounded proxy to a speech service, its disk
# use is unbounded too, and every play costs a round trip. All three
# arguments are about arbitrary text. A card's reading is not arbitrary:
# it is one of a fixed set of strings this app ships in content/, the
# same "small, fixed, and worth caching" shape the ADR reserved server
# synthesis for. (The engine is study/voice_engine.py since plan 121.)
#
# It needs to exist because the browser path does not reach a large part
# of the phones this app is used on:
#
#   - Android's WebView -- what the Capacitor shell runs in -- has no
#     Web Speech API at all. window.speechSynthesis is undefined, so
#     there is nothing to fall back FROM.
#   - Android Chrome has the API, but a Japanese voice only if the
#     device's TTS engine has Japanese data installed, which on a
#     French-locale phone it usually does not.
#   - iOS ships Kyoko, but refuses to speak unless the very first
#     speak() of the page happened inside a user gesture, and answers a
#     refusal with silence rather than an error.
#
# Since plan 358 (docs/adr/0024) this is what every learner hears first,
# on a phone and a computer alike, and the device's own voice is what the
# frontend falls back to (lib/audio/speech.js) when a clip is late or
# cannot be had. A word comes with its kanji (`written`), which is where
# its pitch accent is read from (voice_engine.say).
#
# ── What keeps it from being the proxy the ADR refused ───────────
# Text is accepted only if it is a reading (or a written form) this app
# ships -- membership in the decks below, plus the JMdict pool the
# dictionary itself serves; not a length check or a character class. So
# the set of clips that can ever exist is the content set, every one of
# them is worth caching, and no input a caller invents reaches the
# synthesizer at all. The store is capped on top of that, since the pool
# is far larger than any learner will ever hear.
import logging
import os
import re
import sqlite3
import threading

from functools import lru_cache
from typing import NamedTuple

import content.vocab_jmdict_data as jmdict
from content.kana_data import get_all_kana
from content.kanji_data import KANJI_BY_LEVEL
from content.vocab_data import VOCAB_BY_LEVEL
from study import voice_engine as engine
from study.exam_tts import (  # noqa: F401 -- TTSFailed: clip_for's contract
    READER_SLOT, TTSFailed, audio_dir, content_key, is_current, write_clip,
)

logger = logging.getLogger(__name__)

# A packed reading field carries every reading a word or kanji has:
# vocab_data.py joins with "/", the kanji deck with "・", and both decks
# have entries using ";". Speaking the packed string reads the
# separators out loud ("まいげつ slash まいつき"), so one reading is
# spoken -- the first, which is the data's own primary (see
# frontend/src/domain/readingPick.js on why the source order is where a
# primary reading is marked).
_SEPARATORS = re.compile(r"[/・;；、]")


def spoken_form(text: str) -> str:
    """The one reading to actually say, out of whatever the card
    carried. Mirrors lib/audio/speech.js's spokenForm exactly -- the
    client normalizes before asking, and this normalizes again so the
    catalog is only ever consulted with the same shape it was built
    from.

    The okurigana dot goes away rather than truncating: さ.げる is the
    word さげる, of which only さ is written inside the kanji, and
    "さ" alone is not what a learner is trying to hear."""
    if not isinstance(text, str):
        return ""
    first = _SEPARATORS.split(text, 1)[0]
    # "~" (and its fullwidth twin) marks a variant form, not a reading.
    return first.lstrip("~～").replace(".", "").replace("．", "").strip()


@lru_cache(maxsize=1)
def _catalog() -> frozenset[str]:
    """Every string this app can ask to have spoken: each deck entry's
    written form and each of its readings, normalized the way an
    incoming request will be.

    Built from the content modules rather than the database -- these are
    the decks themselves, identical for every learner, so this is a
    constant of the deployment and not per-user state."""
    words: set[str] = set()

    def add(raw: str | None) -> None:
        for part in _SEPARATORS.split(raw or ""):
            form = spoken_form(part)
            if form:
                words.add(form)

    for level_entries in VOCAB_BY_LEVEL.values():
        for entry in level_entries:
            add(entry.get("kanji"))
            add(entry.get("kana"))
    for level_entries in KANJI_BY_LEVEL.values():
        for entry in level_entries:
            add(entry.get("kanji"))
            add(entry.get("kana"))
    for entry in get_all_kana():
        add(entry.get("kana"))

    logger.info("Study-audio catalog: %d speakable forms", len(words))
    return frozenset(words)


def speakable(text: str) -> str | None:
    """The text to synthesize, or None if this app never says it."""
    form = spoken_form(text)
    if not form:
        return None
    if form in _catalog():
        return form
    # The dictionary reaches past the curated decks into the JMdict pool,
    # and its entries have the same speaker button on them. That pool is
    # shipped data as well -- 292k rows in a SQLite file that is
    # deliberately never loaded into memory (see
    # content/vocab_jmdict_data.py's MEMORY NOTE), so membership is asked
    # of it per request rather than added to the set above. Two indexed
    # lookups, ~0.03 ms.
    try:
        return form if jmdict.has_form(form) else None
    except sqlite3.Error as e:
        # A shipped file that cannot be read is the dictionary's problem
        # to report, not this route's: answer "cannot say it" and let the
        # learner have silence rather than a 500 on an audio element.
        logger.warning("Could not consult the JMdict pool for %r: %s", form, e)
        return None


# ── The word a reading belongs to (plan 358) ─────────────────────
class Word(NamedTuple):
    """What a card asks to hear: a reading, and the word it is the
    reading of where that word is written in kanji."""

    reading: str
    written: str | None = None


_KANJI = re.compile(r"[\u3400-\u9fff\uf900-\ufaff々]")


@lru_cache(maxsize=1)
def _deck_words() -> frozenset[tuple[str, str]]:
    """Every (written, reading) pair the vocab decks teach."""
    return frozenset(
        (spoken_form(written), spoken_form(reading))
        for entries in VOCAB_BY_LEVEL.values()
        for entry in entries
        for written in _SEPARATORS.split(entry.get("kanji") or "")
        for reading in _SEPARATORS.split(entry.get("kana") or "")
    )


def written_form(reading: str, written: str | None) -> str | None:
    """The kanji to read `reading`'s accent from, or None: the word has
    to be one this app ships with that very reading (the decks, or the
    JMdict pool), so a caller cannot multiply the clip set by pairing
    words at will. A lone kana is named by its notation and has no
    accent to look up. Mirrors lib/audio/speech.js's writtenForm."""
    form = spoken_form(written) if written else ""
    if not form or form == reading or not _KANJI.search(form):
        return None
    if engine.lone_kana_notation(reading) is not None:
        return None
    if (form, reading) in _deck_words():
        return form
    try:
        return form if jmdict.get_by_key(form, reading) else None
    except sqlite3.Error as e:
        logger.warning("Could not consult the JMdict pool for %r: %s", form, e)
        return None


# ── The clip store ───────────────────────────────────────────────
# A subdirectory of the exam audio store, so one setting (EXAM_AUDIO_DIR)
# and one writability probe cover both -- and one voice epoch
# (study/exam_tts.py): a clip older than the current voice is remade by
# the request that finds it, like a missing one. Separate from the exam
# clips beside it because these are DISPOSABLE in a way those are not:
# the text is in the URL, so any clip deleted here is regenerated by the
# next request that wants it, while an exam clip's script only exists
# inside a stored paper. That is what makes the cap below safe.
_WORDS_SUBDIR = "words"
# The voice that reads every word: the reader's slot, the same one that
# reads the dictation lines and a lone kana (study/voice_engine.py's
# DEFAULT_VOICES).
_READER_SLOT = READER_SLOT
# Roughly ten thousand clips at the ~10 KB a spoken word comes to. The
# catalog is larger than that, but a learner touches a few hundred
# words; the cap exists so a crawler cannot turn the whole catalog into
# disk on a volume the SRS data also lives on.
_MAX_BYTES = 100 * 1024 * 1024
# Evicting exactly down to the cap would evict again on the very next
# write. Falling to three quarters buys a few thousand clips between
# sweeps.
_EVICT_TO = int(_MAX_BYTES * 0.75)

# Same per-key locking as study/exam_audio_repair.py, for the same
# reason: a screen asking for one word twice (a replay button pressed
# during the first fetch) should wait, not synthesize twice.
_locks_guard = threading.Lock()
_locks: dict[str, threading.Lock] = {}


def _lock_for(key: str) -> threading.Lock:
    with _locks_guard:
        return _locks.setdefault(key, threading.Lock())


def words_dir() -> str:
    return os.path.join(audio_dir(), _WORDS_SUBDIR)


def _evict_if_over_cap(directory: str) -> None:
    """Oldest first, by modification time, until the store is back under
    _EVICT_TO. Runs only after a clip was actually written -- a cache
    hit costs no directory scan."""
    try:
        entries = []
        total = 0
        with os.scandir(directory) as it:
            for entry in it:
                if not entry.is_file():
                    continue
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
        logger.info("Study-audio store trimmed to %d bytes", total)
    except OSError as e:
        # A full store is a housekeeping problem, never a reason to fail
        # the request that just successfully made a clip.
        logger.warning("Could not trim the study-audio store: %s", e)


def clip_path(form: str, written: str | None = None) -> str:
    """Where the clip for an already-normalized `form` lives (or will):
    named by content key, so the route and scripts/prewarm_word_audio.py,
    which both come here, cannot disagree about the file. A word said
    with its kanji's accent is a clip of its own (橋 and 箸 are both はし);
    one said from its reading alone keeps the name it always had."""
    turns = [{"speaker": "reader", "textJp": form}]
    if written:
        turns.append({"speaker": "written", "textJp": written})
    return os.path.join(words_dir(), f"{content_key(turns)}.mp3")


def is_made(form: str, written: str | None = None) -> bool:
    """Whether the clip for `form` is on disk and made by the current
    voice -- the one condition under which clip_for answers without a
    call to the engine."""
    return is_current(clip_path(form, written))


def deck_words(levels) -> list[Word]:
    """What a learner at `levels` is asked to hear, each once, in level
    order: the first reading of every vocab entry with the word it reads
    (Word), and of every kanji entry on its own, which is exactly what a
    card sends (it speaks `card.kana`, lib/audio/speech.js's spokenForm,
    and spoken_form takes the same first reading). A kanji's reading goes
    without its kanji: it is a piece of words, not a word with an accent.

    Only forms `speakable` accepts, so every one is something clip_for
    will make. For scripts/prewarm_word_audio.py."""
    words: dict[Word, None] = {}
    for level in levels:
        for decks in (VOCAB_BY_LEVEL, KANJI_BY_LEVEL):
            for entry in decks.get(level, []):
                form = spoken_form(entry.get("kana"))
                if form and speakable(form):
                    written = written_form(form, entry.get("kanji")) if decks is VOCAB_BY_LEVEL else None
                    words.setdefault(Word(form, written))
    return list(words)


def clip_for(text: str, written: str | None = None, *, made_only: bool = False) -> str:
    """Path to the mp3 for `text`, synthesizing it if this is the first
    time anyone asked -- or if the clip on disk was made by an earlier
    voice. `written` is the word it reads, for its accent; one that is
    not this app's word with that reading is left out, never refused.
    Raises TTSFailed if it cannot be made, and ValueError if the text is
    not something this app says, or, `made_only`, if nobody has asked for
    it yet: what a phone packs ahead (plan 371) never makes a clip."""
    form = speakable(text)
    if not form:
        raise ValueError(f"not a reading this app teaches: {text!r}")

    directory = words_dir()
    written = written_form(form, written)
    path = clip_path(form, written)
    if is_current(path):
        return path
    if made_only:
        raise ValueError(f"no clip made yet: {text!r}")

    with engine.place_in_line(), _lock_for(path):
        if is_current(path):
            return path
        # A lone kana (a kanji's one-mora reading, a kana dictionary
        # entry) is safe here: voice_engine.say names the mora through
        # the engine's kana notation instead of reading it as text, so
        # は is "ha" rather than the particle "wa".
        pcm = engine.say(form, engine.style_for_slot(_READER_SLOT),
                         speed=engine.tempo_for_slot(_READER_SLOT), written=written)
        write_clip(directory, path, engine.encode_mp3(pcm, kbps=engine.DIALOGUE_KBPS))
        _evict_if_over_cap(directory)
    return path
