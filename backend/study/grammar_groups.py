"""
The points that group others, and where a sentence uses one (plan 364).

A line of speech runs its points together: 行ったんだけど is a past, an
explanation, a copula and a "but", four lessons on four letters, and none
of them says what the four say as one -- "I went, you see, and...", with
no "but" in it. A grouping point is the lesson of the whole: its entry in
the catalogue is a point like any other, with `parts`, the patterns of
the singles it is made of, which keep their own lessons.

It is read here and nowhere else: never by its letters (んじゃない is in
行くんじゃないか, a guess, and in 泣くんじゃない, an order), and never in
place of its parts. grammar_detect adds these hits to its own once its
rules have settled which singles stand, so a group hides no point and
moves no level: the gates read the parts (GROUPS is left out of
study/exam_levels, and of difficulty's substrings). A screen draws the
whole, with its parts inside it (frontend grammarSpans.nestPoints).

A rule takes the tokens and gives the pieces of each place the group is
written, as grammar_detect's own do; a piece is then widened to hold the
part it shares letters with, so the two are never drawn across each
other (`hits`).
"""
from functools import lru_cache

from content.grammar_points_data import find

_BUT = frozenset({"が", "けど", "けれど", "けれども", "けども"})
_KNOWS = frozenset({"知る", "分かる", "教える", "忘れる", "覚える", "思い出す", "考える", "決める"})
_NE = frozenset({"ね", "ねえ", "ねぇ", "ねー", "な", "なあ", "なぁ"})


def _is(tokens, i, *surfaces, lemma=None, pos=None, joined=True) -> bool:
    """Whether tokens[i] is there, written right after the one before it,
    as one of `surfaces` (any where none is given), of that lemma and that
    part of speech."""
    if not 0 <= i < len(tokens):
        return False
    t = tokens[i]
    if joined and i > 0 and tokens[i - 1].end != t.start:
        return False
    return ((not surfaces or t.surface in surfaces)
            and (lemma is None or t.lemma in (lemma if isinstance(lemma, tuple) else (lemma,)))
            and (pos is None or t.pos == pos))


def _copula(tokens, i, *surfaces) -> bool:
    return _is(tokens, i, *(surfaces or ("だ", "です")), pos="auxiliary")


def _explains(tokens, i) -> int | None:
    """Where the explaining の / ん stands from `i` on, its な before it
    counted in (休みなんだ), or None."""
    k = i + 1 if _is(tokens, i, "な", pos="auxiliary") and _is(tokens, i + 1, "の", "ん") else i
    if not _is(tokens, k, "の", "ん") or k == 0 or tokens[k].pos not in ("particle", "auxiliary"):
        return None
    before = tokens[k - 1]
    if before.pos not in ("verb", "adjective", "auxiliary", "suffix") or before.end != tokens[k].start:
        return None
    return k


def _explanations(tokens):
    """(first token, the の / ん) of each explaining の in the line."""
    for i in range(1, len(tokens)):
        k = _explains(tokens, i)
        if k is not None and not (k == i and _is(tokens, i - 1, "な", pos="auxiliary")):
            yield i, k


def _asks(tokens, i) -> bool:
    """Whether a question closes at `i`: ？, or か."""
    return i < len(tokens) and (tokens[i].surface in ("？", "?") or _is(tokens, i, "か"))


def _question_end(tokens, i) -> int:
    """The end of what stands before `i`, its か taken in."""
    return tokens[i].end if _is(tokens, i, "か") else tokens[i - 1].end


def _ends(tokens, i) -> bool:
    """Whether a phrase ends before tokens[i]: the end, a mark, a breath,
    or only a closing particle left."""
    return (i >= len(tokens) or tokens[i].pos == "symbol" or tokens[i - 1].end != tokens[i].start
            or (tokens[i].pos == "particle" and tokens[i].surface in ("よ", "ね", "な", "ぞ", "わ", "さ", "って")
                and _ends(tokens, i + 1)))


def _teiru(tokens, i) -> int | None:
    """The いる of ている from its て at `i` (てる in one or two pieces),
    as the index after its last token, or None."""
    if not _is(tokens, i, lemma=("て", "てる", "でる")):
        return None
    if tokens[i].lemma in ("てる", "でる"):
        return i + 1
    if _is(tokens, i + 1, lemma=("居る", "いる", "おる", "居らっしゃる")):
        return i + 2
    return None


def _negative(tokens, i) -> int | None:
    """The index after a negative that opens at `i`: ない, ありません."""
    if _is(tokens, i, lemma=("無い", "ない")) and tokens[i].surface != "なし":
        return i + 1
    if _is(tokens, i, "あり") and _is(tokens, i + 1, "ませ") and _is(tokens, i + 2, "ん"):
        return i + 3
    return None


# ── one rule a group ───────────────────────────────────────────────

def _in_a_place_wa(tokens):
    """〜には／〜では: 駅には, 日本では. Never the copula's では (学生では
    ない), nor 〜のでは."""
    out = []
    for i in range(1, len(tokens) - 1):
        if not (_is(tokens, i, "に", "で", pos="particle") and _is(tokens, i + 1, "は", pos="particle")):
            continue
        before = tokens[i - 1]
        # (after a verb には is "in order to", 行くには, and わけには is
        # わけにはいかない's)
        if before.pos in ("noun", "pronoun", "suffix", "other") and before.lemma != "訳":
            out.append((tokens[i].start, tokens[i + 1].end))
    return out


def _but_softly(tokens):
    """〜んですが／〜んだけど: the explanation left open for the listener."""
    return [(tokens[i].start, tokens[k + 2].end) for i, k in _explanations(tokens)
            if _copula(tokens, k + 1) and _is(tokens, k + 2, *_BUT, pos="particle")]


def _you_know(tokens):
    """〜よね."""
    out = []
    for i in range(1, len(tokens)):
        if _is(tokens, i, "よね", "よねえ", "よねぇ", "よな", pos="particle"):
            out.append((tokens[i].start, tokens[i].end))
        elif _is(tokens, i, "よ", pos="particle") and _is(tokens, i + 1, *_NE, pos="particle"):
            out.append((tokens[i].start, tokens[i + 1].end))
    return out


def _was_doing(tokens):
    """〜ていた, 〜てた, 〜ていました, 〜ていなかった."""
    out = []
    for i in range(1, len(tokens)):
        k = _teiru(tokens, i)
        if k is None:
            continue
        if _is(tokens, k, "まし"):
            k += 1
        elif _is(tokens, k, "なかっ"):
            k += 1
        elif _is(tokens, k, "ませ") and _is(tokens, k + 1, "ん") and _is(tokens, k + 2, "でし"):
            k += 3
        if _is(tokens, k, "た", pos="auxiliary"):
            out.append((tokens[i].start, tokens[k].end))
    return out


def _would_you(tokens):
    """〜てくれない／〜てもらえない（依頼）: a favour asked. Only where it asks:
    手伝ってくれない is a complaint. (〜てもらえませんか has its lesson.)"""
    out = []
    for i in range(1, len(tokens) - 1):
        if not (_is(tokens, i, "て", "で", pos="particle") and _is(tokens, i + 1, lemma=("呉れる", "貰える", "貰う"))):
            continue
        verb = tokens[i + 1]
        k = i + 2
        if _is(tokens, k, "ない", pos="auxiliary"):
            k += 1
        elif _is(tokens, k, "ます"):
            k += 1
        elif _is(tokens, k, "ませ") and _is(tokens, k + 1, "ん"):
            if verb.surface.startswith("もら"):
                continue
            k += 2
        elif verb.surface not in ("くれる", "もらえる"):
            continue
        if verb.surface in ("くれる", "くれ", "もらえる", "もらえ", "くれん") and _asks(tokens, k):
            out.append((tokens[i].start, _question_end(tokens, k)))
    return out


def _want_someone_to(tokens):
    """〜てもらいたい／〜ていただきたい."""
    return [(tokens[i].start, tokens[i + 2].end) for i in range(1, len(tokens) - 2)
            if _is(tokens, i, "て", "で", pos="particle") and _is(tokens, i + 1, "もらい", "いただき", "頂き", "貰い")
            and _is(tokens, i + 2, lemma="たい", pos="auxiliary")]


def _thanks_for(tokens):
    """〜てくれてありがとう, 〜てくださってありがとう."""
    out = []
    for i in range(1, len(tokens) - 3):
        if (_is(tokens, i, "て", "で", pos="particle") and _is(tokens, i + 1, "くれ", "くださっ", "下さっ", "いただい")
                and _is(tokens, i + 2, "て")):
            k = i + 3
            while k < len(tokens) and tokens[k].surface in ("、", "どうも", "本当に", "ほんとに", "ほんとうに"):
                k += 1
            if k < len(tokens) and tokens[k].surface in ("ありがとう", "ありがと", "有難う", "サンキュー"):
                out.append((tokens[i].start, tokens[k].end) if k == i + 3 else
                           ((tokens[i].start, tokens[i + 2].end), (tokens[k].start, tokens[k].end)))
    return out


def _so_that_is_it(tokens):
    """〜のか: 来なかったのか, どうしたらいいのか. Never 〜のかな, 〜のかも
    nor 〜のかしら, which are other words."""
    out = []
    for i, k in _explanations(tokens):
        if tokens[k].surface == "の" and _is(tokens, k + 1, "か", pos="particle") \
                and not _is(tokens, k + 2, "な", "なあ", "なぁ", "も", "しら", "どう"):
            out.append((tokens[i].start, tokens[k + 1].end))
    return out


def _let(tokens):
    """〜させてくれる／〜させてもらう: 遊ばせてくれた, 休ませてもらう."""
    out = []
    for i in range(1, len(tokens) - 2):
        if _is(tokens, i, lemma=("せる", "させる"), pos="auxiliary") and _is(tokens, i + 1, "て") \
                and _is(tokens, i + 2, lemma=("呉れる", "貰う", "貰える", "下さる")) \
                and tokens[i + 2].surface not in ("ください", "下さい"):
            out.append((tokens[i].start, tokens[i + 2].end))
    return out


def _said_of_it(tokens, k: int) -> bool:
    """Whether what follows 〜のは is said of the thing itself, so that a
    からだ further on explains something else: 大きな声で話すのはふつう
    だったからだ, 母がいないのはさびしかったし -- a thing that goes on,
    judged in the past, with no comma between."""
    j = k + 2
    if j + 1 >= len(tokens) or tokens[k - 1].surface in ("た", "だ") or tokens[j].pos not in ("adjective", "other", "noun"):
        return False
    return tokens[j + 1].surface in ("た", "だっ") or tokens[j].surface.endswith("かっ")


def _it_is_because(tokens):
    """〜のは〜からだ, in its two pieces."""
    out = []
    for i, k in _explanations(tokens):
        if tokens[k].surface != "の" or not _is(tokens, k + 1, "は", pos="particle") or _said_of_it(tokens, k):
            continue
        for j in range(k + 2, len(tokens) - 1):
            if tokens[j].surface in ("。", "！", "？"):
                break
            # (denied too: 高いからじゃない, 高いからではない)
            if _is(tokens, j, "から", pos="particle") and tokens[j - 1].pos in ("verb", "adjective", "auxiliary") \
                    and (_copula(tokens, j + 1, "だ", "です", "だろう", "でしょう", "だっ", "でし")
                         or (_is(tokens, j + 1, "で", "じゃ") and _negative(tokens, j + 2 + _is(tokens, j + 2, "は")))):
                out.append(((tokens[i].start, tokens[k + 1].end), (tokens[j].start, tokens[j + 1].end)))
                break
    return out


def _isnt_it(tokens):
    """〜んじゃない／〜のではないか: its か taken in. (Its past is a group
    of its own.)"""
    out = []
    for i, k in _explanations(tokens):
        m = k + 2 if _is(tokens, k + 1, "じゃ") else (
            k + 3 if _is(tokens, k + 1, "で") and _is(tokens, k + 2, "は") else (
                k + 2 if _is(tokens, k + 1, "では") else None))
        if m is None:
            continue
        end = _negative(tokens, m)
        if end is None or tokens[m].surface in ("なかっ", "なけれ", "なく", "なかろう"):
            continue
        out.append((tokens[i].start, _question_end(tokens, end)))
    return out


def _since_you_know(tokens):
    """〜んだから: もう子どもじゃないんだから."""
    return [(tokens[i].start, tokens[k + 2].end) for i, k in _explanations(tokens)
            if _copula(tokens, k + 1) and _is(tokens, k + 2, "から", pos="particle")]


def _i_hear(tokens):
    """〜んだって, 〜んですって."""
    out = []
    for i, k in _explanations(tokens):
        if _copula(tokens, k + 1) and _is(tokens, k + 2, "って"):
            out.append((tokens[i].start, tokens[k + 2].end))
        elif _is(tokens, k + 1, "だって"):
            out.append((tokens[i].start, tokens[k + 1].end))
    return out


def _if_that_is_so(tokens):
    """〜んだったら／〜のなら."""
    out = []
    for i, k in _explanations(tokens):
        if _is(tokens, k + 1, "なら"):
            out.append((tokens[i].start, tokens[k + 1].end))
        elif _is(tokens, k + 1, "だっ", "でし") and _is(tokens, k + 2, "たら"):
            out.append((tokens[i].start, tokens[k + 2].end))
    return out


def _if_only(tokens):
    """〜ばいいのに／〜たらいいのに, and 〜ばよかったのに, a reproach."""
    out = []
    for i in range(1, len(tokens) - 2):
        if not (_is(tokens, i, "ば", "たら", "だら", "と") and _is(tokens, i + 1, lemma=("良い", "いい", "よい"))):
            continue
        k = i + 2
        if _is(tokens, k, "た"):
            k += 1
        if _is(tokens, k, "のに"):
            out.append((tokens[i].start, tokens[k].end))
        elif _is(tokens, k, "の") and _is(tokens, k + 1, "に"):
            out.append((tokens[i].start, tokens[k + 1].end))
    return out


def _was(tokens, lemma, *surfaces):
    """A noun of intention or expectation, said in the past: つもりだった,
    はずだった, はずでした."""
    return [(tokens[i].start, tokens[i + 2].end) for i in range(1, len(tokens) - 2)
            if (tokens[i].lemma == lemma or tokens[i].surface in surfaces)
            and _is(tokens, i + 1, "だっ", "でし") and _is(tokens, i + 2, "た", pos="auxiliary")]


def _was_not(tokens, lemma, *surfaces):
    """The same noun denied in the past: つもりはなかった, はずじゃなかった."""
    out = []
    for i in range(1, len(tokens) - 3):
        if tokens[i].lemma != lemma and tokens[i].surface not in surfaces:
            continue
        k = i + 2 if _is(tokens, i + 1, "は", "も", "じゃ") else i + 3 if _is(tokens, i + 1, "で") and _is(tokens, i + 2, "は") else None
        end = _negative(tokens, k) if k is not None else None
        if end is None:
            continue
        k = end + 1 if _is(tokens, end, "でし") else end
        if _is(tokens, k, "た", pos="auxiliary"):
            out.append((tokens[i].start, tokens[k].end))
    return out


def _meant_to(tokens):
    """〜つもりだった／〜つもりはなかった: an intention told in the past,
    denied too (泣かせるつもりじゃなかった)."""
    names = ("積り", "つもり", "積もり")
    return _was(tokens, *names) + _was_not(tokens, *names)


def _was_supposed_to(tokens):
    """〜はずだった, こんなはずじゃなかった."""
    names = ("筈", "はず", "ハズ")
    return _was(tokens, *names) + _was_not(tokens, *names)


def _refuses_to(tokens):
    """〜ようとしない: 聞こうとしない, 食べようともしません."""
    out = []
    for i in range(len(tokens) - 3):
        if not (tokens[i].cform.startswith("意志推量") and _is(tokens, i + 1, "と")):
            continue
        k = i + 2 + (1 if _is(tokens, i + 2, "は", "も") else 0)
        if not _is(tokens, k, "し", lemma="為る"):
            continue
        k += 1
        if _is(tokens, k, "ませ") and _is(tokens, k + 1, "ん"):
            end = k + 1
        elif _is(tokens, k, lemma=("ない", "無い")):
            end = k + 1 if tokens[k].surface == "なかっ" and _is(tokens, k + 1, "た") else k
        else:
            continue
        # From the う the ending is written with: the verb is the sentence's.
        cut = 2 if tokens[i].surface.endswith("よう") and len(tokens[i].surface) > 2 or tokens[i].surface == "よう" else 1
        out.append((tokens[i].end - cut, tokens[end].end))
    return out


def _or_rather(tokens):
    """〜というか, ていうか, っていうか. Never a question set inside a
    sentence: 何というか知っていますか."""
    out = []
    for i in range(len(tokens) - 2):
        if not (_is(tokens, i, "と", "って", "て", joined=False) and _is(tokens, i + 1, "いう", "ゆう", "言う")
                and _is(tokens, i + 2, "か", pos="particle")):
            continue
        if any(t.lemma in _KNOWS for t in tokens[i + 3:i + 5]) or _is(tokens, i + 3, "どう", "な", "も"):
            continue
        if i + 3 < len(tokens) and tokens[i + 3].surface in ("？", "?"):
            continue
        out.append((tokens[i].start, tokens[i + 2].end))
    return out


def _that_means(tokens):
    """〜ということは, and a line that opens on it; ってことは in speech."""
    out = []
    for i in range(len(tokens) - 2):
        k = i + 1
        if _is(tokens, i, "と", joined=False) and _is(tokens, k, "いう", "ゆう", "言う"):
            k += 1
        elif not _is(tokens, i, "って", "つう", joined=False):
            continue
        if _is(tokens, k, "こと", "事") and _is(tokens, k + 1, "は", pos="particle"):
            # (〜ということはない is 〜ことはない's)
            if _negative(tokens, k + 2) is None:
                out.append((tokens[i].start, tokens[k + 1].end))
    return out


def _it_is_said(tokens):
    """〜と言われている／〜とされている, 〜と考えられている."""
    out = []
    for i in range(1, len(tokens) - 3):
        if _is(tokens, i, "と", "って", pos="particle") and _is(tokens, i + 1, "言わ", "いわ", "さ", "考え", "見", "信じ") \
                and _is(tokens, i + 2, "れ", "られ", pos="auxiliary"):
            end = _teiru(tokens, i + 3)
            if end is not None:
                out.append((tokens[i].start, tokens[end - 1].end))
    return out


def _has_been_done(tokens):
    """〜られている, the state a passive leaves: 書かれている."""
    out = []
    for i in range(1, len(tokens) - 1):
        if _is(tokens, i, "れ", "られ", pos="auxiliary", lemma=("れる", "られる")):
            end = _teiru(tokens, i + 1)
            if end is not None:
                out.append((tokens[i].start, tokens[end - 1].end))
    return out


def _is_made_so(tokens):
    """〜ようになっている: 自動で閉まるようになっている. After a noun's の it
    is a likeness (湖のようになっている)."""
    out = []
    for i in range(1, len(tokens) - 3):
        if tokens[i - 1].pos in ("verb", "auxiliary") and _is(tokens, i, "よう", "様") and _is(tokens, i + 1, "に") and _is(tokens, i + 2, "なっ"):
            end = _teiru(tokens, i + 3)
            if end is not None:
                out.append((tokens[i].start, tokens[end - 1].end))
    return out


def _before_it_does(tokens):
    """〜ないうちに: 暗くならないうちに."""
    return [(tokens[i].start, tokens[i + 2].end) for i in range(1, len(tokens) - 2)
            if _is(tokens, i, "ない") and _is(tokens, i + 1, "うち", "内") and _is(tokens, i + 2, "に")]


def _no_longer(tokens):
    """〜なくなる: 会えなくなる. (お金がなくなる is the verb 無くなる.)"""
    return [(tokens[i].start, tokens[i + 1].end) for i in range(1, len(tokens) - 1)
            if _is(tokens, i, "なく", pos="auxiliary") and _is(tokens, i + 1, lemma=("成る", "なる"))]


def _on_trying(tokens):
    """〜てみると／〜てみたら: 食べてみると, 聞いてみたら, 考えてみれば."""
    out = []
    for i in range(1, len(tokens) - 2):
        if not (_is(tokens, i, "て", "で", pos="particle") and _is(tokens, i + 1, "みる", "み", "みれ")):
            continue
        form = tokens[i + 1].surface
        if (form == "みる" and _is(tokens, i + 2, "と", pos="particle")) or (form == "み" and _is(tokens, i + 2, "たら")) \
                or (form == "みれ" and _is(tokens, i + 2, "ば")):
            # (見てみるといい, 聞いてみたらどう advise; やってみると言った quotes)
            if form == "みる" and _is(tokens, i + 3, lemma=("言う", "思う", "答える", "決める", "伝える", "約束")):
                continue
            if not _is(tokens, i + 3, lemma=("良い", "いい", "よい")) and not _is(tokens, i + 3, "どう", "いかが"):
                out.append((tokens[i].start, tokens[i + 2].end))
    return out


def _believes(tokens):
    """〜と思っている／〜と思っていた, a plan's 行こうと思っている with it."""
    out = []
    for i in range(1, len(tokens) - 2):
        if _is(tokens, i, "と", "って", pos="particle") and _is(tokens, i + 1, "思っ", "おもっ"):
            end = _teiru(tokens, i + 2)
            if end is None:
                continue
            k = end + 1 if _is(tokens, end, "まし") else end
            out.append((tokens[i].start, tokens[k].end if _is(tokens, k, "た", pos="auxiliary") else tokens[end - 1].end))
    return out


def _wonder_if(tokens):
    """〜かなと思う／〜かと思う: an opinion said softly. (A second clause
    after it, 〜かと思うと, 〜かと思ったら, is another point.)"""
    out = []
    for i in range(1, len(tokens) - 2):
        if not _is(tokens, i, "か", "かな", pos="particle"):
            continue
        k = i + 2 if _is(tokens, i + 1, "な", "なあ", "なぁ") else i + 1
        if _is(tokens, k, "と", "って", pos="particle") and _is(tokens, k + 1, lemma="思う") \
                and tokens[k + 1].surface not in ("思え", "思わ") \
                and not _is(tokens, k + 2, "と", "たら", "ば", "きや"):
            out.append((tokens[i].start, tokens[k + 1].end))
    return out


def _may_i_ask_you_to(tokens):
    """〜てもらってもいいですか: a request, worded as a permission. In talk
    the も falls (撮ってもらっていい？)."""
    out = []
    for i in range(1, len(tokens) - 3):
        if not (_is(tokens, i, "て", "で", pos="particle") and _is(tokens, i + 1, "もらっ", "いただい", "貰っ", "頂い")
                and _is(tokens, i + 2, "て")):
            continue
        k = i + 4 if _is(tokens, i + 3, "も") else i + 3
        if _is(tokens, k, "いい", "良い", "よろしい", "大丈夫", "かまい", "構い"):
            k += 1
            while _is(tokens, k, "です", "でしょう", "ませ", "ん"):
                k += 1
            if _asks(tokens, k):
                out.append((tokens[i].start, _question_end(tokens, k)))
    return out


def _should_not_have(tokens):
    """〜んじゃなかった, on what was done and is regretted: 来るんじゃなかった.
    After a た it denies an explanation (言ったんじゃなかった), and with っけ
    it asks."""
    out = []
    for i, k in _explanations(tokens):
        if i != k or tokens[k - 1].surface in ("た", "だ", "ない") or tokens[k - 1].pos != "verb":
            continue
        m = k + 2 if _is(tokens, k + 1, "じゃ") else (
            k + 3 if _is(tokens, k + 1, "で") and _is(tokens, k + 2, "は") else None)
        if m is not None and _is(tokens, m, "なかっ") and _is(tokens, m + 1, "た") and _ends(tokens, m + 2) \
                and not _is(tokens, m + 2, "っけ"):
            out.append((tokens[i].start, tokens[m + 1].end))
    return out


def _cannot_not(tokens):
    """〜ないわけにはいかない: a duty said by two negatives."""
    out = []
    for i in range(1, len(tokens) - 4):
        if _is(tokens, i, "ない") and _is(tokens, i + 1, "わけ", "訳") and _is(tokens, i + 2, "に") \
                and _is(tokens, i + 3, "は", "も") and _is(tokens, i + 4, "いか", "行か", "いき", "行き"):
            k = i + 5
            if _is(tokens, k, "ませ") and _is(tokens, k + 1, "ん"):
                k += 1
            if k < len(tokens):
                out.append((tokens[i].start, tokens[k].end))
    return out


def _not_that_it_isnt(tokens):
    """〜なくはない／〜なくもない: 分からなくもない, 高くなくはない,
    興味がなくはない."""
    out = []
    for i in range(1, len(tokens) - 2):
        if _is(tokens, i, "なく", lemma=("ない", "無い")) \
                and (tokens[i - 1].pos in ("verb", "adjective", "auxiliary") or _is(tokens, i - 1, "が", "も")) \
                and _is(tokens, i + 1, "は", "も"):
            end = _negative(tokens, i + 2)
            if end is not None and not _is(tokens, end, "し"):
                out.append((tokens[i].start, tokens[end - 1].end))
    return out


def _it_seems(tokens):
    """〜と思われる／〜と考えられる, a judgement nobody signs. (With いる
    it is what people hold: 〜と言われている.)"""
    out = []
    for i in range(1, len(tokens) - 2):
        if _is(tokens, i, "と", pos="particle") and _is(tokens, i + 1, "思わ", "考え") \
                and _is(tokens, i + 2, lemma=("れる", "られる"), pos="auxiliary") and _teiru(tokens, i + 3) is None \
                and not (tokens[i + 1].surface == "考え" and _is(tokens, i + 3, "ない", "ませ")):
            out.append((tokens[i].start, tokens[i + 2].end))
    return out


def _so_it_is(tokens):
    """そうですね／そうですか, a reply of its own: そうだね, そうなんですか.
    Never the そう of a clause (そうですが、…)."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface not in ("そう", "そ") or t.pos not in ("adverb", "other") \
                or (i > 0 and tokens[i - 1].end == t.start and tokens[i - 1].pos != "symbol"):
            continue
        k = i + 1
        if _is(tokens, k, "な") and _is(tokens, k + 1, "ん", "の"):
            k += 2
        said = _copula(tokens, k)
        if said:
            k += 1
        if _is(tokens, k, "ね", "ねえ", "ねぇ", "か", "よね", "な", "なあ", pos="particle") and _ends(tokens, k + 1):
            out.append((t.start, tokens[k].end))
        elif said and k > i + 2 and _ends(tokens, k):       # そうなんだ
            out.append((t.start, tokens[k - 1].end))
    return out


def _you_see(tokens):
    """〜んだよ／〜んだね: the explanation handed over, or taken in."""
    out = []
    for i, k in _explanations(tokens):
        if _copula(tokens, k + 1) and _is(tokens, k + 2, "よ", "ね", "ねえ", "ねぇ", pos="particle") \
                and not _is(tokens, k + 3, *_NE, pos="particle"):
            out.append((tokens[i].start, tokens[k + 2].end))
    return out


GROUPS = {
    "〜には／〜では": _in_a_place_wa,
    "そうですね／そうですか": _so_it_is,
    "〜んですが／〜んだけど": _but_softly,
    "〜んだよ／〜んだね": _you_see,
    "〜よね": _you_know,
    "〜ていた": _was_doing,
    "〜てくれない／〜てもらえない（依頼）": _would_you,
    "〜てもらいたい／〜ていただきたい": _want_someone_to,
    "〜てくれてありがとう": _thanks_for,
    "〜のか": _so_that_is_it,
    "〜させてくれる／〜させてもらう": _let,
    "〜のは〜からだ": _it_is_because,
    "〜と思っている": _believes,
    "〜なくなる": _no_longer,
    "〜んじゃない／〜のではないか": _isnt_it,
    "〜んだから": _since_you_know,
    "〜んだって": _i_hear,
    "〜んだったら／〜のなら": _if_that_is_so,
    "〜ばいいのに／〜たらいいのに": _if_only,
    "〜つもりだった／〜つもりはなかった": _meant_to,
    "〜はずだった": _was_supposed_to,
    "〜ようとしない": _refuses_to,
    "〜というか": _or_rather,
    "〜ということは": _that_means,
    "〜と言われている／〜とされている": _it_is_said,
    "〜られている": _has_been_done,
    "〜ようになっている": _is_made_so,
    "〜ないうちに": _before_it_does,
    "〜てみると／〜てみたら": _on_trying,
    "〜かなと思う／〜かと思う": _wonder_if,
    "〜てもらってもいいですか": _may_i_ask_you_to,
    "〜んじゃなかった": _should_not_have,
    "〜ないわけにはいかない": _cannot_not,
    "〜なくはない／〜なくもない": _not_that_it_isnt,
    "〜と思われる／〜と考えられる": _it_seems,
}


@lru_cache(maxsize=None)
def _entry(pattern: str):
    """(level, parts) of a group the catalogue holds, or None: a rule
    waits for its lesson."""
    found = find(pattern)
    return (found[0], frozenset(found[1].get("parts", ()))) if found else None


def _pieces(span) -> list[tuple[int, int]]:
    return [tuple(p) for p in span] if isinstance(span[0], tuple) else [tuple(span)]


def hits(tokens, singles) -> list[tuple[str, str, int, int, str, tuple[tuple[int, int], ...]]]:
    """The groups `tokens` write, in _detect's shape, given the hits it
    settled on (`singles`, the same shape).

    A piece is widened to hold a part it shares letters with, where that
    part is written in the group's own (the んだっ of 行くんだったら); a
    group written wholly inside another (〜られている in 〜と言われている)
    or inside a construction in one piece that is not a part of it is
    that one's."""
    if not tokens:
        return []
    out = []
    for pattern, rule in GROUPS.items():
        entry = _entry(pattern)
        if entry is None:
            continue
        level, parts = entry
        for span in rule(tokens):
            pieces = _pieces(span)
            for name, _lv, _s, _e, _k, segments in singles:
                if name not in parts or len(segments) != 1:
                    continue
                (a, b), = segments
                pieces = [(min(s, a), max(e, b)) if a < e and s < b and (a < s) != (b > e) else (s, e) for s, e in pieces]
            # (made of its parts: where none of them stands, the letters are
            # other words' -- the では of 学生ではない)
            if any(name in parts and all(any(s <= a and b <= e for s, e in pieces) for a, b in segments)
                   for name, _lv, _s, _e, _k, segments in singles):
                out.append((pattern, level, pieces[0][0], pieces[-1][1], "pattern", tuple(pieces)))

    def held(h, others) -> bool:
        return any(o is not h and len(o[5]) == 1 and o[0] != h[0]
                   and all(o[2] <= a and b <= o[3] for a, b in h[5])
                   and o[3] - o[2] > h[3] - h[2] for o in others)

    wholes = [s for s in singles if "〜" in s[0]]
    return [h for h in out if not held(h, out) and not held(h, wholes)]
