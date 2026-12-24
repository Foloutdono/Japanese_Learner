"""
単語の音声 — the card-reading clips the device cannot always speak.

The feature exists because browser speech does not reach a large part of
the phones this app runs on (study/word_tts.py's header has the three
ways it fails). What is tested here is the part that decides whether a
learner hears anything at all:

  - the packed reading fields the decks actually store are normalized to
    ONE reading, not read out with their separators;
  - every field the API can put on a card is speakable, so the fallback
    is never silent on real content;
  - and nothing else is, which is what keeps /api/tts from being the
    open TTS proxy docs/adr/0006 refused.

Synthesis itself is stubbed throughout: the voice engine
(study/voice_engine.py) is a network call, and none of the above is a
fact about its output. The encoder is real, so what lands on disk is an
MP3.
"""
import contextlib
import math
import os
from array import array
from unittest import mock

import pytest

import study.exam_tts as tts
import study.voice_engine as engine
import study.word_tts as word_tts
from content.kana_data import get_all_kana
from content.kanji_data import KANJI_BY_LEVEL
from content.vocab_data import VOCAB_BY_LEVEL

# 毎月, N5: its kana field packs two readings the way vocab_data.py's own
# docstring describes.
PACKED_VOCAB = "まいげつ/まいつき"


@pytest.fixture
def store(tmp_path):
    """Point the clip store at a scratch directory."""
    directory = str(tmp_path / "audio")
    os.makedirs(directory)
    with mock.patch.object(tts, "_resolve_audio_dir", lambda: directory):
        yield os.path.join(directory, "words")


def _word() -> engine.Pcm:
    rate = engine.DIALOGUE_RATE
    samples = array("h", (int(8000 * math.sin(2 * math.pi * 440 * i / rate)) for i in range(rate // 2)))
    return engine.Pcm(samples.tobytes(), rate)


@pytest.fixture
def fake_tts():
    with mock.patch.object(engine, "style_for_slot", lambda slot: 100 + slot), \
            mock.patch.object(engine, "say", mock.Mock(side_effect=lambda *a, **k: _word())) as say:
        yield say


# ── What gets said ───────────────────────────────────────────────

# The client normalizes before asking and the server normalizes again,
# so the two have to agree about what was asked for. The three tests
# below and their counterparts in
# frontend/src/lib/audio/speech.browser.test.js run the SAME table; a
# change to either normalizer that is not made in both shows up as a
# clip the catalog cannot find.
def test_one_reading_is_spoken_not_the_whole_packed_field():
    # Read whole, a synthesizer says the separator out loud.
    assert word_tts.spoken_form(PACKED_VOCAB) == "まいげつ"
    assert word_tts.spoken_form("ド・ト・つち") == "ド"
    assert word_tts.spoken_form("あ;い") == "あ"


def test_okurigana_is_spoken_as_the_word_it_belongs_to():
    # さ.げる is the word さげる. Cutting at the dot would say "さ".
    assert word_tts.spoken_form("さ.げる") == "さげる"
    assert word_tts.spoken_form("~くだ.す") == "くだす"


# ── What is speakable ────────────────────────────────────────────

def test_every_card_field_the_api_serves_is_speakable():
    """routes/vocab.py and routes/kanji.py hand the client each entry's
    `kanji` and `kana` verbatim, and the client speaks one of them. A
    reading outside the catalog is a card that says nothing."""
    unspeakable = [
        (level, field, raw)
        for by_level in (VOCAB_BY_LEVEL, KANJI_BY_LEVEL)
        for level, entries in by_level.items()
        for entry in entries
        for field in ("kanji", "kana")
        if (raw := entry.get(field)) and not word_tts.speakable(raw)
    ]
    assert unspeakable == []
    assert all(word_tts.speakable(k["kana"]) for k in get_all_kana())


def test_a_dictionary_entry_outside_the_decks_is_still_speakable():
    """The dictionary serves the JMdict pool beyond the curated decks
    (content/vocab_jmdict_data.py) and puts the same speaker button on
    those entries. シングルス is in that pool and in no deck."""
    assert word_tts.speakable("シングルス") == "シングルス"
    assert not any(
        entry.get("kana") == "シングルス"
        for entries in VOCAB_BY_LEVEL.values()
        for entry in entries
    )


def test_text_the_app_does_not_teach_is_refused():
    # The whole bound on this endpoint: not a length or a character
    # class, but membership in the decks the app ships.
    assert word_tts.speakable("hello") is None
    assert word_tts.speakable("ぬぬぬぬぬぬぬぬ") is None
    assert word_tts.speakable("") is None
    assert word_tts.speakable(None) is None
    # An analyzer sentence is real Japanese and still refused -- that is
    # the case docs/adr/0006 keeps on the device.
    assert word_tts.speakable("きのう　ともだちと　えいがを　見ました") is None


# ── The clip store ───────────────────────────────────────────────

def test_a_clip_is_synthesized_once_and_then_read_from_disk(store, fake_tts):
    path = word_tts.clip_for(PACKED_VOCAB)

    assert os.path.dirname(path) == store
    assert engine.mp3_summary(open(path, "rb").read())["frames"] > 0
    # The packed field and the reading it normalizes to are one clip.
    assert word_tts.clip_for("まいげつ") == path
    assert fake_tts.call_count == 1
    # In the reader's voice (slot 0; style_for_slot is 100 + slot here).
    fake_tts.assert_called_once_with("まいげつ", 100, speed=engine.tempo_for_slot(0), written=None)


def test_refused_text_never_reaches_the_synthesizer(store, fake_tts):
    with pytest.raises(ValueError):
        word_tts.clip_for("hello")
    fake_tts.assert_not_called()


def test_the_store_is_trimmed_when_it_grows_past_its_cap(store, fake_tts):
    os.makedirs(store)
    # Older than anything written below, and over the cap on its own.
    # The cap itself is moved rather than met: the real one is 100 MB,
    # and writing that much to prove a comparison is not a test, it is a
    # disk-full CI run.
    stale = os.path.join(store, "stale.mp3")
    with open(stale, "wb") as f:
        f.write(b"0" * 4096)
    os.utime(stale, (0, 0))

    # A real clip here is half a second of MP3, about 3 KB: the cap sits
    # above the fresh clip alone and below the two together.
    with mock.patch.object(word_tts, "_MAX_BYTES", 6000), \
            mock.patch.object(word_tts, "_EVICT_TO", 5000):
        fresh = word_tts.clip_for(PACKED_VOCAB)

    # A clip here is disposable -- the text is in the URL, so whatever
    # this dropped is remade by the next request that wants it.
    assert not os.path.exists(stale)
    assert os.path.exists(fresh)


# ── The route ────────────────────────────────────────────────────

def test_a_known_reading_is_served_as_a_cacheable_mp3(client, store, fake_tts):
    response = client.get("/api/tts", params={"text": PACKED_VOCAB})

    assert response.status_code == 200
    assert response.headers["content-type"] == "audio/mpeg"
    assert "immutable" in response.headers["cache-control"]
    assert engine.mp3_summary(response.content)["frames"] > 0


def test_the_route_refuses_anything_outside_the_decks(client, store, fake_tts):
    assert client.get("/api/tts", params={"text": "hello"}).status_code == 404
    assert client.get("/api/tts", params={"text": "ぬぬぬぬぬぬぬぬ"}).status_code == 404
    assert client.get("/api/tts", params={"text": "あ" * 200}).status_code == 422
    assert client.get("/api/tts", params={"text": ""}).status_code == 422
    fake_tts.assert_not_called()


def test_a_synthesis_failure_is_not_a_crash(client, store):
    with mock.patch.object(engine, "style_for_slot", side_effect=tts.TTSFailed("no voices")):
        assert client.get("/api/tts", params={"text": PACKED_VOCAB}).status_code == 503


def test_the_voice_revision_in_the_url_is_only_a_cache_key(client, store, fake_tts):
    # lib/audio/speech.js adds v=<VOICE_REV> so a new voice is a new URL
    # for every cache in front of this route; the route itself ignores it.
    plain = client.get("/api/tts", params={"text": PACKED_VOCAB})
    versioned = client.get("/api/tts", params={"text": PACKED_VOCAB, "v": engine.VOICE_REV})
    assert versioned.status_code == 200
    assert versioned.content == plain.content
    assert fake_tts.call_count == 1


def test_a_word_an_earlier_voice_said_is_said_again(store, fake_tts):
    path = word_tts.clip_for(PACKED_VOCAB)
    past = tts.voice_epoch() - 3600
    os.utime(path, (past, past))

    assert word_tts.clip_for(PACKED_VOCAB) == path
    assert fake_tts.call_count == 2
    assert tts.is_current(path)


# ── What a prewarm makes (plan 209) ──────────────────────────────
# scripts/prewarm_word_audio.py asks word_tts for the list and for the
# path of each clip, so what is tested here is that the list is what a
# card would ask for and that the path is the one clip_for writes.
def test_the_words_a_learner_hears_are_each_speakable_and_listed_once():
    words = word_tts.deck_words(["N5", "N4"])
    assert words, "N5 and N4 have cards"
    assert len(words) == len(set(words))
    assert all(word_tts.speakable(w.reading) == w.reading for w in words)
    # Named as clip_for names them, or the route would look elsewhere.
    assert all(word_tts.written_form(*w) == w.written for w in words)


def test_a_packed_reading_field_lists_only_its_first_reading():
    # A card speaks card.kana, and spoken_form takes the first reading of
    # a packed field: the second one is never asked for, so it is not made.
    entry = next(e for e in VOCAB_BY_LEVEL["N5"] if e["kana"] == PACKED_VOCAB)
    words = word_tts.deck_words(["N5"])
    assert word_tts.Word("まいげつ", "毎月") in words
    assert "まいつき" not in {w.reading for w in words}
    assert word_tts.spoken_form(entry["kana"]) == "まいげつ"


def test_a_word_shared_by_two_levels_is_listed_once_and_under_the_first():
    both = word_tts.deck_words(["N5", "N4"])
    assert len(both) == len(set(both))
    assert both[:len(word_tts.deck_words(["N5"]))] == word_tts.deck_words(["N5"])


def test_the_written_form_of_a_word_is_never_what_is_read():
    # A card is said by its reading; its kanji only gives the accent.
    # The written form stays speakable (the dictionary may ask) and is
    # made then.
    entry = next(e for e in VOCAB_BY_LEVEL["N5"] if e.get("kanji") and e["kanji"] != e["kana"])
    readings = {w.reading for w in word_tts.deck_words(["N5"])}
    assert word_tts.spoken_form(entry["kana"]) in readings
    assert word_tts.spoken_form(entry["kanji"]) not in readings


def test_an_unknown_level_lists_nothing():
    assert word_tts.deck_words(["N0"]) == []


# ── The word a reading belongs to (plan 358) ─────────────────────

def test_a_word_comes_with_its_kanji_for_its_accent(client, store, fake_tts):
    # 橋 and 箸 are both はし, on two pitches: two clips, each made with
    # its own word, beside the bare reading's.
    bridge, chopsticks = word_tts.clip_for("はし", "橋"), word_tts.clip_for("はし", "箸")
    assert len({bridge, chopsticks, word_tts.clip_for("はし")}) == 3
    assert [call.kwargs["written"] for call in fake_tts.call_args_list] == ["橋", "箸", None]
    served = client.get("/api/tts/word", params={"text": "はし", "written": "橋"})
    assert served.status_code == 200 and "immutable" in served.headers["cache-control"]
    # Without its word there is no such clip to ask for.
    assert client.get("/api/tts/word", params={"text": "はし"}).status_code == 422
    assert fake_tts.call_count == 3


def test_a_kanji_that_is_not_this_words_is_left_out_not_refused():
    # Only the app's own pairs, or any two of its forms would be a clip.
    assert word_tts.written_form("はし", "犬") is None
    assert word_tts.clip_path("はし", word_tts.written_form("はし", "犬")) == word_tts.clip_path("はし")
    # A word past the decks, in the dictionary's pool.
    pool = next(e for e in word_tts.jmdict.get_by_rank_range(3000, 4000)
                if e["kanji"] and word_tts._KANJI.search(e["kanji"]) and len(e["kana"]) > 2)
    assert word_tts.written_form(pool["kana"], pool["kanji"]) == pool["kanji"]


def test_there_is_nothing_to_add_to_a_kana_word_or_a_lone_kana():
    assert word_tts.written_form("コーヒー", "コーヒー") is None
    assert word_tts.written_form("き", "木") is None, "named by its notation, never read"
    assert word_tts.written_form("はし", None) is None


def test_a_crowd_waiting_on_the_engine_is_turned_away_at_once(client, store, fake_tts):
    # Each clip being made holds one of the API's threads; past the line
    # the client says the word on the device.
    made = word_tts.clip_for("まいげつ")
    with contextlib.ExitStack() as line:
        for _ in range(engine._LINE):
            line.enter_context(engine.place_in_line())
        assert client.get("/api/tts", params={"text": "はし"}).status_code == 503
        assert word_tts.clip_for("まいげつ") == made, "a clip already made waits for nobody"
    assert client.get("/api/tts", params={"text": "はし"}).status_code == 200


def test_the_clip_path_is_where_clip_for_writes_and_is_made_follows_it(store, fake_tts):
    assert not word_tts.is_made(PACKED_VOCAB := "まいげつ")
    path = word_tts.clip_for(PACKED_VOCAB)
    assert path == word_tts.clip_path(PACKED_VOCAB)
    assert word_tts.is_made(PACKED_VOCAB)

    past = tts.voice_epoch() - 3600
    os.utime(path, (past, past))
    assert not word_tts.is_made(PACKED_VOCAB), "a clip an earlier voice made is not made"
