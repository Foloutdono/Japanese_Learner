"""
読 — the voice reads what the page prints (study/spoken.py, plan 373).

Against what the engine said, written down here: each line is asked for as
the app asks for it, and answered with the accent phrases VOICEVOX Nemo gave
it (' where the voice drops, _ after a phrase that never does). A question
that is not in the table fails the test, so a change that asks the engine
something new is seen, and its answer is written here from the engine.
"""
import re

import pytest

from study import morphology, spoken

pytestmark = pytest.mark.skipif(not morphology.MORPHOLOGY_AVAILABLE, reason="needs fugashi/unidic-lite")

_MORA = re.compile(r"[ァ-ヴー][ァィゥェォャュョヮ]?")

# {a line: (what the engine said of it, and of each spelling it was asked
# next; what the voice says)}
PUT_RIGHT = {
    # A name the furigana reads にほん.
    "日本に住んでいます。": ({
        "日本に住んでいます。": "ニッポ'ンニ ス'ンデ イマ'ス",
        "ニホンに住んでいます。": "ニホ'ンニ ス'ンデ イマ'ス",
    }, "ニホ'ンニ ス'ンデ イマ'ス"),
    # 言って read ゲンッテ, and spelled 行って: in kana it broke いちど in two.
    "ごめん、もういちど言って。": ({
        "ごめん、もういちど言って。": "ゴメン_ モ'オ イチ_ ド'ゲンッテ",
        "ごめん、もういちど行って。": "ゴメン_ モ'オ イチ'ド イッテ_",
    }, "ゴメン_ モ'オ イチ'ド イッテ_"),
    # 雨 read ウ. Spelled out it comes back with 飴's melody, so its own is
    # given back to it.
    "毎日雨ばかりで、いやになります。": ({
        "毎日雨ばかりで、いやになります。": "マイニチ'ウバカリデ イヤ'ニ ナリマ'ス",
        "毎日アメばかりで、いやになります。": "マイニチ'アメバカリデ イヤ'ニ ナリマ'ス",
    }, "マイニチア'メバカリデ イヤ'ニ ナリマ'ス"),
    # 入れる, "to go in", that the page reads はいれる.
    "この切符で二人入れるよ。": ({
        "この切符で二人入れるよ。": "コノ_ キップデ_ フタリ_ イレルヨ_",
        "この切符で二人這入れるよ。": "コノ_ キップデ_ フタリ_ ハイレ'ルヨ",
    }, "コノ_ キップデ_ フタリ_ ハイレ'ルヨ"),
    # A counter in kana, which the engine took for a word.
    "かばんの中に本が三さつあります。": ({
        "かばんの中に本が三さつあります。": "カバンノ_ ナ'カニ ホ'ンガ サン_ サ'ッ アリマ'ス",
        "かばんの中に本が3冊あります。": "カバンノ_ ナ'カニ ホ'ンガ サン'サツ アリマ'ス",
    }, "カバンノ_ ナ'カニ ホ'ンガ サン'サツ アリマ'ス"),
    # The particle は said ハ inside かれは.
    "かれは、ふかい悲しみにくれていました。": ({
        "かれは、ふかい悲しみにくれていました。": "カレハ_ フカ'イ カナシミニ_ クレテ_ イマ'シタ",
        "彼は、ふかい悲しみにくれていました。": "カ'レワ フカ'イ カナシミニ_ クレテ_ イマ'シタ",
    }, "カ'レワ フカ'イ カナシミニ_ クレテ_ イマ'シタ"),
    # The particle は taken for the head of 入りません: no new question, the
    # sound is put right where it is and closes ねぎ's phrase.
    "いいえ、ねぎはいりません。": ({
        "いいえ、ねぎはいりません。": "イイエ_ ネ'ギ ハイリマセ'ン",
    }, "イイエ_ ネ'ギワ イリマセ'ン"),
    # A short word in kana broken in two, with every sound right (plan 376).
    "まどのそばです。": ({
        "まどのそばです。": "マ_ ド'ノ ソ'バデス",
        "マドのそばです。": "マ'ドノ ソ'バデス",
    }, "マ'ドノ ソ'バデス"),
    "今日のよるとどきます。": ({
        "今日のよるとどきます。": "キョ'オノ ヨルト_ ドキマ'ス",
        "今日のよるトドキます。": "キョ'オノ ヨル_ トド'キマス",
    }, "キョ'オノ ヨル_ トド'キマス"),
    # A long オ said as it is written: put right in place, nothing asked.
    "ぼうしを買いました。": ({
        "ぼうしを買いました。": "ボウシオ_ カイマ'シタ",
    }, "ボオシオ_ カイマ'シタ"),
    # A word that came out in two pieces is one again.
    "何色がいいですか。": ({
        "何色がいいですか。": "ナンショクガ_ イ'イデスカ",
        "ナニイロがいいですか。": "ナ_ ニイロガ_ イ'イデスカ",
        "なにいろがいいですか。": "ナ_ ニイロガ_ イ'イデスカ",
    }, "ナニイロガ_ イ'イデスカ"),
    # A word that ran into the one before it opens its own phrase.
    "犬が私の後をついてきた。": ({
        "犬が私の後をついてきた。": "イヌ'ガ ワタシノ'ゴオ ツ'イテ キ'タ",
        "犬が私のアトをついてきた。": "イヌ'ガ ワタシノ_ ア'トオ ツ'イテ キ'タ",
    }, "イヌ'ガ ワタシノ_ ア'トオ ツ'イテ キ'タ"),
}

# What the engine says as the page reads it, or that no page says one way:
# asked once, and left alone.
LEFT_ALONE = {
    # A particle, which the tagger took for a word's head (でかい, いく, はまる).
    "自分でかいさつに入れてごらん。": "ジブンデ_ カイサツニ_ イレテ_ ゴラン_",
    # A verb's own う, and one that begins a word: no long オ.
    "そのうち思うだろう。": "ソノウチ_ オモ'ウダロオ",
    "日本橋はどこですか。": "ニホンバシワ_ ド'コデスカ",
    # The は of 走って and of はしっぽ: a letter, and a particle, where the
    # tagger cut the line the other way.
    "駅まではしって行きました。": "エ'キマデ ハシ'ッテ イキマ'シタ",
    "今日はこんでいますよ。": "キョ'オワ コ'ンデ イマ'スヨ",
    # A figure is said digit by digit, whatever the page's furigana.
    "その番号は3051です。": "ソノ_ バンゴ'オワ サンゼ'ロ ゴオイ'チデス",
    # The particle へ, and long vowels as they sound.
    "学校へ行きます。": "ガッコオエ_ イキマ'ス",
    # A word's reading, with no line around it, says its letters.
    "はは": "ハ'ハ",
    "いろは": "イロハ_",
}


def said(notation: str) -> dict:
    """An audio query of these accent phrases."""
    phrases = []
    for word in notation.split():
        moras = _MORA.findall(word)
        phrases.append({"moras": [{"text": m, "consonant": None, "consonant_length": None} for m in moras],
                        "accent": len(_MORA.findall(word.split("'")[0])) if "'" in word else len(moras),
                        "pause_mora": None, "is_interrogative": False})
    return {"accent_phrases": phrases}


def notation(query: dict) -> str:
    out = []
    for phrase in query["accent_phrases"]:
        moras, accent = [m["text"] for m in phrase["moras"]], phrase["accent"]
        out.append("".join(moras[:accent]) + ("'" + "".join(moras[accent:]) if accent < len(moras) else "_"))
    return " ".join(out)


@pytest.mark.parametrize("line", PUT_RIGHT)
def test_a_line_is_said_as_the_page_reads_it(line):
    answers, wanted = PUT_RIGHT[line]
    asked = []

    def ask(text):
        asked.append(text)
        return said(answers[text])

    query, moved = spoken.put_right(line, said(answers[line]), ask)
    assert notation(query) == wanted
    # Every question written here is one it asks, and no more.
    assert asked == [text for text in answers if text != line]
    # The pitches are asked for again wherever the phrases are not the
    # engine's own any more.
    assert moved == (wanted not in answers.values())


@pytest.mark.parametrize("line", LEFT_ALONE)
def test_a_line_said_right_is_asked_for_once(line):
    def ask(text):
        raise AssertionError(f"asked again: {text}")

    query, moved = spoken.put_right(line, said(LEFT_ALONE[line]), ask)
    assert (notation(query), moved) == (LEFT_ALONE[line], False)


def test_the_closest_reading_is_kept_when_none_is_right():
    # An engine that says 日本 one way, however it is spelled.
    line = "日本に住んでいます。"
    query, moved = spoken.put_right(line, said("ニッポ'ンニ ス'ンデ イマ'ス"), lambda text: said("ニッポ'ンニ ス'ンデ イマ'ス"))
    assert (notation(query), moved) == ("ニッポ'ンニ ス'ンデ イマ'ス", False)


def test_a_bank_written_by_hand_is_said_as_its_kana():
    # The page of a dictation or a conversation line prints the bank's own
    # kana, whatever the reader would say.
    line, kana = next((line, kana) for line, kana in spoken._by_hand().items() if "日本" in line and "にほん" in kana)
    assert "にほん" in "".join(w.kana for w in spoken.words(line))


@pytest.mark.parametrize("line, kana", [
    ("今晩は、田中さん。", ["こんばんわ", "、", "たなか", "さん", "。"]),
    ("海へ行く。", ["うみ", "え", "いく", "。"]),
])
def test_the_particles_are_read_as_they_are_said(line, kana):
    assert [w.kana for w in spoken.words(line)] == kana


def test_every_accent_and_spelling_is_of_the_word_it_is_filed_under():
    # A line of either table is found by the kanji and the page's reading:
    # an accent past the end of its word would fall in the next.
    for (_, kana), accent in spoken._ACCENT.items():
        assert 0 <= accent <= len(spoken.sounds_of(kana)), kana
    for (known, kana), spelling in spoken._KNOWN_AS.items():
        assert spelling != known, known
        assert known == kana or not re.search(r"[ァ-ヴ㐀-鿿]", kana), known


# ── A word on its own (plan 376) ─────────────────────────────────

# {(reading, written): (what the engine said to each question, in the order
# asked; the notation the word is said by, None where an answer says it)}
WORDS = {
    # The ツ swallowed, the bug that was reported: さつ said サッ.
    ("さつ", "冊"): ({"冊": "サツ_"}, None),
    ("しゅつ", None): ({"しゅつ": "シュッ_", "シュツ": "シュッ_"}, "シュツ'"),
    # Its う read as a long vowel's.
    ("つかう", "使う"): ({"使う": "ツカウ_"}, None),
    ("つかう", None): ({"つかう": "ツカ'ア", "ツカウ": "ツカ'ア"}, "ツカ'ウ"),
    ("はは", "母"): ({"母": "ハ'ハ"}, None),
    ("しはい", "支配"): ({"支配": "シ'ハイ"}, None),
    # エイ is エエ said: the kanji's accent is the word's (plan 358).
    ("がくせい", "学生"): ({"学生": "ガクセエ_"}, None),
    # The kanji is another word to the engine, and the kana one of another
    # melody: 札 ふだ drops nowhere.
    ("うち", "家"): ({"家": "イエ_", "うち": "ウチ_"}, None),
    ("ふだ", "札"): ({"札": "サツ_", "ふだ": "フ'ダ"}, "フダ'"),
    # A long オ said オ-ウ, where 小売 has a う of its own.
    ("キョウ", None): ({"キョウ": "キョ'ウ", "きょう": "キョ'オ"}, None),
    ("ほんとう", None): ({"ほんとう": "ホント'ウ", "ホントウ": "ホ'ン ト'オ"}, "ホントオ'"),
    ("ぎょう", "行"): ({"行": "クダリ_", "ぎょう": "ギョ'ウ", "ギョウ": "ギョ'ウ"}, "ギョ'オ"),
    ("こうり", "小売"): ({"小売": "コウリ_"}, None),
    ("おもう", "思う"): ({"思う": "オモ'ウ"}, None),
    # Cut in two, a short word is one again.
    ("におう", None): ({"におう": "ニ' オウ_", "ニオウ": "ニ'オオ"}, "ニオウ'"),
    # は is the particle where the word has it so, and only there.
    ("こんにちは", None): ({"こんにちは": "コンニチワ_"}, None),
    ("じつりょくは", "実力派"): ({"実力派": "ジツリョクハ_"}, None),
    ("ばいおりん", "ヴァイオリン"): ({"ヴァイオリン": "バイオリン_"}, None),
}


@pytest.mark.parametrize("word", WORDS)
def test_a_word_is_said_as_its_card_reads_it(word):
    answers, wanted = WORDS[word]
    asked = []

    def ask(text):
        asked.append(text)
        return said(answers[text])

    query, spelled = spoken.word_right(*word, ask)
    assert (asked, spelled) == (list(answers), wanted)
    if wanted is None:
        assert notation(query) == answers[asked[-1]]


def test_an_accent_of_a_word_alone_falls_inside_it():
    for (_, kana), accent in spoken._ACCENT_ALONE.items():
        assert 0 <= accent <= len(spoken.sounds_of(kana)), kana


def test_a_reading_is_a_word_and_a_sentence_a_line():
    assert not any(spoken.is_line(text) for text in ("さつ", "こんにちは", "ヴァイオリン"))
    assert spoken.is_line("日本です。")
