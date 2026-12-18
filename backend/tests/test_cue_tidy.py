"""A subtitle track tidied before it is studied (plan 348).

study/cue_tidy.py takes the recogniser's notes out of a track ([音楽],
anywhere, inside a word too), closes a space that cuts a word, drops a
romaji tail that spells its line out, and joins two cues the recogniser
cut through a word. Every rule is pinned here on sentences written for
it, beside the lookalike it must leave alone (plan 272): a phrase's
space, a backing vocal in brackets, a song's line that stops where the
singer did.
"""
import json
import time

import pytest

import routes.video as video_module
from core.db import db_conn
from study import cue_tidy, morphology

needs_tokenizer = pytest.mark.skipif(not morphology.MORPHOLOGY_AVAILABLE, reason="needs the tokenizer")


def _cue(text, start=0.0, end=1.0, **more):
    return {"text": text, "start": start, "end": end, **more}


def _texts(cues):
    return [c["text"] for c in cues]


# ── Notes ─────────────────────────────────────────────────────────
def test_a_note_alone_is_no_line():
    for note in ("[音楽]", "[Music]", "［拍手］", "[笑い]", "（拍手）", "[ため息]", "[ドアの音]"):
        assert cue_tidy.tidy_cue(_cue(note)) is None, note
    assert _texts(cue_tidy.tidy_track([_cue("[音楽]"), _cue("また明日。", 1, 2)])) == ["また明日。"]


def test_a_note_inside_a_word_is_taken_out_and_the_word_closed():
    assert cue_tidy.tidy_cue(_cue("駅で待っていまし[音楽]た。"))["text"] == "駅で待っていました。"
    assert cue_tidy.tidy_cue(_cue("毎朝7[咳払い]時に起きる"))["text"] == "毎朝7時に起きる"
    # Between two phrases, the space it leaves is one.
    assert cue_tidy.tidy_cue(_cue("明日も [笑い] 来るよ"))["text"] == "明日も 来るよ"


def test_a_sung_or_said_bracket_stays():
    # A backing vocal, a reading, a name: words, not a sound.
    for line in ("（ずっと君を）呼んでいた", "（あした）また会おう", "【速報】雨が強くなる"):
        assert cue_tidy.tidy_cue(_cue(line))["text"] == line
    # A square bracket that holds a sentence is the line's own.
    assert cue_tidy.tidy_cue(_cue("[本当に来たの？]"))["text"] == "[本当に来たの？]"
    # A sound in round brackets is a note.
    assert cue_tidy.tidy_cue(_cue("（笑）それはないよ"))["text"] == "それはないよ"


def test_the_word_times_stay_on_their_words():
    cue = _cue("待っていまし[音楽]た。", 1.0, 3.0, words=[[0, 1.0], [2, 1.3], [6, 1.6], [10, 2.4]])
    tidied = cue_tidy.tidy_cue(cue)
    assert tidied["text"] == "待っていました。"
    # The note's own time goes with it; た moves back to where it now is.
    assert tidied["words"] == [[0, 1.0], [2, 1.3], [6, 2.4]]


def test_a_cue_nothing_changes_is_returned_as_it_came():
    cue = _cue("今日はいい天気ですね。", words=[[0, 0.1]])
    assert cue_tidy.tidy_cue(cue) is cue


# ── Spaces ────────────────────────────────────────────────────────
@needs_tokenizer
def test_a_space_inside_a_word_or_a_chain_is_closed():
    for spaced, closed in (
        ("駅前の郵便 局で待つ", "駅前の郵便局で待つ"),
        ("おはよう ございます", "おはようございます"),
        ("その話は知って いる", "その話は知っている"),
        ("本を読ん でいた", "本を読んでいた"),
        ("夜の 車のヘッド ライト", "夜の 車のヘッドライト"),
        ("もう2年3 ヶ月になる", "もう2年3ヶ月になる"),
    ):
        assert cue_tidy.tidy_cue(_cue(spaced))["text"] == closed, spaced


@needs_tokenizer
def test_a_space_between_two_phrases_stays():
    # A lyric's or a subtitle's breath (plan 335): each side is whole.
    for line in ("駅の 前で 待ってる", "隠して 忘れたい", "今日は 晴れ", "ずーるい ずるい",
                 "愛してた　あなたと", "夢を見た でも覚えてない", "あの日 君と"):
        assert cue_tidy.tidy_cue(_cue(line))["text"] == line, line


# ── A romaji tail ─────────────────────────────────────────────────
@needs_tokenizer
def test_a_romaji_tail_that_spells_the_line_is_dropped():
    assert cue_tidy.tidy_cue(_cue("夢の中で yume no naka de"))["text"] == "夢の中で"
    assert cue_tidy.tidy_cue(_cue("明日へ ashita e"))["text"] == "明日へ"


@needs_tokenizer
def test_english_beside_the_japanese_is_not_romaji():
    for line in ("大好き I love you", "明日 also", "ありがとう thank you so much"):
        assert cue_tidy.tidy_cue(_cue(line))["text"] == line, line


# ── Two cues one line ─────────────────────────────────────────────
_CUT_THROUGH = [
    # A form only what follows completes.
    ("昨日の夜はずっと本を読ん", "でいました。"),
    ("その店は今日は開いていませ", "んでした。"),
    ("彼はまだ気がつか", "ない。"),
    # Two nouns the dictionary writes as one; a word across the cut.
    ("駅の前で古い郵便", "局を見つけた。"),
    ("夜になると車のヘッド", "ライトが見える。"),
    # A figure and its counter.
    ("日本に来てもう2年3", "ヶ月になる。"),
    # An ending, a て, a chain's verb.
    ("この写真をもう一度調べ", "てほしい。"),
    ("坂をゆっくり登って", "いく。"),
    # A mark opening the next.
    ("雨が上がった", "。"),
]

_WHOLE_LINES = [
    # Each half a line of its own, as a song or a hand-written track cuts
    # it: closed up, the two would read otherwise (だから, 小雨's 雨, 君 a
    # suffix, よこ), so nothing read off the joined text alone is believed.
    ("いつも同じ夢を見るんだ", "からくりの箱を開けて"),
    ("冷たい花の匂い", "雨が窓をたたく"),
    ("ご飯を食べた後", "君は眠ってた"),
    ("きっと信じてしまうよ", "このままずっと"),
    ("誰も気がつかない", "間違ってる明日"),
    ("それが夢なら", "目を閉じていよう"),
    ("強く叩いた", "でも壊れない"),
    ("夢にみる", "忘れた歌を"),
]


@needs_tokenizer
@pytest.mark.parametrize("a,b", _CUT_THROUGH)
def test_a_cue_cut_through_a_word_is_joined_on_any_track(a, b):
    assert cue_tidy._cut_through(a, b) == cue_tidy.STRONG
    assert _texts(cue_tidy.rejoin([_cue(a, 0, 1), _cue(b, 1, 2)], False)) == [a + b]


@needs_tokenizer
@pytest.mark.parametrize("a,b", _WHOLE_LINES)
def test_two_whole_lines_are_never_joined(a, b):
    assert _texts(cue_tidy.rejoin([_cue(a, 0, 1), _cue(b, 1, 2)], True)) == [a, b]


@needs_tokenizer
def test_a_particle_opening_a_line_is_joined_on_a_recognisers_track_alone():
    for a, b in (("この道を下まで抜けられます", "か。"), ("昨日は早く寝てました", "から。"),
                 ("おかしいと思ったところ", "が、違った。"), ("あの", "テープを探して")):
        assert cue_tidy._cut_through(a, b) == cue_tidy.WEAK, (a, b)
        assert _texts(cue_tidy.rejoin([_cue(a, 0, 1), _cue(b, 1, 2)], True)) == [a + b]
        # A hand-written line opens on a particle on purpose.
        assert _texts(cue_tidy.rejoin([_cue(a, 0, 1), _cue(b, 1, 2)], False)) == [a, b]
    assert cue_tidy._cut_through("泣き虫のくせに", "ねぇ、笑ってよ") == cue_tidy.WEAK


@needs_tokenizer
def test_a_track_shows_it_is_the_recognisers_by_its_cuts():
    heard = [_cue(t, i, i + 1) for i, t in enumerate(
        x for pair in _CUT_THROUGH[:4] for x in pair)]
    assert cue_tidy.recognised(heard)
    sung = [_cue(t, i, i + 1) for i, t in enumerate(x for pair in _WHOLE_LINES for x in pair)]
    assert not cue_tidy.recognised(sung)
    # Read off the cues when the caller cannot say.
    weak = [_cue("この道を下まで抜けられます", 0, 1), _cue("か。", 1, 2)]
    assert _texts(cue_tidy.rejoin(heard + [_cue("x", 98, 99)] + weak))[-1] == "この道を下まで抜けられますか。"
    assert _texts(cue_tidy.rejoin(weak)) == _texts(weak)


@needs_tokenizer
def test_a_join_keeps_both_halves_times_and_translations():
    a = _cue("駅の前で古い郵便", 1.0, 2.0, words=[[0, 1.0], [4, 1.5]], tr={"en": "At the old post", "fr": "Au vieux"})
    b = _cue("局を見つけた。", 2.0, 3.5, words=[[2, 2.6]], tr={"en": "office I found."})
    (joined,) = cue_tidy.rejoin([a, b], False)
    assert (joined["start"], joined["end"]) == (1.0, 3.5)
    assert joined["words"] == [[0, 1.0], [4, 1.5], [8, 2.0], [10, 2.6]]
    # A language only one half has is no translation of the whole.
    assert joined["tr"] == {"en": "At the old post office I found."}


@needs_tokenizer
def test_nothing_is_joined_across_a_long_silence_or_past_three_lines():
    a, b = "駅の前で古い郵便", "局を見つけた。"
    assert _texts(cue_tidy.rejoin([_cue(a, 0, 1), _cue(b, 20, 21)], True)) == [a, b]
    long_a = "長い長い話の途中でずっと待っていた人が" * 3 + "駅の前で古い郵便"
    assert _texts(cue_tidy.rejoin([_cue(long_a, 0, 1), _cue(b, 1, 2)], True)) == [long_a, b]


# ── The route ─────────────────────────────────────────────────────
def _ready(client, srt: str, name: str = "lines.srt") -> int:
    session_id = client.post(
        "/api/video/session", files={"file": (name, srt.encode("utf-8"), "text/plain")},
    ).json()["sessionId"]
    deadline = time.time() + 10
    while time.time() < deadline:
        if client.get(f"/api/video/session/{session_id}").json().get("status") == "ready":
            return session_id
        time.sleep(0.1)
    raise AssertionError("the session never became ready")


def _srt(*lines: str) -> str:
    return "".join(
        f"{i}\n00:00:{2 * i:02d},000 --> 00:00:{2 * i + 1:02d},500\n{line}\n\n"
        for i, line in enumerate(lines, 1)
    )


@needs_tokenizer
def test_a_new_session_reads_its_track_tidied(client):
    session_id = _ready(client, _srt("[音楽]", "駅で待っていまし[音楽]た。", "駅の前で古い郵便", "局を見つけた。"))
    lines = client.get(f"/api/video/session/{session_id}").json()["sentences"]
    assert [s["text"] for s in lines] == ["駅で待っていました。", "駅の前で古い郵便局を見つけた。"]
    assert (lines[1]["cue_start"], lines[1]["cue_end"]) == (6.0, 9.5)


@needs_tokenizer
def test_a_song_s_lines_are_tidied_and_never_joined(client):
    lrc = "[00:01.00]夜の 駅で[音楽]\n[00:03.00]待っていた\n[00:05.00]いつも同じ夢を見るんだ\n[00:07.00]からくりの箱\n"
    session_id = _ready(client, lrc, "song.lrc")
    lines = client.get(f"/api/video/session/{session_id}").json()["sentences"]
    assert [s["text"] for s in lines] == ["夜の 駅で", "待っていた", "いつも同じ夢を見るんだ", "からくりの箱"]
    assert video_module._sung("upload", "a song.LRC") and video_module._sung("song", None)
    assert not video_module._sung("upload", "lines.srt") and not video_module._sung("youtube", "abc")


@needs_tokenizer
def test_a_session_stored_before_the_tidy_is_curated_once_on_opening(client, monkeypatch):
    session_id = _ready(client, _srt("こんにちは", "また明日"))
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT sentences FROM video_sessions WHERE id = %s", (session_id,))
            (stored,) = cur.fetchone()

            def old(text, start, end):
                return {**video_module.analyze_local(text), "cue_start": start, "cue_end": end,
                        "local_rev": video_module.LOCAL_REV, "cut_rev": video_module.CUT_REV - 1}

            first = {**stored[0], "cut_rev": video_module.CUT_REV - 1}
            lines = [first, old("[音楽]", 4.0, 6.0), old("店は開いていませ", 6.0, 7.0),
                     old("んでした。", 7.0, 8.0), old("[Music]", 8.0, 9.0), stored[1]]
            lines[4] = {**lines[4], "foreign": True}
            cur.execute("UPDATE video_sessions SET sentences = %s WHERE id = %s",
                        (json.dumps(lines, ensure_ascii=False), session_id))
        conn.commit()
    finally:
        conn.close()

    lines = client.get(f"/api/video/session/{session_id}").json()["sentences"]
    assert [s["text"] for s in lines] == ["こんにちは", "店は開いていませんでした。", "また明日"]
    assert (lines[1]["cue_start"], lines[1]["cue_end"]) == (6.0, 8.0)
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT sentences FROM video_sessions WHERE id = %s", (session_id,))
            (curated,) = cur.fetchone()
    finally:
        conn.close()
    # A line the tidy left as it was keeps its analysis, marked curated.
    assert curated[0] == {**stored[0], "cut_rev": video_module.CUT_REV}
    assert {s["cut_rev"] for s in curated} == {video_module.CUT_REV}

    # Stored curated: the next opening reads nothing again.
    tried = []
    monkeypatch.setattr(video_module, "analyze_local", lambda *a, **k: tried.append(a) or {})
    again = client.get(f"/api/video/session/{session_id}").json()["sentences"]
    assert [s["text"] for s in again] == ["こんにちは", "店は開いていませんでした。", "また明日"]
    assert tried == []
