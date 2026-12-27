"""節: the melodies shadowing draws (plan 367). The file is whole, made in the
voice the app speaks with now, and says of each kana what the voice does
there."""
import base64
import json
import re
import struct
from pathlib import Path

import pytest

from scripts import build_melodies
from study import melody, shadowing, voice_engine

ROOT = Path(__file__).resolve().parents[2]


def test_every_line_has_its_melody_in_the_current_voice():
    """Fails after a change of voice, or to a line it asks:
    python -m scripts.build_melodies."""
    assert melody.rev() == voice_engine.VOICE_REV
    unread = set(json.loads(melody.FILE.read_text(encoding="utf-8"))["unread"])
    lines = build_melodies.wanted()
    owed = [line[0] for line in lines
            if line[0] not in unread and not build_melodies.is_current(melody.bank().get(line[0]), line)]
    assert owed == []
    assert set(melody.bank()) | unread == {jp for jp, _, _ in lines}
    # A voice that read most lines its own way would say the check is wrong.
    assert len(unread) < len(lines) * 0.05


def test_a_melody_is_in_order_and_inside_its_clip():
    for jp in melody.bank():
        m = melody.payload(jp)
        assert len(m["sounds"]) == len(m["vowel"]) == len(m["end"]) == len(m["pitch"]), jp
        before = 0
        for vowel, end in zip(m["vowel"], m["end"]):
            assert before <= vowel < end <= m["seconds"], jp
            before = end
        heights = [p for p in m["pitch"] if p is not None]
        assert len(heights) >= 4 and abs(sum(heights) / len(heights)) < 0.1, jp
        # A melody no voice has would be a fault of the measure.
        assert max(heights) - min(heights) < 24, jp


def test_two_rows_each_fit_a_phone():
    for jp, row in melody.bank().items():
        count = len(row["sounds"].split(" "))
        assert (row["cut"] is not None) == (count > melody.ROW), jp
        if row["cut"]:
            assert max(row["cut"], count - row["cut"]) <= melody.ROW, jp


@pytest.mark.parametrize("kana, heard", [
    ("えきは、どこですか。", "エ キ ワ ド コ デ ス カ"),
    ("とうきょうへいく", "ト オ キョ オ エ イ ク"),
    ("せんせいをまつ", "セ ン セ エ オ マ ツ"),
    ("コーヒーがすき", "コ オ ヒ イ ガ ス キ"),
    ("つづける", "ツ ズ ケ ル"),
])
def test_what_is_printed_is_what_is_said(kana, heard):
    assert melody.same_sounds(melody.sounds_of(kana), heard.split(" "))


@pytest.mark.parametrize("kana, heard", [
    ("ちから", "リ キ"),                    # 力
    ("いいてんき", "イ イ テ ン ギ"),
    ("おもう", "オ モ オ"),                  # a verb's う is said う, or its o: both pass
])
def test_another_reading_is_refused(kana, heard):
    assert melody.same_sounds(melody.sounds_of(kana), heard.split(" ")) == (kana == "おもう")


def _query(**last):
    return {
        "prePhonemeLength": 0.1, "postPhonemeLength": 0.1,
        "accent_phrases": [
            {"moras": [{"text": "ソ", "consonant_length": 0.08, "vowel_length": 0.1, "pitch": 5.5},
                       {"text": "オ", "consonant_length": None, "vowel_length": 0.12, "pitch": 5.4}],
             "pause_mora": {"vowel_length": 0.3}},
            {"moras": [{"text": "カ", "consonant_length": 0.05, "vowel_length": 0.1, "pitch": 5.6}],
             "pause_mora": None, **last},
        ],
    }


def test_the_timeline_counts_the_engines_own_frames(monkeypatch):
    monkeypatch.setattr(voice_engine, "_query", lambda text, style: _query())
    moras, seconds = voice_engine.timeline("そう、か", 0)
    frame = voice_engine.FRAME_S
    # 0.1 s is 9 frames, 0.08 is 8 (7.5, to even), 0.12 is 11, 0.3 is 28, 0.05 is 5.
    assert [(m.text, round(m.vowel / frame), round(m.end / frame)) for m in moras] == [
        ("ソ", 17, 26), ("オ", 26, 37), ("カ", 70, 79),
    ]
    assert [m.phrase for m in moras] == [0, 0, 1]
    assert round(seconds / frame) == 88


def test_a_question_that_rises_is_longer_and_higher(monkeypatch):
    monkeypatch.setattr(voice_engine, "_query", lambda text, style: _query(is_interrogative=True))
    moras, seconds = voice_engine.timeline("そう、か？", 0)
    frame = voice_engine.FRAME_S
    assert round(moras[-1].end / frame) == 79 + 14
    assert moras[-1].pitch == pytest.approx(5.9)
    assert round(seconds / frame) == 88 + 14


def test_the_sets_hold_five_lines_the_app_has_a_clip_of():
    from study import grammar_audio
    for level, own in shadowing.bank().items():
        assert len(own["sets"]) >= 30, level
        for chosen in own["sets"]:
            assert len(set(chosen["lines"])) == shadowing.SET
            for sid in chosen["lines"]:
                line = own["lines"][sid]
                assert grammar_audio.voice_of(line["jp"], line["who"]) == line["who"], line["jp"]


def test_the_click_that_times_a_clip_is_encoded_as_the_clips_are():
    """frontend/src/lib/audio/clipLead.js asks a browser how late it plays a
    clip with an MP3 of its own: a tenth of a second, a click of six samples
    from the 1,200th. A change to how a clip is encoded makes that one again."""
    source = (ROOT / "frontend/src/lib/audio/clipLead.js").read_text(encoding="utf-8")
    click = base64.b64decode("".join(re.findall(r"^(?:const CLICK =|  \+) '([^']+)'", source, re.M)))
    samples = [0] * 2400
    samples[1200:1206] = [20000] * 6
    pcm = voice_engine.Pcm(struct.pack("<2400h", *samples), voice_engine.DIALOGUE_RATE)
    made = voice_engine.encode_mp3(pcm, kbps=voice_engine.DIALOGUE_KBPS)
    assert voice_engine.mp3_summary(click) == voice_engine.mp3_summary(made), base64.b64encode(made).decode()
    assert len(click) == len(made)
