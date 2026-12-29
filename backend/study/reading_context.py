"""
The readings UniDic gets wrong in context, put right.

study/morphology.tokenize hands every morpheme a reading, and that
reading is the furigana over every sentence the app prints (an example
in the dictionary, a grammar lesson's sentences, a tutor's correction,
the analyser's rows). The tokenizer reads word by word, and some readings
are only decided by the word beside it -- which is exactly where it goes
wrong, and where a learner cannot tell:

  お母さん    お|母|さん, 母 read はは: the dictionary entry for 母 alone.
              In お母さん, 母さん, お母様 it is かあ; so 父 とう, 兄 にい,
              姉 ねえ (and 祖母 ばあ, 祖父 じい after お).
  counters    一本 comes back いち|ぽん, 三本 さん|ぽん, 四日 よん|にち,
              九時 きゅう|じ: the numeral and the counter each in their
              citation form, where Japanese joins them -- いっぽん,
              さんぼん, よっか, くじ. The table below is the textbook's.
  何          なん before a particle, where it is なに: 何を, 何が, 何も,
              何やら, 何はさておき; before one, 何一つ; and 何に, which
              UniDic reads as the なんに of なんにも, in 何にもまして and
              何にも代えられない.
  〜中        ちゅう where it is じゅう, "all through": 世界中, 一日中.
  曜日        日曜|日 with 日 read ひ: にちようび.
  and a few   日本 にっぽん (the school reading is にほん), 明日 あす
  whole words (あした), 私 わたくし (わたし), 言う ゆう (いう), 何時
              なんどき (なんじ), 絵を描く えがく (かく), 実を結ぶ じつ (み).

Each rule rewrites a reading only where the context it names is there,
so a word the tokenizer reads right is never touched: a rule that cannot
be sure leaves the tokenizer's reading. Measured on the dictation bank,
whose hand-written kana is the one gold reading the repo holds
(content/listening_clips.py; tests/test_furigana_context.py).

Pure: it takes the morphemes' fields and returns the readings, so the
rules are testable without the tokenizer and morphology.py stays the
only thing that talks to MeCab.
"""
from __future__ import annotations

import re
from functools import lru_cache

# ── Numerals and counters ───────────────────────────────────────

_KANJI_DIGIT = {
    "〇": 0, "一": 1, "二": 2, "三": 3, "四": 4,
    "五": 5, "六": 6, "七": 7, "八": 8, "九": 9,
}
_NUMERAL_CHARS = set(_KANJI_DIGIT) | set("十百千万何")
_ARABIC = re.compile(r"^[0-9０-９]+$")


def _is_numeral(surface: str) -> bool:
    return bool(surface) and (
        all(c in _NUMERAL_CHARS for c in surface) or bool(_ARABIC.match(surface))
    )


def _numeral_class(surface: str):
    """What a numeral ENDS in when spoken, which is all a counter hears:
    1-9 for a final digit, 10/100/1000/10000 for a final unit, "nan"
    for 何. None for anything else (a bare 0)."""
    if not surface:
        return None
    last = surface[-1]
    if last == "何":
        return "nan"
    if last in _KANJI_DIGIT:
        return _KANJI_DIGIT[last] or None
    units = {"十": 10, "百": 100, "千": 1000, "万": 10000}
    if last in units:
        return units[last]
    digits = surface.translate(str.maketrans("０１２３４５６７８９", "0123456789"))
    if not digits.isdigit():
        return None
    n = int(digits)
    if n == 0:
        return None
    if n % 10:
        return n % 10
    if n % 100:
        return 10
    if n % 1000:
        return 100
    if n % 10000:
        return 1000
    return 10000


# The numeral's final element as it geminates before a counter:
# いち -> いっ, ろく -> ろっ, はち -> はっ, じゅう -> じゅっ, ひゃく -> ひゃっ.
_GEMINATE = (("いち", "いっ"), ("ろく", "ろっ"), ("はち", "はっ"),
             ("じゅう", "じゅっ"), ("ひゃく", "ひゃっ"))


def _geminate(reading: str) -> str:
    for plain, short in _GEMINATE:
        if reading.endswith(plain):
            return reading[: -len(plain)] + short
    return reading


def _swap_tail(reading: str, old: str, new: str) -> str:
    return reading[: -len(old)] + new if reading.endswith(old) else reading


# Counters whose first mora is h-: p after a geminate, b after ん for
# the rendaku ones, h otherwise.
_H_COUNTERS = {
    # counter: (base, after 3/何/千/万)
    "本": ("ほん", "ぼん"),
    "杯": ("はい", "ばい"),
    "匹": ("ひき", "びき"),
    # (plan 272: 一歩 いっぽ, 三歩 さんぽ, 200歩 にひゃっぽ)
    "歩": ("ほ", "ぽ"),
    # (plan 272: 1包 いっぽう, a packet of medicine)
    "包": ("ほう", "ぽう"),
    # (plan 373: 10票 じゅっぴょう, 何発 なんぱつ)
    "票": ("ひょう", "びょう"),
    "発": ("はつ", "ぱつ"),
}
# k/s/t-initial counters: the numeral geminates (いっかい, はっさい).
# The value is the reading after 3/何 where it voices, else None.
_KST_COUNTERS = {
    "回": None, "個": None, "階": "がい", "冊": None, "歳": None, "才": None,
    "足": "ぞく", "軒": "げん", "曲": None, "着": None, "通": None, "頭": None,
    "点": None, "週間": None, "周": None, "件": None, "課": None, "か月": None,
    "ヶ月": None, "ケ月": None, "箇月": None, "カ月": None, "キロ": None,
    "センチ": None, "回目": None, "種類": None,
    # (plan 272: 1滴 いってき, 10勝 じゅっしょう, 3投 さんとう)
    "滴": None, "勝": None, "投": None,
    # (plan 373: 第一章 いっしょう, 10世紀 じゅっせいき, 50周年 ごじゅっしゅうねん,
    # 全20巻 にじゅっかん, 200戸 にひゃっこ, 一か所 いっかしょ, 200キロカロリー)
    "章": None, "世紀": None, "周年": None, "巻": None, "戸": None, "か所": None, "カ所": None, "ヶ所": None,
    "ケ所": None, "ヵ所": None, "箇所": None, "個所": None, "キロカロリー": None, "キログラム": None,
    "キロメートル": None,
}
# Counters borrowed whole, which only ten doubles: 十ページ じゅっぺーじ, but
# 一ページ いちぺーじ, 百パーセント ひゃくぱーせんと (plan 373).
_LOAN_COUNTERS = frozenset({"ページ", "ポイント", "パーセント", "トン", "ポンド", "ケース", "セット", "ピース", "パック"})
# Gemination happens before a voiceless consonant only.
_VOICELESS = set("かきくけこさしすせそたちつてとぱぴぷぺぽ")
# A counter's own reading, for a token UniDic did not read as one.
_COUNTER_BASE = {"本": "ほん", "杯": "はい", "匹": "ひき", "分": "ふん", "回": "かい", "歩": "ほ",
                 "個": "こ", "階": "かい", "冊": "さつ", "歳": "さい", "才": "さい",
                 "足": "そく", "軒": "けん", "時": "じ", "時間": "じかん", "月": "がつ",
                 "人": "にん", "年": "ねん", "円": "えん", "日": "にち"}
_GEMINATING = {1, 8, 10}          # before any k/s/t/p counter
_GEMINATING_K = {6, 100}          # before a k- or p- counter only

# Counters that take the native ひと / ふた: 一切れ, 一口, 一言.
_NATIVE_COUNTERS = {"切れ", "口", "言", "息", "晩", "組", "箱", "皿", "袋", "駅",   # (駅: 一駅 ひとえき, plan 272)
                    "かけ",                                                     # (生姜1かけ ひとかけ, plan 272)
                    "通り", "桁"}                                               # (2通り ふたとおり, 二桁 ふたけた, plan 373)

# 一つ ... 九つ.
_TSU = {1: "ひと", 2: "ふた", 3: "みっ", 4: "よっ", 5: "いつ",
        6: "むっ", 7: "なな", 8: "やっ", 9: "ここの"}


def _numeral_value(surface: str):
    """The number a numeral spells: 四, 十四, 二十, 三百五, 24, ２４.
    None for 何 or anything else that is not a plain number."""
    digits = surface.translate(str.maketrans("０１２３４５６７８９", "0123456789"))
    if digits.isdigit():
        return int(digits)
    total, pending = 0, None
    for c in surface:
        if c in _KANJI_DIGIT:
            if pending is not None:
                return None
            pending = _KANJI_DIGIT[c]
        elif c in "十百千":
            unit = {"十": 10, "百": 100, "千": 1000}[c]
            total += (1 if pending is None else pending) * unit
            pending = None
        else:
            return None
    return total + (pending or 0) if surface else None


_DIGIT_READING = {1: "いち", 2: "に", 3: "さん", 4: "よん", 5: "ご",
                  6: "ろく", 7: "なな", 8: "はち", 9: "きゅう"}
_HUNDREDS = {1: "ひゃく", 3: "さんびゃく", 6: "ろっぴゃく", 8: "はっぴゃく"}
_THOUSANDS = {1: "せん", 3: "さんぜん", 8: "はっせん"}


def _below_10000(value: int) -> str:
    """The reading of 1..9999: 三百五十 さんびゃくごじゅう."""
    out = []
    thousands, rest = divmod(value, 1000)
    hundreds, rest = divmod(rest, 100)
    tens, ones = divmod(rest, 10)
    if thousands:
        out.append(_THOUSANDS.get(thousands) or _DIGIT_READING[thousands] + "せん")
    if hundreds:
        out.append(_HUNDREDS.get(hundreds) or _DIGIT_READING[hundreds] + "ひゃく")
    if tens:
        out.append(("" if tens == 1 else _DIGIT_READING[tens]) + "じゅう")
    if ones:
        out.append(_DIGIT_READING[ones])
    return "".join(out)


def read_numeral(surface: str) -> str | None:
    """The reading of a kanji numeral up to 9999 (三百五十 さんびゃくごじゅう),
    or None for anything else."""
    value = _numeral_value(surface)
    if value is None or not 0 < value < 10000 or not all(c in _NUMERAL_CHARS for c in surface):
        return None
    return _below_10000(value)


# Plan 177: the Arabic numeral, which the tokenizer reads as itself.
_FULL_WIDTH = str.maketrans("０１２３４５６７８９", "0123456789")
_MYRIADS = ("", "まん", "おく", "ちょう")
# Nothing above 9,999,999,999,999,999 (千兆): past it a string of digits
# is an identifier, not a quantity.
_MAX_DIGITS = 16


def _digits_of(surface: str) -> str | None:
    """`surface` as ASCII digits when it is one plain number: no sign,
    no leading zero (007, 0123 are codes, not quantities), at most
    _MAX_DIGITS long."""
    digits = surface.translate(_FULL_WIDTH)
    if not digits.isascii() or not digits.isdigit() or len(digits) > _MAX_DIGITS:
        return None
    if len(digits) > 1 and digits.startswith("0"):
        return None
    return digits


def read_arabic(surface: str) -> str | None:
    """The reading of an Arabic numeral, full-width or not: 100 ひゃく,
    300 さんびゃく, 1000 せん, 10000 いちまん, 2020 にせんにじゅう. The ones
    place is the citation form (よん, なな, きゅう) -- a counter that
    wants よ, しち or く changes it (_counter_readings). None for anything
    that is not one plain number (a code with a leading zero, a phone
    number's worth of digits)."""
    digits = _digits_of(surface)
    if digits is None:
        return None
    value = int(digits)
    if value == 0:
        return "ぜろ"
    groups = []
    while value:
        value, rest = divmod(value, 10000)
        groups.append(rest)
    out = []
    for place in range(len(groups) - 1, -1, -1):
        rest = groups[place]
        if not rest:
            continue
        # 一万, 一億: the one is said where 百 and 千 drop it.
        out.append(("いち" if rest == 1 and place else _below_10000(rest)) + _MYRIADS[place])
    return "".join(out)


def read_number(surface: str) -> str | None:
    """A number as a sentence prints it: 100, 1,000, 3.5, 1,000.5,
    full-width or not. Commas must sit where a thousands separator does
    (1,2,3 is a list, not a number). A decimal is its integer part,
    てん, and the digits one by one: 3.5 さんてんご, 0.05 れいてんぜろご."""
    text = surface.translate(_FULL_WIDTH).replace("，", ",").replace("．", ".")
    whole, dot, fraction = text.partition(".")
    if "," in whole:
        groups = whole.split(",")
        if not (1 <= len(groups[0]) <= 3 and all(len(g) == 3 for g in groups[1:])):
            return None
        whole = "".join(groups)
    if not dot:
        return read_arabic(whole)
    if not fraction.isascii() or not fraction.isdigit() or len(fraction) > 8:
        return None
    head = "れい" if whole == "0" else read_arabic(whole)
    if head is None:
        return None
    return head + "てん" + "".join("ぜろ" if d == "0" else _DIGIT_READING[int(d)] for d in fraction)


# The days of the month (and N days), which are their own words.
_DAYS = {
    2: "ふつ", 3: "みっ", 4: "よっ", 5: "いつ", 6: "むい",
    7: "なの", 8: "よう", 9: "ここの", 10: "とお",
}


# A counter a page writes in kana, by the counter it spells (plan 306):
# 一ぴき いっぴき, 一かい いっかい. The kana is the page's and keeps its
# own reading; only the number before it is read with the counter.
_KANA_COUNTERS = {"ぴき": "匹", "ひき": "匹", "びき": "匹", "ほん": "本", "ぽん": "本", "ぼん": "本",
                  "はい": "杯", "ぱい": "杯", "ばい": "杯", "かい": "回", "こ": "個", "さつ": "冊", "さい": "歳"}
# Counters that take the Sino-Japanese number, never ひと or ふた (plan
# 306): 一割 いちわり, 一度 いちど, 一番 いちばん.
_SINO_NUMBER = frozenset({"羽", "割", "度", "番", "位", "枚", "台", "倍", "割引"})


def _counter_readings(num_surface, num_reading, ctr_surface, ctr_reading, ctr_pos,
                      whole=True, after=()):
    """(numeral reading, counter reading) with the euphony a counter
    takes, or None where nothing here applies.

    `num_surface` is the whole numeral, which may be several tokens
    (十|四); `num_reading` is the reading of its LAST token, the only
    one a counter changes, and `whole` says whether that token is the
    whole numeral. `after` is the surfaces that follow the counter."""
    cls = _numeral_class(num_surface)
    if cls is None:
        return None
    if ctr_surface in _KANA_COUNTERS:
        fixed = _counter_readings(num_surface, num_reading, _KANA_COUNTERS[ctr_surface], ctr_surface, ctr_pos,
                                  whole=whole, after=after)
        return (fixed[0], ctr_surface) if fixed else None
    if ctr_surface in _SINO_NUMBER and whole and _to_hira(num_reading) in ("ひと", "ふた"):
        return ("いち" if _to_hira(num_reading) == "ひと" else "に"), ctr_reading
    if ctr_surface == "箱" and cls in (6, 8, 10, 100) and _to_hira(ctr_reading) == "はこ":
        return _geminate(num_reading), "ぱこ"            # 二十箱 にじゅっぱこ, 六箱 ろっぱこ (plan 306)
    n_read, c_read = num_reading, ctr_reading
    # Digits whose reading is already kana (plan 177, numeral_furigana):
    # the tokenizer's pass leaves a digit as itself, and the two rules
    # below that REPLACE a numeral's reading are for the kana case only.
    kana_digits = bool(_ARABIC.match(num_surface)) and not _ARABIC.match(n_read)
    geminates = cls in _GEMINATING
    ends_in_n = cls in ("nan", 3, 1000, 10000)

    if ctr_surface in _H_COUNTERS:
        base, voiced = _H_COUNTERS[ctr_surface]
        pushed = "ぱぴぷぺぽ"["はひふへほ".index(base[0])] + base[1:]
        if _to_hira(c_read) not in (base, voiced, pushed):
            return None  # not the counter: 三本木, a name
        if geminates or cls in _GEMINATING_K:
            return _geminate(n_read), pushed
        if ends_in_n:
            return n_read, voiced
        return n_read, base

    if ctr_surface in ("分", "分間", "泊"):
        head = {"分": "ふん", "分間": "ふんかん", "泊": "はく"}[ctr_surface]
        pushed = "ぷ" + head[1:] if head[0] == "ふ" else "ぱ" + head[1:]
        fraction = len(after) > 1 and after[0] == "の" and _is_numeral(after[1])
        if fraction or _to_hira(c_read) not in (head, pushed, "ぶん"):
            return None  # 三分の一 さんぶんのいち: a share, not minutes
        if geminates or cls in _GEMINATING_K:
            return _geminate(n_read), pushed
        if ends_in_n or cls == 4:
            return n_read, pushed
        return n_read, head

    if ctr_surface in _LOAN_COUNTERS:
        return (_geminate(n_read), c_read) if cls == 10 else None

    if ctr_surface in _KST_COUNTERS:
        voiced = _KST_COUNTERS[ctr_surface]
        head = _to_hira(c_read)[:1]
        k_row = head in "かきくけこ"
        if head not in _VOICELESS:
            return None
        if geminates or (cls in _GEMINATING_K and k_row):
            return _geminate(n_read), c_read
        if voiced and cls in (3, "nan"):
            return n_read, voiced
        return n_read, c_read

    if ctr_surface in _NATIVE_COUNTERS and whole and (num_surface in ("一", "二") or (
            num_surface in ("1", "2", "１", "２") and ctr_surface != "組")):   # (3年2組 にくみ, a class)
        # 一切れ ひときれ, 二口 ふたくち: the native number (生姜1かけ, plan 272).
        return ("ひと" if num_surface in ("一", "1", "１") else "ふた"), c_read
    if ctr_surface == "晩" and whole and num_surface == "三":
        return "み", c_read                    # 三日三晩 みっかみばん (plan 272)

    if ctr_surface == "つ" and whole and len(num_surface) == 1 and (
            num_surface in _KANJI_DIGIT or kana_digits):
        # 一つ ... 九つ, the native numbers: UniDic reads 六つ むい, 八つ よう.
        native = _TSU.get(_numeral_value(num_surface))
        return (native, c_read) if native else None

    if ctr_surface == "日間" and _to_hira(c_read).endswith("かん"):
        # 七日間 is the days, then かん: なのかかん (plan 272).
        fixed = _counter_readings(num_surface, num_reading, "日", _to_hira(c_read)[:-2], ctr_pos,
                                  whole=whole, after=("間", *after))
        return (fixed[0], "かかん") if fixed and fixed[1] == "か" else None

    if ctr_surface == "日" and ctr_pos in ("suffix", "noun"):
        # The days of the month (and N days) are words of their own from
        # 2 to 10, and 14, 20, 24; the rest are にち. 一日 is a token of
        # its own (ついたち / いちにち).
        value = _numeral_value(num_surface)
        if value is None:
            return None
        spelled = any(c in _NUMERAL_CHARS for c in num_surface) or kana_digits
        if not (2 <= value <= 10 or value in (14, 20, 24)):
            # 17日 じゅうしちにち, 19日 じゅうくにち: a date's seven and nine
            # (plan 272)
            if value % 10 == 7:
                n_read = _swap_tail(n_read, "なな", "しち")
            elif value % 10 == 9:
                n_read = _swap_tail(n_read, "きゅう", "く")
            return n_read, "にち"
        if not spelled:
            return n_read, "か"
        if value % 10 == 4:
            return _swap_tail(_swap_tail(n_read, "よん", "よっ"), "し", "よっ"), "か"      # (七月四日, plan 373)
        if value <= 10 and (len(num_surface) == 1 or kana_digits):
            return _DAYS[value], "か"
        if value == 20 and whole:
            return "はつ", "か"
        return None

    if ctr_surface in ("時", "時間"):
        if cls == 4:
            # (UniDic reads 午後四時's 四 し, as in 四時 "the four seasons":
            # plan 272.)
            return _swap_tail(_swap_tail(n_read, "よん", "よ"), "し", "よ"), c_read
        if cls == 9:
            return _swap_tail(n_read, "きゅう", "く"), c_read
        if cls == 7:                     # (七時間 しちじかん too, plan 373)
            return _swap_tail(n_read, "なな", "しち"), c_read
        return None

    if ctr_surface == "月" and _to_hira(c_read) == "がつ":
        if cls == 4:
            return _swap_tail(n_read, "よん", "し"), c_read
        if cls == 7:
            return _swap_tail(n_read, "なな", "しち"), c_read
        if cls == 9:
            return _swap_tail(n_read, "きゅう", "く"), c_read
        return None

    if ctr_surface in ("人", "年", "年間", "円") and cls == 4:
        return _swap_tail(n_read, "よん", "よ"), c_read      # (4年間 よねんかん, plan 272)

    return None


# The units a figure is printed with in Latin letters (plan 272): their
# reading and what they measure. One letter alone is a unit only after
# a figure (600W, 2L); read without one it is a size or a letter.
LATIN_UNITS = {
    "W": ("わっと", "watt(s)", "watt(s)", "vatio(s)"), "kW": ("きろわっと", "kilowatt(s)", "kilowatt(s)", "kilovatio(s)"),
    "ml": ("みりりっとる", "millilitre(s)", "millilitre(s)", "mililitro(s)"), "mL": ("みりりっとる", "millilitre(s)", "millilitre(s)", "mililitro(s)"),
    "L": ("りっとる", "litre(s)", "litre(s)", "litro(s)"), "l": ("りっとる", "litre(s)", "litre(s)", "litro(s)"),
    "cc": ("しーしー", "cc, cubic centimetre(s)", "cm³, centimètre(s) cube(s)", "cc, centímetro(s) cúbico(s)"),
    "mm": ("みり", "millimetre(s)", "millimètre(s)", "milímetro(s)"), "cm": ("せんち", "centimetre(s)", "centimètre(s)", "centímetro(s)"),
    "m": ("めーとる", "metre(s)", "mètre(s)", "metro(s)"), "km": ("きろ", "kilometre(s)", "kilomètre(s)", "kilómetro(s)"),
    "mg": ("みりぐらむ", "milligram(s)", "milligramme(s)", "miligramo(s)"), "g": ("ぐらむ", "gram(s)", "gramme(s)", "gramo(s)"),
    "kg": ("きろ", "kilogram(s)", "kilogramme(s)", "kilogramo(s)"), "kcal": ("きろかろりー", "kilocalorie(s)", "kilocalorie(s)", "kilocaloría(s)"),
    "KB": ("きろばいと", "kilobyte(s)", "kilo-octet(s)", "kilobyte(s)"), "MB": ("めがばいと", "megabyte(s)", "mégaoctet(s)", "megabyte(s)"),
    "GB": ("ぎがばいと", "gigabyte(s)", "gigaoctet(s)", "gigabyte(s)"), "TB": ("てらばいと", "terabyte(s)", "téraoctet(s)", "terabyte(s)"),
    "Hz": ("へるつ", "hertz", "hertz", "hercio(s)"), "GHz": ("ぎがへるつ", "gigahertz", "gigahertz", "gigahercio(s)"),
    "mAh": ("みりあんぺああわー", "milliampere-hour(s)", "milliampère-heure(s)", "miliamperio(s)-hora"),
}


# The counters a numeral and its counter are set as one word over
# (numeral_furigana's callers): the ruby over 3日 is みっか, not さん over
# 3 and か over 日.
COUNTER_SURFACES = (set(_COUNTER_BASE) | set(_H_COUNTERS) | set(_KST_COUNTERS)
                    | _NATIVE_COUNTERS | _LOAN_COUNTERS | {"日", "日間", "つ", "分", "分間", "泊", "時間", "年間", "時の間"})


def numeral_furigana(numeral: str, counter: str = "", counter_reading: str = "",
                     counter_pos: str = "", *, before: str = "", after=()):
    """(numeral reading, counter reading) for a number as a sentence
    prints it -- the furigana of 100, 1,000, 3.5 and of the 3 in 3日 --
    or (None, None) where there is no reading to give (plan 177).

    The tokenizer reads a digit as itself, so the reading is made here
    (read_number) and then changed the way the counter after it changes
    it: 1本 いっぽん, 3本 さんぼん, 4時 よじ, 7月 しちがつ, 3日 みっか, 3つ みっつ,
    1人 ひとり. `counter_reading` is the counter's own, which the
    tokenizer gave in context (本 ぼん after a 3) and is kept unless a
    rule here says the tokenizer was wrong (月 つき after a 7); the second
    value is None when it stands. `before` is the surface before the
    numeral, which is what tells 3月1日 (ついたち) from 1日 (いちにち);
    `after` the surfaces after the counter.

    A number with a decimal point is read without its counter -- there is
    no 1.5本 to be euphonic about -- and a counter these rules do not
    know leaves the number in its plain reading.
    """
    if counter in ("秒", "分", "") and len(numeral) == 2 and numeral[0] in "0０" and numeral[1] in "123456789１２３４５６７８９" \
            and before in ("分", "時", "時間", "′"):
        numeral = numeral[1]            # 2時間21分08秒: a watch's two figures (plan 272)
    if counter == "時の間":                # 4時の間, one word to the tokenizer (ときのま, "a moment")
        return numeral_furigana(numeral, "時", "じ", before=before)[0], None
    base = read_number(numeral)
    if base is None:
        return None, None
    digits = _digits_of(numeral)
    if digits is None or not counter:
        return base, None
    if counter == "分" and before in ("割", "度"):
        return base, "ぶ"               # 3割1分2厘, 37度8分: a tenth of the unit before, no minute (plan 272)
    value = int(digits)
    ctr = _to_hira(counter_reading)

    if counter == "日間" and ctr.endswith("かん"):
        # 3日間 is one morpheme: the days, then かん (みっかかん).
        number, day = numeral_furigana(numeral, "日", ctr[:-2], counter_pos,
                                       before=before, after=("間", *after))
        return number, ((day or ctr[:-2]) + "かん" if day else None)
    if counter == "人" and value in (1, 2):
        # ひとり, ふたり: one word, the numeral its first half.
        return ("ひと" if value == 1 else "ふた"), "り"
    if counter == "月" and 1 <= value <= 12:
        # しがつ, しちがつ, くがつ -- whatever the tokenizer made of 月 beside
        # an Arabic digit (7月 it reads つき).
        fixed = _counter_readings(numeral, base, counter, "がつ", counter_pos, after=after)
        return (fixed[0] if fixed else base), ("がつ" if ctr != "がつ" else None)
    if counter == "日" and value == 1 and before.endswith("月"):
        return "つい", "たち"

    fixed = _counter_readings(numeral, base, counter, counter_reading, counter_pos,
                              whole=True, after=after)
    if not fixed:
        return base, None
    return fixed[0], (fixed[1] if _to_hira(fixed[1]) != ctr else None)


# ── Family words ────────────────────────────────────────────────

# 母 read かあ before さん/ちゃん/様 -- the address, not the relation.
_FAMILY = {"母": "かあ", "父": "とう", "兄": "にい", "姉": "ねえ",
           "祖母": "ばあ", "祖父": "じい"}
# The whole family word as one token, which UniDic sometimes makes.
_FAMILY_WORDS = {
    "お母さん": "おかあさん", "お父さん": "おとうさん",
    "お兄さん": "おにいさん", "お姉さん": "おねえさん",
    "母さん": "かあさん", "父さん": "とうさん",
    "兄さん": "にいさん", "姉さん": "ねえさん",
    "お母様": "おかあさま", "お父様": "おとうさま",
    "お兄様": "おにいさま", "お姉様": "おねえさま",
    "お祖母さん": "おばあさん", "お祖父さん": "おじいさん",
    "お母ちゃん": "おかあちゃん", "お父ちゃん": "おとうちゃん",
}
_HONORIFIC = {"さん", "ちゃん", "様", "さま"}

# ── Whole words UniDic reads in a register the app does not teach ──

_WHOLE = {
    "日本": ("にっぽん", "にほん"),
    "明日": ("あす", "あした"),
    "私": ("わたくし", "わたし"),
    "何時": (None, "なんじ"),
    "何人": (None, "なんにん"),
    "何日": (None, "なんにち"),
    "何年": (None, "なんねん"),
    "何曜日": (None, "なんようび"),
    # かみて / しもて are the stage's sides; the words taught are じょうず, へた.
    "上手": ("かみて", "じょうず"),
    "下手": ("しもて", "へた"),
    # The day after tomorrow, as it is said: UniDic gives the formal
    # みょうごにち, which nobody says in a song or a conversation (plan 333).
    "明後日": ("みょうごにち", "あさって"),
    # Words UniDic gives a reading nobody means (plan 373): a surname, a
    # place, an old or a rare word written with the same kanji.
    "高原": ("たかはら", "こうげん"),
    "中腹": ("なかはら", "ちゅうふく"),
    "北山": ("ほくざん", "きたやま"),
    "小山": ("おやま", "こやま"),
    "西田": ("にした", "にしだ"),
    "土器": ("かわらけ", "どき"),
    "黒色": ("くろいろ", "こくしょく"),
    "前世": ("ぜんせい", "ぜんせ"),
    "品番": ("しなばん", "ひんばん"),
    "船便": ("せんびん", "ふなびん"),
    "塵取り": ("ごみとり", "ちりとり"),
    "三日月": ("みかつき", "みかづき"),
    "時々": ("じじ", "ときどき"),
    "年が": ("ねんが", "としが"),
    "割る": ("われる", "わる"),
    "科": ("とが", "か"),
    "通": ("とおり", "つう"),
    "偏": ("ぺん", "へん"),
    "刺": ("さし", "とげ"),
    "宴": ("えん", "うたげ"),
    "灯": ("あかり", "ひ"),
    "昼飯": ("ちゅうはん", "ひるめし"),
    "腹痛": ("はらいた", "ふくつう"),
}

# A spelling UniDic's lighter dictionary gets wrong at the head of an
# inflecting word: 丸い マリイ. (head of the surface, wrong, right)
# Since plan 373, adjectives whose old stem UniDic reads (緩い ゆりい,
# 醜い みにきい, 煙い けみい, 決まり悪い きまりわりい), and 書き留める, which is
# かきとめる.
_HEADS = (("言", "ゆ", "い"), ("丸", "まり", "まる"), ("込", "ご", "こ"), ("真ん丸", "まんまり", "まんまる"),
          ("緩", "ゆり", "ゆる"), ("醜", "みにき", "みにく"), ("煙", "けみ", "けむ"),
          ("生温", "なまぬり", "なまぬる"), ("悪", "わり", "わる"), ("決まり悪", "きまりわり", "きまりわる"),
          ("書き留", "かきとど", "かきと"))

# 何 before one of these is なに: 何を, 何が, 何も, 何か, 何に, 何へ,
# 何から, 何まで, 何より, 何や, 何やら, 何かしら, 何は (何はさておき,
# 何はともあれ). Not で (なんで "why" is a word), the copula (何だ, 何です
# are なん) or の (何の is なんの): 何 is なん before a t-, d- or n- sound
# and a counter, なに before the rest (plan 304).
_NANI_BEFORE = {"を", "が", "も", "か", "に", "へ", "から", "まで", "より",
                "や", "やら", "かしら", "は", "とか", "しか", "でも"}

# One, after 何 in "not a single one": 何一つ, 何ひとつ, 何一人, 何1つ
# (plan 304). 何十, 何百 are one token (なんじゅう, なんびゃく).
_ONE_HEADS = ("一", "ひと")
_ONE_DIGITS = ("1", "１")

# A word said in the negative, as UniDic gives its lemma (plan 304): the
# auxiliary ない, the adjective 無い (ない, ねえ), 無し, and ず (which ぬ
# and ません's ん are).
_SAID_IN_NEGATIVE = frozenset({"ない", "無い", "無し", "ず", "ぬ"})
_SENTENCE_END = frozenset("。！？!?")

# What sets its subject against the に before it, as UniDic gives the
# lemma: what it surpasses or falls short of -- まして, 増して (plan 304),
# 勝る, 劣る, 負ける, 比べる -- or what it is given in exchange for, 代える,
# 替える, 換える (plan 304b). Before one, 何にも is that に, "than
# anything", "for anything", and never the "not a thing" of なんにも,
# which stands where a を or a が would (何にも知らない, 何にも食べられ
# ない): なににも, negative or not -- 何にも代えられない, 何にも劣らない.
_MEASURED_AGAINST = frozenset({"況して", "まして", "増す", "勝る", "劣る", "負ける", "比べる"})
# UniDic files 代える, 替える and 換える under 変える, which is "change"
# too and takes を (何にも変えられない): the exchange is told by its kanji.
_EXCHANGED_FOR = ("代", "替", "換")


def _measured_against(tokens: list[dict], j: int) -> bool:
    """Whether the word tokens[j] leads to -- past an adverb, 何にも決して
    負けない -- sets its subject against a に (_MEASURED_AGAINST, plan
    304b)."""
    for t in tokens[j:]:
        lemma, surface = t.get("lemma"), t["surface"]
        if lemma in _MEASURED_AGAINST or surface in _MEASURED_AGAINST \
                or (lemma == "変える" and surface.startswith(_EXCHANGED_FOR)):
            return True
        if t.get("pos") != "adverb":
            return False
    return False


def _affirmed_ahead(tokens: list[dict], j: int) -> bool:
    """Whether the sentence from tokens[j] to its end says something
    (a verb or an adjective) and says none of it in the negative (plan
    304). 何にも。, the answer, says nothing: no."""
    said = False
    for t in tokens[j:]:
        if t["surface"] in _SENTENCE_END:
            break
        if t.get("lemma") in _SAID_IN_NEGATIVE and t.get("pos") in ("auxiliary", "adjective", "noun"):
            return False
        said = said or t.get("pos") in ("verb", "adjective")
    return said


# 〜中 read じゅう, "all through": after these it is never ちゅう.
_JUU_AFTER = {
    "世界", "日本", "国", "家", "町", "村", "体", "年", "日", "晩", "夜",
    "部屋", "学校", "会社", "街", "市", "県", "今日", "今年", "一日",
    "一年", "一晩", "世", "島", "店", "顔", "町内", "国内", "区",
}

# The things one draws: 描く is かく after them (絵を描く), えがく for
# the figurative sense (心に描く), which is UniDic's default.
_DRAWN = {"絵", "図", "漫画", "地図", "線", "円", "丸", "イラスト", "似顔絵", "顔"}

# What has a peak: 盛り after one and の is さかり (花の盛り, 夏の盛り,
# 人生の盛り); after anything else it may be a serving (ご飯の盛り).
_PEAK_OF = {"花", "桜", "梅", "紅葉", "春", "夏", "秋", "冬", "暑さ", "寒さ",
            "季節", "人生", "青春", "若さ"}

# The periods and events 今 is the prefix こん before: 今世紀, 今学期.
_KON_BEFORE = {
    "世紀", "学期", "年度", "大会", "回", "季", "期", "シーズン", "週末",
    "月末", "年末", "夏", "冬", "春", "秋", "国会", "次", "日", "晩", "朝",
    "夜", "週", "月", "年", "会期", "場所", "作", "号", "般", "後", "上半期",
    "下半期", "年間", "世", "生", "度", "戦", "大戦",
}

_PUNCT = set("。、！？!?,.，．「」『』（）()…・ 　")


def _to_hira(s: str) -> str:
    return "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in s or "")


def _is_kanji(c: str) -> bool:
    return "一" <= c <= "龯"


# What may follow a noun standing on its own: a case or binding particle.
_PARTICLE_AFTER = {"を", "が", "は", "も", "へ", "に", "で", "と", "の", "から",
                   "まで", "より", "や", "こそ", "さえ", "しか", "だけ"}


def _stands_alone(tokens: list[dict], i: int, after_adjectival: bool = False, before_a_mark: bool = False) -> bool:
    """Is the token at `i` a word of its own rather than the tail of a
    compound? A particle follows it, and what comes before it cannot
    take a suffix: nothing, punctuation, a particle, a verb, an
    adjective, an adverb, a pre-noun (この) -- or a noun that is itself
    adverbial (以来, 来月), which UniDic joins a suffix onto.
    `after_adjectival` counts a na-adjective's stem (一生懸命) as a
    word a noun can stand after; a suffix can, so it is off by default
    (積極|的). `before_a_mark` lets a mark follow it as a particle would
    (その間、: plan 306), for the nouns of _NOUN_ALONE alone -- a suffix
    before a comma (今月中、) stays the suffix it is."""
    after = tokens[i + 1]["surface"] if i + 1 < len(tokens) else ""
    if not (after in _PARTICLE_AFTER or (before_a_mark and after in _PUNCT)):
        return False
    if i == 0:
        return True
    before = tokens[i - 1]
    if before["surface"] in _PUNCT:
        return True
    b1, _b2, b3 = before.get("tags") or ("", "", "")
    if b1 == "形状詞" and after_adjectival:
        return True
    if b1 in ("名詞", "代名詞", "接頭辞", "形状詞", "接尾辞", ""):
        return b1 == "名詞" and b3 == "副詞可能" and not _is_numeral(before["surface"])
    return True


# One-kanji nouns UniDic reads by a reading the word alone never has in
# the app's sentences: (UniDic's, the word's).
_NOUN_ALONE = {
    "体": ("たい", "からだ"),
    "露": ("ろ", "つゆ"),
    "米": ("べい", "こめ"),
    "間": ("かん", "あいだ"),
}


_WORD_READINGS: dict[str, list[str]] | None = None


def deck_word_reading(char: str) -> list[str]:
    """The readings the vocab deck teaches for `char` as a word of its
    own (酒 さけ, 体 からだ・てい), in the deck's order."""
    global _WORD_READINGS
    if _WORD_READINGS is None:
        from content.vocab_data import VOCAB_BY_LEVEL

        table: dict[str, list[str]] = {}
        for entries in VOCAB_BY_LEVEL.values():
            for e in entries:
                k, kana = e.get("kanji") or "", e.get("kana") or ""
                if len(k) == 1 and kana:
                    for r in re.split(r"[;；/・、]", kana):
                        r = r.strip()
                        if r and r not in table.setdefault(k, []):
                            table[k].append(r)
        _WORD_READINGS = table
    return _WORD_READINGS.get(char, [])


# The weekdays a date writes in brackets, 10月15日（木）.
_WEEKDAY_READINGS = {"月": "げつ", "火": "か", "水": "すい", "木": "もく", "金": "きん", "土": "ど", "日": "にち"}


# What a sum or a frame is said with, whose 額 is がく (plan 272).
_SUMS_AND_FRAMES = frozenset({"円", "金", "お金", "金額", "請求", "合計", "総", "予算", "税", "料金", "賞状", "写真",
                              "絵", "ドル", "万", "億", "支払", "給料", "差", "全"})
# Whose 額 is a forehead (plan 272): 子どもの額.
_BODIES_OF = frozenset({"子ども", "子供", "こども", "彼", "彼女", "母", "父", "私", "僕", "俺", "赤ちゃん", "娘", "息子",
                        "妻", "夫", "人", "男", "女", "少年", "少女", "患者", "自分", "君", "あなた", "弟", "妹",
                        "兄", "姉", "友達", "祖母", "祖父"})
# A verb said up, after which 方 is a person (plan 272): 来られた方に.
_SAID_UP = frozenset({"れる", "られる", "為さる", "なさる", "いらっしゃる", "おっしゃる", "仰る", "下さる",
                      "くださる"})
# What a notice says of a person's state (plan 272): 妊娠中の方.
_STATES_OF_PEOPLE = ("車椅子", "車いす", "車イス", "妊娠中", "授乳中", "治療中", "通院中", "服用中", "入院中", "在学中", "障害",
                     "障がい")
# What only a person has, whose 方 before it and の is かた (plan 306):
# 同意のない方の発話, 拾った方のもの (the finder's).
_A_PERSONS = frozenset({"発話", "声", "名前", "お名前", "意見", "ご意見", "話", "お話", "気持ち", "顔", "連絡先", "住所",
                        "電話番号", "署名", "サイン", "荷物", "お荷物", "同意", "希望", "ご希望", "体調", "家族", "ご家族"})
# What a person is asked or said up to do, whose 方 is かた (plan 306):
# 上の方にもお越しいただけますか, 難しい方は…お知らせください.
_DONE_BY_PEOPLE = ("越し", "いらっしゃ", "おいで", "見え", "来場", "来店", "来社", "会い", "連絡", "知らせ", "申し出",
                   "申し込", "利用", "参加", "相談")
# What says the 回 is an inning (plan 272).
_INNINGS = frozenset({"点", "攻撃", "裏", "打者", "イニング", "延長", "先頭", "投手", "安打", "本塁打", "得点", "先制",
                      "勝ち越し", "同点", "逆転", "打", "ヒット", "ホームラン"})


# What sorts the people a notice speaks to (方 かた after it and の).
_SORTS_PEOPLE = ("付近", "周辺", "沿岸", "沿い", "地域", "在住", "地区", "希望", "該当", "一般", "対象", "年配", "高齢",
                 "外国", "初めて", "予約", "参加", "利用", "ご来場", "来場")


# What a dictionary says of a person, whose 方 after it and の is かた
# (plan 306): 学生 "student", 後任 "successor", 落とし主 "owner".
_PERSON_GLOSS = re.compile(r"\b(person|people|man|woman|men|women|child|children|boy|girl|student|pupil|teacher|"
                           r"employee|staff|worker|member|owner|successor|newcomer|new face|recruit|customer|"
                           r"guest|client|patient|visitor|participant|resident|user|applicant|passenger|parent|"
                           r"officer|official|manager|director|president|doctor|nurse|clerk|colleague|adult|"
                           r"elder|player|author|speaker|representative|candidate|volunteer|tenant|landlord|"
                           r"buyer|seller|partner|spouse|husband|wife|family|foreigner|beginner|expert|"
                           r"predecessor|superior|subordinate|senior|junior|friend|neighbou?r)s?\b")
# What one looks or goes toward (方 ほう, the direction: 先生の方を見た).
_TOWARD = frozenset({"見る", "向く", "向ける", "振り向く", "眺める", "行く", "来る", "歩く", "走る", "向かう",
                     "近付く", "近づく", "寄る", "戻る", "進む", "飛ぶ", "逃げる", "指す", "指差す"})


def _names_a_person(token: dict) -> bool:
    """Whether a noun is a person by the first gloss the deck or the
    dictionary gives it (学生 "student", 社員, 新人) -- never by a later one:
    上 is "above, up, ... superior (higher in rank)", and 上の方に置く is
    the top."""
    from study.morphology import _noun_meaning

    meaning = _noun_meaning(token.get("surface") or "", _to_hira(token.get("reading") or "")) or ""
    first = re.split(r"[,;]", meaning, maxsplit=1)[0]
    return bool(_PERSON_GLOSS.search(first.lower()))


def _asked_of_people(tokens: list[dict], k: int) -> bool:
    """Whether the clause from tokens[k] on asks a person, or says up of
    one, what only a person does: お越しいただけますか, ご利用いただけます,
    お知らせください -- an honorific prefix and a stem of _DONE_BY_PEOPLE,
    or いらっしゃる."""
    rest = tokens[k:]
    for q, t in enumerate(rest):
        if t["surface"] in ("。", "！", "？"):
            break
        surface = t["surface"]
        prefixed = q > 0 and rest[q - 1]["surface"] in ("お", "ご", "御")
        if (prefixed and surface.startswith(_DONE_BY_PEOPLE)) or surface.startswith(("いらっしゃ", "おいで")):
            return True
    return False


def _a_person_by_the_sentence(tokens: list[dict], i: int) -> bool:
    """Whether 方 at tokens[i] is a person by what its sentence says of it
    (plan 306; see the rule in correct_readings)."""
    n = len(tokens)
    prev, nxt = tokens[i - 1], (tokens[i + 1]["surface"] if i + 1 < n else "")
    after = tokens[i + 2]["surface"] if i + 2 < n else ""
    described = prev.get("pos") in ("verb", "auxiliary", "adjective")
    if nxt == "の" and after in _A_PERSONS:
        return described or prev["surface"] == "の"
    if nxt == "の" and after in ("もの", "物") and prev.get("pos") in ("verb", "auxiliary"):
        return True                    # (財布は拾った方のものになります)
    if nxt in ("に", "には", "は", "も", "が") and _asked_of_people(tokens, i + 1) \
            and not any(t.get("lemma") in ("置く", "入れる", "載せる", "乗せる", "並べる") for t in tokens[i + 1:]):
        return True                    # (上の方にもお越しいただけますか)
    if described and nxt in ("は", "には", "で", "も") and any(
            t["surface"] in ("ください", "下さい") for t in tokens[i + 1:]) and _asked_of_people(tokens, i + 1):
        return True                    # (足の悪い方で、…難しい方は…お知らせください)
    return False


def _compares(tokens: list[dict], i: int) -> bool:
    """Whether the sentence of 方 at tokens[i] compares two things: より,
    どちら, 比べる, or 方が before what it is more of (多い, いい)."""
    if any(t["surface"] in ("より", "どちら", "どっち", "どれ") or (t.get("lemma") or "").startswith("比べ")
           for t in tokens):
        return True
    return i + 2 < len(tokens) and tokens[i + 1]["surface"] == "が" and tokens[i + 2].get("pos") == "adjective"


@lru_cache(maxsize=2048)
def _thing_reading(head: str) -> str | None:
    """How 物 reads after `head`: as JMdict reads the word the two spell
    (洗濯物 もの, 危険物 ぶつ), ぶつ for a Sino word it lacks (液体物), or
    None where nothing says."""
    from content import vocab_jmdict_data as jmdict

    rows = [row for row in jmdict.by_kanji(head + "物", limit=4) if row.get("kanji") == head + "物"]
    for row in rows:
        kana = row.get("kana") or ""
        if kana.endswith(("もの", "ぶつ", "もつ")):
            return kana[-2:]
    return "ぶつ" if not rows else None


def _prefix_reading(prefix: str, lemma: str, said: str) -> str | None:
    """How a prefix reads before a noun read `said`: as JMdict reads the
    word the two spell (大怪我 おおけが), or None where it has none."""
    from content import vocab_jmdict_data as jmdict

    for row in jmdict.by_kanji(prefix + lemma, limit=4):
        kana = row.get("kana") or ""
        if row.get("kanji") == prefix + lemma and said and kana.endswith(said) and len(kana) > len(said):
            return kana[:-len(said)]
    return None


# 側 alone is そば, "beside", and 〜側 after a word is がわ, "the side of":
# UniDic has only the second (plan 333). A 側 that is its own word is
# read そば where it is said of a place, by what stands before it (a
# bare adverb or particle, or a noun's の) and what it is said with: a
# case particle, and for 〜の側, a verb of being, staying or going near.
# Never 見る側, こちらの側, 相手の側に立つ: those are a side.
_NEAR_VERBS = frozenset({
    "居る", "いる", "有る", "ある", "座る", "坐る", "置く", "寄る", "寄り添う", "近づく", "近付く",
    "付き添う", "控える", "眠る", "寝る", "待つ", "見守る", "離れる", "来る", "行く", "住む", "暮らす",
    "泣く", "歩く", "通る", "走る", "並ぶ", "咲く", "建つ", "止まる", "停まる", "腰掛ける", "寄せる",
    "引き寄せる", "呼ぶ", "眠れる", "立ち寄る", "通りかかる", "もたれる", "寄りかかる", "転がる",
})
_NEAR_CASES = frozenset({"に", "で", "を", "へ", "には", "にも", "にも", "から", "まで"})
_NEAR_BARE_CASES = frozenset({"に", "で", "を", "へ", "には", "にも", "まで"})
# the word before の that makes 〜の側 a side, not a place
_A_SIDE_OF = frozenset({
    "こちら", "そちら", "あちら", "どちら", "此方", "其方", "彼方", "何方", "こっち", "そっち", "あっち",
    "どっち", "相手", "敵", "味方", "反対", "向こう", "片", "両", "表", "裏", "内", "外", "右", "左",
    "自分", "自国", "相手方", "被害者", "加害者", "男", "女", "親", "子", "客", "店", "会社", "政府",
    "国", "貴方", "あなた方",
})
# where an empty place is said, 人気のない道: ひとけ, nobody there
_EMPTY_PLACES = frozenset({
    "道", "通り", "街", "町", "路地", "駅", "建物", "部屋", "家", "場所", "廊下", "公園", "山", "浜",
    "海岸", "夜道", "校舎", "病院", "森", "倉庫", "山道", "街角", "所", "ところ", "場", "ホーム",
    "ビル", "店", "教室", "階段", "港", "海", "島", "村", "裏道", "裏通り", "商店街", "地下道", "トンネル",
    "ロビー", "境内", "浜辺", "砂浜", "湖畔", "屋上", "広場", "校庭", "住宅街", "繁華街", "田舎道",
})
# 法の下に, 指導の下で: もと, "under" a rule, a guidance, a name (plan 333)
# -- never 机の下 or a thing that has an underside.
_UNDER_OF = frozenset({
    "法", "法律", "憲法", "指導", "監督", "責任", "管理", "支配", "保護", "影響", "約束", "契約", "名",
    "旗", "命令", "教え", "条件", "統制", "制度", "指揮", "庇護", "統治", "管轄", "体制", "原則", "方針",
    "合意", "同意", "監視", "保証", "協力", "援助", "支援", "指示", "圧力", "名義", "名目", "看護",
    "教育", "訓練", "治療", "加護", "導き", "計画", "意思", "意志", "決定", "判断",
})
# 寒気がする: さむけ, a chill -- かんき is the cold air (寒気団, 寒気が入る)
# 私の側に責任がある, 君の側にも問題が: the verb of being has an abstract
# subject, which is a side, がわ -- a place's ある is a thing standing there.
_ABSTRACT_SUBJECTS = frozenset({
    "責任", "問題", "原因", "非", "落ち度", "理由", "義務", "罪", "過失", "責め", "権利", "事情", "都合",
    "利点", "欠点", "余地", "必要", "可能性", "意味", "意見", "考え", "言い分", "失敗", "誤り", "間違い",
    "ミス", "悪い", "悪さ", "責", "自由", "資格", "権限", "力", "意図", "目的", "メリット", "デメリット",
})
_AFTER_A_PERSON = frozenset({"さん", "ちゃん", "くん", "君", "様", "さま", "たち", "達", "ら"})
_CHILL_VERBS = frozenset({"する", "為る", "感じる", "覚える", "走る"})


def _near_clause(tokens: list[dict], j: int) -> bool:
    """Whether a verb of being or going near is said in the clause that
    begins at token `j` (the clause ends at a stop)."""
    for t in tokens[j:j + 8]:
        if t["surface"] in ("。", "！", "？", "!", "?", "、", "，", "…"):
            return False
        if t.get("pos") in ("verb", "adjective") and t.get("lemma") in _NEAR_VERBS:
            if t["lemma"] in ("有る", "ある") and any(u["surface"] in _ABSTRACT_SUBJECTS for u in tokens):
                return False
            return True
    return False


def _chill(tokens: list[dict], j: int) -> bool:
    """寒気 at token `j` is said with the verb of feeling it."""
    k = j + 1
    if k >= len(tokens) or tokens[k]["surface"] not in ("が", "を", "も", "に", "は"):
        return False
    return any(t.get("lemma") in _CHILL_VERBS for t in tokens[k + 1:k + 5])


# ── A compound is read as the dictionary reads it (plan 373) ─────
# UniDic cuts a compound into its words and reads each as it is read
# alone: 水|道管 みず|どうかん, 無|愛想 む|あいそ, 腕|時計 うで|とけい,
# イギリス|人 いぎりす|にん. The course's own word, or JMdict's, says how
# the whole is said (すいどうかん, ぶあいそう, うでどけい), and its reading
# is shared back out among the pieces. Measured over the 31,587 lines the
# app says out loud: it changed 187 of them, and every one was read by
# hand beside the voice's own reading.
_COMPOUND_PARTS = 4
_NOT_IN_A_COMPOUND = frozenset({"particle", "auxiliary", "symbol", "adverb", "adnominal", "conjunction",
                                "interjection", "pronoun"})
# Compounds neither the course nor JMdict writes.
_COMPOUNDS_SAID = {
    "朝食前": "ちょうしょくまえ", "昼食前": "ちゅうしょくまえ", "夕食前": "ゆうしょくまえ",
    "差し出し人": "さしだしにん", "三味線": "しゃみせん",
    "バス会社": "ばすがいしゃ",      # (かいしゃ to JMdict, where every other one is がいしゃ)
}
_DECK_COMPOUNDS: dict[str, set[str]] | None = None
_LONG_VOWEL = {**dict.fromkeys("あかさたなはまやらわがざだばぱぁゃゎ", "あ"),
               **dict.fromkeys("いきしちにひみりぎじぢびぴぃ", "い"),
               **dict.fromkeys("うくすつぬふむゆるぐずづぶぷぅゅゔ", "う"),
               **dict.fromkeys("えけせてねへめれげぜでべぺぇ", "え"),
               **dict.fromkeys("おこそとのほもよろをごぞどぼぽぉょ", "お")}


def _drawn_out(reading: str) -> str:
    """A reading with every ー spelled as the vowel it holds (かーど,
    かあど), so two spellings of one reading compare equal."""
    out = ""
    for c in _to_hira(reading):
        out += _LONG_VOWEL.get(out[-1:], c) if c == "ー" else c
    return out


@lru_cache(maxsize=8192)
def _compound_readings(word: str) -> tuple[frozenset[str], str | None, bool]:
    """Every reading the course and JMdict give `word`, the one it is read
    by when the sentence's own is none of them, and whether that one is
    the course's: the course's, or
    JMdict's where the course has no such word -- None where that is two
    readings (人気のない). The pool is the dictionary without the course's
    words (scripts/prune_pool_overlap.py), so neither alone knows them
    all: 図書館 is ずしょかん to the pool, 外出 そとで."""
    global _DECK_COMPOUNDS
    if _DECK_COMPOUNDS is None:
        from content.vocab_data import VOCAB_BY_LEVEL

        table: dict[str, set[str]] = {}
        for entries in VOCAB_BY_LEVEL.values():
            for e in entries:
                kanji = e.get("kanji") or ""
                if len(kanji) > 1:
                    table.setdefault(kanji, set()).update(
                        _drawn_out(r.strip()) for r in re.split(r"[;；/・、]", e.get("kana") or "") if r.strip())
        _DECK_COMPOUNDS = table
    from content import vocab_jmdict_data as jmdict

    if word in _COMPOUNDS_SAID:
        return frozenset({_COMPOUNDS_SAID[word]}), _COMPOUNDS_SAID[word], True
    taught = _DECK_COMPOUNDS.get(word) or set()
    listed = {_drawn_out(row["kana"]) for row in jmdict.by_kanji(word, limit=8) if row.get("kana")}
    first = taught or listed
    return frozenset(taught | listed), (next(iter(first)) if len(first) == 1 else None), bool(taught)


@lru_cache(maxsize=4096)
def _read_so_elsewhere(word: str, reading: str) -> bool:
    """Whether JMdict has `word` read this way with some of its kanji in
    kana: it files a word under one spelling, so 奴等 is only めら to it, and
    やつら is 奴ら's. (案内書 is no spelling of 案内所.)"""
    from content import vocab_jmdict_data as jmdict

    return any(kanji[:1] == word[:1] and all(c in word for c in kanji if _is_kanji(c))
               for row in jmdict.by_kana(_to_hira(reading), limit=8) for kanji in [row.get("kanji") or ""])


def _apart(a: str, b: str) -> int:
    """How far two readings are, a voiced or a doubled sound counting half
    what another sound does."""
    row = [2 * j for j in range(len(b) + 1)]
    for i, x in enumerate(a, 1):
        last, row[0] = row[0], 2 * i
        for j, y in enumerate(b, 1):
            same = 0 if x == y else 1 if _unvoiced(x) == _unvoiced(y) or y == "っ" else 2
            last, row[j] = row[j], min(last + same, row[j] + 2, row[j - 1] + 2)
    return row[-1]


_VOICED = str.maketrans("がぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽ", "かきくけこさしすせそたちつてとはひふへほはひふへほ")


def _unvoiced(c: str) -> str:
    return c.translate(_VOICED)


@lru_cache(maxsize=4096)
def _readings_of_kanji(char: str) -> frozenset[str]:
    """The readings of one kanji, the course's and KANJIDIC2's, okurigana
    and voicing off: 朝 is あさ, ちょう."""
    from content.kanji_data import KANJI_BY_LEVEL
    from study.furigana import _pool_readings

    taught = next((e.get("kana") for entries in KANJI_BY_LEVEL.values() for e in entries if e["kanji"] == char), None)
    said = _to_hira(f"{taught or ''} {_pool_readings(char) or ''}")
    return frozenset(_unvoiced(x) for x in re.split(r"[^ぁ-ゖー]+", said) if x)


def _shared_out(whole: str, words: list[str], parts: list[str]) -> list[str]:
    """`whole` cut into one reading per word, a lone kanji on a reading of
    its own (ちょう over 朝 in 朝食前) and each as near as can be to the one
    the word had: すいどうかん over 水, 道管 is すい, どうかん."""
    if whole in _CUT_AT:
        return [whole[:_CUT_AT[whole]], whole[_CUT_AT[whole]:]] if len(parts) == 2 else [whole]
    cuts = [[]]
    for left in range(len(parts), 0, -1):
        cuts = [[*cut, whole[at:end]] for cut in cuts for at in [sum(map(len, cut))]
                for end in ([len(whole)] if left == 1 else range(at + 1, len(whole) - left + 2))]
    return min(cuts, key=lambda cut: (
        sum(len(w) == 1 and _is_kanji(w) and _unvoiced(c) not in _readings_of_kanji(w) for w, c in zip(words, cut)),
        sum(_apart(a, b) for a, b in zip(parts, cut)), -sum(a == b for a, b in zip(parts, cut))))


# 一昨|昨日: a reading that divides at neither kanji.
_CUT_AT = {"さきおととい": 2}


def _read_compounds(tokens: list[dict], surf: list[str], out: list[str]) -> None:
    n = len(tokens)
    i = 0
    while i < n:
        for size in range(min(_COMPOUND_PARTS, n - i), 1, -1):
            run = tokens[i:i + size]
            # A number's words are its counter's (above), and what follows
            # one is no word of its own: 一本|分, 三日|中.
            if any(t.get("pos") in _NOT_IN_A_COMPOUND or _is_numeral(t["surface"])
                   or all("ぁ" <= c <= "ゖ" for c in t["surface"]) for t in run) \
                    or any(a.get("end") != b.get("start") for a, b in zip(run, run[1:])) \
                    or (i > 0 and _numeral_class(surf[i - 1][:1]) is not None) \
                    or (i > 1 and run[0].get("pos") == "suffix" and _numeral_class(surf[i - 2][-1:]) is not None) \
                    or (run[-1].get("pos") == "verb" and surf[i + size - 1].startswith("通し")) \
                    or surf[i] == "御" or surf[i + size - 1] in ("行き", "様") or (surf[i + size - 1] == "中" and len(surf[i]) == 1) \
                    or not any(_is_kanji(c) for c in "".join(surf[i:i + size])):
                continue
            known, said, taught = _compound_readings("".join(surf[i:i + size]))
            if not known:
                continue
            now = [_drawn_out(r) for r in out[i:i + size]]
            if said and "".join(now) != said and ("".join(now) not in known or taught) and len(said) >= size \
                    and (taught or not _read_so_elsewhere("".join(surf[i:i + size]), "".join(out[i:i + size]))):
                for k, r in enumerate(_shared_out(said, surf[i:i + size], now)):
                    if r != now[k]:
                        out[i + k] = r
            i += size - 1
            break
        i += 1


# ── Which word the kanji is, by what the sentence says (plan 373) ─
# One kanji is two words, and UniDic reads the one it prefers whatever
# stands beside it: 実 is じつ in オリーブの実から, 種 is しゅ in 種をまく, 金 is
# かね in 金の時計. Each rule below names what tells the two apart, and
# leaves UniDic's reading where nothing does. Both sides of each are
# pinned in tests/test_furigana_context.py.
_CASE = frozenset({"を", "が", "に", "は", "も", "の", "と", "で", "や", "へ", "から", "まで"})
_SOWN = frozenset({"撒く", "蒔く", "播く", "まく", "植える", "育てる", "除く", "芽", "畑"})
_SEED_OF = frozenset({"笑い", "心配", "悩み", "争い", "話", "議論", "不安", "喧嘩", "けんか", "飯", "頭痛", "苦労", "話題"})
_OF_GOLD = frozenset({"時計", "折り紙", "指輪", "延べ棒", "メダル", "ネックレス", "鎖", "卵", "斧", "像", "冠", "糸", "杯", "扇"})
_METALS = frozenset({"銀", "銅", "鉛", "鉄", "プラチナ", "ダイヤ", "ダイヤモンド"})
_WON_AT = frozenset({"オリンピック", "五輪", "パラリンピック", "世界選手権", "選手権", "大会"})
_FIGURES = frozenset({"三角", "三角形", "四角形", "五角形", "六角形", "多角形", "正方形", "長方形", "平行四辺", "平行四辺形",
                      "図形", "直角"})
_HORNED = frozenset({"牛", "鹿", "羊", "山羊", "ヤギ", "鬼", "サイ", "カタツムリ", "かたつむり", "カブトムシ", "トナカイ", "竜"})
_PASSED_UNDER = frozenset({"門", "鳥居", "のれん", "暖簾", "トンネル", "アーチ", "ゲート", "ロープ", "戸"})
_WOVEN = frozenset({"ウール", "麻", "絹", "シルク", "ポリエステル", "ナイロン", "素材", "シャツ", "Tシャツ", "生地", "布"})
_EATEN = frozenset({"メニュー", "料理", "カレー", "味", "ラーメン", "ソース", "スープ", "唐辛子", "キムチ", "食べ物", "食べ", "食べる",
                    "わさび", "カレーライス"})
_WAYS = frozenset({"先頭", "道", "山道", "夜道", "先", "前", "後", "上手", "真ん中", "裏通り", "通り", "坂道"})
_FOLDED_IN_THREE = frozenset({"折り", "折", "指", "編み", "巴", "葉", "角", "揃い", "子", "葉葵", "星"})
_FLAVOURS = frozenset({"しょうゆ", "醤油", "塩", "しお", "みそ", "味噌", "バター", "だし", "ゆず", "梅", "抹茶"})
_FRIGHTENED = frozenset({"猫", "犬", "人", "子供", "子ども", "妹", "弟", "友達", "私", "彼", "彼女", "僕", "俺", "鳥", "姉", "兄"})
_PLACES_TO_FACE = frozenset({"デパート", "本屋", "駅", "店", "公園", "銀行", "郵便局", "学校", "病院", "ホテル", "コンビニ",
                             "スーパー", "出口", "階段", "トイレ", "窓", "海", "山", "川"})
_WORN_ON_FEET = frozenset({"靴", "くつ", "ブーツ", "靴下", "くつ下", "スリッパ", "サンダル", "スニーカー", "足袋", "ストッキング",
                           "手袋", "下駄"})
_TAKES_MINUTES = frozenset({"着く", "行く", "行ける", "出来る", "できる", "来る", "終わる", "終える", "遅れる", "後れる", "おくれる",
                            "進む", "歩く", "帰る"})
_BLESSED_AT = frozenset({"神社", "お寺", "寺", "神棚", "厄", "お守り", "護符", "祈祷", "巫女"})


def _an_adverbial_noun(token: dict) -> bool:
    """今日, 全部, 大体: a noun that stands before another without joining it."""
    return (token.get("tags") or ("", "", ""))[2] == "副詞可能"


def _joined(tokens: list[dict], i: int) -> bool:
    """Whether the noun at `i` is the tail of a compound with the noun
    before it: 会社 in 配送会社, never in 昨日会社に."""
    if i == 0:
        return False
    before = tokens[i - 1]
    return (before.get("pos") == "noun" and before.get("end") == tokens[i].get("start")
            and not _is_numeral(before["surface"]) and not _an_adverbial_noun(before))


def _read_by_sense(tokens: list[dict], surf: list[str], out: list[str]) -> None:
    n = len(tokens)
    lemmas = [t.get("lemma") or t["surface"] for t in tokens]
    here = set(surf) | set(lemmas)

    def at(k):
        return surf[k] if 0 <= k < n else ""

    def lemma(k):
        return lemmas[k] if 0 <= k < n else ""

    for i, t in enumerate(tokens):
        s, r, pos = surf[i], out[i], t.get("pos")
        prev, nxt = at(i - 1), at(i + 1)

        # -- a noun that is two words --
        if s == "実" and r == "じつ" and prev == "の" and tokens[i - 2].get("pos") == "noun" \
                and nxt in ("から", "の", "は", "も", "や", "と"):
            out[i] = "み"                                   # オリーブの実から, ヤシの実の殻
        elif s == "種" and r == "しゅ" and pos == "noun" and nxt in _CASE and (
                (prev == "の" and at(i - 2) in _SEED_OF) or here & _SOWN):
            if prev not in ("この", "その", "あの", "どの", "ある", "各", "同", "両"):
                out[i] = "たね"                              # 笑いの種, 種をまく; この種の昆虫
        elif s == "柄" and r == "がら" and nxt in ("が", "の", "を", "は") \
                and lemma(i + 2) in ("長い", "短い", "折れる", "取れる", "抜ける", "握る", "太い", "細い"):
            out[i] = "え"                                   # 傘の柄が折れた; 柄が派手だ
        elif s == "分" and r == "ぶん" and nxt in ("が", "の") and prev in ("に", "は", "", "、") \
                and lemma(i + 2) in ("有る", "ある", "悪い"):
            out[i] = "ぶ"                                   # 彼のほうに分がある
        elif s == "上手" and nxt == "を" and at(i + 2).startswith("行"):
            out[i] = "うわて"
        elif s == "角" and r == "かど" and here & _FIGURES:
            out[i] = "かく"                                  # 三角形の二つの角
        elif s == "角" and r == "かど" and here & _HORNED:
            out[i] = "つの"
        elif s == "値" and r == "あたい" and nxt in ("を", "が", "も") and (
                lemma(i - 1) in ("高い", "安い", "良い", "いい")
                or lemma(i + 2) in ("付ける", "崩す", "上がる", "下がる", "張る", "吊り上げる")):
            out[i] = "ね"                                   # 高い値をつける; xの値を求める
        elif s == "分別" and r == "ぶんべつ" and nxt in ("が", "も", "の", "は") \
                and lemma(i + 2) in ("有る", "ある", "無い", "ない", "足りる") and not here & {"ごみ", "ゴミ", "資源", "収集"}:
            out[i] = "ふんべつ"
        elif s == "金" and r == "かね" and pos == "noun" and prev != "お" and (
                (nxt == "の" and at(i + 2) in _OF_GOLD)
                or (nxt in ("や", "と", "か") and at(i + 2) in _METALS) or (prev in ("と", "や", "か") and at(i - 2) in _METALS)
                or (nxt == "を" and lemma(i + 2) in ("取る", "獲る") and here & _WON_AT)
                or "輝く" in here):
            out[i] = "きん"                                  # 金の時計, 鉛と金; 金の切れ目, お金
        elif s == "綿" and r == "わた" and here & _WOVEN:
            out[i] = "めん"
        elif s == "悪" and r == "わる" and pos == "noun" and nxt in _CASE | {"だ", "です"}:
            out[i] = "あく"
        elif s == "公" and r == "こう" and nxt in ("の", "に") and not _joined(tokens, i):
            out[i] = "おおやけ"
        elif s == "仏" and r == "ふつ" and (nxt in _CASE or nxt in ("だ", "です", "") or nxt in _PUNCT) and not _joined(tokens, i):
            out[i] = "ほとけ"
        elif s == "鉢" and r == "ばち" and not _joined(tokens, i):
            out[i] = "はち"
        elif s == "殿" and r == "との" and (
                (nxt == "を" and lemma(i + 2) in ("務める", "勤める", "歩く", "走る", "引き受ける"))
                or (prev == "の" and at(i - 2) in ("列", "隊列", "行列", "隊", "軍"))):
            out[i] = "しんがり"
        elif s == "利根" and r == "とね" and nxt != "川":
            out[i] = "りこん"
        elif s == "異" and r == "い" and nxt == "に" and lemma(i + 2) in ("為る", "する"):
            out[i] = "こと"
        elif s == "主" and r == "ぬし" and nxt == "と" and at(i + 2) == "し" and at(i + 3) == "て":
            out[i] = "しゅ"                                  # 主として
        elif s == "冠" and nxt == "たる":
            out[i] = "かん"
        elif s == "万" and r == "よろず" and nxt == "やむ":
            out[i] = "ばん"
        elif s == "他" and r == "た" and nxt == "に":
            out[i] = "ほか"
        elif s == "数" and r == "かず" and prev == "の" and at(i - 2) in ("正", "負"):
            out[i] = "すう"
        elif s == "人" and r in ("にん", "ひと") and i > 0 and (tokens[i - 1].get("tags") or ("",) * 3)[2] == "地名":
            out[i] = "じん"                                  # カナダ人
        elif s == "君" and r == "くん" and i > 0 and (tokens[i - 1].get("pos") == "adverb" or _an_adverbial_noun(tokens[i - 1])):
            out[i] = "きみ"                                  # 大体君と同じ
        elif s == "札" and r == "ふだ" and prev == "お" and not here & _BLESSED_AT:
            out[i] = "さつ"                                  # お札の枚数

        elif s in ("不", "無") and r in ("ふ", "む") and nxt in _BU_WORDS[s]:
            out[i] = "ぶ"                                   # 不器用, 無作法; 無気力
        elif s == "判" and r == "はん" and _is_numeral(prev) and at(i - 2).upper() in ("A", "B", "Ａ", "Ｂ"):
            out[i] = "ばん"                                  # A4判; 新しい判
        elif s == "七" and r == "なな" and prev == "・" and "五・七・五" in "".join(surf[max(0, i - 8):i + 3]):
            out[i] = "しち"                                  # 五・七・五・七・七, a poem's count; 二・三・七
        elif s == "明日" and r == "みょうにち":
            out[i] = "あした"

        # -- where it stands --
        elif s == "家" and r == "いえ" and prev == "お" and nxt not in ("騒動", "芸", "柄", "断絶", "再興", "元"):
            out[i] = "うち"                                  # お家に帰る; お家騒動
        elif s == "後" and r == "あと" and prev == "その" and nxt and nxt not in _PUNCT \
                and tokens[i + 1].get("pos") not in ("particle", "auxiliary", "suffix", "symbol"):
            out[i] = "ご"                                   # その後どこで会ったの; その後で
        elif s == "時の間" and _is_numeral(prev):
            out[i] = "じのあいだ"                            # 4時の間; 時の間に, "in a moment"
            if prev in ("4", "４", "四"):
                out[i - 1] = "よ"
        elif s == "年" and r == "とし" and nxt == "に" and (_is_numeral(at(i + 2)) or at(i + 2) == "数"):
            out[i] = "ねん"                                  # 年に五分, 年に数回; 年に似合わず
        elif s == "分" and r == "ふん" and _is_numeral(prev) and nxt == "の" and at(i + 2) in ("利息", "利子", "金利"):
            out[i - 1], out[i] = read_numeral(prev) or out[i - 1], "ぶ"   # 五分の利息; 五分の遅れ
        elif s == "中" and r == "ちゅう" and nxt in _CASE and (i == 0 or prev in _PUNCT):
            out[i] = "なか"
        elif s == "中" and r in ("なか", "じゅう") and prev == "日" and _is_numeral(at(i - 2)):
            alone = not _is_numeral(at(i - 3)) and _numeral_value(at(i - 2)) == 1
            out[i] = "じゅう" if alone else "ちゅう"             # 一日中; 二、三日中に
        elif s == "町中" and r == "まちなか" and (
                nxt == "が" or (nxt == "に" and lemma(i + 2) in ("知る", "広まる", "知れ渡る", "響く"))
                or (nxt == "の" and at(i + 2) in ("人", "人々"))):
            out[i] = "まちじゅう"                              # 町中がお祝いした; 町中を歩く
        elif s == "中気" and nxt == "温" and prev in ("年", "日"):
            out[i] = "じゅうき"                               # 一年|中気|温: cut wrong, 一年中 気温
        elif s == "上" and r == "じょう" and prev.endswith(("が", "は", "も", "の")) and nxt in _CASE:
            out[i] = "うえ"
        elif s == "下" and r in ("もと", "か") and prev in ("つ", "番"):
            out[i] = "した"                                  # もう一つ下の階, 一番下
        elif s == "下" and r == "した" and ((nxt == "の" and at(i + 2) == "下" and prev != "の")
                                        or (prev == "の" and at(i - 2) == "下" and at(i - 3) != "の")):
            out[i] = "げ"                                   # 下の下だ
        elif s == "家" and r in ("や", "か") and nxt in _CASE and i >= 2 \
                and prev in ("日", "度", "晩", "回", "人") and _is_numeral(at(i - 2)):
            out[i] = "いえ"                                  # 一度家に帰る
        elif s == "後" and r == "ご" and prev == "この" and nxt != "に":
            out[i] = "あと"
        elif s == "間" and r == "ま" and prev == "ない" and nxt in ("も", "は", "に"):
            out[i] = "あいだ"                                 # 私がいない間も
        elif s == "分間" and nxt == "に" and at(i + 2).startswith("合"):
            out[i - 1], out[i] = read_numeral(at(i - 1)) or out[i - 1], "ぶんま"   # 十分|間に合う
        elif s == "箱" and r == "ばこ" and i > 0 and _an_adverbial_noun(tokens[i - 1]):
            out[i] = "はこ"
        elif s == "口" and r == "くち" and prev == "出入り":
            out[i] = "ぐち"
        elif s == "輪" and r == "りん" and nxt == "に" and lemma(i + 2) in ("成る", "なる"):
            out[i] = "わ"
        elif s == "出" and r == "で" and prev == "お" and nxt.startswith(("で", "に")):
            out[i] = "い"                                   # お出での節
        elif s == "所" and at(i - 2) == "ほか" and prev == "ん":
            out[i] = "じょ"                                  # ほかん所, 保管所 spelled in kana
        elif s == "乾" and r == "から" and nxt == "しいたけ":
            out[i] = "ほし"
        elif s == "棟" and r == "むね" and (_is_numeral(prev) or prev.isascii() and prev.isalpha() or prev in ("第", "各", "全")):
            out[i] = "とう"                                  # B棟, 三棟
        elif s == "草の根" and prev == "ほうれん":
            out[i] = "そうのね"
        elif s == "巻" and r == "まき" and (_is_numeral(prev) or prev == "何"):
            out[i] = "かん"
        elif s == "足" and r == "あし" and _is_numeral(prev) and here & _WORN_ON_FEET:
            out[i] = "そく"
        elif s == "日ごろ" and prev == "何":
            out[i] = "にちごろ"
        elif s == "千秋" and prev == "日" and at(i - 2) == "一":
            out[i - 1], out[i] = "じつ", "せんしゅう"
        elif s == "酸化" and prev == "一":
            out[i - 1] = "いっ"
        elif s == "味" and r == "み" and i > 0 and (prev in _FLAVOURS or all("ァ" <= c <= "ー" for c in prev)):
            out[i] = "あじ"
        elif s == "長" and prev.endswith("部") and out[i - 1].endswith("べ"):
            out[i - 1] = out[i - 1][:-1] + "ぶ"              # 堀部長 is 部長, and Mr or Ms 堀
        elif s == "大なり" and at(i + 1) == "小":
            out[i] = "だいなり"
        elif s == "仰" and r == "あおぐ":
            out[i] = "お"                                   # 仰っしゃいます
        elif s == "軽々" and r == "けいけい" and nxt == "と":
            out[i] = "かるがる"
        elif s == "難し" and r == "がたし" and prev == "は":
            out[i] = "かたし"
        elif s == "暮らし向き" and prev in ("一人", "二人"):
            out[i] = "ぐらしむき"

        # -- minutes, or enough --
        elif s == "十分" and r == "じゅうぶん" and (
                prev == "時" or lemma(i + 1) in ("遅れる", "後れる", "おくれる")
                or (nxt == "で" and lemma(i + 2) in _TAKES_MINUTES)):
            out[i] = "じゅっぷん"                              # 九時十分, 十分で着く; 十分で足りる
        elif s == "何分" and r == "なにぶん" and nxt in ("ごと", "おき", "ぐらい", "くらい", "ほど", "前", "後", "間", "か", "です", "かかる"):
            out[i] = "なんぷん"

        # -- a compound's voiced tail --
        elif s in _TAILS and r == _TAILS[s][0] and _joined(tokens, i):
            out[i] = _TAILS[s][1]
        elif s == "川" and r == "かわ" and i > 0 and _joined(tokens, i) \
                and (tokens[i - 1].get("tags") or ("", ""))[1] == "固有名詞":
            out[i] = "がわ"                                  # セーヌ川
        elif s == "頃" and r == "ころ" and i > 0 and tokens[i - 1].get("pos") in ("noun", "suffix"):
            out[i] = "ごろ"
        elif s == "付け" and r == "つけ" and prev in ("日", "月") and i > 1 and _is_numeral(at(i - 2)):
            out[i] = "づけ"

        # -- a verb or an adjective that is two --
        elif s.startswith("行") and r.startswith("おこな") and (
                (prev == "を" and at(i - 2) in _WAYS)
                or (nxt == "て" and lemma(i + 2) == "居る" and lemma(i + 3) in ("間", "あいだ") and "を" not in surf[:i])):
            out[i] = "い" + r[3:]                           # 先頭を行く; 注文を行う
        elif s == "強い" and r == "しい" and nxt == "に" and lemma(i + 2) in ("為る", "する", "成る", "なる"):
            out[i] = "つよい"                                 # 強いにする, the setting; 仕事を強いる
        elif s == "得る" and r == "うる" and prev in ("を", "も", "が", "は"):
            out[i] = "える"                                  # 名声を得る; あり得る
        elif s.startswith("接") and lemmas[i] == "接ぐ" and r.startswith("は"):
            out[i] = "つ" + r[1:]
        elif s.startswith("通") and r.startswith("どお") and pos == "verb":
            out[i] = "と" + r[1:]                            # 立ち通した; 立ち通しだ, the noun
        elif s.startswith("深") and r.startswith("ぶか") and i > 0 and not _joined(tokens, i):
            out[i] = "ふ" + r[1:]
        elif s.startswith("辛") and r.startswith("つら") and here & _EATEN:
            out[i] = "から" + r[2:]
        elif s.startswith("潜") and r.startswith("もぐ") and prev == "を" and at(i - 2) in _PASSED_UNDER:
            out[i] = "くぐ" + r[2:]
        elif s.startswith("汚れ") and r.startswith("よご") and prev == "が" and at(i - 2) == "耳":
            out[i] = "けが" + r[2:]
        elif s.startswith("堪え") and r.startswith("こらえ") and prev == "に":
            out[i] = "こた" + r[2:]
        elif s.startswith("空か") and r.startswith("あか") and here & {"腹", "お腹", "おなか", "小腹"}:
            out[i] = "す" + r[1:]
        elif s.startswith("脅かし") and r.startswith("おびやか") and prev == "を" and at(i - 2) in _FRIGHTENED:
            out[i] = "おど" + r[3:]
        elif s.startswith("振り返") and r.startswith("ぶり"):
            out[i] = "ふ" + r[1:]
        elif s == "注し" and r == "ちゅうし" and here & {"酒", "お酒", "杯", "油", "目薬", "お茶", "水"}:
            out[i] = "さし"
        elif s == "方" and r == "かた" and ((prev == "の" and at(i - 2) in ("庭", "お庭"))
                                        or (lemma(i - 1) == "有る" and prev == "ある" and at(i - 2) in ("が", "の")
                                            and at(i - 3) in _PLACES_TO_FACE)):
            out[i] = "ほう"                                  # デパートがある方; 心当たりのある方


# The words 不 and 無 are ぶ before.
_BU_WORDS = {"不": frozenset({"器用", "格好", "気味", "作法", "用心", "細工"}),
             "無": frozenset({"器用", "作法", "愛想", "遠慮", "礼", "事", "骨", "様"})}

# What a noun's first sound does as the tail of a compound (_joined).
_TAILS = {"会社": ("かいしゃ", "がいしゃ"), "係": ("かかり", "がかり"), "袋": ("ふくろ", "ぶくろ"),
          "玉": ("たま", "だま"), "沿い": ("そい", "ぞい")}


@lru_cache(maxsize=2048)
def _tail_spelled_in_kana(head: str, tail: str) -> str | None:
    """How the one kanji `tail` reads after `head`, a word's beginning a
    page spells in kana: たんじょう日 び, しゅく日 じつ, きっさ店 てん, as the
    course's own words (誕生日, 祝日, 喫茶店) read them."""
    global _DECK_BY_TAIL
    if _DECK_BY_TAIL is None:
        from content.vocab_data import VOCAB_BY_LEVEL

        table: dict[str, set[str]] = {}
        for entries in VOCAB_BY_LEVEL.values():
            for e in entries:
                kanji = e.get("kanji") or ""
                if len(kanji) > 1 and all(_is_kanji(c) for c in kanji):
                    table.setdefault(kanji[-1], set()).update(
                        _to_hira(r.strip()) for r in re.split(r"[;；/・、]", e.get("kana") or "") if r.strip())
        _DECK_BY_TAIL = table
    found = {r[len(head):] for r in _DECK_BY_TAIL.get(tail, ()) if r.startswith(head) and len(r) > len(head)}
    found = {r for r in found if _unvoiced(r) in _readings_of_kanji(tail)}
    return found.pop() if len(found) == 1 else None


_DECK_BY_TAIL: dict[str, set[str]] | None = None


def _read_after_numbers(tokens: list[dict], surf: list[str], out: list[str]) -> None:
    """What a number does inside a word of its own, once its counters are
    read (plan 373)."""
    n = len(tokens)
    for i, s in enumerate(surf):
        prev, nxt = surf[i - 1] if i else "", surf[i + 1] if i + 1 < n else ""
        if s == "二" and prev == "真っ" and nxt == "つ":
            out[i] = "ぷた"
        elif s == "六" and prev in ("明け", "暮れ") and nxt == "つ":
            out[i] = "む"
        elif s in ("三", "四", "六") and nxt == "つ" and i + 2 < n and surf[i + 2] in _FOLDED_IN_THREE:
            out[i] = {"三": "み", "四": "よ", "六": "む"}[s]       # 三つ折り, 四つ角
        elif s == "十" and surf[i + 1:i + 4] == ["中", "八", "九"]:
            out[i:i + 4] = ["じっ", "ちゅう", "はっ", "く"]
        elif s == "十" and nxt == "進" and not _is_numeral(prev):
            out[i] = "じっ"
        elif s == "四" and out[i] == "し" and nxt in _KST_COUNTERS | _H_COUNTERS:
            out[i] = "よん"                                   # 週四回
        elif s == "文字" and out[i] == "もじ" and prev == "十" and not (i > 1 and _is_numeral(surf[i - 2])):
            out[i] = "もんじ"
        elif s == "千" and out[i] == "せん" and prev in ("3", "３"):
            out[i] = "ぜん"
        elif s == "分" and surf[i - 1:i + 3] == ["五", "分", "五", "分"]:
            out[i] = out[i + 2] = "ぶ"
        elif len(s) == 1 and _is_kanji(s) and i and len(prev) > 1 and all("ぁ" <= c <= "ゖ" for c in prev) \
                and tokens[i - 1].get("pos") in ("noun", "verb") and tokens[i - 1].get("end") == tokens[i].get("start"):
            said = _tail_spelled_in_kana(prev, s)
            if said:
                out[i] = said


def correct_readings(tokens: list[dict], word_reading=deck_word_reading) -> list[str]:
    """The readings of `tokens`, each put right where its context says.

    `tokens` are dicts with surface, reading (hiragana), pos, lemma and
    `tags` (UniDic's pos1-3) -- a sentence's morphemes in order.
    Returns one reading per token, the tokenizer's own wherever no rule
    applies. `word_reading` gives a kanji's readings as a word of its
    own; the vocab deck's by default.
    """
    out = [t["reading"] for t in tokens]
    surf = [t["surface"] for t in tokens]
    n = len(tokens)

    def nxt(i):
        return surf[i + 1] if i + 1 < n else ""

    def prev(i):
        return surf[i - 1] if i > 0 else ""

    for i, t in enumerate(tokens):
        s, r = surf[i], out[i]

        # Whole words.
        if s in _FAMILY_WORDS:
            out[i] = _FAMILY_WORDS[s]
            continue
        if s in _WHOLE:
            wrong, right = _WHOLE[s]
            if wrong is None or r == wrong:
                out[i] = right
            continue

        # 一国, 一種, 一般: 一 read いっ before a voiceless k-, s-, t- or
        # h- the tables do not count (h then p: 一方 いっぽう) (plan 272).
        if s == "一" and r == "いち" and i + 1 < n and prev(i) != "第" and (
                tokens[i + 1]["pos"] == "suffix" or (tokens[i + 1]["pos"] == "noun" and len(nxt(i)) == 1)) \
                and _is_kanji(nxt(i)[:1]) and out[i + 1] and out[i + 1][0] in "かきくけこさしすせそたちつてとはひふへほ" \
                and nxt(i) not in _H_COUNTERS and nxt(i) not in _KST_COUNTERS and nxt(i) not in _COUNTER_BASE \
                and nxt(i) not in _NATIVE_COUNTERS and not _is_numeral(nxt(i)):
            out[i] = "いっ"
            if out[i + 1][:1] in "はひふへほ":
                out[i + 1] = "ぱぴぷぺぽ"["はひふへほ".index(out[i + 1][0])] + out[i + 1][1:]
            continue

        # （木）, a date's weekday: もく, Thursday -- never the tree (plan 272).
        if s in _WEEKDAY_READINGS and (prev(i) in ("（", "(") or (prev(i) == "・" and i >= 2 and surf[i - 2] in _WEEKDAY_READINGS)) \
                and (nxt(i) in ("）", ")") or (nxt(i) == "・" and prev(i) in ("（", "("))):
            # (and beside the holiday it is: （火・祝）, plan 272)
            out[i] = _WEEKDAY_READINGS[s]
            continue

        # 学生が皆法律家に, 選手は皆天国に: 皆 before a noun is みな, "all
        # of them" -- the prefix かい- makes words UniDic reads whole (皆勤,
        # 皆無, 皆既, 皆伝), so one cut off is みな (plan 306).
        if s == "皆" and r == "かい" and t.get("pos") == "prefix":
            out[i] = "みな"
            continue

        # 4球目, the fourth pitch: きゅう, after a number (plan 272).
        if s == "球" and r == "たま" and i > 0 and _numeral_value(prev(i)) is not None:
            out[i] = "きゅう"
            continue

        # 一行あけて, 一行目: a line, いちぎょう -- no いっこう, "a party"
        # (plan 272).
        if s == "一行" and r == "いっこう" and (nxt(i)[:1] in ("あ", "空", "目", "ず", "お", "飛")
                                                 or nxt(i) in ("ごと", "ずつ")):
            out[i] = "いちぎょう"
            continue
        # 七回忌, the seventh-year memorial: しち (plan 272).
        if s == "七" and r == "なな" and (nxt(i) in ("回忌", "五三") or (
                nxt(i) == "五" and i + 2 < len(surf) and surf[i + 2] == "三")):    # (七 + 五 + 三, plan 272)
            out[i] = "しち"
            continue
        # 七周, 七本, 七回: なな before a counter, as it is said now -- しち
        # only where the word is fixed so (七時, 七月, 十七日, 七福神, plan 272).
        if s == "七" and r == "しち" and i + 1 < len(tokens) and tokens[i + 1].get("pos") in ("suffix", "noun") \
                and nxt(i)[:1] not in ("時", "月", "日", "回忌", "五", "福", "夕", "草", "味", "宝", "曜") \
                and not nxt(i).startswith(("回忌", "五三", "福神")) and prev(i)[-1:] not in ("十", "百", "千"):
            out[i] = "なな"
            continue
        # いつの間に, "before one knew it": ま, no あいだ (plan 272).
        if s == "間" and r == "あいだ" and prev(i) == "の" and i >= 2 and surf[i - 2] == "いつ":
            out[i] = "ま"
            continue
        # 候補日, 発売日: a day named by the noun before it is び (plan 272)
        # -- never after の (雨の日) or a word like その.
        if s == "日" and r == "ひ" and i > 0 and tokens[i - 1].get("pos") == "noun" and len(prev(i)) >= 2 \
                and all("\u4e00" <= c <= "\u9fff" for c in prev(i)) and not _is_numeral(prev(i)):
            out[i] = "び"
            continue
        # 窓に額をつけて, 額に汗: ひたい, the forehead, where something
        # touches it -- 額 alone is がく, a sum or a frame (plan 272).
        # (...or where a person's it is, 子どもの額にキス, or it is broad:
        # 額が広い -- never where a sum or a frame is said, 請求額に,
        # 額に入れて飾る)
        if s == "額" and r == "がく" and not any(u in _SUMS_AND_FRAMES for u in surf) and not any(
                t.get("lemma") in ("入れる", "飾る", "納める") for t in tokens) and (
                (nxt(i) in ("に", "を", "の") and i + 2 < n
                 and (surf[i + 2] in ("汗", "手", "しわ", "皺", "傷") or tokens[i + 2]["lemma"] in (
                     "付ける", "つける", "当てる", "押し当てる", "押し付ける", "くっつける", "触れる", "冷やす")))
                or (prev(i) == "の" and i >= 2 and surf[i - 2] in _BODIES_OF)
                or (nxt(i) == "が" and i + 2 < n and tokens[i + 2]["lemma"] in ("広い", "狭い"))
                or any(u in ("キス", "汗", "熱", "撫でる", "なでる") or u.startswith(("撫で", "なで")) for u in surf)):
            out[i] = "ひたい"
            continue
        # 彼の側にいたい, あんなに側にいたのに, ずっと側にいて: そば, beside --
        # UniDic reads every lone 側 がわ, the side (plan 333). Only where
        # nothing before it makes it 〜側 (a noun, a verb's plain form, an
        # adjective, こちら, 相手) and a case particle follows: 〜の側 then
        # needs a verb of being or going near in its clause (私の側から見る,
        # 彼の側に立つ, 敵の側につく stay がわ).
        if s == "側" and r == "がわ" and t.get("pos") == "noun" and nxt(i) in _NEAR_CASES:
            p1 = tokens[i - 1] if i > 0 else None
            bare = p1 is None or p1.get("pos") in ("particle", "adverb", "conjunction", "symbol") \
                or prev(i) in ("に", "と", "、", "「", "（", "(")
            if bare and p1 is not None and p1.get("pos") == "particle" and prev(i) == "の":
                bare = False
            if bare and nxt(i) in _NEAR_BARE_CASES:
                out[i] = "そば"
                continue
            if prev(i) == "の" and i >= 2 and (tokens[i - 2].get("pos") in ("noun", "pronoun")
                                          or (tokens[i - 2].get("pos") == "suffix" and surf[i - 2] in _AFTER_A_PERSON)) \
                    and surf[i - 2] not in _A_SIDE_OF and not surf[i - 2].endswith(("側", "方")) \
                    and _near_clause(tokens, i + 1):
                out[i] = "そば"
                continue
        # 法の下に平等だ, 先生の下で: もと, "under" a rule or a guidance --
        # UniDic reads した after 法 (plan 333). Only after the nouns that
        # hold something under them (机の下 is した).
        if s == "下" and r == "した" and prev(i) == "の" and i >= 2 and surf[i - 2] in _UNDER_OF \
                and nxt(i) in ("に", "で", "は", "も", "の", "を", "、", ""):
            out[i] = "もと"
            continue
        # 一昨年, 一昨日: おととし, おととい -- UniDic cuts each 一昨 + 年 or 日,
        # and reads the formal いっさくねん, and いっさくび once 日 follows a
        # noun (plan 333). 一昨々日 (さきおととい) is left alone.
        if s == "一昨" and r == "いっさく" and nxt(i) in ("年", "日") and i + 1 < n:
            out[i], out[i + 1] = "おとと", ("し" if nxt(i) == "年" else "い")
            continue
        # 目下の問題, 目下検討中: もっか, "at present" -- めした, one's
        # inferior, only beside 目上 or a person (目下の人, plan 333).
        if s == "目下" and r == "めした" and "目上" not in surf \
                and not (nxt(i) == "の" and i + 2 < n and surf[i + 2] in ("人", "者", "もの", "方", "人たち")):
            out[i] = "もっか"
            continue
        # 寒気がする, 寒気を感じる: さむけ, a chill (plan 333) -- 寒気団,
        # 寒気が入る, 寒気が流れ込む are the cold air, かんき.
        if s == "寒気" and r == "かんき" and _chill(tokens, i):
            out[i] = "さむけ"
            continue
        # 人気のない道, 人気のない夜の街: ひとけ, nobody about (plan 333)
        # -- 人気のない商品 is the popularity, にんき, and so is a bare
        # 人気がない.
        if s == "人気" and r == "にんき" and nxt(i) == "の" and i + 3 < n and surf[i + 2] in ("ない", "無い") \
                and surf[i + 3] in _EMPTY_PLACES:
            out[i] = "ひとけ"
            continue
        if s == "人気" and r == "にんき" and nxt(i) in ("を", "が") and i + 2 < n \
                and tokens[i + 2].get("lemma") in ("感じる", "感ずる"):
            out[i] = "ひとけ"
            continue
        # 見かけた方は, 参加される方は: かた, a person said politely, after
        # what they did -- 食べた方がいい is ほう (plan 272).
        # 大きく見える方を選んだ, 曲がった方に: ほう, the one or the way,
        # where UniDic read かた after a verb's plain form and nothing
        # says it of a person (plan 272) -- 読み方 is a suffix's.
        if s == "方" and r == "かた" and tokens[i].get("pos") == "noun" and i > 0 \
                and tokens[i - 1].get("pos") in ("verb", "auxiliary") \
                and prev(i)[-1:] in "うくすつぬふむゆるぐずづぶぷただ" and nxt(i) in ("に", "を", "が", "の") \
                and not (nxt(i) == "に" and i + 2 < n and surf[i + 2] == "は") \
                and not (nxt(i) == "が" and i + 2 < n and tokens[i + 2].get("lemma") in (
                    "多い", "少ない", "居る", "いる", "いらっしゃる", "おる", "居られる")) \
                and not any(t.get("lemma") in _SAID_UP for t in tokens[max(0, i - 3):i]) \
                and not any(u in ("ください", "下さい", "願い", "遠慮") for u in surf[i + 1:]):
            out[i] = "ほう"
            continue
        # (before に, を, の only where the verb says it up or the line
        # asks of them -- 大きく見える方を選んだ is ほう, the one)
        if s == "方" and r == "ほう" and i > 0 and tokens[i - 1].get("pos") in ("verb", "auxiliary") \
                and (nxt(i) in ("は", "には", "へ", "も")
                     or (nxt(i) == "に" and i + 2 < n and surf[i + 2] == "は")  # (拾った方には, plan 306)
                     or (nxt(i) in ("に", "を", "の") and (
                    any(t.get("lemma") in _SAID_UP for t in tokens[max(0, i - 3):i])
                    or any(u in ("ください", "下さい", "願い", "遠慮") for u in surf[i + 1:])))):
            out[i] = "かた"
            continue
        # 海岸付近の方は, ご希望の方は: かた, the people a notice speaks
        # to, after a word that sorts people (plan 272) -- 駅の近くの方が
        # 便利 is ほう, the side.
        # (and an age, 18歳以上の方, or a state, 妊娠中の方, 車椅子の方 --
        # never one of a choice, 赤と青、ご希望の方を選んで)
        if s == "方" and r == "ほう" and prev(i) == "の" and i >= 2 and (
                surf[i - 2].endswith(_SORTS_PEOPLE) or (i >= 3 and surf[i - 3] in ("お", "ご"))
                or (i >= 3 and (surf[i - 3] + surf[i - 2]).endswith(_STATES_OF_PEOPLE))
                or (surf[i - 2] in ("以上", "以下", "未満") and i >= 3 and surf[i - 3].endswith(("歳", "才")))
                or surf[i - 2].endswith(("歳", "才"))) \
                and nxt(i) in ("は", "には", "へ", "も", "に", "を", "の", "で", "。", "") \
                and not any(t.get("lemma") in ("選ぶ", "選べる") for t in tokens[i + 1:]) \
                and not any(u in ("どちら", "どっち", "どれ") for u in surf):
            out[i] = "かた"
            continue
        # 学生の方は, 社員の方の同意, 後任の方に: かた, a person said
        # politely, after a noun the dictionary calls a person (plan 306)
        # -- never where the sentence compares, 学生の方が多い, AよりBの方が
        # (the side), nor toward them, 先生の方を見た, 母の方へ歩いた.
        if s == "方" and r == "ほう" and prev(i) == "の" and i >= 2 and tokens[i - 2].get("pos") == "noun" \
                and _names_a_person(tokens[i - 2]) and not _compares(tokens, i) \
                and not (nxt(i) in ("を", "に", "へ") and any(t.get("lemma") in _TOWARD for t in tokens[i + 1:])):
            out[i] = "かた"
            continue
        # (plan 306) 方 of a person by what the sentence says of it, past
        # the rules above: before の and what only a person has (同意の
        # ない方の発話, 拾った方のもの, the finder's); before what a person
        # is asked or said up to do (上の方にもお越しいただけますか, 車いすの
        # 方に限らず…ご利用いただけます); after a description, before an
        # honorific request to those it describes (足の悪い方で、…難しい方
        # は…お知らせください). Never where the sentence compares
        # (拾った方が早い), goes toward it (駅の方へ) or puts a thing there
        # (上の方に置いてください).
        if s == "方" and r == "ほう" and i > 0 and not _compares(tokens, i) and _a_person_by_the_sentence(tokens, i):
            out[i] = "かた"
            continue
        # あの方は, この方の, その方が言った: かた, "that person", said up
        # (plan 314) -- UniDic read ほう. Never where the sentence compares
        # (その方がいい, この方が早い) or goes toward it (あの方へ, あの方を
        # 見た), the side.
        if s == "方" and r == "ほう" and prev(i) in ("この", "その", "あの") and not _compares(tokens, i) \
                and nxt(i) in ("は", "が", "の", "も", "、", "で", "と", "から", "に", "を", "には", "にも") \
                and not (nxt(i) in ("に", "を", "には", "にも") and any(
                    t.get("lemma") in _TOWARD or t.get("lemma") in ("置く", "移す", "寄せる", "動かす")
                    for t in tokens[i + 1:])):
            out[i] = "かた"
            continue
        # 何しやがる, 何しに来た: なに before する (plan 272).
        if s == "何" and r == "なん" and i + 1 < n and tokens[i + 1]["lemma"] in ("為る", "する") \
                and nxt(i)[:1] in ("し", "す"):
            out[i] = "なに"
            continue
        # 何言っても, 何食べる: なに before the verb it asks the object of,
        # its を left out (plan 272) -- never 何だ, 何で, 何と.
        # (...whatever the verb: 何話してるの, 何歌う, plan 272)
        if s == "何" and r == "なん" and i + 1 < n and tokens[i + 1].get("pos") == "verb" \
                and tokens[i + 1]["lemma"] not in ("為る", "する", "成る", "なる"):
            out[i] = "なに"
            continue

        # 先月末, 翌月末, 年度末: まつ, the end of the period named right
        # before it (plan 306), whatever UniDic read -- it reads まつ, and
        # the rule for a suffix standing alone (来月|国) below took the
        # period for no host and gave it the deck's すえ. 三月の末, 末っ子
        # and 悩んだ末に keep すえ: nothing names a period glued to them.
        if s == "末" and r in ("すえ", "まつ") and i > 0 and tokens[i - 1].get("pos") == "noun" \
                and prev(i).endswith(("月", "年", "週", "期", "度", "紀")) and not _is_numeral(prev(i)):
            out[i] = "まつ"
            continue
        # 八パーセント引き, 五百円引き, 二割引き: びき, so much off, after the
        # amount it takes off (plan 306) -- 線を引き, 綱引き and くじ引き
        # are no discount.
        if s == "引き" and r == "ひき" and tokens[i].get("pos") == "noun" \
                and prev(i) in ("パーセント", "％", "%", "割", "円", "ドル", "ユーロ"):
            out[i] = "びき"
            continue

        # 箱 is はこ, "box", on its own and after a number (その箱, 一箱,
        # 二箱): ばこ only where a noun makes it a compound, 道具箱 (plan 272).
        if s == "箱" and r == "ばこ" and (i == 0 or tokens[i - 1].get("pos") not in ("noun", "prefix")
                                          or _numeral_value(prev(i)) is not None):
            out[i] = "はこ"
            continue

        # 液体物, 洗濯物: 物 after a word in kanji reads as the dictionary
        # reads the two, ぶつ where it has no such word (plan 272).
        if s == "物" and r in ("もの", "ぶつ") and i > 0 and len(prev(i)) >= 2 \
                and all(_is_kanji(c) for c in prev(i)) and tokens[i - 1].get("pos") == "noun":
            said = _thing_reading(prev(i))
            if said and said != r:
                out[i] = said
            continue

        # 大けが, 大雨: 大 before a noun reads as JMdict reads the word the
        # two spell (大怪我 おおけが, 大問題 だいもんだい), whatever UniDic
        # read -- it read だい before けが (plan 306).
        if s == "大" and tokens[i].get("pos") == "prefix" and i + 1 < n and tokens[i + 1].get("pos") == "noun":
            said = _prefix_reading(s, tokens[i + 1].get("lemma") or nxt(i), out[i + 1])
            if said and said != r:
                out[i] = said
            continue
        # 資料作り, 手作り: 作り glued to the noun it makes reads づくり, and
        # 通り glued to a name or a noun どおり (みなと通り, 予定通り, 人通り)
        # -- never after a number (二通り ふたとおり), a demonstrative (その
        # 通り) or a verb (言った通り), which take it apart, nor 作り the
        # verb's stem (一財産作りたがる, plan 306).
        if s in ("作り", "造り") and r == "つくり" and tokens[i].get("pos") != "verb" and i > 0 \
                and tokens[i - 1].get("pos") == "noun" \
                and not _is_numeral(prev(i)) and tokens[i - 1].get("end") == t.get("start"):
            out[i] = "づくり"
            continue
        if s == "通り" and r == "とおり" and i > 0 and tokens[i - 1].get("pos") == "noun" \
                and not _is_numeral(prev(i)) and _numeral_value(prev(i)) is None \
                and tokens[i - 1].get("end") == t.get("start"):
            out[i] = "どおり"
            continue

        # 1回表, 九回裏: the top of an inning, おもて -- no 表 "table" (plan 272).
        # (never もう1回表を見せて, "the table once more", plan 272)
        if s == "表" and r == "ひょう" and prev(i) == "回" and i >= 2 and (
                _numeral_value(surf[i - 2]) is not None or surf[i - 2][-1:].isdigit()) and (
                any(u in _INNINGS for u in surf) or not (
                    (i >= 3 and surf[i - 3] in ("もう", "あと", "後")) or nxt(i) == "を")):
            out[i] = "おもて"
            continue
        # 芦ノ湖, a lake's name: こ, no みずうみ (plan 272).
        if s.endswith("ノ湖") and r.endswith("のみずうみ"):
            out[i] = r[:-len("みずうみ")] + "こ"
            continue

        # 再来月, the month after next: げつ, as in 来月 (plan 272).
        if s == "月" and r == "がつ" and prev(i) in ("再来", "さ来"):
            out[i] = "げつ"
            continue

        # 第2子, 第一子: the second child, し (plan 272).
        if s == "子" and r == "こ" and i >= 2 and surf[i - 2] == "第" and _numeral_value(prev(i)) is not None:
            out[i] = "し"
            continue

        # 気に入る: 入 is い there, never the はい of 入る alone (plan 272).
        if s.startswith("入") and r.startswith("はい") and prev(i) == "に" and i >= 2 and surf[i - 2] == "気":
            out[i] = r[1:]
            continue

        # お暇する, "to take one's leave": おいとま, never the ひま of 暇
        # ("free time") that お暇ですか asks about (plan 272).
        if s == "暇" and r == "ひま" and prev(i) == "お" and (
                nxt(i).startswith(("し", "す", "いた", "さ")) or nxt(i) in ("を", "する")):
            out[i] = "いとま"
            continue

        # 言う read ゆう: every form of 言 is い-. 込む is never ごむ on
        # its own (and 〜込む compounds are one token, こむ).
        head = next(((w, ok) for c, w, ok in _HEADS if s.startswith(c) and r.startswith(w)), None)
        if head:
            out[i] = head[1] + r[len(head[0]):]
            continue

        # お母さん / 母さん / お母様 ...
        if s in _FAMILY and (
            nxt(i) in ("さん", "ちゃん") or (nxt(i) in _HONORIFIC and prev(i) == "お")
        ):
            if s not in ("祖母", "祖父") or prev(i) == "お":
                out[i] = _FAMILY[s]
            continue

        # 何にもまして: UniDic reads 何に as the なんに of なんにも,
        # "(not) anything at all", which stands only with a negative (何にも
        # ない, 何にも知らない, 何にもすることがない). With none after it, the
        # に is the one its verb takes and 何 is なに: 何にもなれる, 何にも代え
        # がたい (plan 304). A word that sets its subject against the に
        # takes it whatever follows: 何にもまして、遅れないことが大切だ,
        # 何にも代えられない, 何にも劣らない (plan 304b).
        if s == "何に" and r == "なんに" and nxt(i) == "も" and (
                _measured_against(tokens, i + 2) or _affirmed_ahead(tokens, i + 2)):
            out[i] = "なにに"
            continue

        # 何 before a particle, and before one: 何一つ, 何ひとつ (plan 304).
        # And before the げ of 何気ない: UniDic cuts it 何 + 気 (げ), the
        # suffix of a manner; 何の気なしに keeps なん, its の between and
        # its 気 the き of a mind.
        if s == "何" and r == "なん":
            after = nxt(i)
            if after in _NANI_BEFORE or after == "" or after in _PUNCT \
                    or after.startswith(_ONE_HEADS) or after in _ONE_DIGITS \
                    or (after == "気" and out[i + 1] == "げ"):
                out[i] = "なに"
            continue

        # 四月一日: the first of a month is ついたち, never いちにち, "one
        # day" (plan 272).
        if s == "一日" and (prev(i).endswith(("月", "がつ")) or (
                prev(i) == "の" and i >= 2 and len(surf[i - 2]) > 1 and surf[i - 2].endswith("月"))):
            out[i] = "ついたち"         # (来月の一日から, too)
            continue

        # 日曜日: 日 after 曜 is び.
        if s == "日" and r == "ひ" and (prev(i).endswith("曜") or prev(i).endswith("よう")):
            out[i] = "び"
            continue

        # 〜中 "all through".
        if s == "中" and r == "ちゅう" and prev(i) in _JUU_AFTER:
            out[i] = "じゅう"
            continue
        if s in ("日中", "年中", "晩中") and i > 0 and _numeral_class(prev(i)) == 1:
            out[i] = {"日中": "にちじゅう", "年中": "ねんじゅう", "晩中": "ばんじゅう"}[s]
            continue

        # 家 read as the suffix か (専門家) straight after 〜中: 一日中家に.
        if s == "家" and r == "か" and prev(i).endswith("中"):
            out[i] = "いえ"
            continue

        # 絵を描く.
        if s.startswith("描") and r.startswith("えが"):
            if any(surf[j] in _DRAWN for j in range(max(0, i - 3), i)):
                out[i] = "か" + r[2:]
            continue

        # 実を結ぶ, 実がなる: the fruit, not じつ. Never 実を言うと, "to
        # tell the truth", or 名を捨てて実を取る, "the substance".
        if s == "実" and r == "じつ" and nxt(i) in ("を", "が") \
                and not (i + 2 < n and tokens[i + 2].get("lemma") in ("言う", "云う", "申す", "取る")):
            out[i] = "み"
            continue

        # 盛り on its own is もり to UniDic, a serving (ご飯の盛り, 盛りが
        # いい); it is さかり, the peak, where the sentence says so: 〜が
        # 盛りだ, 今を盛りと, 盛りを過ぎる, 盛りがつく, and the season or the
        # life before の. UniDic reads its compounds right itself (花盛り,
        # 働き盛り, 真っ盛り, 大盛り). Plan 153.
        if s == "盛り" and r == "もり":
            after2 = surf[i + 2] if i + 2 < n else ""
            before2 = surf[i - 2] if i > 1 else ""
            if ((prev(i) == "が" and (nxt(i) in ("だ", "です", "だっ", "でし", "") or nxt(i) in _PUNCT))
                    or (prev(i) == "を" and before2 == "今")
                    or (nxt(i) == "を" and after2.startswith("過ぎ"))
                    or (nxt(i) in ("が", "の") and after2.startswith(("つ", "付")))
                    or (prev(i) == "の" and before2 in _PEAK_OF)):
                out[i] = "さかり"
            continue

        # A kanji standing alone as a word, read as if it were part of
        # one: 以来|酒 (シュ, UniDic's suffix of 日本酒), 来月|国 (コク),
        # いい|形 (ガタ) -- a suffix with nothing to be the suffix of,
        # read as the word the deck teaches for it, where UniDic's
        # reading is not one of the deck's own -- and the few nouns
        # UniDic reads by a reading they never have alone: 一生懸命|体
        # (タイ), この|間 (カン), 露 (ロ), 米 (ベイ).
        pos1 = (t.get("tags") or ("",))[0]
        if len(s) == 1 and pos1 == "接尾辞" and _stands_alone(tokens, i):
            taught = word_reading(s)
            if taught and r not in taught:
                out[i] = taught[0]
            continue
        if s in _NOUN_ALONE and r == _NOUN_ALONE[s][0] and _stands_alone(
                tokens, i, after_adjectival=True, before_a_mark=True):
            out[i] = _NOUN_ALONE[s][1]
            continue

        # 今 as the prefix こん (今世紀, 今学期) before a word that is
        # not a period: 今|地下, 今|論議 are "now", いま.
        if s == "今" and r == "こん" and pos1 == "接頭辞" and nxt(i) not in _KON_BEFORE:
            out[i] = "いま"
            continue

        # 〜気味, "a touch of": 太り気味, 風邪気味, 疲れ気味 are ぎみ. UniDic
        # reads every 気味 as the noun きみ, which it is only on its own:
        # 気味が悪い, 気味の悪い話, after a particle or at the start.
        # Plan 192 (the reading bank's 〜気味 rows).
        if s == "気味" and r == "きみ" and i > 0 and tokens[i - 1].get("pos") in ("noun", "verb"):
            out[i] = "ぎみ"
            continue

        # 〜不足, "a shortage of": 寝不足, 人手不足, 睡眠不足, 運動不足 are
        # ぶそく, the compound's voiced second half. UniDic cuts the
        # compound and reads 不足 as on its own, ふそく, which it is after
        # a particle (水が不足する) or a prefix (過不足). Plan 193.
        if (s == "不足" and r == "ふそく" and i > 0 and tokens[i - 1].get("pos") == "noun"
                and not _is_numeral(prev(i))):
            out[i] = "ぶそく"
            continue

        # 奴等, 彼等, 僕等: ら, the plural of a person -- UniDic reads the
        # suffix とう, "etc." (plan 272).
        if s == "等" and r == "とう" and prev(i) in ("奴", "彼", "僕", "俺", "君", "お前", "あいつ", "こいつ", "そいつ",
                                                   "我", "私", "子供", "子"):
            out[i] = "ら"
            continue

        # 数 on its own before a particle is かず, "a number" (数だけ見ても,
        # 数が多い); UniDic reads an opening 数 as the prefix すう, which
        # it is before a counter (数日, 数人). Plan 272.
        # 階 alone is かい, "a floor" (下の階, この階には): UniDic's
        # きざはし is the old word for stairs (plan 272).
        if s == "階" and r == "きざはし":
            out[i] = "かい"
            continue

        # 高尾山, 筑波山: a mountain a place gives its name to is さん, no
        # やま, "a mountain" (plan 272).
        if s == "山" and r == "やま" and i > 0 and "地名" in (tokens[i - 1].get("tags") or ()) \
                and tokens[i - 1].get("end") == tokens[i].get("start"):
            out[i] = "さん"
            continue

        # -- and glued to the noun before it, the すう of "the number of":
        # 求人数も, 参加者数が (plan 272)
        glued = i > 0 and tokens[i - 1].get("pos") in ("noun", "suffix") \
            and tokens[i - 1].get("end") == tokens[i].get("start")
        if s == "数" and r == "すう" and tokens[i].get("pos") == "noun" and i + 1 < n \
                and tokens[i + 1].get("pos") == "particle" and not glued:
            out[i] = "かず"
            continue
        if s == "数" and r == "かず" and glued:
            out[i] = "すう"
            continue

        # 数日, 何日: days, にち -- UniDic reads the suffix じつ.
        if s == "日" and r == "じつ" and (prev(i) in ("数", "何") or _is_numeral(prev(i))):
            out[i] = "にち"
            continue

    # A numeral and its counter as ONE token UniDic read as something
    # else -- 三本 alone is the surname みもと. Read as the two they are,
    # where UniDic's reading does not even begin with the number's.
    for i in range(n):
        s = surf[i]
        if s == "一日" and i > 0 and (surf[i - 1].endswith(("月", "がつ")) or (
                surf[i - 1] == "の" and i >= 2 and len(surf[i - 2]) > 1 and surf[i - 2].endswith("月"))):
            continue                     # 四月一日, 来月の一日: ついたち (above)
        for split in range(len(s) - 1, 0, -1):
            num, ctr = s[:split], s[split:]
            if not all(c in _NUMERAL_CHARS - {"何"} for c in num):
                continue
            n_read = read_numeral(num)
            if n_read and not out[i].startswith(n_read[:1]):
                base = _COUNTER_BASE.get(ctr)
                fixed = base and _counter_readings(num, n_read, ctr, base, "suffix")
                if fixed:
                    out[i] = fixed[0] + fixed[1]
            break

    # Counters last: they read the numeral before them, and a numeral's
    # reading is only ever changed here.
    for i in range(1, n):
        if not _is_numeral(surf[i - 1]) or _is_numeral(surf[i]):
            continue
        start = i - 1
        while start > 0 and _is_numeral(surf[start - 1]):
            start -= 1
        # 三割一分, 三十七度八分: a tenth of the unit before, ぶ, and the
        # numeral its own reading -- numeral_furigana's rule for figures,
        # for a numeral in kanji (plan 306). No minute: はっぷん was one.
        if surf[i] == "分" and start > 0 and surf[start - 1] in ("割", "度"):
            out[i - 1] = read_numeral(surf[i - 1]) or out[i - 1]
            out[i] = "ぶ"
            continue
        # 二、三日, 四、五日: "two or three days", a span read さんにち, ごにち
        # -- never みっか, the third of the month (plan 306).
        if surf[i] == "日" and start == i - 1 and surf[i - 1] in ("三", "五") and start >= 2 \
                and surf[start - 1] in ("、", "，", "・") and _numeral_value(surf[start - 2]) == _numeral_value(surf[i - 1]) - 1:
            out[i - 1], out[i] = ("さん" if surf[i - 1] == "三" else "ご"), "にち"
            continue
        # 三年二組, a class: にくみ, the grade's own number -- ふたくみ is
        # "two sets" (plan 306).
        if surf[i] == "組" and start >= 1 and surf[start - 1] in ("年", "年生") and start == i - 1 \
                and surf[i - 1] in _KANJI_DIGIT:
            out[i - 1] = read_numeral(surf[i - 1]) or out[i - 1]
            continue
        fixed = _counter_readings("".join(surf[start:i]), out[i - 1], surf[i], out[i],
                                  tokens[i].get("pos", ""), whole=start == i - 1,
                                  after=surf[i + 1:i + 3])
        if fixed:
            out[i - 1], out[i] = fixed

    # 一月 is January (いちがつ) to UniDic every time; it is ひとつき, "one
    # month", where what follows measures it: 一月かかる, 一月が経つ,
    # 一月前, 一月の間, 一月ほど, and 一月も before a verb's negative in
    # its clause (一月も会っていません, "not for a whole month") or a verb
    # of time spent (一月も勉強した). Only 一: 三月 as a span is written
    # 三か月. Never 十一月 (November), and nothing that could still be the
    # month -- 一月も寒くない (an adjective's), 一月も二月も, 一月も終わった,
    # 一月が過ぎた, 一月で are left as UniDic reads them.
    for i in range(1, n):
        if not (surf[i - 1] == "一" and surf[i] == "月" and out[i] == "がつ"):
            continue
        if i > 1 and _is_numeral(surf[i - 2]):
            continue
        if _measures_a_span(tokens, i + 1):
            out[i - 1], out[i] = "ひと", "つき"
    _read_by_sense(tokens, surf, out)
    _read_after_numbers(tokens, surf, out)
    _read_compounds(tokens, surf, out)
    return out


# What makes 一月 a span of time rather than the month (see the rule at
# the end of correct_readings): a word after it that measures or places
# a span, the の of 一月の間, or a verb of time taken or passed.
_SPAN_AFTER = {"間", "ぶり", "振り", "ほど", "程", "ぐらい", "くらい", "位", "以上",
               "以内", "近く", "足らず", "余り", "おき", "ごと", "半", "前", "後"}
_SPAN_VERBS = {"掛かる", "掛ける", "経つ"}


def _measures_a_span(tokens: list[dict], j: int) -> bool:
    if j >= len(tokens):
        return False
    after = tokens[j]
    if after["surface"] in _SPAN_AFTER:
        return True
    if after["surface"] == "の" and j + 1 < len(tokens) and tokens[j + 1]["surface"] == "間":
        return True
    if after["surface"] == "も":
        return _negated_after(tokens, j + 1) or _spent_after(tokens, j + 1)
    if after["surface"] == "が" and j + 1 < len(tokens):
        after = tokens[j + 1]
    return after.get("lemma") in _SPAN_VERBS


# A verb's negative: ない, ず and the ん of ません, all auxiliaries to
# UniDic -- the ない of 寒くない is the adjective 無い, and is not one.
_NEGATIVES = {"ない", "ず", "ぬ"}
# Where a clause ends, for 一月も's negative: the sentence's end, a
# comma, or a conjunctive particle (UniDic's 接続助詞: the が of
# 待ったが, けど, ので) -- but not the て／で that joins a verb to its
# auxiliary (会って|いません).
_CLAUSE_PUNCT = set("。、！？!?,.，．")
_JOINING = {"て", "で"}


def _negated_after(tokens: list[dict], k: int) -> bool:
    """Is the clause starting at `k` (after 一月も) a verb negated? A
    verb, then its negative before the clause ends. Another month
    straight after (一月も二月も) is a list of months, never a span."""
    if k < len(tokens) and _is_numeral(tokens[k]["surface"]):
        return False
    verb = False
    for t in tokens[k:]:
        tags = t.get("tags") or ("", "", "")
        if t["surface"] in _CLAUSE_PUNCT or (
                tags[0] == "助詞" and tags[1] == "接続助詞" and t["surface"] not in _JOINING):
            return False
        if t.get("pos") == "verb":
            verb = True
        elif t.get("pos") == "auxiliary" and t.get("lemma") in _NEGATIVES and verb:
            return True
    return False


# What the month itself does: 一月も終わった, 一月も過ぎた, 一月もすぐ来る
# are January's, never a span.
_MONTH_VERBS = {"終わる", "終える", "過ぎる", "始まる", "来る", "明ける", "近付く",
                "去る", "迎える", "暮れる", "変わる"}


def _spent_after(tokens: list[dict], k: int) -> bool:
    """Is the clause starting at `k` (after 一月も) a time spent -- 一月も
    勉強した, 一月も待ちました, 一月も日本にいました, "for a whole month"?
    Its first predicate a verb, nothing before it that could make 一月
    the subject: no adjective (一月も寒い日が続いた), no copula (一月も
    休みです), no が-marked subject (一月も雪が降った, which may be
    January's), no other month (一月も二月も), and not a verb the month
    itself does (一月も終わった)."""
    if k < len(tokens) and _is_numeral(tokens[k]["surface"]):
        return False
    for t in tokens[k:]:
        tags = t.get("tags") or ("", "", "")
        if t["surface"] in _CLAUSE_PUNCT or (tags[0] == "助詞" and tags[1] == "接続助詞"):
            return False
        pos = t.get("pos")
        if pos == "verb":
            return t.get("lemma") not in _MONTH_VERBS
        if pos in ("adjective", "auxiliary") or (pos == "particle" and t["surface"] == "が"):
            return False
    return False
