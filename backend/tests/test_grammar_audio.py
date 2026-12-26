"""
The tour's voices (plan 187d): a line is served only if the catalogue
says it, by that speaker; without a voice engine the answer is 503 and
nothing breaks; a clip the current voice made is served as it is, one an
earlier voice made is remade.
"""
import os

import pytest

from content.grammar_points_data import find
from study import grammar_audio
from study.exam_tts import TTSFailed


def _lines():
    level, entry = find("か")
    scene = entry["tour"]["scene"]
    them = next(l["jp"] for l in scene["lines"] if l["who"] == "them")
    me = next(l["jp"] for l in scene["lines"] if l["who"] == "me")
    return entry["examples"][0]["jp"], them, me, scene["ask"]["choices"]


def test_the_catalogue_says_each_line_by_its_speaker():
    example, them, me, replies = _lines()
    assert grammar_audio.speakable(example, "reader")
    assert grammar_audio.speakable(them, "them")
    assert grammar_audio.speakable(me, "me")
    # Every reply the learner can pick is heard in their own voice.
    assert all(grammar_audio.speakable(r, "me") for r in replies)
    # A line in the wrong mouth, or one nobody says, is no clip. (Not
    # this scene's いらっしゃいませ。: in 会話 a learner says it, as a
    # wrong reply, plan 217.)
    said = grammar_audio.catalog()
    only_them = next(line for line in sorted(said["them"]) if line not in said["me"])
    assert not grammar_audio.speakable(only_them, "me")
    assert not grammar_audio.speakable("これは何でもない文です。", "reader")
    assert not grammar_audio.speakable(example, "narrator")


def test_every_reading_bank_sentence_is_said_by_the_reader():
    # Reading practice says its sentence on reveal, and on a phone with
    # no Japanese voice this store is the only voice it has.
    from content.reading_sentences import BY_LEVEL
    rows = [row for rows in BY_LEVEL.values() for row in rows]
    assert rows
    assert all(grammar_audio.speakable(row["jp"], "reader") for row in rows)


def test_a_tatoeba_sentence_the_app_serves_is_said_by_the_reader_alone():
    # Reading practice serves the dictionary's Tatoeba sentences past its
    # bank; the reader says any the French layer holds, and nobody else.
    import sqlite3
    from content import example_fixes, jmdict_fr
    conn = sqlite3.connect(jmdict_fr.DB_PATHS["fr"])
    corpus = [row[0] for row in conn.execute("SELECT jp FROM example ORDER BY jp LIMIT 50")]
    assert corpus
    assert all(grammar_audio.speakable(jp, "reader") for jp in corpus)
    assert not any(grammar_audio.speakable(jp, "them") or grammar_audio.speakable(jp, "me")
                   for jp in corpus if jp not in grammar_audio.catalog()["them"]
                   and jp not in grammar_audio.catalog()["me"])
    # A sentence the course corrected is said as corrected.
    fixed = next(iter(example_fixes.fixes().values()))["jp"]
    assert grammar_audio.speakable(fixed, "reader")
    # Anything else is still refused.
    assert not grammar_audio.speakable("これは何でもない文です。", "reader")


def test_the_longest_corpus_sentence_reaches_the_route(client, monkeypatch, tmp_path):
    import sqlite3
    from content import jmdict_fr
    conn = sqlite3.connect(jmdict_fr.DB_PATHS["fr"])
    longest = conn.execute("SELECT jp FROM example ORDER BY length(jp) DESC LIMIT 1").fetchone()[0]
    monkeypatch.setattr(grammar_audio, "clip_dir", lambda: str(tmp_path))
    monkeypatch.setattr(grammar_audio.engine, "say", lambda text, style, speed=1.0: b"pcm")
    monkeypatch.setattr(grammar_audio.engine, "encode_mp3", lambda pcm, kbps=48: b"ID3mp3")
    monkeypatch.setattr(grammar_audio.engine, "style_for_slot", lambda slot: slot)
    monkeypatch.setattr(grammar_audio.engine, "tempo_for_slot", lambda slot: 1.0)
    monkeypatch.setattr(grammar_audio, "is_current", lambda path: os.path.exists(path))
    assert client.get("/api/grammar/audio", params={"text": longest}).status_code == 200


def test_every_sentence_a_grammar_card_says_has_a_clip():
    # 2026-12-26: Choisir's own questions and the scene lines Construire is
    # cut from were refused, so a phone said them in its own voice or not
    # at all; the quiz's Listen button, which has only the server, was mute.
    from content.grammar_points_data import GRAMMAR_POINTS_BY_LEVEL
    from study.grammar_choose import choose_items, choose_payload
    from study.grammar_ladder import _sources
    asked = {"choose": [], "build": [], "quiz": []}
    for level, entries in GRAMMAR_POINTS_BY_LEVEL.items():
        for entry in entries:
            asked["choose"] += [item["jp"].replace("＿＿＿", item["choices"][0], 1) for item in choose_items(entry)]
            asked["build"] += [jp for _key, jp, _tr in _sources(entry)]
            asked["quiz"] += [q["jp"] for q in (entry.get("tour") or {}).get("quiz") or [] if q["kind"] == "meaning"]
    for kind, lines in asked.items():
        assert lines, kind
        refused = [jp for jp in lines if not grammar_audio.speakable(jp, "reader")]
        assert not refused, (kind, len(refused), refused[:5])
        # Within what the route takes (routes/tts.py's max_length).
        assert max(map(len, lines)) <= 120, kind
    # What the card shows and asks for is that same sentence.
    level, entry = find("〜を（移動）")
    shown = [choose_payload(level, entry, item, "fr")["jp"] for item in choose_items(entry)]
    assert "このはしをわたって、右にまがってください。" in shown
    assert all(grammar_audio.speakable(jp, "reader") for jp in shown)


def test_a_scenes_line_asked_of_the_reader_is_the_scenes_own_clip(monkeypatch, tmp_path):
    # Construire's card asks the reader for it; the clip the tour plays is
    # the one served, never a second one.
    _example, them, me, _replies = _lines()
    monkeypatch.setattr(grammar_audio, "clip_dir", lambda: str(tmp_path))
    monkeypatch.setattr(grammar_audio, "is_current", lambda path: True)
    for line, who in ((them, "them"), (me, "me")):
        assert line not in grammar_audio.catalog()["reader"]
        assert grammar_audio.clip_for(line, "reader") == grammar_audio.clip_for(line, who)


def test_two_speakers_never_share_a_clip():
    _example, them, _me, _r = _lines()
    assert grammar_audio.clip_name(them, "them") != grammar_audio.clip_name(them, "me")


def test_an_unknown_line_is_a_404_and_no_engine_a_503(client, monkeypatch):
    example, *_ = _lines()
    assert client.get("/api/grammar/audio", params={"text": "なにかほかのぶん。"}).status_code == 404
    assert client.get("/api/grammar/audio", params={"text": example, "who": "narrator"}).status_code == 422

    def refuse(*a, **k):
        raise TTSFailed("no engine")
    monkeypatch.setattr(grammar_audio.engine, "say", refuse)
    monkeypatch.setattr(grammar_audio, "is_current", lambda path: False)
    assert client.get("/api/grammar/audio", params={"text": example}).status_code == 503


def test_a_clip_is_made_once_and_served_after(client, monkeypatch, tmp_path):
    example, them, *_ = _lines()
    made = []
    monkeypatch.setattr(grammar_audio, "clip_dir", lambda: str(tmp_path))
    monkeypatch.setattr(grammar_audio.engine, "say", lambda text, style, speed=1.0: made.append(text) or b"pcm")
    monkeypatch.setattr(grammar_audio.engine, "encode_mp3", lambda pcm, kbps=48: b"ID3mp3")
    monkeypatch.setattr(grammar_audio.engine, "style_for_slot", lambda slot: slot)
    monkeypatch.setattr(grammar_audio.engine, "tempo_for_slot", lambda slot: 1.0)
    monkeypatch.setattr(grammar_audio, "is_current", lambda path: os.path.exists(path))
    first = client.get("/api/grammar/audio", params={"text": them, "who": "them"})
    assert first.status_code == 200 and first.content == b"ID3mp3"
    assert "immutable" in first.headers["cache-control"]
    again = client.get("/api/grammar/audio", params={"text": them, "who": "them"})
    assert again.status_code == 200
    assert made == [them]
