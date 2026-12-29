"""
読 — the voice reads what the page prints (plan 373).

A line has one reading, the page's: its furigana, which is the hand's where
a bank writes the kana itself (会話, 書取) and the app's own reader's
everywhere else (study/furigana.align_sentence). The voice engine reads the
line again on its own, through Open JTalk, and of the 31,587 lines the app
says it said some 1,240 otherwise: 日本 as ニッポン under にほん, 言って as ゲンッテ,
五人なら入れますよ as イレマスヨ, 毎日雨ばかり as マイニチウバカリ, ねぎはいりません
as ネギハイリマセン.

So the engine is asked for its reading first, as it always was, and its
sounds are held against the page's. Where they agree, which is nearly
always, nothing more happens. Where they do not, only the words it misread
are spelled out for it -- in the spelling its dictionary knows the word by
(_KNOWN_AS), a number in figures, else in kana -- and it is asked again.
What it says then is kept only where it is closer to the page.

Two faults leave every sound where it should be and are put right all the
same (plan 376): a long オ said オ-ウ (ぼうし, キョウ: held_at), and a short word
in kana broken in two (まど said マ・ド: _broken).

A word spelled out has to keep its melody as well as its sounds, or 雨 comes
back as 飴: _KNOWN_AS is chosen for the accent the engine gives the
spelling, _ACCENT has the accent of the words no spelling gives it to, and
a word stays in one accent phrase, opening it where it did (_phrased).

What is never spelled out: a figure or a Latin letter (3051 is said digit by
digit, and M is エム), a mark. A long vowel and いう said ユウ are the same
sound, not a misreading (said_as).

Nothing here speaks to the engine: voice_engine._query hands in the
question to ask, and tests/test_spoken.py answers it from what the engine
said. A change here changes what the voice says, so it bumps READING_REV
and runs scripts/respoken.py, which finds the clips it moves.
"""
import re
from dataclasses import dataclass
from functools import lru_cache

# What the voice makes of a line, as VOICE_REV (voice_engine) is the voice it
# is said in. A clip of a line it says otherwise is made again
# (exam_tts.is_current, over datas/voice/respoken.json), and the browser's
# copies go with it (SAID_REV in lib/audio/speech.js).
READING_REV = "yomi2"

_MARKS = re.compile(r"[~＝、。，．・…〜～？！?!「」『』（）()\s―—–:：“”\"'&＆/／+＋%％]")
_SOUND = re.compile(r".[ぁぃぅぇぉゃゅょゎァィゥェォャュョヮ]?")
_KANJI = re.compile(r"[㐀-鿿豈-﫿々〆ヶ]")
_KANA = re.compile(r"[ぁ-ゖァ-ヺー]")

# What a kana is said as, where it is not said as itself.
_AS_SAID = {"を": "オ", "ヲ": "オ", "ぢ": "ジ", "ヂ": "ジ", "づ": "ズ", "ヅ": "ズ", "ゐ": "イ", "ゑ": "エ"}
# は and へ are the letter or the particle: only the sentence says which.
_EITHER = {"は": "ワ", "へ": "エ"}
_ROWS = {
    "ア": "アカサタナハマヤラワガザダバパァャヮ", "イ": "イキシチニヒミリギジヂビピィ",
    "ウ": "ウクスツヌフムユルグズヅブプゥュヴ", "エ": "エケセテネヘメレゲゼデベペェ",
    "オ": "オコソトノホモヨロヲゴゾドボポォョ",
}
VOWEL = {kana: vowel for vowel, row in _ROWS.items() for kana in row}
_LARGE = dict(zip("ァィゥェォ", "アイウエオ"))
# ヴ is said as ブ, by the engine as by nearly everybody.
_AS_B = {"ヴァ": "バ", "ヴィ": "ビ", "ヴ": "ブ", "ヴェ": "ベ", "ヴォ": "ボ", "ヴュ": "ビュ"}


def to_katakana(text: str) -> str:
    return "".join(chr(ord(ch) + 0x60) if "ぁ" <= ch <= "ゖ" else ch for ch in text)


def sounds_of(kana: str) -> list[str]:
    """A reading cut into its sounds (モーラ): きっぷはもう is き っ ぷ は も
    う, and しゃ is one. A small vowel after its own is a sound held, not
    the end of one: まぁ is ま ぁ, where ファ is one."""
    return [part for sound in _SOUND.findall(_MARKS.sub("", kana)) for part in (
        list(sound) if len(sound) == 2 and VOWEL.get(to_katakana(sound[0])) == _LARGE.get(to_katakana(sound[1]))
        else [sound])]


def said_as(sound: str, before: str | None, after: str = "", *, loose: bool = False) -> set[str]:
    """Every way the engine may write what `sound` is said as, after a
    sound that ended on the vowel `before` and before the sound `after`;
    `loose`, for a reading that writes the particle は as は."""
    kata = to_katakana(sound)
    out = {kata, _AS_SAID.get(sound, kata), _LARGE.get(kata, kata), _AS_B.get(kata, kata)}
    if loose:
        out.add(_EITHER.get(sound, kata))
    if kata == "ー" and before:
        out = {before}
    # A long vowel: おう is said オオ, えい エエ.
    if kata == "ウ" and before == "オ":
        out.add("オ")
    if kata == "イ" and before == "エ":
        out.add("エ")
    # いう is said ユウ: どういう, そういえば is not.
    if kata == "イ" and to_katakana(after) == "ウ":
        out.add("ユ")
    return out


# An う after an オ in a word all in kana that holds it, whatever the word
# is: しょう, ほんとう, あのう.
_HELD = re.compile(r"(?<=[ょョ])[うウ]|(?<=ほんと)う|(?<=^あの)う$")
# ... and one that begins a word of its own: そのうち, こうり, うろうろ.
_BEGINS = re.compile(r"(?<=その)う|(?<=^こ)う(?=り$)|(?<=^うろ)う(?=ろ$)")


def held_at(kana: str, written: str | None, *, noun: bool = False) -> set[int]:
    """Which sounds of a reading are the う of a long オ, said オ: ボウシ is
    ボオシ and キョウ キョオ. The engine says one it does not know the word of
    as written, ウ after オ, which is what 思う and 小売 are said as: a verb's
    ending, and a う that begins the next kanji's reading. `noun`, for a
    word that is known to be no verb."""
    sounds = sounds_of(kana)
    long = {i for i in range(1, len(sounds)) if sounds[i] in "うウ" and VOWEL.get(to_katakana(sounds[i - 1])[-1]) == "オ"}
    if not long:
        return set()
    # (a kanji's reading in katakana, キョウ; a loan is said as it is written)
    if not re.search(r"[ぁ-ゖ]", kana):
        return long if len(sounds) == 2 else set()
    at = [0]
    for sound in sounds:
        at.append(at[-1] + len(sound))
    if written and _KANJI.search(written):
        from study.furigana import align_deck

        inside, here, okurigana = set(), 0, set()
        for part in align_deck(written, kana):
            said = part.get("reading") or part["text"]
            if part.get("reading") and len(part["text"]) == 1:
                inside |= set(range(here + 1, here + len(said)))
            elif part.get("reading"):
                inside |= {here + m.start() for m in _HELD.finditer(said)}
            else:
                okurigana |= set(range(here + 1, here + len(said)))
            here += len(said)
        return {i for i in long if at[i] in inside or (noun and at[i] in okurigana)}
    if noun:
        begins = {m.start() for m in _BEGINS.finditer(kana)}
        return {i for i in long if at[i] not in begins}
    held = {m.start() for m in _HELD.finditer(kana)}
    return {i for i in long if at[i] in held}


def same_sounds(sounds: list[str], heard: list[str]) -> bool:
    """Whether the engine says these sounds, one for one: `sounds` as a
    bank writes them, particles は and へ included."""
    if len(sounds) != len(heard):
        return False
    before = None
    for i, (sound, said) in enumerate(zip(sounds, heard)):
        if said not in said_as(sound, before, sounds[i + 1] if i + 1 < len(sounds) else "", loose=True):
            return False
        before = VOWEL.get(said[-1])
    return True


# ── What the page prints ─────────────────────────────────────────

@dataclass(frozen=True)
class Word:
    """A word of the line: as written, as it is read (わ for the particle
    は), where it is, and its kind."""

    text: str
    kana: str
    start: int
    pos: str
    either: bool = False    # its first letter, は, may be the particle's

    @property
    def spelled(self) -> bool:
        """Whether it is one the engine can be told: it has a kanji."""
        return bool(_KANJI.search(self.text)) and not _MARKS.search(self.kana)

    @property
    def open(self) -> bool:
        """Whether the page does not say how it is read, or says it one
        way of several: a figure, a Latin letter."""
        return not _KANJI.search(self.text) and any(c.isalnum() and not _KANA.match(c) for c in self.text)


@lru_cache(maxsize=1)
def _by_hand() -> dict[str, str]:
    """{line: its kana} for the banks whose kana a person wrote, which is
    what their screens print over the line."""
    from content.listening_clips import all_clips
    from study import conversation

    out = {row["jp"]: row["kana"] for row in all_clips()}

    def add(node) -> None:
        if isinstance(node, dict):
            if isinstance(node.get("jp"), str) and isinstance(node.get("kana"), str):
                out[node["jp"]] = node["kana"]
            for value in node.values():
                add(value)
        elif isinstance(node, list):
            for value in node:
                add(value)

    add(conversation.bank())
    return out


def words(text: str) -> list[Word]:
    """The words of `text`, each as the page reads it; none where its
    characters are not the page's one for one."""
    from study.furigana import align_deck, align_sentence
    from study.morphology import tokenize

    kana = _by_hand().get(text)
    parts = align_deck(text, kana) if kana else align_sentence(text)
    at, said, inside = 0, {}, set()
    for part in parts:
        here = []
        for c in part["text"]:
            at = text.find(c, at)        # (the tagger drops a space)
            if at < 0:
                return []
            here.append(at)
            at += 1
        if part.get("reading"):
            said.update({here[0]: part["reading"]} | dict.fromkeys(here[1:], ""))
            inside.update(range(here[0] + 1, here[-1] + 1))
        else:
            said.update(zip(here, part["text"]))
    out, open_from = [], None
    tokens = tokenize(text)
    for n, m in enumerate(tokens):
        start = m.start if open_from is None else open_from
        if m.end in inside:
            open_from = start            # a reading that runs over two tokens is one word's
            continue
        open_from = None
        kana = "".join(said.get(k, "") for k in range(start, m.end))
        either = False
        if kana == m.surface and len(m.reading) == len(kana):
            # は and へ as they are said.
            kana = "".join(said if said in "わえ" and c in _EITHER else c for c, said in zip(kana, m.reading))
            # 今日はこんで is 今日 + は as easily as it is はこんで.
            either = len(kana) > 1 and kana[0] == "は" and bool(out) and out[-1].pos in ("noun", "pronoun")
            # 何時にはいしゃへ (歯医者), 駅まではしって (走って), which the page
            # leaves in kana and the tagger cut after は.
            if m.surface == "は" and n + 1 < len(tokens) and tokens[n + 1].surface in ("いしゃ", "しっ"):
                kana, either = "は", True
        elif m.surface[-1:] == "は" and len(kana) > 1:
            kana = kana[:-1] + "わ"           # 今晩は, 延いては
        out.append(Word(text[start:m.end], kana, start, m.pos, either))
    return out


# ── What the engine said ─────────────────────────────────────────

_OPEN = "*"


@dataclass(frozen=True)
class _Heard:
    """A reading of the line held against the page's: how many sounds it
    is off by, the words it is off in, those a sound too many may belong
    to instead, and where among its sounds each word is said."""

    cost: int
    off: tuple[int, ...]
    beside: tuple[int, ...]
    where: dict[int, tuple[int, int]]
    # は said ワ, or the particle ハ: among the sounds, the page's, whose word.
    letters: tuple[tuple[int, str, int], ...] = ()


def _listen(line: list[Word], heard: list[str]) -> _Heard:
    """A figure the page reads as a number and the engine digit by digit,
    or a Latin letter, may be said any way."""
    ours: list[tuple[str, int]] = []
    for k, w in enumerate(line):
        ours += [(_OPEN, k)] if w.open else [(s, k) for s in sounds_of(w.kana)]
    n, m = len(ours), len(heard)

    @lru_cache(maxsize=None)
    def same(i: int, j: int) -> bool:
        before = VOWEL.get(heard[j - 2][-1]) if j > 1 else None
        sound, k = ours[i - 1]
        either = line[k].either and (i == 1 or ours[i - 2][1] != k) and not _as_known(line, k)
        return heard[j - 1] in said_as(sound, before, ours[i][0] if i < n else "", loose=either)

    if n == m and all(ours[i - 1][0] != _OPEN and same(i, i) for i in range(1, n + 1)):
        pairs = [(k, j) for j, (_, k) in enumerate(ours)]
        return _Heard(0, (), (), _spans(pairs))
    cost = [[0] * (m + 1) for _ in range(n + 1)]
    for j in range(1, m + 1):
        cost[0][j] = j
    for i in range(1, n + 1):
        any_way = ours[i - 1][0] == _OPEN
        cost[i][0] = cost[i - 1][0] + (not any_way)
        for j in range(1, m + 1):
            cost[i][j] = (min(cost[i - 1][j], cost[i][j - 1], cost[i - 1][j - 1]) if any_way else
                          min(cost[i - 1][j - 1] + (not same(i, j)), cost[i - 1][j] + 1, cost[i][j - 1] + 1))
    off: set[int] = set()
    beside: set[int] = set()
    pairs, letters = [], []
    i, j = n, m
    while i or j:
        here = cost[i][j]
        if i and ours[i - 1][0] == _OPEN:
            if j and here == cost[i][j - 1]:
                j -= 1
            elif j and here == cost[i - 1][j - 1]:
                i, j = i - 1, j - 1
            else:
                i -= 1
        elif i and j and here == cost[i - 1][j - 1] + (not same(i, j)):
            if not same(i, j):
                if (ours[i - 1][0], heard[j - 1]) in _LETTERS:
                    letters.append((j - 1, *ours[i - 1]))
                else:
                    off.add(ours[i - 1][1])
            pairs.append((ours[i - 1][1], j - 1))
            i, j = i - 1, j - 1
        elif i and here == cost[i - 1][j] + 1:
            off.add(ours[i - 1][1])
            i -= 1
        else:
            off.add(ours[min(i, n - 1)][1])
            beside.add(ours[max(i - 1, 0)][1])
            j -= 1
    return _Heard(cost[n][m], tuple(sorted(off)), tuple(sorted(beside - off)), _spans(pairs), tuple(letters))


# A letter the engine took for the particle, or the particle for a letter,
# with the consonant the page's has.
_LETTERS = {("わ", "ハ"): ("ワ", "w", 0.05), ("は", "ワ"): ("ハ", "h", 0.07),
            ("え", "ヘ"): ("エ", None, None), ("へ", "エ"): ("ヘ", "h", 0.07)}


def _spans(pairs: list[tuple[int, int]]) -> dict[int, tuple[int, int]]:
    out: dict[int, tuple[int, int]] = {}
    for k, j in pairs:
        low, high = out.get(k, (j, j))
        out[k] = (min(low, j), max(high, j))
    return out


def moras_of(query: dict) -> list[str]:
    return [m.get("text") for p in query.get("accent_phrases") or [] for m in p.get("moras") or []]


def _starts(query: dict) -> list[int]:
    """Where each accent phrase begins, among the sounds."""
    out, at = [], 0
    for phrase in query.get("accent_phrases") or []:
        out.append(at)
        at += len(phrase.get("moras") or [])
    return out


# ── Spelled out ──────────────────────────────────────────────────

_FIGURES = dict(zip("〇一二三四五六七八九", range(10))) | {"零": 0}
_TENS = {"十": 10, "百": 100, "千": 1000}
_NUMERAL = re.compile(r"[一二三四五六七八九十百千]+")

# A counter in kana as its kanji: 二さつ was said ニ・サ'ツ, 2冊 is ニサツ.
_COUNTERS = {"さつ": "冊", "さい": "歳", "まい": "枚", "かい": "階", "ぴき": "匹", "ひき": "匹", "ほん": "本",
             "ぽん": "本", "ぼん": "本", "はい": "杯", "ぱい": "杯", "だい": "台", "ど": "度"}

# The spelling the engine's dictionary knows a word by, or the one it
# phrases as one word, where katakana costs the word its accent, its
# conjugation or its other half. A verb's stem is enough.
_KNOWN_AS: dict[tuple[str, str], str] = {
    ("入", "はい"): "這入", ("開", "あ"): "空", ("描", "か"): "書", ("勝", "か"): "克", ("杯", "さかずき"): "盃",
    ("身体", "からだ"): "体", ("日", "ひ"): "陽", ("方", "かた"): "かた", ("間", "あいだ"): "あいだ",
    ("辺", "へん"): "へん", ("中", "じゅう"): "じゅう", ("額", "ひたい"): "ひたい", ("明日", "あす"): "あす",
    ("今", "いま"): "いま", ("魚", "さかな"): "さかな", ("宝物", "たからもの"): "たからもの",
    ("一箱", "ひとはこ"): "ひとハコ", ("一組", "ひとくみ"): "ひと組", ("一対一", "いったいいち"): "イッタイイチ",
    ("先先週", "せんせんしゅう"): "せんせんしゅう", ("数日", "すうじつ"): "すうじつ",
    ("しゅく日", "しゅくじつ"): "祝日", ("たん生日", "たんじょうび"): "誕生日",
    ("たんじょう日", "たんじょうび"): "誕生日", ("一昨年", "おととし"): "おととし", ("野さい", "やさい"): "野菜",
    ("今より道", "いまよりみち"): "いま寄り道",
    ("4時の間", "よじのあいだ"): "四時のあいだ", ("若い衆", "わかいしゅ"): "わかいしゅ", ("言っ", "いっ"): "行っ",
    # In kana, where the engine took は for the wrong one of its two.
    ("かれ", "かれ"): "彼", ("つぎ", "つぎ"): "次", ("いろ", "いろ"): "色", ("よる", "よる"): "夜",
    ("はは", "はは"): "母", ("は", "は"): "歯", ("はく", "はく"): "履く", ("はいて", "はいて"): "履いて",
    ("はな", "はな"): "花", ("へえ", "へえ"): "へー", ("はっ", "はっ"): "貼っ",
    ("全部はがし", "ぜんぶはがし"): "全部剥がし", ("レストランはな", "レストランはな"): "レストラン花",
    ("キャンプファイヤー", "キャンプファイヤー"): "キャンプ・ファイヤー",
}

# Where the voice drops, in a word no spelling gives its accent to.
_ACCENT: dict[tuple[str, str], int] = {
    ("雨", "あめ"): 1, ("否", "いな"): 1, ("怒り", "いかり"): 3, ("手数", "てすう"): 2, ("山", "やま"): 2, ("水", "みず"): 0,
    ("店", "みせ"): 2, ("来よう", "こよう"): 2, ("朝", "あさ"): 1, ("年", "ねん"): 1, ("雑木", "ぞうき"): 0,
    ("歌", "うた"): 2, ("愛", "あい"): 1, ("弓", "ゆみ"): 2, ("供", "とも"): 1, ("暇", "いとま"): 0, ("封筒", "ふうとう"): 0,
    ("都", "みやこ"): 0, ("両岸", "りょうがん"): 0, ("調子", "ちょうし"): 0, ("星", "ほし"): 0, ("刻々", "こっこく"): 0,
    ("打倒", "だとう"): 0, ("先", "さき"): 0, ("音", "おと"): 2, ("光", "ひかり"): 3, ("力", "ちから"): 3,
    ("着がえ", "きがえ"): 0, ("悪性", "あくせい"): 0, ("世話", "せわ"): 2, ("魚", "さかな"): 0, ("鞠", "まり"): 2,
    ("柵", "さく"): 2, ("日", "じつ"): 0, ("潜る", "もぐる"): 2, ("目下", "めした"): 0, ("出", "で"): 0,
}


def _in_figures(numeral: str) -> str:
    """二十 as 20, 十 as 10; a run that is no number (三四五) as it is."""
    total, digit = 0, None
    for c in numeral:
        if c in _TENS:
            total += (1 if digit is None else digit) * _TENS[c]
            digit = None
        elif digit is not None:
            return numeral
        else:
            digit = _FIGURES[c]
    return str(total + (digit or 0))


def _as_known(line: list[Word], k: int) -> list[tuple[int, int, str]]:
    """The entries of _KNOWN_AS the word at `k` is in, alone or with those
    beside it, the longest first."""
    out = []
    for size in range(4, 0, -1):
        for first in range(max(0, k - size + 1), min(k, len(line) - size) + 1):
            run = line[first:first + size]
            text, kana = "".join(w.text for w in run), "".join(w.kana for w in run)
            for (known, read), spelling in _KNOWN_AS.items():
                if (text, kana) == (known, read) or (_KANJI.search(known) and text.startswith(known)
                                                     and kana.startswith(read) and len(known) > len(text) - len(run[-1].text)):
                    out.append((first, first + size, spelling + text[len(known):]))
    return out


def _spellings(line: list[Word], k: int) -> list[tuple[int, int, str]]:
    """The ways to spell the word at `k` out, the one its accent is best
    kept by first: each from which word to which, and in what letters."""
    out = _as_known(line, k)
    for first in (k, k - 1):
        if first >= 0 and _NUMERAL.fullmatch(line[first].text):
            counter = line[first + 1].text if first + 1 < len(line) else ""
            known = _COUNTERS.get(counter)
            out.append((first, first + 1 + bool(known), _in_figures(line[first].text) + (known or "")))
    word = line[k]
    kata = to_katakana(word.kana)
    if not _KANJI.search(word.text):
        plain = [kata]
    elif word.pos in ("verb", "adjective"):
        plain = [word.kana, kata]
    else:
        plain = [kata, word.kana]
    return [*out, *((k, k + 1, spelling) for spelling in plain)]


def _drawn_in(line: list[Word], k: int, off) -> set[int]:
    """The words to spell out for the one at `k`: itself, and for a word
    in kana the kanji beside it that drew it in (中には入れません read ナカニ
    ハイレマセン, 一さつ read イッサッ), or only that kanji where it is off too."""
    if line[k].spelled:
        return {k}
    if line[k].open or not line[k].kana:
        return set()
    if _as_known(line, k):
        return {k}
    near = [j for j in (k + 1, k - 1) if 0 <= j < len(line) and line[j].spelled]
    return set() if any(j in off for j in near) else {k, *near[:1]}


def _cut(query: dict, heard: _Heard, handed) -> set[int]:
    """The words handed over that came out in two pieces (何色 as ナ・ニイロ)."""
    starts = _starts(query)
    return {k for k in handed if k in heard.where and any(heard.where[k][0] < s <= heard.where[k][1] for s in starts)}


# Words in kana this long are one accent phrase, but for those that are two
# words (ただ + 今) or one said twice (まあまあ), and those the page's own
# tagger makes of two (風がふく|そうです, 十時ごろ|つきます, 立ったまま|ねて).
_WHOLE_WORD = 4
_NOT_ONE = frozenset({"ただいま", "ああいう", "こういう", "そういう", "どういう", "このよ", "なおさら", "いやはや",
                      "ふくそう", "ごろつき", "まね", "けんしょう", "ぬく", "とて"})
# Cut after a sound that is a particle or an ending, it may be the engine that
# is right (犬は|しっぽ, 自分で|かいさつ, 青い|くつ), but in these.
_PARTICLES = frozenset("はがをにでともへのかやいな")
_ITS_OWN = re.compile(r"がてら|がわ|とど[かきいくけ]|にもつ|にわ|にく|のこ[りっる]|かさ|かならず|なん|とお[いく]|とうきょう|もう|のど")


def _broken(line: list[Word], query: dict, heard: _Heard) -> set[int]:
    """The short words in kana it broke in two, with every sound right:
    まどのそば said マ・ドノ, とどきます ト・ドキマス (plan 376)."""
    out, starts = set(), _starts(query)
    for k, (low, high) in heard.where.items():
        word, cuts = line[k], [s - low for s in starts if low < s <= high]
        if not cuts or word.open or high - low >= _WHOLE_WORD or _KANJI.search(word.text) or word.text in _NOT_ONE \
                or word.pos == "interjection" or (word.pos == "auxiliary" and word.text != "らしい") \
                or word.kana[:len(word.kana) // 2] * 2 == word.kana:
            continue
        if cuts[0] > 1 or word.kana[0] not in _PARTICLES or _ITS_OWN.fullmatch(word.text):
            out.add(k)
    return out


def _respelled(text: str, line: list[Word], tries: dict[int, int]) -> tuple[str, set[int]]:
    """The line with each word of `tries` in that spelling of its own, and
    the words so covered."""
    out, at, covered = [], 0, set()
    for k in sorted(tries):
        first, end, spelling = _spellings(line, k)[tries[k]]
        if covered & set(range(first, end)):
            continue
        covered |= set(range(first, end))
        out += [text[at:line[first].start], spelling]
        at = line[end - 1].start + len(line[end - 1].text)
    return "".join([*out, text[at:]]), covered


def _turns(text: str, line: list[Word], first: _Heard, broken: set[int], ask):
    """Each further reading, with what was handed over for it."""
    heard, cut, tries = first, broken, {}
    for turn in range(_ROUNDS):
        off = {*heard.off, *(heard.beside if turn else ())}
        # は said for the other は is put right in place (_lettered), but
        # where the word beside it has a spelling (かれは as 彼は).
        off |= {j for _, _, k in heard.letters for j in (k, k - 1) if j >= 0 and _as_known(line, j)}
        moved = False
        for k in {j for k in off for j in _drawn_in(line, k, off)} | cut:
            if tries.get(k, -1) + 1 < len(_spellings(line, k)):
                tries[k] = tries.get(k, -1) + 1
                moved = True
        if not moved:
            return
        spelled, covered = _respelled(text, line, tries)
        query = ask(spelled)
        heard = _listen(line, moras_of(query))
        cut = _cut(query, heard, covered) | _broken(line, query, heard)
        yield query, heard, covered, len(cut)
        if not heard.cost and not cut:
            return


# How many more times a line may be asked for: one or two settle nearly all.
_ROUNDS = 5
# A line, and not a word's reading (はな, いろは), which says its letters.
_A_LINE = re.compile(r"[㐀-鿿々]|[。？?！!、…]")


def put_right(text: str, query: dict, ask) -> tuple[dict, bool]:
    """The engine's reading of `text` as the page has it: `query`, its
    first answer, where the two agree, else the closest of a few more
    (`ask(text) -> query`). And whether an accent in it was moved, so that
    its pitches are to be asked for again."""
    line = words(text) if _A_LINE.search(text) and moras_of(query) else []
    if not line:
        return query, False
    heard = _listen(line, moras_of(query))
    broken = _broken(line, query, heard)
    if not heard.cost and not broken:
        return query, _held(line, query, heard)
    best = (heard.cost, len(broken), query, heard, set())
    for answer, said, covered, cut in _turns(text, line, heard, broken, ask):
        if (said.cost, cut) < best[:2]:
            best = (said.cost, cut, answer, said, covered)
    moved = [_lettered(best[2], best[3]), _phrased(line, query, heard, *best[2:]), _accented(line, *best[2:]),
             _held(line, best[2], best[3])]
    return best[2], any(moved)


def _lettered(query: dict, heard: _Heard) -> bool:
    """The particle は it still says ハ said ワ, and は the letter ハ. A
    particle that opened the next word's phrase closes the one before it:
    ねぎはいりません was ネ'ギ・ハイリマセ'ン."""
    phrases = query.get("accent_phrases") or []
    moras = [m for p in phrases for m in p.get("moras") or []]
    for at, sound, _ in heard.letters:
        text, consonant, length = _LETTERS[sound, moras[at]["text"]]
        moras[at].update(text=text, consonant=consonant, consonant_length=length)
        starts = _starts(query)
        if sound not in _EITHER and at and at in starts:
            here, before = phrases[starts.index(at)], phrases[starts.index(at) - 1]
            if before.get("pause_mora") or len(here["moras"]) < 2:
                continue
            flat = before["accent"] >= len(before["moras"])
            before["moras"] = [*before["moras"], here["moras"][0]]
            here["moras"] = here["moras"][1:]
            before["accent"] += flat
            here["accent"] = max(here["accent"] - 1, 1)
    return bool(heard.letters)


def _held(line: list[Word], query: dict, heard: _Heard) -> bool:
    """The う it says as written where it is a long オ (held_at): ぼうし."""
    moras = [m for p in query.get("accent_phrases") or [] for m in p.get("moras") or []]
    moved = False
    for k, (low, high) in heard.where.items():
        word = line[k]
        if not any(m["text"] == "ウ" for m in moras[low + 1:high + 1]) or len(sounds_of(word.kana)) != high - low + 1:
            continue
        for i in held_at(word.kana, word.text, noun=word.pos != "verb"):
            if moras[low + i]["text"] == "ウ":
                moras[low + i].update(text="オ", consonant=None, consonant_length=None, vowel="o")
                moved = True
    return moved


def _phrased(line: list[Word], first: dict, before: _Heard, query: dict, heard: _Heard, handed: set[int]) -> bool:
    """Each word handed over in one accent phrase, and opening it where it
    did in the engine's first reading: 魚 spelled out ran into what stood
    before it (中はさかな), and 何色 came out as ナ・ニイロ."""
    phrases, opened, moved = query.get("accent_phrases") or [], set(_starts(first)), False
    for k in sorted(handed & heard.where.keys()):
        starts = _starts(query)
        low, high = heard.where[k]
        inside = [i for i, s in enumerate(starts) if low < s <= high]
        if inside:
            i, j = inside[0] - 1, inside[-1]
            whole = [m for p in phrases[i:j + 1] for m in p["moras"]]
            falls = _ACCENT.get((line[k].text, line[k].kana)) or len(whole)
            phrases[i:j + 1] = [{**phrases[j], "moras": whole, "accent": falls}]
            moved = True
        elif k - 1 in handed and low in starts and line[k - 1].start + len(line[k - 1].text) == line[k].start:
            # (the ・ of キャンプ・ファイヤー, which the page does not have)
            behind = phrases[starts.index(low) - 1] if low else {}
            moved |= bool(behind.get("pause_mora"))
            behind["pause_mora"] = None
        elif low not in starts and k - 1 not in handed and _began(before, k) in opened:
            i = max(i for i, s in enumerate(starts) if s < low)
            phrase, cut = phrases[i], low - starts[i]
            left, right = phrase["moras"][:cut], phrase["moras"][cut:]
            falls = phrase["accent"]
            was = _accent_at(first, _began(before, k) - cut, cut)
            phrases[i:i + 1] = [
                {**phrase, "moras": left, "accent": was or min(falls, cut), "pause_mora": None, "is_interrogative": False},
                {**phrase, "moras": right, "accent": falls - cut if falls > cut else len(right)}]
            moved = True
    return moved


def _began(heard: _Heard, k: int) -> int | None:
    """Where the word at `k` began, among the sounds of a reading that has
    it wrong: after the word before it."""
    if k - 1 in heard.where:
        return heard.where[k - 1][1] + 1
    return heard.where[k][0] if k in heard.where else None


def _accent_at(query: dict, start: int, size: int) -> int | None:
    """The accent of the phrase of `size` sounds that begins at `start`."""
    for at, phrase in zip(_starts(query), query.get("accent_phrases") or []):
        if at == start and len(phrase["moras"]) == size:
            return phrase["accent"]
    return None


def _accented(line: list[Word], query: dict, heard: _Heard, handed: set[int]) -> bool:
    """Give each word handed over the accent _ACCENT has for it."""
    phrases, starts, moved = query.get("accent_phrases") or [], _starts(query), False
    for k in handed & heard.where.keys():
        accent = _ACCENT.get((line[k].text, line[k].kana))
        if accent is None:
            continue
        low, high = heard.where[k]
        at = max(i for i, s in enumerate(starts) if s <= low)
        phrase, size = phrases[at], len(phrases[at]["moras"])
        if high >= starts[at] + size:
            continue
        falls = low - starts[at] + accent if accent else size
        if accent or phrase["accent"] <= high - starts[at]:
            moved |= phrase["accent"] != falls
            phrase["accent"] = falls
    return moved


# ── A word on its own ────────────────────────────────────────────
# A card says a reading and nothing around it, which is where the engine
# errs the most: with no context it takes さつ for サッ, its ツ swallowed,
# つかう for ツカア, しはい for シワイ. A card's reading is its word's, so the
# engine is held to it sound for sound. It is asked for the word in kanji
# first, whose entry has the accent (plan 358), then for the kana, then for
# the kana in the other script; and where none of them says the reading,
# the reading is spelled for it mora by mora, in its own kana notation,
# with the accent of the one that came the nearest.

# A は or a へ that is its own letter in a word with no kanji to say so: はは,
# はち, ちはや, てへ, へのへのもへじ, and おは, which is おはよう cut short.
_LETTER = re.compile(r"は(?=[はち])|(?<=は)は|(?<=ち)は(?=や)|(?<=[ての])へ|(?<=^お)は$")
# A word this short is one accent phrase.
_ONE_PHRASE = 4
# Past this many sounds it is a saying, not a word: its phrases are the
# engine's, and one it cannot say to the letter is said the nearest it can.
_A_SAYING = 10

# Where a word drops (0: nowhere) that the engine cannot be asked for by its
# kanji, which it reads another way (札 さつ), and whose kana it takes for
# another word's: 札 ふだ, 瓶 かめ said as 亀, 園 その as その. By its written
# form, or its kana where that is how it is written. _ACCENT holds here too.
_ACCENT_ALONE: dict[tuple[str, str], int] = {
    ("表", "おもて"): 0, ("辺", "へん"): 0, ("数", "すう"): 1, ("得る", "うる"): 1, ("章", "しょう"): 1,
    ("空く", "すく"): 0, ("工場", "こうば"): 0, ("柄", "がら"): 0, ("空", "から"): 0, ("魚", "うお"): 0,
    ("額", "ひたい"): 0, ("精々", "せいぜい"): 1, ("秤", "はかり"): 0, ("呆れる", "あきれる"): 0, ("機", "はた"): 0,
    ("明くる", "あくる"): 0, ("的", "まと"): 0, ("共存", "きょうそん"): 0, ("軍", "いくさ"): 0, ("床", "とこ"): 0,
    ("世論", "よろん"): 1, ("贋物", "がんぶつ"): 0, ("瓶", "かめ"): 0, ("跨がる", "またがる"): 3, ("際", "きわ"): 0,
    ("怒る", "いかる"): 2, ("空ろ", "うつろ"): 0, ("真下", "ました"): 0, ("明後日", "あさって"): 2, ("依存", "いそん"): 0,
    ("園", "その"): 1, ("雄", "おす"): 0, ("札", "ふだ"): 0, ("下", "しも"): 0, ("上", "かみ"): 1, ("年月", "ねんげつ"): 1,
    ("一昨日", "いっさくじつ"): 4, ("十分", "じゅっぷん"): 1, ("和英", "わえい"): 0, ("上下", "うえした"): 2,
    ("ハンサム", "ハンサム"): 1, ("ほんとう", "ほんとう"): 0,
}


def is_line(text: str) -> bool:
    """Whether `text` is said as a line (put_right), or as a word is."""
    return bool(_A_LINE.search(text))


def _either_at(reading: str, written: str | None) -> set[int]:
    """Where, among the sounds of `reading`, は or へ may be the particle:
    never at its head, nor where a kanji is read so (支配, 右派)."""
    from study.furigana import align_deck

    may = [c in _EITHER for c in reading]
    if written and _KANJI.search(written):
        may, at = [False] * len(reading), 0
        for part in align_deck(written, reading):
            if part.get("reading"):
                at += len(part["reading"])
                # (延いては, that no kanji's reading divides)
                if part["text"][-1:] == reading[at - 1:at] and part["text"][-1:] in _EITHER:
                    may[at - 1] = True
                continue
            for c in part["text"]:
                if at < len(reading):
                    may[at] = c in _EITHER and reading[at] == c
                at += 1
    else:
        for m in _LETTER.finditer(reading):
            may[m.start()] = False
    out, at = set(), 0
    for i, sound in enumerate(sounds_of(reading)):
        at = reading.find(sound[0], at)
        if i and at >= 0 and may[at]:
            out.add(i)
        at += len(sound)
    return out


def _fits(sounds: list[str], either: set[int], held: set[int], heard: list[str]) -> list[bool]:
    """Which of `sounds` are said as they should be, `heard` being as many."""
    out, before = [], None
    for i, (sound, said) in enumerate(zip(sounds, heard)):
        out.append(said in said_as(sound, before, sounds[i + 1] if i + 1 < len(sounds) else "", loose=i in either)
                   and not (i in held and said == "ウ"))
        before = VOWEL.get(said[-1])
    return out


def _other_script(kana: str) -> str:
    kata = to_katakana(kana)
    return kata if kata != kana else "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in kana)


def word_right(reading: str, written: str | None, ask) -> tuple[dict, str | None]:
    """How to say the word read `reading`, `written` in kanji where it is:
    the engine's answer that says it, or the nearest one and the kana
    notation to say the word by instead."""
    sounds, either, held = sounds_of(reading), _either_at(reading, written), held_at(reading, written)
    if not sounds:
        return ask(reading), None
    word = (written or reading, reading)
    accent = _ACCENT_ALONE.get(word, _ACCENT.get(word))
    answers, pieces = [], None
    for text in dict.fromkeys(t for t in (written, reading, _other_script(reading)) if t):
        query = ask(text)
        heard, phrases = moras_of(query), query.get("accent_phrases") or []
        fits = len(heard) == len(sounds) and all(_fits(sounds, either, held, heard))
        broken = text != written and len(sounds) <= _ONE_PHRASE and len(phrases) > 1
        # (におう came out as ニ・オウ, and ニオウ as ニオオ: the first has its sounds)
        if fits and not broken and pieces in (None, heard):
            if text == written or accent is None or (len(phrases) == 1 and phrases[0]["accent"] == (accent or len(sounds))):
                return query, None
            return query, _notation(sounds, either, held, query, word[0], accent)
        if fits:
            pieces = heard
        answers.append(query)
    alike = [q for q in answers if len(moras_of(q)) == len(sounds)]
    if not alike and len(sounds) > _A_SAYING:
        return answers[0 if written is None else 1], None
    nearest = max(alike, key=lambda q: sum(_fits(sounds, either, held, moras_of(q))), default=None)
    return nearest or answers[0], _notation(sounds, either, held, nearest, word[0], accent)


def _notation(sounds: list[str], either: set[int], held: set[int], nearest: dict | None, written: str,
              accent: int | None) -> str:
    """`sounds` in the engine's kana notation (サ'ツ), each as `nearest` has
    it where that is right, dropping where `accent` says or `nearest` does."""
    heard = moras_of(nearest) if nearest else [""] * len(sounds)
    fits = _fits(sounds, either, held, heard) if nearest else [False] * len(sounds)
    said: list[str] = []
    for i, (sound, has, right) in enumerate(zip(sounds, heard, fits)):
        before = VOWEL.get(said[-1][-1]) if said else None
        kata = _AS_SAID.get(sound, to_katakana(sound))
        kata = _AS_B.get(kata, _AS_SAID.get(kata, kata))
        if right:
            kata = has
        elif kata == "ー":
            kata = before or "ア"
        elif i in either:
            kata = _EITHER[sound]
        elif i in held:
            kata = "オ"
        elif kata == "ウ" and before == "オ" and not (i == len(sounds) - 1 and written.endswith("う")):
            kata = "オ"             # (a verb's own う is said: 思う)
        said.append(kata)
    phrases = nearest["accent_phrases"] if nearest else []
    if len(sounds) > _A_SAYING:
        out, at = [], 0
        for phrase in phrases:
            size = len(phrase["moras"])
            out.append("".join(said[at:at + phrase["accent"]]) + "'" + "".join(said[at + phrase["accent"]:at + size]))
            at += size
        return "/".join(out)
    if accent is not None:
        falls = accent or len(sounds)
    elif phrases:
        # Cut in pieces it is one word all the same, which falls where its
        # last piece does.
        last = phrases[-1]
        falls = len(sounds) - len(last["moras"]) + last["accent"]
    else:
        falls = len(sounds) if len(sounds) >= _ONE_PHRASE else 1
    return "".join(said[:falls]) + "'" + "".join(said[falls:])
