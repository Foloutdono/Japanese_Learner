"""Which catalogue grammar points a sentence actually uses.

Detection, not gating. study/difficulty.grammar_over_level asks "is this
sentence too hard for N4", and may answer conservatively -- a point it
misses only lets a sentence through. Here every hit becomes a chip a
learner can press and a row that opens a grammar card, so a miss is a
rule left untaught and a false hit is a lesson about something that is
not in the sentence. Both cost, in opposite directions, which is why
this is its own module with its own rules rather than a flag on the
gate's.

What this knows that a substring test cannot
--------------------------------------------
The old detector was `sentence.find(stem)` over the catalogue's
patterns, guarded by a blunt rule -- a two-character all-hiragana stem
was thrown away as not distinctive enough to trust. That rule cost more
than it bought: it took out 〜から, 〜とき, 〜だけ, 〜など, 〜ごろ, 〜たら
and their like (201 of 486 misses over the catalogue's own example
sentences), while still letting through 天気がいいです as 〜気がする,
because 「気が」 really is a substring of 天気が.

Three things replace it, all of them things morphology.tokenize and the
catalogue already know:

1. **A hit must land on word boundaries.** It ends where a token ends,
   and begins where one begins -- or inside an INFLECTING token, since a
   pattern attaches to a conjugated stem: 大きくて is one token 大きく
   plus て, and 〜くて begins in the middle of it. A noun is not
   inflecting, so 天気 is never half of a grammar point.

2. **Every part of a multi-part pattern must be there.** から〜まで needs
   まで as well as から; もう〜ました needs もう. The old matcher kept the
   longest piece and dropped the rest, so もう〜ました fired on every
   sentence in the catalogue that ends in ました -- 137 of them.

3. **A point looks the way its own examples look.** Plan 087's catalogue
   gives every point three to five example sentences that use it.
   Tokenize those and you learn what part of speech the point is
   realized by: 〜なり is a particle なり, so the verb なり in
   先生になりました is not it; 〜とき is the noun とき, and finding that
   noun IS the point. The catalogue teaches the matcher, which means a
   point written next year comes with its own detection rules attached
   and nothing here has to be updated.

A point whose own examples do not show it to this matcher keeps the old
behaviour (a distinctive stem, matched as before), so nothing that used
to be found is lost while those lessons are written.

The second pass: by dictionary form (plan 095)
----------------------------------------------
What a substring cannot see, the tokenizer already knows: すぎ in
食べすぎました is the verb すぎる, み in 見てみます is the verb みる,
られ in 褒められました is the auxiliary られる, and 読める is the verb
読む conjugating as 下一段 -- which is what the potential IS. So a
pattern's tail is also looked for as the dictionary form of a token
rather than as letters, and every conjugation of it is found at once.
Two shapes of tail, read off the pattern itself:

- **stem**: 〜すぎる, 〜たいです, 〜やすい, 〜始める. The tail's own
  tokens, by dictionary form, on a token that stands right after a verb
  or adjective stem and is grammaticalised there (an auxiliary, a
  suffix, or a verb UniDic marks 非自立可能). 三時を過ぎました is not
  〜すぎる: 過ぎ follows a particle, not a stem.
- **te**: 〜てみる, 〜ておく, 〜ていく. The conjunctive て／で, then the
  tail's verb by dictionary form. 映画を見ます is not 〜てみる.

And a table for the FORM points, whose surface is a conjugation the
tokenizer names rather than a string: the passive and causative
auxiliaries, the potential (a verb conjugating as 下一段 whose
dictionary form is not), the volitional and the imperative (the form's
own name on the token). For a る-verb the passive and the potential are
one shape (食べられる), and both are reported on it: the catalogue says
so itself, in each lesson's row about the other, and a span cannot
choose between two points written the same way (see _detect).

Every rule is held to the point's own lessons, as rule 3 above is: a
rule that cannot find its point in at least one of the point's example
sentences is not trusted on anyone else's. The examples are read only
once a rule has a candidate in hand, so the first analysis after a boot
still tokenizes nothing it does not need.

Measured over the catalogue's own 2,169 example sentences: the point a
sentence was written for is found in 92% of them (90% before the second
pass, 78% for the substring matcher before that), and 517 of the 541
points are found in at least one of their own lessons (510 before).

Plan 149: every key a sentence holds
------------------------------------
Measured on 4,000 of JMdict's example sentences -- real Japanese, not
the catalogue's own -- only 71% of the particles and auxiliaries were
covered by any point. Now 96%, and the catalogue's own examples 98%
(from 83%), with recall on the lessons up from 92% to 94%. What changed:

- **What a point attaches to, by kind of word** (_attaches): a lesson
  that shows a noun admits a pronoun, a suffix, a 形状詞, and for a
  particle a phrase closed by a case particle (彼は, 私たちは, では); a
  lesson that shows a verb admits an auxiliary after one.
- **The final word's own conjugations** (_conjugations) replace the
  cuts that dropped ない, なる, ある, する and いる: 〜になる in なった,
  〜気がする in 気がした, 〜はずがない as はずがありません.
- **Rules by what the tokenizer names**: the copula's forms (だった,
  ではない, 高いです), 〜んだ in every register, 〜に行きます with 来る
  and 帰る, a lone linking て, から and まで alone, な-adjectives and an
  い-adjective's forms, the spoken short forms (てる, ちゃう, とく), and
  the two points plan 149 added to N5: た形 〜た and ない形 〜ない.
- **Senses the lessons show apart are taught** (_shadowed, _joins): the
  に of しずかに is the adverbial form, the が of 雨だが the "but" --
  told by part of speech and by whether the particle is conjunctive.
- **Guards**: a multi-part point stays in one clause (_one_clause), the
  で of である is the copula's, a question word's か is "some", and the
  letters of a word the catalogue files whole (何か, でも) are its own.

Plan 150: no false key
----------------------
A key it misses is a rule left untaught; one it invents is a lesson the
learner believes. Read over the same 6,900 sentences (the lessons, the
reading and dictation banks, 4,000 of JMdict's), plan 150 took out 355
hits that were not the point they named and moved 121 spans onto the
words they belong to, with coverage unchanged (96% of JMdict's
particles and auxiliaries, 98% of the lessons'). Every rule is in
tests/test_grammar_precision.py, with a gold set held exactly:

- **The kind of word a hit ends in** (_tail): a hit that stops inside a
  word must end on the kind of word its lessons end on. The でも of
  学校でもらった is で and the first letter of もらった; the たところで
  of 終わったところです, the にしては of 口にしてはばからない and the
  そうにない of 失いそうになった went the same way.
- **Particles the tokenizer cannot tell apart** (_REFUSALS): でも, とは
  and とか are two particles each wherever they stand. 〜でも is not
  after a question word (誰でも is "anyone", the N4 point 何でも／誰でも
  ／いつでも／どこでも added for it), a place (ここでも), before the
  copula's ある／ない (外交官でもあった) or opening a sentence ("but");
  〜とは is surprise after a clause only with what says so (驚いた, a
  PAST 思わなかった) and a definition after a noun only where the
  sentence says what the thing is (彼とは is "with him"); 〜とか and the
  particles of 何とか and 何とも are a word's letters.
- **A point in several parts**: each short part a word of its own, never
  letters of one (the が of さわがない, the て of 立てて); the tightest
  reading, each part used once (コーヒー[か]紅茶[か], not the question's
  か); 〜は〜が never on the "but" が or across a closed clause; every て
  of 〜て、〜て but the last a link _te_link_spans would light alone.
- **Forms by what the tokenizer names**: the plain 〜そうだ of how a thing
  looks, told from hearsay by the stem in front of it; a construction
  ending in its negative (かもしれない, てはいけない) takes in its ない;
  a point its lessons show opening a sentence opens the next one too.

Plan 188: what the tours found
------------------------------
Plan 187g wrote a twist and a scene for every point, and its drafters
met forms of a point this could not find, and a few it found where they
were not, and wrote around them. A learner's sentence does not, so each
one the tokenizer can name is read now (tests/test_grammar_precision.py's
TourTests, a case and its counter-case each):

- **What the structure line names** (_structure): a point's lessons
  show it after the kinds of word they happen to use; its `structure`
  line says what it attaches to. 「plain form + くせに」 admits 若いくせに,
  which no lesson wrote -- predicates only, never a noun, which a sense
  sibling's lessons may hold (〜らしい（典型）). And the one verb form the
  line asks: a point written on the stem is no point after a dictionary
  form (乗るっこない, 見るに行きます), one written on a plain form none
  after a bare stem (読みこと).
- **The other register and the spoken contractions** (_registered):
  〜はずです in はずだ, 〜わけだ in わけです, ところでした, なんでしょう;
  じゃ for では, てる for ている -- not where the other spelling is
  another point's (〜そうです／〜そうだ（伝聞）), nor 〜ことだ and 〜ものだ,
  whose polite noun + です defines more often than it advises.
- **A compound's second half** (_COMPOUNDS): 乗り込む, 助け合う, 書き直す,
  見通す, 遣り甲斐, 泥塗れ, 葱抜き, 買い方 are one token each, and 降り +
  出す two verbs; read by lemma on a verb's stem or a noun, less the
  compounds a lesson sets apart (思い出す) and the lexical ones (話しかける).
  〜こむ, 〜あう, 〜直す, 〜通す, 〜出す and 〜かける are read by this alone:
  as letters each is a full verb (混む, 会う, 時計を直す).
- **The volitional**, read as one word (乗ろう, かけよう) or as a stem and
  the noun よう, opening 〜ようとする, 〜ようがない, 〜ようにも〜ない and
  〜ようが〜まいが; and 〜ものを, 〜か〜か with one か, お〜する in the polite
  form, 〜と相まって across its two things, ばそれまでだ across its comma.
- **The tokenizer's misreadings named**: an imperative before a suffix
  is a stem (乗りおくれかねない), なき before a verb is 泣き, the copula's
  に opens 〜に決まっている, a quotation is a noun (「のりかえ」というのは),
  ありません ends as ない does, a count the tagger calls an adverb (十分).

What it still cannot see
------------------------
Four kinds of point, all of them refusals rather than misses:

- A point that names a CLASS with no conjugation to read: い形容詞／な形容詞,
  自動詞／他動詞. There is no string to look for and no form to name,
  and "this sentence contains an adjective" is not a lesson anyone
  needs pointed out.
- A point the catalogue itself marks as a SENSE: 〜を（移動）is を with a
  verb of movement and 〜そうだ（伝聞）is そうだ meaning "I hear that".
  Each has a plain sibling written identically, and the parenthesis is
  the catalogue saying the difference is one of meaning. The plain
  sibling is reported; the qualified one waits for a reader that
  understands the sentence.
- A point whose surface is an ordinary word (AMBIGUOUS, below): 〜上に
  is 上 + に, and so is 山の上に.
- A particle the tokenizer calls the copula's (plan 150): 平和に is "for
  peace" before 役立つ and "peacefully" before 暮らす, and to the
  tokenizer both are だ's に. Neither is lit.

Without morphology (fugashi/unidic-lite absent -- see
morphology.MORPHOLOGY_AVAILABLE) none of the rules is possible, and the
module falls back to exactly the old substring rule. Detection
degrades; it does not vanish.
"""
import logging
import re
from functools import lru_cache, partial

from content.grammar_points_data import GRAMMAR_POINTS_BY_LEVEL, find
from study import grammar_groups, grammar_rules, morphology
from study.grammar_match import alternatives, stems

logger = logging.getLogger(__name__)

LEVELS = ("N5", "N4", "N3", "N2", "N1")

# Points whose surface is a common word in its own right, where no
# amount of tokenizing separates the point from the word: 〜上に is
# 上(noun) + に(particle) and so is 山の上に, 〜ものを is 買いものを,
# 別に〜ない reduces to 別に which 特別に contains. The distinction is
# semantic, so it is not drawn by letters rather than drawn wrongly.
# difficulty.py imports this list for its own gate -- one list, not two.
# Three of them a rule reads by what the tokenizer names, never by
# letters (plan 188): 〜出す and 〜直す as a compound's second half
# (_COMPOUNDS), 〜ものを on its lessons' shape (_if_only_spans).
AMBIGUOUS: frozenset[str] = frozenset({
    "〜にして", "〜あまり", "〜上で", "〜出す", "〜直す", "〜にあって",
    "〜上に", "〜ものを", "別に〜ない",
})

# A pattern attaches to a word that conjugates, so a hit may begin
# inside one of these -- 〜くて inside 大きく, 〜てしまう inside 食べ.
# It may never begin inside anything else: a noun, a pronoun or an
# adverb is a word, not a stem with a grammar point growing off it.
_INFLECTING = frozenset({"verb", "adjective", "auxiliary"})

# Punctuation and spacing a pattern is written with but a sentence does
# not have to match on: 〜て、〜て is two て, the comma is typography.
_TRIM = "、。，・ 　　"


# ── A pattern in the other spelling (plan 152) ──────────────────
# The first pass matches the letters the catalogue wrote, and a
# grammatical word has two spellings: 〜にしたがって is に従って in half
# the texts, 〜に比べて is にくらべて, 〜ことができる is 事が出来る in
# older prose, お〜ください お〜下さい. Each pair here is the same word
# read the same way (tests/test_grammar_precision holds every one to
# that), and a spelling that is also another word is left out or
# guarded: を持って is "holding", never 〜をもって (whose spelling is 以て),
# に取って "taking", never 〜にとって; 物 is a thing where もの is 〜ものだ;
# 様 is さま as often as よう; に代わって is also に変わって, "turning into";
# 駅に止まらず is a train not stopping, never 〜にとどまらず. And three
# spellings a review found more often the verb than the point, with no
# sign to tell them apart: に当たって (a ball, a wall, a lottery),
# を巡って (touring), と言っても (彼に何と言っても無駄だ, "whatever you
# say to him"). 所 is a place far more often than ところだ's moment,
# and 事 a matter wherever the construction around it is not fixed.
# Matching by the verb's lemma instead would have been wrong twice over:
# UniDic files 〜をもって's もっ under 持つ and 〜にこたえて's こたえ under
# 答える.
_SPELLINGS: tuple[tuple[str, tuple[str, ...]], ...] = (
    # kana in the catalogue, kanji on the page
    ("でき", ("出来",)), ("くださ", ("下さ",)), ("わけ", ("訳",)),
    ("はず", ("筈",)), ("ため", ("為",)), ("おかげ", ("お陰", "お蔭")), ("ほしい", ("欲しい",)),
    ("すぎ", ("過ぎ",)), ("にしたがっ", ("に従っ",)), ("にわたっ", ("に渡っ", "に亘っ")),
    ("をもって", ("を以て", "を以って")),
    ("にこたえ", ("に応え",)), ("をこめ", ("を込め", "を籠め")), ("にかかわ", ("に関わ", "に拘わ")),
    ("もかかわ", ("も関わ", "も拘わ")), ("にとどまら", ("に留まら",)),
    ("にひきかえ", ("に引き換え", "に引きかえ")), ("にたえ", ("に堪え",)),
    ("につれ", ("に連れ",)), ("といえども", ("と雖も",)), ("といっても過言", ("と言っても過言",)),
    ("といったら", ("と言ったら",)),
    # kanji in the catalogue, kana on the page
    ("に即し", ("にそくし",)), ("を踏まえ", ("をふまえ",)), ("に越し", ("にこし",)),
    ("限っ", ("かぎっ",)), ("限ら", ("かぎら",)), ("に伴っ", ("にともなっ",)), ("に基づい", ("にもとづい",)),
    ("を問わ", ("をとわ",)), ("に応じ", ("におうじ",)), ("に加え", ("にくわえ",)),
    ("に先立っ", ("にさきだっ",)), ("に反し", ("にはんし",)), ("を通じ", ("をつうじ",)),
    ("に際し", ("にさいし",)), ("に沿っ", ("にそっ",)), ("に決まっ", ("にきまっ",)),
    ("に対し", ("にたいし",)), ("に関し", ("にかんし",)), ("に比べ", ("にくらべ",)),
    ("に見え", ("にみえ",)), ("が見え", ("がみえ",)), ("が聞こえ", ("がきこえ",)), ("と思", ("とおも",)),
    ("に行き", ("にいき",)), ("次第", ("しだい",)), ("通り", ("とおり", "どおり")),
    ("のが好き", ("のがすき",)),
)

# A spelling safe in one point only: 時 is とき in 〜とき and じ in
# 七時, and is held to its reading as well (_misread).
_POINT_SPELLINGS: dict[str, tuple[tuple[str, tuple[str, ...]], ...]] = {
    "〜とき": (("とき", ("時",)),),
    # (寝る前に: before, held to a time by _before_refused, plan 272)
    "〜まえに": (("まえに", ("前に",)),),
    # (失って初めて: the て form and 初めて in kanji, plan 272)
    "〜てはじめて": (("はじめて", ("初めて",)),),
    "何か／誰か／どこか": (("何か", ("なにか",)), ("誰か", ("だれか",))),
    # 事 where the construction is fixed around it (事が出来る, 事がある,
    # 事にする): not the bare nominalizer, 〜ことだ or 〜ことに, where
    # 事の次第, よくある事だ are "the matter"
    **{p: (("こと", ("事",)),) for p in (
        "〜ことができます", "〜ことがある", "〜ことにする", "〜ことになる", "〜ことはない", "〜ということだ",
        "〜ことなく", "〜に越したことはない", "〜に限ったことではない", "〜ないことには", "〜ないことはない",
        "〜ことになっている", "〜ことにしている", "〜までのことだ")},
}


# The よう that means "the way things look" is 様 on a page as often as it is
# よう: 同じ様な人, 雪の様に白い, 泣いている様です (plan 335). Only the points
# written on that word take the spelling -- 〜ようとする's よう is a
# volitional's ending -- and only where the tokenizer reads the kanji よう
# (_sama_for_you): 同様, 仕様, 様子 and お客様 are other words.
_YOU_POINTS = ("〜ような", "〜ように", "〜ようです", "〜ようになる", "〜ようにする", "〜ように言う",
               "〜かのようだ", "〜ようなら", "〜ようでは")
for _p in _YOU_POINTS:
    _POINT_SPELLINGS[_p] = (*_POINT_SPELLINGS.get(_p, ()), ("よう", ("様",)))


# A kanji cut short is still the word (と思, に行き); the same letters in
# kana are the start of others -- とおも of とおもしろい, にいき of
# にいきなり, にいた of 家にいた and にいたします, which is why 〜に至る
# has no kana spelling here at all. Written in kana, these keep their
# endings.
_BARE_KANA = frozenset({"とおも", "にいき"})


def _respelled(pattern: str, needles: tuple[str, ...]) -> tuple[str, ...]:
    """`needles` and each written in the other spelling of every word
    _SPELLINGS knows, in every combination (事が出来ます)."""
    out = list(needles)
    for segment, alternates in (*_SPELLINGS, *_POINT_SPELLINGS.get(pattern, ())):
        out += [n.replace(segment, alt) for n in list(out) if segment in n for alt in alternates]
    return tuple(n for n in dict.fromkeys(out) if n not in _BARE_KANA)


# ── A pattern in the other register (plan 188) ──────────────────
# The catalogue writes a point in one register and a sentence uses the
# other: 〜はずです is はずだ in a plain sentence, 〜わけだ is わけです in
# a polite one, 〜ところだった ところでした, 〜でなくてなんだろう
# なんでしょう; and speech contracts では to じゃ (どころじゃない,
# じゃあるまいし) and ている to てる (決まってる). Each is the same point.
# Not where the other register's spelling is another point's own --
# 〜そうです looks, 〜そうだ（伝聞） hears -- and not the copula point です
# ／だ itself, nor a だ that is no copula (〜あいだ's 間). And not 〜ことだ
# or 〜ものだ, whose noun + です in polite speech says what a thing is far
# more often than it advises or remembers (就労を拒否することです,
# 管理職を対象としたものです). A contraction is of the catalogue's own
# では, never of a voiced ては: あそんじゃいけない is 〜ちゃいけない／〜じゃ
# いけない's.
_ONE_REGISTER = frozenset({"〜ことだ", "〜ものだ"})
_REGISTERS = (("です", ("だ", "だっ")), ("でし", ("だっ",)), ("だ", ("です", "でし")), ("だっ", ("でし",)),
              ("だった", ("でした",)), ("だろう", ("でしょう",)))
_CONTRACTIONS = (("では", "じゃ"), ("ている", "てる"))

# The words a lesson names as its point's own short form or its point
# with a particle inside: 〜までのことだ's までだ (当然のことをしたまでだ),
# 〜に至る's には／にも (大事には至らない).
_SHORT_FORMS: dict[str, tuple[tuple[str, tuple[str, ...]], ...]] = {
    "〜までのことだ": (("までのことだ", ("までだ", "までです")),),       # (するべきことをしたまでです, plan 306)
    # (said short, as speech says it: 高すぎるっしょ, plan 272)
    "〜でしょう": (("でしょう", ("っしょ",)), ("でしょ", ("っしょ",))),
    # (the comma a list's last と takes before the question: お茶とコーヒー
    # と、どちらがいいですか, plan 272)
    "〜と〜とどちらが": (("とどちらが", ("と、どちらが", "と，どちらが")),),
    "〜に至る": (("に至", ("には至", "にも至")),),
    # 最中 as the predicate: 食事の最中だった, 会議の最中です
    "〜最中に": (("最中に", ("最中だ", "最中です", "最中でし", "最中だっ")),),
    # (plan 272) said without its も, or with よい: しなくていい, 任せていい,
    # 賜ってよい, 出せばよい; and もの said もん: やれるもんなら
    "〜てもいいです": (("てもいい", ("ていい", "てもよい", "てよい", "てもよろし", "てよろし")),
                    ("でもいい", ("でいい", "でもよい", "でよい", "でもよろし", "でよろし"))),
    "〜なくてもいいです": (("なくてもいい", ("なくていい", "なくてもよい", "なくてよい")),),
    "〜といい／〜たらいい／〜ばいい": (("ばいい", ("ばよい",)), ("たらいい", ("たらよい",)), ("だらいい", ("だらよい",))),
    "〜ものなら": (("ものなら", ("もんなら",)),),
    # (said short, as speech says it: 機長っていうのは, 猫っていう名前, plan 348)
    "〜というのは": (("というのは", ("っていうのは", "って言うのは")),),
    "〜という": (("という", ("っていう", "って言う")),),
    # (said short, 育成っていうと, 東京っていえば, and in the kanji
    # writing gives "say" too, 夏と言えば: plan 350)
    "〜というと／〜といえば": (("というと", ("と言うと", "っていうと", "って言うと")),
                          ("といえば", ("と言えば", "っていえば", "って言えば"))),
    # (the written negative: 信用してはならぬ, plan 272)
    "〜てはならない": (("てはならない", ("てはならぬ", "てはならず", "てはなるまい")),
                    ("ではならない", ("ではならぬ", "ではならず", "ではなるまい"))),
    # (plan 272, the fourth review: 発展に伴い、; 値段の割には; 汲んだもんじゃ;
    # 負けるはずがなかろう; 優しくなれる)
    "〜に伴って": (("に伴って", ("に伴い", "にともない")), ("にともなって", ("にともない",))),
    "〜わりに": (("わりに", ("割に", "わりには", "割には")),),
    "〜ものだ": (("ものだ", ("もんだ", "もんじゃ", "ものじゃ", "もんです")),),
    # (用があるもんで、先に帰るね: もので said short, plan 306)
    "〜もので": (("もので", ("もんで",)),),
    "〜ものだから": (("ものだから", ("もんだから",)),),
    "〜はずがない": (("はずがない", ("はずがなかろう", "はずはなかろう", "はずもない", "はずがありません")),),
    # (said without its が, as its lesson's "Spoken: わけない" says: 帰る
    # わけないよ, 帰るわけなくない？; held to a predicate by
    # _wakenai_refused, plan 350)
    "〜わけがない": (("わけがな", ("わけな",)), ("訳がな", ("訳な",))),
    "〜くなる／〜になる": (("くなる", ("くなれ",)), ("になる", ("になれ",))),
    # (ご + a する-noun, as the lesson's own 足元にご注意ください; and the
    # old imperative, おやめくだされ, plan 272)
    "お〜ください": (("お", ("ご", "御")), ("ください", ("くだされ", "下され"))),
    # (plan 272, the fifth review: 不手際により; 未開封のものに限り; 約束どおり;
    # ご命令とあらば; 申すではないか; 出たことはありますか)
    "〜によって": (("によって", ("により", "による")),),
    # (画面を通して: "Also を通して", as its lesson says -- the verb 通す,
    # whose 通じる it stands for here, is held apart by _threaded, plan 306)
    "〜を通じて": (("を通じ", ("を通し", "をとおし")), ("をつうじ", ("をとおし",))),
    "〜に限って": (("に限って", ("に限り", "にかぎり")),),
    "〜通りに": (("どおりに", ("どおり",)), ("通りに", ("通り", "とおり"))),
    # (幼く見える: an い-adjective's く, as the point's structure writes
    # it, plan 306)
    "〜に見える": (("に見え", ("く見え",)),),
    # (技術だけではない, それだけではなく: "not only", the copula's では
    # written out, plan 306)
    "〜だけでなく": (("だけでなく", ("だけではなく", "だけではない", "だけじゃなく", "だけじゃない")),),
    # (何だろう: the same "what", spelled in its kanji, plan 306)
    "〜でなくてなんだろう": (("なんだろう", ("何だろう", "なんであろう", "何であろう")),),
    "〜とあれば": (("とあれば", ("とあらば",)),),
    "〜じゃないか": (("じゃないか", ("ではないか", "じゃありませんか", "ではありませんか")),),
    # (行ったことのある人: が as の in a clause before its noun, plan 348)
    "〜ことがある": (("ことがあ", ("ことはあ", "こともあ", "ことのあ")), ("事があ", ("事はあ", "事もあ", "事のあ"))),
    # (old speech: なりませぬ, 叱られまするぞ; the west's じゃろう and
    # てまう, plan 272)
    "〜ます／〜ません": (("ません", ("ませぬ",)), ("ます", ("まする",))),
    # (said short too: 嘘だろ, うまいんだろ, plan 272)
    # (事実であろう: だろう written, plan 306)
    "〜だろう": (("だろう", ("じゃろう", "だろ", "であろう")),),
    # (before の and ん: 停めたはずなんだけど, 来るはずなのに, plan 272)
    "〜はずです": (("はずです", ("はずな",)),),
    # (plan 272, the sixth review: ご来社の際は; 見逃してはなるまい; 笑うたび;
    # 渡しちゃだめ; 今着いたとこ; 遠いようなのですが)
    "〜際に": (("際に", ("際は", "際の", "際も")),),
    "〜たびに": (("たびに", ("たび",)),),
    "〜ばかり": (("ばかり", ("ばっかり", "ばっか")),),
    # (closed on a guess: 低いのは、関心がないからだろう)
    "〜のは〜だ": (("だ", ("だろう", "でしょう")),),
    "〜ちゃいけない／〜じゃいけない": (("ちゃいけない", ("ちゃだめ", "ちゃダメ", "ちゃ駄目")),
                                ("じゃいけない", ("じゃだめ", "じゃダメ", "じゃ駄目"))),
    "〜ところだ": (("ところだ", ("とこだ", "とこです", "とこ")),),
    "〜ようです": (("ようです", ("ようなの", "ようなん")),),
    # (願うほどに: the ほど said with its adverbial に, plan 335)
    "〜ほど": (("ほど", ("ほどに",)),),
    # (plan 363, the forms the lessons name and the texts write: 君のおかげだ,
    # 雨のせいだ, 人のせいにする; 彼に比べると, 去年に比べれば; さよならと共に;
    # 降りそうもない; 東京をはじめとする都市, 彼を中心とした)
    "〜おかげで": (("おかげで", ("おかげだ", "おかげです", "おかげでし", "おかげか")),),
    "〜せいで": (("せいで", ("せいだ", "せいです", "せいでし", "せいに")),),
    "〜に比べて": (("に比べて", ("に比べると", "に比べれば", "に比べたら")), ("にくらべて", ("にくらべると", "にくらべれば", "にくらべたら"))),
    "〜とともに": (("とともに", ("と共に",)),),
    "〜そうにない": (("そうにな", ("そうもな",)),),
    "〜をはじめ": (("をはじめ", ("をはじめとする", "をはじめとして", "を始めとする", "を始めとして")),),
    "〜を中心に": (("を中心に", ("を中心として", "を中心とした", "を中心とする", "を中心にした")),),
    # (...and the twins the lessons name: 来ないとすると, 私にしてみれば,
    # 知ってるくせして, 笑わないではいられない, 亡くなったとのことだ,
    # 疲れてしょうがない)
    "〜とすれば": (("とすれば", ("とすると",)),),
    "〜にしたら": (("にしたら", ("にしてみれば", "にしてみたら")),),
    "〜くせに": (("くせに", ("くせして",)),),
    "〜ずにはいられない": (("ずにはいられな", ("ないではいられな",)),),
    "〜ということだ": (("ということだ", ("とのことだ", "とのことです", "とのことでし")), ("ということです", ("とのことです",))),
    "〜てしかたがない": (("てしかたがな", ("てしょうがな", "てしようがな", "て仕方がな", "てしょうがありま")),),
    # (drawn out: 待ってるよー, 行くね〜)
    "よ": (("よ", ("よー", "よ〜", "よぉ", "よっ")),),
    "ね": (("ね", ("ねー", "ね〜", "ねぇ", "ねっ")),),
    "〜てしまう": (("てしまう", ("てまう",)), ("でしまう", ("でまう",))),
    # (the plain register, まだ食べていない, まだたたんでない)
    "まだ〜ていません": (("ていません", ("ていない", "てない", "ていなかった")), ("でいません", ("でいない", "でない"))),
}


@lru_cache(maxsize=1)
def _surfaces() -> frozenset[str]:
    """Every point's pieces as written, senses dropped (〜そうだ（伝聞）
    is そうだ)."""
    out = set()
    for level in LEVELS:
        for point in GRAMMAR_POINTS_BY_LEVEL.get(level, []):
            for alt in alternatives(point.get("pattern", "")):
                for piece in alt.split("〜"):
                    piece = piece.split("（")[0].split("(")[0].strip(_TRIM)
                    if piece:
                        out.add(piece)
    return frozenset(out)


@lru_cache(maxsize=4096)
def _ends_in_copula(piece: str) -> bool:
    if not morphology.MORPHOLOGY_AVAILABLE:
        return False
    tokens = morphology.tokenize(piece) or []
    if len(tokens) > 2 and tokens[-1].lemma == "た":
        tokens = tokens[:-1]                    # ところだった: the copula's past
    return len(tokens) > 1 and _is_copula(tokens[-1])


def _registered(pattern: str, piece: str, needles: tuple[str, ...]) -> tuple[str, ...]:
    """`needles` and each in the other register and the spoken
    contraction (see above)."""
    out = list(needles)
    others = _surfaces() - {piece}
    # (A sense point is its own register: hearsay has no そうでした.)
    copula = (piece not in ("です", "だ") and not _qualified(pattern) and pattern not in _ONE_REGISTER
              and _ends_in_copula(piece))
    for n in needles:
        for ending, alts in _REGISTERS if copula else ():
            if n.endswith(ending) and len(n) > len(ending):
                out += [n[: -len(ending)] + a for a in alts if n[: -len(ending)] + a not in others]
    if piece.startswith("させ") and len(piece) > 3:
        # a 五段 verb's causative is せる: 持たせてください, 使わせていただく
        out += [n[1:] for n in needles if n.startswith("させ")]
    if piece == "だ" and len(alternatives(pattern)) == 1 and pattern != "です／だ":
        out += ["です", "でし", "だっ"]              # 〜のは〜だ's second half (…ことだった, plan 272)
    for written, said in _CONTRACTIONS:
        if written in piece and "ならでは" not in piece:
            out += [n.replace(written, said) for n in list(out) if written in n]
    for segment, alts in _SHORT_FORMS.get(pattern, ()):
        out += [n.replace(segment, a) for n in list(out) if segment in n for a in alts]
    stem = _written_stem(pattern, piece)
    if stem is not None:
        te, joined = stem
        out += [n[:-len(te)] + joined for n in list(out) if n.endswith(te) and len(n) > len(te)]
    return tuple(dict.fromkeys(out))


# A 五段 verb's て, by its row, and the stem a written clause closes on
# instead (plan 272): 先立って, 先立ち; 基づいて, 基づき.
_TE_TO_STEM = {"五段-タ行": ("って", "ち"), "五段-ワア行": ("って", "い"), "五段-ラ行": ("って", "り"),
               "五段-カ行": ("いて", "き"), "五段-ガ行": ("いで", "ぎ"), "五段-マ行": ("んで", "み"),
               "五段-バ行": ("んで", "び"), "五段-ナ行": ("んで", "に"), "五段-サ行": ("して", "し")}


@lru_cache(maxsize=None)
def _written_stem(pattern: str, piece: str):
    """(its て, the stem) where a pattern's piece ends on a verb's て
    after a particle, which writing closes a clause on with the verb's
    stem instead (plan 272): 〜に先立って is に先立ち in a notice, 〜につれ
    て につれ, 〜に関して に関し. Only a verb the catalogue writes in
    kanji, or one JMdict holds in that form (につれ, にわたり) -- におき
    is 置く's, never 〜において -- and never a stem another point is
    written as (につき)."""
    tokens = morphology.tokenize(piece) or []
    if len(tokens) == 1 and tokens[0].pos == "noun" and len(piece) > 2:
        tokens = [None] + (morphology.tokenize(piece[1:]) or [])      # につれて: one token to UniDic
    if len(tokens) < 3 or tokens[0] is not None and tokens[0].pos != "particle":
        return None
    verb, te = tokens[-2], tokens[-1]
    if verb.pos != "verb" or te.surface not in ("て", "で") or not te.conjunctive:
        return None
    if verb.ctype in _TE_TO_STEM:
        tail, stem = _TE_TO_STEM[verb.ctype]
        if not piece.endswith(tail):
            return None
    elif verb.ctype.startswith(("サ行変格", "上一段", "下一段")):
        tail, stem = te.surface, ""             # 関して 関し, 応じて 応じ, つれて つれ
    else:
        return None
    written = piece[:-len(tail)] + stem
    if not any("\u4e00" <= c <= "\u9fff" for c in verb.surface):
        # (a kana verb by JMdict's row of the stem, said as the て's row
        # is: に連れ as に連れて -- never につき, "per", for について)
        import content.vocab_jmdict_data as jmdict_db

        def said(kana: str) -> set[str]:
            return {w for row in jmdict_db.by_kana(kana, limit=3) if row.get("kana") == kana
                    for sense in jmdict_db.get_senses(row.get("kanji", ""), row.get("kana", "")) or []
                    for g in sense.get("glossary") or () for w in re.findall(r"[a-z]{3,}", g.lower())}
        if not said(written) & said(piece):
            return None
    if any(alt.strip("〜") == written for p in _catalogue_patterns() for alt in alternatives(p)):
        return None
    return tail, stem


@lru_cache(maxsize=1)
def _catalogue_patterns() -> tuple[str, ...]:
    return tuple(point.get("pattern", "") for level in LEVELS for point in GRAMMAR_POINTS_BY_LEVEL.get(level, []))


def _parts(pattern: str) -> list[tuple[tuple[str, ...], ...]]:
    """One entry per way the pattern may be written; each entry is the
    sequence of parts that must ALL appear, in order, each part given as
    the surfaces it may take.

    〜てください  -> [(("てください", "でください", "てくださ", …),)]
    から〜まで    -> [(("から", …), ("まで", …))]
    〜てあげる／〜てくれる -> one entry per alternative.
    """
    out = []
    for alt in alternatives(pattern):
        pieces = [p.strip(_TRIM) for p in alt.split("〜")]
        # stems() stops at two characters, where a substring stops being
        # evidence on its own. A one-character PATTERN is not a
        # substring guess though -- 「は」 is a point in the catalogue,
        # and on a tokenized sentence it is a particle token or it is
        # nothing -- so it keeps itself as its own needle.
        needles = [_registered(pattern, p, _respelled(pattern, _needles(p))) for p in pieces if p]
        if needles and all(needles):
            out.append(tuple(needles))
    return out


def _sense(pattern: str) -> bool:
    """Whether the pattern names a sense in a full-width parenthesis
    (〜を（移動）, 〜な（禁止）) -- not an optional letter in an ASCII one
    (可能形 〜(ら)れる, 〜なくして(は)), which _qualified also counts."""
    return "（" in pattern


def _qualified(pattern: str) -> bool:
    """Whether the pattern names a SENSE rather than a surface: 〜を（移動）
    is を with a verb of movement, 〜そうだ（伝聞） is そうだ meaning "I
    hear that". The parenthesis is the catalogue telling us the
    distinction is one of meaning — and every one of these has a plain
    sibling written the same way (を, 〜そうです), which is why the
    qualifier is there at all."""
    return "（" in pattern or "(" in pattern


# 連用形: the form a verb takes before ます, and the one a pattern
# written in the dictionary form actually appears in half the time --
# 〜くなる is 大きくなりました, まいる is まいります. A truncation
# (なる -> な) would match those too, and match everything else with it.
_RENYOKEI = {"う": "い", "く": "き", "ぐ": "ぎ", "す": "し", "つ": "ち",
             "ぬ": "に", "ぶ": "び", "む": "み", "る": "り"}


# ── The final word's own conjugations (plan 149) ────────────────
# stems() finds a conjugated pattern by cutting its letters: the final
# う-row mora (ことになる -> ことにな) and whole trailing words it takes
# for politeness (ます, です). It also cuts ない, なる, ある, する and いる
# as if they were politeness, and for a pattern those words ARE the
# meaning: 〜ことはない became ことは (言いたいことは), 〜ことがある ことが,
# 〜気がする 気が (気がついたら), 〜ことになる ことに. And a cut keeps what
# is left of the word, so the forms a cut cannot reach went unseen:
# 〜になる in なった (なっ), 〜気がする in 気がした (し), 〜に行きます in
# 行った. The final word is conjugated instead, by its class as the
# tokenizer names it, and the cuts that drop a whole meaning word go.
_GODAN = {  # row -> 連用形, 音便, 未然形, 仮定形/命令形, 意志 (…う)
    "カ行": ("き", "い", "か", "け", "こ"), "ガ行": ("ぎ", "い", "が", "げ", "ご"),
    "サ行": ("し", "し", "さ", "せ", "そ"), "タ行": ("ち", "っ", "た", "て", "と"),
    "ナ行": ("に", "ん", "な", "ね", "の"), "バ行": ("び", "ん", "ば", "べ", "ぼ"),
    "マ行": ("み", "ん", "ま", "め", "も"), "ラ行": ("り", "っ", "ら", "れ", "ろ"),
    "ワア行": ("い", "っ", "わ", "え", "お"),
}
_MEANING_WORDS = frozenset({"ない", "なる", "ある", "する", "いる"})
# The 五段 verbs whose 連用形 before ます is い (plan 193).
_ARU_HONORIFICS = ("いらっしゃる", "おっしゃる", "なさる", "くださる", "ござる")


@lru_cache(maxsize=4096)
def _conjugations(piece: str) -> tuple[str, ...]:
    """The piece with its final verb or adjective in each of its other
    forms (なる -> なり, なっ, なら, なれ, なろ), or () where the piece does
    not end in one in its dictionary form. 行く is the one 五段-カ行 verb
    whose て-form is 行って."""
    if not morphology.MORPHOLOGY_AVAILABLE or not piece:
        return ()
    # A piece that begins inside a word (くなる grows out of 大きく) is read
    # behind a stand-in for that word, or alone it tokenizes as nonsense.
    for stand_in in ("", "本", "大き", _DUMMY_STEM):
        tokens = morphology.tokenize(stand_in + piece)
        if not tokens:
            continue
        last = tokens[-1]
        word = last.surface
        if (last.cform.startswith("終止形") and piece.endswith(word)
                and last.pos in ("verb", "adjective", "auxiliary")):
            break
    else:
        return ()
    head, ctype = piece[: len(piece) - len(word)], last.ctype
    forms: list[str] = []
    if ctype.startswith("五段") and "-" in ctype:
        endings = _GODAN.get(ctype.split("-", 1)[1])
        if endings:
            forms = [word[:-1] + e for e in endings]
            if last.lemma == "行く":
                # 行って, never the い音便 of 書いて: ていい is て + いい
                # (しなくていい), no 〜ていく (plan 151)
                forms = [f for f in forms if f != word[:-1] + "い"] + [word[:-1] + "っ"]
            if piece.endswith(_ARU_HONORIFICS):
                # いらっしゃる, おっしゃる, なさる say い before ます, never り:
                # いらっしゃいます, おっしゃいました (plan 193)
                forms.append(word[:-1] + "い")
    elif ctype.startswith(("上一段", "下一段")):
        forms = [word[:-1], word[:-1] + "れ", word[:-1] + "ろ"]
    elif ctype == "サ行変格" and word.endswith("する"):
        forms = [word[:-2] + e for e in ("し", "さ", "せ")]
    elif ctype == "カ行変格":
        forms = [word[:-1]] if word.endswith("来る") else [word[:-2] + e for e in ("き", "こ")]
    elif ctype == "形容詞" or ctype.startswith(("助動詞-ナイ", "助動詞-タイ", "助動詞-ラシイ")):
        forms = [word[:-1] + e for e in ("く", "かっ", "けれ")]
    out = [head + f for f in forms]
    if word == "ない":
        out += _polite_negative(tokens, head, ctype)
        # (and as rough speech says it: 一度しか言わねえ, 負けるわけには
        # いかねえ, plan 272)
        out += [head + "ねえ", head + "ねー", head + "ねぇ"]
    if piece[:1] in "てた":
        # Voiced after ん and い音便 (読んで, 死んだ), as stems() voices.
        out += [("で" if piece[0] == "て" else "だ") + f[1:] for f in out]
    return tuple(dict.fromkeys(out))


def _polite_negative(tokens, head: str, ctype: str) -> list[str]:
    """A pattern ending in ない, as polite speech says it: ない after a
    noun or a particle is ありません (〜はずがありません, 〜に違いありません),
    and after a verb it is the verb's 連用形 + ません (〜ないといけません is
    いけ + ません, 〜てはならない なり + ません). The cut that used to find
    these took the ない off, and with it the negation (plan 149)."""
    if not head:
        # ない as a part on its own (〜しか〜ない's second half): after a
        # noun ありません, after a verb ません (水しか飲みません).
        return ["ありません", "ありませ", "ません"]
    if not ctype.startswith("助動詞-ナイ"):
        return [head + "ありません", head + "ありませ"]
    if len(tokens) < 2 or tokens[-2].pos not in ("verb", "suffix") or not tokens[-2].ctype:
        return []                           # (a suffix that conjugates: かねない, かねません)
    verb = tokens[-2]
    if not head.endswith(verb.surface):
        return []
    stem = head[: len(head) - len(verb.surface)]
    vtype = verb.ctype
    if vtype.startswith(("上一段", "下一段")) or vtype == "サ行変格":
        renyo = verb.surface
    elif vtype.startswith("五段") and "-" in vtype and vtype.split("-", 1)[1] in _GODAN:
        row = _GODAN[vtype.split("-", 1)[1]]
        if not verb.surface.endswith(row[2]):
            return []
        renyo = verb.surface[:-1] + row[0]
    else:
        return []
    # And ありません beside it: さしつかえない is 差し支える + ない to the
    # tokenizer and 差し支え + ない to a writer (さしつかえありません), as
    # is 違いない (違いありません).
    return [stem + renyo + "ません", stem + renyo + "ませ", head + "ありません", head + "ありませ"]


def _drops_meaning(full: str, cut: str) -> bool:
    """Whether a cut of `full` removed a whole word the pattern means --
    ない, なる, ある, する or いる -- rather than politeness or the copula."""
    return full.startswith(cut) and full[len(cut):] in _MEANING_WORDS


def _needles(piece: str) -> tuple[str, ...]:
    """The surfaces one part of a pattern may take.

    stems() gives the citation form and the truncations that survive
    inflection (〜てしまう -> てしまう, てしま). A TRUNCATION has to stay
    distinctive to be worth matching: もうす truncates to もう, which is
    the adverb in もう暗くなった and nothing to do with the humble verb;
    います truncates to いま, which is inside しまいました. The citation
    form itself is never held to that -- 「は」 and 「〜し」 are patterns
    two characters long and one character long, and a sentence writes
    them exactly as the catalogue does.
    """
    full = piece.strip()
    found = [full] if full else []
    if len(full) >= 3 and full[-1] in _RENYOKEI:
        found.append(full[:-1] + _RENYOKEI[full[-1]])
    # A conjugation is held to the rule a truncation is -- except where the
    # piece is a particle or an ending and する, whose 連用形 and 未然形 are
    # one kana: がします, 強くします, コーヒーにします are the point in its
    # polite form, and the shape its lessons teach (a particle, then the
    # verb) is what keeps がし off the letters of 探します (plan 188).
    suru = len(full) > 2 and full.endswith("する")
    found += [c for c in _conjugations(full) if _distinctive(c) or (suru and len(c) >= 2)
              # (ない said roughly, a part of its own: 一度しか言わねえ, plan 272)
              or (full == "ない" and c in ("ねえ", "ねー", "ねぇ"))]
    found += [n for n in stems(piece) if n != full and _distinctive(n) and not _drops_meaning(full, n)]
    if len(full) >= 2 and full[0] in "たて" and not full.startswith(_NEVER_VOICED):
        # The voiced citation is the citation (読んだら, 飲んだり, 読んでも),
        # not a truncation to be held to _distinctive: it was dropped as
        # two hiragana, and 読んだら had no 〜たら (plan 151).
        found.insert(1, ("だ" if full[0] == "た" else "で") + full[1:])
    if full.startswith(_NEVER_VOICED):
        # stems() voices a pattern's first た／て as a verb's past or te
        # ending voices after ん (読んだら, 読んで); the た of ため, たび,
        # たい, たがる is another word, and だめに is 駄目 + に, not
        # 〜ために (plan 151).
        found = [n for n in found if not n.startswith(("だ", "で"))]
    return tuple(dict.fromkeys(found))


# Pattern openings whose た is not the past auxiliary, so never voiced.
_NEVER_VOICED = ("ため", "たび", "たい", "たく", "たがる", "たとえ", "たりとも", "たる")


@lru_cache(maxsize=1)
def _catalogue() -> tuple[tuple[str, str, tuple, tuple], ...]:
    """(level, pattern, parts, examples) for every point worth looking
    for. Built once from the catalogue; `examples` rides along so a
    point's own sentences can teach the matcher what it looks like.

    A sense-qualified point written with a plainer point's surface
    (〜を（移動） and を are both を) is kept since plan 149, and yields
    to the plain one wherever both land on the same span (_shadowed):
    nothing in the text says which を is meant, and claiming both puts
    two chips on one particle, one of them a guess. Where the lessons
    show the two apart -- the に of しずかに is the copula's adverbial
    form and the plain に a particle after a noun; the "but" が follows a
    clause and the subject が a noun -- only one of them can match, and
    the sense the sentence shows is taught. Until plan 149 the
    qualified point was dropped outright, and しずかに had no rule."""
    entries = []
    for level in LEVELS:
        for point in GRAMMAR_POINTS_BY_LEVEL.get(level, []):
            pattern = point.get("pattern", "")
            # (a point that groups others is read from its parts, never by
            # its letters: study/grammar_groups, plan 364; nor is one whose
            # letters are other words' as often: study/grammar_rules)
            if (not pattern or pattern in AMBIGUOUS or pattern in grammar_groups.GROUPS
                    or pattern in grammar_rules.RULE_ONLY):
                continue
            parts = _parts(pattern)
            if not parts:
                continue
            examples = tuple(
                ex.get("jp", "") for ex in point.get("examples", []) if ex.get("jp")
            )
            entries.append((level, pattern, tuple(parts), examples))

    return tuple(entries)


def _needle_set(parts) -> set[str]:
    return {n for alt in parts for part in alt for n in part}


def _apart(q_shape, p_shape) -> bool:
    """Whether two points' lessons show them as different words: every
    pair of their spellings differs in what the point is (heads) or in
    the kind of word it follows. A shape with nothing learned shows
    nothing apart."""
    if not q_shape or not p_shape:
        return False
    for q_heads, q_befores, *_q in q_shape:
        for p_heads, p_befores, *_p in p_shape:
            if not q_heads or not p_heads:
                return False
            if q_heads & p_heads and _befores_kinds(q_befores) & _befores_kinds(p_befores):
                return False
    return True


def _joined_apart(q_level: str, q: str, p_level: str, p: str) -> bool:
    """Whether every spelling of one is a conjunctive particle and every
    spelling of the other a case particle (_joins)."""
    qj, pj = set(_joins(q_level, q)), set(_joins(p_level, p))
    return (qj == {"conj"} and pj == {"case"}) or (qj == {"case"} and pj == {"conj"})


def _befores_kinds(befores) -> set[str]:
    return {"nominal" if b in _NOMINAL else "predicate" if b in ("verb", "adjective", "auxiliary") else b
            for b in befores} - {""}


@lru_cache(maxsize=1)
def _shadowed() -> frozenset[str]:
    """The sense-qualified points written with a plainer point's surface
    whose lessons do not show them apart from it (see _catalogue): 〜を
    （移動） and を, 〜で（理由） and で, 〜て（理由） and 〜て、〜て. Each
    is never reported, as before plan 149. A qualified point its lessons
    DO show apart (〜く／〜に（副詞形）, 〜が（逆接）) is kept, and yields
    only on a span a plain point holds too."""
    entries = _catalogue()
    # A sibling shares the sense point's surface: a point written in one
    # piece with a spelling in common, or one in several pieces that are
    # all the sense point's own (〜て、〜て is て twice). 〜は〜が is not
    # 〜が（逆接）'s: its は is no part of that point.
    plain = [(level, pattern, parts) for level, pattern, parts, _ex in entries if not _qualified(pattern)]
    out = set()
    for level, pattern, parts, _ex in entries:
        if not _sense(pattern) or pattern in _RULE_ONLY:
            # (A point read by its rule alone is never a guess at letters.)
            continue
        needles = _needle_set(parts)

        def sibling(p_parts) -> bool:
            if all(len(alt) == 1 for alt in p_parts):
                return bool(_needle_set(p_parts) & needles)
            return all(set(part) & needles for alt in p_parts for part in alt)

        siblings = [(lv, p) for lv, p, pp in plain if sibling(pp)]
        if any(not _apart(_shape(level, pattern), _shape(lv, p)) and not _joined_apart(level, pattern, lv, p)
               for lv, p in siblings):
            out.add(pattern)
    return frozenset(out)


def _inflects_as_adjective(tokens, start: int) -> bool:
    """Whether the ending at `start` is ない or たい, which take くなる as
    an い-adjective does (plan 272): もたなくなった, いなくなった,
    食べたくなる."""
    t = next((t for t in tokens if t.start <= start < t.end), None)
    return t is not None and t.lemma in ("ない", "無い", "たい") and t.surface.endswith("く")


def _distinctive(needle: str) -> bool:
    """The old rule, kept for the points whose own examples cannot teach
    this matcher anything: a two-character all-hiragana needle is not
    evidence on its own. 〜なり reduces to なり, which is inside every
    ...になりました."""
    return len(needle) >= 3 or any(not ("぀" <= c <= "ゟ") for c in needle)


def _find_all(text: str, needle: str) -> list[int]:
    out, at = [], text.find(needle)
    while at != -1:
        out.append(at)
        at = text.find(needle, at + 1)
    return out


def _copula_de_at(tokens, start: int) -> bool:
    """Whether the で at `start` is the copula's after a な-adjective or a
    noun (plan 272): 冷静ではいられない, as 休んではいられない is a verb's."""
    i = _index_at(tokens, start)
    return (i is not None and i > 0 and tokens[i].surface == "で" and _is_copula(tokens[i])
            and tokens[i - 1].pos in ("other", "noun"))


def _made_into(tokens, start: int) -> bool:
    """Whether the に at `start` follows a noun a thing is made into, the
    thing taken by を before it in its clause (plan 272): スクリーンタイム
    を三時間以内にする -- never コーヒーにする, "I'll have coffee", which
    acts on nothing."""
    i = _index_at(tokens, start)
    if i is None or i == 0 or tokens[i - 1].pos not in ("noun", "suffix") or tokens[i - 1].surface in _SET_ON:
        return False
    if _a_made_state(tokens[i - 1]):
        return True                     # (キャベツはざく切りにし, 強火にして: the cook's thing, said or not)
    if tokens[i - 1].surface.endswith(("焼き", "煮", "揚げ", "炒め", "茹で", "漬け")) and len(tokens[i - 1].surface) > 2 \
            and any(u.surface in _MADE_STATES or u.surface in ("分", "秒") for u in tokens[_sentence_start(tokens, i):i - 1]):
        return True                     # (中火で5分蒸し焼きにします: cooked so -- no すき焼きにします, a dish chosen, plan 272)
    for k in range(i - 1, _sentence_start(tokens, i) - 1, -1):
        u = tokens[k]
        if u.pos == "particle" and u.surface == "を":
            return True
        # (only the noun phrase before it: its words, の, a な or a number --
        # the を of 成果をまとめたデータが一瞬にして is another verb's)
        if not (u.pos in ("noun", "suffix", "pronoun", "adnominal", "prefix") or (u.pos == "particle" and u.surface == "の")
                or (u.pos == "auxiliary" and u.surface == "な") or u.pos == "other"):
            return False
    return False


# The states a thing is made into that no one chooses as a dish or a
# day (plan 272): a cut (ざく切り, みじん切り), a heat (強火), a switch
# (オン) -- キャベツはざく切りにし is the cabbage made so, never "I'll
# have the chunks".
_MADE_STATES = frozenset({"強火", "中火", "弱火", "とろ火", "オン", "オフ", "半分", "倍", "空", "から", "満タン",
                          "最大", "最小", "ゼロ", "逆", "反対", "裏返し", "粉々", "ばらばら", "バラバラ", "ぺちゃんこ"})


def _a_made_state(t) -> bool:
    return t.pos == "noun" and (t.surface in _MADE_STATES or (t.surface.endswith("切り") and len(t.surface) > 2))


# The nouns a point is built as を + noun + に on (〜をもとに, 〜を中心に,
# 〜を前に): no thing is made into them (plan 272).
_SET_ON = frozenset({"もと", "基", "元", "前", "中心", "対象", "参考", "基本", "契機", "きっかけ", "皮切り", "境", "最後",
                     "頼り", "背景", "舞台", "前提", "抜き", "よそ", "目", "目当て", "目的", "限り",
                     # (手にする, "to get hold of", an idiom of its own)
                     "手"})


# The points a decision or an outcome takes after a quote of it (plan
# 272): …ってことにする, …ということになる.
_SETTLED_AS_SAID = frozenset({"〜ことにする", "〜ことになる"})


def _find_spans(text: str, needle: str) -> list[tuple[int, int]]:
    """(start, end) of each place `needle` is written in `text` -- and
    across the space a text for children puts between its words: よるに
    なると is 〜になる's, おうちが ありました 〜があります's (plan 272)."""
    out = [(at, at + len(needle)) for at in _find_all(text, needle)]
    if len(needle) > 1 and (" " in text or "\u3000" in text):
        spaced = "[ \u3000]?".join(re.escape(c) for c in needle)
        out += [(m.start(), m.end()) for m in re.finditer(spaced, text) if m.end() - m.start() > len(needle)]
    return out


def _anchored(start: int, end: int, starts: set[int], ends: set[int],
              inside: dict[int, str], word_start: dict[int, int]) -> bool:
    """Whether a span sits on word boundaries — rule 1 above.

    Either end of a hit may fall inside an INFLECTING word, and only
    inside one: a pattern is written in a citation form that a real
    sentence conjugates at both ends. 〜くて begins inside 大きく;
    〜てしまう ends inside しまい (なくしてしまいました); 〜くなる does
    both at once (大きくなりました). A noun is not inflecting, which is
    what makes 天気がいい not 〜気がする.

    The one thing a hit may never be is the FRONT OF A SINGLE WORD --
    starting where a word starts and stopping inside that same word. It
    would be reading half a word and calling it a pattern: the で of
    です is not the で of 〜くて／〜で, and です is not two things.
    """
    if start not in starts and inside.get(start, "") not in _INFLECTING:
        return False
    if end in ends:
        return True
    if inside.get(end, "") not in _INFLECTING:
        return False
    return word_start.get(end, -1) > start


@lru_cache(maxsize=4096)
def _shape(level: str, pattern: str) -> tuple[tuple[frozenset[str], frozenset[str], bool, frozenset[str], frozenset[str]], ...]:
    """What the point looks like in its own example sentences — rule 3.

    One entry per spelling the point may be written in (〜くなる／〜になる
    is two), because a point's spellings do not behave alike: 〜になる
    stands on its own に and attaches to a noun, while the 〜くなる
    beside it grows out of the adjective in front of it. Each entry is
    (the parts of speech the spelling is realized BY, the parts of
    speech it attaches TO, whether it always stands on a word of its
    own, the meaning-bearing forms the word it ends in is seen in --
    "" for plain inflection -- and the parts of speech of the word it
    ends in, plan 150).

    The first two are sets rather than the pairs they were read from:
    four example sentences cannot enumerate every context a point occurs
    in, and a pair not among them would be a miss rather than a
    judgement. Each half on its own is what the catalogue's `structure`
    line says in prose — 「noun + の + noun」 is the possessive の,
    attached to a noun; 「verb dictionary form + の」 is the nominalizer,
    attached to a verb. Same particle, and the word in front of it is
    the difference, which is exactly what separates わたしのかさ from
    走るのが好き.

    An entry of empty sets means "nothing to check against" — no
    morphology when the lessons were read, or a lesson whose sentences
    conjugate past what this matcher can follow — not "nothing
    allowed"; see _shaped.
    """
    entry = _by_name().get((level, pattern))
    if entry is None:
        return ()
    _, _, parts, examples = entry

    # Read without a shape to check against — there is none yet; this is
    # where one comes from — so an example can hand back a second,
    # accidental hit beside the one it was written for.
    seen: list[list[tuple[bool, str, str, str, int]]] = [[] for _ in parts]
    tails: list[list[tuple[bool, str, str, str, int]]] = [[] for _ in parts]
    closes: list[list[tuple[bool, bool, int]]] = [[] for _ in parts]
    for index, sentence in enumerate(examples):
        tokens = morphology.tokenize(sentence)
        if not tokens:
            continue
        starts = {t.start for t in tokens}
        ends_at = {t.end for t in tokens}
        for start, end, pos, _c, spelling, _segments in _hits(sentence, tokens, parts):
            seen[spelling].append((start in starts, pos, _before(start, tokens), _ending(end, tokens), index))
            tails[spelling].append((start in starts, _tail(end, tokens), "", "", index))
            closes[spelling].append((start in starts, end in ends_at, index))

    out = []
    for signatures, ends, closed in zip(seen, tails, closes):
        # When the lessons show a spelling standing on a word of its
        # own, that is what it is, and whatever the same needle also hit
        # inside some other word is that sentence's coincidence: the し
        # of なくして is not the 〜し that lists reasons.
        standing = [sig for sig in signatures if sig[0]]
        kept = standing or signatures
        # Every signature they show, not the ones they agree on: a
        # pattern that attaches to a noun in one sentence and a verb in
        # the next is not in disagreement with itself. Holding them to a
        # majority was measured against the catalogue and cost six
        # points of recall to shave a twentieth off the false hits — the
        # wrong way round for a breakdown, where a missing rule is a
        # rule left untaught. The one exception is a coincidence that
        # stands on a word of its own (_without_coincidences).
        out.append((
            _without_coincidences(kept),
            frozenset(before for _s, _h, before, _e, _i in kept),
            bool(kept) and all(stood for stood, _h, _b, _e, _i in kept),
            # The form the word the hit ends in is in, where that form
            # means something: 〜てください ends in ください, the
            # imperative, in every lesson, and 教えてくださいました
            # ends in the same verb in the 連用形 -- the honorific,
            # which is 〜てくださる's lesson and not this one's.
            frozenset(ending for _s, _h, _b, ending, _i in kept),
            # The kind of word it ends in (plan 150): the lessons of
            # 〜でも end on も, a particle, and the でも of 学校でもらった
            # ends inside もらった, a verb -- で, and the first letter of
            # the next word.
            _without_coincidences([e for e in ends if e[0]] or ends),
            # Whether it always ends where a word ends (plan 151): 〜ておく
            # and 〜たら do in every lesson, and どうしておくれた (どうして +
            # 遅れた) and やられたらしく (た + らしい) stop inside a word.
            bool(closed) and all(c for stood, c, _i in ([x for x in closed if x[0]] or closed)),
        ))
    return tuple(_pooled(out))


@lru_cache(maxsize=4096)
def _joins(level: str, pattern: str) -> tuple[str, ...]:
    """Per spelling, what kind of particle the point is when its lessons
    show it as one (plan 149): "conj" where every lesson has it as a
    conjunctive particle (接続助詞: the "but" が of 雨だが, the
    conditional と, the "because" から), "case" where none does (the
    subject が, "and" と, "from" から), "" where it is no particle or the
    lessons show both. The tokenizer tells the two apart, and they are
    different words spelled alike."""
    entry = _by_name().get((level, pattern))
    if entry is None:
        return ()
    _, _, parts, examples = entry
    seen: list[list[tuple[bool, int, str]]] = [[] for _ in parts]
    for index, sentence in enumerate(examples):
        tokens = morphology.tokenize(sentence)
        if not tokens:
            continue
        first = {t.start: t for t in tokens}
        for start, _end, pos, _c, spelling, _segments in _hits(sentence, tokens, parts):
            token = first.get(start)
            if pos == "particle" and token is not None:
                seen[spelling].append((True, token.conjunctive, index))
    # A reading one lesson shows only beside the other is that
    # sentence's coincidence, as _without_coincidences rules for parts
    # of speech: 行きたいですが、お金がありません has a subject が too.
    out = []
    for signatures in seen:
        kinds = _without_coincidences([(s, str(conj), "", "", i) for s, conj, i in signatures])
        out.append("conj" if kinds == {"True"} else "case" if kinds == {"False"} else "")
    return tuple(out)


def _pooled(shapes):
    """Each spelling's shape, with the words it may attach to shared
    among the spellings that are the same kind of word.

    です／だ is one point in two registers, and its lessons show the
    polite spelling four times and the plain one once -- after しずか.
    Read apart, だ learned that it follows a na-adjective and nothing
    else, and 夜だ, 学生だ, every plain sentence ending in a noun, had no
    copula. Where two spellings are realized by the same parts of speech
    and stand the same way, they are the same word written two ways, and
    what one attaches to the other may too. Spellings that are different
    kinds of word keep their own: 〜になる stands on its own に after a
    noun, while 〜くなる grows out of the adjective in front of it.
    """
    return [
        (heads, befores.union(*(b for h, b, s, *_r in shapes if h == heads and s == stands))
         if heads else befores, stands, endings, tails, closes)
        for heads, befores, stands, endings, tails, closes in shapes
    ]


def _without_coincidences(kept) -> frozenset[str]:
    """The parts of speech a spelling is realized by, less the ones a
    lesson shows only by accident.

    安いし、近いし、この店にします。 shows 〜し as the particle it is
    twice, and once more as the し of します -- a verb, standing on a
    token of its own, so the rule above does not catch it. Learned, it
    taught the matcher that 〜し may be the し of any する, and
    食べようとしました was listing reasons. A reading seen in one lesson
    only, and there only beside another reading of the same point, is
    that sentence's coincidence: the sentence was written to show the
    point, and it shows it in the other reading. A reading seen in two
    lessons, or alone in one, is the point's -- which keeps a point
    that really is realized two ways (a particle in one sentence, an
    auxiliary in the next), and costs nothing measured over the
    catalogue.
    """
    sentences_of: dict[str, set[int]] = {}
    readings_in: dict[int, set[str]] = {}
    for _stood, pos, _before, _ending, index in kept:
        sentences_of.setdefault(pos, set()).add(index)
        readings_in.setdefault(index, set()).add(pos)
    return frozenset(
        pos for pos, sentences in sentences_of.items()
        if len(sentences) >= 2 or any(readings_in[i] == {pos} for i in sentences)
    )


@lru_cache(maxsize=1)
def _by_name() -> dict[tuple[str, str], tuple]:
    return {(e[0], e[1]): e for e in _catalogue()}


def _ending(end: int, tokens, by_mase: bool = False) -> str:
    """The form of the word a hit ends in, where the form carries a
    meaning of its own (_MEANING_FORMS): the imperative, the
    volitional. "" for any other, which is inflection. `by_mase`: the
    form the ませ after it gives it, the order (お申し付けくださいませ,
    plan 272)."""
    for k, t in enumerate(tokens):
        if t.start < end <= t.end:
            # (the copula's だろう is a guess, no one's volition: 低いのは、
            # 関心がないからだろう, plan 272)
            head = "" if t.lemma in ("だ", "です", "じゃ", "や") else _form_head(t.cform)
            nxt = tokens[k + 1] if k + 1 < len(tokens) else None
            if by_mase and nxt is not None and nxt.lemma == "ます" and nxt.cform.startswith("命令形"):
                head = _form_head(nxt.cform)
            return head if head in _MEANING_FORMS else ""
    return ""


def _tail(end: int, tokens) -> str:
    """The part of speech of the word a hit ends in: the token holding
    its last letter."""
    t = _tail_token(end, tokens)
    if t is None:
        return ""
    # ない is an ending whatever the tokenizer calls it -- an adjective
    # after a く or a は (高くない, ではない), an auxiliary after a verb --
    # and a word only after a noun (遠慮ない, 間違いない).
    i = tokens.index(t)
    if t.lemma in ("ず", "ます") and i >= 1:
        # ありません is ない said politely, and ends as ない would after the
        # same word: 相違ありません is 相違ない (plan 188).
        k = i - 1 if t.lemma == "ず" else i
        # (Only the negative: 二十六キロあります is ます's own, plan 272.)
        if k >= 1 and tokens[k].lemma == "ます" and tokens[k].surface == "ませ" and tokens[k - 1].lemma in ("有る", "ある"):
            i, t = k - 1, tokens[k - 1]
            return "auxiliary" if i == 0 or tokens[i - 1].pos not in ("noun", "pronoun") else "adjective"
    if t.lemma in _CONTRACTED and t.pos == "auxiliary":
        return "verb"                       # 決まってる's てる is ている's いる (plan 188)
    if t.lemma in ("無い", "ない"):
        if i == 0 or tokens[i - 1].pos not in ("noun", "pronoun"):
            return "auxiliary"
    return t.pos


def _tail_token(end: int, tokens):
    for t in tokens:
        if t.start < end <= t.end:
            return t
    return None


_FUNCTION = frozenset({"particle", "auxiliary", "symbol"})


def _coarse_kind(pos: str) -> str:
    return "function" if pos in _FUNCTION else "content"


_PREDICATE_NOUNS = ("こと", "もの", "ところ", "予定", "わけ")
# A noun + だ point whose lesson names its negative as its own: 〜ものだ's
# "Negative: ものではない (one shouldn't)". Every other one's negative is
# another point or no point (plan 188).
_NEGATES_ITSELF = frozenset({"〜ものだ"})


def _opens_negative(tokens, k: int) -> bool:
    """Whether the copula at tokens[k] opens a negative: で or じゃ, は or
    も, then ない or ありません."""
    return (k + 2 < len(tokens) and tokens[k].surface in ("で", "じゃ") and tokens[k + 1].surface in ("は", "も")
            and _negative_at(tokens, k + 2))


@lru_cache(maxsize=None)
def _noun_da(pattern: str) -> bool:
    """Whether the pattern is a noun made a predicate by its copula:
    〜ことだ, 〜ものだ, 〜ところだ, 〜ということだ, 〜予定だ."""
    return any(alt.endswith(tuple(n + "だ" for n in _PREDICATE_NOUNS)) for alt in alternatives(pattern))


@lru_cache(maxsize=None)
def _ends_in_da(pattern: str) -> bool:
    return any(alt.endswith("だ") for alt in alternatives(pattern))


_OPENERS = frozenset("「『（(【〈《")


def _before_token(start: int, tokens):
    """The word a hit attaches to — the last token ending at or before
    it starts, looking past a closing quote or bracket (「犯人」が is a
    noun and が, the 」 is typography) — or None at a sentence's start."""
    found = None
    for t in tokens:
        if t.end > start:
            break
        if t.pos == "symbol" and t.surface in _CLOSERS:
            continue
        found = t
    return found


def _before(start: int, tokens) -> str:
    """The part of speech of the word a hit attaches to (_before_token).

    "" when there is no such word, which is a sentence beginning rather
    than a context: 「食べようとしました」 as a fragment has nothing in
    front of 食べよう, and the point is no less present for it. The
    caller reads "" as "nothing to check" rather than as a shape of its
    own, or a lesson's four examples — all of them whole sentences with
    a subject — would rule out the fragment a learner actually typed.
    """
    token = _before_token(start, tokens)
    return token.pos if token is not None else ""


# ── What a point attaches to, by kind of word (plan 149) ─────────
# A lesson's four or five sentences name the parts of speech a point
# was SEEN after, and until plan 149 that list was the whole of what it
# could attach to: は had been seen after a noun, so 彼は (a pronoun),
# 私たちは (たち is a suffix) and では (a particle) had no は. Measured
# over 4,000 of JMdict's example sentences, the basic particles lost
# ~1,900 occurrences that way, the commonest miss after the plain past.
# A lesson that shows a noun shows a KIND of word, and the kind is what
# is checked now -- a noun, a pronoun, a suffix (たち, さん, 年) and a
# 形状詞 (a な-adjective's stem, "other" to morphology) are one kind.
#
# Two more readings, each narrower than the kind it opens:
#
#   * a phrase closed by a case particle is a noun phrase to a point
#     that is itself a particle -- 東京からの, 学校では, だけを -- and to
#     nothing else: 天気は次第に is not 〜次第だ.
#   * a lesson that shows a verb admits an auxiliary after one (食べたの,
#     施行されます, 行かれれば). Never the other way: 〜ことがある's
#     lessons show it after た, and 助けあうことが is not it.
#
# What stays exact: an adjective (近いところ is a place, not
# 〜ところだ), and a conjunctive particle, which ends a verb phrase a
# point after it is usually its own construction's (てから, ても). A
# sentence-final particle may follow another (よね, かな).
_NOMINAL = frozenset({"noun", "pronoun", "suffix", "other"})
_FINAL_PARTICLES = frozenset({"よ", "ね", "な", "わ", "さ", "ぞ", "ぜ"})
_CLOSERS = frozenset("」』）)】〉》\"'”’")
_COMMAS = frozenset("、，,")
_TRAILS = frozenset({"…", "‥", "……"})


def _is_final_hit(start: int, tokens) -> bool:
    """Whether the particle at `start` is one of the sentence-final set
    and nothing but more particles and marks follows it in its sentence
    -- いいかね。例の件で話がある closes its first sentence on ね (plan
    272)."""
    after = False
    for k, t in enumerate(tokens):
        if t.start == start:
            if t.surface not in _FINAL_PARTICLES and t.surface.rstrip("〜ー～") not in _FINAL_PARTICLES:
                return False
            after = True
            continue
        # (...or trails off, マジかよ…このダンジョン, or calls whoever it
        # is said to, 見ないでよ、バカ！, plan 272)
        if after and t.pos == "symbol" and (t.surface in _UTTERANCE_ENDS or t.surface in _TRAILS or _ends_a_line(t)):
            # (...or a post's line ends on its emoji, its hashtag or an aside
            # in brackets: 来てね〜🎮 #ゲーム, やめてよー（笑）, plan 272)
            return True
        if after and t.pos == "symbol" and t.surface in _COMMAS and _a_call_from(tokens, k):
            return True
        if after and t.pos not in ("particle", "symbol"):
            return False
    return after


def _polite_noun(tokens, token, start: int) -> bool:
    """Whether `token` is a verb's stem the polite お or ご makes a noun
    of, before the particle a noun takes (plan 272): おすすめは, お知らせが
    -- never the に of お待ちになる, which is お〜になる's."""
    k = tokens.index(token)
    at = next((t for t in tokens if t.start == start), None)
    # (...or the copula: お呼びでございます, "is calling for you".)
    if at is None or not ((at.pos == "particle" and at.surface in ("は", "が", "を", "も", "の", "と", "や"))
                          or (at.pos == "auxiliary" and at.lemma in ("だ", "です"))):
        return False
    if token.conjunctive and k >= 1:
        # ...or a noun in kana UniDic read as a て form: きってを, 切手.
        from study.card_lookup import resolve_te_noun
        return resolve_te_noun(tokens, k - 1) is not None
    return (token.pos == "verb" and token.cform.startswith("連用形-一般") and k >= 1
            and tokens[k - 1].pos == "prefix" and tokens[k - 1].surface in ("お", "ご", "御"))


def _attaches(start: int, tokens, befores, heads, exact: bool = False) -> bool:
    """Whether the word a hit attaches to is one its lessons allow (see
    above). `heads` is what the point itself begins with.

    A lesson that shows nothing in front (every example opens with the
    point) holds a conjunction to the start of a clause -- ところで,
    それから -- but not a pronoun, which is a word wherever it stands
    (何か, 誰も). A comma in front of a particle says nothing either
    way: the quotation's と comes after one (…だ、と言った).

    `exact` is for a point the catalogue marks as a sense (_qualified):
    〜な（禁止） is な after a verb's dictionary form, and the な of
    だろうな or よな is not it -- such a point keeps the very words its
    lessons show."""
    token = _before_token(start, tokens)
    if token is None:
        # A point its lessons only ever show after a predicate -- a
        # verb's stem, an adjective, an ending -- does not open a
        # sentence on kana letters (plan 266): はじめまして is a greeting,
        # and its はじめ no 〜はじめる "to begin to" with no verb before it.
        # Spelled in kanji it is its own word there: 一方で、… is "on the
        # other hand".
        # (Nothing at all before it: after a closing quote, 」と思った, the
        # quotation is what it follows.)
        at = next((t for t in tokens if t.start == start), None)
        return not (befores and "" not in befores and set(befores) <= _PREDICATE
                    and at is not None and "\u3041" <= at.surface[:1] <= "\u309f"
                    and not any(t.end <= start for t in tokens))
    if token.pos == "suffix" and token.ctype.startswith("形容詞"):
        # A suffix that inflects as an adjective ends a clause as one
        # (plan 272): 滑りやすいから, 子供っぽいから -- and 読みにくいので's の
        # is no noun's.
        return "adjective" in befores
    if token.pos == "suffix" and token.ctype.startswith(("五段", "上一段", "下一段")) \
            and not token.cform.endswith("撥音便"):
        # ...and one that inflects as a verb, as a verb (plan 314): 注射を
        # 怖がるから, "because he is scared of it", 春めくころ; ending its
        # clause right before the point, as a verb only -- 嫌がるのは is the
        # の of a clause, no noun's. (UniDic files the kana counter of
        # さんばんは as ばむ, 汗ばむ's, in a form that ends nothing, and a
        # quote's close stands between 『…しかねる』 and its と.)
        if "verb" in befores:
            return True
        if token.cform.startswith(("終止形", "連体形")) and token.end == start:
            return False
    if token.pos in befores:
        return True
    if token.pos == "particle" and token.surface == "ば" and befores & _PREDICATE:
        # (作らねばという焦り, 行かねばと思った: ねば, "must", ends a whole
        # thought as a predicate does, plan 314)
        k = tokens.index(token)
        if k >= 1 and tokens[k - 1].surface == "ね" and tokens[k - 1].pos == "auxiliary":
            return True
    if "noun" in befores and token.pos == "adjective" and token.cform.startswith("連用形") \
            and token.surface.endswith("く"):
        # An adjective's く form is a noun before まで, から and に: 夜遅く
        # まで, 朝早くから, 遠くに (plan 272).
        at = next((t for t in tokens if t.start == start), None)
        if at is not None and at.pos == "particle" and at.surface in ("まで", "から", "に", "までに"):
            return True
    if "noun" in befores and _polite_noun(tokens, token, start):
        return True
    if "noun" in befores and token.lemma == "ごとし" and token.surface == "ごとき" and token.end == start:
        # 私ごときが, 私ごときには: "the likes of me", ごとき standing as the
        # noun a particle follows (plan 314) -- before a noun it is "like"
        # and no particle comes next (鬼のごとき形相).
        return True
    if "noun" in befores and token.pos == "particle" and token.surface in ("の", "ん"):
        # A clause the の of a noun makes is the noun ではなく and its
        # kin come after (plan 272): 消えるのではなく, "not that they
        # vanish". Only those: 行くので is 〜ので, 行くのに 〜のに.
        at = next((t for t in tokens if t.start == start), None)
        if at is not None and at.surface in ("で", "じゃ") and (at.pos == "particle" or _is_copula(at)):
            return True
    if token.pos == "adnominal" and token.surface in ("そんな", "こんな", "あんな", "その", "この", "あの"):
        # そんなはずがない, そんなわけがない, そのはずです: the reason and
        # the expectation said of what was just said (plan 152)
        at = next((t for t in tokens if t.start == start), None)
        if at is not None and at.surface in ("わけ", "はず", "訳", "筈"):
            return True
    if token.surface in ("の", "な") and token.pos in ("particle", "auxiliary"):
        # 会議のはずだ, 元気なはずだ, 冗談のつもりだった: the lessons' own
        # rule for a noun and a な-adjective (plan 364)
        at = next((t for t in tokens if t.start == start), None)
        if at is not None and at.pos == "noun" and at.lemma in ("筈", "積り"):
            return True
    if token.lemma in ("有る", "ある") and "auxiliary" in befores:
        # である is the copula written out: 選手であるといっても is 医者だ
        # といっても (plan 152)
        k = tokens.index(token)
        if k >= 1 and _is_copula(tokens[k - 1]) and tokens[k - 1].surface == "で":
            return True
    if "" in befores and token.pos == "symbol" and (token.surface in _SENTENCE_ENDS or token.surface in _OPENERS):
        # A point its lessons show opening a sentence opens the next one
        # too: the second もう of もう食べました。もう寝ました。, the その
        # of 「その本は…」 (plan 150). Not a point its lessons show only
        # AFTER a 。 -- それに, "moreover" -- which the text a 。 closes
        # has taught to stand there and nowhere else.
        return True
    if exact:
        # A な-adjective-like suffix (的) is a 形状詞 to a sense point too:
        # 全社的に is しずかに's に.
        return token.pos == "suffix" and "other" in befores
    particle_headed = heads <= {"particle", "auxiliary"}
    final = particle_headed and _is_final_hit(start, tokens)
    if final and (token.pos in ("verb", "adjective", "auxiliary") or token.pos == "particle"):
        # A sentence-final particle closes whatever predicate is in front
        # of it -- plain or polite (すぎるよ, いいね, 丸出しだぞ) -- or
        # follows another (よね, からね, てね).
        return bool(set(befores) & {"verb", "adjective", "auxiliary", "particle"})
    if token.pos == "symbol" and token.surface in _COMMAS:
        # A point its lessons show opening a sentence opens a clause
        # after a comma too: the あの of もう二度と、あの店には (plan 151).
        # An adverb is a word of its own wherever it stands, and modifies
        # what follows it, not what went before: いいえ、ぜんぜん分かりません,
        # 待っているが、なかなか来ない (plan 188).
        return particle_headed or "" in befores or bool(heads) and heads <= {"adverb"}
    shown = set(befores) - {""}
    if (heads == {"conjunction"} and shown <= {"symbol"}
            and token.pos in ("particle", "auxiliary", "verb", "adjective", "interjection")):
        # A conjunction the tokenizer reads as one word (そして, しかし),
        # which its lessons show opening a sentence or a clause, opens one
        # after a particle or a predicate too in a line written without
        # its commas, as a subtitle writes speech: バンドメンバーとそして…
        # (plan 272).
        return True
    if token.pos == "adverb" and token.surface in ("そう", "こう", "ああ", "どう") and shown & _PREDICATE:
        # そう stands for a clause: そうとは限らない, そうかもしれない (plan 188)
        return True
    at = next((t for t in tokens if t.start == start), None)
    if token.pos == "adverb" and at is not None and (shown & _PREDICATE or shown & _NOMINAL) and (
            (token.surface in ("なぜ", "何故", "どうして") and at.surface != "な" and (_is_copula(at) or at.surface == "か"))
            or (token.surface in ("せっかく", "折角") and _is_copula(at))
            or (at.surface == "なら" and at.pos == "auxiliary")):
        # The question "why?" said with the copula (なぜだろう, どうしてでしょ
        # うか), せっかくですので, and なら after an adverb: ゆっくりなら,
        # 少しなら, "if (it is) slowly" (plan 272).
        return True
    if token.pos == "adverb" and shown & _NOMINAL and (token.surface[:1] in _NUMERAL_CHARS or token.surface == "ただ"):
        # a count the tagger reads as an adverb (十分, "ten minutes", not
        # "enough": 十分といったところだ), and ただ the noun "free" (ただ同然)
        return True
    if (token.pos == "interjection" and token.end == start and len(token.surface) <= 2 and shown & _NOMINAL
            and all("\u3041" <= c <= "\u309f" for c in token.surface)):
        k = tokens.index(token)
        if k >= 1 and tokens[k - 1].end == token.start and tokens[k - 1].pos != "symbol":
            # the tail of a kana noun the tokenizer broke into pieces:
            # きっさてん as きっ + さて + ん (plan 188)
            return True
    if _quoted_before(start, tokens) and shown & _NOMINAL:
        # 「のりかえ」というのは: what a quotation holds is named, a noun
        # whatever the tokenizer reads inside it (plan 188).
        return True
    if not shown:
        # (Nor an adnominal: この, その are words wherever they stand --
        # だれがこの本をかいたか, plan 272.)
        return heads <= {"pronoun", "adnominal"}
    if token.pos in _NOMINAL:
        return bool(shown & _NOMINAL)
    if token.pos == "auxiliary":
        return "verb" in shown
    if token.pos == "particle" and particle_headed:
        if token.surface in _FINAL_PARTICLES:
            return bool(shown & {"verb", "auxiliary", "adjective"})
        if not token.conjunctive:
            return bool(shown & _NOMINAL)
    return False


# ── What the structure line names (plan 188) ─────────────────────
# A lesson's four sentences show a point after the kinds of word they
# happen to use. The entry's `structure` line says in prose what it
# attaches to -- 「plain form + くせに」, 「verb stem + 方」, 「noun + めく」 --
# and plan 187g's tours met the gap between the two: 若いくせに had no
# 〜くせに because no lesson puts an adjective before it, 遅れているようです
# no 〜ようです because every lesson's follows た. So the line is read
# too, for the kinds of word it names (widening what the lessons show,
# never narrowing it), and for the one form of a verb it asks: a point
# written on a verb's stem is not after its dictionary form (乗るっこない,
# 見るに行きます), nor one written on a plain form after a bare stem
# (読みこと) -- a learner's slip, and no key to hand them for it.

_PREDICATE = frozenset({"verb", "adjective", "auxiliary"})
# The forms a structure line asks of a verb in front of the point, when it
# asks one only: its stem (ます-stem, ない-stem, a causative stem), or a
# plain form (the dictionary form, a clause).
_STEM_FORMS = frozenset({"連用形", "未然形"})
# ...and what may stand where a stem must: an imperative never takes a
# suffix, so one before a point written on the stem is the tagger's
# misreading of the stem (乗りおくれかねない read 乗り + お + くれ).
_STEM_LIKE = _STEM_FORMS | {"命令形"}


@lru_cache(maxsize=None)
def _structure(pattern: str) -> tuple[frozenset[str], str]:
    """(the kinds of word the point's structure line names in front of it,
    "stem" | "plain" | "" -- the form it asks of a verb there, where it
    names exactly one). Only each way's first stretch is read, up to its
    first +: what comes after is the point itself -- each way, since plan
    272: "noun + の + ような ／ plain form + ような" admits a plain form
    (ひっくり返したような雨), which the line's first stretch alone hid."""
    found = find(pattern)
    if found is None:
        return frozenset(), ""
    line = found[1].get("structure") or ""
    head = "/".join(way.split("+", 1)[0] for way in line.replace("／", "/").split("/"))
    kinds: set[str] = set()
    forms: set[str] = set()
    for alt in head.replace("／", "/").replace("・", "/").split("/"):
        a = alt.strip().lower()
        if not a or "。" in a:
            continue                        # 「sentence。ところが」: an opener, after no word
        if "noun" in a or a.startswith(("number", "quantity", "counter", "quoted", "question word")):
            kinds |= _NOMINAL
        if "adj" in a:
            if "な-adj" in a:
                kinds.add("other")
            elif "い-adj" in a:
                kinds.add("adjective")
            else:
                # an adjective's stem: 悲し of 悲しい, and a な-adjective's,
                # which the tokenizer files as a noun (不安) or a 形状詞
                kinds |= {"adjective", "other"} | ({"noun"} if "stem" in a else set())
        if "plain" in a or a.startswith(("clause", "sentence")):
            kinds |= {"verb", "auxiliary"} if "verb" in a and "adj" not in a else _PREDICATE
            forms.add("plain")
        elif "verb" in a or a.startswith(("dictionary", "ます-stem")):
            if "stem" in a:
                kinds.add("verb")
                forms.add("stem")
            elif "dictionary" in a:
                kinds.add("verb")
                forms.add("plain")
            else:
                forms.add("other")          # て-form, た-form, volitional: the lessons say
    return frozenset(kinds), (forms.pop() if len(forms) == 1 and forms <= {"stem", "plain"} else "")


# What a point stands after that neither its lessons nor its line's first
# stretch say (plan 272): an embedded question closes on any plain clause,
# なにがいいか悩む, 何が好きか教えて.
_ALSO_AFTER = {"〜か（間接疑問）": frozenset({"adjective", "other"}),
               # (ドキドキが止まらない: a sound word said as a thing, plan 272)
               "が": frozenset({"adverb"}),
               # (そのたびに, "each time"; 説明もないまま, 若いまま; ないから
               # というより, "not so much because", plan 272)
               "〜たびに": frozenset({"adnominal"}),
               "〜まま": frozenset({"adjective"}),
               "〜というより": frozenset({"particle"}),
               # (からだろう, からでしょう: "it must be because", plan 272)
               "〜だろう": frozenset({"particle"}),
               "〜でしょう": frozenset({"particle"}),
               # (a な-adjective's stem too: きれいすぎて, plan 272)
               "〜すぎる": frozenset({"other"}),
               # (そのような, このような: "such", a likeness before a noun)
               "〜ような": frozenset({"adnominal"}),
               # (そういうわけにはいかない, そんなわけにはいかない: the case
               # said of a word that stands for it, plan 272)
               "〜わけにはいかない": frozenset({"adnominal"}),
               # (plan 272) の after a particle phrase: 医者としての意見,
               # 歩きながらの電話, 母への手紙 -- a noun's, all the same
               "の": frozenset({"particle"}),
               # (さよならさえ言えずに, ありがとうさえ言えない: a greeting said as a
               # thing, which the tokenizer files an interjection, plan 335)
               "〜さえ": frozenset({"interjection"}),
               "〜すら": frozenset({"interjection"}),
               # (さよならと共に去った, plan 363)
               "〜とともに": frozenset({"interjection"}),
               # (練習しさえすれば: a verb's stem, then さえすれば, plan 272)
               "〜さえ〜ば": frozenset({"verb"}),
               # (plan 314: what the lessons' nouns leave out -- the written
               # 長き of 長きにわたって; and a noun with its copula left out,
               # as writing leaves it, 彼は天才といっても過言ではない)
               "〜にわたって": frozenset({"adjective"}),
               # (金持ちが幸せとは限らない: a noun, its copula left out)
               "〜とは限らない": frozenset({"noun", "pronoun", "suffix", "other"}),
               "〜といっても過言ではない": frozenset({"noun", "pronoun", "suffix"}),
               # (行こうかと思う, "I'm thinking of going"; the west's copula
               # や, そうやと思う, plan 348: _thought_refused holds which)
               "〜と思います": frozenset({"particle"})}


# The nouns of time 〜うちに's の follows (今のうちに, 夏休みのうちに): 家の
# うちに入る is "into the house".
_TIMES_OF_UCHI = frozenset({"今", "朝", "昼", "夜", "夕方", "午前", "午前中", "午後", "今日", "今夜", "今週", "今月",
                            "今年", "一日", "夏", "冬", "春", "秋", "夏休み", "冬休み", "春休み", "休み", "若い頃",
                            "学生時代", "子供", "子ども", "週末", "明日", "あした", "数日", "数年", "期間", "在学中",
                            # (a stage of a life, 学生のうちに: "while still a student", plan 348;
                            # 先生のうちに is the teacher's house)
                            "学生", "小学生", "中学生", "高校生", "大学生", "独身", "新婚"})


def _noun_before_no_fits(pattern: str, tokens, no) -> bool:
    """Whether the noun before the の of a "noun + の + …" way is one the
    point takes there: any noun, but a time for 〜うちに."""
    if pattern != "〜うちに":
        return True
    k = tokens.index(no)
    # (the noun whole, its suffix with it: 小学 + 生)
    whole = tokens[k - 2].surface + tokens[k - 1].surface if k > 1 and tokens[k - 1].pos == "suffix" else None
    return k > 0 and (tokens[k - 1].surface in _TIMES_OF_UCHI or whole in _TIMES_OF_UCHI or tokens[k - 1].counter
                      or tokens[k - 1].surface.endswith(("中", "間", "時代")))


def _polite_stem_before(tokens, start: int) -> bool:
    """Whether the word before `start` is a verb's stem the polite prefix
    makes a noun of: お出かけ, ご利用."""
    b = _before_token(start, tokens)
    if b is None or b.pos != "verb" or not b.cform.startswith("連用形"):
        return False
    k = tokens.index(b)
    after = tokens[k + 2] if k + 2 < len(tokens) else None
    if after is not None and after.lemma in ("成る", "なる"):
        return False                       # お待ちになる: お〜になる's に
    return k > 0 and tokens[k - 1].pos == "prefix" and tokens[k - 1].surface in ("お", "ご", "御")


@lru_cache(maxsize=None)
def _after_no(pattern: str) -> bool:
    """Whether a way of the point's structure line is "noun + の + …"
    (〜うちに: 今のうちに, plan 272), so the の before it is its own."""
    found = find(pattern)
    line = (found[1].get("structure") or "") if found else ""
    return any("".join(way.split()).startswith("noun+の+") for way in line.replace("／", "/").split("/"))


def _admitted(pattern: str, befores, heads) -> frozenset[str]:
    """The kinds of word a point may stand after beyond what its lessons
    show: the predicates its structure line names -- never a noun, where
    a point's sense-qualified sibling (〜らしい（典型）, 春らしい) holds the
    nouns its lessons show apart -- and, for a particle, a verb where the
    lessons show an い-adjective, both a plain predicate (うれしいやら悲しい
    やら, 泣くやら笑うやら). A point in several spellings keeps its lessons':
    the line's first stretch is its first spelling's (〜くなる／〜になる)."""
    kinds = frozenset()
    if len(alternatives(pattern)) == 1:
        kinds = _structure(pattern)[0] - _NOMINAL
    if "adjective" in befores and heads and heads <= {"particle"}:
        kinds = kinds | {"verb"}
    if befores & {"verb", "auxiliary"} and heads and heads <= {"particle"} and pattern.startswith("〜") \
            and pattern != "〜の" and not pattern.startswith(("〜て", "〜で")):
        # (大きいの is "the big one" as often: の's own; and a て-form's
        # point is a verb's, かるくてよかった no 〜てよかった)
        # (plan 272) A construction on a particle its lessons show after
        # one predicate follows the others in the same form: 来ないなんて,
        # and so 仕上げるなんて and 高いなんて -- the form is _wrong_form's.
        # A bare particle (と, の) is a word of many senses, and keeps the
        # words its lessons show; so does 〜の, whose の after an adjective
        # is "the one" (の's) as often as the nominalizer.
        kinds = kinds | {"verb", "auxiliary", "adjective"}
    return kinds | _ALSO_AFTER.get(pattern, frozenset())


def _admits(token, admitted) -> bool:
    """Whether `token` is a kind of word `admitted` names -- a passive or a
    causative standing for the verb it conjugates as (締結されるに至った)."""
    if token is None:
        return False
    return token.pos in admitted or ("verb" in admitted and token.pos == "auxiliary"
                                     and token.lemma_reading in _PASSIVE | _CAUSATIVE)


def _wrong_form(start: int, tokens, pattern: str) -> bool:
    """Whether the verb in front of a hit is in a form the point's
    structure line rules out: a dictionary form before a point written on
    the stem (乗るっこない, 見るに行きます), a bare stem before one written
    on a plain form (読みこと) -- unless the line admits a noun there too,
    which a stem standing as a noun is (言いのがれにすぎない, お持ちの方)."""
    kinds, form = _structure(pattern)
    if not form:
        return False
    token = _before_token(start, tokens)
    if token is None or token.pos != "verb" or not token.cform:
        return False
    head = _form_head(token.cform)
    if form == "stem":
        return head not in _STEM_LIKE
    return head in _STEM_FORMS and not kinds & _NOMINAL


def _copula_ni(tokens, start: int, end: int) -> bool:
    """Whether the hit opens on the copula's に after a な-adjective and
    reaches past it: the tokenizer reads the に of むりに決まっている and
    大事に至らず as だ's, and a construction written with に claims it --
    where a bare に stays unlit, since 平和に is "for peace" or
    "peacefully" (plan 150) and nothing in the text says which (plan 188)."""
    t = next((t for t in tokens if t.start == start), None)
    return (t is not None and t.surface == "に" and _is_copula(t) and t.cform == "連用形-ニ"
            and end > t.end)


def _copula_de_after_no(tokens, start: int, end: int) -> bool:
    """Whether the hit opens on the copula's で after a clause's の and
    reaches past it: the tokenizer reads the で of 消えるのではなく as
    だ's, where 明日ではなく's is a particle, and 〜ではなく is the same
    there, "not that they vanish" (plan 272)."""
    k = next((k for k, t in enumerate(tokens) if t.start == start), None)
    if not k:
        return False
    t, prev = tokens[k], tokens[k - 1]
    return (t.surface == "で" and _is_copula(t) and t.cform == "連用形-一般" and end > t.end
            and prev.pos == "particle" and prev.surface in ("の", "ん"))


def _copula_de_mo(pattern: str, tokens, start: int, end: int) -> bool:
    """Whether the hit opens on the copula's で before も, where 〜でも is
    said of the word before (plan 272): 別々でもいいですか, of a な-
    adjective, as お茶でもいい is of a noun; ネットからでも, "even online",
    of what から marks."""
    k = next((k for k, t in enumerate(tokens) if t.start == start), None)
    if pattern != "〜でも" or not k or k + 2 >= len(tokens):
        return False
    t, prev, nxt, after = tokens[k], tokens[k - 1], tokens[k + 1], tokens[k + 2]
    if not (t.surface == "で" and _is_copula(t) and nxt.surface == "も" and nxt.pos == "particle"):
        return False
    return (prev.pos == "particle" and prev.surface in ("から", "まで")) or (
        prev.pos == "other" and after.lemma in ("良い", "いい", "よい", "構う"))


def _quoted_before(start: int, tokens) -> bool:
    """Whether a closing quotation mark stands right before `start`."""
    return any(t.end == start and t.pos == "symbol" and t.surface in "」』\"”" for t in tokens)


def _closes_on_a_noun(start: int, end: int, tokens, befores, heads) -> bool:
    """Whether a point of sentence-final particles (〜かな) closes its
    sentence on a noun, whose copula the casual register drops: 何時かな
    is 何時だろうか, 雨かな (plan 188). Its lessons show it after a
    predicate, and a noun with its copula unsaid is one."""
    token = _before_token(start, tokens)
    if token is None or token.pos not in _NOMINAL or not heads or not heads <= {"particle"}:
        return False
    if not set(befores) & {"verb", "auxiliary"}:
        return False
    inside = [t for t in tokens if start <= t.start and t.end <= end]
    return (bool(inside) and inside[-1].end == end and all(t.pos == "particle" for t in inside)
            and _sentence_final(tokens, tokens.index(inside[-1])))


# What draws a particle out at the end of what is said (plan 272): かなぁ,
# よねぇ〜, ぞー -- the particle's own letters end where these begin.
_DRAWN_TAIL = "ーぁぃぅぇぉァィゥェォ〜～"


def _word_ends(tokens) -> set[int]:
    """Where a word ends, and where a particle drawn out (なぁ, ねぇ〜,
    なあ) ends before the letters that draw it."""
    out = {t.end for t in tokens}
    for t in tokens:
        if t.pos == "particle" and len(t.surface) > 1:
            base = t.surface.rstrip(_DRAWN_TAIL)
            if len(base) == 2 and base[1] in "あえお" and base[0] in "なねよ":
                base = base[0]
            if base and len(base) < len(t.surface):
                out.add(t.start + len(base))
    return out


def _hits(sentence: str, tokens, parts):
    """Every (start, end, pos-of-first-covered-token, contiguous,
    spelling, segments) at which `parts` are all present, in order, on
    word boundaries. `segments` is one (start, end) per part -- the
    pieces of the sentence the point is actually written on, which for
    から〜まで are から and まで and not the clause between them (see
    hits()). The shape test is the caller's (see _shaped): a point's
    own examples are read only when the point has actually matched
    something, which is what keeps the first analysis after a boot
    from tokenizing the whole catalogue."""
    starts = {t.start for t in tokens}
    ends = _word_ends(tokens)
    # The part of speech of whatever token a position falls inside, and
    # where that token began, so a hit that starts or stops mid-word can
    # be judged on the word it is inside.
    inside = {}
    word_start = {}
    for t in tokens:
        # (a suffix that conjugates as an adjective is one: the く of
        # 履きやすくて, 読みにくくて, 子どもっぽくて, plan 272)
        pos = "adjective" if t.pos == "suffix" and t.ctype.startswith("形容詞") else t.pos
        for i in range(t.start, t.end):
            inside[i] = pos
            word_start[i] = t.start

    out = []
    for index, alt in enumerate(parts):
        # Each part in turn, each one starting after the last one ended;
        # a chain is the parts it has matched so far, as their spans.
        chains = [((), 0)]
        for needles in alt:
            nxt = []
            for segments, cursor in chains:
                for needle in needles:
                    for at, end in _find_spans(sentence, needle):
                        if at < cursor:
                            continue
                        if not _anchored(at, end, starts, ends, inside, word_start):
                            continue
                        nxt.append((segments + ((at, end),), end))
            chains = nxt
            if not chains:
                break
        for segments, _cursor in chains:
            first, last = segments[0][0], segments[-1][1]
            # Contiguous when the pattern is written in one piece: a
            # multi-part one (もう〜ました) spans from its first part to
            # its last with a whole clause in between that it does not
            # own, which is why it never explains what it encloses.
            out.append((first, last, inside.get(first, ""), len(alt) == 1, index, segments))
    return out


def _ku_of_an_adjective(tokens, start: int) -> bool:
    """Whether `start` is the く that ends an い-adjective's 連用形 (幼く,
    広く), where 〜に見える is written く見える (plan 306)."""
    t = next((t for t in tokens if t.start <= start < t.end), None)
    return t is not None and t.pos == "adjective" and t.cform.startswith("連用形") and t.surface.endswith("く") \
        and start == t.end - 1 and t.lemma not in ("無い", "ない", "良い", "よい", "いい", "上手い", "うまい", "旨い",
                                                   "早い", "速い", "はやい")   # (うまく見えない: can't see well)


def _shaped(sentence, tokens, level, pattern, parts):
    """`_hits`, then each hit held to the shape its own lessons show for
    the spelling it matched.

    A spelling whose examples taught nothing — no morphology when they
    were read, or a lesson whose sentences conjugate past what this
    matcher can follow — keeps the rule it had before: a distinctive
    needle, on word boundaries all the same. So a point can only gain by
    being written; it never loses what it already had.
    """
    found = _hits(sentence, tokens, parts)
    if not found:
        return []
    shape = _shape(level, pattern)
    starts = {t.start for t in tokens}
    ends = _word_ends(tokens)

    exact = _sense(pattern)
    out = []
    for hit in found:
        start, end, pos, contiguous, spelling, _segments = hit
        if not contiguous and not _one_clause(sentence, _segments, pattern):
            continue
        if not contiguous and not all(_whole_function_word(tokens, a, b) for a, b in _segments
                                      if _short_kana(sentence[a:b])):
            # A part written in one or two kana is a particle or an
            # ending standing on its own, never letters of a word: the
            # て of たてなおした, 割り当て or 立てて is no link of
            # 〜て、〜て, the か of つかれる no choice of 〜か〜か (plan
            # 149).
            continue
        heads, befores, stands, endings, tails, closes = (
            shape[spelling] if spelling < len(shape)
            else (frozenset(), frozenset(), False, frozenset(), frozenset(), False)
        )
        if not heads and not befores:
            # Nothing to check a shape against, so the old rule stands —
            # but per HIT, on the text it actually matched. Held per
            # point instead, it passed まいる／もうす／いたす on the もう
            # of もう暗くなった, because another needle of the same point
            # was distinctive enough.
            if contiguous and not _distinctive(sentence[start:end]):
                continue
            out.append(hit)
            continue
        # A spelling its lessons always show on a word of its own is not
        # half a word here either: the し of なくして is not the 〜し
        # that lists reasons.
        # (幼く見える: 〜に見える's い-adjective + く見える, as its
        # structure writes it, the く the adjective's own, plan 306)
        ku = pattern == "〜に見える" and _ku_of_an_adjective(tokens, start)
        if stands and start not in starts and not ku:
            continue
        if pos not in heads and not ku and not (pos == "auxiliary" and "particle" in heads and (
                _copula_ni(tokens, start, end) or _copula_de_after_no(tokens, start, end)
                or _copula_de_mo(pattern, tokens, start, end))) \
                and not (pattern == "〜くする／〜にする" and pos == "particle" and _made_into(tokens, start)) \
                and not (pattern == "〜てはいられない" and pos == "auxiliary" and _copula_de_at(tokens, start)) \
                and not (pattern == "〜くなる／〜になる" and pos == "auxiliary" and _inflects_as_adjective(tokens, start)):
            continue
        copula_te = False
        if sentence[start] in "だで" and _written_unvoiced(pattern, spelling):
            # A voiced た／て is a verb's ending after ん (読んだら, 飲んでも):
            # the でも of コーヒーでも is で + も, no ending at all.
            prev = _before_token(start, tokens)
            # ...except in a construction that reaches past でも to its
            # predicate, where で is the copula's て-form after a noun:
            # 明日でもさしつかえない (plan 188).
            copula_te = (prev is not None and prev.pos in _NOMINAL and contiguous
                         and sentence.startswith("でも", start) and end - start > 4
                         and not sentence.startswith(("でもいい", "でもよい", "でも良い"), start)
                         and not _question_word_before(tokens, tokens.index(prev) + 1))
            # (でもいい after a noun stays 〜でも's, as plan 151 read it --
            # お茶でもいい, "tea or the like is fine" -- and 何でもいい is
            # "anything"'s.)
            if prev is None or (prev.pos not in ("verb", "auxiliary") and not copula_te
                                and not (prev.pos in _NOMINAL and _voiced_after_noun(level, pattern, spelling)
                                         and not sentence.startswith("でも", start))
                                and not (pattern == "〜てはいられない" and _copula_de_at(tokens, start))):
                # (A noun's でも is 〜でも's, whose lesson tells "even"
                # from "or something" -- コーヒーでも飲みませんか.)
                continue
        # A hit that stops inside a word is reading that word's first
        # letters as the point's last ones, which is right only where the
        # point really ends in that kind of word: 〜てしまう in
        # なくしてしまいました ends inside a verb, as its lessons do; the
        # でも of 学校でもらった (で, then もらった) does not, since 〜でも
        # ends on the particle も (plan 150).
        own = _own_ending(pattern, sentence[start:end], tokens, end)
        if _on_its_stem(pattern, sentence[start:end]) and not _closes_a_clause(tokens, end):
            continue                   # 規則に従いました: 従う, "obeyed", no 〜に従って (plan 272)
        noun_da = _noun_da(pattern)
        if noun_da and not sentence[start:end].endswith(("だ", "です", "でし", "だっ", "である")) and not own:
            # ことだ, ものだ, ところだ written short of their copula are the
            # nouns こと, もの, ところ unless the copula follows: ということを
            # is "the fact that", ごう慢なところがある "a side of him" (plan 151).
            after = next((t for t in tokens if t.start == end), None)
            if (after is None or not _is_copula(after)) and not (
                    # (ところ said with nothing after it, as it is in speech:
                    # 今着いたとこ。, ちょうど食べたところ, plan 272)
                    sentence[start:end].endswith(("ところ", "とこ")) and _ends_its_sentence(tokens, end)):
                continue
            if after is not None and pattern not in _NEGATES_ITSELF and _opens_negative(tokens, tokens.index(after)):
                # というものでもない is the negative, which has its own
                # meaning (〜というものではない's) -- as わけではない is
                # 〜わけではない's (plan 188)
                continue
        cited = end in ends and len(sentence[start:end]) >= 5 and sentence[start:end] == parts[spelling][-1][0]
        # (であろう is だろう written: 執念でなくてなんであろうか, plan 306)
        if tails and not cited and not own and not sentence[start:end].endswith("であろう") \
                and not (_ends_in_da(pattern) and _is_copula(_tail_token(end, tokens) or tokens[0])) and (
                _tail(end, tokens) not in tails if end not in ends
                else _coarse_kind(_tail(end, tokens)) not in {_coarse_kind(k) for k in tails}
                or (_tail(end, tokens) in ("verb", "adjective") and tails <= {"verb", "adjective"}
                    and _tail(end, tokens) not in tails)):
            # (A verb is no adjective at a word's edge either: the いい of
            # なるといい is 良い, no いう -- 〜という; plan 188.)
            # (At a word's edge only function against content word: the ない
            # of しかなかった is an adjective to the tokenizer, and the で of
            # おかげで a particle in one sentence and the copula in the next.)
            continue
        held = next((t for t in tokens if t.start < end < t.end), None) if end not in ends else None
        proposed = False
        if (held is not None and held.pos == "verb" and held.cform.startswith("意志推量形")
                and held.lemma_reading == _final_verb(pattern)):
            # A pattern written in the dictionary form is proposed in the
            # volitional, as its tail is (見てみよう, plan 149): ふりをしよう
            # is 〜ふりをする, and takes the whole word (plan 188).
            end, proposed = held.end, True
            _segments = tuple(_segments[:-1]) + ((_segments[-1][0], end),)
            hit = (start, end, pos, contiguous, spelling, _segments)
        elif held is not None and _is_copula(held) and _ends_in_da(pattern):
            # The copula a pattern written with だ ends on only conjugates:
            # ものだった is 〜ものだ, and takes its た along -- whatever its
            # lessons show, or かのようだった leaves its past to 〜ようです
            # (plan 188).
            after = next((t for t in tokens if t.start == held.end), None)
            end = after.end if after is not None and after.lemma == "た" else held.end
            _segments = tuple(_segments[:-1]) + ((_segments[-1][0], end),)
            hit = (start, end, pos, contiguous, spelling, _segments)
        elif closes and end not in ends and not own:
            # A point its lessons always end on a word's edge stops on one
            # here too. (〜もので + す is not 〜もので.)
            continue
        if "である" not in pattern and _ends_on_de_aru(tokens, end):
            # The で of である is the copula, not 〜ので's or 〜一方で's
            # (神髄なのである, 募る一方である).
            continue
        joins = _joins(level, pattern)
        join = joins[spelling] if spelling < len(joins) else ""
        if join and pos == "particle" and not copula_te:
            token = next((t for t in tokens if t.start == start), None)
            prev = _before_token(start, tokens)
            if token is not None and token.conjunctive != (join == "conj") and not (
                    join == "case" and prev is not None and prev.pos in _PREDICATE
                    and _admits(prev, _admitted(pattern, befores, heads))) and not (
                    # (傘があると安心です: UniDic's case と after a plain form,
                    # before a word that judges what would follow, plan 272)
                    join == "conj" and token.surface == "と" and prev is not None and prev.pos in _PREDICATE
                    and prev.cform.startswith(("終止形", "連体形")) and _judged_after(tokens, end)):
                # (なるとあれば: after a plain form the structure line names,
                # the tokenizer reads と as the conditional; plan 188)
                continue
        if not (copula_te or ku or _attaches(start, tokens, befores, heads, exact)
                # A point that opens on the honorific prefix (お〜ください)
                # stands after anything: 少々お待ちください -- and so does
                # a point that is a verb word itself: 明日いらっしゃいます
                # (plan 193)
                or (start in starts and (pos == "prefix" or (pos == "verb" and "〜" not in pattern)))
                or ((not exact or pattern in _ALSO_AFTER) and _admits(_before_token(start, tokens),
                                                                      _admitted(pattern, befores, heads)))
                or (_after_no(pattern) and (b := _before_token(start, tokens)) is not None and b.surface == "の"
                    and b.pos == "particle" and _noun_before_no_fits(pattern, tokens, b))
                # (お出かけには: お and a verb's stem are a noun, plan 272)
                or (("noun" in befores or "noun" in _admitted(pattern, befores, heads) or not befores)
                    and _polite_stem_before(tokens, start))
                or _closes_on_a_noun(start, end, tokens, befores, heads)
                or _inside_an_adjective(start, tokens, heads)
                # (...or inside ない or たい, which inflect as one: もたなく
                # なった, 食べたくなる, plan 272)
                or (pattern == "〜くなる／〜になる" and _inflects_as_adjective(tokens, start))
                # (冷静ではいられない: a な-adjective's で, plan 272)
                or (pattern == "〜てはいられない" and _copula_de_at(tokens, start))
                # (世の中そういうもんだ: そういう ends on its いう, plan 272)
                or ((b := _before_token(start, tokens)) is not None and b.pos == "adnominal"
                    and b.surface in ("そういう", "こういう", "ああいう", "どういう")
                    and "verb" in (befores | _admitted(pattern, befores, heads)))
                # (what is settled on said as a quote: ラーメンのせいってことに
                # しとく, 中止ということになった, plan 272)
                or (pattern in _SETTLED_AS_SAID and (b := _before_token(start, tokens)) is not None
                    and ((b.surface == "って" and b.pos == "particle")
                         or (b.surface == "いう" and b.lemma in ("言う", "いう"))))):
            continue
        if _wrong_form(start, tokens, pattern):
            continue
        if not proposed and not own and _ending(end, tokens) not in endings \
                and _ending(end, tokens, by_mase=True) not in endings and not sentence[start:end].endswith("であろう"):
            continue
        out.append(hit)
    return out


# The short forms whose ending is their own, not their lessons' (plan
# 272): に伴い ends on a verb's stem where に伴って ends on て, もんじゃ
# on the old copula, はずがなかろう on the old volitional,
# 優しくなれる inside なる's potential, and わけない on the adjective.
_OWN_ENDINGS = {
    "〜に伴って": ("に伴い", "にともない"),
    "〜ものだ": ("もんじゃ", "ものじゃ"),
    "〜はずがない": ("はずがなかろう", "はずはなかろう"),
    # (わけない said without its が: the tagger's ない is then the
    # adjective, where わけがない's lessons end on an ending, plan 350)
    "〜わけがない": ("わけない", "わけなく", "わけなかっ", "訳ない", "訳なく", "訳なかっ"),
    "〜くなる／〜になる": ("くなれ", "になれ"),
    "〜に限って": ("に限り", "にかぎり"),
    "〜通りに": ("どおり",),
    "〜によって": ("により",),
    "〜ちゃいけない／〜じゃいけない": ("ちゃだめ", "ちゃダメ", "ちゃ駄目", "じゃだめ", "じゃダメ", "じゃ駄目"),
}


def _on_its_stem(pattern: str, text: str) -> bool:
    """Whether a hit ends on the stem _written_stem gives its pattern
    (に先立ち), not on the て its lessons write."""
    for alt in alternatives(pattern):
        piece = alt.split("〜")[-1].strip(_TRIM)
        stem = _written_stem(pattern, piece) if piece else None
        if stem is not None and text.endswith(piece[:-len(stem[0])] + stem[1]) and not text.endswith(piece):
            return True
    return False


def _closes_a_clause(tokens, end: int) -> bool:
    """Whether the word ending at `end` closes its clause on its stem:
    a comma after it, or the next clause's first word (発売に先立ち、;
    規則に従い処理する) -- never ます or another ending (従いました)."""
    nxt = next((t for t in tokens if t.start == end), None)
    if nxt is None:
        return False
    if nxt.pos == "symbol":
        return nxt.surface in _COMMAS
    return nxt.pos in ("noun", "pronoun", "verb", "adjective", "adverb", "prefix", "adnominal") and not nxt.auxiliary_use


def _own_ending(pattern: str, text: str, tokens, end: int) -> bool:
    """Whether `text`, a hit of `pattern`, is one of the short forms
    _OWN_ENDINGS lists, or the stem _written_stem gives it (に先立ち):
    one the lessons' shape cannot vouch for. A
    じゃ that opens a negative (もんじゃない) is no ending; なれ ending
    inside a word is なる's (なれる, the potential)."""
    if not any(text.endswith(alt) for alt in _OWN_ENDINGS.get(pattern, ())) and not _on_its_stem(pattern, text):
        return False
    i = next((k for k, t in enumerate(tokens) if t.start < end <= t.end), None)
    if i is None:
        return False
    if text.endswith("じゃ") and (i + 1 < len(tokens) and _negative_at(tokens, i + 1) or _opens_negative(tokens, i)):
        return False
    return tokens[i].end == end or tokens[i].lemma in ("成る", "為る", "なる")


def _inside_an_adjective(start: int, tokens, heads) -> bool:
    """Whether the hit opens inside an い-adjective its lessons write the
    point on -- the く of 痛くて, the か of 高かった -- where the word before
    the adjective says nothing of it (plan 272): とても痛くて and ひどく痛
    くて are 〜くて as 喉が痛くて is, though the lessons only ever show a
    particle there."""
    held = next((t for t in tokens if t.start < start < t.end), None)
    # (an adjective's suffix too: 履きやすくて, 読みにくくて, plan 272)
    return held is not None and (held.pos == "adjective" or held.pos == "suffix" and held.ctype.startswith("形容詞")) \
        and "adjective" in heads


@lru_cache(maxsize=None)
def _final_verb(pattern: str) -> str:
    """The reading of the verb the pattern's last piece ends in, in its
    dictionary form (〜ふりをする: する), or "" -- the word a proposal
    (ふりをしよう) must be."""
    last = alternatives(pattern)[-1].split("〜")[-1].strip(_TRIM) if alternatives(pattern) else ""
    if not last or not _conjugations(last):
        return ""
    tokens = morphology.tokenize(last) or []
    return tokens[-1].lemma_reading if tokens and tokens[-1].pos == "verb" else ""


_SENTENCE_ENDS = frozenset("。！？!?")


@lru_cache(maxsize=None)
def _voiced_after_noun(level: str, pattern: str, spelling: int) -> bool:
    """Whether the point's own lessons show its voiced form after a noun
    or a な-adjective: 残念でならない is 〜てならない's, and no lesson of
    〜ても writes でも after a noun (plan 151)."""
    entry = _by_name().get((level, pattern))
    if entry is None:
        return False
    _, _, parts, examples = entry
    for sentence in examples:
        tokens = morphology.tokenize(sentence)
        for start, _end, _pos, _c, sp, _segs in _hits(sentence, tokens or [], parts) if tokens else ():
            prev = _before_token(start, tokens)
            if sp == spelling and sentence[start] in "だで" and prev is not None and prev.pos in _NOMINAL:
                return True
    return False


@lru_cache(maxsize=None)
def _written_unvoiced(pattern: str, spelling: int) -> bool:
    """Whether the catalogue writes this spelling's first piece with た／て,
    so a hit opening on だ／で is its voiced form (plan 151)."""
    alts = alternatives(pattern)
    if spelling >= len(alts):
        return False
    first = next((piece for piece in alts[spelling].split("〜") if piece), "")
    return first[:1] in "たて"


_CONTENT_POS = frozenset({"verb", "noun", "adjective", "pronoun"})


def _short_kana(text: str) -> bool:
    return 0 < len(text) <= 2 and all("\u3041" <= c <= "\u309f" for c in text)


def _whole_function_word(tokens, start: int, end: int) -> bool:
    """Whether start..end is whole words, each a function word: a
    particle, an ending, an adverb (もう, まだ) -- or the ない the
    tokenizer calls an adjective after one (高くない)."""
    inside = [t for t in tokens if start <= t.start and t.end <= end]
    if not inside or inside[0].start != start or inside[-1].end != end:
        return False
    return all(t.pos not in _CONTENT_POS or t.lemma in ("無い", "ない") for t in inside)


def _ends_on_de_aru(tokens, end: int) -> bool:
    for i, t in enumerate(tokens):
        if t.end == end:
            return _de_aru(tokens, i)
    return False


def _one_clause(sentence: str, segments, pattern: str) -> bool:
    """Whether a multi-part hit's parts stand in one clause: no sentence
    end between them, and no comma unless the pattern is written with
    one (〜て、〜て) or is made of particles alone, which a comma often
    separates (弟は今、漢字が読めます; 海もあれば、山もある). もう〜ない
    does not reach from もう始まっている。 to the next sentence's
    観られない, nor 〜に〜回 from に、 across the clause after it
    (plan 149)."""
    commas_ok = "、" in pattern or all(
        len(piece) <= 2 and all("\u3041" <= c <= "\u309f" for c in piece)
        for alt in alternatives(pattern) for piece in alt.split("〜") if piece
    )
    for (_s, a), (b, _e) in zip(segments, segments[1:]):
        between = sentence[a:b]
        if any(c in _SENTENCE_ENDS for c in between):
            return False
        # A comma right after a part sets that part's phrase off and
        # closes no clause: 果物の中で、りんごがいちばん, 落ちれば、それまでだ
        # (plan 188).
        rest = between[1:] if between[:1] in _COMMAS else between
        if not commas_ok and any(c in _COMMAS for c in rest):
            return False
    return True


def _legacy(sentence: str) -> list[tuple[str, str, int, int]]:
    """What this module did before it could tokenize: a distinctive
    substring, anywhere in the sentence. The fallback when morphology is
    unavailable, and the guard for a point whose examples teach nothing.
    """
    hits = []
    for level, pattern, parts, _examples in _catalogue():
        if pattern in _RULE_ONLY:
            continue
        for alt in parts:
            if len(alt) != 1:
                continue  # a multi-part pattern is never guessed at
            for needle in alt[0]:
                if not _distinctive(needle):
                    continue
                for at in _find_all(sentence, needle):
                    hits.append((pattern, level, at, at + len(needle)))
    return hits


# ── The second pass: by dictionary form (plan 095) ──────────────
# See the module docstring. Every rule here answers one question about
# a token the first pass cannot ask: what word is this, and in what
# form. Nothing here reads letters.

# Trailing politeness and tense a tail may or may not be written with
# (〜たいです is たい; 〜ました is ます + た), and the auxiliaries a tail
# may not consist of alone: a rule made of nothing but ます and た would
# claim 〜ました on every 食べます.
_TAIL_TRIM = frozenset({"です", "ます", "だ", "た", "ぬ", "ず"})
_TAIL_PURE = _TAIL_TRIM | frozenset({"ん"})
# A tail written in its dictionary form (〜すぎる, 〜たいです, 〜てみる) is
# found in any plain inflection -- that is what reading by dictionary
# form is for. A tail written in some other form is that form exactly:
# 〜べきだ, 〜べく and 〜べからず are one word べし in three forms and
# three lessons; 〜てください is ください, the imperative of くださる,
# and 〜てくださる the verb itself; 〜ましょうか is ましょう and not every
# ますか. The two forms that carry a meaning of their own are never
# "plain": a dictionary-form tail does not match a verb in the
# imperative or the volitional.
_MEANING_FORMS = frozenset({"命令形", "意志推量形"})
# Politeness and tense that force the word before them into the 連用形:
# い in ています is only 連用形 because ます follows. A tail's last word
# before one of these is found in any plain form.
_FORCES_RENYOKEI = frozenset({"ます", "た"})
# What a tail's first token may be for a stem rule to read it: a word
# that attaches to a stem. A noun (〜ことがある), a particle (〜ながら) or
# a 形状詞 (〜そうです) is the first pass's business.
_TAIL_POS = frozenset({"verb", "adjective", "auxiliary", "suffix"})
_INFLECTING_POS = frozenset({"verb", "adjective"})
_PASSIVE = frozenset({"れる", "られる"})
_CAUSATIVE = frozenset({"せる", "させる"})


# The stem a tail is read on. A tail tokenized on its own is read as a
# word: たい alone is the fish, やすい the adjective "cheap". On a stem
# it is what the pattern means it to be.
_DUMMY_STEM = "食べ"


def _form_head(cform: str) -> str:
    """UniDic's form without its variant: 連用形-イ音便 is 連用形."""
    return cform.split("-", 1)[0]


def _form_required(token) -> str:
    """What a sentence token's form must be for this tail token: "" for
    any plain inflection when the tail is written as its own dictionary
    form (すぎる, たい, みる -- or a word that does not conjugate), the
    form itself otherwise (べき is not べし, ください is not くださる).
    Judged on the reading rather than on UniDic's form name: a verb
    ending a bare fragment is tagged 連体形, and 食べる's 終止形 and
    連体形 are the same word either way."""
    return "" if token.reading.translate(_SAID) == token.lemma_reading.translate(_SAID) else _form_head(token.cform)


def _form_fits(token, required: str, relaxed: bool = False) -> bool:
    """Whether a sentence token's form fits what a tail asks of it. A
    dictionary-form tail ("") takes any plain inflection, and with
    `relaxed` the imperative and the volitional too (_form_hits decides
    when that reading stands)."""
    head = _form_head(token.cform)
    if required == "":
        return relaxed or head not in _MEANING_FORMS
    return head == required


def _tail_core(tail: str) -> tuple[tuple[str, str, str], ...] | None:
    """A tail as (pos, dictionary reading, required form) per token
    (_form_required), its trailing politeness and tense dropped -- or
    None where no stem rule may read it: a tail that does not start
    with a word that attaches to a stem, or one made of nothing but
    ます／です／た."""
    tokens = morphology.tokenize(_DUMMY_STEM + tail)
    if not tokens or tokens[0].surface != _DUMMY_STEM:
        tokens = morphology.tokenize(tail)
        if not tokens:
            return None
    else:
        tokens = tokens[1:]
    trimmed = None
    while tokens and tokens[-1].lemma_reading in _TAIL_TRIM and _form_head(tokens[-1].cform) not in _MEANING_FORMS:
        trimmed = tokens.pop().lemma_reading
    if not tokens or tokens[0].pos not in _TAIL_POS:
        return None
    required = [_form_required(t) for t in tokens]
    if trimmed in _FORCES_RENYOKEI and _form_head(tokens[-1].cform) not in _MEANING_FORMS:
        required[-1] = ""
    core = tuple((t.pos, t.lemma_reading, req) for t, req in zip(tokens, required))
    if all(reading in _TAIL_PURE and not req for _pos, reading, req in core):
        return None
    return core


@lru_cache(maxsize=1)
def _form_rules() -> dict[str, list[tuple[str, str, str, tuple[tuple[str, str, str], ...]]]]:
    """The stem and te rules, indexed by the dictionary reading a
    sentence must contain for the rule to have a candidate at all:
    reading -> [(level, pattern, "stem" | "te", core)]. Built once from
    the catalogue, which already leaves out the AMBIGUOUS points (see
    _catalogue); a sense-qualified point _shadowed() hides is dropped by
    _detect whichever pass found it."""
    index: dict[str, list] = {}
    for level, pattern, _parts, _examples in _catalogue():
        if pattern in _CLASS_RULES:
            continue
        for alt in alternatives(pattern):
            if "〜" in alt:
                continue  # a two-part pattern is the first pass's
            te = len(alt) > 1 and alt[0] in "てで"
            core = _tail_core(alt[1:] if te else alt)
            if core is None or (te and core[0][0] != "verb"):
                continue
            index.setdefault(core[0][1], []).append((level, pattern, "te" if te else "stem", core))
    return index


def _grammaticalised(token) -> bool:
    return token.pos in ("auxiliary", "suffix") or token.auxiliary_use


def _matches_core(tokens, i: int, core, relaxed: bool = False) -> int | None:
    """The end offset of the core's tokens standing at tokens[i], in
    order, each by dictionary reading -- or None."""
    if i + len(core) > len(tokens):
        return None
    for k, (_pos, reading, required) in enumerate(core):
        token = tokens[i + k]
        if token.lemma_reading != reading or not _form_fits(token, required, relaxed):
            return None
    return tokens[i + len(core) - 1].end


def _stem_before(token, core) -> bool:
    """Whether a tail can stand on `token`: a verb or an adjective, or
    the passive and the causative, which conjugate as verbs do
    (解決されなければならない, 食べさせたい) -- and, for a tail that opens
    on ない, the copula's で, whose negative it is (静かでなければならない,
    学生でなくてもいい) (plan 151)."""
    if token.pos in _INFLECTING_POS:
        return True
    if token.pos != "auxiliary":
        return False
    if token.lemma_reading in _PASSIVE or token.lemma_reading in _CAUSATIVE:
        return True
    return token.surface == "で" and token.lemma == "だ" and bool(core) and core[0][1] == "ない"


def _stem_spans(tokens, core, relaxed: bool = False, pattern: str = "") -> list[tuple[int, int]]:
    """A stem tail: its tokens, right after a verb or adjective, on a
    token grammaticalised there -- and, for a point its structure line
    writes on a verb's stem, never after the verb's dictionary form
    (乗るっこない, plan 188). A suffix stands after a noun too where the
    line names one (秋めいて, 不安げに)."""
    kinds, form = _structure(pattern) if pattern else (frozenset(), "")
    nominal = bool(core) and core[0][0] == "suffix" and bool(kinds & _NOMINAL)
    # (a suffix after a noun is the pattern's own letters, not a reading of
    # them: 三日's 日 is read か, and no 〜化)
    heads = {alt.lstrip("〜")[:1] for alt in alternatives(pattern)} if nominal else set()
    verb_only = kinds == {"verb"}
    out = []
    for i in range(1, len(tokens)):
        prev = tokens[i - 1]
        if not _grammaticalised(tokens[i]):
            continue
        # (a な-adjective's stem is an adjective's stem too: きれいすぎて,
        # 静かすぎた, plan 272)
        if not (_stem_before(prev, core) or (nominal and prev.pos in _NOMINAL and tokens[i].surface[:1] in heads)
                or (pattern == "〜すぎる" and prev.pos == "other")):
            continue
        if verb_only and not (prev.pos == "verb" or prev.lemma_reading in _PASSIVE | _CAUSATIVE
                              or _misread_stem(prev)):
            continue                        # 〜こむ is a verb's: すごくこむ is 混む
        if form == "stem" and prev.pos == "verb" and prev.cform and _form_head(prev.cform) not in _STEM_LIKE:
            continue
        end = _matches_core(tokens, i, core, relaxed)
        if end is not None:
            out.append((tokens[i].start, end))
    return out


# The te tails an adjective's くて takes as well as a verb's て:
# 寒くてたまらない, 悲しくてならない (plan 314).
_AFTER_KUTE = frozenset({"たまる", "なる"})


def _ku_form(token) -> bool:
    """Whether `token` is a く form that conjugates as an adjective does:
    寒く, 会いたく, 知らなく, 子どもっぽく, 読みやすく (plan 314)."""
    return token.cform.startswith("連用形") and token.surface.endswith("く") and (
        token.pos == "adjective" or token.ctype.startswith(("形容詞", "助動詞-タイ", "助動詞-ナイ")))


def _te_spans(tokens, core, relaxed: bool = False) -> list[tuple[int, int]]:
    """A te tail: the conjunctive て／で, then the tail's tokens. Never
    a verb's tail on an adjective's くて (plan 314): 寒くて行けなかった is
    "too cold to go", 忙しくて来られない "too busy to come" -- no 〜ていく
    or 〜てくる, which only a verb's て takes; 寒くてたまらない keeps
    〜てたまらない."""
    out = []
    for i in range(1, len(tokens) - 1):
        te = tokens[i]
        if not (te.conjunctive and te.surface in ("て", "で")):
            continue
        if _ku_form(tokens[i - 1]) and core and core[0][1] not in _AFTER_KUTE:
            continue
        end = _matches_core(tokens, i + 1, core, relaxed)
        if end is not None:
            out.append((te.start, end))
    return out


def _after_verb(tokens, i: int) -> bool:
    return i > 0 and tokens[i - 1].pos == "verb"


def _passive_spans(tokens):
    return [(t.start, t.end) for i, t in enumerate(tokens)
            if t.pos == "auxiliary" and t.lemma_reading in _PASSIVE and _after_verb(tokens, i)]


@lru_cache(maxsize=1)
def _deck_words() -> frozenset[str]:
    """Every spelling the vocab deck teaches a word under (its kanji form
    and each of its readings)."""
    from content.vocab_data import VOCAB_BY_LEVEL

    out: set[str] = set()
    for entries in VOCAB_BY_LEVEL.values():
        for entry in entries:
            if entry.get("kanji"):
                out.add(entry["kanji"])
            out.update(k.strip() for k in entry.get("kana", "").split("/") if k.strip())
    return frozenset(out)


def _lexical_causative(tokens, i: int) -> bool:
    """tokens[i] is a せる the tokenizer split from a verb the deck
    teaches whole (plan 193): 知ら + せる is 知らせる, "to inform", and
    済ま + せる 済ませる, "to finish off" -- words a learner has a card
    for, which the reading bank's drafting found lit as the causative
    (知らせてください as 〜させてください, "please let me")."""
    if i == 0 or tokens[i].lemma_reading not in _CAUSATIVE:
        return False
    verb = tokens[i - 1]
    return verb.pos == "verb" and (verb.surface + "せる") in _deck_words()


def _causative_spans(tokens):
    # (...and after がる's stem: こわがらせる, "to frighten", plan 272)
    return [(t.start, t.end) for i, t in enumerate(tokens)
            if t.pos == "auxiliary" and t.lemma_reading in _CAUSATIVE and (
                _after_verb(tokens, i) or (i > 0 and tokens[i - 1].pos == "suffix" and tokens[i - 1].lemma == "がる"))
            and not _lexical_causative(tokens, i)]


def _causative_passive_spans(tokens):
    return [(a.start, b.end) for i, (a, b) in enumerate(zip(tokens, tokens[1:]))
            if a.pos == "auxiliary" and a.lemma_reading in _CAUSATIVE
            and b.pos == "auxiliary" and b.lemma_reading in _PASSIVE
            and not _lexical_causative(tokens, i)]


# A 五段 verb's 未然形 vowel (あ row) to its dictionary ending (う row).
_A_TO_U = dict(zip("かがさたなばまらわ", "くぐすつぬぶむるう"))


def _short_causative_passive_spans(tokens):
    """The short causative-passive of a 五段 verb (plan 193): 走らされた,
    待たされた, 飲まされた are read by the tokenizer as a verb of their
    own in す (走らす) and the passive れる, never as せる + られる.
    Only where the す-verb is no word the deck teaches and the verb it
    is made from is one: 減らされた, 鳴らされた, 動かされた are the
    passives of 減らす, 鳴らす, 動かす, each a card of its own."""
    out = []
    for verb, nxt in zip(tokens, tokens[1:]):
        lemma = verb.lemma
        if (verb.pos != "verb" or not verb.ctype.startswith("五段-サ行") or not verb.surface.endswith("さ")
                or len(lemma) < 3 or lemma[-2] not in _A_TO_U or not _is_kanji_char(lemma[-3])
                or nxt.pos != "auxiliary" or nxt.lemma_reading not in _PASSIVE):
            continue
        deck = _deck_words()
        if lemma not in deck and (lemma[:-2] + _A_TO_U[lemma[-2]]) in deck and lemma not in _OWN_SA_VERBS:
            out.append((verb.end - 1, nxt.end))
    return out


# The す-verbs that are a word of their own, whose さ + れる is their
# passive (plan 272): 知らされた is 知らす's (知らせる's), "was told".
_OWN_SA_VERBS = frozenset({"知らす"})


def _is_kanji_char(c: str) -> bool:
    return "\u4e00" <= c <= "\u9fff" or c == "々"


# UniDic's reading is the word as said, its lemma's reading as spelled:
# 続ける is read つずけ and spelled つづける, 片づける かたずける (plan 151,
# where both were taken for potentials).
_SAID = str.maketrans("づぢ", "ずじ")


def _ichidan_stem(reading: str, cform: str) -> str | None:
    """The stem of a 下一段 token from its reading and the form UniDic
    says it is in, or None for a form this does not follow."""
    if cform.startswith(("終止形", "連体形")):
        return reading[:-1] if reading.endswith("る") else None
    if cform.startswith(("連用形", "未然形")):
        return reading
    if cform.startswith("仮定形"):
        return reading[:-1] if reading.endswith("れ") else None
    if cform.startswith("命令形"):
        return reading[:-1] if reading[-1:] in ("ろ", "よ") else None
    if cform.startswith("意志推量形"):
        return reading[:-2] if reading.endswith("よう") else None
    return None


def _potential_spans(tokens):
    """The potential: a verb conjugating as 下一段 whose dictionary
    form is not (読める is 読む, 書けます is 書く, 帰れる is 帰る) -- and
    られる after a る-verb, which is the potential and the passive both,
    reported as both (module docstring). 見える is 見える, and stays a
    verb that means something is in view."""
    out = []
    for i, t in enumerate(tokens):
        if t.pos == "verb" and t.ctype.startswith("下一段"):
            stem = _ichidan_stem(t.reading, t.cform)
            if stem is not None and _a_godan_potential(stem.translate(_SAID), t.lemma_reading.translate(_SAID)):
                out.append((t.start, t.end))
        elif t.pos == "auxiliary" and t.lemma_reading == "られる" and _after_verb(tokens, i):
            out.append((t.start, t.end))
    return out


_E_ROW = {"う": "え", "く": "け", "ぐ": "げ", "す": "せ", "つ": "て", "ぬ": "ね", "ぶ": "べ", "む": "め", "る": "れ"}


def _a_godan_potential(stem: str, lemma: str) -> bool:
    """Whether an ichidan stem is its verb's potential (plan 272): the
    lemma's last letter moved to its え row, 読め of 読む, 帰れ of 帰る,
    見れ of 見る said short; 来れ of 来る. Never a word UniDic files
    under another spelling of itself -- ぶっちゃけ is 打ち明ける, said
    loosely, and no potential."""
    if lemma == "くる" and stem in ("これ", "こられ"):
        return True
    return len(stem) >= 1 and len(lemma) >= 2 and stem[:-1] == lemma[:-1] and _E_ROW.get(lemma[-1]) == stem[-1]


def _volitional_spans(tokens):
    """帰ろう, 食べよう: the verb itself in the volitional form. ましょう
    and でしょう are auxiliaries in that form, and are not it."""
    return [(t.start, t.end) for i, t in enumerate(tokens) if t.cform.startswith("意志推量形") and (
        # (never after この or その, which open a noun: このやろう, plan 272)
        t.pos == "verb" and not (i > 0 and tokens[i - 1].pos == "adnominal"
                                 and tokens[i - 1].surface in ("この", "その", "あの", "どの")) or (t.pos == "auxiliary" and t.lemma in ("てる", "でる") and (
            t.surface.endswith("よう") or (t.surface.endswith("よっ") and i + 1 < len(tokens)
                                           and tokens[i + 1].surface == "か"))))]
    # (...and ていよう said short, to UniDic one auxiliary: ゴロゴロして
    # よっか, "shall we just laze about?" -- never やめてよー, "stop it!",
    # which UniDic reads so too, plan 272.)


def _imperative_spans(tokens):
    """起きろ, 待て: a verb in the imperative that ends its clause. Not
    ください or なさい, imperatives of the verbs they are but the polite
    request and 〜なさい as points; and not a verb the tagger reads as an
    imperative on its way to an auxiliary (習わせられた)."""
    out = []
    for i, t in enumerate(tokens):
        nxt = tokens[i + 1] if i + 1 < len(tokens) else None
        realis = t.cform.startswith("已然形") and (nxt is None or nxt.surface in ("よ", "な", "や") or (
            nxt.pos == "symbol" and nxt.surface in "。！？!?、"))
        if t.pos != "verb" or not (t.cform.startswith("命令形") or realis):
            # (UniDic files the order before よ as the old realis: おごれよ,
            # plan 272.)
            continue
        if t.lemma in ("為る", "する") and i > 0 and tokens[i - 1].surface == "に" and not (
                i + 1 >= len(tokens) or tokens[i + 1].surface in _SENTENCE_ENDS):
            continue                   # 和服にしろ洋服にしろ, 移動するにせよ: the points', no order (plan 272)
        if t.lemma in ("呉れる", "くれる", "下さる", "くださる", "為さる", "なさる", "居らっしゃる", "いらっしゃる",
                       "仰る", "おっしゃる") and (t.auxiliary_use or t.surface.endswith("い")) or (
                           t.surface == "たまえ" and t.lemma in ("給う", "たまう")):
            # (くれ, ください, なさい are their points', the requests; the
            # other verbs after て are ordered all the same -- 燃やしてしまえ,
            # やってみろ -- and 参れ alone is "come!", plan 272. 待ちたまえ is
            # 〜たまえ's.)
            continue
        if i + 1 < len(tokens) and tokens[i + 1].pos in ("auxiliary", "verb"):
            continue
        if t.lemma == "言う" and i >= 2 and tokens[i - 1].surface == "は" and tokens[i - 2].surface == "と":
            continue                   # (＿＿＿とはいえ、: 〜とはいえ's いえ, "even so", no order, plan 306)
        out.append((t.start, t.end))
    return out


# ── Rules by what the tokenizer names (plan 149) ────────────────
# Each reads words, never letters, and each is held to its point's own
# lessons like every rule here (_confirmed).

def _prev_kind(tokens, i: int) -> str:
    """"nominal", "predicate" or "" for the word before tokens[i]."""
    if i == 0:
        return ""
    t = tokens[i - 1]
    if t.surface in ("）", ")") and i >= 3:
        # 3日（月）から: the word before an aside in brackets (plan 272)
        k = next((k for k in range(i - 2, max(-1, i - 6), -1) if tokens[k].surface in ("（", "(")), None)
        if k is not None and k > 0:
            t = tokens[k - 1]
    if t.pos in _NOMINAL:
        return "nominal"
    if t.pos in ("verb", "adjective", "auxiliary"):
        return "predicate"
    return ""


def _is_copula(t) -> bool:
    return t.pos == "auxiliary" and t.lemma in ("だ", "です")


def _cannot_do_without(tokens, k: int) -> bool:
    """Whether the なく at tokens[k] opens なくてはならない or なくては
    いけない, "cannot do without" (plan 306)."""
    return tokens[k].surface == "なく" and k + 3 < len(tokens) and tokens[k + 1].surface == "て" \
        and tokens[k + 2].surface == "は" and tokens[k + 3].lemma in ("成る", "なる", "いける", "行ける")


def _the_copulas_denial(tokens, s: int) -> bool:
    """Whether the で at `s` is the copula's, denied: で, は or も, and
    ない or ありません (学校ではない, 紳士などではない), never a place's で
    before なくてはならない (plan 306)."""
    k = _index_at(tokens, s)
    if k is None or k + 2 >= len(tokens) or tokens[k + 1].surface not in ("は", "も") or _cannot_do_without(tokens, k + 2):
        return False
    neg = tokens[k + 2]
    return neg.surface in ("ない", "ねえ", "ねー") or (
        neg.lemma in ("有る", "ある") and k + 3 < len(tokens) and tokens[k + 3].lemma == "ます")


def _copula_spans(tokens):
    """です／だ in the forms its lesson teaches and the letters です and
    だ never showed: the past (だった, でした), the plain and polite
    negatives (じゃない, ではない, ではありません), and です after an
    い-adjective (高いです). Not the forms other points own: だろう and
    でしょう (〜だろう, 〜でしょう), なら (〜なら), the な of しずかな
    (い形容詞／な形容詞) and the に of しずかに (〜く／〜に（副詞形））."""
    out = []
    for i, t in enumerate(tokens):
        nxt = tokens[i + 1] if i + 1 < len(tokens) else None
        if _is_copula(t) and not (i > 0 and tokens[i - 1].pos == "auxiliary" and tokens[i - 1].lemma == "ず"):
            # (the でし of ませんでした is 〜ませんでした's)
            head = _form_head(t.cform)
            if head == "終止形" or t.cform in ("連用形-促音便", "連用形-融合") or (
                    t.lemma == "です" and head == "連用形"):
                # だった and でした are the copula's past, one word to its
                # lesson: the た goes with them.
                past = nxt is not None and nxt.lemma == "た" and head == "連用形" \
                    and not nxt.cform.startswith("仮定形")      # (だったら is 〜たら's, plan 272)
                out.append((t.start, nxt.end if past else t.end))
            elif _de_aru(tokens, i):
                out.append((t.start, nxt.end))            # である, the written copula
        # (After a clause's の too: 違うのではありませんか, plan 272.)
        if ((t.pos == "particle" and t.surface == "で" or _is_copula(t) and t.cform == "連用形-一般")
              and (_prev_kind(tokens, i) == "nominal" or (
                  i > 0 and tokens[i - 1].pos == "particle" and tokens[i - 1].surface in ("の", "ん"))
                   # (技術だけではない, そればかりではない: a noun and its だけ,
                   # plan 306)
                   or (i > 1 and tokens[i - 1].pos == "particle"
                       and tokens[i - 1].surface in ("だけ", "ばかり", "のみ", "など", "なんか")
                       and _prev_kind(tokens, i - 1) == "nominal"))
              and nxt is not None and nxt.surface in ("は", "も") and i + 2 < len(tokens)
              # (この地域ではなくてはならない: で of the place, は, and
              # なくてはならない, "indispensable" -- no copula, plan 306)
              and not _cannot_do_without(tokens, i + 2)):
            neg = tokens[i + 2]
            if neg.lemma in ("無い", "ない") or (neg.lemma in ("御座る", "ござる") and i + 3 < len(tokens)
                                               and tokens[i + 3].lemma in ("ます", "ず")) or (neg.lemma in ("有る", "ある") and (
                    nxt.surface == "も" and not _question_word_before(tokens, i)
                    or i + 3 < len(tokens) and tokens[i + 3].lemma == "ます")):
                # ではない, ではありません, and でもある: 外交官でもあった
                # is "was a diplomat too" (plan 150). ある after で + も
                # is the copula's -- a thing that exists somewhere is に
                # + も + ある -- except after a question word: いくらでも
                # ある is "there is any amount".
                out.append((t.start, neg.end))
            elif nxt.surface == "も" and _a_pair_the_copula_closes(tokens, i + 1):
                out.append((t.start, nxt.end))            # 学者でも辞書でもなく: the first, too (plan 306)
    return out


def _de_aru(tokens, i: int) -> bool:
    """Whether tokens[i] is the copula's で of である: its 連用形 with ある
    straight after it."""
    return (i + 1 < len(tokens) and _is_copula(tokens[i]) and tokens[i].cform == "連用形-一般"
            and tokens[i + 1].lemma in ("有る", "ある"))


def _explanatory_spans(tokens):
    """〜んです／〜のです in every register: の or ん after a verb, an
    adjective or an auxiliary, then the copula in any form -- 行くんだ,
    どうしたんだ, しずかなんです, 行くんでしょう, 行くんじゃない. The
    lesson writes the polite spelling, and the plain one is the one a
    subtitle writes."""
    out = []
    for i, t in enumerate(tokens[:-1]):
        if t.pos == "particle" and t.lemma == "の" and _prev_kind(tokens, i) == "predicate":
            nxt = tokens[i + 1]
            # The な of 安全なのです / 好きなんだ is the copula meeting の,
            # and part of the construction after a noun.
            prev = tokens[i - 1]
            begin = prev.start if _is_copula(prev) and _form_head(prev.cform) == "連体形" else t.start
            # The copula's finite forms only: の + で (its 連用形) is how
            # the tokenizer sometimes cuts ので, "because" (〜ので), and
            # の + なら is 〜なら's.
            if _is_copula(nxt) and (_form_head(nxt.cform) in ("終止形", "意志推量形")
                                    or nxt.cform in ("連用形-促音便", "連用形-融合")
                                    or (nxt.lemma == "です" and _form_head(nxt.cform) == "連用形")):
                out.append((begin, nxt.end))
            elif _de_aru(tokens, i + 1):
                out.append((begin, tokens[i + 2].end))    # のである, the written register
            elif (_is_copula(nxt) and nxt.cform == "連用形-一般" and i + 3 < len(tokens)
                  and tokens[i + 2].surface == "は" and tokens[i + 3].lemma in ("無い", "ない", "有る", "ある")):
                # のではない, のではありませんか: the written 行くんじゃない
                # (plan 272), never ので, "because".
                out.append((begin, nxt.end))
    return out


_MOTION = frozenset({"いく", "くる", "かえる", "もどる", "でかける"})
# What one goes off to do that takes をする though UniDic files it no
# する-noun (plan 272): スキーに行く, 釣りに行く.
_PASTIMES = frozenset({"スキー", "スケート", "スノーボード", "ゴルフ", "テニス", "サッカー", "野球", "水泳",
                       "釣り", "花見", "ボウリング", "カラオケ", "ジョギング"})


def _purpose_spans(tokens):
    """〜に行きます in any form and with the verbs its lesson names
    beside 行く (来ます, 帰ります): a verb's 連用形, に, then the verb of
    going -- 会いに来て, 買いに行った, 取りに帰る."""
    out = []
    for i in range(1, len(tokens) - 1):
        stem, ni, go = tokens[i - 1], tokens[i], tokens[i + 1]
        # (...and with where one goes said between: 手紙を出しに郵便局へ
        # 行った, 買いに駅前のスーパーまで行く -- the destination keeps its own
        # particle, plan 314)
        went = _destination_then_verb(tokens, i + 1)
        if went is not None:
            go = tokens[went]
        # (A verb UniDic files as auxiliary-capable is the verb itself
        # before に: 見に行く is "go to see", where its auxiliary use is
        # the 〜てみる after a て -- plan 272.)
        after_te = i >= 2 and tokens[i - 2].pos == "particle" and tokens[i - 2].conjunctive
        # (With a する-noun "the noun alone works", its step says: スキーに
        # 行く, 買い物に行きます; and the stem said politely, before the
        # humble 参る: お返しに参りました, plan 272.)
        # (Never 一緒, whose に is "together"; and only with 行く, 来る,
        # 出かける: 生活に戻る, 競技に戻る name where one goes back to.)
        doing = stem.pos == "noun" and (stem.verbal or stem.lemma in _PASTIMES) and not stem.counter \
            and stem.lemma not in ("一緒", "一所") and stem.surface != "いっしょ" \
            and go.lemma_reading in ("いく", "くる", "でかける", "まいる")
        polite = stem.pos == "noun" and i >= 2 and tokens[i - 2].pos == "prefix" \
            and tokens[i - 2].surface in ("お", "ご", "御") and go.lemma in ("参る", "伺う")
        # (...and a verb's stem UniDic files as a noun: 本を返しに行く, plan 272)
        if not (doing or polite) and stem.pos == "noun" and go.lemma_reading in _MOTION:
            from study.card_lookup import resolve_errand
            doing = resolve_errand(tokens, i - 1) is not None
        if ((stem.pos == "verb" and stem.cform.startswith("連用形") and not (stem.auxiliary_use and after_te))
                or doing or polite) \
                and ni.pos == "particle" and ni.surface == "に" \
                and go.pos == "verb" and (go.lemma_reading in _MOTION or go.lemma == "参る"):
            # (A noun's errand and 参る in two parts, so the verb keeps its own
            # point: お迎えにまいります, バイトに行けます.)
            out.append(((ni.start, ni.end), (go.start, go.end))
                       if go.lemma == "参る" or stem.pos == "noun" or went is not None
                       else (ni.start, go.end))
    return out


def _destination_then_verb(tokens, j: int) -> int | None:
    """The index of the verb after a place gone to that stands at
    tokens[j] -- nouns joined by の, then へ, に or まで, a comma before it
    or none (郵便局へ, 駅前のスーパーまで, 、図書館へ) -- or None where no
    such place stands there (plan 314)."""
    if j < len(tokens) and tokens[j].pos == "symbol" and tokens[j].surface in _COMMAS:
        j += 1
    k = j
    # (eight words: 駅の前の本やさんへ is 駅, の, 前, の, 本, や and さん, plan 314)
    while k < len(tokens) and k - j < 8 and (tokens[k].pos in ("noun", "pronoun", "prefix", "suffix")
                                             or (tokens[k].surface == "の" and tokens[k].pos == "particle")):
        k += 1
    if k == j or k + 1 >= len(tokens) or tokens[k - 1].pos not in ("noun", "pronoun", "suffix"):
        return None
    if not (tokens[k].pos == "particle" and tokens[k].surface in ("へ", "に", "まで") and tokens[k + 1].pos == "verb"):
        return None
    last = tokens[k - 1]
    if tokens[k].surface == "に" and last.pos == "noun" and (last.verbal or last.lemma in _PASTIMES):
        return None                     # (練習に、手伝いに来て: an errand of its own, no place gone to)
    if tokens[k].surface == "に" and last.pos == "noun":
        from study.card_lookup import resolve_errand, verb_of_stem
        if resolve_errand(tokens, k - 1) is not None or verb_of_stem(last) is not None:
            return None                 # (...or a verb's stem the deck keeps as a noun: 手伝い, 手伝う's)
    return k + 1


def _closes_a_set_phrase(tokens, i: int) -> bool:
    """Whether the て at tokens[i] is the last letter of a set phrase the
    deck teaches whole, said from its clause's start (plan 272): もし + か
    + し + て is もしかして, "perhaps" (card_lookup.resolve_phrase)."""
    from study.card_lookup import resolve_phrase
    for start in range(max(0, i - 4), i):
        if start == 0 or tokens[start - 1].pos == "symbol":
            hit = resolve_phrase(tokens, start)
            if hit and start + hit[3] - 1 == i:
                return True
    return False


def _verb_suffix(t) -> bool:
    """Whether t is a suffix that inflects as a verb, ending its clause as
    one (plan 314): 怖がって, 春めいて, 大人ぶって."""
    return t.pos == "suffix" and t.ctype.startswith(("五段", "上一段", "下一段"))


def _te_link_spans(tokens):
    """〜て、〜て with one て: a verb or an auxiliary's て that joins its
    clause to one that follows (辿って会いに…, 食べて出ます). Not a て a
    word hangs off in its auxiliary use (ている, てみる, てください --
    those constructions' own), a て a particle follows (ては, ても,
    てから), or a て that ends the sentence (待って！, the request)."""
    out = []
    for i, t in enumerate(tokens):
        if not (t.conjunctive and t.surface in ("て", "で")) or i == 0:
            continue
        # (...or a suffix that inflects as a verb: こわがって、, plan 314)
        if tokens[i - 1].pos not in ("verb", "auxiliary") and not _verb_suffix(tokens[i - 1]):
            continue
        if _closes_a_set_phrase(tokens, i):
            continue                   # もしかして、…: "perhaps", no "and then"
        if _te_owned(tokens, i):
            continue                   # 2024年から2025年にかけて製造された
        rest = []
        for u in tokens[i + 1:]:
            if u.pos == "symbol" and u.surface in _SENTENCE_ENDS:
                break
            rest.append(u)
        words = [u for u in rest if u.pos != "symbol"]
        # A word hanging straight off the て in its auxiliary use is a
        # construction (ている); across a comma it is the next clause's
        # verb (ふって、行けません).
        comma = bool(rest) and rest[0].pos == "symbol"
        if not words or words[0].pos == "particle" or (words[0].auxiliary_use and not comma):
            continue
        if not comma and words[0].lemma == "参る":
            continue                   # 持ってまいります: 〜ていく said humbly
        if not comma and words[0].lemma in _TE_FRAMES:
            continue                   # 言われて久しい, 任せて差し支えない: the て's own frame (plan 306)
        if _thanks_or_apology(words) or _too_much(tokens, i) or _a_feeling(tokens, i + 1) or _no_deed_after(tokens, i) \
                or _a_cause_befalls(tokens, i):
            continue                   # 遅れてすみません, 食べすぎて, 会えてうれしい, ほえてうるさい: what it is for, no "and then" (plan 272)
            # (...電車が遅れて、間に合いませんでした, plan 306)
        if not comma and len(words) >= 2 and words[0].lemma == tokens[i - 1].lemma and words[1].conjunctive \
                and words[1].surface in ("て", "で"):
            continue                   # 待って待って: one request said twice (plan 272)
        if i >= 3 and tokens[i - 2].conjunctive and tokens[i - 2].surface in ("て", "で") \
                and tokens[i - 3].lemma == tokens[i - 1].lemma:
            continue                   # ...and its second て
        if comma and words[-1].pos == "particle" and words[-1].conjunctive and words[-1].surface in ("から", "ので", "し"):
            # 待って、すぐ行くから: a request and the reason given for
            # it, not two actions in a row -- and nothing in the letters
            # says which, so no key rather than a wrong one (plan 150).
            continue
        if any(u.pos in ("verb", "adjective", "auxiliary") for u in words):
            out.append((t.start, t.end))
    return out


# What a て before it gives the reason for (plan 272): 遅れてすみません,
# 手伝ってくれてありがとう -- 〜て（理由）'s own おそくなって、すみません.
_APOLOGY_HEADS = ("すみ", "すい", "ごめん", "申し訳", "もうしわけ", "ありがとう", "有難う", "有り難う")


def _thanks_or_apology(words) -> bool:
    if not words or not words[0].surface.startswith(_APOLOGY_HEADS):
        return False
    if words[0].surface in ("すみ", "すい"):
        # 済む's すみ before ません, never 墨, "ink": すみがつくえについた
        return words[0].pos == "verb" and len(words) > 1 and words[1].lemma == "ます"
    return True


def _reason_te_spans(tokens):
    """〜て（理由） where the clause after the て is an apology, a thanks
    or a feeling, which the て gives the reason for (plan 272): 遅れて
    すみません, 来てくれてありがとう, 天気がよくて、うれしいです. Elsewhere the
    letters do not say a reason from "and then", and 〜て（理由） is never
    guessed at."""
    out = []
    for i, t in enumerate(tokens):
        if i == 0 or not (t.conjunctive and t.surface in ("て", "で")):
            continue
        if tokens[i - 1].pos not in ("verb", "auxiliary", "adjective") and not _verb_suffix(tokens[i - 1]):
            continue
        words = [u for u in tokens[i + 1:i + 4] if u.pos != "symbol"]
        if _thanks_or_apology(words) or _a_feeling(tokens, i + 1) or _felt_so(tokens, i) or _a_verdict(words) or (
                _too_much(tokens, i) and any(
                    u.pos in ("verb", "adjective", "auxiliary") for u in tokens[i + 1:] if u.pos != "symbol")) \
                or _no_deed_after(tokens, i) or _a_cause_befalls(tokens, i):
            out.append((t.start, t.end))
    return out


def _a_cause_befalls(tokens, i: int) -> bool:
    """〜て（理由） where the て's clause is what a thing went through, or
    what one could do, and the clause after it what befell, which nobody
    chose (plan 306): 雨がふって、行きませんでした (the lesson's own), 電車が
    遅れて、間に合いませんでした, 借金がふえて、家を売らざるを得なかった,
    ゆっくり話せて、いい旅行になりました. Someone's deed before it is "and
    then", whatever follows (家に帰って、何も食べなかった), and so is a
    deed after it (電車が来て、乗りました), a second clause that says "and
    then" itself (目がさめて、それから眠れなかった), and the て of ては and
    ても."""
    if (tokens[i - 1].pos not in ("verb", "auxiliary") and not _verb_suffix(tokens[i - 1])) or _inside_a_phrase(tokens, i):
        return False
    k = i + 1
    while k < len(tokens) and tokens[k].pos == "symbol" and tokens[k].surface in _COMMAS:
        k += 1
    if k >= len(tokens) or tokens[k].pos == "particle" \
            or "".join(t.surface for t in tokens[k:k + 3]).startswith(_THEN):
        return False                    # (それから is それ + から to the tokenizer)
    subject = _what_went_through(tokens, i)
    if subject is None:
        return False
    # (A topic is the second clause's too: 王女は部屋に立てこもって出てこ
    # なかった is her own deed not done, and 月曜日は…開館して、午後からは
    # 休館となる sets one topic against another. What a thing became still
    # follows: 鉄の棒はさびてぼろぼろになった.)
    return _befalls(tokens, i, became_only=subject == "は")


# What says "and then" in the second clause itself (plan 306).
_THEN = ("それから", "そして", "その後", "そのあと", "あとで", "後で", "次に", "やがて")


def _what_went_through(tokens, i: int):
    """What says the verb before the て at tokens[i] is no one's deed: a
    potential ("can", 話せて), or a subject that is a thing and went
    through it (電車が遅れて, 借金がふえて, 法律が改正されて) -- the noun
    before the nearest が or は of its clause, a thing by its first gloss,
    with no other clause closing between it and the verb (稲が倒れたのを
    見て: 稲 is 倒れる's). Returns "can", "が" or "は", or None where a
    person, or a name the dictionary does not gloss, may have done it."""
    verb = tokens[i - 1]
    if verb.pos == "verb" and verb.start in {s for s, _e in _potential_spans(tokens)}:
        return "can"
    if verb.pos == "auxiliary" and verb.lemma not in ("れる", "られる"):
        return None
    k = i - 2 if verb.pos == "verb" else i - 3
    while k > 0:
        u = tokens[k]
        if u.pos == "symbol" or (u.pos == "particle" and u.conjunctive) or (
                u.pos in ("verb", "adjective", "auxiliary") and u.cform.startswith(("終止形", "連体形"))):
            return None                 # (...but on through 分からなくなって's 分から)
        if u.pos == "particle" and u.surface in ("が", "は") and tokens[k - 1].pos == "noun":
            if not _a_thing(tokens[k - 1]):
                return None
            if u.surface == "は" and _a_topic_after(tokens, i):
                return None
            return u.surface
        k -= 1
    return None


def _a_topic_after(tokens, i: int) -> bool:
    """Whether the clause after the て at tokens[i] sets a topic of its
    own (午後からは, 夜は): one topic against another."""
    for u in tokens[i + 1:]:
        if (u.pos == "symbol" and u.surface in _SENTENCE_ENDS) or (u.pos == "particle" and u.conjunctive):
            return False
        if u.pos == "particle" and u.surface == "は":
            return True
    return False


def _a_thing(w) -> bool:
    """Whether the noun `w` is a thing by its first gloss (電車 "train",
    借金 "debt", 雨): never a person, an animal the passive knows as a
    doer, or a word the dictionary does not gloss (a name)."""
    from study.morphology import _noun_meaning, kata_to_hira
    from study.reading_context import _PERSON_GLOSS

    if (w.surface in _DOERS and w.surface != "雨") or w.surface.endswith(("さん", "くん", "ちゃん", "様", "たち", "達")):
        return False
    meaning = _noun_meaning(w.surface, kata_to_hira(w.reading)) or ""
    first = re.split(r"[,;]", meaning, maxsplit=1)[0].strip().lower()
    return bool(first) and not _PERSON_GLOSS.search(first)


def _befalls(tokens, i: int, became_only: bool = False) -> bool:
    """Whether the clause after the て at tokens[i] closes on what befell
    rather than on a deed (plan 306): a deed not done (間に合いません
    でした, 行きませんでした), what one had to do (売らざるを得なかった),
    what it became (いい旅行になりました) -- its last predicate, with
    nothing after it but endings, before the sentence or the clause ends.
    Never a condition (寒くなると, 進めなければ), nor a question, an
    invitation, a wish or an order, which the lesson says the result
    never is (移りませんか)."""
    clause = []
    for k in range(i + 1, len(tokens)):
        u = tokens[k]
        if u.pos == "symbol" and u.surface in _SENTENCE_ENDS:
            break
        if u.pos == "particle" and u.conjunctive and not _te_owned(tokens, k):
            if u.surface in ("ば", "と", "ても", "でも", "ては", "では"):
                return False
            break                       # (...but on through a て a construction hangs off: 楽しみにしていた試合)
        clause.append(u)
    def _ending(k: int) -> bool:        # (中止になってしまった's しまう)
        return k >= 1 and clause[k - 1].pos == "particle" and clause[k - 1].conjunctive
    preds = [k for k, u in enumerate(clause) if u.pos in ("verb", "adjective") and not _ending(k)]
    if not preds:
        return False
    k = preds[-1]
    last, rest = clause[k], clause[k + 1:]
    if any(u.pos not in ("auxiliary", "particle") and not _ending(k + 1 + n) for n, u in enumerate(rest)):
        return False                    # (遅れて間に合わなかった人: said of the person)
    if any((u.pos == "particle" and u.surface == "か") or u.lemma == "たい"
           or u.cform.startswith(("仮定形", "意志推量形", "命令形")) for u in [last, *rest]):
        return False
    if last.lemma in ("成る", "なる") and k >= 1 and (clause[k - 1].surface in ("に", "と")
                                                    or clause[k - 1].pos == "adjective"):
        return True
    return not became_only and any(u.pos == "auxiliary" and u.lemma in ("ない", "ず", "ぬ") for u in rest)


# The nouns that make the clause before them a noun phrase: 登るのは,
# 済むことが (plan 306).
_NOMINALISERS = frozenset({"の", "ん", "こと", "事", "もの", "物"})


def _inside_a_phrase(tokens, i: int) -> bool:
    """Whether the て at tokens[i] is inside a noun phrase its clause
    closes, before the sentence says anything of it (plan 306): 子どもを
    連れて山に登るのは危ない, 費用をかけて家を取りこわさずに済むのはありがたい,
    都合に合わせて働けるという点は大きい -- the て joins 登る, 済む, 働ける,
    and 危ない, ありがたい, 大きい are said of the phrase. A comma after the
    て, or a subject of its own before the phrase closes, opens another
    clause (雨が降って、外で遊ぶ子どもは少ない)."""
    if i + 1 < len(tokens) and tokens[i + 1].pos == "symbol" and tokens[i + 1].surface in _COMMAS:
        return False
    for k in range(i + 2, len(tokens)):
        u, prev = tokens[k], tokens[k - 1]
        if u.pos == "symbol" or (u.pos == "particle" and (u.conjunctive or u.surface in ("が", "は"))):
            return False
        if prev.pos not in ("verb", "auxiliary", "adjective"):
            continue
        after = tokens[k + 1] if k + 1 < len(tokens) else None
        if u.surface in _NOMINALISERS and after is not None and after.pos == "particle" \
                and after.surface in ("は", "が", "を", "も", "に", "で"):
            return True
        if u.pos == "particle" and u.surface in ("と", "って") and after is not None \
                and after.lemma in ("言う", "いう") and _names_a_noun(tokens, k + 2):
            return True                 # (...働けるという(よい)点)
        if u.pos == "noun" and prev.pos in ("verb", "auxiliary") and prev.cform.startswith("連体形"):
            return True                 # (...or a noun it describes: 寒くなる日が多い)
    return False


def _names_a_noun(tokens, k: int) -> bool:
    """Whether tokens[k] is a noun, or an adjective describing the noun
    after it (よい点)."""
    if k < len(tokens) and tokens[k].pos == "adjective" and tokens[k].cform.startswith("連体形"):
        k += 1
    return k < len(tokens) and tokens[k].pos == "noun"


# The words a て takes as its own construction, never a clause after it:
# 食べてほしい, 来ていい, 知ってない (plan 272).
_TE_TAKES = frozenset({"欲しい", "ほしい", "良い", "いい", "よい", "宜しい", "よろしい", "無い", "ない"})
# ...and the frames a て opens with a word of its own, no point in the
# catalogue (plan 306): 言われて久しい, "it has long been said";
# 任せて差し支えない, 使ってかまわない, "it is all right to".
_TE_FRAMES = frozenset({"久しい", "差し支える", "差支える", "構う", "かまう"})


def _no_deed_after(tokens, i: int) -> bool:
    """Whether the clause after a verb's て at tokens[i] says no deed but
    a state that follows from it, which the て gives the reason for (plan
    272): 犬がほえてうるさい, 雨が降って寒かった, けがをして歩けない -- where
    a deed after it is "and then" (顔を洗って歯をみがく, 部屋に入って明るい
    電気をつけた). Its predicate is an adjective, or a potential said in
    the negative; never after a comma, where the て may be a request
    (ちょっと待って、高いよ)."""
    if tokens[i - 1].pos not in ("verb", "auxiliary") or tokens[i - 1].lemma in ("居る", "いる", "為る", "する") \
            and tokens[i - 1].auxiliary_use:
        return False
    clause = []
    for u in tokens[i + 1:]:
        if u.pos == "symbol" or (u.pos == "particle" and u.conjunctive):
            break
        clause.append(u)
    if not clause or clause[0].lemma in _TE_TAKES or clause[0].surface in _TE_TAKES or clause[0].lemma in _TE_FRAMES:
        return False
    if _inside_a_phrase(tokens, i):
        return False                   # 子どもを連れて山に登るのは危ない: said of the climb (plan 306)
    content = [k for k, u in enumerate(clause) if u.pos in ("verb", "adjective", "noun", "pronoun", "adverb")]
    if not content:
        return False
    last = clause[content[-1]]
    rest = clause[content[-1] + 1:]
    if last.pos == "adjective" and last.lemma not in _TE_TAKES and not last.cform.startswith("連体形") \
            and all(u.pos in ("auxiliary", "particle") for u in rest):
        return True
    potentials = {s for s, _e in _potential_spans(tokens)}
    return (last.pos == "verb" and last.start in potentials and bool(rest)
            and rest[0].lemma in ("ない", "無い", "ぬ", "ず", "ん"))


# What one says of a thing done: Lにして正解でした, 来てよかった (plan 272).
_VERDICTS = frozenset({"正解", "大正解", "失敗", "大失敗", "損", "得", "後悔", "正しかっ", "間違い"})


def _a_verdict(words) -> bool:
    """Whether `words`, what follows a て, open on a verdict on the deed:
    正解, 失敗, よかった, 助かった."""
    if not words:
        return False
    w = words[0]
    return w.surface in _VERDICTS or (w.lemma in ("良い", "いい", "よい") and len(words) > 1 and words[1].lemma == "た")


def _felt_so(tokens, i: int) -> bool:
    """Whether the て at tokens[i] closes a feeling that what follows
    does because of it: 嬉しくて泣いた, 怖くて動けない -- a verb after it,
    never a second adjective, which 〜くて／〜で lists (嬉しくて楽しい)."""
    prev = tokens[i - 1]
    if not (prev.pos == "adjective" and prev.lemma in _FEELINGS and prev.surface.endswith("く")):
        return False
    k = i + 1
    while k < len(tokens) and tokens[k].pos == "symbol" and tokens[k].surface in _COMMAS:
        k += 1
    return k < len(tokens) and tokens[k].pos == "verb"


# What a clause feels, which the て before it gives the reason for (plan
# 272): 天気がよくて、うれしいです, 会えてうれしい, おそくなって困りました.
_FEELINGS = frozenset({"嬉しい", "悲しい", "寂しい", "残念", "心配", "安心", "困る", "恥ずかしい",
                       "申し訳無い", "助かる", "驚く", "びっくり", "怖い", "嫌", "辛い", "悔しい",
                       "ほっと", "感動", "がっかり"})
_DEGREE = frozenset({"とても", "本当", "本当に", "すごく", "凄く", "大変", "非常に", "ちょっと", "少し", "とっても"})


def _a_feeling(tokens, k: int) -> bool:
    """Whether the clause from tokens[k] is a feeling said of what came
    before -- its first word a feeling (a degree word before it aside),
    and the clause's predicate, never an adverb of a verb after it (家に
    帰って、楽しく遊んだ is "and then")."""
    while k < len(tokens) and tokens[k].pos == "symbol" and tokens[k].surface in _COMMAS:
        k += 1
    if k < len(tokens) and (tokens[k].lemma in _DEGREE or tokens[k].surface in _DEGREE):
        k += 1
        if k < len(tokens) and tokens[k].surface == "に" and tokens[k - 1].surface == "本当":
            k += 1
    if k >= len(tokens) or tokens[k].lemma not in _FEELINGS:
        return False
    nxt = tokens[k + 1] if k + 1 < len(tokens) else None
    if nxt is None or nxt.pos in ("symbol", "auxiliary", "particle"):
        return True
    return nxt.pos == "verb" and (nxt.lemma in ("為る", "する") or (       # 心配した, ほっとした
        nxt.lemma in ("成る", "なる") and tokens[k].pos == "adjective"))  # 数字を見てこわくなった (plan 306)


def _too_much(tokens, i: int) -> bool:
    """Whether the て at tokens[i] is 〜すぎる's, whose excess is the
    reason for what follows (plan 272): 食べすぎて、お腹が痛い, 尊すぎて
    今日も生きられる."""
    prev = tokens[i - 1]
    return (prev.lemma in ("過ぎる", "すぎる") and prev.pos == "verb" and prev.auxiliary_use
            and i >= 2 and tokens[i - 2].pos in ("verb", "adjective", "auxiliary", "other"))


def _na_adjective_sa_spans(tokens):
    """〜さ on a な-adjective, which its structure line names after the い
    one and its lessons never show (plan 272): 大変さ, 便利さ, 豊かさ."""
    # (...and on an adjective in ない the tokenizer cuts as a verb and the
    # negative's stem: 物足りなさ, つまらなさ, plan 314)
    return [(t.start, t.end) for i, t in enumerate(tokens)
            if i > 0 and t.surface == "さ" and t.pos == "suffix"
            and (tokens[i - 1].pos == "other" or (tokens[i - 1].pos == "noun" and tokens[i - 1].adjectival)
                 or (tokens[i - 1].pos == "auxiliary" and tokens[i - 1].lemma == "ない"
                     and tokens[i - 1].cform.startswith("語幹")))]


# The nouns a clause closes on without being described by it: 黙って
# いればいいものを, 聞けばいいことだ (plan 272).
_FORMAL_NOUNS = frozenset({"もの", "もん", "こと", "の", "ところ", "わけ", "はず"})


def _should_spans(tokens):
    """〜といい／〜たらいい／〜ばいい on an い-adjective's ば, which its
    lessons never show (plan 272): 高ければいい, 安ければよい -- いい or よい
    then, never one that describes a noun (思えばよいきっかけ)."""
    out = []
    for i in range(1, len(tokens) - 1):
        ba, good = tokens[i], tokens[i + 1]
        if not (ba.pos == "particle" and ba.surface == "ば" and tokens[i - 1].pos == "adjective"
                and good.pos == "adjective" and good.lemma in ("良い", "いい", "よい")):
            continue
        after = tokens[i + 2] if i + 2 < len(tokens) else None
        if after is not None and after.pos in ("noun", "pronoun") and after.surface not in _FORMAL_NOUNS:
            continue
        out.append((ba.start, good.end))
    return out


def _after_doing_spans(tokens):
    """〜上で where its noun cannot be "above" (plan 272): after a verb
    (よく考えた上で, 確認したうえで, 漢字をおぼえる上で) or after ご／お + a noun and の
    (ご確認のうえ, ご了承の上) -- its で dropped before a comma as business
    writing drops it. 机の上で is the noun 上, "on top"; 決めた上は and
    安い上に are their own points."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface not in ("上", "うえ") or t.pos != "noun" or i == 0:
            continue
        prev = tokens[i - 1]
        nxt = tokens[i + 1] if i + 1 < len(tokens) else None
        after_past = (prev.pos == "auxiliary" and prev.lemma == "た") or (
            # (a verb is never "on top": 漢字をおぼえる上で, in learning
            # them -- with its で, since お金がかかるうえ、 is 〜上に's
            # "besides", its に dropped)
            prev.pos == "verb" and _form_head(prev.cform) in ("連体形", "終止形")
            and nxt is not None and nxt.surface == "で")
        after_polite = (prev.pos == "particle" and prev.surface == "の" and i >= 3
                        and tokens[i - 2].pos == "noun" and tokens[i - 3].pos == "prefix"
                        and tokens[i - 3].surface in ("ご", "御", "お"))
        # (...or after a する-noun and の before a comma, as notices write it:
        # マナーモードに設定のうえ、, plan 272)
        after_polite = after_polite or (prev.pos == "particle" and prev.surface == "の" and i >= 2
                                        and tokens[i - 2].pos == "noun" and _suru_noun(tokens[i - 2].lemma)
                                        and nxt is not None and ((nxt.pos == "symbol" and nxt.surface in _COMMAS)
                                                                 # (確認の上で, its lesson's own, plan 272)
                                                                 or (nxt.surface == "で" and nxt.pos == "particle")))
        if not (after_past or after_polite):
            continue
        if nxt is not None and nxt.surface == "で" and nxt.pos in ("particle", "auxiliary"):
            out.append((t.start, nxt.end))
        elif nxt is not None and ((nxt.pos == "symbol" and nxt.surface in _COMMAS) or nxt.pos == "verb"
                                  # (ご記入のうえ提出してください: a deed and its する, plan 272)
                                  or (after_polite and nxt.pos == "noun" and _suru_noun(nxt.lemma))):
            out.append((t.start, t.end))
    return out


def _besides_spans(tokens):
    """〜上に where its noun cannot be "above" (plan 272): after a clause
    in the plain form -- an adjective (安いうえに), a verb or its た (道に
    迷った上に), a な-adjective's な (便利な上に) -- or with its に dropped
    before a comma (お金がかかるうえ、). 山の上に is the noun 上, "on top",
    and nothing in the letters tells it from 〜上に after の, so that one
    is never guessed at."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface not in ("上", "うえ") or t.pos != "noun" or i < 1:
            continue
        prev = tokens[i - 1]
        nxt = tokens[i + 1] if i + 1 < len(tokens) else None
        if nxt is None:
            continue
        plain = (prev.pos in ("adjective", "verb") and _form_head(prev.cform) in ("連体形", "終止形")) or (
            prev.pos == "auxiliary" and prev.lemma in ("た", "ない", "無い") and _form_head(prev.cform) in ("連体形", "終止形")) or (
            prev.surface == "な" and prev.pos == "auxiliary" and i >= 2 and tokens[i - 2].pos in ("noun", "adjectival"))
        if not plain:
            continue
        if nxt.surface == "に" and nxt.pos == "particle":
            out.append((t.start, nxt.end))
        elif nxt.pos == "symbol" and nxt.surface in _COMMAS and prev.pos != "auxiliary":
            out.append((t.start, t.end))           # (かかるうえ、: its に dropped -- never 迷った上、, 〜上で's)
    return out


def _so_that_spans(tokens):
    """〜ように with its に dropped before a comma, as notices and polite
    speech drop it (plan 272): お忘れ物のないよう、, 聞こえるよう、 -- after
    a verb or ない in the plain form; ますよう is 〜ますように's or a
    request's."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface != "よう" or i == 0 or i + 1 >= len(tokens):
            continue
        nxt, prev = tokens[i + 1], tokens[i - 1]
        if not (nxt.pos == "symbol" and nxt.surface in _COMMAS) and not (
                # (お乗り遅れのないようご注意ください: before the request, plan 272)
                nxt.pos == "prefix" and nxt.surface in ("ご", "お", "御")
                and any(u.lemma in ("下さる", "くださる", "願う") for u in tokens[i + 2:i + 5])) and not (
                # (ダマにならないよう泡立て器で混ぜる: before the doing, as a
                # recipe writes it -- a verb of saying is 〜ように言う's)
                prev.lemma == "ない" and nxt.pos in ("noun", "verb", "adverb")
                and nxt.lemma not in _SAYING and nxt.surface not in _SAYING):
            continue
        if (prev.pos == "verb" and _form_head(prev.cform) in ("連体形", "終止形")) or (
                prev.lemma == "ない" and prev.pos in ("auxiliary", "adjective")
                and _form_head(prev.cform) in ("連体形", "終止形")) or (
                prev.pos == "adjective" and prev.lemma in ("無い", "ない")):
            out.append((t.start, t.end))
    return out


def _ask_to_spans(tokens):
    """〜ように言う where what is said is asked or told, its に dropped as
    polite writing drops it (plan 272): ご査収くださいますようお願い申し上げ
    ます, 来るように頼んだ -- the structure line names 頼む, and お願いする
    is 頼む said humbly."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface != "よう" or i == 0:
            continue
        k = i + 1
        if k < len(tokens) and tokens[k].surface == "に" and tokens[k].pos in ("particle", "auxiliary"):
            k += 1
        if k >= len(tokens):
            continue
        u = tokens[k]
        if u.pos == "prefix" and u.surface == "お" and k + 1 < len(tokens):
            u = tokens[k + 1]
        if u.lemma in _INSTRUCTING or u.surface.startswith("願い"):
            out.append((t.start, tokens[k - 1].end if k > i + 1 else t.end))
    return out


# What tells someone to do something (plan 306): 全員に残るように命じた,
# 医者にやめるように注意された, 早く来るように求める -- 〜ように言う's
# instruction, as 頼む's is.
_INSTRUCTING = frozenset({"願う", "頼む", "言う", "伝える", "命じる", "命ずる", "求める", "勧める", "注意", "指示",
                          "合図", "呼びかける", "言い聞かせる", "要求", "要請", "依頼", "忠告", "促す"})


def _so_much_spans(tokens):
    """〜あまり, "so much that", after a verb's plain form or a noun and の
    (追い求めるあまり, 心配のあまり, 悲しさのあまり, 急いだあまり), where
    あまり cannot be the adverb "not very", which stands before its
    predicate (plan 272), and あまりの + a noun + に, "such … that"
    (あまりの痛さに). Not あまりに, "too", nor the leftovers a case
    particle follows (残ったあまりを)."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface not in ("あまり", "余り"):
            continue
        prev = tokens[i - 1] if i else None
        nxt = tokens[i + 1] if i + 1 < len(tokens) else None
        if nxt is not None and nxt.surface == "の" and i + 3 < len(tokens) and (
                _so_much_noun(tokens, i + 2)) and tokens[_so_much_noun(tokens, i + 2)].surface in ("に", "で"):
            # あまりの痛さに, あまりの暑さで: such pain that. (Its noun
            # keeps its own point: 痛さ is 〜さ's.)
            out.append((t.start, nxt.end))
            continue
        if prev is None or (nxt is not None and nxt.pos == "particle"):
            continue
        if (prev.pos == "verb" and _form_head(prev.cform) in ("連体形", "終止形")) or (
                prev.pos == "auxiliary" and prev.lemma == "た") or (
                prev.pos == "particle" and prev.surface == "の" and i >= 2
                and tokens[i - 2].pos in ("noun", "suffix")):
            # (...a noun, or one an adjective makes: 悲しさのあまり)
            out.append((t.start, t.end))
    return out


# What 〜にして follows (plan 272): a stage reached -- an age, the nth
# time -- or a single moment, as its steps list them.
_IN_A_MOMENT = frozenset({"一瞬", "一夜", "一日", "瞬時", "一朝", "一挙"})
# The settings 〜にあって places one in, which its steps name (状況, 時代,
# 立場) -- never a place a thing is found at (外にあって).
_SETTINGS = frozenset({"状況", "時代", "時期", "立場", "現代", "不況", "環境", "状態", "社会", "局面", "情勢", "苦境",
                       "逆境", "危機", "困難", "混乱", "戦時", "世", "地位", "境遇", "現在", "今日", "時世", "最中", "渦中",
                       "病床", "獄中", "異国", "日々", "日常", "毎日", "生活", "人生"})


def _noun_ni_su_te(tokens, i: int) -> bool:
    """Whether tokens[i:i + 4] is a noun's に + する's し + て."""
    return (i + 3 < len(tokens) and tokens[i + 1].surface == "に" and tokens[i + 1].pos == "particle"
            and tokens[i + 2].pos == "verb" and tokens[i + 2].lemma in ("為る", "する") and tokens[i + 2].surface == "し"
            and tokens[i + 3].surface == "て" and tokens[i + 3].pos == "particle")


def _at_the_stage_spans(tokens):
    """〜にして where its steps put it (plan 272), read by what stands
    before it, since its letters are にする's too (二十度にして, メモに
    して): an age (百歳にして), the nth time (三度目にして), a single
    moment (一瞬にして), or one thing that is at once another, before
    でもある (母にして、すぐれた教師でもある)."""
    out = []
    for i, t in enumerate(tokens):
        if t.pos not in ("noun", "suffix") or not _noun_ni_su_te(tokens, i):
            continue
        # (...or the head of a stage the nth one names: 三度目の挑戦にして)
        nth = i >= 2 and tokens[i - 1].surface == "の" and tokens[i - 2].surface.endswith("目")
        stage = (t.surface in ("歳", "才") or t.surface.endswith(("歳", "目")) or t.lemma in _IN_A_MOMENT
                 or t.surface in _IN_A_MOMENT or nth)
        # (...in the same sentence: a passage's later でもある says nothing of
        # this one's にして, plan 272)
        end = _sentence_end(tokens, i)
        both = not stage and any(
            u.pos in ("auxiliary", "particle") and u.surface == "で" and k + 2 < end
            and tokens[k + 1].surface == "も" and tokens[k + 2].lemma in ("有る", "ある")
            for k, u in enumerate(tokens[:end]) if k > i + 3)
        after = tokens[i + 4] if i + 4 < len(tokens) else None
        if after is not None and after.pos == "verb" and (after.lemma in _AUX_AFTER_TE | {"置く", "おく"}
                                                          or after.surface in _AUX_AFTER_TE):
            continue                    # (ままにしておく: にする and 〜ておく)
        if stage or (both and t.pos == "noun"):
            out.append((tokens[i + 1].start, tokens[i + 3].end))
    return out


def _placed_in_spans(tokens):
    """〜にあって where its steps put it (plan 272): a setting -- 状況,
    時代, 立場, a 〜期 -- and に + ある's あっ + て, also before も or は
    (困難な時代にあっても). Never a place a thing is at (おふろは外にあっ
    て), which its letters also spell."""
    out = []
    for i in range(len(tokens) - 3):
        t, ni, aru, te = tokens[i:i + 4]
        if not (ni.surface == "に" and ni.pos == "particle" and aru.pos == "verb" and aru.lemma in ("有る", "ある")
                and aru.surface == "あっ" and te.surface == "て" and te.pos == "particle"):
            continue
        # (...or the midst of one: 混乱の中にあって, 不況のまっただ中にあって
        # -- never 箱の中, a place)
        midst = t.surface.endswith("中") and i >= 2 and tokens[i - 1].surface in ("の", "真", "まっ") and any(
            u.lemma in _SETTINGS or u.surface in _SETTINGS for u in tokens[max(0, i - 3):i - 1])
        if midst or t.lemma in _SETTINGS or t.surface in _SETTINGS or (
                t.pos in ("noun", "suffix") and t.surface.endswith(("期", "時代", "下"))):
            out.append((ni.start, te.end))
    return out


def _you(t) -> bool:
    """Whether t is the noun よう, "the way things look", in kana or in 様
    (plan 335: 雪の様に白い)."""
    return t.lemma in ("様", "よう") and (
        t.surface == "よう" or (t.surface == "様" and morphology.kata_to_hira(t.reading) == "よう"))


def _likeness_spans(tokens):
    """〜ような before a verb or an adjective, ように, as its first step
    teaches it (plan 272): 母のように話す, 魚のようにおよぐ, 嘘のように晴れた
    -- a noun, の, then よう and the に of its adverbial form. Never the
    ように of an aim after a verb (聞こえるように), 〜ように's own."""
    out = []
    for i in range(1, len(tokens) - 1):
        t, ni = tokens[i], tokens[i + 1]
        if not (_you(t) and tokens[i - 1].surface == "の"
                and tokens[i - 1].pos == "particle" and ni.surface == "に"):
            continue
        if i >= 2 and tokens[i - 2].pos in ("noun", "pronoun", "suffix"):
            out.append((t.start, ni.end))
    return out


def _the_moment_spans(tokens):
    """〜たとたんに with its に dropped, as writing drops it before a
    comma (plan 272): 明かりが見えたとたん、 -- the た form and とたん."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface not in ("とたん", "途端") or i == 0:
            continue
        prev = tokens[i - 1]
        if prev.pos == "auxiliary" and prev.lemma == "た":
            nxt = tokens[i + 1] if i + 1 < len(tokens) else None
            end = nxt.end if nxt is not None and nxt.surface == "に" and nxt.pos == "particle" else t.end
            out.append((prev.start, end))
    return out


def _risk_spans(tokens):
    """〜おそれがある as a notice writes it, its が dropped (落石のおそれ
    あり), or 恐れ in kanji (plan 272): after の or a clause, おそれ and
    ある."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface not in ("おそれ", "恐れ", "虞") or t.pos != "noun" or i == 0:
            continue
        prev = tokens[i - 1]
        if not (prev.surface == "の" and prev.pos == "particle") and not (
                prev.pos in ("verb", "auxiliary") and _form_head(prev.cform) in ("連体形", "終止形")):
            continue
        j = i + 1
        if j < len(tokens) and tokens[j].pos == "particle" and tokens[j].surface in ("が", "も"):
            j += 1
        if j < len(tokens) and tokens[j].lemma in ("有る", "ある", "有り"):
            out.append((t.start, tokens[j].end))
    return out


def _settled_to_be_spans(tokens):
    """〜ことになる as formal writing puts it, こととなる (plan 272):
    退職することとなりました -- after a clause, こと, と and なる."""
    out = []
    for i in range(1, len(tokens) - 2):
        t, to, naru = tokens[i:i + 3]
        if (t.surface in ("こと", "事") and to.surface == "と" and to.pos == "particle"
                and naru.lemma in ("成る", "なる") and tokens[i - 1].pos in ("verb", "auxiliary")
                and _form_head(tokens[i - 1].cform) in ("連体形", "終止形")):
            out.append((t.start, naru.end))
    return out


def _not_even_one_spans(tokens):
    """〜一つ〜ない with the negative its lessons write ず or せず (plan
    272): 嫌な顔ひとつせず, 文句一つ言わずに -- a noun, 一つ, and the
    negative that closes its clause."""
    out = []
    for i, t in enumerate(tokens):
        # (何一つ, 誰一人's 何: a pronoun before it too -- 何一つ文句を言わず
        # に, 何ひとつ不自由なく, plan 306)
        if i == 0 or tokens[i - 1].pos not in ("noun", "suffix", "pronoun"):
            continue
        last = i
        if t.surface in ("ひと", "一") and i + 1 < len(tokens) and tokens[i + 1].surface == "つ":
            last = i + 1                   # (ひと + つ, as the tokenizer cuts ひとつ before せず)
        elif t.surface not in ("一つ", "ひとつ", "１つ", "1つ"):
            continue
        for k in range(last + 1, min(len(tokens), last + 5)):
            u = tokens[k]
            if u.pos == "symbol":
                break
            if (u.pos == "auxiliary" and u.lemma in ("ない", "ず", "ぬ")) or (u.lemma in ("無い",) and u.pos == "adjective") \
                    or u.surface == "せず":
                out.append(((t.start, tokens[last].end), (u.start, u.end)))
                break
    return out


def _blank_although_spans(tokens):
    """〜ものの before a comma, after a predicate or a blank (plan 306):
    大学は出たものの、 and ダイエットを＿＿＿ものの、三日でやめた -- the
    blank holds the verb, and もの + の before a comma can be nothing else."""
    out = []
    for i in range(1, len(tokens) - 2):
        before = tokens[i - 1]
        if (before.surface.startswith("＿") or before.pos in ("verb", "adjective", "auxiliary")) \
                and tokens[i].surface == "もの" and tokens[i + 1].surface == "の" and tokens[i + 2].surface in _COMMAS:
            out.append((tokens[i].start, tokens[i + 1].end))
    return out


def _although_spans(tokens):
    """〜ながらも with its も dropped (plan 272): after a state -- ある,
    an adjective -- ながら is "although", never two actions at once:
    責任ある立場にありながら, 狭いながら楽しい我が家."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface != "ながら" or t.pos != "particle" or i == 0:
            continue
        prev = tokens[i - 1]
        if prev.lemma in ("有る", "ある") or (prev.pos == "adjective" and _form_head(prev.cform) in ("連体形", "終止形")):
            nxt = tokens[i + 1] if i + 1 < len(tokens) else None
            end = nxt.end if nxt is not None and nxt.surface == "も" and nxt.pos == "particle" else t.end
            out.append((t.start, end))
    return out


def _regardless_spans(tokens):
    """〜いかんによらず written with にかかわらず, as its steps allow (plan
    272): 理由のいかんにかかわらず -- いかん, に and the verb's negative."""
    out = []
    for i in range(len(tokens) - 3):
        t, ni, verb, neg = tokens[i:i + 4]
        if (t.surface in ("いかん", "如何") and ni.surface == "に" and verb.lemma in ("関わる", "拘わる", "依る", "因る", "寄る")
                and verb.cform.startswith("未然形") and neg.lemma in ("ず", "ない")):
            # (in two pieces, so 〜にかかわらず, which the sentence says too,
            # is read beside it)
            out.append(((t.start, t.end), (ni.start, neg.end)))
    return out


def _take_care_spans(tokens):
    """お気をつけください, お〜ください on the idiom 気をつける (plan 272):
    お, its 気を, and つけください."""
    out = []
    for i in range(len(tokens) - 2):
        o = tokens[i]
        if o.surface != "お" or o.pos != "prefix":
            continue
        if tokens[i + 1].lemma == "気を付ける" and tokens[i + 2].lemma in ("下さる", "くださる"):
            # (気をつけ joined as the deck's idiom)
            out.append(((o.start, o.end), (tokens[i + 1].start, tokens[i + 2].end)))
        elif i + 4 < len(tokens):
            ki, wo, tsuke, kudasai = tokens[i + 1:i + 5]
            if (ki.surface == "気" and wo.surface == "を" and tsuke.lemma in ("付ける", "つける", "着ける")
                    and kudasai.lemma in ("下さる", "くださる")):
                out.append(((o.start, o.end), (tsuke.start, kudasai.end)))
    return out


def _suggest_spans(tokens):
    """〜たらどうですか said short, as speech says it (plan 272): たら that
    closes what is said (少し気分を変えたら。), or before どう, いかが
    with nothing but a question after them (行ってみたらどう？). Its
    lessons write どうですか whole."""
    out = []
    for i, t in enumerate(tokens):
        if not (t.pos == "auxiliary" and t.lemma == "た" and t.surface in ("たら", "だら") and i > 0
                and tokens[i - 1].pos in ("verb", "auxiliary")):
            continue
        nxt = tokens[i + 1] if i + 1 < len(tokens) else None
        if nxt is not None and nxt.pos == "symbol" and nxt.surface in ("。", "？", "?", "！", "!"):
            # (Its mark says so: a lyric's line left on たら is an "if",
            # ぴょんと跳ねたら.)
            out.append((t.start, t.end))
        elif nxt is not None and nxt.surface in ("どう", "いかが", "如何") and all(
                u.pos in ("symbol", "particle") or _is_copula(u) or u.lemma == "です"
                for u in tokens[i + 2:i + 5]):
            out.append((t.start, nxt.end))
    return out


# The spans of time 〜ぶり counts (plan 272): 三年ぶりの公演, 十日ぶりだ.
_SPANS_OF_TIME = frozenset({"年", "月", "か月", "カ月", "ヶ月", "ヵ月", "週間", "日", "時間", "分", "年間", "日間"})
# (...and a span spelled whole, 半年, 一晩, 数日: by its last letter)
_SPAN_ENDS = ("年", "月", "日", "週", "間", "分", "秒", "晩", "夜")


def _since_a_noun_spans(tokens):
    """〜てからというもの after a noun and its から (plan 306): あの事故から
    というもの, "ever since that accident", the point's own example --
    から + と + いう + もの after a noun, as after a て form."""
    out = []
    for i, t in enumerate(tokens[:-3]):
        if t.surface == "から" and t.pos == "particle" and i > 0 and tokens[i - 1].pos in ("noun", "pronoun", "suffix") \
                and tokens[i + 1].surface == "と" and tokens[i + 2].lemma == "言う" \
                and tokens[i + 2].cform.startswith(("連体形", "終止形")) and tokens[i + 3].surface in ("もの", "物"):
            out.append((t.start, tokens[i + 3].end))
    return out


def _after_so_long_spans(tokens):
    """〜ぶりに with its に said otherwise (plan 272): 三年ぶりの公演, "the
    first performance in three years", 十日ぶりだ -- ぶり after a span of
    time, never 話しぶり, "a way of talking"."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface != "ぶり" or t.pos != "suffix" or i == 0 or not (
                tokens[i - 1].surface in _SPANS_OF_TIME
                or (tokens[i - 1].pos == "noun" and tokens[i - 1].surface.endswith(_SPAN_ENDS))):
            continue
        nxt = tokens[i + 1] if i + 1 < len(tokens) else None
        if nxt is not None and (nxt.surface == "の" or _is_copula(nxt)):
            out.append((t.start, t.end))
    return out


# The nouns a spoken って names or sums up as という does (plan 272):
# 行かないってこと, 田中って人, どういう意味 -- never one a topic って goes
# on to say something of (これって本？).
_SAID_NOUNS = frozenset({"こと", "事", "話", "意味", "感じ", "名前", "噂", "言葉", "人", "わけ", "訳"})


def _sound_toiu_spans(tokens):
    """〜という after a sound or a cry set off by its mark (plan 272):
    バーン！という音, 「ギャー」という声 -- and という said って before the
    noun it names: 行かないってこと, せいってことにしとく."""
    out = []
    for i in range(1, len(tokens) - 1):
        t, prev, nxt = tokens[i], tokens[i - 1], tokens[i + 1]
        if (t.surface == "って" and t.pos == "particle" and prev.pos != "symbol" and nxt.pos == "noun"
                and nxt.surface in _SAID_NOUNS and nxt.start == t.end
                and (i + 2 >= len(tokens) or tokens[i + 2].pos in ("particle", "auxiliary", "symbol"))):
            out.append((t.start, t.end))
            continue
        if (t.surface == "と" and t.pos == "particle" and prev.pos == "symbol" and prev.surface in ("！", "!", "」", "』")
                and nxt.lemma in ("言う", "いう") and nxt.surface in ("いう", "言う") and i + 2 < len(tokens)
                and tokens[i + 2].pos in ("noun", "prefix")):
            out.append((t.start, nxt.end))
    return out


def _so_much_noun(tokens, k: int) -> int:
    """Where the noun that あまりの describes, starting at tokens[k], ends:
    the index of what follows it (痛さ is an adjective and さ), or 0."""
    if k >= len(tokens):
        return 0
    if tokens[k].pos == "noun" and k + 1 < len(tokens):
        return k + 1
    if tokens[k].pos == "adjective" and k + 2 < len(tokens) and tokens[k + 1].surface == "さ" \
            and tokens[k + 1].pos == "suffix":
        return k + 2
    return 0


def _te_wa_iru_spans(tokens):
    """〜ています with は or も inside it, its negative stressed: 見失っては
    いない, 決まってはおりません, 忘れてもいない (plan 272). Its lessons never
    put a particle there."""
    out = []
    for i in range(1, len(tokens) - 2):
        te, wa, iru = tokens[i], tokens[i + 1], tokens[i + 2]
        if (te.conjunctive and te.surface in ("て", "で") and tokens[i - 1].pos in ("verb", "auxiliary")
                and wa.pos == "particle" and wa.surface in ("は", "も")
                and iru.pos == "verb" and iru.lemma in ("居る", "いる", "おる")):
            out.append(((te.start, te.end), (iru.start, iru.end)))
    return out


def _na_adjective_te_spans(tokens):
    """The で of a な-adjective's て form, 〜くて／〜で's second half, which
    no lesson shows (all four are い-adjectives) and the structure line
    names after its slash (plan 272): この部屋は静かで、きれいです, 元気で、
    仕事も. Only the で that joins: never ではない, でもない, である, でござる."""
    out = []
    for i in range(1, len(tokens)):
        t, prev = tokens[i], tokens[i - 1]
        nxt = tokens[i + 1] if i + 1 < len(tokens) else None
        if t.conjunctive and t.surface == "て" and prev.pos == "auxiliary" and prev.ctype.startswith("助動詞-タイ") \
                and _ku_form(prev):
            # (...and たい's く form, which conjugates as an い-adjective does:
            # 会いたくて来た, "came wanting to see you" -- no lesson writes it
            # either, and no 〜てくる, plan 314; ending what is said,
            # 時間を確認したくて。 trails off on why, and stays so)
            # (a line of a song that stops on it, 会いたくて, has no mark to say
            # it trails off: the clause goes on in the next line, plan 335)
            if nxt is None or (nxt.surface not in ("は", "も") and not _sentence_final(tokens, i)):
                out.append((prev.end - 1, t.end))
            continue
        # (...and a state said twice over, before the quality it joins: 麺は
        # もちもちで美味しい, which UniDic reads a noun and a particle, plan 272)
        doubled = (t.surface == "で" and t.pos == "particle" and prev.pos in ("noun", "adverb")
                   and len(prev.surface) == 4 and prev.surface[:2] == prev.surface[2:]
                   and nxt is not None and (nxt.pos == "adjective" or (
                       nxt.surface in _COMMAS and i + 2 < len(tokens) and tokens[i + 2].pos == "adjective")))
        if not doubled and not (t.surface == "で" and t.pos == "auxiliary" and t.lemma == "だ"
                                and (prev.pos == "other" or (prev.pos == "noun" and prev.adjectival))):
            # (A noun UniDic marks a な-adjective too counts: 残酷で, 楽で.)
            continue
        if nxt is None or nxt.surface in ("は", "も") or nxt.lemma in ("有る", "ある", "無い", "ない", "御座る",
                                                                 "ござる", "いらっしゃる"):
            continue
        out.append((t.start, t.end))
    return out


def _but_spans(tokens):
    """が, "but", after a plain clause (plan 272): 怪我しているが、最後まで
    走った, 高いが、おいしい. 〜が（逆接）'s lessons are all polite
    (高いですが), and its structure line says any clause; UniDic files this
    が a conjunctive particle, the subject's が a case particle (雨が降る,
    小さいがゆえに)."""
    # (...and after a suffix that inflects, which ends its clause as a verb
    # or an adjective does: 苦くて飲みづらいが、咳によく効く, plan 314)
    return [(t.start, t.end) for i, t in enumerate(tokens)
            if i > 0 and t.pos == "particle" and t.surface == "が" and t.conjunctive
            and (tokens[i - 1].pos in ("verb", "adjective", "auxiliary")
                 or (tokens[i - 1].pos == "suffix" and bool(tokens[i - 1].ctype)))
            and not _insists(tokens, i)]


def _insists(tokens, i: int) -> bool:
    """Whether the が at tokens[i] closes its sentence after だろう on an
    exclamation, which insists rather than turns (plan 272): 見りゃ分かる
    だろうが！, "anyone can see that!". Before a full stop it is "though":
    普通は言わないだろうが。"""
    return (tokens[i - 1].surface in ("だろう", "だろ", "でしょう", "でしょ")
            and i + 1 < len(tokens) and tokens[i + 1].surface in ("！", "!"))


def _only_after_verb_spans(tokens):
    """だけ, "only, just", after a verb or an ending (plan 272): 謝るだけ
    ではすまない, 少し走っただけで. 〜だけ's lessons put it after a noun."""
    # (...or an adjective's: 何もないだけだ, "there is just nothing", 高いだけ
    # で, plan 314)
    return [(t.start, t.end) for i, t in enumerate(tokens)
            if t.pos == "particle" and t.surface == "だけ" and (_after_a_plain_form(tokens, i) or (
                i > 0 and tokens[i - 1].pos == "adjective" and _form_head(tokens[i - 1].cform) in ("終止形", "連体形")))]


def _subject_no_spans(tokens):
    """〜の（主語）: the の that stands for が in a clause describing the noun
    after it (plan 335): 私の知らない人, 母の作った料理, 雨の降る日 -- the
    clause's own subject, a plain verb, then the noun. subject_no says which
    の it is, which the breakdown's gloss reads too."""
    return [(t.start, t.end) for t in tokens
            if t.pos == "particle" and t.surface == "の" and subject_no(tokens, t.start)]


# それほど, これほど, あれほど, さほど: "that much", one word to the tokenizer
# where ほど is no particle of its own (plan 335).
_THAT_MUCH = frozenset({"それほど", "それ程", "さほど", "さ程", "これほど", "これ程", "あれほど", "あれ程"})


def _that_much_spans(tokens):
    """〜ほど〜ない said with a word that holds the ほど (plan 335): それほど
    高くない, "not that expensive", さほど難しくない -- the word and the negative
    that closes its clause."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface not in _THAT_MUCH and not (t.surface in ("これ", "それ", "あれ") and i + 1 < len(tokens)
                                                  and tokens[i + 1].surface == "ほど"):
            continue
        end = t.end if t.surface in _THAT_MUCH else tokens[i + 1].end
        negative = _closing_negative(tokens, end)
        if negative is not None:
            out.append(((t.start, end), (negative.start, negative.end)))
    return out


# What a clause may end on after its negative: the past, the copula, a question
# or a softener (高くなかったです, 高くないよ).
_AFTER_A_NEGATIVE = frozenset({"た", "です", "だ", "でしょう", "だろう", "でし", "まし"})


def _closing_negative(tokens, end: int):
    """The negative that closes the clause beginning at `end`, or None:
    高くない, 高くありません, 難しくなかった, 行きません -- the last predicate of
    the clause, said no, before a comma, a mark, or a particle that opens
    another clause (けど, から, ので...). It is what makes ほど a comparison
    (〜ほど〜ない, plan 335) rather than a degree (〜ほど). Only where the
    negative belongs to ほど: no other verb or adjective in its attributive or
    final form stands between (使い込むほどに手になじむ感覚は…得られない: the
    ほど is "the more", and the negative is the sentence's)."""
    rest = []
    for u in tokens[_index_from(tokens, end):]:
        if not rest and u.pos == "symbol" and u.surface in _COMMAS:
            continue                      # (思ったほど、テストは…ない: a comma after ほど)
        if u.pos == "symbol" and (u.surface in _COMMAS or u.surface in _UTTERANCE_ENDS or not u.surface.strip()):
            break
        if u.pos == "particle" and (u.surface in ("けど", "けれど", "けれども", "から", "ので", "のに", "し",
                                                   "ば", "たら", "と", "って", "ほど", "ても", "でも")
                                    or (u.surface == "が" and u.conjunctive)):
            break
        rest.append(u)
    k = len(rest) - 1
    while k >= 0 and (rest[k].pos == "particle" or rest[k].pos == "symbol"
                      or (rest[k].pos == "auxiliary" and rest[k].lemma in _AFTER_A_NEGATIVE)
                      or (rest[k].pos == "auxiliary" and rest[k].lemma == "ます")):
        k -= 1
    if k < 0:
        return None
    last = rest[k]
    if not ((last.lemma in ("ない", "無い", "ぬ", "ず") and last.pos in ("auxiliary", "adjective"))
            # (ありません: あり + ませ + ん -- the ん is the ぬ of the polite negative)
            or last.surface == "ん"):
        return None
    # the negative's own stem and endings, then nothing that is a clause of its own
    j = k - 1
    while j >= 0 and rest[j].pos in ("verb", "adjective", "auxiliary", "suffix"):
        j -= 1
    if any(u.pos in ("verb", "adjective", "auxiliary") and not _is_copula(u)
           and _form_head(u.cform) in ("連体形", "終止形") for u in rest[:j + 1]):
        return None
    return last


_NUMERAL_CHARS = frozenset("〇一二三四五六七八九十百千万億数何0123456789０１２３４５６７８９")


def _hodo_refused(tokens, s, e, _g) -> bool:
    """〜ほど is a degree. A negative that closes its clause makes it
    〜ほど〜ない, "not as … as" (plan 335): 彼ほど速くない, 思ったほど難しくな
    かった. And ほど of ば〜ほど is that point's, owned by _PART_OF."""
    return _closing_negative(tokens, e) is not None and not _after_an_amount(tokens, s)


def _after_an_amount(tokens, s: int) -> bool:
    """Whether the ほど at `s` follows an amount (二週間ほど, 八百円ほど, 数日ほど):
    "about", never "not as … as" (plan 335) -- 二週間ほど待てないでしょうか asks
    for about two weeks."""
    prev = _prev_word(tokens, s)
    if prev is None:
        return False
    # (the number may be the word before the counter: 二 + 週間, 一 + 割)
    before = _prev_word(tokens, prev.start)
    return any(c in _NUMERAL_CHARS for c in prev.surface + (before.surface if before is not None else ""))


def _hodo_nai_refused(tokens, s, e, segments) -> bool:
    """The ほど of これほど, それほど, あれほど read on its own letters is the word's:
    _that_much_spans reads those words whole (plan 335), so the breakdown,
    which folds a それほど opening a sentence into one word, keeps the point on
    the word."""
    a, b = segments[0]
    negative = _closing_negative(tokens, b)
    # (the negative is the clause's own, written on the point's last piece;
    # 二週間ほど…ないでしょうか asks for about two weeks; どれほど is "however
    # much", no "as … as")
    if negative is None or not (b <= segments[-1][0] < negative.end) or _after_an_amount(tokens, a):
        return True
    t = next((t for t in tokens if t.start == a and t.end == b), None)
    if t is None or t.surface != "ほど":
        return False
    k = tokens.index(t)
    return k > 0 and tokens[k - 1].surface in ("これ", "それ", "あれ", "どれ", "いか", "何", "なん")


# What takes より away from a comparison: "nothing but" (行くよりほかない,
# 待つよりしかたがない), which is a point of its own and no than.
_YORI_ELSE = frozenset({"ほか", "他", "外", "しか", "仕方", "しかた", "他に", "ほかに"})


def _yori_refused(tokens, s, e, _g) -> bool:
    """〜より is the particle after what is compared against (plan 335).
    Not the adverb "more" (より良い: the tokenizer names it an adverb, so no
    particle is found), nor より ほか(に)ない, "nothing but", nor the formal
    "from" (母より。, 口座より引き落とされます, 心よりお礼): the lookups' own
    reading of it (card_lookup._from_not_than), which glosses it."""
    nxt = _next_word(tokens, e)
    if nxt is not None and nxt.surface in _YORI_ELSE:
        return True
    prev = _prev_word(tokens, s)
    if prev is not None and prev.surface == "心":
        return True                      # 心より感謝申し上げます: "from the heart"
    from study.card_lookup import _from_not_than
    i = _index_at(tokens, s)
    return i is not None and _from_not_than(tokens, i)


def _one_no_spans(tokens):
    """の after a word that is no noun, where の's lesson (そのかさはわたしの
    です, "mine") is at work (plan 272): 大きいのをください, "the big one";
    初めての土地, せっかくの休み, またのお越し -- a modifier joined to its
    noun. Never the の of 〜ので, 〜のに, 〜のです or 〜のは〜だ, their own
    points."""
    out = []
    copula_later = lambda k: any(_is_copula(u) for u in tokens[k:])
    for i in range(1, len(tokens) - 1):
        t, prev, nxt = tokens[i], tokens[i - 1], tokens[i + 1]
        if t.surface != "の" or t.pos != "particle":
            continue
        # (...and before a comma, or the に of what one picks: 大きいのと
        # 小さいの、どちらに, 大きいのにします -- plan 272)
        picked = nxt.surface == "に" and i + 2 < len(tokens) and tokens[i + 2].lemma in ("為る", "する")
        if prev.pos == "adjective" and _form_head(prev.cform) in ("終止形", "連体形") \
                and ((nxt.pos == "particle" and nxt.surface in ("を", "が", "と", "も", "は")) or picked
                     # (or a space, as a chant sets its words apart: いたいの
                     # いたいの とんでいけ, plan 272)
                     or nxt.surface in _COMMAS or nxt.start > t.end) \
                and not (nxt.surface == "は" and copula_later(i + 2)):
            out.append((t.start, t.end))
        elif prev.pos == "particle" and prev.surface == "て" and i >= 3 and tokens[i - 3].surface == "に" \
                and tokens[i - 2].pos == "verb" and tokens[i - 2].lemma in _compound_particle_verbs() \
                and nxt.pos in ("noun", "prefix", "pronoun"):
            out.append((t.start, t.end))   # 問題についての本, 彼にとっての幸せ (plan 272)
        elif prev.pos == "adverb" and prev.surface not in ("そう", "こう", "ああ", "どう", "あまり", "余り"):
            # (any word of time or manner: しばらくの間, 突然のご連絡, まさかの
            # 結果, plan 272 -- and a noun an adjective's stem makes: いちばん
            # の楽しさ, plan 314)
            if nxt.pos in ("noun", "prefix", "pronoun") or (
                    nxt.pos == "adjective" and nxt.cform.startswith("語幹") and i + 2 < len(tokens)
                    and tokens[i + 2].pos == "suffix" and tokens[i + 2].surface in ("さ", "み")):
                out.append((t.start, t.end))
        elif prev.pos == "interjection" and len(prev.surface) >= 3 and nxt.pos == "noun":
            out.append((t.start, t.end))   # さよならの代わりに, ありがとうの気持ち (plan 272)
    return out


def _adverb_wa_spans(tokens):
    """は after an adverb, the contrast は's lesson shows (魚は食べますが、
    にくは食べません) said of when or how (plan 272): たまには, "once in a
    while at least"; まずは, ついには."""
    return [(t.start, t.end) for i, t in enumerate(tokens)
            if i > 0 and t.pos == "particle" and t.surface == "は" and not t.conjunctive
            and tokens[i - 1].pos == "adverb" and tokens[i - 1].surface not in ("そう", "こう", "ああ", "どう")]


def _compound_form_spans(tokens, lemma: str, form: str):
    """The forms of a compound particle its lesson names beside the て
    form (plan 272): に関する and に対する before a noun, に関し and に対し
    written; によれば and によりますと for 〜によると; による before a noun
    and により for 〜によって (地震による被害, "damage from the
    earthquake")."""
    out = []
    for i in range(len(tokens) - 1):
        p, v = tokens[i], tokens[i + 1]
        if not (p.surface == "に" and p.pos == "particle" and v.pos == "verb" and v.lemma == lemma):
            continue
        after = tokens[i + 2] if i + 2 < len(tokens) else None
        after2 = tokens[i + 3] if i + 3 < len(tokens) else None
        if form == "noun_or_written":
            if v.cform.startswith("連体形") and after is not None and after.pos in ("noun", "prefix", "pronoun"):
                out.append((p.start, v.end))
            elif v.cform.startswith("連用形") and (after is None or (after.pos == "symbol" and after.surface in _COMMAS)):
                out.append((p.start, v.end))
        elif form == "reported":
            if after is not None and v.cform.startswith("仮定形") and after.surface == "ば":
                out.append((p.start, after.end))
            elif (after is not None and after2 is not None and v.cform.startswith("連用形") and after.lemma == "ます"
                  and after.surface == "ます" and after2.surface == "と" and after2.pos == "particle"):
                out.append((p.start, after2.end))
        elif form == "means":
            if v.cform.startswith("連体形") and after is not None and after.pos in ("noun", "prefix"):
                out.append((p.start, v.end))
            elif v.cform.startswith("連用形") and v.surface in ("より", "因り") and after is not None \
                    and after.pos == "symbol" and after.surface in _COMMAS:
                out.append((p.start, v.end))
    return out


def _kanshite_forms_spans(tokens):
    return _compound_form_spans(tokens, "関する", "noun_or_written")


def _taishite_forms_spans(tokens):
    return _compound_form_spans(tokens, "対する", "noun_or_written")


def _niyoruto_forms_spans(tokens):
    return _compound_form_spans(tokens, "因る", "reported")


def _niyotte_forms_spans(tokens):
    return _compound_form_spans(tokens, "因る", "means")


# Verbs that say how a thing is, so that な after one is a feeling and
# never "don't": 違うな, 金があるな, 音が聞こえるな (plan 363).
_NEVER_ORDERED = frozenset({"違う", "有る", "在る", "ある", "出来る", "分かる", "見える", "聞こえる", "要る", "足りる", "似合う", "すぎる",
                            "過ぎる", "異なる"})


# The shape a compound particle takes before a noun, which its own lesson
# names ("Before a noun: における") and the て form's letters do not hold
# (plan 363): 教育における問題, 事実に基づく話, 能力に応じた給料, 領土をめぐる争い.
# Each: its particle, the verb's lemmas, and whether the noun takes the
# dictionary form, the た form or either.
_BEFORE_A_NOUN = {
    "〜において": ("に", ("於く",), "る"),
    "〜に伴って": ("に", ("伴う",), "る"),
    "〜に基づいて": ("に", ("基づく",), "るた"),
    "〜に応じて": ("に", ("応じる", "応ずる"), "た"),
    "〜に反して": ("に", ("反する",), "るた"),
    "〜に先立って": ("に", ("先立つ",), "る"),
    "〜に沿って": ("に", ("沿う",), "た"),
    "〜にわたって": ("に", ("渡る", "亘る"), "る"),
    "〜をめぐって": ("を", ("巡る",), "る"),
}

# What goes round a place rather than a question: 世界をめぐる旅.
_TOURS = frozenset({"旅", "旅行", "ツアー", "船", "コース", "バス", "観光", "散歩", "ドライブ", "ルート", "クルーズ"})


def _before_a_noun_spans(pattern: str, tokens):
    """`pattern`'s form before the noun it describes (_BEFORE_A_NOUN)."""
    particle, lemmas, forms = _BEFORE_A_NOUN[pattern]
    out = []
    for i in range(1, len(tokens) - 2):
        p, v = tokens[i], tokens[i + 1]
        if p.surface != particle or p.pos != "particle" or v.pos != "verb" or v.lemma not in lemmas:
            continue
        k = i + 2
        if v.lemma == "於く":
            if tokens[k].surface != "る":        # (におけ + る, the old り)
                continue
            k += 1
        elif tokens[k].lemma == "た" and tokens[k].pos == "auxiliary":
            if "た" not in forms:
                continue
            k += 1
        elif "る" not in forms or not v.cform.startswith("連体形"):
            continue
        noun = tokens[k] if k < len(tokens) else None
        if noun is None or noun.pos not in ("noun", "prefix", "pronoun"):
            continue
        if pattern == "〜にわたって" and _spans_nothing(tokens, p.start, v.end):
            continue                             # (向こうの島にわたる船)
        if pattern == "〜をめぐって" and (any(_is_kanji(c) for c in v.surface) or noun.surface in _TOURS):
            continue                             # (世界を巡る旅)
        out.append((p.start, tokens[k - 1].end))
    return out


def _unbearably_na_spans(tokens):
    """〜てしかたがない after a な-adjective's word (plan 363): 心配でしょうが
    ない, 好きで仕方がなかった. After any other noun the で is a cause or a
    place (雨で仕方がない, "it's the rain, so be it"), and is left alone."""
    out = []
    for i in range(1, len(tokens) - 3):
        prev, de, shikata, ga, nai = tokens[i - 1], tokens[i], tokens[i + 1], tokens[i + 2], tokens[i + 3]
        if de.surface == "で" and shikata.surface in ("しょう", "しよう", "仕方", "しかた") and ga.surface == "が" and nai.lemma in ("無い", "ない") \
                and (prev.pos == "other" or (prev.pos == "noun" and (prev.adjectival or prev.surface == "心配"))):
            out.append((de.start, nai.end))
    return out


# The endings and words of speech that have a lesson of their own (plan
# 363), by the use particle_glosses reads each as: its rules tell the の
# that asks from the の of a noun, the わ that sighs from は, and a lesson
# is lit exactly where the gloss it replaces stood.
SPOKEN_POINTS = {
    "〜の（文末）": (("の", "ん"), {"の_explain"}),
    "〜って": (("って",), {"って_quote", "って_topic", "って_end", "って_insist", "って_iu", "って_repeated", "って"}),
    "〜なあ": (("な", "ナ"), {"な"}),
    "〜わ": (("わ", "ワ"), {"わ"}),
    "〜ぞ／〜ぜ": (("ぞ", "ぜ", "ゾ", "ゼ"), {"ぞ", "ぜ"}),
    "〜さ（話し言葉）": (("さ", "サ"), {"さ_end", "さ_mid"}),
    "〜もん": (("もん", "もの"), {"もん"}),
    "〜かしら": (("かしら",), {"かしら"}),
    "〜やがる": (("やが", "ヤガ"), {"やがる"}),
    "〜じゃ／〜のう（役割語）": (("じゃ", "のう", "わい"), {"じゃ_da", "のう", "わい"}),
    "〜や／〜へん／〜ねん（関西弁）": (("や", "へん", "ねん", "で"),
                                {"や_da", "や_was", "やろ", "やん", "へん", "ねん", "で_yo", "で_kansai_verb"}),
}


# ...and the ones read by a rule of their own: each part keeps its line in
# the breakdown, and its point carries it too (`use`).
SPEECH = frozenset({*SPOKEN_POINTS, "〜ってば／〜ったら"})


def _spoken_point_rule(pattern):
    first, keys = SPOKEN_POINTS[pattern]

    def rule(tokens):
        from study import particle_glosses
        return [(t.start, t.end) for i, t in enumerate(tokens)
                if t.surface.startswith(first) and particle_glosses.key_at(tokens, i) in keys
                # (できるかなあ wonders: the なあ of 〜かな)
                and not (pattern == "〜なあ" and i > 0 and tokens[i - 1].surface == "か")]
    rule.__doc__ = f"{pattern}, where particle_glosses reads one of its uses (plan 363)."
    return rule


def _wondering_kana_spans(tokens):
    """〜かな closing what is said, drawn out too (plan 363): できるかなあ,
    何かなぁ, whose なあ is かな's own and no sigh."""
    from study import particle_glosses
    return [(t.start, tokens[i + 1].end) for i, t in enumerate(tokens[:-1])
            if t.surface == "か" and t.pos == "particle" and tokens[i + 1].start == t.end
            and tokens[i + 1].pos == "particle" and particle_glosses.key_at(tokens, i + 1) == "な"
            and particle_glosses.closes_sentence(tokens, i + 1)]


def _telling_you_spans(tokens):
    """〜ってば／〜ったら (plan 363): 分かったってば, and the ったら of a noun
    held up (お父さんったら), of a word said twice (行くったら行く) or closing
    what is said (大丈夫だったら is だ + ったら to the ear and だっ + たら to
    the tokenizer, and stays 〜たら)."""
    return [(t.start, t.end) for i, t in enumerate(tokens)
            if i > 0 and t.pos == "particle" and t.surface in ("ってば", "ったら")]


def _nothing_beats_spans(tokens):
    """〜に限る closing what is said (plan 363): 夏は海に限る, 二枚に限ります,
    whichever way 限る is conjugated, save the ones with a lesson of their
    own (に限って, に限らず, に限り) and 〜とは限らない, whose particle is は."""
    return [(tokens[i - 1].start, t.end) for i, t in enumerate(tokens)
            if i > 1 and t.lemma == "限る" and tokens[i - 1].surface == "に" and tokens[i - 1].pos == "particle"
            and tokens[i - 1].end == t.start
            # (主要な機能に限れば is the verb, "if we keep to")
            and not t.cform.startswith(("未然形", "仮定形")) and not (
                t.cform.startswith("連用形") and not (i + 1 < len(tokens) and tokens[i + 1].lemma in ("ます", "た")
                                                   and not tokens[i + 1].surface.startswith("ませ")))]


def _no_choice_but_spans(tokens):
    """〜ほかない (plan 363): a verb in its dictionary form, (より)ほか(は)
    and ない. The ほか of a noun (このほかない) is no choice given in to."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface not in ("ほか", "他", "外") or i == 0 or t.reading not in ("ほか", ""):
            continue
        k = i - 1
        if tokens[k].surface == "より" and k > 0:
            k -= 1
        if not (tokens[k].pos in ("verb", "auxiliary") and tokens[k].cform.startswith(("終止形", "連体形"))
                and tokens[k].surface not in ("た", "だ")):
            continue
        j = i + 1
        if j < len(tokens) and tokens[j].surface in ("は", "に"):
            j += 1
        if j < len(tokens) and tokens[j].lemma in ("無い", "ない") and tokens[j].surface.startswith(("な", "無")):
            out.append((tokens[k + 1].start, tokens[j].end))
        elif j + 1 < len(tokens) and tokens[j].surface in ("あり", "有り") and tokens[j + 1].surface.startswith("ませ"):
            end = tokens[j + 2].end if j + 2 < len(tokens) and tokens[j + 2].surface == "ん" else tokens[j + 1].end
            out.append((tokens[k + 1].start, end))
    return out


def _even_if_spans(tokens):
    """〜たって, the 〜ても of speech (plan 363): たって or だって after a verb
    or an adjective that is going on (走ったって, 高くたって, 飲んだって),
    never the だって of a noun (子どもだって) nor a closing 帰った + って,
    which the tokenizer has cut by now (morphology._miscut_speech)."""
    return [(t.start, t.end) for i, t in enumerate(tokens)
            if i > 0 and t.surface in ("たって", "だって") and t.pos == "particle"
            and tokens[i - 1].cform.startswith("連用形") and tokens[i - 1].pos in ("verb", "adjective", "auxiliary")]


def _explaining_ja_spans(tokens):
    """んだ said in an old man's or a western voice (plan 363): わしは
    知らんのじゃ, もう行くんじゃよ. The の or ん and the copula じゃ after a
    predicate, where the clause ends on it: 行くんじゃない is んだ's own
    negative and 飲んじゃう has no の in it."""
    out = []
    for i in range(1, len(tokens) - 1):
        no, ja = tokens[i], tokens[i + 1]
        if no.surface not in ("の", "ん") or no.pos != "particle" or ja.surface != "じゃ" or ja.pos not in ("auxiliary", "particle", "conjunction"):
            continue
        after = tokens[i + 2] if i + 2 < len(tokens) else None
        if tokens[i - 1].pos in ("verb", "adjective", "auxiliary") and (after is None or after.pos == "symbol" or (
                after.pos == "particle" and after.surface in ("よ", "な", "ね", "の", "が", "から", "けど", "ぞ", "わい", "のう", "なあ", "って"))):
            out.append((no.start, ja.end))
    return out


def _fused_ba_spans(tokens):
    """〜ば said as one sound with the verb or the adjective (plan 363):
    行きゃいい 行けば, 見りゃ分かる 見れば, 早けりゃ 早ければ. なけりゃ is
    〜なきゃ's, and こりゃ, そりゃ are これは, それは."""
    return [(t.start, t.end) for t in tokens
            if t.pos in ("verb", "adjective") and t.cform.startswith("仮定形-融合") and t.lemma not in ("無い", "ない")]


_BEFORE_A_NOUN_RULES = tuple((p, partial(_before_a_noun_spans, p)) for p in _BEFORE_A_NOUN)


# What a clause and its と are said, thought or reported with, besides
# the lesson's 言う and 思う (plan 272).
_SAYING_VERBS = frozenset({"言う", "思う", "考える", "話す", "答える", "書く", "聞く", "伝える", "述べる", "叫ぶ",
                           "信じる", "感じる", "語る", "記す", "告げる", "申す", "おっしゃる", "仰る", "存ずる", "存じる",
                           "見る", "呼ぶ", "為る", "する",
                           "伺う", "承る",                         # (いらっしゃると伺っております, plan 272)
                           # (plan 272: 信じ is 信ずる to UniDic; what is
                           # threatened, hinted, insisted, wished)
                           "信ずる", "脅す", "おどす", "仄めかす", "ほのめかす", "言い張る", "望む", "嘆く",
                           "訴える", "叫ぶ", "唱える", "怒鳴る", "呟く", "つぶやく", "囁く", "ささやく"})
# The verbs a quotation's と hands what is known, decided or wished
# (plan 272): 悪いと知りつつ, 繰り返すまいと誓った, 二度と来るまいと決めた.
_KNOWING_VERBS = frozenset({"分かる", "知る", "誓う", "決める", "願う", "祈る", "認める", "気付く", "悟る", "疑う",
                            "見做す", "考え得る",
                            "気付かす"})            # (すぎないと気づかされる, plan 306)
_VOWING_VERBS = frozenset({"誓う", "決める", "願う", "祈る"})
_SAYING_NOUNS = frozenset({"発表", "説明", "報告", "主張", "判断", "予想", "回答", "返事", "連絡", "指摘", "強調",
                           "宣言", "表明", "発言", "約束", "決定", "結論", "推測", "推定", "証言", "供述", "否定",
                           # (plan 272)
                           "公言", "断言", "明言", "豪語", "反論", "抗議", "返答", "提案", "要求", "警告", "予言",
                           "告白", "自慢", "確信", "記述", "記載", "通知", "通告", "回想", "想像"})


def _closes_its_clause(tokens, k: int) -> bool:
    """Whether the する at tokens[k], with its て or た, ends its clause:
    として、, とする。, とした。"""
    if tokens[k].cform.startswith(("仮定形", "未然形")):
        return False                    # すれば, しよう
    k += 1
    while k < len(tokens) and ((tokens[k].conjunctive and tokens[k].surface in ("て", "で"))
                               or (tokens[k].pos == "auxiliary" and tokens[k].lemma == "た"
                                   and tokens[k].cform.startswith("終止形"))):
        k += 1
    return k >= len(tokens) or (tokens[k].pos == "symbol" and (tokens[k].surface in _COMMAS
                                                               or tokens[k].surface in _UTTERANCE_ENDS))


def _quote_to_spans(tokens):
    """The と of what is said or thought, と's lesson's 「行く」と言いました,
    after a whole clause and before a verb or a noun of saying (plan 272):
    導入すると発表した, "announced that it would bring it in"; 被害が相次い
    でいるとして, "saying that the cases keep coming".
    Never the と of 〜と ("whenever"), which a clause follows."""
    out = []
    for i in range(1, len(tokens) - 1):
        t, prev, nxt = tokens[i], tokens[i - 1], tokens[i + 1]
        if not (t.surface == "と" and t.pos == "particle"):
            continue
        if not ((prev.pos in ("verb", "adjective", "auxiliary") and prev.cform.startswith("終止形"))
                # (a greeting said on someone's behalf, plan 272: 部長が
                # よろしくと申しておりました)
                or prev.surface in ("よろしく", "宜しく", "ありがとう", "おめでとう", "さようなら")):
            continue
        saying = (nxt.pos == "verb" and nxt.lemma in _SAYING_VERBS
                  and (nxt.lemma not in ("為る", "する") or _closes_its_clause(tokens, i + 1))) or (
            nxt.pos == "noun" and nxt.lemma in _SAYING_NOUNS and i + 2 < len(tokens)
            and tokens[i + 2].pos == "verb" and tokens[i + 2].lemma in ("為る", "する"))
        if not saying:
            # (plan 272) Through a は or も (あるとは言えない, 消えるとは思え
            # ない), or a word and its particle (と心に誓った), to a verb of
            # saying, thinking, knowing or deciding.
            k = i + 1
            while k < len(tokens) and k <= i + 3 and (
                    (tokens[k].pos == "particle" and tokens[k].surface in ("は", "も")
                     or tokens[k].surface == "に" and tokens[k - 1].surface in ("心", "胸"))
                    # (心に誓う, 胸に決める: never 家に帰ると母に話した, a "when")
                    or (tokens[k].surface in ("心", "胸") and k + 1 < len(tokens) and tokens[k + 1].surface == "に")):
                k += 1
            verb = tokens[k] if k < len(tokens) else None
            # (分かる, 知る after a deed are a "whenever" as often:
            # 勉強すると分かる, "study and you'll see" -- a quotation only
            # after a state, 悪いと分かりつつ, or an intention.)
            stated = prev.pos in ("adjective", "auxiliary") or prev.lemma in ("有る", "ある", "居る", "いる")
            saying = verb is not None and verb.pos == "verb" and verb.lemma not in ("為る", "する") and (
                verb.lemma in _SAYING_VERBS or verb.lemma in _KNOWING_VERBS) and (
                k > i + 1 or verb.lemma in _VOWING_VERBS or (verb.lemma in _KNOWING_VERBS and stated))
        if saying or _said_with_to(tokens, i) or _quoted_across_a_comma(tokens, i):
            out.append((t.start, t.end))
    return out


# What follows a plain form's と when it is no condition (plan 272): the
# verb of a quotation or of 〜とする／〜となる／〜という, and the points
# built on と (とは, とも, とか, との, と同時に, とともに).
_NOT_AFTER_A_CONDITION = frozenset({"為る", "する", "成る", "なる", "言う", "いう", "云う", "踏む", "見做す",
                                     "同時", "共", "共に", "ともに"})


# What だと takes up as the case in hand (plan 364).
_AS_IT_STANDS = frozenset({"まま", "儘", "それ", "これ", "あれ", "そっち", "こっち", "そこ", "ここ", "今", "その場合", "この調子", "調子", "ペース"})


def _conditional_to_spans(tokens):
    """〜と, "whenever A, B": a plain verb, adjective or ending and its と,
    then the clause that follows from it (plan 272) -- 一杯飲むと頭が冴える,
    押すと開く, 寒いと眠くなる. UniDic files that と as a case particle
    as often as a conjunction, so the lessons' join cannot tell it; the
    words around it do. Never the と of what is said or thought (あると
    踏んでいた, 行くと彼は言った), of a volitional (取ろうとした), of a
    past (行ったと聞いた), nor of a point built on it (とは, とか, とする)."""
    quoted = set(_quote_to_spans(tokens))
    out = []
    for i in range(1, len(tokens) - 1):
        t, prev, nxt = tokens[i], tokens[i - 1], tokens[i + 1]
        if not (t.surface == "と" and t.pos == "particle") or (t.start, t.end) in quoted:
            continue
        # A deed's dictionary form: 混ぜると, 押すと, 昇ると. A state, a
        # wish, an adjective or a negative (あると, 見ていると, 欲しいと,
        # 正しいと, 使えないと) closes what is thought or said as often
        # (欲しいとだだをこねた, 正しいと言い張る), and is left to UniDic's
        # own reading of the と.
        # (このままだと間に合わない, それだと困る: the way things stand, or
        # what was just named, and what comes of it -- plan 364)
        as_it_is = prev.surface == "だ" and prev.pos == "auxiliary" and i >= 2 and tokens[i - 2].surface in _AS_IT_STANDS
        if not as_it_is and not (prev.pos == "verb" and prev.cform.startswith("終止形")
                                 and prev.lemma not in ("有る", "ある", "居る", "いる", "居られる", "おる", "居る")):
            continue
        if i >= 2 and tokens[i - 2].conjunctive and tokens[i - 2].surface in ("て", "で"):
            continue                    # (見ていると, ついていると: a state)
        if prev.lemma in ("為る", "する") and (i == 1 or (tokens[i - 2].pos == "symbol" and (
                tokens[i - 2].surface in _UTTERANCE_ENDS or tokens[i - 2].surface in ("「", "『", "、")))):
            continue                    # すると、…: "thereupon", a conjunction
        if nxt.pos == "particle" or nxt.lemma in _NOT_AFTER_A_CONDITION or nxt.surface in _NOT_AFTER_A_CONDITION:
            continue
        if nxt.pos == "symbol" and nxt.surface not in _COMMAS:
            continue                    # 行かないと。: "I must", 〜ないといけない said short
        if nxt.lemma in ("いける", "行ける", "駄目", "だめ", "ダメ") or (
                nxt.surface in ("いけ", "だめ", "ダメ") or (nxt.lemma in ("成る", "なる") and nxt.surface.startswith("なら"))):
            continue                    # 〜ないといけない's
        if _said_with_to(tokens, i):
            continue                    # 行くと彼は言った: what he said
        rest = _sentence_after_index(tokens, i)
        if not any(u.pos in ("verb", "adjective", "auxiliary") or u.pos == "other" for u in rest):
            continue
        out.append((t.start, t.end))
    return out


def _sentence_after_index(tokens, i: int):
    rest = []
    for u in tokens[i + 1:]:
        if u.pos == "symbol" and u.surface in _UTTERANCE_ENDS:
            break
        rest.append(u)
    return rest


def _said_with_to(tokens, i: int) -> bool:
    """Whether the と at tokens[i], with no comma after it, hands its
    clause to the verb its sentence ends on, one of saying or thinking --
    行くと彼は言った, あると強く思う -- or of knowing after a state (悪いと
    分かっていた). 勉強するとわかる, "study and you'll see", is a
    condition; so is 開けると山が見えた (plan 272)."""
    nxt = tokens[i + 1] if i + 1 < len(tokens) else None
    if nxt is None or nxt.pos == "symbol":
        return False
    after = _sentence_after_index(tokens, i)
    verbs = [u for u in after if u.pos == "verb" and not u.auxiliary_use]
    if not verbs:
        return False
    last, prev = verbs[-1], tokens[i - 1]
    k = after.index(last)
    # (信じている: the verb before the て, never the いる hanging off it)
    while k >= 2 and after[k - 1].conjunctive and after[k - 1].surface in ("て", "で") \
            and after[k - 2].pos == "verb":
        k -= 2
        last = after[k]
    if last.lemma in ("為る", "する", "致す", "いたす") and k > 0 and after[k - 1].lemma in _SAYING_NOUNS:
        return True                     # 辞めると公言している, あると判断いたしました
    stated = prev.pos in ("adjective", "auxiliary") or prev.lemma in ("有る", "ある", "居る", "いる")
    # (帰ると母に話した, 帰ると手紙を書いた: a "when" as often, with a
    # verb that takes what it tells as its を)
    return (last.lemma in _SAYING_VERBS and last.lemma not in _TELLS_A_THING) \
        or last.lemma in ("踏む", "見做す") or (last.lemma in _KNOWING_VERBS and stated)


_TELLS_A_THING = frozenset({"為る", "する", "見る", "話す", "聞く", "書く", "呼ぶ", "伺う", "承る", "伝える"})


def _humble_go_come_spans(tokens):
    """〜ていく／〜てくる said humbly (plan 272): 確認してまいります, "I
    will go and check" -- the て and まいる, the humble いく and くる."""
    return [(t.start, tokens[i + 1].end) for i, t in enumerate(tokens[:-1])
            if i > 0 and t.conjunctive and t.surface in ("て", "で")
            and tokens[i - 1].pos in ("verb", "auxiliary")
            and tokens[i + 1].pos == "verb" and tokens[i + 1].lemma == "参る"]


# The verbs a thing is picked or taken out of something with (from_now:
# これから一つ選んでください, "choose one of these").
_PICKING = frozenset({"選ぶ", "選べる", "選び出す", "取る", "取り出す", "抜く", "除く", "引く", "もらう", "貰う"})


def from_now(tokens, i: int) -> bool:
    """Whether これ + から at tokens[i] is the adverb これから, "from now
    on, after this" (plan 314): これからは気をつけます, これからも増えていく,
    これからのこと, 男の人はこれから何をしますか -- every これから the app's
    sentences say. Never "from this": a から a construction opens, the
    source of a judgement (これからすると, これからして、, これから見ると,
    これから分かるように -- 〜からすると and 〜から見ると's own), nor a count
    picked out of it (これから一つ選んでください). card_lookup folds it into
    the deck's card where this says so, and the points it would have
    lit (これ "this one", a から of から〜まで) stand down."""
    if i + 1 >= len(tokens):
        return False
    t, kara = tokens[i], tokens[i + 1]
    if not (t.surface in ("これ", "此れ") and t.pos == "pronoun" and kara.surface == "から"
            and kara.pos == "particle" and not kara.conjunctive and kara.start == t.end):
        return False
    rest = tokens[i + 2:]
    verb = rest[0] if rest and rest[0].pos == "verb" else None
    after = rest[1] if len(rest) > 1 else None
    if verb is not None and after is not None:
        if verb.lemma in ("為る", "する") and (after.surface in ("と", "ば") or (
                after.surface == "て" and len(rest) > 2 and rest[2].pos == "symbol")):
            return False                # (これからすると, これからして、: what it is judged from)
        if verb.lemma in ("見る", "みる") and after.surface in ("と", "ば"):
            return False                # (これから見ると, これから見れば)
        if verb.lemma in ("分かる", "わかる") and after.surface in ("よう", "通り", "とおり"):
            return False                # (これから分かるように: as this shows)
    k = 0
    while k < len(rest) and (_is_numeral(rest[k]) or rest[k].lemma in _ONE_TOKEN_COUNTS
                             or (k > 0 and rest[k].pos in ("suffix", "noun") and len(rest[k].surface) <= 2
                                 and _is_numeral(rest[k - 1]))):
        k += 1
    if k:
        while k < len(rest) and rest[k].pos == "particle" and rest[k].surface in ("を", "だけ", "ずつ"):
            k += 1
        if k < len(rest) and rest[k].pos == "verb" and rest[k].lemma in _PICKING:
            return False                # (これから一つ選んでください: one of these)
    return True


def _from_until_spans(tokens):
    """から〜まで with one of its two ends: から after a noun is "from"
    and まで after a noun "until", the two halves of the one lesson
    (から after a clause is 〜から, "because"). With both present the
    two-part hit is the one reported (_detect's dedupe). An adjective's
    く form is a noun there: 夜遅くまで, 朝早くから (plan 272)."""
    return [(t.start, t.end) for i, t in enumerate(tokens)
            if t.pos == "particle" and t.surface in ("から", "まで") and not t.conjunctive
            and not (t.surface == "まで" and _even_made(tokens, i))
            and not (t.surface == "から" and _out_of_a_feeling(tokens, i))
            # (これから, "from now on": the adverb's から, no "from", plan 314)
            and not (t.surface == "から" and i > 0 and from_now(tokens, i - 1))
            and (_prev_kind(tokens, i) == "nominal"
                 or (tokens[i - 1].pos == "adjective" and tokens[i - 1].cform.startswith("連用形")
                     and tokens[i - 1].surface.endswith("く"))
                 # (...and an amount said roughly: 九時ぐらいから, どのくらい
                 # まで, plan 314)
                 or (i > 0 and tokens[i - 1].pos == "particle" and tokens[i - 1].surface in ("くらい", "ぐらい")))]


# What one acts out of (plan 306): 焦りから忘れかけた, 好奇心から開けた --
# a cause, no "from" of a stretch.
_ACTED_OUT_OF = frozenset({"焦り", "不安", "好奇心", "心配", "恐怖", "興味", "親切", "善意", "悪意", "怒り", "嫉妬", "恐れ",
                           "同情", "遠慮", "寂しさ", "退屈", "義理", "見栄", "意地", "思いやり", "優しさ", "喜び",
                           "悲しさ", "悔しさ", "恥ずかしさ", "憧れ", "愛情", "責任", "疲れ", "不注意", "油断", "誤解"})


def _out_of_a_feeling(tokens, i: int) -> bool:
    """Whether the から at tokens[i] says what was done out of a feeling
    (焦りから, 責任感から、…最後まで残った) -- never one end of a range of
    them, its まで a word or two on (喜びから悲しみまで)."""
    word = _noun_run_before(tokens, i)
    if not (word in _ACTED_OUT_OF or word.endswith(("感", "心"))):
        return False
    for u in _sentence_after(tokens, tokens[i].end)[:4]:
        if u.pos == "symbol":
            return True
        if u.surface == "まで" and u.pos == "particle":
            return False
    return True


def _noun_run_before(tokens, i: int) -> str:
    """The noun the tokenizer cut before tokens[i], whole: 好奇 + 心 is 好奇心,
    不 + 注意 不注意, 飛行 + 機 飛行機."""
    k = i
    while k > 0 and tokens[k - 1].pos in ("noun", "pronoun", "prefix", "suffix") and not tokens[k - 1].proper:
        k -= 1
    return "".join(t.surface for t in tokens[k:i])


def _even_made(tokens, i: int) -> bool:
    """Whether the まで at tokens[i] is "even", no "until" (plan 272):
    after に (親の預金にまで手をつける) or before も (老舗までもが) -- or
    after a thing added to what the sentence has listed or said before it
    (plan 306): パンや調味料のみならず、電気代やガス代まで上がっている,
    ごみ袋の色や、車が来る時刻まで覚える, 強い風に加えて、雨まで降り出した,
    道に迷った上に、雨まで降ってきた. Never after a place, a count or a
    word that points (駅や空港まで送る, 二枚まで, どこまで): an end is
    listed too."""
    prev = tokens[i - 1] if i else None
    nxt = tokens[i + 1] if i + 1 < len(tokens) else None
    if (prev is not None and prev.pos == "particle" and prev.surface in ("に", "と", "で")) or (
            nxt is not None and nxt.pos == "particle" and nxt.surface == "も"):
        return True                    # (ばかとまで言われた, 外国でまで有名だ: plan 364)
    if prev is not None and _somebody(prev) and not (i > 1 and _numeral_token(tokens[i - 2])):
        return _nobody_expected(tokens, i)
    if prev is None or prev.pos not in ("noun", "suffix") or prev.counter or prev.proper or _numeral_token(prev) \
            or _a_place_or_tool(prev) or any(u.surface == "から" and u.pos == "particle" and not u.conjunctive
                                             for u in tokens):
        return False
    return _added_to_before(tokens, i - 1) or _in_place_of_its_object(tokens, i)


# What is brought or told to somebody, who is then where it ends (plan
# 364): 先生まで連絡してください, 係まで申し出る.
_REACHES_SOMEBODY = ("連絡", "問い合わせ", "知らせ", "電話", "メール", "申し", "届", "返信", "報告", "相談", "送", "渡", "運", "持っ",
                     "もっ", "回", "続", "並", "聞こえ", "近づ", "距離", "行", "お越し", "おいで", "のぼ", "上り", "登り", "昇")


def _somebody(t) -> bool:
    """Whether a token is a person, by a pronoun or a word for one."""
    return (t.pos == "pronoun" and t.surface not in _POINTS_AT_NOBODY
            or t.pos in ("noun", "suffix") and not t.proper and (t.surface in _DOERS or _a_person_by_gloss(t)))


_POINTS_AT_NOBODY = frozenset({"ここ", "そこ", "あそこ", "どこ", "これ", "それ", "あれ", "どれ", "いつ", "こちら", "そちら", "あちら",
                               "どちら", "何", "なに", "こっち", "そっち", "あっち", "どっち", "誰", "だれ", "いくつ", "いくら"})


def _nobody_expected(tokens, i: int) -> bool:
    """Whether the まで at tokens[i], after somebody, marks who does or
    undergoes what is said, "even" (plan 364): 君まで来たのか, 母まで怒り
    出した, 社長までが来た. A person is no end of a road, unless something
    reaches them (_REACHES_SOMEBODY) or the sentence says where it starts
    from (大人から子どもまで)."""
    after = []
    for u in tokens[i + 1:]:
        if u.surface in _UTTERANCE_ENDS:
            break
        after.append(u)
    if not any(u.pos in ("verb", "adjective") for u in after) or after[0].surface in ("に", "の", "は", "だ", "です"):
        return False
    if any(u.surface == "から" and u.pos == "particle" and not u.conjunctive for u in tokens[:i]):
        return False
    return not any(w in "".join(u.surface for u in after) for w in _REACHES_SOMEBODY)


# What まで after it ends a stretch at, never "even" (plan 306): a time,
# an end, an event -- 最後まで読む, 明日まで待つ, 完成まで見守る.
_ENDS_AND_TIMES = frozenset({"最後", "終わり", "おわり", "最初", "初め", "明日", "あした", "あす", "今日", "きょう", "今",
                             "いま", "朝", "昼", "夜", "夕方", "夜中", "深夜", "今夜", "週末", "来週", "来月", "来年",
                             "春", "夏", "秋", "冬", "期限", "締め切り", "当日", "翌日", "前日", "年末", "月末", "時間",
                             "端", "奥", "底", "隅", "先", "上", "下", "頂上", "限界", "死",
                             # (十時ごろまで待つ: about a time, plan 314)
                             "頃", "ごろ", "ころ",
                             # (遠くまで投げた: how far, plan 364)
                             "遠く", "近く", "大戦"})


def _in_place_of_its_object(tokens, i: int) -> bool:
    """Whether the まで at tokens[i] stands where its verb's を would --
    "even" (plan 306): 見る人の心まで温かくする, 井戸の水まで汚しかねない.
    The verb after it takes an object (its first sense transitive, or an
    adjective's く before する, "to make"), no を stands between, and the
    noun is no time, end or event, whose まで ends a stretch: 最後まで
    読む, 明日まで待つ, 完成まで見守る."""
    prev = tokens[i - 1]
    if prev.surface in _ENDS_AND_TIMES or (prev.verbal and prev.goshu == "漢"):
        return False                   # (an event, 完成, 到着 -- never 心, which UniDic lets take する)
    if prev.pos != "noun":
        return False                   # (何冊まで, バスていまで: a count, a word made with a suffix)
    from study.morphology import _noun_meaning, kata_to_hira
    first = re.split(r"[,;(]", _noun_meaning(prev.surface, kata_to_hira(prev.reading)) or "", maxsplit=1)[0].lower()
    if not first or first.startswith("to ") or _A_PLACE_OR_A_TIME.search(first):
        return False                   # (駅前までお迎え, 翌週まで延ばす, 程度まで, さいごまで: an end)
    for k in range(i + 1, min(len(tokens), i + 6)):
        t = tokens[k]
        if t.surface == "を" and t.pos == "particle" or (t.pos == "symbol" and (t.surface in _UTTERANCE_ENDS
                                                                                 or t.surface in _COMMAS)):
            return False
        if t.pos == "adjective" and t.cform.startswith("連用形") and k + 1 < len(tokens) \
                and tokens[k + 1].lemma in ("為る", "する"):
            return True                # (心まで温かくする: "make it warm")
        if t.pos == "verb":
            # (ひまわりまでお願いします: where a ride goes, asked)
            return _transitive(t.lemma, t.lemma_reading) and t.lemma not in ("願う", "頼む", "下さる")
        if t.pos == "noun" and t.surface in ("願い", "お願い"):
            return False
    return False


# What a noun's first gloss says of an end, a place, a time, a degree or
# an amount, whose まで ends a stretch (plan 306).
_A_PLACE_OR_A_TIME = re.compile(
    r"\b(station|house|home|residence|office|desk|table|exit|entrance|gate|platform|reception|counter|front|area|"
    r"vicinity|neighbou?rhood|inside|interior|inner|depths?|back|bottom|top|end|ending|goal|finish|degree|extent|"
    r"level|limit|point|week|month|year|day|days|date|time|hour|o'clock|evening|morning|noon|afternoon|night|"
    r"tomorrow|today|yesterday|weekend|period|term|season|spring|summer|autumn|winter|stop|place|spot|room|floor|"
    r"city|town|village|country|prefecture|road|street|corner|side|edge|shore|coast|park|school|shop|store|"
    r"restaurant|hospital|airport|port|bridge|river|mountain|sea|first|last|beginning|start|third|half|amount|"
    r"number|stage|step|age|distance|far|near|"
    # (骨まで切る: how far a cut goes, plan 306)
    r"bone|bones|skin|flesh|marrow|core|root|roots|surface|tip|middle|center|centre)\b")


@lru_cache(maxsize=2048)
def _transitive(lemma: str, lemma_reading: str) -> bool:
    """Whether the dictionary's first sense of a verb takes an object."""
    from content import vocab_jmdict_data, vocab_meanings_data
    from study.morphology import kata_to_hira

    reading = kata_to_hira(lemma_reading)
    senses = vocab_meanings_data.get(f"{lemma}::{reading}") or vocab_jmdict_data.get_senses(lemma, reading) or []
    first = set(senses[0].get("tags") or ()) if senses else set()
    return "vt" in first


def _numeral_token(t) -> bool:
    return bool(t.surface) and all(c in "0123456789０１２３４５６７８９一二三四五六七八九十百千万" for c in t.surface)


# What adds a thing to what the sentence said before it (plan 306).
_ADDING = ("のみならず", "だけでなく", "だけじゃなく", "ばかりか", "ばかりでなく", "に加えて", "にくわえて", "に限らず",
           "のほかに", "以外にも", "その上、", "おまけに")


def _added_to_before(tokens, k: int) -> bool:
    """Whether the noun at tokens[k] is added to what its sentence said
    before it: a list joined by や (AやBまで), or a phrase that adds
    (のみならず, だけでなく, に加えて, a verb's 上に)."""
    start = k
    while start > 0 and not (tokens[start - 1].pos == "symbol" and tokens[start - 1].surface in _UTTERANCE_ENDS):
        start -= 1
    before = tokens[start:k]
    text = "".join(u.surface for u in before)
    if any(w in text for w in _ADDING):
        return True
    for n, u in enumerate(before):
        if u.pos == "particle" and u.surface == "や" and not u.conjunctive and n > 0 and before[n - 1].pos in ("noun", "suffix"):
            return True
        if u.surface == "上" and n > 0 and before[n - 1].pos in ("verb", "auxiliary") \
                and n + 1 < len(before) and before[n + 1].surface == "に":
            return True
    return False


def _after_a_plain_form(tokens, i: int) -> bool:
    """Whether tokens[i] follows a verb or an ending in its plain form
    (plan 272): 亡くなるまで, "until he died"; 走っただけ, "only ran"."""
    if i < 1:
        return False
    prev = tokens[i - 1]
    # (...or a suffix that inflects as a verb: 怖がるだけ, plan 314)
    return (prev.pos in ("verb", "auxiliary") or (prev.pos == "suffix" and prev.ctype.startswith("五段"))) \
        and _form_head(prev.cform) in ("終止形", "連体形")


def _before_another_attribute(tokens, k: int) -> bool:
    """Whether tokens[k:] are a な-adjective's word and its な, then the
    noun both describe (plan 314): the しずかなおてら of すきなしずかなおてら."""
    t = tokens[k] if k < len(tokens) else None
    return (t is not None and t.pos == "other" and k + 2 < len(tokens) and _is_copula(tokens[k + 1])
            and tokens[k + 1].surface == "な" and (tokens[k + 2].pos in ("noun", "pronoun") or (
                tokens[k + 2].pos == "prefix" and k + 3 < len(tokens) and tokens[k + 3].pos == "noun")))


def _adjective_spans(tokens):
    """い形容詞／な形容詞 where its lesson's forms are written: the な a
    な-adjective takes before a noun (しずかな店), and an い-adjective's
    own negative and past (高くない, 高かった). The dictionary form in
    front of a noun is the word and nothing to point at."""
    out = []
    for i, t in enumerate(tokens):
        nxt = tokens[i + 1] if i + 1 < len(tokens) else None
        after = tokens[i + 2] if i + 2 < len(tokens) else None
        if (_is_copula(t) and t.lemma == "だ" and _form_head(t.cform) == "連体形"
                and i > 0 and tokens[i - 1].pos in ("other", "noun", "suffix")
                and nxt is not None and (nxt.pos in ("noun", "pronoun")
                                         # (plan 272: 貴重なお時間, 重大な不具合; 豊かなばかり,
                                         # 意外なほど; 経済的な豊かさ)
                                         or (nxt.pos == "prefix" and after is not None and after.pos == "noun")
                                         or (nxt.surface in ("ほど", "ばかり") and nxt.pos == "particle")
                                         or (nxt.pos == "other" and after is not None and after.pos == "suffix"
                                             and after.surface in ("さ", "み"))
                                         # (...or another な-adjective and its な, then the
                                         # noun: すきなしずかなおてら, plan 314)
                                         or _before_another_attribute(tokens, i + 1))):
            # Before a noun: the な of しずかなのだ is the copula before
            # の (〜んです／〜のです), not an attribute.
            out.append((t.start, t.end))
        elif t.pos == "adjective" and t.lemma not in ("無い", "ない") and nxt is not None:
            if t.cform == "連用形-促音便" and nxt.lemma == "た" and not nxt.cform.startswith("仮定形"):
                out.append((t.start, nxt.end))       # (安かったら is 〜たら's)
            elif t.cform.startswith("連用形") and t.surface.endswith("く") and nxt.lemma in ("無い", "ない"):
                out.append((t.start, nxt.end))
            elif t.cform.startswith("連用形") and t.surface.endswith("く") and nxt.lemma in ("有る", "ある") \
                    and after is not None and after.lemma == "ます" and after.surface.startswith("ませ"):
                out.append((t.start, nxt.end))       # 悪くありません: the polite negative (plan 272)
    return out


def _plain_past_spans(tokens):
    """た形 〜た: the past auxiliary た (だ after ん or い音便: 読んだ) on
    a verb or on an auxiliary other than the polite ます and です, whose
    pasts are 〜ました and でした. An い-adjective's かった is
    い形容詞／な形容詞's, which encloses it."""
    out = []
    for i, t in enumerate(tokens):
        if t.pos != "auxiliary" or t.lemma != "た" or i == 0 or t.cform.startswith("仮定形"):
            continue  # たら is 〜たら's
        prev = tokens[i - 1]
        if (prev.pos == "verb" or (prev.pos == "auxiliary" and prev.lemma not in ("ます", "です"))
                or (prev.pos == "adjective" and prev.lemma in ("無い", "ない"))):
            out.append((t.start, t.end))
    return out


def _a_word_of_its_own(surface: str) -> bool:
    """Whether the deck or JMdict holds `surface` as a word: 思わず,
    "involuntarily", 絶えず, 親知らず (a wisdom tooth) -- a ず inside one
    is that word's, no negative to point at (plan 272)."""
    from study.card_lookup import is_a_word
    return is_a_word(surface)


def _plain_negative_spans(tokens):
    """ない形 〜ない: the negative auxiliary ない in any of its forms
    (ない, なかっ, なく, なけれ) on a verb or on an auxiliary (食べられない,
    行かせない), and ない standing for ある after が, は or も (お金がない),
    as the lesson says ある becomes. Not じゃない or ではない, the
    copula's negative (です／だ)."""
    out = []
    for i, t in enumerate(tokens):
        if i == 0:
            continue
        prev = tokens[i - 1]
        if t.pos == "auxiliary" and t.lemma == "ない" and prev.pos in ("verb", "auxiliary"):
            # The ならない / いけない that closes an obligation
            # (〜なければなりません, 〜てはいけません, 〜ないといけない) is
            # that construction's, whose span can stop short of it.
            # (...but は only after a て: むだにはならない, "won't go to
            # waste", is なる's own negative, plan 272)
            obliged = (prev.lemma in ("成る", "行ける", "いける") and i >= 2
                       and tokens[i - 2].pos == "particle" and tokens[i - 2].surface in ("ば", "は", "と", "ちゃ", "じゃ")
                       and not (tokens[i - 2].surface == "は" and not (
                           i >= 3 and tokens[i - 3].conjunctive and tokens[i - 3].surface in ("て", "で"))))
            if not obliged:
                out.append((t.start, t.end))
        elif (t.pos == "adjective" and t.lemma in ("無い", "ない") and prev.pos == "particle"
              and prev.surface in ("が", "は", "も") and not (i >= 2 and tokens[i - 2].surface == "で")):
            out.append((t.start, t.end))
        elif (t.pos == "auxiliary" and t.lemma == "ず" and prev.pos in ("verb", "auxiliary") and prev.lemma != "ます"
              and t.surface in ("ず", "ぬ", "ざる", "ざれ", "ざら", "ね", "ん")
              and not _a_word_of_its_own(prev.surface + t.surface)
              and not (prev.surface in ("いわ", "言わ") and i >= 2 and tokens[i - 2].surface == "と")):
            # The negative written: 頼らず, 至らぬ点, 働かざる者, 作らねば, and
            # the spoken わからん (plan 272). Its longer points (〜ずに,
            # 〜ざるを得ない, 〜ねばならない) take it over.
            out.append((t.start, t.end))
    return out


# ── A request that ends the sentence (plan 150) ─────────────────
_UTTERANCE_ENDS = frozenset("。！？!?」』")
# (や is Kansai's よ: もうちょっとおってや, plan 272)
_SOFTENERS = frozenset({"ね", "よ", "な", "ねえ", "よね", "や"})


def _sentence_final(tokens, i: int) -> bool:
    """Whether tokens[i] ends its sentence: nothing after it but a
    softening particle (ね, よ) before 。！？, a closing quote, or the end
    of the text. A trailing-off …, a comma, or any word says the
    sentence goes on (or was left hanging, お腹が空いて…)."""
    for u in tokens[i + 1:]:
        if u.pos == "symbol":
            return u.surface in _UTTERANCE_ENDS or _ends_a_line(u)
        # (drawn out too: 来てね〜, plan 272)
        if u.pos == "particle" and u.surface.rstrip("〜ー～") in _SOFTENERS:
            continue
        return False
    return True


def _ends_a_line(u) -> bool:
    """Whether the mark `u` is a post's emoji, its hashtag or the bracket
    of an aside after it, which ends its line as 。 would: 来てね〜🎮
    #ゲーム ends on ね, やめてよー（笑） on よ. A space does not (儚き夢よ
    いずこへ calls out to the dream)."""
    return u.surface in ("#", "＃", "（", "(") or any(ord(c) >= 0x1F000 for c in u.surface)


def _then_a_call(tokens, i: int) -> bool:
    """Whether all that follows tokens[i] is the name of whoever is
    asked, after a comma: よく聞いて、ソラ。 見ないでよ、バカ！ -- a call
    ends nothing a clause could go on from (plan 272)."""
    k = i + 1
    while k < len(tokens) and tokens[k].pos == "particle" and tokens[k].surface in _SOFTENERS:
        k += 1
    return k < len(tokens) and tokens[k].surface in _COMMAS and _a_call_from(tokens, k)


def _a_call_from(tokens, k: int) -> bool:
    """Whether the comma at tokens[k] is followed by a call alone -- a
    name or a word said to someone, up to three words, then the end."""
    rest = tokens[k + 1:]
    words = 0
    for u in rest:
        if u.pos == "symbol":
            return 0 < words and u.surface in _UTTERANCE_ENDS
        if u.pos == "prefix" and u.surface in ("お", "ご", "御") and words == 0:
            continue                    # (早く来て、お母さん！)
        if u.pos not in ("noun", "pronoun", "suffix", "interjection") or words == 3:
            return False
        if u.pos == "noun" and not (u.proper or u.name_kind or u.surface in _ADDRESSED or (
                k + 2 + words < len(tokens) and tokens[k + 2 + words].pos == "suffix")):
            return False                # (駆け上がって、クロス！: a play called, nobody called to, plan 272)
        words += 1
    return 0 < words


# The words one calls someone by (plan 272): 見ないでよ、バカ！
_ADDRESSED = frozenset({"バカ", "ばか", "馬鹿", "アホ", "あほ", "お前", "おまえ", "君", "きみ", "あなた", "あんた", "みんな",
                        "皆", "皆さん", "先生", "先輩", "社長", "部長", "課長", "店長", "母", "父", "兄", "姉", "兄貴",
                        "姉貴", "坊や", "坊主", "嬢ちゃん", "お嬢さん", "子供", "子ども", "あんたら", "お前ら", "諸君",
                        "ママ", "パパ", "ねえちゃん", "にいちゃん", "おじさん", "おばさん", "じいちゃん", "ばあちゃん"})


def _then_a_plea(tokens, i: int) -> bool:
    """Whether all that follows the て at tokens[i], after a comma, is the
    plea a request is said with: それ貸して、ちょっとだけでいいから;
    手伝って、お願いだから; 来て、頼むから -- no clause the て goes on to
    (plan 272)."""
    if i + 1 >= len(tokens) or tokens[i + 1].surface not in _COMMAS:
        return False
    rest = tokens[i + 2:_sentence_end(tokens, i + 1)]
    if not rest or len(rest) > 7 or rest[-1].surface not in ("から", "ので", "よ", "ね"):
        return False
    # (いい after で or でも, "… is fine": never 〜ほうがいい, advice)
    pleads = any(u.lemma in ("頼む", "願い") or u.surface in ("お願い", "頼む", "頼むよ", "願い") or (
        (u.lemma in ("良い", "いい", "よい") or u.surface == "いい") and k > 0 and rest[k - 1].surface in ("で", "でも"))
        for k, u in enumerate(rest))
    return pleads and not any(u.pos == "verb" and u.lemma not in ("頼む",) for u in rest)


def _asks_and_ends(tokens, i: int) -> bool:
    """Whether the て or ないで at tokens[i] ends what it asks: the
    sentence's end, a call after a comma (よく聞いて、ソラ。), or 待って
    opening a sentence before one, "wait" (待って、この猫ちゃんの…)."""
    if _sentence_final(tokens, i) or _then_a_call(tokens, i) or _then_a_plea(tokens, i):
        return True
    # (心配しないでよ、すぐ戻るから: よ before the comma closes what is
    # asked, plan 306)
    if i + 2 < len(tokens) and tokens[i + 1].pos == "particle" and tokens[i + 1].surface.rstrip("〜ー～") == "よ" \
            and tokens[i + 2].surface in _COMMAS:
        return True
    comma = i + 1 + (i + 1 < len(tokens) and tokens[i + 1].pos == "particle" and tokens[i + 1].surface == "ね")
    opens = i >= 1 and comma < len(tokens) and tokens[comma].surface in _COMMAS and _sentence_start(tokens, i) >= i - 2
    # (見て、あの子、…: "look!", and what to look at is said next, a
    # scene of its own -- never 見て、わかった or 見て、彼は笑った。, the
    # looker's own next step, plan 306)
    return opens and (tokens[i - 1].lemma == "待つ" or (tokens[i - 1].lemma in ("見る", "聞く")
                                                      and _then_a_scene(tokens, comma + 1)))


_PLACE_DEMONSTRATIVES = frozenset({"ここ", "そこ", "あそこ", "こっち", "そっち", "あっち", "こちら", "そちら", "あちら"})


def _then_a_scene(tokens, k: int) -> bool:
    """Whether the sentence from tokens[k] on is a scene of its own --
    a subject or a topic of its own (あの子、, 空が, 私ね, あの人転んだ,
    虹だよ, あそこに), and no story told in the past (見て、彼はにっこり
    笑った。, 聞いて、空が暗くなったのに気づいた。): what a "look!" or a
    "listen!" points at, never the looker's next step (plan 306)."""
    end = _sentence_end(tokens, k - 1)
    last = next((tokens[j] for j in range(end - 1, k - 1, -1) if tokens[j].pos != "symbol"), None)
    if last is None or ((end >= len(tokens) or tokens[end].surface == "。") and last.pos == "auxiliary"
                        and last.lemma == "た"):
        return False
    for j in range(k, end - 1):
        u, after = tokens[j], tokens[j + 1]
        if u.pos not in ("noun", "pronoun") or u.verbal or after.pos in ("noun", "suffix"):
            continue
        if (after.pos == "particle" and after.surface in ("が", "は", "も", "ね", "って")) \
                or (after.pos == "symbol" and after.surface in _COMMAS) or after.pos in ("adverb", "adjective") \
                or (after.pos == "verb" and after.lemma != "為る") \
                or (after.pos == "auxiliary" and after.lemma in ("だ", "です")) \
                or (u.surface in _PLACE_DEMONSTRATIVES and after.surface == "に"):
            return True
    return False


def _sentence_end(tokens, i: int) -> int:
    for k in range(i + 1, len(tokens)):
        if tokens[k].pos == "symbol" and tokens[k].surface in _UTTERANCE_ENDS:
            return k
    return len(tokens)


def _sentence_start(tokens, i: int) -> int:
    for k in range(i - 1, -1, -1):
        if tokens[k].pos == "symbol" and tokens[k].surface in _UTTERANCE_ENDS | frozenset("「『"):
            return k + 1
    return 0


def _casual_request_spans(tokens):
    """〜て／〜ないで（依頼）: a verb's て, or ないで, that ends the
    sentence -- 待って, 会いにきて, 見てね, 行かないで. Not one the
    sentence goes on after (a link, or ないで's "without doing"), and not
    one whose sentence has a subject marked by が: 電車が遅れて。 answers
    "why?" (the train was late), it asks nobody for anything."""
    out = []
    for i, t in enumerate(tokens):
        # (drawn out too: 教えて〜, plan 272)
        if i == 0 or not (t.conjunctive and t.surface.rstrip("〜ー～") in ("て", "で")):
            continue
        prev = tokens[i - 1]
        # (ないで, never なくて: 信じられなくて。 trails off on a reason, plan 272)
        negative = prev.pos == "auxiliary" and prev.lemma == "ない" and t.surface.startswith("で")
        # (〜ておく said short: 空けといてね, 始めといて; 〜ている: 待ってて,
        # plan 272)
        kept = prev.pos == "auxiliary" and (prev.surface in ("とい", "どい") or (prev.surface in ("て", "で")
                                                                              and prev.lemma in ("てる", "でる")))
        # (said twice, the first is the request too: 待って待って, plan 272)
        twice = (i + 2 < len(tokens) and tokens[i + 1].lemma == prev.lemma and tokens[i + 1].pos == "verb"
                 and tokens[i + 2].conjunctive and tokens[i + 2].surface in ("て", "で"))
        again = (i >= 3 and tokens[i - 2].conjunctive and tokens[i - 2].surface in ("て", "で")
                 and tokens[i - 3].lemma == prev.lemma)
        # (え、待って、これ…: "wait!", said before what one means, plan 272)
        hold = (prev.lemma == "待つ" and i + 1 < len(tokens) and tokens[i + 1].pos == "symbol"
                and tokens[i + 1].surface in _COMMAS and (i < 2 or tokens[i - 2].pos in ("symbol", "interjection")
                                                           or tokens[i - 2].surface in ("ちょっと", "ちょ")))
        if prev.pos == "verb" and not prev.cform.startswith("連用形"):
            continue                    # (寝るで: the west's で after a plain verb, "you know", plan 272)
        if prev.lemma in ("思う", "思える") and i >= 2 and tokens[i - 2].pos == "particle" \
                and tokens[i - 2].surface in ("と", "って"):
            continue                    # (見てみるかと思って: "thinking …", a line that goes on, plan 348)
        if not (prev.pos == "verb" or negative or kept) or not (_asks_and_ends(tokens, i) or twice or hold or (
                again and i + 1 < len(tokens) and tokens[i + 1].pos == "symbol")):
            continue
        start = _clause_start_of(tokens, i)
        if any(u.pos == "particle" and u.surface == "が" and not u.conjunctive and not _ga_of_a_noun(tokens, k, i)
               and not (k >= 1 and tokens[k - 1].surface in _YOU)
               for k, u in enumerate(tokens[start:i], start=start)):
            continue
        if _told_of_the_past(tokens, i):
            continue
        out.append((prev.start if negative else t.start, t.end))
    return out


# Who is asked: 今日はあなたが決めて, あとかたづけはそっちがやってね ask the
# listener, its が and all (plan 306).
_YOU = frozenset({"あなた", "貴方", "あんた", "君", "きみ", "お前", "おまえ", "そっち", "そちら"})
# Words of a day gone by: a request asks for what is still to be done,
# so 先週、腰を痛めてね tells what happened, "…, you see" (plan 306).
_PAST_DAYS = frozenset({"昨日", "きのう", "先週", "せんしゅう", "先月", "せんげつ", "去年", "きょねん", "昨年",
                        "さくねん", "おととい", "一昨日", "この間", "こないだ", "先日", "せんじつ", "昨夜", "ゆうべ",
                        "さっき", "先ほど", "さきほど"})


def _told_of_the_past(tokens, i: int) -> bool:
    """Whether the sentence of the て at tokens[i] says a day gone by
    of its own verb -- 昨日、駅で財布を落としてな -- and not inside a
    clause that modifies a noun (昨日買った本を読んで asks), nor in a
    clause of its own before it (昨日休んだから、今日は早く来てね)."""
    start = _sentence_start(tokens, i)
    start = next((k + 1 for k in range(i - 1, start - 1, -1)
                  if tokens[k].pos == "particle" and tokens[k].surface in _CLAUSE_CLOSERS), start)
    for k in range(start, i):
        u = tokens[k]
        if u.pos in ("noun", "adverb") and (u.surface in _PAST_DAYS or (u.surface == "間" and k > 0 and tokens[k - 1].surface == "この")):
            if not _ga_of_a_noun(tokens, k - 1, i):
                return True
    return False


def _ga_of_a_noun(tokens, k: int, i: int) -> bool:
    """Whether the が at tokens[k] is the subject of a clause that
    modifies a noun before tokens[i]: お父さんが作った電車を運転してね
    asks the listener, whoever made the train (plan 306)."""
    return any(tokens[j].pos in ("verb", "auxiliary", "adjective") and tokens[j].cform.startswith(("連体形", "終止形"))
               and tokens[j + 1].pos in ("noun", "pronoun") for j in range(k + 1, i - 1))


# What closes a clause that gives a reason or a condition before the one
# it is said of (plan 272).
_CLAUSE_CLOSERS = frozenset({"から", "ので", "けど", "けれど", "けれども", "のに", "し", "ば", "たら"})


def _ends_a_condition(tokens, k: int) -> bool:
    """Whether tokens[k] closes a clause of reason or condition before the
    one it is said of: a particle of _CLAUSE_CLOSERS, and the conditions
    the tokenizer files otherwise (plan 314) -- たら and なら, which are
    auxiliaries to it (時間があったら来てね, 都合が悪いなら言ってね), a
    conditional と (春になると), ても (雨が降っても) and まで after a verb
    (私が行くまで待ってて)."""
    u = tokens[k]
    if u.pos == "particle" and u.surface in _CLAUSE_CLOSERS:
        return True
    if u.pos == "auxiliary" and u.surface in ("たら", "だら", "なら", "ならば") and u.cform.startswith("仮定形"):
        return True
    if u.pos == "particle" and u.surface == "と" and u.conjunctive:
        return True
    prev = tokens[k - 1] if k > 0 else None
    if prev is None:
        return False
    if u.pos == "particle" and u.surface == "も" and prev.conjunctive and prev.surface in ("て", "で"):
        return True
    return u.pos == "particle" and u.surface == "まで" and _after_a_plain_form(tokens, k)


def _clause_start_of(tokens, i: int) -> int:
    """Where the clause tokens[i] closes opens: after the comma or the
    から of the clause before it -- 道が滑りやすいから、気をつけてね asks
    the listener, whatever the road does (and 時間があったら来てね, plan
    314: _ends_a_condition)."""
    start = _sentence_start(tokens, i)
    for k in range(i - 1, start - 1, -1):
        u = tokens[k]
        if (u.pos == "symbol" and u.surface in _COMMAS) or _ends_a_condition(tokens, k):
            return k + 1
    return start


# Points that are a clause joined to another: where nothing follows,
# the letters are something else. 行かないで！ asks "don't go" (the
# request above), and is not 〜ないで's "without doing" (plan 150).
_NEEDS_A_CLAUSE = frozenset({"〜ないで", "〜て、〜て"})


def _ends_its_sentence(tokens, end: int) -> bool:
    for i, t in enumerate(tokens):
        if t.end == end:
            return _asks_and_ends(tokens, i)
    return False


# ── Particles a lesson reads one way and a sentence another (plan 150) ──
# でも, とは and とか are two particles each to the tokenizer wherever
# they stand (で + も, と + は, と + か), so it cannot say which of their
# meanings a sentence has. Each point below is held to the shapes its
# own lesson teaches, and refused elsewhere: a key left unlit is a rule
# the learner can still look up, a wrong one is a rule they learn.

_PLACE_PRONOUNS = frozenset({"ここ", "そこ", "あそこ", "こちら", "そちら", "あちら", "こっち", "そっち", "あっち"})
# A question word by its dictionary form, which the kana spellings share
# (だれ is 誰, なん is 何, いつ is 何時, どこ is 何処).
_QUESTION_LEMMAS = frozenset({"何", "誰", "何時", "何処", "何れ", "何方", "幾ら", "どう"})


def _index_at(tokens, start: int):
    for i, t in enumerate(tokens):
        if t.start == start:
            return i
    return None


def _index_from(tokens, start: int) -> int:
    """The index of the first token at or after `start`, or len(tokens)."""
    return next((i for i, t in enumerate(tokens) if t.start >= start), len(tokens))


def _is_question_word(t) -> bool:
    return t.lemma in _QUESTION_LEMMAS or t.surface in _QUESTION_WORDS


def _counter_after_nan(tokens, i: int) -> bool:
    """Whether tokens[i] is the counter of a 何 before it: 何人, 何度,
    何回, 何時 -- one character, which the tokenizer calls a suffix or a
    noun."""
    t = tokens[i]
    return (i >= 1 and tokens[i - 1].lemma == "何" and t.pos in ("suffix", "noun")
            and len(t.surface) == 1 and not ("\u3040" <= t.surface <= "\u30ff"))


_NUMERAL_CHARS = frozenset("〇一二三四五六七八九十百千万億兆0123456789０１２３４５６７８９何幾数")
_ONE_TOKEN_COUNTS = frozenset({"一人", "二人", "独り"})
# 何, 幾 and 数 alone count nothing: 何も is "nothing" (も's own lesson).
_NOT_A_COUNT = frozenset({"何", "幾", "数", "なに", "なん"})


def _sentence_after(tokens, end: int):
    out = []
    for t in (t for t in tokens if t.start >= end):
        if t.pos == "symbol" and t.surface in _UTTERANCE_ENDS:
            break
        out.append(t)
    return out


def _is_numeral(t) -> bool:
    """A number, or 何／幾／数 standing for one (何時間, 幾日, 数人)."""
    return t is not None and bool(t.surface) and t.pos in ("noun", "prefix", "pronoun") and all(
        c in _NUMERAL_CHARS for c in t.surface) or (t is not None and t.lemma == "一" and t.surface in ("ひと", "ふた")) or (
        # (a number in kana, as a picture book writes it: ひゃくねんも, plan 272)
        t is not None and t.pos == "noun" and t.surface in _KANA_NUMERALS and t.lemma and all(
            c in _NUMERAL_CHARS for c in t.lemma))


_KANA_NUMERALS = frozenset({"いち", "さん", "よん", "ろく", "なな", "はち", "きゅう", "じゅう", "ひゃく", "せん", "まん",
                            "にじゅう", "さんじゅう", "ごじゅう", "にひゃく", "さんびゃく", "ごひゃく", "ろっぴゃく",
                            "はっぴゃく", "いっせん", "さんぜん"})


def _counted_before(tokens, i: int):
    """The index where a number and its counter start, when they end
    right before tokens[i] -- 十時間, 三度, 何年間, 十二, だれ一人's 一人,
    ひとつ -- or None."""
    if i < 1:
        return None
    prev = tokens[i - 1]
    if prev.lemma in _ONE_TOKEN_COUNTS or (_is_numeral(prev) and prev.surface not in _NOT_A_COUNT):
        k = i - 1
    elif (prev.pos in ("suffix", "noun") and len(prev.surface) <= 2 and i >= 2
          and _is_numeral(tokens[i - 2]) and not _is_numeral(prev)):
        k = i - 2
    else:
        return None
    while k >= 1 and _is_numeral(tokens[k - 1]):
        k -= 1
    return k


# The counters the lesson names: its three, and the three its careful
# step adds (本 for long things, 冊 for books, 匹 for small animals).
_TAUGHT_COUNTERS = frozenset({"つ", "人", "枚", "本", "冊", "匹"})


def _counter_spans(tokens):
    """A counter the lesson teaches, after a number: 三本's 本 is no
    "book", nor 二冊's 冊 a word of its own (plan 151). 一人 and 二人
    are one token each."""
    out = []
    for i, t in enumerate(tokens):
        if t.lemma in _ONE_TOKEN_COUNTS and not t.surface.startswith("独"):
            # (独り is "alone", no count; 二人三脚 is a word, where
            # 二人とも is "both of them" and counts)
            if not (i + 1 < len(tokens) and tokens[i + 1].pos == "noun"):
                out.append((t.start, t.end))
        elif (t.surface in _TAUGHT_COUNTERS and t.pos in ("suffix", "noun") and i >= 1
              and _is_numeral(tokens[i - 1])):
            out.append((t.start, t.end))
    return out


def _emphatic_mo_spans(tokens):
    """〜も（強調）: a number and its counter, then も -- 十時間も, 三度も,
    一人も来なかった -- the amount stressed, no "also". Not もの after a
    number (五十種類もの), which the tokenizer reads as a noun."""
    out = []
    for i, t in enumerate(tokens):
        if t.pos != "particle" or t.surface != "も":
            continue
        k = _counted_before(tokens, i)
        if k is not None and tokens[i - 1].lemma not in _ORDINAL_COUNTERS:
            out.append((tokens[k].start, t.end))
    return out


# The counters that name one of a series, no amount (plan 314): さんばんも
# ここにきますか asks whether number three comes too -- no "as many as".
_ORDINAL_COUNTERS = frozenset({"番", "番目", "号", "位", "等", "番線", "号車", "号室", "番地", "丁目"})


def _must_at(tokens, i: int):
    """The index of the negative closing a "must" that opens at
    tokens[i]: なくてはいけない, and the halves its lesson says are mixed
    -- なくてはならない, なければいけない -- or None."""
    t = tokens[i]
    if not (t.lemma == "ない" and t.pos == "auxiliary") and not (
            # after the copula and an adjective, the negative is 無い
            # (静かでなければ, 高くなくては), never after a noun's が
            t.lemma == "無い" and i >= 1 and (_is_copula(tokens[i - 1])
                                             or (tokens[i - 1].pos == "adjective"
                                                 and tokens[i - 1].cform.startswith("連用形")))):
        return None
    if t.surface == "なく":
        j = i + 1
        if not (j + 1 < len(tokens) and tokens[j].surface == "て" and tokens[j + 1].surface == "は"):
            return None
        j += 2
    elif t.surface == "なけれ":
        j = i + 1
        if not (j < len(tokens) and tokens[j].surface == "ば"):
            return None
        j += 1
    else:
        return None
    if j >= len(tokens) or tokens[j].pos != "verb" or tokens[j].surface not in ("いけ", "なら", "なり"):
        return None
    if t.surface == "なけれ" and tokens[j].surface != "いけ":
        return None                     # なければならない is 〜なければなりません's
    k = j + 1
    if k < len(tokens) and tokens[k].lemma == "ない":
        return k
    if k + 1 < len(tokens) and tokens[k].lemma == "ます" and tokens[k + 1].lemma == "ず":
        return k + 1
    return None


def _must_spans(tokens):
    """〜なくてはいけない with the halves its lesson names as mixed
    (なくてはならない, なければいけない), which the letters of neither
    must-point cover and which otherwise read as an "if" (〜ば), a
    potential (いけ) and a prohibition (〜てはならない)."""
    out = []
    for i in range(len(tokens)):
        k = _must_at(tokens, i)
        if k is not None:
            out.append((tokens[i].start, tokens[k].end))
    return out


def _question_word_before(tokens, i: int) -> bool:
    """Whether tokens[i] follows a question word -- 誰でも, 何とか -- or a
    question word and its counter (何人でも, 何度でも)."""
    if i < 1:
        return False
    return _is_question_word(tokens[i - 1]) or (_counter_after_nan(tokens, i - 1))


def _negated(token) -> bool:
    return token.lemma in ("無い", "ない")


def _negative_at(tokens, k: int) -> bool:
    """ない, or ありません, at tokens[k]."""
    if k >= len(tokens):
        return False
    return _negated(tokens[k]) or (tokens[k].lemma in ("有る", "ある") and k + 1 < len(tokens)
                                   and tokens[k + 1].surface.startswith("ませ"))


def _copula_follows(tokens, k: int) -> bool:
    """Whether the word after tokens[k] (a も or は) makes it the
    copula's -- でもない, でもありません, でもあった: 外交官でもあった is
    "was a diplomat too", で the copula's and not the particle of
    place."""
    if k + 1 >= len(tokens):
        return False
    after = tokens[k + 1]
    return _negated(after) or after.lemma in ("有る", "ある")


# ── The embedded question (plan 152) ──────────────────────────
# 〜か（間接疑問） is written as one か, which the letters can never tell
# from the か that asks: the point is a clause holding a question word,
# closed by か and then handed to a verb of knowing, telling or thinking
# (いつ来るか知っていますか). Read by words, like every rule here, and
# held to the point's own lessons (_confirmed).

# Question words by lemma, adding what _QUESTION_WORDS leaves out: なぜ
# (何故), どんな, どの (何の), 幾つ's いく (幾), いかに, 何者.
_ASKING_LEMMAS = frozenset({"何", "誰", "何時", "何処", "何れ", "何方", "幾ら", "幾", "幾つ", "何故",
                            "どう", "どんな", "何の", "どなた", "如何に", "いかに", "何者"})

# What an embedded question is handed to: knowing, telling, asking,
# deciding, thinking, looking and worrying about which.
_TOLD_TO = frozenset({
    "知る", "分かる", "判る", "解る", "教える", "聞く", "訊く", "尋ねる", "考える", "調べる",
    "決める", "決まる", "覚える", "忘れる", "思い出す", "確かめる", "確認", "知らせる", "説明",
    "答える", "心配", "迷う", "相談", "話し合う", "想像", "予想", "見当", "興味", "気", "注目",
    "言う", "話す", "見る", "見せる", "書く", "理解", "判断", "記録", "数える", "比べる", "伺う",
    "存じる", "分析", "研究", "検討", "議論", "報告", "予測", "推測", "探す", "気付く", "気づく",
    "不明", "謎", "疑問", "ご存じ", "存知", "問う", "問題",
    # (plan 272: なにがいいか悩む, どれにするか選ぶ)
    "悩む", "選ぶ", "迷い", "悩み",
})

# A clause ends at a conjunctive particle, but not at the て of どうして
# nor the ば of どうすればいいか, whose question spans it.
_CLAUSE_JOINS = frozenset({"けど", "けれど", "けれども", "が", "から", "ので", "のに", "ても", "し"})

# The nouns a question is asked about, before は／が: これは何か, 原因は
# 何か, 試験はいつか. A person before は is the one who knows (彼は何か
# 知っている, "he knows something"), and there 何か is "something".
_ASKED_ABOUT = frozenset({
    "これ", "それ", "あれ", "ここ", "そこ", "あそこ", "こちら", "そちら", "の", "ん",
    "原因", "理由", "問題", "目的", "答え", "正解", "正体", "意味", "場所", "時間", "日時", "日付",
    "名前", "犯人", "相手", "誕生日", "締め切り", "締切", "期限", "値段", "住所", "番号", "趣味",
    "職業", "出身", "試験", "会議", "集合", "結果", "真相", "違い", "方法", "やり方", "行き先",
    "目的地", "次", "予定", "犯行", "目標", "中身", "内容", "作者", "持ち主", "首都", "出口",
    "入口", "トイレ", "会場", "故郷", "担当", "担当者", "責任者", "由来", "語源", "定義", "条件",
})

# What a count is handed to when it asks (学生は何人か知っていますか):
# knowing and telling only -- その問題は何度か説明した is "several times".
_KNOW = frozenset({"知る", "分かる", "判る", "解る", "教える", "聞く", "訊く", "尋ねる", "調べる", "確かめる",
                   "確認", "知らせる", "ご存じ", "存じる"})


def _idle_question_word(tokens, j: int) -> bool:
    """Whether the question word at tokens[j] asks nothing: 何か, 誰も,
    いつでも ("something", "nobody", "whenever"), with a counter between
    (いくつか, 何回か, 何度も: "several", "again and again") or a particle
    (誰にも, いつまでも, どこからか), and the set phrases どうしても and
    何となく."""
    k = j + 1
    if k < len(tokens) and tokens[k].pos in ("suffix", "noun") and len(tokens[k].surface) <= 2 \
            and tokens[k].pos != "pronoun" and tokens[j].lemma in ("何", "幾"):
        k += 1                                          # 何回か, 何人も, いくつか
    while k < len(tokens) and tokens[k].pos == "particle" and tokens[k].surface in ("に", "へ", "から", "まで", "と", "で"):
        if tokens[k].surface == "と" and k + 1 < len(tokens) and tokens[k + 1].pos == "verb":
            break                                       # 何と言ったか asks
        k += 1
    if k < len(tokens) and tokens[k].pos == "particle" and tokens[k].surface in ("か", "も", "でも"):
        return True
    words = "".join(t.surface for t in tokens[j:j + 4])
    return words.startswith(("どうしても", "何となく", "なんとなく"))


def _asks_in_clause(tokens, k: int) -> bool:
    """Whether a question word that asks stands in the clause the か at
    tokens[k] closes."""
    for j in range(k - 1, -1, -1):
        t = tokens[j]
        if t.pos == "symbol" or (t.pos == "particle" and (t.surface == "か" or
                                                          (t.conjunctive and t.surface in _CLAUSE_JOINS))):
            return False
        if (t.lemma in _ASKING_LEMMAS or t.surface in _QUESTION_WORDS) and not _idle_question_word(tokens, j):
            return True
    return False


def _handed_on(tokens, k: int, particles: bool) -> bool:
    """Whether what follows the か at tokens[k] takes the question in:
    the first predicate after it is a verb of knowing or telling --
    past a comma, an adverb, a person told (何を買ったか、彼に聞かれた),
    an honorific お (お教えください) -- or, `particles`, a case particle
    makes the question a noun (いつ来るかが問題だ, 何をするかは自由だ)."""
    after = tokens[k + 1:]
    if not after:
        return False
    first = after[0]
    if first.surface == "どう":
        return False                                   # かどうか: its own point
    if particles and first.pos == "particle" and first.surface in ("が", "は", "を", "も", "に", "で", "さえ"):
        if first.surface == "も" and len(after) > 1 and after[1].lemma in ("知れる", "しれる"):
            return False                               # かもしれない
        return True
    if first.surface == "と" and len(after) > 1 and after[1].surface in ("いう", "言う") \
            and len(after) > 2 and after[2].pos in ("noun", "pronoun"):
        return True                                    # 何を問うかという力 (plan 272)
    if first.pos == "particle" and first.surface in ("な", "ね", "よ", "しら", "と"):
        return False                                   # かな, かね, かと思う
    for t in after[:10]:
        if t.lemma in _TOLD_TO or t.surface in _TOLD_TO:
            return True
        if t.pos == "symbol" and t.surface not in _COMMAS:
            return False
        if t.pos in ("verb", "auxiliary") or (t.pos == "adjective" and not t.cform.startswith("連用形")):
            return False                               # the first predicate says nothing of knowing
    return False


def _asked_about(tokens, i: int) -> bool:
    """Whether the question word at tokens[i] is said of a noun asked
    about before は／が: これは何か, 原因は何か, 試験はいつか, 空が青いの
    はなぜか (plan 152)."""
    return (i >= 2 and tokens[i - 1].pos == "particle" and tokens[i - 1].surface in ("は", "が")
            and (tokens[i - 2].lemma in _ASKED_ABOUT or tokens[i - 2].surface in _ASKED_ABOUT))


def _embedded_question_at(tokens, k: int) -> bool:
    """Whether the か at tokens[k] closes an embedded question: a plain
    clause holding a question word (いつ来るか, 何をしているのか, どうすれば
    いいか, 何を食べようか), or the question word itself said of what is
    asked about (犯人は誰か, 会議は何時からか), then a verb that takes it
    in. Never a polite clause (いつ来ますか知っていますか, which its
    lesson marks wrong), a question at the end (いつ来るか。), 何だか
    ("somehow"), かどうか or かもしれない -- and never a question word
    said of a person (彼は何か知っている is "he knows something")."""
    t = tokens[k]
    if t.pos != "particle" or t.surface != "か" or k == 0:
        return False
    prev = tokens[k - 1]
    if prev.pos in ("verb", "adjective", "auxiliary"):
        if prev.lemma in ("ます", "です", "だ") or not prev.cform.startswith(("終止形", "連体形", "意志推量形")):
            return False
        return _asks_in_clause(tokens, k) and _handed_on(tokens, k, particles=True)
    if prev.pos == "particle" and prev.surface in ("の", "ん") and k >= 2:
        # のか: 何をしているのか, なぜなのか
        before = tokens[k - 2]
        if before.pos in ("verb", "adjective", "auxiliary") or before.surface == "な":
            return _asks_in_clause(tokens, k - 1) and _handed_on(tokens, k, particles=True)
    # The question word itself before か, a counter or a particle between
    # (何時か, 何人か, 何時からか, いつまでか, 誰のか): said of what is
    # asked about, or it is "some-".
    j = k - 1
    if prev.pos == "particle" and prev.surface in ("から", "まで", "の", "へ") and j >= 1:
        j -= 1
    counted = (tokens[j].pos in ("suffix", "noun") and j >= 1 and tokens[j - 1].lemma in ("何", "幾")
               and len(tokens[j].surface) <= 2)
    if counted:
        j -= 1
    head = tokens[j]
    if head.lemma in _ASKING_LEMMAS or head.surface in _QUESTION_WORDS:
        # どこの誰か: two question words asking together
        paired = (j >= 2 and tokens[j - 1].surface == "の"
                  and (tokens[j - 2].lemma in _ASKING_LEMMAS or tokens[j - 2].surface in _QUESTION_WORDS))
        if not (paired or _asked_about(tokens, j)) or not _handed_on(tokens, k, particles=False):
            return False
        if counted:
            told = next((x for x in tokens[k + 1:] if x.lemma in _TOLD_TO or x.surface in _TOLD_TO), None)
            return told is not None and (told.lemma in _KNOW or told.surface in _KNOW)
        return True
    if prev.pos in ("noun", "pronoun", "suffix", "other"):
        # どんな人か知りたい: a noun closing a clause that asks. Only a
        # verb that takes a question in, never a particle (何かが is
        # "something").
        return _asks_in_clause(tokens, k) and _handed_on(tokens, k, particles=False)
    return False


def _nandaka(tokens, i: int) -> bool:
    """なんだか ("somehow", "sort of"): 何 + だ + か to the tokenizer,
    and no question."""
    return i >= 2 and tokens[i - 1].surface == "だ" and tokens[i - 2].lemma == "何"


def _embedded_question_spans(tokens):
    return [(t.start, t.end) for k, t in enumerate(tokens) if _embedded_question_at(tokens, k)]


def _indefinite_spans(tokens):
    """何か／誰か／どこか with any question word (plan 272): the か that
    makes it "some-" -- いくつか "a few", 何人か "some people", 何年か後
    "some years later", どちらか "one or the other", いつか "some day",
    どこからか "from somewhere". Never the か of a question, at the end
    of what is said or of a question set inside a sentence (何をするか
    決める), nor かどうか."""
    out = []
    for i, t in enumerate(tokens):
        # (いくつ is 幾 + つ to the tokenizer, 幾夜 幾 + 夜)
        counted = t.lemma == "幾" and i + 1 < len(tokens) and tokens[i + 1].pos in ("suffix", "noun") \
            and tokens[i + 1].start == t.end
        if not (_is_question_word(t) or counted) or t.lemma == "どう" or t.surface == "どう":
            continue
        j = i + 1
        if j < len(tokens) and (counted or _counter_after_nan(tokens, j) or (tokens[j].counter and t.lemma == "何")):
            j += 1
        if j < len(tokens) and tokens[j].pos == "particle" and tokens[j].surface in ("から", "へ", "で", "に", "まで"):
            j += 1
        if not (j < len(tokens) and tokens[j].surface == "か" and tokens[j].pos == "particle"):
            continue
        nxt = tokens[j + 1] if j + 1 < len(tokens) else None
        if nxt is None or (nxt.pos == "symbol" and nxt.surface in _UTTERANCE_ENDS) or nxt.surface in ("どう", "否か") \
                or _embedded_question_at(tokens, j):
            continue
        if j == i + 1 and (_deck_word_whole(tokens, i) or t.surface + "か" in ("何か", "なにか", "誰か", "だれか", "どこか")):
            continue                    # いつか, なぜか, なんか: a word whole; 何か, the letters' point
        out.append((t.start, tokens[j].end))
    return out


def _deck_word_whole(tokens, i: int) -> bool:
    """Whether the breakdown folds tokens[i] and the particles after it
    into one deck word (いつか "some day", なぜか "somehow"), which no
    point may then cut back apart."""
    from study.card_lookup import resolve_pool_whole_word, resolve_whole_word
    return resolve_whole_word(tokens, i) is not None or resolve_pool_whole_word(tokens, i) is not None


def _te_bakari_spans(tokens):
    """〜てばかりいる with いる left off (plan 272): 寝てばかりだ, 文句を
    言ってばかりで何もしない, 先生にこびてばかり。 -- a て, ばかり, and the
    copula, a comma or the end; or いる, as the lessons write it."""
    out = []
    for i, t in enumerate(tokens[:-1]):
        if not (t.conjunctive and t.surface in ("て", "で") and i > 0 and tokens[i - 1].pos in ("verb", "auxiliary")):
            continue
        b = tokens[i + 1]
        if b.surface != "ばかり" or b.start != t.end:
            continue
        nxt = tokens[i + 2] if i + 2 < len(tokens) else None
        if nxt is None or nxt.pos == "symbol" or _is_copula(nxt) or nxt.lemma in ("居る", "いる") \
                or (nxt.pos == "particle" and nxt.surface in ("で", "じゃ", "も", "だ")):
            out.append((t.start, b.end))
    return out


def _must_neba_spans(tokens):
    """〜なければなりません written as of old (plan 272): 行かねばならない,
    考えねばならぬ, せねばなりません -- the negative's ね, ば, then なる
    in the negative."""
    out = []
    for i, t in enumerate(tokens[:-3]):
        if not (t.surface == "ね" and t.pos == "auxiliary" and t.lemma == "ず"):
            continue
        ba, naru, neg = tokens[i + 1], tokens[i + 2], tokens[i + 3]
        if ba.surface != "ば" or naru.lemma not in ("成る", "なる") or not naru.surface.startswith("なら") \
                and not naru.surface.startswith("なり"):
            continue
        if neg.lemma in ("ない", "ぬ", "ず") or (neg.lemma == "ます" and i + 4 < len(tokens)
                                               and tokens[i + 4].lemma in ("ぬ", "ず")):
            end = tokens[i + 4].end if neg.lemma == "ます" else neg.end
            out.append((t.start, end))
    return out


def _any_spans(tokens):
    """何でも／誰でも／いつでも／どこでも: a question word, then でも --
    in kana too (だれでも, なんでも), with a counter (何度でも) or a case
    particle between (誰にでも, どこにでも, 誰とでも). Not いつまでも
    ("for ever"), which has no で; not 何でもない, the set phrase "it's
    nothing", whose でもない is the copula's; not 何でも、 opening a
    sentence, which is "apparently" and no "anything"."""
    out = []
    for i, _t in enumerate(tokens):
        found = _any_at(tokens, i)
        if found is not None and not _any_refused(tokens, i, found):
            out.append((tokens[i].start, tokens[found].end))
    return out


def _any_at(tokens, i: int):
    """The index of the も closing a question word + でも that starts at
    tokens[i], or None."""
    t = tokens[i]
    if not _is_question_word(t):
        return None
    j = i + 1
    if j < len(tokens) and _counter_after_nan(tokens, j):
        j += 1
    if j < len(tokens) and tokens[j].pos == "particle" and tokens[j].surface in ("に", "と", "から", "へ"):
        j += 1
    if (j + 1 < len(tokens) and tokens[j].surface == "で" and tokens[j + 1].surface == "も"
            and tokens[j + 1].pos == "particle"):
        return j + 1
    return None


def _any_refused(tokens, i: int, k: int) -> bool:
    """何でもない (the copula's でもない: "it's nothing"), and 何でも、
    opening a sentence ("apparently")."""
    if _negative_at(tokens, k + 1):
        return True
    return (tokens[i].lemma == "何" and _sentence_start(tokens, i) == i and k + 1 < len(tokens)
            and tokens[k + 1].surface in _COMMAS)


def _filler_ano(tokens, start: int, end: int, _segments) -> bool:
    """あのね, あのさ: "hey, you know", a filler that opens what is said,
    no demonstrative "that" (plan 272)."""
    i = _index_at(tokens, start)
    if i is None or tokens[i].surface != "あの" or i + 1 >= len(tokens):
        return False
    return tokens[i + 1].surface.rstrip("ーぇえ") in ("ね", "さ", "な") and tokens[i + 1].pos == "particle"


def _demo_refused(tokens, start: int, end: int, _segments) -> bool:
    """〜でも is a noun + でも: an example offered (お茶でも), or "even"
    (子どもでも). Not opening a sentence, where でも is "but"; not after
    a question word (誰でも is "anyone", its own
    point above), not after a place (ここでも is here + too: で of
    place, も "also"), and not before ある or ない, where で is the
    copula's (外交官でもあった, 学生でもない)."""
    i = _index_at(tokens, start)
    if i is None or i + 1 >= len(tokens):
        return False
    if _opens_sentence(tokens, i):
        return True                  # でも、…: "but", which its lesson says it is not
    if _question_word_before(tokens, i):
        return True
    if i >= 1 and tokens[i - 1].surface in _PLACE_PRONOUNS:
        return True
    if i >= 1 and _a_place_or_tool(tokens[i - 1]) and i + 2 < len(tokens) \
            and tokens[i + 2].lemma not in ("良い", "いい", "よい", "構う"):
        return True                  # コピー機でもできます: at the copier too (plan 272)
    if i >= 2 and tokens[i - 1].pos == "noun" and tokens[i - 1].surface in _WHERE_AND_IN_WHAT \
            and tokens[i - 2].pos == "particle" and tokens[i - 2].surface == "の":
        return True                  # 家の中でも, 専門家の間でも, お金の面でも (plan 306)
    return _copula_follows(tokens, i + 1) or _a_pair_the_copula_closes(tokens, i + 1)


# What a で of where, or of in what respect, follows after a noun and
# its の (plan 306): 家の中で, 専門家の間で, お金の面で, 野球の世界で -- with
# も, "even inside the house", never 〜でも's "or something" nor its
# "even" (子どもでも), where でも stands for が. Never 前 or 後, where
# でも is "even" of a time (試験の前でも).
_WHERE_AND_IN_WHAT = frozenset({"中", "間", "外", "内", "横", "奥", "隣", "側", "周り", "近く", "裏", "底",
                                "面", "点", "世界", "分野", "業界"})


def _a_pair_the_copula_closes(tokens, k: int) -> bool:
    """Whether the も at tokens[k] opens a pair whose second half the
    copula's ない or ある closes (plan 306): 学者でも辞書でもなく, 恥でも何で
    もない -- the first で is the copula's, as the second is."""
    j = k + 1
    while j < len(tokens) and j - k <= 3 and tokens[j].pos in ("noun", "pronoun", "suffix", "prefix"):
        j += 1
    return j > k + 1 and j + 1 < len(tokens) and tokens[j].surface == "で" and tokens[j + 1].surface == "も" \
        and tokens[j + 1].pos == "particle" and _copula_follows(tokens, j + 1)


# What a で of place or means is said after (plan 272): コンビニで, コピー機で.
_PLACE_OR_TOOL_ENDINGS = tuple("機店館局駅室所場港院園器") + ("コンビニ", "ネット", "オンライン", "アプリ", "スマホ",
                                                         "パソコン", "電話", "メール")


def _a_place_or_tool(t) -> bool:
    from study.card_lookup import _PLACES
    if t.proper:
        return t.name_kind == "place"            # 日本でも, 大阪でも; never 太郎でも, "even Taro"
    return t.pos == "noun" and (t.surface in _PLACES or t.surface.endswith(_PLACE_OR_TOOL_ENDINGS))


def _opens_sentence(tokens, i: int) -> bool:
    prev = _before_token(tokens[i].start, tokens)
    return prev is None or (prev.pos == "symbol" and (prev.surface in _SENTENCE_ENDS or prev.surface in _OPENERS))


# Words after which a clause + とは is surprise ("to think that...!"):
# 驚いた, 意外だ, 夢にも思わなかった (_surprised).
_SURPRISE = frozenset({"驚く", "驚き", "びっくり", "意外", "夢", "まさか"})
# ...and after a clause, a judgement of what it was: この程度で音を上げる
# とは情けない, "to think you'd give up" (plan 272).
_JUDGED_SO = frozenset({"情けない", "呆れる", "あきれる", "けしからん", "恥ずかしい", "許せない", "嘆かわしい"})
# Words that make it surprise only in the negative: 思わなかった,
# 知らなかった, 信じられない -- 行くとは思う is "I do think I'll go",
# a quotation's と and a contrasting は.
_UNEXPECTED = frozenset({"思う", "知る", "信じる", "信ずる", "考える", "想像", "予想", "思い"})
_DEFINED = frozenset({"事", "こと", "物", "もの", "意味"})


def _sentence_rest(tokens, k: int):
    """The words after tokens[k] up to the end of its sentence, less
    marks and softeners."""
    rest = []
    for u in tokens[k + 1:]:
        if u.pos == "symbol" and u.surface in _UTTERANCE_ENDS:
            break
        if u.pos == "symbol" or (u.pos == "particle" and u.surface in _SOFTENERS):
            continue
        rest.append(u)
    return rest


def _surprised(rest) -> bool:
    """Whether the words after a clause + とは say it was a surprise:
    驚いた, 夢にも思わなかった, 信じられない, 信じがたい, or a verb of
    thinking in the PAST negative -- 思わなかった, 知らなかった,
    想像できませんでした. In the present it is an opinion, and と + は
    a quotation and its contrast: 勝ちたいとは思わない is "I don't think
    I want to win", 知らない "I don't know that"."""
    head = rest[0]
    if head.lemma in _SURPRISE or head.surface in _SURPRISE:
        return True
    if not (head.lemma in _UNEXPECTED or head.surface in _UNEXPECTED):
        return False
    window = rest[1:6]
    for n, u in enumerate(window):
        if head.lemma in ("信じる", "信ずる") and (_negated(u) or u.lemma == "難い"):
            return True                                    # 信じられない, 信じがたい
        if _negated(u) or (u.lemma == "ます" and u.surface.startswith("ませ")):
            return any(w.lemma == "た" or w.surface == "でし" for w in window[n + 1:n + 3])
    return False


def _towa_refused(tokens, start: int, end: int, _segments) -> bool:
    """〜とは is surprise after a clause (先生になるとは、思わなかった;
    まさか彼が犯人だとは。) or a definition after a noun (友情とは、
    助け合うことだ; 愛とは何か). Everywhere else と + は is two
    particles: 彼とは十年来の知り合いだ ("with him"), 東京とは違う
    ("from Tokyo"), 行くとは言っていない (a quotation, and は
    contrasting it)."""
    i = _index_at(tokens, start)
    if i is None or i + 1 >= len(tokens) or tokens[i + 1].surface != "は":
        return False
    k = i + 1
    prev = _before_token(start, tokens)
    if prev is None or prev.pos == "pronoun":
        return True
    rest = _sentence_rest(tokens, k)
    if rest and rest[0].lemma in ("限る", "言う"):
        return True                                    # とは、限らない: 〜とは限らない's
    nxt = tokens[k + 1] if k + 1 < len(tokens) else None
    comma = nxt is not None and nxt.pos == "symbol" and nxt.surface in _COMMAS
    if prev.pos in ("verb", "adjective", "auxiliary"):
        # とは。, とは…, とはね。, とは、驚いた: the exclamation; and a
        # clause judged in a clause of its own (嵐に出かけていくとは彼は
        # 気が変になっている, plan 272). A verb of saying or thinking
        # close after it takes the と as its quotation and the は as a
        # contrast: 行くとは言っていない, 勝てるとは誰も思わない.
        if comma or not rest or _sentence_final(tokens, k) or (nxt is not None and nxt.surface in "…‥") \
                or _surprised(rest) or rest[0].lemma in _JUDGED_SO or rest[0].surface in _JUDGED_SO:
            return False
        head = next((u for u in rest[:4] if u.pos == "verb" and not u.auxiliary_use), None)
        if (prev.cform.startswith("意志推量形") or (prev.pos == "auxiliary" and prev.lemma in ("う", "よう"))) \
                and rest[0].pos == "verb" and rest[0].lemma in ("為る", "する"):
            return True                                # 退職しようとはしなかった: 〜ようとする and a は
        return head is not None and (head.lemma in _SAYING_VERBS or head.lemma in _UNEXPECTED
                                     or head.lemma in _KNOWING_VERBS
                                     or head.lemma in ("限る", "言える", "見做す", "申し上げる", "申し上げる"))
    # A noun: a definition, which closes its sentence on what the thing
    # IS -- こと／もの／意味 + the copula, 何 + か／だ, 〜をいう／〜を指す --
    # or, set off by a comma, on a noun and the copula (日本語とは、
    # 日本人の言葉です). 田中さんとは、昨日会った is "with Tanaka".
    if not rest:
        return False                                   # 愛とは。
    if _surprised(rest):
        return False                                   # 一杯290円とは驚き (plan 272)
    last = rest[-1]
    if last.lemma in _QUESTION_LEMMAS:
        return False                                   # 愛とは何？
    if len(rest) >= 2:
        before_last = rest[-2]
        if before_last.lemma in _QUESTION_LEMMAS and (last.surface == "か" or _is_copula(last)):
            return False                               # 愛とは何か / 何だろう
        if before_last.surface == "を" and last.lemma in ("言う", "指す"):
            return False                               # 〜をいう
        if _is_copula(last) and before_last.lemma in _DEFINED:
            return False                               # 〜ことだ／ものです
        if (last.lemma in ("有る", "ある") and len(rest) >= 3 and _is_copula(before_last)
                and rest[-3].lemma in _DEFINED):
            return False                               # 〜ことである
        if comma and ((_is_copula(last) and before_last.pos in _NOMINAL)
                      or (len(rest) >= 3 and rest[-3].lemma == "他" and before_last.lemma == "成る"
                          and _negated(last))):
            return False                               # 〜とは、〜の言葉です／〜にほかならない
    return True


def _toka_refused(tokens, start: int, end: int, _segments) -> bool:
    """〜とか lists loose examples or quotes vaguely; 何とか is a word
    of its own, "somehow"."""
    i = _index_at(tokens, start)
    return i is not None and _question_word_before(tokens, i)


def _says_of_its_subject(tokens, k: int) -> bool:
    """Whether the adjective at tokens[k] is said of a subject its clause
    names (家賃が安く、, けがは軽く、, 湿度も高く、): the continuative, "is …,
    and". 朝早く、 and 危なく、 have none, and are adverbs."""
    if k > 0 and tokens[k - 1].surface in ("朝", "今朝", "夜", "晩", "夕方", "明朝", "昼"):
        return False
    j = k - 1
    while j >= 0 and not (tokens[j].pos == "symbol" and (tokens[j].surface in _COMMAS or tokens[j].surface in _UTTERANCE_ENDS)):
        if tokens[j].pos == "particle" and tokens[j].surface in ("が", "は", "も") and not tokens[j].conjunctive:
            return True
        j -= 1
    return False


def _same_twice(tokens, segments) -> bool:
    """Whether 〜か〜か asks one question twice (plan 272): the words
    between two か, a comma aside, are the words before the first, as in
    入るか、入るか and 今か今か -- no choice. 病院が払うのか、患者が払うの
    か and 賛成なのか、反対なのか are two. Read from any か the point is
    on, its one か included."""
    kas = [k for k, u in enumerate(tokens) if u.surface == "か" and u.pos == "particle"]
    mine = {_index_at(tokens, a) for a, _b in segments}
    for k1, k2 in zip(kas, kas[1:]):
        if not ({k1, k2} & mine) or k2 <= k1 + 1:
            continue
        between = [u.surface for u in tokens[k1 + 1:k2] if not (u.pos == "symbol" and u.surface in _COMMAS)]
        before = [u.surface for u in tokens[max(0, k1 - len(between)):k1]]
        if between and between == before:
            return True
    return False


def _ka_ka_refused(tokens, start: int, end: int, segments) -> bool:
    """〜か〜か offers a choice of two (コーヒーか水か, 行くか行かないか).
    Each か must be the particle, standing alone -- not the last letter
    of a verb (つかれる, which the tokenizer can cut as つか + れる) --
    and none of them another point's: the か that closes a とか
    (りんごとかバナナとか), the か of a question word (何か食べましょうか
    is "something", then a question), the か of かもしれない, and the
    か that closes an embedded question (いつ来るか知っていますか is
    〜か（間接疑問）, then a question)."""
    for a, b in segments:
        i = _index_at(tokens, a)
        if i is None or tokens[i].end != b or tokens[i].pos != "particle":
            return True
        if i >= 1 and tokens[i - 1].surface == "と" and tokens[i - 1].pos == "particle":
            return True
        if _indefinite_ka(tokens, a):
            return True
        if i + 2 < len(tokens) and tokens[i + 1].surface == "も" and tokens[i + 2].lemma in ("知れる", "しれる"):
            return True
    last = _index_at(tokens, segments[-1][0])
    first = _index_at(tokens, segments[0][0])
    if last is not None and last >= 1 and tokens[last - 1].lemma in ("ます", "です") and (
            last + 1 >= len(tokens) or tokens[last + 1].surface in _UTTERANCE_ENDS) \
            and first is not None and first >= 1 and tokens[first - 1].pos in ("verb", "adjective", "auxiliary"):
        return True                     # 利用がないか、確認していただけますか: an embedded question, then one
        # asked politely (plan 272)
    begin = first
    while begin > 0 and not (tokens[begin - 1].pos == "symbol"
                             and tokens[begin - 1].surface in _COMMAS | _UTTERANCE_ENDS | frozenset("「『")):
        begin -= 1
    return any(_is_question_word(u) for u in tokens[begin:first])


def _soretomo(tokens, i: int) -> bool:
    """Whether tokens[i] is a letter of それとも ("or"), which the
    tokenizer writes as それ + と + も: no "that one", "and" or "also"
    (plan 151)."""
    for k in range(max(0, i - 2), i + 1):
        if (k + 2 < len(tokens) and tokens[k].surface == "それ" and tokens[k + 1].surface == "と"
                and tokens[k + 2].surface == "も" and k <= i <= k + 2):
            return True
    return False


def _in_set_phrase(tokens, start: int) -> bool:
    """Whether the particle at `start` is a letter of a word the
    tokenizer writes as a question word and particles: 何とか and 何とも
    ("somehow", "not at all"), whose と is no "and" or "with" and whose
    か is no question, and a question word + でも (誰でも, 何でもない),
    whose で is no particle of place and whose も is no "also"."""
    i = _index_at(tokens, start)
    if i is None:
        return False
    t = tokens[i]
    if _soretomo(tokens, i):
        return True                                    # それとも: "or"
    if t.surface == "と":
        return (i >= 1 and tokens[i - 1].lemma == "何" and i + 1 < len(tokens)
                and tokens[i + 1].surface in ("か", "も"))
    if t.surface in ("か", "も") and i >= 2 and tokens[i - 1].surface == "と" and tokens[i - 2].lemma == "何":
        return True
    if t.surface in ("で", "も"):
        if t.surface == "で" and i + 1 < len(tokens) and tokens[i + 1].surface == "も" and _opens_sentence(tokens, i):
            return True                                # でも、…: "but"
        if t.surface == "も" and i >= 1 and tokens[i - 1].surface == "で" and _opens_sentence(tokens, i - 1):
            return True
        return any(_any_at(tokens, b) in (i, i + 1) for b in range(max(0, i - 4), i))
    return False


def _sorede_refused(tokens, start: int, end: int, _segments) -> bool:
    """それで ("and so") is not the それで of それでも ("even so") nor of
    それでは ("well then"), and not それ + で before an evaluation:
    それでいい is "that's fine", それでお願いします "that one, please"
    (plan 272)."""
    from study.card_lookup import evaluates

    i = _index_at(tokens, start)
    if i is None:
        return False
    k = next((n for n in range(i, len(tokens)) if tokens[n].end == end), None)
    if k is None or k + 1 >= len(tokens):
        return False
    return tokens[k + 1].surface in ("も", "は") or evaluates(tokens, k + 1)



def _kadouka_spans(tokens):
    """〜かどうか after a noun as after a predicate (本当かどうか, 学生か
    どうか): the lessons show only the second, and the letters were held
    to them (plan 152). And after the explaining の (降りられたのか
    どうか, plan 348)."""
    out = []
    for i in range(1, len(tokens) - 2):
        a, b, c, p = tokens[i], tokens[i + 1], tokens[i + 2], tokens[i - 1]
        if (a.surface == "か" and a.pos == "particle" and b.surface == "どう" and c.surface == "か"
                and (p.pos in ("noun", "pronoun", "suffix", "other", "verb", "adjective", "auxiliary")
                     or (p.surface in ("の", "ん") and i >= 2 and tokens[i - 2].pos in ("verb", "adjective", "auxiliary")))):
            out.append((a.start, c.end))
    return out


def _in_kadouka(tokens, i: int) -> bool:
    """Whether the か at tokens[i] is one of かどうか's two."""
    return ((i + 2 < len(tokens) and tokens[i + 1].surface == "どう" and tokens[i + 2].surface == "か")
            or (i >= 2 and tokens[i - 1].surface == "どう" and tokens[i - 2].surface == "か"))


def _taishite_spans(tokens):
    """〜に対して in either spelling: に + 対し + て, and に + たいして,
    which the tokenizer reads as the adverb 大して ("(not) very") --
    after に it never is, since 大して leads a negative and takes no
    particle (plan 152)."""
    out = []
    for i in range(len(tokens) - 1):
        a, b = tokens[i], tokens[i + 1]
        if a.surface != "に" or a.pos != "particle":
            continue
        if b.surface == "たいして":
            out.append((a.start, b.end))
        elif (b.lemma == "対する" and b.surface in ("対し", "たいし") and i + 2 < len(tokens)
              and tokens[i + 2].surface == "て"):
            out.append((a.start, tokens[i + 2].end))
    return out


def _plain_before_sou(t) -> bool:
    """Whether the word before a そう is a plain form -- a verb, an
    adjective or an auxiliary in its dictionary or attributive form, or
    an adjective-like suffix (使いやすい, 男らしい, 子供っぽい)."""
    return (t.cform.startswith(("終止形", "連体形"))
            and (t.pos in ("verb", "adjective", "auxiliary") or (t.pos == "suffix" and t.ctype == "形容詞")))


def _tai_stem(tokens, i: int) -> bool:
    """Whether tokens[i], a た before そう, is たい's stem rather than a
    past: after a 五段 verb in its plain 連用形 it must be (飲みたそう,
    会いたそう -- the past is 飲んだ, 会った), save the サ行's (話した)."""
    t = tokens[i]
    if t.surface != "た" or t.pos != "auxiliary" or i == 0:
        return False
    v = tokens[i - 1]
    return (v.pos == "verb" and v.ctype.startswith("五段") and not v.ctype.startswith("五段-サ行")
            and v.cform == "連用形-一般")


# The copula that carries hearsay そう: never past (伝聞 has no そうだった,
# so 食べたそうだった looks like wanting), never な or に (そうな, そうに
# are the looks-like).
_HEARSAY_COPULA = frozenset({"だ", "です", "で", "じゃ"})


def _hearsay_spans(tokens):
    """〜そうだ（伝聞） in every register (plan 152): そう after a plain
    form -- 帰るそうだ, おいしいそうです, 雨だそうで, 来るそうよ,
    帰国するそうである -- with the copula it carries. The pattern is
    written with だ, so its letters never met the polite そうです, and
    〜そうです's rule refuses the same そう after a plain form, rightly:
    three of this point's own four lessons were left unkeyed. Never the
    そう of how a thing looks, which follows a stem (降りそう, おいしそう,
    飲みたそう), nor そうですね ("that's right"), which follows nothing."""
    out = []
    for i, t in enumerate(tokens):
        if not (t.surface == "そう" and t.pos in ("noun", "other", "adverb") and i > 0 and i + 1 < len(tokens)):
            continue
        prev, nxt = tokens[i - 1], tokens[i + 1]
        if not _plain_before_sou(prev) or _tai_stem(tokens, i - 1):
            continue
        if _is_copula(nxt) and nxt.surface in _HEARSAY_COPULA:
            end = nxt.end
            if nxt.surface == "で" and i + 2 < len(tokens) and tokens[i + 2].lemma in ("有る", "ある"):
                end = tokens[i + 2].end                # そうである
            out.append((t.start, end))
        elif nxt.pos == "particle" and nxt.surface in ("よ", "ね", "な") and not _tai_stem(tokens, i - 1):
            out.append((t.start, t.end))               # 来るそうよ
    return out


def _looks_spans(tokens):
    """〜そうです in every register: the そう of how a thing looks (the
    tokenizer's そう-様態, a 形状詞) after a verb's stem, an adjective's
    or a noun -- 降りそうだ, おいしそうなケーキ, 元気そうに -- and after
    たい's stem (飲みたそうだ, 食べたそうな顔, 食べたそうだった: hearsay
    has no past and no そうな), with the copula it carries. The そう of
    hearsay (降るそうだ, after a plain form) is a noun to the tokenizer,
    and 〜そうだ（伝聞）'s; the そう of そうです ("that's right") an
    adverb, and neither."""
    out = []
    for i, t in enumerate(tokens):
        if not (t.surface == "そう" and i > 0):
            continue
        prev = tokens[i - 1]
        nxt = tokens[i + 1] if i + 1 < len(tokens) else None
        wanting = prev.surface == "た" and prev.pos == "auxiliary" and (
            _tai_stem(tokens, i - 1)
            or (nxt is not None and (nxt.surface in ("だっ", "でし") or nxt.surface in ("な", "に"))))
        if t.pos != "other" and not (wanting and t.pos == "noun"):
            continue
        if wanting:
            pass
        elif prev.pos in ("verb", "adjective", "auxiliary"):
            # The stem: 降り, おいし, よさ. After a plain form (行くそうだ,
            # できるそうだ) it is hearsay, whatever the tokenizer tagged
            # the そう -- it reads some of those as the looks-like one.
            if not prev.cform.startswith(("連用形", "語幹")):
                continue
        elif prev.pos == "suffix" and _plain_before_sou(prev):
            continue                                   # 使いやすいそうだ: hearsay
        elif prev.pos not in ("noun", "other", "suffix"):
            continue
        if nxt is not None and nxt.pos == "particle" and nxt.surface in ("を", "が", "は", "へ", "で", "と", "から", "の"):
            continue                                   # かいそうを食べる: 海藻, no look
        out.append((t.start, nxt.end if nxt is not None and _is_copula(nxt) else t.end))
    return out


def _many_mo(tokens, start: int) -> bool:
    """The も of 何度も, 何人も ("time after time", "as many as"): no
    "also", and not the も of 何も〜ない either."""
    i = _index_at(tokens, start)
    return i is not None and i >= 2 and _counter_after_nan(tokens, i - 1)


# What a report is drawn from, before its では (plan 272): 話では, 説明では.
_SOURCES = frozenset({"話", "はなし", "説明", "考え", "意見", "調査", "報道", "予報", "ニュース", "記事", "研究",
                      "発表", "見方", "情報", "統計", "結果"})


# Where one goes or a thing is: the sentence before そこで then names the
# place it points back to (_a_place_was_just_named).
_GOING = frozenset({"行く", "着く", "寄る", "立ち寄る", "向かう", "入る", "戻る", "帰る", "移る", "引っ越す", "泊まる", "出掛ける", "通う"})


def _a_place_was_just_named(tokens, i: int) -> bool:
    """Whether the sentence before the そこ at `i` closes on going
    somewhere (ラーメンの店へ行きます。そこで、はしを使います) or on what a
    place holds, the place told first (海べを歩いていたら、すなの上にごみが
    ありました。そこで、ひろっている人に会いました): そこ is that place,
    "there", and no "and so" (plan 364). Never what one has to say
    (お願いがあります。そこで、…), whose place no に tells."""
    k = i - 1
    while k >= 0 and tokens[k].pos == "symbol":
        k -= 1
    before = []
    while k >= 0 and tokens[k].surface not in _SENTENCE_ENDS:
        before.insert(0, tokens[k])
        k -= 1
    verbs = [n for n, u in enumerate(before) if u.pos == "verb"]
    if not verbs:
        return False
    last = before[verbs[-1]]
    held = before[:verbs[-1]]
    ending = before[verbs[-1] + 1:]
    if any(u.lemma in ("ない", "無い", "ぬ", "ず") for u in ending):
        return False                   # (バスでは行けない。そこで、…: what one did about it)
    to = [n for n, u in enumerate(held) if u.pos == "particle" and u.surface in ("に", "へ") and n
          and held[n - 1].pos in ("noun", "pronoun", "suffix")]
    if last.lemma in _GOING:
        return bool(to) and not any(u.lemma in ("たい", "う") for u in ending)
    return last.lemma in ("有る", "ある", "居る", "いる") and bool(to) and not (
        verbs[-1] and held[-1].surface in ("て", "で")) and held[to[-1] - 1].surface in _PLACE_WORDS


# What a thing is on, in or beside.
_PLACE_WORDS = frozenset({"上", "うえ", "下", "した", "中", "なか", "前", "まえ", "横", "よこ", "隣", "となり", "そば", "近く", "ちかく",
                          "裏", "うら", "奥", "おく", "外", "そと", "向こう", "むこう", "庭", "にわ", "道", "みち", "部屋", "へや",
                          "駅", "公園", "店", "みせ", "町", "まち", "村", "海べ", "海辺", "山", "森", "学校", "家", "うち"})


def _and_so(tokens, i: int | None) -> bool:
    """Whether the そこ at `i` opens そこで, "and so", and is no place
    (plan 364): at the head of a sentence or of what is quoted, before a
    comma, a new subject or topic, or ある, "a certain" -- the reading
    card_lookup._a_conjunction_opening folds (そこで母が…と言うと). Else it
    is the place: そこで待って."""
    if i is None or tokens[i].surface != "そこ" or i + 2 >= len(tokens) or tokens[i + 1].surface != "で" \
            or not (i == 0 or tokens[i - 1].surface in _SENTENCE_ENDS or tokens[i - 1].surface in "「『"):
        return False
    if _a_place_was_just_named(tokens, i):
        return False
    nxt, after = tokens[i + 2], tokens[i + 3] if i + 3 < len(tokens) else None
    return nxt.surface in _COMMAS or (nxt.pos in ("noun", "pronoun") and after is not None and after.surface in ("が", "は")) \
        or (nxt.surface == "ある" and after is not None and after.pos == "noun")


def _wa_ga_refused(tokens, start: int, end: int, segments) -> bool:
    """〜は〜が is a topic, then the subject of what is said about it
    (象は鼻が長い). Its が is the subject's, never the "but" が of
    話せることは話せるが; and no clause closes between the two --
    彼女はいないし、女性に手が早い is two clauses, the は in the first.
    A clause inside the subject is the subject's (わたしは中国語を話す
    ことができます), and one joined by て goes on to the same topic
    (彼はプロだけあって、説明が分かりやすい)."""
    first = _index_at(tokens, segments[0][0])
    last = _index_at(tokens, segments[-1][0])
    if first is None or last is None:
        return False
    if tokens[last].conjunctive:
        return True
    if last + 1 < len(tokens) and tokens[last + 1].lemma in ("故", "ゆえ"):
        return True                    # (人は孤独を知るがゆえに、: 〜ゆえに's が, plan 364)
    if any(tokens[j].surface in ("ため", "為") and tokens[j + 1].surface in _COMMAS
           and tokens[j - 1].pos in ("verb", "adjective", "auxiliary") for j in range(first + 2, last - 1)):
        return True                    # (長くとっておけないため、毎日だれかが…: the reason's clause is closed, plan 364)
    from study.card_lookup import whole_word_spans
    if any(tail <= tokens[first].start and tokens[first].end <= e for _s, tail, e in whole_word_spans(tokens)):
        return True                    # 実は's は is no topic (plan 272)
    if any(u.pos == "particle" and u.conjunctive and u.surface not in ("て", "で")
           for u in tokens[first + 1:last]):
        return True
    if any(_is_copula(tokens[j]) and tokens[j].surface == "で" and tokens[j + 1].surface in _COMMAS
           and tokens[j - 1].pos in ("noun", "other") for j in range(first + 2, last)):
        # (仕事は楽で、暇がたくさんあります: the copula's で after a noun
        # closed the topic's clause, plan 272 -- never ので's, 冷えるので、)
        return True
    if any(u.pos == "verb" and u.cform.startswith("連用形-一般") and v.surface in _COMMAS
           and not (w.pos == "particle" and w.surface in ("に", "を", "と") and u.lemma in _compound_particle_verbs()
                    and u.lemma not in ("為る", "する"))
           for w, u, v in zip(tokens[first:last], tokens[first + 1:last], tokens[first + 2:last + 1])):
        # (…一年間とし、 closes on する's stem as any verb's, plan 272)
        # A clause closed on its verb's stem before a comma is the topic's
        # own (plan 272): 部分は任せ、…ときが来ている, "leave those parts
        # to it; the time has come". Not a compound particle's verb, which
        # closes nothing: この店は味といい値段といい、文句がない.
        return True
    if any(tokens[j].surface == "もの" and tokens[j + 1].surface == "の" and tokens[j + 2].surface in _COMMAS
           for j in range(first + 1, last - 2)):
        # (A clause conceded by ものの closes on its comma: 制度は整った
        # ものの、…人材が育っていない, plan 272.)
        return True
    if first >= 2 and tokens[first - 1].surface == "に" and tokens[first - 1].pos == "particle" \
            and tokens[first - 2].pos == "verb" and tokens[first - 2].cform.startswith(("終止形", "連体形")):
        return True                    # (歯止めをかけるには、: a purpose, no topic, plan 272)
    if first >= 1 and tokens[first - 1].pos == "particle" and tokens[first - 1].surface == "と":
        # (The は of とは stresses what is compared, no topic: 実際の商品
        # とは異なる場合があります, plan 272.)
        return True
    if first >= 2 and tokens[first - 1].surface == "で" and tokens[first - 2].surface in ("次第", "しだい"):
        return True                    # (天候次第では、: "depending on", no topic, plan 272)
    if first >= 2 and tokens[first - 1].surface == "で" and tokens[first - 2].surface in _ERAS:
        # (Nor the では of a time: 今日では、…失言が拡散される, "these days",
        # plan 272.)
        return True
    if first >= 2 and tokens[first - 1].surface == "で" and tokens[first - 2].surface in _SOURCES:
        # (Nor the では of what one was told: 課長の話では、…規則が変わる
        # そうです, "according to the manager", plan 272.)
        return True
    if first >= 2 and tokens[first - 1].surface == "の" and tokens[first - 1].pos == "particle" \
            and tokens[first - 2].pos in ("verb", "adjective", "auxiliary") and _reason_after(tokens, last):
        # (Nor that of 〜のは〜だ where a reason is what is focused on:
        # 投票率が低いのは、関心がないから…だ, plan 272 -- 散歩するのは気持ち
        # がいい is the topic's own.)
        return True
    for k in range(max(first, 2), last):
        # (A clause conceded before a comma is closed, its とは no topic:
        # 一般化は難しいとはいえ、…意義がある, plan 272. One that says how or
        # how far goes on to the same topic: 年齢を問わず、, 美しいだけでなく、.)
        if tokens[k].lemma in ("言う", "いう") and tokens[k - 1].surface == "は" and tokens[k - 2].surface == "と" \
                and k + 1 < len(tokens) and tokens[k + 1].surface in _COMMAS:
            return True
    return _ga_in_a_clause_of_its_own(tokens, first, last)


# The times a では sets what follows in (plan 272).
_ERAS = frozenset({"今日", "現在", "最近", "現代", "近年", "今", "昔", "当時", "以前", "戦後", "戦前", "江戸時代", "時代"})


# What closes a clause the topic is no part of: ゆうひがしずむまで, 雨が
# 降ると思う, 被害が相次いでいるとして (plan 272).
_CLAUSE_OF_ITS_OWN = frozenset({"まで", "と", "ながら"})
_TIME_NOUNS = frozenset({"とき", "時", "前", "まえ", "後", "あと", "うち", "間", "あいだ"})


def _reason_after(tokens, k: int) -> bool:
    """Whether the clause the が at tokens[k] opens closes on a reason:
    関心がないから, 時間がないので."""
    for u in tokens[k + 1:]:
        if u.pos == "symbol":
            return False
        if u.pos == "particle" and u.surface in ("から", "ので") and u.conjunctive:
            return True
        if u.pos == "particle" and u.surface not in ("の",) and not u.conjunctive and u.surface != "も":
            return False
    return False


def _ga_in_a_clause_of_its_own(tokens, first: int, k: int) -> bool:
    """Whether the が at tokens[k] is the subject of a clause that closes
    before the sentence's own predicate (plan 272): ふたりはゆうひがしずむ
    までがんばりました -- the two did their best, the sun set; 露は太陽が
    昇ると蒸発した. A quotation's と closes it where the topic is who says
    or thinks it (彼は自分が一番だと言った; 警視庁は、被害が相次いでいる
    として) -- not where the topic is said of inside it (御社は残業が多いと
    伺いました, "I heard your firm has a lot of overtime")."""
    # (A quotation opened after the topic holds its own が: 母は、おとうとに
    # 「どちらがおいしいですか。」と聞きました, plan 306.)
    opened = 0
    for j in range(first + 1, k):
        if tokens[j].surface in ("「", "『"):
            opened += 1
        elif tokens[j].surface in ("」", "』"):
            opened = max(0, opened - 1)
    if opened:
        return True
    i = k + 1
    # (...past an adjective's adverb form to the verb it describes:
    # 効果が実際より大きく見える危険, plan 306)
    while i < len(tokens) and (tokens[i].pos not in ("verb", "adjective") or (
            tokens[i].pos == "adjective" and tokens[i].cform.startswith("連用形") and tokens[i].surface.endswith("く")
            and i + 1 < len(tokens) and tokens[i + 1].pos == "verb")) \
            and not (tokens[i].pos == "auxiliary" and tokens[i].lemma in ("だ", "です")):
        if tokens[i].pos == "symbol" and tokens[i].surface in _UTTERANCE_ENDS:
            return False
        i += 1
    i += 1
    while i < len(tokens) and (tokens[i].pos == "auxiliary" or (tokens[i].conjunctive and tokens[i].surface in ("て", "で"))
                               or (tokens[i].pos == "verb" and tokens[i].auxiliary_use)):
        i += 1
    if i >= len(tokens):
        return False
    nxt = tokens[i]
    if nxt.pos == "particle" and nxt.surface == "の" and i + 1 < len(tokens) \
            and tokens[i + 1].surface in ("か", "は", "が", "を", "も") \
            and not (tokens[i + 1].surface == "か" and (i + 2 >= len(tokens) or (
                tokens[i + 2].pos == "symbol" and tokens[i + 2].surface in _UTTERANCE_ENDS))):
        # (A clause the nominaliser の closes as what is said of, asked or
        # done holds its own が: 何が問われているのか, 違いが失われていくのは,
        # 魚が腐るのを防ぐ, plan 306 -- never ので's reason, which plan 272
        # leaves to the topic, nor a question the sentence itself asks,
        # 君には正義感がないのか.)
        return True
    if nxt.pos == "noun" and nxt.surface in ("こと", "事") and i + 1 < len(tokens) \
            and tokens[i + 1].pos == "particle" and tokens[i + 1].surface in ("で", "を", "が", "は", "に", "も"):
        return True                     # 成功例ばかりが目に入ることで: こと makes it a noun (plan 306)
    if nxt.pos == "particle" and nxt.surface == "と" and i + 1 < len(tokens) and (
            tokens[i + 1].lemma in _SAYING_VERBS or tokens[i + 1].lemma in _SAYING_NOUNS
            or tokens[i + 1].lemma in ("聞く", "伺う", "見る", "嘆く", "分かる", "信じる", "いう")):
        topic = tokens[first - 1] if first >= 1 else None
        # (the comma may come after the day it was said: 気象庁は21日、, plan 272)
        return topic is not None and (topic.pos == "pronoun" or topic.name_kind in ("family", "given", "person")
                                      or any(tokens[j].surface in _COMMAS for j in range(first + 1, min(first + 4, k))))
    if nxt.pos == "particle" and nxt.surface == "も" and tokens[i - 1].pos == "particle" \
            and tokens[i - 1].conjunctive and tokens[i - 1].surface in ("て", "で") \
            and first + 1 < len(tokens) and tokens[first + 1].surface in _COMMAS:
        # (A clause conceded by ても, after a topic set off by its comma,
        # closes before what is said of the topic: この鍵だけは、何があっても
        # 渡しちゃだめ, plan 272 -- not 私は日本語が分かっても, whose topic
        # understands.)
        return True
    if nxt.pos in ("noun", "pronoun") and tokens[i - 1].cform.startswith("連体形") \
            and tokens[i - 1].pos in ("verb", "adjective", "auxiliary") and not _carries_the_predicate(tokens, i):
        # (plan 272) A が inside a clause that describes a noun: 本規約は、
        # 当社が提供するすべてのサービスの…定める -- the topic is of 定める.
        return True
    return (nxt.pos == "particle" and nxt.surface in _CLAUSE_OF_ITS_OWN) or nxt.surface in _TIME_NOUNS


# The nouns a predicate goes on through, no noun it describes (plan
# 272): 深さが百メートルもあるそうだ, 仕事が速い上に, 経験が少ないわりに.
_PREDICATE_GOES_ON = frozenset({"そう", "よう", "様", "はず", "筈", "わけ", "訳", "上", "うえ", "わり", "割", "一方",
                                "反面", "ため", "為", "おかげ", "せい", "限り", "以上", "うち", "まま", "通り", "とおり",
                                "ほど", "くらい", "ぐらい", "おそれ", "恐れ"})


def _carries_the_predicate(tokens, i: int) -> bool:
    """Whether the noun at tokens[i] carries the clause before it on to
    the sentence's own predicate: a noun of _PREDICATE_GOES_ON, ことから,
    or ところ／もの before the copula (歯が生えかけているところです, 蛙が
    たくさんいたものだった)."""
    nxt, after = tokens[i], tokens[i + 1] if i + 1 < len(tokens) else None
    if nxt.surface in ("ため", "為") and after is not None and after.surface == "の":
        return False                    # (選手が考えるための手がかり: a purpose said of a noun, plan 306)
    if nxt.surface in _PREDICATE_GOES_ON:
        return True
    if nxt.surface in ("こと", "事") and after is not None and after.surface == "から":
        return True
    return nxt.surface in ("ところ", "所", "もの", "物", "もん") and after is not None and _is_copula(after)


# What judges the outcome 〜と sets up (plan 272): あると安心, 以内だと助かり
# ます, そうしてもらえると嬉しい.
_JUDGED = frozenset({"安心", "便利", "助かる", "いい", "良い", "よい", "困る", "嬉しい", "うれしい", "ありがたい",
                     "有り難い", "楽", "不便", "危ない", "大変", "心配", "幸い", "面倒"})


def _judged_after(tokens, end: int) -> bool:
    """Whether the word after the と ending at `end` judges what the
    condition would bring: 安心, 便利, 助かる."""
    k = next((j for j, t in enumerate(tokens) if t.start >= end), None)
    return k is not None and (tokens[k].lemma in _JUDGED or tokens[k].surface in _JUDGED)


def _te_te_refused(tokens, start: int, end: int, segments) -> bool:
    """〜て、〜て joins a clause to the next: every て but the last must
    be one _te_link_spans would light on its own -- not the て of
    についての, which a particle follows, nor one a construction hangs
    off (ている), nor ている said short, the last (違って具が入ってない,
    plan 272)."""
    links = set(_te_link_spans(tokens))
    last = _index_at(tokens, segments[-1][0])
    return any((a, b) not in links for a, b in segments[:-1]) or (last is not None and (
        _te_owned(tokens, last) or (tokens[last].pos == "auxiliary" and tokens[last].lemma in ("てる", "でる"))))


# What 通す passes through or lets through, never a channel or a span:
# 目を通す, 袖を通す, 筋を通す, 糸を通す, 風を通す (plan 306).
_THREADED = frozenset({"目", "手", "袖", "筋", "我", "意地", "無理", "糸", "針", "風", "光", "水", "客", "法案",
                       "予算", "空気", "電気", "電流", "声"})


def _threaded(tokens, start: int, end: int, _segments) -> bool:
    """〜を通じて written を通して is the verb 通す where what it passes is
    named (目を通して, 手を通して), where a に before it names where it
    goes (針に糸を通して), where a construction hangs off its て
    (通しておく, 通してください, 通してない), or where 通した says what was
    done rather than describing a noun (彼らを通した。) -- 画面を通して,
    一年を通して, 機械を通した会話 are the point (plan 306)."""
    i = next((k for k, t in enumerate(tokens) if start <= t.start < end and t.lemma == "通す"), None)
    if i is None or i < 2:
        return False
    noun = tokens[i - 2]
    if noun.surface in _THREADED or (i >= 3 and tokens[i - 3].pos == "particle" and tokens[i - 3].surface == "に"):
        return True
    te = tokens[i + 1] if i + 1 < len(tokens) else None
    nxt = tokens[i + 2] if i + 2 < len(tokens) else None
    if te is None or te.pos == "symbol":
        return False                    # (を通して: the bare piece an exam offers)
    if te.pos == "auxiliary" and te.lemma == "た":
        return nxt is None or nxt.pos != "noun"
    if te.pos == "auxiliary":
        return True                     # (通してる, 通してない: ている said short)
    return te.surface == "て" and nxt is not None and nxt.pos in ("verb", "adjective") \
        and (nxt.auxiliary_use or nxt.lemma in _AFTER_A_TE) and nxt.lemma not in ("成る", "なる")


# What hangs off a て as a construction's second half, with ている's いる
# and てしまう's しまう (auxiliary_use): てください, てくれる, てほしい.
_AFTER_A_TE = frozenset({"下さる", "くださる", "呉れる", "くれる", "貰う", "もらう", "上げる", "あげる",
                         "頂く", "いただく", "差し上げる", "欲しい", "ほしい"})


def _hiragana_only(text: str) -> bool:
    return bool(text) and all("\u3041" <= c <= "\u309f" for c in text)


# Compound particles whose verb is as often itself, in kanji: 手に取って,
# 責任を持って, 荷物を置いて -- the compound is written in kana (にとって,
# をもって, をおいて).
_LITERAL_TOO = frozenset({("に", "取る"), ("を", "持つ"), ("を", "置く"), ("に", "当たる"), ("に", "有る"),
                          ("と", "有る"), ("に", "答える"), ("を", "込める")})


def _te_owned(tokens, i: int) -> bool:
    """Whether the て at tokens[i] is another point's (plan 272): a
    compound particle's (から〜にかけて, として, について) or a
    construction's first half (してください, 呼びかけています)."""
    if i >= 2 and tokens[i - 2].pos == "particle":
        pair = (tokens[i - 2].surface, tokens[i - 1].lemma)
        if pair in _polite_compounds() and (pair not in _LITERAL_TOO or _hiragana_only(tokens[i - 1].surface)):
            return True
    nxt = tokens[i + 1] if i + 1 < len(tokens) else None
    if nxt is not None and nxt.pos == "auxiliary" and nxt.lemma in ("へん", "てちょう", "てけらいん"):
        return True                    # 聞いてへん, 持ってちょう: Kansai's, Nagoya's (plan 272)
    return nxt is not None and nxt.pos in ("verb", "adjective") and (nxt.auxiliary_use or nxt.lemma in _AFTER_A_TE)


def _happened_then(tokens, end: int) -> bool:
    """Whether the sentence after a hit closes on a deed done, in the
    affirmative past: 出たところで偶然会った is "just as I came out", where
    〜たところで, "even if", is said of what will not follow (急いだところ
    で、間に合わない)."""
    k = _index_from(tokens, end)
    stop = _sentence_end(tokens, k) if k < len(tokens) else k
    clause = [u for u in tokens[k:stop] if u.pos != "symbol"]
    if not clause or clause[-1].lemma != "た" or clause[-1].pos != "auxiliary":
        return False
    return not any(u.lemma in ("ない", "無い", "ず", "ぬ", "ん") or u.surface.startswith("ませ") for u in clause)


# What もう before an amount means "more" of (plan 306): もう少し, もう
# ちょっと, もう一度 -- never "any longer".
_MORE_OF = frozenset({"少し", "すこし", "ちょっと", "ちょい", "一度", "一回", "一つ", "ひとつ", "一人", "ひとり", "一杯",
                      "いっぱい", "一本", "一枚", "一歩", "一日", "一週間"})


def _negative_part_refused(tokens, start: int, end: int, segments) -> bool:
    """もう〜ない, あまり〜ない and their kin: the negative must be the
    clause's, not the ません of かもしれません (姉はもう帰ったかもしれ
    ません is "already") nor that of a question or a request closed by か
    (もう一度言っていただけませんか)."""
    i = _index_at(tokens, segments[-1][0])
    if i is None:
        return False
    # もう行かなくちゃ、時間がない: the first clause closed on its own
    # predicate, and the ない is the next clause's
    between = [t for t in tokens if segments[0][1] <= t.start and t.end <= segments[-1][0]]
    for k, t in enumerate(between):
        if t.pos == "symbol" and t.surface in _COMMAS and any(
                b.pos in ("verb", "adjective", "auxiliary") for b in between[:k]):
            return True
    last = next((k for k in range(i, len(tokens)) if tokens[k].end >= segments[-1][1]), i)
    first = _index_at(tokens, segments[0][0])
    amount = first + 1 if first is not None else 0
    while first is not None and amount < len(tokens) and amount <= first + 3 and (
            tokens[amount].pos in ("noun", "suffix") and (amount == first + 1 or tokens[amount].counter
                                                          or tokens[amount].pos == "suffix")):
        amount += 1
    if first is not None and tokens[first].surface == "もう" and first + 2 < len(tokens) \
            and (tokens[first + 1].surface in _MORE_OF or tokens[first + 1].surface.startswith(("一", "ひと"))) \
            and not (amount < len(tokens) and tokens[amount].surface == "も"):
        return True                    # (もう一度会えないものか, もう少しのばせない: "more" -- もう一歩も
        #                                歩けない, もう一つも残っていない keep "no more", plan 306)
    if i >= 1 and tokens[i - 1].lemma in ("知れる", "しれる"):
        return True
    if i >= 1 and tokens[i - 1].surface in ("しか", "ほか", "他", "外"):
        return True                    # (もう節約するしかない: 〜しかない's "nothing but", plan 272)
    rest = [t for t in tokens[last + 1:] if not (t.pos == "auxiliary" and t.lemma in ("ず", "ぬ", "た", "です"))]
    return bool(rest) and rest[0].surface == "か"


def _mo_ba_mo_refused(tokens, start: int, end: int, segments) -> bool:
    """〜も〜ば〜も lists two things alike (海もあれば、山もある): never a も
    that stresses an amount (数年もすれば), a question word's (誰も口にしない)
    or 〜ても's (守っても) -- plan 306."""
    for a, _b in segments:
        i = _index_at(tokens, a)
        if i is None or tokens[i].surface != "も" or i < 1:
            continue
        prev = tokens[i - 1]
        if _counted_before(tokens, i) is not None or _question_word_before(tokens, i) \
                or (prev.conjunctive and prev.surface in ("て", "で")) \
                or (prev.surface.startswith("数") and len(prev.surface) <= 3 and prev.pos in ("noun", "suffix")) \
                or (prev.counter and i >= 2 and tokens[i - 2].surface == "数"):
            return True
    return False


def _ba_hodo_refused(tokens, start: int, end: int, segments) -> bool:
    """〜ば〜ほど says one word twice, its ば form then its own form before
    ほど (読めば読むほど, 安ければ安いほど): never a ば and a later これほど
    or どれほど, "this much", "however" (相談していれば、これほどの損失を,
    失えば、どれほど正確な数字も -- plan 306)."""
    ba = hodo = None
    for a, _b in segments:
        i = _index_at(tokens, a)
        if i is None:
            continue
        if tokens[i].surface == "ば":
            ba = i
        elif tokens[i].surface == "ほど":
            hodo = i
    if ba is None or hodo is None or ba < 1 or hodo < 1:
        return False
    def word_before(k: int):
        # (the verb under its negative: しなければしないほど)
        while k >= 2 and tokens[k - 1].pos == "auxiliary" and tokens[k - 1].lemma in ("ない", "ます"):
            k -= 1
        return tokens[k - 1]
    said, again = word_before(ba), word_before(hodo)
    return again.pos not in ("verb", "adjective", "auxiliary") or again.lemma != said.lemma


def _mo_mo_refused(tokens, start: int, end: int, segments) -> bool:
    """〜も〜も lists two things alike; the も of にもかかわらず, of
    どうしようもない or of a counter (何度も) is another word's; and so
    is the も of 言えなくもない and of こともまた (plan 272)."""
    for a, _b in segments:
        i = _index_at(tokens, a)
        if i is not None and i > 0 and tokens[i - 1].surface in ("なく", "無く") and _followed_by(tokens, tokens[i].end, "ない"):
            return True
        if i is not None and i + 1 < len(tokens) and tokens[i + 1].surface in ("また", "又"):
            return True
        if i is None:
            continue
        if i + 1 < len(tokens) and tokens[i + 1].surface.startswith("かかわら"):
            return True
        if i >= 1 and (_counter_after_nan(tokens, i - 1) or tokens[i - 1].surface in ("しよう", "よう")):
            return True
        if i >= 1 and tokens[i - 1].surface == "まで" and i + 1 < len(tokens) and tokens[i + 1].lemma in ("無い", "ない"):
            return True                # 言うまでもなく: 〜までもない's (plan 272)
        if _counted_before(tokens, i) is not None or (
                i >= 1 and tokens[i - 1].pos == "noun" and tokens[i - 1].surface.startswith("一")
                and len(tokens[i - 1].surface) == 2):
            return True                # 30分も待たされ, 一言もなく: an amount stressed, nothing listed (plan 272)
        # A も another construction owns lists nothing (plan 306): 〜ても's
        # after a て form (必要になっても, チャイムが鳴っても), a question
        # word's, with its particle or without (誰にも負けない, 誰も口にしない),
        # こともある's and とも限らない's.
        if i >= 1 and tokens[i - 1].surface in ("て", "で") and getattr(tokens[i - 1], "conjunctive", False):
            return True
        if (i >= 1 and tokens[i - 1].surface in _QUESTION_WORDS) or (
                i >= 2 and tokens[i - 1].pos == "particle" and tokens[i - 1].surface in ("に", "で", "から", "と", "へ")
                and tokens[i - 2].surface in _QUESTION_WORDS):
            return True
        if i >= 1 and tokens[i - 1].surface in ("こと", "事") and i + 1 < len(tokens) \
                and tokens[i + 1].lemma in ("有る", "ある", "無い", "ない"):
            return True
        if i >= 1 and tokens[i - 1].surface == "と" and i + 1 < len(tokens) and tokens[i + 1].surface.startswith("限ら"):
            return True
        if i >= 1 and tokens[i - 1].surface == "と" and tokens[i - 1].pos == "particle" and i + 1 < len(tokens) \
                and tokens[i + 1].pos == "verb" and tokens[i + 1].lemma in morphology._SAID_OR_HEARD:
            return True                # 発表されるとも聞いています: what is also said, nothing listed (plan 314)
        if i >= 1 and tokens[i - 1].surface == "と" and i + 1 < len(tokens) and tokens[i + 1].lemma in ("成る", "なる"):
            return True                # 連休ともなると: 〜ともなると's (plan 306)
    return False


def _asks_after(tokens, end: int) -> bool:
    """Whether what follows `end` asks someone: お願い, 願う, 頼む."""
    k = _index_at(tokens, end)
    if k is None:
        return False
    if tokens[k].pos == "prefix" and tokens[k].surface == "お" and k + 1 < len(tokens):
        k += 1
    return tokens[k].lemma in ("願う", "頼む") or tokens[k].surface.startswith("願い")


def _ka_nanika(tokens, start: int, end: int, segments) -> bool:
    return any((i := _index_at(tokens, a)) is not None and i + 2 < len(tokens)
               and tokens[i + 1].lemma == "何" and tokens[i + 2].surface == "か" for a, _b in segments)


# ── What the reviewers found (plan 151) ─────────────────────────
# Eight reviewers read 1,837 hits sampled over every point the detector
# lights -- each hit against its point's own structure, meaning and rule
# -- and flagged 213 as false. The general causes are handled above (a
# hit ends where its lessons end, a voiced ending only after a verb, a
# noun + だ with its copula, a part another construction owns); what is
# left is each point's own homographs, refused here by what stands
# around them. Each rule is pinned in tests/test_grammar_precision.py.

def _tok_at(tokens, start: int):
    i = _index_at(tokens, start)
    return (i, tokens[i]) if i is not None else (None, None)


def _tok_ending(tokens, end: int):
    """The index of the token a hit ends in."""
    for k, t in enumerate(tokens):
        if t.start < end <= t.end:
            return k
    return None


def _next_word(tokens, end: int):
    k = _tok_ending(tokens, end)
    return tokens[k + 1] if k is not None and k + 1 < len(tokens) else None


def _prev_word(tokens, start: int):
    return _before_token(start, tokens)


def _clause_before(tokens, start: int):
    """The tokens of the clause before `start`, back to a comma or the
    sentence's start."""
    out = []
    for t in reversed([t for t in tokens if t.end <= start]):
        if t.pos == "symbol" and (t.surface in _COMMAS or t.surface in _UTTERANCE_ENDS):
            break
        out.append(t)
    return out[::-1]


def _after_nakute(tokens, start: int) -> bool:
    """Whether the hit at `start` follows なく: なくてはならない and
    なくちゃいけない are "must", the opposite of the prohibitions they
    are spelled with."""
    prev = _prev_word(tokens, start)
    return prev is not None and prev.surface == "なく" and prev.lemma in ("ない", "無い")


_SAYING = frozenset({"言う", "云う", "思う", "考える", "頼む", "勧める", "伝える", "注意", "合図", "命じる", "求める",
                     "祈る", "願う", "指示", "要求", "命令", "忠告", "促す", "書く", "聞く", "あてこむ", "当て込む",
                     "期待", "信じる", "見込む", "予想"})
_AUX_AFTER_TE = frozenset({"居る", "いる", "おる", "居る", "貰う", "もらう", "呉れる", "くれる", "下さる", "ください",
                           "仕舞う", "しまう", "有る", "ある", "頂く", "いただく"})
_SENSATIONS = frozenset({"音", "声", "匂い", "臭い", "におい", "味", "気", "感じ", "寒気", "さむけ", "吐き気", "頭痛",
                         "めまい", "目まい", "気配", "予感", "香り", "かおり", "響き", "物音", "耳鳴り", "痛み"})


def _volitional_refused(tokens, start, end, _g) -> bool:
    """意向形 is "let's, I'll". Not the volitional of 〜ようとする ("try
    to", its own point), of a concession (何が起ころうとも, 誰が何と
    言おうと, 来ようが来まいが) or of 〜ようものなら."""
    nxt = _next_word(tokens, end)
    if nxt is None:
        return False
    if nxt.lemma in ("物", "もの"):
        return True
    if nxt.pos == "particle" and nxt.surface in ("と", "が", "とも"):
        k = _tok_ending(tokens, end) + 2
        after = tokens[k] if k < len(tokens) else None
        if after is not None and after.surface == "も":
            return True
        return not (after is not None and after.lemma in ("思う", "考える", "決める", "決心", "言う", "ばかり"))
    return False


def _mo_refused(tokens, s, e, _g) -> bool:
    """The も of "also" is not the も of a number (一度も〜ない, 一本も:
    〜も（強調） teaches it), of よりも, or of 〜同然."""
    i, _t = _tok_at(tokens, s)
    if i is None:
        return False
    if _in_set_phrase(tokens, s) or _many_mo(tokens, s) or _in_kamo(tokens, i):
        return True
    prev = tokens[i - 1] if i >= 1 else None
    if _counted_before(tokens, i) is not None and not (prev is not None and prev.lemma in _ORDINAL_COUNTERS):
        return True                    # (三番も来ますか: number three also, plan 314)
    if prev is not None and prev.surface == "より":
        return True
    nxt = tokens[i + 1] if i + 1 < len(tokens) else None
    return nxt is not None and nxt.surface.startswith("同然")


def _kakeru_refused(tokens, s, e, _g) -> bool:
    """〜かける is a verb's stem + かける ("half-done, about to"): not the
    main verb after a particle (眼鏡をかければ, 攻撃をかける) and not a
    word of its own (出かける, 投げかける are one token)."""
    k = _tok_ending(tokens, e)
    t = tokens[k] if k is not None else None
    if t is None:
        return True
    if t.lemma not in ("掛ける", "かける"):
        return False                    # a compound the compound rule read (言いかけ, 読みかけ; plan 188)
    if t.start != s:
        return True
    prev = _prev_word(tokens, s)
    return prev is None or prev.pos != "verb" or not prev.cform.startswith("連用形")


def _kotoda_refused(tokens, s, e, _g) -> bool:
    """〜ことだ (advice, "you should") ends a sentence: not ことだから,
    ことだった, ことだと, and not the predicate of a topic (彼の強みは、
    あきらめないことだ is "his strength is not giving up")."""
    nxt = _next_word(tokens, e)
    if nxt is not None and (nxt.lemma == "た" or (nxt.pos == "particle" and nxt.surface in ("から", "けど", "が", "し", "と", "って"))):
        return True
    held = _tok_ending(tokens, e)
    if held is not None and tokens[held].surface.startswith("だっ"):
        return True
    if held is not None and tokens[held].surface.startswith(("だろ", "でしょ")):
        return True                                    # 報われることだろう: a sure guess, no advice (plan 272)
    prev = _prev_word(tokens, s)
    if prev is not None and (_is_copula(prev) or prev.pos == "adjective"):
        return True
    if prev is not None and prev.lemma in ("言う", "云う") and prev.surface in ("いう", "言う"):
        return True                                    # ということだ: hearsay or a conclusion, no advice
    for t in _sentence_tokens_before(tokens, s):
        if t.pos == "particle" and t.surface == "は":
            k = tokens.index(t)
            if k >= 1 and (tokens[k - 1].lemma in _DEFINED_BY_KOTO or (tokens[k - 1].surface == "の" and tokens[k - 1].pos != "particle")
                           or (tokens[k - 1].surface == "の" and k >= 2 and tokens[k - 2].pos in ("auxiliary", "adjective"))):
                return True
            if (k >= 1 and tokens[k - 1].surface == "と" and tokens[k - 1].pos == "particle"
                    and (k + 1 >= len(tokens) or tokens[k + 1].pos != "verb")):
                # X とは、… ことだ defines X, as its tour says (plan 319):
                # 「ゆずる」とは、席を人にあげることだ. The と + は of a
                # quotation goes on to its verb (やめろとは言わないが…).
                return True
    return False


# Nouns a sentence defines by a ことだ: 彼の強みは、あきらめないことだ is
# "his strength is not giving up" -- no advice (plan 151).
_DEFINED_BY_KOTO = frozenset({"強み", "弱み", "問題", "目的", "夢", "趣味", "理由", "原因", "特徴", "長所", "短所", "秘訣",
                      "方法", "役目", "役割", "願い", "望み", "楽しみ", "目標", "条件", "仕事", "課題", "欠点", "悩み",
                      "考え", "意味", "狙い", "希望", "喜び", "心配", "問い", "答え", "結論", "本当"})


def _sentence_tokens_before(tokens, start: int):
    out = []
    for t in reversed([t for t in tokens if t.end <= start]):
        if t.pos == "symbol" and t.surface in _UTTERANCE_ENDS:
            break
        out.append(t)
    return out


def _followed_by(tokens, e, *surfaces) -> bool:
    nxt = _next_word(tokens, e)
    return nxt is not None and nxt.surface in surfaces


# What may follow a の that ends what is said (_explaining_no).
_AFTER_A_FINAL_NO = frozenset({"よ", "ね", "か", "さ", "な", "わ", "ぞ", "ぜ", "かな", "かしら", "ねえ", "よね"})


def _asks_why_no(tokens, start: int) -> bool:
    """Whether the の at `start` is the copula's な and の after a word
    that asks why (なぜなのか, どうしてなの): the explaining の, no
    nominaliser (plan 272)."""
    k = _index_at(tokens, start)
    if k is not None and tokens[k].surface == "の" and k >= 1:
        k -= 1
    return (k is not None and k >= 1 and tokens[k].surface == "な" and _is_copula(tokens[k])
            and tokens[k - 1].surface in ("なぜ", "何故", "どうして"))


def _explaining_no(tokens, end: int) -> bool:
    """Whether the の ending at `end` closes what is said, with nothing
    after it but a softening particle: 好きだったの。, 行くの？, 遭わなきゃ
    いけないのよ -- the explaining の, the casual のです."""
    k = _tok_ending(tokens, end)
    if k is None:
        return False
    at = tokens[k].end
    for u in tokens[k + 1:]:
        # (a space between two phrases closes the first, as a lyric or a
        # subtitle sets them: 何をしていたの　何を見ていたの -- the tagger
        # drops an ASCII space, which leaves a gap in the offsets, and keeps
        # a wide one as a symbol; plan 335)
        if u.start > at:
            return True
        at = u.end
        if u.pos == "symbol":
            return u.surface in _UTTERANCE_ENDS or u.surface in "…‥" or not u.surface.strip()
        if u.pos == "particle" and u.surface in _AFTER_A_FINAL_NO:
            continue
        return False
    return True


def _soreni_refused(tokens, s, e, segments) -> bool:
    """それに is "moreover" where a clause follows it: それに、冷房もない,
    それに家賃も安い. Where the word after it takes it, it is それ and the
    particle (plan 272): それにします, "I'll have that one", それに比べ,
    それに関する記憶, それに挑戦する, それについて."""
    nxt = _next_word(tokens, e)
    if nxt is None:
        return False
    if nxt.pos == "verb" or nxt.surface in ("つい", "は", "対し", "よっ", "よる", "関し", "ひきかえ", "引き換え"):
        return True
    k = _index_at(tokens, nxt.start)
    after = tokens[k + 1] if k is not None and k + 1 < len(tokens) else None
    # (A noun said with する after it is the verb: 挑戦したがる.)
    return nxt.pos == "noun" and after is not None and after.pos == "verb" and after.lemma in ("為る", "する")


def _followed_by_copula(tokens, e) -> bool:
    nxt = _next_word(tokens, e)
    return nxt is not None and _is_copula(nxt)


def _koto_wa_ga_refused(tokens, s, e, segments) -> bool:
    """〜ことは〜が repeats one word around ことは (安いことは安いが):
    anything else is こと + は and a が (忠告を与えることは出来るが)."""
    i, _t = _tok_at(tokens, segments[0][0])
    if i is None or i == 0:
        return True
    k = i - 1
    while k > 0 and tokens[k].pos == "auxiliary":
        k -= 1
    before = tokens[k]
    k = _tok_ending(tokens, segments[0][1])
    after = tokens[k + 1] if k is not None and k + 1 < len(tokens) else None
    return after is None or after.lemma != before.lemma


def _niwaka_refused(tokens, s, e, _g) -> bool:
    """〜にします is choosing (コーヒーにします): not 〜ことにします
    (its own point) nor making X into Y, which has an object (市場を…
    バブル状態にしました)."""
    prev = _prev_word(tokens, s)
    if prev is not None and prev.lemma in ("事", "こと"):
        return True
    if prev is not None and prev.surface == "よう" and prev.lemma in ("様", "よう"):
        return True                     # 起きないようにします: 〜ようにする's (plan 306)
    # (ざく切りにします, 中火で5分蒸し焼きにします: the cook's thing made so,
    # 〜くする／〜にする's -- plan 272)
    at = _index_at(tokens, s)
    if at is not None and tokens[at].surface == "に" and _made_into(tokens, s):
        return True
    return any(t.pos == "particle" and t.surface == "を" for t in _clause_before(tokens, s))


# What a quoted volitional or conjecture is handed to.
_THOUGHT = _SAYING | frozenset({"予言", "期待", "予想", "決心", "推測", "見る", "心配", "確信", "判断", "主張",
                                "説明", "話す", "叫ぶ", "答える", "約束", "誓う", "努力", "する", "為る"})


def _to_marker_refused(tokens, s, e, _g) -> bool:
    """と is "and", "with" or a quotation: not the と of 〜となる ("it
    becomes") or 〜とする, nor of 二度と ("never again")."""
    if _in_set_phrase(tokens, s):
        return True
    prev = _prev_word(tokens, s)
    nxt = _next_word(tokens, e)
    k = _index_at(tokens, s)
    if k is not None and k >= 2 and tokens[k - 1].surface == "なり" and tokens[k - 2].surface in ("何", "なん"):
        return True                     # 何なりとお聞きください: "anything at all", the pool's (plan 314)
    quoted = k is not None and k >= 1 and tokens[k - 1].pos == "symbol" and tokens[k - 1].surface in _CLOSERS
    if prev is not None and prev.cform.startswith("意志推量形") and not quoted and not (
            nxt is not None and (nxt.lemma in _THOUGHT or nxt.surface in _THOUGHT)):
        # だれであろうと見下す is the concession ("whoever it is"); 行こう
        # と思う, 来るだろうと思います are what is thought, and quoted --
        # and so is all a quote closes on (「なぜだろう」とつぶやいた, plan 314)
        return True
    if nxt is not None and nxt.lemma == "為る" and nxt.pos == "verb" and prev is not None \
            and (k2 := tokens.index(nxt)) + 1 < len(tokens) and tokens[k2 + 1].pos == "auxiliary" \
            and tokens[k2 + 1].lemma in ("れる", "られる") and prev.cform.startswith("終止形"):
        # 証だとされた, 危険だとされる: what a thing is said to be, a whole
        # clause quoted -- never 〜とする's own (plan 314); a bare noun's
        # (代名詞とされてきた) is "as", glossed so
        return False
    if nxt is not None and nxt.lemma == "為る" and nxt.pos == "verb" and prev is not None \
            and prev.pos in ("verb", "adjective", "auxiliary") and prev.cform.startswith("終止形") \
            and _closes_its_clause(tokens, tokens.index(nxt)):
        # A whole clause and とする, として、: what is supposed or claimed
        # (被害が相次いでいるとして, "saying that the cases keep coming",
        # plan 272), and its と the quotation's -- never 〜としたら,
        # 〜としても, 〜とすれば, points of their own.
        return False
    if nxt is not None and nxt.lemma in ("成る", "為る") and nxt.pos == "verb":
        # 言うこととすることとは: "saying and doing", two nouns listed
        k = tokens.index(nxt)
        listed = tokens[k + 1:k + 3]
        return not (len(listed) == 2 and listed[0].lemma in ("事", "の") and listed[1].surface == "と")
    prev = _prev_word(tokens, s)
    if prev is not None and prev.pos == "other" and (prev.surface in _TO_MANNER or prev.surface.endswith("々")) \
            and not (nxt is not None and (nxt.lemma in _SAYING or nxt.lemma in _THOUGHT)):
        return True                    # 意外と優しい: the adverb's と (plan 272)
    k = _index_at(tokens, s)
    if k is not None and _must_said_short(tokens, k):
        return True                    # 帰らないと。: 〜ないといけない's (plan 306)
    return prev is not None and prev.surface == "度"


# The な-adjectives of manner said with と (analysis.TO_MANNER).
_TO_MANNER = frozenset({"意外", "案外", "平然", "漠然", "毅然", "呆然", "唖然", "悠然", "颯爽", "歴然", "断然",
                          "公然", "決然", "整然", "雑然", "騒然", "愕然", "泰然", "超然", "敢然", "漫然", "黙然",
                          "茫然", "憤然", "釈然", "厳然", "粛然", "猛然", "忽然"})


_COMPOUND_VERBS = frozenset({"就く", "付く", "つく", "取る", "対する", "因る", "依る", "関する", "於く", "おく",
                             "渡る", "沿う", "基づく", "従う", "伴う", "先立つ", "代わる", "応じる", "際する",
                             "向ける", "限る", "かける", "掛ける", "当たる", "とる", "照らす"})


def _compound_ni(tokens, start: int, end: int) -> bool:
    """Whether a hit from `start` to `end` is a compound particle opened
    by に -- について, にとって, に対して, によって -- whose に is its own
    and no moment, place or receiver."""
    i, t = _tok_at(tokens, start)
    if t is None or t.surface != "に" or i + 1 >= len(tokens):
        return False
    verb = tokens[i + 1]
    return verb.pos == "verb" and verb.lemma in _COMPOUND_VERBS and verb.end <= end


def _counter_refused(tokens, s, e, _g) -> bool:
    """A counter follows a number: 野蛮人 and アメリカ人 are no count."""
    i, t = _tok_at(tokens, s)
    if t is not None and t.lemma in _ONE_TOKEN_COUNTS:
        return False
    if _cut_above(tokens, e):
        return True                     # 一枚上手, "a cut above": nothing flat is counted (plan 272)
    k = next((j for j, u in enumerate(tokens) if u.start <= s < u.end), None)
    if k is not None and k >= 1 and tokens[k - 1].surface == "何" and tokens[k].surface in ("一つ", "ひとつ") \
            or (k is not None and k >= 2 and tokens[k].surface == "つ" and tokens[k - 1].surface in ("一", "ひと")
                and tokens[k - 2].surface == "何"):
        return True                     # 何一つ…ない: "not a single thing", nothing counted (plan 306)
    return not _is_numeral(_prev_word(tokens, s))


# What こと + から is the "from" of, never 〜ことから's "from the fact
# that" (plan 306): ことから始める, 学ぶ, 逃げる, 生まれる, 目をそらす.
_FROM_VERBS = frozenset({"始める", "始まる", "生まれる", "学ぶ", "逃げる", "離れる", "逸らす", "そらす", "練習", "出発",
                         "スタート", "解放", "抜け出す", "逃れる", "教わる", "習う", "得る", "作る", "成る", "出来る"})


def _grounds_a_finding(tokens, e: int) -> bool:
    """Whether 〜ことから at `e` grounds what follows -- a name, a finding,
    a cause (花の町と呼ばれる, 泥棒が入ったと分かった, 器用なことから、修繕を
    頼まれる), or stands alone as the lesson's own piece (川が近いことから)
    -- and is no "from" its clause's verb takes: ことから始める, ことから学ぶ,
    ことから逃げる, ことから目をそらす, ことからではなく."""
    rest = []
    for u in (t for t in tokens if t.start >= e):
        if u.pos == "symbol" and u.surface in "。！？!?、，,":
            break
        rest.append(u)
    words = [u for u in rest if u.pos != "symbol"]
    if words and (words[0].surface in ("では", "じゃ") or (len(words) > 1 and words[0].surface == "で"
                                                         and words[1].surface == "は")):
        return False
    for k, u in enumerate(words):
        if u.pos == "verb" or u.pos == "adjective":
            verb = words[k - 1] if u.lemma in ("為る", "する") and k > 0 and words[k - 1].pos == "noun" else u
            return not (verb.lemma in _FROM_VERBS or verb.surface in _FROM_VERBS)
    return True


# What frames a past recalled, before 〜たものだ (plan 306): 子どものころ、
# よく泳いだものだ.
_RECALLED = frozenset({"よく", "良く", "昔", "ころ", "頃", "時代", "かつて", "当時", "毎日", "毎晩", "毎年", "しばしば",
                       "何度", "いつも", "以前"})


def _a_past_recalled(tokens, s: int) -> bool:
    """Whether the sentence before `s` frames a past it recalls -- よく,
    昔, ころ, 時代, かつて, 定期的に, or a habit's condition (夏になると,
    雨の日には, 会うたびに)."""
    head = _sentence_start(tokens, _index_at(tokens, s) or 0)
    before = [t for t in tokens[head:] if t.start < s]
    if any(t.surface in _RECALLED or t.lemma in _RECALLED for t in before):
        return True
    return any((t.surface == "と" and k > 0 and before[k - 1].lemma in ("成る", "なる"))
               or (t.surface == "たび")
               or (t.surface == "に" and k + 1 < len(before) and before[k + 1].surface == "は" and k > 0
                   and before[k - 1].surface in ("日", "時", "とき", "朝", "夜", "夏", "冬", "春", "秋", "週末"))
               for k, t in enumerate(before))


def _mono_names_a_thing(tokens, s: int) -> bool:
    """Whether the もの of 〜たものだ at `s` is a thing its sentence names
    (plan 306): a thing set as the topic (この歌は…伝わったものだ, これは…
    欲しかったものだ, 取締役会は…目的としたものだ) -- unless a past recalled
    frames a verb with its own object (この油田はかつて…石油を産出したも
    のだ) -- or, with no topic, a subject marked by が whose verb takes no
    object of its own (市が決めたものだ). 困ったものだ, みんなで集まった
    ものだ, 定期的に私をたずねてきたものだった keep "used to" and its kin."""
    k = _index_at(tokens, s)
    if k is None:
        return False
    head = _sentence_start(tokens, k)
    before = tokens[head:k]
    topic = None
    for j, t in enumerate(before):
        nxt = before[j + 1] if j + 1 < len(before) else None
        if nxt is not None and nxt.pos == "particle" and nxt.surface in ("は", "こそ") and _a_thing_named(before, j):
            topic = j
            break
    clause = len(before)
    while clause > 0 and not (before[clause - 1].pos == "symbol" or (before[clause - 1].pos == "particle"
                                                                      and before[clause - 1].conjunctive)):
        clause -= 1
    has_object = any(t.pos == "particle" and t.surface == "を" for t in before[max(clause, topic or 0):])
    if topic is not None:
        return not (_a_past_recalled(tokens, s) and has_object)
    return not has_object and any(t.pos == "particle" and t.surface == "が" and j > 0 and not
                                  _a_person_by_gloss(before[j - 1]) for j, t in enumerate(before) if j >= clause)


# What a topic may be that is no thing もの could name: a time (休みの日は).
_TIMES = frozenset({"日", "時", "とき", "朝", "夜", "昼", "夏", "冬", "春", "秋", "週末", "昔", "ころ", "頃", "年",
                    "今", "今日", "毎日", "以前", "当時", "かつて", "うち", "内", "間", "あいだ", "時代"})


def _a_thing_named(tokens, j: int) -> bool:
    """Whether tokens[j], before は or こそ, names a thing: これ, それ, あれ,
    a noun after この, その, あの, or a noun that is no person and no time."""
    t = tokens[j]
    if t.surface in ("これ", "それ", "あれ"):
        return True
    if t.pos not in ("noun", "suffix") or t.surface in _TIMES or t.proper or t.name_kind:
        return False
    return not (_a_person_by_gloss(t) or t.surface in _DOERS or t.surface.endswith(("さん", "様", "たち", "達")))



# What asks what kind of thing, before もの (plan 306).
_WHAT_KIND = frozenset({"どういう", "どのような", "どんな", "こういう", "そういう", "ああいう", "こんな", "そんな",
                        "あんな"})
# What knows or forgets, after an embedded question (plan 306).
_KNOWING = frozenset({"忘れる", "分かる", "わかる", "判る", "知る", "覚える", "調べる", "聞く", "尋ねる", "思い出す"})


def _a_noun_after(tokens, e: int) -> bool:
    """Whether a noun follows at `e`: 言い方, よさ, たとえ, 一つ, 妥当性 --
    a verb's stem or an adjective's made a noun (言い + 方, よ + さ)."""
    k = _index_from(tokens, e)
    if k >= len(tokens):
        return False
    n = tokens[k]
    if n.pos in ("noun", "pronoun") or n.surface in ("たとえ", "例え"):
        return True                     # (もののたとえ: "a figure of speech", no "even if")
    nxt = tokens[k + 1] if k + 1 < len(tokens) else None
    return nxt is not None and nxt.pos == "suffix" and n.pos in ("verb", "adjective") and nxt.surface in (
        "方", "かた", "さ", "み")


def _asks_what_kind(tokens, s: int) -> bool:
    """Whether what stands before the もの at `s` asks what kind of thing
    it is: どういう, どのような, どんな (cut どの + よう + な or not)."""
    k = _index_at(tokens, s)
    if k is None:
        return False
    before = "".join(t.surface for t in tokens[max(0, k - 3):k])
    return before.endswith(tuple(_WHAT_KIND))


def _asks_no_invitation(tokens, s: int) -> bool:
    """Whether the ませんか at `s` asks leave (〜てもかまいませんか) or asks
    a question its own word asks (どこが, 何を) -- never 何か, 誰か, the
    some- of an invitation (何か飲みませんか)."""
    p = _prev_word(tokens, s)
    if p is not None and p.lemma in ("構う", "かまう"):
        return True
    k = _index_at(tokens, s)
    if k is None:
        return False
    head = _sentence_start(tokens, k)
    for j in range(head, k):
        u = tokens[j]
        nxt = tokens[j + 1] if j + 1 < len(tokens) else None
        if u.surface in ("まだ", "未だ") and u.pos == "adverb":
            return True                     # (まだ届きませんか: "hasn't it come yet?")
        if (u.lemma in _QUESTION_LEMMAS or u.surface in ("どこ", "だれ", "誰", "いつ", "どれ", "なぜ", "どうして", "どの",
                                                         "どんな", "どちら", "どっち", "いくつ", "いくら")) \
                and not (nxt is not None and nxt.surface in ("か", "とか", "なり", "でも", "も", "かしら", "やら")) \
                and not (nxt is not None and nxt.surface == "と" and j + 2 < len(tokens) and tokens[j + 2].surface == "か"):
            # (何とか, 何なり, 誰でも: no question, the any- of a request)
            return True
    return False


def _this_and_that(tokens, s: int) -> bool:
    """Whether the の at `s` is one of どうの…どうのと, "this and that"
    (plan 306)."""
    k = _index_at(tokens, s)
    return k is not None and k >= 1 and tokens[k - 1].surface in ("どう", "こう") and tokens[k - 1].pos == "adverb"


def _toru_itself(tokens, k: int) -> bool:
    """Whether the とって after the に at tokens[k] is 取る itself --
    例にとって, 本を手にとって, "take as an example", "take in hand" --
    never 〜にとって's "for": its noun is 例, or an object marked by を
    stands right before that noun (plan 306)."""
    if k < 1 or k + 1 >= len(tokens) or tokens[k + 1].lemma != "取る":
        return False
    if tokens[k - 1].lemma == "例":
        return True
    j = k - 1
    while j >= 0 and (tokens[j].pos in ("noun", "pronoun", "suffix", "prefix", "adnominal")
                      or (tokens[j].pos == "particle" and tokens[j].surface == "の")):
        j -= 1
    return j >= 0 and tokens[j].pos == "particle" and tokens[j].surface == "を"


def _a_particles_te(tokens, k: int) -> bool:
    """Whether the て at tokens[k] is a compound particle's -- にわたって,
    について, にとって -- its particle written or hidden by a blank (plan
    306)."""
    if k < 2:
        return False
    verb, before = tokens[k - 1], tokens[k - 2]
    # (Not 例にとって, 例に取る "take as an example", nor にしてみれば,
    # 〜にしたら said whole: both try a verb, plan 306.)
    if verb.lemma == "為る" or (before.surface == "に" and _toru_itself(tokens, k - 2)):
        return False
    particles = (before.surface,) if before.pos == "particle" else ("に", "を", "と") if before.surface == "＿" else ()
    joined = {p + verb.surface + tokens[k].surface for p in particles}
    return any(j in alt for pattern in compound_particles() for alt in alternatives(pattern) for j in joined)


def _look_look(tokens, k: int) -> bool:
    """Whether tokens[k:k + 4] is みてみて called out, "look, look!" --
    in kana, opening what is said and closed by a mark (plan 272): ママー、
    みてみて！ -- never ちょっと見てみて, "have a look"."""
    return (k >= 0 and k + 4 <= len(tokens) and tokens[k].surface == "み" and tokens[k + 2].surface == "み"
            and tokens[k].lemma == tokens[k + 2].lemma == "見る"
            and tokens[k + 1].surface == "て" and tokens[k + 3].surface == "て"
            and (k == 0 or tokens[k - 1].pos == "symbol")
            and k + 4 < len(tokens) and tokens[k + 4].pos == "symbol" and tokens[k + 4].surface in ("！", "!", "、"))


def _cut_above(tokens, e: int) -> bool:
    """Whether 上手 read うわて follows `e` (plan 272): 一枚上手."""
    nxt = _next_word(tokens, e)
    return nxt is not None and nxt.surface == "上手" and morphology.kata_to_hira(nxt.reading) == "うわて"


def _konosoa_refused(tokens, s, e, _g) -> bool:
    """どれ is "which one": not どれくらい ("how long, how much")."""
    return sentence_like(tokens, e, ("くらい", "ぐらい", "ほど"))


def sentence_like(tokens, e, surfaces) -> bool:
    nxt = _next_word(tokens, e)
    return nxt is not None and nxt.surface in surfaces


def _ya_refused(tokens, s, e, _g) -> bool:
    """や lists nouns: not いまや, nor や否や, nor the west's copula before
    what is thought or said (その一棟やと思う, plan 348)."""
    prev = _prev_word(tokens, s)
    nxt = _next_word(tokens, e)
    if prev is None or prev.pos not in _NOMINAL or prev.surface in ("いま", "今"):
        return True
    if nxt is not None and nxt.surface == "と" and nxt.pos == "particle" \
            and (v := _next_word(tokens, nxt.end)) is not None and v.lemma in ("思う", "言う"):
        return True
    # ...nor closing what is said (もう時間やで, plan 363).
    from study import particle_glosses
    k = _index_at(tokens, s)
    if k is not None and particle_glosses.key_at(tokens, k) in ("や_da", "や_urge"):
        return True
    return nxt is not None and nxt.surface.startswith("否")


def _nanika_refused(tokens, s, e, _g) -> bool:
    """何か is "something": 歩くものは何か。 asks "what is it?"."""
    nxt = _next_word(tokens, e)
    return nxt is None or (nxt.pos == "symbol" and nxt.surface in _UTTERANCE_ENDS)


def _nai_form_refused(tokens, s, e, _g) -> bool:
    """ない followed by た is no negative (the past of ない is なかった):
    ないたかと思うと is 泣いた, written in kana. Nor is ん after a verb's
    plain form, the explaining の said short (plan 272): なんぼするん？,
    "how much is it?" -- the negative ん is on the ない stem (せん, 行かん)."""
    i, t = _tok_at(tokens, s)
    if t is not None and t.surface == "ん" and i >= 1 and tokens[i - 1].pos in ("verb", "auxiliary") \
            and tokens[i - 1].cform.startswith(("終止形", "連体形")):
        return True
    if t is not None and t.surface in ("なき", "無き"):
        return True                     # (名もなき家事: the old attributive of ない, "-less", no verb's negative)
    if t is not None and i >= 1 and _an_adjective_in_nai(tokens, i - 1):
        return True                     # (この映画はつまらない: "boring", the deck's word -- no "doesn't get stuck", plan 314)
    return (t is not None and t.surface == "ない" and i + 1 < len(tokens) and tokens[i + 1].lemma == "た"
            and tokens[i + 1].surface == "た")


def _an_adjective_in_nai(tokens, k: int) -> bool:
    """Whether the verb in kana at tokens[k] and the ない after it are an
    adjective the deck teaches whole -- つまらない, たまらない -- as the
    breakdown's card reads them (card_lookup.resolve_split_word): never
    after a が, お金がたまらない (plan 314)."""
    from study.card_lookup import resolve_split_word
    verb = tokens[k]
    if verb.pos != "verb" or not all("ぁ" <= c <= "ゟ" for c in verb.surface):
        return False
    hit = resolve_split_word(tokens, k)
    return hit is not None and (hit[1].get("kana") or "").endswith("ない")


# What 〜ことに says it feels about what follows (plan 272): 残念なこと
# に, 驚いたことに -- 全力を尽くしたことに意味がある is こと and に.
_FELT = frozenset({"残念", "驚く", "嬉しい", "悲しい", "困る", "不思議", "幸い", "面白い", "意外", "感心", "呆れる",
                   "恐ろしい", "悔しい", "情けない", "有り難い", "ありがたい", "不幸", "幸運", "興味深い", "皮肉",
                   "良い", "よい", "いい", "悪い", "まずい", "困った",
                   "惜しい", "喜ばしい", "腹立たしい", "驚き", "うれしい", "かなしい", "ざんねん", "困った"})


def _felt_before_koto(tokens, start: int) -> bool:
    """Whether the こと of 〜ことに at `start` follows a word of feeling,
    the な of a な-adjective or the た of a verb aside."""
    k = _index_at(tokens, start)
    if k is None:
        return False
    j = k - 1
    while j >= 0 and tokens[j].surface in ("な", "た", "だ") and tokens[j].pos == "auxiliary":
        j -= 1
    return j >= 0 and (tokens[j].lemma in _FELT or tokens[j].surface in _FELT)


def _explanatory_refused(tokens, s, e, _g) -> bool:
    """〜んです／〜のです explains after a predicate: 私のです is "mine"."""
    i, t = _tok_at(tokens, s)
    if t is None or t.surface not in ("の", "ん"):
        return False
    prev = _prev_word(tokens, s)
    # (a suffix that conjugates is a predicate's: 言いにくいんだけど, plan 272)
    return prev is not None and (prev.pos in ("noun", "pronoun") or (prev.pos == "suffix" and not prev.cform))


def _passive_refused(tokens, s, e, _g) -> bool:
    """おられる is おる's honorific, never a passive; nor is なられる
    (お休みになられる, 先生になられた) -- なる has no passive anyone says
    (plan 272). And where the sentence says the られる is the potential
    (plan 272): an intransitive verb that nobody does to anyone (生きられ
    たなら, 朝起きられず), with no one before に to suffer it (子どもに泣か
    れた is the passive), or one that guesses it cannot be (成し遂げられ
    まい)."""
    prev = _prev_word(tokens, s)
    if prev is not None and prev.surface == "おら":
        return True
    i = _index_at(tokens, s)
    if i is not None and i >= 3 and tokens[i - 1].surface == "さ" and tokens[i - 1].lemma in ("為る", "する") \
            and tokens[i - 2].pos == "noun" and tokens[i - 3].surface in ("ご", "お", "御") \
            and not _suffered_by(tokens, i):
        return True                     # ご希望されますか: the honorific される, said up -- never
        # 祖母にお説教された, the passive (plan 272)
    if i is None or i == 0:
        return False
    if _said_up(tokens, i):
        return True                     # 来館された方, お客さまは…されている, どうされますか (plan 306)
    verb = tokens[i - 1]
    if verb.surface == "なら" and verb.lemma == "成る" and i >= 2 and tokens[i - 2].surface == "に":
        return True
    if i + 1 < len(tokens) and tokens[i + 1].surface == "へん":
        return True                    # 歩かれへん, "I can't walk": the west's potential (plan 272)
    if tokens[i].lemma_reading != "られる":
        return False
    nxt = tokens[i + 1] if i + 1 < len(tokens) else None
    if nxt is not None and nxt.surface == "まい":
        return True
    if _said_as_can(tokens, i):
        return True                    # 借りられますか, 覚えられっこない, 簡単に組み立てられる (plan 272)
    if _suffered_by(tokens, i) or _given_to(tokens, i) or verb.lemma in _SAID_OF or _done_by_name(tokens, i):
        return False                   # (遅刻は認められない: what is not allowed; 声をかけられるままに, plan 306)
    if _on_a_condition(tokens, i):
        return True                    # 少し待てば家で見られる, 四つんばいになれば…くぐり抜けられる (plan 306)
    if _goes_on(tokens, i):
        return False                    # (進められている: what goes on is done to it, plan 272)
    # (plan 272) With no one before に to do it: what it takes with を, not
    # in the past (通知のオン・オフを切り替えられます, "you can switch"), or
    # what it cannot do (刺身は食べられない, 忘れられない) -- the potential.
    if _takes_its_object(tokens, i):
        return True
    if nxt is not None and (nxt.lemma in ("ない", "ず", "ぬ") or (nxt.lemma == "ます" and i + 2 < len(tokens)
                                                                and tokens[i + 2].surface == "ん")):
        return True
    # (...a verb said with nothing around it, the bare form an exam
    # offers, says nothing of who does it: ふれられる, plan 306)
    return verb.lemma in _INTRANSITIVE or (_intransitive(verb.lemma, verb.lemma_reading)
                                           and any(u.pos != "symbol" for u in tokens[:i - 1]))


# The verbs that give a thing to someone, whose passive's subject is
# the one given to and keeps the gift with its を (plan 306): 機会すら
# 与えられず, 苦い豆を勧められて, 悪口雑言を浴びせられれば.
_GIVING = frozenset({"与える", "授ける", "勧める", "薦める", "浴びせる", "課する", "課す"})


def _given_to(tokens, i: int) -> bool:
    """Whether the られる at tokens[i] is a verb of giving whose clause
    keeps what is given (を, すら, さえ) and names nobody before に to give
    it to: the subject is the one given it, the passive (plan 306) --
    子どもにおもちゃを与えられない, where に names who receives, may be
    "cannot give"."""
    if i < 1 or tokens[i - 1].lemma not in _GIVING:
        return False
    clause = _clause_ending_at(tokens, i - 2)
    if any(u.pos == "particle" and u.surface == "に" for u in clause):
        return False
    return any(u.pos == "particle" and u.surface in ("を", "すら", "さえ") for u in clause)


# What befalls without warning (plan 306): 急に, 突然, いきなり.
_SUDDENLY = frozenset({"急", "急に", "突然", "いきなり", "不意", "不意に"})


def _befell_suddenly(tokens, i: int) -> bool:
    """Whether the られる at tokens[i] happens without warning -- 急に
    敬語で話しかけられて: an event, the passive, since what one can do does
    not befall one (plan 306). Never where it becomes an ability (急に食べ
    られるようになった, 突然起きられなくなった)."""
    if any(u.lemma in ("成る", "なる") for u in tokens[i + 1:i + 5]):
        return False
    return any(u.surface in _SUDDENLY for u in _clause_ending_at(tokens, i - 1))


def _on_a_condition(tokens, i: int) -> bool:
    """Whether the clause right before the られる at tokens[i] is a
    condition met with ば -- 少し待てば家で見られる, 材料さえ集まれば…始め
    られる: what becomes possible once it holds (plan 306). A ば inside a
    quotation is that quotation's: 取り替えれば乗れると勧められた."""
    for k in range(i - 2, 0, -1):
        u = tokens[k]
        if u.pos == "symbol" and u.surface in _SENTENCE_ENDS:
            return False
        if u.pos == "particle" and (u.conjunctive or (u.surface in ("と", "って") and k > 0
                                                       and tokens[k - 1].pos in ("verb", "adjective", "auxiliary"))):
            return u.conjunctive and u.surface == "ば"
    return False


def _a_passive_goes_on(tokens, i: int) -> bool:
    """Whether the られる at tokens[i] carries on a sentence that has
    just said, in a passive no one can read otherwise, what is done to
    its subject -- 置かれたあと、…に集められる, 何かが失われ、何かが付け
    加えられる (plan 306): the clause right before it closes on a godan
    verb's れる or される, with a comma, て, or たあと. Any other close is
    another clause's (作られているので、…耐えられる; 聞かれたら、…答えられる)."""
    def _passive(k: int) -> bool:
        return k >= 1 and tokens[k].pos == "auxiliary" and tokens[k].lemma == "れる" \
            and tokens[k - 1].pos == "verb" and (tokens[k - 1].ctype.startswith("五段")
                                                 or tokens[k - 1].lemma in ("為る", "する"))
    for k in range(i - 2, 0, -1):
        u = tokens[k]
        if u.pos == "symbol" and u.surface in _SENTENCE_ENDS:
            return False
        if u.pos == "particle" and u.conjunctive:
            return u.surface == "て" and _passive(k - 1)
        if u.pos == "symbol" and u.surface in _COMMAS:
            before = tokens[k - 1]
            if before.surface in ("あと", "後"):
                return k >= 3 and tokens[k - 2].lemma == "た" and _passive(k - 3)
            return _passive(k - 1) and before.cform.startswith("連用形")
    return False


def _goes_on(tokens, i: int) -> bool:
    """Whether the られる at tokens[i] goes on, comes about or is done
    for good: 進められている, 伝えられてきた, 追いつめられていく, 忘れられて
    しまう, 作り替えられてはいない -- what is done to its subject over time,
    which an ability is not (plan 272, plan 306)."""
    k = i + 1
    if k >= len(tokens) or not (tokens[k].conjunctive and tokens[k].surface == "て"):
        return False
    k += 1
    if k < len(tokens) and tokens[k].pos == "particle" and tokens[k].surface == "は":
        k += 1                          # (作り替えられてはいない)
        return k < len(tokens) and tokens[k].lemma in ("居る", "いる", "おる")
    return k < len(tokens) and tokens[k].lemma in ("居る", "いる", "おる", "来る", "くる", "行く", "いく",
                                                   "仕舞う", "しまう")


@lru_cache(maxsize=4096)
def _intransitive(lemma: str, lemma_reading: str) -> bool:
    """Whether the dictionary's first sense of a verb is intransitive
    alone (答える, 触れる, 生きる): nothing is done to anyone by it, so its
    られる, with nobody before に to suffer it, is the potential (plan
    306). The deck's own senses first, then the pool's."""
    from content import vocab_jmdict_data, vocab_meanings_data
    from study.morphology import kata_to_hira

    reading = kata_to_hira(lemma_reading)
    senses = vocab_meanings_data.get(f"{lemma}::{reading}") or vocab_jmdict_data.get_senses(lemma, reading) or []
    first = set(senses[0].get("tags") or ()) if senses else set()
    return "vi" in first and "vt" not in first


def _felt_as(tokens, i: int) -> bool:
    """Whether the られる at tokens[i] says how a thing strikes one --
    重く感じられ, さびしく感じられる, 親友のように感じられる, 小さく見られる:
    a verb of feeling, thinking or seeing after the way it is felt, the
    passive's "it feels", never "can feel" (plan 306). With an object
    instead it is what one can feel: 喜びも感じられる."""
    if i < 2 or tokens[i - 1].lemma not in ("感じる", "考える", "見る"):
        return False
    how = tokens[i - 2]
    return (how.pos == "adjective" and how.cform.startswith("連用形")) or how.surface in ("ように", "ようで") \
        or (how.surface == "に" and i >= 3 and tokens[i - 3].surface == "よう")


def _clause_ending_at(tokens, k: int) -> list:
    """The words of the clause that ends at tokens[k], back to a mark, a
    conjunctive particle or the と that quotes another clause (方角を知ると
    考えられている: the を is 知る's -- それを当然と感じられる is one clause,
    plan 272)."""
    out = []
    while k >= 0 and not (tokens[k].pos == "symbol" or (tokens[k].pos == "particle" and (
            tokens[k].conjunctive or (tokens[k].surface in ("と", "って") and k > 0
                                      and tokens[k - 1].pos in ("verb", "adjective", "auxiliary"))))
            # (...or a clause closed by よう, こと, の: かぶるよう求められる,
            # 受けることが認められ -- the を is the inner verb's)
            or (tokens[k].surface in ("よう", "ように", "こと", "事", "の") and k > 0
                and tokens[k - 1].pos in ("verb", "auxiliary"))):
        out.append(tokens[k])
        if tokens[k].pos in ("noun", "pronoun") and k > 0 and tokens[k - 1].pos in ("verb", "auxiliary") \
                and tokens[k - 1].cform.startswith("連体形") and tokens[k - 1].lemma not in ("だ", "です"):
            break                       # (...or a noun a clause describes: 規則違反をする者は, 地表を砕くために,
            # the を the inner verb's -- never a な-adjective's な, 好きなときに, plan 306)
        k -= 1
    return out


def _takes_its_object(tokens, i: int) -> bool:
    """Whether the られる at tokens[i] keeps a を in its own clause, not in
    the past: 通知のオン・オフを切り替えられます, それを当然と感じられる --
    "can", since a passive with nobody before に keeps no object (plan 272,
    plan 306)."""
    past = any(u.lemma == "た" for u in tokens[i + 1:i + 3])
    return not past and any(u.surface == "を" and u.pos == "particle" for u in _clause_ending_at(tokens, i - 1))


# What says a られる is what one can do (plan 272): 簡単に組み立てられる,
# 誰でも借りられる, 一目で比べられる, 好きなときに止められる.
_EASILY = frozenset({"うまく", "上手く", "上手", "簡単", "気軽", "手軽", "楽", "自由", "誰でも", "いつでも", "どこでも", "何でも", "一目", "すぐ",
                     "好き", "生", "安心", "無料", "まで", "でも"})


_SAID_OF_WHAT_COMES = frozenset({"すぐ", "まで", "でも"})


def _said_as_can(tokens, i: int) -> bool:
    """Whether the られる at tokens[i] says it can be done: asked politely
    (借りられますか), denied as impossible (覚えられっこない, 止められはしない),
    wished for (忘れられるものなら), or said with ease or freedom in its
    clause (簡単に組み立てられる, 生で食べられます) -- never in the past,
    which tells what was done (迎えられた)."""
    after = [u.surface for u in tokens[i + 1:i + 4]]
    if after[:2] == ["ます", "か"] or "".join(after).startswith(("っこ", "ものなら")) or after[:2] in (["は", "し"],
                                                                                                 ["は", "しな"]):
        return True                     # (もの + なら to the tokenizer: 忘れられるものなら, plan 306)
    quoted = i >= 2 and tokens[i - 2].surface == "と" and tokens[i - 1].lemma in _SAID_AFTER_TO
    if after and (after[0] in ("か", "？", "?")) and not quoted:
        return True                     # (...or asked plainly: 食べられる？, 乗りかえられるかな, 続けられるかどうか --
        # never なぜだと考えられるか, what is thought, plan 306)
    if any(u.lemma == "た" for u in tokens[i + 1:i + 3]):
        return False
    clause = _clause_ending_at(tokens, i - 1)
    return any((u.surface in _EASILY or u.lemma in _EASILY) and (u.surface != "まで" or _a_limit(clause, n))
               for n, u in enumerate(clause))


def _a_limit(clause: list, n: int) -> bool:
    """Whether the まで at clause[n] (the clause read backwards) closes a
    quantity -- 十冊まで, "up to ten": a limit says what one can do, where
    夕方おそくまで, how long, does not (plan 306)."""
    before = clause[n + 1] if n + 1 < len(clause) else None
    return before is not None and (before.pos == "suffix" or bool(re.fullmatch(r"[0-9０-９一二三四五六七八九十百千万]+",
                                                                               before.surface)))


def _done_to_it(tokens, i: int) -> bool:
    """Whether the られる at tokens[i] tells what was done to its subject:
    in the past, with no word of ease or of finally managing (投げられた,
    迎えられた, 報じられました), by someone named by によって, or in 〜られ方
    and 〜られるまま (plan 272)."""
    after = tokens[i + 1:i + 4]
    if _done_by_name(tokens, i):
        return True
    past = any(u.lemma == "た" and u.pos == "auxiliary" for u in after[:2]) and not any(
        u.lemma in ("ない", "ず", "ぬ") or u.surface in ("なら", "ら") for u in after[:3])
    if i >= 1 and tokens[i - 1].lemma in _INTRANSITIVE:
        return False                    # (生きられたなら: nobody lives a life to anyone, plan 272)
    # (...but no limit or speed, which say "can" of what is to come and
    # how fast it was done in the past: 深夜まで続けられた, すぐに鎮め
    # られた, 八時までに決められた場所, plan 306)
    managed = any((u.surface in _EASILY and u.surface not in _SAID_OF_WHAT_COMES)
                  or u.surface in ("やっと", "ようやく", "なんとか", "何とか", "無事", "全部", "全て")
                  for u in _clause_ending_at(tokens, i - 1))
    return past and not managed


def _done_by_name(tokens, i: int) -> bool:
    """〜られ方, 〜られるまま, by someone named with によって: the passive
    by its own words (plan 272)."""
    after = tokens[i + 1:i + 2]
    return bool(after and after[0].surface in ("方", "まま")) or any(u.surface == "よっ" for u in tokens[max(0, i - 4):i])


def _potential_refused_by_use(tokens, s, e) -> bool:
    """Where the sentence says the られる is the passive (plan 272): it is
    going on (求められている, 使われている -- what can be done does not go
    on), or someone stands before に to do it (弟にケーキを食べられた)."""
    i = _index_at(tokens, s)
    if i is None or tokens[i].lemma_reading != "られる":
        return False
    if _done_by_name(tokens, i) or (_done_to_it(tokens, i) and not _passive_refused(tokens, s, e, None)):
        return True                     # (...the past unless it says it could: くださればこそやりとげられた, plan 306)
    nxt = tokens[i + 1] if i + 1 < len(tokens) else None
    if _goes_on(tokens, i) or _felt_as(tokens, i) or _given_to(tokens, i):
        return True
    if (_befell_suddenly(tokens, i) or _a_passive_goes_on(tokens, i)) and not _passive_refused(tokens, s, e, None):
        return True                     # (...where nothing says "can": 届けようにも届けられない, plan 306)
    verb = tokens[i - 1] if i >= 1 else None
    negative = nxt is not None and nxt.lemma in ("ない", "ず", "ぬ")
    if verb is not None and ((verb.lemma in _SAID_OF and not _said_as_can(tokens, i)) or (not negative and
            verb.lemma in _SAID_AFTER_TO and i >= 2 and tokens[i - 2].surface == "と"
            and tokens[i - 2].pos == "particle" and not _takes_its_object(tokens, i))):
        return True                    # 支援が求められる, 有効と認められる, 回復したと見られる (plan 272)
        # (...and what is said or thought after と: と読み上げられる謝罪文,
        # と考えられる, plan 306 -- but それを当然と感じられる keeps its を,
        # which no passive does with nobody before に: "can feel it")
    return _suffered_by(tokens, i)


# The る-verbs whose られる says what is asked or held of a thing (plan
# 272): 支援が求められる is "is called for", no "can ask for" -- in the
# negative too (遅刻は認められない, 何も求められず), and 用いる, what a
# thing is used for (原子力製造に用いられる, この語は今では用いられない,
# plan 306).
_SAID_OF = frozenset({"求める", "認める", "用いる"})
# The る-verbs of saying and thinking whose られる after a quotation's と is
# the passive (plan 272's と見られる; plan 306): と読み上げられる, と考え
# られる, と伝えられる -- "is read out", "is thought", never "can".
_SAID_AFTER_TO = frozenset({"見る", "読み上げる", "考える", "伝える", "感じる", "信じる", "述べる", "唱える",
                            "告げる", "報じる", "教える", "答える", "称える", "捉える", "位置付ける", "位置づける"})


# Intransitive る-verbs whose られる, with nobody before に, can only be
# the potential (plan 272): no one 生きる's or 起きる's anyone.
_INTRANSITIVE = frozenset({"生きる", "起きる", "寝る", "出る", "来る", "逃げる", "居る", "降りる", "落ちる",
                           "出掛ける", "出かける", "生まれる", "慣れる", "痩せる", "太る", "眠る"})
# Who suffers a passive or does it: a person, by a word for one or an
# honorific, an animal, the rain.
_DOERS = frozenset({"私", "僕", "俺", "彼", "彼女", "弟", "妹", "兄", "姉", "母", "父", "子ども", "子供", "こども",
                    "祖母", "祖父", "両親", "母親", "父親", "先輩", "後輩", "監督", "コーチ", "彼ら", "大人",
                    "先生", "友達", "友だち", "犬", "猫", "誰か", "人", "皆", "みんな", "上司", "部長", "社長", "客",
                    "雨", "泥棒", "警察", "親", "夫", "妻", "息子", "娘", "隣", "店員", "医者", "他人", "相手"})


def _a_person_by_gloss(w) -> bool:
    """Whether a noun is a person or people by the first gloss the deck or
    the dictionary gives it (家族 "family", 先輩, 客): a doer _DOERS does
    not list (plan 306)."""
    from study.morphology import _noun_meaning, kata_to_hira
    from study.reading_context import _PERSON_GLOSS

    first = re.split(r"[,;]", _noun_meaning(w.surface, kata_to_hira(w.reading)) or "", maxsplit=1)[0]
    return bool(_PERSON_GLOSS.search(first.lower()))


# What one is regarded or thought as, with と, whose (ら)れる is the
# passive (plan 306) -- never 言う, which a teacher's と言われた says up.
_REGARDED = frozenset({"思う", "考える", "見なす", "見做す", "みなす", "見る", "呼ぶ", "認める", "評する", "予想",
                       "期待", "予測", "推測", "推定", "感じる", "信じる", "噂"})
# Who the honorific (ら)れる is said of (plan 306): a person the sentence
# raises.
_RESPECTED = frozenset({"先生", "社長", "部長", "課長", "教授", "校長", "会長", "お客様", "お客さま", "客様", "御客様",
                        "皆様", "皆さま", "みなさま", "医師", "監督", "先輩"})


def _respected(t) -> bool:
    return t.surface in _RESPECTED or t.surface.endswith(("様", "さま")) or (
        t.surface == "方" and morphology.kata_to_hira(t.reading or "") == "かた")


def _said_up(tokens, i: int) -> bool:
    """Whether the (ら)れる at tokens[i] raises its doer, the honorific,
    no passive (plan 306): it says of a respected person what they do
    (来館された方, お客さまは、…お仕事をされている, 先生が本を書かれた), or
    asks the listener what they will do (どうされますか) -- never with a
    doer and its に (先生に叱られた, the passive)."""
    if _suffered_by(tokens, i) or _done_by_a_person(tokens, i):
        return False
    if tokens[i - 1].lemma in _REGARDED and i >= 2 and any(
            t.pos == "particle" and t.surface in ("と", "って") for t in tokens[_sentence_start(tokens, i):i - 1]):
        return False                    # (上手とみなされている, 知っていると思われがち: regarded, the passive)
    if i >= 2 and tokens[i - 1].surface in ("させ", "せ") and tokens[i - 1].pos == "auxiliary":
        return False                    # (けがをさせられた方: the causative's passive)
    after = tokens[i + 1:i + 3]
    if len(after) == 2 and after[0].pos == "auxiliary" and after[0].surface in ("た", "る") and _respected(after[1]) \
            and tokens[i - 1].lemma not in _HARMS:
        return True
    if tokens[i - 1].lemma in ("為る", "する") and i + 2 < len(tokens) and tokens[i + 1].lemma == "ます" \
            and any(t.surface in ("どう", "何", "なに", "いかが") for t in tokens[_sentence_start(tokens, i):i]) \
            and any(t.surface in ("か", "？", "?") for t in tokens[i + 1:i + 5]):
        return True
    head = _sentence_start(tokens, i)
    for k in range(head, i - 1):
        if tokens[k + 1].pos == "particle" and tokens[k + 1].surface in ("は", "が") and _respected(tokens[k]) \
                and not _ga_of_a_noun(tokens, k + 1, i) and tokens[i - 1].lemma not in _HARMS:
            return True
    return False


# What one suffers, whose (ら)れる is the passive whoever undergoes it
# (plan 306): 自転車を盗まれた方, 男に襲われる.
_HARMS = frozenset({"盗む", "襲う", "騙す", "だます", "叱る", "殴る", "刺す", "奪う", "踏む", "噛む", "叩く", "壊す",
                    "捕まえる", "怒る", "ぶつ", "蹴る", "笑う", "疑う", "嫌う", "邪魔", "批判", "非難", "攻撃", "誘拐",
                    "逮捕", "解雇", "無視", "拒否", "反対"})


def _done_by_a_person(tokens, i: int) -> bool:
    """Whether a person or a title marked by に or から stands in the
    clause before the (ら)れる at tokens[i] -- its doer: 専務に辞められた,
    生徒たちから慕われている, 株主から浴びせられた (plan 306)."""
    for k in range(i - 1, 0, -1):
        t = tokens[k]
        if t.pos == "symbol" or (t.pos == "particle" and t.conjunctive):
            return False
        if t.pos == "particle" and t.surface in ("に", "から") and not t.conjunctive:
            w = tokens[k - 1]
            if _respected(w) or w.surface in _DOERS or w.surface.endswith(
                    ("さん", "くん", "ちゃん", "様", "たち", "達", "者", "長", "務", "生", "員", "家", "客")) \
                    or (w.pos == "noun" and _a_person_by_gloss(w)):
                return True
    return False


def _suffered_by(tokens, i: int) -> bool:
    """Whether a doer and its に stand in the clause before tokens[i]: 弟
    に, 母に, 田中さんに (_DOERS, or a name's honorific)."""
    for k in range(i - 1, 0, -1):
        t = tokens[k]
        if t.pos == "symbol" or (t.pos == "particle" and t.conjunctive):
            return False
        if t.pos == "particle" and t.surface == "に":
            w = tokens[k - 1]
            if w.surface in _DOERS or w.surface.endswith(("さん", "くん", "ちゃん", "様", "たち", "達")) \
                    or (w.pos == "suffix" and w.surface in ("さん", "くん", "ちゃん", "様", "たち", "達")) \
                    or (w.pos == "noun" and _a_person_by_gloss(w)):
                return True
    return False


# Nouns whose に makes an adverb of them (plan 306): 互いに, 共に.
_NI_MAKES_AN_ADVERB = frozenset({"互い", "お互い", "共", "一緒", "同時", "次", "次々", "順", "順番", "最初", "最後"})
# What says how a deed is done, never what a thing is made (plan 306):
# そうじだけはまめにしている, 雑用も真剣にしてくれる.
_MANNERS = frozenset({"まめ", "忠実", "熱心", "真剣", "一生懸命", "いっしょうけんめい", "地道", "着実", "丹念", "念入り",
                      "懸命", "必死"})
# ...and what may say either: 掃除を丁寧にする does it with care, ことばを
# ていねいにする makes the words polite (the tour's own question). The
# deed, or no object at all, decides (片付けを適当にしたら: done sloppily).
_MANNERS_OR_QUALITIES = frozenset({"丁寧", "ていねい", "真面目", "まじめ", "慎重", "適当", "てきとう", "いい加減",
                                   "大雑把", "おおざっぱ"})


# What a street is said of, never what one follows (plan 306): 人が行き
# 交う通り, 一本入った通り, 前の通り -- 言われた通りに, 地図の通りに are
# the point's.
_STREET_VERBS = frozenset({"行き交う", "入る", "続く", "並ぶ", "抜ける", "曲がる", "交わる", "延びる", "伸びる", "通じる",
                           "面する", "賑わう", "にぎわう", "走る"})
_STREET_SIDES = frozenset({"前", "駅前", "裏", "横", "向かい", "正面", "近く", "隣", "表", "家の前", "店の前"})


def _a_street(tokens, s: int) -> bool:
    """Whether the 通り at `s` is a street its clause describes: a verb
    of where a street goes or what fills it (行き交う, 入った), or a side
    and の (前の通り) -- never what was said or planned (plan 306)."""
    p = _prev_word(tokens, s)
    if p is None:
        return False
    if p.pos == "auxiliary" and p.lemma == "た":
        k = _index_at(tokens, p.start)
        p = tokens[k - 1] if k else None
        if p is None:
            return False
    if p.pos == "verb" and p.lemma in _STREET_VERBS:
        return True
    if p.surface == "の" and p.pos == "particle":
        k = _index_at(tokens, p.start)
        return bool(k) and tokens[k - 1].surface in _STREET_SIDES
    return False


def _a_bare_street(tokens, s: int, e: int) -> bool:
    """Whether a 通り with no に is no 〜通りに: the point stands bare only
    after what was said, done or planned, a verb or a noun's の, and
    before a comma or the deed (おっしゃった通り、, 思ったとおりだった) --
    never この通り or その通り, "like this", "exactly", nor a street
    named by what it takes (通りを, 通りは, plan 306)."""
    k = next((j for j, t in enumerate(tokens) if t.start < e <= t.end), None)
    if k is None or tokens[k].surface.endswith("に"):
        return False
    p = _prev_word(tokens, s)
    if p is None or p.surface in ("この", "その", "あの", "どの", "こんな", "そんな", "あんな") or p.pos == "adnominal":
        return True
    voiced = morphology.kata_to_hira(tokens[k].reading or "").startswith("どおり") and p.end == tokens[k].start
    n = tokens[k + 1] if k + 1 < len(tokens) else None
    if voiced:
        # (いつもどおり出社する, これまでどおり: a noun's どおり in kana stands
        # with anything after it, as before plan 306; in kanji after a noun
        # it is the dictionary's word, 平常通り, or a street, 銀行通り,
        # 「中央通り」で)
        return tokens[k].surface != "どおり" or p.proper or bool(p.name_kind) \
            or (n is not None and n.surface in ("を", "で"))
    if not (p.pos in ("verb", "auxiliary") or (p.surface == "の" and p.pos == "particle")):
        return True
    return not (n is not None and (n.surface in ("、", "，") or n.pos == "verb" or _is_copula(n)))


def _done_in_a_manner(tokens, s: int) -> bool:
    """Whether the に at `s` makes an adverb of a manner (まめに, 丁寧に)
    for a する that does a deed -- no "make it so" (plan 306)."""
    p = _prev_word(tokens, s)
    if p is None:
        return False
    if p.surface in _MANNERS:
        return True
    if p.surface not in _MANNERS_OR_QUALITIES:
        return False
    k = _index_at(tokens, p.start)
    head = _sentence_start(tokens, k) if k is not None else 0
    for j in range(k - 1 if k else -1, head - 1, -1):
        u = tokens[j]
        if u.pos == "symbol":
            break
        if u.pos == "particle" and u.surface in ("を", "は", "も") and j > head:
            noun = tokens[j - 1]
            if noun.surface in ("だけ", "ばかり", "こそ") and j - 1 > head:
                noun = tokens[j - 2]
            return _a_deed(noun)
    return True                          # (ていねいにしないといけない: no object, a manner)


def _a_deed(noun) -> bool:
    """Whether a noun names a deed, which a manner says how is done: a
    する noun (掃除, 連絡) or a verb's stem (片付け, 手入れ)."""
    if noun.verbal:
        return True
    if not noun.surface or noun.pos != "noun" or not noun.surface[-1] in "えけげせぜてでねべぺめれ":
        return False
    from study.morphology import tokenize

    verb = tokenize(noun.surface + "る") or []
    return len(verb) == 1 and verb[0].pos == "verb" and verb[0].lemma.endswith("る")


def _acts_on_nothing(tokens, s, e, _g) -> bool:
    """〜くする／〜にする acts on a thing (部屋をきれいにする, テレビの音、
    小さくする -- the を dropped as speech drops it). An adjective + する
    with nothing before it in its sentence acts on nothing, and is the
    adverbial form and する: 静かにしてください, "be quiet" (plan 188)."""
    before = _sentence_tokens_before(tokens, s)
    if before and before[0].end == s and _a_made_state(before[0]):
        return False                        # 強火にして: the heat made high (plan 272)
    if before and before[0].end == s and before[0].pos in ("other", "noun", "suffix"):
        before = before[1:]                 # (静か of 静かにする is the adjective itself)
    return not any(x.pos in _NOMINAL or (x.pos == "particle" and x.surface == "を") for x in before)


def _noha_da_refused(tokens, s, e, segments) -> bool:
    """〜のは〜だ puts a noun in focus: 好きなのはすしです, 来たのは田中さん
    だ, 休んだのは、病気だったからです. Not the の of というのは (that point's
    own), and not a copula after an adjective, a verb or a manner word --
    本を読むのは楽しいです says what reading is, 小さいのはどうですか asks
    about the small one (plan 188)."""
    prev = _prev_word(tokens, segments[0][0])
    if prev is not None and prev.lemma in ("言う", "云う"):
        return True
    # (休んだのは、病気だったからです: the だった inside the reason is not
    # the one the focus closes on, plan 272)
    k = _index_at(tokens, segments[-1][0])
    if k is not None:
        j = k + 1
        while j < len(tokens) and tokens[j].pos == "auxiliary" and tokens[j].lemma == "た":
            j += 1
        # (...nor the だ of a quote inside the focus: 思い出すのは、…学ぶのだ
        # という先生の言葉です)
        if j < len(tokens) and tokens[j].pos == "particle" and tokens[j].surface in ("から", "ので", "と", "って") \
                and any(_is_copula(u) for u in tokens[j + 1:_sentence_end(tokens, j)]):
            return True
    i = _index_at(tokens, segments[-1][0])
    if i is None or i == 0:
        return False
    first = _index_at(tokens, segments[0][0])
    if first is not None and any(
            u.pos == "particle" and u.conjunctive and u.surface not in ("て", "で") and k > first + 1
            and tokens[k - 1].pos in ("verb", "adjective", "auxiliary") and k + 1 != i
            for k, u in enumerate(tokens[:i]) if k > first):
        # (いいのは助かるが、…難点だ: the focus's clause closed on its own
        # verb, and the だ is the next clause's -- never 休んだのは、病気
        # だったからです, whose から is the focus, plan 272)
        return True
    before = tokens[i - 1]
    if before.pos in ("verb", "adjective") or before.surface == "どう":
        return True
    return before.pos == "adverb" and not _is_question_word(before)


def _kotogaaru_refused(tokens, s, e, _g) -> bool:
    """〜ことがある is experience after た (行ったことがある); 粗野なこと
    がある ("there are times when") is not its lesson."""
    prev = _prev_word(tokens, s)
    return prev is None or prev.lemma != "た"


def _after_copula_na(tokens, s, e, _g) -> bool:
    """A noun modified by a な-adjective is that noun (大変なことになる,
    特異なものだった), no construction built on it."""
    prev = _prev_word(tokens, s)
    return prev is not None and (_is_copula(prev) or prev.surface in ("みたいな", "ような"))


def _toiu_refused(tokens, s, e, _g) -> bool:
    """〜という names or quotes before a noun: not といわず〜といわず,
    といえば or といえる, which conjugate いう into other points; nor
    「遅かったな」と言う兄, the one who says it (plan 272)."""
    text = "".join(t.surface for t in tokens if s <= t.start < e)
    if any(s <= t.start < e and t.lemma in ("言う", "いう") and t.surface[:2] in ("いえ", "言え") for t in tokens):
        return True                     # 最大の失敗だといえよう: "one may say", 言える's (plan 272)
    if text.startswith("って") and not ((n := _next_word(tokens, e)) is not None and n.pos in ("noun", "pronoun", "suffix")):
        return True                     # 来るって言うよ: what was said, 〜と言います's (plan 348)
    return text.endswith(("いわ", "いえ", "いっ", "言わ", "言え", "言っ")) or _said_by(tokens, s, e)


_SONNA = frozenset({"こんな", "そんな", "あんな", "どんな"})


def _wakenai_refused(tokens, s, e, _g) -> bool:
    """わけがない said without its が (帰るわけないよ, そんなわけなくない？)
    stands after a predicate's plain form or そんな, as the lesson says
    it (plan 350): after a noun or の, わけない is the adjective "easy"
    (そんなのわけないよ, わけない仕事), and before a verb わけなく is
    "easily" (わけなく解いた)."""
    text = "".join(t.surface for t in tokens if s <= t.start < e)
    if not text.startswith(("わけな", "訳な")):
        return False
    prev = _prev_word(tokens, s)
    if prev is None or prev.end != s:
        return True
    if prev.pos == "adnominal":
        return prev.surface not in _SONNA
    return prev.pos not in _PREDICATE or not prev.cform.startswith(("連体形", "終止形"))


_GOOD = frozenset({"いい", "よい", "良い", "よかっ", "良かっ", "よろしい"})


def _toiuto_refused(tokens, s, e, _g) -> bool:
    """〜というと／〜といえば puts a NOUN forward to say what it calls to
    mind (夏といえば花火, 育成っていうと, plan 350). After a quote, a
    clause or a cry, と言うと is the verb "say" and the と of "when"
    (「はい」と言うと、笑った, 帰ると言うと); どちらかといえば is "if
    anything", 私はといえば "as for me", 何と言えば "what to say", and
    ごめんと言えばいい "you just have to say sorry". Nor where a verb
    follows at once, what the saying sets off (バカって言うと怒るよ,
    "say 'idiot' and he gets angry"): what a topic calls to mind follows
    a pause, a noun or a judgment (冬といえば寒いよね)."""
    prev = _prev_word(tokens, s)
    if prev is None or prev.pos not in ("noun", "pronoun", "suffix") or prev.surface in _QUESTION_WORDS:
        return True
    nxt = _next_word(tokens, e)
    return nxt is not None and (nxt.surface in _GOOD or nxt.lemma in ("良い", "いい", "よい") or nxt.pos == "verb")


def _said_by(tokens, s: int, e: int) -> bool:
    """Whether a quotation + と + 言う in kanji stands before the person
    who says it (plan 272): 「遅かったな」と言う兄 is "my brother, who
    said …", 〜と言います's, where 「ありがとう」という言葉 names the
    word, 〜という's."""
    from study.card_lookup import _alive
    i = _index_at(tokens, s)
    if i is None or i == 0 or not _quoted_before(tokens[i].start, tokens):
        return False
    k = next((k for k in range(i + 1, len(tokens)) if tokens[k].lemma in ("言う", "云う")), None)
    if k is None or not tokens[k].surface.startswith("言") or k + 1 >= len(tokens):
        return False
    after = tokens[k + 1]
    return after.pos == "noun" and _alive(after.surface)


def _youni_refused(tokens, s, e, _g) -> bool:
    """〜ように (so that) is not the ように of a reported instruction
    (〜ように言う, its own point), of manner (好きなように), or of a
    likeness (私のように)."""
    nxt = _next_word(tokens, e)
    if nxt is not None and (nxt.lemma in _SAYING or nxt.surface in _SAYING):
        return True
    prev = _prev_word(tokens, s)
    # (nor the よう of a verb's stem, "the way of": 聞きようによっては,
    # "depending on how you hear it", plan 272)
    return prev is not None and (_is_copula(prev) or prev.surface == "の"
                                 or (prev.pos == "verb" and prev.cform.startswith("連用形") and prev.end == s))


# The verbs a compound particle on に is built on (に対して, にひきかえ,
# に比べて, plan 272), whose に a のに before them is.
_NI_PARTICLE_VERBS = frozenset({"対する", "比べる", "ひきかえる", "引き換える", "引き替える", "関する", "反する", "伴う", "応じる",
                                "基づく", "因る", "よる", "加える", "際する", "先立つ", "沿う", "向ける", "限る"})
# What meets a deed, or notices it, after which のに is の + に (plan
# 272): 登るのに成功した, 彼がいるのに気づいた, 話すのに慣れる.
_DEED_MET = frozenset({"気づく", "気付く", "合わせる", "付き合う", "飽きる", "慣れる", "反対", "賛成", "成功", "失敗",
                       "夢中", "協力"})


def _a_deed_met(tokens, e: int) -> bool:
    """Whether what follows a verb's のに takes it as the deed it meets
    or notices -- neither "although" nor "for (doing)"."""
    k = _index_from(tokens, e)
    if k < len(tokens) and tokens[k].pos == "verb" and (
            tokens[k].lemma in ("為る", "する", "致す", "いたす", "変える", "替える", "換える", "代える", "取り替える",
                                "取り換える", "かえる") or tokens[k].lemma in _NI_PARTICLE_VERBS):
        return True                     # 大きいのにします, "the big one"; 新しいのにかえる, "change it for a
        # new one"; のに対して, のにひきかえ: に's own
    for u in tokens[k:k + 3]:
        if u.pos == "symbol" or (u.pos == "particle" and u.conjunctive):
            return False
        if u.lemma in _DEED_MET or u.surface in _DEED_MET:
            return True
    return False


def _a_hakata_to(tokens, s: int) -> bool:
    """Whether the と at s closes a question in Hakata speech (何しよる
    と？, どこ行くと？, plan 272): neither "and" nor "if"."""
    from study import particle_glosses
    k = _index_at(tokens, s)
    return k is not None and k >= 1 and particle_glosses._a_hakata_question(tokens, k)


def _almost_de(tokens, k: int) -> bool:
    """Whether the で at k is もう少しで's, "almost" (あと一歩で優勝だった,
    plan 272): no place or means."""
    from study import particle_glosses
    return particle_glosses._almost_at(tokens, k)


# What a line calls to with よ (plan 272): 神よ！, 友よ、 -- never 明日よ！,
# 嘘よ！, "it's tomorrow", "it's a lie".
_CALLED_TO = frozenset({"神", "神様", "友", "友人", "友よ", "少年", "少女", "若者", "諸君", "皆", "みんな", "風", "空",
                        "海", "山", "星", "太陽", "夢", "愛", "命", "魂", "子", "子ら", "母", "父", "兄弟", "同志",
                        "戦士", "王", "勇者", "人類", "世界", "故郷", "春", "光", "心", "君", "あなた", "汝", "主"})


# The moments a 〜に is "when", never "per" (plan 272): 熱が出たときに1回.
_MOMENTS = frozenset({"とき", "時", "前", "まえ", "後", "あと", "際", "たび", "度", "うち", "途中", "間", "あいだ"})


def _all_one_can(tokens, k: int) -> bool:
    from study import particle_glosses
    return particle_glosses.all_one_can(tokens, k)


def _as_many_as(tokens, k: int) -> bool:
    from study import particle_glosses
    return particle_glosses.as_many_as(tokens, k)


def _toka_to_refused(tokens, s, e, _g) -> bool:
    """The conditional 〜と is not a quotation (終わるとあてこんでいた,
    行くと彼は言った, plan 272)."""
    nxt = _next_word(tokens, e)
    k = _index_at(tokens, s)
    if k is not None and k >= 1 and (tokens[k - 1].cform.startswith("語幹") or tokens[k - 1].lemma in ("寝ぬ", "去ぬ", "往ぬ")
                                     or (nxt is not None and nxt.lemma in ("一緒", "いっしょ"))):
        return True                    # (おかしと、ゆかた; いぬといっしょに: a noun UniDic read
        # as a stem or an old verb, and と "and", "with" -- plan 272)
    opening = k is not None and k >= 1 and tokens[k - 1].lemma in ("為る", "する") and (
        k == 1 or (tokens[k - 2].pos == "symbol" and (tokens[k - 2].surface in _UTTERANCE_ENDS
                                                     or tokens[k - 2].surface in ("「", "『"))))
    # (すると、…: "thereupon", the conjunction's card, plan 272)
    if k is not None and (_must_said_short(tokens, k) or (tokens[k].start, tokens[k].end) in set(_quote_to_spans(tokens))):
        return True                    # 帰らないと。, すぎないと気づかされる, いけないと、母が言った (plan 306)
    return opening or (nxt is not None and (nxt.lemma in _SAYING)) or (k is not None and _said_with_to(tokens, k))


# What shows or claims a thing said, besides the verbs of saying (plan 306).
_SHOWING = frozenset({"示す", "物語る", "訴える", "強調", "主張"})


def _quoted_across_a_comma(tokens, k: int) -> bool:
    """Whether the と at tokens[k] closes a stated clause (an ending or an
    adjective before it: いけない, のだ) and hands it across a comma to the
    one verb of what follows, a verb of saying or showing (plan 306):
    スマホを見ちゃいけないと、母が言った; 変えることはできるのだと、この町は
    示している. 家に帰ると、母が言った, after a deed, is a "when"."""
    prev = tokens[k - 1] if k else None
    if prev is None or prev.pos not in ("auxiliary", "adjective") or k + 1 >= len(tokens) \
            or tokens[k + 1].surface not in _COMMAS:
        return False
    rest = _sentence_after_index(tokens, k + 1)
    verbs = [u for u in rest if u.pos == "verb" and not u.auxiliary_use]
    if len(verbs) != 1 or not any(u.surface in ("が", "は") and u.pos == "particle" for u in rest):
        return False
    verb = verbs[0]
    n = rest.index(verb)
    # (only who says it between: 五パーセントですと、承認を得るのは難しいかと
    # 存じます is a condition, its 存じます another quotation's)
    if any(u.pos not in ("noun", "pronoun", "adnominal", "prefix", "suffix", "adverb", "particle")
           or (u.pos == "particle" and u.surface not in ("が", "は", "も", "の", "に")) for u in rest[:n]):
        return False
    return verb.lemma in _SAYING_VERBS and verb.lemma not in ("為る", "する") or verb.lemma in _SHOWING or (
        verb.lemma in ("為る", "する") and n > 0 and rest[n - 1].lemma in _SHOWING)


def _must_said_short(tokens, k: int) -> bool:
    """Whether the と at tokens[k] is 〜ないといけない said short: a verb's
    ない and と, then nothing but a mark or a softener (もうこんな時間だから、
    帰らないと。, 早く行かないとね -- plan 306); or だめ for いけない (帰らない
    とだめだよ, plan 348)."""
    if k < 2 or tokens[k].surface != "と" or tokens[k - 1].lemma != "ない" or tokens[k - 1].pos != "auxiliary" \
            or tokens[k - 2].pos not in ("verb", "auxiliary"):
        return False
    rest = tokens[k + 1:]
    if rest and rest[0].surface in ("だめ", "ダメ", "駄目"):
        rest = rest[1:]
        while rest and (_is_copula(rest[0]) or (rest[0].pos == "auxiliary" and rest[0].lemma in ("です", "た"))):
            rest = rest[1:]
    for u in rest:
        if u.pos == "symbol" and u.surface in _UTTERANCE_ENDS:
            return True
        if not (u.pos == "particle" and u.surface in _SOFTENERS):
            return False
    return True


def _must_short_spans(tokens):
    """〜ないといけない said short (plan 306): 帰らないと。 -- its ない and
    と, いけない left unsaid."""
    return [(tokens[k - 1].start, tokens[k].end) for k in range(2, len(tokens)) if _must_said_short(tokens, k)]


def _as_one_should(tokens, e: int) -> bool:
    """Whether ある after として is あるべき／あるまじき, what one in that
    capacity should or should never be (plan 272): 公人としてあるまじき
    行為, 教師としてあるべき姿 -- として's "as", no 〜てある."""
    k = _index_at(tokens, e)
    return (k is not None and k + 1 < len(tokens) and tokens[k].lemma in ("有る", "ある")
            and tokens[k + 1].surface in ("まじき", "べき", "べし", "まじ"))


def _te_aux_refused(tokens, s, e, _g) -> bool:
    """A compound particle in て (にあたって, をもって, として) followed
    by an auxiliary verb is the verb itself: 接待にあたっている is "be in
    charge of", 興味をもっている "have an interest" -- and をもって after
    what one holds in mind is 持つ, "with" it (責任をもって働く, 自信を
    もって答える, plan 306), where 実力をもって, 書面をもって are the means."""
    nxt = _next_word(tokens, e)
    if nxt is not None and nxt.pos == "verb" and (nxt.lemma in _AUX_AFTER_TE or nxt.surface in _AUX_AFTER_TE):
        return True
    k = _index_at(tokens, s)
    return k is not None and k >= 1 and tokens[k].surface == "を" and tokens[k - 1].surface in _HELD_IN_MIND


# What one holds in mind, whose をもって is 持つ, "with it" (plan 306).
_HELD_IN_MIND = frozenset({"責任", "自信", "誇り", "興味", "関心", "勇気", "希望", "責任感", "愛情", "熱意", "疑問", "夢",
                           "目標", "目的", "意識", "余裕", "覚悟", "信念", "プライド", "情熱", "好奇心", "思いやり"})


@lru_cache(maxsize=512)
def _passes_by_word(stem: str) -> bool:
    """Whether the dictionary's stem + 過ぎる means passing by: 通り過ぎる
    "to pass, to go past" -- never 食べ過ぎる "to overeat"."""
    from content import vocab_jmdict_data as jmdict
    from content.vocab_data import VOCAB_BY_LEVEL

    word = stem + "過ぎる"
    meanings = [e.get("meaning") or "" for entries in VOCAB_BY_LEVEL.values() for e in entries
                if (e.get("kanji") or "") == word]
    meanings += [row.get("meaning") or "" for row in jmdict.by_kanji(word, limit=3) if row.get("kanji") == word]
    for meaning in meanings:
        first = re.split(r"[,;]", meaning, maxsplit=1)[0].lower()
        if "pass" in first or "go past" in first:
            return True
    return False


@lru_cache(maxsize=512)
def _a_nari_word(head: str) -> bool:
    """Whether the dictionary writes head + なり as a word of its own that
    is no "in one's own way": 道なり "following the road", 山なり "curved",
    言いなり "doing as one is told" -- never 私なり "(in) my own way",
    which is 〜なりに's (plan 348)."""
    from content import vocab_jmdict_data as jmdict

    word = head + "なり"
    rows = jmdict.by_kanji(word, limit=3) if any(_is_kanji(c) for c in word) else jmdict.by_kana(word, limit=3)
    meanings = [(row.get("meaning") or "").lower() for row in rows
                if (row.get("kanji") or row.get("kana")) == word]
    return bool(meanings) and not any(w in m for m in meanings for w in ("own", "itself", "way"))


def _is_kanji(c: str) -> bool:
    return "\u4e00" <= c <= "\u9fff" or c in "々〆"


def _passes_by(verb) -> bool:
    return verb.cform.startswith("連用形") and _passes_by_word(verb.surface)


_STEM_ENDINGS = frozenset("いきぎしじちにひびみりえけげせぜてでねへべめれ")


@lru_cache(maxsize=2048)
def _suru_noun(lemma: str) -> bool:
    """Whether `lemma` is a noun that takes する: UniDic's サ変可能 noun,
    read alone (注意, 遠慮, 設定)."""
    alone, tags = morphology._tag(lemma, 0, morphology._plain_tagger)
    return len(alone) == 1 and alone[0].pos == "noun" and len(tags[0]) > 2 and "サ変" in (tags[0][2] or "")


def _o_kudasai_refused(tokens, s, e, segments) -> bool:
    """お〜ください／お〜になる is お + a verb's stem + ください／になる,
    all adjacent: not the お of お名前 or お金."""
    i, t = _tok_at(tokens, segments[0][0])
    if i is None or i + 1 >= len(tokens):
        return True
    stem = tokens[i + 1]
    as_verb = stem.pos == "verb" and (stem.cform.startswith("連用形") or (
        i + 2 < len(tokens) and tokens[i + 2].pos == "auxiliary" and tokens[i + 2].lemma in ("せる", "させる")))
    # お帰り, お声がけ: a verb's stem the tagger files as a noun, ending in
    # the stem's kana -- and not お金, お名前 or お世話, which are nouns
    as_noun = stem.pos == "noun" and stem.surface[-1:] in _STEM_ENDINGS and not (
        # (これでおしまいになります: おしまい, "the end", a word of its own, plan 306)
        i + 2 < len(tokens) and tokens[i + 2].surface == "に" and morphology.an_o_noun(t, stem))
    # ご + a する-noun + する is the humble form too: ごれんらくします (plan 188)
    as_suru_noun = (t.surface == "ご" and stem.pos == "noun" and i + 2 < len(tokens)
                    and tokens[i + 2].lemma in ("為る", "申し上げる", "致す", "いたす"))   # (ご連絡申し上げます, plan 272)
    # ...and before ください the request: ご注意ください, ご遠慮ください
    # (plan 272) -- never お茶ください, a thing asked for
    as_suru_noun = as_suru_noun or (t.surface in ("ご", "御") and stem.pos == "noun" and i + 2 < len(tokens)
                                    and tokens[i + 2].lemma in ("下さる", "くださる") and _suru_noun(stem.lemma))
    if (stem.surface == "気" and i + 3 < len(tokens) and tokens[i + 2].surface == "を"
            and tokens[i + 3].lemma in ("付ける", "つける", "着ける") and len(segments) > 1
            and segments[1][0] == tokens[i + 3].start):
        return False                   # お気をつけください, _take_care_spans's (plan 272)
    if not (as_verb or as_noun or as_suru_noun):
        return True
    if len(segments) < 2:
        return False
    k = _index_at(tokens, segments[-1][1])
    if k is not None and tokens[k].pos == "auxiliary" and tokens[k].lemma_reading in _PASSIVE \
            and tokens[k - 1].surface == "なら":
        return True                    # お休みになられる: _honorific_nare_spans's, with its れ
    if (stem.lemma == "願う" and i + 3 < len(tokens) and tokens[i + 2].lemma == "為る"
            and tokens[i + 3].lemma == "ます" and _sentence_final(tokens, i + 3)):
        return True     # (お願いします closing a sentence: the request "please", a phrase of its own)
    if stem.lemma == "願う":
        from study.card_lookup import resolve_please
        if resolve_please(tokens, i):
            return True     # (...or quoted, お願いしますって言った: where the breakdown reads it, plan 314)
    k = i + 2
    while k < len(tokens) and tokens[k].start < segments[1][0] and tokens[k].pos == "auxiliary" and as_verb:
        k += 1
    return (tokens[k - 1].end if k - 1 > i + 1 else stem.end) != segments[1][0]


def _ga_suru_refused(tokens, s, e, _g) -> bool:
    """〜がする is a perceived sensation (いい匂いがする): おばあちゃんが
    する is "Grandma does it"."""
    prev = _prev_word(tokens, s)
    return prev is None or not (prev.lemma in _SENSATIONS or prev.surface in _SENSATIONS)


def _tarumono_refused(tokens, s, e, _g) -> bool:
    """〜たるもの is a role and its duty (教師たるもの、…べきだ): not a
    タリ-adjective's たる (興味津々たるものがある, 堂々たる), nor 最たる
    and 主たる ("the prime, the main one"), nor たるもの as a predicate
    or a subject of が (…の最たるものだ)."""
    prev = _prev_word(tokens, s)
    if prev is None or prev.pos == "other" or prev.surface.endswith("々") or prev.surface in ("最", "主"):
        return True
    nxt = _next_word(tokens, e)
    return nxt is not None and (nxt.surface in ("が", "の", "だ", "だっ", "です", "でし", "で") or _is_copula(nxt))


def _rashii_typical_refused(tokens, s, e, _g) -> bool:
    """〜らしい（典型） is "typical of" a noun (男らしい人, 春らしい日,
    自分らしく): not らしい after a verb or an adjective, which is only
    ever "apparently", nor a predicate one closing on です, が or けど
    (まだ子犬らしいです, 殺人らしいが), which reads as the conjecture."""
    prev = _prev_word(tokens, s)
    if prev is not None and prev.pos in ("verb", "adjective", "auxiliary"):
        return True
    k = _tok_ending(tokens, e)
    t = tokens[k] if k is not None else None
    if t is None or t.pos == "suffix" or t.surface.startswith(("らしく", "らしさ")):
        return False
    nxt = tokens[k + 1] if k + 1 < len(tokens) else None
    return nxt is None or _is_copula(nxt) or (nxt.pos == "symbol" and nxt.surface in _UTTERANCE_ENDS) or (
        nxt.pos == "particle" and nxt.surface in ("が", "けど", "けれど", "よ", "ね", "と", "し"))


# 連れて行く, 連れて来る: に連れて is 連れる itself there, "taking (someone)
# to", no "as".
_MOTION_VERBS = frozenset({"行く", "来る", "帰る", "戻る", "出る", "入る", "回る", "歩く", "いく", "くる"})


def _toki_refused(tokens, s, e, _g) -> bool:
    """〜とき is "when": a clause or a noun and の, then とき or 時 on
    its way to what happened (学生のとき、; 帰る時に). Not 時 read じ
    (七時), nor the noun "time" -- 時は矢のごとく, 時が止まった, 時を移さず,
    時として ("sometimes"), 旅立ちの時が近づく, もう寝るべき時だ -- which
    opens a sentence, follows a particle other than の, or is a subject,
    an object or a predicate (plan 152)."""
    if _misread(tokens, s, e, "時", ("とき", "どき")):
        return True
    prev = _prev_word(tokens, s)
    if prev is None or prev.pos == "symbol" or (prev.pos == "particle" and prev.surface != "の"):
        return True
    nxt = _next_word(tokens, e)
    if nxt is not None and _is_copula(nxt) and nxt.surface in ("だっ", "でし") and (
            prev.surface == "の" or (prev.pos == "auxiliary" and prev.lemma == "た")):
        # "It was when ...": a time told after a past clause or a noun and
        # の, in the past (帰ろうとした時だった, 五歳の時だったので, plan 348).
        # The time a thing is due is no "when" (もう寝るべき時だ).
        return False
    return nxt is not None and (nxt.surface in ("が", "を", "として") or _is_copula(nxt))


# The particles a thought may close on before its と (plan 348): a
# question wondered (行こうかと思う), what is said to oneself (いいよと
# 思った), and the west's copula や (そうやと思う).
_THOUGHT_CLOSERS = frozenset({"か", "かな", "かしら", "よ", "ね", "な", "わ", "ぞ", "ぜ", "や"})


def _thought_refused(tokens, s, e, _g) -> bool:
    """〜と思います after a particle only where a thought ends on it."""
    prev = _prev_word(tokens, s)
    return prev is not None and prev.pos == "particle" and not prev.conjunctive \
        and prev.surface not in _THOUGHT_CLOSERS


def _misread(tokens, s, e, kanji: str, readings: tuple[str, ...]) -> bool:
    """Whether the hit is written with `kanji` read otherwise than
    `readings`: 七時's 時 is じ, 研究所's 所 しょ (plan 152)."""
    for t in tokens:
        if s <= t.start < e and kanji in t.surface:
            return morphology.kata_to_hira(t.reading) not in readings
    return False


# What 〜にわたって spans: a stretch of time or place, or a count of
# them (三か月, 十回, 五十年). に渡って after anything else is 渡る
# itself, "crossing over to" (アメリカに渡って).
_SPANS = frozenset({"全国", "全体", "全域", "全土", "各地", "長年", "長期", "長期間", "広範囲", "多岐",
                    "生涯", "一生", "年間", "期間", "世界", "日本中", "世界中", "一日中", "一年中", "数年",
                    "数日", "数ヶ月", "数か月", "数週間", "数時間", "何年", "何日", "何度", "何回", "長時間",
                    "全般", "広域", "両日", "終日", "一晩中", "代々", "歴代", "分野", "方面", "範囲"})

# What a body feels (体に応える, "takes a toll"), where a place is (右に
# 見える, "visible on the right"), and who is honoured (先生が見えた,
# "has come").
_BODY = frozenset({"体", "身", "身体", "骨身", "胃", "腰", "胸", "心身", "肌", "足", "目", "耳"})
_WHERE = frozenset({"右", "左", "右手", "左手", "右側", "左側", "前", "後ろ", "遠く", "近く", "向こう", "奥", "上", "下", "正面", "前方",
                    "後方", "眼下", "足元", "窓", "そこ", "ここ", "あそこ", "手前", "横", "隣", "外", "中",
                    "間", "先", "彼方", "東", "西", "南", "北", "空"})
_HONORED = frozenset({"先生", "社長", "部長", "課長", "先輩", "お客", "客", "教授", "会長", "院長", "校長"})


def _literal_kanji(tokens, s, e, kanji: str, literal) -> bool:
    """Whether a hit written with `kanji` (the verb as a verb) reads as
    that verb rather than the point: `literal(tokens, s, e)`."""
    text = "".join(t.surface for t in tokens if s <= t.start < e)
    return kanji in text and literal(tokens, s, e)


def _spans_nothing(tokens, s, e) -> bool:
    """Whether に渡って follows no span: a count (三か月, 十年以上), a
    stretch (全国, 半年, 半世紀) or a range (夏から秋)."""
    prev = _prev_word(tokens, s)
    if prev is None:
        return True
    k = tokens.index(prev)
    if prev.surface in ("以上", "間", "来", "余り", "近く") and k >= 1:
        k -= 1
        prev = tokens[k]
    counted = prev.pos in ("suffix", "noun") and (_is_numeral(prev) or _counted_before(tokens, k + 1) is not None)
    ranged = any(x.surface == "から" and x.pos == "particle" for x in _clause_before(tokens, s))
    return not (counted or ranged or prev.surface.startswith("半") or prev.lemma in _SPANS or prev.surface in _SPANS)


def _kimatteiru_refused(tokens, s, _e, _g) -> bool:
    """〜に決まっている (« surely ») after a count -- a time, a date, a
    number of people -- is 決まる's own « set for »: 出発の時間は、九時に
    決まっている, as the point's tour sets it apart (plan 319). A guess
    stands after a predicate or a noun of what is guessed: 遅れるに
    決まっている, うそに決まっている."""
    k = next((i for i, t in enumerate(tokens) if t.start == s), None)
    return k is not None and tokens[k].surface == "に" and _counted_before(tokens, k) is not None


def _pattern_refusals():
    return {
        "意向形 〜(よ)う": _volitional_refused,
        "〜かける": _kakeru_refused,
        "〜ことだ": _kotoda_refused,
        "〜に決まっている": _kimatteiru_refused,
        # 〜たところ is "when I did it, (it turned out)": 昨日行ったところは
        # よかった is "the place I went to" (plan 152)
        # (and where it ends what is said, 今着いたとこ。, it is 〜ところだ's
        # "have just", plan 272: the N2 point goes on to what was found)
        "〜たところ": lambda t, s, e, g: _followed_by(t, e, "に", "へ", "は", "を", "が", "で", "も", "の")
            or _followed_by_copula(t, e) or _ends_its_sentence(t, e),
        # 〜ところだ is a verb's moment -- about to, in the middle of,
        # just done (出かけるところだ, 書いているところだ, 出たところだ):
        # 静かなところだ is "a quiet place" (plan 152)
        # ...and in the past it is the 〜ところだった of "nearly" (乗り遅れる
        # ところだった), except after た, where it is still just done:
        # 着いたところだった, "had just arrived" (plan 193)
        "〜ところだ": lambda t, s, e, g: (p := _prev_word(t, s)) is None or p.pos not in ("verb", "auxiliary")
            or _is_copula(p) or ("".join(x.surface for x in t if s <= x.start < e).endswith(("だった", "でした"))
                                 and p.lemma != "た"),
        "〜ところだった": lambda t, s, e, g: (p := _prev_word(t, s)) is not None and p.lemma == "た",
        "〜ことは〜が": _koto_wa_ga_refused,
        "〜という": _toiu_refused,
        "〜わけがない": _wakenai_refused,
        "〜というと／〜といえば": _toiuto_refused,
        "〜ように": _youni_refused,
        "〜にします": _niwaka_refused,
        # (駅につきますか: 着く conjugating, "arrive" -- no "because of", plan 272)
        "〜につき": lambda t, s, e, g: _followed_by(t, e, "まし", "ます", "ませ", "たい", "て", "た", "たら", "そう"),
        # (生まれて初めて海を見た: "for the first time in one's life", the
        # pool's expression -- no "only after being born", plan 314)
        "〜てはじめて": lambda t, s, e, g: (p := _prev_word(t, s)) is not None
            and p.lemma in ("生まれる", "産まれる"),
        # (それから、…最後まで残れますか: the から of それから, "and then", is
        # no "from" -- the まで stands alone as "until", plan 314)
        "から〜まで": lambda t, s, e, g: len(g) > 1 and (i := _index_at(t, g[0][0])) is not None and i >= 1
            and t[i].surface == "から" and ((t[i - 1].surface == "それ" and t[i - 1].end == t[i].start)
                                           # (これから三時まで: "from now on", then until, plan 314)
                                           or from_now(t, i - 1)),
        "〜たばかり": lambda t, s, e, g: _followed_by(t, e, "に"),
        # 〜ばかりだ is "keeps getting": not the たばかり of just done
        # (来たばかりだ), not the んばかり of 泣かんばかりの, and a ばかり
        # with no copula is the particle (plan 188)
        # (and its copula may be past, taken whole: 不安は増すばかりだった,
        # plan 319 -- refused, the widest reading took its narrower ones
        # with it, and the point's own example read as no point)
        "〜ばかりだ": lambda t, s, e, g: ((p := _prev_word(t, s)) is not None and (p.lemma == "た" or _n_ends(t, p)))
            or not ("".join(x.surface for x in t if s <= x.start < e).endswith(("だ", "です", "でし", "だっ", "だった", "でした"))
                    or _followed_by_copula(t, e)),
        "〜のは〜だ": _noha_da_refused,
        # 〜もので is "because"; もので + は／も is the copula's negative of
        # もの (笑うものではない, というものでもない), never a reason (plan 188)
        # (町のものでない: the copula denied, "is not the town's", no
        # reason, plan 306)
        "〜もので": lambda t, s, e, g: _followed_by(t, e, "は", "も", "ない", "なかっ", "なく", "無い"),
        "〜くする／〜にする": lambda t, s, e, g: _acts_on_nothing(t, s, e, g) or _done_in_a_manner(t, s),
        # (雨であろうと雪であろうと: "whether", no guess, plan 306)
        # (誰だろうと負けない, 雨だろうと雪だろうと: "whoever", "whether", plan 364)
        "〜だろう": lambda t, s, e, g: (sentence_text(t, s, e).endswith("であろう")
            and (n := _next_word(t, e)) is not None and n.surface in ("と", "とも", "が"))
            or any(a <= s < b for a, b in grammar_rules._whoever_it_is(t)),
        # (意見を持っていないだけじゃないの: "isn't it just that", plan 306)
        "〜だけでなく": lambda t, s, e, g: sentence_text(t, s, e).endswith(("ない", "なかっ"))
            and (n := _next_word(t, e)) is not None and n.surface in ("の", "ん", "か", "？", "?"),
        # (片付けを適当にしたら: a manner and する, no one's point of view;
        # 切符にしたらいかがですか: what one picks, plan 306)
        "〜にしたら": lambda t, s, e, g: ((p := _prev_word(t, s)) is not None and (
            p.surface in _MANNERS or p.surface in _MANNERS_OR_QUALITIES or p.adjectival
            or p.pos in ("verb", "adjective", "auxiliary")))
            or ((n := _next_word(t, e)) is not None and n.surface in ("いかが", "どう", "いい")),
        # しかたがない, しかたありません: "it can't be helped", no way of doing
        "〜方": lambda t, s, e, g: (k := _tok_ending(t, e)) is not None and t[k].lemma == "仕方" and (
            _negative_at(t, k + 1) or (k + 1 < len(t) and t[k + 1].surface in ("が", "も") and _negative_at(t, k + 2))),
        "〜ばかり": lambda t, s, e, g: (p := _prev_word(t, s)) is not None and _n_ends(t, p),
        # 下げんばかりに is 〜んばかりに, "as if about to bow", no regret
        "〜ばかりに": lambda t, s, e, g: (p := _prev_word(t, s)) is not None and _n_ends(t, p),
        "〜たるもの": _tarumono_refused,
        # 飲みたそう, 食べたそうだった: たい's stem before the そう of looks,
        # no past (plan 152)
        "た形 〜た": lambda t, s, e, g: (i := _index_at(t, s)) is not None and i + 1 < len(t)
            and t[i + 1].surface == "そう" and (_tai_stem(t, i) or (i + 2 < len(t) and t[i + 2].surface in ("だっ", "でし", "な", "に"))),
        # どんなに ("however much") and こんなに／そんなに／あんなに (their
        # own point) are adverbs, no な-adjective's adverbial form
        "〜く／〜に（副詞形）": lambda t, s, e, g: ((p := _prev_word(t, s)) is not None
            and (p.surface in ("どんな", "こんな", "そんな", "あんな")
                 # (ように, みたいに: their own に, no adjective's -- バスが
                 # はやく来ますように; よう強く勧める keeps 強く's, plan 306)
                 or ((p.lemma in ("様", "みたい") or p.surface in ("よう", "みたい"))
                     and "".join(x.surface for x in t if s <= x.start < e) == "に")))
            # (The く of 高くても or 高くない is the adjective's て form or
            # negative, no adverb, plan 272.)
            or _followed_by(t, e, "て", "ない", "なかっ", "なけれ", "なく", "なかろ")
            # (百年早くってよ: the て form drawn out, a lady's of old, plan 272)
            or (_followed_by(t, e, "って") and (n := _next_word(t, e)) is not None
                and (a := _next_word(t, n.end)) is not None and a.surface in ("よ", "ね"))
            or (_followed_by(t, e, "あり") and (n := _next_word(t, e)) is not None
                and (a := _next_word(t, n.end)) is not None and a.surface.startswith("ませ"))
            # (一大事にございます is でございます said of old, plan 272.)
            or _followed_by(t, e, "ござい", "ござる", "ござり", "御座い", "御座る")
            # (持ちが悪く、: the continuative, "is bad, and" -- an adjective's
            # く before a comma closes its clause, plan 272)
            or ((k := _tok_ending(t, e)) is not None and t[k].pos == "adjective" and k + 1 < len(t)
                and t[k + 1].surface in _COMMAS and _says_of_its_subject(t, k))
            # (薄暗く落ち着いた雰囲気, 美しく優しい人: the continuative, two
            # descriptions joined -- no "dimly", plan 272)
            or ((k := _tok_ending(t, e)) is not None and _joins_two_descriptions(t, k))
            # (高くはない, 近くもありません, 大きくはならない, 重くはあるが:
            # the negative, くなる or the く form's ある with は or も in it,
            # no adverb, plan 306)
            or ((k := _tok_ending(t, e)) is not None and t[k].pos == "adjective" and k + 2 < len(t)
                and t[k + 1].pos == "particle" and t[k + 1].surface in ("は", "も")
                and (_denies_at(t, k + 2) or t[k + 2].lemma in ("成る", "なる", "有る", "ある"))),
        # そう after a plain form is hearsay, whatever the tagger calls
        # it: できるそうです is "I hear it can", no look (plan 152)
        "〜そうです": lambda t, s, e, g: (p := _prev_word(t, s)) is not None and _plain_before_sou(p)
            and not _tai_stem(t, t.index(p)) and not (p.surface == "た" and _followed_by(t, s + 2, "だっ", "でし", "な", "に")),
        # お帰りになる is the honorific (お〜になる), お世話になる a set
        # phrase: neither "becomes"
        "〜くなる／〜になる": lambda t, s, e, g: (i := _index_at(t, s)) is not None and i >= 2
            and t[i - 2].pos == "prefix" and t[i - 2].lemma in ("御", "お", "ご"),
        "〜ことはない": lambda t, s, e, g: ((p := _prev_word(t, s)) is not None and p.lemma == "た")
            or _followed_by(t, e, "だろう", "でしょう", "はず"),
        "〜にしても": lambda t, s, e, g: _followed_by(t, e, "いい", "よい", "かまわ", "構わ")
            or any(x.surface in ("いくら", "どんなに") or (x.surface == "を" and x.pos == "particle")
                   for x in _clause_before(t, s)),
        "〜場合": lambda t, s, e, g: _followed_by(t, e, "で", "じゃ") and (n := _next_word(t, e)) is not None
            and tokens_after(t, n, ("は", "ない")),
        # 〜の中で is "among" before a superlative or a question of which
        # one (四人の中で、わたしがいちばん小さい; かぞくの中で、だれが…):
        # 電車の中でねた is "inside the train"; with も too, 家の中でもセー
        # ターを着る, where 中でも's "especially" says 特に (plan 306)
        # (...and its question asks which one, its word marked by が: どれが,
        # だれが -- 電車の中で何をしますか asks what one does there, plan 306)
        "〜の中で": lambda t, s, e, g: not any(
            x.surface in ("いちばん", "一番", "最も", "もっとも", "好き", "すき") or x.surface.startswith("最")
            or ((x.lemma in _QUESTION_LEMMAS or x.surface in ("だれ", "どれ", "どちら", "どっち", "どこ", "なに", "何"))
                and k + 1 < len(rest) and rest[k + 1].surface in ("が", "は"))
            or (x.surface in ("特に", "とりわけ") and _followed_by(t, e, "も"))
            # (国々の中で、私が何よりも忘れがたいのは: 何より, 誰より pick one)
            or (x.surface in ("何", "なに", "誰", "だれ") and k + 1 < len(rest) and rest[k + 1].surface == "より")
            for rest in (_sentence_after(t, e),) for k, x in enumerate(rest)),
        "〜かねる": lambda t, s, e, g: _followed_by(t, e, "ない", "ませ", "ず", "なかっ"),
        "〜ことに": lambda t, s, e, g: ((n := _next_word(t, e)) is not None and n.pos == "verb")
            or not _felt_before_koto(t, s),
        "〜だけに": lambda t, s, e, g: not ((n := _next_word(t, e)) is not None and n.surface in _COMMAS)
            and not ((p := _prev_word(t, s)) is not None and p.pos in ("verb", "adjective", "auxiliary")),
        # (だって at the head is one's defense, だって（接続）, plan 364)
        "〜だって": lambda t, s, e, g: (p := _prev_word(t, s)) is None or p.pos == "symbol"
            or (n := _next_word(t, e)) is None or (n.pos == "symbol" and n.surface in _UTTERANCE_ENDS)
            or n.lemma in _SAYING,
        "〜らしい（典型）": _rashii_typical_refused,
        "〜らしい": lambda t, s, e, g: (k := _tok_ending(t, e)) is not None and (
            t[k].pos == "suffix" or t[k].surface.startswith("らしさ")),
        # (…偉業を成し遂げた、というものだ: what a story says, set off by its
        # comma -- "it is one that goes", no verdict on what a thing is, plan 306)
        "〜というものだ": lambda t, s, e, g: any(x.end == s and x.pos == "symbol" and x.surface in _COMMAS for x in t),
        # (土曜日も十時までになってしまいます: まで and 〜になる's に, what the
        # hours become -- no deadline, plan 306)
        "〜までに": lambda t, s, e, g: (n := _next_word(t, e)) is not None and n.lemma in ("成る", "なる"),
        # (一方のグループ…もう一方は: 一方, "one of two", no trend -- the point
        # follows a verb, 減る一方だ, plan 306)
        "〜一方だ": lambda t, s, e, g: ((n := _next_word(t, e)) is not None and n.surface == "の")
            or ((p := _prev_word(t, s)) is not None and p.pos not in ("verb", "auxiliary", "adjective", "symbol")),
        # (どうやって行く: どうやって, "how", and 行く -- no going on, plan 306)
        "〜ていく／〜てくる": lambda t, s, e, g: (k := _index_at(t, s)) is not None and k >= 2
            and t[k - 1].lemma in ("遣る", "やる") and t[k - 2].surface in ("どう", "こう", "そう", "ああ"),
        # たら closing what is said is 〜たらどうですか's (少し気分を変えたら。);
        # a line left on it, a subtitle's or a song's, is an "if" whose
        # result is the next line (この動画が気に入ったら | ..., plan 348)
        "〜たら": lambda t, s, e, g: (n := _next_word(t, e)) is not None and (
            (n.pos == "symbol" and (n.surface in _UTTERANCE_ENDS or _ends_a_line(n)))
            # (あの日の＿＿＿といったらなかった: 〜といったらない's たら, plan 306)
            or (n.lemma in ("無い", "ない") or n.surface.startswith("ありゃ")) and (p := _prev_word(t, s)) is not None
            and p.lemma == "言う" and (q := _prev_word(t, p.start)) is not None and q.surface == "と"),
        "〜と": lambda t, s, e, g: _toka_to_refused(t, s, e, g) or _a_hakata_to(t, s),
        # なくては, なくても and なくていい are "must" and "need not";
        # なくちゃ is 〜なきゃ／〜なくちゃ's
        "〜なくて": lambda t, s, e, g: _followed_by(t, e, "は", "も", "いい", "よい", "よく", "良い", "かまわ", "構わ", "結構")
            or not "".join(x.surface for x in t if s <= x.start < e).endswith("て"),
        "〜と思います": _thought_refused,
        "〜なりに": lambda t, s, e, g: (p := _prev_word(t, s)) is not None and _a_nari_word(p.surface),
        "〜ば": lambda t, s, e, g: (p := _prev_word(t, s)) is not None and (
            p.lemma == "因る" or (p.surface in ("なけれ", "ね") and _followed_by(t, e, "いけ", "なら", "なり"))),
        "可能形 〜(ら)れる": lambda t, s, e, g: ("".join(x.surface for x in t if s <= x.start < e) == "いけ"
                                             and _followed_by(t, e, "ない", "ませ", "ず", "なかっ", "なく"))
            or _potential_refused_by_use(t, s, e)
            # (なり得る: 〜得る's own, no potential, plan 272)
            or any(x.lemma == "得る" and x.surface in ("得る", "得", "うる", "える") for x in t if s <= x.start < e),
        "お〜ください": _o_kudasai_refused,
        "お〜になる／お〜する": _o_kudasai_refused,
        "それに": _soreni_refused,
        # (好きだったの。, 気が済むの？: the の that ends what is said
        # explains, the casual のです, never the nominaliser, plan 272.)
        "〜の": lambda t, s, e, g: _explaining_no(t, e) or _asks_why_no(t, s) or _this_and_that(t, s),
        # (ところがある, "there is a side of": 〜ところがある's.)
        "ところが": lambda t, s, e, g: (n := _next_word(t, e)) is not None and n.lemma in (
            "有る", "ある", "無い", "ない", "多い", "少ない"),
        # (開けてもかまいませんか: asking leave, no invitation; どこが分かり
        # ませんか: a question its word asks, plan 306)
        "〜ませんか": lambda t, s, e, g: _asks_no_invitation(t, s) or (p := _prev_word(t, s)) is not None and (
            p.lemma in ("有る", "ある") or (
            # (だれか いませんか, "is anyone there?": a question, no
            # invitation, plan 272)
            p.lemma in ("居る", "いる") and any(u.surface in ("誰か", "だれか", "どなたか", "何か", "なにか")
                                                or (u.surface in ("誰", "だれ", "どなた") and v.surface == "か")
                                                for u, v in zip(t, t[1:]) if u.end <= p.start))),
        # この／その／あの／どの stands before its noun: あの、すみません
        # is "um"
        # (あのね, あのさ: a filler that opens what is said, plan 272.)
        "この／その／あの／どの": lambda t, s, e, g: (n := _next_word(t, e)) is None or n.pos == "symbol"
            or _filler_ano(t, s, e, g),
        "これ／それ／あれ／どれ": lambda t, s, e, g: _konosoa_refused(t, s, e, g)
            or ((i := _index_at(t, s)) is not None and (_soretomo(t, i) or from_now(t, i))),
        "や": _ya_refused,
        "助数詞 〜つ／〜人／〜枚": _counter_refused,
        "〜かたわら": lambda t, s, e, g: _followed_by(t, e, "に"),
        # plan 193, what the reading bank's drafting found lit wrong:
        # 知らせる and 済ませる are words, not causatives
        "使役形 〜させる": lambda t, s, e, g: _lexical_in(t, s, e),
        "〜させてください": lambda t, s, e, g: _lexical_in(t, s, e),
        # 補償がなされる is なす's passive ("compensation is made"), no
        # honorific なさる
        "いらっしゃる／おっしゃる／なさる": lambda t, s, e, g: any(
            x.lemma in ("成す", "為す") for x in t if s <= x.start < e)
            # (the い of なさい without ます is 〜なさい's command)
            or (sentence_text(t, s, e).endswith("い") and not _followed_by(t, e, "ます", "まし", "ませ")),
        # 発言一つで is "with a single remark": 一つ + a case particle is
        # one of something, not "not even one"
        "〜一つ〜ない": lambda t, s, e, g: (k := _one_at(t, s, e)) is not None and k + 1 < len(t)
            and t[k + 1].pos == "particle" and t[k + 1].surface in _CASE_AFTER_ONE,
        # 遮ろうとしても is 〜ようとする's ても ("even when one tries"),
        # not "even supposing"
        "〜としても": lambda t, s, e, g: (p := _prev_word(t, s)) is not None and (
            p.cform.startswith("意志推量形") or (p.surface == "よう" and p.lemma == "様")),
        # 歌手としても is として + も, "as a singer, too", no "even if"
        "〜ても": _toshite_mo,
        "〜なしに": lambda t, s, e, g: (p := _prev_word(t, s)) is not None and p.lemma in ("有る", "ある"),
        "〜はおろか": lambda t, s, e, g: _followed_by(t, e, "に", "な", "にも", "だ"),
        "〜としたら": lambda t, s, e, g: (p := _prev_word(t, s)) is not None and p.cform.startswith("意志推量形"),
        "〜にしては": lambda t, s, e, g: _followed_by(t, e, "なら", "いけ", "だめ", "駄目"),
        "〜はもちろん": lambda t, s, e, g: not any(x.surface == "も" and x.pos == "particle"
                                             for x in t if x.start >= e),
        "〜がする": _ga_suru_refused,
        "〜ことがある": _kotogaaru_refused,
        "〜ことになる": _after_copula_na,
        # (…成し遂げた、というものだ: the もの という names, "one that goes",
        # no "should" nor "used to", plan 306)
        "〜ものだ": lambda t, s, e, g: _after_copula_na(t, s, e, g) or (
            (p := _prev_word(t, s)) is not None and p.lemma == "言う" and (q := _prev_word(t, p.start)) is not None
            and q.surface == "と")
            # (この歌は…伝わったものだ, 市が決めたものだ: もの is the thing
            # its sentence names, no "used to", plan 306)
            or ((p := _prev_word(t, s)) is not None and p.lemma == "た" and p.pos == "auxiliary"
                and _mono_names_a_thing(t, s)),
        "〜じゃないか": lambda t, s, e, g: _followed_by(t, e, "って", "と"),
        # (and never after a noun: また明日な, "see you tomorrow", plan 272)
        "〜な（禁止）": lambda t, s, e, g: (p := _prev_word(t, s)) is not None and (
            p.lemma in ("居る", "いる", "た", "御座る", "ござる", "けろ") or p.surface in ("てる", "でる", "ござる")
            # (違うな, よく見えるな: nobody is told not to be so, plan 363)
            or p.lemma in _NEVER_ORDERED
            # (怖がるな, 偉ぶるなよ: a suffix that is a verb is told not to,
            # as any verb is, plan 364)
            or (p.pos in ("noun", "pronoun", "suffix") and p.lemma not in ("がる", "振る", "ぶる"))
            # (見ででけろな: after a command, な softens it, plan 272)
            or p.cform.startswith("命令形"))
            # (飲むなあ, 行くなー: な drawn out is a feeling, never "don't")
            or ((k := _index_at(t, s)) is not None and t[k].surface not in ("な", "ナ")),
        # (のに気づく, 登るのに成功した: の + に, the deed noticed or met
        # -- 雨なのに出かけた is "although", and 旅行に行くのにちょうどいい
        # the "for (doing)" its tour teaches as its second use, plan 272)
        "〜のに": lambda t, s, e, g: (n := _next_word(t, e)) is not None and (
            n.surface.startswith("気") or _a_deed_met(t, e)),
        # 高くても, 高くては: the て of 〜ても and 〜ては, no "and" (plan 272).
        "〜くて／〜で": lambda t, s, e, g: _followed_by(t, e, "も", "は", "すら", "さえ", "こそ") or _a_feeling(t, _index_from(t, e))
        or (_index_from(t, e) > 0 and _felt_so(t, _index_from(t, e) - 1)),
        # だろうが！ insists, no "but" (plan 272); 足掻くがいい is "go ahead
        # and", 私ごときが the subject's が after the likes of me.
        "〜が（逆接）": lambda t, s, e, g: (i := _index_at(t, s)) is not None and i > 0 and (
            _insists(t, i) or t[i - 1].surface in ("ごとき", "如き")
            # (怒られてまうがね。: Nagoya's がね, "you know!", plan 272)
            or (i + 1 < len(t) and t[i + 1].surface == "ね" and (i + 2 >= len(t) or t[i + 2].pos == "symbol"))
            # (降ろうが: "no matter whether", after the volitional, plan 272)
            or t[i - 1].cform.startswith("意志推量形")
            or (_followed_by(t, e, "いい", "よい", "良い")
                and ((n := _index_at(t, e)) is None or n + 1 >= len(t) or t[n + 1].pos == "symbol"))),
        # 思えばよいきっかけ: the いい of a noun it describes, no advice
        # (plan 272).
        "〜といい／〜たらいい／〜ばいい": lambda t, s, e, g: (n := _next_word(t, e)) is not None and n.pos in ("noun", "pronoun")
            and n.surface not in _FORMAL_NOUNS,
        # くださいますようお願いします asks, it wishes nothing (plan 272).
        "〜ますように": lambda t, s, e, g: _asks_after(t, e),
        # のではないか is の and the copula's では, "isn't it that ...";
        # the ので of a reason never takes は (plan 272).
        "〜ので": lambda t, s, e, g: (n := _next_word(t, e)) is not None and n.surface == "は" and n.pos == "particle",
        "〜みたいだ": lambda t, s, e, g: (p := _prev_word(t, s)) is not None and p.pos == "particle"
            and p.surface in ("が", "を"),
        "〜んです／〜のです": _explanatory_refused,
        "受身形 〜られる": _passive_refused,
        "〜と同じ": lambda t, s, e, g: (p := _prev_word(t, s)) is not None and p.surface == "度",
        "〜と言います": lambda t, s, e, g: (n := _next_word(t, e)) is not None and n.pos == "noun"
            and not _said_by(t, s, e),
        "ない形 〜ない": _nai_form_refused,
        # (plan 272) 雨が降っていました: the い of 〜ている, no "there is"
        # (and 〜ことがある's が, a need's, a plan's: no thing that is there)
        "〜があります／います": lambda t, s, e, g: ((k := _index_at(t, g[-1][0])) is not None and k >= 1
            and t[k - 1].conjunctive and t[k - 1].surface in ("て", "で"))
            or ((p := _prev_word(t, s)) is not None and _not_there(t, t.index(p)))
            # (あり得ない: 〜得る's, "cannot possibly be", no thing there, plan 272)
            or ((k := _index_at(t, g[-1][0])) is not None and k + 1 < len(t)
                and t[k + 1].lemma in ("得る", "える", "うる") and t[k + 1].pos == "verb"),
        "何か／誰か／どこか": lambda t, s, e, g: _nanika_refused(t, s, e, g) or (
            (k := _tok_ending(t, e)) is not None and _embedded_question_at(t, k)),
        "〜てはならない": lambda t, s, e, g: _after_nakute(t, s),
        "〜てはいけません": lambda t, s, e, g: _after_nakute(t, s),
        "〜ちゃいけない／〜じゃいけない": lambda t, s, e, g: _after_nakute(t, s),
        # (気持ちもわからないではない, 行かないでもない: "it's not that … not",
        # and 言わないでは困る "if one does not" -- no "without doing", plan 314)
        "〜ないで": lambda t, s, e, g: not "".join(x.surface for x in t if s <= x.start < e).startswith("ないで")
            or (n := _next_word(t, e)) is not None and (n.surface == "は" or (
                n.surface == "も" and (k := _index_at(t, n.start)) is not None and k + 1 < len(t)
                and t[k + 1].lemma in ("無い", "ない"))),
        "〜なきゃ／〜なくちゃ": lambda t, s, e, g: not "".join(x.surface for x in t if s <= x.start < e).startswith(
            ("なきゃ", "なくちゃ", "なけりゃ", "なくっちゃ")),
        "〜にあたって": _te_aux_refused,
        "〜をもって": _te_aux_refused,
        "〜として": lambda t, s, e, g: (_te_aux_refused(t, s, e, g) and not _as_one_should(t, e))
            or ((p := _prev_word(t, s)) is not None and p.cform.startswith("意志推量形")),
        # (時間をおいてから: 置いて, letting time pass -- 〜をおいて is "but
        # for", 彼をおいてほかにいない, plan 272)
        "〜をおいて": lambda t, s, e, g: _te_aux_refused(t, s, e, g) or not any(
            u.surface in ("他", "ほか", "外", "以外") or _negated(u) for u in t if u.start >= e),
        "〜に沿って": _te_aux_refused,
        "〜にわたって": lambda t, s, e, g: _te_aux_refused(t, s, e, g) or _literal_kanji(t, s, e, "渡", _spans_nothing),
        "〜をめぐって": _te_aux_refused,
        # 体に応える is "to take a toll"; 弾を込める is loading a gun
        "〜にこたえて": lambda t, s, e, g: (p := _prev_word(t, s)) is not None and p.surface in _BODY,
        "〜をこめて": lambda t, s, e, g: (p := _prev_word(t, s)) is not None and p.surface in ("弾", "弾丸", "銃弾", "火薬", "弾薬"),
        # 政治に関わらずに生きる is "without getting involved"; 事件に関わった
        # is being involved, no "concerning"
        "〜にかかわらず": lambda t, s, e, g: _followed_by(t, e, "に"),
        "〜にかかわる": lambda t, s, e, g: (k := _tok_ending(t, e)) is not None
            and not t[k].cform.startswith(("終止形", "連体形")) and not _followed_by(t, e, "ます", "まし", "ませ"),
        # 枝に留まらずに is a bird not perching (留まる read とまる)
        "〜にとどまらず": lambda t, s, e, g: _followed_by(t, e, "に")
            or _misread(t, s, e, "留", ("とどまら",)),
        # 現金に引き換えてもらった is exchanging, no "in contrast"
        "〜にひきかえ": lambda t, s, e, g: (n := _next_word(t, e)) is not None and n.pos in ("auxiliary", "particle")
            and n.surface in ("て", "た", "ます", "まし", "られ", "る"),
        # (本屋によると、画集が並んでいた, としょかんによってほんをかりた:
        # 寄る, "drop in", the tokenizer's reading, plan 306)
        "〜によって": lambda t, s, e, g: any(x.lemma == "寄る" and s <= x.start < e for x in t),
        "〜によると": lambda t, s, e, g: any(x.lemma == "寄る" and s <= x.start < e for x in t),
        # 右に見える is "visible on the right"
        # (互いに見えるようにする: 互いに, "to each other", and 見える,
        # "visible" -- an adverb's に, no "looks", plan 306)
        "〜に見える": lambda t, s, e, g: (p := _prev_word(t, s)) is not None and (
            p.surface in _WHERE or p.surface == "目" or p.surface in _NI_MAKES_AN_ADVERB),
        # 先生が見えました is the honorific "has come"
        "〜が見える／〜が聞こえる": lambda t, s, e, g: (p := _prev_word(t, s)) is not None and (
            p.surface in _HONORED or p.surface.endswith(("様", "さん"))),
        # 駅前の通りにある店 is a street
        # (明かり一つ灯らない通りになった, 静かな通り: a street, which a
        # negative or a quality describes -- 〜通り follows what was said,
        # planned or done, plan 306)
        "〜通りに": lambda t, s, e, g: _is_numeral(_prev_word(t, s)) or ((p := _prev_word(t, s)) is not None and (
            p.pos == "adjective" or (p.pos == "auxiliary" and p.lemma in ("ない", "無い", "ぬ", "ず"))
            or (p.surface == "な" and p.pos == "auxiliary"))) or _a_street(t, s) or _a_bare_street(t, s, e) \
            or ((n := _next_word(t, e)) is not None
            and n.lemma in ("有る", "ある", "居る", "いる", "面する", "出る", "沿う", "並ぶ", "建つ", "立つ")),
        "〜とき": _toki_refused,
        # 時間を過ぎる, 三時過ぎ: 過ぎる itself, passing a time -- where
        # 親切すぎる and いい人すぎる, the tagger's nouns, are too much
        "〜すぎる": lambda t, s, e, g: (p := _prev_word(t, s)) is None or p.pos in ("symbol", "particle")
            or (p.pos in ("noun", "suffix") and _counted_before(t, t.index(p) + 1) is not None)
            # (通りすぎていく: 通り過ぎる, "to go past", a word of its own, plan 306)
            or (p.pos == "verb" and _passes_by(p)),
        # 子供を公園に連れて出かけた: 連れる itself, a person taken to a
        # place, where 年を取るにつれて follows a verb (plan 152)
        "〜につれて": lambda t, s, e, g: ((n := _next_word(t, e)) is not None and n.pos == "verb"
            and n.lemma in _MOTION_VERBS) or ((p := _prev_word(t, s)) is not None and p.pos in ("noun", "pronoun")
            and any(x.surface == "を" and x.pos == "particle" for x in _clause_before(t, s))),
        "〜ところに": lambda t, s, e, g: not (
            (p := _prev_word(t, s)) is not None and (p.lemma in ("た", "居る", "いる", "おる", "良い", "いい")
                                                     or p.surface in ("いい", "よい"))),
        "〜に加えて": lambda t, s, e, g: (p := _prev_word(t, s)) is not None and (
            p.surface.startswith("口") or p.surface == "くち"),
    }


def _n_ends(tokens, p) -> bool:
    """Whether word p ends in the classical negative ん of 〜んばかり."""
    return _n_before(tokens, tokens.index(p)) is not None


def sentence_text(tokens, start: int, end: int) -> str:
    return "".join(x.surface for x in tokens if start <= x.start < end)


def _lexical_in(tokens, start: int, end: int) -> bool:
    return any(_lexical_causative(tokens, k) for k, x in enumerate(tokens) if start <= x.start < end)


_CASE_AFTER_ONE = frozenset({"で", "が", "を", "に", "の", "と", "から", "まで", "へ", "より"})


def _one_at(tokens, start: int, end: int):
    """The index of the つ of 一つ inside a hit, or None."""
    for k, x in enumerate(tokens):
        if start <= x.start < end and x.surface == "つ" and k > 0 and tokens[k - 1].surface == "一":
            return k
    return None


def _toshite_mo(tokens, start: int, end: int, _g) -> bool:
    """〜ても on the して + も of the compound particle として: a noun, と,
    して, then も."""
    k = next((k for k, x in enumerate(tokens) if start <= x.start < end and x.surface == "て"), None)
    return (k is not None and k >= 3 and tokens[k - 1].lemma == "為る" and tokens[k - 2].surface == "と"
            and tokens[k - 2].pos == "particle" and tokens[k - 3].pos in _NOMINAL)


def tokens_after(tokens, t, surfaces) -> bool:
    k = tokens.index(t)
    rest = [x.surface for x in tokens[k + 1:k + 1 + len(surfaces)]]
    return tuple(rest) == tuple(surfaces)


def _denies_at(tokens, k: int) -> bool:
    """Whether a denial stands at tokens[k]: ない, なかった, ありません."""
    u = tokens[k]
    if u.lemma in ("無い", "ない") and u.pos in ("adjective", "auxiliary"):
        return True
    return (u.lemma in ("有る", "ある") and k + 1 < len(tokens) and tokens[k + 1].lemma == "ます"
            and tokens[k + 1].surface.startswith("ませ"))


# The な-adjective's adverbial form: 静かに, 非常に.
_ADVERBIAL = "〜く／〜に（副詞形）"

_NEGATIVE_PAIRS = ("もう〜ない", "あまり〜ない", "ぜんぜん〜ない", "ちっとも〜ない", "なかなか〜ない",
                   "何も／誰も〜ない", "別に〜ない")


# The adjectives whose く says how much, never a description beside
# another (plan 272): すごく高い, 珍しく暖かい -- 強く美しい is two.
_DEGREE_KU = frozenset({"凄い", "すごい", "物凄い", "ものすごい", "酷い", "ひどい", "恐ろしい", "偉い", "えらい",
                        "素晴らしい", "限り無い", "限りない", "程好い", "程よい", "良い", "いい", "よい", "珍しい",
                        "著しい", "甚だしい", "痛い", "可笑しい", "おかしい", "恐ろしい", "思い掛けない", "ありがたい"})


def _joins_two_descriptions(tokens, k: int) -> bool:
    """Whether the adjective's く at tokens[k] joins it to a second
    description, the continuative: 薄暗く落ち着いた雰囲気, 細長く白い指,
    明るく静かな部屋 -- another adjective, a な-adjective with its な or で,
    or a stative verb's た before a noun. The く of a degree or a manner
    (すごく高い, よく似た, 強く押す) is the adverb's."""
    t = tokens[k]
    if t.pos != "adjective" or not t.surface.endswith("く") or t.lemma in _DEGREE_KU or k + 1 >= len(tokens):
        return False
    nxt = tokens[k + 1]
    if nxt.pos == "adjective" and nxt.cform.startswith(("連体形", "終止形")):
        return True
    if nxt.pos == "other" and k + 2 < len(tokens) and tokens[k + 2].surface in ("な", "で", "だ"):
        return True                     # (明るく静かな部屋)
    return (nxt.pos == "verb" and k + 3 < len(tokens) and tokens[k + 2].lemma == "た" and tokens[k + 2].pos == "auxiliary"
            and tokens[k + 3].pos == "noun" and nxt.lemma in _STATES)


# Verbs whose た before a noun says what a thing is like (plan 272).
_STATES = frozenset({"落ち着く", "澄む", "優れる", "整う", "曲がる", "尖る", "濁る", "痩せる", "太る", "乾く", "湿る",
                     "冷える", "汚れる", "古びる", "錆びる", "晴れる", "曇る", "混む", "空く", "開ける", "寂れる", "荒れる"})


def _said_not_allowed(tokens, s, e, _g) -> bool:
    """〜てもいいです's いい is 良い: やってきていいました is 言う's いい,
    "came and said" (plan 272)."""
    held = next((t for t in tokens if t.start < e <= t.end), None)
    return held is not None and held.pos == "verb" and held.lemma in ("言う", "いう")


def _greeted(tokens, s, e, _g) -> bool:
    """〜なさい is an order: お帰りなさいませ, いらっしゃいませ are what a
    house or a shop says to welcome, なさる's own (plan 272)."""
    i = next((k for k, t in enumerate(tokens) if t.start < e <= t.end), None)
    return i is not None and i + 1 < len(tokens) and tokens[i + 1].surface == "ませ"


# What happens, that 〜まえに may come before (食事の前に, 試合のまえに) --
# a place or a thing before の is "in front of" (病院のまえに, plan 272).
_EVENTS = frozenset({"食事", "ご飯", "ごはん", "朝ご飯", "晩ご飯", "昼ご飯", "授業", "試験", "テスト", "会議",
                     "出発", "旅行", "試合", "仕事", "結婚", "卒業", "入学", "手術", "発表", "面接", "練習",
                     "勉強", "説明", "出張", "到着", "開始", "終了", "掃除", "料理", "買い物", "散歩", "入浴",
                     "運動", "使用", "利用", "参加", "提出", "購入", "注文", "予約", "契約", "帰国", "帰宅",
                     "出勤", "退社", "就職", "引っ越し", "誕生日", "休み", "夏休み", "冬休み", "春休み",
                     "連休", "週末", "本番", "朝食", "夕食", "昼食", "寝る", "戦争", "地震", "選挙", "日",
                     "ライブ", "コンサート", "パーティー", "デート", "イベント", "レッスン", "シャワー"})


def subject_no(tokens, s: int) -> bool:
    """Whether the の starting at `s` marks the subject of a verb in a
    clause that describes the noun after it (plan 272): 花粉の飛ぶ量,
    人通りの絶えた夜道, 持ち主のわからない荷物 -- の for が. Only a verb, in
    its plain form with its endings, then a noun; never an adjective,
    whose 日本の古い寺 is "of"."""
    k = next((j for j, t in enumerate(tokens) if t.start == s), None)
    if k is None or k == 0 or tokens[k].surface != "の" or tokens[k].pos != "particle" \
            or tokens[k - 1].pos not in ("noun", "pronoun", "suffix"):
        return False
    if tokens[k - 1].surface in ("近所", "近く", "隣", "そば", "周り", "辺り", "付近"):
        return False                    # 近所の似た部屋: rooms nearby, no "the neighbourhood resembles"
    j = k + 1
    if j + 1 < len(tokens) and tokens[j].pos == "adjective" and tokens[j].lemma in ("無い", "ない", "多い", "少ない") \
            and tokens[j].cform.startswith(("連体形", "終止形")) and tokens[j + 1].pos == "noun" \
            and tokens[j + 1].surface not in ("の", "ん"):
        return True                     # 定めのない事項, 人の多い町: = が, what there is none or much of (plan 272)
    if j >= len(tokens) or tokens[j].pos != "verb":
        return False                    # (a verb UniDic marks 非自立可能 -- ある, いる, する, 見る, くれる -- is the verb
        #                               itself straight after の, 経験のある方, あなたのいない世界, 私のしている仕事:
        #                               only a て before it makes it an ending; plans 272, 335)
    if tokens[j].lemma in ("有る", "ある") and tokens[j].surface == "ある" \
            and tokens[k - 1].surface.endswith(("代", "時代", "年", "日", "月", "時", "頃", "ころ", "世紀", "時期", "朝", "晩")):
        return False                    # (七十代のある女性, ある時代のある土地: 或る, "a certain")
    j += 1
    # (あなたの笑っている顔, 私の住んでいる町: the verb's て and the ending it
    # takes, plan 335)
    if j + 1 < len(tokens) and tokens[j].pos == "particle" and tokens[j].surface in ("て", "で") \
            and tokens[j].conjunctive and tokens[j + 1].pos == "verb" \
            and tokens[j + 1].lemma in ("居る", "いる", "有る", "ある", "おる", "居る"):
        j += 2
    while j < len(tokens) and tokens[j].pos == "auxiliary" and tokens[j].lemma in ("た", "ない", "ず", "れる", "られる",
                                                                                 "せる", "させる", "ぬ"):
        j += 1
    if j >= len(tokens) or tokens[j].pos != "noun" or tokens[j].surface in ("の", "ん"):
        return False
    return _form_head(tokens[j - 1].cform) in ("連体形", "終止形")


def _while_refused(tokens, s, e, _g) -> bool:
    """〜うちに stands after a clause's 連体形 (若いうちに) or a noun and
    its の: an adjective's く-form before うち says how one goes, and the
    うち is home (早くうちにかえりたい, plan 272)."""
    prev = _before_token(s, tokens)
    return prev is not None and prev.pos == "adjective" and prev.surface.endswith("く")


def _before_refused(tokens, s, e, _g) -> bool:
    """〜まえに after a noun and its の is "before" an event only:
    食事の前に, 試験のまえに -- 病院のまえに is in front of the hospital."""
    prev = _before_token(s, tokens)
    # (Nor where its に is 〜に比べて's: 十年前に比べて, "compared with
    # ten years ago", plan 272.)
    nxt = _next_word(tokens, e)
    if nxt is not None and nxt.lemma in ("比べる", "較べる", "くらべる", "対する"):
        return True
    # (...nor 〜につき's: 閉店1時間前につき, "as it is an hour to closing")
    if nxt is not None and nxt.surface == "つき" and nxt.lemma in ("付く", "就く", "つく", "付き"):
        after = _next_word(tokens, nxt.end)
        if after is None or not (after.pos == "auxiliary" or after.surface in ("て", "た")):
            return True
    # (A span of time before it is its lesson's own "ago": 三年まえに.)
    if prev is None or prev.surface != "の" or prev.pos != "particle":
        return prev is not None and prev.pos in ("adnominal", "pronoun")      # この前に立つ
    i = tokens.index(prev)
    noun = tokens[i - 1] if i >= 1 else None
    if noun is None:
        return False
    polite = i >= 2 and tokens[i - 2].surface in ("お", "ご")
    return not (polite or noun.surface in _EVENTS or noun.lemma in _EVENTS or _is_numeral(noun) or noun.counter)


_REFUSALS = {
    # (改札口を出たところで、…ばったり会った: the moment it happened, said
    # in the past -- "even if" says what would not follow, plan 272)
    "〜たところで": lambda t, s, e, g: _happened_then(t, e),
    # (the verb 無くす, "lost", before a verb its て hangs off: 片方なくして
    # しまい -- never "without", which takes no しまう, plan 272)
    "〜なくして(は)": lambda t, s, e, g: (k := _index_from(t, e)) < len(t) and t[k].pos == "verb"
        and t[k].auxiliary_use,
    "〜でも": _demo_refused,
    # (plan 272) the west's たい-lookalikes: 教えてえや, a request drawn out;
    # 着いとう, Hakata's ている after a verb's sound change
    "〜たいです": lambda t, s, e, g: any(
        s <= u.start < e and ((u.surface in ("てえ", "てぇ") and (n := _next_word(t, u.end)) is not None
                               and n.surface == "や")
                              or (u.surface == "とう" and (k := _index_at(t, u.start)) is not None and k > 0
                                  and t[k - 1].cform.startswith(("連用形-イ音便", "連用形-促音便", "連用形-撥音便"))))
        for u in t),
    # (plan 272) 一枚上手だった: "a cut above", no skill of anything
    # -- nor 上手に, the adverb of a verb that has the が (日本語が上手に話せる;
    # 上手になる is still the skill's, "become good at")
    "〜が上手です／下手です": lambda t, s, e, g: any(
        u.surface in ("上手", "下手", "じょうず", "へた") and s <= u.start < e and (
            morphology.kata_to_hira(u.reading) == "うわて"
            or ((n := _next_word(t, u.end)) is not None and n.surface == "に"
                and not ((v := _next_word(t, n.end)) is not None and v.lemma in ("成る", "なる")))
            # (nor 下手の横好き, a noun before の, plan 272)
            or ((n := _next_word(t, u.end)) is not None and n.surface == "の" and n.pos == "particle"))
        for u in t),
    # (plan 272) みてみて！: 見て, said twice, "look, look!", no "try seeing"
    "〜てみる": lambda t, s, e, g: (k := _index_at(t, s)) is not None and (_look_look(t, k - 1)
        # (日本全国にわたって見られる: 〜にわたって's て, and 見られる "is seen",
        # with its に hidden by a blank too, plan 306)
        or _a_particles_te(t, k)),
    # (互いに見えるようにすることから始める: "start by", and 確実さを装う
    # ことからではなく: "not from" -- no fact a finding rests on, plan 306)
    "〜ことから": lambda t, s, e, g: not _grounds_a_finding(t, e),
    # (宿の窓から見るともなく眺めた: 〜ともなく, "without meaning to look"
    # -- no standpoint, plan 306. A place looked from is one: 窓から見ると,
    # "seen from the window", its lesson's "seen from".)
    "〜から見ると": lambda t, s, e, g: _followed_by(t, e, "も") and (n := _next_word(t, e)) is not None
        and (a := _next_word(t, n.end)) is not None and a.lemma in ("無い", "ない"),
    # (慇懃無礼なものの言い方, もののたとえ, ものの一つ: もの and the の
    # of a noun after it, no "although" -- which a comma or the end
    # follows, plan 306)
    "〜ものの": lambda t, s, e, g: _a_noun_after(t, e),
    # (どういうものか, どのようなものか: "what kind of thing"; どこでとった
    # ものか忘れた, ものかどうか: a question inside the sentence; …による
    # ものかと存じます: a guess -- never "as if I would!", plan 306)
    "〜ものか": lambda t, s, e, g: _asks_what_kind(t, s)
        or _followed_by(t, e, "どう", "を")
        or ((n := _next_word(t, e)) is not None and (n.lemma in _KNOWING or (
            n.surface == "と" and (a := _next_word(t, n.end)) is not None and a.lemma in ("存じる", "存ずる")))),
    # (技術だけではない。: the copula's plain negative, "is not (only)" --
    # 〜ではなく goes on to the B it sets against A, plan 306)
    "〜ではなく": lambda t, s, e, g: (k := _tok_ending(t, e)) is not None and t[k].surface in ("ない", "ありません")
        or ((k := _tok_ending(t, e)) is not None and t[k].lemma in ("無い", "ない") and t[k].cform.startswith("終止"))
        # (この地域ではなくてはならない: で of the place, は, and
        # なくてはならない, "indispensable")
        or ((k := _tok_ending(t, e)) is not None and _cannot_do_without(t, k)),
    # (例にとって, 本を手にとって: 取る itself, "take as an example",
    # "take in hand", plan 306)
    "〜にとって": lambda t, s, e, g: (k := _index_at(t, s)) is not None and t[k].surface == "に"
        and _toru_itself(t, k),
    # (だからといって: 〜からといって's から, "but that does not mean", no
    # "so", plan 306)
    "だから": lambda t, s, e, g: (n := _next_word(t, e)) is not None and n.surface == "と"
        and (a := _next_word(t, n.end)) is not None and a.lemma == "言う",
    # (plan 272) 公人としてあるまじき: として's "as", no 〜てある -- but
    # 金曜日としてあります, "has been set as", is one
    "〜てある": lambda t, s, e, g: (k := _index_at(t, s)) is not None and k >= 2 and t[k - 1].surface == "し"
        and t[k - 1].lemma in ("為る", "する") and t[k - 2].surface == "と" and t[k - 2].pos == "particle"
        and (n := _next_word(t, e)) is not None and n.surface in ("べき", "まじき", "べし", "まじ", "程度"),
    # (出てくれば: 来る's くれば, no くれる, plan 272)
    "〜てあげる／てくれる／てもらう": lambda t, s, e, g: any(u.lemma == "来る" and s <= u.start < e for u in t),
    # (熱が出たときに1回1包: ときに's に, no "per" -- 一週間に、2回 is one,
    # plan 272)
    "〜に〜回": lambda t, s, e, g: (k := _index_at(t, g[0][0])) is not None and k >= 1
        and (t[k - 1].surface in _MOMENTS or t[k - 1].lemma in _MOMENTS),
    # (まだ2個しか集めていない: the negative is 〜しか〜ない's, まだ "still", plan 272)
    "まだ〜ていません": lambda t, s, e, g: any(u.surface == "しか" and u.pos == "particle"
                                          and g[0][1] <= u.start and u.end <= g[-1][0] for u in t),
    # (立場にありながら, 若いながら: a state, "although" -- 〜ながらも's, plan 272)
    "〜ながら": lambda t, s, e, g: (p := _prev_word(t, s)) is not None and (
        p.lemma in ("有る", "ある") or p.pos == "adjective"),
    "〜まえに": _before_refused,
    "〜うちに": _while_refused,
    # (沼地に足を踏み入れる: the foot, no 足る "to be worth", plan 272)
    "〜に足る": lambda t, s, e, g: any(u.surface == "足" and u.pos == "noun" and s <= u.start < e for u in t),
    # (神よ！, 友よ、: a noun opening its line and called to, no
    # sentence-final よ -- パーティーは明日よ！ is one, plan 272)
    "よ": lambda t, s, e, g: (k := _index_at(t, s)) is not None and k >= 1 and t[k - 1].surface in _CALLED_TO
        and (k == 1 or t[k - 2].pos == "symbol" or t[k - 2].surface in ("我が", "わが", "の"))
        and k + 1 < len(t) and t[k + 1].surface in ("！", "!", "、", "，", "\u3000", " "),
    # (花粉の飛ぶ量, 持ち主のわからない荷物: the の of who does it in a
    # clause before a noun, = が -- no "of", plan 272)
    "の": lambda t, s, e, g: subject_no(t, s) or _this_and_that(t, s),
    # (変わらないものがある is "there are things that do not change": the
    # felt quality is said of a topic, この町の景色には, plan 272)
    "〜ものがある": lambda t, s, e, g: not any(u.pos == "particle" and u.surface == "は" and u.end <= s for u in t),
    # (星の数だけ is "as many as the stars", no "only", plan 272)
    "〜だけ": lambda t, s, e, g: (k := _index_at(t, s)) is not None and (_as_many_as(t, k) or (
        # (寝るだけ寝た, やるだけやってみる: one's fill, all one can, plan 364)
        _all_one_can(t, k) or
        # (それだけのお金を払う意味: "that much", no "only", plan 306)
        k >= 1 and t[k - 1].surface in ("それ", "これ", "あれ", "どれ") and k + 1 < len(t) and t[k + 1].surface == "の")),
    # (簡単なことではない, 楽しいこと: こと is "a thing" after what describes
    # it -- the nominalizer follows a verb, plan 272)
    "〜こと": lambda t, s, e, g: (p := _before_token(s, t)) is not None and (
        p.pos == "adjective" or (p.surface == "な" and p.pos == "auxiliary")),
    # (このたびは, "on this occasion", is no "each time", plan 272)
    # (nor ひとりでたびに出る, a journey, nor 着物にはたびをはく, 足袋: what
    # comes each time follows a verb or a noun and its の, plan 272)
    "〜たびに": lambda t, s, e, g: (p := _before_token(s, t)) is None or p.surface in ("この", "此の") or not (
        p.surface == "の" or p.pos == "adnominal"
        or (p.pos in ("verb", "auxiliary") and p.cform.startswith(("終止形", "連体形")))),
    # (なくてもいい is 〜なくてもいいです's, plan 272)
    "〜てもいいです": lambda t, s, e, g: _said_not_allowed(t, s, e, g)
        or ((p := _prev_word(t, s)) is not None and p.surface == "なく"),
    "〜なさい": _greeted,
    # (机においてあります, かぎをテーブルにおいておく: 置く's て and the tail
    # it carries, "placed there" -- 〜において is followed by what happens
    # there, never by ある or おく, plan 314)
    "〜において": lambda t, s, e, g: (n := _next_word(t, e)) is not None and n.pos == "verb"
        and n.lemma in ("有る", "ある", "置く", "おく", "居る", "いる", "仕舞う", "しまう"),
    # (空港に向かっている, 駅に向かって行く: the way there is what is done, and
    # no aim of something else done, plan 364)
    "〜に向けて／〜に向かって": lambda t, s, e, g: (n := _next_word(t, e)) is not None and n.pos == "verb"
        and n.lemma in ("居る", "いる", "行く", "いく", "来る", "くる", "おる"),
    "〜とは": _towa_refused,
    "〜とか": _toka_refused,
    "〜か〜か": lambda tokens, s, e, g: _ka_ka_refused(tokens, s, e, g) or _ka_nanika(tokens, s, e, g)
    or _same_twice(tokens, g) or any(t.surface == "否" and s < t.start < e for t in tokens),
    "〜も〜も": _mo_mo_refused,
    "〜ば〜ほど": _ba_hodo_refused,
    "〜も〜ば〜も": _mo_ba_mo_refused,
    **{p: _negative_part_refused for p in _NEGATIVE_PAIRS},
    "〜は〜が": _wa_ga_refused,
    # (そこで、: "and so", between two sentences, plan 364)
    "ここ／そこ／あそこ／どこ": lambda tokens, s, e, _g: _and_so(tokens, _index_at(tokens, s)),
    "〜て、〜て": lambda tokens, s, e, segments: len(segments) > 1 and _te_te_refused(tokens, s, e, segments),
    "〜を通じて": _threaded,
    "それで": _sorede_refused,
    # (このままだと: 〜と's "if", no "and", plan 364)
    "と": lambda t, s, e, g: _to_marker_refused(t, s, e, g) or _a_hakata_to(t, s) or (s, e) in _conditional_to_spans(t),
    "か": lambda tokens, s, e, _g: _in_set_phrase(tokens, s) or (
        (i := _index_at(tokens, s)) is not None and (_embedded_question_at(tokens, i) or _nandaka(tokens, i)
                                                     or _in_kadouka(tokens, i) or _in_kamo(tokens, i))),
    "も": lambda tokens, s, e, g: _emphatic_refused(tokens, s, e, g) or _mo_refused(tokens, s, e, g),
    "は": lambda tokens, s, e, g: _emphatic_refused(tokens, s, e, g),        # (plan 324)
    # (千円やで, あかんで: the west's よ, no place or means, plan 272)
    # (ではない, ではありません: the copula's negative, no place or means,
    # plan 306 -- the 地域 of 地域ではなくてはならない keeps its place)
    "で": lambda tokens, s, e, _g: _in_set_phrase(tokens, s) or _the_copulas_denial(tokens, s) or (
        (k := _index_at(tokens, s)) is not None and k >= 1 and ((tokens[k - 1].surface in ("や", "あかん")
                                                                and (_ends_its_sentence(tokens, e) or (
                                                                    k + 1 < len(tokens)
                                                                    and tokens[k + 1].surface in _COMMAS)))
                                                               or _almost_de(tokens, k))),
    "に": lambda tokens, s, e, _g: (i := _index_at(tokens, s)) is not None and adverbial_ni(tokens, i),
    # 割に合わない, "it doesn't pay": the idiom 割に合う (plan 272)
    "〜わりに": lambda t, s, e, g: (n := _next_word(t, e)) is not None and n.lemma in ("合う", "あう"),
    # (熱があるようなので: ようだ and ので, no likeness before a noun)
    # (a line of a song or a subtitle may stop on it, わたしと同じ様な: the
    # modifier waits for its noun on the next line, plan 335)
    "〜ような": lambda t, s, e, g: (n := _next_word(t, e)) is not None and n.pos == "particle"
        and n.surface in ("の", "ので", "のに"),
    "〜ほど": _hodo_refused,
    "〜ほど〜ない": _hodo_nai_refused,
    "〜より": _yori_refused,
}


# Nouns that make an adverb with に, which is then none of the times,
# places and receivers に's lesson teaches (plan 272): 本当においしい,
# 一緒に行こう, 特に好きだ.
_ADVERB_NOUNS = frozenset({"本当", "ほんとう", "ほんと", "本と", "一緒", "いっしょ", "特", "とく", "主", "おも",
                           "互い", "たがい", "お互い", "同時", "一斉", "交互", "一度", "いちど", "一気", "一遍",
                           "順番", "次第", "ついで", "代わり",
                           # (plan 272: 絶対に負けない, 誠にありがとうございます,
                           # 実際に見た, 逆に言えば)
                           "絶対", "ぜったい", "誠", "まこと", "実際", "じっさい", "逆", "ぎゃく", "同様",
                           "どうよう", "直接", "ちょくせつ", "偶然", "ぐうぜん",
                           # (お茶は別にはらいます: "separately", plan 306)
                           "別"})


def adverbial_ni(tokens, i: int) -> bool:
    """Whether the に at tokens[i] makes an adverb of the noun before it
    (_ADVERB_NOUNS), or of 先 that no の or この makes a place
    (先に帰る, "to go home first", but 駅の先に, "past the station")."""
    if i < 1 or tokens[i].surface != "に":
        return False
    prev = tokens[i - 1]
    if prev.pos == "particle" and prev.surface == "ほど":
        # 泣きたいほどに: ほど and its adverbial に (plan 335) -- but 二十箱ほどに
        # なる is 〜になる's
        return not (i + 1 < len(tokens) and tokens[i + 1].lemma in ("成る", "なる", "為る", "する"))
    if prev.pos not in ("noun", "pronoun", "other"):
        return False
    if prev.surface in ("代わり", "次第"):
        # その代わりに, 着き次第: "instead", "as soon as" -- after a noun of
        # its own they are the noun's (父の代わりに is still "instead of").
        return True
    if prev.surface in _ADVERB_NOUNS:
        return True
    if prev.surface in ("先", "さき"):
        before = tokens[i - 2] if i >= 2 else None
        return before is None or not (before.surface in ("の", "この", "その", "あの", "どの")
                                      or before.pos == "adnominal")
    return False


# A point written exactly on one part of a point in several parts, which
# that point's own lesson explains otherwise (plan 151): the さえ of
# お金さえあれば is 〜さえ〜ば's "as long as", not 〜さえ's "even"; the
# まい of 来ようが来まいが 〜ようが〜まいが's; one なり of 休むなり散歩する
# なり 〜なり〜なり's, not 〜なり's "as soon as".
_PART_OF = {"〜さえ": ("〜さえ〜ば",), "〜まい": ("〜ようが〜まいが",), "〜なり": ("〜なり〜なり",),
            # (たとえ日曜日でも: たとえ〜ても's own example, plan 306)
            "〜でも": ("たとえ〜ても",),
            # (重さといい手ざわりといい: 〜といい〜といい's, no 〜という each, plan 306)
            "〜という": ("〜といい〜といい",),
            # (読めば読むほど and 彼ほど速くない: the ほど of those points, 犬より
            # 猫のほうが: their より, plan 335)
            "〜ほど": ("〜ば〜ほど", "〜ほど〜ない"), "〜より": ("〜より〜のほうが",),
            # (一度も会っていない: no "as many as once", plan 364)
            "〜も（強調）": ("一度も〜ない",)}


def _parts_owned(found):
    owned = {(h[0], a, b) for h in found if not h[5] for a, b in h[6]}
    return [h for h in found
            if not (h[5] and any((whole, h[2], h[3]) in owned for whole in _PART_OF.get(h[0], ())))]


_REFUSALS.update({p: r for p, r in _pattern_refusals().items() if p not in _REFUSALS})


def _sama_for_you(tokens, pattern: str, segments) -> bool:
    """Whether a likeness point written with 様 reads it otherwise than よう
    (plan 335): 同様, 仕様, 様子, お客様 are words of their own, never a point's
    よう. Only the pieces the point is written on are read: the 様々 of a
    sentence a wider point reaches over is no business of it."""
    return pattern in _YOU_POINTS and any(_misread(tokens, a, b, "様", ("よう",)) for a, b in segments)


# The points one part of a construction no lesson teaches is spelled
# like (particle_glosses.owns_its_letters).
_LETTERS_OF_ANOTHER = frozenset({"と", "も", "です／だ", "の", "〜の", "から〜まで", "〜から", "意向形 〜(よ)う", "〜こと"})


def _refused(tokens, pattern: str, start: int, end: int, segments) -> bool:
    if _sama_for_you(tokens, pattern, segments):
        return True
    if pattern in _LETTERS_OF_ANOTHER:
        from study import particle_glosses
        if any(particle_glosses.owns_its_letters(tokens, s, e) for s, e in segments):
            return True                          # (いいとも, 肉だの魚だの, 学生からなる, plan 363)
    if pattern == "〜きり" and any(t.start == end and t.surface == "が" for t in tokens):
        return True                              # (きりがない, no end to it)
    if pattern == "意向形 〜(よ)う" and (n := _next_word(tokens, end)) is not None and n.surface == "に" \
            and (m := _next_word(tokens, n.end)) is not None and m.surface in ("よっ", "より"):
        return True                              # (食べようによっては: a way of eating, 〜ようによっては's)
    if pattern == "〜とすれば" and any(t.end == start and t.cform.startswith("意志推量形") for t in tokens):
        return True                              # (出ようとすると is 〜ようとする)
    if pattern in ("何か／誰か／どこか", "か") and any(s <= end - 1 < e for s, e in _wondering_kana_spans(tokens)):
        return True                              # (何かなあ, 何分かな wonder: 〜かな's か)
    if pattern == "〜たって" and not any((t.start, t.end) == (start, end) for t in tokens):
        return True                              # (もう帰ったって: "they say they're home", た + って)
    if pattern == "〜かしら" and (k := _index_at(tokens, start)) and tokens[k - 1].surface in ("何", "なに") \
            and k + 1 < len(tokens) and tokens[k + 1].pos not in ("symbol", "particle"):
        return True                              # (毎日何かしら新しい発見がある: "something or other")
    if pattern == "〜の" and (k := _index_at(tokens, start)) is not None and tokens[k].end == end:
        from study import particle_glosses
        if particle_glosses.key_at(tokens, k) == "の_explain":
            return True                          # (慣れてないのかもね explains)
    if pattern == "〜さ" and any(t.end == end and t.surface == "さ" and t.pos == "particle" for t in tokens):
        return True                              # (大丈夫さ, "it'll be fine", is no "fineness")
    rule = _REFUSALS.get(pattern)
    return rule is not None and rule(tokens, start, end, segments)


@lru_cache(maxsize=None)
def _ends_negative(pattern: str) -> bool:
    return any(alt.endswith(("ません", "ない")) for alt in alternatives(pattern))


def _through_negative(tokens, hit):
    """A point that ends in its negative (〜かもしれません, 〜てはいけません,
    〜なければなりません), found by letters cut short of it -- かもしれ,
    てはいけ -- takes in the plain ない that follows: the ない of
    かもしれない is the construction's, and no plain negative of its own
    (plan 150)."""
    pattern, level, start, end, kind, contiguous, segments = hit
    if not contiguous or not _ends_negative(pattern):
        return hit
    last = next((t for t in tokens if t.start < end <= t.end), None)
    after = next((t for t in tokens if t.start == end), None)
    if (last is None or last.end != end or last.pos != "verb"
            or after is None or after.pos != "auxiliary" or after.lemma != "ない"):
        return hit
    return (pattern, level, start, after.end, kind, contiguous, ((start, after.end),))


_CONTRACTED = {"てる": "〜ています", "ちゃう": "〜てしまう", "とく": "〜ておく",
               # (plan 272: 置いてっちゃう, 飲んでく -- ていく said short)
               "てく": "〜ていく／〜てくる"}


def _contraction_spans(tokens):
    """(pattern, start, end) for the spoken short forms of three て
    constructions, which the tokenizer reads as auxiliaries of their
    own: してる / 飲んでる / 見てた is 〜ています, 食べちゃった /
    読んじゃう 〜てしまう (its lesson names both), 買っとく 〜ておく. A
    subtitle writes these far more often than the long forms."""
    return [(("〜てあげる／てくれる／てもらう" if t.surface == "てけろ" else _CONTRACTED[t.lemma]), t.start, t.end)
            for i, t in enumerate(tokens)
            if i > 0 and t.pos == "auxiliary" and t.lemma in _CONTRACTED
            and tokens[i - 1].pos in ("verb", "auxiliary")
            # (the west's ちゃう, 違う, after a ちゃう of its own: ちゃうちゃう,
            # plan 272; the north's てけろ is てくれ)
            and tokens[i - 1].surface != "ちゃう"] + [
        # (the west's もうた, しまった: 決まってもうた, plan 272)
        ("〜てしまう", tokens[i - 1].start, t.end) for i, t in enumerate(tokens)
        if i > 0 and t.surface in ("もうた", "もうて") and tokens[i - 1].conjunctive and tokens[i - 1].surface in ("て", "で")]


# A sentence-final particle drawn out in speech (plan 272): ねー, よぉ.
_DRAWN_FINAL = frozenset("ーぇェぉォえお〜～")


def _spoken_final_spans(tokens):
    """(pattern, start, end) for the sentence-final particles speech
    writes its own way (plan 272): ね and よ drawn out (雨だねー, そうだよー),
    which no lesson spells and the plain needle does not reach, and
    じゃん, the casual 〜じゃないか (言ってないじゃん, 雨じゃん). Each closes
    its sentence, after what the plain particle comes after; a ねえ that
    opens one is "hey" (an interjection), and stays the tokenizer's."""
    out = []
    for i, t in enumerate(tokens):
        # (...to its sentence's end, not the text's: よう来たねえ。ほら, plan 272)
        rest = []
        for u in tokens[i + 1:]:
            if u.pos == "symbol" and u.surface in _SENTENCE_ENDS:
                break
            rest.append(u)
        if i == 0 or t.pos != "particle" or not all(u.pos in ("particle", "symbol") for u in rest):
            continue
        prev = tokens[i - 1]
        drawn = len(t.surface) > 1 and t.surface[0] in "ねよ" and all(c in _DRAWN_FINAL for c in t.surface[1:])
        if drawn and prev.pos in ("verb", "adjective", "auxiliary", "particle"):
            out.append((t.surface[0], t.start, t.end))
        elif t.surface == "じゃん" and prev.pos in ("verb", "adjective", "auxiliary", "noun", "pronoun", "other"):
            out.append(("〜じゃないか", t.start, t.end))
        elif t.surface == "か" and (de := _formal_janai_at(tokens, i)) is not None:
            # ではないか and ではありませんか, the lesson's own formal and
            # polite spellings (plan 272): 言ったではないか.
            out.append(("〜じゃないか", tokens[de].start, t.end))
        elif _kamo_at(tokens, i) and (prev.pos in ("verb", "adjective", "auxiliary", "noun", "pronoun", "other",
                                                    "suffix")
                                       # (そうかもね, 慣れてないのかもね: the adverb
                                       # that says so, the explaining の, plan 314)
                                       or (prev.pos == "adverb" and prev.surface in ("そう", "こう", "ああ"))
                                       or (prev.pos == "particle" and prev.surface in ("の", "ん"))):
            # かも, 〜かもしれない said short: 雨かも, 行くかもね.
            out.append(("〜かもしれません", t.start, tokens[i + 1].end))
    return out


def _formal_janai_at(tokens, i: int) -> int | None:
    """The index of the で of では + ない (or ありません), or of the じゃ
    of じゃないです or じゃありません, that closes on tokens[i]'s か, after
    what じゃないか comes after, or None. The plain じゃないか is the
    needle's."""
    for head, tail in ((("で", "は"), ("ない",)), (("で", "は"), ("あり", "ませ", "ん")),
                       (("で", "は"), ("ない", "です")), (("じゃ",), ("ない", "です")),
                       (("じゃ",), ("あり", "ませ", "ん")), (("じゃ",), ("ねえ",)), (("じゃ",), ("ねー",)),
                       (("じゃ",), ("ねぇ",))):
        k = i - len(tail) - len(head)
        if k < 1 or tuple(u.surface for u in tokens[k:i]) != head + tail:
            continue
        if not (tokens[k].pos == "particle" or _is_copula(tokens[k])):
            continue
        if tokens[k - 1].pos in ("verb", "adjective", "auxiliary", "noun", "pronoun", "other", "particle"):
            return k
    return None


def _kamo_at(tokens, i: int) -> bool:
    """Whether tokens[i] is the か of かも closing its clause, 〜かもしれない
    said short (plan 272): 雨かも。, そうかもね -- never the か of a
    question known and its "even" も (本当かも分からない)."""
    if i + 1 >= len(tokens) or tokens[i].surface != "か" or tokens[i].pos != "particle":
        return False
    if tokens[i + 1].surface != "も" or tokens[i + 1].pos != "particle":
        return False
    return all(u.pos in ("particle", "symbol") for u in tokens[i + 2:])


def _in_kamo(tokens, i: int) -> bool:
    """Whether the か or the も at tokens[i] is a letter of かもしれない
    or of かも said short: no question's か and no "also"."""
    k = i if tokens[i].surface == "か" else i - 1
    if k < 0 or k + 1 >= len(tokens) or tokens[k].surface != "か" or tokens[k + 1].surface != "も":
        return False
    nxt = tokens[k + 2] if k + 2 < len(tokens) else None
    return _kamo_at(tokens, k) or (nxt is not None and nxt.lemma in ("知れる", "しれる"))


def _humble_progressive_spans(tokens):
    """(pattern, start, end) for 〜ています said humbly (plan 266): the
    conjunctive て／で, then おる, the humble いる -- 続いております,
    お待ちしております, お世話になっております. A shop, a hotel and a
    letter say it far more often than ています, and its て and おり said
    nothing: no lesson writes it, and いる's needle is not おる."""
    return [("〜ています", t.start, tokens[i + 1].end) for i, t in enumerate(tokens[:-1])
            if i > 0 and t.conjunctive and t.surface in ("て", "で")
            and tokens[i - 1].pos in ("verb", "auxiliary")
            and tokens[i + 1].pos == "verb" and tokens[i + 1].lemma == "居る"
            and tokens[i + 1].lemma_reading == "おる"]


def _single_tari_spans(tokens):
    """〜たり〜たり with one たり: サボったりしたら, "skipping and the
    like" -- one example named, the rest implied. With two, the
    two-part hit is the one reported (_detect's dedupe)."""
    return [(t.start, t.end) for i, t in enumerate(tokens)
            if i > 0 and t.pos == "particle" and t.lemma in ("たり", "だり")
            and tokens[i - 1].pos in ("verb", "adjective", "auxiliary")]


# ── What the tours found (plan 188) ─────────────────────────────
# Plan 187g wrote a twist and a scene for every point, and its drafters
# met forms of a point the detector could not find, worked around them
# in the text and listed them. A learner's own sentence still uses
# them. The ones the tokenizer can name are read here, each held to its
# point's own lessons like every rule (_confirmed) and pinned with its
# counter-case in tests/test_grammar_precision.py's TourTests.

# A compound the tokenizer files as one word: 乗り込む, 助け合う, 書き直す,
# 見通す, 言い掛ける (one verb each), 遣り甲斐, 泥塗れ, 葱抜き, 買い方, 読み掛け
# (one noun each) -- or as two verbs side by side, 降り + 出す, 開け + 掛ける.
# The point is the compound's second half, known by its lemma, on a first
# half that is a verb's stem (it reads as one before ます: 乗ります,
# 遣ります) or a noun. Per point: (the lemmas the compound ends in with
# their readings, the kinds of compound, the first half's kind, what must
# follow, the compounds its own lesson sets apart -- 思い出す "remember",
# 申し込む and 落ち込む "fixed verbs built on it" -- and the lexical ones
# whose second half means something else: 話し掛ける "speak to", 出掛ける
# "go out", 栓抜き "a bottle opener").
_KAKERU_WORDS = frozenset({
    "話し掛ける", "呼び掛ける", "問い掛ける", "働き掛ける", "出掛ける", "見掛ける", "追い掛ける", "押し掛ける",
    "腰掛ける", "心掛ける", "見せ掛ける", "仕掛ける", "引っ掛ける", "振り掛ける", "詰め掛ける", "持ち掛ける",
    "投げ掛ける", "差し掛ける", "立て掛ける", "吹っ掛ける", "笑い掛ける", "語り掛ける", "誘い掛ける",
    "微笑み掛ける",
    # (plan 272) きっかけ, UniDic's 切っ掛け, is "an occasion", no cutting begun
    "切っ掛ける",
})
_COMPOUNDS: dict[str, tuple] = {
    "〜こむ": ((("込む", "こむ"),), frozenset({"verb"}), "verb", "", frozenset({"申し込む", "落ち込む", "見込む"})),
    "〜あう": ((("合う", "あう"),), frozenset({"verb"}), "verb", "",
             # (付き合う, "to go out with", 間に合う: words of their own, plan 272)
             # (向き合う, "to face": 社会に出て向き合う問題, plan 306)
             frozenset({"似合う", "見合う", "掛け合う", "付き合う", "付合う", "間に合う", "釣り合う", "向き合う",
                        "向かい合う"})),
    "〜直す": ((("直す", "なおす"),), frozenset({"verb"}), "verb", "", frozenset()),
    "〜通す": ((("通す", "とおす"),), frozenset({"verb"}), "verb", "", frozenset()),
    "〜出す": ((("出す", "だす"),), frozenset({"verb"}), "verb", "", frozenset({"思い出す"})),
    # (plan 364) up, or finished; the fixed verbs built on them set apart
    "〜上げる／〜上がる": ((("上げる", "あげる"), ("上がる", "あがる")), frozenset({"verb"}), "verb", "",
                   frozenset({"取り上げる", "差し上げる", "申し上げる", "召し上がる", "繰り上げる", "切り上げる", "買い上げる", "思い上がる"})),
    "〜尽くす": ((("尽くす", "つくす"),), frozenset({"verb"}), "verb", "", frozenset({"立ち尽くす", "立ちつくす"})),
    "〜まくる": ((("捲る", "まくる"),), frozenset({"verb"}), "verb", "", frozenset()),
    "〜かける": ((("掛ける", "かける"), ("掛け", "かけ")), frozenset({"verb", "noun"}), "verb", "",
               _KAKERU_WORDS | {w[:-1] for w in _KAKERU_WORDS}),
    "〜方": ((("方", "かた"),), frozenset({"noun"}), "verb", "", frozenset()),
    "〜がい": ((("甲斐", "がい"),), frozenset({"noun"}), "verb", "", frozenset()),
    "〜まみれ": ((("塗れ", "まみれ"),), frozenset({"noun"}), "noun", "", frozenset()),
    "〜ぬきで": ((("抜き", "ぬき"),), frozenset({"noun"}), "noun", "で",
               frozenset({"栓抜き", "毛抜き", "手抜き", "息抜き", "骨抜き", "釘抜き", "型抜き", "中抜き"})),
}


@lru_cache(maxsize=4096)
def _stem_reading(front: str) -> str | None:
    """The reading of `front` where it is a verb's stem -- where it reads
    as one before ます (乗り -> 乗ります) -- else None."""
    tokens = morphology.tokenize(front + "ます") or []
    if (len(tokens) == 2 and tokens[0].pos == "verb" and tokens[0].cform.startswith("連用形")
            and tokens[1].lemma == "ます"):
        return tokens[0].reading.translate(_SAID)
    return None


@lru_cache(maxsize=4096)
def _noun_front(front: str) -> bool:
    tokens = morphology.tokenize(front) or []
    return bool(tokens) and all(t.pos in _NOMINAL for t in tokens) and _stem_reading(front) is None


def _misread_stem(t) -> bool:
    """Whether t is a verb's stem in kana the tokenizer read as an
    adjective's attributive form: なき出す's なき is 泣き, not 無き -- an
    attributive form never stands before a verb, and なき reads as a
    stem before ます (泣きます)."""
    return (t.pos == "adjective" and t.cform.startswith("連体形")
            and all("\u3041" <= c <= "\u309f" for c in t.surface) and _stem_reading(t.surface) is not None)


def _compound_offset(t, spec) -> int | None:
    """Where in t's surface the compound's second half begins, or None
    where t is no such compound."""
    tails, kinds, front_kind, _then, excepted = spec
    if t.pos not in kinds or t.lemma in excepted:
        return None
    for lemma_tail, reading_tail in tails:
        if not t.lemma.endswith(lemma_tail) or len(t.lemma) == len(lemma_tail):
            continue
        front = t.lemma[: -len(lemma_tail)]
        if front_kind == "verb":
            reading = _stem_reading(front)
            # the halves read as the whole does: 見出す is みいだす, no 見 + 出す
            if reading is None or reading + reading_tail != t.lemma_reading.translate(_SAID):
                continue
        else:
            reading = None
            if not _noun_front(front):
                continue
        for head in (front, reading):
            if head and t.surface.startswith(head):
                return len(head)
        for tail in (lemma_tail, reading_tail):
            if t.surface.endswith(tail):
                return len(t.surface) - len(tail)
        for first in (lemma_tail[:1], reading_tail[:1]):
            if first and first in t.surface[1:]:
                return t.surface.rindex(first)        # 閉め出し, 探しだし
        return 0
    return None


@lru_cache(maxsize=2048)
def _compound_rule(pattern: str):
    spec = _COMPOUNDS[pattern]
    tails, kinds, front, then, _excepted = spec
    verbs = {lemma for lemma, _r in tails if "verb" in kinds and lemma.endswith(("む", "う", "す", "る"))}
    nouns = {lemma for lemma, _r in tails if front == "noun"}

    def spans(tokens):
        out = []
        for i, t in enumerate(tokens):
            at = _compound_offset(t, spec)
            if at is not None:
                # a verb's second half where it begins; a noun is one word,
                # and the key is on the whole of it (生きがい, 泥まみれ)
                start = t.start + at if t.pos == "verb" else t.start
            elif (t.pos == "verb" and t.lemma in verbs and i >= 1
                  and (tokens[i - 1].pos == "verb" and tokens[i - 1].cform.startswith("連用形")
                       or _misread_stem(tokens[i - 1]))
                  and not (t.surface == "だし" and (i + 1 == len(tokens) or tokens[i + 1].pos == "symbol"))):
                # 降り + 出し, 開け + かけ -- not 休み + だし closing its clause,
                # which is the noun, the copula and し (今日は休みだし、)
                start = t.start
            elif (t.pos == "noun" and t.lemma in nouns and i >= 1 and tokens[i - 1].pos in _NOMINAL
                  and t.lemma not in _excepted):
                start = t.start                    # 朝食 + ぬき
            else:
                continue
            end = t.end
            if then:
                nxt = tokens[i + 1] if i + 1 < len(tokens) else None
                if nxt is None or nxt.surface != then or nxt.pos != "particle":
                    continue
                end = nxt.end
            out.append((start, end))
        return out
    return spans


def _that_is_all_spans(tokens):
    """〜ばそれまでだ with the comma a writer puts after its ば: 落ちれば、
    それまでだ -- ば, then それ + まで and the copula."""
    out = []
    for i in range(len(tokens) - 3):
        ba = tokens[i]
        if ba.surface != "ば" or ba.pos != "particle":
            continue
        k = i + 2 if tokens[i + 1].surface in _COMMAS else i + 1
        if k + 2 < len(tokens) and tokens[k].surface == "それ" and tokens[k + 1].surface == "まで" \
                and _is_copula(tokens[k + 2]):
            da = tokens[k + 2]
            out.append(((ba.start, ba.end), (tokens[k].start, da.end)) if k == i + 2 else (ba.start, da.end))
    return out


def _volitional_at(tokens, i: int):
    """(where the volitional's ending begins, the index of its last token)
    for a volitional whose verb is tokens[i], or None. The tokenizer reads
    one two ways: as a verb in the 意志推量形 (乗ろう, かけよう -- the ending
    its last two letters), or as a stem and the noun よう (信じ + 様,
    参加し + 様), which is how the lessons of 〜ようが〜まいが have it."""
    t = tokens[i]
    if t.pos in ("verb", "auxiliary") and t.cform.startswith("意志推量形"):
        return (t.end - 2 if len(t.surface) >= 2 and t.surface.endswith("う") else t.start), i
    if (t.pos in ("verb", "auxiliary") and t.cform.startswith(("連用形", "未然形")) and i + 1 < len(tokens)
            and tokens[i + 1].surface == "よう" and tokens[i + 1].lemma == "様"):
        return tokens[i + 1].start, i + 1
    return None


def _choice_ka_spans(tokens):
    """〜か〜か with its second か dropped, as its lesson says it drops
    between nouns: 電車かバスで行きます. か joins a noun to the next noun;
    not after a question word (何か, "something"), not the か of とか."""
    out = []
    for i in range(1, len(tokens) - 1):
        t, prev, nxt = tokens[i], tokens[i - 1], tokens[i + 1]
        if (t.pos == "particle" and t.surface == "か" and not t.conjunctive
                and prev.pos in _NOMINAL and nxt.pos in ("noun", "pronoun") and not _is_question_word(nxt)
                and not _indefinite_ka(tokens, t.start) and prev.surface != "と"):
            out.append((t.start, t.end))
    return out


def _humble_spans(tokens):
    """お〜する: お + a verb's stem, or ご + a する-noun, then する in any
    form -- 私がお持ちします, ごれんらくします -- which the letters never
    met, since the lesson writes する and the polite sentence says し."""
    out = []
    for i in range(len(tokens) - 2):
        o, stem, suru = tokens[i], tokens[i + 1], tokens[i + 2]
        # (and with いたす, the humbler する: お送りいたします, plan 272)
        if o.pos != "prefix" or o.lemma != "御" or suru.lemma not in ("為る", "致す"):
            continue
        if ((stem.pos == "verb" and stem.cform.startswith("連用形")) or (o.surface == "ご" and stem.pos == "noun")
                # お運びします: a verb's stem the tagger files as a noun,
                # ending in the stem's kana (plan 193)
                or (o.surface == "お" and stem.pos == "noun" and stem.surface[-1:] in _STEM_ENDINGS)):
            out.append(((o.start, o.end), (suru.start, suru.end)))
    return out


def _honorific_nare_spans(tokens):
    """お〜になる said twice over, お休みになられる (plan 272): the れる of
    なられる is the honorific's too, never a passive -- お, the stem, に,
    なら and れ."""
    out = []
    for i in range(len(tokens) - 4):
        o, stem, ni, nara, re = tokens[i:i + 5]
        if (o.pos == "prefix" and o.surface in ("お", "ご") and stem.pos in ("verb", "noun")
                and ni.surface == "に" and nara.surface == "なら" and nara.lemma == "成る"
                and re.pos == "auxiliary" and re.lemma_reading in _PASSIVE):
            out.append(((o.start, o.end), (ni.start, re.end)))
    return out


def _try_to_spans(tokens):
    """〜ようとする after a 五段 verb, whose volitional writes no よう:
    乗ろうとした, 帰ろうとする -- the volitional, と, then する; and with a
    は or a も between, which the letters do not cross (plan 272):
    退職しようとはしなかった, 聞こうともしない."""
    out = []
    for i in range(len(tokens)):
        vol = _volitional_at(tokens, i)
        if vol is None or vol[1] + 2 >= len(tokens):
            continue
        to, suru = tokens[vol[1] + 1], tokens[vol[1] + 2]
        if suru.pos == "particle" and suru.surface in ("は", "も") and vol[1] + 3 < len(tokens):
            suru = tokens[vol[1] + 3]
        if to.surface == "と" and to.pos == "particle" and suru.lemma == "為る" and suru.pos == "verb":
            out.append((vol[0], suru.end))
    return out


def _mean_to_spans(tokens):
    """〜ようと思う after a 五段 verb, whose volitional writes no よう
    (plan 193): 帰ろうと思う, 習おうと思います -- the volitional, と, then
    思う in any form."""
    out = []
    for i in range(len(tokens)):
        if tokens[i].pos == "auxiliary" and tokens[i].lemma in ("だ", "です"):
            continue                    # (寒いだろうと思って: the copula's guess, no will, plan 306)
        vol = _volitional_at(tokens, i)
        if vol is None or vol[1] + 2 >= len(tokens):
            continue
        to, omou = tokens[vol[1] + 1], tokens[vol[1] + 2]
        if to.surface == "と" and to.pos == "particle" and omou.lemma == "思う" and omou.pos == "verb":
            out.append((vol[0], omou.end))
    return out


def _throughout_spans(tokens):
    """〜中 read じゅう where the tokenizer has made one word of its
    numeral's counter and 中 (plan 193): 一|日中, 一|年中, 一|晩中 --
    the 中 of 一日中, "all day long"."""
    return [(t.end - 1, t.end) for i, t in enumerate(tokens)
            if t.surface in ("日中", "年中", "晩中") and i > 0 and tokens[i - 1].surface == "一"]


def _without_spans(tokens):
    """〜ずに written without its に (plan 272): 休まず営業いたします, 飲まず
    食わず -- ず right before the verb it goes without, or before a する-
    noun and its する. Never before a comma (雨にも負けず、), where ず
    closes a clause of its own."""
    from study.card_lookup import _VOCAB_BY_LEMMA
    out = []
    for i in range(1, len(tokens) - 1):
        t, nxt = tokens[i], tokens[i + 1]
        if not (t.pos == "auxiliary" and t.lemma == "ず" and t.surface == "ず" and nxt.start == t.end):
            continue
        if tokens[i - 1].surface + "ず" in _VOCAB_BY_LEMMA:
            continue                       # 思わず, 残らず, 絶えず: the deck's adverbs
        after = tokens[i + 2] if i + 2 < len(tokens) else None
        if nxt.pos == "verb" or (nxt.pos == "noun" and after is not None and after.lemma in ("為る", "致す")):
            out.append((t.start, t.end))
    return out


# What may stand between a subject's が and what is said of it without
# leaving the point (plan 272): 神社がたくさんあります, 歌がとても上手,
# 辛い食べ物があまり好きじゃない.
_BETWEEN_GA = frozenset({"たくさん", "沢山", "いっぱい", "少し", "すこし", "ちょっと", "とても", "あまり", "よく",
                         "全然", "ぜんぜん", "すごく", "本当に", "ほんとうに", "一番", "いちばん", "まだ", "全く",
                         "まったく", "もう", "大変", "たいへん", "なかなか", "かなり", "結構", "けっこう", "もっと",
                         "少々", "まあまあ", "わりと", "割と", "ずっと", "大分", "だいぶ", "ほとんど", "めっちゃ",
                         "初めて", "はじめて", "やっと", "ようやく", "すぐ"})
# The nouns whose が + ある is a point of its own (〜ことがある) or a need,
# no thing that is there.
_NOT_THERE = frozenset({"こと", "事", "はず", "筈", "わけ", "訳", "必要", "ため", "為", "もの", "物", "気", "おそれ",
                        "恐れ", "可能", "可能性", "つもり", "予定"})
_GA_PREDICATES = {"好き": "〜が好きです", "大好き": "〜が好きです", "嫌い": "〜がきらいです", "きらい": "〜がきらいです",
                  "大嫌い": "〜がきらいです", "上手": "〜が上手です／下手です", "下手": "〜が上手です／下手です",
                  "分かる": "〜が分かります", "わかる": "〜が分かります", "解る": "〜が分かります"}


def _not_there(tokens, k: int) -> bool:
    """Whether tokens[k], before が + ある, is one of `_NOT_THERE` -- but
    こと after what is said of it is a thing that happened, there:
    大変なことがありました, 楽しいことがあった (plan 272)."""
    noun = tokens[k]
    if noun.surface not in _NOT_THERE:
        return False
    return not (noun.surface in ("こと", "事") and k >= 1 and (
        tokens[k - 1].pos == "adjective" or (tokens[k - 1].pos == "auxiliary" and tokens[k - 1].lemma == "だ")))


def _after_ga(tokens, i: int) -> int:
    """The index of the first word after the が at tokens[i], past the
    adverbs and the amount (三つ, 二人) that leave it a subject's."""
    k = i + 1
    while k < len(tokens) and (tokens[k].surface in _BETWEEN_GA or (
            tokens[k].pos in ("noun", "suffix") and (_is_numeral(tokens[k]) or tokens[k].counter))
            or (tokens[k].pos == "suffix" and k > i + 1 and _is_numeral(tokens[k - 1]))):
        k += 1
    return k


def _that_said_spans(tokens):
    """〜といっても opening a sentence, "that said", before its comma
    (plan 314): 冷蔵庫と洗濯機とベッドです。といっても、全部小さめです --
    the lessons write it after a clause only. Never 〜といっても過言では
    ない's, which follows a clause."""
    out = []
    for i in range(len(tokens) - 4):
        to, said, te, mo, comma = tokens[i:i + 5]
        if not (to.surface == "と" and to.pos == "particle" and said.lemma in ("言う", "いう") and te.surface == "て"
                and mo.surface == "も" and comma.surface in _COMMAS):
            continue
        if i == 0 or (tokens[i - 1].pos == "symbol" and tokens[i - 1].surface in _SENTENCE_ENDS):
            out.append((to.start, mo.end))
    return out


def _needed(word: str) -> bool:
    from study.card_lookup import needed
    return needed(word)


def _never_done_spans(tokens):
    """〜ことがある in its plain negative, which no lesson writes (plan
    314): 嘘をついたことがない, 行ったことはない, 見たこともない -- "have
    never done". ない is no form of ある to the tokenizer, and the lesson's
    negative is 見たことがありません. Before a noun its が is の (誰にも話
    したことのない思い出, plan 348)."""
    out = []
    for i, t in enumerate(tokens):
        if not (t.surface in ("こと", "事") and t.pos == "noun" and i >= 1 and tokens[i - 1].lemma == "た"
                and tokens[i - 1].pos == "auxiliary" and i + 2 < len(tokens)):
            continue
        if i >= 2 and tokens[i - 2].lemma in ("越す", "超す", "こす"):
            continue                   # (早いに越したことはない: "nothing beats", 〜に越したことはない)
        particle, nai = tokens[i + 1], tokens[i + 2]
        if particle.pos == "particle" and particle.surface in ("が", "は", "も", "の") \
                and nai.lemma in ("無い", "ない") and nai.pos == "adjective":
            out.append((t.start, nai.end))
    return out


def _existence_spans(tokens):
    """〜があります／います in every form, and with what its lesson does
    not show between (plan 272): テストがある, 神社がたくさんあります,
    郵便局はありますか -- the は of a question or a negative asks whether
    the thing is there. Never 〜ことがある's が, a need (必要がある), the
    copula's である, or いる after て (〜ている)."""
    out = []
    for i, t in enumerate(tokens):
        if i == 0 or t.pos != "particle" or t.conjunctive or t.surface not in ("が", "は", "も"):
            continue
        noun = tokens[i - 1]
        if _not_there(tokens, i - 1) or not (
                noun.pos in ("noun", "pronoun", "suffix") or (noun.surface == "の" and noun.pos == "particle")):
            continue
        k = _after_ga(tokens, i)
        if k >= len(tokens):
            continue
        verb = tokens[k]
        # (Never おる, which the lesson does not teach and UniDic finds in
        # 荷がおりました, "a load off": 下りる. Nor ある after よく, the
        # adjective's negative: かたちもよくありません, "is not good".)
        if verb.pos != "verb" or verb.lemma not in ("有る", "ある", "居る", "いる") or verb.surface.startswith("お") \
                or any(u.surface == "よく" for u in tokens[i + 1:k]):
            continue
        # (お金がいる, 時間がいる: 要る, "to need", the breakdown's card --
        # no "there is", plan 314)
        if verb.lemma in ("居る", "いる") and verb.surface.startswith("い") and _needed(noun.surface):
            continue
        if t.surface != "が":
            # (はある, もいる: only where it asks or denies -- 本はありますか,
            # 誰もいない; 本もある is "there is a book too", and other points'.)
            rest = [u for u in tokens[k + 1:k + 4]]
            if not any(u.surface in ("か", "ません", "ない", "ず", "ぬ", "ん") or u.lemma in ("ない", "ず")
                       for u in rest):
                continue
        # (...through its polite ending, which the letters also read:
        # 学生が十二人います is one hit, no second on います.)
        end = verb.end
        if k + 1 < len(tokens) and tokens[k + 1].pos == "auxiliary" and tokens[k + 1].lemma == "ます":
            end = tokens[k + 1].end
        out.append(((t.start, t.end), (verb.start, end)))
    return out


# The question words whose も + a negative says "nothing, nobody,
# nowhere" (plan 272) -- never いつ, whose いつも is "always".
_NOBODY = frozenset({"何", "なに", "なん", "誰", "だれ", "どこ", "どれ", "どちら", "どっち"})


def _nothing_spans(tokens):
    """何も／誰も〜ない where its steps put more than its letters: a
    direction particle before も (どこへも行きません, 誰にも言わない, 何
    にも), any question word, and one written in kana (なにもない) -- the
    question word and its も, then the negative closing the clause."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface not in _NOBODY or t.pos not in ("pronoun", "noun"):
            continue
        k = i + 1
        # (Never で: 何でも, 誰でも are "anything, anyone", 何でもない "it's
        # nothing" -- 何でも／誰でも's; nor と, whose 何とも is a word of its
        # own, "(not) at all".)
        if k < len(tokens) and tokens[k].pos == "particle" and tokens[k].surface in ("へ", "に", "から"):
            k += 1
        if k >= len(tokens) or tokens[k].surface != "も" or tokens[k].pos != "particle":
            continue
        if k + 1 < len(tokens) and tokens[k + 1].surface in ("まして", "増して"):
            continue                   # (誰にもまして: 〜にもまして, "more than anyone", plan 306)
        if k == i + 1 and t.surface in ("何", "誰"):
            continue                   # (side by side in kanji, the letters' to read)
        neg = None
        for j, u in enumerate(tokens[k + 1:], k + 1):
            if u.pos == "symbol" or (u.pos == "particle" and u.conjunctive and u.surface not in ("て", "で")):
                break
            if u.surface in ("何", "誰") and j + 1 < len(tokens) and tokens[j + 1].surface == "も":
                break                  # (だれも何も言わない: the negative is 何も's, which the letters read)
            if u.lemma in ("無い", "ない", "ず", "ぬ") and u.pos in ("adjective", "auxiliary"):
                neg = u
                break
        if neg is not None:
            out.append(((t.start, tokens[k].end), (neg.start, neg.end)))
    return out


def _rather_than_spans(tokens):
    """〜より〜のほうが where the winner is a clause, whose ほう takes no
    の (plan 272): タクシーより電車で行ったほうが早い."""
    out = []
    for i, t in enumerate(tokens):
        if t.pos != "particle" or t.surface != "より":
            continue
        for k in range(i + 1, len(tokens) - 1):
            u = tokens[k]
            if u.pos == "symbol" and u.surface in "。！？!?":
                break
            if u.surface in ("ほう", "方") and u.pos == "noun" and tokens[k + 1].surface == "が" \
                    and tokens[k - 1].pos in ("verb", "auxiliary"):
                out.append(((t.start, t.end), (u.start, tokens[k + 1].end)))
                break
    return out


def _quoted_said_spans(tokens):
    """〜と言います with words between the quote's と and 言う (plan 272):
    「もう戻らないつもりなのね」と、母は…背中に向かって言った. Only a と
    after a closing quote, and the first 言う after it in the sentence."""
    out = []
    for i, t in enumerate(tokens):
        if i == 0 or t.surface != "と" or t.pos != "particle" or tokens[i - 1].surface not in ("」", "』"):
            continue
        if i + 1 < len(tokens) and tokens[i + 1].lemma in ("言う", "云う"):
            continue                   # (「…」と言った, the letters'; 「徹夜」というのは, 〜というのは's)
        for u in tokens[i + 2:]:
            if u.pos == "symbol" and u.surface in "。！？!?「『":
                break
            if u.pos == "verb" and u.lemma in ("言う", "云う"):
                out.append(((t.start, t.end), (u.start, u.end)))
                break
    return out


def _tte_said_spans(tokens):
    """〜と言います said short, its と said って (plan 348): 来ないって言って
    た, 田中って言いました -- the quote's って before 言う in a form that
    says it was said. Never before a noun or の, 〜という's and 〜という
    のは's (猫っていう名前), nor 言える's いえ (っていえば), nor ても, 〜と
    いっても's."""
    out = []
    for i in range(1, len(tokens) - 1):
        t, say = tokens[i], tokens[i + 1]
        if not (t.surface == "って" and t.pos == "particle" and tokens[i - 1].pos != "symbol"
                and say.pos == "verb" and say.lemma in ("言う", "云う") and say.start == t.end):
            continue
        if say.surface[:2] in ("いえ", "言え"):
            continue
        after = tokens[i + 2] if i + 2 < len(tokens) else None
        if after is not None and after.conjunctive and after.surface in ("て", "で") and i + 3 < len(tokens) \
                and tokens[i + 3].surface == "も":
            continue                   # (食べ放題って言っても: 〜といっても's "even if one says")
        if say.cform.startswith(("連用形", "未然形")) or after is None or (
                after.pos == "symbol" and after.surface in _UTTERANCE_ENDS) or (
                after.pos == "particle" and after.surface in _SOFTENERS):
            out.append(((t.start, t.end), (say.start, say.end)))
    return out


def _because_of_spans(tokens):
    """〜ために said without its に, as a notice writes a cause (plan 272):
    工事のため、通行止めとなります. Only ため before a comma, after a noun's
    の or a verb; never ための (for whom) or ためだ."""
    out = []
    for i in range(1, len(tokens) - 1):
        t, prev, nxt = tokens[i], tokens[i - 1], tokens[i + 1]
        if t.surface != "ため" or t.pos != "noun" or nxt.surface not in ("、", "，"):
            continue
        if (prev.surface == "の" and prev.pos == "particle" and i >= 2 and tokens[i - 2].pos in ("noun", "suffix")) \
                or prev.pos in ("verb", "adjective") or (prev.pos == "auxiliary" and prev.lemma in ("た", "ない")) \
                or (prev.surface == "な" and prev.pos == "auxiliary"):
            # (不安定なため、, 寒いため、: a な-adjective's な, an adjective,
            # plan 272)
            out.append((prev.start if prev.surface == "の" else t.start, t.end))
    return out


def _until_spans(tokens):
    """から〜にかけて with its から left unsaid (plan 272): 今夜遅くにかけて,
    "(from now) until late tonight", 週末にかけて -- a time and にかけて,
    the から of now understood. Never かける "to hang" or "to call" (壁に
    かけて, 電話をかけて): only after a word of time."""
    out = []
    for i in range(1, len(tokens) - 2):
        ni, kake, te = tokens[i], tokens[i + 1], tokens[i + 2]
        if not (ni.surface == "に" and ni.pos == "particle" and kake.lemma in ("掛ける", "かける")
                and kake.surface == "かけ" and te.surface == "て" and te.conjunctive):
            continue
        if any(u.surface == "から" and u.pos == "particle" for u in tokens[max(0, i - 6):i]):
            continue                    # (the letters' own: 夜から朝にかけて)
        when = tokens[i - 1]
        if when.lemma in _TIMES_UNTIL or when.surface in _TIMES_UNTIL or when.surface.endswith(("末", "日", "月", "年", "頃", "ごろ")) \
                or (when.pos == "adjective" and when.surface in ("遅く", "おそく", "早く", "はやく")):
            out.append((ni.start, te.end))
    return out


# The words of time an unspoken から runs on to (_until_spans, plan 272).
_TIMES_UNTIL = frozenset({"朝", "昼", "夕方", "夜", "夜中", "深夜", "明け方", "未明", "午前", "午後", "今夜", "今晩",
                          "明日", "あした", "あす", "週末", "来週", "今週", "月末", "年末", "年明け", "明朝", "夕刻",
                          "昼過ぎ", "昼前", "夜遅く", "夜半", "週明け", "連休", "春", "夏", "秋", "冬", "今後",
                          "遅く", "おそく"})


# What a noun + で gives as a cause, as 〜で（理由）'s steps list them
# (plan 272): the weather, an illness, an accident, an event -- 雨で学校
# は休みになりました, 事故の影響で遅れている. Never a means or a place.
_CAUSES = frozenset({"雨", "あめ", "雪", "ゆき", "風", "かぜ", "風邪", "台風", "嵐", "あらし", "地震", "火事", "事故",
                     "渋滞", "停電", "故障", "病気", "びょうき", "けが", "怪我", "熱", "ねつ", "影響", "大雪", "大雨",
                     "雷", "霧", "洪水", "寝坊", "工事", "混雑", "人身事故", "震災", "災害", "不況", "インフル",
                     "インフルエンザ", "頭痛", "腹痛", "暑さ", "寒さ", "忙しさ", "疲れ", "強風", "濃霧", "豪雨",
                     "あつさ", "さむさ", "いそがしさ", "つかれ", "痛さ", "いたさ", "眠さ", "ねむさ",
                     "大雨", "落雷", "倒木", "トラブル", "障害", "火災", "津波", "噴火", "猛暑", "寒波", "風雨",
                     # (plan 272: the everyday ones, 花粉で目がかゆい)
                     "花粉", "花粉症", "残業", "寝不足", "睡眠不足", "運動不足", "コロナ", "二日酔い", "時差ぼけ",
                     "夜更かし", "飲み過ぎ", "食べ過ぎ", "疲労", "過労", "ストレス", "騒音", "煙", "けむり",
                     "人込み", "人混み", "満員", "大雪", "日焼け", "やけど", "火傷", "虫歯", "骨折", "感染"})
# What one makes of a thing, or does in it, whose で is the material or
# the setting -- never the cause (plan 272): 雪で遊んだ, 雪で雪だるまを作った.
_MADE_WITH = frozenset({"作る", "遊ぶ", "描く", "書く", "洗う", "冷やす", "固める", "包む", "埋める", "拭く", "流す",
                        "滑る", "楽しむ", "戦う", "投げる", "当てる", "飾る", "覆う", "塗る", "建てる", "はしゃぐ"})


def _reason_de_spans(tokens):
    """〜で（理由）: a noun of cause and its で, the result after it
    (plan 272): 雨で学校は休みになりました, 嵐で橋が落ちた, 事故の影響で.
    しごとで counts before what it makes one (いそがしい, 疲れた); never
    では, でも or a で whose noun is a means or a place."""
    out = []
    for i in range(1, len(tokens) - 1):
        t, noun, nxt = tokens[i], tokens[i - 1], tokens[i + 1]
        # (UniDic reads the copula in しごとで as often as the particle)
        if t.surface != "で" or not (t.pos == "particle" or (t.pos == "auxiliary" and t.lemma == "だ")) \
                or nxt.surface in ("は", "も") or nxt.lemma in ("有る", "ある", "御座る", "ござる"):
            continue
        # (an adjective's 〜さ, cut in two: あつ + さ)
        # (...or a compound cut in two: 寝 + 不足, 二日 + 酔い)
        made = {"".join(u.surface for u in tokens[k:i]) for k in (i - 2, i - 3)
                if k >= 0 and all(tokens[j].end == tokens[j + 1].start for j in range(k, i - 1))}
        cause = noun.lemma in _CAUSES or noun.surface in _CAUSES or bool(made & _CAUSES)
        busy = noun.surface in ("仕事", "しごと", "用事", "ようじ") and (any(
            u.pos == "adjective" for u in tokens[i + 1:i + 4]) or (
            # (母はしごとでいませんでした: away for it, plan 306)
            nxt.lemma in ("居る", "いる", "おる") and i + 2 < len(tokens)
            and (tokens[i + 2].lemma in ("無い", "ない") or tokens[i + 2].surface.startswith("ませ"))))
        # (私事で恐縮ですが: what one is sorry for, then the sorrow -- and
        # 突然で申し訳ございません, an adverb's word as much, plan 314)
        sorry = (nxt.surface == "恐縮" or (nxt.surface.startswith(("申し訳", "もうしわけ", "すみ", "ごめん"))
                                           and not noun.adjectival)) \
            and noun.surface not in ("電話", "メール", "手紙")
        verb = next((u for u in tokens[i + 1:] if u.pos == "verb" or u.pos == "symbol"), None)
        if cause and verb is not None and verb.pos == "verb" and verb.lemma in _MADE_WITH:
            continue
        if ((cause or busy or sorry) and noun.pos in ("noun", "suffix")) or (sorry and noun.pos == "adverb"):
            out.append((t.start, t.end))
    return out


def _ga_predicate_spans(tokens):
    """〜が好きです, 〜がきらいです, 〜が上手です／下手です and 〜が分かります
    with a word between the が and its predicate, which the letters never
    meet (plan 272): 歌がとても上手です, 食べ物があまり好きじゃありません,
    流れがよくわかりません."""
    out = []
    for i, t in enumerate(tokens):
        if i == 0 or t.pos != "particle" or t.conjunctive or t.surface != "が":
            continue
        noun = tokens[i - 1]
        if not (noun.pos in ("noun", "pronoun", "suffix") or (noun.surface == "の" and noun.pos == "particle")):
            continue
        k = _after_ga(tokens, i)
        if k >= len(tokens):
            continue
        word = tokens[k]
        pattern = _GA_PREDICATES.get(word.surface) or _GA_PREDICATES.get(word.lemma)
        if pattern is None or (k == i + 1 and word.surface[:2] in pattern):
            continue                   # (side by side as the point is spelled, the letters' to read --
            #                            not 嫌い in kanji, 野菜が嫌い, plan 272)
        out.append((pattern, ((t.start, t.end), (word.start, word.end))))
    return out


def _ask_for_spans(tokens):
    """〜をください with how many between (plan 272): みかんを一袋ください,
    りんごを三つください."""
    out = []
    for i, t in enumerate(tokens):
        if t.surface != "を" or t.pos != "particle":
            continue
        k = i + 1
        while k < len(tokens) and tokens[k].pos in ("noun", "suffix") and (
                _is_numeral(tokens[k]) or tokens[k].counter or (k > i + 1 and _is_numeral(tokens[k - 1]))):
            k += 1
        if k > i + 1 and k < len(tokens) and tokens[k].surface == "ください":
            out.append(((t.start, t.end), (tokens[k].start, tokens[k].end)))
        # (...or to whom: 娘さんを僕にください, plan 272)
        if i + 3 < len(tokens) and tokens[i + 1].pos in ("noun", "pronoun") and tokens[i + 2].surface == "に" \
                and tokens[i + 2].pos == "particle" and tokens[i + 3].surface == "ください":
            out.append(((t.start, t.end), (tokens[i + 3].start, tokens[i + 3].end)))
    return out


def _ga_predicate_for(pattern: str, tokens):
    return [span for p, span in _ga_predicate_spans(tokens) if p == pattern]


def _humble_verb_spans(tokens):
    """もうす and まいる written in kanji, by the verb they are (plan 272):
    申しております, 田中と申します, すぐに参ります -- never 申し訳 or
    申し込む, words of their own."""
    return [(t.start, t.end) for t in tokens if t.pos == "verb" and t.lemma in ("申す", "参る")]


def _humble_itasu_spans(tokens):
    """いたす after ご + a する-noun or お + a verb's stem, the humble form
    at its most polite (plan 193): ご案内いたします, お持ちいたします."""
    out = []
    for i in range(2, len(tokens)):
        t, stem, o = tokens[i], tokens[i - 1], tokens[i - 2]
        if (t.lemma == "致す" and t.pos == "verb" and o.pos == "prefix" and o.lemma == "御"
                and (stem.pos == "noun" or (stem.pos == "verb" and stem.cform.startswith("連用形")))):
            out.append((t.start, t.end))
    return out


def _n_before(tokens, k: int):
    """Where the classical negative ん of 〜んばかり begins, when it ends
    tokens[k], or None (plan 193): the tokenizer reads 言わん as 言わ +
    ん, but 割れん and 下げん as one verb in its 撥音便, and 泣き出さん as
    泣き + 出 + さん."""
    if k < 0:
        return None
    t = tokens[k]
    if t.surface == "ん" and t.pos == "auxiliary":
        return t.start
    if t.pos == "verb" and t.surface.endswith("ん") and "撥音" in t.cform:
        return t.end - 1
    if t.surface == "さん" and t.pos == "suffix" and k > 0 and tokens[k - 1].surface == "出":
        return t.end - 1
    return None


def _nbakari_spans(tokens):
    """〜んばかりに and its attributive 〜んばかりの: as if about to (plan
    193)."""
    out = []
    for k in range(1, len(tokens) - 1):
        b = tokens[k]
        if b.surface != "ばかり":
            continue
        n = _n_before(tokens, k - 1)
        nxt = tokens[k + 1]
        if n is not None and nxt.surface in ("に", "の"):
            out.append((n, nxt.end if nxt.surface == "に" else b.end))
    return out


def _ppoi_spans(tokens):
    """〜っぽい the tokenizer has made one adjective of (plan 193): 安っぽい,
    keyed on the whole word, as a compound noun is (やりがい); and the
    suffix it cuts off a noun or a stem, in any of its forms (plan 272):
    水っぽくて, 忘れっぽかった."""
    return [(t.start, t.end) for i, t in enumerate(tokens)
            if (t.pos == "adjective" and len(t.lemma) > 3 and t.lemma.endswith("っぽい"))
            or (t.pos == "suffix" and t.lemma in ("ぽい", "っぽい") and t.surface.startswith("っぽ") and i > 0
                and tokens[i - 1].end == t.start)]


def _zukume_spans(tokens):
    """〜ずくめ after a word the tokenizer calls an adverb (plan 193):
    初めてずくめ, 結構ずくめ -- ずくめ is 尽くめ, no other word."""
    return [(t.start, t.end) for i, t in enumerate(tokens)
            if t.lemma == "尽くめ" and i > 0 and tokens[i - 1].pos in ("adverb", "noun", "other")]


def _temae_spans(tokens):
    """〜手前 after ている (plan 193): 厳しく言っている手前, "having said so
    myself" -- the lesson shows た and の; ている is the same face to keep."""
    return [(t.start, t.end) for i, t in enumerate(tokens)
            if t.lemma == "手前" and i >= 2 and tokens[i - 1].lemma == "居る" and tokens[i - 2].surface in ("て", "で")]


def _dokoro_spans(tokens):
    """〜どころではない where the tokenizer reads どころ as the noun 所
    (plan 193): 店を開けるどころではない, 寝るどころではない."""
    out = []
    for k in range(1, len(tokens) - 2):
        t = tokens[k]
        if t.surface != "どころ" or tokens[k - 1].pos not in ("verb", "noun"):
            continue
        j = k + 1
        if tokens[j].surface == "では" or tokens[j].surface == "じゃ":
            j += 1
        elif tokens[j].surface == "で" and j + 1 < len(tokens) and tokens[j + 1].surface == "は":
            j += 2
        else:
            continue
        if j < len(tokens) and tokens[j].lemma in ("無い", "ない"):
            out.append((t.start, tokens[j].end))
    return out


def _negative_after(tokens, k: int):
    """The index of the first negative after tokens[k] in its sentence --
    ない, なかっ, or ません's ん -- or None."""
    for j in range(k + 1, len(tokens)):
        u = tokens[j]
        if u.pos == "symbol" and u.surface in _UTTERANCE_ENDS:
            return None
        if u.lemma in ("ない", "無い") or (u.lemma == "ず" and j >= 1 and tokens[j - 1].lemma == "ます"):
            return j
    return None


def _no_way_spans(tokens):
    """〜ようがない where the tokenizer reads the stem and よう as
    something else: as a volitional (かけようがない -- かけ + よう, a stem
    and the noun "way", spelled like the volitional of かける) or as the
    noun 仕様 (しようがない, which its lesson names)."""
    out = []
    for i in range(len(tokens) - 2):
        t = tokens[i]
        vol = _volitional_at(tokens, i)
        if vol is not None and t.surface.endswith("よう") or vol is not None and vol[1] > i:
            start, i = vol                       # かけよう, 直し + よう
        elif t.lemma == "仕様" and t.surface == "しよう":
            start = t.start                       # one word to the tokenizer, and the key on all of it
        else:
            continue
        ga = tokens[i + 1] if i + 1 < len(tokens) else None
        if ga is None or ga.surface != "が" or ga.pos != "particle" or i + 2 >= len(tokens):
            continue
        neg = i + 2
        if tokens[neg].lemma in ("ない", "無い"):
            out.append((start, tokens[neg].end))
        elif (tokens[neg].lemma in ("有る", "ある") and neg + 2 < len(tokens) and tokens[neg + 1].lemma == "ます"
              and tokens[neg + 2].lemma == "ず"):
            out.append((start, tokens[neg + 2].end))        # ありません
    return out


def _unable_spans(tokens):
    """〜ようにも〜ない: a volitional, にも, and the negative that follows
    in its sentence -- 帰ろうにも帰れない, 出かけようにも出かけられない,
    電話をかけようにも番号がわからない. The tokenizer reads the volitional
    as one word, so the letters よう were never a word of their own."""
    out = []
    for i in range(len(tokens)):
        vol = _volitional_at(tokens, i)
        if vol is None or vol[1] + 2 >= len(tokens):
            continue
        ni, mo = tokens[vol[1] + 1], tokens[vol[1] + 2]
        if not (ni.surface == "に" and mo.surface == "も" and mo.pos == "particle"):
            continue
        k = _negative_after(tokens, vol[1] + 2)
        if k is not None:
            neg = tokens[k - 1] if tokens[k].lemma == "ず" else tokens[k]
            out.append(((vol[0], mo.end), (neg.start, tokens[k].end)))
    return out


def _either_way_spans(tokens):
    """〜ようが〜まいが (and its lesson's ようと〜まいと): a volitional and
    が, then a verb, まい and the same particle -- 降ろうが降るまいが,
    来ようが来るまいが, 信じようが信じまいが."""
    out = []
    for i in range(len(tokens)):
        vol = _volitional_at(tokens, i)
        if vol is None or vol[1] + 1 >= len(tokens):
            continue
        p = tokens[vol[1] + 1]
        if not (p.pos == "particle" and p.surface in ("が", "と")):
            continue
        for j in range(vol[1] + 2, len(tokens) - 1):
            u = tokens[j]
            if u.pos == "symbol":
                break
            if tokens[j + 1].surface != p.surface:
                continue
            if u.lemma == "まい" and u.pos == "auxiliary":
                out.append(((vol[0], p.end), (u.start, tokens[j + 1].end)))
                break
            if u.lemma == "仕舞い" and u.surface == "しまい":
                out.append(((vol[0], p.end), (u.start, tokens[j + 1].end)))       # しようがしまいが
                break
    return out


def _aimatte_spans(tokens):
    """〜と相まって where the tokenizer cuts 相まって into 相 + 待って, and
    with both things named before it: 景色と音楽が相まって (A と B が
    相まって), the と then the verb."""
    out = []
    for i in range(1, len(tokens) - 1):
        a, v = tokens[i], tokens[i + 1]
        if not ((a.surface == "相" and v.lemma == "待つ" and v.surface == "まっ") or v.lemma in ("相俟つ", "相まつ")):
            continue
        if v.lemma in ("相俟つ", "相まつ"):
            a = v
        te = tokens[tokens.index(v) + 1] if tokens.index(v) + 1 < len(tokens) else None
        if te is None or te.surface != "て":
            continue
        for j in range(tokens.index(a) - 1, -1, -1):
            u = tokens[j]
            if u.pos == "symbol":
                break
            if u.surface == "と" and u.pos == "particle":
                pieces = ((u.start, te.end),) if u.end == a.start else ((u.start, u.end), (a.start, te.end))
                out.append(pieces)
                break
    return out


def _if_only_spans(tokens):
    """〜ものを, "if only…": もの and を closing their clause on a past or
    a いい, with a ば before them in the sentence -- 言ってくれれば
    よかったものを, 早く寝ればいいものを、 -- as every one of its lessons
    has it. もの + を taking a verb is the thing and its object
    (食べるものを買った), never this."""
    out = []
    for i in range(1, len(tokens) - 1):
        mono, wo = tokens[i], tokens[i + 1]
        if mono.lemma not in ("物", "もの") or wo.surface != "を" or wo.pos != "particle":
            continue
        after = tokens[i + 2] if i + 2 < len(tokens) else None
        if after is not None and not (after.pos == "symbol" and (after.surface in _UTTERANCE_ENDS
                                                                 or after.surface in _COMMAS or after.surface in "…‥")):
            continue
        prev = tokens[i - 1]
        if not (prev.lemma == "た" or prev.lemma in ("良い", "いい", "よい")):
            continue
        if any(u.pos == "particle" and u.surface == "ば" for u in _sentence_tokens_before(tokens, mono.start)):
            out.append((mono.start, wo.end))
    return out


def _short_causative_spans(tokens):
    """The causative's せ where the tokenizer reads a 五段 verb + せる as a
    verb of its own in the imperative (遊ばせました is 遊ばす's 命令形 to
    it): an imperative never takes ます or た, so it is the causative stem."""
    out = []
    for i, t in enumerate(tokens[:-1]):
        nxt = tokens[i + 1]
        if (t.pos == "verb" and t.cform.startswith("命令形") and t.surface.endswith("せ")
                and t.ctype.startswith("五段-サ行") and len(t.lemma) >= 2 and t.lemma[-2] in _A_ROW
                and nxt.pos == "auxiliary" and nxt.lemma in ("ます", "た", "ない")):
            out.append((t.end - 1, t.end))
    return out


_A_ROW = frozenset("あかがさざただなはばぱまやらわ")


def _because_ga_yue_spans(tokens):
    """〜ゆえに written with its が (plan 314): 愛するがゆえに, 規模が小さいが
    ゆえに -- a plain clause, が, then ゆえ (に, の). The letter pass finds
    ゆえに and left the が between, which is no subject's, saying nothing;
    the subject's own が (規模が) is the clause's."""
    out = []
    for i in range(1, len(tokens) - 1):
        t, prev, nxt = tokens[i], tokens[i - 1], tokens[i + 1]
        if t.surface != "が" or t.pos != "particle" or nxt.lemma != "故" or nxt.surface not in ("ゆえ", "故"):
            continue
        if not (prev.pos in ("verb", "adjective", "auxiliary") or (prev.pos == "suffix" and bool(prev.ctype))):
            continue
        end = tokens[i + 2].end if i + 2 < len(tokens) and tokens[i + 2].surface in ("に", "の") else nxt.end
        out.append((t.start, end))
    return out


def _even_de_spans(pattern: str, tokens):
    """〜すら and 〜さえ with the で before them (plan 314): 子どもですら,
    専門家でさえ, "even a child, even an expert" -- the copula's で, which
    UniDic files apart; the letter pass lit すら and left the で saying
    nothing, and never found 〜さえ at all after it."""
    word = pattern.lstrip("〜")
    out = []
    for i in range(1, len(tokens) - 1):
        t, nxt, prev = tokens[i], tokens[i + 1], tokens[i - 1]
        if t.surface != "で" or nxt.surface != word or nxt.pos != "particle":
            continue
        if not (t.pos == "particle" or (t.pos == "auxiliary" and t.lemma == "だ")):
            continue
        if i + 2 < len(tokens) and tokens[i + 2].lemma in ("有る", "ある"):
            continue                    # (奇妙ですらある: である, the copula written out, its すら inside)
        if prev.pos in ("noun", "pronoun", "suffix") or (prev.pos == "other" and any(map(_is_kanji_char, prev.surface))):
            out.append((t.start, nxt.end))
    return out


# The amounts 〜でも says "even" of (_even_demo_spans): 少しでも, "even a
# little".
_EVEN_AMOUNTS = frozenset({"少し", "すこし", "ちょっと", "少々", "多少", "わずか", "僅か", "一瞬", "一刻"})


def _even_demo_spans(tokens):
    """〜でも on an amount or on a time said with its particle (plan 314):
    少しでも, "even a little"; すぐにでも, 明日にでも, "(even) right away,
    tomorrow or so" -- 〜でも's "even" and "or so" (子どもでも読めます, お水で
    も飲みませんか) on words that are no noun to the tokenizer, where で and
    も said nothing. Never 誰にでも, 何でも／誰でも's, nor the copula's
    でもない／でもある."""
    out = []
    for i in range(1, len(tokens) - 1):
        t, nxt, prev = tokens[i], tokens[i + 1], tokens[i - 1]
        if t.surface != "で" or nxt.surface != "も" or nxt.pos != "particle":
            continue
        if not (t.pos == "particle" or (t.pos == "auxiliary" and t.lemma == "だ")):
            continue
        amount = prev.pos == "adverb" and prev.surface in _EVEN_AMOUNTS
        timed = (prev.pos == "particle" and prev.surface in ("に", "から", "まで") and i >= 2
                 and tokens[i - 2].pos in ("noun", "adverb", "suffix"))
        if not (amount or timed):
            continue
        after = tokens[i + 2] if i + 2 < len(tokens) else None
        if after is not None and after.lemma in ("無い", "ない", "有る", "ある") and after.pos in ("adjective", "auxiliary",
                                                                                         "verb"):
            continue
        out.append((t.start, nxt.end))
    return out


def _not_certain_none_spans(tokens):
    """〜ないとも限らない on ない the adjective (plan 314): 万一のことがない
    とも限らない, "something could go wrong" -- "there is none" as the
    verb's negative is, which the point's lessons write (起きないとも
    限らない); the letter pass read only the auxiliary there."""
    out = []
    for i in range(len(tokens) - 4):
        nai, to, mo, kagira, neg = tokens[i:i + 5]
        if nai.pos == "adjective" and nai.lemma in ("無い", "ない") and _form_head(nai.cform) == "終止形" \
                and to.surface == "と" and to.pos == "particle" and mo.surface == "も" and mo.pos == "particle" \
                and kagira.lemma == "限る" and kagira.cform.startswith("未然形") \
                and neg.lemma == "ない" and neg.pos == "auxiliary":
            out.append((nai.start, neg.end))
    return out


# The nouns a clause ends on that say how things stand, before which
# らしい is only ever "apparently" (_seems_after_a_state_spans).
_STANDING_NOUNS = frozenset({"つもり", "積り", "はず", "筈", "ところ", "所"})


def _seems_after_a_state_spans(tokens):
    """〜らしい, "apparently", after a word that names how things stand
    (plan 314): 入院が必要らしい, 元気らしい, 有名らしい -- a な-adjective's
    word -- and 押し通すつもりらしい, 出かけたところらしい, a clause's own
    noun. Neither is a kind a thing is typical of (男らしい, 春らしい), so
    the conjecture is the one reading; after any other noun (子犬らしい)
    the two stay apart and unlit."""
    out = []
    for i in range(1, len(tokens)):
        t, prev = tokens[i], tokens[i - 1]
        if t.lemma != "らしい" or t.pos != "auxiliary":
            continue
        state = prev.pos == "other" or (prev.pos == "noun" and prev.adjectival)
        standing = prev.pos == "noun" and prev.surface in _STANDING_NOUNS and i >= 2 \
            and tokens[i - 2].pos in ("verb", "auxiliary")
        # (どうやら雨らしい, どうも本当らしい: the adverb says it is a guess,
        # plan 363)
        guessed = any(u.lemma == "どうやら" or (u.surface == "やら" and k and tokens[k - 1].surface == "どう")
                      or (u.surface == "も" and k and tokens[k - 1].surface == "どう") or u.lemma == "どうも"
                      for k, u in enumerate(tokens[:i]))
        if state or standing or guessed:
            out.append((t.start, t.end))
    return out


def _left_so_spans(tokens):
    """〜っぱなし with the で that follows it (plan 314): つけっぱなしで出か
    けた, 立ちっぱなしで足が痛い -- left as it is, and so; the point's own
    lessons, where the letter pass lit っぱなし and the copula's で said
    nothing."""
    return [(t.start, tokens[i + 1].end) for i, t in enumerate(tokens[:-1])
            if t.pos == "suffix" and t.lemma == "放し" and tokens[i + 1].surface == "で"
            and (tokens[i + 1].pos == "particle" or (tokens[i + 1].pos == "auxiliary" and tokens[i + 1].lemma == "だ"))]


# The form points that span a whole word (_detect's containment rule).
_WORD_FORMS = frozenset({"意向形 〜(よ)う", "可能形 〜(ら)れる", "命令形 〜ろ／〜え", "連用形 〜、〜"})

# The forms a saying's own words take, which are its letters and no point
# of their own inside it: 備えあれば's ば, 陸に上がった河童's た, 盾の両面を
# 見よ's order (plan 272).
_SAYING_FORMS = frozenset({"た形 〜た", "ない形 〜ない", "〜ば", "命令形 〜ろ／〜え", "意向形 〜(よ)う", "可能形 〜(ら)れる",
                           "受身形 〜られる", "〜ます／〜ません", "〜ました／〜ませんでした", "〜たいです", "です／だ",
                           "い形容詞／な形容詞", "〜く／〜に（副詞形）", "〜て、〜て", "連用形 〜、〜"})


def _a_case_particle(tokens, segments) -> bool:
    """Whether a point is written on one particle of place or source
    alone, as から〜まで is on the から of 顔から火が出る (plan 272)."""
    pieces = [t for t in tokens if any(a <= t.start and t.end <= b for a, b in segments)]
    return len(pieces) == 1 and pieces[0].pos == "particle" and pieces[0].surface in ("から", "まで", "より", "へ", "で", "に", "と")


# The points an idiom of their shape is an instance of, which keep it
# (plan 272): 味がする, 音がする are 〜がする, where 気になる is no
# 〜になる, "to become".
_OWNS_ITS_IDIOMS = frozenset({"〜がする"})


# Points a rule reads only IN PART (plan 149): い形容詞／な形容詞 is lit
# where its lesson's forms are written (しずかな, 高くない, 高かった) and
# not on every adjective in its dictionary form, which is a word rather
# than something to point at. A breakdown gains the key; 作文 must not
# hear "not found" from it (can_find), since この犬は大きいです uses the
# point and shows none of those forms.
_PARTIAL = frozenset({"い形容詞／な形容詞",
                      # (plan 272: the reason て where what follows is an
                      # apology, thanks or すぎる; 〜上で after a verb or
                      # ご〜の, never 仕事の上では, which only its noun tells
                      # from 机の上では)
                      "〜て（理由）", "〜上で",
                      # (〜上に after a clause; after の, 山の上に, never)
                      "〜上に"})

# Points read by their rule alone, never by letters: a pattern that is a
# bare ending (た, ない) matches every た and every ない there is, and
# the letters' conjugations reach ません, which the ない-form's own
# lesson names as a different point.
_RULE_ONLY = frozenset({"た形 〜た", "ない形 〜ない", "〜て／〜ないで（依頼）", "〜も（強調）", "〜か（間接疑問）",
                        # (the の that stands for が is told by the clause around it,
                        # never by its letter, plan 335)
                        "〜の（主語）",
                        # (nor are the words of speech: SPOKEN_POINTS, plan 363)
                        *SPOKEN_POINTS, "〜たって", "〜ってば／〜ったら", "〜に限る", "〜ほかない",
                        # (a て gives a reason only where what follows says so, plan 272)
                        "〜て（理由）",
                        # (a で gives a cause by the noun before it, never by its
                        # letter, plan 272)
                        "〜で（理由）",
                        # (何でもない's letters are 何でも's: the rule is what tells them apart)
                        "何でも／誰でも／いつでも／どこでも",
                        # a compound's second half is a full verb of its own as letters:
                        # 電車がこむ is 混む, 友だちにあう 会う, 時計を直す (plan 188)
                        "〜こむ", "〜あう", "〜直す", "〜通す", "〜出す", "〜かける", "〜上げる／〜上がる", "〜まくる", "〜尽くす"})


# ── What the lessons never wrote (plan 266) ──────────────────────
# Measured over every sentence the app teaches, these were the parts a
# breakdown left saying nothing: a lesson's four sentences show a point
# in the shapes they happen to use, and the shapes they did not use
# went unexplained. Each rule reads words, never letters, and each is
# confirmed by its point's own lessons like the rest (_confirmed), save
# the two whose form no lesson writes and whose docstring says why.

# The verbs a quotation's と hands what was said or thought to: what a
# quoted volitional or conjecture is handed to (_THOUGHT), less the verbs
# of doing a と goes before as "with" or "as" (する, 努力), and the verbs
# of feeling, deciding and saying it left out.
_QUOTING = (_THOUGHT - {"する", "為る", "努力"}) | frozenset({
    "感じる", "感ずる", "決める", "申す", "おっしゃる", "存じる", "存ずる", "述べる", "疑う",
    "思える", "言える", "呼ぶ", "記す", "つぶやく", "呟く", "返事", "思い込む", "見なす",
    "言い張る", "書き込む", "考え直す",
    # (plan 314: what one is dismissed, branded or scolded as -- 非合理極ま
    # りないと切り捨てる, 聞けと叱られた)
    "切り捨てる", "決め付ける", "決めつける", "評する", "断じる", "叱る", "怒鳴る", "諭す", "励ます",
})


def _quotative_to_spans(tokens):
    """と where it hands what is said or thought to the verb that says or
    thinks it (と's lesson: 「quotation」 + と + 言う・思う): after a plain
    predicate -- 行きたくないと言う, 面白いと感じた, 評判がいいと聞いていた --
    or a closing quote, and straight before a verb of saying, thinking or
    feeling. Its lessons quote in brackets, so a quotation without them
    was no と at all. After a noun, と is "with" (友だちと話した) and its
    other rules' to read; before a comma it is the conditional
    (話を聞くと、…), 〜と's."""
    out = []
    for i, t in enumerate(tokens[1:-1], start=1):
        if not (t.pos == "particle" and t.surface == "と" and not t.conjunctive):
            continue
        prev, nxt = tokens[i - 1], tokens[i + 1]
        said = (prev.pos in ("verb", "adjective", "auxiliary")
                # (...or a suffix that inflects, 認めがたいと, plan 314)
                or (prev.pos == "suffix" and bool(prev.ctype))
                or (prev.pos == "particle" and prev.surface in _FINAL_PARTICLES | {"か"})
                or (prev.pos == "symbol" and prev.surface in _CLOSERS))
        if not said:
            continue
        # (...with how often or how between: 聞けと何度叱られたか, plan 314)
        j = i + 1
        while j < len(tokens) - 1 and j - i <= 2 and (tokens[j].pos == "adverb" or (
                tokens[j].surface in ("何", "何度", "何回", "度", "回", "も") and tokens[j].pos in ("noun", "suffix",
                                                                                         "particle", "pronoun"))):
            j += 1
        nxt = tokens[j]
        verb = nxt if nxt.pos == "verb" else None
        if verb is None and nxt.pos == "noun" and i + 2 < len(tokens) and tokens[i + 2].lemma in ("為る", "する"):
            verb = nxt                                  # と説明する, と返事する
        if verb is not None and verb.lemma in _QUOTING:
            out.append((t.start, t.end))
    return out


def _polite_spans(tokens):
    """〜ます／〜ません where its lessons never put it: the negative ませ +
    ん before が, か or ね (申し訳ありませんが left its ませ and ん saying
    nothing), the polite て-form まして (風邪をひいてしまいまして), and
    ます after a verb the tokenizer files as a suffix (払い戻しかねます).
    Its lessons end their sentences on ます and ません after a verb, and
    every other place was refused for what came after or before."""
    out = []
    for i, t in enumerate(tokens):
        if not (t.pos == "auxiliary" and t.lemma == "ます"):
            continue
        nxt = tokens[i + 1] if i + 1 < len(tokens) else None
        if t.surface == "ませ" and nxt is not None and nxt.pos == "auxiliary" and nxt.surface == "ん":
            out.append((t.start, nxt.end))
        elif t.surface == "まし" and nxt is not None and nxt.conjunctive and nxt.surface == "て":
            out.append((t.start, t.end))
        elif t.surface == "まし" and nxt is not None and nxt.lemma == "た" and nxt.cform.startswith("仮定形"):
            out.append((t.start, t.end))   # 確認しましたら: たら is 〜たら's (plan 272)
        elif t.surface == "ます" and i > 0 and tokens[i - 1].pos == "suffix" and tokens[i - 1].ctype:
            out.append((t.start, t.end))
        elif t.surface.replace("ー", "").replace("〜", "") in ("ます", "ました") and t.surface not in ("ます", "ました"):
            out.append((t.start, t.end))   # 休憩挟みまーす: ます drawn out (plan 272)
    return out


@lru_cache(maxsize=1)
def _polite_compounds() -> dict[tuple[str, str], str]:
    """(particle, verb lemma) -> the compound particle written with them in
    the て-form: ("に", "就く") -> 〜について. Read off each pattern as the
    tokenizer cuts it, like compound_particles."""
    out = {}
    for pattern in compound_particles():
        for alt in alternatives(pattern):
            for piece in (p.strip(_TRIM) for p in alt.split("〜")):
                tokens = morphology.tokenize("本" + piece) if piece else None
                if not tokens or len(tokens) != 4:
                    # (Ending on its て: としても and にしては are their
                    # own points, and として is what としまして says.)
                    continue
                head, verb, te = tokens[1], tokens[2], tokens[3]
                if verb.pos == "verb" and te.conjunctive and te.surface in ("て", "で"):
                    out.setdefault((head.surface, verb.lemma), pattern)
    return out


def _polite_compound_spans(tokens, sentence: str = ""):
    """(pattern, start, end) for a compound particle said politely (plan
    266): につきまして, に関しまして, に対しまして, によりまして -- the
    particle, its verb's stem, まし and て, where the lesson writes について.
    A letter and an announcement say it so, and its つき took 着く, "to
    arrive", while まして said nothing.

    Held to what the plain form would be: the sentence is read again with
    the lesson's own spelling in place of the polite one (につきまして as
    について), and the hit stands only where the point is found there. So
    every refusal the plain form has holds for the polite one: 興味を持ちまして
    is 持つ, "to have", as 興味を持って is, and no 〜をもって."""
    table = _polite_compounds()
    out = []
    for i in range(len(tokens) - 3):
        p, verb, mashi, te = tokens[i:i + 4]
        pattern = table.get((p.surface, verb.lemma)) if p.pos == "particle" else None
        if not (pattern and verb.cform.startswith("連用形") and mashi.lemma == "ます" and mashi.surface == "まし"
                and te.conjunctive and te.surface == "て"):
            continue
        if sentence and not _plain_form_found(sentence, pattern, verb, te):
            continue
        out.append((pattern, p.start, te.end))
    return out


def _plain_form_found(sentence: str, pattern: str, verb, te) -> bool:
    """Whether `pattern` is found where the polite `verb` + まし + `te`
    stood once the sentence is written in the plain て-form, the verb in
    the page's own spelling (_polite_compound_spans): 持ちまして is read
    as 持って, which 持つ "to have" writes -- the pattern's own もって
    would take every 持つ for the compound."""
    for alt in alternatives(pattern):
        piece = next((p.strip(_TRIM) for p in alt.split("〜") if p.strip(_TRIM)), "")
        cut = morphology.tokenize("本" + piece) if piece else None
        if not cut or len(cut) != 4:
            continue
        plain_stem = cut[2].surface                     # もっ, つい, 関し
        head = verb.surface
        while head and "\u3041" <= head[-1] <= "\u3096":
            head = head[:-1]
        okuri = verb.surface[len(head):]
        head_reading = verb.reading[:len(verb.reading) - len(okuri)] if okuri else verb.reading
        if head and plain_stem.startswith(head_reading):
            plain_stem = head + plain_stem[len(head_reading):]
        plain = sentence[:verb.start] + plain_stem + "て" + sentence[te.end:]
        offset = verb.start - 1                         # the particle before the verb
        return any(h[0] == pattern and h[2] <= offset < h[3] for h in _detect(plain, None))
    return False


def _topic_after_compound_spans(tokens):
    """は after a compound particle's て, plain or polite (plan 266):
    については, につきましては, にとっては -- the topic said of what the
    compound names. The particle's lessons put it after nouns, and after
    a て it was refused for what 〜てはいけません makes of a て and a は;
    a compound particle's て is no verb's."""
    table = _polite_compounds()
    out = []
    for i, t in enumerate(tokens):
        if not (t.pos == "particle" and t.surface == "は" and i >= 3):
            continue
        k = i - 1
        if not (tokens[k].conjunctive and tokens[k].surface == "て"):
            continue
        k -= 1
        if tokens[k].lemma == "ます" and tokens[k].surface == "まし":
            k -= 1
        if k >= 1 and tokens[k].pos == "verb" and (tokens[k - 1].surface, tokens[k].lemma) in table:
            out.append((t.start, t.end))
    return out


def _topic_after_beki_spans(tokens):
    """は after べき, the clause it ends made the topic (plan 314): 注目すべき
    は、…ことである, "what deserves notice is that…" -- べき's own 連体形
    standing as a noun, as 〜のは〜だ's の would; the particle's lessons put
    it after nouns."""
    return [(t.start, t.end) for i, t in enumerate(tokens)
            if i > 0 and t.pos == "particle" and t.surface == "は" and not t.conjunctive
            and tokens[i - 1].pos == "auxiliary" and tokens[i - 1].surface == "べき"]


# Rules that stand BESIDE a point's other rules rather than replacing
# them (_CLASS_RULES points skip the stem and te rules).
def _humbly_said_spans(tokens):
    """お〜する said lowest, with 申し上げる (plan 272): お喜び申し上げます,
    ご連絡申し上げます, お願い申し上げます -- the polite prefix, the word,
    and 申し上げる for する."""
    out = []
    for i in range(len(tokens) - 2):
        t, word, verb = tokens[i], tokens[i + 1], tokens[i + 2]
        if t.surface in ("お", "ご", "御") and t.pos == "prefix" and word.pos in ("noun", "verb") \
                and verb.lemma == "申し上げる" and t.end == word.start and word.end == verb.start:
            out.append(((t.start, t.end), (verb.start, verb.end)))
    return out


def _formally_asked_spans(tokens):
    """お〜ください said most formally, くださいますよう／くださいませ
    after it (plan 272): ご査収くださいますようお願い申し上げます."""
    out = []
    for i in range(len(tokens) - 3):
        t, word, ask, then = tokens[i], tokens[i + 1], tokens[i + 2], tokens[i + 3]
        if t.surface in ("お", "ご", "御") and t.pos == "prefix" and ask.lemma in ("下さる", "くださる") \
                and then.lemma == "ます" and t.end == word.start and word.end == ask.start \
                and ((word.pos == "verb" and word.cform.startswith("連用形"))
                     or (word.pos == "noun" and _suru_noun(word.lemma))):
            out.append(((t.start, t.end), (ask.start, ask.end)))
    return out


def _asked_politely_spans(tokens):
    """ね or よ closing a request said with the polite prefix and a verb's
    stem (plan 272): 品出しお願いね, お疲れさまね -- the stem is the
    request whole, no form the particle waits for."""
    out = []
    for i in range(2, len(tokens)):
        t, stem, pre = tokens[i], tokens[i - 1], tokens[i - 2]
        if t.surface in ("ね", "よ") and t.pos == "particle" and pre.surface in ("お", "ご") and pre.pos == "prefix" \
                and stem.pos in ("verb", "noun") and (i + 1 >= len(tokens) or tokens[i + 1].pos == "symbol"):
            out.append((t.surface, (t.start, t.end)))
    return out


def _asked_politely_ne(tokens):
    return [span for said, span in _asked_politely_spans(tokens) if said == "ね"]


def _asked_politely_yo(tokens):
    return [span for said, span in _asked_politely_spans(tokens) if said == "よ"]


def _too_much_spans(tokens):
    """〜すぎる cut short after an adjective's stem (plan 272): さむすぎ。,
    "way too cold" -- the stem and すぎ, which UniDic files as a noun's
    suffix."""
    out = []
    for i in range(1, len(tokens)):
        t, prev = tokens[i], tokens[i - 1]
        if t.surface == "すぎ" and t.pos in ("suffix", "noun") and prev.pos == "adjective" \
                and prev.cform.startswith("語幹") and prev.end == t.start:
            out.append((t.start, t.end))
    return out


# A verb's ます-stem the tokenizer files as a noun (plan 324): あり read
# alone, 読み, 笑い, and 来, whose reading it keeps as the noun ライ. The
# verb it is the stem of is the evidence -- 電話 and 勉強 are nouns before
# は and も, whose しない is する's plain, no verb stem and no point.
_STEM_TO_DICT = {"い": "う", "き": "く", "ぎ": "ぐ", "し": "す", "ち": "つ", "に": "ぬ", "び": "ぶ", "み": "む", "り": "る"}


@lru_cache(maxsize=None)
def _stem_of_a_verb(surface: str) -> bool:
    """Whether `surface`, a noun to the tokenizer, is a verb's ます-stem
    spelled out: 読み (読む), 笑い (笑う), 忘れ (忘れる), あり (ある)."""
    if surface == "来":
        return True
    if len(surface) < 2 and surface != "あり" or surface[0] in "おご":
        return False
    forms = []
    if surface[-1] in _STEM_TO_DICT:
        forms.append(surface[:-1] + _STEM_TO_DICT[surface[-1]])
    if surface[-1] in "いえけげせぜてでねべへめれりきぎしじちぢにびみ":
        forms.append(surface + "る")
    for form in forms:
        found = morphology.tokenize(form) or []
        if len(found) == 1 and found[0].pos == "verb" and found[0].surface == form:
            return True
    return False


def _emphatic_negative(tokens, i: int):
    """(stem, end) where the は or も at tokens[i] is the one of 〜はしない／
    〜もしない (plan 324): `stem` is "verb" where a verb's ます-stem (or し)
    stands just before it and "noun" where the tokenizer filed that stem as
    a noun (_stem_of_a_verb), `end` where the negative that closes it ends
    (ない, なかっ, ません's ん); None for any other は or も."""
    p = tokens[i]
    if not (p.pos == "particle" and p.surface in ("は", "も") and 0 < i < len(tokens) - 2):
        return None
    before, shi, neg = tokens[i - 1], tokens[i + 1], tokens[i + 2]
    if before.end != p.start or not (shi.lemma == "為る" and shi.surface == "し" and shi.start == p.end):
        return None
    if before.pos in ("verb", "auxiliary") and (before.cform.startswith("連用形") or before.surface == "し"):
        stem = "verb"
    elif before.pos == "noun" and _stem_of_a_verb(before.surface):
        stem = "noun"
    else:
        return None
    if neg.lemma in ("ない", "無い"):
        return stem, neg.end
    if neg.lemma == "ます" and i + 3 < len(tokens) and tokens[i + 3].lemma == "ず":
        return stem, tokens[i + 3].end
    return None


def _emphatic_noun_stem_spans(tokens):
    """〜はしない／〜もしない on a stem the tokenizer calls a noun (plan
    324): ありはしない, 読みはしない, 笑いもしなかった, 来はしません -- the
    particle, し, and the negative; the verb stems are the letters
    matcher's. The noun before は or も must be the stem of a verb:
    勉強もしない is する's, and no stem."""
    out = []
    for i in range(1, len(tokens) - 2):
        read = _emphatic_negative(tokens, i)
        if read is not None and read[0] == "noun":
            out.append((tokens[i].start, read[1]))
    return out


def _emphatic_refused(tokens, s, e, _g) -> bool:
    """The は of "topic" and the も of "also" are no such particle where
    they are 〜はしない／〜もしない's own (ありはしない, 見もしなかった,
    plan 324): the point names what they do there."""
    i, _t = _tok_at(tokens, s)
    return i is not None and _emphatic_negative(tokens, i) is not None


_EXTRA_RULES = (
    ("〜と", _conditional_to_spans),
    ("〜てからというもの", _since_a_noun_spans),
    ("何か／誰か／どこか", _indefinite_spans),
    ("〜てばかりいる", _te_bakari_spans),
    ("から〜にかけて", _until_spans),
    ("〜なければなりません", _must_neba_spans),
    ("〜たり〜たり", _single_tari_spans),
    ("〜かどうか", _kadouka_spans),
    ("〜に対して", _taishite_spans),
    ("〜なくてはいけない", _must_spans),
    ("〜ないといけない", _must_short_spans),
    ("助数詞 〜つ／〜人／〜枚", _counter_spans),
    ("〜そうだ（伝聞）", _hearsay_spans),
    # plan 188
    *((pattern, _compound_rule(pattern)) for pattern in _COMPOUNDS),
    ("〜か〜か", _choice_ka_spans),
    ("お〜になる／お〜する", _humble_spans),
    ("お〜になる／お〜する", _honorific_nare_spans),
    ("〜ようとする", _try_to_spans),
    ("〜ようがない", _no_way_spans),
    ("〜ようにも〜ない", _unable_spans),
    ("〜ようが〜まいが", _either_way_spans),
    ("〜と相まって", _aimatte_spans),
    ("〜ものを", _if_only_spans),
    ("〜ばそれまでだ", _that_is_all_spans),
    ("使役形 〜させる", _short_causative_spans),
    # plan 193
    ("使役受身形 〜させられる", _short_causative_passive_spans),
    ("〜ようと思う", _mean_to_spans),
    ("〜中", _throughout_spans),
    ("まいる／もうす／いたす", _humble_itasu_spans),
    ("まいる／もうす／いたす", _humble_verb_spans),
    ("〜ずに", _without_spans),
    ("〜があります／います", _existence_spans),
    # plan 314
    ("〜ことがある", _never_done_spans),
    ("〜といっても", _that_said_spans),
    ("〜をください", _ask_for_spans),
    ("何も／誰も〜ない", _nothing_spans),
    ("〜より〜のほうが", _rather_than_spans),
    ("〜と言います", _quoted_said_spans),
    ("〜と言います", _tte_said_spans),
    ("〜ために", _because_of_spans),
    *((p, partial(_ga_predicate_for, p)) for p in ("〜が好きです", "〜がきらいです", "〜が上手です／下手です",
                                                   "〜が分かります")),
    ("〜んばかりに", _nbakari_spans),
    ("〜っぽい", _ppoi_spans),
    ("〜ずくめ", _zukume_spans),
    ("〜手前", _temae_spans),
    ("〜どころではない", _dokoro_spans),
    # plan 324
    ("〜はしない／〜もしない", _emphatic_noun_stem_spans),
    ("〜ゆえに", _because_ga_yue_spans),
    *((p, partial(_even_de_spans, p)) for p in ("〜すら", "〜さえ")),
    ("〜でも", _even_demo_spans),
    ("〜ないとも限らない", _not_certain_none_spans),
    ("〜らしい", _seems_after_a_state_spans),
    ("〜っぱなし", _left_so_spans),
    # plan 266
    ("と", _quotative_to_spans),
    ("〜ます／〜ません", _polite_spans),
    ("は", _topic_after_compound_spans),
    ("は", _topic_after_beki_spans),
    # plan 335
    ("〜の（主語）", _subject_no_spans),
    ("〜ほど〜ない", _that_much_spans),
    # plan 272
    ("の", _one_no_spans),
    ("は", _adverb_wa_spans),
    ("〜くて／〜で", _na_adjective_te_spans),
    ("〜て（理由）", _reason_te_spans),
    ("〜さ", _na_adjective_sa_spans),
    ("〜上で", _after_doing_spans),
    ("〜上に", _besides_spans),
    ("〜といい／〜たらいい／〜ばいい", _should_spans),
    ("〜ように", _so_that_spans),
    ("〜ように言う", _ask_to_spans),
    ("〜あまり", _so_much_spans),
    ("〜にして", _at_the_stage_spans),
    ("〜で（理由）", _reason_de_spans),
    ("〜にあって", _placed_in_spans),
    ("〜たとたんに", _the_moment_spans),
    ("〜ような", _likeness_spans),
    ("〜すぎる", _too_much_spans),
    ("ね", _asked_politely_ne),
    ("よ", _asked_politely_yo),
    ("お〜になる／お〜する", _humbly_said_spans),
    ("お〜ください", _formally_asked_spans),
    ("〜ながらも", _although_spans),
    ("〜いかんによらず", _regardless_spans),
    ("〜おそれがある", _risk_spans),
    ("〜ことになる", _settled_to_be_spans),
    ("〜一つ〜ない", _not_even_one_spans),
    ("〜ています", _te_wa_iru_spans),
    ("〜たらどうですか", _suggest_spans),
    ("お〜ください", _take_care_spans),
    ("〜という", _sound_toiu_spans),
    ("〜ぶりに", _after_so_long_spans),
    ("〜が（逆接）", _but_spans),
    ("〜だけ", _only_after_verb_spans),
    ("〜ていく／〜てくる", _humble_go_come_spans),
    ("と", _quote_to_spans),
    ("〜に関して", _kanshite_forms_spans),
    ("〜に対して", _taishite_forms_spans),
    ("〜によると", _niyoruto_forms_spans),
    ("〜によって", _niyotte_forms_spans),
    # plan 363
    *_BEFORE_A_NOUN_RULES,
    ("〜ば", _fused_ba_spans),
    ("〜んです／〜のです", _explaining_ja_spans),
    ("〜てしかたがない", _unbearably_na_spans),
    *((pattern, _spoken_point_rule(pattern)) for pattern in SPOKEN_POINTS),
    ("〜たって", _even_if_spans),
    ("〜かな", _wondering_kana_spans),
    ("〜ってば／〜ったら", _telling_you_spans),
    ("〜に限る", _nothing_beats_spans),
    ("〜ほかない", _no_choice_but_spans),
    # plan 364
    *grammar_rules.RULES.items(),
)


# Rules for a form the point's own lessons never show, so that no lesson
# can confirm them (_confirmed), each written on a word nothing else is
# spelled with (plan 193): いたす after ご + a noun or お + a stem, a
# っぽい adjective the tokenizer made one word, 手前 after ている.
_SELF_EVIDENT = frozenset({_humble_itasu_spans, _ppoi_spans, _temae_spans, _without_spans, _existence_spans,
                           # (plan 272: the forms the lessons do not write)
                           _the_moment_spans, _risk_spans, _settled_to_be_spans, _not_even_one_spans,
                           _likeness_spans, _too_much_spans, _humbly_said_spans, _formally_asked_spans,
                           _asked_politely_ne, _asked_politely_yo,
                           _although_spans, _regardless_spans, _blank_although_spans,
                           _ask_for_spans, _nothing_spans, _rather_than_spans, _quoted_said_spans,
                           # (plan 314: でさえ, a で no lesson of 〜さえ writes;
                           # 〜でも on an amount or a particle of time)
                           *(rule for p, rule in _EXTRA_RULES if getattr(rule, "func", None) is _even_de_spans),
                           _even_demo_spans, _topic_after_beki_spans, _not_certain_none_spans,
                           _seems_after_a_state_spans,
                           # (plan 324: the lessons' stems are verbs, the matcher's; this reads the noun-filed ones)
                           _emphatic_noun_stem_spans,
                           _because_of_spans, _must_neba_spans, _indefinite_spans, _until_spans,
                           # (plan 272: the lessons write the が beside its
                           # predicate; the rule reads it with words between)
                           *(rule for p, rule in _EXTRA_RULES if getattr(rule, "func", None) is _ga_predicate_for),
                           # (plan 272: the lessons show one form of each;
                           # the word before is the evidence)
                           _but_spans, _only_after_verb_spans, _humble_go_come_spans, _one_no_spans,
                           _adverb_wa_spans, _kanshite_forms_spans, _taishite_forms_spans,
                           _niyoruto_forms_spans, _niyotte_forms_spans, _quote_to_spans,
                           # (plan 363: the form before a noun, which the lessons
                           # name and no example writes)
                           *(rule for _p, rule in _BEFORE_A_NOUN_RULES), _fused_ba_spans, _explaining_ja_spans, _unbearably_na_spans,
                           # (plan 266: は's lessons put it after nouns, and
                           # the compound particle before it is its evidence)
                           _topic_after_compound_spans,
                           # (plan 272: 〜くて／〜で's lessons are all い-
                           # adjectives; its structure line names the な one)
                           _na_adjective_te_spans,
                           # (plan 272: the lessons show the い one; and the
                           # point said its other way, which no lesson shows)
                           _na_adjective_sa_spans, _after_doing_spans, _so_that_spans, _so_much_spans,
                           _should_spans, _honorific_nare_spans,
                           _te_wa_iru_spans, _suggest_spans, _after_so_long_spans, _take_care_spans,
                           # (plan 306: the lessons write it after て; one
                           # example after a noun)
                           _since_a_noun_spans,
                           _sound_toiu_spans,
                           # (plan 314: the lessons write the polite negative,
                           # and といっても after a clause only)
                           _never_done_spans, _that_said_spans,
                           # (plan 348: the lessons write と; speech says って)
                           _tte_said_spans})


# Rules that read a point their lessons write otherwise, and so vouch for
# no other rule of it (plan 272): 〜があります／います's stem rule on いる
# stays dead whatever _existence_spans finds in its lessons.
_CONFIRMS_NOTHING = frozenset({_existence_spans, _ask_for_spans, _without_spans, _nothing_spans,
                               _rather_than_spans, _quoted_said_spans, _tte_said_spans, _because_of_spans,
                               *(rule for _p, rule in _EXTRA_RULES if getattr(rule, "func", None) is _ga_predicate_for)})


# The form points, by the pattern the catalogue files them under. A
# rename here is a rename there (tests/test_grammar_detect holds the
# two together).
_CLASS_RULES = {
    "〜て／〜ないで（依頼）": _casual_request_spans,
    "何でも／誰でも／いつでも／どこでも": _any_spans,
    "〜か（間接疑問）": _embedded_question_spans,
    "〜も（強調）": _emphatic_mo_spans,
    "〜そうです": _looks_spans,
    "た形 〜た": _plain_past_spans,
    "ない形 〜ない": _plain_negative_spans,
    "です／だ": _copula_spans,
    "〜んです／〜のです": _explanatory_spans,
    "〜に行きます": _purpose_spans,
    "〜て、〜て": _te_link_spans,
    "から〜まで": _from_until_spans,
    "〜ものの": _blank_although_spans,
    "い形容詞／な形容詞": _adjective_spans,
    "受身形 〜られる": _passive_spans,
    "可能形 〜(ら)れる": _potential_spans,
    "使役形 〜させる": _causative_spans,
    "使役受身形 〜させられる": _causative_passive_spans,
    "意向形 〜(よ)う": _volitional_spans,
    "命令形 〜ろ／〜え": _imperative_spans,
}


@lru_cache(maxsize=None)
def _confirmed(level: str, pattern: str) -> bool:
    """Whether the point's own lessons show its rule working: the rule
    finds the point in at least one of the point's example sentences.
    Read once per point, and only once a sentence has given the rule a
    candidate."""
    found = find(pattern)
    if found is None or found[0] != level:
        return False
    for example in found[1].get("examples", []):
        tokens = morphology.tokenize(example.get("jp", ""))
        if tokens and any(h[0] == pattern for h in _form_hits(tokens, confirm=False)):
            return True
    return False


def _pieces(span) -> tuple[tuple[int, int], ...]:
    """A rule's span as the pieces it is written on: (start, end) for a
    point in one piece, or the pieces themselves for one in several
    (〜ようにも〜ない's ようにも and ない, plan 188)."""
    return tuple(span) if isinstance(span[0], tuple) else (tuple(span),)


def _form_hits(tokens, confirm: bool = True, sentence: str = "") -> list[tuple[str, str, int, int, tuple[tuple[int, int], ...]]]:
    """(pattern, level, start, end, pieces) for every point the second
    pass finds, each held to its own lessons unless `confirm` is off
    (which is how the lessons themselves are read)."""
    out = []
    index = _form_rules()
    # A tail in its dictionary form also stands in the imperative and the
    # volitional (plan 149): やめてくれ is 〜てくれる told, 見てみよう is
    # 〜てみる proposed. Except where a point is written in exactly that
    # form and claims the same words -- 書いてください is 〜てください and
    # not the honorific くださる behind 〜てくださる.
    in_form: set[tuple[int, int]] = set()
    relaxed_hits = []
    for reading in {t.lemma_reading for t in tokens} & index.keys():
        for level, pattern, shape, core in index[reading]:
            read = _te_spans if shape == "te" else partial(_stem_spans, pattern=pattern)
            spans = read(tokens, core)
            ok = None
            if spans:
                ok = not confirm or _confirmed(level, pattern)
                if ok:
                    out.extend((pattern, level, s, e, ((s, e),)) for s, e in spans)
                    if core[-1][2] in _MEANING_FORMS:
                        in_form.update(spans)
            if core[-1][2] == "":
                extra = set(read(tokens, core, relaxed=True)) - set(spans)
                if extra and (ok if ok is not None else (not confirm or _confirmed(level, pattern))):
                    relaxed_hits.extend((pattern, level, s, e, ((s, e),)) for s, e in extra)
    out.extend(h for h in relaxed_hits if (h[2], h[3]) not in in_form)
    for pattern, rule in (*_CLASS_RULES.items(), *_EXTRA_RULES):
        if not confirm and rule in _CONFIRMS_NOTHING:
            continue
        spans = rule(tokens)
        if not spans:
            continue
        found = find(pattern)
        if found is None:
            continue
        level = found[0]
        if not confirm or rule in _SELF_EVIDENT or _confirmed(level, pattern):
            for span in spans:
                pieces = _pieces(span)
                out.append((pattern, level, pieces[0][0], pieces[-1][1], pieces))
    for pattern, s, e in _spoken_final_spans(tokens):
        # (No lesson spells ねー or じゃん, so none confirms them: the rule
        # reads the particle's own letters and nothing else, as
        # _SELF_EVIDENT's do.)
        found = find(pattern)
        if found is not None:
            out.append((pattern, found[0], s, e, ((s, e),)))
    for pattern, s, e in (*_contraction_spans(tokens), *_humble_progressive_spans(tokens)):
        found = find(pattern)
        if found is not None and (not confirm or _confirmed(found[0], pattern)):
            out.append((pattern, found[0], s, e, ((s, e),)))
    for pattern, s, e in _polite_compound_spans(tokens, sentence):
        # (No lesson writes the polite form, so none confirms it: the
        # rule reads the compound's own particle and verb and nothing
        # else, as _SELF_EVIDENT's do.)
        found = find(pattern)
        if found is not None:
            out.append((pattern, found[0], s, e, ((s, e),)))
    return out


# A point that IS one grammatical word -- a particle, the copula -- as
# opposed to one built around a word: 「は」 and です／だ against
# 〜ます／〜ません and から〜まで. The catalogue writes the difference
# already (a construction is written with 〜, marking where the rest of
# the sentence goes), and the screens use it: a marker belongs on the
# row of the very particle it is, a construction over the sentence it
# shapes. Both are cards, and both open.
_MARKER_POS = frozenset({"particle", "auxiliary"})


def _kind(pattern: str, token) -> str:
    if "〜" in pattern or token is None or token.pos not in _MARKER_POS:
        return "pattern"
    return "marker"


def hits(sentence: str, tokens=None) -> list[dict]:
    """Every point `sentence` visibly uses, in full: {pattern, level,
    start, end, kind, segments}.

    `start`..`end` is the whole stretch the hit reaches over; `segments`
    is the list of (start, end) pieces it is actually written on, one
    per part of the pattern. For a point written in one piece the two
    are the same span. For から〜まで they are から and まで, and the
    clause between them is not in either: a screen that draws where a
    rule sits on the sentence lights those two words and not the whole
    line (plan 095), and a token between them is not one the point
    covers (study/analysis._attach_grammar). detect and points_in are
    the same list in the tuple forms their callers already read.
    """
    return [
        {"pattern": p, "level": lv, "start": s, "end": e, "kind": k, "segments": list(segs)}
        for p, lv, s, e, k, segs in _detect(sentence, tokens)
    ]


def detect(sentence: str, tokens=None) -> list[tuple[str, str, int, int, str]]:
    """(pattern, level, start, end, kind) — points_in, plus what shape of
    point each hit is (see _kind). The full form; points_in is the same
    list with the kind dropped for the callers that predate it, and
    hits() the same list with the pieces each hit is written on."""
    return [(p, lv, s, e, k) for p, lv, s, e, k, _segs in _detect(sentence, tokens)]


def points_in(sentence: str, tokens=None) -> list[tuple[str, str, int, int]]:
    """(pattern, level, start, end) for every catalogue point `sentence`
    visibly uses, at any level.

    `tokens` is morphology.tokenize's output when the caller already has
    it (study/analysis.py does — it tokenizes the sentence for the
    word rows), so a breakdown tokenizes once rather than twice.

    Sorted by start, then widest first, and deduplicated to one hit per
    (pattern, level) per position it covers: a point's needles include a
    form and its truncated stems, which nest — 「ています」 and 「ていま」
    start at the same place and are one occurrence, not two chips with
    the same card behind them. A second, non-overlapping occurrence of
    the same point later in a longer sentence is a real second hit and
    stays.
    """
    return [(p, lv, s, e) for p, lv, s, e, _kind, _segs in _detect(sentence, tokens)]


# Where a compound particle ends: its て (について), its は／も (にかけては,
# にしても), its ず (を問わず), its ば／たら (とすれば, としたら), or the
# verb's own stem (につき, にひきかえ, をはじめ).
_PARTICLE_ENDS = frozenset({"て", "で", "は", "も", "ず", "ば", "たら"})


@lru_cache(maxsize=1)
def _compound_particle_verbs() -> frozenset[str]:
    """The verbs compound_particles' points are built on: 言う of
    といい, 比べる of に比べ, 対する of に対し."""
    out = set()
    for pattern in compound_particles():
        for alt in alternatives(pattern):
            for piece in (p.strip(_TRIM) for p in alt.split("〜")):
                out.update(t.lemma for t in morphology.tokenize("本" + piece) or [] if t.pos == "verb")
    return frozenset(out)


@lru_cache(maxsize=1)
def compound_particles() -> frozenset[str]:
    """The points built as a particle and a verb that no longer means
    itself: について, にとって, において, として, を問わず, につき (plan
    152). The verb's own card is not the word's meaning there -- について's
    つい is no 着く "to arrive", において's おい no 置く "to put" -- so the
    breakdown gives it none, and its row opens the point. Not a point
    whose verb is its predicate (〜と思います, 〜に行きます, 〜に見える):
    there the verb means itself, and keeps its card."""
    if not morphology.MORPHOLOGY_AVAILABLE:
        return frozenset()
    out = set()
    for level in LEVELS:
        for point in GRAMMAR_POINTS_BY_LEVEL.get(level, []):
            pattern = point.get("pattern", "")
            for alt in alternatives(pattern):
                for piece in (p.strip(_TRIM) for p in alt.split("〜")):
                    tokens = morphology.tokenize("本" + piece) if piece else None
                    if not tokens or len(tokens) < 3:
                        continue
                    head, verb, last = tokens[1], tokens[2], tokens[-1]
                    if (head.pos == "particle" and head.surface in ("に", "を", "と") and verb.pos == "verb"
                            and (last.surface in _PARTICLE_ENDS
                                 or (last is verb and verb.cform.startswith("連用形")))):
                        out.add(pattern)
    return frozenset(out)


# The verbs a "must" or a "must not" is built on, negated: いけない is
# "no good", not 行く "to go" unable; ならない is "must", not 成る "to
# become" (plan 160). UniDic files the いけ of いけません under 行く, and
# a fuller dictionary under 行ける; both are here.
NO_GOOD_VERBS = frozenset({"行く", "行ける", "成る",
                           # (plan 272: 〜てたまらない's たまら is no 溜まる, "to collect")
                           "溜まる", "堪る"})
_NEGATIONS = frozenset({"ない", "ず", "ぬ"})


@lru_cache(maxsize=1)
def no_good_points() -> frozenset[str]:
    """The points written with a negated いける or なる that no longer
    means itself: 〜てはいけません, 〜ないといけない, 〜なければなりません,
    〜てはならない, 〜にほかならない (plan 160). The verb's card is not the
    word's meaning there -- いけません read "to go" under a sentence
    that forbids talking -- so the breakdown gives it none, as it gives
    none to について's つい (compound_particles), and its row is the
    point's. Read off each pattern as the tokenizer cuts it, never listed
    by hand: a point added to the catalogue joins by being written so.
    Not 〜くなる, whose なる is "to become"."""
    if not morphology.MORPHOLOGY_AVAILABLE:
        return frozenset()
    out = set()
    for level in LEVELS:
        for point in GRAMMAR_POINTS_BY_LEVEL.get(level, []):
            pattern = point.get("pattern", "")
            for alt in alternatives(pattern):
                for piece in (p.strip(_TRIM) for p in alt.split("〜")):
                    tokens = morphology.tokenize(piece) if piece else None
                    for k, tok in enumerate(tokens or []):
                        if (tok.pos == "verb" and tok.lemma in NO_GOOD_VERBS
                                and any(t.lemma in _NEGATIONS for t in tokens[k + 1:])):
                            out.add(pattern)
    return frozenset(out)


@lru_cache(maxsize=None)
def can_find(pattern: str) -> bool:
    """Whether the detector may say a sentence does NOT use `pattern`
    (plan 125): true when it finds the point in at least one of the
    point's own catalogue examples.

    A "not found" is evidence only where the matcher has proved itself
    on the point. It never sees some two dozen of the 541 -- the
    sense-qualified and AMBIGUOUS points _catalogue() drops (〜が（逆接）,
    〜上に) and the class labels and shapes no rule reads (い形容詞／な形容詞,
    〜しか〜ない) -- and for those the honest answer to "is it in this
    sentence" is no answer. 作文 asks here before printing its found /
    not-found hint, and prints nothing when the answer is False. Read
    once per point, like _confirmed, and only when asked. A point a
    rule reads only in part (_PARTIAL) is not trusted either, however
    often its lessons are found."""
    if pattern in _PARTIAL:
        return False
    found = find(pattern)
    if found is None:
        return False
    level, entry = found
    return any(
        (hit["pattern"], hit["level"]) == (pattern, level)
        for example in entry.get("examples", [])
        if example.get("jp")
        for hit in hits(example["jp"])
    )


def _all_particles(tokens, start: int, end: int) -> bool:
    inside = [t for t in tokens or () if start <= t.start and t.end <= end]
    return len(inside) > 1 and all(t.pos == "particle" for t in inside)


_QUESTION_WORDS = frozenset({
    "何", "なに", "なん", "誰", "だれ", "どこ", "いつ", "いくつ", "幾つ", "いくら", "幾ら",
    "どれ", "どちら", "どっち", "どう", "どなた", "なぜ",
    # (どんな物か, どの道か, どうして来ないのか: a question word too, plan 272)
    "どんな", "どの", "どうして", "どういう",
    # (どうやって…確立するか: one word now, still "how", plan 306)
    "どうやって",
})


def _indefinite_ka(tokens, start: int) -> bool:
    """Whether the か at `start` makes a question word indefinite --
    いくつか, 何匹か, 誰か: "some", not a question. A counter may stand
    between (何匹, 何人)."""
    before = [t for t in tokens or () if t.end <= start]
    if not before:
        return False
    if "".join(t.surface for t in before[-4:]).endswith("いつの間に"):
        return True                                    # いつの間にか: "before one knew it"
    while len(before) > 1 and before[-1].pos == "particle" and before[-1].surface in ("から", "まで", "に", "へ", "で"):
        before = before[:-1]                           # どこからか, 何度かに's 何度
    last = before[-1]
    if last.surface in _QUESTION_WORDS or last.lemma in _QUESTION_WORDS:
        return True
    if last.pos == "noun" and len(last.surface) <= 2 and len(before) > 1 and before[-2].lemma.startswith(("何", "幾")):
        return True                                    # 何度か, 何曜日か, which the tokenizer cuts as nouns
    if last.pos == "suffix" and len(before) > 1:
        head = before[-2]
        # 何 + 匹, and いく + つ, which the tokenizer cuts out of いくつ.
        return (head.surface in _QUESTION_WORDS or head.lemma in _QUESTION_WORDS
                or head.surface + last.surface in _QUESTION_WORDS)
    return False


def _detect(sentence: str, tokens) -> list[tuple[str, str, int, int, str, tuple[tuple[int, int], ...]]]:
    """Every point the sentence uses (_singles), and every point that
    groups some of them (study/grammar_groups, plan 364), in the
    sentence's order, the wider first."""
    if tokens is None and sentence:
        tokens = morphology.tokenize(sentence)
    singles = _singles(sentence, tokens)
    grouped = grammar_groups.hits(tokens, singles)
    return sorted(singles + grouped, key=lambda h: (h[2], -(h[3] - h[2]))) if grouped else singles


def _singles(sentence: str, tokens) -> list[tuple[str, str, int, int, str, tuple[tuple[int, int], ...]]]:
    if not sentence:
        return []
    if tokens is None:
        tokens = morphology.tokenize(sentence)

    if not tokens:
        # Nothing can be called a marker without a tokenizer to say what
        # part of speech the hit landed on, and the containment rule
        # below needs to know a contiguous hit from a two-part one:
        # _legacy only ever reports contiguous ones, so each is written
        # on the one piece it spans.
        found = [(p, lv, s, e, "pattern", True, ((s, e),)) for p, lv, s, e in _legacy(sentence)]
    else:
        spans = {(t.start, t.end): t for t in tokens}
        firsts = {t.start: t for t in tokens}
        found = []
        for level, pattern, parts, _examples in _catalogue():
            if pattern in _RULE_ONLY:
                continue
            for start, end, _pos, contiguous, _spelling, segments in _shaped(sentence, tokens, level, pattern, parts):
                found.append((pattern, level, start, end,
                              _kind(pattern, spans.get((start, end))), contiguous, segments))
        # The second pass, on the same footing: a hit the first pass
        # also made is one hit (the dedupe below), a wider reading of
        # the same point wins, and a form inside a longer construction
        # is that one's (the containment rule below) -- the られ of
        # 食べさせられた is the causative-passive's, not a passive.
        for pattern, level, start, end, pieces in _form_hits(tokens, sentence=sentence):
            # A word-point's span may take in the ending it carries (the
            # copula's だった, ではない) and is still the word it starts on.
            token = spans.get((start, end)) or ((firsts.get(start)) if "〜" not in pattern else None)
            found.append((pattern, level, start, end, _kind(pattern, token), len(pieces) == 1, pieces))

    if tokens:
        found = [_through_negative(tokens, h) for h in found]
        found = [h for h in found if not (h[0] in _NEEDS_A_CLAUSE and _ends_its_sentence(tokens, h[3]))]
        # (A construction inside a longer one is that one's to explain --
        # the とは of とはいえ -- and the containment rule below settles it.)
        # (Only a construction that stands: the ちゃいけない of
        # なくちゃいけない, itself refused, excuses nothing inside it.)
        bare = [h for h in found if _refused(tokens, h[0], h[2], h[3], h[6])]
        # (Nor does the link of two clauses, written on a verb whole: the
        # potential refused in 感じられ、 stays refused, plan 364.)
        whole = [(h[2], h[3]) for h in found if h[5] and h not in bare and h[0] != "連用形 〜、〜"]
        refused = [h for h in bare
                   if not ("〜" in h[0] and any((s, e) != (h[2], h[3]) and s <= h[2] and h[3] <= e
                                                for s, e in whole))]
        # A refused reading takes with it the same point's shorter readings
        # from the same place: てはならな is てはならない cut short, and
        # no less the obligation's (plan 151).
        cut = {(h[0], h[2]) for h in refused if h[5]}
        found = [h for h in found if h not in refused and not (h[5] and (h[0], h[2]) in cut)]
    owned_parts: list[tuple[int, int]] = []
    if tokens:
        kept_parts = _parts_owned(found)
        # (a piece its whole owns still covers its particles: たとえ日曜日
        # でも's でも is たとえ〜ても's, its で no place, its も no "also",
        # plan 306)
        owned_parts = [(h[2], h[3]) for h in found if h not in kept_parts]
        found = kept_parts
    shadowed = _shadowed()
    plain_spans = {(h[2], h[3]) for h in found if not _sense(h[0])}
    found = [h for h in found
             if h[0] not in shadowed and not (_sense(h[0]) and h[0] not in _RULE_ONLY and (h[2], h[3]) in plain_spans)]
    # The で of ではない is the copula, not the particle of place or
    # means it is spelled like (plan 149).
    copula_de = {h[2] for h in found if h[0] == "です／だ" and sentence[h[2]:h[2] + 1] == "で" and h[3] - h[2] > 1}
    found = [h for h in found if not (h[0] == "で" and h[2] in copula_de)]
    # (...nor the で of a cause, where 〜で（理由） is read: で's lesson is a
    # place or a means, plan 272.)
    caused = {h[2] for h in found if h[0] in ("〜で（理由）", "〜くて／〜で")}
    found = [h for h in found if not (h[0] == "で" and h[2] in caused)]
    # (...nor a link where the て asks: え、待って、これ…, plan 272)
    asked = {h[2] for h in found if h[0] == "〜て／〜ないで（依頼）"}
    found = [h for h in found if not (h[0] == "〜て、〜て" and h[2] in asked)]
    # The に of について, にとって, によって is the compound particle's,
    # none of the moments, places or receivers に's lesson teaches -- but
    # only where the compound was found, so a に the tagger misreads
    # before 起きる (七時におきます) keeps its key (plan 151).
    if tokens:
        compound = {h[2] for h in found if h[0].startswith("〜に") and _compound_ni(tokens, h[2], h[3])}
        found = [h for h in found if not (h[0] == "に" and h[2] in compound)]
    # A point in several parts is read on its TIGHTEST parts, each part
    # used once: コーヒーか紅茶か、どちらがいいですか is コーヒー[か]紅茶[か]
    # and not the first か and the question's -- the widest reading won
    # before plan 150, and it lit a か that is no part of the choice.
    kept: list = []
    used: dict[tuple[str, str], list[tuple[int, int]]] = {}
    for h in sorted((h for h in found if not h[5]), key=lambda h: (h[3] - h[2], h[2])):
        taken = used.setdefault((h[0], h[1]), [])
        if any(a < d and c < b for a, b in h[6] for c, d in taken):
            continue
        taken.extend(h[6])
        kept.append(h)
    found = [h for h in found if h[5]] + kept
    found.sort(key=lambda h: (h[2], -(h[3] - h[2])))
    deduped: list[tuple[str, str, int, int, str, bool, tuple[tuple[int, int], ...]]] = []
    covered: dict[tuple[str, str], list[tuple[int, int]]] = {}
    for pattern, level, start, end, kind, contiguous, segments in found:
        seen = covered.setdefault((pattern, level), [])
        if any(s <= start and end <= e for s, e in seen):
            continue
        seen.append((start, end))
        deduped.append((pattern, level, start, end, kind, contiguous, segments))

    # 〜ても is never read on the て of a particle made of a verb (plan 306):
    # 持ち主にとっても is にとって and "too", 歴史についても について and "too".
    verb_particles = [(a, b) for p, _l, _s, _e, _k, _w, segs in deduped
                      if p.startswith(("〜に", "〜を", "〜と")) and p.endswith("て") for a, b in segs]
    deduped = [h for h in deduped if not (h[0] == "〜ても" and any(a <= h[2] < b for a, b in verb_particles))]

    # A point wholly inside a longer CONTIGUOUS one is that one's own
    # machinery, not a second rule: the と of 食べようとした is
    # 〜ようとする's と and never the conditional 〜と, and the ます inside
    # ました is the ました. A multi-part point explains nothing it
    # encloses -- もう〜ました reaches from もう to the end of the
    # sentence, and everything the learner is actually reading lies
    # between the two. Equal spans are left alone: two points really can
    # be written the same way, and a span cannot choose between them
    # (see _catalogue on the sense-qualified ones).
    #
    # A MARKER is kept whatever encloses it (plan 095): the が of
    # ことができます is the subject が, and the row that particle stands
    # on is where a learner asks what it is doing -- a row with nothing
    # to open was the one kind that went nowhere. The construction is
    # still reported over it, and a screen lists the construction's
    # parts beside its name.
    #
    # Except inside a WORD the catalogue files as a point of its own --
    # one written without 〜, 何か／誰か／どこか, だから, それから -- whose
    # letters are that word's: the か of 何か is not the question's か
    # (plan 149).
    #
    # And inside a construction made of particles alone (〜でも is で + も):
    # 誰でも's で is no particle of place, its も no "also".
    # And a form point (the volitional, the potential, the imperative) is
    # the form of the whole word it spans, not a construction: the
    # 〜こむ of 乗りこもう is the word's own second half (plan 188).
    words = [(s, e) for p, _l, s, e, _k, whole, _segs in deduped if whole and "〜" not in p]
    words += [(s, e) for s, e in owned_parts if tokens and _all_particles(tokens, s, e)]
    words += [(s, e) for p, _l, s, e, k, whole, _segs in deduped
              if whole and k != "marker" and _all_particles(tokens, s, e)]
    # And inside a word the deck teaches whole that the tokenizer writes
    # as a word and its particles (plan 272): the も of いつも is no
    # "also", the は of 実は no topic (card_lookup.resolve_whole_word).
    # A construction written on those letters alone is no more there: the
    # まで of いつまでも is no から〜まで. The adverbial form is: 非常に is
    # 非常 + に, the card's word and the lesson's (plan 272).
    # So with an idiom read whole (気になる): its particle and its verb
    # are the idiom's, and only the verb's own form stays a point (本題に
    # 入ろう's volitional). Not where a point is the idiom's very shape:
    # 味がする is 〜がする's own example (plan 272).
    if tokens:
        from study.card_lookup import idiom_spans, saying_spans, whole_word_spans
        wholes = whole_word_spans(tokens)
        idioms = [span for span in idiom_spans(tokens) if not any(
            h[0] in _OWNS_ITS_IDIOMS and any(span[1] <= a and b <= span[2] for a, b in h[6]) for h in deduped)]
        # (A saying keeps its particles and its last word's endings, and
        # a "from" から inside it -- 顔から火が出る; where any other point
        # is written in it, the saying is that point's, plan 272.)
        idioms += [(start, start, end) for start, endings, end in saying_spans(tokens) if not any(
            any(start <= a and b <= end for a, b in h[6])
            and not (h[4] == "marker" or h[0] in _SAYING_FORMS or all(endings <= a for a, _b in h[6])
                     or _a_case_particle(tokens, h[6]))
            for h in deduped)]
        words += [(s, e) for s, _tail, e in wholes + idioms]
        deduped = [h for h in deduped if h[0] == _ADVERBIAL or not any(
            tail <= a and b <= e for a, b in h[6]
            for _s, tail, e in wholes + ([] if h[0] in _WORD_FORMS else idioms))]
    deduped = [h for h in deduped if not (h[0] == "か" and _indefinite_ka(tokens, h[2]))]
    # (The "and then" of a て another construction is written with: the
    # て of からといって, of してはいけない -- a pair keeps its other て,
    # 混雑していて、…押されて動けなかった, plan 272.)
    def _owned(a: int, b: int, h) -> bool:
        # (〜てから's て still says "and then": 起きて公園を散歩してから
        # keeps its pair)
        return any(any(c <= a and b <= d for c, d in o[6]) for o in deduped
                   if o is not h and o[0] not in ("〜て、〜て", "〜てから") and o[4] != "marker"
                   and o[0] not in _WORD_FORMS)
    kept = []
    for h in deduped:
        if h[0] == "〜て、〜て" and any(_owned(a, b, h) for a, b in h[6]):
            rest = tuple((a, b) for a, b in h[6] if not _owned(a, b, h))
            if not rest:
                continue
            h = (h[0], h[1], rest[0][0], rest[-1][1], h[4], h[5], rest)
        kept.append(h)
    deduped = kept
    # And inside a construction that has fused its particle (plan 272):
    # the か of 鳴るが早いか asks nothing, the の of あるものの owns
    # nothing, the で of 急いだところで is no place. The row opens the
    # construction instead.
    fused = [(a, b) for p, _l, _s, _e, _k, _w, segs in deduped
             if p in _FUSED_PARTICLES for a, b in segs]
    words += fused
    # (... a particle's point as well: the が of 信じまいが is no "but")
    deduped = [h for h in deduped if not (h[0] not in _FUSED_PARTICLES and h[4] != "marker"
                                          and all(t.pos == "particle" for t in tokens or ()
                                                  if h[2] <= t.start and t.end <= h[3])
                                          and any(a <= h[2] and h[3] <= b for a, b in fused))]
    # (...and a particle the construction writes between its own letters,
    # whose bare point says what it no longer does: the も of にもかかわらず,
    # the に of ことにする, the は of てはいけません -- never the は and が of
    # 〜は〜が, each between the pattern's 〜 marks, plan 272)
    # (が and を keep their case inside it: the が of ことができます is the
    # subject's, the を of ふりをする the object's)
    sandwiched = {(t.start, t.end) for p, _l, _s, _e, k, _w, segs in deduped if k != "marker"
                  for t in tokens or () if t.pos == "particle" and t.surface not in ("が", "を")
                  and _sandwiched(p, t.surface) and any(a <= t.start and t.end <= b for a, b in segs)}
    return [
        _with_attributive_na(tokens, (pattern, level, start, end, kind, _around_marks(tokens, segments)))
        for pattern, level, start, end, kind, _c, segments in deduped
        if (kind == "marker" and not any((s, e) != (start, end) and s <= start and end <= e for s, e in words)
            and (start, end) not in sandwiched)
        or (kind != "marker" and not any(
            whole and (s, e) != (start, end) and s <= start and end <= e and _p not in _WORD_FORMS
            # (燃やしてしまえ: the order is the form of しまう, read inside
            # 〜てしまう as the volitional is inside 〜ておこう, plan 272)
            and not (pattern in ("命令形 〜ろ／〜え", "意向形 〜(よ)う") and (_p.startswith("〜て") or _p == "〜に行きます"))
            # (変わったんだろう: the guess is said of the explanation, and
            # both are named, plan 272)
            and not (pattern in ("〜だろう", "〜でしょう") and _p == "〜んです／〜のです")
            # (遅れてすみません: the て gives the reason, and the whole is how one
            # says sorry -- the single and the whole, both opened, plan 364)
            and not (pattern == "〜て（理由）" and _p == "〜てすみません／〜てごめん")
            # (何と言うのじゃ: the sage's じゃ, inside the explanation, plan 363)
            and not (pattern == "〜じゃ／〜のう（役割語）" and _p == "〜んです／〜のです")
            for _p, _l, s, e, _k, whole, _segs in deduped
        ))
    ]


# The constructions whose particles are their own, which the particle's
# lesson would misread there (plan 272): see the end of _detect.
_FUSED_PARTICLES = frozenset({"〜が早いか", "〜ものの", "〜たところで", "〜かのようだ", "〜のなんのって",
                              "〜ようが〜まいが",
                              # (済んだものを: the を of 〜ものを is no object;
                              # 開けるや否や lists nothing, plan 306)
                              "〜ものを", "〜や否や",
                              # (子どもではあるまいし: the copula's で, no place)
                              "〜ではあるまいし",
                              # (若さゆえに, 愛するがゆえの: に and の are the
                              # reason's own, no place and no owner, plan 314)
                              "〜ゆえに"})


def _around_marks(tokens, segments):
    """A point's pieces with any mark inside one cut out (plan 272): 〜と
    〜とどちらが written と、どちらが lights と and どちらが, never the
    comma between them."""
    marks = [(t.start, t.end) for t in tokens or () if t.pos == "symbol"]
    out = []
    for a, b in segments:
        inside = sorted((c, d) for c, d in marks if a < c and d < b)
        for c, d in inside:
            out.append((a, c))
            a = d
        out.append((a, b))
    return tuple(out) if isinstance(segments, tuple) else out


@lru_cache(maxsize=None)
def _sandwiched(pattern: str, particle: str) -> bool:
    """Whether a pattern writes the particle between letters of its own
    on both sides, fused (plan 272): も in 〜にもかかわらず, に in 〜ことに
    する -- never は in 〜は〜が, between two 〜."""
    for alt in alternatives(pattern):
        at = alt.find(particle)
        while at > 0:
            before, after = alt[at - 1], alt[at + len(particle):at + len(particle) + 1]
            if before not in "〜～（(・／ " and after and after not in "〜～（(・／ ）)":
                return True
            at = alt.find(particle, at + 1)
    return False


@lru_cache(maxsize=None)
def _opens_on_no(pattern: str) -> bool:
    """Whether a pattern is written from の or ん after the clause it
    takes: 〜ので, 〜のに, 〜のは〜だ, 〜の."""
    return "〜" in pattern and any(alt.lstrip("〜").startswith(("の", "ん")) for alt in alternatives(pattern))


# The particles a noun phrase ends in, which the copula's な follows as
# it follows a noun: 買ったばかりなのに, 少しだけなので (plan 272).
_NOMINAL_PARTICLES = frozenset({"ばかり", "だけ", "ほど", "くらい", "ぐらい", "のみ", "きり", "っきり"})


def _with_attributive_na(tokens, hit):
    """A point opening on の, its start moved back over the な a noun or a
    な-adjective takes before it (plan 266): 休みなので, 春なのに, 大切なのは
    -- "noun / な-adjective + な + ので". The な was a row that said nothing,
    in the very lessons of 〜ので, 〜のに and 〜のは〜だ; 〜んです／〜のです
    has read it so since plan 149."""
    pattern, level, start, end, kind, segments = hit
    if not _opens_on_no(pattern):
        return hit
    i, t = _tok_at(tokens, start)
    if t is None or i < 2 or t.surface not in ("の", "ん"):
        return hit
    na = tokens[i - 1]
    if not (_is_copula(na) and na.surface == "な" and _form_head(na.cform) == "連体形"
            and (tokens[i - 2].pos in _NOMINAL or tokens[i - 2].surface in _NOMINAL_PARTICLES
                 # (an adverb the copula follows is a noun there: はじめてなので)
                 or tokens[i - 2].pos == "adverb")):
        return hit
    first = (na.start, segments[0][1]) if segments else (na.start, end)
    return pattern, level, na.start, end, kind, (first, *segments[1:])
