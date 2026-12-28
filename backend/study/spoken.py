"""
読 — the voice reads what the page prints (plan 371).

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
READING_REV = "yomi1"

_MARKS = re.compile(r"[、。，．・…〜～？！?!「」『』（）()\s―—–:：“”\"'&＆/／+＋%％]")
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
    out = {kata, _AS_SAID.get(sound, kata), _LARGE.get(kata, kata)}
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
    ("若い衆", "わかいしゅ"): "わかいしゅ", ("言っ", "いっ"): "行っ",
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


def _turns(text: str, line: list[Word], first: _Heard, ask):
    """Each further reading, with what was handed over for it."""
    heard, cut, tries = first, set(), {}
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
        cut = _cut(query, heard, covered)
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
    if not heard.cost:
        return query, False
    best = (heard.cost, 0, query, heard, set())
    for answer, said, covered, cut in _turns(text, line, heard, ask):
        if (said.cost, cut) < best[:2]:
            best = (said.cost, cut, answer, said, covered)
    moved = [_lettered(best[2], best[3]), _phrased(line, query, heard, *best[2:]), _accented(line, *best[2:])]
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
