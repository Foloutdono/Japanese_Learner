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


RULES = {
    "あげる／もらう／くれる": _give_and_get,
    "でも／だけど": _but_opening,
    "〜かい／〜だい": _asks_warmly,
    "もし〜たら": _supposing,
    "すると": _just_then,
    "それでも": _even_so,
    "〜には（目的）": _to_do_it_takes,
    "〜たて": _fresh_from,
}

RULE_ONLY = frozenset({
    "あげる／もらう／くれる", "でも／だけど", "〜かい／〜だい", "もし〜たら", "すると",
    "それでも", "〜には（目的）", "〜たて",
})
