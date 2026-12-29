"""
声 — the voice engine client (study/voice_engine.py, plan 121).

Against a fake engine on httpx.MockTransport: what matters here is what
the client ASKS the engine for -- which path a lone kana takes, which
voice a slot resolves to, what speed a stored rate becomes -- and that
every way the engine can fail arrives as TTSFailed. The MP3 encoder is
the real one.
"""
import io
import json
import math
import wave
from array import array
from urllib.parse import parse_qs

import httpx
import pytest

import study.voice_engine as engine

SPEAKERS = [
    {"name": "女声1", "styles": [{"name": "ノーマル", "id": 10005, "type": "talk"}]},
    {"name": "女声2", "styles": [{"name": "ノーマル", "id": 10007, "type": "talk"}]},
    {"name": "女声6", "styles": [{"name": "ノーマル", "id": 10006, "type": "talk"}]},
    {"name": "男声1", "styles": [{"name": "ノーマル", "id": 10001, "type": "talk"},
                                 {"name": "ささやき", "id": 10009, "type": "talk"}]},
]


def wav(seconds=0.3, rate=24000, channels=1, amplitude=8000) -> bytes:
    frames = array("h", (int(amplitude * math.sin(2 * math.pi * 440 * i / rate))
                         for i in range(round(seconds * rate)) for _c in range(channels)))
    out = io.BytesIO()
    with wave.open(out, "wb") as w:
        w.setnchannels(channels)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(frames.tobytes())
    return out.getvalue()


class FakeEngine:
    """Answers the five endpoints the client uses, and remembers what it
    was asked."""

    def __init__(self):
        self.calls: list[tuple[str, dict, object]] = []
        self.refuse_notation = False
        self.synthesis = None           # override the WAV /synthesis answers with
        self.failures: list = []        # exceptions or status codes to answer with first
        self.audio_phrases: list = []   # the accent phrases /audio_query answers with
        self.phrases_of: dict = {}      # the same, for one text

    def __call__(self, request: httpx.Request) -> httpx.Response:
        params = {k: v[0] for k, v in parse_qs(request.url.query.decode()).items()}
        body = json.loads(request.content) if request.content else None
        self.calls.append((request.url.path, params, body))
        if self.failures:
            failure = self.failures.pop(0)
            if isinstance(failure, Exception):
                raise failure
            return httpx.Response(failure, text="boom")
        path = request.url.path
        if path == "/version":
            return httpx.Response(200, json="0.23.0")
        if path == "/speakers":
            return httpx.Response(200, json=SPEAKERS)
        if path == "/audio_query":
            return httpx.Response(200, json={**engine._QUERY_DEFAULTS, "accent_phrases": self.phrases_of.get(params["text"], self.audio_phrases),
                                             "kana": params["text"]})
        if path == "/mora_data":
            return httpx.Response(200, json=[{**phrase, "moras": [{**m, "pitch": 5.5} for m in phrase["moras"]]} for phrase in body])
        if path == "/accent_phrases":
            if self.refuse_notation:
                return httpx.Response(400, json={"detail": "unknown text"})
            moras = [{"text": "ハ", "vowel": "a", "vowel_length": 0.1, "pitch": 5.4},
                     {"text": "ア", "vowel": "a", "vowel_length": 0.1, "pitch": 5.0}]
            return httpx.Response(200, json=[{"moras": moras, "accent": 1}])
        if path == "/synthesis":
            data = self.synthesis if self.synthesis is not None else wav(rate=body["outputSamplingRate"])
            return httpx.Response(200, content=data, headers={"content-type": "audio/wav"})
        return httpx.Response(404)

    def paths(self) -> list[str]:
        return [path for path, _params, _body in self.calls]


@pytest.fixture
def fake(monkeypatch):
    fake = FakeEngine()
    monkeypatch.setenv("VOICEVOX_URL", "voicevox-nemo:50121")
    monkeypatch.delenv("TTS_VOICES", raising=False)
    monkeypatch.setattr(engine, "_make_client",
                        lambda url: httpx.Client(base_url=url, transport=httpx.MockTransport(fake)))
    monkeypatch.setattr(engine, "_RETRY_BACKOFF_S", (0, 0))
    engine.reset()
    yield fake
    engine.reset()


# ── Configuration ────────────────────────────────────────────────

def test_a_bare_hostport_gets_a_scheme(monkeypatch):
    # render.yaml's fromService hostport is host:port, no scheme.
    monkeypatch.setenv("VOICEVOX_URL", "voicevox-nemo-ab1c:50121")
    assert engine.base_url() == "http://voicevox-nemo-ab1c:50121"
    monkeypatch.setenv("VOICEVOX_URL", "https://tts.example/")
    assert engine.base_url() == "https://tts.example"


def test_without_an_engine_nothing_is_attempted(monkeypatch):
    monkeypatch.delenv("VOICEVOX_URL", raising=False)
    called = []
    monkeypatch.setattr(engine, "_make_client", lambda url: called.append(url))
    engine.reset()
    assert engine.configured() is False
    assert engine.ready() is False
    with pytest.raises(engine.TTSFailed):
        engine.say("まいげつ", 10005)
    assert called == []


def test_voices_default_and_override(monkeypatch):
    monkeypatch.delenv("TTS_VOICES", raising=False)
    assert engine.voices() == engine.DEFAULT_VOICES
    monkeypatch.setenv("TTS_VOICES", "男声1, 女声2")
    assert engine.voices() == ("男声1", "女声2")


# ── Voices ───────────────────────────────────────────────────────

def test_voices_are_resolved_by_name_once(fake):
    assert engine.style_named("女声1") == 10005
    assert engine.style_named("男声1/ささやき") == 10009
    assert engine.style_for_slot(2) == 10001          # DEFAULT_VOICES[2] is 男声1
    assert fake.paths().count("/speakers") == 1


def test_the_default_slots_are_the_owners_choice(fake):
    # Plan 121b: 女声6 reads and is A, 男声1 is B, 女声1 narrates exams.
    assert [engine.style_for_slot(slot) for slot in range(4)] == [10006, 10006, 10001, 10005]


def test_a_voice_brings_its_tempo_to_whichever_slot_it_takes(monkeypatch):
    monkeypatch.delenv("TTS_VOICES", raising=False)
    assert [engine.tempo_for_slot(slot) for slot in range(4)] == [1.0, 1.0, 0.9, 1.0]
    monkeypatch.setenv("TTS_VOICES", "男声1/ノーマル,女声6")
    assert engine.tempo_for_slot(0) == 0.9
    assert engine.tempo_for_slot(1) == 1.0


def test_an_unknown_voice_names_the_ones_there_are(fake):
    # The website calls them 女性1-6; the engine says 女声. The error has
    # to make that mistake obvious.
    with pytest.raises(engine.TTSFailed, match="女声1, 女声2, 女声6, 男声1"):
        engine.style_named("女性1")


# ── Speed ────────────────────────────────────────────────────────

def test_a_stored_rate_becomes_a_speed_scale():
    assert engine.speed_scale("") == 1.0
    assert engine.speed_scale("-10%") == pytest.approx(0.9)
    assert engine.speed_scale("+20%") == pytest.approx(1.2)
    for bad in ("fast", "-10", "-60%", "+150%"):
        with pytest.raises(ValueError):
            engine.speed_scale(bad)


# ── Kana ─────────────────────────────────────────────────────────

@pytest.mark.parametrize("text, notation", [
    ("は", "ハ'"), ("へ", "ヘ'"), ("を", "ヲ'"), ("ん", "ン'"), ("きゃ", "キャ'"),
    ("ウォ", "ウォ'"), ("ゔ", "ヴ'"), ("ド", "ド'"), ("ぢ", "ヂ'"), (" あ ", "ア'"),
])
def test_one_kana_is_spoken_by_its_notation(text, notation):
    assert engine.lone_kana_notation(text) == notation


@pytest.mark.parametrize("text", [
    "まいげつ", "こんにちは", "っ", "ゃ", "ー", "ああ", "アー", "ゐ", "a", "", "は。", None,
])
def test_anything_else_is_read_as_text(text):
    assert engine.lone_kana_notation(text) is None


def test_a_lone_kana_never_goes_through_text_analysis(fake):
    # Read as text, は is the topic particle: "wa".
    pcm = engine.say("は", 10005)
    assert "/audio_query" not in fake.paths()
    path, params, _body = next(c for c in fake.calls if c[0] == "/accent_phrases")
    assert params == {"text": "ハ'", "speaker": "10005", "is_kana": "true"}
    synthesis = next(c for c in fake.calls if c[0] == "/synthesis")
    assert synthesis[2]["kana"] == "ハ'"
    # Held, so a syllable on its own is not clipped.
    assert synthesis[2]["accent_phrases"][-1]["moras"][-1]["vowel_length"] >= engine.LONE_KANA_HOLD_S
    assert pcm.rate == engine.DIALOGUE_RATE and pcm.frames


def test_a_notation_the_engine_refuses_is_read_as_text_instead(fake):
    fake.refuse_notation = True
    engine.say("は", 10005)
    assert fake.paths()[-1] == "/synthesis" and "/audio_query" in fake.paths()


def test_a_word_is_read_as_text_at_the_asked_speed(fake):
    fake.audio_phrases = _said("マイゲツ", 1)
    engine.say("まいげつ", 10005, speed=engine.speed_scale("-10%"))
    assert "/accent_phrases" not in fake.paths()
    _path, _params, query = fake.calls[-1]
    assert query["speedScale"] == pytest.approx(0.9)
    assert query["outputSamplingRate"] == engine.DIALOGUE_RATE
    assert query["outputStereo"] is False


@pytest.mark.parametrize("text, heard, second, consonant", [("はち", "ワ", "チ", "w"), ("へや", "エ", "ヤ", None)])
def test_a_word_beginning_with_ha_or_he_is_not_read_as_the_particle(fake, text, heard, second, consonant):
    phrase = {"moras": [{"text": heard, "consonant": consonant, "consonant_length": 0.05 if consonant else None,
                         "vowel": "a", "vowel_length": 0.1, "pitch": 5.0},
                        {"text": second, "consonant": "ch", "consonant_length": 0.05, "vowel": "i",
                         "vowel_length": 0.1, "pitch": 5.2}], "accent": 1}
    fake.audio_phrases = [phrase]
    engine.say(text, 10005)
    first = fake.calls[-1][2]["accent_phrases"][0]["moras"][0]
    assert (first["text"], first["consonant"]) == (text[0].translate(str.maketrans("はへ", "ハヘ")), "h")
    assert first["consonant_length"] > 0


def test_a_particle_read_inside_a_word_is_left_alone(fake):
    fake.audio_phrases = _said("コンニチワ", 5)
    engine.say("こんにちは", 10005)
    assert fake.calls[-1][2]["accent_phrases"][0]["moras"][4]["text"] == "ワ"
    assert "/accent_phrases" not in fake.paths()


# A word's accent is its dictionary entry's, which its kanji names and
# its kana does not (plan 358): はし was said as 箸 on the card of 橋.
def _said(moras: str, accent: int) -> list:
    return [{"moras": [{"text": m, "vowel": "a", "vowel_length": 0.1, "pitch": 5.0} for m in moras], "accent": accent}]


def test_a_word_is_said_with_the_accent_of_its_kanji(fake):
    fake.phrases_of = {"はし": _said("ハシ", 1), "橋": _said("ハシ", 2)}
    engine.say("はし", 10005, written="橋")
    assert fake.calls[-1][2]["accent_phrases"][0]["accent"] == 2
    engine.say("はし", 10005)
    assert fake.calls[-1][2]["accent_phrases"][0]["accent"] == 1


def test_the_kanji_never_changes_the_reading(fake):
    # 家 is いえ to the engine; the card teaches うち.
    fake.phrases_of = {"うち": _said("ウチ", 2), "家": _said("イエ", 2)}
    engine.say("うち", 10005, written="家")
    assert [m["text"] for m in fake.calls[-1][2]["accent_phrases"][0]["moras"]] == ["ウ", "チ"]


def test_a_word_the_engine_misreads_is_spelled_out(fake):
    # さつ came back as サッ on the card of 冊, from its kana and its kanji
    # alike (plan 376; spoken.word_right, tests/test_spoken.py).
    fake.audio_phrases = _said("サッ", 1)
    engine.say("さつ", 10005, written="冊")
    path, params, _body = next(c for c in fake.calls if c[0] == "/accent_phrases")
    assert params == {"text": "サ'ツ", "speaker": "10005", "is_kana": "true"}
    assert fake.paths()[-1] == "/synthesis"


def test_a_lone_kana_is_named_whatever_its_kanji(fake):
    engine.say("き", 10005, written="木")
    assert "/audio_query" not in fake.paths()


# 何 before the copula, a quote, の or な is なん, which Open JTalk reads
# なに; each line here is one the app says, and the engine said it なに
# until it was handed ナン (voice_engine.read_nan).
@pytest.mark.parametrize("text, asked", [
    ("それは何ですか。", "それはナンですか。"),
    ("はい、何でしょうか。", "はい、ナンでしょうか。"),
    ("原因は何だったんですか。", "原因はナンだったんですか。"),
    ("アナウンスは何て言ってた？", "アナウンスはナンて言ってた？"),
    ("あの人は何と言いましたか。", "あの人はナンと言いましたか。"),
    ("何とか彼を助けられないものか。", "ナンとか彼を助けられないものか。"),
    ("それ、何の本？", "それ、ナンの本？"),
    ("ご用があれば、何なりとお申しつけください。", "ご用があれば、ナンなりとお申しつけください。"),
    ("兄は何でも食べます。", "兄はナンでも食べます。"),
    ("理由が何であれ、暴力は許されない。", "理由がナンであれ、暴力は許されない。"),
    ("おさらを何まい買いますか。", "おさらをナンまい買いますか。"),
])
def test_nan_is_handed_to_the_engine_as_nan(text, asked):
    assert engine.read_nan(text) == asked


# What the engine already reads right keeps its kanji: なに before a
# particle, a word of its own, a counter in kanji, 如何, and 何で, whose
# なんで / なにで only the sentence tells apart.
@pytest.mark.parametrize("text", [
    "何がほしいですか。", "何を食べますか。", "何か飲みますか。", "何もない。",
    "何にもまして大切なのは、健康だ。", "何一つ持ってこなかった。", "何やら話している。",
    "何気なく見た。", "何人いますか。", "何時ですか。", "何故ですか。",
    "何とぞご理解ください。", "何となく植えてみた。", "如何ですか。",
    "何で来ましたか。", "何でできていますか。", "何",
])
def test_what_the_engine_reads_right_keeps_its_kanji(text):
    assert engine.read_nan(text) == text


def test_a_line_is_asked_of_the_engine_with_nan(fake):
    engine.say("それは何ですか。", 10005)
    assert [params["text"] for path, params, _ in fake.calls if path == "/audio_query"] == ["それはナンですか。"]


def test_a_line_is_said_as_the_page_reads_it(fake):
    # The furigana over 日本 is にほん; the engine says ニッポン until it is
    # spelled out (study/spoken.py, plan 373, tests/test_spoken.py).
    fake.phrases_of = {"日本です。": _said("ニッポンデス", 3), "ニホンです。": _said("ニホンデス", 2)}
    engine.say("日本です。", 10005)
    assert [params["text"] for path, params, _ in fake.calls if path == "/audio_query"] == ["日本です。", "ニホンです。"]
    assert "".join(m["text"] for m in fake.calls[-1][2]["accent_phrases"][0]["moras"]) == "ニホンデス"
    assert "/mora_data" not in fake.paths()


def test_an_accent_moved_by_hand_has_its_pitches_asked_for(fake):
    # 雨 is あ＼め; アメ, however it is spelled, comes back as 飴.
    fake.phrases_of = {"雨だ。": _said("ウダ", 1), "アメだ。": _said("アメダ", 3)}
    engine.say("雨だ。", 10005)
    phrase = fake.calls[-1][2]["accent_phrases"][0]
    assert phrase["accent"] == 1
    assert "/mora_data" in fake.paths() and {m["pitch"] for m in phrase["moras"]} == {5.5}


def test_a_word_and_its_kanji_are_heard_as_the_engine_reads_them(fake):
    # The accent of a card's word is the one the engine gives its kanji
    # read alike (plan 358): にっぽん keeps 日本's, though a line would say
    # ニホン.
    fake.phrases_of = {"にっぽん": _said("ニッポン", 4), "日本": _said("ニッポン", 3)}
    engine.say("にっぽん", 10005, written="日本")
    assert fake.calls[-1][2]["accent_phrases"][0]["accent"] == 3


def test_a_voice_as_it_is_takes_no_tone(fake):
    engine.say("まいげつ", 10005)
    query = fake.calls[-1][2]
    assert (query["intonationScale"], query["pitchScale"], query["volumeScale"]) == (1.0, 0.0, 1.0)


@pytest.mark.parametrize("text", ["まいげつ", "は"])
def test_a_tone_livens_a_word_and_a_lone_kana_alike(fake, text):
    # The word echo's delivery (plan 232), by text and by notation.
    tone = {"intonationScale": 1.45, "pitchScale": 0.04, "volumeScale": 1.15}
    engine.say(text, 10005, tone=tone)
    query = fake.calls[-1][2]
    assert {k: query[k] for k in tone} == tone


def test_a_tone_the_engine_does_not_take_is_refused(fake):
    with pytest.raises(ValueError):
        engine.say("まいげつ", 10005, tone={"speedScale": 2.0})
    assert "/synthesis" not in fake.paths()


def test_level_pitch_holds_a_long_vowel_on_one_note(fake):
    engine.say_kana("ア'ア", 10005, level_pitch=True)
    moras = fake.calls[-1][2]["accent_phrases"][0]["moras"]
    assert {m["pitch"] for m in moras} == {5.4}


def test_the_kana_query_carries_every_field_the_engine_requires(fake):
    engine.say_kana("ハ'", 10005, sample_rate=48000, pad=0.08)
    query = fake.calls[-1][2]
    for field in ("accent_phrases", "speedScale", "pitchScale", "intonationScale", "volumeScale",
                  "prePhonemeLength", "postPhonemeLength", "outputSamplingRate", "outputStereo"):
        assert field in query
    assert query["outputSamplingRate"] == 48000
    assert query["prePhonemeLength"] == query["postPhonemeLength"] == 0.08


# ── Failure ──────────────────────────────────────────────────────

def test_a_dropped_connection_is_retried(fake):
    fake.failures = [httpx.ConnectError("refused"), 503]
    assert engine.say("まいげつ", 10005).frames


def test_an_engine_error_is_not_retried(fake):
    fake.failures = [500]
    with pytest.raises(engine.TTSFailed, match="500"):
        engine.say("まいげつ", 10005)
    assert fake.paths() == ["/audio_query"]


def test_an_engine_that_stays_down_fails_as_TTSFailed(fake):
    fake.failures = [httpx.ConnectError("refused")] * 3
    with pytest.raises(engine.TTSFailed, match="unreachable"):
        engine.say("まいげつ", 10005)


@pytest.mark.parametrize("answer", [
    wav(amplitude=0),                   # silence, cached for a year by /api/tts otherwise
    wav(channels=2),                    # not the shape asked for
    wav(rate=22050),
    b"not a wav at all",
])
def test_audio_that_is_not_a_clip_is_refused(fake, answer):
    fake.synthesis = answer
    with pytest.raises(engine.TTSFailed):
        engine.say("まいげつ", 10005)


def test_ready_asks_the_engine(fake):
    assert engine.ready() is True
    fake.failures = [httpx.ConnectError("refused")]
    assert engine.ready() is False


# ── Encoding ─────────────────────────────────────────────────────

def _pcm(seconds, rate):
    return engine.Pcm(array("h", (int(8000 * math.sin(i / 7)) for i in range(round(seconds * rate)))).tobytes(),
                      rate)


def test_a_dialogue_clip_is_a_constant_bitrate_mp3():
    info = engine.mp3_summary(engine.encode_mp3(_pcm(2.0, 24000)))
    assert (info["sample_rate"], info["channels"], info["kbps"]) == (24000, 1, [48])
    assert info["seconds"] == pytest.approx(2.0, abs=0.1)


def test_a_kana_clip_is_48k_at_96kbps():
    info = engine.mp3_summary(engine.encode_mp3(_pcm(0.4, 48000), kbps=96))
    assert (info["sample_rate"], info["channels"], info["kbps"]) == (48000, 1, [96])


def test_parts_are_joined_in_order_at_one_rate():
    joined = engine.join([_pcm(0.2, 24000), engine.silence(0.5, 24000), _pcm(0.3, 24000)])
    assert joined.seconds == pytest.approx(1.0)
    with pytest.raises(engine.TTSFailed):
        engine.join([_pcm(0.2, 24000), _pcm(0.2, 48000)])
