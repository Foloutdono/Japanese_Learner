"""
What a word of speech says where the course has no lesson and no card
for it (plan 272).

The breakdown explains a function word by its point (study/grammar_detect)
or, where the deck has one, by its kana card
(card_lookup.resolve_function_word). Spoken Japanese -- a subtitle, a
song, a chat -- is made of words that have neither: ぞ, ぜ, わ, さ, かしら,
the もん that gives a reason, the って that quotes or names, ってば, the
negative ん, ぬ and ず, the Kansai へん. Their rows said nothing, and a
negative that says nothing is the sentence read backwards: 許さぬ without
its ぬ is "I forgive".

Each is glossed here by what it does where it stands, in every language
the app speaks (Spanish since plan 302).
Where the sentence does not say which of two uses it is, the gloss names
both -- never a guess between them. A token a point is written on is the
point's, and is never glossed here (study/analysis._tokens asks only for
a token with no card and no point).
"""
from __future__ import annotations
import re

# Marks a word is drawn out with: ねー, よぉ, なぁ (the small vowels all,
# plan 272: なぁ and よぉ were read as no particle at all).
_DRAWN = "ーぁぃぅぇぉァィゥェォ〜～"

# The closing marks of an utterance, and the marks inside one.
_MARKS = frozenset("。！？!?…‥」』）)、，,　 ")


def _base(surface: str) -> str:
    """The word without the letters that draw it out: ねー ね, なあ な,
    よぉ よ, ぞー ぞ."""
    base = surface.rstrip(_DRAWN)
    if len(base) == 2 and base[1] in "あえお" and base[0] in "なねよ":
        base = base[0]
    return base or surface


def _rest(morphemes, i: int):
    return morphemes[i + 1:]


def _closes(morphemes, i: int) -> bool:
    """Whether nothing but particles and marks follows morphemes[i]."""
    return all(m.pos in ("particle", "symbol") for m in _rest(morphemes, i))


def _shop_of(noun) -> bool:
    from study.morphology import _a_shop
    return _a_shop(noun.lemma) or _a_shop(noun.surface)


def closes_sentence(morphemes, i: int) -> bool:
    """Whether nothing but particles follows morphemes[i] in its
    sentence: 好きだったの。でも… closes the first one."""
    end = morphemes[i].end
    for m in _rest(morphemes, i):
        # (a space between two phrases ends the first, as a lyric or a
        # subtitle sets them: 何をしていたの　何を見ていたの -- the tagger
        # drops an ASCII space and leaves a gap in the offsets, a wide one
        # it keeps as a symbol; plan 335)
        if m.start > end or (m.pos == "symbol" and not m.surface.strip()):
            return True
        end = m.end
        # (a hashtag or an emoji after a post's line ends it: 来てね〜🎮 #ゲーム,
        # plan 272)
        if m.pos == "symbol" and (m.surface in "。！？!?」』…‥#＃" or any(ord(c) >= 0x1F000 for c in m.surface)):
            return True
        if m.pos not in ("particle", "symbol"):
            return False
    return True


def _opens(morphemes, i: int) -> bool:
    """Whether morphemes[i] opens its utterance."""
    return i == 0 or (morphemes[i - 1].pos == "symbol" and morphemes[i - 1].surface in _MARKS)


# What closes or carries on a sentence after the copula じゃ (plan 363):
# そうじゃな, 雨じゃから, 昔じゃが, いい天気じゃのう.
_AFTER_JA = frozenset({"の", "のう", "のお", "のぉ", "のぅ", "な", "なあ", "なぁ", "ね", "ねえ", "よ", "ぞ", "ぜ", "わ", "わい",
                       "が", "から", "けど", "けれど", "けん", "けえ", "し", "と", "って", "か", "ろう", "ろ"})


# What a な-adjective's な stands before, a noun or の apart.
_AFTER_NA = frozenset({"だけ", "ほど", "くらい", "ぐらい", "ばかり"})


def _plan_363(morphemes, i: int) -> str | None:
    """The key of a part whose neighbours make a construction of it that
    no lesson teaches (plan 363): each is told by the words around it,
    never by its letter."""
    m = morphemes[i]
    at = lambda k: morphemes[k] if 0 <= k < len(morphemes) else None
    said = lambda k: at(k).surface if at(k) is not None else ""
    prev, nxt = at(i - 1), at(i + 1)
    ends = lambda k: at(k) is None or at(k).pos == "symbol" or (at(k).pos == "particle" and at(k).surface in ("よ", "さ", "ね"))
    if prev is None:
        if m.surface in ("て", "って") and said(1) in ("いう", "言う", "いっ", "言っ") and m.pos == "particle":
            return "て_go_on"               # ていうか、誰？
        return None
    predicate = prev.pos in ("verb", "adjective", "auxiliary")
    if m.surface == "と" and said(i + 1) == "も" and predicate and prev.cform.startswith("終止形") and ends(i + 2):
        return "とも_end"                   # もちろんいいとも。
    if m.surface == "も" and prev.surface == "と" and i >= 2 and morphemes[i - 2].pos in ("verb", "adjective", "auxiliary") \
            and morphemes[i - 2].cform.startswith("終止形") and ends(i + 1):
        return "とも_end"
    if m.surface == "わ" and m.pos == "particle" and predicate:
        listed = [k for k in range(1, len(morphemes)) if morphemes[k].surface == "わ" and morphemes[k].pos == "particle"
                  and morphemes[k - 1].pos in ("verb", "adjective", "auxiliary") and not any(
                      t.pos == "symbol" and t.surface in "。！？!?" for t in morphemes[min(i, k):max(i, k)])]
        if len(listed) > 1:
            return "わ_list"                # 雨は降るわ風は吹くわで
    if m.surface == "で" and prev.surface == "わ" and prev.pos == "particle" and _plan_363(morphemes, i - 1) == "わ_list":
        return "わ_with"
    if (m.surface, said(i + 1)) == ("だ", "の") or (prev.surface, m.surface) == ("だ", "の"):
        pairs = [k for k in range(len(morphemes) - 1) if morphemes[k].surface == "だ" and morphemes[k + 1].surface == "の"]
        if len(pairs) > 1 and (i in pairs or i - 1 in pairs):
            return "だの"                   # 肉だの魚だの
    if m.surface == "で" and prev.surface == "た" and i >= 2 and any(
            morphemes[k].surface in ("たら", "だら") and k >= 1 and morphemes[k - 1].lemma == morphemes[i - 2].lemma for k in range(i - 1)):
        return "たで"                       # 行ったら行ったで
    if m.conjunctive and m.surface in ("て", "で") and nxt is not None:
        if nxt.lemma in ("遣る", "やる") and nxt.pos == "verb":
            return "て_yaru"                # 教えてやるよ
        if nxt.surface in ("ちょうだい", "頂戴"):
            return "て_choudai"
        if nxt.surface == "らん" and nxt.lemma == "られる":
            return "て_rannai"              # 見てらんない
    if m.surface == "らん" and m.lemma == "られる":
        return "らん_cannot"
    if m.surface == "から" and m.pos == "particle" and nxt is not None and nxt.lemma in ("成る", "なる") \
            and prev.pos in ("noun", "pronoun", "suffix") and at(i + 2) is not None and at(i + 2).pos in ("noun", "prefix"):
        return "からなる"                   # 学生からなるチーム
    if m.surface == "と" and m.pos == "particle" and [said(i + k) for k in (1, 2, 3, 4)] == ["し", "た", "こと", "が"]:
        return "とした_koto"
    if (m.surface, said(i + 1), said(i + 2)) == ("と", "も", "あろう") or (prev.surface, m.surface, said(i + 1)) == ("と", "も", "あろう") \
            or (i >= 2 and (said(i - 2), prev.surface, m.surface) == ("と", "も", "あろう")):
        return "ともあろう"                 # 警察ともあろう者が
    if m.surface == "な" and m.pos == "auxiliary" and nxt is not None and nxt.surface in _AFTER_NA:
        return "な_before_dake"             # 好きなだけ
    if m.lemma in ("捲る", "まくる") and m.pos in ("verb", "auxiliary") and prev.pos in ("verb", "noun") \
            and not any(_is_kanji(c) for c in m.surface) and prev.surface not in _ROLLED_UP and prev.end == m.start:
        return "まくる"                     # しゃべりまくる, never 腕まくる
    if m.surface == "こと" and predicate and prev.cform.startswith(("連体形", "終止形")) and prev.surface != "た" and (
            nxt is None or (nxt.pos == "symbol" and nxt.surface in "。！!」』")) and not _asks_before(morphemes, i):
        return "こと_rule"                  # 廊下を走らないこと。
    if m.surface == "が" and m.pos == "particle" and predicate \
            and (prev.cform.startswith("終止形") or prev.surface in ("だろう", "でしょう")) \
            and (nxt is None or (nxt.pos == "symbol" and nxt.surface in "。…」』")):
        return "が_unsaid"                  # 普通言わないだろうが。
    return None


def _is_kanji(c: str) -> bool:
    return "一" <= c <= "鿿" or c == "々"


# The constructions of _plan_363 whose letters are points of their own
# elsewhere: the も of いいとも is no "too", the だ of 肉だの no copula.
_OWNS_ITS_LETTERS = frozenset({"とも_end", "だの", "ともあろう", "からなる", "とした_koto", "こと_rule"})


def owns_its_letters(morphemes, start: int, end: int) -> bool:
    """Whether every part between two offsets is said by one of those
    constructions, so no point written on it stands."""
    inside = [k for k, m in enumerate(morphemes) if start <= m.start and m.end <= end]
    return bool(inside) and all(_plan_363(morphemes, k) in _OWNS_ITS_LETTERS for k in inside)


# What one rolls up with one's hands, and まくる is no "like mad" after.
_ROLLED_UP = frozenset({"腕", "袖", "そで", "うで", "裾", "すそ"})


def _asks_before(morphemes, i: int) -> bool:
    """Whether the clause こと closes at morphemes[i] names the thing said
    of a topic (趣味は走ること。, わたしの夢は): a noun of it, no rule."""
    for m in reversed(morphemes[:i]):
        if m.pos == "symbol" and m.surface in "。！？!?」』":
            return False
        if m.surface in ("は", "が") and m.pos == "particle":
            return True
    return False


def _because_said_short(morphemes, i: int) -> bool:
    """Whether the ん at morphemes[i] is the first half of んで, ので said
    short after a plain predicate (plan 363): 来てたんで, 寒いんで. んです
    and んだ close or go on otherwise, and んでは is another's."""
    m, nxt = morphemes[i], morphemes[i + 1] if i + 1 < len(morphemes) else None
    after = morphemes[i + 2] if i + 2 < len(morphemes) else None
    return (m.surface == "ん" and m.pos == "particle" and _after_a_predicate(morphemes, i)
            and nxt is not None and nxt.surface == "で" and nxt.pos in ("auxiliary", "particle")
            and (after is None or after.surface not in ("は", "も", "す", "しょ")))


def _an_arm(morphemes, i: int) -> bool:
    """Whether かいな is 腕, the old word for an arm (かいなを枕に): a noun
    its particle follows, never what closes ほんまかいな (plan 363)."""
    return i + 1 < len(morphemes) and morphemes[i + 1].surface in ("を", "が", "に", "の", "は", "で", "も")


def _after_a_predicate(morphemes, i: int) -> bool:
    return i > 0 and morphemes[i - 1].pos in ("verb", "adjective", "auxiliary")


def _followed_by_a_word(morphemes, i: int) -> bool:
    for m in _rest(morphemes, i):
        if m.pos == "symbol":
            # (a hashtag or an emoji ends a post's line, plan 272)
            if m.surface in "。！？!?#＃" or any(ord(c) >= 0x1F000 for c in m.surface):
                return False
            continue
        return m.pos not in ("particle",)
    return False


# Verbs that take what is said, thought, asked or called: 〜って言う is
# 〜と言う.
_SAYING = frozenset({
    "言う", "云う", "思う", "聞く", "訊く", "書く", "呼ぶ", "頼む", "伝える", "答える",
    "話す", "叫ぶ", "読む", "怒る", "教える", "考える", "言い出す", "感じる",
})

_GLOSSES = {
    "ぞ": {"en": "(sentence end) a strong assertion: I tell you!, (rough, mostly men)",
          "fr": "(fin de phrase) affirmation appuyée : je te dis !, (familier, surtout masculin)",
          "es": "(final de frase) afirmación enfática: ¡te lo digo!, (brusco, sobre todo en boca de hombres)"},
    "ぜ": {"en": "(sentence end) a friendly emphasis: let's!, you know (casual, mostly men)",
          "fr": "(fin de phrase) insistance amicale : allez !, tu sais (familier, surtout masculin)",
          "es": "(final de frase) énfasis amistoso: ¡vamos!, ¿sabes? (coloquial, sobre todo en boca de hombres)"},
    "わ": {"en": "(sentence end) adds feeling or emphasis",
          "fr": "(fin de phrase) ajoute un sentiment ou de l'insistance",
          "es": "(final de frase) agrega sentimiento o énfasis"},
    "さ_end": {"en": "(sentence end) a light assertion: …, you know; …, of course",
              "fr": "(fin de phrase) affirmation légère : …, tu sais ; …, bien sûr",
              "es": "(final de frase) afirmación ligera: …, ¿sabes?; …, claro"},
    "さ_mid": {"en": "(spoken) a filler that holds the listener: you see, …",
              "fr": "(oral) remplissage qui retient l'attention : tu vois, …",
              "es": "(oral) muletilla que mantiene la atención del oyente: mira, …"},
    "な": {"en": "(sentence end) feeling: …!, isn't it; a wish said to oneself (〜たいな)",
          "fr": "(fin de phrase) sentiment : … !, hein ; un souhait pour soi (〜たいな)",
          "es": "(final de frase) sentimiento: ¡…!, ¿verdad?; un deseo dicho para sí (〜たいな)"},
    "な_order": {"en": "(spoken) do it: the short form of 〜なさい (寝な, go to bed)",
                "fr": "(oral) fais-le : forme courte de 〜なさい (寝な, va te coucher)",
                "es": "(oral) hazlo: la forma corta de 〜なさい (寝な, vete a dormir)"},
    "ね_mid": {"en": "(mid-sentence) holds the listener: you know, …",
              "fr": "(en milieu de phrase) retient l'attention : tu vois, …",
              "es": "(a mitad de frase) mantiene la atención del oyente: ¿sabes?, …"},
    "ねえ": {"en": "hey, say (calling for attention)",
            "fr": "dis, hé (pour attirer l'attention)",
            "es": "oye, eh (para llamar la atención)"},
    "と_nokoto": {"en": "(とのこと) that…: what was said, passed on -- とのことです, I hear that, they say",
                  "fr": "(とのこと) que… : ce qui a été dit, rapporté -- とのことです, il paraît que, on dit que",
                  "es": "(とのこと) que…: lo que se dijo, transmitido -- とのことです, dicen que, según dicen"},
    "と_naruto": {"en": "(となると, となれば) if it comes to that, once it is so: 録音するとなると, if it comes to recording",
                  "fr": "(となると, となれば) s'il s'agit de, dès lors que : 録音するとなると, s'il s'agit d'enregistrer",
                  "es": "(となると, となれば) si se trata de, una vez que: 録音するとなると, si se trata de grabar"},
    "つつ": {"en": "(written, after a verb's stem) while doing; though (= ながら)",
             "fr": "(écrit, après le radical d'un verbe) tout en faisant ; bien que (= ながら)",
             "es": "(escrito, tras la raíz de un verbo) mientras; aunque (= ながら)"},
    "も_douzen": {"en": "(も同然) as good as, no different from: 終わったも同然, as good as over",
                  "fr": "(も同然) pour ainsi dire, autant dire : 終わったも同然, c'est comme si c'était fini",
                  "es": "(も同然) prácticamente, casi: 終わったも同然, prácticamente terminado"},
    "かしら": {"en": "I wonder (mostly women's speech)",
             "fr": "je me demande (surtout dans la bouche des femmes)",
             "es": "me pregunto si… (sobre todo en boca de mujeres)"},
    "もん": {"en": "(sentence end) because…, giving one's reason (casual, insistent)",
            "fr": "(fin de phrase) parce que…, donne sa raison (familier, insistant)",
            "es": "(final de frase) porque…, dando sus razones (coloquial, insistente)"},
    "じゃん": {"en": "(casual) isn't it?, see? (= じゃないか)",
             "fr": "(familier) non ?, tu vois ? (= じゃないか)",
             "es": "(coloquial) ¿no?, ¿ves? (= じゃないか)"},
    "って_quote": {"en": "(spoken) quotes: '…', that… (= と)",
                 "fr": "(oral) cite : « … », que… (= と)",
                 "es": "(oral) cita: «…», que… (= と)"},
    "って_topic": {"en": "(spoken) as for, about (= は, というのは)",
                 "fr": "(oral) quant à, au sujet de (= は, というのは)",
                 "es": "(oral) en cuanto a, acerca de (= は, というのは)"},
    "って_end": {"en": "(sentence end) they say, I heard (= そうだ); or insisting, I'm telling you (いいって, "
                      "it's fine, really); in a question, you mean…?",
               "fr": "(fin de phrase) il paraît, on m'a dit (= そうだ) ; ou avec insistance, je te dis (いいって, "
                     "mais si, ça va) ; dans une question, tu veux dire… ?",
               "es": "(final de frase) dicen que, oí que (= そうだ); o insistiendo, te lo digo (いいって, que está bien, de verdad); en una pregunta, ¿quieres decir…?"},
    "って_repeated": {"en": "quoting what someone keeps saying (= と言って): 仕事仕事って, \"work, work\", (you always say)",
                  "fr": "cite ce que quelqu'un répète (= と言って) : 仕事仕事って, « le travail, le travail », (tu ne dis que ça)",
                  "es": "cita lo que alguien repite (= と言って): 仕事仕事って, «trabajo, trabajo», (no dices otra cosa)"},
    "やろ": {"en": "(Kansai) = だろう: …, isn't it?, I suppose", "fr": "(Kansai) = だろう : …, n'est-ce pas ?, je suppose",
           "es": "(Kansai) = だろう: …, ¿verdad?, supongo"},
    "や_order": {"en": "(Kansai, after a verb's stem) do it: a gentle order (= 〜なさい)",
                "fr": "(Kansai, après le radical d'un verbe) fais-le : un ordre doux (= 〜なさい)",
                "es": "(Kansai, tras la raíz de un verbo) hazlo: una orden suave (= 〜なさい)"},
    "れ_can": {"en": "(the west, before へん) can: 歩かれへん, can't walk (= 歩けない)",
              "fr": "(l'Ouest, devant へん) pouvoir : 歩かれへん, ne plus pouvoir marcher (= 歩けない)",
              "es": "(oeste de Japón, delante de へん) poder: 歩かれへん, no poder caminar (= 歩けない)"},
    "て_hen": {"en": "(before へん) = ている, its negative in the west: 聞いてへん, haven't heard",
              "fr": "(devant へん) = ている, sa négation dans l'Ouest : 聞いてへん, ne pas avoir entendu",
              "es": "(delante de へん) = ている, su negación en el oeste de Japón: 聞いてへん, no lo he oído"},
    "ほんまに": {"en": "(Kansai) really, truly (= 本当に)", "fr": "(Kansai) vraiment (= 本当に)",
             "es": "(Kansai) de verdad, realmente (= 本当に)"},
    "そんなん": {"en": "(Kansai, casual) = そんなの: that kind of thing, such a thing",
                "fr": "(Kansai, familier) = そんなの : ce genre de chose, une chose pareille",
                "es": "(Kansai, coloquial) = そんなの: esa clase de cosa, algo así"},
    "って_insist": {"en": "(after an order, at the end) I'm telling you!: the order said again, insisting",
                   "fr": "(après un ordre, en fin de phrase) je te dis ! : l'ordre répété, avec insistance",
                   "es": "(tras una orden, al final) ¡te lo digo!: la orden repetida, con insistencia"},
    "とも_even": {"en": "(after the volitional) even if, however much (= 〜ても): 抗おうとも, however one resists",
                 "fr": "(après le volitif) même si, avoir beau (= 〜ても) : 抗おうとも, on a beau résister",
                 "es": "(tras el volitivo) aunque, por mucho que (= 〜ても): 抗おうとも, por mucho que uno se resista"},
    "って_iu": {"en": "(before a noun) = という: that …, called … (行かないってこと, the fact that you won't go)",
              "fr": "(devant un nom) = という : que …, appelé … (行かないってこと, le fait que tu n'iras pas)",
              "es": "(delante de un sustantivo) = という: que …, llamado … (行かないってこと, el hecho de que no vayas)"},
    "って": {"en": "(spoken) quotes or names: '…', as for… (= と, は)",
            "fr": "(oral) cite ou désigne : « … », quant à… (= と, は)",
            "es": "(oral) cita o nombra: «…», en cuanto a… (= と, は)"},
    "ってば": {"en": "(sentence end) I told you!, come on! (impatient insistence)",
             "fr": "(fin de phrase) je te dis !, enfin ! (insistance impatiente)",
             "es": "(final de frase) ¡te lo dije!, ¡vamos! (insistencia impaciente)"},
    "ん": {"en": "not: the negative, said short (= ない)",
          "fr": "ne… pas : la négation, dite courte (= ない)",
          "es": "no: la negación, abreviada (= ない)"},
    "ぬ": {"en": "not: the negative, literary (= ない)",
          "fr": "ne… pas : la négation, littéraire (= ない)",
          "es": "no: la negación, literaria (= ない)"},
    "ず": {"en": "not, without: the negative, written (= ない, ないで)",
          "fr": "ne… pas, sans : la négation, écrite (= ない, ないで)",
          "es": "no, sin: la negación, escrita (= ない, ないで)"},
    "へん": {"en": "not: the negative in the Kansai (= ない)",
            "fr": "ne… pas : la négation du Kansai (= ない)",
            "es": "no: la negación en Kansai (= ない)"},
    "に_adverb": {"en": "makes an adverb of the word before it", "fr": "fait un adverbe du mot qui précède",
                 "es": "convierte en adverbio la palabra que lo precede"},
    "まで_until": {"en": "until (it happens)", "fr": "jusqu'à ce que",
                 "es": "hasta que (ocurra)"},
    "よ_call": {"en": "(after a noun) calls out to it: O …, you …",
                "fr": "(après un nom) l'interpelle : ô …, toi …",
                "es": "(tras un sustantivo) lo interpela: oh …, tú …"},
    "は_stress": {"en": "(between a verb's stem and しない) stresses the negative: never, not at all",
                  "fr": "(entre le radical d'un verbe et しない) renforce la négation : jamais, pas du tout",
                  "es": "(entre la raíz de un verbo y しない) refuerza la negación: nunca, en absoluto"},
    "も_even": {"en": "(between a verb's stem and しない) not even: 謝りもしなかった, didn't even apologize",
                "fr": "(entre le radical d'un verbe et しない) même pas : 謝りもしなかった, ne s'est même pas excusé",
                "es": "(entre la raíz de un verbo y しない) ni siquiera: 謝りもしなかった, ni siquiera se disculpó"},
    "な_before_no": {"en": "the な a noun or a な-adjective takes before の: 日なのよ, だめなの？",
                     "fr": "le な que prend un nom ou un adjectif en な devant の : 日なのよ, だめなの ?",
                     "es": "el な que toma un sustantivo o un adjetivo en な delante de の: 日なのよ, だめなの？"},
    "の_explain": {"en": "(at the end) explains, or asks for an explanation: the casual のです (〜んです)",
                   "fr": "(en fin de phrase) explique, ou demande une explication : のです familier (〜んです)",
                   "es": "(al final) explica, o pide una explicación: la forma coloquial de のです (〜んです)"},
    "に_gozaru": {"en": "(with ござる) is: でございます as it was said of old, very polite",
                 "fr": "(avec ござる) est : でございます à l'ancienne, très poli",
                 "es": "(con ござる) es: でございます como se decía antaño, muy cortés"},
    "で_not": {"en": "(the copula) で before ない: is not, isn't (written: 本でない, it is not a book)",
               "fr": "(la copule) で devant ない : n'est pas (écrit : 本でない, ce n'est pas un livre)",
               "es": "(la cópula) で delante de ない: no es (escrito: 本でない, no es un libro)"},
    "で_wa_not": {"en": "(the copula) で of ではない, ではありません: is not, isn't (spoken: じゃない)",
                  "fr": "(la copule) で de ではない, ではありません : n'est pas (à l'oral : じゃない)",
                  "es": "(la cópula) で de ではない, ではありません: no es (hablado: じゃない)"},
    "で_copula": {"en": "is ..., and: です／だ joined to what follows (its て form), often giving the reason",
                  "fr": "est …, et : です／だ relié à la suite (sa forme en て), souvent pour donner la raison",
                  "es": "es …, y: です／だ unido a lo que sigue (su forma て), a menudo para dar la razón"},
    "は_after_particle": {"en": "(after a particle) makes that part the topic, or sets it against others: 仕事では, "
                                "at work at least; 簡単には, not easily",
                          "fr": "(après une particule) en fait le thème, ou l'oppose au reste : 仕事では, au travail "
                                "du moins ; 簡単には, pas facilement",
                          "es": "(tras una partícula) hace de esa parte el tema, o la opone al resto: 仕事では, al menos en el trabajo; 簡単には, no con facilidad"},
    "は_te_negative": {"en": "(between a て form and a negative) stresses the negative: 育ってはくれない, won't grow "
                             "(for you), however much you want",
                       "fr": "(entre une forme en て et une négation) renforce la négation : 育ってはくれない, ne "
                             "pousse pas (pour toi), quoi qu'on veuille",
                       "es": "(entre una forma て y una negación) refuerza la negación: 育ってはくれない, no crece (para ti), por mucho que quieras"},
    "の_nominal": {"en": "(after an adjective or a verb) makes it a noun: being …, doing …, or the one that is …: "
                         "重いのが難点, being heavy is the drawback",
                   "fr": "(après un adjectif ou un verbe) en fait un nom : le fait d'être …, de faire …, ou celui qui "
                         "est … : 重いのが難点, être lourd, c'est le défaut",
                   "es": "(tras un adjetivo o un verbo) lo convierte en sustantivo: ser …, hacer …, o el que es …: 重いのが難点, ser pesado es el inconveniente"},
    "の_subject": {"en": "(in a clause before a noun) marks who or what does it, = が: 花粉の飛ぶ量, the amount "
                         "of pollen that flies",
                   "fr": "(dans une proposition devant un nom) marque qui fait l'action, = が : 花粉の飛ぶ量, la "
                         "quantité de pollen qui vole",
                   "es": "(en una oración delante de un sustantivo) marca quién o qué lo hace, = が: 花粉の飛ぶ量, la cantidad de polen que vuela"},
    "まで_even": {"en": "even, as far as (the furthest case): 預金にまで手をつける, even touches the savings",
                 "fr": "jusqu'à, même (le cas le plus extrême) : 預金にまで手をつける, toucher même à l'épargne",
                 "es": "incluso, hasta (el caso más extremo): 預金にまで手をつける, toca hasta los ahorros"},
    "まで_upto": {"en": "up to, as far as, until: 最後まで, to the end", "fr": "jusqu'à : 最後まで, jusqu'au bout",
                "es": "hasta: 最後まで, hasta el final"},
    "て_form": {"en": "the て form: joins what comes before to what follows (and, so, by doing)",
               "fr": "la forme en て : relie ce qui précède à ce qui suit (et, donc, en faisant)",
               "es": "la forma て: une lo que precede con lo que sigue (y, así que, haciendo)"},
    "は_concede": {"en": "(between a verb's stem and する, then ても or が) does do it, but…: 聞きはしても, they may ask, but…",
                   "fr": "(entre le radical d'un verbe et する, puis ても ou が) le fait bien, mais… : 聞きはしても, on demande bien, mais…",
                   "es": "(entre la raíz de un verbo y する, luego ても o が) sí lo hace, pero…: 聞きはしても, sí preguntan, pero…"},
    "は_suggest": {"en": "(after a て form, before どう or いかが) what about…?, why not…?: 休んではどうですか, why not take a rest?",
                   "fr": "(après une forme en て, devant どう ou いかが) et si… ?, pourquoi ne pas… ? : 休んではどうですか, et si vous vous reposiez ?",
                   "es": "(tras una forma て, delante de どう o いかが) ¿qué tal si…?, ¿por qué no…?: 休んではどうですか, ¿por qué no descansas?"},
    "な_is": {"en": "(the copula before の or もの) is: 初めてなもので, as it is my first time; すべきなのは, what one should do is",
              "fr": "(la copule devant の ou もの) est : 初めてなもので, comme c'est la première fois ; すべきなのは, ce qu'il faut faire, c'est",
              "es": "(la cópula delante de の o もの) es: 初めてなもので, como es la primera vez; すべきなのは, lo que hay que hacer es"},
    "は_after_te": {"en": "(after a て form) if, as long as: what follows is usually unwelcome",
                   "fr": "(après une forme en て) si, tant que : la suite est souvent fâcheuse",
                   "es": "(tras una forma て) si, mientras: lo que sigue suele ser algo no deseado"},
    "と_naru": {"en": "(with なる) becomes: the written form of 〜になる",
               "fr": "(avec なる) devient : la forme écrite de 〜になる",
               "es": "(con なる) se convierte en: la forma escrita de 〜になる"},
    "の_this_and_that": {"en": "どうの…どうのと: this and that, one thing and another (said of talk that goes on)",
                         "fr": "どうの…どうのと : ceci et cela, une chose et une autre (de propos sans fin)",
                         "es": "どうの…どうのと: esto y aquello, una cosa y otra (de una charla que no acaba)"},
    "から_cause": {"en": "out of, because of (a feeling, a cause): 焦りから, out of impatience",
                 "fr": "par, sous l'effet de (un sentiment, une cause) : 焦りから, par impatience",
                 "es": "por, a causa de (un sentimiento, una causa): 焦りから, por impaciencia"},
    "から_heart": {"en": "心から: from the heart, sincerely", "fr": "心から : du fond du cœur, sincèrement",
                  "es": "心から: de corazón, sinceramente"},
    "て_trailing": {"en": "(at the end) leaves the sentence open on what happened or why: …, you see",
                   "fr": "(en fin de phrase) laisse la phrase en suspens sur ce qui s'est passé ou pourquoi : …, tu vois",
                   "es": "(al final) deja la frase en suspenso sobre lo que pasó o por qué: …, ¿ves?"},
    "に_adjectival": {"en": "makes an adverb of the word before it (安全に, safely), or marks a goal (平和に役立つ, to peace)",
                     "fr": "fait un adverbe du mot qui précède (安全に, en sécurité), ou marque un but (平和に役立つ, à la paix)",
                     "es": "convierte en adverbio la palabra que lo precede (安全に, con seguridad), o marca una meta (平和に役立つ, a la paz)"},
    "と_adverb": {"en": "(after an adverb) the と the adverb is said with",
                 "fr": "(après un adverbe) le と qui l'accompagne",
                 "es": "(tras un adverbio) el と que lo acompaña"},
    "sound": {"en": "a sound or manner word (onomatopoeia)", "fr": "une onomatopée (un bruit ou une manière)",
              "es": "una palabra que imita un sonido o una manera (onomatopeya)"},
    "ガチ": {"en": "(slang) serious, for real", "fr": "(argot) sérieux, pour de vrai",
           "es": "(jerga) serio, de verdad"},
    "ガチで": {"en": "(slang) seriously, for real", "fr": "(argot) sérieusement, pour de vrai",
            "es": "(jerga) en serio, de verdad"},
    "あざす": {"en": "(slang) thanks! (ありがとうございます said short)",
             "fr": "(argot) merci ! (ありがとうございます dit court)",
             "es": "(jerga) ¡gracias! (ありがとうございます abreviado)"},
    "どういった": {"en": "what kind of (= どんな, said politely)", "fr": "quel genre de (= どんな, poli)",
              "es": "qué tipo de (= どんな, dicho con cortesía)"},
    "へえ": {"en": "(surprise, interest) oh?, really?, wow", "fr": "(surprise, intérêt) ah bon ?, vraiment ?",
           "es": "(sorpresa, interés) ¿ah, sí?, ¿en serio?, ¡vaya!"},
    "はあ_huh": {"en": "(surprise or doubt) huh?, what?!", "fr": "(surprise ou doute) hein ?, quoi ?!",
               "es": "(sorpresa o duda) ¿eh?, ¡¿qué?!"},
    "ええい": {"en": "(exasperation) argh!, enough!", "fr": "(exaspération) assez !, bon sang !",
            "es": "(exasperación) ¡argh!, ¡basta!"},
    "がいい": {"en": "(before いい, old-fashioned) go ahead and…, you may as well: 足掻くがいい",
             "fr": "(devant いい, ancien) libre à toi de…, fais donc : 足掻くがいい",
             "es": "(delante de いい, anticuado) adelante, …; bien puedes…: 足掻くがいい"},
    "え_huh": {"en": "(surprise) eh?, what?", "fr": "(surprise) hein ?, quoi ?",
              "es": "(sorpresa) ¿eh?, ¿qué?"},
    "laugh_said": {"en": "(a laugh) heh heh, ha ha", "fr": "(un rire) hé hé, ha ha",
                   "es": "(una risa) jeje, jaja"},
    "と_end": {"en": "(at the end) the rest left unsaid: a quote, '…' (I said), or after ない a must (= 〜ないといけない)",
              "fr": "(en fin de phrase) la suite non dite : une citation, « … » (ai-je dit), ou après ない une obligation (= 〜ないといけない)",
              "es": "(al final) lo demás queda sin decir: una cita, «…» (dije), o tras ない una obligación (= 〜ないといけない)"},
    "で_aru": {"en": "(with は, も or すら, then ある or ない) is: the copula written out (ではない, ではあるまい, is not; "
                     "ですらある, is even)",
              "fr": "(avec は, も ou すら, puis ある ou ない) est : la copule écrite en entier (ではない, ではあるまい, n'est "
                    "pas ; ですらある, est même)",
              "es": "(con は, も o すら, luego ある o ない) es: la cópula escrita completa (ではない, ではあるまい, no es; "
                    "ですらある, es incluso)"},
    "は_dewa": {"en": "(between で and ある or ない) sets off what is denied: ではない, ではあるまい",
               "fr": "(entre で et ある ou ない) met en relief ce qui est nié : ではない, ではあるまい",
               "es": "(entre で y ある o ない) resalta lo que se niega: ではない, ではあるまい"},
    "に_purpose": {"en": "(after a verb, before は) for, to: what it takes (取り戻すには, to win it back)",
                   "fr": "(après un verbe, devant は) pour : ce qu'il faut (取り戻すには, pour le regagner)",
                   "es": "(tras un verbo, delante de は) para: lo que hace falta (取り戻すには, para recuperarlo)"},
    "も_stress": {"en": "(after an adverb) stresses it: あまりにも, all too; 親切にも, kindly (to their credit)",
                 "fr": "(après un adverbe) le souligne : あまりにも, bien trop ; 親切にも, aimablement (c'est à noter)",
                 "es": "(tras un adverbio) lo subraya: あまりにも, demasiado; 親切にも, amablemente (lo cual lo honra)"},
    "も_kumo": {"en": "(between an adjective's く and ない) not … either, not even: 安くもない, it isn't cheap either",
               "fr": "(entre le く d'un adjectif et ない) pas … non plus, même pas : 安くもない, ce n'est pas bon marché non plus",
               "es": "(entre el く de un adjetivo y ない) no … tampoco, ni siquiera: 安くもない, tampoco es barato"},
    "てでも": {"en": "(after a て form) even if it means doing it: 泥をかぶってでも, even if I take the blame",
             "fr": "(après une forme en て) quitte à le faire : 泥をかぶってでも, quitte à porter le chapeau",
             "es": "(tras una forma て) aunque eso signifique hacerlo: 泥をかぶってでも, aunque tenga que cargar con la culpa"},
    "と_wondered": {"en": "(after a guess) quotes what crosses one's mind: 何だろうと首をかしげた, tilted one's head, wondering what it was",
                   "fr": "(après une supposition) cite ce qu'on se dit : 何だろうと首をかしげた, a penché la tête en se demandant ce que c'était",
                   "es": "(tras una suposición) cita lo que uno piensa: 何だろうと首をかしげた, ladeó la cabeza preguntándose qué era"},
    "と_attempt": {"en": "(after a volitional) trying to, meaning to: バスに乗ろうと走った, ran to catch the bus",
                  "fr": "(après un volitif) pour, en essayant de : バスに乗ろうと走った, il a couru pour attraper le bus",
                  "es": "(tras un volitivo) tratando de, con la intención de: バスに乗ろうと走った, corrió para alcanzar el autobús"},
    "ね_neba": {"en": "(written) the negative's ば form (= なけれ): 行かねばならない, one must go",
               "fr": "(écrit) la forme en ば de la négation (= なけれ) : 行かねばならない, il faut y aller",
               "es": "(escrito) la forma ば de la negación (= なけれ): 行かねばならない, hay que ir"},
    "も_yori": {"en": "(after より) stresses the comparison: rather than, more than",
               "fr": "(après より) appuie la comparaison : plutôt que, plus que",
               "es": "(tras より) refuerza la comparación: antes que, más que"},
    "や_yo": {"en": "(Kansai, at the end) = よ: softens a request or a claim (おってや, do stay)",
             "fr": "(Kansai, en fin de phrase) = よ : adoucit une demande ou une affirmation (おってや, reste donc)",
             "es": "(Kansai, al final) = よ: suaviza una petición o una afirmación (おってや, quédate, ¿sí?)"},
    "おう": {"en": "(rough, mostly men) hey!, yeah!: a greeting or an answer",
            "fr": "(familier, surtout chez les hommes) hé !, ouais ! : un salut ou une réponse",
            "es": "(brusco, sobre todo en boca de hombres) ¡eh!, ¡sí!: un saludo o una respuesta"},
    "あれ_huh": {"en": "huh?, eh?: surprise, or trying to remember", "fr": "hein ?, tiens ? : la surprise, ou un souvenir qui revient",
               "es": "¿eh?, ¿y eso?: sorpresa, o al intentar recordar"},
    "あ_oh": {"en": "ah!, oh!: something noticed or remembered", "fr": "ah !, oh ! : on remarque ou on se rappelle quelque chose",
             "es": "¡ah!, ¡oh!: algo que uno nota o recuerda"},
    "stammer": {"en": "(a stammer) the start of the next word, said twice", "fr": "(un bégaiement) le début du mot suivant, dit deux fois",
                "es": "(un tartamudeo) el comienzo de la palabra siguiente, dicho dos veces"},
    "ませ": {"en": "(after ください, いらっしゃい) ます as a polite order: please, very politely",
            "fr": "(après ください, いらっしゃい) ます à l'impératif poli : veuillez, très poliment",
            "es": "(tras ください, いらっしゃい) ます como orden cortés: por favor, con mucha cortesía"},
    "ぞ_koko": {"en": "(ここぞ) this very moment: the ぞ of old that points at the one that counts",
               "fr": "(ここぞ) ce moment-là précisément : le ぞ d'autrefois qui montre celui qui compte",
               "es": "(ここぞ) justo este momento: el ぞ antiguo que señala el que cuenta"},
    "じゃ_da": {"en": "(old or regional speech) is: the copula だ (曲者じゃ！, an intruder!)",
              "fr": "(parler ancien ou régional) est : la copule だ (曲者じゃ！, un intrus !)",
              "es": "(habla antigua o regional) es: la cópula だ (曲者じゃ！, ¡un intruso!)"},
    "のう": {"en": "(old-fashioned) …isn't it!, …you know: なあ said of old",
           "fr": "(ancien) …n'est-ce pas !, …tu sais : なあ d'autrefois",
           "es": "(anticuado) …¡¿verdad?!, …¿sabes?: なあ a la antigua"},
    "まじで": {"en": "(casual) seriously, really",
             "fr": "(familier) sérieusement, vraiment",
             "es": "(coloquial) en serio, de verdad"},
    "に_sound": {"en": "makes an adverb of the word before it: べこべこに, all dented; さすがに, as you would expect",
                 "fr": "fait un adverbe du mot qui précède : べこべこに, tout cabossé ; さすがに, comme on pouvait s'y attendre",
                 "es": "convierte en adverbio la palabra que lo precede: べこべこに, todo abollado; さすがに, como era de esperar"},
    "は_after_ku": {"en": "as for, at least (after a く form or an adverb): 正しくは, to be exact; 少なくとも",
                    "fr": "quant à, du moins (après une forme en く ou un adverbe) : 正しくは, pour être exact",
                    "es": "en cuanto a, al menos (tras una forma en く o un adverbio): 正しくは, para ser exactos; 少なくとも"},
    "で_mama": {"en": "(in 〜ままでいる) stays as it is: 知らないままでいたかった, I wanted to go on not knowing",
                "fr": "(dans 〜ままでいる) rester tel quel : 知らないままでいたかった, j'aurais voulu ne jamais savoir",
                "es": "(en 〜ままでいる) quedarse tal cual: 知らないままでいたかった, quería seguir sin saberlo"},
    "ござる": {"en": "(old speech) to be, there is (= である, ございます): ござらぬ, is not",
              "fr": "(langue ancienne) être, il y a (= である, ございます) : ござらぬ, n'est pas",
              "es": "(habla antigua) ser, hay (= である, ございます): ござらぬ, no es"},
    "それがし": {"en": "(old speech) I, me: a samurai's humble \u2018I\u2019", "fr": "(langue ancienne) je, moi : le « je » humble du samouraï",
             "es": "(habla antigua) yo, un servidor: el «yo» humilde de un samurái"},
    "や_surely": {"en": "(old, emphatic) indeed: 必ずや, surely, without fail", "fr": "(ancien, emphatique) bien : 必ずや, à coup sûr",
                 "es": "(antiguo, enfático) ciertamente: 必ずや, sin duda, sin falta"},
    "笑": {"en": "(net slang) lol: 笑, read わら, laughter typed after a line", "fr": "(argot du net) mdr : 笑, lu わら, un rire tapé après la phrase",
          "es": "(jerga de internet) jaja: 笑, se lee わら, una risa escrita tras la frase"},
    "けえ": {"en": "(Hiroshima, Okayama) so, because (= から)", "fr": "(Hiroshima, Okayama) donc, parce que (= から)",
           "es": "(Hiroshima, Okayama) así que, porque (= から)"},
    "けん": {"en": "(western Japan, Kyūshū) so, because (= から)", "fr": "(ouest du Japon, Kyūshū) donc, parce que (= から)",
           "es": "(oeste de Japón, Kyūshū) así que, porque (= から)"},
    "がね": {"en": "(Nagoya) …, you know! (= よ, ね)", "fr": "(Nagoya) …, hein ! (= よ, ね)",
           "es": "(Nagoya) …, ¡eh! (= よ, ね)"},
    "っちゃ": {"en": "(Sendai, Kyūshū) …, you know (a sentence's end)", "fr": "(Sendai, Kyūshū) …, tu sais (fin de phrase)",
            "es": "(Sendai, Kyūshū) …, ¿sabes? (final de frase)"},
    "っぺ": {"en": "(Kantō, Tōhoku) let's, I'll (= よう): 食べっぺ, I'll eat", "fr": "(Kantō, Tōhoku) allons, je vais (= よう) : 食べっぺ, je vais manger",
           "es": "(Kantō, Tōhoku) vamos a, voy a (= よう): 食べっぺ, voy a comer"},
    "とる": {"en": "(western Japan) ている said とる: しとったら, していたら", "fr": "(ouest du Japon) ている dit とる : しとったら = していたら",
           "es": "(oeste de Japón) ている dicho とる: しとったら, していたら"},
    "てちょう": {"en": "(Nagoya) please (= 〜てちょうだい)", "fr": "(Nagoya) s'il te plaît (= 〜てちょうだい)",
             "es": "(Nagoya) por favor (= 〜てちょうだい)"},
    "てけらいん": {"en": "(Sendai) please (= 〜てください)", "fr": "(Sendai) s'il vous plaît (= 〜てください)",
              "es": "(Sendai) por favor (= 〜てください)"},
    "らん": {"en": "(Kyūshū) not (= ない): 見らん, 見ない", "fr": "(Kyūshū) ne … pas (= ない) : 見らん = 見ない",
           "es": "(Kyūshū) no (= ない): 見らん, 見ない"},
    "てん": {"en": "(spoken) てる (= ている) said before の: 知ってんの？, how do you know?",
            "fr": "(oral) てる (= ている) avant の : 知ってんの？, comment tu le sais ?",
            "es": "(oral) てる (= ている) delante de の: 知ってんの？, ¿cómo lo sabes?"},
    "どこう": {"en": "(spoken) でおこう, 〜ておく said short: 取り込んどこう, let's take them in now",
              "fr": "(oral) でおこう, 〜ておく abrégé : 取り込んどこう, rentrons-les maintenant",
              "es": "(oral) でおこう, 〜ておく abreviado: 取り込んどこう, vamos a meterlos ya"},
    "んで": {"en": "(spoken) ので said short: because", "fr": "(oral) ので abrégé : parce que",
           "es": "(oral) ので abreviado: porque"},
    "のん": {"en": "(Kansai) の？, asking why or what", "fr": "(Kansai) の？, pour demander pourquoi ou quoi",
           "es": "(Kansai) の？, para preguntar por qué o qué"},
    "わしゃ": {"en": "わしは said as one: わし, I (an old man's word, or the west's)", "fr": "わしは en un mot : わし, je (mot d'homme âgé, ou de l'Ouest)",
            "es": "わしは en una sola palabra: わし, yo (palabra de hombre mayor, o del oeste de Japón)"},
    "て_quote": {"en": "(spoken, = と) quotes: なんて言う, say what, how to put it",
                "fr": "(oral, = と) cite : なんて言う, dire quoi, comment dire",
                "es": "(oral, = と) cita: なんて言う, decir qué, cómo decirlo"},
    "て_toshite": {"en": "(と + して, after a clause) on the grounds that…, saying that…: the reason given (盗んだとして逮捕, arrested on suspicion of theft)",
                   "fr": "(と + して, après une proposition) au motif que…, en disant que… : la raison avancée (盗んだとして逮捕, arrêté pour vol présumé)",
                   "es": "(と + して, tras una oración) alegando que…, diciendo que…: el motivo aducido (盗んだとして逮捕, detenido por presunto robo)"},
    # ── Plan 363: what a clause is really closed, listed or begged with ──
    "とも_end": {"en": "(sentence end) of course, certainly: いいとも, sure!", "fr": "(fin de phrase) bien sûr, évidemment : いいとも, mais oui !",
               "es": "(fin de frase) claro que sí, por supuesto: いいとも, ¡claro!"},
    "わ_list": {"en": "〜わ〜わ: piles up one thing on another, often with a sigh: 降るわ吹くわ, rain and wind and all",
               "fr": "〜わ〜わ : accumule, souvent en soupirant : 降るわ吹くわ, et la pluie, et le vent",
               "es": "〜わ〜わ: acumula una cosa tras otra, a menudo con queja: 降るわ吹くわ, que si lluvia, que si viento"},
    "わ_with": {"en": "(after 〜わ〜わ) with all that", "fr": "(après 〜わ〜わ) avec tout ça", "es": "(tras 〜わ〜わ) con todo eso"},
    "だの": {"en": "〜だの〜だの: … and … and what not, often said with annoyance", "fr": "〜だの〜だの : et … et … et j'en passe, souvent avec agacement",
           "es": "〜だの〜だの: que si … que si …, a menudo con fastidio"},
    "たで": {"en": "〜たら〜たで: once it is so, it is still … in its own way", "fr": "〜たら〜たで : même dans ce cas, ça reste … à sa façon",
           "es": "〜たら〜たで: aun siendo así, resulta … a su manera"},
    "て_yaru": {"en": "て + やる: to do it for someone below or close; said angrily, I'll do it, you'll see (殴ってやる)",
              "fr": "て + やる : le faire pour un proche ou un cadet ; dit avec colère, je vais le faire, tu vas voir (殴ってやる)",
              "es": "て + やる: hacerlo por alguien cercano o menor; con enojo, lo haré, ya verás (殴ってやる)"},
    "て_choudai": {"en": "て + ちょうだい: please do, said to someone close (= てください)", "fr": "て + ちょうだい : s'il te plaît, dit à un proche (= てください)",
                 "es": "て + ちょうだい: por favor, dicho a alguien cercano (= てください)"},
    "からなる": {"en": "(before なる) made up of: 学生からなる, made up of students", "fr": "(devant なる) composé de : 学生からなる, composé d'étudiants",
             "es": "(ante なる) formado por: 学生からなる, formado por estudiantes"},
    "とした_koto": {"en": "〜としたことが: of all people, … should not have (私としたことが, how could I)", "fr": "〜としたことが : dire que … a pu faire ça (私としたことが, comment ai-je pu)",
                 "es": "〜としたことが: justo …, quién lo diría (私としたことが, cómo pude)"},
    "ともあろう": {"en": "〜ともあろう: of all people, someone who is …", "fr": "〜ともあろう : quelqu'un d'aussi … que, de sa part", "es": "〜ともあろう: precisamente alguien que es …"},
    "な_before_dake": {"en": "the な a な-adjective takes before だけ, ほど, くらい, ばかり", "fr": "le な que prend un adjectif en な devant だけ, ほど, くらい, ばかり",
                     "es": "la な que lleva un adjetivo en な ante だけ, ほど, くらい, ばかり"},
    "まくる": {"en": "(after a verb's stem) to do it like mad, to keep on and on: しゃべりまくる", "fr": "(après le radical d'un verbe) le faire à tout-va, sans arrêt : しゃべりまくる",
            "es": "(tras la raíz de un verbo) hacerlo sin parar, a lo loco: しゃべりまくる"},
    "らん_cannot": {"en": "られ said short in てらんない (= ていられない): can't go on …ing, can't bear to", "fr": "られ abrégé dans てらんない (= ていられない) : ne pas pouvoir rester à, ne pas supporter de",
                  "es": "られ abreviado en てらんない (= ていられない): no poder seguir, no soportar"},
    "て_rannai": {"en": "て of てらんない (= ていられない): can't go on …ing, can't bear to", "fr": "て de てらんない (= ていられない) : ne pas pouvoir rester à, ne pas supporter de",
                "es": "て de てらんない (= ていられない): no poder seguir, no soportar"},
    "こと_rule": {"en": "(closing a rule or a notice) must, is to: 走らないこと, no running", "fr": "(en fin de consigne) il faut, prière de : 走らないこと, ne pas courir",
                "es": "(al final de una norma) hay que, se debe: 走らないこと, no correr"},
    "が_unsaid": {"en": "(sentence end) though, but…: leaves the rest unsaid, which softens it", "fr": "(fin de phrase) mais bon, mais… : laisse la suite en suspens, ce qui adoucit",
                "es": "(fin de frase) aunque, pero…: deja el resto sin decir y suaviza"},
    "て_go_on": {"en": "(opening ていうか) or rather, I mean: it takes up what was just said", "fr": "(en tête de ていうか) ou plutôt, enfin : reprend ce qui vient d'être dit", "es": "(al inicio de ていうか) o más bien, o sea: retoma lo que se acaba de decir"},
    "て_miseru": {"en": "て + みせる: to show one can, I'll prove it (果たしてみせる, I'll keep it, you'll see)",
                  "fr": "て + みせる : montrer qu'on en est capable (果たしてみせる, je le tiendrai, tu verras)",
                  "es": "て + みせる: mostrar que uno es capaz, lo demostraré (果たしてみせる, lo cumpliré, ya verás)"},
    "ワン_one": {"en": "one (in loanwords): ワンサイズ, one size; ワンルーム, a one-room flat",
                "fr": "un (dans les mots d'emprunt) : ワンサイズ, une taille ; ワンルーム, un studio",
                "es": "uno (en préstamos): ワンサイズ, talla única; ワンルーム, un estudio"},
    "ウケる": {"en": "(slang) that's hilarious, it cracks me up (= 面白い)", "fr": "(argot) trop drôle, ça me fait rire (= 面白い)",
            "es": "(jerga) qué gracioso, me muero de risa (= 面白い)"},
    "なーんだ": {"en": "(spoken) oh, is that all? (= なんだ)", "fr": "(oral) ah, ce n'est que ça ? (= なんだ)",
             "es": "(oral) ah, ¿eso es todo? (= なんだ)"},
    "へへっ": {"en": "(a laugh) heh heh", "fr": "(un rire) hé hé",
            "es": "(una risa) jeje"},
    "じゃけえ": {"en": "(Hiroshima) so, that's why (= だから)", "fr": "(Hiroshima) donc, c'est pour ça (= だから)",
             "es": "(Hiroshima) así que, por eso (= だから)"},
    "せや": {"en": "(Kansai) that's right, so (= そうだ)", "fr": "(Kansai) c'est ça, oui (= そうだ)", "es": "(Kansai) así es, eso (= そうだ)"},
    "かいな": {"en": "(Kansai) is it, really?: a doubt said aloud (ほんまかいな, are you sure?)",
             "fr": "(Kansai) ah bon, vraiment ? : un doute dit tout haut (ほんまかいな, tu es sûr ?)",
             "es": "(Kansai) ¿ah, sí?, ¿de veras?: una duda dicha en voz alta (ほんまかいな, ¿seguro?)"},
    "どえりゃあ": {"en": "(Nagoya) terribly, awfully (= どえらく)", "fr": "(Nagoya) terriblement (= どえらく)",
              "es": "(Nagoya) terriblemente, tremendamente (= どえらく)"},
    "いぎなり": {"en": "(Sendai) very, really (= とても)", "fr": "(Sendai) très, vraiment (= とても)",
             "es": "(Sendai) muy, de verdad (= とても)"},
    "おばんです": {"en": "(Tōhoku, Hokkaidō) good evening (= こんばんは)", "fr": "(Tōhoku, Hokkaidō) bonsoir (= こんばんは)",
              "es": "(Tōhoku, Hokkaidō) buenas noches (= こんばんは)"},
    "ずんだ": {"en": "(Sendai) sweet paste of green soybeans: ずんだ餅", "fr": "(Sendai) pâte sucrée de soja vert : ずんだ餅",
            "es": "(Sendai) pasta dulce de soya verde: ずんだ餅"},
    "より_from": {"en": "(formal) from (= から): 口座より引き落とされます, it is debited from the account",
                  "fr": "(formel) de, à partir de (= から) : 口座より引き落とされます, c'est prélevé sur le compte",
                  "es": "(formal) de, desde (= から): 口座より引き落とされます, se debita de la cuenta"},
    "にて": {"en": "(formal) at, in, by (= で): 体育館にて, in the gym",
            "fr": "(formel) à, dans, par (= で) : 体育館にて, au gymnase",
            "es": "(formal) en, por, mediante (= で): 体育館にて, en el gimnasio"},
    "ながら_though": {"en": "(after a quality) though…, while: 勝手ながら, though it is selfish of us",
                     "fr": "(après une qualité) bien que…, tout en : 勝手ながら, bien que ce soit cavalier de notre part",
                     "es": "(tras una cualidad) aunque…, si bien: 勝手ながら, aunque sea egoísta por nuestra parte"},
    # (plan 306)
    "に_you": {"en": "(after よう, みたい) says how, the adverbial form: like, as (同じように, in the same way); so that",
              "fr": "(après よう, みたい) dit comment, la forme adverbiale : comme (同じように, de la même façon) ; pour que",
              "es": "(tras よう, みたい) dice cómo, la forma adverbial: como (同じように, de la misma manera); para que"},
    "だけ_that_much": {"en": "(after それ, これ, before の) that much, so much: それだけのお金, that much money",
                       "fr": "(après それ, これ, devant の) autant, tant : それだけのお金, autant d'argent",
                       "es": "(tras それ, これ, delante de の) tanto: それだけのお金, tanto dinero"},
    "と_regarded": {"en": "(before 感じる, 思う, 考える) as: what a thing is felt or thought to be (当然と感じる, to find it natural)",
                    "fr": "(devant 感じる, 思う, 考える) comme : ce qu'on ressent ou pense qu'une chose est (当然と感じる, trouver cela naturel)",
                    "es": "(delante de 感じる, 思う, 考える) como: lo que se siente o se piensa que es algo (当然と感じる, parecerle natural)"},
    "と_as": {"en": "(before する, formal) as, to be: 休業とさせていただきます, we will close; …ものとする, shall …",
             "fr": "(devant する, formel) comme, en tant que : 休業とさせていただきます, nous fermerons ; …ものとする, doit …",
             "es": "(delante de する, formal) como, en calidad de: 休業とさせていただきます, cerraremos; …ものとする, deberá …"},
    "やがる": {"en": "(rude) has the nerve to…, dares to: 何しやがる！, what do you think you're doing!",
             "fr": "(grossier) ose…, a le culot de : 何しやがる！, qu'est-ce qui te prend !",
             "es": "(grosero) tiene el descaro de…, se atreve a: 何しやがる！, ¡pero qué demonios haces!"},
    "で_enough": {"en": "(before いい, 十分, 大丈夫) being just that, will do: 少しでいい, a little is enough; ゆっくりでいい, slowly is fine",
                  "fr": "(devant いい, 十分, 大丈夫) tel quel, ça suffit : 少しでいい, un peu suffit ; ゆっくりでいい, lentement, c'est bien",
                  "es": "(delante de いい, 十分, 大丈夫) tal cual, basta: 少しでいい, basta con un poco; ゆっくりでいい, despacio está bien"},
    "で_almost": {"en": "(after もう少し) almost, all but: もう少しで勝てた, I almost won",
                 "fr": "(après もう少し) presque : もう少しで勝てた, j'ai failli gagner",
                 "es": "(tras もう少し) casi, por poco: もう少しで勝てた, casi gano"},
    "ところ_while": {"en": "(set phrase) at a time when: お忙しいところ, though you are busy",
                    "fr": "(formule) au moment où : お忙しいところ, alors que vous êtes occupé",
                    "es": "(frase hecha) en un momento en que: お忙しいところ, aun estando usted ocupado"},
    "ところ_truth": {"en": "(set phrase) the truth of it: 正直なところ, honestly speaking; 実のところ, in fact",
                    "fr": "(formule) ce qu'il en est : 正直なところ, à vrai dire ; 実のところ, en fait",
                    "es": "(frase hecha) la verdad del asunto: 正直なところ, sinceramente; 実のところ, en realidad"},
    "だけ_all_one_can": {"en": "(between a verb and itself) as much as one will, or that much at least: 寝るだけ寝る, sleep one's fill; 見るだけ見る, just have a look",
                         "fr": "(entre un verbe et lui-même) autant qu'on veut, ou au moins cela : 寝るだけ寝る, dormir tout son soûl ; 見るだけ見る, jeter au moins un œil",
                         "es": "(entre un verbo y él mismo) todo lo que uno quiere, o al menos eso: 寝るだけ寝る, dormir hasta hartarse; 見るだけ見る, echar al menos un vistazo"},
    "だけ_as_many": {"en": "(after 数) as many as: 星の数だけ, as many times as there are stars",
                    "fr": "(après 数) autant que : 星の数だけ, autant de fois qu'il y a d'étoiles",
                    "es": "(tras 数) tantos como: 星の数だけ, tantas veces como estrellas hay"},
    "ああ_yes": {"en": "(answering) yeah, right: a casual yes", "fr": "(en réponse) ouais, oui : un oui familier",
               "es": "(en respuesta) sí, claro: un sí familiar"},
    "や_was": {"en": "(Kansai) was (= だった): 泣き虫やった, was a crybaby; 休みやったら, if it's a day off",
               "fr": "(Kansai) était (= だった) : 泣き虫やった, était un pleurnichard ; 休みやったら, si c'est un jour de congé",
               "es": "(Kansai) era, fue (= だった): 泣き虫やった, era un llorón; 休みやったら, si es día libre"},
    "や_da": {"en": "(Kansai) is (= だ): なんでやねん, why on earth?",
             "fr": "(Kansai) est (= だ) : なんでやねん, mais enfin pourquoi ?",
             "es": "(Kansai) es (= だ): なんでやねん, ¿pero por qué demonios?"},
    "ねん": {"en": "(Kansai) explains or insists (= のだ, んだ)", "fr": "(Kansai) explique ou insiste (= のだ, んだ)",
           "es": "(Kansai) explica o insiste (= のだ, んだ)"},
    "やん": {"en": "(Kansai) isn't it!, you know (= じゃない)", "fr": "(Kansai) n'est-ce pas !, tu sais (= じゃない)",
           "es": "(Kansai) ¡¿no?!, ¿sabes? (= じゃない)"},
    "ん_no": {"en": "(spoken) の said short: explains or asks (なんぼするん？, how much is it?)",
             "fr": "(oral) の abrégé : explique ou demande (なんぼするん？, combien ça coûte ?)",
             "es": "(oral) の abreviado: explica o pregunta (なんぼするん？, ¿cuánto cuesta?)"},
    "が_even_if": {"en": "(after the volitional) no matter whether…: 雨が降ろうが, rain or not",
                   "fr": "(après la forme volitive) que … ou non : 雨が降ろうが, qu'il pleuve ou non",
                   "es": "(tras la forma volitiva) no importa si…: 雨が降ろうが, llueva o no"},
    "てか": {"en": "(casual) I mean, or rather (= というか)",
            "fr": "(familier) enfin, ou plutôt (= というか)",
            "es": "(coloquial) o sea, o más bien (= というか)"},
    "で_then": {"en": "(spoken, opening a sentence) so, and then (= それで)",
               "fr": "(oral, en tête de phrase) alors, et donc (= それで)",
               "es": "(oral, al empezar una frase) entonces, y luego (= それで)"},
    "が_insist": {"en": "(after だろう, at the end) insists: …, isn't it obvious!",
                 "fr": "(après だろう, en fin de phrase) insiste : …, c'est évident !",
                 "es": "(tras だろう, al final) insiste: …, ¡es obvio!"},
    "じゃ_copula": {"en": "(spoken) では said short: as for, with …; じゃない is not",
                   "fr": "(oral) では dit court : quant à, avec … ; じゃない, n'est pas",
                   "es": "(oral) では abreviado: en cuanto a, con …; じゃない, no es"},
    "www": {"en": "(net slang) laughter, lol: one w a laugh",
            "fr": "(argot du web) rires, mdr : un w par rire",
            "es": "(jerga de internet) risas, jajaja: cada w, una risa"},
    "よる_progressive": {"en": "(western Japan) is …ing (= ている): なにしよるん, what are you doing?",
                        "fr": "(ouest du Japon) est en train de (= ている) : なにしよるん, qu'est-ce que tu fais ?",
                        "es": "(oeste de Japón) está …ndo (= ている): なにしよるん, ¿qué estás haciendo?"},
    "で_yo": {"en": "(Kansai, at the end) you know, I tell you (= よ): 千円やで, it's a thousand yen, you know",
             "fr": "(Kansai, en fin de phrase) tu sais, je te dis (= よ) : 千円やで, c'est mille yens, tu sais",
             "es": "(Kansai, al final) ¿sabes?, te lo digo (= よ): 千円やで, son mil yenes, ¿sabes?"},
    "かて": {"en": "(Kansai) even if (= たって, ても): 言うたかて, even if you say so",
            "fr": "(Kansai) même si (= たって, ても) : 言うたかて, tu as beau dire",
            "es": "(Kansai) aunque, aun si (= たって, ても): 言うたかて, aunque lo digas"},
    "もうた": {"en": "(Kansai) = しまった: 〜てもうた, it's gone and happened, it's done",
              "fr": "(Kansai) = しまった : 〜てもうた, c'est arrivé, c'est fait",
              "es": "(Kansai) = しまった: 〜てもうた, ya pasó, ya está hecho"},
    "ちゃう": {"en": "(Kansai) = 違う: no!, it isn't (犬ちゃう, it's not a dog)",
              "fr": "(Kansai) = 違う : non !, ce n'est pas (犬ちゃう, ce n'est pas un chien)",
              "es": "(Kansai) = 違う: ¡no!, no es (犬ちゃう, no es un perro)"},
    "あんた": {"en": "you (from あなた, said casually: close, or blunt)", "fr": "toi, vous (de あなた, familier : intime, ou brusque)",
            "es": "tú (de あなた, en tono familiar: cercano, o brusco)"},
    "お_oh": {"en": "oh!: noticing something", "fr": "oh ! : on remarque quelque chose",
             "es": "¡oh!: al notar algo"},
    "laugh": {"en": "a laugh: ho ho ho!", "fr": "un rire : ho ho ho !",
              "es": "una risa: ¡jo, jo, jo!"},
    "おーっほっほ": {"en": "a haughty laugh: oh-ho-ho!", "fr": "un rire hautain : oh-ho-ho !",
               "es": "una risa altiva: ¡oh, jo, jo!"},
    "うおおおっ": {"en": "a roar: whoa!", "fr": "un cri : ouaaah !",
              "es": "un rugido: ¡uoooh!"},
    "わい": {"en": "(an old man's speech) closing what he says, with force", "fr": "(parler de vieil homme) clôt ce qu'il dit, avec force",
           "es": "(habla de anciano) cierra lo que dice, con fuerza"},
    "かかる_attack": {"en": "(with 来い) to come at someone, to attack: かかってこい, come at me!",
                     "fr": "(avec 来い) s'en prendre à quelqu'un, attaquer : かかってこい, viens te battre !",
                     "es": "(con 来い) lanzarse contra alguien, atacar: かかってこい, ¡ven si te atreves!"},
    "サヨナラ_baseball": {"en": "(baseball) a walk-off: the home side wins in its last turn",
                        "fr": "(baseball) une victoire en fin de match : l'équipe locale gagne à son dernier tour",
                        "es": "(béisbol) victoria en la última entrada: el equipo local gana en su último turno al bate"},
    "ちゃ_tewa": {"en": "(spoken) = ては: さわっちゃだめ, you mustn't touch (〜てはいけません said casually)",
                 "fr": "(parlé) = ては : さわっちゃだめ, tu ne dois pas toucher (〜てはいけません en familier)",
                 "es": "(oral) = ては: さわっちゃだめ, no debes tocar (〜てはいけません en tono familiar)"},
    # (plan 272: the regions' words, as the ninth review found them)
    "はる": {"en": "(Kyoto, Kansai) the respect はる puts on a verb (= お〜になる): 弾かはります, you play",
            "fr": "(Kyoto, Kansai) le respect que はる met sur un verbe (= お〜になる) : 弾かはります, vous jouez",
            "es": "(Kioto, Kansai) el respeto que はる agrega a un verbo (= お〜になる): 弾かはります, usted toca"},
    "やす": {"en": "(Kyoto) a polite request: おいでやす, welcome, do come",
            "fr": "(Kyoto) une demande polie : おいでやす, bienvenue, venez donc",
            "es": "(Kioto) una petición cortés: おいでやす, bienvenido, adelante"},
    "よう_yoku": {"en": "(Kansai) = よく, so well, so often: 毎日ようお稽古しはって",
                 "fr": "(Kansai) = よく, si bien, si souvent : 毎日ようお稽古しはって",
                 "es": "(Kansai) = よく, tan bien, tan a menudo: 毎日ようお稽古しはって"},
    "えらい_very": {"en": "(Kansai) very, awfully (= とても): えらい上手に, ever so well",
                   "fr": "(Kansai) très, drôlement (= とても) : えらい上手に, drôlement bien",
                   "es": "(Kansai) muy, tremendamente (= とても): えらい上手に, de maravilla"},
    "てえ_ask": {"en": "(Kansai) = て, a request drawn out: 教えてえや, tell me, come on",
                "fr": "(Kansai) = て, une demande prolongée : 教えてえや, dis-moi, allez",
                "es": "(Kansai) = て, una petición alargada: 教えてえや, dímelo, vamos"},
    "や_urge": {"en": "(spoken, rough or Kansai) after a request or a command, urging: 教えてえや, come on, tell me; かかってこいや",
               "fr": "(parlé, rude ou du Kansai) après une demande ou un ordre, pour presser : 教えてえや, allez, dis-moi ; かかってこいや",
               "es": "(oral, brusco o de Kansai) tras una petición o una orden, insistiendo: 教えてえや, vamos, dímelo; かかってこいや"},
    "で_kansai_verb": {"en": "(Kansai, at the end) = よ, telling: 寝るで, I'm off to bed",
                      "fr": "(Kansai, en fin de phrase) = よ, on annonce : 寝るで, je vais me coucher",
                      "es": "(Kansai, al final) = よ, para anunciar: 寝るで, me voy a dormir"},
    "でら": {"en": "(Nagoya) very (= とても): でら旨い, really tasty", "fr": "(Nagoya) très (= とても) : でら旨い, vraiment bon",
           "es": "(Nagoya) muy (= とても): でら旨い, riquísimo"},
    "おみゃーさん": {"en": "(Nagoya) you (= お前さん)", "fr": "(Nagoya) toi, vous (= お前さん)",
               "es": "(Nagoya) tú (= お前さん)"},
    "やあ_nagoya": {"en": "(Nagoya) a gentle command (= なさい): 食べてみやあ, go on, try it",
                   "fr": "(Nagoya) un ordre doux (= なさい) : 食べてみやあ, allez, goûte",
                   "es": "(Nagoya) una orden suave (= なさい): 食べてみやあ, vamos, pruébalo"},
    "おる_west": {"en": "(western speech) = いる, to be (somewhere): どこおると, where are you",
                 "fr": "(parler de l'Ouest) = いる, être (quelque part) : どこおると, où es-tu",
                 "es": "(habla del oeste de Japón) = いる, estar (en algún lugar): どこおると, ¿dónde estás?"},
    "と_hakata": {"en": "(Hakata) at the end of a question (= の？): どこおると？, where are you?",
                 "fr": "(Hakata) en fin de question (= の ?) : どこおると ?, où es-tu ?",
                 "es": "(Hakata) al final de una pregunta (= の？): どこおると？, ¿dónde estás?"},
    "とう_hakata": {"en": "(Hakata, Kobe) = ている: 着いとう, we've arrived",
                   "fr": "(Hakata, Kobe) = ている : 着いとう, nous sommes arrivés",
                   "es": "(Hakata, Kobe) = ている: 着いとう, ya llegamos"},
    "なんくるない": {"en": "(Okinawa) it'll work out, don't worry", "fr": "(Okinawa) ça va s'arranger, ne t'en fais pas",
               "es": "(Okinawa) todo saldrá bien, no te preocupes"},
    "でーじ": {"en": "(Okinawa) very (= とても): でーじ暑い, really hot", "fr": "(Okinawa) très (= とても) : でーじ暑い, très chaud",
            "es": "(Okinawa) muy (= とても): でーじ暑い, hace muchísimo calor"},
    "そったなごど": {"en": "(Tōhoku) such things (= そんなこと)", "fr": "(Tōhoku) de telles choses (= そんなこと)",
               "es": "(Tōhoku) cosas así (= そんなこと)"},
    "じゃね": {"en": "(slang) isn't it? (= じゃない？): 休講じゃね？, isn't the class cancelled?",
              "fr": "(argot) non ? (= じゃない ?) : 休講じゃね ?, le cours n'est pas annulé ?",
              "es": "(jerga) ¿no? (= じゃない？): 休講じゃね？, ¿no se canceló la clase?"},
    "で_voiced_te": {"en": "(Tōhoku) = て, voiced: 見で, watching", "fr": "(Tōhoku) = て, sonorisé : 見で, en regardant",
                    "es": "(Tōhoku) = て, sonorizada: 見で, mirando"},
    "い_kai": {"en": "(after か, at the end) makes the question familiar: もういいかい？, ready yet?",
              "fr": "(après か, en fin de phrase) rend la question familière : もういいかい ?, tu es prêt ?",
              "es": "(tras か, al final) vuelve familiar la pregunta: もういいかい？, ¿ya estás listo?"},
    "たろ_yaro": {"en": "(Kansai) = てやろう (だろ after ん), after a verb's て: 帰ったろか, shall I just go home?",
                 "fr": "(Kansai) = てやろう (だろ après ん), après le て d'un verbe : 帰ったろか, et si je rentrais ?",
                 "es": "(Kansai) = てやろう (だろ tras ん), tras la forma て de un verbo: 帰ったろか, ¿y si me voy a casa?"},
    "けろ_kure": {"en": "(Tōhoku) = てくれ, please do it for me: 見ででけろ, watch it for me",
                 "fr": "(Tōhoku) = てくれ, fais-le pour moi : 見ででけろ, surveille-le pour moi",
                 "es": "(Tōhoku) = てくれ, hazlo por mí, por favor: 見ででけろ, vigílalo por mí"},
    "っから_kuru": {"en": "(spoken) = くるから: 行ってくっから, since I'm off (and will be back)",
                   "fr": "(parlé) = くるから : 行ってくっから, puisque j'y vais (et je reviens)",
                   "es": "(oral) = くるから: 行ってくっから, como me voy (y vuelvo)"},
    "れ_up": {"en": "(honorific) the respect of れる, said of what the other person does: ご希望されますか, would you like; 先生が書かれた, the teacher wrote",
             "fr": "(honorifique) le respect de れる, dit de ce que fait l'autre : ご希望されますか, souhaitez-vous ; 先生が書かれた, le professeur a écrit",
             "es": "(honorífico) el respeto de れる, dicho de lo que hace la otra persona: ご希望されますか, ¿desea?; 先生が書かれた, el profesor escribió"},
    "って_teyo": {"en": "(a lady's speech, of old) = て before よ: 百年早くってよ, it's a hundred years too soon",
                 "fr": "(parler de dame, d'autrefois) = て devant よ : 百年早くってよ, c'est cent ans trop tôt",
                 "es": "(habla de dama, de antaño) = て delante de よ: 百年早くってよ, es cien años demasiado pronto"},
    "っから": {"en": "from, since (= から, said with force): 昔っから, since way back",
              "fr": "depuis, de (= から, dit avec force) : 昔っから, depuis toujours",
              "es": "desde, de (= から, dicho con fuerza): 昔っから, desde siempre"},
    "やっべ": {"en": "(slang) oh no!, damn! (= やばい)", "fr": "(argot) oh non !, mince ! (= やばい)",
            "es": "(jerga) ¡ay, no!, ¡rayos! (= やばい)"},
    "いかん": {"en": "won't do, no good (= いけない, old or western speech)",
              "fr": "ça ne va pas, pas bien (= いけない, parler ancien ou de l'Ouest)",
              "es": "así no, no está bien (= いけない, habla antigua o del oeste de Japón)"},
    "あかん": {"en": "(Kansai) no good, mustn't (= だめ): しとったらあかん, you mustn't be doing that",
              "fr": "(Kansai) pas bien, il ne faut pas (= だめ) : しとったらあかん, tu ne dois pas faire ça",
              "es": "(Kansai) no está bien, no se debe (= だめ): しとったらあかん, no debes estar haciendo eso"},
    "べ": {"en": "(eastern and northern speech) surely, I think, let's (= だろう, よう)",
          "fr": "(parlers de l'Est et du Nord) sûrement, je pense, allons (= だろう, よう)",
          "es": "(habla del este y del norte) seguramente, creo, vamos a (= だろう, よう)"},
    "なして": {"en": "(north, Hokkaido) why? (= どうして)", "fr": "(Nord, Hokkaidō) pourquoi ? (= どうして)",
            "es": "(norte, Hokkaidō) ¿por qué? (= どうして)"},
    "っしゃ": {"en": "(Tōhoku) closes a question or a remark softly (≈ ね, よ)",
              "fr": "(Tōhoku) clôt doucement une question ou une remarque (≈ ね, よ)",
              "es": "(Tōhoku) cierra con suavidad una pregunta o un comentario (≈ ね, よ)"},
    "んだんだ": {"en": "(Tōhoku) that's right, yes yes (= そうだそうだ)", "fr": "(Tōhoku) c'est ça, oui oui (= そうだそうだ)",
             "es": "(Tōhoku) eso es, sí, sí (= そうだそうだ)"},
    "さ_ni": {"en": "(Tōhoku) to, toward (= に, へ): 孫さ会える, to meet the grandchild",
             "fr": "(Tōhoku) à, vers (= に, へ) : 孫さ会える, voir son petit-enfant",
             "es": "(Tōhoku) a, hacia (= に, へ): 孫さ会える, poder ver al nieto"},
    "けろ": {"en": "(Tōhoku) = くれ: 言ってけろ, tell me", "fr": "(Tōhoku) = くれ : 言ってけろ, dis-le-moi",
           "es": "(Tōhoku) = くれ: 言ってけろ, dímelo"},
    "からっ": {"en": "(辛い cut short, a cry) so spicy!", "fr": "(辛い écourté, une exclamation) que c'est épicé !",
            "es": "(辛い cortado, una exclamación) ¡qué picante!"},
    "い_dai": {"en": "(after だ, with a question word) asks warmly or gruffly: 何をお探しだい？, what are you after?",
              "fr": "(après だ, avec un mot interrogatif) demande avec chaleur ou rudesse : 何をお探しだい？, que cherchez-vous ?",
              "es": "(tras だ, con una palabra interrogativa) pregunta con calidez o con rudeza: 何をお探しだい？, ¿qué buscas?"},
    "は_te": {"en": "(after 〜て, then another doing) each time …: 確かめてはため息をつく, checks it again and again, sighing",
             "fr": "(après 〜て, puis une autre action) chaque fois que … : 確かめてはため息をつく, vérifier encore et encore en soupirant",
             "es": "(tras 〜て, y luego otra acción) cada vez que …: 確かめてはため息をつく, lo comprueba una y otra vez, suspirando"},
    "つった": {"en": "(rough) って言った said short: なんつった, what did you say?",
              "fr": "(familier, rude) って言った abrégé : なんつった, qu'est-ce que t'as dit ?",
              "es": "(brusco) って言った abreviado: なんつった, ¿qué dijiste?"},
    "中央線": {"en": "the Chūō Line (a railway line)", "fr": "la ligne Chūō (une ligne de chemin de fer)",
            "es": "la línea Chūō (una línea de ferrocarril)"},
    "中央道": {"en": "the Chūō Expressway (a motorway)", "fr": "l'autoroute Chūō",
            "es": "la autopista Chūō"},
    "かけ_piece": {"en": "(counter) a piece, a knob: 生姜1かけ, a knob of ginger; にんにく1かけ, a clove of garlic",
                  "fr": "(compteur) un morceau : 生姜1かけ, un morceau de gingembre ; にんにく1かけ, une gousse d'ail",
                  "es": "(contador) un trozo, un pedazo: 生姜1かけ, un trozo de jengibre; にんにく1かけ, un diente de ajo"},
    "おや": {"en": "oh?, well!: mild surprise", "fr": "tiens !, oh ? : une légère surprise",
           "es": "¿eh?, ¡vaya!: una ligera sorpresa"},
    "ちっ": {"en": "tch!: a click of the tongue, annoyance", "fr": "tss ! : un claquement de langue, l'agacement",
           "es": "¡tsk!: un chasquido de lengua, fastidio"},
    "むっと": {"en": "(of heat or a smell) stifling, stuffy; (of a person) offended, sulky",
              "fr": "(chaleur, odeur) étouffant, lourd ; (personne) vexé, renfrogné",
              "es": "(del calor o de un olor) sofocante, cargado; (de una persona) ofendido, malhumorado"},
    "アリ_ok": {"en": "(slang) acceptable, a fair option: 十分アリだ, it's quite OK",
               "fr": "(argot) acceptable, envisageable : 十分アリだ, ça se tient tout à fait",
               "es": "(jerga) aceptable, una opción válida: 十分アリだ, está perfectamente bien"},
    "ナシ_no": {"en": "(slang, beside アリ) not acceptable, out: アリかナシか, OK or not",
               "fr": "(argot, face à アリ) pas acceptable, exclu : アリかナシか, ça passe ou pas",
               "es": "(jerga, frente a アリ) inaceptable, descartado: アリかナシか, ¿aceptable o no?"},
    "おくれ": {"en": "(after 〜て, old or gentle) please … for me (= 〜てくれ): 運んでおくれ, carry it for me",
              "fr": "(après 〜て, ancien ou tendre) … pour moi, s'il te plaît (= 〜てくれ) : 運んでおくれ, porte-le pour moi",
              "es": "(tras 〜て, antiguo o afectuoso) … por mí, por favor (= 〜てくれ): 運んでおくれ, llévalo por mí"},
    "草_lol": {"en": "(net slang) lol: laughter, whose ｗｗｗ look like grass",
              "fr": "(argot du web) mdr : le rire, dont les ｗｗｗ ressemblent à de l'herbe",
              "es": "(jerga de internet) jajaja: la risa, cuyas ｗｗｗ parecen hierba"},
}

# The letters a laugh is typed with: www, ｗｗｗ.
_LAUGH = frozenset("wｗWＷ")


def _a_laugh(surface: str) -> bool:
    return len(surface) >= 2 and all(c in _LAUGH for c in surface)


def _a_laugh_said(surface: str) -> bool:
    """A laugh written out: ふっふっふ, ははは, えへへ, うふふ (plan 272) --
    one sound said over, after one vowel at most."""
    s = "".join(c for c in surface if c not in "っッーー〜～")
    if s[:1] in ("え", "う", "あ", "い", "お") and len(s) >= 3:
        s = s[1:]
    return len(s) >= 2 and len(set(s)) == 1 and s[0] in "ふはへひくほ"


# The な-adjectives of manner said with と (analysis.TO_MANNER).
# The verbs that take what a thing is felt, thought or held as before
# their と (plan 306): それを当然と感じる, 当然と思う.
_REGARDED_AS = frozenset({"感じる", "思う", "考える", "見なす", "見做す", "受け止める", "信じる", "認める", "判断",
                          "捉える", "とらえる"})
_TO_MANNER = frozenset({"意外", "案外", "平然", "漠然", "毅然", "呆然", "唖然", "悠然", "颯爽", "歴然", "断然",
                          "公然", "決然", "整然", "雑然", "騒然", "愕然", "泰然", "超然", "敢然", "漫然", "黙然",
                          "茫然", "憤然", "釈然", "厳然", "粛然", "猛然", "忽然"})


def _from_not_than(morphemes, i: int) -> bool:
    from study.card_lookup import _from_not_than as from_not_than

    return from_not_than(morphemes, i)


# The states お忙しいところ, お疲れのところ say a request is made in.
_BUSY = frozenset({"忙しい", "お忙しい", "疲れ", "お疲れ", "急ぎ", "お急ぎ", "休み", "お休み", "取り込み", "お取り込み"})


# What ところ says "the truth of it" after (plan 272): 正直なところ, 実のところ.
_TRUTH = frozenset({"正直", "実", "本当", "ほんとう", "ほんと"})


def truth_tokoro(morphemes, i: int) -> bool:
    """Whether morphemes[i] is the ところ of 正直なところ, 実のところ,
    本当のところ -- "the truth of the matter", no "place" (plan 272)."""
    if morphemes[i].surface not in ("ところ", "所") or i < 2:
        return False
    return morphemes[i - 1].surface in ("な", "の") and morphemes[i - 2].surface in _TRUTH


def answering_yes(morphemes, i: int) -> bool:
    """Whether morphemes[i] is the ああ that answers a question just
    asked (plan 272): 「まだ起きてる？」「ああ、なんか眠れなくて」 is
    "yeah", no "alas"."""
    m = morphemes[i]
    if m.pos != "interjection" or m.surface not in ("ああ", "あぁ", "あー"):
        return False
    k = i - 1
    while k >= 0 and morphemes[k].surface in ("「", "」", "『", "』"):
        k -= 1
    return k >= 0 and morphemes[k].surface in ("？", "?")


def no_card_here(morphemes, i: int) -> bool:
    """Whether morphemes[i] is a word a set phrase or the talk around it
    says, which its card would mislead on (plan 272): お忙しいところ,
    正直なところ, ああ answering."""
    return busy_tokoro(morphemes, i) or truth_tokoro(morphemes, i) or answering_yes(morphemes, i) \
        or (morphemes[i].surface == "こと" and _plan_363(morphemes, i) == "こと_rule")   # 走らないこと。 (plan 363)


def busy_tokoro(morphemes, i: int) -> bool:
    """Whether morphemes[i] is the ところ of お忙しいところ, "at a time
    when you are busy" (plan 272), no "place"."""
    if morphemes[i].surface not in ("ところ", "所") or i == 0:
        return False
    k = i - 1
    if morphemes[k].surface == "の" and k > 0:
        k -= 1
    return morphemes[k].lemma in _BUSY or morphemes[k].surface in _BUSY


def _a_sound_word(surface: str, pos: str = "adverb") -> bool:
    """Whether `surface` is shaped as a sound or manner word no
    dictionary has (plan 272): cut short (バキッ), drawn out to its ン
    (ガシャーン, ドーン), one letter said over and over (ゴゴゴ), or two
    letters and り in katakana (ペコリ)."""
    kana = surface and all("\u3041" <= c <= "\u30fc" for c in surface)
    if not kana or len(surface) < 3:
        return False
    if surface[-1] in "ッっ" or (surface.endswith("ッと") and pos == "adverb"
                                  and all("\u30a1" <= c <= "\u30fc" for c in surface[:-1])):
        return True                     # (ガッと, its と held, plan 272)
    if surface.endswith(("ーン", "ーん")):
        return pos in ("adverb", "interjection")
    if len(set(surface)) == 1:
        return True
    if len(surface) in (4, 6) and surface[:len(surface) // 2] == surface[len(surface) // 2:] \
            and pos in ("adverb", "noun", "other", "interjection"):
        return True                     # ぴちゃぴちゃ, ぽかぽか: said twice (plan 272)
    if len(surface) == 4 and surface.endswith(("りん", "リン", "るん", "ルン")) and pos == "adverb":
        return True                     # くるりん, ころりん, ぷるるん (plan 272)
    return len(surface) == 3 and surface[-1] == "リ" and all("\u30a1" <= c <= "\u30fc" for c in surface)


def _rest_at(morphemes, i: int):
    """(index, morpheme) for what follows morphemes[i]."""
    return [(k, morphemes[k]) for k in range(i + 1, len(morphemes))]


def laughter_typed(morphemes, i: int) -> bool:
    """Whether morphemes[i] is a laugh typed after what is said (plan
    272): 笑 or 草 that ends the line (知ってんの笑, 後ろの猫があくびしてて
    草), or ｗｗｗ."""
    m = morphemes[i]
    if _a_laugh(m.surface):
        return True
    if m.surface not in ("笑", "草") or i == 0:
        return False
    after = morphemes[i + 1:]
    if not all(u.pos == "symbol" or _a_laugh(u.surface) for u in after):
        return False
    prev = morphemes[i - 1]
    if m.surface == "笑":
        return prev.pos != "symbol" or prev.surface in "？！?!"
    # 草 after a word that is no noun's (庭の草, 庭に草): で草, は草,
    # さすがに草, してて草.
    return (prev.surface in ("で", "は", "も") and prev.pos == "particle") or prev.conjunctive \
        or (prev.surface == "に" and i >= 2 and morphemes[i - 2].surface == "さすが")


def net_laughter(morphemes, i: int) -> bool:
    """Whether morphemes[i] is the 草 of net slang, "lol" (plan 272): one
    a typed laugh follows (それはさすがに草www), or 生える or 不可避 (草生える,
    草不可避) -- never the grass of 庭の草. The card is then no word of
    the sentence."""
    if morphemes[i].surface not in ("草", "くさ", "笑"):
        return False
    if laughter_typed(morphemes, i):
        return True
    nxt = morphemes[i + 1] if i + 1 < len(morphemes) else None
    return morphemes[i].surface != "笑" and nxt is not None and (
        _a_laugh(nxt.surface) or nxt.lemma in ("生える", "はえる") or nxt.surface.startswith("不可避"))

# What the adverb each noun makes with に says (plan 272), for the gloss.
_ADVERBS = {
    "本当": ("really, truly", "vraiment", "realmente, de verdad"), "ほんとう": ("really, truly", "vraiment", "realmente, de verdad"),
    "ほんと": ("really", "vraiment", "de verdad"), "本と": ("really", "vraiment", "de verdad"),
    "一緒": ("together", "ensemble", "juntos"), "いっしょ": ("together", "ensemble", "juntos"),
    "特": ("especially", "surtout", "especialmente"), "とく": ("especially", "surtout", "especialmente"),
    "主": ("mainly", "principalement", "principalmente"), "おも": ("mainly", "principalement", "principalmente"),
    "互い": ("each other", "l'un l'autre", "mutuamente"), "お互い": ("each other", "l'un l'autre", "mutuamente"),
    "別": ("separately, apart", "séparément, à part", "por separado, aparte"),
    "たがい": ("each other", "l'un l'autre", "mutuamente"), "同時": ("at the same time", "en même temps", "al mismo tiempo"),
    "一斉": ("all at once", "tous en même temps", "todos a la vez"), "交互": ("in turns", "en alternance", "de forma alterna"),
    "一度": ("at one time", "en une seule fois", "de una sola vez"), "いちど": ("at one time", "en une seule fois", "de una sola vez"),
    "一気": ("in one go", "d'un seul coup", "de un tirón"), "一遍": ("all at once", "d'un coup", "de golpe"),
    "順番": ("in turn", "à tour de rôle", "por turnos"), "次第": ("gradually", "peu à peu", "poco a poco"),
    "ついで": ("while at it", "au passage", "de paso"), "代わり": ("instead", "à la place", "en su lugar"),
    "先": ("first, ahead", "d'abord, en avance", "primero, por adelantado"), "さき": ("first, ahead", "d'abord, en avance", "primero, por adelantado"),
    # (plan 272)
    "絶対": ("absolutely, without fail", "absolument, à coup sûr", "absolutamente, sin falta"),
    "ぜったい": ("absolutely, without fail", "absolument, à coup sûr", "absolutamente, sin falta"),
    "誠": ("truly, sincerely", "sincèrement, vraiment", "verdaderamente, sinceramente"), "まこと": ("truly, sincerely", "sincèrement, vraiment", "verdaderamente, sinceramente"),
    "実際": ("actually, in fact", "en fait, réellement", "realmente, de hecho"), "じっさい": ("actually, in fact", "en fait, réellement", "realmente, de hecho"),
    "逆": ("conversely, the other way round", "à l'inverse", "al contrario, al revés"), "ぎゃく": ("conversely, the other way round", "à l'inverse", "al contrario, al revés"),
    "同様": ("likewise, in the same way", "de même", "igualmente, del mismo modo"), "どうよう": ("likewise, in the same way", "de même", "igualmente, del mismo modo"),
    "直接": ("directly", "directement", "directamente"), "ちょくせつ": ("directly", "directement", "directamente"),
    "偶然": ("by chance", "par hasard", "por casualidad"), "ぐうぜん": ("by chance", "par hasard", "por casualidad"),
}


def gives_a_reason(morphemes, i: int) -> bool:
    """Whether morphemes[i] is the もん that closes a sentence on its
    reason (言わないもん, "I won't say, so there"), which UniDic reads as
    もの, "thing": the card is then no word of the sentence."""
    m = morphemes[i]
    return m.surface == "もん" and _after_a_predicate(morphemes, i) and closes_sentence(morphemes, i)


def _raised(morphemes, i: int) -> bool:
    from study import grammar_detect
    return grammar_detect._said_up(morphemes, i)


def _done_by_someone(morphemes, i: int) -> bool:
    """Whether a doer and its に stand in the clause before morphemes[i]
    (祖母にお説教された): the passive's, no honorific."""
    from study import grammar_detect
    return grammar_detect._suffered_by(morphemes, i)


# What one asks of a word, whose なんて is なにと (plan 272): なんて読むの.
_QUOTING = frozenset({"言う", "いう", "読む", "よむ", "書く", "かく", "呼ぶ", "よぶ", "聞こえる", "きこえる", "聞く",
                      "きく", "答える", "こたえる", "訳す", "やくす", "名乗る", "なのる", "発音", "説明", "伝える",
                      "つたえる", "返事", "返す", "かえす", "謝る", "あやまる"})
# A question word, or the west's own ending, before a closing と (plan 272).
_ASKING = frozenset({"どこ", "何処", "何", "なに", "なん", "なんで", "何で", "いつ", "誰", "だれ", "どう", "どげん",
                     "なし", "どれ", "どっち", "どんな", "いくら", "なぜ", "どうして"})


def _a_hakata_question(morphemes, i: int) -> bool:
    """と closing a question in Hakata speech (= の？): after a verb, or
    the west's おる／よる／とる, before ？, with the west's ending or a
    question word in its clause -- a standard と？ is a conditional
    left hanging (ここを押すと？)."""
    prev = morphemes[i - 1]
    if i + 1 >= len(morphemes) or morphemes[i + 1].surface not in ("？", "?") \
            or prev.pos not in ("verb", "auxiliary"):
        return False
    if prev.surface in ("おる", "よる", "とる", "ちょる", "よー") or prev.lemma in ("居る",) and prev.surface == "おる":
        return True
    if prev.pos == "auxiliary":
        return False
    k = i - 1
    while k >= 0 and not (morphemes[k].pos == "symbol" and morphemes[k].surface not in ("？", "?")):
        if morphemes[k].surface in _ASKING or morphemes[k].lemma in ("何処", "何"):
            return True
        k -= 1
    return False


# What judges an option, whose アリ is "fair" (plan 272): 十分アリ, それも
# アリ, この案、アリだと思う -- never the ant, あ、アリだ！
_JUDGING = frozenset({"全然", "十分", "じゅうぶん", "普通", "普通に", "ナシ", "なし", "無し", "案", "アイデア", "考え",
                      "選択", "選択肢", "作戦", "方法", "手", "やり方", "全然あり", "結構", "割と", "意外と", "意外に"})


def fair_option(morphemes, i: int) -> bool:
    """Whether the アリ at i is the slang "acceptable": before the copula
    in a judging frame, or in アリかナシか."""
    nxt = morphemes[i + 1] if i + 1 < len(morphemes) else None
    if nxt is not None and nxt.surface == "か" and any(t.surface in ("ナシ", "なし") for t in morphemes[i + 1:]):
        return True
    return nxt is not None and _is_copula_token(nxt) and _a_judgement(morphemes, i)


def _none_beside_ari(morphemes, i: int) -> bool:
    """Whether the ナシ at i answers an アリ, "acceptable": its "out"."""
    return any(t.surface == "アリ" and fair_option(morphemes, k) for k, t in enumerate(morphemes) if k != i)


def all_one_can(tokens, k) -> bool:
    """The だけ between a verb and itself: 寝るだけ寝る, "sleep one's fill",
    やるだけやってみる -- never "only" (plan 364)."""
    if not 0 < k < len(tokens) - 1 or tokens[k].surface != "だけ":
        return False
    before, after = tokens[k - 1], tokens[k + 1]
    return before.pos == after.pos == "verb" and before.lemma == after.lemma


def as_many_as(morphemes, i: int) -> bool:
    """Whether the だけ at i is "as many as": after a 数 something counts
    (星の数だけ, 失敗した数だけ), with what there is or becomes after it
    -- never 数だけ見ても or 数だけは多い, "only the number" (plan 272)."""
    if i < 2 or morphemes[i - 1].surface != "数":
        return False
    before = morphemes[i - 2]
    if not (before.surface == "の" or before.pos in ("verb", "auxiliary", "adjective")):
        return False
    nxt = morphemes[i + 1] if i + 1 < len(morphemes) else None
    return nxt is not None and not (nxt.pos == "particle" and nxt.surface in ("は", "を", "も", "で", "が", "に", "の"))


def _a_judgement(morphemes, i: int) -> bool:
    prev = morphemes[i - 1] if i > 0 else None
    if prev is not None and prev.surface == "も" and prev.pos == "particle":
        return True                    # それもアリ
    if any(t.surface in _JUDGING for t in morphemes if t is not morphemes[i]):
        return True
    return any(t.surface == "と" and t.pos == "particle" and k + 1 < len(morphemes)
               and morphemes[k + 1].lemma in ("思う", "おもう") for k, t in enumerate(morphemes[i + 1:i + 5], i + 1))


# What is enough, after which an amount's で is "being this much" (plan
# 272): あとちょっとでいい.
_ENOUGH = frozenset({"いい", "良い", "よい", "十分", "じゅうぶん", "大丈夫", "結構", "足りる", "たりる", "OK", "ＯＫ",
                     "構う", "かまう", "済む", "すむ", "間に合う", "まにあう"})


def _almost_at(morphemes, i: int) -> bool:
    """Whether the で at i is "almost": after もう／あと and a little
    (少し, すこし, ちょっと, 一歩, ちょっとだけ), and not before what is
    enough."""
    if i < 2:
        return False
    k = i - 1
    if morphemes[k].surface == "だけ":
        k -= 1
    if morphemes[k].surface in ("少し", "すこし", "ちょっと", "ちょい"):
        k -= 1
    elif morphemes[k].surface in ("歩", "息") and k >= 1 and morphemes[k - 1].surface in ("一", "ひと"):
        k -= 2                         # あと一歩で
    elif morphemes[k].surface in ("一歩", "ひと息", "一息"):
        k -= 1
    else:
        return False
    if k < 0 or morphemes[k].surface not in ("もう", "あと", "後"):
        return False
    nxt = morphemes[i + 1] if i + 1 < len(morphemes) else None
    return nxt is None or not (nxt.surface in _ENOUGH or nxt.lemma in _ENOUGH)


def gloss(morphemes, i: int) -> dict | None:
    """The gloss of morphemes[i], a word of speech with no card and no
    point, or None."""
    said = _line_or_key(morphemes, i)
    return dict(_GLOSSES[said]) if isinstance(said, str) else said


def key_at(morphemes, i: int) -> str | None:
    """Which use of itself morphemes[i] is, by its gloss's name, or None:
    what grammar_detect asks for the endings of speech that have a lesson
    (〜の（文末）, 〜って, 〜もん, plan 363), so the two never disagree."""
    said = _line_or_key(morphemes, i)
    return said if isinstance(said, str) else None


def _line_or_key(morphemes, i: int) -> str | dict | None:
    """The name of morphemes[i]'s gloss, or the line itself where it is
    made for the word (にこにこに), or None."""
    m = morphemes[i]
    base = _base(m.surface)
    key = None
    if m.pos == "auxiliary" and m.lemma == "ず" and m.surface == "ん" and i > 0 \
            and morphemes[i - 1].pos in ("verb", "auxiliary") and morphemes[i - 1].cform.startswith(("終止形", "連体形")):
        key = "ん_no"                       # なんぼするん？ (plan 272)
    elif m.pos == "auxiliary" and m.lemma == "ず" and m.surface in ("ん", "ぬ", "ず"):
        key = m.surface
    elif m.pos == "particle" and m.surface == "ん" and i > 0 and morphemes[i - 1].surface == "なら":
        key = "ん"                          # 聞き捨てならん: ならない (plan 272)
    elif m.pos == "adverb" and m.surface in ("マジで", "まじで"):
        key = "まじで"
    elif m.pos == "conjunction" and m.surface in ("てか", "ってか"):
        key = "てか"
    elif m.surface in ("やん", "やんか") and m.pos == "particle":
        key = "やん"                        # (Kansai, plan 272)
    elif m.pos == "auxiliary" and m.lemma == "よる":
        key = "よる_progressive"            # なにしよるん (plan 272)
    elif m.surface == "かて" and m.pos == "particle":
        key = "かて"
    elif m.surface == "もうた":
        key = "もうた"                       # 決まってもうた
    elif m.surface == "ん" and m.pos == "particle" and i + 1 < len(morphemes) and morphemes[i + 1].surface == "や" \
            and i > 0 and morphemes[i - 1].pos in ("verb", "auxiliary", "adjective", "noun"):
        key = "ん_no"                        # もうたんやし: んだ (plan 272)
    elif m.surface == "ちゃう" and _kansai_chau(morphemes, i):
        key = "ちゃう"                       # ちゃうちゃう, 犬ちゃうねん
    elif m.surface == "あかん":
        key = "あかん"
    elif m.surface in ("あんた", "アンタ"):
        key = "あんた"                       # (plan 272)
    elif m.surface == "って" and i >= 2 and morphemes[i - 1].pos == "noun" \
            and morphemes[i - 1].surface == morphemes[i - 2].surface:
        key = "って_repeated"                # 仕事仕事って (plan 272)
    elif m.surface in ("おーっほっほ", "うおおおっ") or m.surface == "わい" and m.pos != "verb":
        key = m.surface                      # (plan 272)
    elif _a_laugh_written(m.surface):
        key = "laugh"                        # ふぉっふぉっふぉ (plan 272)
    elif attacked(morphemes, i):
        key = "かかる_attack"                # かかってこい (plan 272)
    elif m.surface == "サヨナラ" and _a_ball_game(morphemes):
        key = "サヨナラ_baseball"            # 押し出しのフォアボールでサヨナラ！ (plan 272)
    elif m.surface in ("ちゃ", "じゃ") and i > 0 and morphemes[i - 1].pos in ("verb", "auxiliary") \
            and i + 1 < len(morphemes) and (morphemes[i + 1].surface in (
                "だめ", "ダメ", "駄目", "いけ", "いかん", "あかん", "なら", "困る", "やだ", "いや", "嫌")
                or (morphemes[i + 1].surface == "や" and morphemes[i + 1].lemma == "嫌")):
        key = "ちゃ_tewa"                    # さわっちゃだめ (plan 272)
    elif m.surface in ("ちゃ", "じゃ") and i > 0 and morphemes[i - 1].pos in ("verb", "auxiliary") \
            and morphemes[i - 1].cform.startswith("連用形") and (i + 1 >= len(morphemes) or morphemes[i + 1].pos == "symbol"):
        key = "ちゃ_tewa"                    # 下の名前で呼んじゃ。: the だめ is left unsaid (plan 363)
    elif m.surface in ("れ", "れる") and m.pos == "auxiliary" and i >= 3 and morphemes[i - 1].surface == "さ" \
            and morphemes[i - 2].pos == "noun" and morphemes[i - 3].surface in ("ご", "お", "御") \
            and not _done_by_someone(morphemes, i):
        key = "れ_up"                        # ご希望されますか, ご参加される方 -- never 祖母にお説教
        # された, the passive (plan 272)
    elif m.surface in ("れ", "れる", "られ", "られる") and m.pos == "auxiliary" and i > 0 and _raised(morphemes, i):
        key = "れ_up"                        # 来館された方, 先生が本を書かれた, どうされますか (plan 306)
    elif m.surface == "って" and i > 0 and morphemes[i - 1].pos == "adjective" and morphemes[i - 1].surface.endswith("く") \
            and i + 1 < len(morphemes) and morphemes[i + 1].surface in ("よ", "ね"):
        key = "って_teyo"                    # 百年早くってよ (plan 272)
    elif m.surface in ("お", "おっ") and m.pos == "interjection" and i + 1 < len(morphemes) \
            and morphemes[i + 1].pos == "symbol":
        key = "お_oh"                        # お、来たか (plan 272)
    elif m.surface == "っから" and i > 0 and morphemes[i - 1].surface in ("てく", "く", "でく"):
        key = "っから_kuru"                  # 行ってくっから (plan 272)
    elif m.surface in ("っから", "やっべ", "やっべえ", "いかん", "おみゃーさん", "なんくるない", "でーじ", "そったなごど", "じゃね"):
        key = {"やっべえ": "やっべ"}.get(m.surface, m.surface)   # (plan 272)
    elif m.lemma == "はる" and m.pos == "auxiliary" and i > 0 and (
            morphemes[i - 1].pos == "verb" or morphemes[i - 1].conjunctive):   # (来てはる, plan 363)
        key = "はる"                         # 弾かはります, しはって (plan 272)
    elif m.surface == "とも" and m.pos == "particle" and i > 0 and morphemes[i - 1].cform.startswith("意志推量形"):
        key = "とも_even"                    # 抗おうとも: "even if" (plan 272)
    elif m.surface == "やす" and m.pos == "auxiliary" and m.lemma == "やす" and i > 0 and (
            morphemes[i - 1].surface in ("おいで", "お越し", "おこし") or morphemes[i - 1].pos == "verb"):
        key = "やす"                         # おいでやす (plan 272)
    elif m.surface == "よう" and m.pos == "adverb" and m.lemma == "良く":
        key = "よう_yoku"                    # 毎日よう (plan 272)
    elif m.surface == "えらい" and _a_kansai_very(morphemes, i):
        key = "えらい_very"                  # えらい上手に (plan 272)
    elif m.surface == "でら" and i + 1 < len(morphemes) and morphemes[i + 1].pos in ("adjective", "other", "verb"):
        key = "でら"                         # でら旨い (plan 272)
    elif m.surface in ("てえ", "てぇ") and i + 1 < len(morphemes) and morphemes[i + 1].surface == "や":
        key = "てえ_ask"                     # 教えてえや (plan 272)
    elif m.surface == "や" and m.pos == "particle" and i > 0 and (morphemes[i - 1].surface in ("てえ", "てぇ")
                                                               or morphemes[i - 1].cform.startswith("命令形")) \
            and closes_sentence(morphemes, i):
        key = "や_urge"                      # 教えてえや (plan 272)
    elif m.surface == "で" and i > 0 and (morphemes[i - 1].pos == "verb" or (
            morphemes[i - 1].pos == "adjective" and m.lemma == "で" and not m.conjunctive)) \
            and morphemes[i - 1].cform.startswith("終止形") and closes_sentence(morphemes, i):
        key = "で_kansai_verb"               # 寝るで, 安ないで (plan 272)
    elif m.surface in ("やあ", "やぁ") and m.pos == "auxiliary" and i > 0 and morphemes[i - 1].pos == "verb" \
            and morphemes[i - 1].cform.startswith("連用形") and (i + 1 >= len(morphemes) or morphemes[i + 1].pos in (
                "symbol", "particle")):
        key = "やあ_nagoya"                  # 食べてみやあ, はよ行きやあ (plan 272)
    elif m.surface == "おる" and m.pos == "verb" and m.lemma == "居る" and i > 0 and morphemes[i - 1].pos in ("pronoun", "noun"):
        key = "おる_west"                    # どこおると (plan 272)
    elif m.surface == "と" and m.pos == "particle" and i > 0 and _a_hakata_question(morphemes, i):
        key = "と_hakata"                    # どこおると？, 何しよると？ -- never ここを押すと？,
        # "and if I press here?" (plan 272)
    elif m.surface == "とう" and m.pos == "auxiliary" and i > 0 and morphemes[i - 1].pos == "verb" \
            and morphemes[i - 1].cform.startswith("連用形"):
        key = "とう_hakata"                  # 着いとう (plan 272)
    elif m.surface == "で" and m.lemma == "て" and i > 0 and morphemes[i - 1].lemma in ("見る",) \
            and morphemes[i - 1].surface == "見" and i + 1 < len(morphemes) and morphemes[i + 1].lemma == "けろ":
        key = "で_voiced_te"                 # 見ででけろ (plan 272)
    elif m.surface == "い" and m.pos == "particle" and i > 0 and morphemes[i - 1].surface == "か" \
            and morphemes[i - 1].pos == "particle" and closes_sentence(morphemes, i):
        key = "い_kai"                       # もういいかい？ (plan 272)
    elif m.lemma == "たろ" and m.pos == "auxiliary":
        key = "たろ_yaro"                    # 帰ったろか (plan 272)
    elif m.lemma == "けろ" and m.pos == "auxiliary":
        key = "けろ_kure"                    # 見ででけろ (plan 272)
    elif m.surface == "べ" and m.pos == "particle" and closes_sentence(morphemes, i):
        key = "べ"                           # そう思うべ, 楽しみだべ
    elif m.surface in ("なして", "っしゃ", "んだんだ"):
        key = m.surface
    elif m.surface == "さ" and m.pos in ("particle", "suffix") and i > 0 and morphemes[i - 1].pos in ("noun", "pronoun") \
            and i + 1 < len(morphemes) and morphemes[i + 1].pos == "verb":
        key = "さ_ni"                        # 孫さ会える
    elif m.surface == "てけろ":
        key = "けろ"
    elif m.surface == "で" and m.pos == "particle" and i > 0 and _kansai_yo(morphemes, i):
        key = "で_yo"                        # 千円やで, あかんで
    elif busy_tokoro(morphemes, i):
        key = "ところ_while"
    elif truth_tokoro(morphemes, i):
        key = "ところ_truth"
    elif answering_yes(morphemes, i):
        key = "ああ_yes"
    elif m.pos == "particle" and m.surface == "だけ" and all_one_can(morphemes, i):
        key = "だけ_all_one_can"             # 寝るだけ寝る, やるだけやってみる (plan 364)
    elif m.pos == "particle" and m.surface == "だけ" and as_many_as(morphemes, i):
        key = "だけ_as_many"
    elif m.pos == "particle" and m.surface == "より" and _from_not_than(morphemes, i):
        key = "より_from"
    elif m.pos == "particle" and m.surface == "にて":
        key = "にて"
    elif m.lemma == "御座る" or m.surface in ("ござる", "ござら", "ござり", "ござれ"):
        key = "ござる"                      # (old speech, plan 272)
    elif m.surface == "それがし" and m.pos == "pronoun":
        key = "それがし"
    elif m.pos == "particle" and m.surface == "や" and i > 0 and morphemes[i - 1].surface in ("必ず", "いざ"):
        key = "や_surely"
    elif m.surface == "笑" and laughter_typed(morphemes, i):
        key = "笑"
    elif m.surface in ("けえ", "けん", "がね", "っちゃ", "っぺ", "てちょう", "てけらいん", "らん", "てん", "どこう", "んで",
                       "のん") and m.pos in ("particle", "auxiliary", "suffix") and m.lemma != "られる":
        key = m.surface                     # (dialect and speech, plan 272)
    elif (said := _plan_363(morphemes, i)) is not None:
        key = said
    elif _because_said_short(morphemes, i) or (m.surface == "で" and i > 0 and _because_said_short(morphemes, i - 1)):
        key = "んで"                        # 来てたんで助かった (plan 363)
    elif m.surface in ("せや", "そや") and _opens(morphemes, i):
        key = "せや"                        # せやな, せやけど (plan 363)
    elif m.surface == "かいな" and not _an_arm(morphemes, i):
        key = "かいな"
    elif m.surface in ("なーんだ", "へへっ", "じゃけえ", "どえりゃあ", "いぎなり",
                       "おばんです", "ずんだ", "わしゃ") and m.pos in ("noun", "interjection", "adverb", "conjunction",
                                                                    "pronoun"):
        key = m.surface                     # (slang and dialect, plan 272)
    elif m.lemma in ("じゃけえ", "てちょう"):
        key = m.lemma                       # ほいじゃけえ; 持ってちょう
    elif m.surface in ("て", "で") and m.conjunctive and i + 1 < len(morphemes) and morphemes[i + 1].lemma in ("見せる", "みせる"):
        key = "て_miseru"                    # 果たしてみせよう (plan 272)
    elif m.surface == "て" and m.pos == "particle" and i >= 1 and morphemes[i - 1].surface in ("なん", "何") \
            and i + 1 < len(morphemes) and morphemes[i + 1].lemma in _QUOTING:
        key = "て_quote"                     # なんていうか, 何て読むの (plan 272)
    elif m.surface == "て" and m.pos == "particle" and i >= 3 and morphemes[i - 1].lemma == "為る" \
            and morphemes[i - 1].surface == "し" and morphemes[i - 2].surface == "と" and morphemes[i - 2].pos == "particle" \
            and morphemes[i - 3].pos in ("verb", "auxiliary") and morphemes[i - 3].cform.startswith(("終止形", "連体形")):
        key = "て_toshite"                   # だまし取ったとして、逮捕 (plan 272)
    elif m.surface in ("中央線", "中央道") and m.proper:
        key = m.surface                      # (plan 272)
    elif m.surface in ("からっ", "辛っ") and i + 1 < len(morphemes) and morphemes[i + 1].pos == "symbol":
        key = "からっ"                       # うわ、からっ！ (plan 272)
    elif m.surface == "い" and m.pos == "particle" and i > 0 and morphemes[i - 1].surface == "だ" \
            and closes_sentence(morphemes, i):
        key = "い_dai"                       # 何をお探しだい？ (plan 272)
    elif m.surface == "は" and m.pos == "particle" and i > 0 and morphemes[i - 1].conjunctive \
            and morphemes[i - 1].surface in ("て", "で") and not _negative_ahead(morphemes, i) \
            and i + 1 < len(morphemes) and morphemes[i + 1].pos in ("noun", "verb") \
            and morphemes[i + 1].surface not in ("だめ", "駄目", "ダメ", "いや", "嫌"):
        key = "は_te"                        # 確かめては ため息ついた (plan 272)
    elif m.surface.startswith("つっ") and m.lemma == "つう":
        key = "つった"                       # なんつった (plan 272)
    elif m.surface == "かけ" and i > 0 and _numeral_like(morphemes[i - 1].surface):
        key = "かけ_piece"                   # 生姜1かけ (plan 272)
    elif m.surface == "と" and m.pos == "particle" and i > 0 and morphemes[i - 1].pos == "verb" \
            and morphemes[i - 1].cform.startswith("連用形") \
            and i + 1 < len(morphemes) and morphemes[i + 1].lemma in ("成る", "なる"):
        key = "と_naru"                      # 切り離しとなります: a verb's stem as a noun (plan 272)
    elif m.surface in ("おや", "おやおや", "ちっ") and _opens(morphemes, i):
        key = "おや" if m.surface.startswith("おや") else "ちっ"   # (plan 272)
    elif m.surface == "むっと" and m.pos == "adverb":
        key = "むっと"
    elif m.surface == "ナシ" and _none_beside_ari(morphemes, i):
        key = "ナシ_no"                      # アリかナシか (plan 272)
    elif m.surface == "アリ" and fair_option(morphemes, i):
        key = "アリ_ok"                      # 十分アリだと思う -- never あ、アリだ！, an ant (plan 272)
    elif m.surface == "おくれ" and m.pos == "verb" and i > 0 and morphemes[i - 1].surface in ("て", "で") \
            and morphemes[i - 1].conjunctive:
        key = "おくれ"                       # 運んでおくれ (plan 272)
    elif m.surface.startswith("ウケ") and m.pos == "verb":
        key = "ウケる"
    elif m.surface == "ワン" and i + 1 < len(morphemes) and morphemes[i + 1].start == m.end \
            and any("\u30a1" <= c <= "\u30fa" for c in morphemes[i + 1].surface):
        key = "ワン_one"
    elif m.pos == "auxiliary" and m.lemma == "とる":
        key = "とる"
    elif m.pos == "particle" and m.surface == "じゃ" and i > 0 and morphemes[i - 1].pos in ("noun", "pronoun") \
            and (i + 1 >= len(morphemes) or morphemes[i + 1].surface in "。！!" or morphemes[i + 1].surface == "わい" or (
                morphemes[i + 1].surface in ("、", "，") and i + 2 < len(morphemes)
                and morphemes[i + 2].surface == morphemes[i - 1].surface)):
        key = "じゃ_da"                     # まずは飯じゃ、飯！ (plan 272), never おにぎりじゃ、どっち
    elif m.pos == "particle" and m.surface == "に" and i > 0 and morphemes[i - 1].pos == "adverb" \
            and morphemes[i - 1].surface not in ("ちょう", "すぐ", "まさ", "非常", "特", "主"):
        key = "に_sound"                    # べこべこに, さすがに (plan 272)
    elif m.pos == "particle" and m.surface == "は" and i > 0 and morphemes[i - 1].pos == "adjective" \
            and morphemes[i - 1].surface.endswith("く"):
        key = "は_after_ku"                 # 正しくは (plan 272)
    elif m.pos == "auxiliary" and m.surface == "で" and i > 0 and morphemes[i - 1].surface == "まま" \
            and i + 1 < len(morphemes) and morphemes[i + 1].lemma in ("居る", "いる"):
        key = "で_mama"
    elif m.pos == "particle" and m.surface == "ながら" and i > 0 and morphemes[i - 1].pos in ("noun", "other", "adjective") \
            and not morphemes[i - 1].cform.startswith("連用形"):
        key = "ながら_though"               # 誠に勝手ながら (plan 272)
    elif m.pos == "particle" and m.surface == "と" and i > 0 and i + 1 < len(morphemes) \
            and (morphemes[i - 1].pos == "noun"
                 # (...or a limit: 正午までとさせていただきます, plan 314)
                 or (morphemes[i - 1].pos == "particle" and morphemes[i - 1].surface in ("まで", "から", "限り", "のみ"))) \
            and morphemes[i + 1].lemma in ("為る", "する"):
        key = "と_as"                       # 休業とさせていただきます, ものとする (plan 272)
    elif m.lemma == "やがる" and m.pos == "auxiliary":
        key = "やがる"
    elif m.pos == "particle" and m.surface == "で" and _almost_at(morphemes, i):
        key = "で_almost"                   # もう少しで勝てた, あと一歩で -- never あとちょっとで
    elif m.surface == "で" and (m.pos == "particle" or (m.pos == "auxiliary" and m.lemma == "だ")) \
            and not m.conjunctive and i > 0 and morphemes[i - 1].pos in ("adverb", "noun", "pronoun", "other") \
            and i + 1 < len(morphemes) and (morphemes[i + 1].surface in _ENOUGH or morphemes[i + 1].lemma in _ENOUGH) \
            and morphemes[i + 1].pos in ("adjective", "verb", "other", "noun"):
        key = "で_enough"                   # 少しでいい, ゆっくりでいい, あとちょっとでいい (plan 314)
        # いい, "a little is enough" (plan 272)
    elif m.pos == "auxiliary" and m.lemma == "や" and m.surface == "やっ" and i + 1 < len(morphemes) \
            and morphemes[i + 1].lemma == "た" and not (i > 0 and morphemes[i - 1].pos == "verb"):
        key = "や_was"                      # 泣き虫やった, 休みやったら (plan 306)
    elif m.pos == "auxiliary" and m.lemma == "や" and m.surface in ("やろ", "やろう") and m.cform.startswith("意志推量形"):
        key = "やろ"                        # ちゃうやろ？ (plan 272)
    elif m.pos == "auxiliary" and m.surface == "や" and m.lemma == "や" and i > 0 \
            and (morphemes[i - 1].cform.startswith("連用形") or morphemes[i - 1].surface == "とき") \
            and (i + 1 >= len(morphemes) or morphemes[i + 1].pos == "symbol"):
        key = "や_order"                    # 気ぃつけて帰りや, 返しときや (plan 272)
    elif m.surface in ("ほんまに", "ホンマに") and m.pos == "adverb":
        key = "ほんまに"
    elif m.surface in ("そんなん", "こんなん", "あんなん") and m.pos in ("noun", "pronoun"):
        key = "そんなん"
    elif m.pos == "auxiliary" and m.surface == "れ" and i + 1 < len(morphemes) and morphemes[i + 1].surface == "へん":
        key = "れ_can"                      # 歩かれへん (plan 272)
    elif m.surface in ("て", "で") and m.pos == "particle" and i + 1 < len(morphemes) \
            and morphemes[i + 1].surface == "へん":
        key = "て_hen"                      # 聞いてへん (plan 272)
    elif m.surface == "や" and (m.pos == "auxiliary" and m.lemma == "や" or (
            m.pos in ("particle", "suffix") and i > 0 and morphemes[i - 1].pos in ("noun", "pronoun", "suffix")
            and i + 1 < len(morphemes) and morphemes[i + 1].surface in ("と", "で") and _ends_or_breaks(morphemes, i + 1)
            # (となりの本やで、本を見ていた is a bookshop, plan 363)
            and not (m.lemma == "屋" and _shop_of(morphemes[i - 1]) and not closes_sentence(morphemes, i + 1))
            or m.pos in ("particle", "suffix") and i > 0 and morphemes[i - 1].surface in ("なんぼ", "何ぼ"))) and (
            i + 1 >= len(morphemes) or morphemes[i + 1].pos == "symbol"
            or morphemes[i + 1].surface in ("ねん", "ん", "で", "な", "なあ", "ねえ", "から", "けど", "し", "のに", "ろ", "わ",
                                            "と")):
        key = "や_da"                       # なんでやねん, 下手やねん -- never 何やかや (plan 272)
    elif m.pos == "particle" and m.surface == "ねん":
        key = "ねん"
    elif m.pos == "particle" and m.surface == "が" and i > 0 and morphemes[i - 1].cform.startswith("意志推量形") \
            and morphemes[i - 1].pos in ("verb", "auxiliary") and morphemes[i - 1].lemma not in ("だ", "です", "ます") \
            and i + 1 < len(morphemes) and not (morphemes[i + 1].pos == "symbol" and morphemes[i + 1].surface in "。！？!?"):
        key = "が_even_if"                  # 雨が降ろうが槍が降ろうが, never 分かるだろうが！ (plan 272)
    elif m.pos == "conjunction" and m.surface == "で" and _opens(morphemes, i):
        key = "で_then"                     # で、その日の仕事はどうする？ (plan 272)
    elif _a_laugh(m.surface) or (m.pos == "interjection" and m.surface in _LAUGH):
        key = "www"
    elif m.pos == "interjection" and _a_laugh_said(m.surface):
        key = "laugh_said"                  # ふっふっふ, えへへ (plan 272)
    elif m.pos == "interjection" and m.surface in ("おう", "おうっ", "おお"):
        key = "おう"                        # おう、リン！ (plan 272)
    elif m.pos == "interjection" and m.surface == "あれ":
        key = "あれ_huh"                    # あれ、今日って何曜日だっけ？ (plan 272)
    elif m.pos == "interjection" and m.surface in ("あ", "あっ") and i + 1 < len(morphemes) \
            and morphemes[i + 1].pos == "symbol":
        key = "あ_oh"                       # …あ、じゃあカードで (plan 272)
    elif len(m.surface) == 1 and i + 2 < len(morphemes) and morphemes[i + 1].surface in ("、", "，", "…") \
            and morphemes[i + 2].surface.startswith(m.surface) and len(morphemes[i + 2].surface) > 1 \
            and _opens(morphemes, i):
        key = "stammer"                     # ど、どうしましょう (plan 272)
    elif m.pos == "auxiliary" and m.surface == "ませ" and m.cform.startswith("命令形"):
        key = "ませ"                        # お申し付けくださいませ (plan 272)
    elif m.pos == "particle" and m.surface == "と" and i > 0 \
            and morphemes[i - 1].pos in ("verb", "adjective", "auxiliary") \
            and morphemes[i - 1].cform.startswith(("終止形", "連体形")) \
            and (i + 1 >= len(morphemes) or (morphemes[i + 1].pos == "symbol" and morphemes[i + 1].surface in "。！？!?…」")):
        key = "と_end"                      # 進むしかないと。 (plan 272)
    elif m.pos == "auxiliary" and m.surface == "で" and m.lemma == "だ" and i + 2 < len(morphemes) \
            and morphemes[i + 1].surface in ("は", "も", "すら", "さえ", "こそ") \
            and morphemes[i + 2].lemma in ("有る", "ある", "無い", "ない"):
        key = "で_aru"                      # ものではあるまい (plan 272), 奇妙ですらある (plan 306)
    elif m.pos == "particle" and m.surface == "は" and i >= 1 and i + 1 < len(morphemes) \
            and morphemes[i - 1].surface == "で" and morphemes[i - 1].lemma == "だ" \
            and morphemes[i + 1].lemma in ("有る", "ある", "無い", "ない"):
        key = "は_dewa"
    elif m.pos == "particle" and m.surface == "に" and i >= 1 and i + 2 < len(morphemes) \
            and morphemes[i - 1].pos == "verb" and morphemes[i - 1].cform.startswith(("終止形", "連体形")) \
            and morphemes[i + 1].surface == "は" and morphemes[i + 2].lemma != morphemes[i - 1].lemma:
        key = "に_purpose"                  # 信頼を取り戻すには、, 話すには練習が要る (plan 272)
    elif m.pos == "particle" and m.surface == "も" and i >= 1 and i + 1 < len(morphemes) \
            and morphemes[i - 1].pos == "adjective" and morphemes[i - 1].surface.endswith("く") \
            and morphemes[i + 1].lemma in ("無い", "ない"):
        key = "も_kumo"                     # 安くもない (plan 272)
    elif m.pos == "particle" and m.surface == "も" and i >= 1 and (
            morphemes[i - 1].pos == "adverb"
            or (morphemes[i - 1].pos == "auxiliary" and morphemes[i - 1].surface == "に" and morphemes[i - 1].lemma == "だ")
            or (morphemes[i - 1].pos == "adjective" and morphemes[i - 1].surface.endswith("く"))):
        key = "も_stress"                   # あまりにも, 親切にも, よくも (plan 272)
    elif (m.surface == "で" and m.pos == "auxiliary" and m.lemma == "だ" and i >= 1 and morphemes[i - 1].conjunctive
          and morphemes[i - 1].surface in ("て", "で") and i + 1 < len(morphemes) and morphemes[i + 1].surface == "も") or (
            m.surface == "も" and m.pos == "particle" and i >= 2 and morphemes[i - 1].surface == "で"
            and morphemes[i - 1].pos == "auxiliary" and morphemes[i - 2].conjunctive and morphemes[i - 2].surface in ("て", "で")):
        key = "てでも"                      # 泥をかぶってでも (plan 272)
    elif m.surface == "と" and m.pos == "particle" and i >= 1 and morphemes[i - 1].pos == "auxiliary" \
            and morphemes[i - 1].surface in ("だろう", "でしょう", "じゃろう", "やろう", "だろ", "やろ"):
        key = "と_wondered"                 # 何だろうと首をかしげた: a guess quoted, no attempt (plan 364)
    elif m.surface == "と" and m.pos == "particle" and i >= 1 and (
            morphemes[i - 1].cform.startswith("意志推量形")
            or (morphemes[i - 1].pos == "auxiliary" and morphemes[i - 1].lemma in ("う", "よう", "まい"))):
        key = "と_attempt"                  # バスに乗ろうと走った (plan 272)
    elif m.surface == "ね" and m.pos == "auxiliary" and m.lemma == "ず" and i + 1 < len(morphemes) \
            and morphemes[i + 1].surface == "ば":
        key = "ね_neba"                     # 行かねばならない (plan 272)
    elif m.pos == "particle" and m.surface == "も" and i >= 1 and morphemes[i - 1].surface == "より" \
            and morphemes[i - 1].pos == "particle":
        key = "も_yori"                     # 言葉を尽くすよりも (plan 272)
    elif m.pos == "particle" and m.surface == "や" and i >= 1 and morphemes[i - 1].surface in ("て", "で") \
            and morphemes[i - 1].conjunctive \
            and (i + 1 >= len(morphemes) or (morphemes[i + 1].pos == "symbol" and morphemes[i + 1].surface in "。！？!?…")):
        key = "や_yo"                       # もうちょっとおってや (plan 272)
    elif m.surface in ("ガチ", "ガチで", "あざす", "あざっす", "あざーす", "どういった"):
        key = {"あざっす": "あざす", "あざーす": "あざす"}.get(m.surface, m.surface)
    elif m.pos == "interjection" and m.surface in ("へえ", "へー", "へぇ", "へええ", "ほえー"):
        key = "へえ"
    elif m.pos == "interjection" and m.surface in ("は", "はあ", "はぁ") and i + 1 < len(morphemes) \
            and morphemes[i + 1].surface in ("？", "?", "！？", "!?"):
        key = "はあ_huh"                    # は？五千円も？
    elif m.pos == "interjection" and m.surface in ("ええい", "えい"):
        key = "ええい"
    elif m.pos == "interjection" and m.surface in ("え", "えっ", "えー", "ええっ", "えぇ") and _opens(morphemes, i) \
            and i + 1 < len(morphemes) and morphemes[i + 1].pos == "symbol":
        key = "え_huh"                      # え、もう帰る？
    elif m.pos == "auxiliary" and m.surface == "じゃ" and m.lemma in ("じゃ", "だ") and i > 0 \
            and morphemes[i - 1].pos != "symbol" \
            and (i + 1 >= len(morphemes) or morphemes[i + 1].pos == "symbol" or morphemes[i + 1].surface in _AFTER_JA) \
            or m.pos == "auxiliary" and m.lemma == "じゃ" and i > 0 and m.surface in ("じゃっ", "じゃろう", "じゃろ"):
        key = "じゃ_da"                     # 曲者じゃ！, 良さそうじゃの, 姫じゃった (plan 363)
    elif m.pos == "particle" and m.surface in ("の", "のお", "のぉ") and i > 0 and morphemes[i - 1].surface == "じゃ" \
            and morphemes[i - 1].pos == "auxiliary" and closes_sentence(morphemes, i):
        key = "のう"                        # そうじゃの: the のう of old, cut short -- no の that explains (plan 363)
    elif m.pos == "particle" and m.surface in ("のう", "のぅ") and i > 0 \
            and (i + 1 >= len(morphemes) or morphemes[i + 1].pos == "symbol"):
        key = "のう"                        # なかなかやるのう
    elif m.pos in ("adverb", "noun", "interjection") and _a_sound_word(m.surface, m.pos):
        key = "sound"                      # ガシャーン, バキッ, ゴゴゴ
    elif net_laughter(morphemes, i):
        key = "草_lol"
    elif m.pos == "particle" and m.surface == "が" and 0 < i < len(morphemes) - 1 \
            and morphemes[i - 1].pos == "verb" and morphemes[i - 1].cform.startswith(("終止形", "連体形")) \
            and morphemes[i + 1].lemma in ("良い", "いい", "よい") \
            and (i + 2 >= len(morphemes) or morphemes[i + 2].pos == "symbol"):
        key = "がいい"                      # 足掻くがいい, 好きにするがいい (plan 272)
    elif m.pos == "particle" and m.surface == "が" and i > 0 \
            and morphemes[i - 1].surface in ("だろう", "だろ", "でしょう", "でしょ", "じゃろう", "じゃろ") \
            and i + 1 < len(morphemes) and (morphemes[i + 1].surface in ("！", "!") or (
                # (the west's じゃろうが。 insists too, where だろうが。 is "though")
                morphemes[i + 1].surface == "。" and morphemes[i - 1].surface.startswith("じゃろ"))):
        key = "が_insist"                  # 見りゃ分かるだろうが！, 言うたじゃろうが。
    elif m.pos == "auxiliary" and m.surface == "に" and m.lemma == "だ" and i > 0 \
            and (morphemes[i - 1].lemma in ("様", "みたい") or morphemes[i - 1].surface in ("よう", "みたい")):
        key = "に_you"                     # 同じように, 春みたいに, 話しやすいように (plan 306)
    elif m.pos == "auxiliary" and m.surface == "に" and m.lemma == "だ" and i > 0 \
            and morphemes[i - 1].surface in _ADVERBS:
        # (お茶は別にはらいます: an adverb of 別, "separately", plan 306)
        noun = morphemes[i - 1].surface
        en, fr, es = _ADVERBS[noun]
        return {"en": f"makes an adverb of {noun}: {noun}に, {en}", "fr": f"fait un adverbe de {noun} : {noun}に, {fr}",
                "es": f"convierte en adverbio {noun}: {noun}に, {es}"}
    elif m.pos == "auxiliary" and m.surface == "に" and m.lemma == "だ" and i > 0 \
            and morphemes[i - 1].pos == "noun" and morphemes[i - 1].adjectival:
        # 安全に泳げます, 平和に役立つ: the letters do not say which; the
        # gloss names both, and no point is lit (plan 150, 272).
        key = "に_adjectival"
    elif m.pos == "particle" and m.surface in ("じゃ", "じゃあ") and not _opens(morphemes, i) \
            and not (i > 0 and morphemes[i - 1].surface in ("それ", "そう", "これ") and _opens(morphemes, i - 1)):
        key = "じゃ_copula"                # お前のせいじゃね？
    elif m.pos == "auxiliary" and m.lemma == "へん" and m.surface in ("へん", "へんかっ"):
        key = "へん"
    elif m.pos == "auxiliary" and m.surface == "に" and i + 1 < len(morphemes) \
            and morphemes[i + 1].surface.startswith("ござ"):
        key = "に_gozaru"                   # 一大事にございます
    elif m.pos == "auxiliary" and m.surface == "で" and m.lemma == "だ" and i > 0 and i + 1 < len(morphemes) \
            and morphemes[i + 1].lemma in ("無い", "ない") and morphemes[i + 1].pos in ("adjective", "auxiliary") \
            and not (i + 2 < len(morphemes) and morphemes[i + 2].lemma in ("為る", "する")):
        # (never なく + する, 無くす cut in two: どちらでなくされたか, "lost")
        key = "で_not"                      # 本でない, 町のものでない, 学生でなく (plan 306)
    elif m.surface == "で" and m.pos in ("particle", "auxiliary") and i + 2 < len(morphemes) \
            and not (i > 0 and morphemes[i - 1].surface == "ま") \
            and morphemes[i + 1].surface in ("は", "も") and not (
                morphemes[i + 2].surface == "なく" and i + 4 < len(morphemes) and morphemes[i + 3].surface == "て"
                and morphemes[i + 4].surface == "は") \
            and (morphemes[i + 2].surface in ("ない", "なく", "ねえ") or (
                morphemes[i + 2].lemma in ("有る", "ある") and i + 3 < len(morphemes) and morphemes[i + 3].lemma == "ます")):
        key = "で_wa_not"                   # ではない, ではありません, said bare (plan 306)
    elif m.pos == "auxiliary" and m.surface == "で" and m.lemma == "だ" and m.cform.startswith("連用形") \
            and i > 0 and (i + 1 >= len(morphemes) or morphemes[i + 1].surface in ("、", "，", ",", "\u3000", " ")
                           # (before a filler said on it: 反抗期でさ、, plan 272)
                           or (morphemes[i + 1].pos == "particle" and morphemes[i + 1].surface in ("さ", "ね", "ねえ", "な")
                               and i + 2 < len(morphemes) and morphemes[i + 2].surface in ("、", "，", "…"))
                           or (morphemes[i - 1].pos in ("noun", "suffix", "other")
                               and morphemes[i + 1].pos in ("verb", "adjective")
                               and morphemes[i + 1].lemma not in ("無い", "ない"))):
        key = "で_copula"                   # 残業続きで、, 48.6％で、, ひとりぼっちで ないて
    elif m.surface == "な" and m.pos == "auxiliary" and m.lemma == "だ" and i + 1 < len(morphemes) \
            and morphemes[i + 1].surface == "の" and morphemes[i + 1].pos == "particle" \
            and closes_sentence(morphemes, i + 1):
        key = "な_before_no"                # ゴミの日なのよ (plan 272)
    elif m.pos in ("interjection", "particle") and base in ("ね", "ねえ") and m.surface != "ね" and (
            _opens(morphemes, i) or _base(morphemes[i - 1].surface) in ("ね", "ねえ")):
        key = "ねえ"
    elif m.surface in ("もん", "もの") and m.pos in ("noun", "particle") and _after_a_predicate(morphemes, i) \
            and closes_sentence(morphemes, i) and (m.surface == "もん" or m.pos == "particle"):
        key = "もん"                         # (だって、時間がなかったんだもの: the same reason, plan 314)
    elif m.surface == "と" and m.pos == "particle" and i + 2 < len(morphemes) and morphemes[i + 1].surface == "の" \
            and morphemes[i + 2].surface in ("こと", "事"):
        key = "と_nokoto"                    # 郵送でもできるとのことだった (plan 314)
    elif m.surface == "と" and m.pos == "particle" and i > 0 and i + 2 < len(morphemes) \
            and morphemes[i - 1].pos in ("verb", "auxiliary", "adjective") and morphemes[i + 1].lemma in ("成る", "なる") \
            and (morphemes[i + 2].surface in ("と", "ば", "たら") or morphemes[i + 1].surface in ("なったら",)):
        key = "と_naruto"                    # 録音するとなると, 漏れたとなれば (plan 314)
    elif m.surface == "つつ" and m.pos == "particle" and i > 0 and morphemes[i - 1].pos in ("verb", "auxiliary") \
            and morphemes[i - 1].cform.startswith("連用形"):
        key = "つつ"                         # 知りつつ, 生かしつつ (plan 314)
    elif m.surface == "も" and m.pos == "particle" and i + 1 < len(morphemes) \
            and morphemes[i + 1].surface.startswith("同然"):
        key = "も_douzen"                    # 終わったも同然, 家族も同然 (plan 314)
    elif m.pos == "particle" and m.surface == "よ" and i > 0 and morphemes[i - 1].pos in ("noun", "pronoun") \
            and (i + 1 >= len(morphemes) or morphemes[i + 1].surface in ("\u3000", " ", "、", "，", "！", "!")
                 or morphemes[i + 1].start > m.end):
        key = "よ_call"                     # 儚き夢よ　いずこへ, 風よ 運んでおくれ (plan 272)
    elif m.pos == "particle" and m.surface == "は" and i > 0 and i + 2 < len(morphemes) \
            and morphemes[i - 1].pos in ("verb", "auxiliary") and morphemes[i - 1].cform.startswith("連用形") \
            and morphemes[i + 1].lemma in ("為る", "する") and morphemes[i + 2].lemma in ("ない", "無い", "ぬ", "ず"):
        key = "は_stress"                   # 止められはしない
    elif m.pos == "particle" and m.surface == "は" and i > 0 and i + 2 < len(morphemes) \
            and morphemes[i - 1].pos in ("verb", "auxiliary") and morphemes[i - 1].cform.startswith("連用形") \
            and morphemes[i + 1].lemma in ("為る", "する") and (
                (morphemes[i + 2].surface == "て" and i + 3 < len(morphemes) and morphemes[i + 3].surface == "も")
                or morphemes[i + 2].surface in ("が", "けど", "けれど", "けれども", "ものの")
                or (morphemes[i + 2].lemma == "た" and i + 3 < len(morphemes)
                    and morphemes[i + 3].surface in ("が", "けど", "けれど", "けれども", "ものの"))):
        key = "は_concede"                  # 聞きはしても, 読みはしたが (plan 314)
    elif m.pos == "particle" and m.surface == "は" and i > 0 and morphemes[i - 1].conjunctive \
            and morphemes[i - 1].surface in ("て", "で") and i + 1 < len(morphemes) \
            and morphemes[i + 1].surface in ("どう", "いかが", "如何"):
        key = "は_suggest"                  # 休んではどうですか, リリースしてはいかがでしょうか (plan 314)
    elif m.surface == "な" and m.pos == "auxiliary" and m.lemma == "だ" and i > 0 and i + 1 < len(morphemes) \
            and (morphemes[i - 1].surface in ("初めて", "はじめて") or (
                morphemes[i - 1].pos == "auxiliary" and morphemes[i - 1].surface == "べき")) \
            and morphemes[i + 1].surface in ("の", "もの", "もん", "ん"):
        key = "な_is"                       # 初めてなものだから, 優先すべきなのは (plan 314)
    elif m.pos == "particle" and m.surface == "も" and i > 0 and i + 2 < len(morphemes) \
            and morphemes[i - 1].pos == "verb" and morphemes[i - 1].cform.startswith("連用形") \
            and morphemes[i + 1].lemma in ("為る", "する") and morphemes[i + 2].lemma in ("ない", "無い", "ぬ", "ず"):
        key = "も_even"                     # 謝りもしなかった (plan 272)
    elif m.pos == "particle":
        if m.surface == "ってば":
            key = "ってば"
        elif base == "ぞ" and i > 0 and morphemes[i - 1].surface in ("ここ", "これ") \
                and i + 1 < len(morphemes) and morphemes[i + 1].surface in ("と", "という"):
            key = "ぞ_koko"                  # ここぞとばかりに, これぞという, no "I tell you!" (plan 363)
        elif base in ("ぞ", "ぜ", "かしら", "じゃん"):
            key = base
        elif base == "わ" and i > 0 and morphemes[i - 1].pos in ("verb", "adjective", "auxiliary", "particle"):
            key = "わ"
        elif base == "さ" and i > 0 and morphemes[i - 1].pos != "symbol":
            key = "さ_end" if _closes(morphemes, i) else "さ_mid"
        elif base == "な" and i > 0:
            prev = morphemes[i - 1]
            if prev.cform.startswith("連用形") and (prev.pos == "verb" or prev.lemma in ("とく", "どく", "てく", "でく")):
                key = "な_order"              # (やめときな, plan 363)
            elif prev.pos == "verb" and prev.cform.startswith(("終止形", "連体形")) and m.surface in ("な", "ナ"):
                # 行くな is "don't go" as often as it is a sigh: the
                # prohibition is the detector's to find (〜な（禁止）).
                # Drawn out it is the sigh: よく飲むなあ (plan 272).
                key = None
            elif prev.pos in ("verb", "adjective", "auxiliary", "particle", "noun", "other", "interjection",
                              "adverb"):
                key = "な"                  # (参ったな, まあな, ちょっとな: plan 272)
        elif base == "ね" and i > 0 and (_followed_by_a_word(morphemes, i) or (
                # (...or closing words quoted without their brackets: 人がね、と
                # 母は笑う, plan 314)
                i + 2 < len(morphemes) and morphemes[i + 1].surface in ("、", "，")
                and morphemes[i + 2].surface == "と" and morphemes[i + 2].pos == "particle")):
            key = "ね_mid"
        elif m.surface == "って" and i > 0:
            key = _quoting(morphemes, i)
        elif (m.surface == "の" or (m.surface == "ん" and m.pos == "particle" and i > 0
                                     and not morphemes[i - 1].cform.startswith("未然形")
                                     and morphemes[i - 1].surface != "なら")) \
                and _after_a_predicate(morphemes, i) and closes_sentence(morphemes, i) \
                and not (i + 1 < len(morphemes) and morphemes[i + 1].pos == "particle"
                         # (大きいのと、小さいのと。, 二十ページを読んでおくのは……)
                         and morphemes[i + 1].surface in ("と", "は", "が", "も", "を", "に", "で", "の")):
            key = "の_explain"              # 好きだったの。, どうしたの？ (and the west's どないしたん？)
        elif m.surface == "は" and i > 0 and morphemes[i - 1].conjunctive and morphemes[i - 1].surface in ("て", "で") \
                and i + 1 < len(morphemes) and morphemes[i + 1].surface in ("、", "，"):
            key = "は_after_te"              # そんな運転をしていては、大けがをする
        elif m.surface == "まで" and i > 0 and morphemes[i - 1].pos in ("verb", "auxiliary") \
                and morphemes[i - 1].cform.startswith(("終止形", "連体形")) \
                and not (i + 1 < len(morphemes) and morphemes[i + 1].lemma in ("だ", "です")
                         and morphemes[i + 1].pos == "auxiliary"):
            key = "まで_until"               # 亡くなるまで, "until he died" -- したまでです is 〜までのことだ's (plan 306)
        elif m.surface == "と" and i > 0 and (morphemes[i - 1].pos == "adverb" or (
                morphemes[i - 1].pos == "other" and (morphemes[i - 1].surface.endswith("々")
                                                     or morphemes[i - 1].surface in _TO_MANNER))) \
                and morphemes[i - 1].surface not in ("そう", "こう", "ああ", "どう") \
                and not (i + 1 < len(morphemes) and morphemes[i + 1].lemma in _REGARDED_AS):
            key = "と_adverb"                # ざあざあと, an adverb no dictionary has
        elif m.surface == "と" and i > 0 and morphemes[i - 1].pos in ("adverb", "other") \
                and i + 1 < len(morphemes) and morphemes[i + 1].lemma in _REGARDED_AS:
            key = "と_regarded"              # それを当然と感じる: what it is felt as, no manner (plan 306)
        elif m.surface == "だけ" and i > 0 and morphemes[i - 1].surface in ("それ", "これ", "あれ", "どれ") \
                and i + 1 < len(morphemes) and morphemes[i + 1].surface == "の":
            key = "だけ_that_much"            # それだけのお金を払う意味: "that much", no "only" (plan 306)
        elif m.surface == "と" and i > 0 and morphemes[i - 1].pos in ("noun", "pronoun", "suffix") \
                and i + 1 < len(morphemes) and morphemes[i + 1].pos == "verb" \
                and morphemes[i + 1].lemma in ("成る", "なる"):
            key = "と_naru"
        elif m.surface in ("て", "で") and m.conjunctive and i > 0 \
                and morphemes[i - 1].pos in ("verb", "auxiliary", "adjective") \
                and _trails(morphemes, i):
            # (and before a typed laugh: あくびしてて草, plan 272; before ね
            # or よ: 顔見知りでしてね -- but a blank after it is what it joins
            # to, 読んで＿＿＿, plan 306)
            key = "て_trailing"
        elif m.surface == "に":
            from study.grammar_detect import adverbial_ni
            if adverbial_ni(morphemes, i):
                noun = morphemes[i - 1].surface
                if noun in _ADVERBS:
                    en, fr, es = _ADVERBS[noun]
                    return {"en": f"makes an adverb of {noun}: {noun}に, {en}",
                            "fr": f"fait un adverbe de {noun} : {noun}に, {fr}",
                            "es": f"convierte en adverbio {noun}: {noun}に, {es}"}
                key = "に_adverb"
        # (plan 272: what the gap report left silent, each by the word
        # before it)
        elif m.surface == "は" and i > 0 and (
                (morphemes[i - 1].pos == "particle" and morphemes[i - 1].surface in ("で", "に", "と", "から", "まで",
                                                                                   "へ", "より"))
                or (morphemes[i - 1].pos == "auxiliary" and morphemes[i - 1].surface == "に")):
            key = "は_after_particle"         # 仕事では, 簡単には, 課長の話では
        elif m.surface == "は" and i > 0 and morphemes[i - 1].conjunctive and morphemes[i - 1].surface in ("て", "で") \
                and _negative_ahead(morphemes, i):
            key = "は_te_negative"            # 育ってはくれない, まだ決まってはおりません
        elif m.surface == "の" and _subject_no(morphemes, i):
            key = "の_subject"                # 花粉の飛ぶ量, 持ち主のわからない荷物
        elif m.surface == "の" and _predicate_named(morphemes, i):
            key = "の_nominal"                # 重いのが難点だ, 赤いのがほしい (plan 272)
        elif m.surface == "の" and m.pos == "particle" and i > 0 and morphemes[i - 1].surface in ("どう", "こう") \
                and morphemes[i - 1].pos == "adverb":
            key = "の_this_and_that"          # 庭の花がどうの、近所の猫がどうのと (plan 306)
        elif m.surface == "から" and m.pos == "particle" and i > 0 and _out_of(morphemes, i):
            # (焦りから忘れかけた, 安心感から手放す, 心から願う: a cause, no
            # "from", plan 306)
            key = "から_heart" if morphemes[i - 1].surface == "心" and (
                i < 2 or morphemes[i - 2].pos not in ("noun", "prefix")) else "から_cause"
        elif m.surface == "まで" and i > 0 and _even_made(morphemes, i):
            key = "まで_even"                 # 親の預金にまで手をつける, 老舗までもが, 電気代やガス代まで
        elif m.surface == "まで" and i > 0 and morphemes[i - 1].pos in ("noun", "pronoun", "suffix", "adverb"):
            key = "まで_upto"                 # 最後まで残れますか, どのくらいまで
        elif m.surface in ("て", "で") and m.conjunctive and i > 0 \
                and (morphemes[i - 1].pos in ("verb", "auxiliary", "adjective")
                     or (morphemes[i - 1].pos == "suffix" and morphemes[i - 1].surface.endswith("く"))):
            key = "て_form"                   # 借りてまでして, 水っぽくて
    return key


def _trails(morphemes, i: int) -> bool:
    """Whether the sentence of the て at morphemes[i] stops on it: no
    word after it but ね or よ, a typed laugh or a mark, to its end (。,
    ！, 」, a post's emoji) -- never a comma, a blank it joins to, or a
    word of its own."""
    for k, u in _rest_at(morphemes, i):
        if laughter_typed(morphemes, k) or _softens(u):
            continue
        if u.pos != "symbol" or u.surface == "＿" or u.surface in "、，,":
            return False
        if u.surface in "。！？!?」』#＃" or any(ord(c) >= 0x1F000 for c in u.surface):
            return True
    return True


def _softens(m) -> bool:
    """Whether m is a softening particle that may end a sentence after a
    て: ね, よ, な."""
    return m.pos == "particle" and m.surface.rstrip("〜ー～") in ("ね", "よ", "な", "ねえ", "よね")


def _out_of(morphemes, i: int) -> bool:
    from study.grammar_detect import _out_of_a_feeling
    return _out_of_a_feeling(morphemes, i)


def _even_made(morphemes, i: int) -> bool:
    from study.grammar_detect import _even_made as even
    return even(morphemes, i)


_LAUGHED = re.compile(r"^(?:ふぉ|フォ|ほ|ホ|は|ハ|ひ|ヒ|へ|ヘ)(?:[っッ]?(?:ふぉ|フォ|ほ|ホ|は|ハ|ひ|ヒ|へ|ヘ))+[っッ]?$")


def _a_laugh_written(surface: str) -> bool:
    """Whether `surface` is a laugh written out: ふぉっふぉっふぉ, ははは."""
    return len(surface) >= 3 and bool(_LAUGHED.match(surface))


def attacked(morphemes, i: int) -> bool:
    """Whether the かかる at morphemes[i] comes at someone: かかってこい,
    まとめてかかってこいや -- no "to take (time)" (plan 272)."""
    m = morphemes[i]
    return (m.lemma in ("掛かる", "かかる") and i + 2 < len(morphemes) and morphemes[i + 1].surface == "て"
            and morphemes[i + 2].lemma in ("来る", "くる") and morphemes[i + 2].cform.startswith("命令形"))


_BALL_GAME = ("回", "裏", "表", "打", "ホームラン", "ヒット", "フォアボール", "押し出し", "投手", "延長", "イニング")


def _a_ball_game(morphemes) -> bool:
    text = "".join(m.surface for m in morphemes)
    return any(w in text for w in _BALL_GAME)


def _a_kansai_very(morphemes, i: int) -> bool:
    """Whether えらい at morphemes[i] is the west's "very", before the word
    it says how much of: えらい上手に, えらい寒い (plan 272)."""
    nxt = morphemes[i + 1] if i + 1 < len(morphemes) else None
    # (...or the verb: えらい疲れた, plan 272)
    return nxt is not None and (nxt.pos in ("adjective", "adverb", "verb")
                                or (nxt.pos == "other" and nxt.surface != "の"))


def _kansai_chau(morphemes, i: int) -> bool:
    """Whether ちゃう is the west's 違う, "no!" -- opening what is said or
    after a noun -- never 〜てしまう said short after a verb (plan 272)."""
    prev = morphemes[i - 1] if i > 0 else None
    return prev is None or prev.pos in ("symbol", "noun", "pronoun") or prev.surface == "ちゃう"


def _kansai_yo(morphemes, i: int) -> bool:
    """Whether で closes what is said after the west's や or あかん, its
    よ (plan 272): 千円やで, あかんで."""
    return ((morphemes[i - 1].surface == "あかん"
             # (となりの本やで、本を見ていた: a bookshop's, plan 363)
             or morphemes[i - 1].surface == "や" and (morphemes[i - 1].lemma != "屋" or i < 2
                                                     or not _shop_of(morphemes[i - 2]) or closes_sentence(morphemes, i)))
            # (同じ味やったで: after the west's past, plan 306)
            or (i >= 2 and morphemes[i - 1].surface == "た" and morphemes[i - 2].surface == "やっ"
                and morphemes[i - 2].lemma == "や")) and _ends_or_breaks(morphemes, i)


def _ends_or_breaks(morphemes, i: int) -> bool:
    """Whether a mark follows morphemes[i], or nothing but particles to
    its sentence's end: 千円やで、千円！"""
    return (i + 1 < len(morphemes) and morphemes[i + 1].pos == "symbol") or closes_sentence(morphemes, i)


def _numeral_like(surface: str) -> bool:
    return bool(surface) and all(c in "0123456789０１２３４５６７８９一二三四五六七八九十" for c in surface)


def _is_copula_token(m) -> bool:
    return m.pos == "auxiliary" and m.lemma in ("だ", "です")


def _subject_no(morphemes, i: int) -> bool:
    from study.grammar_detect import subject_no
    return subject_no(morphemes, morphemes[i].start)


def _negative_ahead(morphemes, i: int) -> bool:
    """Whether a negative closes the clause after morphemes[i]."""
    for u in morphemes[i + 1:]:
        if u.pos == "symbol" or (u.pos == "particle" and u.conjunctive and u.surface not in ("て", "で")):
            return False
        if u.lemma in ("ない", "無い", "ず", "ぬ") and u.pos in ("auxiliary", "adjective"):
            return True
    return False


def _predicate_named(morphemes, i: int) -> bool:
    """The の at morphemes[i] after an adjective, a verb or its た and
    before a particle: the nominaliser (grammar_detect._a_predicate_named)."""
    if i == 0 or i + 1 >= len(morphemes):
        return False
    prev, nxt = morphemes[i - 1], morphemes[i + 1]
    attributive = prev.pos in ("adjective", "verb") or (prev.pos == "auxiliary" and prev.lemma in ("た", "ない", "無い"))
    return attributive and prev.cform.startswith(("連体形", "終止形")) and nxt.pos == "particle" \
        and nxt.surface in ("が", "は", "を", "も", "に", "で")


def _quoting(morphemes, i: int) -> str:
    """Which って this is: one that quotes (食べ放題って言っても), names a
    topic (あれって本当に), or closes the sentence on what was heard
    (彼氏できたんだって) -- or, where the sentence does not say, both."""
    rest = [m for m in _rest(morphemes, i) if m.pos != "symbol" or m.surface not in "　 "]
    nxt = rest[0] if rest else None
    if nxt is not None and nxt.pos == "verb" and nxt.lemma in _SAYING:
        return "って_quote"
    # (its own sentence, whatever follows it: 寝坊したんだって。ほんと…,
    # plan 272)
    if closes_sentence(morphemes, i) and i > 0 and (morphemes[i - 1].cform.startswith("命令形") or (
            i > 1 and morphemes[i - 1].surface == "な" and morphemes[i - 1].pos == "particle"
            and morphemes[i - 2].cform.startswith("連用形"))):   # (食べなって, plan 363)
        return "って_insist"              # 早く願い事しろって！ (plan 272)
    if closes_sentence(morphemes, i):
        return "って_end"
    prev = morphemes[i - 1]
    from study.grammar_detect import _SAID_NOUNS
    if nxt is not None and nxt.pos == "noun" and (nxt.surface in _SAID_NOUNS or nxt.surface in ("もの", "もん", "物")) \
            and nxt.start == morphemes[i].end:
        return "って_iu"                  # 行かないってこと, 田中って人, 言い方ってもん (plan 272)
    if prev.pos in ("noun", "pronoun", "suffix") and nxt is not None and (
            nxt.pos not in ("particle", "symbol") or nxt.surface in ("、", "，")):
        return "って_topic"               # (それって、つまり… plan 272)
    return "って"
