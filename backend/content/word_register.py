"""
The register a card expects, where its face alone cannot say (plan 377).

明日 is two cards, あした and あす: the same written word, the same
meaning, and only the register between them. Bare on a flashcard, nothing
says which reading is asked, so each card of such a set names its own and
the card prints it on its question, in both directions.

Only the sets whose meaning is the same and whose register differs are
here. Two readings told apart by their meaning (辛い からい / つらい, 金
かね / きん) are another question, and so are two that no register
separates (頬 ほほ / ほお): a register is said only where it is true,
never to number two cards. A third card of the same face that is neither
(一日 ついたち, a date; 後 ご, a suffix) stays unmarked.

Keyed "kanji::kana" like the deck: a card's rename moves its key here too
(tests/test_word_register.py).
"""

NEUTRAL, CASUAL, FORMAL, LITERARY, HUMBLE = (
    "neutral", "casual", "formal", "literary", "humble")

# Mirrored by the locales' `cardRegister` (the same test holds them equal).
REGISTERS = (NEUTRAL, CASUAL, FORMAL, LITERARY, HUMBLE)

# face -> {reading: register}
_FACES: dict[str, dict[str, str]] = {
    # Days and years: the everyday word, and the one of a speech or a letter.
    "明日":   {"あした": NEUTRAL, "あす": FORMAL},
    "明後日": {"あさって": NEUTRAL, "みょうごにち": FORMAL},
    "一昨日": {"おととい": NEUTRAL, "いっさくじつ": FORMAL},
    "一昨年": {"おととし": NEUTRAL, "いっさくねん": FORMAL},
    "今日":   {"きょう": NEUTRAL, "こんにち": FORMAL},
    "一日":   {"いちにち": NEUTRAL, "いちじつ": FORMAL},
    "後":     {"あと": NEUTRAL, "のち": FORMAL},
    # Said among friends.
    "私":     {"わたし": NEUTRAL, "あたし": CASUAL},
    "本当":   {"ほんとう": NEUTRAL, "ほんと": CASUAL},
    "言う":   {"いう": NEUTRAL, "ゆう": CASUAL},
    "打つ":   {"うつ": NEUTRAL, "ぶつ": CASUAL},
    # The speaker lowers themselves.
    "居る":   {"いる": NEUTRAL, "おる": HUMBLE},
    # The formal or technical word beside the everyday one.
    "他":     {"ほか": NEUTRAL, "た": FORMAL},
    "暇":     {"ひま": NEUTRAL, "いとま": FORMAL},
    "梅雨":   {"つゆ": NEUTRAL, "ばいう": FORMAL},
    "火傷":   {"やけど": NEUTRAL, "かしょう": FORMAL},
    # Read in a poem, a novel or a set phrase.
    "行く":   {"いく": NEUTRAL, "ゆく": LITERARY},
    "来る":   {"くる": NEUTRAL, "きたる": LITERARY},
    "得る":   {"える": NEUTRAL, "うる": LITERARY},
    "怒る":   {"おこる": NEUTRAL, "いかる": LITERARY},
    "夜":     {"よる": NEUTRAL, "よ": LITERARY},
    "魚":     {"さかな": NEUTRAL, "うお": LITERARY},
    "東":     {"ひがし": NEUTRAL, "あずま": LITERARY},
    "面":     {"めん": NEUTRAL, "おも": LITERARY},
    "基":     {"もと": NEUTRAL, "もとい": LITERARY},
    "灯":     {"ひ": NEUTRAL, "ともしび": LITERARY},
    "雷":     {"かみなり": NEUTRAL, "いかずち": LITERARY},
    "銅":     {"どう": NEUTRAL, "あかがね": LITERARY},
    "園":     {"えん": NEUTRAL, "その": LITERARY},
}

WORD_REGISTER: dict[str, str] = {
    f"{kanji}::{kana}": register
    for kanji, readings in _FACES.items()
    for kana, register in readings.items()
}


def registers_of(entry: dict) -> list[str] | None:
    """The registers of the face this entry's card shares, the everyday
    one first, for the card to show which of them it asks; None where the
    card names none."""
    if register_of(entry) is None:
        return None
    return list(_FACES[entry["kanji"]].values())


def register_of(entry: dict) -> str | None:
    """The register the card of this deck entry names, or None."""
    return WORD_REGISTER.get(f"{entry.get('kanji', '')}::{entry.get('kana', '')}")
