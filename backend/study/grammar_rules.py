"""
Where a sentence uses the single points of plan 364, for those whose
letters do not say it.

Most points are read by grammar_detect's matcher, from the pattern's own
letters and its lessons. The ones here are written with letters ordinary
words hold too (くれる is a gift or an ending, でも opens a sentence or
follows a noun, 〜目 is a rank or an eye), so each has a rule that reads
what stands around them. A rule takes the tokens and gives the spans the
point is written on, a tuple of pieces for one written in several, as
grammar_detect's own do; `RULES` joins its `_EXTRA_RULES`, so a rule here
is held to its lesson like any other (`_confirmed`).

RULE_ONLY names the points the letters must never find by themselves:
neither the matcher nor the level gate's substrings.
"""
from study.grammar_groups import _is

_OPENS_AFTER = frozenset("。！？!?…「『（(、―─〜～・")


def _opens(tokens, i) -> bool:
    """Whether tokens[i] opens what is said: the line's first word, or one
    after a mark or a space."""
    if i == 0:
        return True
    before = tokens[i - 1]
    return before.end != tokens[i].start or before.pos == "symbol" or before.surface[-1] in _OPENS_AFTER


def _closes(tokens, i) -> bool:
    """Whether what is said closes at tokens[i]: the line's end, a mark
    or a space."""
    return i >= len(tokens) or tokens[i].pos == "symbol" or tokens[i - 1].end != tokens[i].start


# ── N5 ──────────────────────────────────────────────────────────

# What あげる lifts rather than gives.
_LIFTED = frozenset({"手", "声", "顔", "例", "音", "頭", "腕", "足", "値段", "温度", "スピード", "荷物", "成績", "成果",
                     "悲鳴", "効果", "幕", "腰", "旗", "凧", "火", "花火", "いくつか"})


def _give_and_get(tokens):
    """あげる／もらう／くれる, of a thing: the verb by itself, never after a
    て (手伝ってくれる), nor the あげる that raises (手をあげる)."""
    out = []
    for i, t in enumerate(tokens):
        if t.pos != "verb" or t.lemma not in ("あげる", "上げる", "もらう", "貰う", "くれる", "呉れる"):
            continue
        if i and _is(tokens, i - 1, "て", "で", pos="particle") and tokens[i - 2].pos in ("verb", "auxiliary", "adjective"):
            continue
        if t.lemma in ("あげる", "上げる"):
            if not t.surface.startswith("あげ"):
                continue
            if i > 1 and _is(tokens, i - 1, "を", "も", "は", pos="particle") and tokens[i - 2].surface in _LIFTED:
                continue
        out.append((t.start, t.end))
    return out


def _but_opening(tokens):
    """でも／だけど opening what is said."""
    out = []
    for i, t in enumerate(tokens):
        if not _opens(tokens, i):
            continue
        if t.surface in ("でも", "だけど", "だけれど", "だけれども", "けど", "けれど", "けれども", "だけども"):
            out.append((t.start, t.end))
        elif t.surface == "だ" and _is(tokens, i + 1, "けど", "けれど", "けれども", "けども"):
            out.append((t.start, tokens[i + 1].end))
        elif t.surface == "で" and _is(tokens, i + 1, "も"):
            out.append((t.start, tokens[i + 1].end))
    return out


# ── N4 ──────────────────────────────────────────────────────────

_ASKS_WHAT = frozenset({"何", "なに", "なん", "誰", "だれ", "どこ", "いつ", "いくつ", "いくら", "どれ", "どちら", "どっち", "どう",
                        "なぜ", "どんな", "どの", "どうして", "どうやって"})


def _asks_warmly(tokens):
    """〜かい closing a question, and 〜だい where a question word asks it
    (高いだけだい, a child's boast, asks nothing)."""
    out = []
    for i, t in enumerate(tokens):
        if i == 0 or not _closes(tokens, i + 1):
            continue
        if t.surface == "かい" and t.pos == "particle":
            out.append((t.start, t.end))
        elif (t.surface == "だい" and t.pos in ("particle", "auxiliary")) or (
                t.surface == "い" and t.pos == "particle" and _is(tokens, i - 1, "だ", "か")):
            start = t.start if t.surface == "だい" else tokens[i - 1].start
            if t.surface == "い" and tokens[i - 1].surface == "か":
                out.append((start, t.end))
            elif any(b.surface in _ASKS_WHAT or b.lemma in _ASKS_WHAT for b in tokens[:i]):
                out.append((start, t.end))
    return out


def _supposing(tokens):
    """もし, and the たら, なら or ば it announces."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface != "もし" or _is(tokens, i + 1, "も", "か", "もし"):
            continue
        for k in range(i + 1, len(tokens)):
            if tokens[k].surface in "。！？":
                break
            if tokens[k].surface in ("たら", "だったら", "なら", "ならば") or (
                    tokens[k].surface == "ば" and tokens[k].pos == "particle"):
                start = tokens[k].start
                if tokens[k].surface == "ば" and tokens[k - 1].end == start:
                    start = tokens[k - 1].start if tokens[k - 1].pos == "auxiliary" else start
                out.append(((t.start, t.end), (start, tokens[k].end)))
                break
    return out


def _just_then(tokens):
    """すると opening what is said: 押すと and そうするといい are the verb."""
    return [(t.start, tokens[i + 1].end if t.surface == "する" else t.end) for i, t in enumerate(tokens)
            if _opens(tokens, i) and (t.surface == "すると" or (t.surface == "する" and _is(tokens, i + 1, "と", pos="particle")))]


def _even_so(tokens):
    """それでも holding out against what was said, never "that will do"
    (それでもいい, それでも構わない)."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface == "それでも":
            k = i
        elif t.surface == "それ" and _is(tokens, i + 1, "で") and _is(tokens, i + 2, "も"):
            k = i + 2
        else:
            continue
        if not _is(tokens, k + 1, lemma=("良い", "いい", "よい", "構う", "大丈夫", "結構")):
            out.append((t.start, tokens[k].end))
    return out


# ── N3 ──────────────────────────────────────────────────────────

def _to_do_it_takes(tokens):
    """〜には after a verb's dictionary form: 駅へ行くには. (行くには行ったが
    says the verb twice, a doing half granted.)"""
    out = []
    for i in range(1, len(tokens) - 1):
        verb = tokens[i - 1]
        if not (_is(tokens, i, "に", pos="particle") and _is(tokens, i + 1, "は", pos="particle")):
            continue
        if verb.pos not in ("verb", "auxiliary") or not verb.cform.startswith(("終止形", "連体形")) or verb.surface in ("た", "だ", "ない", "です", "ます"):
            continue
        if i + 2 < len(tokens) and tokens[i + 2].lemma == verb.lemma:
            continue
        out.append((tokens[i].start, tokens[i + 1].end))
    return out


# A 〜立て that sets up, backs or claims, and has nothing fresh about it.
_SET_UP = frozenset({"組み立て", "仕立て", "見立て", "引き立て", "申し立て", "手立て", "積み立て", "追い立て", "言い立て", "書き立て",
                     "飾り立て", "木立て", "目立て", "腕立て", "箸立て", "筆立て", "傘立て", "本立て", "二本立て"})


def _fresh_from(tokens):
    """〜たて on a verb's stem: 焼きたて, 生まれたて, which the dictionary
    often has as one noun."""
    out = []
    for i, t in enumerate(tokens):
        if not t.surface.endswith(("たて", "立て")) or t.lemma in _SET_UP:
            continue
        if t.surface in ("たて", "立て"):
            if (i and t.pos in ("noun", "suffix") and tokens[i - 1].end == t.start
                    and tokens[i - 1].pos in ("verb", "auxiliary") and tokens[i - 1].cform.startswith("連用形")):
                out.append((t.start, t.end))
        elif t.pos == "noun" and t.lemma.endswith("立て"):
            out.append((t.end - 2, t.end))
        elif t.lemma.endswith("り立てる") and t.cform.startswith("連用形") and (
                _closes(tokens, i + 1) or _is(tokens, i + 1, "の", "です", "だ", "で")):
            out.append((t.end - 2, t.end))             # ペンキぬりたて, read as the verb 塗り立てる
    return out


def _while_at_it(tokens):
    """〜ついでに, and ついでに by itself ("while we're at it")."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface == "ついでに":
            out.append((t.start, t.end))
        elif t.surface in ("ついで", "序で") and t.pos == "noun" and _is(tokens, i + 1, "に", pos="particle"):
            out.append((t.start, tokens[i + 1].end))
    return out


def _just_like(tokens):
    """まるで, and the よう or みたい it settles as a likeness."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface != "まるで":
            continue
        for k in range(i + 1, len(tokens)):
            n = tokens[k]
            if n.surface in ("。", "！", "？"):
                break
            if n.lemma in ("よう", "様", "みたい") and n.surface in ("よう", "様", "みたい") and tokens[k - 1].end == n.start:
                end = k + 1 if _is(tokens, k + 1, "に", "な", "だ", "です", "で") else k
                out.append(((t.start, t.end), (n.start, tokens[end].end)))
                break
    return out


def _with_a_negative(*adverbs):
    """The rule of an adverb a negative answers (けっして忘れない, めったに
    ない): the adverb, and the first negative after it before the sentence
    closes."""
    def rule(tokens):
        out = []
        for i, t in enumerate(tokens):
            if t.surface in adverbs:
                end = i
            elif i + 1 < len(tokens) and t.surface + tokens[i + 1].surface in adverbs and _is(tokens, i + 1):
                end = i + 1
            else:
                continue
            for k in range(end + 1, len(tokens)):
                n = tokens[k]
                if n.surface in ("。", "！", "？"):
                    break
                if n.lemma in ("ない", "無い", "ぬ", "ず") and n.pos in ("auxiliary", "adjective") or (
                        n.surface in ("ん", "ぬ") and tokens[k - 1].surface == "ませ"):
                    start = tokens[k - 1].start if tokens[k - 1].surface == "ませ" and tokens[k - 1].end == n.start else n.start
                    out.append(((t.start, tokens[end].end), (start, n.end)))
                    break
                if n.surface == "な" and n.pos == "particle" and tokens[k - 1].pos == "verb" and _closes(tokens, k + 1):
                    out.append(((t.start, tokens[end].end), (n.start, n.end)))       # けっして開けるな
                    break
        return out
    return rule


# ── N2 ──────────────────────────────────────────────────────────

def _that_being_so(tokens):
    """〜とすると／〜となると: a case given, and what follows from it. Never
    after a volitional (入ろうとすると, "just as I was about to")."""
    out = []
    for i, t in enumerate(tokens):
        if not (t.surface == "と" and t.pos in ("particle", "auxiliary") and i + 2 < len(tokens)
                and tokens[i + 1].surface in ("する", "なる") and _is(tokens, i + 2, "と", pos="particle")):
            continue
        if i and tokens[i - 1].cform.startswith("意志推量形"):
            continue
        if i and tokens[i - 1].pos in ("adverb", "symbol") and not _opens(tokens, i):
            continue
        out.append((t.start, tokens[i + 2].end))
    return out


def _suited_to(tokens):
    """〜向き after what it suits or faces: 子ども向き, 南向き. (向きを変える
    is the noun, and 前向き its own word.)"""
    out = []
    for i, t in enumerate(tokens):
        if t.surface in ("向き", "むき") and t.pos in ("noun", "suffix") and i and tokens[i - 1].end == t.start and (
                tokens[i - 1].pos in ("noun", "suffix", "pronoun") and tokens[i - 1].surface not in ("前", "下", "上", "横", "後ろ", "表", "裏")):
            out.append((t.start, t.end))
        elif t.pos == "noun" and t.surface.endswith("向き") and len(t.surface) == 3 and t.surface[0] in "東西南北":
            out.append((t.end - 2, t.end))
    return out


def _worth_it(tokens):
    """〜だけのことはある, あって or ない: worthy of its cause."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface == "だけ" and _is(tokens, i + 1, "の") and _is(tokens, i + 2, "こと") and _is(tokens, i + 3, "は", "が") \
                and i + 4 < len(tokens) and tokens[i + 4].lemma in ("ある", "有る", "ない", "無い"):
            out.append((t.start, tokens[i + 4].end))
    return out


def _it_seems(tokens):
    """〜とみえる／とみえて: the guess a plain statement carries (疲れて
    いたとみえて), never a sight (はっきりと見える)."""
    out = []
    for i in range(1, len(tokens) - 1):
        before, see = tokens[i - 1], tokens[i + 1]
        if not (tokens[i].surface == "と" and tokens[i].pos == "particle" and see.lemma in ("見える", "みえる")):
            continue
        if before.pos in ("verb", "auxiliary", "adjective") and before.cform.startswith(("終止形", "連体形")):
            end = i + 2 if _is(tokens, i + 2, "て") else i + 1
            out.append((tokens[i].start, tokens[end].end))
    return out


def _in_that_spirit(tokens):
    """〜つもりで, as if or meaning to: not the で of つもりではない."""
    return [(t.start, tokens[i + 1].end) for i, t in enumerate(tokens)
            if t.surface in ("つもり", "積もり") and _is(tokens, i + 1, "で")
            and not _is(tokens, i + 2, "は", "も", "す", "しょう", "ある", "あり")]


def _with_that_taken_out(tokens):
    """〜を除いて／を除けば／を除く + noun: an exception, not something
    removed (不安を除く方法)."""
    out = []
    for i in range(1, len(tokens) - 1):
        t = tokens[i]
        if t.lemma not in ("除く", "のぞく") or t.surface[0] not in "除の" or not _is(tokens, i - 1, "を"):
            continue
        if t.surface in ("除い", "のぞい") and _is(tokens, i + 1, "て") and not _is(tokens, i + 2, "い", "いる", "ください", "くれ", "は", "も"):
            out.append((tokens[i - 1].start, tokens[i + 1].end))
        elif t.surface in ("除け", "のぞけ") and _is(tokens, i + 1, "ば"):
            out.append((tokens[i - 1].start, tokens[i + 1].end))
        elif t.surface in ("除く", "のぞく") and tokens[i + 1].pos in ("noun", "prefix", "pronoun") and tokens[i + 1].surface not in (
                "方法", "ため", "こと", "必要", "作業", "手術", "薬", "とき", "時", "もの"):
            out.append((tokens[i - 1].start, t.end))
    return out


def _such_as(tokens):
    """〜といった + noun after its examples: 犬やねこといった動物, never
    「行く」といった."""
    out = []
    for i in range(1, len(tokens) - 3):
        if not (_is(tokens, i, "と") and tokens[i + 1].surface == "いっ" and _is(tokens, i + 2, "た")):
            continue
        after, before = tokens[i + 3], tokens[i - 1]
        if after.surface == "、" and i + 4 < len(tokens):
            after = tokens[i + 4]
        if after.pos not in ("noun", "adjective", "prefix", "pronoun", "suffix", "other") and after.surface not in (
                "ような", "よう") or after.surface in ("ところ", "の", "わけ", "はず"):
            continue
        if before.pos in ("noun", "pronoun", "suffix", "other") or before.surface in ("」", "など", "』"):
            out.append((tokens[i].start, tokens[i + 2].end))
    return out


def _i_will_show_you(tokens):
    """〜てみせる, a vow or a demonstration; written 見せる it is one only
    where the sentence swears (必ず勝って見せる), else it shows a thing."""
    swears = any(t.surface in ("必ず", "絶対", "絶対に", "きっと", "かならず") for t in tokens)
    return [(tokens[i - 1].start, t.end) for i, t in enumerate(tokens)
            if i > 1 and t.lemma in ("見せる", "みせる") and _is(tokens, i - 1, "て", "で", pos="particle")
            and tokens[i - 2].pos in ("verb", "auxiliary") and tokens[i - 1].end == t.start
            and (t.surface.startswith("み") or swears)]


def _therefore(tokens):
    """したがって opening a sentence, never に従って."""
    out = []
    for i, t in enumerate(tokens):
        if not _opens(tokens, i):
            continue
        if t.surface in ("したがって", "従って"):
            out.append((t.start, t.end))
        elif t.surface in ("したがっ", "従っ") and _is(tokens, i + 1, "て"):
            out.append((t.start, tokens[i + 1].end))
    return out


def _backfires(tokens):
    """The adverb かえって／却って, never 帰って."""
    return [(t.start, t.end) for t in tokens if t.surface in ("かえって", "却って") and t.pos == "adverb"]


def _over_and_over(tokens):
    """〜ては〜ては (食べてはねる), two acts by turns: the same pair of ては
    said twice, or one ては between two verbs that undo each other."""
    marks = [i for i in range(1, len(tokens) - 1)
             if _is(tokens, i, "て", "で", pos="particle") and _is(tokens, i + 1, "は", pos="particle")
             and tokens[i - 1].pos in ("verb", "auxiliary")]
    for a, b in zip(marks, marks[1:]):
        words = tokens[a + 2:b]
        if len(words) <= 5 and not any(w.surface in ("。", "いけ", "なら", "だめ", "ダメ") for w in words):
            return [((tokens[a].start, tokens[a + 1].end), (tokens[b].start, tokens[b + 1].end))]
    return []


def _how_it_must(tokens):
    """さぞ, and the だろう or でしょう that closes it."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface not in ("さぞ", "さぞや", "さぞかし"):
            continue
        for k in range(i + 1, len(tokens)):
            n = tokens[k]
            if n.surface in ("。", "！", "？"):
                break
            if n.surface in ("だろう", "でしょう"):
                out.append(((t.start, t.end), (n.start, n.end)))
                break
            if n.surface in ("だろ", "でしょ") and _is(tokens, k + 1, "う"):
                out.append(((t.start, t.end), (n.start, tokens[k + 1].end)))
                break
    return out


# ── N1 ──────────────────────────────────────────────────────────

def _written(surface, lemma):
    """A point that is one word in one form (べし, of べき and べく)."""
    def rule(tokens):
        return [(t.start, t.end) for t in tokens if t.surface == surface and t.lemma == lemma]
    return rule


def _no_question_of(tokens):
    """〜もなにも: a word taken up to be brushed aside (知ってるも何も、),
    or a noun and all its kind that are not there (理由も何もない); never
    the も of a person who knows nothing (彼も何も知らない)."""
    out = []
    for i in range(1, len(tokens) - 2):
        if not (_is(tokens, i, "も") and tokens[i + 1].surface in ("何", "なに") and _is(tokens, i + 2, "も")):
            continue
        word, after = tokens[i - 1], tokens[i + 3] if i + 3 < len(tokens) else None
        if after is not None and (after.surface == "、" or after.lemma in ("無い", "ない")
                                  or after.surface == "あり" and tokens[i + 4].surface == "ませ"
                                  or word.pos in ("verb", "adjective", "auxiliary")):
            out.append((tokens[i].start, tokens[i + 2].end))
    return out


RULES = {
    "あげる／もらう／くれる": _give_and_get,
    "でも／だけど": _but_opening,
    "〜かい／〜だい": _asks_warmly,
    "もし〜たら": _supposing,
    "すると": _just_then,
    "それでも": _even_so,
    "〜には（目的）": _to_do_it_takes,
    "〜たて": _fresh_from,
    "〜ついでに": _while_at_it,
    "まるで〜よう": _just_like,
    "〜とすると／〜となると": _that_being_so,
    "必ずしも〜ない": _with_a_negative("必ずしも", "かならずしも"),
    "〜向き": _suited_to,
    "〜を除いて／〜を除けば": _with_that_taken_out,
    "〜といった": _such_as,
    "〜てみせる": _i_will_show_you,
    "したがって": _therefore,
    "かえって": _backfires,
    "〜ては〜ては": _over_and_over,
    "さぞ〜だろう／さぞ〜でしょう": _how_it_must,
    "〜べし": _written("べし", "べし"),
    "〜もなにも": _no_question_of,
    "〜とみえる": _it_seems,
    "〜つもりで": _in_that_spirit,
    "〜だけのことはある": _worth_it,
    "けっして〜ない": _with_a_negative("けっして", "決して"),
    "めったに〜ない": _with_a_negative("めったに", "滅多に"),
}

RULE_ONLY = frozenset({
    "あげる／もらう／くれる", "でも／だけど", "〜かい／〜だい", "もし〜たら", "すると",
    "それでも", "〜には（目的）", "〜たて", "けっして〜ない", "めったに〜ない",
    "まるで〜よう", "〜とすると／〜となると", "必ずしも〜ない", "〜向き",
    "〜とみえる", "〜つもりで", "〜を除いて／〜を除けば",
    "〜といった", "〜てみせる", "したがって", "かえって", "〜ては〜ては",
    "さぞ〜だろう／さぞ〜でしょう", "〜べし", "〜もなにも",
})
