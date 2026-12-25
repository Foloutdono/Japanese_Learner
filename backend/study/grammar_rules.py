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
})
