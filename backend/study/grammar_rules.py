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


def _spells(tokens, i, words) -> int | None:
    """The last of the tokens that spell one of `words` from tokens[i] on,
    the words the tagger cuts included (一 + 度 + も, もし + か + し + たら)."""
    said = ""
    for k in range(i, min(i + 6, len(tokens))):
        if k > i and tokens[k - 1].end != tokens[k].start:
            return None
        said += tokens[k].surface
        if said in words:
            return k
    return None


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
    """すると opening what is said: 押すと and そうするといい are the verb, and
    so is what somebody says they will do (すると言いました)."""
    return [(t.start, tokens[i + 1].end if t.surface == "する" else t.end) for i, t in enumerate(tokens)
            if _opens(tokens, i) and (t.surface == "すると" or (
                t.surface == "する" and _is(tokens, i + 1, "と", pos="particle")
                and not (i + 2 < len(tokens) and tokens[i + 2].pos == "verb"
                         and tokens[i + 2].lemma in ("言う", "思う", "答える", "決める", "約束", "聞く"))))]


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
        if verb.pos != "verb" and verb.lemma not in ("れる", "られる", "せる", "させる") or not verb.cform.startswith(("終止形", "連体形")):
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


def _with_a_negative(*adverbs, near=False):
    """The rule of an adverb a negative answers (けっして忘れない, めったに
    ない, 一度も会わない): the adverb, in as many pieces as the tagger cuts
    it, and the first negative after it before the sentence closes.

    `near` is for an adverb that says as much without one (ほとんど同じだ):
    the negative is its own clause's, never the next one's (ほとんど終わった
    が、まだ帰れない), nor a duty's (ほとんど毎日行かなければならない)."""
    def rule(tokens):
        out = []
        for i, t in enumerate(tokens):
            end = _spells(tokens, i, adverbs)
            if end is None:
                continue
            for k in range(end + 1, len(tokens)):
                n = tokens[k]
                if n.surface in ("。", "！", "？"):
                    break
                if near and (n.surface in ("の", "が", "けど", "から", "ので") and (k == end + 1 or n.conjunctive)
                             or n.surface in ("、", "，") and k > end + 1 or n.surface in ("なけれ", "なきゃ", "なくちゃ")
                             or n.surface == "なく" and _is(tokens, k + 1, "て") and _is(tokens, k + 2, "は")):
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
    """〜つもりで, as if or meaning to: not the で of つもりではない, nor an
    intention left hanging at the end (練習に行くつもりで。)."""
    return [(t.start, tokens[i + 1].end) for i, t in enumerate(tokens)
            if t.surface in ("つもり", "積もり") and _is(tokens, i + 1, "で")
            and i + 2 < len(tokens) and tokens[i + 2].surface not in ("。", "！", "？")
            and not _is(tokens, i + 2, "は", "も", "す", "しょう", "ある", "あり", "ござい")]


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
        if before.surface == "これ" and any(t.lemma in ("ない", "無い") for t in tokens[i + 3:]):
            continue                             # (これといった趣味はない: "nothing in particular")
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


def _done_to(tokens, i) -> bool:
    """Whether tokens[i] is a verb the tokenizer read as an adverb: it has
    its object before it, and what follows takes a verb."""
    return (i > 0 and _is(tokens, i - 1, "を", pos="particle") and tokens[i - 1].end == tokens[i].start
            and (i + 1 >= len(tokens) or tokens[i + 1].pos in ("verb", "auxiliary", "particle", "symbol")))


def _the_adverb(*words):
    """An adverb by itself: むしろ; どうせ, never どうせよ; せめて, never the
    攻めて and 責めて of a を with its verb done (城をせめて勝った)."""
    def rule(tokens):
        return [(t.start, t.end) for i, t in enumerate(tokens) if t.surface in words and t.pos == "adverb"
                and not (t.surface == "せめて" and _done_to(tokens, i))]
    return rule


def _as_expected(tokens):
    """さすが, 流石, and the に of さすがに with it (さすがにつかれた); never
    刺す and its が (刀をさすが、)."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface in ("さすがに", "流石に"):
            out.append((t.start, t.end))
        elif t.surface in ("さすが", "流石") and not _done_to(tokens, i):
            out.append((t.start, tokens[i + 1].end if _is(tokens, i + 1, "に") else t.end))
    return out


def _heads_with(*words):
    """A conjunction standing at the head of its sentence, its comma after
    it: なお、入場は無料です, never 今もなお nor なお悪い; もっとも、…, never
    もっとも高い (最も) nor もっともだ."""
    def rule(tokens):
        return [(t.start, t.end) for i, t in enumerate(tokens)
                if t.surface in words and _opens(tokens, i) and _is(tokens, i + 1, "、", "，", ",")]
    return rule


def _no_use_doing(tokens):
    """〜ても仕方がない, of something done (心配しても, 怒られても, 考えたって):
    never a noun's でも (子どもでも仕方がない) nor から仕方がない."""
    out = []
    for i, t in enumerate(tokens):
        if i < 1 or tokens[i - 1].pos not in ("verb", "auxiliary", "adjective") or tokens[i - 1].lemma in ("だ", "です"):
            continue
        if t.surface in ("たって", "だって") and t.pos == "particle":
            at = i + 1
        elif t.surface in ("て", "で") and t.pos == "particle" and _is(tokens, i + 1, "も", pos="particle"):
            at = i + 2
        else:
            continue
        if at >= len(tokens):
            continue
        w = tokens[at]
        if w.lemma in ("仕方無い", "仕方ない", "しょうがない", "しょうがねえ"):
            out.append((t.start, w.end))
        elif w.surface in ("仕方", "しかた", "しょう", "しよう", "仕様") and w.pos == "noun":
            n = at + 1
            if _is(tokens, n, "が", "の", "も", pos="particle"):
                n += 1
            if n < len(tokens) and (tokens[n].lemma in ("無い", "ない") or (
                    tokens[n].surface in ("あり", "ござい") and _is(tokens, n + 1, "ませ"))):
                end = tokens[n].end
                if tokens[n].surface in ("あり", "ござい"):
                    end = tokens[n + 2].end if _is(tokens, n + 2, "ん") else tokens[n + 1].end
                out.append((t.start, end))
    return out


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

def _it_behoves(tokens):
    """〜べし on a verb (勉強すべし), one form of べき and べく."""
    return [(t.start, t.end) for p, t in zip(tokens, tokens[1:])
            if t.surface == "べし" and t.lemma == "べし" and p.pos in ("verb", "auxiliary") and p.lemma != "べし"]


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


_FELT = frozenset({"残念", "幸せ", "幸福", "心細い", "幸い", "光栄", "痛快", "滑稽", "迷惑", "不思議", "愉快", "気の毒", "贅沢", "有り難い",
                   "ありがたい", "楽しみ"})


def _the_height_of(tokens):
    """〜かぎりだ: a feeling at its height (うれしいかぎりです, 残念なかぎり
    だ), closing what is said; never the 限り of "as long as, as far as"
    (できる限りだ, 生きている限り)."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface not in ("かぎり", "限り") or not i:
            continue
        p = tokens[i - 1]
        if p.surface in ("な", "の") and i > 1:
            felt = tokens[i - 2].surface in _FELT or p.surface == "な"
        else:
            felt = p.pos == "adjective" and p.lemma not in ("無い", "ない") and p.surface.endswith("い")
        if not felt:
            continue
        end = i + 1
        if end < len(tokens) and tokens[end].surface in ("だ", "です", "で", "だっ", "でし", "である"):
            out.append((t.start, tokens[end].end if tokens[end].surface in ("だ", "です") else t.end))
        elif _closes(tokens, end) and p.pos == "adjective":
            out.append((t.start, t.end))
    return out


def _of_all_people(tokens):
    """〜ともあろう + noun (先生ともあろう者が)."""
    return [(tokens[i].start, tokens[i + 2].end) for i in range(1, len(tokens) - 3)
            if _is(tokens, i, "と") and _is(tokens, i + 1, "も") and tokens[i + 2].surface == "あろう"
            and tokens[i + 3].pos in ("noun", "pronoun")]


def _makes_it_what_it_is(tokens):
    """〜たらしめる (人を人たらしめる), which the tagger reads たら + 占める."""
    out = []
    for i in range(1, len(tokens) - 1):
        if tokens[i].surface == "たら" and tokens[i + 1].surface.startswith("しめ") and tokens[i - 1].pos in ("noun", "pronoun", "suffix"):
            out.append((tokens[i].start, tokens[i + 1].end))
        elif tokens[i].surface == "たらしめる":
            out.append((tokens[i].start, tokens[i].end))
    return out


def _on_the_occasion(tokens):
    """〜を機に (結婚を機に), a turn taken; never a machine."""
    return [(tokens[i].start, tokens[i + 2].end) for i in range(1, len(tokens) - 2)
            if _is(tokens, i, "を") and tokens[i + 1].surface == "機" and _is(tokens, i + 2, "に", "として")
            and (i + 3 >= len(tokens) or tokens[i + 3].lemma not in ("載せる", "乗せる", "積む"))]


def _no_way_i_will(tokens):
    """〜てたまるか, 〜てたまるものか: a refusal shouted, whose たまる is no
    溜まる."""
    out = []
    for i in range(1, len(tokens) - 2):
        if not (_is(tokens, i, "て", "で", pos="particle") and tokens[i + 1].surface == "たまる"):
            continue
        k = i + 2
        if tokens[k].surface in ("もの", "もん"):
            k += 1
        if k < len(tokens) and tokens[k].surface in ("か", "かよ"):
            out.append((tokens[i].start, tokens[k].end))
    return out


def _down_to(tokens):
    """〜に至るまで, and 〜に至っては which singles out the worst; never the
    plain 至る that arrives (今に至る)."""
    out = []
    for i in range(1, len(tokens) - 2):
        if not (_is(tokens, i, "に") and tokens[i + 1].lemma in ("至る", "いたる")):
            continue
        verb = tokens[i + 1].surface
        if verb in ("至る", "いたる") and _is(tokens, i + 2, "まで") and not _is(tokens, i + 3, "に"):
            out.append((tokens[i].start, tokens[i + 2].end))
        elif verb in ("至っ", "いたっ") and _is(tokens, i + 2, "て") and _is(tokens, i + 3, "は"):
            out.append((tokens[i].start, tokens[i + 3].end))
    return out


def _this_and_that(tokens):
    """〜だの〜だの: two complaints or more, each closed by だの (高いだの
    まずいだの), which the tagger reads だの or だ + の."""
    marks = []
    for i, t in enumerate(tokens):
        if not i:
            continue
        if t.surface == "だの":
            marks.append((t.start, t.end))
        elif t.surface == "だ" and _is(tokens, i + 1, "の") and tokens[i - 1].cform[:3] in ("終止形", "連体形", "", "命令形"):
            marks.append((t.start, tokens[i + 1].end))
    return [tuple(marks)] if len(marks) > 1 else []


def _if_only(tokens):
    """〜なりとも: at the very least (多少なりとも, 一目なりとも), which is
    なり + とも."""
    out = []
    for i in range(1, len(tokens)):
        if tokens[i].surface == "なりとも":
            out.append((tokens[i].start, tokens[i].end))
        elif tokens[i].surface == "なり" and _is(tokens, i + 1, "とも") and tokens[i - 1].pos != "verb":
            out.append((tokens[i].start, tokens[i + 1].end))
        elif tokens[i].surface == "なり" and _is(tokens, i + 1, "と") and _is(tokens, i + 2, "も") and tokens[i - 1].pos != "verb":
            out.append((tokens[i].start, tokens[i + 2].end))
    return out


def _depending_how(tokens):
    """〜ようによっては (考えようによっては): the ます-stem's よう, a way of
    doing."""
    out = []
    for i, t in enumerate(tokens[:-2]):
        if t.cform.startswith("意志推量形") and t.surface.endswith("よう") and _is(tokens, i + 1, "に") \
                and tokens[i + 2].surface == "よっ" and _is(tokens, i + 3, "て"):
            # (食べようによっては: a one-row verb's stem and よう, read as "let's eat")
            out.append((t.end - 2, tokens[i + 4].end if _is(tokens, i + 4, "は") else tokens[i + 3].end))
    for i in range(1, len(tokens) - 2):
        if tokens[i].surface not in ("よう", "様") or not _is(tokens, i + 1, "に") or tokens[i + 2].surface not in ("よっ", "より"):
            continue
        p = tokens[i - 1]
        if not (p.pos == "verb" and p.cform.startswith("連用形")
                or p.pos == "noun" and p.surface[-1] in "いきぎしちにびみりえけげせてねべめれ"):
            continue                             # (戦いよう, 頼みよう: the stem read as its noun)
        k = i + 2
        if tokens[k].surface == "よっ":
            if not _is(tokens, k + 1, "て"):
                continue
            k += 1
        if _is(tokens, k + 1, "は"):
            k += 1
        out.append((tokens[i].start, tokens[k].end))
    return out


def _me_of_all_people(tokens):
    """〜としたことが (私としたことが), a slip owned to; never what was done
    (しようとしたことが)."""
    return [(tokens[i].start, tokens[i + 4].end) for i in range(1, len(tokens) - 4)
            if _is(tokens, i, "と") and tokens[i + 1].surface == "し" and tokens[i + 2].surface == "た"
            and tokens[i + 3].surface == "こと" and _is(tokens, i + 4, "が")
            and tokens[i - 1].pos in ("noun", "pronoun", "suffix")]


def _beyond_a_joke(tokens):
    """〜にもほどがある／〜にも程がある (冗談にもほどがある), にも read as one
    particle or as だ's に."""
    return [(tokens[i].start, tokens[i + 4].end) for i in range(1, len(tokens) - 4)
            if tokens[i].surface == "に" and _is(tokens, i + 1, "も") and tokens[i + 2].surface in ("ほど", "程")
            and _is(tokens, i + 3, "が") and tokens[i + 4].lemma in ("有る", "ある")]


def _bound_to(tokens):
    """〜べくして (勝つべくして勝った)."""
    return [(tokens[i].start, tokens[i + 2].end) for i in range(1, len(tokens) - 2)
            if tokens[i].surface == "べく" and tokens[i - 1].pos in ("verb", "auxiliary")
            and tokens[i + 1].surface == "し" and _is(tokens, i + 2, "て")]


def _it_is_laid_down(tokens):
    """〜ものとする: a clause of a contract or a rule, after the plain
    present (支払うものとする, 認めないものとします); not a thing supposed
    (済んだものとする)."""
    out = []
    for i in range(1, len(tokens) - 2):
        p = tokens[i - 1]
        if not (tokens[i].surface in ("もの", "物") and _is(tokens, i + 1, "と") and tokens[i + 2].surface in ("する", "し")
                and p.pos in ("verb", "auxiliary") and p.lemma not in ("た", "だ") and p.cform.startswith(("連体形", "終止形"))):
            continue
        k = i + 2
        if tokens[k].surface == "する" and _closes(tokens, k + 1):
            out.append((tokens[i].start, tokens[k].end))
        elif tokens[k].surface == "し" and k + 1 < len(tokens) and tokens[k + 1].surface in ("ます", "、"):
            out.append((tokens[i].start, tokens[k + 1].end if tokens[k + 1].surface == "ます" else tokens[k].end))
    return out


def _none_of(nouns, before):
    """A noun that is denied after a clause (起きたためしがない, 頼んだ覚えは
    ない, 言われる筋合いはない)."""
    def rule(tokens):
        out = []
        for i in range(1, len(tokens) - 2):
            if tokens[i].surface not in nouns or not before(tokens[i - 1]):
                continue
            k = i + 1
            if tokens[k].surface in ("で", "じゃ"):
                k += tokens[k].surface == "で"
            if k >= len(tokens) - 1 or tokens[k].surface not in ("が", "は", "も", "など", "じゃ"):
                continue
            if tokens[k].surface == "など":
                k += 1
            if tokens[k + 1].lemma in ("無い", "ない"):
                out.append((tokens[i].start, tokens[k + 1].end))
            elif tokens[k + 1].surface == "あり" and k + 3 < len(tokens) and tokens[k + 2].surface == "ませ":
                out.append((tokens[i].start, tokens[k + 3].end))
        return out
    return rule


def _cannot_bear_to(tokens):
    """〜に忍びない, after a verb (見るに忍びない)."""
    return [(tokens[i].start, tokens[i + 2].end) for i in range(1, len(tokens) - 2)
            if _is(tokens, i, "に") and tokens[i - 1].pos in ("verb", "noun") and tokens[i + 1].surface in ("忍び", "しのび")
            and tokens[i + 2].lemma in ("ない", "ず", "ぬ")]


def _with_such_a(tokens):
    """〜をもってすれば, をもってしても: such a power brought to bear."""
    out = []
    for i in range(1, len(tokens) - 4):
        if not (_is(tokens, i, "を") and tokens[i + 1].surface in ("もっ", "以っ", "以") and _is(tokens, i + 2, "て")):
            continue
        if tokens[i + 3].surface == "すれ" and tokens[i + 4].surface == "ば":
            out.append((tokens[i].start, tokens[i + 4].end))
        elif tokens[i + 3].surface == "し" and _is(tokens, i + 4, "て") and _is(tokens, i + 5, "も"):
            out.append((tokens[i].start, tokens[i + 5].end))
    return out


def _if_anything(tokens):
    """〜こそすれ (感謝こそすれ), whose すれ is a concession of old."""
    return [(tokens[i].start, tokens[i + 1].end) for i in range(1, len(tokens) - 2)
            if _is(tokens, i, "こそ") and tokens[i + 1].surface == "すれ" and tokens[i + 2].surface not in ("ば", "ど")]


def _once_it_is(tokens):
    """〜ば〜で, 〜たら〜たで, 〜なら〜で: one word said twice, and で
    (なければないで, 行ったら行ったで)."""
    out = []
    for i in range(1, len(tokens) - 2):
        t = tokens[i]
        if t.surface == "ば":
            word, k = tokens[i - 1], i + 1
            if word.surface == "なけれ" and i > 1 and k + 1 < len(tokens) and tokens[k].surface == tokens[i - 2].surface:
                k += 1                           # (いなければいないで, 行かなければ行かないで)
            again = tokens[k]
            if again.surface == word.surface or again.lemma != word.lemma and again.surface[:-1] != word.surface[:-1]:
                continue                         # (取れれば取れるで: two lemmas to the tagger)
            k += 1
        elif t.surface in ("たら", "だら") and i + 3 < len(tokens):
            if tokens[i + 1].surface != tokens[i - 1].surface or tokens[i + 2].surface not in ("た", "だ"):
                continue
            k = i + 3
        elif t.surface == "なら" and tokens[i + 1].surface == tokens[i - 1].surface:
            k = i + 2
        else:
            continue
        if k < len(tokens) and tokens[k].surface == "で":
            out.append(((t.start, t.end), (tokens[k].start, tokens[k].end)))
    return out


# ── the words a talk turns on (plan 364) ────────────────────────

def _opening(*words, after=(), not_before=()):
    """A conjunction opening what is said, however the tagger cuts it (それ
    + なら, だ + から + と + いっ + て): never the same letters inside a
    sentence (子どもだからといって is 〜からといって's; そのための道具).
    `after` are the words it may also stand after (行くのか、それとも…),
    `not_before` the ones that make another word of it (さておき)."""
    def rule(tokens):
        out = []
        for i, t in enumerate(tokens):
            if not (_opens(tokens, i) or i and tokens[i - 1].surface in after):
                continue
            end = _spells(tokens, i, words)
            if end is not None and not (end + 1 < len(tokens) and tokens[end + 1].surface in not_before):
                out.append((t.start, tokens[end].end))
        return out
    return rule


def _and_so_one_did(tokens):
    """そこで between two sentences, "and so" (客が来ない。そこで、安くした),
    where grammar_detect._and_so reads no place; and no そこで、待っていて,
    which is the place, a comma after it."""
    from study.grammar_detect import _and_so
    return [(t.start, tokens[i + 1].end) for i, t in enumerate(tokens[:-1])
            if _and_so(tokens, i) and not (i == 0 and i + 3 < len(tokens) and tokens[i + 3].pos == "verb")]


def _said_whole(*words, not_before=()):
    """A word wherever it stands, however it is cut (どう + やら)."""
    def rule(tokens):
        out = []
        for i, t in enumerate(tokens):
            end = _spells(tokens, i, words)
            if end is not None and not (end + 1 < len(tokens) and tokens[end + 1].surface in not_before):
                out.append((t.start, tokens[end].end))
        return out
    return rule


def _what_on_earth(tokens):
    """いったい／一体 before a question, never the 一体 that is one body
    (一体になる, 一体の像) nor a count of one (一体あたり)."""
    return [(t.start, t.end) for i, t in enumerate(tokens) if t.surface in ("いったい", "一体", "一体全体")
            and not (i + 1 < len(tokens) and (tokens[i + 1].pos in ("particle", "auxiliary", "suffix")
                                              or tokens[i + 1].surface in ("化", "感", "型", "あたり", "当たり", "ずつ")))]


def _so_to_call_it(tokens):
    """いわゆる／所謂 before the word people use."""
    return [(t.start, t.end) for t in tokens if t.surface in ("いわゆる", "所謂")]


# What one does in such a way, no favor: 急いでやる is "do it in a hurry".
_IN_SUCH_A_WAY = frozenset({"急ぐ", "頑張る", "がんばる", "続ける", "黙る", "慌てる", "焦る", "落ち着く", "喜ぶ", "合わせる",
                            "安心", "協力", "集中", "無理", "工夫", "苦労", "慣れる", "本気", "分ける", "楽しむ", "怒る",
                            "気をつける", "尽くす", "付ける", "つける", "並ぶ", "やる", "遣る", "決める", "隠れる", "考える", "分かる"})


# What one keeps to while doing it: 責任を持ってやる, 順序を踏んでやる.
_BORNE_IN_MIND = frozenset({"責任", "自信", "余裕", "誇り", "興味", "意欲", "勇気", "目的", "順序", "手順", "段階", "気", "心", "力"})


def _done_for_one_below(tokens):
    """〜てやる: a favor to a child, a younger one or an animal, or a vow
    thrown at somebody (見返してやる). Never the て of how a thing is done
    (急いでやる, どうやってやる), nor やって来る, which is coming."""
    out = []
    for i in range(1, len(tokens) - 1):
        verb = tokens[i + 1]
        if not (_is(tokens, i, "て", "で", pos="particle") and tokens[i - 1].pos in ("verb", "auxiliary")
                and verb.pos == "verb" and verb.lemma in ("やる", "遣る") and verb.surface[0] == "や"):
            continue
        done = tokens[i - 1]
        if i > 2 and tokens[i - 2].surface == "を" and tokens[i - 3].surface in _BORNE_IN_MIND:
            continue
        if done.lemma in _IN_SUCH_A_WAY or done.surface == "し" and i > 1 and tokens[i - 2].surface in _IN_SUCH_A_WAY:
            continue
        if verb.surface == "やっ" and _is(tokens, i + 2, "て") and i + 3 < len(tokens) and tokens[i + 3].lemma in (
                "来る", "くる", "行く", "いく", "いける", "行ける"):
            continue
        out.append((tokens[i].start, verb.end))
    return out


def _it_may_be(tokens):
    """もしかしたら／もしかすると／ひょっとしたら, and the かもしれない that
    closes the guess, or the bare かも of talk."""
    out = []
    for i, t in enumerate(tokens):
        end = _spells(tokens, i, ("もしかしたら", "もしかすると", "もしかして", "ひょっとしたら", "ひょっとすると"))
        if end is None:
            continue
        for k in range(end + 1, len(tokens)):
            if tokens[k].surface in "。！？":
                break
            said = tokens[k].surface
            if said in ("かも", "か") and (said == "かも" or _is(tokens, k + 1, "も")):
                last = k if said == "かも" else k + 1
                if last + 1 < len(tokens) and tokens[last + 1].surface in ("しれ", "知れ"):
                    last += 1
                    while last + 1 < len(tokens) and tokens[last + 1].surface in ("ない", "ませ", "ん", "なかっ", "なく", "ぬ"):
                        last += 1
                elif not _closes(tokens, last + 1) and tokens[last + 1].pos != "particle":
                    continue
                out.append(((t.start, tokens[end].end), (tokens[k].start, tokens[last].end)))
                break
    return out


def _as_far_as_one_can(tokens):
    """できるだけ and なるべく: never the だけ that says no more than one can
    do (待つことができるだけだ), nor なるべくして."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface in ("なるべく", "成るべく") and t.pos == "adverb" and not (
                _is(tokens, i + 1, "し") and _is(tokens, i + 2, "て")):
            out.append((t.start, t.end))
            continue
        end = _spells(tokens, i, ("できるだけ", "出来るだけ"))
        if end is None or i > 1 and tokens[i - 1].surface in ("が", "も", "は", "しか") and tokens[i - 2].surface in ("こと", "事"):
            continue
        if end + 1 < len(tokens) and tokens[end + 1].surface in ("だ", "です", "で", "の"):
            continue
        out.append((t.start, tokens[end].end))
    return out


def _going_as_far_as(tokens):
    """〜まで that reaches what nobody expected (家族にまで, 犬まで): the
    まで particle_glosses reads "even", after a noun or a particle; never an
    end (駅まで, 五時まで), a verb's (言うまでもない) nor 〜までして's."""
    from study.grammar_detect import _even_made
    return [(t.start, t.end) for i, t in enumerate(tokens)
            if i and t.surface == "まで" and t.pos == "particle" and tokens[i - 1].pos in ("noun", "pronoun", "suffix", "particle")
            and tokens[i - 1].surface not in ("いつ", "何時", "どこ", "何処", "どれ", "何", "誰", "だれ", "どちら", "いくつ")
            and not _is(tokens, i + 1, "し", "する", "ない", "は", "の", "に", "しか")
            and not (tokens[i - 1].surface in ("皆", "みな") and _is(tokens, i + 1, "いう", "言う", "言わ", "いわ")) and not (_is(tokens, i + 1, "も") and _is(tokens, i + 2, "ない", "なく"))
            and _even_made(tokens, i)]


# What なんて asks about, no cry: なんて言うんだろう, なんて書いてあるんだろう.
_SAYS_WHAT = frozenset({"言う", "いう", "書く", "呼ぶ", "読む", "答える", "聞く", "思う", "返す", "伝える", "話す", "名乗る"})


def _how_wonderful(tokens):
    """なんて … んだろう: a cry at what stands between (なんて広いんだろう),
    never "what does one say" (なんて言うんだろう), nor the なんて that
    makes light of the word before it (勉強なんて、いつするんだろう)."""
    out = []
    for i, t in enumerate(tokens):
        end = _spells(tokens, i, ("なんて", "何て", "なんと", "何と"))
        if end is None or i and tokens[i - 1].pos in ("noun", "pronoun", "verb", "auxiliary", "suffix") \
                and tokens[i - 1].end == t.start and not _is(tokens, i - 1, "、"):
            continue
        for k in range(end + 1, len(tokens)):
            if tokens[k].surface in "。！？、" or tokens[k].lemma in _SAYS_WHAT and k <= end + 2:
                break
            if tokens[k].surface in ("ん", "の") and k + 1 < len(tokens) and tokens[k + 1].surface in ("だろう", "だろ", "でしょう", "でしょ"):
                out.append(((t.start, tokens[end].end), (tokens[k].start, tokens[k + 1].end)))
                break
            if tokens[k].surface in ("ん", "の") and _is(tokens, k + 1, "で") and _is(tokens, k + 2, "あろう"):
                out.append(((t.start, tokens[end].end), (tokens[k].start, tokens[k + 2].end)))
                break
    return out


def _written_and(tokens):
    """連用形 before a comma, the written link (席を立ち、出ていった): a verb
    in its bare stem, its voice with it (名前を呼ばれ、立った); the おり of
    ており is 〜ています's own. Never the stem that is a noun, nor し of a list
    (安いし、近い), nor an ending the page only cut (それに従い、is に従い's)."""
    out = []
    for i, t in enumerate(tokens[:-2]):
        if tokens[i + 1].surface not in ("、", "，") or not t.cform.startswith("連用形") or tokens[i + 1].start != t.end:
            continue
        start = i
        if t.pos == "auxiliary" and t.lemma in ("れる", "られる", "せる", "させる") and i and tokens[i - 1].pos == "verb":
            start = i - 1
        elif t.pos != "verb":
            continue
        if t.pos == "verb" and i and _is(tokens, i - 1, "に", "と", "を", pos="particle") and t.lemma in (
                "従う", "伴う", "基づく", "関する", "対する", "よる", "因る", "依る", "つく", "就く", "際する", "先立つ", "反する",
                "応ずる", "応じる", "沿う", "加える", "比べる", "代わる", "当たる", "渡る", "わたる", "おく", "於く", "する", "為る",
                "通じる", "除く", "始める", "込める", "含める", "めぐる", "巡る", "問う", "見る", "限る", "至る", "いう", "言う"):
            continue
        if t.pos == "verb" and t.lemma not in ("する", "為る") and i and (
                tokens[i - 1].pos == "prefix" or _is(tokens, i - 1, "の", pos="particle")):
            continue                             # (お休み、, 部活のかけもち、: the noun)
        if t.surface == "ぶっちゃけ" or t.surface in ("高め", "低め", "強め", "弱め", "早め", "速め", "長め", "多め") \
                and not (i and tokens[i - 1].surface == "を"):
            continue                             # (ぶっちゃけ、: "frankly"; 内角高め、: on the high side)
        if t.lemma in ("する", "為る") and i and tokens[i - 1].pos == "noun":
            start = i - 1                        # (勉強し、)
        out.append((tokens[start].start, t.end))
    return out


# A time after つい: "only just" (つい昨日), no slip.
_JUST_NOW = frozenset({"昨日", "きのう", "先日", "先週", "先月", "先ほど", "さきほど", "さっき", "最近", "今", "いま", "この間", "このあいだ",
                       "去年", "昨年", "昨夜", "ゆうべ", "今朝", "けさ", "今しがた", "この", "数", "一", "二", "三", "先", "前"})


def _before_one_knows_it(tokens):
    """つい … てしまう／ちゃう: one slipped; never つい昨日, "only
    yesterday"."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface not in ("つい", "ついつい") or t.pos != "adverb" or i + 1 < len(tokens) and tokens[i + 1].surface in _JUST_NOW:
            continue
        for k in range(i + 1, len(tokens)):
            if tokens[k].surface in "。！？":
                break
            if tokens[k].lemma in ("仕舞う", "しまう") and _is(tokens, k - 1, "て", "で", pos="particle"):
                out.append(((t.start, t.end), (tokens[k - 1].start, tokens[k].end)))
                break
            if tokens[k].lemma in ("ちゃう", "じゃう", "ちまう", "じまう"):
                out.append(((t.start, t.end), (tokens[k].start, tokens[k].end)))
                break
    return out


def _of_course_it_is(tokens):
    """〜とも closing a reply after a finite predicate (行きますとも, いいとも):
    never a noun's (二人とも), a く-form's (遅くとも), the volitional's (何と
    言おうとも), nor the と of a quotation and its も (行くとも言わない)."""
    out = []
    for i in range(1, len(tokens)):
        if tokens[i].surface == "とも":
            end = i
        elif tokens[i].surface == "と" and _is(tokens, i + 1, "も"):
            end = i + 1
        else:
            continue
        before = tokens[i - 1]
        if end + 1 < len(tokens) and tokens[end + 1].surface not in ("。", "！", "？", "!", "」", "』", "…", "よ"):
            continue
        if before.pos in ("verb", "auxiliary", "adjective") and before.cform.startswith(("終止形", "連体形")) and before.end == tokens[i].start:
            out.append((tokens[i].start, tokens[end].end))
    return out


# What only gives its light, and judges nothing.
_GIVES_LIGHT = frozenset({"光", "月", "日", "太陽", "電灯", "ライト", "灯", "明かり", "火", "月光", "日光", "ランプ", "懐中電灯", "窓"})


def _much_less(tokens):
    """まして, ましてや opening the stronger case; never the 〜にもまして that
    outdoes a noun, nor 増して, the verb."""
    return [(t.start, tokens[i + 1].end if _is(tokens, i + 1, "や") else t.end) for i, t in enumerate(tokens)
            if t.surface in ("まして", "ましてや", "況して", "況してや") and t.pos == "adverb"
            and not _is(tokens, i - 1, "も", "を", pos="particle")]


def _when_it_comes_to_it(tokens):
    """いざ … となると／となれば／となったら, いざというとき: the moment really
    here; never the いざ that calls to set off (いざ、出発)."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface != "いざ":
            continue
        for k in range(i + 1, len(tokens) - 2):
            if tokens[k].surface in ("。", "！", "？"):
                break
            if not _is(tokens, k, "と", pos="particle"):
                continue
            after = tokens[k + 2].surface
            if tokens[k + 1].lemma in ("なる", "成る") and after in ("と", "ば", "たら", "て") or (
                    k == i + 1 and tokens[k + 1].lemma in ("いう", "言う") and after in ("とき", "時", "場合", "際")):
                end = tokens[k + 2].end
                out.append((t.start, end) if k == i + 1 else ((t.start, t.end), (tokens[k].start, end)))
                break
    return out


def _to_what_extent(tokens):
    """いかに, and the か that closes what it measures or the ても it makes
    "however much"; never いかにも, "just like"."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface not in ("いかに", "如何に") or _is(tokens, i + 1, "も"):
            continue
        closing = None
        for k in range(i + 1, len(tokens)):
            n = tokens[k]
            if n.surface in ("。", "！", "？"):
                break
            if n.surface == "か" and n.pos == "particle" and tokens[k - 1].pos != "pronoun":
                # (…か, never the か of 何か, 誰か)
                closing = (n.start, n.end)
                break
            if n.surface == "も" and tokens[k - 1].surface in ("て", "で"):
                closing = (tokens[k - 1].start, n.end)
                break
        out.append(((t.start, t.end), closing) if closing else (t.start, t.end))
    return out


def _by_no_means(tokens):
    """到底 with the negative that answers it, or with what says as much
    without one (到底無理だ)."""
    out = _with_a_negative("到底", "とうてい")(tokens)
    seen = {a[0] for a, _b in out}
    for i, t in enumerate(tokens):
        if t.surface in ("到底", "とうてい") and t.start not in seen:
            said = next((n for n in tokens[i + 1:] if n.surface in ("無理", "むり", "不可能")), None)
            if said:
                out.append(((t.start, t.end), (said.start, said.end)))
    return out


def _not_properly(tokens):
    """ろくに, ろくな and the negative; never ろくでもない."""
    return _with_a_negative("ろくに", "碌に", "ろくな", "碌な")(tokens)


def _all_the_way(tokens):
    """いっそ, いっそのこと; never いっそう, "still more"."""
    return [(t.start, tokens[i + 2].end if _is(tokens, i + 1, "の") and _is(tokens, i + 2, "こと") else t.end)
            for i, t in enumerate(tokens) if t.surface == "いっそ"]


def _held_up_to(tokens):
    """〜に照らして／に照らすと／に照らせば: judged by a law, a rule, a fact;
    never lit by the moon (月に照らされて) nor held to a lamp."""
    out = []
    for i in range(1, len(tokens) - 2):
        if not (_is(tokens, i, "に") and tokens[i + 1].lemma == "照らす" and tokens[i - 1].surface not in _GIVES_LIGHT):
            continue
        verb = tokens[i + 1].surface
        if verb == "照らし" and _is(tokens, i + 2, "て") or verb == "照らす" and _is(tokens, i + 2, "と") \
                or verb == "照らせ" and _is(tokens, i + 2, "ば"):
            out.append((tokens[i].start, tokens[i + 2].end))
    return out


# ── The second wave of plan 364 ─────────────────────────────────

def _and_then(tokens):
    """そうしたら／そうすれば (そしたら) taking up the sentence before;
    never そうすればよかった, "that would have done"."""
    return [(s, e) for s, e in _opening("そうしたら", "そうすれば", "そしたら", "そうしたらば")(tokens)
            if not any(t.start == e and t.lemma in ("良い", "いい", "よい") for t in tokens)]


def _in_order(tokens):
    """まず, 次に and 最後に, each opening its step; never まずない, "hardly
    ever", nor 次に会うのは and 最後に会った時, which date a meeting."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface in ("まず", "先ず") and t.pos == "adverb":
            n = i + 1
            if not (n < len(tokens) and (tokens[n].lemma in ("無い", "ない") or tokens[n].surface.startswith("間違い")
                                              or tokens[n].surface in ("無理", "不可能", "確実", "大丈夫"))):
                out.append((t.start, t.end))
        elif t.surface in ("次", "最後", "つぎ", "さいご") and _opens(tokens, i) and _is(tokens, i + 1, "に", pos="particle"):
            verb = next((k for k in range(i + 2, len(tokens)) if tokens[k].pos not in ("auxiliary", "adverb")), None)
            if verb is not None and tokens[verb].pos == "verb":
                after = verb + 1
                while after < len(tokens) and tokens[after].pos == "auxiliary":
                    after += 1
                if _is(tokens, after, "の", "時", "とき", "日", "人", "まで"):
                    continue
            # (最後に逆転された, 次に何が起こるか: at the end, next in time -- a
            # step opens the sentence, or follows the one before it, and
            # brings in no new subject)
            if not _is(tokens, i + 2, "、", "，") and (
                    _is(tokens, i + 3, "が", pos="particle")
                    or _is(tokens, i - 1, "、", "，") and not _is(tokens, i - 2, "て", "で", "たら", "し", pos="particle")):
                continue
            if not _is(tokens, i + 2, "は", "も", pos="particle"):
                out.append((t.start, tokens[i + 1].end))
    return out


# How one is sorry.
_SORRY = ("すみません", "すいません", "すみませんでした", "ごめん", "御免", "ごめんなさい", "申し訳ない", "申し訳ありません",
          "申し訳ございません", "申しわけない", "申しわけありません", "もうしわけありません")


def _sorry_for(tokens):
    """〜てすみません／〜てごめん: the act before て is what one is sorry for;
    never すみません by itself, which asks for an ear."""
    out = []
    for i, t in enumerate(tokens):
        if i < 1 or t.surface not in ("て", "で") or t.pos != "particle" or tokens[i - 1].pos not in (
                "verb", "auxiliary", "adjective"):
            continue
        k = i + 1
        while k < len(tokens) and (tokens[k].surface in ("、", "，") or tokens[k].surface in ("本当", "ほんとう", "ほんと")
                                   or tokens[k].surface == "に" and k > i + 1 or tokens[k].pos == "adverb"):
            k += 1
        said, end = "", None
        for n in tokens[k:k + 6]:
            said += n.surface
            if said in _SORRY:
                end = n.end
        if end is not None:
            out.append((t.start, end) if k == i + 1 else ((t.start, t.end), (tokens[k].start, end)))
    return out


def _on_top_of_that(tokens):
    """その上 opening one more fact, and さらに; never その上に, "on it", nor
    the その上で of what is done on that basis."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface == "その" and _is(tokens, i + 1, "上", "うえ") and (
                _opens(tokens, i) and not (i + 2 < len(tokens) and tokens[i + 2].pos in ("particle", "suffix"))
                or _is(tokens, i + 2, "、", "，") and i and tokens[i - 1].surface in ("し", "て", "で", "ば")):
            out.append((t.start, tokens[i + 1].end))
        elif t.surface in ("そのうえ",) and _opens(tokens, i) and not _is(tokens, i + 1, "に", "で", "の"):
            out.append((t.start, t.end))
        elif t.surface in ("さらに", "更に") and t.pos in ("adverb", "conjunction"):
            out.append((t.start, t.end))
    return out


def _but_you_see(tokens):
    """だって opening one's defense; never 子どもだって, "even", nor だってば."""
    return [(t.start, tokens[i + 1].end) for i, t in enumerate(tokens[:-1])
            if t.surface == "だ" and _opens(tokens, i) and tokens[i + 1].surface == "って"
            and i + 2 < len(tokens) and tokens[i + 2].surface not in ("。", "！", "？", "」", "ば", "さ", "よ", "ね")] + [
        (t.start, t.end) for i, t in enumerate(tokens) if t.surface == "だって" and _opens(tokens, i)
        and i + 1 < len(tokens) and tokens[i + 1].surface not in ("。", "！", "？", "」", "ば", "さ", "よ", "ね")]


def _the_other_side(tokens):
    """一方, その一方で opening the other half of a pair; never 上がる一方だ
    nor 一方通行."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface != "一方":
            continue
        first = i - 1 if _is(tokens, i - 1, "その") else i
        if not _opens(tokens, first) or i + 1 < len(tokens) and (
                tokens[i + 1].surface in ("通行", "的", "の", "だ", "向き", "に", "を", "が", "から", "へ")):
            continue
        end = i + 1 if _is(tokens, i + 1, "で") else i
        out.append((tokens[first].start, tokens[end].end))
    return out


# What とても with a negative says is out of reach without a potential.
_FALLS_SHORT = frozenset({"終わる", "足りる", "間に合う", "敵う", "かなう", "耐える", "堪える", "済む", "できる", "出来る",
                          "分かる", "見える", "聞こえる", "思える", "言える", "及ぶ", "追い付く", "追いつく", "入る", "持つ"})


def _out_of_reach(tokens):
    """とても … 〜られない, とても無理だ: more than one can do; never the
    とても that is "very" (とてもいいとは言えない says it of いい)."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface not in ("とても", "とっても") or i + 1 >= len(tokens):
            continue
        if tokens[i + 1].surface == "じゃ" and i + 2 < len(tokens) and tokens[i + 2].lemma in ("無い", "ない"):
            out.append((t.start, tokens[i + 2].end))    # (とてもじゃないが: "no way")
            continue
        if tokens[i + 1].pos in ("adjective", "adverb") or _is(tokens, i + 2, "な", "だ") and tokens[i + 1].pos in (
                "other", "noun") and tokens[i + 1].surface not in ("無理", "不可能", "むり"):
            continue
        for k in range(i + 1, len(tokens)):
            n = tokens[k]
            if n.surface in ("。", "！", "？"):
                break
            if n.surface in ("無理", "不可能", "むり") and k == i + 1:
                out.append(((t.start, t.end), (n.start, n.end)))
                break
            if n.lemma in ("ない", "無い", "ぬ", "ず") and n.pos in ("auxiliary", "adjective") and k > i + 1:
                at = k - 1 if tokens[k - 1].surface != "ませ" else k - 2
                if tokens[at].lemma in ("られる", "れる") or tokens[at].lemma in _FALLS_SHORT or _can(tokens[at]):
                    out.append(((t.start, t.end), (n.start, n.end)))
                break
    return out


def _can(t) -> bool:
    """Whether a verb is a potential the tagger files whole (行ける, 運べる,
    食べれる): an e-row verb whose plain one is a u-verb."""
    from study import morphology
    if t.pos != "verb" or not t.surface or t.surface[-1] not in "えけげせてねべめれ":
        return False
    plain = t.surface[:-1] + "うくぐすつぬぶむる"["えけげせてねべめれ".index(t.surface[-1])]
    return any(x.pos == "verb" and x.surface == plain for x in (morphology.tokenize(plain + "人") or [])[:1])


def _whatever_one_does(tokens):
    """どうしても: a wish or a wall; never どうして も of "why, too" nor どうし
    てもいい."""
    return _said_whole("どうしても", not_before=("いい", "よい", "良い", "かまわ", "構わ"))(tokens)


def _not_in_the_least(tokens):
    """まったく and 少しも, and the negative of their clause; never まったく同
    じ／違う／新しい, "entirely", nor the sigh (まったく、もう)."""
    return [span for span in _with_a_negative("まったく", "全く", "少しも", "すこしも", near=True)(tokens)
            if not any(t.start == span[0][1] and (t.surface in ("、", "，", "の", "だ", "同じ", "別", "新しい", "違う", "違っ", "同様"))
                       for t in tokens)]


def _no_wonder(tokens):
    """〜て当然だ, 〜のは当たり前だ: a fact judged natural; never 当然 before
    a verb, "of course I will"."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface not in ("当然", "当たり前", "あたりまえ", "当り前") or i < 2 or (
                i + 1 < len(tokens) and tokens[i + 1].pos in ("verb", "noun") or _is(tokens, i + 1, "に")):
            continue
        b = tokens[i - 1]
        if b.surface in ("て", "で") and b.pos == "particle" and tokens[i - 2].pos in ("verb", "auxiliary", "adjective"):
            out.append((b.start, t.end))
        elif b.surface in ("は", "も", "が") and tokens[i - 2].surface in ("の", "こと"):
            out.append(((tokens[i - 2].start, b.end), (t.start, t.end)))
    return out


def _let_us_all(tokens):
    """〜(よ)うではないか, on a volitional: a call to everyone; never あるじゃ
    ないか, which points a thing out."""
    out = []
    for i, t in enumerate(tokens):
        if t.pos not in ("verb", "auxiliary") or not t.cform.startswith("意志推量") or t.lemma in ("だ", "です", "ない", "無い", "ます") and (
                t.surface != "ましょう"):
            continue
        end = _not_it(tokens, i + 1)
        if end is not None and _is(tokens, end + 1, "か"):
            out.append((t.start, tokens[end + 1].end))
    return out


def _not_it(tokens, i) -> int | None:
    """The last token of ではない／じゃない／ではありません from tokens[i] on."""
    if _is(tokens, i, "で") and _is(tokens, i + 1, "は"):
        i += 2
    elif _is(tokens, i, "じゃ", "ぢゃ"):
        i += 1
    else:
        return None
    if i < len(tokens) and tokens[i].lemma in ("無い", "ない"):
        return i
    if _is(tokens, i, "あり", "ござい") and _is(tokens, i + 1, "ませ") and _is(tokens, i + 2, "ん"):
        return i + 2
    return None


def _it_is_not_done(tokens):
    """〜ものではない after a verb's dictionary form: the rule of manners;
    never というものではない ("it isn't enough that"), nor 食べられたものでは
    ない ("can't be eaten")."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface not in ("もの", "もん", "物") or not i:
            continue
        b = tokens[i - 1]
        if b.pos != "verb" or b.lemma in ("言う", "いう", "ある", "有る", "居る", "いる", "出来る", "できる") and not (
                b.lemma in ("言う", "いう", "居る", "いる") and i > 1 and tokens[i - 2].surface in ("を", "て", "で")) or _can(b) \
                or not b.surface.endswith(tuple("うくぐすつぬぶむる")):
            continue
        end = _not_it(tokens, i + 1)
        # (親が選ぶものではなく、子どもが見つけるもの: not this but that)
        if end is not None and tokens[end].surface not in ("なく", "なくて"):
            out.append((t.start, tokens[end].end))
    return out


def _so_one_says(tokens):
    """とはいうものの, とはいいながら: granted, and yet."""
    return _said_whole("とはいうものの", "とは言うものの", "とはいいながら", "とは言いながら")(tokens)


def _could_well(tokens):
    """〜てもおかしくない, 〜ても不思議ではない: it could be; never おかしくない
    by itself."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface not in ("て", "で") or t.pos != "particle" or not _is(tokens, i + 1, "も") or i + 3 >= len(tokens) or (
                i and tokens[i - 1].pos not in ("verb", "auxiliary", "adjective")):
            continue
        w = tokens[i + 2]
        if w.surface in ("おかしく", "可笑しく", "おかしゅう") and (tokens[i + 3].lemma in ("無い", "ない") or tokens[i + 3].surface in ("は", "あり")):
            k = i + 3 if tokens[i + 3].surface != "は" else i + 4
            if _is(tokens, k, "あり") and _is(tokens, k + 1, "ませ") and _is(tokens, k + 2, "ん"):
                k += 2
            if k < len(tokens):
                out.append((t.start, tokens[k].end))
        elif w.surface in ("不思議", "ふしぎ"):
            end = _not_it(tokens, i + 3)
            if end is None and _is(tokens, i + 3, "は", "で") and i + 4 < len(tokens) and tokens[i + 4].lemma in ("無い", "ない"):
                end = i + 4
            if end is not None:
                out.append((t.start, tokens[end].end))
    return out


def _who_could_blame(tokens):
    """〜のも無理はない, 無理もない: understood and forgiven; never 無理だ, "it
    can't be done", nor 無理ではない."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface not in ("無理", "むり") or not _is(tokens, i + 1, "は", "も") or i + 2 >= len(tokens):
            continue
        k = i + 2
        if _is(tokens, k, "あり") and _is(tokens, k + 1, "ませ") and _is(tokens, k + 2, "ん"):
            k += 2
        elif tokens[k].lemma not in ("無い", "ない"):
            continue
        if i > 1 and tokens[i - 1].surface in ("も", "は") and tokens[i - 2].surface in ("の", "こと"):
            out.append((tokens[i - 2].start, tokens[k].end))
        elif _is(tokens, i + 1, "も") or _opens(tokens, i):
            out.append((t.start, tokens[k].end))
    return out


def _from_that_line_on(tokens):
    """〜を境に(して): a line drawn in time or in space."""
    return [(t.start, tokens[i + 2].end) for i, t in enumerate(tokens[:-2])
            if t.surface == "を" and _is(tokens, i + 1, "境", "境目") and _is(tokens, i + 2, "に", "と")]


def _in_that_measure(tokens):
    """働いた分だけ, 遅れた分、: a share, measured by what it follows; never
    五分だけ, five minutes."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface != "分" or not i or tokens[i - 1].pos not in ("verb", "auxiliary", "adjective"):
            continue
        if _is(tokens, i + 1, "だけ"):
            out.append((t.start, tokens[i + 1].end))
        elif _is(tokens, i + 1, "、", "，"):
            out.append((t.start, t.end))
    return out


_ASKED = ("何", "なに", "なん", "誰", "だれ", "どこ", "どう", "どんなに", "どんな", "いくら", "いつ", "どれ", "どちら", "どの", "いかに", "いかなる",
          "たとえ", "例え", "幾ら", "どれほど", "どれだけ", "何処", "どなた", "何者", "なぜ")


def _whoever_it_is(tokens):
    """誰だろうと, たとえ冗談だろうが, 雨だろうと雪だろうと: the copula
    supposing after a noun. The noun asks (誰, どこ), or a word that supposes
    stands before it (いくら, たとえ, どんな), or a second one answers; and
    what follows holds, so 何だろうと首をかしげた and 誰だろうと、のぞいた,
    a thing wondered and then done, are quotes."""
    found = []
    for i, t in enumerate(tokens[:-1]):
        if t.surface == "だろう" and t.pos == "auxiliary":
            first = i
        elif t.surface == "あろう" and _is(tokens, i - 1, "で"):
            first = i - 1
        else:
            continue
        if first and _is(tokens, i + 1, "と", "が", "とも") and tokens[first - 1].pos in ("noun", "pronoun", "other", "suffix"):
            end = i + 2 if tokens[i + 1].surface == "と" and _is(tokens, i + 2, "も") else i + 1
            if end + 1 < len(tokens) and tokens[end + 1].surface not in ("。", "！", "？", "」"):
                found.append((first, end))
    out = []
    for n, (first, end) in enumerate(found):
        paired = any(tokens[e].surface == tokens[end].surface and 0 < abs(f - first) <= 9 for f, e in found if f != first)
        clause = first - 1
        while clause >= 0 and tokens[clause].surface not in ("。", "！", "？", "、", "，", "」"):
            clause -= 1
        supposed = tokens[first - 1].surface in _ASKED or any(
            t.surface in ("いくら", "たとえ", "例え", "どんな", "どんなに", "どの", "いかなる", "どれほど", "どれだけ")
            for t in tokens[clause + 1:first])
        if not (paired or supposed):
            continue
        if not paired and tokens[end].surface != "が" and not _holds(tokens, end + 1):
            continue
        out.append((tokens[first].start, tokens[end].end))
    return out


def _holds(tokens, k) -> bool:
    """Whether what follows a concession is a standing fact or a resolve
    (負けない, 関係ない, やる), not an act that was done (のぞいた) nor a
    verb that wonders."""
    said = tokens[k + 1:] if tokens[k].surface in ("、", "，") else tokens[k:]
    if not said or said[0].lemma in ("思う", "考える", "言う", "いう", "聞く", "予想", "想像", "推測", "疑う", "感じる", "踏む"):
        return False
    end = next((n for n, t in enumerate(said) if t.surface in ("。", "！", "？", "」")), len(said))
    last = [t for t in said[:end] if t.pos not in ("particle", "symbol")]
    return bool(last) and not any(t.lemma == "た" for t in last[-2:])


def _whatever(tokens):
    """何を言われようと, どうなろうが, いくら高かろうと(も): the volitional
    supposing, with the word that asks before it, or a pair (降ろうが吹こうが);
    never 〜ようとする, 〜ようと思う, nor 〜ようが〜まいが, a point of its own.
    誰だろうと, 雨だろうと雪だろうと are its form after a noun."""
    found = []
    for i, t in enumerate(tokens[:-1]):
        if not t.cform.startswith("意志推量") or t.surface in ("だろう", "でしょう", "ましょう", "まい") or not _is(tokens, i + 1, "と", "が", "とも"):
            continue
        end = i + 1
        if _is(tokens, i + 2, "も") and tokens[i + 1].surface == "と":
            end = i + 2
        after = tokens[end + 1] if end + 1 < len(tokens) else None
        if tokens[i + 1].surface == "と" and end == i + 1 and after is not None and (
                after.lemma in ("為る", "する", "思う", "考える", "決める", "決心", "言う", "誘う", "いう", "努力", "試みる", "企てる", "狙う", "頑張る", "必死", "努める")
                or after.surface in ("は", "も", "いう", "の", "必死")):
            continue
        found.append((i, end))
    out = []
    for i, end in found:
        k = i - 1
        while k >= 0 and tokens[k].surface not in ("。", "！", "？", "、", "，"):
            if tokens[k].surface in _ASKED or tokens[k].surface.startswith(("どんな", "どれ")):
                break
            k -= 1
        asked = k >= 0 and (tokens[k].surface in _ASKED or tokens[k].surface.startswith(("どんな", "どれ")))
        paired = sum(tokens[e].surface == tokens[end].surface for _, e in found) > 1
        if asked or paired:
            # (on the ending, so 言われようと keeps its passive: れ, then ようと)
            at = tokens[i].end - (2 if tokens[i].surface.endswith("よう") else 1)
            out.append((at, tokens[end].end))
    nouns = _whoever_it_is(tokens)
    return sorted([o for o in out if not any(a <= o[0] < b for a, b in nouns)] + nouns)


def _ends_up_having_to(tokens):
    """帰る羽目になった, 羽目に陥る; never 羽目を外す, "to let oneself go"."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface in ("羽目", "破目", "ハメ", "はめ") and i and _is(tokens, i + 1, "に") and i + 2 < len(tokens) \
                and tokens[i + 2].lemma in ("成る", "なる", "陥る", "おちいる", "遭う", "会う"):
            out.append((t.start, tokens[i + 2].end))
    return out


def _the_very_moment(tokens):
    """しようとした矢先に, 買った矢先(のこと): the plan, and what breaks in."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface in ("矢先", "やさき") and i and (tokens[i - 1].pos in ("verb", "auxiliary", "adjective") or tokens[i - 1].surface == "の"):
            out.append((t.start, tokens[i + 1].end if _is(tokens, i + 1, "に") else t.end))
    return out


def _wa_upon_wa(tokens):
    """泣くわ騒ぐわで, 出るわ出るわ: two わ on two predicates of one clause;
    never the one that closes a line."""
    marks = [i for i, t in enumerate(tokens) if t.surface == "わ" and i and t.start == tokens[i - 1].end
             and tokens[i - 1].pos in ("verb", "auxiliary", "adjective") and tokens[i - 1].cform.startswith(("終止形", "連体形"))]
    out = []
    for a, b in zip(marks, marks[1:]):
        if b - a > 14 or any(t.surface in ("。", "！", "？", "!", "?", "\n") for t in tokens[a:b]):
            continue
        # (the last one's で, "with all that", is the pair's own)
        last = b + 1 if _is(tokens, b + 1, "で") else b
        out.append((tokens[a].start, tokens[a].end))
        out.append((tokens[b].start, tokens[last].end))
    return [(s, e) for s, e in dict.fromkeys(out)]


def _goodness_knows(tokens):
    """どこへ行ったのやら, どうなることやら: a question asked of nobody; never
    本やら服やら."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface != "やら" or i < 2 or tokens[i - 1].surface not in ("の", "ん", "こと", "事"):
            continue
        if tokens[i - 2].pos in ("verb", "auxiliary", "adjective"):
            out.append((tokens[i - 1].start, t.end))
    return out


def _if_you_let_them_say(tokens):
    """私に言わせれば, 専門家に言わせると; never 言わせた, a real act."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface != "に" or not _is(tokens, i + 1, "言わ", "いわ", "云わ") or i + 3 >= len(tokens):
            continue
        if tokens[i + 2].surface in ("せれ", "せりゃ") and (tokens[i + 2].surface == "せりゃ" or _is(tokens, i + 3, "ば")):
            out.append((t.start, tokens[i + 2].end if tokens[i + 2].surface == "せりゃ" else tokens[i + 3].end))
        elif tokens[i + 2].surface in ("せる", "せ") and _is(tokens, i + 3, "と", "たら", "りゃ"):
            out.append((t.start, tokens[i + 3].end))
        elif tokens[i + 2].surface == "し" and _is(tokens, i + 3, "たら"):
            out.append((t.start, tokens[i + 3].end))
    return out


def _puts_on_airs(tokens):
    """偉ぶる, 専門家ぶって: the pose; never 高ぶる nor 身ぶり, words of their
    own, nor 久しぶり."""
    out = []
    for i, t in enumerate(tokens):
        if t.lemma in ("振る", "ぶる") and t.surface.startswith(("ぶっ", "ぶる", "ぶら", "ぶれ", "ぶろ")) and i and t.start == tokens[i - 1].end \
                and tokens[i - 1].pos in ("noun", "adjective", "other", "suffix", "pronoun"):
            out.append((t.start, t.end))
        elif t.surface.endswith(("ぶっ", "ぶる", "ぶら")) and t.pos == "verb" and t.lemma in (
                "偉ぶる", "上品ぶる", "悪ぶる", "学者ぶる", "勿体ぶる", "もったいぶる", "大人ぶる", "気取りぶる", "利口ぶる", "良い子ぶる", "いい子ぶる"):
            at = t.surface.rfind("ぶ")
            out.append((t.start + at, t.end))
    return out


def _at_such_a_moment(tokens):
    """お忙しいところを, お休みのところ(、), 逃げるところを捕まった; never
    静かなところを探す, a place."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface not in ("ところ", "所", "とこ") or not i:
            continue
        head = i - 1
        while head > 0 and tokens[head].surface not in ("、", "，", "。") and tokens[head - 1].surface not in ("、", "，", "。"):
            head -= 1
        phrase = "".join(x.surface for x in tokens[head:i])
        courteous = any(phrase.startswith(w) or ("お" in phrase and w in phrase) for w in (
            "お忙しい", "ご多忙", "お疲れ", "お休み", "お取り込み", "お急ぎ", "お楽しみ", "お食事", "お話し中", "お仕事中", "ご多用", "お寒い", "お暑い", "遠い", "夜分",
            "お騒がせ", "お寛ぎ", "おくつろぎ", "お邪魔"))
        if courteous and (_is(tokens, i + 1, "を", "、", "，") or i + 1 < len(tokens) and tokens[i + 1].surface in ("すみません", "申し訳", "失礼", "恐れ入り", "ありがとう")):
            out.append((t.start, tokens[i + 1].end if tokens[i + 1].surface == "を" else t.end))
            continue
        if not _is(tokens, i + 1, "を"):
            continue
        before = tokens[i - 1]
        if before.pos not in ("verb", "auxiliary", "adjective") and not (before.surface == "の" and i > 1 and tokens[i - 2].surface == "中"):
            continue
        # What happens to the one in that moment: a passive, a rescue.
        k = i + 2
        while k < len(tokens) and tokens[k].surface not in ("。", "！", "？"):
            if tokens[k].lemma in _CATCHES or (tokens[k].lemma in ("れる", "られる") and k > i + 2):
                out.append((t.start, tokens[i + 1].end))
                break
            k += 1
    return out


_CATCHES = ("捕まる", "つかまる", "助かる", "助ける", "見付かる", "見つかる", "引き戻す", "呼び止める", "起こす", "捕まえる", "目撃", "逮捕", "襲う", "救う")


def _nothing_to_name(tokens):
    """これといって … ない, これといった … ない; これという仕事を見つけた has no
    negative and is another matter."""
    out = []
    for m in ("これといって", "これと言って", "これといった", "これと言った"):
        for s, e in _said_whole(m)(tokens):
            k = next((n for n, t in enumerate(tokens) if t.start >= e), len(tokens))
            while k < len(tokens) and tokens[k].surface not in ("。", "！", "？"):
                if tokens[k].lemma in ("無い", "ない", "ず", "ぬ", "無し", "なし") or tokens[k].surface in ("ん", "なく", "なし", "ず"):
                    out.append((s, e))
                    out.append((tokens[k].start, tokens[k].end))
                    break
                k += 1
    return out


def _ever_since_then(tokens):
    """生まれてこのかた, 十年このかた; never この方は, "this person"."""
    out = []
    for s, e in _said_whole("このかた", "この方")(tokens):
        i = next(n for n, t in enumerate(tokens) if t.start == s)
        if not i or tokens[i - 1].end != s:
            continue
        b = tokens[i - 1]
        if b.surface in ("て", "で") and i > 1 and tokens[i - 2].pos in ("verb", "auxiliary"):
            out.append((b.start, e))
        elif b.surface.endswith(("年", "来", "以来", "月")) and "".join(t.surface for t in tokens if t.start == s or t.end == e).endswith("かた"):
            out.append((s, e))
    return out


def _with_that_very_jolt(tokens):
    """転んだ拍子に, 何かの拍子に; never 拍子を取る, the beat."""
    return [(t.start, tokens[i + 1].end) for i, t in enumerate(tokens[:-1])
            if t.surface in ("拍子", "ひょうし") and i and _is(tokens, i + 1, "に")
            and (tokens[i - 1].surface in ("た", "だ") or tokens[i - 1].surface == "の" and i > 1 and tokens[i - 2].surface not in ("三", "四", "二"))]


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
    "〜べし": _it_behoves,
    "〜もなにも": _no_question_of,
    "〜かぎりだ": _the_height_of,
    "〜ともあろう": _of_all_people,
    "〜たらしめる": _makes_it_what_it_is,
    "〜を機に": _on_the_occasion,
    "〜てたまるか": _no_way_i_will,
    "〜に至るまで／〜に至っては": _down_to,
    "〜べくして": _bound_to,
    "〜ものとする": _it_is_laid_down,
    "〜ためしがない": _none_of(("ためし", "例し", "試し"), lambda p: p.surface in ("た", "だ")),
    "〜覚えはない": _none_of(("覚え", "おぼえ"), lambda p: p.pos in ("verb", "auxiliary") and p.surface not in ("て", "で")),
    "〜筋合いはない": _none_of(("筋合い", "すじ合い", "すじあい"), lambda p: p.pos in ("verb", "auxiliary")),
    "〜に忍びない": _cannot_bear_to,
    "〜をもってすれば": _with_such_a,
    "〜こそすれ": _if_anything,
    "〜ば〜で": _once_it_is,
    "〜にもほどがある": _beyond_a_joke,
    "〜だの〜だの": _this_and_that,
    "〜なりとも": _if_only,
    "〜ようによっては": _depending_how,
    "〜としたことが": _me_of_all_people,
    "〜とみえる": _it_seems,
    "〜つもりで": _in_that_spirit,
    "〜だけのことはある": _worth_it,
    "けっして〜ない": _with_a_negative("けっして", "決して"),
    "むしろ": _the_adverb("むしろ", "寧ろ"),
    "せめて": _the_adverb("せめて"),
    "どうせ": _the_adverb("どうせ"),
    "さすが／さすがに": _as_expected,
    "なお（接続）": _heads_with("なお", "尚"),
    "もっとも（接続）": _heads_with("もっとも", "尤も"),
    "〜ても仕方がない／〜てもしょうがない": _no_use_doing,
    "めったに〜ない": _with_a_negative("めったに", "滅多に"),
    "ほとんど〜ない": _with_a_negative("ほとんど", "殆ど", near=True),
    "一度も〜ない": _with_a_negative("一度も", "いちども"),
    "〜てやる": _done_for_one_below,
    "やっぱり／やはり": _the_adverb("やっぱり", "やはり", "やっぱ", "矢張り"),
    "それなら": _opening("それなら", "そんなら", "それならば"),
    "たとえば": _the_adverb("たとえば", "例えば"),
    "もしかしたら〜かもしれない": _it_may_be,
    "できるだけ／なるべく": _as_far_as_one_can,
    "それとも": _opening("それとも", after=("か", "の", "かな", "かしら"),
                      not_before=("違う", "違い", "違っ", "違わ", "ちがう", "似", "同じ", "別", "関係")),
    "そこで": _and_so_one_did,
    "しかも": _opening("しかも", after=("て", "で", "く", "が")),
    "それなのに": _opening("それなのに", "なのに"),
    "そのため": _opening("そのため", not_before=("に", "の", "だ", "です", "だけ", "に")),
    "なぜなら": _opening("なぜなら", "なぜならば", not_before=("ない", "なかっ", "なく", "ぬ", "ず")),
    "とにかく": _the_adverb("とにかく", "兎に角"),
    "さて": _opening("さて", not_before=("は", "おき", "置き", "おい", "置い")),
    "まさか": _said_whole("まさか", not_before=("の",)),
    "いったい": _what_on_earth,
    "いわゆる": _so_to_call_it,
    "〜まで（強調）": _going_as_far_as,
    "なんて〜んだろう": _how_wonderful,
    "連用形 〜、〜": _written_and,
    "つい〜てしまう": _before_one_knows_it,
    "〜とも（もちろん）": _of_course_it_is,
    "ちなみに": _opening("ちなみに", "因みに"),
    "だからといって": _opening("だからといって", "だからと言って", "だからって", not_before=("も",)),
    "かといって": _opening("かといって", "かと言って", not_before=("も",)),
    "そもそも": _said_whole("そもそも"),
    "どうやら": _said_whole("どうやら", not_before=("せる", "せ", "れ", "れる", "ない", "なかっ")),
    "〜に照らして": _held_up_to,
    "まして": _much_less,
    "もはや": _the_adverb("もはや", "最早"),
    "あえて": _the_adverb("あえて", "敢えて", "敢て"),
    "いざ〜となると": _when_it_comes_to_it,
    "いかに〜か": _to_what_extent,
    "到底〜ない": _by_no_means,
    "一概に〜ない": _with_a_negative("一概に", "いちがいに"),
    "ろくに〜ない": _not_properly,
    "いっそ": _all_the_way,
    "なおさら": _the_adverb("なおさら", "尚更", "猶更"),
    "きっと": _the_adverb("きっと"),
    "そうしたら／そうすれば": _and_then,
    "まず／つぎに／さいごに": _in_order,
    "〜てすみません／〜てごめん": _sorry_for,
    "その上／さらに": _on_top_of_that,
    "だって（接続）": _but_you_see,
    "一方（接続）": _the_other_side,
    "とても〜ない": _out_of_reach,
    "どうしても": _whatever_one_does,
    "二度と〜ない": _with_a_negative("二度と", "2度と", "２度と"),
    "まったく〜ない／少しも〜ない": _not_in_the_least,
    "それにしても": _opening("それにしても", "それにしたって"),
    "〜て当然だ／〜て当たり前だ": _no_wonder,
    "〜ようではないか／〜ようじゃないか": _let_us_all,
    "〜ものではない／〜もんじゃない": _it_is_not_done,
    "〜とはいうものの": _so_one_says,
    "要するに": _said_whole("要するに", "ようするに"),
    "〜てもおかしくない／〜ても不思議ではない": _could_well,
    "〜のも無理はない": _who_could_blame,
    "〜を境に": _from_that_line_on,
    "〜分だけ": _in_that_measure,
    "〜拍子に": _with_that_very_jolt,
    "〜ようと／〜ようが": _whatever,
    "〜羽目になる": _ends_up_having_to,
    "〜矢先に": _the_very_moment,
    "〜わ〜わで": _wa_upon_wa,
    "〜のやら／〜ことやら": _goodness_knows,
    "〜に言わせれば": _if_you_let_them_say,
    "〜ぶる／〜ぶって": _puts_on_airs,
    "〜ところを": _at_such_a_moment,
    "これといって〜ない／これといった〜ない": _nothing_to_name,
    "〜てこのかた": _ever_since_then,
}

RULE_ONLY = frozenset({
    "あげる／もらう／くれる", "でも／だけど", "〜かい／〜だい", "もし〜たら", "すると",
    "それでも", "〜には（目的）", "〜たて", "けっして〜ない", "めったに〜ない",
    "まるで〜よう", "〜とすると／〜となると", "必ずしも〜ない", "〜向き",
    "〜とみえる", "〜つもりで", "〜を除いて／〜を除けば",
    "〜といった", "〜てみせる", "したがって", "かえって", "〜ては〜ては",
    "さぞ〜だろう／さぞ〜でしょう", "〜べし", "〜もなにも",
    "〜かぎりだ", "〜ともあろう", "〜たらしめる", "〜を機に", "〜てたまるか", "〜に至るまで／〜に至っては",
    "〜べくして", "〜ものとする", "〜ためしがない", "〜覚えはない", "〜筋合いはない", "〜に忍びない",
    "〜をもってすれば", "〜こそすれ", "〜ば〜で",
    "〜にもほどがある", "〜だの〜だの", "〜なりとも", "〜ようによっては", "〜としたことが",
    "むしろ", "せめて", "どうせ", "さすが／さすがに", "なお（接続）", "もっとも（接続）", "〜ても仕方がない／〜てもしょうがない",
    "ほとんど〜ない", "一度も〜ない", "〜てやる", "やっぱり／やはり", "それなら", "たとえば",
    "もしかしたら〜かもしれない", "できるだけ／なるべく", "それとも", "そこで", "しかも", "それなのに", "そのため",
    "なぜなら", "とにかく", "さて", "まさか", "いったい", "いわゆる", "〜まで（強調）", "なんて〜んだろう", "連用形 〜、〜",
    "つい〜てしまう", "〜とも（もちろん）", "ちなみに", "だからといって", "かといって", "そもそも", "どうやら", "〜に照らして",
    "まして", "もはや", "あえて", "いざ〜となると", "いかに〜か", "到底〜ない", "一概に〜ない", "ろくに〜ない", "いっそ", "なおさら",
    "きっと", "そうしたら／そうすれば", "まず／つぎに／さいごに", "〜てすみません／〜てごめん", "その上／さらに", "だって（接続）",
    "一方（接続）", "とても〜ない", "どうしても", "二度と〜ない", "まったく〜ない／少しも〜ない", "それにしても",
    "〜て当然だ／〜て当たり前だ",
    "〜ようではないか／〜ようじゃないか", "〜ものではない／〜もんじゃない", "〜とはいうものの", "要するに", "〜てもおかしくない／〜ても不思議ではない", "〜のも無理はない",
    "〜を境に", "〜分だけ", "〜拍子に", "〜ようと／〜ようが", "〜羽目になる", "〜矢先に", "〜わ〜わで", "〜のやら／〜ことやら", "〜に言わせれば",
    "〜ぶる／〜ぶって", "〜ところを", "これといって〜ない／これといった〜ない", "〜てこのかた",
})
