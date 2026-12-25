"""No false key (plan 150).

A breakdown is read by someone who cannot check it. A rule it misses is
a rule left untaught, which the learner can still look up; a rule it
invents is a lesson about something that is not in the sentence, and
they will learn it. Plan 149 went after the misses. This file holds the
other half: every key the detector lights must be the one the sentence
uses.

Four layers, from the narrowest to the widest:

- **Edge cases**, one rule each, every one paired with the sentence that
  must NOT have the key: でも, とは and とか are two particles each to
  the tokenizer wherever they stand, so it is the detector's own rules
  that tell 誰でも ("anyone") from お茶でも ("tea or something").
- **A gold set**: sentences whose keys were read one by one and are held
  EXACTLY -- a key added or a key lost both fail.
- **Invariants** over every sentence the app teaches from (the lessons,
  the reading and dictation banks) and a slice of JMdict's examples:
  spans inside the sentence, pieces in order, every point a real
  catalogue entry, no punctuation lit, no refused shape anywhere.
- **Hostile input**: empty, blank, Latin, digits, emoji, a newline, a
  very long text -- never an exception, never a span out of range.
"""
import json
import sqlite3
import unittest
from pathlib import Path

from content.grammar_points_data import GRAMMAR_POINTS_BY_LEVEL, find
from study import grammar_detect, morphology


def found_in(sentence: str) -> dict[str, str]:
    """pattern -> the text it was found on (the first, if twice)."""
    out: dict[str, str] = {}
    for h in grammar_detect.hits(sentence):
        out.setdefault(h["pattern"], sentence[h["start"]:h["end"]])
    return out


def keys(sentence: str) -> set[tuple[str, str]]:
    return {(h["pattern"], sentence[h["start"]:h["end"]]) for h in grammar_detect.hits(sentence)}


ANY = "何でも／誰でも／いつでも／どこでも"
REQUEST = "〜て／〜ないで（依頼）"


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class QuestionWordDemoTests(unittest.TestCase):
    """でも after a question word is "any-" (the N4 point plan 150
    added); after a noun, an example offered or "even" (〜でも)."""

    def test_a_question_word_and_demo_is_any(self) -> None:
        for sentence, written in (("誰でも入れます。", "誰でも"), ("だれでも入れます。", "だれでも"),
                                  ("なんでも食べる。", "なんでも"), ("いつでも来てください。", "いつでも"),
                                  ("どこでも寝られる。", "どこでも"), ("どれでもいい。", "どれでも"),
                                  ("どちらでもいいです。", "どちらでも"), ("どうでもいい。", "どうでも"),
                                  ("いくらでもある。", "いくらでも"), ("何度でも言う。", "何度でも"),
                                  ("何人でも入れる。", "何人でも"), ("誰にでも分かる。", "誰にでも"),
                                  ("どこにでもある。", "どこにでも"), ("誰とでも話す。", "誰とでも")):
            with self.subTest(sentence=sentence):
                found = found_in(sentence)
                self.assertEqual(found.get(ANY), written)
                self.assertNotIn("〜でも", found)
                # its で is no particle of place, its も no "also"
                self.assertNotIn("で", found)
                self.assertNotIn("も", found)

    def test_nandemonai_is_the_copula_not_anything(self) -> None:
        # 何でもない, "it's nothing": the copula's でもない.
        for sentence in ("何でもない。", "何でもありません。"):
            with self.subTest(sentence=sentence):
                found = found_in(sentence)
                self.assertNotIn(ANY, found)
                self.assertNotIn("〜でも", found)
                self.assertIn("です／だ", found)

    def test_apparently_is_not_anything(self) -> None:
        found = found_in("何でも、彼は結婚したそうだ。")
        self.assertNotIn(ANY, found)
        self.assertNotIn("で", found)
        self.assertNotIn("も", found)

    def test_itsumademo_has_no_demo(self) -> None:
        # いつまでも, "for ever": まで + も, no で at all.
        self.assertNotIn(ANY, found_in("いつまでも待つ。"))

    def test_a_noun_and_demo_is_the_n5_point(self) -> None:
        for sentence in ("お茶でも飲みませんか。", "本でも読みましょう。", "子どもでも分かる。",
                         "今でも覚えている。", "休みの日でも、六時に起きます。"):
            with self.subTest(sentence=sentence):
                found = found_in(sentence)
                self.assertEqual(found.get("〜でも"), "でも")
                self.assertNotIn(ANY, found)

    def test_demo_that_is_not_the_n5_point(self) -> None:
        # で, then the first letter of もらった.
        self.assertNotIn("〜でも", found_in("学校でもらった本です。"))
        self.assertEqual(found_in("学校でもらった本です。").get("で"), "で")
        # A place + too: で of place, も "also".
        found = found_in("ここでも同じだ。")
        self.assertNotIn("〜でも", found)
        self.assertEqual((found.get("で"), found.get("も")), ("で", "も"))
        # The copula's で: "was a diplomat too", "is not a student either".
        for sentence, written in (("彼は外交官でもあった。", "でもあっ"), ("学生でもない。", "でもない")):
            with self.subTest(sentence=sentence):
                found = found_in(sentence)
                self.assertNotIn("〜でも", found)
                self.assertNotIn("で", found)
                self.assertEqual(found.get("です／だ"), written)
        # でも opening a sentence is "but", which the lesson says it is not.
        found = found_in("でも帰りは楽だよね。")
        self.assertFalse({"〜でも", "で", "も"} & found.keys())
        found = found_in("疲れた。でも楽しかった。")
        self.assertFalse({"〜でも", "で", "も"} & found.keys())


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class TowaTests(unittest.TestCase):
    """〜とは (N1): surprise after a clause, a definition after a noun.
    Everywhere else と + は is two particles."""

    def test_surprise(self) -> None:
        for sentence in ("彼が先生になるとは、思わなかった。", "まさか彼が犯人だとは。",
                         "一日でこんなに変わるとは。", "こんな所で会うとは、驚いた。",
                         "彼が来るとは思わなかった。", "彼が来るとは夢にも思わなかった。",
                         "彼が犯人だとは信じられない。", "彼が犯人だとは信じがたい。",
                         "あの彼が医者になるとは、思いもしなかった。",
                         "彼が優勝するとは、少しも想像できませんでした。", "三度も遅刻するとはね。"):
            with self.subTest(sentence=sentence):
                self.assertEqual(found_in(sentence).get("〜とは"), "とは")

    def test_definition(self) -> None:
        for sentence in ("友情とは、困った時に助け合うことだ。", "愛とは何か。", "幸せとは何だろう。",
                         "幸せとはこういうことだ。", "日本語とは、日本人の言葉です。",
                         "北極圏とは北極周辺の地域の事である。", "人生とは、一抹の泡みたいなものだ。",
                         "教育とは、人を育てることにほかならない。"):
            with self.subTest(sentence=sentence):
                self.assertEqual(found_in(sentence).get("〜とは"), "とは")

    def test_to_and_wa(self) -> None:
        for sentence in (
            "彼とは十年来の知り合いだ。",       # with him
            "私とは関係ない。",
            "東京とは違う。",                   # from Tokyo
            "田中さんとは何を話しましたか。",   # with Tanaka -- 何 asks something else
            "田中さんとは、昨日会いました。",
            "友達とは毎日会う。",
            "行くとは言っていない。",           # a quotation, and は contrasting it
            "勝ちたいとは思わない。",           # an opinion, in the present
            "彼が知っているとは知らない。",
            "うまくいくとは思えない。",
            "言うこととすることとは別問題だ。",  # A と B とは
            "毎日とは言わないまでも、週に一度は運動したい。",
        ):
            with self.subTest(sentence=sentence):
                self.assertNotIn("〜とは", found_in(sentence))

    def test_inside_a_longer_construction(self) -> None:
        # The とは of とはいえ and とは限らない is theirs to explain.
        self.assertIn("〜とはいえ", found_in("春とはいえ、朝晩はまだ冷える。"))
        self.assertNotIn("〜とは", found_in("春とはいえ、朝晩はまだ冷える。"))
        self.assertIn("〜とは限らない", found_in("高いものがいいとは限らない。"))
        self.assertNotIn("〜とは", found_in("食べ物で懐柔されるとは、限りませんからね。"))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class TokaAndKaKaTests(unittest.TestCase):

    def test_toka_lists_and_quotes(self) -> None:
        for sentence in ("りんごとかバナナとかが好きだ。", "映画とか見る？", "田中さんは来ないとか言っていた。"):
            with self.subTest(sentence=sentence):
                self.assertEqual(found_in(sentence).get("〜とか"), "とか")

    def test_nantoka_is_a_word(self) -> None:
        # "somehow", "not at all": no list, no "and", no question.
        for sentence in ("何とか間に合った。", "なんとか間に合った。", "何とも言えない。"):
            with self.subTest(sentence=sentence):
                self.assertFalse({"〜とか", "と", "か", "も", "〜か〜か"} & found_in(sentence).keys())
        # But 誰とも is "with anyone": と and も are the particles.
        self.assertEqual(found_in("誰とも話さない。").get("と"), "と")

    def test_a_choice_of_two_is_its_own_two_ka(self) -> None:
        hit = next(h for h in grammar_detect.hits("コーヒーか紅茶か、どちらがいいですか。")
                   if h["pattern"] == "〜か〜か")
        # コーヒー[か]紅茶[か], not the first か and the question's.
        self.assertEqual(hit["segments"], [(4, 5), (7, 8)])
        self.assertIn("〜か〜か", found_in("行くか行かないか決めて。"))

    def test_ka_that_offers_no_choice(self) -> None:
        for sentence in (
            "りんごとかバナナとかが好きだ。",   # the か of とか
            "何か食べましょうか。",             # "something", then a question
            "だれかけしましたか。",
            "どこかへ行きましたか。",
            "先生がいつ来るか知っていますか。",  # an embedded question
            "だれがこのえをかいたか分かりますか。",
            "兄が来るかどうか分かりません。",    # 〜かどうか's
            "本当かもしれないが、本当ではないかもしれない。",
            "パンか何か買ってきて。",            # 〜か何か's
            "年のせいか、最近すぐつかれる。",    # the か of つかれる
        ):
            with self.subTest(sentence=sentence):
                self.assertNotIn("〜か〜か", found_in(sentence))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class MultiPartTests(unittest.TestCase):
    """A point in several parts: each part a word of its own, the
    tightest reading, one clause."""

    def test_wa_ga_is_topic_then_subject(self) -> None:
        for sentence in ("田中さんは背が高い。", "わたしは中国語を話すことができます。", "私は日本語が好きです。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜は〜が", found_in(sentence))
        for sentence in (
            "日本語は話せることは話せるが、上手ではない。",  # the "but" が
            "この店は高いですが、おいしいです。",
            "ここではさわがないでほしい。",                  # が, a letter of さわがない
            "彼の信念は何事にも揺るがなかった。",
            "彼女はいないし、女性に手が早い。",              # two clauses
        ):
            with self.subTest(sentence=sentence):
                self.assertNotIn("〜は〜が", found_in(sentence))

    def test_te_te_links_two_clauses(self) -> None:
        for sentence in (
            "説明書の通りに組み立ててください。",  # 立て + て
            "手をあらってから、食べてください。",  # 〜てから's
            "まどを開けておいてください。",        # 〜ておく's
            "この服を着てみてもいいですか。",      # 〜てみる's
            "輸入量についての交渉は暗礁に乗り上げてしまった。",
        ):
            with self.subTest(sentence=sentence):
                self.assertFalse(any(h["pattern"] == "〜て、〜て" and len(h["segments"]) > 1
                                     for h in grammar_detect.hits(sentence)))

    def test_a_point_opens_the_next_sentence_too(self) -> None:
        hits = [h for h in grammar_detect.hits("もう食べました。もう寝ました。") if h["pattern"] == "もう〜ました"]
        self.assertEqual(len(hits), 2)
        # ...but a conjunction its lessons show only after a 。 stays there.
        self.assertNotIn("それに", found_in("感覚的にそれに違和感を感じる。"))
        self.assertNotIn("それで", found_in("それでも行く。"))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class FormTests(unittest.TestCase):

    def test_looks_like_and_hearsay(self) -> None:
        for sentence, written in (("雨が降りそうだ。", "そうだ"), ("おいしそうなケーキを買った。", "そうな"),
                                  ("元気そうですね。", "そうです"), ("よさそうだ。", "そうだ"),
                                  ("興味なさそうな顔をした。", "そうな")):
            with self.subTest(sentence=sentence):
                found = found_in(sentence)
                self.assertEqual(found.get("〜そうです"), written)
                self.assertNotIn("〜そうだ（伝聞）", found)
        # After a plain form it is hearsay, whatever the tokenizer tags.
        for sentence in ("雨が降るそうだ。", "駅の前に新しい店ができるそうだ。", "ビルは結局医大に行くそうだ。",
                         "おいしいそうです。", "そうです。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("〜そうです", found_in(sentence))
        self.assertIn("〜そうだ（伝聞）", found_in("雨が降るそうだ。"))

    def test_a_negative_ending_is_the_constructions(self) -> None:
        for sentence, pattern, written in (
            ("電車にまにあわないかもしれない。", "〜かもしれません", "かもしれない"),
            ("ここで撮ってはいけない。", "〜てはいけません", "てはいけない"),
            ("行かなければならない。", "〜なければなりません", "なければならない"),
        ):
            with self.subTest(sentence=sentence):
                hits = grammar_detect.hits(sentence)
                self.assertIn((pattern, written), {(h["pattern"], sentence[h["start"]:h["end"]]) for h in hits})
                # No plain negative of its own on the construction's ない.
                construction = next(h for h in hits if h["pattern"] == pattern)
                self.assertFalse(any(h["pattern"] == "ない形 〜ない" and h["start"] >= construction["start"]
                                     and h["end"] <= construction["end"] for h in hits))

    def test_mo_after_a_counter_is_no_also(self) -> None:
        for sentence in ("何度も言った。", "何人も来た。", "何年も争った。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("も", found_in(sentence))
        # 何も〜ない is in も's own lesson ("nothing at all").
        self.assertIn("何も／誰も〜ない", found_in("何も食べない。"))

    def test_the_request_and_what_is_not_one(self) -> None:
        # (待って opening what is said is "wait" before a comma too, and a
        # request may end on whoever is asked, plan 272.)
        for sentence, written in (("行かないで！", "ないで"), ("ちょっと待って。", "て"), ("忘れないでね。", "ないで"),
                                  ("見てよ。", "て"), ("足跡を辿って会いにきて", "て"), ("待って、すぐ行くから。", "て"),
                                  ("よく聞いて、ソラ。", "て")):
            with self.subTest(sentence=sentence):
                self.assertEqual(found_in(sentence).get(REQUEST), written)
        # "without doing" needs a clause after it.
        self.assertNotIn("〜ないで", found_in("行かないで！"))
        for sentence in ("電車が遅れて。", "お腹が空いて…", "食べて、寝た。", "食べて、すぐ寝た。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn(REQUEST, found_in(sentence))
        # A link and a request in one line: only the last て asks.
        link = [h for h in grammar_detect.hits("足跡を辿って会いにきて") if h["pattern"] == "〜て、〜て"]
        self.assertEqual([(h["start"], h["end"]) for h in link], [(5, 6)])

    def test_a_copula_ni_after_a_noun_is_left_unlit(self) -> None:
        """平和に is "for peace" before 役立つ and "peacefully" before
        暮らす, and the tokenizer calls both the copula's に: nothing
        in the letters says which, so neither is taught (a miss,
        pinned here so it is never "fixed" into a guess)."""
        for sentence in ("世界平和に役立つ。", "平和に暮らす。"):
            with self.subTest(sentence=sentence):
                self.assertFalse({"に", "〜く／〜に（副詞形）"} & found_in(sentence).keys())
        # A 形状詞's に is the adverbial form.
        self.assertEqual(found_in("静かに歩く。").get("〜く／〜に（副詞形）"), "に")


# Plan 151: eight reviewers read 1,837 hits sampled over every point the
# detector lights, each against the point's own lesson, and flagged 213.
# Every class they found is here as the sentence that showed it, beside
# the sentence where the same point IS at work: (sentence, point, lit?).
REVIEWED = [
    ("しゅくだいをしなくちゃいけない。", "〜ちゃいけない／〜じゃいけない", False),
    ("しゅくだいをしなくちゃいけない。", "〜なきゃ／〜なくちゃ", True),
    ("しゅくだいをしなくちゃいけない。", "可能形 〜(ら)れる", False),
    ("君は、すぐ警察に出頭しなくてはならない。", "〜てはならない", False),
    ("君は、すぐ警察に出頭しなくてはならない。", "〜なくてはいけない", True),
    ("行かなければいけない。", "〜ば", False),
    ("行かなければいけない。", "可能形 〜(ら)れる", False),
    ("行かなければいけない。", "〜なくてはいけない", True),
    ("静かでなければいけない。", "〜なくてはいけない", True),
    ("こうした２国間の紛争は、国際法に従って解決されなければならない。", "〜なければなりません", True),
    ("分からなければ、先生に聞けばいい。", "〜ば", True),
    ("そんなことをしてはいけない。", "〜てはいけません", True),
    ("もう行かなくちゃ、時間がない。", "〜ないで", False),
    ("もう行かなくちゃ、時間がない。", "もう〜ない", False),
    ("もう食べたくない。", "もう〜ない", True),
    ("今日、雨がふらなくてよかったですね。", "〜なきゃ／〜なくちゃ", False),
    ("今日、雨がふらなくてよかったですね。", "〜なくて", True),
    ("つまり、今日は残業しなくていいということですね。", "〜なくて", False),
    ("つまり、今日は残業しなくていいということですね。", "〜ていく／〜てくる", False),
    ("家を出ようとしたとき、電話が鳴った。", "意向形 〜(よ)う", False),
    ("家を出ようとしたとき、電話が鳴った。", "〜ようとする", True),
    ("誰がなんと言おうと彼女は自説を曲げない。", "意向形 〜(よ)う", False),
    ("遅刻しようものなら、部長にひどく怒られる。", "意向形 〜(よ)う", False),
    ("そろそろ帰ろう。", "意向形 〜(よ)う", True),
    ("来週から運動しようと思います。", "意向形 〜(よ)う", True),
    ("きのうは十時間もねました。", "〜も（強調）", True),
    ("きのうは十時間もねました。", "も", False),
    ("パーティーにはだれ一人も来なかった。", "〜も（強調）", True),
    ("寝室が十二もあります。", "〜も（強調）", True),
    ("わたしも学生です。", "も", True),
    ("わたしも学生です。", "〜も（強調）", False),
    ("きのうは何も買いませんでした。", "も", True),
    ("きのうは何も買いませんでした。", "〜も（強調）", False),
    ("鞍馬は、力よりもバランス感覚が必要です。", "も", False),
    ("彼は家族も同然の友人だ。", "も", False),
    ("今から出かけるところだ。", "〜かける", False),
    ("かぜのときは、むりをしないことだ。", "〜ことだ", True),
    ("彼の強みは、あきらめないことだ。", "〜ことだ", False),
    ("その話が本当だとしたら、大変なことだ。", "〜ことだ", False),
    ("大切なのは毎日習うことだ。", "〜ことだ", False),
    # a definition after とは, as the point's tour sets it apart; a
    # quotation's とは goes on to its verb (plan 319)
    ("「ゆずる」とは、自分の席などを人にあげることだ。", "〜ことだ", False),
    ("やめろとは言わないが、少し休むことだ。", "〜ことだ", True),
    ("ちょうど食事が終わったところです。", "〜たところ", False),
    ("先生に相談したところ、すぐに解決した。", "〜たところ", True),
    ("その本は読んだことは読んだが、よく覚えていない。", "〜ことは〜が", True),
    ("行かないことはないが、あまり行きたくない。", "〜ことは〜が", False),
    ("忠告を与えることは出来るが、行動を起こさせることはできない。", "〜ことは〜が", False),
    ("顔といわず手といわず、泥だらけだった。", "〜という", False),
    ("好きなように行き来していいですよ。", "〜ように", False),
    ("教官は私に毎日運動するように勧めた。", "〜ように", False),
    ("毎朝走ることにしました。", "〜にします", False),
    ("毎朝走ることにしました。", "〜ことにする", True),
    ("詳しい内容につきましては、担当者からご説明いたします。", "〜につき", False),
    ("道を間違えたばかりに、電車に乗り遅れた。", "〜たばかり", False),
    ("責任者たるもの、逃げてはならない。", "〜たるもの", True),
    ("適切な話題の最たるものは天気です。", "〜たるもの", False),
    ("この本は興味津々たるものがあって飽きない。", "〜たるもの", False),
    ("一日とて、彼を忘れたことはない。", "〜ことはない", False),
    ("そんなに心配することはない。", "〜ことはない", True),
    ("四人の中で、わたしがいちばん小さいです。", "〜の中で", True),
    ("かぞくの中で、だれがりょうりをしますか。", "〜の中で", True),
    ("電車の中でねてしまいました。", "〜の中で", False),
    ("寝不足はじこにつながりかねません。", "〜かねる", False),
    ("日本人がみんな漢字に強いとは限らない。", "助数詞 〜つ／〜人／〜枚", False),
    ("彼はいわゆる文化人である。", "助数詞 〜つ／〜人／〜枚", False),
    ("数人の子供が砂浜で遊んでいる。", "助数詞 〜つ／〜人／〜枚", True),
    ("学生が五人います。", "助数詞 〜つ／〜人／〜枚", True),
    ("今日は、雲ひとつない青空だ。", "助数詞 〜つ／〜人／〜枚", True),
    ("日本の文化について研究しています。", "に", False),
    ("日本の文化について研究しています。", "〜について", True),
    ("七時におきます。", "に", True),
    ("もう二度と、あの店には行くまい。", "と", False),
    ("二度と同じ失敗はするまいと決めた。", "〜と同じ", False),
    ("彼は医者として世界中で働いてきた。", "と", False),
    ("彼は医者として世界中で働いてきた。", "〜として", True),
    ("言うこととすることとは別問題だ。", "と", True),
    ("そのかさはわたしのです。", "〜んです／〜のです", False),
    ("つまり、あなたは反対なのですね。", "〜んです／〜のです", True),
    ("先生はもうお帰りになりました。", "お〜になる／お〜する", True),
    ("先生はもうお帰りになりました。", "〜くなる／〜になる", False),
    ("開店にあたって、多くの方にお世話になりました。", "〜くなる／〜になる", False),
    ("お金があれば幸せになるわけではない。", "お〜になる／お〜する", False),
    ("お名前の綴りを教えてください。", "お〜ください", False),
    ("本件についての率直なご意見をお聞かせください。", "お〜ください", True),
    ("ご来社の際に、受付にお声がけください。", "お〜ください", True),
    ("今日は春らしい、いい天気だ。", "〜らしい（典型）", True),
    ("あの茶色の犬はまだ子犬らしいです。", "〜らしい（典型）", False),
    ("兄は一時間も歌いつづけました。", "可能形 〜(ら)れる", False),
    ("片づけるそばから、子どもが部屋を散らかす。", "可能形 〜(ら)れる", False),
    ("日本語が少し話せます。", "可能形 〜(ら)れる", True),
    ("彼は大きな市立病院に勤務しておられます。", "受身形 〜られる", False),
    ("男女間に不均等が存在することは許されるべきではない。", "〜べきだ", True),
    ("子どもはないたかと思うと、もう笑っている。", "ない形 〜ない", False),
    ("朝は４脚、昼は２脚、そして夕は３脚で歩くものは何か。", "何か／誰か／どこか", False),
    ("それについては知る由もなかった。", "それに", False),
    ("花は今や真っ盛りです。", "や", False),
    # a shop written in kana, which no second noun follows, and a list (plan 274)
    ("わたしのうちのちかくに、小さいパンやがあります。", "や", False),
    ("日よう日に、母と駅の前のくつやへ行きました。", "や", False),
    ("あそこはパンやです。", "や", False),
    ("パンやケーキを買いました。", "や", True),
    ("店には花や、かばんや、とけいがありました。", "や", True),
    ("ほかに質問はありませんか。", "〜ませんか", False),
    ("今日は少しさむけがする。", "〜がする", True),
    ("私はおばあちゃんがするのを見てウールの紡ぎ方を覚えました。", "〜がする", False),
    ("この文は二通りに解釈することができる。", "〜通りに", False),
    ("彼が外人客の接待にあたっている。", "〜にあたって", False),
    ("出発にあたって、家族に手紙を書いた。", "〜にあたって", True),
    ("かなり大勢の学生がアメリカの風物に興味をもっている。", "〜をもって", False),
    ("舞踊がみたいのですが情報をください。", "〜みたいだ", False),
    ("夏の山では目に見えるものはすべて緑一色です。", "〜に見える", False),
    ("彼女は野菜と玄米を常食としている。", "〜として", False),
    ("ドアを開けようとしたら、ドアの握りがとれた。", "〜としたら", False),
    ("あのツアー、キャンセル待ちの状態だって。", "〜だって", False),
    ("ところで、駅前に新しい店ができたそうですよ。", "〜ができます", True),
    ("母はフランス語ができます。", "〜ができます", True),
    ("新しい制度に関して、質問はありませんか。", "〜ませんか", False),
    ("兄が静かなのに対して、弟はよく話す。", "〜のに", False),
    ("目先の利益だけにとらわれてはいけない。", "〜だけに", False),
    # the tagger's "um" (あの、すみません) and its demonstrative (あの高い山)
    ("あの、すみません。", "この／その／あの／どの", False),
    ("あの高い山が見えますか。", "この／その／あの／どの", True),
    ("昨日、あの店に行った。", "この／その／あの／どの", True),
]


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class ReviewedTests(unittest.TestCase):

    def test_every_reviewed_case(self) -> None:
        for sentence, pattern, lit in REVIEWED:
            with self.subTest(sentence=sentence, pattern=pattern):
                self.assertEqual(pattern in found_in(sentence), lit)

    def test_a_refused_reading_takes_its_shorter_readings(self) -> None:
        """てはならな is てはならない cut short: when the whole reading is
        refused, no letter-shorter one of the same point stands at the
        same place."""
        for sentence, pattern in (("君は、すぐ警察に出頭しなくてはならない。", "〜てはならない"),
                                  ("毎朝走ることにしました。", "〜にします"),
                                  ("一日とて、彼を忘れたことはない。", "〜ことはない")):
            with self.subTest(sentence=sentence):
                self.assertNotIn(pattern, found_in(sentence))

    def test_the_counted_mo_is_its_own_point(self) -> None:
        self.assertTrue(grammar_detect.can_find("〜も（強調）"))
        self.assertEqual(found_in("駅まで一時間もかかりました。").get("〜も（強調）"), "一時間も")
        self.assertEqual(found_in("何年間も争った。").get("〜も（強調）"), "何年間も")

    def test_the_halves_the_must_lesson_names(self) -> None:
        for sentence, written in (("行かなくてはならない。", "なくてはならない"),
                                  ("行かなければいけません。", "なければいけません"),
                                  ("学生でなくてはならない。", "なくてはならない")):
            with self.subTest(sentence=sentence):
                self.assertEqual(found_in(sentence).get("〜なくてはいけない"), written)
        # なければならない stays 〜なければなりません's.
        self.assertNotIn("〜なくてはいけない", found_in("行かなければならない。"))

    def test_a_point_that_opens_a_sentence_opens_a_clause(self) -> None:
        self.assertEqual(found_in("もう二度と、あの店には行くまい。").get("この／その／あの／どの"), "あの")
        self.assertEqual(found_in("高くても、この本は買います。").get("この／その／あの／どの"), "この")

    def test_soretomo_is_or(self) -> None:
        hits = found_in("コーヒーにしますか、それとも紅茶にしますか。")
        self.assertFalse({"これ／それ／あれ／どれ", "と", "も"} & hits.keys())
        self.assertEqual(found_in("それも大切だ。").get("これ／それ／あれ／どれ"), "それ")

    def test_iku_has_no_i_onbin(self) -> None:
        """行って, never 行いて: ていい is て + いい, no 〜ていく."""
        self.assertNotIn("〜ていく／〜てくる", found_in("好きなように行き来していいですよ。"))
        self.assertIn("〜ていく／〜てくる", found_in("鳥が飛んでいった。"))


# Plan 152: what the detector could not see. Each point beside the
# sentence where it must stay unlit.
HEARSAY = [
    ("友だちの話では、あの店はおいしいそうです。", "〜そうだ（伝聞）", True),
    ("明日は一日中雨だそうです。", "〜そうだ（伝聞）", True),
    ("あの先生はとてもきびしいそうです。", "〜そうだ（伝聞）", True),
    ("田中さんは来月、国へ帰るそうだ。", "〜そうだ（伝聞）", True),
    ("行ったそうです。", "〜そうだ（伝聞）", True),
    ("行かないそうです。", "〜そうだ（伝聞）", True),
    ("静かだそうです。", "〜そうだ（伝聞）", True),
    ("できるそうです。", "〜そうだ（伝聞）", True),
    ("できるそうです。", "〜そうです", False),
    ("雨が降りそうです。", "〜そうだ（伝聞）", False),
    ("雨が降りそうです。", "〜そうです", True),
    ("この料理はおいしそうです。", "〜そうだ（伝聞）", False),
    ("おいしそうなケーキ。", "〜そうです", True),
    ("そうですね。", "〜そうだ（伝聞）", False),
    ("そうですね。", "〜そうです", False),
    ("そうだ、いい考えがある。", "〜そうだ（伝聞）", False),
    ("彼もそう思う。", "〜そうだ（伝聞）", False),
]

EMBEDDED = [
    ("先生がいつ来るか知っていますか。", "〜か（間接疑問）", True),
    ("何を買うか、まだ分かりません。", "〜か（間接疑問）", True),
    ("駅がどこにあるか教えてください。", "〜か（間接疑問）", True),
    ("だれがこのえをかいたか分かりますか。", "〜か（間接疑問）", True),
    ("何をしているのか分からない。", "〜か（間接疑問）", True),
    ("いつ来るかが問題だ。", "〜か（間接疑問）", True),
    ("どうなるか心配だ。", "〜か（間接疑問）", True),
    ("犯人は誰か分からない。", "〜か（間接疑問）", True),
    ("犯人は誰か分からない。", "何か／誰か／どこか", False),
    ("どちらがいいか決めてください。", "〜か（間接疑問）", True),
    ("先生がいつ来るか知っていますか。", "か", True),
    ("いつ来るか。", "〜か（間接疑問）", False),
    ("何か食べたい。", "〜か（間接疑問）", False),
    ("誰かが来た。", "〜か（間接疑問）", False),
    ("いつか行きたい。", "〜か（間接疑問）", False),
    ("どうかお願いします。", "〜か（間接疑問）", False),
    ("行くかどうか分からない。", "〜か（間接疑問）", False),
    ("行くかどうか分からない。", "〜かどうか", True),
    ("いつ来ますか知っていますか。", "〜か（間接疑問）", False),
    ("何が起こるかもしれない。", "〜か（間接疑問）", False),
    ("なんというか、変な人だ。", "〜か（間接疑問）", False),
    ("誰か知っていますか。", "〜か（間接疑問）", False),
    ("誰か知っていますか。", "何か／誰か／どこか", True),
    ("彼が来るか聞いた。", "〜か（間接疑問）", False),
    ("何だか変だ。", "か", False),
]

# A point in the other spelling (grammar_detect._SPELLINGS), and the
# same letters where they are another word: を持って is "holding", に渡って
# "crossing to", 時 read じ, 駅に止まらず a train not stopping.
SPELLED = [
    # (plan 335: よう in kanji; 同様, 仕様 and 様子 are words of their own)
    ("夢の様な時間を過ごした。", "〜ような", True),
    ("雪の様に白い道を歩いた。", "〜ような", True),
    ("毎日走る様にしている。", "〜ようにする", True),
    ("同様の問題が起きた。", "〜ような", False),
    ("様子を見ましょう。", "〜ような", False),
    # (plan 272: 初めて in kanji after the て form)
    ("健康は失って初めてその価値がわかる。", "〜てはじめて", True),
    # (plan 272: in kana, as a picture book writes it; 前 in kanji)
    ("ほんをよむのがすきです。", "〜のが好きです", True),
    ("寝る前に歯をみがきます。", "〜まえに", True),
    ("係員の指示に従って、外へ出てください。", "〜にしたがって", True),
    ("会議は三日間に渡って開かれた。", "〜にわたって", True),
    ("工事は長期に亘って続いた。", "〜にわたって", True),
    ("彼は若い頃アメリカに渡って暮らした。", "〜にわたって", False),
    ("ボールが頭に当たって、痛かった。", "〜にあたって", False),
    ("雨に当たって、風邪をひいた。", "〜にあたって", False),
    ("各地の名所を巡って、写真を撮った。", "〜をめぐって", False),
    ("本日を以て閉店いたします。", "〜をもって", True),
    ("カバンを持って出かけた。", "〜をもって", False),
    ("ファンの期待に応えて、彼は勝った。", "〜にこたえて", True),
    ("心を込めて手紙を書いた。", "〜をこめて", True),
    ("年齢に関わらず、だれでも参加できます。", "〜にかかわらず", True),
    ("雨にも関わらず、試合は行われた。", "〜にもかかわらず", True),
    ("被害は国内に留まらず、海外にも広がった。", "〜にとどまらず", True),
    ("兄が働き者なのに引き換え、弟は怠け者だ。", "〜にひきかえ", True),
    ("その光景は見るに堪えない。", "〜にたえない", True),
    ("年を取るに連れて、体力が落ちた。", "〜につれて", True),
    ("子供を公園に連れて行った。", "〜につれて", False),
    ("子供と雖も、規則は守らなければならない。", "〜といえども", True),
    ("その暑さと言ったらない。", "〜といったらない", True),
    ("日本語を話す事が出来ます。", "〜ことができます", True),
    ("母はフランス語が出来ます。", "〜ができます", True),
    ("ここに名前を書いて下さい。", "〜てください", True),
    ("水を下さい。", "〜をください", True),
    ("こちらでお待ち下さい。", "お〜ください", True),
    ("彼が知らない訳がない。", "〜わけがない", True),
    ("彼はもう着いている筈です。", "〜はずです", True),
    ("健康の為に、毎日歩いている。", "〜ために", True),
    ("先生のお陰で、合格できました。", "〜おかげで", True),
    ("新しい車が欲しいです。", "〜がほしいです", True),
    ("もっと勉強して欲しい。", "〜てほしい", True),
    ("昨日は食べ過ぎた。", "〜すぎる", True),
    ("約束の時間が過ぎた。", "〜すぎる", False),
    ("それは言い訳に過ぎない。", "〜にすぎない", True),
    ("事実にそくして判断する。", "〜に即して", True),
    ("前回の反省をふまえて、計画を立てた。", "〜を踏まえて", True),
    ("早く行くにこしたことはない。", "〜に越したことはない", True),
    ("急いでいる時にかぎって、電車が遅れる。", "〜に限って", True),
    ("この問題は日本にかぎらず、世界中で起きている。", "〜に限らず", True),
    ("高いものがいいとはかぎらない。", "〜とは限らない", True),
    ("人口の増加にともなって、住宅が足りなくなった。", "〜に伴って", True),
    ("調査にもとづいて、計画を立て直した。", "〜に基づいて", True),
    ("年齢をとわず、だれでも応募できる。", "〜を問わず", True),
    ("収入におうじて、税金が決まる。", "〜に応じて", True),
    ("雨にくわえて、風も強くなった。", "〜に加えて", True),
    ("タバコを口にくわえて歩いていた。", "〜に加えて", False),
    ("開会にさきだって、選手の紹介があった。", "〜に先立って", True),
    ("予想にはんして、試合は負けた。", "〜に反して", True),
    ("友人をつうじて、その会社を知った。", "〜を通じて", True),
    ("出発にさいして、荷物を確認した。", "〜に際して", True),
    ("川にそって、道が続いている。", "〜に沿って", True),
    ("そんなのうそにきまっている。", "〜に決まっている", True),
    # after a count it is 決まる's « set for », as the tour says (plan 319)
    ("出発の時間は、もう九時に決まっている。", "〜に決まっている", False),
    ("会議は三日に決まっている。", "〜に決まっている", False),
    ("彼は遅れるに決まっている。", "〜に決まっている", True),
    ("先生にたいして失礼なことを言った。", "〜に対して", True),
    ("この問題にかんして、意見を聞きたい。", "〜に関して", True),
    ("去年にくらべて、今年は暑い。", "〜に比べて", True),
    ("彼は年より若くみえる。", "〜に見える", False),
    ("彼女は学生にみえる。", "〜に見える", True),
    ("窓から山がみえる。", "〜が見える／〜が聞こえる", True),
    ("鳥の声がきこえる。", "〜が見える／〜が聞こえる", True),
    ("明日は雨だとおもいます。", "〜と思います", True),
    ("この本はとてもおもしろい。", "〜と思います", False),
    ("友だちと映画を見にいきます。", "〜に行きます", True),
    ("いきなり雨が降ってきた。", "〜に行きます", False),
    ("成功するかどうかは君の努力しだいだ。", "〜次第だ", True),
    ("予定どおりに出発した。", "〜通りに", True),
    ("子供の時、よく川で泳いだ。", "〜とき", True),
    ("七時に起きた。", "〜とき", False),
    ("時は金なり。", "〜とき", False),
    ("この研究所で働いている。", "〜ところだ", False),
    ("ここは静かな所だ。", "〜ところだ", False),
    ("先生のお蔭で、合格できました。", "〜おかげで", True),
    ("心を籠めて手紙を書いた。", "〜をこめて", True),
    ("年齢に拘わらず、だれでも参加できます。", "〜にかかわらず", True),
    ("雨にも拘わらず、試合は行われた。", "〜にもかかわらず", True),
    ("兄に引きかえ、弟は怠け者だ。", "〜にひきかえ", True),
    ("本日を以って閉店いたします。", "〜をもって", True),
    ("言われたとおりにした。", "〜通りに", True),
    ("この電車は小さな駅に止まらず、終点まで行く。", "〜にとどまらず", False),
]


# Plan 152's review: three reviewers wrote ~2,300 sentences against the
# three rules. What they broke, each with the sentence where the point
# is at work. Where a spelling was more often the verb than the point
# (に当たって, を巡って, と言っても, 所, 耐えない) it was taken out, and
# its kana is what stays keyed.
REVIEWED_152 = [
    ("彼は飲みたそうだ。", "〜そうです", True),
    ("彼は飲みたそうだ。", "〜そうだ（伝聞）", False),
    ("会いたそうです。", "〜そうです", True),
    ("彼は話したそうだ。", "〜そうだ（伝聞）", True),
    ("彼は食べたそうだった。", "〜そうです", True),
    ("彼は食べたそうだった。", "〜そうだ（伝聞）", False),
    ("彼は飲みたそうな顔だ。", "〜そうです", True),
    ("ケーキを食べたそうに見ていた。", "〜そうです", True),
    ("使いやすいそうだ。", "〜そうだ（伝聞）", True),
    ("使いやすいそうだ。", "〜そうです", False),
    ("わかりやすいそうです。", "〜そうだ（伝聞）", True),
    ("男らしいそうだ。", "〜そうだ（伝聞）", True),
    ("雨だそうで、試合は中止になった。", "〜そうだ（伝聞）", True),
    ("帰国するそうである。", "〜そうだ（伝聞）", True),
    ("彼、来るそうよ。", "〜そうだ（伝聞）", True),
    ("部長、会社を辞めるそうじゃないですか。", "〜そうだ（伝聞）", True),
    ("行くそうでした。", "〜そうだ（伝聞）", False),
    ("かいそうを食べると体にいい。", "〜そうです", False),
    ("そうね。", "〜そうだ（伝聞）", False),
    ("彼は何か知っているようだ。", "〜か（間接疑問）", False),
    ("彼は何か知っているようだ。", "何か／誰か／どこか", True),
    ("田中さんが何か知っていますか。", "〜か（間接疑問）", False),
    ("今日は何か教えてもらえますか。", "〜か（間接疑問）", False),
    ("彼女はいつか教えてくれると言った。", "〜か（間接疑問）", False),
    ("漢字をいくつか覚えた。", "〜か（間接疑問）", False),
    ("その問題は何度か説明した。", "〜か（間接疑問）", False),
    ("彼の家族なら何人か知っている。", "〜か（間接疑問）", False),
    ("何度も彼が来るか確認した。", "〜か（間接疑問）", False),
    ("どうしても彼が来るか知りたい。", "〜か（間接疑問）", False),
    ("誰にも言わずに彼が来るか確かめた。", "〜か（間接疑問）", False),
    ("いつまでも彼が待っているか心配だった。", "〜か（間接疑問）", False),
    ("どうすればいいのかわからない。", "〜か（間接疑問）", True),
    ("どう行けばいいか教えて。", "〜か（間接疑問）", True),
    ("何を食べようか迷っている。", "〜か（間接疑問）", True),
    ("何を食べたいか言ってください。", "〜か（間接疑問）", True),
    ("どこにあるかお教えください。", "〜か（間接疑問）", True),
    ("何が起きたのか、誰にも分からなかった。", "〜か（間接疑問）", True),
    ("空が青いのはなぜか知っていますか。", "〜か（間接疑問）", True),
    ("会議が何時からか確認してください。", "〜か（間接疑問）", True),
    ("これが誰のか分かりますか。", "〜か（間接疑問）", True),
    ("いかに生きるべきかを考える。", "〜か（間接疑問）", True),
    ("これは何か分かりますか。", "〜か（間接疑問）", True),
    ("原因は何か調べる。", "〜か（間接疑問）", True),
    ("どこの誰か知らないが、親切な人だ。", "何か／誰か／どこか", False),
    ("どこの誰か知らないが、親切な人だ。", "〜か（間接疑問）", True),
    ("いつの間にか寝ていた。", "か", False),
    ("どこからか音が聞こえる。", "か", False),
    ("何度かに分けて払う。", "か", False),
    ("今日は何曜日か分かりますか。", "〜か〜か", False),
    ("それが本当かどうか確かめよう。", "〜かどうか", True),
    ("それが本当かどうか確かめよう。", "か", False),
    ("だれか来てください。", "何か／誰か／どこか", True),
    ("なにか食べたい。", "何か／誰か／どこか", True),
    ("毎日の残業が体に応えてきた。", "〜にこたえて", False),
    ("銃に弾を込めて撃った。", "〜をこめて", False),
    ("政治に関わらずに生きていきたい。", "〜にかかわらず", False),
    ("鳥は枝に留まらずに飛んで行った。", "〜にとどまらず", False),
    ("商品券を現金に引き換えてもらった。", "〜にひきかえ", False),
    ("子供を公園に連れて出かけた。", "〜につれて", False),
    ("右に見えるのが東京タワーです。", "〜に見える", False),
    ("先生が見えました。", "〜が見える／〜が聞こえる", False),
    ("駅前の通りにある店に行った。", "〜通りに", False),
    ("昨日行った所はとても良かった。", "〜たところ", False),
    ("抽選に当たって、旅行に行けた。", "〜にあたって", False),
    ("自転車が電柱に当たって倒れた。", "〜にあたって", False),
    ("島を巡って旅をしながら、意見を交わした。", "〜をめぐって", False),
    ("彼に何と言っても無駄だ。", "〜といっても", False),
    ("この家は地震に耐えない造りだ。", "〜にたえない", False),
    ("くちにくわえて歩いていた。", "〜に加えて", False),
    ("彼は事件に関わりがある。", "〜にかかわる", False),
    ("それは命に関わる問題だ。", "〜にかかわる", True),
    ("もう少しで電車に乗り遅れるところだった。", "〜ところだ", False),
    ("もう少しで電車に乗り遅れるところだった。", "〜ところだった", True),
    ("明日は休みということだ。", "〜ことだ", False),
    ("彼は親切すぎる。", "〜すぎる", True),
    ("三時過ぎに来た。", "〜すぎる", False),
    ("戦争は十年以上に渡って続いた。", "〜にわたって", True),
    ("工事は半年に渡って続いた。", "〜にわたって", True),
    ("花は夏から秋に渡って咲く。", "〜にわたって", True),
    ("そんなわけがない。", "〜わけがない", True),
    ("そんな筈がない。", "〜はずがない", True),
    ("彼女は選手であると言っても過言ではない。", "〜といっても過言ではない", True),
    ("開会にあたって、館長が挨拶をした。", "〜にあたって", True),
    ("遺産をめぐって、兄弟が争った。", "〜をめぐって", True),
    ("旅行といっても、近くの町に行くだけです。", "〜といっても", True),
    ("ちょうど出かけるところだ。", "〜ところだ", True),
    ("その光景は見るに堪えない。", "〜にたえない", True),
]


def _kana(text: str) -> str:
    """A sentence's reading, blind to what spelling and speech disagree
    on: voicing (予定通り's どおり), づ／ず, and a long vowel written う or お."""
    reading = "".join(morphology.kata_to_hira(t.reading) for t in morphology.tokenize(text))
    reading = reading.translate(str.maketrans("づぢ", "ずじ"))
    reading = reading.translate(str.maketrans("がぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽ",
                                              "かきくけこさしすせそたちつてとはひふへほはひふへほ"))
    for a in "おこそとのほもよろ":
        reading = reading.replace(a + "う", a + "お")
    return reading


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class UnseenTests(unittest.TestCase):

    def test_hearsay_in_every_register(self) -> None:
        for sentence, pattern, lit in HEARSAY:
            with self.subTest(sentence=sentence, pattern=pattern):
                self.assertEqual(pattern in found_in(sentence), lit)

    def test_the_embedded_question(self) -> None:
        self.assertTrue(grammar_detect.can_find("〜か（間接疑問）"))
        for sentence, pattern, lit in EMBEDDED:
            with self.subTest(sentence=sentence, pattern=pattern):
                self.assertEqual(pattern in found_in(sentence), lit)
        # It is the か that closes the clause, and the last one still asks.
        hits = [h for h in grammar_detect.hits("先生がいつ来るか知っていますか。") if h["pattern"] in ("か", "〜か（間接疑問）")]
        self.assertEqual([(h["pattern"], h["start"]) for h in hits], [("〜か（間接疑問）", 7), ("か", 14)])

    def test_what_the_review_broke(self) -> None:
        for sentence, pattern, lit in REVIEWED_152:
            with self.subTest(sentence=sentence, pattern=pattern):
                self.assertEqual(pattern in found_in(sentence), lit)

    def test_the_other_spelling(self) -> None:
        for sentence, pattern, lit in SPELLED:
            with self.subTest(sentence=sentence, pattern=pattern):
                self.assertEqual(pattern in found_in(sentence), lit)

    def test_every_spelling_reads_as_the_one_it_stands_for(self) -> None:
        """A spelling in the table is the same word read the same way:
        each is found in SPELLED, and the sentence read with the other
        spelling in its place reads alike."""
        pairs = {(segment, alt) for segment, alts in (*grammar_detect._SPELLINGS,
                                                      *(x for v in grammar_detect._POINT_SPELLINGS.values() for x in v))
                 for alt in alts}
        covered = set()
        for sentence, pattern, lit in SPELLED + REVIEWED_152:
            hit = next((h for h in grammar_detect.hits(sentence) if h["pattern"] == pattern), None)
            if not lit or hit is None:
                continue
            text = sentence[hit["start"]:hit["end"]]
            for segment, alt in pairs:
                if alt in text and segment not in text:
                    covered.add((segment, alt))
                    other = sentence[:hit["start"]] + text.replace(alt, segment) + sentence[hit["end"]:]
                    with self.subTest(segment=segment, alt=alt):
                        self.assertEqual(_kana(sentence), _kana(other))
        self.assertEqual(pairs - covered, set())


# Plan 188: what the tours found. Plan 187g wrote a twist and a scene for
# every point, and its drafters met forms of a point the detector could
# not find, and a few it found where they were not, and wrote around
# them. Each one the tokenizer can name is read now, here beside its
# counter-case: (sentence, point, lit?).
TOURS = [
    # 〜か〜か with its second か dropped between nouns, as its lesson says
    ("電車かバスで行きます。", "〜か〜か", True),
    ("何か食べますか。", "〜か〜か", False),
    ("これは本ですか。", "〜か〜か", False),
    # an adverb after a comma modifies what follows it
    ("いいえ、ぜんぜんわかりません。", "ぜんぜん〜ない", True),
    ("バスを待っているが、なかなか来ない。", "なかなか〜ない", True),
    ("このパンはなかなかおいしい。", "なかなか〜ない", False),
    # a comma right after a part closes no clause
    ("くだものの中で、りんごがいちばん好きです。", "〜で〜がいちばん", True),
    ("日本で友だちと会って、ラーメンがいちばんおいしかった。", "〜で〜がいちばん", False),
    ("試験に落ちれば、それまでだ。", "〜ばそれまでだ", True),
    # お〜する with する in the polite form; お願いします closing a request is a phrase
    ("私がにもつをお持ちします。", "お〜になる／お〜する", True),
    ("後で私からごれんらくします。", "お〜になる／お〜する", True),
    ("山田さんにきっぷのよやくをおねがいしたんですが。", "お〜になる／お〜する", True),
    ("よろしくおねがいします。", "お〜になる／お〜する", False),
    ("お茶にします。", "お〜になる／お〜する", False),
    # the other register of the copula
    ("彼はもう着いているはずだ。", "〜はずです", True),
    ("だから上手なわけですね。", "〜わけだ", True),
    ("もう少しで電車に乗りおくれるところでした。", "〜ところだった", True),
    ("これが友情でなくてなんでしょう。", "〜でなくてなんだろう", True),
    ("私が好きなのはすしです。", "〜のは〜だ", True),
    ("雨が降るそうだ。", "〜そうです", False),
    ("雨が降りそうだった。", "〜そうです", True),
    ("べつの電車に乗ることです。", "〜ことだ", False),
    # and the spoken contractions
    ("子どもじゃあるまいし、一人で行けるよ。", "〜ではあるまいし", True),
    ("忙しくて旅行どころじゃない。", "〜どころではない", True),
    ("そんなのむりに決まってる。", "〜に決まっている", True),
    ("ここであそんじゃいけないよ。", "〜てはいけません", False),
    ("ここであそんじゃいけないよ。", "〜ちゃいけない／〜じゃいけない", True),
    # what the structure line names in front of the point
    ("妹はこの本がほしいかもしれません。", "〜かもしれません", True),
    ("電車がおくれているようです。", "〜ようです", True),
    ("このレストランは高いわけではない。", "〜わけではない", True),
    ("毎日練習しているわけだ。", "〜わけだ", True),
    ("若いくせに、すぐ疲れる。", "〜くせに", True),
    ("電車がおくれるようなら、電話してください。", "〜ようなら", True),
    ("この町は静かなだけでなく、便利だ。", "〜だけでなく", True),
    ("時間があるからといって、遊んでばかりいてはいけない。", "〜からといって", True),
    ("若いこととて、失敗も多い。", "〜こととて", True),
    ("この店のラーメンは日本一おいしいといっても過言ではない。", "〜といっても過言ではない", True),
    ("驚いたのなんのって。", "〜のなんのって", True),
    ("泣くやら笑うやら、大変だった。", "〜やら〜やら", True),
    ("本を返しがてら、図書館で勉強した。", "〜がてら", True),
    ("子どものためになるとあれば、何でもする。", "〜とあれば", True),
    ("医者としても、父親としても、りっぱな人だ。", "〜としても", False),
    ("あたたかいになりました。", "〜くなる／〜になる", False),
    ("今日は春らしい、いい天気だ。", "〜らしい", False),
    ("有名なところがたくさんありますね。", "ところが", False),
    # そう, a count and ただ in front; a quotation is a noun
    ("いつもそうとは限らない。", "〜とは限らない", True),
    ("駅まで歩いて十分といったところだ。", "〜といったところだ", True),
    ("この車はただ同然だった。", "〜同然", True),
    ("「のりかえ」というのは、ほかの電車に乗ることです。", "〜というのは", True),
    ("「のりかえ」というのは、ほかの電車に乗ることです。", "〜のは〜だ", False),
    ("本を読むのは楽しいです。", "〜のは〜だ", False),
    ("こちらの小さいのはどうですか。", "〜のは〜だ", False),
    ("この部屋は昔、きっさてんとして使われていた。", "〜として", True),
    # a closing particle after a noun
    ("今、何時かな。", "〜かな", True),
    # the copula's に claimed by the construction it opens
    ("それはむりに決まっている。", "〜に決まっている", True),
    ("大事に至らずにすんだ。", "〜に至る", True),
    ("世界平和に役立つ。", "に", False),
    # the lesson's own short forms and insertions
    ("事故はあったが、けがには至りませんでした。", "〜に至る", True),
    ("だめなら、もう一度やるまでだ。", "〜までのことだ", True),
    ("この電車は駅までだ。", "〜までのことだ", False),
    ("電話が来たとき、食事の最中だった。", "〜最中に", True),
    ("最中を食べた。", "〜最中に", False),
    # a conjugation the letters never met
    ("いいにおいがします。", "〜がする", True),
    ("私はおばあちゃんがするのを見た。", "〜がする", False),
    ("音を少し強くします。", "〜くする／〜にする", True),
    ("テレビの音、少し小さくするね。", "〜くする／〜にする", True),
    ("静かにしてください。", "〜くする／〜にする", False),
    ("そんな運転では事故を起こしかねません。", "〜かねない", True),
    ("急がないと、乗りおくれかねない。", "〜かねない", True),
    ("犯人は彼に相違ありません。", "〜に相違ない", True),
    ("彼の絵は子どもらしくていい。", "〜らしい（典型）", True),
    ("雨が降るらしくて、中止になった。", "〜らしい（典型）", False),
    ("寝ているふりをしよう。", "〜ふりをする", True),
    ("そうか。じゃあ、早めにならぼう。", "〜くなる／〜になる", False),
    ("この映画は見る人を感動させずにはおかないでしょう。", "〜ずにはおかない", True),
    ("明日でもさしつかえない。", "〜てもさしつかえない", True),
    ("お茶でもいいです。", "〜てもいいです", False),
    ("飲みものは何でもいいですよ。", "〜てもいいです", False),
    # the causative after a 五段 verb
    ("荷物を持たせてください。", "〜させてください", True),
    ("会議室を使わせていただきます。", "〜させていただく", True),
    ("写真を見せてください。", "〜させてください", False),
    ("子どもを公園であそばせました。", "使役形 〜させる", True),
    ("早く話せ！", "使役形 〜させる", False),
    # the volitional, read as one word or as a stem and よう
    ("電車に乗ろうとしたとき、ドアがしまった。", "〜ようとする", True),
    ("電車に乗ろうと思った。", "〜ようとする", False),
    ("番号がわからないので、電話のかけようがない。", "〜ようがない", True),
    ("電話のしようがない。", "〜ようがない", True),
    ("電話をかけようと思う。", "〜ようがない", False),
    ("帰ろうにも帰れない。", "〜ようにも〜ない", True),
    ("電話をかけようにも番号がわからない。", "〜ようにも〜ない", True),
    ("雪で出ようにも出られない。", "〜ようにも〜ない", True),
    ("雨が降ろうが降るまいが、出かける。", "〜ようが〜まいが", True),
    ("彼が来ようが来るまいが、始める。", "〜ようが〜まいが", True),
    ("何が起ころうとも、行く。", "〜ようが〜まいが", False),
    # a compound the tokenizer files as one word, or as two verbs
    ("早く電車に乗りこもう。", "〜こむ", True),
    ("電車がすごくこんでいる。", "〜こむ", False),
    ("旅行を申し込んだ。", "〜こむ", False),
    ("みんなで助けあいましょう。", "〜あう", True),
    ("駅で友だちにあう。", "〜あう", False),
    ("この服は私に似合う。", "〜あう", False),
    ("作文を書き直した。", "〜直す", True),
    ("父が時計を直した。", "〜直す", False),
    ("最後まで見通した。", "〜通す", True),
    ("すみません、ちょっと通してください。", "〜通す", False),
    ("急に雨が降り出した。", "〜出す", True),
    ("かばんから本をとり出す。", "〜出す", True),
    ("手紙を出した。", "〜出す", False),
    ("昔のことを思い出した。", "〜出す", False),
    ("今日は休みだし、映画でも見よう。", "〜出す", False),
    ("ドアを開けかけたとき、電話が鳴った。", "〜かける", True),
    ("読みかけの本がある。", "〜かける", True),
    ("電話をかける。", "〜かける", False),
    ("知らない人に話しかけた。", "〜かける", False),
    ("きっぷの買い方を教えてください。", "〜方", True),
    ("死ぬ方がましだ。", "〜方", False),
    ("しかたがない。", "〜方", False),
    ("この仕事はやりがいがある。", "〜がい", True),
    ("働きがいのある会社だ。", "〜がい", True),
    ("子どもたちは泥まみれになって遊んだ。", "〜まみれ", True),
    ("手が油まみれだ。", "〜まみれ", True),
    ("ラーメンをねぎぬきでお願いします。", "〜ぬきで", True),
    ("朝食ぬきで出かけた。", "〜ぬきで", True),
    ("栓抜きで開けた。", "〜ぬきで", False),
    # a suffix after a noun, by its own letters
    ("風が秋めいてきた。", "〜めく", True),
    ("秋めいた日が続く。", "〜めく", True),
    ("彼女は不安げに外を見た。", "〜げ", True),
    ("彼は何か言いたげな顔をしていた。", "〜げ", True),
    ("三日ぐらいいるつもりです。", "〜化", False),
    # what the tokenizer cuts or misreads
    ("景色と音楽が相まって、すばらしい夜になった。", "〜と相まって", True),
    ("駅で相手を待っている。", "〜と相まって", False),
    ("言ってくれればよかったものを。", "〜ものを", True),
    ("早く寝ればいいものを、まだ起きている。", "〜ものを", True),
    ("食べるものを買った。", "〜ものを", False),
    # the three learner errors, and the forms they should have been
    ("映画を見るに行きます。", "〜に行きます", False),
    ("映画を見に行きます。", "〜に行きます", True),
    ("本を読みことが好きです。", "〜こと", False),
    ("本を読むことが好きです。", "〜こと", True),
    ("あんな電車に乗るっこない。", "〜っこない", False),
    ("あんな電車に乗れっこない。", "〜っこない", True),
    ("こんなに多いと、全部覚えっこない。", "〜っこない", True),
    # 〜ばかりだ is "keeps getting"
    ("日本に来たばかりだ。", "〜ばかりだ", False),
    ("日本に来たばかりだ。", "〜たばかり", True),
    ("泣かんばかりの顔をしていた。", "〜ばかりだ", False),
    ("値段は上がるばかりだ。", "〜ばかりだ", True),
    # a noun + だ point's negative is another point's
    ("高ければいいというものでもない。", "〜というものだ", False),
    ("高ければいいというものではない。", "〜というものではない", True),
    ("それが人生というものだ。", "〜というものだ", True),
    ("人の話を笑うものではない。", "〜もので", False),
    ("雨だったもので、遅れました。", "〜もので", True),
]


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class TourTests(unittest.TestCase):

    def test_every_case_the_tours_met(self) -> None:
        for sentence, pattern, lit in TOURS:
            with self.subTest(sentence=sentence, pattern=pattern):
                self.assertEqual(pattern in found_in(sentence), lit)

    def test_a_compound_noun_is_keyed_whole(self) -> None:
        """A compound the tokenizer files as one noun carries the key on
        the whole word, as a key never starts inside a noun."""
        self.assertEqual(found_in("この仕事はやりがいがある。")["〜がい"], "やりがい")
        self.assertEqual(found_in("手が油まみれだ。")["〜まみれ"], "油まみれ")
        # ...and a verb's second half where it begins
        self.assertEqual(found_in("早く電車に乗りこもう。")["〜こむ"], "こもう")

    def test_a_point_in_two_pieces_found_by_a_rule(self) -> None:
        hit = next(h for h in grammar_detect.hits("帰ろうにも帰れない。") if h["pattern"] == "〜ようにも〜ない")
        self.assertEqual([("帰ろうにも帰れない。"[a:b]) for a, b in hit["segments"]], ["ろうにも", "ない"])
        hit = next(h for h in grammar_detect.hits("私がにもつをお持ちします。") if h["pattern"] == "お〜になる／お〜する")
        self.assertEqual([("私がにもつをお持ちします。"[a:b]) for a, b in hit["segments"]], ["お", "し"])

    def test_the_compounds_and_the_letters_are_trusted(self) -> None:
        for pattern in ("〜かける", "〜出す", "〜直す", "〜ものを"):
            self.assertTrue(grammar_detect.can_find(pattern), pattern)


# Plan 193: what the reading bank's drafting (plan 192) found -- a
# false find or a miss each, pinned with its counter-case.
BANK = [
    # 知らせる and 済ませる are words the deck teaches, not causatives
    ("結果を先生に知らせる。", "使役形 〜させる", False),
    ("結果が出たら知らせてください。", "〜させてください", False),
    ("子供に野菜を食べさせる。", "使役形 〜させる", True),
    ("私に行かせてください。", "〜させてください", True),
    # the short causative-passive of a 五段 verb, read as one す-verb
    ("子どものころ、毎日走らされた。", "使役受身形 〜させられる", True),
    ("長い時間待たされた。", "使役受身形 〜させられる", True),
    ("給料を減らされた。", "使役受身形 〜させられる", False),
    ("心を動かされた。", "使役受身形 〜させられる", False),
    # なされる is なす's passive; なさい without ます is 〜なさい
    ("十分な補償がなされてしかるべきだ。", "いらっしゃる／おっしゃる／なさる", False),
    ("先生が説明なさった。", "いらっしゃる／おっしゃる／なさる", True),
    ("早く寝なさい。", "いらっしゃる／おっしゃる／なさる", False),
    # いらっしゃる, おっしゃる say い before ます
    ("先生は明日いらっしゃいます。", "いらっしゃる／おっしゃる／なさる", True),
    ("先生がそうおっしゃいました。", "いらっしゃる／おっしゃる／なさる", True),
    ("課長は今、事務所にいらっしゃいません。", "いらっしゃる／おっしゃる／なさる", True),
    # 一つ + a case particle is one of something
    ("不用意な発言一つで会社の信用を損ないかねない。", "〜一つ〜ない", False),
    ("彼は愚痴一つこぼさなかった。", "〜一つ〜ない", True),
    ("傷一つない。", "〜一つ〜ない", True),
    # ようとしても is 〜ようとする's ても; として + も is no "even if"
    ("いくら遮ろうとしても話し続ける。", "〜としても", False),
    ("たとえ予算が増えたとしても足りない。", "〜としても", True),
    ("歌手としても有名だ。", "〜ても", False),
    ("雨が降っても行く。", "〜ても", True),
    # after た, ところだった is still "had just"
    ("ちょうど駅に着いたところだった。", "〜ところだった", False),
    ("ちょうど駅に着いたところだった。", "〜ところだ", True),
    ("危うく電車に乗り遅れるところだった。", "〜ところだった", True),
    # 〜ようと思う after a 五段 volitional, which writes no よう
    ("夏休みに国へ帰ろうと思う。", "〜ようと思う", True),
    ("来年は日本語を習おうと思います。", "〜ようと思う", True),
    ("帰ろうと言った。", "〜ようと思う", False),
    # 一|日中: the 中 of 一日中
    ("一日中雨が降っていた。", "〜中", True),
    ("日中は暑い。", "〜中", False),
    # お〜ください after a noun; お + a stem the tagger calls a noun + する
    ("少々お待ちください。", "お〜ください", True),
    ("お金をください。", "お〜ください", False),
    ("荷物は私がお運びします。", "お〜になる／お〜する", True),
    ("お世話になりました。", "お〜になる／お〜する", False),
    # いたす after ご + a noun or お + a stem
    ("会場までご案内いたします。", "まいる／もうす／いたす", True),
    ("私がお持ちいたします。", "まいる／もうす／いたす", True),
    ("もう暗くなった。", "まいる／もうす／いたす", False),
    # 〜んばかり, its ん inside the verb, and its の
    ("ガラスが割れんばかりの拍手が起きた。", "〜んばかりに", True),
    ("彼は頭を下げんばかりに謝った。", "〜んばかりに", True),
    ("彼は頭を下げんばかりに謝った。", "〜ばかりに", False),
    ("今にも泣き出さんばかりの顔だった。", "〜んばかりに", True),
    ("今にも泣き出さんばかりの顔だった。", "〜ばかり", False),
    # 〜ばかりだ in the plain past; after た it is still たばかり (plan 319)
    ("待てば待つほど、不安は増すばかりだった。", "〜ばかりだ", True),
    ("駅に着いたばかりだった。", "〜ばかりだ", False),
    ("田中さんばかりに頼む。", "〜んばかりに", False),
    ("一言多かったばかりに、話がこじれた。", "〜ばかりに", True),
    # words the tokenizer made whole, or read another way
    ("この服は安っぽい。", "〜っぽい", True),
    ("初めてずくめの一年だった。", "〜ずくめ", True),
    ("部下に厳しく言っている手前、自分も遅刻できない。", "〜手前", True),
    ("店を開けるどころではない。", "〜どころではない", True),
    ("寝るどころではない。", "〜どころではない", True),
]


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class BankTests(unittest.TestCase):

    def test_every_case_the_bank_met(self) -> None:
        for sentence, pattern, lit in BANK:
            with self.subTest(sentence=sentence, pattern=pattern):
                self.assertEqual(pattern in found_in(sentence), lit)


# Read one key at a time and held exactly: a key added or lost fails.
GOLD = {
    "足跡を辿って会いにきて": {("を", "を"), ("〜て、〜て", "て"), (REQUEST, "て"), ("〜に行きます", "にき")},
    "さらば桃源郷真っさらになったんだ": {("〜くなる／〜になる", "になっ"), ("た形 〜た", "た"),
                                         ("〜んです／〜のです", "んだ"), ("です／だ", "だ")},
    "私は学生です。": {("は", "は"), ("です／だ", "です")},
    "昨日、友だちと映画を見ました。": {("と", "と"), ("を", "を"), ("〜ました／〜ませんでした", "ました")},
    "この本は高くないです。": {("この／その／あの／どの", "この"), ("は", "は"),
                               ("い形容詞／な形容詞", "高くない"), ("です／だ", "です")},
    "雨が降っているから、出かけません。": {("が", "が"), ("〜ています", "ている"), ("〜から", "から"),
                                           ("〜ます／〜ません", "ません")},
    "もう宿題をしましたか。": {("もう〜ました", "もう宿題をしました"), ("を", "を"),
                               ("〜ました／〜ませんでした", "ました"), ("か", "か")},
    "朝ごはんを食べてから、学校へ行きます。": {("を", "を"), ("〜てから", "てから"), ("へ", "へ"),
                                               ("〜ます／〜ません", "ます")},
    "ここで写真を撮ってはいけません。": {("ここ／そこ／あそこ／どこ", "ここ"), ("で", "で"), ("を", "を"), ("〜てはいけません", "てはいけません")},
    "窓を開けてもいいですか。": {("を", "を"), ("〜てもいいです", "てもいいです"), ("です／だ", "です"), ("か", "か")},
    "もっとゆっくり話してください。": {("〜てください", "てください")},
    "日本語が少し話せます。": {("が", "が"), ("可能形 〜(ら)れる", "話せ"), ("〜ます／〜ません", "ます")},
    "田中さんは背が高い。": {("〜は〜が", "は背が"), ("は", "は"), ("が", "が")},
    "暑いので、窓を開けました。": {("〜ので", "ので"), ("を", "を"), ("〜ました／〜ませんでした", "ました")},
    "母に野菜を食べさせられた。": {("に", "に"), ("を", "を"), ("使役受身形 〜させられる", "させられ"),
                                   ("た形 〜た", "た")},
    "行かないで！": {(REQUEST, "ないで")},
    "ちょっと待って。": {(REQUEST, "て")},
    "電車が遅れて。": {("が", "が")},
    "これは何ですか。": {("これ／それ／あれ／どれ", "これ"), ("は", "は"), ("です／だ", "です"), ("か", "か")},
    "誰か来ましたよ。": {("何か／誰か／どこか", "誰か"), ("〜ました／〜ませんでした", "ました"), ("よ", "よ")},
    "だれでも入れます。": {(ANY, "だれでも"), ("〜ます／〜ません", "ます"),
                         ("可能形 〜(ら)れる", "入れ")},       # 入る's potential, はいれます (plan 306)
    "いつでも来てください。": {(ANY, "いつでも"), ("〜てください", "てください")},
    "お茶でも飲みませんか。": {("〜でも", "でも"), ("〜ませんか", "ませんか"), ("か", "か")},
    "子どもでも分かる。": {("〜でも", "でも")},
    "学校でもらった本です。": {("あげる／もらう／くれる", "もらっ"), ("で", "で"), ("た形 〜た", "た"), ("です／だ", "です")},
    "ここでも同じだ。": {("ここ／そこ／あそこ／どこ", "ここ"), ("で", "で"), ("も", "も"), ("です／だ", "だ")},
    "彼とは十年来の知り合いだ。": {("と", "と"), ("は", "は"), ("の", "の"), ("です／だ", "だ")},
    # (a definition's ことだ is no advice, plan 319: こと and だ)
    "友情とは、困った時に助け合うことだ。": {("〜とは", "とは"), ("た形 〜た", "た"), ("〜とき", "時"), ("に", "に"),
                                             ("〜あう", "合う"), ("〜こと", "こと"), ("です／だ", "だ")},
    "まさか彼が犯人だとは。": {("まさか", "まさか"), ("が", "が"), ("です／だ", "だ"), ("〜とは", "とは")},
    "何とか間に合った。": {("た形 〜た", "た")},
    "りんごとかバナナとかが好きだ。": {("〜とか", "とか"), ("が", "が"), ("〜が好きです", "が好きだ"), ("です／だ", "だ")},
    "コーヒーか紅茶か、どちらがいいですか。": {("か", "か"), ("〜か〜か", "か紅茶か"), ("が", "が"), ("です／だ", "です")},
    "何か食べましょうか。": {("何か／誰か／どこか", "何か"), ("か", "か"), ("〜ましょうか", "ましょうか")},
    "世界平和に役立つ。": set(),
    "静かにしてください。": {("〜く／〜に（副詞形）", "に"), ("〜てください", "てください")},
    "彼は外交官でもあった。": {("は", "は"), ("です／だ", "でもあっ"), ("た形 〜た", "た")},
    "雨が降りそうだ。": {("が", "が"), ("〜そうです", "そうだ"), ("です／だ", "だ")},
    "雨が降るそうだ。": {("が", "が"), ("〜そうだ（伝聞）", "そうだ"), ("です／だ", "だ")},
    # (かもしれない's か and も are its letters, no question and no "also": plan 272.)
    "電車にまにあわないかもしれない。": {("に", "に"), ("ない形 〜ない", "ない"),
                                         ("〜かもしれません", "かもしれない")},
    "ここで撮ってはいけない。": {("ここ／そこ／あそこ／どこ", "ここ"), ("で", "で"), ("〜てはいけません", "てはいけない")},
    "行かなければならない。": {("〜なければなりません", "なければならない")},
    "もう食べました。もう寝ました。": {("もう〜ました", "もう食べました"), ("〜ました／〜ませんでした", "ました"),
                                       ("もう〜ました", "もう寝ました")},
    "何度も言った。": {("〜も（強調）", "何度も"), ("た形 〜た", "た")},
    "でも帰りは楽だよね。": {("でも／だけど", "でも"), ("〜よね", "よね"), ("は", "は"), ("です／だ", "だ"), ("よ", "よ"), ("ね", "ね")},
    "勝ちたいとは思わない。": {("〜たいです", "たい"), ("と", "と"), ("は", "は"), ("ない形 〜ない", "ない")},
    "彼が来るとは思わなかった。": {("が", "が"), ("〜とは", "とは"), ("ない形 〜ない", "なかっ"), ("た形 〜た", "た")},
    "何でもない。": {("です／だ", "でもない")},
    "いくらでもある。": {(ANY, "いくらでも")},
}


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class EveryPartTests(unittest.TestCase):
    """Plan 266: the shapes a point's four lessons never wrote, which a
    breakdown left saying nothing -- each rule with the sentence it must
    find and the one it must not."""

    def test_the_humble_progressive_is_te_imasu(self) -> None:
        for sentence, written in (("厳しい状況が続いております。", "ており"), ("お待ちしております。", "ており"),
                                  ("東京に住んでおります。", "でおり")):
            with self.subTest(sentence=sentence):
                self.assertIn(("〜ています", written), keys(sentence))
        # おる alone is the humble いる, no construction: 社長は今おりません.
        self.assertNotIn("〜ています", found_in("社長は今おりません。"))

    def test_the_na_before_no_is_the_constructions(self) -> None:
        # noun / な-adjective + な + ので, のに, のは: the very lessons of
        # 〜ので, 〜のに and 〜のは〜だ left their な saying nothing.
        for sentence, pattern, written in (
            ("今日は休みなので、ゆっくりねました。", "〜ので", "なので"),
            ("春なのに、まださむいです。", "〜のに", "なのに"),
            ("大切なのは毎日習うことだ。", "〜のは〜だ", "なのは"),
        ):
            with self.subTest(sentence=sentence):
                hit = next(h for h in grammar_detect.hits(sentence) if h["pattern"] == pattern)
                self.assertEqual(sentence[slice(*hit["segments"][0])], written)
        # After a predicate there is no な to take: 大きいので is the ので.
        self.assertEqual(found_in("大きいので、持てません。")["〜ので"], "ので")

    def test_a_quotation_without_brackets(self) -> None:
        for sentence in ("行きたくないと言う。", "面白いと感じた。", "彼の小説は評判がいいと聞いていた。",
                         "「行く」と答えた。"):
            with self.subTest(sentence=sentence):
                self.assertIn(("と", "と"), keys(sentence))
        # Before a comma it is the conditional, and after a noun "with".
        self.assertNotIn("と", found_in("話を聞くと、彼は出て行った。"))
        self.assertEqual(found_in("友だちと話した。").get("と"), "と")
        self.assertNotIn("と", found_in("春になると、さくらがさきます。"))

    def test_a_compound_particle_said_politely(self) -> None:
        for sentence, pattern, written in (
            ("この件につきましては、改めて連絡します。", "〜について", "につきまして"),
            ("この件に関しまして、ご説明します。", "〜に関して", "に関しまして"),
            ("皆様に対しまして、お詫び申し上げます。", "〜に対して", "に対しまして"),
            ("台風によりまして、運休となります。", "〜によって", "によりまして"),
            ("先月末をもちまして、退職させていただきました。", "〜をもって", "をもちまして"),
            ("学生としまして、参加します。", "〜として", "としまして"),
        ):
            with self.subTest(sentence=sentence):
                self.assertEqual(found_in(sentence).get(pattern), written)
        # Held to the plain form's reading: 興味を持って is 持つ, so is
        # 興味を持ちまして -- no 〜をもって.
        self.assertNotIn("〜をもって", found_in("環境問題に興味を持ちまして、ドイツで勉強しました。"))

    def test_the_topic_after_a_compound_particle(self) -> None:
        for sentence in ("この件については、改めて連絡します。", "この件につきましては、改めて連絡します。",
                         "私にとっては大切だ。"):
            with self.subTest(sentence=sentence):
                self.assertIn(("は", "は"), keys(sentence))
        # The は of ては is 〜てはいけません's.
        self.assertNotIn("は", found_in("ここで話してはいけません。"))

    def test_the_polite_ending_wherever_it_stands(self) -> None:
        for sentence, written in (("申し訳ありませんが、明日は休みます。", "ません"),
                                  ("風邪をひいてしまいまして、休みました。", "まし"),
                                  ("払い戻しはいたしかねます。", "ます")):
            with self.subTest(sentence=sentence):
                self.assertIn(("〜ます／〜ません", written), keys(sentence))
        # ませんでした stays one ending, ましょう its own point.
        self.assertNotIn(("〜ます／〜ません", "ません"), keys("昨日は行きませんでした。"))
        self.assertNotIn("〜ます／〜ません", found_in("いっしょに行きましょう。"))

    def test_no_compound_verb_opens_a_sentence_in_kana(self) -> None:
        # はじめまして is a greeting: its はじめ, with no verb before it, is
        # no 〜はじめる. Spelled as its own word, a point opens one still.
        self.assertNotIn("〜はじめる／〜おわる／〜つづける", found_in("はじめまして。田中です。"))
        self.assertIn("〜はじめる／〜おわる／〜つづける", found_in("雨がふりはじめました。"))
        self.assertIn("〜一方で", found_in("一方で、全員が同じ日に来れば、席が足りなくなる。"))
        self.assertIn("〜と思います", found_in("「行こう」と思った。"))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class GoldSentenceTests(unittest.TestCase):

    def test_every_key_exactly(self) -> None:
        for sentence, expected in GOLD.items():
            with self.subTest(sentence=sentence):
                self.assertEqual(keys(sentence), expected)


def _corpus() -> list[str]:
    """Every sentence the app teaches from, and 300 of JMdict's examples
    (the first by frequency rank, so the slice never moves)."""
    out = [ex["jp"] for points in GRAMMAR_POINTS_BY_LEVEL.values() for p in points
           for ex in p.get("examples", []) if ex.get("jp")]
    import content.reading_sentences as reading
    out += [it["jp"] for items in reading.BY_LEVEL.values() for it in items
            if isinstance(it, dict) and it.get("jp")]
    try:
        import content.listening_clips as listening
        out += [it["jp"] for items in listening.BY_LEVEL.values() for it in items
                if isinstance(it, dict) and it.get("jp")]
    except ImportError:            # pykakasi absent: the rest still stands
        pass
    db = Path(__file__).resolve().parent.parent / "datas" / "vocab" / "vocab_jmdict.sqlite3"
    if db.exists():
        conn = sqlite3.connect(db)
        try:
            examples = []
            for (blob,) in conn.execute(
                    "SELECT s.blob FROM senses s JOIN entries e ON e.id = s.id "
                    "WHERE e.has_examples = 1 ORDER BY e.freq_rank LIMIT 400"):
                for sense in json.loads(blob):
                    examples += [e["jp"] for e in sense.get("examples", []) if e.get("jp")]
            out += examples[:300]
        finally:
            conn.close()
    return out


_PUNCT = frozenset("。、！？!?「」『』（）() 　…,，")


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class InvariantTests(unittest.TestCase):
    """Properties every hit has, on every sentence the app teaches from."""

    @classmethod
    def setUpClass(cls) -> None:
        cls.read = []
        for sentence in _corpus():
            tokens = morphology.tokenize(sentence)
            cls.read.append((sentence, tokens, grammar_detect.hits(sentence, tokens)))

    def test_there_is_a_corpus(self) -> None:
        self.assertGreater(len(self.read), 2500)

    def test_spans_and_pieces(self) -> None:
        for sentence, _tokens, hits in self.read:
            for h in hits:
                start, end, segments = h["start"], h["end"], h["segments"]
                with self.subTest(sentence=sentence, pattern=h["pattern"]):
                    self.assertTrue(0 <= start < end <= len(sentence))
                    self.assertTrue(segments)
                    self.assertEqual(segments[0][0], start)
                    self.assertEqual(segments[-1][1], end)
                    for (a, b), (c, _d) in zip(segments, segments[1:]):
                        self.assertLess(a, b)
                        self.assertLessEqual(b, c)
                    # No key lights a mark of punctuation.
                    for a, b in segments:
                        self.assertNotIn(sentence[a], _PUNCT)
                        self.assertNotIn(sentence[b - 1], _PUNCT)

    def test_a_piece_stands_on_words(self) -> None:
        """A piece starts and stops where a word does, or inside a word
        that conjugates (〜てしまう ends inside しまい, 〜くて opens inside
        っぽく, a suffix that conjugates as an adjective): never inside a
        noun, a particle or a mark -- but the suffix a point teaches, on
        a noun the tokenizer keeps whole (洗いたて, 南向き, plan 364)."""
        on_a_noun = {"〜たて", "〜向き"}
        for sentence, tokens, hits in self.read:
            starts = {t.start for t in tokens}
            ends = {t.end for t in tokens}
            inside = {i: "adjective" if t.pos == "suffix" and t.ctype.startswith("形容詞") else t.pos
                      for t in tokens for i in range(t.start, t.end)}
            for h in hits:
                for a, b in h["segments"]:
                    with self.subTest(sentence=sentence, pattern=h["pattern"], piece=sentence[a:b]):
                        self.assertTrue(a in starts or inside.get(a) in ("verb", "adjective", "auxiliary")
                                        or (h["pattern"] in on_a_noun and inside.get(a) == "noun" and b in ends))
                        self.assertTrue(b in ends or inside.get(b) in ("verb", "adjective", "auxiliary"))

    def test_every_key_is_a_catalogue_point(self) -> None:
        for sentence, _tokens, hits in self.read:
            for h in hits:
                with self.subTest(sentence=sentence, pattern=h["pattern"]):
                    found = find(h["pattern"])
                    self.assertIsNotNone(found)
                    self.assertEqual(found[0], h["level"])
                    self.assertIn(h["kind"], ("marker", "pattern"))

    def test_no_key_twice_on_one_span(self) -> None:
        for sentence, _tokens, hits in self.read:
            spans = [(h["pattern"], h["start"], h["end"]) for h in hits]
            with self.subTest(sentence=sentence):
                self.assertEqual(len(spans), len(set(spans)))

    def test_the_same_answer_every_time(self) -> None:
        for sentence, tokens, hits in self.read[::25]:
            with self.subTest(sentence=sentence):
                self.assertEqual(grammar_detect.hits(sentence), hits)
                self.assertEqual(grammar_detect.hits(sentence, tokens), hits)

    def test_no_refused_shape_anywhere(self) -> None:
        """The plan-150 refusals, restated as properties of the whole
        corpus rather than of the sentences they were written for."""
        for sentence, tokens, hits in self.read:
            by_start = {t.start: i for i, t in enumerate(tokens)}
            for h in hits:
                i = by_start.get(h["start"])
                prev = tokens[i - 1] if i else None
                with self.subTest(sentence=sentence, pattern=h["pattern"]):
                    if h["pattern"] in ("〜でも", "〜とか") and prev is not None:
                        self.assertNotIn(prev.lemma, ("何", "誰", "何時", "何処", "何れ", "何方"))
                    if h["pattern"] == "〜でも":
                        self.assertIsNotNone(prev)          # never "but"
                    if h["pattern"] == "〜とは" and prev is not None:
                        self.assertNotEqual(prev.pos, "pronoun")
                    if h["pattern"] == "〜か〜か":
                        for a, _b in h["segments"]:
                            k = by_start.get(a)
                            self.assertIsNotNone(k)
                            self.assertFalse(k and tokens[k - 1].surface == "と")
                    if h["pattern"] == "〜は〜が":
                        last = by_start.get(h["segments"][-1][0])
                        self.assertFalse(tokens[last].conjunctive)
                    if h["pattern"] == "〜そうです" and prev is not None and prev.pos == "verb":
                        self.assertTrue(prev.cform.startswith("連用形"))


class HostileInputTests(unittest.TestCase):
    """Whatever a learner pastes: never an exception, never a span out of
    range. Runs with and without a tokenizer."""

    CASES = (
        "", " ", "　", "\n", "。", "。。。", "！？", "hello world", "ＡＢＣ", "12345", "１２３",
        "😀🎌", "ｱｲｳｴｵ", "カタカナだけ", "ひらがなだけ", "漢字", "〜", "〜て", "「」", "…",
        "行って\n来ます。", "a" * 50, "です" * 200, "私は学生です。" * 60,
    )

    def test_never_raises_and_stays_in_range(self) -> None:
        for text in self.CASES:
            with self.subTest(text=text[:20]):
                for h in grammar_detect.hits(text):
                    self.assertTrue(0 <= h["start"] < h["end"] <= len(text))
                    for a, b in h["segments"]:
                        self.assertTrue(h["start"] <= a < b <= h["end"])
                self.assertIsInstance(grammar_detect.detect(text), list)
                self.assertIsInstance(grammar_detect.points_in(text), list)

    def test_nothing_in_what_is_not_japanese(self) -> None:
        for text in ("", " ", "\n", "hello world", "12345", "😀🎌", "。", "…"):
            with self.subTest(text=text):
                self.assertEqual(grammar_detect.hits(text), [])


class WithoutMorphologyTests(unittest.TestCase):
    """The substring fallback (no tokenizer) never guesses at a point
    read by its rule alone: their letters are what the rules exist to
    tell apart."""

    def test_rule_only_points_are_never_guessed(self) -> None:
        from unittest import mock
        with mock.patch.object(morphology, "tokenize", return_value=[]):
            for sentence in ("何でもない。", "誰でも入れます。", "行かないで！", "食べた。", "食べない。"):
                with self.subTest(sentence=sentence):
                    found = {p for p, *_rest in grammar_detect.detect(sentence)}
                    self.assertFalse(found & grammar_detect._RULE_ONLY)


if __name__ == "__main__":
    unittest.main()


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class ConjunctionPointTests(unittest.TestCase):
    """Plan 272: それで ("and so") is not the それで of それでは ("well
    then") or それでも ("even so"), and not それ + で before an evaluation
    (それでいい, "that's fine"); a one-word conjunction opens its clause
    after a particle too, in a line written without its commas."""

    def test_sorede_is_and_so_only_where_it_says_so(self) -> None:
        self.assertIn("それで", found_in("それで、彼は帰った。"))
        for sentence in ("それでは行きますか。", "それでいいよ。", "それで大丈夫です。",
                         "じゃあ、それでお願いします。", "それでもいいよ。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("それで", found_in(sentence))

    def test_a_conjunction_after_a_particle(self) -> None:
        self.assertIn("そして", found_in("バンドメンバーとそして"))
        self.assertIn("しかし", found_in("雨が降ったしかし試合は続いた"))
        self.assertIn("そして", found_in("朝ごはんを食べた。そして学校へ行った。"))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class SpokenFinalTests(unittest.TestCase):
    """Plan 272: speech writes its sentence-final particles its own way --
    ね and よ drawn out, じゃん for 〜じゃないか -- and its contractions:
    置いてっちゃう's てっ is 〜ていく said short."""

    def test_a_final_particle_drawn_out_is_the_particle(self) -> None:
        for sentence, pattern, written in (("雨だねー", "ね", "ねー"), ("すごいねぇ", "ね", "ねぇ"),
                                           ("そうだよー", "よ", "よー"), ("行こうよー", "よ", "よー")):
            with self.subTest(sentence=sentence):
                self.assertEqual(found_in(sentence).get(pattern), written)
        # ...never the ねえ that opens a sentence, "hey".
        for sentence in ("ねえ、聞いて", "ねー、聞いて"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("ね", found_in(sentence))

    def test_jan_is_isnt_it(self) -> None:
        self.assertEqual(found_in("それしか言ってないじゃん").get("〜じゃないか"), "じゃん")
        self.assertEqual(found_in("雨じゃん").get("〜じゃないか"), "じゃん")
        # The じゃ of a plain negative is the copula's, not じゃん.
        self.assertNotIn("〜じゃないか", found_in("学生じゃない。"))

    def test_teku_is_te_iku_said_short(self) -> None:
        self.assertEqual(found_in("置いてっちゃう").get("〜ていく／〜てくる"), "てっ")
        self.assertEqual(found_in("飲んでく？").get("〜ていく／〜てくる"), "でく")


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class WholeWordTests(unittest.TestCase):
    """Plan 272: a deck word the tokenizer writes as a word and its
    particles (card_lookup.resolve_whole_word) is a word: the も of いつも
    is no "also", the は of 実は no topic, the まで of いつまでも no
    から〜まで."""

    def test_a_particle_inside_a_whole_word_is_its_letter(self) -> None:
        for sentence, pattern in (("いつも人が多いです。", "も"), ("実は、田中さんが来た。", "は"),
                                  ("実は、田中さんが来た。", "〜は〜が"), ("今にも雨がふりそうです。", "に"),
                                  ("今にも雨がふりそうです。", "も"), ("いつまでも待っています。", "から〜まで"),
                                  ("常に学び続けるべきだ。", "に"), ("とっくに知ってた。", "に")):
            with self.subTest(sentence=sentence, pattern=pattern):
                self.assertNotIn(pattern, found_in(sentence))

    def test_the_same_particles_elsewhere_keep_their_points(self) -> None:
        for sentence, pattern, written in (("いつも私も行きます。", "も", "も"), ("実をいうと、彼は来た。", "は", "は"),
                                           ("友達とともに行く。", "〜とともに", "とともに"),
                                           ("行くかどうか分からない。", "〜かどうか", "かどうか"),
                                           ("今に分かるよ。", "に", "に"), ("非常に賢い鳥だ。", "〜く／〜に（副詞形）", "に")):
            with self.subTest(sentence=sentence, pattern=pattern):
                self.assertEqual(found_in(sentence).get(pattern), written)


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class SpokenAndAdverbTests(unittest.TestCase):
    """Plan 272: かも is 〜かもしれません said short, the に of 本当に makes
    an adverb, 見に行く is the purpose, この stands anywhere, あのね is a
    filler."""

    def test_kamo_is_kamoshirenai_said_short(self) -> None:
        for sentence in ("雨かも。", "行くかもね。", "ちょっと興味あるかも。"):
            with self.subTest(sentence=sentence):
                self.assertEqual(found_in(sentence).get("〜かもしれません"), "かも")
                self.assertFalse({"か", "も"} & found_in(sentence).keys())
        # The か and も of かもしれない are its letters, no question and no "also".
        self.assertFalse({"か", "も"} & found_in("明日は雨かもしれない。").keys())
        # A question known, and its "even": no かも.
        found = found_in("それが本当かも分からない。")
        self.assertNotIn("〜かもしれません", found)
        self.assertEqual(found.get("か"), "か")

    def test_the_ni_that_makes_an_adverb_is_no_time_or_place(self) -> None:
        for sentence in ("本当においしい。", "一緒に行こう。", "先に帰ります。", "特に好きです。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("に", found_in(sentence))
        for sentence in ("駅の先に公園がある。", "七時に起きる。", "友だちに会う。"):
            with self.subTest(sentence=sentence):
                self.assertEqual(found_in(sentence).get("に"), "に")

    def test_a_purpose_with_any_verb(self) -> None:
        # 見る is auxiliary-capable to UniDic: before に it is the verb.
        for sentence in ("映画を見に行く。", "父と母が見に来ました。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜に行きます", found_in(sentence))
        self.assertNotIn("〜に行きます", found_in("食べてみる。"))

    def test_a_demonstrative_anywhere_and_a_filler_never(self) -> None:
        self.assertEqual(found_in("だれがこの本をかいたか分かりますか。").get("この／その／あの／どの"), "この")
        self.assertNotIn("この／その／あの／どの", found_in("あのね、植木の枝を切って。"))

    def test_a_set_phrase_and_a_misread_noun_are_read_whole(self) -> None:
        # もしかして's て is no "and then"; おすすめ and きって are nouns
        # the particle after them is a noun's.
        self.assertNotIn("〜て、〜て", found_in("もしかして、田中さんですか。"))
        self.assertEqual(found_in("おすすめは何ですか。").get("は"), "は")
        self.assertEqual(found_in("ここできってを買うことができますか。").get("を"), "を")


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class FormsTheLessonsDoNotShowTests(unittest.TestCase):
    """Plan 272: a point lit in a form its four lessons never show, where
    the word before it is the evidence -- the な-adjective's で of
    〜くて／〜で, が "but" after a plain clause, だけ after a verb, the
    humble てまいる. (Never 〜の after an adjective: 大きいのを is the N5
    の of "one" as often as a clause made a noun.)"""

    def test_each_form_and_its_counter_case(self) -> None:
        for sentence, pattern, written in (
            ("この部屋は静かで、きれいです。", "〜くて／〜で", "で"),
            ("高いが、おいしい。", "〜が（逆接）", "が"),
            ("その選手は足を怪我しているが、最後まで走った。", "〜が（逆接）", "が"),
            ("少し走っただけで息が切れる。", "〜だけ", "だけ"),
            ("在庫を確認してまいります。", "〜ていく／〜てくる", "てまいり"),
            # の standing for "one", as わたしのです does, and joining a modifier
            # to its noun; は after an adverb, the contrast は's.
            ("大きいのをお願いします。", "の", "の"),
            ("初めての土地だ。", "の", "の"),
            ("たまには贅沢な旅をしたい。", "は", "は"),
        ):
            with self.subTest(sentence=sentence):
                self.assertEqual(found_in(sentence).get(pattern), written)
        for sentence, pattern in (
            ("この部屋は静かではない。", "〜くて／〜で"),     # the copula's negative
            ("雨が降る。", "〜が（逆接）"),                    # the subject's が
            ("規模が小さいがゆえに、対応できた。", "〜が（逆接）"),
            ("休暇の予定をできるだけ早く伝えた。", "〜だけ"),   # できるだけ, one word
            ("大きいのと小さいの、どちらにしますか。", "〜の"),
            # まで after a verb is "until", glossed: から〜まで is "from ... to".
            ("祖父は亡くなるまで、日記を書いた。", "から〜まで"),
            ("東京へまいります。", "〜ていく／〜てくる"),        # まいる alone is "to go"
            ("大きいので、持てない。", "の"),                   # 〜ので's
            ("いちばん楽しいのは音楽です。", "の"),             # 〜のは〜だ's
            ("そうは思わない。", "は"),
        ):
            with self.subTest(sentence=sentence):
                self.assertNotIn(pattern, found_in(sentence))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class ConjunctionAndOldCopulaTests(unittest.TestCase):
    """What a reviewer's pass over real lines found lit wrong (plan 272)."""

    def test_soreni_is_moreover_before_a_clause(self) -> None:
        self.assertEqual(found_in("この店は安い。それに、おいしい。").get("それに"), "それに")
        self.assertEqual(found_in("この部屋は駅から近いし、それに家賃も安い。").get("それに"), "それに")
        # The word after it takes それ: "that one", and the particle.
        for sentence in ("では、それにします。", "それに比べ最近彼女のお天気は良好。",
                         "それに関する私の記憶は今も鮮やかだ。", "アメリカ人はそれに挑戦したがる。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("それに", found_in(sentence))

    def test_tokoroga_is_no_side_of_someone(self) -> None:
        self.assertEqual(found_in("早く着いた。ところが、店はまだ開いていなかった。").get("ところが"), "ところが")
        self.assertNotIn("ところが", found_in("ところがある。"))

    def test_the_copula_said_of_old(self) -> None:
        # 一大事にございます is でございます: no adverb of 大事.
        self.assertNotIn("〜く／〜に（副詞形）", found_in("殿、一大事にございます！"))
        self.assertIn("〜く／〜に（副詞形）", found_in("彼は静かに歩く。"))
        # お呼び is a noun said politely: its でございます is the point's.
        self.assertEqual(found_in("旦那様が書斎でお呼びでございます。").get("〜でございます"), "でございます")

    def test_the_letters_of_a_whole_word_are_no_particles(self) -> None:
        # なんで, "why": no で of place or means.
        self.assertNotIn("で", found_in("なんで私ばっかりこんな目に遭うの。"))
        self.assertIn("で", found_in("何で行きますか。"))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class ClauseAndFormTests(unittest.TestCase):
    """Points a reviewer's pass over real lines found unlit, or lit on a
    word another point owns (plan 272)."""

    def test_an_adjectival_suffix_ends_a_clause(self) -> None:
        self.assertEqual(found_in("雨で道が滑りやすいから、気をつけて。").get("〜から"), "から")
        self.assertEqual(found_in("この本は読みにくいので、やめた。").get("〜ので"), "ので")
        self.assertNotIn("の", found_in("この本は読みにくいので、やめた。"))

    def test_a_request_after_a_reason(self) -> None:
        self.assertIn("〜て／〜ないで（依頼）", found_in("雨で道が滑りやすいから、帰り気をつけてね。"))
        self.assertNotIn("〜て／〜ないで（依頼）", found_in("電車が遅れて。"))      # why, not a request

    def test_a_compound_particle_in_its_other_forms(self) -> None:
        for sentence, pattern, written in (
            ("環境に関する本を読んだ。", "〜に関して", "に関する"),
            ("この件に関し、説明する。", "〜に関して", "に関し"),
            ("先生に対する態度", "〜に対して", "に対する"),
            ("調べに対し、容疑を認めた。", "〜に対して", "に対し"),
            ("天気予報によれば、雨だ。", "〜によると", "によれば"),
            ("警察によりますと、逮捕されたのは男だ。", "〜によると", "によりますと"),
            ("地震による被害が出た。", "〜によって", "による"),
            ("地震により、多くの家が壊れた。", "〜によって", "により"),
        ):
            with self.subTest(sentence=sentence):
                self.assertEqual(found_in(sentence).get(pattern), written)
        # によりますと's と is the point's, no "whenever".
        self.assertNotIn("〜と", found_in("警察によりますと、逮捕されたのは男だ。"))

    def test_the_no_that_ends_what_is_said_explains(self) -> None:
        for sentence in ("私、ずっと前から好きだったの。", "何回言えば気が済むの？", "こんな目に遭わなきゃいけないのよ。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("〜の", found_in(sentence))
        self.assertIn("〜の", found_in("本を読むのは楽しい。"))
        self.assertIn("〜の", found_in("行くのを忘れた。"))

    def test_wa_ga_never_across_a_clause_of_its_own(self) -> None:
        for sentence in ("ふたりは ゆうひが しずむまで がんばりました", "私は雨が降ると思う。",
                         "警視庁は、詐欺の被害が相次いでいるとして、注意を呼びかけています。",
                         "休みとはいえ、やることが山ほどある。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("〜は〜が", found_in(sentence))
        # The topic said of inside a quotation keeps it; so does a clause
        # that says how far (年齢を問わず、).
        for sentence in ("象は鼻が長い。", "御社は残業が多いと伺いました。", "この店は年齢を問わず、多くの人に人気がある。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜は〜が", found_in(sentence))

    def test_te_te_never_on_a_te_another_point_owns(self) -> None:
        self.assertNotIn("〜て、〜て", found_in("2024年から2025年にかけて製造された車です。"))
        self.assertEqual(found_in("では、一人ずつ前に出て、自己紹介をしてください。").get("〜て、〜て"), "て")
        self.assertNotIn("〜て、〜て", found_in("被害が相次いでいるとして、注意を呼びかけています。"))
        self.assertEqual(found_in("朝起きて、顔を洗って、学校へ行きます。").get("〜て、〜て"), "て、顔を洗って")

    def test_to_quotes_what_is_announced(self) -> None:
        for sentence in ("来年から導入すると発表しました。", "彼は来ると答えた。", "被害が相次いでいるとして、注意を呼びかけています。"):
            with self.subTest(sentence=sentence):
                self.assertEqual(found_in(sentence).get("と"), "と")
        self.assertNotIn("と", found_in("春になると暖かくなる。"))       # 〜と, "whenever"
        self.assertNotIn("と", found_in("彼を代表とする。"))             # a noun taken as

    def test_a_na_adjective_unidic_files_as_a_noun(self) -> None:
        self.assertEqual(found_in("この映画は残酷で、見るにたえない。").get("〜くて／〜で"), "で")
        self.assertNotIn("〜くて／〜で", found_in("あには大学生で、おおさかにすんでいる。"))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class SentenceEndAndRoughSpeechTests(unittest.TestCase):
    """A reviewer's pass over real lines, the second round (plan 272)."""

    def test_a_final_particle_closes_its_own_sentence(self) -> None:
        # Another sentence after it is no word after it.
        self.assertIn(("ね", "ね"), keys("山田君、ちょっといいかね。例の件で話があるんだが。"))
        self.assertIn(("よ", "よ"), keys("今さら何言ってんのよ。もう遅いわ。"))
        self.assertNotIn("よ", found_in("よく分からない。"))

    def test_a_negative_said_roughly(self) -> None:
        self.assertIn("〜しか〜ない", found_in("いいか、よく聞け。一度しか言わねえぞ。"))
        self.assertIn("〜わけにはいかない", found_in("ここで負けるわけにはいかねえんだよ！"))

    def test_an_idiom_is_no_point_of_its_letters(self) -> None:
        found = found_in("彼に言われたことがずっと気になって、仕事に集中できない。")
        self.assertNotIn("〜くなる／〜になる", found)
        self.assertIn("〜くなる／〜になる", found_in("春になって、暖かくなった。"))

    def test_no_reason_in_isnt_it_that(self) -> None:
        # のではないか is の and the copula's ではない: the written
        # 降るんじゃないか, never ので, "because".
        for sentence in ("雨が降るのではないか。", "それは違うのではありませんか。",
                         "学び方を問い直すときが来ているのではないだろうか。"):
            with self.subTest(sentence=sentence):
                found = found_in(sentence)
                self.assertNotIn("〜ので", found)
                self.assertIn("〜んです／〜のです", found)
        self.assertIn("〜ので", found_in("疲れたので、帰ります。"))
        # The clause の makes is a noun 〜ではなく comes after.
        self.assertIn("〜ではなく", found_in("方言は消えるのではなく、形を変えて生き続ける。"))
        self.assertNotIn("〜ではなく", found_in("行くのではない。"))

    def test_isnt_it_in_every_spelling_its_lesson_gives(self) -> None:
        for sentence in ("言ったではないか。", "いいじゃないですか。", "おいしいじゃありませんか。",
                         "雨が降るのではないか。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜じゃないか", found_in(sentence))
        self.assertNotIn("〜じゃないか", found_in("これは本ではないかもしれない。"))

    def test_a_na_adjective_noun_and_its_te_form(self) -> None:
        # 便利 is a noun that is a な-adjective too: its で before a comma is
        # the copula's て form, no particle of place.
        for sentence in ("便利で、安い。", "元気で、よかった。"):
            with self.subTest(sentence=sentence):
                found = found_in(sentence)
                self.assertIn("〜くて／〜で", found)
                self.assertNotIn("で", found)
        self.assertIn("で", found_in("うみで、かいがらをひろいました。"))

    def test_a_topic_closed_with_its_verb_before_a_comma(self) -> None:
        self.assertNotIn("〜は〜が", found_in(
            "機械が担える部分は任せ、人間にしかできない理解を深めるべく、学び方を問い直すときが来ている。"))
        # A compound particle's verb closes nothing.
        for sentence in ("この店は年齢を問わず、多くの人に人気がある。", "象は鼻が長く、耳が大きい。",
                         "この店は味といい値段といい、文句がない。", "東京は大阪に比べ、物価が高い。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜は〜が", found_in(sentence))

    def test_an_idiom_keeps_its_verbs_form_and_a_point_of_its_shape(self) -> None:
        # The volitional and the potential are the verb's own forms.
        self.assertIn("意向形 〜(よ)う", found_in("それはともかく、そろそろ本題に入ろう。"))
        self.assertIn("可能形 〜(ら)れる", found_in("お力になれず、申し訳ございません。"))
        # 味がする is 〜がする's own example, and stays the point's.
        self.assertIn("〜がする", found_in("このスープはへんな味がする。"))
        self.assertIn("〜がする", found_in("この料理は水っぽくて味がしない。"))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class ChatAndStreamPointTests(unittest.TestCase):
    """Points a reviewer's pass over chats and streams found wrong, the
    third round (plan 272)."""

    def test_isnt_it_said_roughly(self) -> None:
        self.assertIn("〜じゃないか", found_in("なんでだよ！昨日はいいって言ったじゃねえか！"))
        self.assertNotIn("〜じゃないか", found_in("冗談じゃねえ！"))

    def test_an_emphatic_ga_is_no_but(self) -> None:
        self.assertNotIn("〜が（逆接）", found_in("見りゃ分かるだろうが！いちいち聞いてくんじゃねえよ。"))
        self.assertIn("〜が（逆接）", found_in("怪我しているが、最後まで走った。"))

    def test_no_question_in_i_mean(self) -> None:
        self.assertNotIn("か", found_in("てか、それって結局お前のせいじゃね？"))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class SilentPartTests(unittest.TestCase):
    """Parts the gap report (scripts/breakdown_gaps) found saying nothing
    in the app's own sentences (plan 272)."""

    def test_an_ending_inside_an_adjective_whatever_comes_before(self) -> None:
        # The lessons only show a particle before the adjective; an adverb
        # there changes nothing.
        for sentence in ("とても痛くて、水を飲めない。", "風邪で喉がひどく痛くて、水を飲むことさえ苦しかった。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜くて／〜で", found_in(sentence))
        self.assertNotIn("〜がる", found_in("物価が上がる。"))

    def test_a_noun_that_is_a_na_adjective_too(self) -> None:
        # Its に is "safely" or "to peace": no point is lit (see
        # test_a_copula_ni_after_a_noun_is_left_unlit), and the gloss
        # names both.
        from study import analysis

        r = analysis.analyze_local("この島の海は浅いので、子どもでも安全に泳げます。")
        ni = next(t for t in r["tokens"] if t["surface"] == "に")
        self.assertFalse(ni.get("grammar"))
        self.assertTrue(ni["gloss"]["en"].startswith("makes an adverb") and "goal" in ni["gloss"]["en"])
        # に応じて is the compound particle's.
        self.assertNotIn("〜く／〜に（副詞形）", found_in("必要に応じて変える。"))

    def test_the_ku_of_a_te_form_is_no_adverb(self) -> None:
        for sentence in ("いくら忙しくても行く。", "値段が高くても買う。"):
            with self.subTest(sentence=sentence):
                found = found_in(sentence)
                self.assertNotIn("〜く／〜に（副詞形）", found)
                self.assertNotIn("〜くて／〜で", found)
        self.assertIn("〜く／〜に（副詞形）", found_in("早く寝なさい。"))

    def test_an_adjectives_ku_form_as_a_noun(self) -> None:
        self.assertIn("から〜まで", found_in("夜おそくまで起きている。"))
        self.assertIn("から〜まで", found_in("朝はやくから並んだ。"))

    def test_the_na_after_a_particle_of_amount(self) -> None:
        from study import analysis

        r = analysis.analyze_local("このパソコンは買ったばかりなのに、もう故障した。")
        na = next(t for t in r["tokens"] if t["surface"] == "な")
        self.assertIn("〜のに", [g["pattern"] for g in na["grammar"]])


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class ThirdReviewPointTests(unittest.TestCase):
    """Points a third review of 150 fresh lines and the gap report found
    unlit, lit wrong or said another way than their lessons write them
    (plan 272)."""

    def test_the_te_that_gives_the_reason_for_an_apology(self) -> None:
        for sentence in ("遅れてすみません。", "お待たせしてすみません。", "来てくれてありがとう。",
                         "食べすぎて、お腹が痛い。"):
            with self.subTest(sentence=sentence):
                found = found_in(sentence)
                self.assertIn("〜て（理由）", found)
                self.assertNotIn("〜て、〜て", found)
        # 墨 (すみ, "ink") is no apology; two actions in turn are 〜て、〜て.
        self.assertNotIn("〜て（理由）", found_in("手がふるえて、すみがつくえについた。"))
        self.assertIn("〜て、〜て", found_in("手をあらって、ごはんを食べました。"))
        self.assertNotIn("〜て（理由）", found_in("手をあらって、ごはんを食べました。"))

    def test_the_te_that_gives_the_reason_for_a_feeling(self) -> None:
        # A feeling after the て, or the feeling the て closes before what
        # it makes one do.
        for sentence in ("天気がよくて、うれしいです。", "会えてうれしい。", "おそくなって困りました。",
                         "会えて、本当にうれしかった。", "嬉しくて泣いた。", "怖くて動けない。"):
            with self.subTest(sentence=sentence):
                found = found_in(sentence)
                self.assertIn("〜て（理由）", found)
                self.assertNotIn("〜て、〜て", found)
                self.assertNotIn("〜くて／〜で", found)
        # A feeling that describes the next action is "and then"; two
        # adjectives side by side are a list.
        self.assertIn("〜て、〜て", found_in("家に帰って、楽しく遊んだ。"))
        self.assertNotIn("〜て（理由）", found_in("家に帰って、楽しく遊んだ。"))
        for sentence in ("嬉しくて楽しい。", "このパンは安くておいしいです。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜くて／〜で", found_in(sentence))
                self.assertNotIn("〜て（理由）", found_in(sentence))

    def test_a_point_said_short(self) -> None:
        for sentence, pattern in (("今日は残業しなくていい。", "〜なくてもいいです"),
                                  ("いつも任せていいわけじゃない。", "〜てもいいです"),
                                  ("この賞を賜ってよいのだろうか。", "〜てもいいです"),
                                  ("八時までに出せばよい。", "〜といい／〜たらいい／〜ばいい"),
                                  ("高ければいいというものではない。", "〜といい／〜たらいい／〜ばいい"),
                                  ("黙っていればいいものを。", "〜といい／〜たらいい／〜ばいい"),
                                  ("やれるもんならやってみな。", "〜ものなら")):
            with self.subTest(sentence=sentence):
                self.assertIn(pattern, found_in(sentence))
        # いい describing a noun is no advice.
        self.assertNotIn("〜といい／〜たらいい／〜ばいい", found_in("今思えばよいきっかけだった。"))

    def test_after_doing_so_in_business_writing(self) -> None:
        for sentence in ("ご確認のうえ、ご連絡ください。", "よく考えた上で決めます。",
                         "漢字をおぼえる上で、毎日の練習が大切です。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜上で", found_in(sentence))
        self.assertNotIn("〜上で", found_in("机の上で寝る。"))
        # A plain verb and うえ without its で is "besides" (〜上に).
        self.assertNotIn("〜上で", found_in("古い家ほど直すのにお金がかかるうえ、持ち主と連絡が取れない。"))

    def test_so_that_and_asking_to(self) -> None:
        self.assertIn("〜ように", found_in("お忘れ物のないよう、お気をつけください。"))
        found = found_in("ご査収くださいますようお願い申し上げます。")
        self.assertIn("〜ように言う", found)
        self.assertNotIn("〜ますように", found)
        self.assertIn("〜ますように", found_in("試験にうかりますように。"))

    def test_so_much_that(self) -> None:
        for sentence in ("便利さを追い求めるあまり、大切なものを失った。", "心配のあまり、眠れなかった。",
                         "悲しさのあまり、何も言えなかった。", "あまりの痛さに、思わず声を出してしまった。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜あまり", found_in(sentence))
        # あまりの痛さに: 痛さ keeps its own 〜さ.
        self.assertIn("〜さ", found_in("あまりの痛さに、思わず声を出してしまった。"))
        for sentence in ("残ったあまりを食べた。", "この駅は、あまり人がいません。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("〜あまり", found_in(sentence))

    def test_a_te_iru_with_a_particle_inside(self) -> None:
        for sentence in ("大切な何かを見失ってはいないだろうか。", "まだ何も決まってはおりません。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜ています", found_in(sentence))

    def test_the_written_negative(self) -> None:
        for sentence, written in (("誰にも頼らず、結論を出した。", "ず"), ("決して許さぬ。", "ぬ"),
                                  ("働かざる者、食うべからず。", "ざる"), ("器を作らねばという焦り。", "ね")):
            with self.subTest(sentence=sentence):
                self.assertIn(("ない形 〜ない", written), keys(sentence))
        # 〜ずして keeps its ず, whatever word the two would spell.
        self.assertIn("〜ずして", found_in("意図せずして、友人の秘密をもらしてしまった。"))
        # A word of its own ends in it: 思わず, 絶えず (and 至らぬ, a card of
        # the pool).
        for sentence in ("思わず叫んだ。", "彼らは絶えずけんかしていた。", "顔といわず手といわず、泥だらけだった。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("ない形 〜ない", found_in(sentence))

    def test_polite_endings_the_lessons_never_show(self) -> None:
        for sentence in ("確認しましたら、ご連絡します。", "ちょっとトイレ休憩挟みまーす。", "二十六キロあります。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜ます／〜ません", found_in(sentence))
        self.assertIn("です／だ", found_in("誠に恐縮ではございますが、お願いします。"))

    def test_a_na_adjective_where_its_lessons_never_put_it(self) -> None:
        self.assertIn("〜さ", found_in("家事の大変さに気付いた。"))
        for sentence in ("本日は貴重なお時間をいただきました。", "自然が豊かなばかりでなく、交通も便利だ。",
                         "意外なほど少ない。"):
            with self.subTest(sentence=sentence):
                self.assertIn("い形容詞／な形容詞", found_in(sentence))
        self.assertIn(("〜ので", "なので"), keys("はじめてなので、緊張しています。"))

    def test_no_point_where_the_words_are_something_else(self) -> None:
        self.assertNotIn("〜が（逆接）", found_in("ふん、せいぜい足掻くがいい。"))
        self.assertNotIn("〜が（逆接）", found_in("私ごときが、このような賞をいただくとは。"))
        self.assertNotIn("〜も〜も", found_in("言うまでもなく、健康は何物にも代えがたい。"))
        self.assertNotIn("〜かける", found_in("今思えばよいきっかけだった。"))
        self.assertNotIn("と", found_in("意外と優しいとこあるよね。"))
        self.assertIn("と", found_in("意外と言えば、それは意外だった。"))
        # A greeting said on someone's behalf is quoted.
        self.assertIn(("と", "と"), keys("部長がよろしくと申しておりました。"))

    def test_the_passive_or_the_potential_where_the_sentence_says(self) -> None:
        for sentence, passive, potential in (("誰かのために生きられたなら", False, True),
                                             ("何事も成し遂げられまい。", False, True),
                                             ("朝起きられず、遅刻した。", False, True),
                                             ("力が求められている。", True, False),
                                             ("弟にケーキを食べられてしまいました。", True, False),
                                             # (asked politely, what one can do, plan 272)
                                             ("この魚は食べられますか。", False, True)):
            with self.subTest(sentence=sentence):
                found = found_in(sentence)
                self.assertEqual("受身形 〜られる" in found, passive)
                self.assertEqual("可能形 〜(ら)れる" in found, potential)
        # なられる is the honorific's, its れ the point's.
        found = keys("お嬢様はもうお休みになられました。")
        self.assertNotIn("受身形 〜られる", {p for p, _ in found})
        self.assertIn("お〜になる／お〜する", {p for p, _ in found})

    def test_a_request_said_twice_or_drawn_out(self) -> None:
        found = keys("あ、待って待って、ラグい！")
        self.assertEqual({w for p, w in found if p == REQUEST}, {"て"})
        self.assertNotIn("〜て、〜て", {p for p, _ in found})
        self.assertIn(REQUEST, found_in("鬼リピしてる曲教えて〜"))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class LastGapsPointTests(unittest.TestCase):
    """Points the gap report found unlit after the third review (plan
    272), each with the sentence it must leave alone."""

    def test_points_in_shapes_their_lessons_never_write(self) -> None:
        for sentence, pattern in (("この料理は水っぽくて味がしない。", "〜っぽい"),
                                  ("彼女は何か言いたげに、こちらを見た。", "〜げ"),
                                  ("知らない大人が話しかけたら、こわがらせるかもしれない。", "使役形 〜させる"),
                                  ("教室で「なぜだろう」とつぶやいた。", "〜だろう"),
                                  ("急に上がるのは、どうしてでしょうか。", "〜でしょうか"),
                                  ("せっかくですので、ゆっくりさせていただきます。", "です／だ"),
                                  ("それでも、ゆっくりなら話せないことはない。", "〜なら"),
                                  ("少し気分を変えたら。", "〜たらどうですか"),
                                  ("行ってみたらどう？", "〜たらどうですか"),
                                  ("人気劇団の三年ぶりの公演。", "〜ぶりに"),
                                  ("毎日ピアノを習わせられた。", "使役受身形 〜させられる"),
                                  ("石橋をたたいて渡れ。", "命令形 〜ろ／〜え"),
                                  ("信用してはならぬ。", "〜てはならない")):
            with self.subTest(sentence=sentence):
                self.assertIn(pattern, found_in(sentence))
        # A lyric's line left on たら is an "if"; 話しぶり is a manner.
        self.assertNotIn("〜たらどうですか", found_in("きみのとなりで ぴょんと跳ねたら"))
        self.assertNotIn("〜たらどうですか", found_in("雨が降ったら、行かない。"))
        self.assertNotIn("〜ぶりに", found_in("彼の話しぶりの変化。"))
        # 〜にしろ〜にしろ's しろ is no order; なぜなのか's の no nominaliser.
        self.assertNotIn("命令形 〜ろ／〜え", found_in("和服にしろ洋服にしろ、地味な服装で出席してください。"))
        self.assertIn("命令形 〜ろ／〜え", found_in("まさかのときに備えて貯蓄せよ。"))
        self.assertNotIn("〜の", found_in("なぜなのか、分からない。"))
        self.assertIn("〜の", found_in("見るのは楽しい。"))

    def test_what_is_known_decided_or_vowed(self) -> None:
        for sentence in ("環境に悪いと分かりつつも、使い続けている。", "教養があるとは言えない。",
                         "同じ過失は二度と繰り返すまいと心に誓った。", "消えるとは思えない。",
                         "毎日勉強すると決めた。", "雨が降らないと知っていた。"):
            with self.subTest(sentence=sentence):
                self.assertIn("と", found_in(sentence))
        # A deed before と is a "whenever" as often, and a place before a
        # verb of saying no quotation.
        for sentence in ("勉強すると分かる。", "家に帰ると母に話した。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("と", found_in(sentence))
                self.assertIn("〜と", found_in(sentence))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class FourthReviewPointTests(unittest.TestCase):
    """Points a fourth review of 160 fresh lines found unlit or lit
    wrongly (plan 272), each with the sentence it must leave alone."""

    def test_short_forms(self) -> None:
        for sentence, pattern in (("社会の発展に伴い、生活も変わった。", "〜に伴って"),
                                  ("昔はよく川で水を汲んだもんじゃ。", "〜ものだ"),
                                  ("あいつが負けるはずがなかろう。", "〜はずがない"),
                                  ("もっと優しくなれるよ。", "〜くなる／〜になる"),
                                  ("足元にご注意ください。", "お〜ください"),
                                  ("ご連絡ください。", "お〜ください"),
                                  ("お気をつけください。", "お〜ください"),
                                  ("バーン！という音がした。", "〜という"),
                                  ("マナーモードに設定のうえ、ご利用ください。", "〜上で"),
                                  ("お乗り遅れのないようご注意ください。", "〜ように"),
                                  ("残念なことに、彼は来なかった。", "〜ことに"),
                                  ("行くか行かないか決めて。", "〜か〜か"),
                                  ("急に泣き出した。", "〜出す"),
                                  ("象は鼻が長い。", "〜は〜が")):
            with self.subTest(sentence=sentence):
                self.assertIn(pattern, found_in(sentence))

    def test_what_they_must_leave_alone(self) -> None:
        for sentence, pattern in (("汲んだもんじゃない。", "〜ものだ"),
                                  ("お茶ください。", "お〜ください"),
                                  ("ご飯ください。", "お〜ください"),
                                  ("お気をつけて。", "お〜ください"),
                                  ("全力を尽くしたことに意味がある。", "〜ことに"),
                                  ("雨が降ろうが槍が降ろうが行く。", "〜が（逆接）"),
                                  ("雨が降っていました。", "〜があります／います"),
                                  ("なんぼするん？", "ない形 〜ない"),
                                  ("入るか、入るか、迷った。", "〜か〜か"),
                                  ("この店は持ちが悪く、すぐ壊れる。", "〜く／〜に（副詞形）"),
                                  ("本規約は、当社が提供するすべてのサービスの利用条件を定めるものです。", "〜は〜が"),
                                  ("聞いてへん。", "〜て、〜て")):
            with self.subTest(sentence=sentence):
                self.assertNotIn(pattern, found_in(sentence))
        # 割に合わない is the idiom; 今か今か one question twice; ので's で
        # closes nothing; 朝早く、 and 危なく、 are adverbs.
        self.assertNotIn("〜わりに", found_in("正直にやっていると割に合わない。"))
        self.assertNotIn("〜か〜か", found_in("私は彼が来るのを今か今かと待っている。"))
        for sentence in ("ただ、その費用を病院が払うのか、患者が払うのかは、まだ決まっていない。",
                         "いったい賛成なのか、反対なのか、曖昧な意見だ。", "可算名詞か不可算名詞かどちらかを従えている。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜か〜か", found_in(sentence))
        for sentence in ("この湖は、深さが百メートルもあるそうだ。", "日曜日は天気が悪くなるそうです。",
                         "彼は経験が少ないわりに、仕事が早い。", "今夜は冷えるので、雪が降るかもしれません。",
                         "この子は今歯が生えかけているところです。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜は〜が", found_in(sentence))
        for sentence in ("仕事は楽で、暇がたくさんあります。", "ジェーンは奥さんが作ったおせち料理を食べました。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("〜は〜が", found_in(sentence))
        for sentence in ("あしたは朝早く、空港まで迎えに行く。", "危なく、大事な約束を忘れるところだった。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜く／〜に（副詞形）", found_in(sentence))
        self.assertNotIn("〜く／〜に（副詞形）", found_in("家賃が安く、駅にも近い。"))
        self.assertIn("〜ことに", found_in("彼は親切で優しく、なおよいことに正直である。"))
        self.assertIn("お〜ください", found_in("火曜日においでください。"))
        # ...where each still reads its own: 猫がいます, 行かん, 早く起きた.
        self.assertIn("〜があります／います", found_in("猫がいます。"))
        self.assertIn("ない形 〜ない", found_in("そんなこと知らん。"))
        self.assertIn("〜く／〜に（副詞形）", found_in("早く起きた。"))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class FifthReviewPointTests(unittest.TestCase):
    """Points a fifth review of 160 fresh lines found unlit or lit wrongly
    (plan 272), each with the sentence it must leave alone."""

    def test_points_found(self) -> None:
        for sentence, pattern in (("行政の怠慢と断じざるを得ない。", "〜ざるを得ない"),
                                  ("弊社の不手際によりご迷惑をおかけし。", "〜によって"),
                                  ("未開封のものに限り受け付ける。", "〜に限って"),
                                  ("大会は予定どおり行われた。", "〜通りに"),
                                  ("上様のご命令とあらば、命は惜しくない。", "〜とあれば"),
                                  ("腹が減っては戦はできぬと申すではないか。", "〜じゃないか"),
                                  ("おやめくだされ。", "お〜ください"),
                                  ("以前、お薬で発疹が出たことはありますか。", "〜ことがある"),
                                  ("まだ食べていない。", "まだ〜ていません"),
                                  ("バケツをひっくり返したような雨になる。", "〜ような"),
                                  ("このような場合、謝るべきだ。", "〜ような"),
                                  ("布団、今のうちに取り込もう。", "〜うちに"),
                                  ("誕プレなにがいいか悩む。", "〜か（間接疑問）"),
                                  ("約束どおり昼メシおごれよな。", "命令形 〜ろ／〜え"),
                                  ("明朝、城へ参れ。", "命令形 〜ろ／〜え"),
                                  ("燃やしてしまえ", "命令形 〜ろ／〜え"),
                                  ("お出かけには折りたたみ傘があると安心です。", "〜と"),
                                  ("口コミを見てLにして正解でした。", "〜て（理由）"),
                                  ("家老殿に叱られまするぞ。", "〜ます／〜ません"),
                                  ("言うたじゃろうが。", "〜だろう"),
                                  ("先生に怒られてまう。", "〜てしまう"),
                                  ("拙者の刀は斬るためにあるのではござらぬ。", "です／だ"),
                                  ("待ってるよー！", "よ")):
            with self.subTest(sentence=sentence):
                self.assertIn(pattern, found_in(sentence))

    def test_lookalikes_refused(self) -> None:
        for sentence, pattern in (("汲んだもんじゃない。", "〜ものだ"),
                                  ("心配することはない。", "〜ことがある"),
                                  ("「だれか いませんか」と声がした。", "〜ませんか"),
                                  ("ことのほか美しゅうござるな。", "〜な（禁止）"),
                                  ("しばらく時間をおいてから再度ログインしてください。", "〜をおいて"),
                                  ("人を傷つける刃ともなり得る。", "可能形 〜(ら)れる"),
                                  ("沈黙を選ぶこともまた意見だと言えなくもない。", "〜も〜も"),
                                  ("熱があるようなので、早く帰ります。", "〜ような"),
                                  ("いらっしゃい！どうぞ、入って。", "命令形 〜ろ／〜え"),
                                  ("家のうちに入る。", "〜うちに"),
                                  ("正直にやっていると割に合わない。", "〜わりに"),
                                  ("先生にどえりゃあ怒られてまうがね。", "〜が（逆接）"),
                                  ("聞いてへん。", "〜て、〜て"),
                                  ("そっち持ってちょう。", "〜て、〜て"),
                                  ("行くと言った。", "〜と")):
            with self.subTest(sentence=sentence):
                self.assertNotIn(pattern, found_in(sentence))
        # ...where each still reads its own.
        self.assertIn("〜ませんか", found_in("一緒に映画を見ませんか。"))
        self.assertIn("〜をおいて", found_in("この町をおいて、これほど静かな場所はない。"))
        self.assertIn("〜をおいて", found_in("彼をおいてほかに適任者はいない。"))
        self.assertIn("〜ことはない", found_in("心配することはない。"))
        self.assertIn("命令形 〜ろ／〜え", found_in("先に行け！"))
        self.assertNotIn("命令形 〜ろ／〜え", found_in("早く書いてくれ。"))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class SixthReviewPointTests(unittest.TestCase):
    """Points a sixth review of 160 mainstream lines -- chats, games,
    news, notices, business mail, essays, songs and picture books -- found
    unlit or lit wrongly (plan 272), each with the sentence it must leave
    alone."""

    def test_points_found(self) -> None:
        for sentence, pattern in (("よく聞いて、ソラ。", "〜て／〜ないで（依頼）"),
                                  ("来週の日曜、空けといてね。", "〜て／〜ないで（依頼）"),
                                  ("待って、この猫ちゃんの寝相どうなってんの", "〜て／〜ないで（依頼）"),
                                  ("あたしのノート勝手に見ないでよ、バカ！", "〜て／〜ないで（依頼）"),
                                  ("もうちょっとおってや。", "〜て／〜ないで（依頼）"),
                                  ("嘘だろ…あの人が。", "〜だろう"),
                                  ("いつの間に変わったんだろう。", "〜だろう"),
                                  ("明日は雨が降るんでしょう。", "〜でしょう"),
                                  ("ちょっと言いにくいんだけどさ。", "〜んです／〜のです"),
                                  ("地下二階に停めたはずなんだけどなあ。", "〜はずです"),
                                  ("ねこは まどの そばで ひなたぼっこを するのが すきです。", "〜のが好きです"),
                                  ("もりの なかに、ちいさな おうちが ありました。", "〜があります／います"),
                                  ("よるに なると、ふくろうが めを さまします。", "〜くなる／〜になる"),
                                  ("昨日のラーメンのせいってことにしとく笑", "〜ことにする"),
                                  ("昨日のラーメンのせいってことにしとく笑", "〜という"),
                                  ("それって、つまり行かないってこと？", "〜という"),
                                  ("試合は中止ということになった。", "〜ことになる"),
                                  ("社長がぜひ一度お目にかかりたいと申しております。", "まいる／もうす／いたす"),
                                  ("田中ともうします。", "まいる／もうす／いたす"),
                                  ("詳細をメールにてお送りいたします。", "お〜になる／お〜する"),
                                  ("遠慮なくお申し付けくださいませ。", "お〜ください"),
                                  ("ご来社の際は、受付にお申し出ください。", "〜際に"),
                                  ("新たな仕事を生む側面も見逃してはなるまい。", "〜てはならない"),
                                  ("君が笑うたび 世界が少しだけ 優しくなる", "〜たびに"),
                                  ("そのたびに笑った。", "〜たびに"),
                                  ("何があっても渡しちゃだめよ。", "〜ちゃいけない／〜じゃいけない"),
                                  ("うん、今着いたとこ。", "〜ところだ"),
                                  ("ちょうど食べたところ。", "〜ところだ"),
                                  ("お電話が少々遠いようなのですが。", "〜ようです"),
                                  ("スクリーンタイムを1日3時間以内にする", "〜くする／〜にする"),
                                  ("部屋を子供部屋にする。", "〜くする／〜にする"),
                                  ("11月3日は休まず営業いたします。", "〜ずに"),
                                  ("計画は十分な説明もないまま進められた。", "〜まま"),
                                  ("関心がないからというより、声が届かないからだ。", "〜というより"),
                                  ("ネットからでも頼める。", "〜でも"),
                                  ("お会計、別々でもいいですか？", "〜でも"),
                                  ("お帰りなさいませ、お嬢様。", "いらっしゃる／おっしゃる／なさる"),
                                  ("ゲームばっかしてないで宿題やりなよ。", "〜ばかり"),
                                  ("疲れているからだろう。", "〜だろう"),
                                  ("疲れているからでしょう。", "〜でしょう"),
                                  ("低いのは、関心がないからだろう。", "〜のは〜だ")):
            with self.subTest(sentence=sentence, pattern=pattern):
                self.assertIn(pattern, found_in(sentence))

    def test_lookalikes_refused(self) -> None:
        for sentence, pattern in (("うん、今着いたとこ。", "〜たところ"),
                                  ("この鍵だけは、何があっても渡しちゃだめよ。", "〜は〜が"),
                                  ("気象庁は21日、関東甲信地方が梅雨明けしたとみられると発表しました。", "〜は〜が"),
                                  ("実際の商品とは異なる場合があります。", "〜は〜が"),
                                  ("制度は整ったものの、それを使いこなす人材が育っていない。", "〜は〜が"),
                                  ("投票率が低いのは、政治への関心がないからというより、声が届かないからだ。", "〜は〜が"),
                                  ("私はコーヒーにします。", "〜くする／〜にする"),
                                  ("成果をまとめたデータが一瞬にして消えた。", "〜くする／〜にする"),
                                  ("この映画は実際の事件をもとにしている。", "〜くする／〜にする"),
                                  ("雨にも負けず、風にも負けず。", "〜ずに"),
                                  ("思わず笑った。", "〜ずに"),
                                  ("ある ひ うさぎが やってきて いいました", "〜てもいいです"),
                                  ("お帰りなさいませ、お嬢様。", "〜なさい"),
                                  ("朝起きて、顔を洗った。", "〜て／〜ないで（依頼）"),
                                  ("雨が降って、田中さん。", "〜て／〜ないで（依頼）"),
                                  ("寝るとこがない。", "〜ところだ"),
                                  ("長いたびに出る。", "〜たびに"),
                                  ("このたびは、誠に申し訳ございませんでした。", "〜たびに"),
                                  ("我々は豊かな報酬を手にするだろう。", "〜くする／〜にする"),
                                  ("あたしのノート勝手に見ないでよ、バカ！", "〜ないで"),
                                  ("待って、この猫ちゃんの寝相どうなってんの", "〜て、〜て")):
            with self.subTest(sentence=sentence, pattern=pattern):
                self.assertNotIn(pattern, found_in(sentence))
        # ...where each still reads its own.
        self.assertIn("〜たところ", found_in("駅に着いたところ、雨が降り出した。"))
        self.assertIn("〜て、〜て", found_in("朝起きて、顔を洗った。"))
        for sentence in ("象は鼻が長い。", "夜、湖の周りを散歩するのは気持ちがいい。", "私は日本語が分かっても、話せない。",
                         "私は猫が好きです。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜は〜が", found_in(sentence))
        self.assertIn("〜にします", found_in("私はコーヒーにします。"))
        self.assertIn("お〜ください", found_in("遠慮なくお申し付けください。"))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class SeventhReviewPointTests(unittest.TestCase):
    """Points a seventh review of 160 lines, most as a textbook writes
    them, found unlit or lit wrongly (plan 272), each with the sentence
    it must leave alone."""

    def test_points_found(self) -> None:
        for sentence, pattern in (("すみません、この近くに郵便局はありますか。", "〜があります／います"),
                                  ("あした テストが あるから、はやく ねます。", "〜があります／います"),
                                  ("京都には古いお寺や神社がたくさんあります。", "〜があります／います"),
                                  ("もっと ちいさいのは ありますか。", "〜があります／います"),
                                  ("猫が三匹います。", "〜があります／います"),
                                  ("山田さんは歌がとても上手ですね。", "〜が上手です／下手です"),
                                  ("私は辛い食べ物があまり好きじゃありません。", "〜が好きです"),
                                  ("まだ仕事の流れがよくわかりません。", "〜が分かります"),
                                  ("毎晩寝る前に、日記を書く。", "〜まえに"),
                                  ("食事の前に手を洗う。", "〜まえに"),
                                  ("みかんを一袋ください。", "〜をください"),
                                  ("ご来光きれいすぎて涙出た", "〜すぎる"),
                                  ("洗濯物は部屋の中に干しておこう。", "意向形 〜(よ)う"),
                                  ("もうすぐ終わるから、ちょっと待ってて。", "〜て／〜ないで（依頼）"),
                                  ("みんな来てね〜🎮 #ゲーム", "ね"),
                                  ("ちょっと休憩しよ。", "意向形 〜(よ)う"),
                                  ("さよならの代わりに 握りしめた手のひら", "の"),
                                  ("その傘、ちゃんと返しときや。", "〜ておく")):
            with self.subTest(sentence=sentence, pattern=pattern):
                self.assertIn(pattern, found_in(sentence))

    def test_lookalikes_refused(self) -> None:
        for sentence, pattern in (("日本に行ったことがあります。", "〜があります／います"),
                                  ("行く予定があります。", "〜があります／います"),
                                  ("本もある。", "〜があります／います"),
                                  ("雨が降っていました。", "〜があります／います"),
                                  ("このバスはびょういんのまえにとまりますか。", "〜まえに"),
                                  ("駅の前に新しい本屋ができました。", "〜まえに"),
                                  ("ほな、また明日な。", "〜な（禁止）"),
                                  ("あかん、もう歩かれへん。", "受身形 〜られる"),
                                  ("あの二人付き合ってたの？", "〜あう"),
                                  ("敬語を使い分けるのは簡単なことではない。", "〜こと"),
                                  ("ほんまに？それめっちゃおもろいやん。", "に"),
                                  # (荷がおりる is 下りる; よくありません, "is not good")
                                  ("これで肩の荷がおりました。", "〜があります／います"),
                                  ("字が小さくて、かたちもよくありませんでした。", "〜があります／います"),
                                  ("十年前に比べて、留学する学生が増えた。", "〜まえに")):
            with self.subTest(sentence=sentence, pattern=pattern):
                self.assertNotIn(pattern, found_in(sentence))
        # ...where each still reads its own.
        self.assertIn("〜ことがある", found_in("日本に行ったことがあります。"))
        self.assertIn("〜があります／います", found_in("机の上に本があります。"))
        self.assertIn("〜があります／います", found_in("いろいろ大変なことがありましたが、楽しかったです。"))
        self.assertIn("〜に比べて", found_in("十年前に比べて、留学する学生が増えた。"))
        # (one hit, through its ending: no second on います)
        self.assertEqual(sum(h[0] == "〜があります／います" for h in grammar_detect.detect("クラスには学生が十二人います。")), 1)
        self.assertEqual(sum(h[0] == "〜があります／います" for h in grammar_detect.detect("猫がいました。")), 1)
        self.assertIn("〜まえに", found_in("出かける前に電話して。"))
        # (a span before it is its lesson's own "ago")
        self.assertIn("〜まえに", found_in("三日前に来た。"))
        self.assertIn("〜のに", found_in("雨なのに、出かけた。"))
        self.assertIn("〜のに", found_in("勉強したのに、時間が足りなかった。"))
        self.assertIn("受身形 〜られる", found_in("先生に叱られた。"))
        self.assertIn("〜こと", found_in("日本語を話すことが好きです。"))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class SeventhReviewLeftPointTests(unittest.TestCase):
    """What the seventh review found that its first batch left unlit
    (plan 272), each with the sentence it must leave alone."""

    def test_points_found(self) -> None:
        for sentence, pattern in (("きのうは雨でしたから、どこへも行きませんでした。", "何も／誰も〜ない"),
                                  ("誰にも言わないで。", "何も／誰も〜ない"),
                                  ("なにもありません。", "何も／誰も〜ない"),
                                  ("冬休みに家族で北海道へスキーに行くつもりです。", "〜に行きます"),
                                  ("買い物に行きます。", "〜に行きます"),
                                  ("先日お借りした資料を、本日お返しに参りました。", "〜に行きます"),
                                  ("野菜が嫌いなわけではないんですが、ちょっと大変です。", "〜がきらいです"),
                                  ("親のありがたさが初めてわかった気がする。", "〜が分かります"),
                                  ("空港までは、タクシーより電車で行ったほうが早いかもしれません。", "〜より〜のほうが"),
                                  ("今なにしてる？暇だったらご飯行かない？", "〜たら"),
                                  ("今日はもう家でゴロゴロしてよっか。", "意向形 〜(よ)う"),
                                  # (やめてよー is the request and よ, no ていよう)
                                  ("既読スルーはやめてよー（笑）", "〜て／〜ないで（依頼）"),
                                  ("既読スルーはやめてよー（笑）", "よ"),
                                  ("橋の工事のため、県道は11月から通行止めとなります。", "〜ために"),
                                  ("「もう戻らないつもりなのね」と、母は私の背中に向かって言った。", "〜と言います")):
            with self.subTest(sentence=sentence, pattern=pattern):
                self.assertIn(pattern, found_in(sentence))

    def test_lookalikes_refused(self) -> None:
        for sentence, pattern in (("いつも行かない。", "何も／誰も〜ない"),
                                  ("学校に行きます。", "〜に行きます"),
                                  ("一緒に行きましょうか。", "〜に行きます"),
                                  ("いっしょに行きましょう。", "〜に行きます"),
                                  ("少しずつこちらの生活にもどりました。", "〜に行きます"),
                                  ("何でもない。", "何も／誰も〜ない"),
                                  ("実際に見てからでないと、何とも言えない。", "何も／誰も〜ない"),
                                  ("既読スルーはやめてよー（笑）", "意向形 〜(よ)う"),
                                  ("既読スルーはやめてよー（笑）", "〜ています"),
                                  ("「徹夜」というのは、夜中ずっと寝ないで起きていることを言う。", "〜と言います"),
                                  ("早く寝たほうがいい。", "〜より〜のほうが"),
                                  ("「行こう」と彼は立ち上がった。", "〜と言います"),
                                  ("家族のための料理。", "〜ために"),
                                  ("そのため、遅れた。", "〜ために"),
                                  ("季節が巡っても 変わらないものがある", "〜ものがある"),
                                  ("泣きたい夜は 空を見上げて 星の数だけ 君を呼ぶよ", "〜だけ")):
            with self.subTest(sentence=sentence, pattern=pattern):
                self.assertNotIn(pattern, found_in(sentence))
        # ...where each still reads its own, and once.
        self.assertIn("何も／誰も〜ない", found_in("何もありません。"))
        self.assertIn("〜ものがある", found_in("彼の話には、人を引きつけるものがある。"))
        self.assertIn("〜だけ", found_in("水だけ飲みました。"))
        self.assertIn("です／だ", found_in("学生だった。"))
        self.assertIn("まいる／もうす／いたす", found_in("あしたの朝、駅前までお迎えにまいります。"))
        self.assertIn("可能形 〜(ら)れる", found_in("今日はバイトに行けます。"))
        self.assertIn("何も／誰も〜ない", found_in("でも、だれも何も言いませんでした。"))
        for sentence in ("日本語がわかりません。", "雨がきらいです。", "何もありません。"):
            with self.subTest(sentence=sentence):
                self.assertEqual(len([h for h in grammar_detect.detect(sentence)
                                      if h[0] in ("〜が分かります", "〜がきらいです", "何も／誰も〜ない")]), 1)

    def test_a_formal_noun_closing_the_text_breaks_nothing(self) -> None:
        # (ところ with no word after it, plan 272: it raised)
        for sentence in ("人の多いところ", "そういうもの", "大事なこと"):
            with self.subTest(sentence=sentence):
                found_in(sentence)
        self.assertIn("〜ところだ", found_in("今着いたとこ"))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class StageAndSettingTests(unittest.TestCase):
    """〜にして and 〜にあって, whose letters are にする's and にある's too,
    read by what stands before them (plan 272), each with the sentence it
    must leave alone."""

    def test_found_where_their_steps_put_them(self) -> None:
        for sentence, pattern in (("百歳にして、なお創作を続けている。", "〜にして"),
                                  ("三度目にして、ようやく成功した。", "〜にして"),
                                  ("彼女は母にして、すぐれた教師でもある。", "〜にして"),
                                  ("データが一瞬にして消えた。", "〜にして"),
                                  ("この厳しい状況にあって、彼は冷静だった。", "〜にあって"),
                                  ("戦後の混乱期にあって、人々は助け合った。", "〜にあって"),
                                  ("困難な時代にあっても、希望を失わなかった。", "〜にあって")):
            with self.subTest(sentence=sentence):
                self.assertIn(pattern, found_in(sentence))

    def test_not_on_nisuru_or_a_place(self) -> None:
        for sentence, pattern in (("エアコンのおんどを二十二度から二十度にして、セーターを着た。", "〜にして"),
                                  ("よく使う言い方をメモにしてつくえにはった。", "〜にして"),
                                  ("安全と安心は、しばしば対にして語られる。", "〜にして"),
                                  ("りょかんのおふろは外にあって、山が見えた。", "〜にあって"),
                                  ("大浴場の奥にあって、夜は十時までです。", "〜にあって")):
            with self.subTest(sentence=sentence):
                self.assertNotIn(pattern, found_in(sentence))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class EighthReviewPointTests(unittest.TestCase):
    """Points an eighth review of 160 lines (news, novels, games, notices,
    reviews, dialect) found unlit or lit wrongly (plan 272), each with the
    sentence it must leave alone."""

    def test_points_found(self) -> None:
        for sentence, pattern in (("雨で学校は休みになりました。", "〜で（理由）"),
                                  ("しごとで毎日いそがしいです。", "〜で（理由）"),
                                  ("事故の影響で、電車が遅れている。", "〜で（理由）"),
                                  ("あつさで、よるはよくねられませんでした。", "〜で（理由）")):
            with self.subTest(sentence=sentence, pattern=pattern):
                self.assertIn(pattern, found_in(sentence))

    def test_lookalikes_refused(self) -> None:
        for sentence, pattern in (("電車で学校へ行きます。", "〜で（理由）"),
                                  ("仕事で大阪へ行った。", "〜で（理由）"),
                                  ("親の預金にまで手をつけた。", "から〜まで"),
                                  ("老舗の鮮魚店までもが店を閉めた。", "から〜まで"),
                                  ("花粉の飛ぶ量は、非常に多いでしょう。", "の"),
                                  ("持ち主のわからない荷物を見つけたら、連絡してください。", "の"),
                                  ("課長の話では、来月から会社の規則が変わるそうです。", "〜は〜が")):
            with self.subTest(sentence=sentence, pattern=pattern):
                self.assertNotIn(pattern, found_in(sentence))
        # ...where each still reads its own: the plain で and を, until, "of"
        self.assertIn("で", found_in("電車で学校へ行きます。"))
        self.assertIn("から〜まで", found_in("駅まで歩いた。"))
        self.assertIn("の", found_in("日本の古い寺を見た。"))
        self.assertIn("〜は〜が", found_in("象は鼻が長い。"))
        # (の "one" before a comma and before the に of what one picks)
        self.assertEqual(sum(h[0] == "の" for h in grammar_detect.detect("大きいのと小さいの、どちらにしますか。")), 2)
        self.assertIn("の", found_in("大きいのにします。"))
        # (a cause's で says no "place or means")
        self.assertNotIn("で", found_in("雨で学校は休みになりました。"))

    def test_forms_the_lessons_do_not_write(self) -> None:
        for sentence, pattern in (("家の明かりが見えたとたん、気持ちが緩んだ。", "〜たとたんに"),
                                  ("この先、落石のおそれあり。", "〜おそれがある"),
                                  ("本日をもちまして退職することとなりました。", "〜ことになる"),
                                  ("子連れでも嫌な顔ひとつせず、手伝ってくれた。", "〜一つ〜ない"),
                                  ("彼女は文句一つ言わずに、働き続けた。", "〜一つ〜ない"),
                                  ("責任ある立場にありながら事実を隠す。", "〜ながらも"),
                                  ("理由のいかんにかかわらず、遅刻は認められない。", "〜いかんによらず"),
                                  ("締め切りに追われる日々にあっても、休む時間を持つ。", "〜にあって"),
                                  ("いざとなると冷静ではいられない。", "〜てはいられない"),
                                  ("ダマにならないよう泡立て器で混ぜる。", "〜ように"),
                                  ("知らされたのは、一週間後のことだった。", "〜のは〜だ"),
                                  ("「遅かったな」と言う兄の声は穏やかだった。", "〜と言います"),
                                  ("生ビールが一杯290円とは驚き。", "〜とは"),
                                  ("キャベツはざく切りにし、芯は薄切りにしておく。", "〜くする／〜にする"),
                                  ("強火にして一気に絡める。", "〜くする／〜にする"),
                                  ("「Bluetooth」をオンにします。", "〜くする／〜にする"),
                                  ("ひゃくねんも まえから そこに たって います。", "〜も（強調）"),
                                  ("麺はもちもちで美味しい。", "〜くて／〜で"),
                                  ("夢の続きを見に行こう", "意向形 〜(よ)う"),
                                  ("本を週末に返しに行くね。", "〜に行きます"),
                                  ("え、待って、これ普通に辛い。", "〜て／〜ないで（依頼）"),
                                  ("決まってもうたんや。", "〜てしまう"),
                                  ("早く言ってけろ。", "〜てあげる／てくれる／てもらう"),
                                  ("いらっしゃると伺っております。", "と"),
                                  ("しばらくの間休みます。", "の"),
                                  ("まさかの結果だった。", "の"),
                                  ("「いたいの いたいの とんでいけ」", "の"),
                                  ("よう来たねえ。ほら、上がって。", "ね")):
            with self.subTest(sentence=sentence, pattern=pattern):
                self.assertIn(pattern, found_in(sentence))
        # ...and never where the same letters are something else
        for sentence, pattern in (("わたしはコーヒーにします。", "〜くする／〜にする"),
                                  ("静かにしてください。", "〜くする／〜にする"),
                                  ("東京とは違う。", "〜とは"),
                                  ("彼とは十年来の知り合いだ。", "〜とは"),
                                  ("音楽を聞きながら勉強します。", "〜ながらも"),
                                  ("りんごをひとつ食べない？", "〜一つ〜ない"),
                                  ("「ありがとう」という言葉", "〜と言います"),
                                  ("え、待って、これ普通に辛い。", "〜て、〜て"),
                                  ("駅で待って、電話した。", "〜て／〜ないで（依頼）")):
            with self.subTest(sentence=sentence, pattern=pattern):
                self.assertNotIn(pattern, found_in(sentence))
        self.assertIn("〜という", found_in("「ありがとう」という言葉"))
        self.assertIn("〜にします", found_in("わたしはコーヒーにします。"))
        self.assertIn("〜ながら", found_in("音楽を聞きながら勉強します。"))
        self.assertIn("〜てみる", found_in("ちょっと見てみて。"))

    def test_lookalikes_the_eighth_review_found(self) -> None:
        for sentence, pattern in (("ベルが鳴るが早いか、生徒たちは飛び出した。", "か"),
                                  ("急いだところで、もう間に合わない。", "で"),
                                  ("説明書はあるものの、分かりにくい。", "の"),
                                  ("みんなが信じようが信じまいが、これは事実だ。", "〜が（逆接）"),
                                  ("コンビニのコピー機でも取れます。", "〜でも"),
                                  ("日本でも人気があります。", "〜でも"),
                                  ("30分も待たされ、謝罪の一言もなかった。", "〜も〜も"),
                                  ("熱が出たときに、1回1包を飲んでください。", "〜に〜回"),
                                  ("透明な汁が出てくれば火が通っています。", "〜てあげる／てくれる／てもらう"),
                                  ("まだ2個しか集めていない。", "まだ〜ていません"),
                                  ("責任ある立場にありながら事実を隠す。", "〜ながら"),
                                  ("公人としてあるまじき行為だ。", "〜てある"),
                                  ("黒田の方が一枚上手だった。", "〜が上手です／下手です"),
                                  ("黒田の方が一枚上手だった。", "助数詞 〜つ／〜人／〜枚"),
                                  ("ママー、みてみて！", "〜てみる"),
                                  ("知らされたのは昨日だった。", "使役受身形 〜させられる"),
                                  ("ちゃうちゃう、犬ちゃうねん。", "〜てしまう"),
                                  ("このシャツ、千円やで。", "で"),
                                  ("しゃあないやんか。", "か")):
            with self.subTest(sentence=sentence, pattern=pattern):
                self.assertNotIn(pattern, found_in(sentence))
        # ...where each keeps what it is elsewhere
        for sentence, pattern in (("高いか、安いか。", "か"),
                                  ("太郎でもできる。", "〜でも"),
                                  ("このかんじは子どもでも読めます。", "〜でも"),
                                  ("父も母も先生です。", "〜も〜も"),
                                  ("週に二回、日本語を学びます。", "〜に〜回"),
                                  ("友だちが手伝ってくれた。", "〜てあげる／てくれる／てもらう"),
                                  ("まだ宿題をしていません。", "まだ〜ていません"),
                                  ("壁にポスターがはってある。", "〜てある"),
                                  ("紙を一枚ください。", "助数詞 〜つ／〜人／〜枚"),
                                  ("あの人は日本語が上手です。", "〜が上手です／下手です"),
                                  ("30分も待たされた。", "使役受身形 〜させられる"),
                                  ("食べちゃう", "〜てしまう"),
                                  ("電車で学校へ行きます。", "で")):
            with self.subTest(sentence=sentence, pattern=pattern):
                self.assertIn(pattern, found_in(sentence))
        self.assertIn("〜として", found_in("公人としてあるまじき行為だ。"))
        # (what the second look at the eighth review found made wrong)
        self.assertIn("〜ものだ", found_in("世の中そういうもんだよね"))
        # (にしておく is にする and 〜ておく; a later でもある is another sentence's)
        self.assertNotIn("〜にして", found_in("しゅみはしゅみのままにしておいたほうがいい。彼は医者でもある。"))
        self.assertIn("〜にして", found_in("彼は医師にして作家でもある。"))
        self.assertNotIn("〜にして", found_in("百歳のままにしておく。"))
        self.assertIn("〜にして", found_in("百歳にして、なお創作を続けている。"))
        self.assertNotIn("〜は〜が", found_in("今日では、SNSの普及により、誰かの失言が拡散される。"))
        self.assertIn("〜は〜が", found_in("象は鼻が長い。"))
        self.assertIn("〜にかかわらず", found_in("経済状況いかんにかかわらず、等しく保障されるべきだ。"))
        # 〜のは〜だ closes on the sentence's own copula, never one inside a
        # reason or a quote before it -- and keeps one a quote follows alone
        for sentence, closing in (("休んだのは、病気だったからです。", "です"),
                                  ("思い出すのは、人は学ぶのだという先生の言葉です。", "です"),
                                  ("うそをつくのは悪いことだと思う。", "だ"),
                                  ("知らされたのは、一週間後のことだった。", "だっ")):
            with self.subTest(sentence=sentence):
                hit = next(h for h in grammar_detect.detect(sentence) if h[0] == "〜のは〜だ")
                self.assertTrue(sentence[:hit[3]].endswith(closing), sentence[hit[2]:hit[3]])
        self.assertIn("〜まい", found_in("みんなが信じようが信じまいが、これは事実だ。"))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class NinthReviewPointTests(unittest.TestCase):
    """Points a ninth review of 160 lines (drama and manga speech,
    announcements, recipes, business mail, regional speech, picture
    books) found unlit or lit wrongly (plan 272), each with the sentence
    it must leave alone."""

    def test_points_found(self) -> None:
        for sentence, pattern, text in (
            ("「娘さんを僕にください！」", "〜をください", "を"),
            ("この程度で音を上げるとは情けない。", "〜とは", "とは"),
            ("まあ、案外悪くありませんわね。", "い形容詞／な形容詞", "悪くあり"),
            ("中火で5分蒸し焼きにします。", "〜くする／〜にする", "に"),
            ("キャベツはざく切りにします。", "〜くする／〜にする", "に"),
            ("さむすぎ。きょうは一日ふとんから出ない", "〜すぎる", "すぎ"),
            ("健康は失って初めてその価値がわかる", "〜てはじめて", "て"),
            ("貴社ますますご清栄のこととお喜び申し上げます。", "お〜になる／お〜する", "お"),
            ("ご挨拶かたがたご連絡申し上げます。", "お〜になる／お〜する", "ご"),
            ("ご査収くださいますようお願い申し上げます。", "お〜ください", "ご"),
            ("戻ったら品出しお願いね。", "ね", "ね"),
            ("ドキドキが止まらないよぉ。", "が", "が"),
            ("納品日を3日（月）から6日（木）に変更します。", "から〜まで", "から"),
            ("やっべ、終電もう出ちゃってんじゃん。", "〜ています", "てん"),
            ("私事で恐縮ですが、来週休みます。", "〜で（理由）", "で"),
        ):
            with self.subTest(sentence=sentence, pattern=pattern):
                self.assertTrue(found_in(sentence).get(pattern, "").startswith(text), found_in(sentence))

    def test_lookalikes_refused(self) -> None:
        for sentence, pattern in (
            ("駅につきますか。", "〜につき"),                       # 着く, "arrive"
            ("閉店1時間前につき、半額です。", "〜まえに"),           # 〜につき's に
            ("夕飯はすき焼きにします。", "〜くする／〜にする"),     # a dish chosen
            ("ジェネリック医薬品をご希望されますか？", "受身形 〜られる"),  # the honorific される
            ("このわたくしに勝とうだなんて、百年早くってよ。", "た形 〜た"),
            ("百年早くってよ。", "〜く／〜に（副詞形）"),            # the て form, drawn out
            ("最大の失敗だといえよう。", "〜という"),               # 言える, "one may say"
            ("はよ教えてえや。", "〜たいです"),                     # the west's request
            ("うちらもう店に着いとうよ。", "〜たいです"),           # Hakata's ている
            ("今日はもう帰って寝るで。", "〜て／〜ないで（依頼）"),  # Kansai's で
            ("雪かきさ行ってくっから、ストーブ見ででけろな。", "〜な（禁止）"),
            ("田中さんとは残念ながら会えなかった。", "〜とは"),
            ("電話で恐縮ですが、よろしくお願いします。", "〜で（理由）"),  # a means
            ("一駅ぐらい歩いて帰ったろか。", "た形 〜た"),           # the west's てやろう
            ("読んだろか。", "〜だろう"),
        ):
            with self.subTest(sentence=sentence, pattern=pattern):
                self.assertNotIn(pattern, found_in(sentence))
        # 入ってない is ている said short, no second "and then" (plan 272)
        self.assertEqual({k for k in keys("写真と違って具がほぼ入ってない。") if k[0] == "〜て、〜て"},
                         {("〜て、〜て", "て")})
        self.assertIn(("〜て、〜て", "て、顔を洗って"), keys("朝起きて、顔を洗って、ご飯を食べます。"))
        # ...where each still reads its own
        for sentence, pattern in (("改装工事につき、閉鎖となります。", "〜につき"),
                                  ("寝る前に歯をみがく。", "〜まえに"),
                                  ("夕飯はすき焼きにします。", "〜にします"),
                                  ("先生に叱られた。", "受身形 〜られる"),
                                  ("早く起きます。", "〜く／〜に（副詞形）"),
                                  ("田中という人", "〜という"),
                                  ("食いてえな。", "〜たいです"),
                                  ("待って。", "〜て／〜ないで（依頼）"),
                                  ("そこに行くな。", "〜な（禁止）"),
                                  ("こんな所で会うとは、驚いた。", "〜とは"),
                                  ("もう帰ったろう。", "た形 〜た"),
                                  ("雨だろうか。", "〜だろう")):
            with self.subTest(sentence=sentence, pattern=pattern):
                self.assertIn(pattern, found_in(sentence))


class HeldOutPointTests(unittest.TestCase):
    """Points that outside text (sentences the app was never tuned on)
    found unlit or lit wrongly (plan 272): each rule pinned on sentences
    written for it, never the ones that showed the gap, with the
    sentence it must leave alone."""

    def test_conditional_to(self) -> None:
        # a deed's dictionary form, と, and what follows from it
        for sentence in ("このボタンを押すと、ドアが開く。", "窓を開けると富士山が見えた。", "薬を飲むと眠くなる。",
                         "角を曲がると駅がある。"):
            with self.subTest(sentence=sentence):
                self.assertIn(("〜と", "と"), keys(sentence))
        # ...never a quotation, whatever verb takes it, nor すると opening
        for sentence in ("行くと彼は言った。", "あると強く思う。", "辞めると公言している。", "勝てると信じている。",
                         "新しい靴が欲しいと泣いた。", "すると、雨が降り出した。", "ボールを取ろうと走った。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("〜と", found_in(sentence))
        self.assertIn(("と", "と"), keys("行くと彼は言った。"))

    def test_toha_after_a_clause(self) -> None:
        for sentence in ("雨の中を歩いて帰るとは、彼も物好きだ。", "一人で山に登るとは君は勇敢だ。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜とは", found_in(sentence))
        # a quotation and its contrast; 〜ようとする and its は
        for sentence in ("行くとは言っていない。", "勝てるとは誰も思わない。", "ないとは申し上げかねます。",
                         "彼は謝ろうとはしなかった。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("〜とは", found_in(sentence))
        self.assertIn("〜ようとする", found_in("彼は謝ろうとはしなかった。"))
        self.assertIn("〜ようとする", found_in("話を聞こうともしない。"))

    def test_a_particle_after_any_predicate(self) -> None:
        # a construction on a particle follows any predicate its lessons
        # show one of: 来ないなんて, and so 書くなんて and 高いなんて
        for sentence in ("一日で本を一冊書くなんて無理だ。", "こんなに高いなんて驚いた。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜なんか／〜なんて", found_in(sentence))
        self.assertIn("〜と言います", found_in("息子は学校に行きたくないと言う。"))
        # ...never a bare particle of many senses, nor 〜の after an adjective
        self.assertNotIn("と", found_in("春になると桜が咲く。"))
        self.assertEqual(sum(h[0] == "の" for h in grammar_detect.detect("赤いのと青いの、どちらがいい？")), 2)
        self.assertNotIn("〜の", found_in("赤いのと青いの、どちらがいい？"))
        # (and no choice of two across a question asked politely)
        self.assertNotIn("〜か〜か", found_in("忘れ物がないか、見ていただけますか。"))
        self.assertIn("〜か〜か", found_in("お茶かコーヒーか、どちらにしますか。"))
        self.assertEqual({k for k in keys("明日でなくてもいいですか。") if "も" in k[1]},
                         {("〜なくてもいいです", "なくてもいい")})

    def test_some_after_any_question_word(self) -> None:
        for sentence, text in (("棚に本が何冊か残っている。", "何冊か"), ("いくつか質問があります。", "いくつか"),
                               ("どれか一つ選んでください。", "どれか"), ("どこからか声が聞こえた。", "どこからか"),
                               ("何年か前に会った。", "何年か")):
            with self.subTest(sentence=sentence):
                self.assertEqual(found_in(sentence).get("何か／誰か／どこか"), text)
        # ...never a question, nor a word the deck or the dictionary holds whole
        for sentence in ("これはいくつですか。", "何を買うか決めた。", "いつか京都に住みたい。", "なぜか眠い。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("何か／誰か／どこか", found_in(sentence))

    def test_forms_the_lessons_do_not_write(self) -> None:
        for sentence, pattern, text in (
            ("妹は遊んでばかりだ。", "〜てばかりいる", "でばかり"),
            ("文句を言ってばかりで、何もしない。", "〜てばかりいる", "てばかり"),
            ("毎日少しずつ練習しさえすれば上手になる。", "〜さえ〜ば", "さえすれば"),
            ("医者としての意見を聞きたい。", "の", "の"),
            ("歩きながらの電話は危ない。", "の", "の"),
            ("もっと勉強せねばならない。", "〜なければなりません", "ねばならない"),
            ("規則は守らねばなりません。", "〜なければなりません", "ねばなりません"),
            ("明日は晴れるかなぁ。", "〜かな", "かなぁ"),    # (drawn out, it is かな whole, plan 363)
        ):
            with self.subTest(sentence=sentence):
                self.assertEqual(found_in(sentence).get(pattern), text, found_in(sentence))
        # ...where the letters are something else
        self.assertNotIn("〜てばかりいる", found_in("来たばかりです。"))
        self.assertNotIn("〜ば", found_in("もっと勉強せねばならない。"))
        self.assertIn("〜ば", found_in("雨が降れば行かない。"))

    def test_narrow_rules_on_their_variants(self) -> None:
        # (the audit of the narrow rules, plan 272) each rule read by what
        # its sentence says, never by one word beside it
        for sentence, pattern in (
            ("受付は一応午後五時としてあります。", "〜てある"),        # set as, as written
            ("一か月に、一回は実家に帰る。", "〜に〜回"),               # a comma is no moment
            ("旅行に行くたび、写真を撮る。", "〜たびに"),
            ("半月ぶりの休みだ。", "〜ぶりに"),                          # a span spelled whole
            ("二日酔いで頭が重い。", "〜で（理由）"),
            ("コロナで旅行が中止になった。", "〜で（理由）"),
            ("数だけそろえても意味がない。", "〜だけ"),
            ("本当よ！", "よ"),
        ):
            with self.subTest(sentence=sentence):
                self.assertIn(pattern, found_in(sentence))
        for sentence, pattern in (
            ("母親としてあるべき態度。", "〜てある"),
            ("食べた後に、一回うがいをする。", "〜に〜回"),
            ("長いたびに出た。", "〜たびに"),
            ("彼の話しぶりは丁寧だ。", "〜ぶりに"),
            ("雪で城を作った。", "〜で（理由）"),                      # a material, no cause
            ("読んだ本の数だけ世界が広がる。", "〜だけ"),
            ("星よ、光れ。", "よ"),                                      # called to
            ("いつ来ると？", "と"),                                      # Hakata's question
            ("いつ来ると？", "〜と"),
            ("あと一息で完成だ。", "で"),                                # almost
            ("意味のない話はやめよう。", "の"),                          # = が
            ("車の多い道は危ない。", "の"),
            ("おはいりやす。", "〜やすい／〜にくい"),
        ):
            with self.subTest(sentence=sentence):
                self.assertNotIn(pattern, found_in(sentence))
        self.assertIn("の", found_in("日本の古い家。"))
        self.assertIn("受身形 〜られる", found_in("上司にご指摘された。"))
        # a quoted clause's を is its own: the passive of 考える stands
        self.assertIn("受身形 〜られる", found_in("犬が人の言葉を理解すると信じられている。"))
        # ...and a を of a compound particle or another clause leaves a
        # passive that goes on, or is called for, the passive
        self.assertIn("受身形 〜られる", found_in("大会の準備は、地元の学生を中心に進められている。"))
        self.assertIn("受身形 〜られる", found_in("参加者は全員、名札をつけるよう求められる。"))
        # 〜と "whenever" after a deed only -- never a noun UniDic read as
        # an old verb or an adjective's stem, nor と一緒に; 〜のに never
        # before かえる ("for a new one"); a て-form's point never after
        # an adjective's くて
        self.assertIn("〜と", found_in("窓を開けると、海が見える。"))
        self.assertNotIn("〜と", found_in("ねこといっしょにねる。"))
        self.assertNotIn("〜と", found_in("日本のおかしと、おちゃ。"))
        self.assertNotIn("〜のに", found_in("古いシャツを新しいのにかえた。"))
        self.assertIn("〜てよかった", found_in("間に合ってよかった。"))
        self.assertNotIn("〜てよかった", found_in("部屋がひろくてよかった。"))
        # an embedded question, どんな物か, is no 〜か〜か before the
        # question asked politely
        self.assertNotIn("〜か〜か", found_in("この箱の中がどんな物か説明できますか。"))
        # 〜に足る on the verb, never on the foot
        self.assertIn("〜に足る", found_in("信用するに足る話だ。"))
        self.assertNotIn("〜に足る", found_in("森に足を踏み入れた。"))

    def test_although_before_a_verb(self) -> None:
        # 〜のに is "although" before whatever the next clause does
        for sentence in ("雨なのに出かけた。", "知っているのに教えない。", "約束したのに来なかった。", "悪いのに休まない。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜のに", found_in(sentence))
        # ...and "for (doing)", the second use its tour teaches
        for sentence in ("パンを切るのに使う。", "駅まで行くのに時間がかかる。", "この部屋は勉強するのに便利だ。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜のに", found_in(sentence))
        # ...never the の + に of a deed met or noticed
        for sentence in ("山に登るのに成功した。", "彼がいるのに気づいた。", "人前で話すのに慣れた。",
                         "赤いのにしよう。", "姉が静かなのにひきかえ、妹はうるさい。", "去年が暖かかったのに対して、今年は寒い。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("〜のに", found_in(sentence))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class SegmentationRoundPointTests(unittest.TestCase):
    """The points a round on segmentation and grammar found lit wrongly
    or left unlit (plan 272), each on sentences written for the rule."""

    def test_a_request_is_said_to_someone(self) -> None:
        # a request before a call by name, a person or an insult, or before
        # the plea it is said with
        for sentence in ("早く起きて、お父さん！", "ペン貸して、一本だけでいいから。", "手伝って、お願いだから。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜て／〜ないで（依頼）", found_in(sentence))
        # ...never a play called in a commentary
        self.assertNotIn("〜て／〜ないで（依頼）", found_in("左サイドを駆け上がって、シュート！"))

    def test_two_descriptions_are_no_adverb(self) -> None:
        for sentence in ("広く明るい部屋。", "明るく静かな部屋を探している。", "細長く白い指。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("〜く／〜に（副詞形）", found_in(sentence))
        for sentence in ("すごく広い。", "珍しく暖かい日だ。", "強く押してください。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜く／〜に（副詞形）", found_in(sentence))

    def test_passive_or_potential_by_what_the_sentence_says(self) -> None:
        for sentence, point, other in (
            ("この本は図書館で借りられますか。", "可能形 〜(ら)れる", "受身形 〜られる"),     # asked
            ("誰でも簡単に覚えられる。", "可能形 〜(ら)れる", "受身形 〜られる"),             # ease
            ("一晩で全部覚えられっこない。", "可能形 〜(ら)れる", "受身形 〜られる"),
            ("その城は江戸時代に建てられた。", "受身形 〜られる", "可能形 〜(ら)れる"),       # done
            ("会議は予定どおり進められた。", "受身形 〜られる", "可能形 〜(ら)れる"),
            ("この寺は僧侶たちによって守られている。", "受身形 〜られる", "可能形 〜(ら)れる"),
        ):
            with self.subTest(sentence=sentence):
                self.assertIn(point, found_in(sentence))
                self.assertNotIn(other, found_in(sentence))

    def test_naru_s_own_negative_after_ha(self) -> None:
        self.assertIn("ない形 〜ない", found_in("努力は決してむだにはならない。"))
        self.assertIn("〜てはならない", found_in("ここで走ってはならない。"))
        self.assertNotIn("ない形 〜ない", found_in("ここで走ってはならない。"))

    def test_a_saying_keeps_only_its_particles_and_endings(self) -> None:
        # a saying folded whole takes its particles and its last word's
        # endings with it: no たい in 猫の手も借りたい, no passive in 賽は投げ
        # られた (plan 272)
        self.assertNotIn("〜たいです", found_in("年末は猫の手も借りたいくらいだ。"))
        self.assertNotIn("受身形 〜られる", found_in("もう賽は投げられた。"))
        # ...and never a construction the catalogue teaches on its own words
        for sentence, point in (("工事は昼夜を問わず続いた。", "〜を問わず"),
                                ("彼はそれを一顧だにしなかった。", "〜だに"),
                                ("あんな失敗は若気の至りだ。", "〜の至り")):
            with self.subTest(sentence=sentence):
                self.assertIn(point, found_in(sentence))

    def test_no_volitional_after_a_demonstrative(self) -> None:
        # この and その open a noun: このやろう is この + 野郎
        self.assertNotIn("意向形 〜(よ)う", found_in("このやろう、覚えてろ！"))
        self.assertIn("意向形 〜(よ)う", found_in("このパンを食べよう。"))
        self.assertIn("意向形 〜(よ)う", found_in("その店に行こう。"))

    def test_a_fused_particle_has_no_point_of_its_own(self) -> None:
        # a particle the construction writes between its own letters
        self.assertNotIn("も", found_in("雪にもかかわらず、彼は来た。"))
        self.assertNotIn("に", found_in("毎朝走ることにした。"))
        # ...never one between the pattern's 〜 marks
        self.assertIn("は", found_in("象は鼻が長い。"))
        self.assertIn("が", found_in("象は鼻が長い。"))

    def test_a_te_before_no_deed_gives_its_reason(self) -> None:
        for sentence in ("隣の工事の音が響いてうるさい。", "雪が積もって歩けない。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜て（理由）", found_in(sentence))
                self.assertNotIn("〜て、〜て", found_in(sentence))
        for sentence in ("朝起きて顔を洗う。", "ちょっと待って、高いよ。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("〜て（理由）", found_in(sentence))
        # the て another construction is written with is that one's
        self.assertNotIn("〜て、〜て", found_in("子どもだからといって、甘やかしてはいけない。"))
        self.assertIn("〜て、〜て", found_in("駅まで歩いて、電車に乗った。"))

    def test_a_te_pattern_written_on_its_stem(self) -> None:
        for sentence, point in (("開会に先立ち、市長があいさつした。", "〜に先立って"),
                                ("気温が上がるにつれ、汗が出る。", "〜につれて"),
                                ("三日にわたり会議が続いた。", "〜にわたって")):
            with self.subTest(sentence=sentence):
                self.assertIn(point, found_in(sentence))
        # ...where the stem closes its clause, never before ます
        self.assertNotIn("〜にわたって", found_in("工事は三か月にわたります。"))

    def test_points_written_another_way(self) -> None:
        self.assertIn("〜と〜とどちらが", found_in("りんごとみかんと、どちらが好き？"))
        self.assertIn("〜上に", found_in("この店は安いうえに、味もいい。"))
        self.assertNotIn("〜上に", found_in("机の上に本がある。"))
        self.assertIn("〜くて／〜で", found_in("このペンは書きやすくて便利だ。"))
        self.assertIn("〜でしょう", found_in("これ、うまいっしょ。"))

    def test_points_their_neighbours_refuse(self) -> None:
        for sentence, point in (("日本語が上手に話せない。", "〜が上手です／下手です"),
                                ("そんなことはあり得ない。", "〜があります／います"),
                                ("考えようによっては、いい話だ。", "〜ように"),
                                ("もう諦めるしかない。", "もう〜ない"),
                                ("成績次第では、進学できる。", "〜は〜が"),
                                ("安いのは助かるが、重いのが難点だ。", "〜のは〜だ"),
                                ("駅を出たところで、友達に会った。", "〜たところで"),
                                ("ぶっちゃけ、つまらなかった。", "可能形 〜(ら)れる"),
                                ("手袋を片方なくしてしまった。", "〜なくして(は)")):
            with self.subTest(sentence=sentence):
                self.assertNotIn(point, found_in(sentence))
        for sentence, point in (("彼は日本語が上手です。", "〜が上手です／下手です"),
                                ("好きなのはすしです。", "〜のは〜だ"),
                                ("今さら謝ったところで、もう遅い。", "〜たところで"),
                                ("漢字が読める。", "可能形 〜(ら)れる"),
                                ("努力なくして成功はない。", "〜なくして(は)")):
            with self.subTest(sentence=sentence):
                self.assertIn(point, found_in(sentence))

    def test_no_point_lights_a_mark(self) -> None:
        # a point written across a comma lights the words on either side
        sentence = "お茶とコーヒーと、どちらがいいですか？"
        from study import analysis
        hit = next(g for g in analysis.analyze_local(sentence)["grammar"] if g["pattern"] == "〜と〜とどちらが")
        self.assertTrue(all("、" not in sentence[a:b] for a, b in hit["segments"]))

    def test_advice_is_no_plea(self) -> None:
        # 〜たほうがいい after a comma is advice, a clause of its own: the て
        # before it links, and asks for nothing
        self.assertNotIn("〜て／〜ないで（依頼）", found_in("薬を飲んで、よくねたほうがいいよ。"))
        self.assertIn("〜て／〜ないで（依頼）", found_in("ペン貸して、一本だけでいいから。"))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class ParticleLetterPointTests(unittest.TestCase):
    """Plan 305: a は that is the first letter of a word written in kana
    (はいしゃ, はこ) lights no topic, and no 〜は〜が over it; the topic
    before a kana word stays lit."""

    def topics(self, sentence: str) -> list[int]:
        return [h["start"] for h in grammar_detect.hits(sentence) if h["pattern"] == "は"]

    def test_no_topic_on_a_words_first_letter(self) -> None:
        for sentence in ("子どものころから、はいしゃがこわくて、行けなかった。", "やっとはいしゃへ行きました。",
                         "二人ではこを運びました。", "ここではこがよくうれています。"):
            with self.subTest(sentence=sentence):
                self.assertEqual(self.topics(sentence), [])
                self.assertNotIn("〜は〜が", found_in(sentence))
        # (はこの中には: the は of には alone)
        self.assertEqual(self.topics("はこの中にはねこがいました。"), [5])

    def test_the_topic_before_a_kana_word(self) -> None:
        for sentence, at in (("それはいしゃのかばんです。", 2), ("父はいしゃです。", 1),
                             ("日本ではこめを食べます。", 3), ("わたしはこの本が好きです。", 3)):
            with self.subTest(sentence=sentence):
                self.assertEqual(self.topics(sentence), [at])


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class CanEnterPointTests(unittest.TestCase):
    """Plan 306: 入る's potential, はいれる, lights 可能形 -- read as 入る
    conjugating as 下一段 -- and 入れる, to put in, never does."""

    def test_the_potential_of_entering(self) -> None:
        for sentence in ("うん、日曜日なら入れる。", "この店は誰でも入れます。", "四人では入れないから"):
            with self.subTest(sentence=sentence):
                self.assertIn("可能形 〜(ら)れる", found_in(sentence))
        for sentence in ("お茶を入れましょう。", "冷蔵庫に入れてください。", "ねぎは入れますか。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("可能形 〜(ら)れる", found_in(sentence))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class AnotherConstructionsMoTests(unittest.TestCase):
    """Plan 306: 〜も〜も lists two things alike -- never with a も another
    construction owns, as the breakdown audit found it lit."""

    def test_a_mo_owned_elsewhere_lists_nothing(self) -> None:
        for sentence in ("お金を下ろせる店も多く、夜中に急に現金が必要になっても困らない。",       # 〜ても
                         "私も以前は、チャイムが鳴っても、手がはなせなかった。",
                         "地元の歴史にかけては誰にも負けないという方はもちろん、話すのが好きな方もどうぞ。",  # 誰にも
                         "根拠も示さずに言う人が、かえって支持を集めることもある。"):                  # こともある
            with self.subTest(sentence=sentence):
                self.assertNotIn("〜も〜も", found_in(sentence))
        for sentence in ("山も川もきれいです。", "私も弟も行きます。", "肉も魚も食べない。", "学校でも家でも勉強する。",
                         "雨の日も風の日も歩いた。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜も〜も", found_in(sentence))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class AGuessIsNoWillTests(unittest.TestCase):
    """Plan 306: 〜ようと思う is a will (起きようと思う); the copula's だろう
    before と思う is a guess, and lights 〜だろう alone."""

    def test_the_copulas_guess(self) -> None:
        for sentence in ("夜の山はさむいだろうと思って、セーターを持っていきました。", "田中さんも来るだろうと思います。",
                         "有利だろうと思われていた。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("〜ようと思う", found_in(sentence))
                self.assertIn("〜だろう", found_in(sentence))
        for sentence in ("明日は早く起きようと思います。", "日本へ行こうと思っています。", "勉強しようと思う。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜ようと思う", found_in(sentence))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class SaidAndSufferedTests(unittest.TestCase):
    """Plan 306: the られる of what is said or thought after と, and of
    what someone the dictionary calls a person did to one, is the passive
    alone -- never the potential beside it."""

    def test_the_passive_alone(self) -> None:
        for sentence in ("「深くおわび申し上げます」と読み上げられる謝罪文は、どれもよく似ている。",
                         "家だと、スマホが鳴ったり家族に話しかけられたりして、集中しづらい。",
                         "原因は寝不足だと考えられる。",
                         "この町は昔から住みやすいと感じられている。",
                         "出てきたところを友人に見られてばつが悪かった。"):
            with self.subTest(sentence=sentence):
                self.assertIn("受身形 〜られる", found_in(sentence))
                self.assertNotIn("可能形 〜(ら)れる", found_in(sentence))
        # (...but a を the clause keeps is no passive's, with nobody
        # before に: "being able to feel it as natural")
        for sentence in ("この本は図書館で借りられますか。", "誰でも簡単に覚えられる。",
                         "それを当然と感じられること自体が、先人のおかげなのだ。"):
            with self.subTest(sentence=sentence):
                self.assertIn("可能形 〜(ら)れる", found_in(sentence))
                self.assertNotIn("受身形 〜られる", found_in(sentence))


def _on(sentence: str, piece: str) -> set[str]:
    """The points lit on the られ of `piece` (its last occurrence), the
    link the whole verb makes before a comma aside (感じられ、, plan 364)."""
    at = sentence.rindex(piece) + piece.index("られ")
    return {h["pattern"] for h in grammar_detect.hits(sentence)
            if any(a <= at < b for a, b in h["segments"])} - {"連用形 〜、〜"}


_PASSIVE, _POTENTIAL = "受身形 〜られる", "可能形 〜(ら)れる"


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class ThePassiveOrThePotentialTests(unittest.TestCase):
    """Plan 306: a る-verb's られる is read from its clause. The passive
    where something goes on, comes about or is done for good (伝えられて
    きた, 忘れられてしまう), where it says how a thing strikes one (重く
    感じられ), where a gift is kept (機会すら与えられず), where it befalls
    without warning (急に話しかけられて), where the clause right before
    has just said, in a passive, what is done to it (置かれたあと、…集め
    られる), in the past with no limit or speed to say "could" (深夜まで
    続けられた), and for what is asked, held or used (認められない, 用い
    られない). The potential for a verb the dictionary calls intransitive
    (答えられる, 触れられる), with a word of skill (うまく), asked (乗りかえ
    られるかな), wished (ものなら) or after a condition met (少し待てば). A
    rule's evidence never takes both readings away."""

    def test_the_passive(self) -> None:
        for sentence, piece in (
                ("見つかった物は、数日その駅に置かれたあと、大きな駅の忘れ物センターに集められる。", "集められる"),
                ("訳者が言葉を一つ選ぶたびに、何かが失われ、何かが付け加えられることは想像にかたくない。", "付け加えられる"),
                ("親しい友人と口論した翌日、急に敬語で話しかけられて、その冷たさにたじろいだことがある。", "話しかけられ"),
                ("世に認められる前、その画家は作品を展示する機会すら与えられず、貧困の中で創作を続けた。", "与えられ"),
                ("苦い豆を勧められて、コーヒーが好きになった。", "勧められ"),
                ("住民から何度も苦情が寄せられたにもかかわらず、工事は深夜まで続けられた。", "続けられ"),
                ("暴動はすぐに鎮められた。", "鎮められ"),
                ("その物語は世代から世代へと口伝えで伝えられてきた。", "伝えられ"),
                ("写真に写っていない場面は、時間がたつと忘れられてしまう。", "忘れられ"),
                ("万年筆が手に重く感じられ、まだうまく使いこなせずにいる。", "感じられ"),
                ("不思議と昔からの親友のように感じられる。", "感じられる"),
                ("理由のいかんによらず、遅刻は認められない。", "認められ"),
                ("この語は今では用いられない。", "用いられ"),
                ("ピックは硬い地表を砕くために用いられる長い取っ手の道具だ。", "用いられる"),
                ("声をかけられるままに、何度も仕事を変えてきました。", "かけられる"),
                # (and as before: a doer before に, a quotation's と)
                ("先生にほめられた。", "ほめられ"),
                ("夜十時に、友だちに来られました。", "来られ"),
                ("二年目の冬に葉が落ち始めたのは、なぜだと考えられるか。", "考えられる"),
                ("自転車店の主人に、部品を取り替えればまだ長く乗れると勧められたから", "勧められ")):
            with self.subTest(sentence=sentence):
                # (考えられる after と is "it can be thought" too, plan 364)
                self.assertEqual(_on(sentence, piece) - {"〜と思われる／〜と考えられる"}, {_PASSIVE})

    def test_the_potential(self) -> None:
        for sentence, piece in (
                ("しかし、私にとって外国語を学ぶいちばんの楽しさは、ほかの国の人の考え方にふれられる点だ。", "ふれられる"),
                ("あしたの面接で長所や短所を聞かれたら、うまく答えられるか不安でならない。", "答えられる"),
                ("今は、新しい映画も少し待てば家で見られるようになった。", "見られる"),
                ("必要な材料さえ集まれば、来月から製品の製造を始められる。", "始められる"),
                ("皆さんが支えてくださればこそ、この仕事をやりとげられたのです。", "やりとげられ"),
                ("忘れられるものなら、あの日のことは忘れたい。", "忘れられる"),
                ("次の駅で、八時の特急に乗りかえられるかな。", "乗りかえられる"),
                ("誰でも簡単に用いられる方法だ。", "用いられる"),
                # (and as before: a negative, a wish to proceed that cannot)
                ("朝早く起きられない。", "起きられ"),
                ("雪崩で道路が封鎖され、救援物資を届けようにも届けられない状況が続いている。", "届けられ")):
            with self.subTest(sentence=sentence):
                self.assertEqual(_on(sentence, piece), {_POTENTIAL})

    def test_both_where_nothing_decides(self) -> None:
        for sentence, piece in (("ふれられる", "ふれられる"), ("決められる", "決められる"),
                                ("この橋は心強く作られているので、地震にも耐えられる。", "耐えられる"),
                                ("手に入らない日があるから、手に入る日の喜びも感じられる。", "感じられる")):
            with self.subTest(sentence=sentence):
                self.assertEqual(_on(sentence, piece), {_PASSIVE, _POTENTIAL})


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class TheTeOfACauseTests(unittest.TestCase):
    """Plan 306: a て whose clause is what a thing went through, or what
    one could do, before what befell (a deed not done, what it became,
    what one had to do) gives the cause -- 〜て（理由）, never 〜て、〜て.
    Someone's deed before it, a deed after it, a condition, a question
    or a second clause that says "and then" stays a sequence; a て inside
    the phrase it closes is its verb's manner; a frame of its own is
    neither."""

    def test_the_cause(self) -> None:
        for sentence in ("雨がふって、行きませんでした。",
                         "電車が遅れて、約束の時間に間に合いませんでした。",
                         "借金がふえて、家を売らざるを得なかった。",
                         "海ではあそべませんでしたが、家族でゆっくり話せて、いい旅行になりました。",
                         "数字を見てこわくなったことが、今思えばよいきっかけだった。",
                         "雨が降って、楽しみにしていた試合が中止になった。",
                         "行き先が分からなくなって、不安になった。",
                         "その鉄の棒はさびてぼろぼろになった。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜て（理由）", found_in(sentence))
                self.assertNotIn("〜て、〜て", found_in(sentence))

    def test_a_sequence(self) -> None:
        for sentence in ("店に入って、コーヒーを注文した。",
                         "電車が来て、乗りました。",
                         "家に帰って、何も食べなかった。",
                         "夜中に目がさめて、それから眠れなかった。",
                         "季節が変わって寒くなると、体の具合が悪くなります。",
                         "月曜日は午前中だけ開館して、午後からは休館となる。",
                         "しかし王女は部屋に立てこもって出てこなかった。",
                         "収穫の直前に台風で稲が倒れたのを見て、農家の悔しさを思わずにはいられなかった。",
                         # (a manner inside the phrase its verb closes)
                         "通勤時間がなくなり、自分の都合に合わせて働けるというよい点は大きい。",
                         "持ち主にとっても、高い費用をかけて家を取りこわさずに済むのはありがたい。",
                         "一人で行くならいざ知らず、小さな子どもを連れて山に登るのは危ない。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("〜て（理由）", found_in(sentence))

    def test_neither(self) -> None:
        for sentence in ("若者の政治離れが言われて久しいが、若者ばかりを責めるのは酷だろう。",
                         "この習慣は絶えて久しい。",
                         "確かに、旅行先で道を尋ねる程度なら、機械に任せて差し支えない場面は増えた。",
                         "随意に退席してかまいません。",
                         "枝葉末節の議論はもうそろそろ止めにして、本筋の話に移りませんか。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("〜て（理由）", found_in(sentence))
                self.assertNotIn("〜て、〜て", found_in(sentence))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class ThroughWrittenToushiteTests(unittest.TestCase):
    """Plan 306: 〜を通じて's lesson says "Also を通して": a channel or a
    span (画面を通して, 一年を通して, 機械を通した会話) -- never the verb
    通す, passing a thing through (目を通す, 針に糸を通す, 手を通してない)
    or letting someone by (彼らを通した。)."""

    def test_the_channel(self) -> None:
        for sentence in ("最近では、タブレットの画面を通して、遠くにいる通訳者が手伝う方法も広まっている。",
                         "この地方は一年を通して雨が多い。",
                         "機械を通した会話では、相手の冗談の間合いはおろか、沈黙の意味すら伝わらない。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜を通じて", found_in(sentence))
                self.assertNotIn("〜て、〜て", found_in(sentence))
        for sentence in ("書類に目を通してください。", "針に糸を通して、ボタンをつけた。",
                         "私はわきによって彼らを通した。", "まだその上着には手を通してないんだ。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("〜を通じて", found_in(sentence))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class AGaOfItsOwnClauseTests(unittest.TestCase):
    """Plan 306: 〜は〜が's が is the subject of what is said of the topic
    -- never one inside a quotation opened after it, a clause the
    nominaliser の makes into what is said, asked or done, or a purpose
    said of a noun (〜ための)."""

    def test_a_ga_held_elsewhere(self) -> None:
        for sentence in ("母は、おとうとに「えびとたまごとどちらがおいしいですか。」と聞きました。",
                         "問題の多くは、そもそも何が問われているのかさえはっきりしない。",
                         "標準語は便利な反面、地域ごとの言葉の違いが失われていくのはさびしい。",
                         "大切なのは、選手が自分で考えるための手がかりとして使うことだろう。",
                         "塩は魚が腐るのを防ぐ。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("〜は〜が", found_in(sentence))
        for sentence in ("象は鼻が長い。", "わたしは中国語が話せます。", "私は寒いのが苦手です。", "彼は経験が多いので、向いている。",
                         "君には正義感がないのか。", "この町は「さくら」という名前が有名だ。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜は〜が", found_in(sentence))


class AWhereWithEvenTests(unittest.TestCase):
    """Plan 306: 〜でも is a noun + でも offered (お茶でも) or "even" in
    place of が (子どもでも) -- never a で of where or of in what respect
    after a noun and its の, with も (家の中でも, お金の面でも), nor the
    first of a pair the copula closes (学者でも辞書でもなく, 恥でも何でも
    ない), whose で is the copula's as the second's is. And 〜の中で is
    "among" with も as without it: 家の中でもセーターを着る is inside."""

    def test_a_place_with_even_is_no_demo(self) -> None:
        for sentence in ("それに、家の中でもセーターを着ることにしました。", "高校野球の世界でも、データを活用するチームが増えている。",
                         "電車代があまりかからなくなったので、お金の面でも助かっている。",
                         "専門家の間でも、この問題については意見が分かれている。",
                         "助けを受けることは、恥でも何でもなかったのだ。",
                         "言葉の寿命を決めるのは、学者でも辞書でもなく、使う人々である。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("〜でも", found_in(sentence))
        for sentence in ("お水でも飲みませんか。", "このかんじは子どもでも読めます。", "雨でも行きます。",
                         "週まつ、えいがでも見ませんか。", "試験の前でも勉強しない。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜でも", found_in(sentence))

    def test_the_first_of_a_copula_pair_is_the_copula(self) -> None:
        for sentence in ("彼は医者でも弁護士でもない。", "学者でも辞書でもなく、使う人々である。", "恥でも何でもなかった。"):
            with self.subTest(sentence=sentence):
                self.assertIn(("です／だ", "でも"), keys(sentence))

    def test_inside_with_even_is_not_among(self) -> None:
        for sentence in ("それに、家の中でもセーターを着ることにしました。", "船は大しけの中でも性能よく運航した。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("〜の中で", found_in(sentence))
        for sentence in ("果物の中でも、特にりんごが好きです。", "四人の中で、わたしがいちばん小さいです。",
                         "日本の都市の中でも東京は特に大きい。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜の中で", found_in(sentence))


class AnEvenMadeTests(unittest.TestCase):
    """Plan 306: まで after a thing added to what its sentence listed or
    said before it is "even", no から〜まで: 電気代やガス代まで上がって
    いる, 強い風に加えて、雨まで降り出した -- never after a place, a count
    or a time, which a list may hold as an end (駅や空港まで送ります)."""

    def test_even_after_what_is_added(self) -> None:
        for sentence in ("小麦や石油を輸入する費用が増え、パンや調味料のみならず、電気代やガス代まで上がっている。",
                         "カラスは非常に賢い鳥で、ごみ袋の色や、ごみを集める車が来る時刻まで覚えるという。",
                         "試合の流れや選手の気持ちまでは、数字に表れないからだ。",
                         "強い風に加えて、雨まで降り出した。", "道に迷った上に、雨まで降ってきた。",
                         "駅前のこの書店は新しい本に限らず、古典の全集までそろえている。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("から〜まで", found_in(sentence))
        for sentence in ("駅や空港まで送ります。", "一人につき二枚まで買えます。", "十時まで働きます。", "最後まで読んだ。",
                         "机の上に本を置いて、駅まで歩いた。", "東京から大阪まで行きます。"):
            with self.subTest(sentence=sentence):
                self.assertIn("から〜まで", found_in(sentence))


class APieceAnotherConstructionOwnsTests(unittest.TestCase):
    """Plan 306: a particle a construction has fused (〜ものを's を, 〜や
    否や's や) is no marker of its own; 〜ても is never the て of a
    particle made of a verb (にとっても is にとって and "too"); 〜にします
    is never ように's に."""

    def test_pieces_owned(self) -> None:
        for sentence, pattern, at in (("もっと早く相談していれば、損失を出さずに済んだものを。", "を", "ものを"),
                                      ("私が鍵を開けるや否や、ビデオ通話がかかってくる。", "や", "や否や"),
                                      ("持ち主にとっても、ありがたい。", "〜ても", "て"),
                                      ("日本の歴史についても学びたい。", "〜ても", "て"),
                                      ("夜おそくまで起きないようにします。", "〜にします", "に")):
            with self.subTest(sentence=sentence):
                first = sentence.index(at)
                self.assertFalse([h for h in grammar_detect.hits(sentence)
                                  if h["pattern"] == pattern and first <= h["start"] < first + len(at)])
        self.assertIn(("も", "も"), keys("持ち主にとっても、ありがたい。"))
        for sentence, pattern in (("パンやケーキを買う。", "や"), ("雨がふっても、私は歩いて行きます。", "〜ても"),
                                  ("コーヒーにします。", "〜にします"), ("損失を出した。", "を")):
            with self.subTest(sentence=sentence):
                self.assertIn(pattern, found_in(sentence))


class TwoPartsOfOnePointTests(unittest.TestCase):
    """Plan 306: 〜ば〜ほど says one word twice (読めば読むほど), never a
    ば and a later これほど or どれほど; 〜も〜ば〜も lists two things
    alike, never an amount's も (数年もすれば) or a question word's."""

    def test_ba_hodo_and_mo_ba_mo(self) -> None:
        for sentence, pattern in (("もっと早く専門家に相談していれば、これほどの損失を出さずに済んだものを。", "〜ば〜ほど"),
                                  ("測る側が信頼を失えば、どれほど正確な数字も人を安心させはしない。", "〜ば〜ほど"),
                                  ("だが、選ばれた言葉の多くは、数年もすれば誰も口にしなくなる。", "〜も〜ば〜も"),
                                  ("三日もすれば、誰も覚えていない。", "〜も〜ば〜も")):
            with self.subTest(sentence=sentence):
                self.assertNotIn(pattern, found_in(sentence))
        for sentence, pattern in (("日本語は勉強すればするほど面白くなる。", "〜ば〜ほど"), ("値段は安ければ安いほどいい。", "〜ば〜ほど"),
                                  ("考えれば考えるほど、分からなくなった。", "〜ば〜ほど"),
                                  ("運動は、しなければしないほど、つかれやすくなる。", "〜ば〜ほど"),
                                  ("この町は海もあれば、山もある。", "〜も〜ば〜も"),
                                  ("人生には、いい日もあれば悪い日もある。", "〜も〜ば〜も")):
            with self.subTest(sentence=sentence):
                self.assertIn(pattern, found_in(sentence))
        # (考える人もいれば…守っても…考える人もいる: the pair's last も is 人も)
        sentence = "教えれば言葉を残せると考える人もいれば、教室で守っても意味がないと考える人もいる。"
        hit = next(h for h in grammar_detect.hits(sentence) if h["pattern"] == "〜も〜ば〜も")
        self.assertEqual(hit["end"], sentence.rindex("人も") + 2)


class WhatIsSaidIsNoConditionTests(unittest.TestCase):
    """Plan 306: the と of what is said or realised is the quotation's,
    never 〜と's "whenever" -- after a stated clause and before a verb of
    knowing (すぎないと気づかされる), or across a comma to the one verb of
    saying or showing that follows (いけないと、母が言った). And ないと at
    the end of what is said is 〜ないといけない said short."""

    def test_quoted(self) -> None:
        for sentence in ("自分たちの「当たり前」が、ある時代のある土地の習慣にすぎないと気づかされるからだ。",
                         "しかし、減り方を変えることはできるのだと、この町は示している。",
                         "ねる前にスマホを見ちゃいけないと、母が言った。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("〜と", found_in(sentence))
                self.assertIn("と", found_in(sentence))
        for sentence in ("家に帰ると、母が言った。", "春になると、花が咲きます。", "雨が降らないと、困る。",
                         "この道をまっすぐ行くと、駅があります。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜と", found_in(sentence))

    def test_must_said_short(self) -> None:
        for sentence in ("もうこんな時間だから、帰らないと。", "早く行かないとね。"):
            with self.subTest(sentence=sentence):
                lit = found_in(sentence)
                self.assertEqual(lit.get("〜ないといけない"), "ないと")
                self.assertNotIn("と", lit)
                self.assertNotIn("〜と", lit)
        self.assertEqual(found_in("お金をはらわないといけない。").get("〜ないといけない"), "ないといけない")


class TheCopulasDeTests(unittest.TestCase):
    """Plan 306: the で of 〜ではあるまいし is the copula's, no place; で
    + すら + ある is no 〜くて／〜で; and 〜は〜が never pairs a topic with a
    が inside a clause こと makes a noun of, or one that describes a noun
    past an adverb (効果が実際より大きく見える危険)."""

    def test_copula_de_points(self) -> None:
        hits = grammar_detect.hits("子どもではあるまいし、一人で電車に乗れるよ。")
        self.assertFalse([h for h in hits if h["pattern"] == "で" and h["start"] == 3])
        self.assertIn("〜ではあるまいし", found_in("子どもではあるまいし、一人で電車に乗れるよ。"))
        self.assertNotIn("〜くて／〜で", found_in("今の私たちには奇妙ですらある感覚だが、当時は自然だった。"))
        from study import analysis
        de = next(t for t in analysis.analyze_local("今の私たちには奇妙ですらある感覚だ。")["tokens"] if t["surface"] == "で")
        self.assertIn("ですらある", (de.get("gloss") or {}).get("en", ""))
        self.assertIn("〜くて／〜で", found_in("このへやはひろくて、しずかです。"))

    def test_wa_ga_held_out_of_inner_clauses(self) -> None:
        sentence = ("失敗が共有されないことの害は、時間や研究費の無駄にとどまらず、成功例ばかりが目に入ることで、"
                    "治療の効果が実際より大きく見える危険にまで及ぶ。")
        self.assertNotIn("〜は〜が", found_in(sentence))
        for sentence in ("象は鼻が長い。", "私は背が高く見える。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜は〜が", found_in(sentence))


class AnInstructionReportedTests(unittest.TestCase):
    """Plan 306: 〜ように言う reports any instruction -- 命じる, 注意する,
    求める as 頼む -- never a purpose its comma sets apart."""

    def test_instructions(self) -> None:
        for sentence in ("部長は全員に残るように命じた。", "医者にたばこをやめるように注意された。",
                         "ペリーは、日本に門戸を開くように要求した。", "母に早く帰るように頼んだ。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜ように言う", found_in(sentence))
        self.assertIn("〜ように", found_in("かぜをひかないように、注意してください。"))
        self.assertIn(("と", "と"), keys("新聞を読むにつけ、道の整備を急ぐべきだと強く感じる。"))


class APiecesOwnerTests(unittest.TestCase):
    """Plan 306: a point's piece another construction owns lights nothing
    of its own -- たとえ日曜日でも's でも is たとえ〜ても's, ともなると's も
    lists nothing, もう before an amount is "more" -- and はじめてでも is
    〜でも's "even", as 子どもでも is."""

    def test_the_construction_owns_its_piece(self) -> None:
        for sentence in ("たとえ日曜日でも、駅の窓口はあいています。", "たとえ子どもでも、約束は守るべきだ。"):
            with self.subTest(sentence=sentence):
                found = found_in(sentence)
                self.assertIn("たとえ〜ても", found)
                self.assertFalse({"〜でも", "で", "も"} & set(found))
        self.assertEqual(found_in("お茶でも飲みませんか。")["〜でも"], "でも")
        self.assertEqual(found_in("このかんじは子どもでも読めます。")["〜でも"], "でも")
        self.assertEqual(found_in("はじめてでもだいじょうぶ、まずお客さんにあいさつしてごらん。")["〜でも"], "でも")
        self.assertNotIn("も", found_in("はじめてでもだいじょうぶ、まずお客さんにあいさつしてごらん。"))

    def test_a_pair_never_takes_anothers_piece(self) -> None:
        found = found_in("連休ともなると、駅前の商店街は観光客で賑わい、歩くのも容易ではない。")
        self.assertIn("〜ともなると", found)
        self.assertNotIn("〜も〜も", found)
        for sentence in ("もう一度彼女に会えないものか。", "何とかもう少し時間をのばせない＿＿＿。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("もう〜ない", found_in(sentence))
        for sentence in ("もう食べられない。", "もう時間がない。", "パンはもうありません。", "もう一歩も歩けないよ。",
                         "あの店にはもう二度と行かない。"):
            with self.subTest(sentence=sentence):
                self.assertIn("もう〜ない", found_in(sentence))
        self.assertIn("〜も〜も", found_in("父も母も元気です。"))
        self.assertIn("〜も〜ば〜も", found_in(
            "教えれば言葉を残せると考える人もいれば、日常で話されなくなった言葉を教室で守っても意味がないと考える人もいる。"))


class TheLongestToIuFrameTests(unittest.TestCase):
    """Plan 306: the longest frame on と + 言う owns its pieces --
    〜といい〜といい no 〜という, Nからというもの 〜てからというもの, the
    たら of といったらない and the いえ of とはいえ no 〜たら and no order --
    and a story's plot after a comma is no 〜というものだ."""

    def test_the_frame_owns_its_pieces(self) -> None:
        for sentence in ("重さといい手ざわりといい、これは本物ではなさそうだ。",
                         "投票所の場所といい、期日前投票の手続きといい、若者の暮らしに合っているとは言いがたい。"):
            with self.subTest(sentence=sentence):
                found = found_in(sentence)
                self.assertIn("〜といい〜といい", found)
                self.assertNotIn("〜という", found)
        found = found_in("あの事故からというもの、彼は車に乗らなくなった。")
        self.assertEqual(found.get("〜てからというもの"), "からというもの")
        self.assertFalse({"〜という", "から〜まで"} & set(found))
        self.assertNotIn("〜たら", found_in("あの日の＿＿＿といったらなかった。"))
        self.assertNotIn("命令形 〜ろ／〜え", found_in("三年間日本語を＿＿＿とはいえ、まだ新聞はうまく読めない。"))
        found = found_in("幼いころから町きっての神童ともてはやされ、苦労もせずして偉業を成し遂げた、というものだ。")
        self.assertFalse({"〜というものだ", "〜ものだ"} & set(found))

    def test_the_lookalikes_keep_theirs(self) -> None:
        for sentence, point in (("田中という人が来ました。", "〜という"), ("それが友情というものだ。", "〜というものだ"),
                                ("一日で覚えろというのは、むりというものだ。", "〜というものだ"),
                                ("雨だったら、行かない。", "〜たら"), ("早く言え！", "命令形 〜ろ／〜え"),
                                ("日本に来てからというもの、毎日が楽しい。", "〜てからというもの"),
                                ("その美しさといったらない。", "〜といったらない"), ("春とはいえ、まだ寒い。", "〜とはいえ"),
                                ("昔はよくここで遊んだものだ。", "〜ものだ"), ("東京から大阪までは遠い。", "から〜まで")):
            with self.subTest(sentence=sentence):
                self.assertIn(point, found_in(sentence))


class MadeOfExtentTests(unittest.TestCase):
    """Plan 306: まで "even" where it stands for its verb's を (心まで温かく
    する, 井戸の水まで汚し), no から〜まで; まで + 〜になる's に no 〜までに;
    したまでです 〜までのことだ, said politely."""

    def test_even(self) -> None:
        for sentence in ("参加者の明るい表情には、見る人の心まで温かくするものがある。",
                         "畑で農薬を使い過ぎると、近くの井戸の水まで汚しかねない。",
                         "カラスは非常に賢い鳥で、ごみ袋の色や、ごみを集める車が来る時刻まで覚えるという。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("から〜まで", found_in(sentence))
        for sentence in ("駅から家まで歩きます。", "五時まで待ちます。", "最後まで読みました。", "明日まで待ってください。",
                         "完成まで見守る。", "駅まで送ります。", "店は十時から七時までです。",
                         "ほうちょうを強く押して、一気に骨まで切ること", "ホームまでお送りします。", "何冊まで借りられますか。"):
            with self.subTest(sentence=sentence):
                self.assertIn("から〜まで", found_in(sentence))

    def test_until_and_only(self) -> None:
        self.assertNotIn("〜までに", found_in("あいにく土曜日も十時までになってしまいますが、日曜日も入れません。"))
        self.assertIn("〜までに", found_in("十時までに来てください。"))
        self.assertEqual(found_in("駅員として、するべきことをしたまでです。").get("〜までのことだ"), "までです")
        self.assertNotIn("〜までのことだ", found_in("店は十時から七時までです。"))


class AWordOfItsOwnTests(unittest.TestCase):
    """Plan 306: a dictionary word or collocation that only looks like a
    point takes none -- 向き合う, 通り過ぎる, 一方の, それだけの, 責任を
    もって, どうやって行く -- and the point's own forms keep it."""

    def test_no_point(self) -> None:
        for sentence, point in (
                ("だが、社会に出て向き合う問題の多くは、そもそも何が問われているのかさえはっきりしない。", "〜あう"),
                ("まわりの人はみんな、見ないふりをして通りすぎていく。", "〜すぎる"),
                ("一方のグループはその後すぐに眠り、もう一方は朝まで起きていた。", "〜一方だ"),
                ("しかし、あの二時間にはそれだけのお金を払う意味があると思う。", "〜だけ"),
                ("社長に選ばれたからには、あの人も責任をもってしっかり働くべきだ。", "〜をもって"),
                ("駅からホテルまで、どうやって行く？", "〜ていく／〜てくる")):
            with self.subTest(sentence=sentence):
                self.assertNotIn(point, found_in(sentence))

    def test_the_points_own_forms(self) -> None:
        for sentence, point in (("ケーキを食べすぎた。", "〜すぎる"), ("みんなで話し合う。", "〜あう"),
                                ("物価は上がる一方だ。", "〜一方だ"), ("水だけ飲む。", "〜だけ"), ("それだけです。", "〜だけ"),
                                ("書面をもってお知らせします。", "〜をもって"), ("彼は実力をもって、周囲を認めさせた。", "〜をもって"),
                                ("だんだん寒くなっていく。", "〜ていく／〜てくる"),
                                ("この駅は便利になった一方で、古い店が消えた。", "〜一方で")):
            with self.subTest(sentence=sentence):
                self.assertIn(point, found_in(sentence))


class AConstructionOwnsItsPieceTests(unittest.TestCase):
    """Plan 306: a construction's piece lights no smaller point -- だから
    of だからといって is 〜からといって's, the て of にわたって (its に hidden
    by a blank or not) is no 〜てみる."""

    def test_the_piece_is_the_constructions(self) -> None:
        # (だからといって opening a sentence is a point of its own, plan 364)
        found = found_in("だからといって、数字を捨ててしまえばそれまでだ。")
        self.assertIn("だからといって", found)
        self.assertNotIn("〜からといって", found)
        self.assertNotIn("だから", found)
        found = found_in("子どもだからといって、何をしてもいいわけではない。")
        self.assertIn("〜からといって", found)
        self.assertNotIn("だから", found)
        for sentence in ("その習慣は、日本全国＿＿＿わたって見られる。", "その習慣は、日本全国にわたって見られる。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("〜てみる", found_in(sentence))
        for sentence, point in (("だから、行かない。", "だから"), ("食べてみる。", "〜てみる"),
                                ("この問題について考えてみる。", "〜てみる"), ("ちょっと見てみて。", "〜てみる"),
                                ("イギリスを例にとって見よう。", "〜てみる"),
                                ("この写真は私にとって大切な思い出です。", "〜にとって"),
                                ("日本語を使う人にとって、漢字は大切だ。", "〜にとって")):
            with self.subTest(sentence=sentence):
                self.assertIn(point, found_in(sentence))

    def test_toru_itself(self) -> None:
        """例にとって, 本を手にとって: 取る itself, no 〜にとって."""
        for sentence in ("イギリスを例にとって見よう。", "本を手にとって、じっくり読んだ。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("〜にとって", found_in(sentence))


class ATeEndingItsUtteranceTests(unittest.TestCase):
    """Plan 306: a て that ends what is said is a request where nothing
    says otherwise -- a が inside a clause that modifies a noun is not
    its subject, nor the listener's (あなたが), and 見て or 聞いて opening
    a line before a scene of its own is "look!", "listen!" -- and a link
    where the looker's next step follows, or a story where its clause
    names a day gone by (先週、腰を痛めてね)."""

    def test_a_request(self) -> None:
        for sentence in ("私は「じゃあ、お父さんが作った電車を運転してね」と答えました。",
                         "雨が降る日は家にいてね。", "見て、あの子、ずっと電車を見て、うれしそうだね。",
                         "聞いて、私ね、合格したの！", "ちょっと待って。", "ほら見て、虹だよ！", "見て、あの人転んだ！",
                         "今日はあなたが決めて。", "ばんごはんを作る代わりに、あとかたづけはそっちがやってね。",
                         "心配しないでよ、すぐ戻るから。", "昨日休んだから、今日は早く来てね。",
                         "昨日買った本を読んで。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜て／〜ないで（依頼）", found_in(sentence))
        self.assertNotIn("〜て、〜て", found_in("見て、あの子、うれしそうだね。"))

    def test_a_link_or_a_reason(self) -> None:
        for sentence in ("ずっと電車を見て、うれしそうだね。", "見て、わかった。", "見て、本を買った。",
                         "電車が遅れて。", "母が作った料理が冷めて。", "見て、彼はにっこり笑った。",
                         "聞いて、娘は急に黙り込んだ。", "見て、空が暗くなったのに気づいた。", "実は先週、腰を痛めてね。",
                         "昨日、駅で財布を落としてな。", "聞いて、安心しました。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("〜て／〜ないで（依頼）", found_in(sentence))
        for sentence in ("ずっと電車を見て、うれしそうだね。", "見て、わかった。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜て、〜て", found_in(sentence))


class AKuFormsPointTests(unittest.TestCase):
    """Plan 306: no adverbial form on the noun 近く, the adverb 危うく or a
    denied く form (高くはない); 早く起きる and 高くは飛べない keep theirs."""

    def test_no_adverbial_form(self) -> None:
        for sentence in ("お母さんもお父さんも、ちかくにいませんでした。", "危うく転ぶところだった。", "近くはない。",
                         "高くもありません。", "この子犬は大人になっても、あまり大きくはなりません。",
                         "このコートは重くはあるが、とても暖かい。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("〜く／〜に（副詞形）", found_in(sentence))
        for sentence in ("早く起きる。", "高くは飛べない。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜く／〜に（副詞形）", found_in(sentence))


class AFromBySourceTests(unittest.TestCase):
    """Plan 306: から read by what governs it -- a feeling acted out of is
    a cause (焦りから), こと + から before 始める or ではなく is "from", and
    見るともなく no standpoint (窓から見ると keeps it, "seen from")."""

    def test_no_construction(self) -> None:
        for sentence, point in (
                ("独立してからというもの、売れる器を作らねばという焦りから、あの言葉を忘れかけていた時期もありました。", "から〜まで"),
                ("家事を分け合うには、まず見えない仕事に名前をつけ、互いに見えるようにすることから始めるほかない。", "〜ことから"),
                ("信頼は、確実さを装うことからではなく、率直に語る姿勢から生まれるのではないか。", "〜ことから"),
                ("宿の窓から見るともなく夕暮れの川を眺めた。", "〜から見ると"),
                ("好奇心から始めた料理が、今では仕事になった。", "から〜まで"),
                ("運転手の不注意から、交差点で事故が起きたそうです。", "から〜まで"),
                ("まずは自分の部屋を片付けることから始めてみたらどう？", "〜ことから"),
                ("失敗したことから学べることは多い。", "〜ことから"),
                ("彼は面倒なことから逃げてばかりいる。", "〜ことから"),
                ("つらいことから目をそらさずに、正面から向き合いたい。", "〜ことから"),
                ):
            with self.subTest(sentence=sentence):
                self.assertNotIn(point, found_in(sentence))
        # (責任感から、…最後まで: the から is the cause, the まで "until" alone)
        self.assertNotEqual(found_in("責任感から、彼は最後まで一人で会社に残った。").get("から〜まで"), "から")
        self.assertIn("〜ともなく", found_in("宿の窓から見るともなく夕暮れの川を眺めた。"))

    def test_the_constructions_keep_theirs(self) -> None:
        for sentence, point in (("形が富士山に似ていることから、この名前がついた。", "〜ことから"),
                                ("窓が開いていたことから、泥棒が入ったと分かった。", "〜ことから"),
                                ("子どもから見ると、大人はずるい。", "〜から見ると"),
                                ("日本から見ると、この習慣は不思議だ。", "〜から見ると"),
                                ("この字から見ると、彼は急いで書いたようだ。", "〜から見ると"),
                                ("朝から晩まで働く。", "から〜まで"),
                                ("この映画は、喜びから悲しみまで、人間のあらゆる感情を描いている。", "から〜まで"),
                                ("この町は温泉が多く湧くことから、「湯の町」と呼ばれている。", "〜ことから"),
                                ("川が近いことから", "〜ことから"),
                                ("父は器用なことから、近所の人によく戸棚や椅子の修繕を頼まれる。", "〜ことから"),
                                ("東京から見ると、地方の家賃はずいぶん安く感じる。", "〜から見ると"),
                                # (a place looked from: "seen from", the lesson's own)
                                ("飛行機から見ると、小さな丘陵は平地のように見える。", "〜から見ると")):
            with self.subTest(sentence=sentence):
                self.assertIn(point, found_in(sentence))


class MonosConstructionsTests(unittest.TestCase):
    """Plan 306: もの's constructions by what the sentence says --
    〜もので no copula denied (町のものでない), 〜たものだ a past recalled
    (よく, 昔, ころ), 〜ものの after a blank, もんで 〜もので said short."""

    def test_no_construction(self) -> None:
        for sentence, point in (
                ("地震の起きた町のものでないことは明らかだった。", "〜もので"),
                ("昨年、大人の事故が増えたことを受けて、市が決めたものだ。", "〜ものだ"),
                ("この写真は、子どものころ家族で旅行したときに撮ったものだ。", "〜ものだ"),
                ("「―osity」という接尾辞がどういうものかを理解すれば良い。", "〜ものか"),
                ("それはどのようなものか。", "〜ものか"), ("どこでとったものか忘れてしまった。", "〜ものか"),
                ("判断によるものかと存じます。", "〜ものか"),
                ("この歌は１０世紀から今日まで伝わったものだ。", "〜ものだ"), ("これは私が長い間欲しかったものだ。", "〜ものだ"),
                ("取締役会は業務執行に関する意思決定を目的としたものだ。", "〜ものだ"),
                ("あいつの慇懃無礼なものの言い方、思い出すだけで不愉快になるよ。", "〜ものの"),
                ("友情というもののよさ", "〜ものの"), ("身軽で素早いもののたとえ、", "〜ものの")):
            with self.subTest(sentence=sentence):
                self.assertNotIn(point, found_in(sentence))

    def test_the_construction(self) -> None:
        for sentence, point in (("先週、ダイエットを＿＿＿ものの、三日でやめてしまった。", "〜ものの"),
                                ("ちょっと用があるもんで、先に帰るね。", "〜もので"),
                                ("昔はよく川で遊んだものだ。", "〜ものだ"),
                                ("子どものころ、よくこの川で泳いだものだ。", "〜ものだ"),
                                ("人の話は最後まで聞くものだ。", "〜ものだ"),
                                ("雨が降ったもので、遅れました。", "〜もので"),
                                ("初めてのもので、よく分かりません。", "〜もので"),
                                ("大学は出たものの、まだ仕事が見つからない。", "〜ものの"),
                                ("買ったものの", "〜ものの"),
                                ("二度と行くものか。", "〜ものか"), ("あきらめるものかと、歯を食いしばった。", "〜ものか"),
                                ("祖父が元気だったうちは、夏になると二人で釣りに出かけたものだった。", "〜ものだ"),
                                ("雨の日には、窓から外を眺めて母の帰りを待ったものだ。", "〜ものだ"),
                                ("あの政治家も取り返しのつかないことを口にしたものだ。", "〜ものだ"),
                                ("休みの日は昼過ぎまで寝ていて、まったく困ったものだ。", "〜ものだ"),
                                ("また、みんなでここに集まったものだ。", "〜ものだ"),
                                ("彼女は定期的に私をたずねてきたものだった。", "〜ものだ"),
                                ("この油田はかつては現在の何十倍もの石油を産出したものだ。", "〜ものだ"),
                                ("ねぼうしたもんだから、遅れちゃった。", "〜ものだから")):
            with self.subTest(sentence=sentence):
                self.assertIn(point, found_in(sentence))


class AnHonorificReruTests(unittest.TestCase):
    """Plan 306: the honorific (ら)れる raises its doer -- a respected
    person it is said of, or the listener asked -- and is no passive;
    with a doer and its に it is the passive."""

    def test_no_passive(self) -> None:
        for sentence in ("わかりました。拾った方には、お礼を受け取る権利などがありますが、どうされますか。",
                         "市立歴史資料館では、来館された方に見どころを説明するボランティアガイドを募集します。",
                         "お客さまは、どんなお仕事をされているんですか。", "先生が本を書かれた。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("受身形 〜られる", found_in(sentence))

    def test_the_passive(self) -> None:
        for sentence in ("先生に叱られた。", "財布を盗まれた。", "この本は多くの人に読まれている。", "社長が部下に辞められた。",
                         "その先生は私たちの学校で一番の着こなし上手とみなされている。",
                         "先生は何でも知っていると思われがちだが、先生とて人間である。"):
            with self.subTest(sentence=sentence):
                self.assertIn("受身形 〜られる", found_in(sentence))


class NakiIsNoNegativeTests(unittest.TestCase):
    """Plan 306: 亡き, 泣き and the old attributive なき light no ない形."""

    def test_no_negative(self) -> None:
        for sentence in ("都会に暮らす妹が亡き姉の日記をたどる形で描いている。", "その話を聞いたとたんに、母はなき出しました。",
                         "「名もなき家事」という言葉がある。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("ない形 〜ない", found_in(sentence))
        for sentence in ("お金がない。", "雨がやまない。"):
            with self.subTest(sentence=sentence):
                self.assertIn("ない形 〜ない", found_in(sentence))


class AmongAsksWhichTests(unittest.TestCase):
    """Plan 306: 〜の中で is "among" where its question asks which one --
    its word marked by が (どれが, だれが) -- never what one does in a place
    (電車の中で何をしますか)."""

    def test_among(self) -> None:
        self.assertNotIn("〜の中で", found_in("電車の中で何をしますか。"))
        for sentence in ("この三つの中で、どれがすきですか。", "かぞくの中で、だれがりょうりをしますか。", "四人の中で、わたしがいちばん小さいです。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜の中で", found_in(sentence))


class AnInvitationInvitesTests(unittest.TestCase):
    """Plan 306: 〜ませんか invites -- never asks leave (開けてもかまいま
    せんか) or a question its own word asks (どこが分かりませんか)."""

    def test_invitation(self) -> None:
        for sentence in ("まどを開けてもかまいませんか。", "この本のどこが分かりませんか。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("〜ませんか", found_in(sentence))
        for sentence in ("いっしょにごはんを食べませんか。", "何か飲みませんか。", "どこかへ行きませんか。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜ませんか", found_in(sentence))


class WhatElseIsItTests(unittest.TestCase):
    """Plan 306: the なん of 〜でなくてなんだろう is 何, "what", and lights
    no 〜んです (no copula stands after a clause's て); 好きなんだろう
    keeps it."""

    def test_what(self) -> None:
        for sentence in ("これが＿＿＿でなくてなんだろう。", "これが私たちの誇りでなくてなんだろう。",
                         "これが愛でなくてなんだろう。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("〜んです／〜のです", found_in(sentence))
        for sentence in ("これが私たちの誇りでなくてなんだろう。", "これが愛でなくてなんだろう。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜でなくてなんだろう", found_in(sentence))
        for sentence in ("好きなんだろう。", "静かなんです。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜んです／〜のです", found_in(sentence))


class WhatTheBatchsLookalikesAskTests(unittest.TestCase):
    """Plan 306, the stress set's lookalikes: 何より picks one among
    (国々の中で、私が何よりも); まだ and どの ask, never invite (まだ届きま
    せんか, どの漢字が読めませんか), where 何とか and 何なり ask nothing
    (何とかできませんか); なくてはならない is no 〜ではなく; 何だろう is
    〜でなくてなんだろう's own spelling."""

    def test_lookalikes(self) -> None:
        self.assertIn("〜の中で", found_in("これまで訪れた国々の中で、私が何よりも忘れがたいのは、港町である。"))
        for sentence in ("先週注文した荷物は、まだ届きませんか。", "このページで、どの漢字が読めませんか。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("〜ませんか", found_in(sentence))
        for sentence in ("何とか前倒しにはできませんか。", "電話するなり何なりしてくれませんか。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜ませんか", found_in(sentence))
        self.assertNotIn("〜ではなく", found_in("この地域ではなくてはならない交通手段となっている。"))
        self.assertIn("〜ではなく", found_in("今朝はバスではなく自転車で会社に来た。"))
        self.assertIn("〜でなくてなんだろう", found_in("これが恋でなくて何だろう。"))
        for sentence in ("あの白い建物は、いったいなんだろう。", "これはなんだろう。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("〜んです／〜のです", found_in(sentence))


class TheCopulasDenialTests(unittest.TestCase):
    """Plan 306, the judges' rows: the で of ではない is the copula's,
    never a place's or a means' (紳士などではない, ではないか said bare),
    and この地域ではなくてはならない is a place's で, は and なくては
    ならない -- no copula and no 〜ではなく."""

    def test_the_copula(self) -> None:
        self.assertIn("です／だ", found_in("彼は断じて紳士などではない。"))
        for sentence in ("彼は断じて紳士などではない。", "ではないか", "だけではない"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("で", found_in(sentence))
        place = found_in("この地域ではなくてはならない交通手段となっている。")
        self.assertIn("で", place)
        self.assertNotIn("です／だ", place)
        self.assertNotIn("〜ではなく", place)
        self.assertIn("で", found_in("東京では雪が降らない。"))


class TheAuditsSingletonPointsTests(unittest.TestCase):
    """Plan 306, the audit's singletons: 互いに見える is an adverb and
    "visible" (元気に見える looks); a street a negative describes is no
    〜通りに (言われた通りに is); まめにしている does a deed diligently
    (へやをきれいにする makes it so)."""

    def test_points(self) -> None:
        for sentence, pattern in (("互いに見えるようにすることから始めるほかない。", "〜に見える"),
                                  ("夜は明かり一つ灯らない通りになった。", "〜通りに"),
                                  ("静かな通りに出た。", "〜通りに"),
                                  ("庭のそうじだけはまめにしている。", "〜くする／〜にする"),
                                  ("勉強を真面目にする。", "〜くする／〜にする")):
            with self.subTest(sentence=sentence):
                self.assertNotIn(pattern, found_in(sentence))
        for sentence, pattern in (("その服を着ると、元気に見えるよ。", "〜に見える"),
                                  ("先生に言われた通りにやってみました。", "〜通りに"),
                                  ("思った通りになった。", "〜通りに"),
                                  ("会う前に、へやをきれいにする。", "〜くする／〜にする"),
                                  # (丁寧 of a thing makes it so: the tour's own question)
                                  ("先生にはなすときは、ことばをもっとていねいにしたほうがいいですよ。", "〜くする／〜にする"),
                                  ("態度をまじめにしなさい。", "〜くする／〜にする")):
            with self.subTest(sentence=sentence):
                self.assertIn(pattern, found_in(sentence))
        for sentence in ("道具の手入れを毎日丁寧にする職人ほど、仕上がりも美しい。",
                         "小さいことでも、ていねいにしないといけないと思います。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("〜くする／〜にする", found_in(sentence))


class TheSingletonsLookalikesTests(unittest.TestCase):
    """Plan 306, the singletons' stress set: a street its clause
    describes is no 〜通りに (人が行き交う通り, 一本入った通り, 前の通り);
    適当にしたら is a manner and する and 切符にしたらいかが a pick, no
    〜にしたら (親にしたら is); 右手に見えます is "visible on the right"."""

    def test_lookalikes(self) -> None:
        for sentence, pattern in (("人が行き交う通りに、小さな花屋が店を開いた。", "〜通りに"),
                                  ("市役所の前の通りに、桜の木が植えられた。", "〜通りに"),
                                  ("大通りから一本入った通りに、古い喫茶店がある。", "〜通りに"),
                                  ("部屋の片付けを適当にしたら、母に叱られた。", "〜にしたら"),
                                  ("部屋の片付けを適当にしたら、母に叱られた。", "〜くする／〜にする"),
                                  ("きっぷにしたらいかがですか。", "〜にしたら"),
                                  ("皆様、バスの右手に見えますのが、旧県庁舎でございます。", "〜に見える")):
            with self.subTest(sentence=sentence):
                self.assertNotIn(pattern, found_in(sentence))
        for sentence, pattern in (("説明書に書いてある通りに組み立てた。", "〜通りに"),
                                  ("地図の通りに歩いたら、駅に着いた。", "〜通りに"),
                                  ("親にしたら、子どもの帰りが遅いのは心配だ。", "〜にしたら"),
                                  ("店にしたら、客が多いほうがうれしい。", "〜にしたら")):
            with self.subTest(sentence=sentence):
                self.assertIn(pattern, found_in(sentence))


class TheStressSetsOlderPointsTests(unittest.TestCase):
    """Plan 306, what the stress sentences found that predated them: a
    place one drops in at (本屋によると、画集が並んでいた) is 寄る, no
    〜によると or 〜によって; せんがため, 何にもまして, 何であろう, 幼く
    見える, おっしゃった通り、, だけではない and 何一つ…ず light their
    points; 楽ではなくなった is 〜くなる."""

    def test_points(self) -> None:
        for sentence, pattern in (("会社の帰りに駅前の本屋によると、画集が並んでいた。", "〜によると"),
                                  ("がっこうのかえりに、としょかんによってほんをかりた。", "〜によって"),
                                  ("うまく見えない。", "〜に見える"),
                                  ("おかげさまで、この通りすっかり元気になりました。", "〜通りに"),
                                  ("その通りです。", "〜通りに"),
                                  ("通りを歩いた。", "〜通りに"),
                                  ("車が通る通りを渡った。", "〜通りに"),
                                  ("これは本であろう。", "〜でなくてなんだろう")):
            with self.subTest(sentence=sentence, pattern=pattern):
                self.assertNotIn(pattern, found_in(sentence))
        for sentence, pattern in (("新聞によると、雨だそうだ。", "〜によると"),
                                  ("銀行によって手数料が違う。", "〜によって"),
                                  ("真実を明らかにせんがため、取材を続けた。", "〜んがため"),
                                  ("子どもの安全は何にもまして優先される。", "〜にもまして"),
                                  ("今年は去年にもまして、暑い。", "〜にもまして"),
                                  ("あれが希望でなくて何であろう。", "〜でなくてなんだろう"),
                                  ("執念でなくてなんであろうか。", "〜でなくてなんだろう"),
                                  ("眼鏡を外すと、兄はずいぶん幼く見える。", "〜に見える"),
                                  ("先生がおっしゃった通り、試験には同じ問題が出た。", "〜通りに"),
                                  ("少子化の影響は学校の統廃合だけではない。", "〜だけでなく"),
                                  ("それだけではなく、値段も安い。", "〜だけでなく"),
                                  ("彼は何一つ文句を言わずに最後まで働いた。", "〜一つ〜ない"),
                                  ("おかげさまで、何ひとつ不自由なく暮らしております。", "〜一つ〜ない"),
                                  ("最近、日本語の勉強が楽ではなくなってきた。", "〜くなる／〜になる")):
            with self.subTest(sentence=sentence, pattern=pattern):
                self.assertIn(pattern, found_in(sentence))


class TheOlderFixesLookalikesTests(unittest.TestCase):
    """Plan 306, the second stress set: 寄る in every form after a place
    lights no 〜によって (家によりました, 町によることにした, よらないで,
    神社によろうか); 誰にもまして is no 誰も〜ない; であろう is 〜だろう's;
    何一つ…ない counts nothing."""

    def test_points(self) -> None:
        for sentence, pattern in (("旅の途中で、祖母が住んでいる町によることにした。", "〜によって"),
                                  ("彼女は誰にもまして努力を惜しまない人だ。", "何も／誰も〜ない"),
                                  ("引っ越したばかりで、部屋にはまだ何一つ家具がない。", "助数詞 〜つ／〜人／〜枚")):
            with self.subTest(sentence=sentence, pattern=pattern):
                self.assertNotIn(pattern, found_in(sentence))
        for sentence, pattern in (("店によって値段が違う。", "〜によって"),
                                  ("誰にも言わない。", "何も／誰も〜ない"),
                                  ("彼の証言はおそらく事実であろう。", "〜だろう"),
                                  ("彼女は誰にもまして努力を惜しまない人だ。", "〜にもまして"),
                                  ("りんごを一つ買った。", "助数詞 〜つ／〜人／〜枚")):
            with self.subTest(sentence=sentence, pattern=pattern):
                self.assertIn(pattern, found_in(sentence))


class TheOlderFixesJudgesRowsTests(unittest.TestCase):
    """Plan 306, the judges' rows on the older misreadings: a noun's
    どおり stands with anything after it (いつもどおり出社する); であろうと
    is "whether", no guess; だけじゃないの asks "isn't it just"; 店によっては
    and …によって…ところもある are "depending on", no 寄る."""

    def test_points(self) -> None:
        for sentence, pattern in (("どうであろうと", "〜だろう"),
                                  ("たとえ雨であろうと雪であろうと、試合は行います。", "〜だろう"),
                                  ("自分の意見を持っていないだけじゃないの。", "〜だけでなく"),
                                  ("銀座通りを歩いた。", "〜通りに"),
                                  ("昔ここに銀行があったことから、銀行通りと呼ばれています。", "〜通りに"),
                                  ("市役所へ行く人は、「中央通り」でバスを降りることになる。", "〜通りに")):
            with self.subTest(sentence=sentence, pattern=pattern):
                self.assertNotIn(pattern, found_in(sentence))
        for sentence, pattern in (("では、十八日もいつもどおり出社いたします。", "〜通りに"),
                                  ("これまでどおり", "〜通りに"),
                                  ("それだけじゃない。", "〜だけでなく"),
                                  ("国立公園によって、シャワーまで提供してくれるところもある。", "〜によって"),
                                  ("店によっては、カードが使えない。", "〜によって")):
            with self.subTest(sentence=sentence, pattern=pattern):
                self.assertIn(pattern, found_in(sentence))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class AnAdjectivesKuteTakesNoVerbsTailTests(unittest.TestCase):
    """Plan 314: a verb's tail (〜ていく／〜てくる, 〜てしまう, 〜ている…)
    stands on a verb's て, never on an adjective's くて -- 寒くて行けなかった
    is "too cold to go", its 行け the potential; 寒くてたまらない keeps
    〜てたまらない, and たい's くて joins as an adjective's does."""

    def test_no_verbs_tail(self) -> None:
        for sentence in ("寒くて行けなかった。", "今日は都合が悪くて行けません。", "忙しくて来られない。",
                         "遅くて来なかった。", "会いたくて来た。", "眠くていけない。"):
            with self.subTest(sentence=sentence):
                found = found_in(sentence)
                self.assertNotIn("〜ていく／〜てくる", found)
        self.assertEqual(found_in("寒くて行けなかった。").get("可能形 〜(ら)れる"), "行け")
        self.assertEqual(found_in("会いたくて来た。").get("〜くて／〜で"), "くて")

    def test_the_tails_kept(self) -> None:
        for sentence, pattern in (("だんだん寒くなっていく。", "〜ていく／〜てくる"),
                                  ("子どもが走っていく。", "〜ていく／〜てくる"),
                                  ("財布を家に忘れてきてしまった。", "〜ていく／〜てくる"),
                                  ("寒くてたまらない。", "〜てたまらない"),
                                  ("悲しくてならない。", "〜てならない"),
                                  ("国の家族に会いたくてたまらない。", "〜てたまらない")):
            with self.subTest(sentence=sentence):
                self.assertIn(pattern, found_in(sentence))
        # (ending what is said, たくて trails off on why: no "and")
        self.assertNotIn("〜くて／〜で", found_in("時間を確認したくて。"))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class ARequestAfterAConditionTests(unittest.TestCase):
    """Plan 314: a condition closes its own clause, its が and all --
    時間があったら来てね asks the listener to come, whoever has the time;
    the clause before a request may end in たら, なら, a conditional と,
    ても or まで after a verb. 電車が遅れて。 still answers why."""

    def test_the_request(self) -> None:
        for sentence in ("時間があったら来てね。", "都合が悪いなら言ってね。", "雨が降ったら電話してね。",
                         "熱があるなら休んでね。", "お腹がすいたら食べてね。", "私が行くまで待ってて。",
                         "雨が降っても来てね。"):
            with self.subTest(sentence=sentence):
                self.assertIn(REQUEST, found_in(sentence))

    def test_no_request(self) -> None:
        for sentence in ("電車が遅れて。", "先週、腰を痛めてね。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn(REQUEST, found_in(sentence))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class SorekaraIsNoFromTests(unittest.TestCase):
    """Plan 314: the から of それから, "and then", is no half of から〜まで
    -- the まで after it stands as "until" alone, and a real pair later in
    the sentence is found (三ページから五ページまで)."""

    def test_until_alone(self) -> None:
        sentence = "わかりました。それから、閉店が夜十一時なんですが、最後まで残れますか。"
        hit = next(h for h in grammar_detect.hits(sentence) if h["pattern"] == "から〜まで")
        self.assertEqual(sentence[hit["start"]:hit["end"]], "まで")
        sentence = "それから、英語の宿題はプリントの三ページから五ページまでで、あさってまでに出してください。"
        hit = next(h for h in grammar_detect.hits(sentence) if h["pattern"] == "から〜まで")
        self.assertEqual(sentence[hit["start"]:hit["end"]], "から五ページまで")

    def test_the_pair_kept(self) -> None:
        for sentence in ("会議は三時から五時までです。", "朝から晩まで働いた。"):
            with self.subTest(sentence=sentence):
                hit = next(h for h in grammar_detect.hits(sentence) if h["pattern"] == "から〜まで")
                self.assertEqual(len(hit["segments"]), 2)


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class ASuffixThatInflectsEndsItsClauseTests(unittest.TestCase):
    """Plan 314: a suffix that inflects as a verb or an adjective ends its
    clause as one -- 注射を怖がるから is "because he is scared of it",
    飲みづらいが "but", 怖がるだけ "only", 嫌がるのは the の of a clause --
    while the kana counter UniDic files as 汗ばむ's ばむ (さんばんは, 5ばんで)
    keeps a noun's particles."""

    def test_its_clause(self) -> None:
        for sentence, pattern, written in (("息子は注射を怖がるから、病院には行きたくないと言う。", "〜から", "から"),
                                           ("この薬は苦くて飲みづらいが、咳によく効く。", "〜が（逆接）", "が"),
                                           ("彼は寒がるが、私は暑い。", "〜が（逆接）", "が"),
                                           ("子どもが、失敗をこわがらずに何でもやってみる", "〜ずに", "ずに")):
            with self.subTest(sentence=sentence):
                self.assertEqual(found_in(sentence).get(pattern), written)
        sentence = "幼児が何でも嫌がるのは、成長の過程で誰もが通る段階にほかならない。"
        at = sentence.index("嫌がるの") + 3
        on_it = {h["pattern"] for h in grammar_detect.hits(sentence) if h["start"] == at}
        self.assertEqual(on_it, {"〜の"})

    def test_a_counter_keeps_a_nouns_particles(self) -> None:
        for sentence, pattern in (("そうですか。さんばんはここにきますか。", "は"), ("じゃあ、5ばんで行きます。", "で"),
                                  ("そうですか。さんばんもここにきますか。", "も"), ("三番も来ますか。", "も"),
                                  ("はい、『ご家族には、同情しかねる』とあります。", "と")):
            with self.subTest(sentence=sentence):
                self.assertIn(pattern, found_in(sentence))
        # (a number in a series is no amount: no "as many as")
        self.assertNotIn("〜も（強調）", found_in("三番も来ますか。"))
        self.assertIn("〜も（強調）", found_in("十時間も寝た。"))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class NeverDoneTests(unittest.TestCase):
    """Plan 314: 〜ことがある in its plain negative -- 嘘をついたことがない,
    行ったことはない, 聞いたこともない, "have never done" -- which no lesson
    writes; never 〜に越したことはない, nor 行かないことはない."""

    def test_never_done(self) -> None:
        for sentence in ("彼は嘘をついたことがない。", "一度も行ったことはない。", "そんな話は聞いたこともない。",
                         "作ったことがなかった。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜ことがある", found_in(sentence))

    def test_not_experience(self) -> None:
        for sentence in ("早いに越したことはない。", "行かないことはない。", "大したことはない。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("〜ことがある", found_in(sentence))
        self.assertIn("〜に越したことはない", found_in("早いに越したことはない。"))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class GoingToDoWithThePlaceBetweenTests(unittest.TestCase):
    """Plan 314: 〜に行きます with where one goes said between the purpose
    and the verb -- 手紙を出しに郵便局へ行った, 本を借りに、図書館へ行った,
    彼に会いに駅まで行った -- the place keeping its own particle."""

    def test_purpose(self) -> None:
        for sentence in ("手紙を出しに郵便局へ行った。", "本を借りに、図書館へ行った。", "彼に会いに駅まで行った。",
                         "遊びに友達の家へ行った。", "子どもを迎えに学校へ行く。", "勉強しに日本に来ました。"):
            with self.subTest(sentence=sentence):
                hit = next(h for h in grammar_detect.hits(sentence) if h["pattern"] == "〜に行きます")
                self.assertEqual(len(hit["segments"]), 2)
                self.assertEqual(sentence[slice(*hit["segments"][0])], "に")
        self.assertEqual(found_in("郵便局へ行った。").get("〜に行きます"), None)
        self.assertIn("へ", found_in("手紙を出しに郵便局へ行った。"))

    def test_not_a_purpose(self) -> None:
        for sentence in ("先生に駅へ行けと言われた。", "東京に行った。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("〜に行きます", found_in(sentence))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class NeededIsNoExistenceTests(unittest.TestCase):
    """Plan 314: いる in kana after what is needed is 要る, the card the
    breakdown gives it -- お金がいる, 時間がいる -- and no "there is"; a
    person in 家 is someone who is there (専門家さえいる)."""

    def test_needed(self) -> None:
        for sentence in ("お金がいる。", "時間がいる。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("〜があります／います", found_in(sentence))
        for sentence in ("猫がいる。", "作家がいる。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜があります／います", found_in(sentence))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class BornForTheFirstTimeTests(unittest.TestCase):
    """Plan 314: 生まれて初めて is "for the first time in one's life", the
    dictionary's own expression -- no 〜てはじめて, "only after", which
    日本に来てはじめて keeps."""

    def test_points(self) -> None:
        self.assertNotIn("〜てはじめて", found_in("生まれて初めて海を見た。"))
        self.assertIn("〜てはじめて", found_in("日本に来てはじめて、すしを食べた。"))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class WhatTheLessonsLeftOutTests(unittest.TestCase):
    """Plan 314: points in the shapes their lessons do not write --
    といっても opening a sentence ("that said"), the written 長き of
    長きにわたって, the と a quote closes on whatever it quotes (「なぜだろう」
    とつぶやいた, 「行こう」とつぶやいた -- だれであろうと and 降ろうと stay
    the concession), and ねば, "must", ending a thought before と."""

    def test_points(self) -> None:
        for sentence, pattern, written in (
                ("冷蔵庫と洗濯機とベッドです。といっても、一人暮らしなので、全部小さめです。", "〜といっても", "といっても"),
                ("この祭りは長きにわたって存続してきた。", "〜にわたって", "にわたって"),
                ("教室で「なぜだろう」とつぶやいた。", "と", "と"),
                ("「行こう」とつぶやいた。", "と", "と"),
                ("作らねばという焦りがあった。", "〜という", "という"),
                ("行かねばと思った。", "〜と思います", "と思")):
            with self.subTest(sentence=sentence):
                self.assertEqual(found_in(sentence).get(pattern), written)

    def test_lookalikes(self) -> None:
        for sentence in ("だれであろうと見下す。", "雨が降ろうと行く。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("と", found_in(sentence))
        self.assertNotIn("〜という", found_in("安ければ買う。"))
        # (no exaggeration to say: its own point, with or without the copula,
        # and the N2 concession only inside it)
        for sentence in ("彼は天才といっても過言ではない。", "水は命そのものだといっても過言ではない。"):
            with self.subTest(sentence=sentence):
                found = found_in(sentence)
                self.assertIn("〜といっても過言ではない", found)
                self.assertNotIn("〜といっても", found)
        self.assertNotIn("〜といっても", found_in("この町で、彼を知らない人は＿＿＿といっても過言ではない。"))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class NotThatItIsNotTests(unittest.TestCase):
    """Plan 314: ないでは and ないでもない say "it's not that … not" or "if
    one does not" -- 気持ちもわからないではない, 言わないでは困る -- no
    〜ないで, "without doing", which 食べないで学校へ行った keeps; and
    〜とは限らない after a noun, its copula left out as writing leaves it
    (金持ちが幸せとは限らない)."""

    def test_points(self) -> None:
        for sentence in ("彼の気持ちもわからないではない。", "行かないでもない。", "何も言わないでは困る。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("〜ないで", found_in(sentence))
        self.assertIn("〜ないで", found_in("朝ご飯を食べないで学校へ行った。"))
        for sentence in ("金持ちが幸せとは限らない。", "お金があるからといって、幸せとは限らない。",
                         "高いものがいいとは限らない。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜とは限らない", found_in(sentence))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class KamoSaidShortTests(unittest.TestCase):
    """Plan 314: かも, 〜かもしれない said short, after the adverb that says
    so and after the explaining の -- そうかもね, 慣れてないのかもね --
    never the か of a question known (本当かも分からない)."""

    def test_points(self) -> None:
        for sentence in ("そうかもね。", "まだ慣れてないのかもね。", "誰か来たのかも。"):
            with self.subTest(sentence=sentence):
                self.assertEqual(found_in(sentence).get("〜かもしれません"), "かも")
        self.assertNotIn("〜かもしれません", found_in("本当かも分からない。"))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class ALettersOwnParticleTests(unittest.TestCase):
    """Plan 314, the gap report's second pass: a particle or a copula a
    construction writes with its letters, which the letter pass left
    saying nothing -- 愛するがゆえに's が (the subject's が of 規模が stays
    the subject's), 子どもですら and 専門家でさえ's で (〜さえ was never found
    after it), つけっぱなしで's で, 〜ないとも限らない on ない the adjective
    (お金がないとも言えない is no such point), and ただの言いのがれにすぎない,
    the stem a noun's の stands before read as the noun."""

    def test_the_letters(self) -> None:
        for sentence, pattern, text in (("愛するがゆえに、彼女を手放した。", "〜ゆえに", "がゆえに"),
                                        ("規模が小さいがゆえに、柔軟に対応できた。", "〜ゆえに", "がゆえに"),
                                        ("子供であるがゆえの悩みもある。", "〜ゆえに", "がゆえの"),
                                        ("若さゆえに、彼は大きな失敗をした。", "〜ゆえに", "ゆえに"),
                                        ("そんなことは、子どもですら知っている。", "〜すら", "ですら"),
                                        ("専門家でさえ分からない。", "〜さえ", "でさえ"),
                                        ("その漢字は子どもさえ読める。", "〜さえ", "さえ"),
                                        ("一日中、立ちっぱなしで足が痛い。", "〜っぱなし", "っぱなしで"),
                                        ("水を出しっぱなしにしてしまった。", "〜っぱなし", "っぱなし"),
                                        ("万一のことがないとも限らないと買い控える。", "〜ないとも限らない",
                                         "ないとも限らない"),
                                        ("それはただの言いのがれにすぎない。", "〜にすぎない", "にすぎない")):
            with self.subTest(sentence=sentence):
                self.assertEqual(found_in(sentence).get(pattern), text)
        self.assertIn(("が", "が"), keys("規模が小さいがゆえに、柔軟に対応できた。"))
        self.assertNotIn("〜ないとも限らない", found_in("お金がないとも言えない。"))
        # (ゆえに's own に and の are no place and no owner)
        self.assertNotIn("に", found_in("若さゆえに、彼は大きな失敗をした。"))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class EvenOrSoAfterNoNounTests(unittest.TestCase):
    """Plan 314: 〜でも's "even" and "or so" on a word the tokenizer
    makes no noun -- an amount (少しでも) or a time with its particle
    (すぐにでも, 明日にでも) -- never 誰にでも, 何でも／誰でも's, nor the
    copula's それほどでもない; から and まで after an amount said roughly
    (九時ぐらいから, どのくらいまで) or about a time (十時ごろまで, no
    "even"), where 預金にまで手をつける keeps its "even"; the で of the
    time a thing takes after ほど (十分ほどでまいります), never the
    copula's 十分ほどで、痛みも."""

    def test_demo(self) -> None:
        for sentence in ("必要とあれば、すぐにでも向かいます。", "来週からでしたら、すぐにでも働けます。",
                         "私は弟に少しでも水に入ってほしかった。", "明日にでも行きます。", "駅にでも行こう。"):
            with self.subTest(sentence=sentence):
                self.assertEqual(found_in(sentence).get("〜でも"), "でも")
        self.assertNotIn("〜でも", found_in("誰にでもできる。"))
        self.assertIn(ANY, found_in("誰にでもできる。"))
        self.assertNotIn("〜でも", found_in("それほどでもない。"))

    def test_from_until(self) -> None:
        for sentence, text in (("十時ぐらいまで待ちます。", "まで"), ("九時ぐらいから始まります。", "から"),
                               ("十時ごろまで待ちます。", "まで"),
                               ("では、どのくらいまででしたら下げていただけますか。", "まで")):
            with self.subTest(sentence=sentence):
                self.assertEqual(found_in(sentence).get("から〜まで"), text)
        self.assertNotIn("から〜まで", found_in("親の預金にまで手をつける。"))

    def test_the_time_taken(self) -> None:
        for sentence in ("十分ほどでまいります。", "五分ほどでお持ちいたします。", "一週間ほどでご自宅に届きます。"):
            with self.subTest(sentence=sentence):
                self.assertIn(("で", "で"), keys(sentence))
        self.assertNotIn(("で", "で"), keys("時間は十分ほどで、痛みもほとんどなかった。"))
        self.assertNotIn(("で", "で"), keys("駅の込みようは、それほどでもなかったよ。"))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class AfterAWordThatIsNoNounTests(unittest.TestCase):
    """Plan 314: points the letter pass refused for the word before them
    -- だけ after an adjective (何もないだけだ); the て of a suffix that
    inflects as a verb (こわがって、); の after an adverb before a noun an
    adjective's stem makes (いちばんの楽しさ); は after べき (注目すべきは);
    the な of a な-adjective before a second one (すきなしずかなおてら);
    〜らしい after a word of how things stand (必要らしい, 有名らしい) or a
    clause's own noun (つもりらしい), where after any other noun (子犬
    らしいです) both らしい stay unlit; the subject's が and に after
    ごとき standing as a noun (私ごときが), never before one (鬼のごとき
    形相)."""

    def test_found(self) -> None:
        for sentence, pattern, text in (("この部屋は広いというより、何もないだけだ。", "〜だけ", "だけ"),
                                        ("高いだけで、おいしくない。", "〜だけ", "だけ"),
                                        ("その夜、クロはこわがって、ソファーの下から出てきませんでした。", "〜て、〜て", "て"),
                                        ("外国語を学ぶいちばんの楽しさは、考え方にふれられる点だ。", "の", "の"),
                                        ("注目すべきは、彼女がその後、成功に満足しなかったことである。", "は", "は"),
                                        ("いっしょに、私のすきなしずかなおてらに行きましょう。", "い形容詞／な形容詞", "な"),
                                        ("手術の後は二週間ほど入院が必要らしい。", "〜らしい", "らしい"),
                                        ("あの店は有名らしい。", "〜らしい", "らしい"),
                                        ("彼は最後まで押し通すつもりらしい。", "〜らしい", "らしい"),
                                        ("もう出かけたところらしい。", "〜らしい", "らしい"),
                                        ("私ごときが、このような賞を賜ってよいのだろうか。", "が", "が"),
                                        ("私ごときには、その本は難しすぎる。", "に", "に")):
            with self.subTest(sentence=sentence):
                self.assertEqual(found_in(sentence).get(pattern), text)
        self.assertEqual(len([k for k in keys("いっしょに、私のすきなしずかなおてらに行きましょう。")
                              if k[0] == "い形容詞／な形容詞"]), 1)
        sentence = "いっしょに、私のすきなしずかなおてらに行きましょう。"
        lit = [sentence[h["start"]:h["end"]] for h in grammar_detect.hits(sentence) if h["pattern"] == "い形容詞／な形容詞"]
        self.assertEqual(lit, ["な", "な"])

    def test_left_alone(self) -> None:
        for sentence in ("あの茶色の犬はまだ子犬らしいです。", "それは本当らしい。"):
            with self.subTest(sentence=sentence):
                found = found_in(sentence)
                self.assertNotIn("〜らしい", found)
                self.assertNotIn("〜らしい（典型）", found)
        self.assertIn("〜らしい（典型）", found_in("今日は春らしい、いい天気だ。"))
        # (a "but" after an ending stays one: only ごとき's が is retold)
        self.assertEqual(found_in("雨だが、行く。").get("〜が（逆接）"), "が")
        self.assertEqual(found_in("鬼のごとき形相だった。").get("〜ごとき／〜ごとく"), "ごとき")
        self.assertNotIn(("〜て、〜て", "て"), keys("犬がこわがっている。"))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class QuotedAndSorryTests(unittest.TestCase):
    """Plan 314: the quotation's と and its も, which UniDic writes as one
    particle before a verb of saying or hearing (発表されるとも聞いています,
    天才とも言える) -- listing nothing with another も (来月にも); the と
    of what a thing is held to be (証だとされた), of what one is scolded
    or dismissed as (聞けと何度叱られたか, 非合理極まりないと切り捨てる)
    and after a suffix that inflects (認めがたいと); 突然で before an
    apology, its reason (a な-adjective's 急で keeps 〜くて／〜で alone);
    and no と inside 何なりと, the pool's "anything"."""

    def test_quoted(self) -> None:
        sentence = "関係者の話では、来月にも正式発表されるとも聞いていますが。"
        self.assertIn(("と", "と"), keys(sentence))
        self.assertNotIn("〜も〜も", found_in(sentence))
        self.assertIn("〜も〜も", found_in("父も母も先生です。"))
        for sentence in ("その人が自分を思っている証だとされた。", "土の声を聞けと何度叱られたかわかりません。",
                         "こうした反応を、非合理極まりないと切り捨てるのはたやすい。",
                         "山の景色が失われるのは認めがたいというのだ。", "これは天才とも言える。"):
            with self.subTest(sentence=sentence):
                self.assertIn(("と", "と"), keys(sentence))

    def test_sorry_and_anything(self) -> None:
        self.assertEqual(found_in("突然で申し訳ございません。").get("〜で（理由）"), "で")
        self.assertEqual(found_in("私事で恐縮ですが。").get("〜で（理由）"), "で")
        found = found_in("急で申し訳ない。")
        self.assertEqual(found.get("〜くて／〜で"), "で")
        self.assertNotIn("〜で（理由）", found)
        self.assertNotIn("と", found_in("ご質問があれば、何なりとお聞きください。"))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class WhatTheSecondPassDiffCaughtTests(unittest.TestCase):
    """Plan 314: what the corpus diff of the second pass found its drafts
    doing to other lines -- 置いてある after a noun read as 〜において (机
    においてあります, うけつけにおいてあります; 会議において keeps it); あまりの
    暑さ given の's point beside 〜あまり's; a bare noun's とされる made a
    quotation (代名詞とされてきた is "as", where 証だとされた quotes)."""

    def test_caught(self) -> None:
        for sentence in ("本は机においてあります。", "かぎはテーブルにおいておきました。",
                         "今、図書館の一かいのうけつけにおいてあります。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("〜において", found_in(sentence))
        for sentence in ("会議において発言した。", "この点において、彼は正しい。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜において", found_in(sentence))
        self.assertNotIn(("の", "の"), keys("あまりのあつさに、ホームでたおれた人がいた。"))
        self.assertIn("〜あまり", found_in("あまりのあつさに、ホームでたおれた人がいた。"))
        self.assertNotIn(("と", "と"), keys("寂しさの代名詞とされてきた。"))
        self.assertIn(("と", "と"), keys("その人が自分を思っている証だとされた。"))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class PleaseIsNoHumbleFormTests(unittest.TestCase):
    """Plan 314: お〜する is refused wherever the breakdown reads お願いします
    as "please" (card_lookup.resolve_please) -- closing a sentence, and
    quoted (お願いしますって言った) -- and kept for the humble verb: お願い
    しました, お願いしたい, お願いしますと、すぐ来てくれた ("when I asked")."""

    def test_please(self) -> None:
        for sentence in ("お願いします。", "お願いしますね。", "お願いしますって言った。", "お願いしますと言って、頭を下げた。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn("お〜になる／お〜する", found_in(sentence))
        for sentence in ("お願いしました。", "お願いしたいのですが。", "お願いしますと、すぐ来てくれた。",
                         "先生にお願いして、見てもらった。"):
            with self.subTest(sentence=sentence):
                self.assertEqual(found_in(sentence).get("お〜になる／お〜する"), "お願いし")


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class FromNowOnTests(unittest.TestCase):
    """Plan 314: これから, "from now on", is one adverb (grammar_detect.
    from_now): its これ is no "this one" and its から no half of から〜まで
    (これから三時まで keeps まで's "until"). "From this" keeps both -- a
    construction's から (これからすると, これから見ると) or a count picked
    out of it (これから一つ選んでください)."""

    def test_the_adverb(self) -> None:
        for sentence in ("わかりました。これからは気をつけます。", "この町の人口は、これからも増えていくでしょう。",
                         "男の人はこれから何をしますか。", "これからのことについて話しています。", "これから選んでください。"):
            with self.subTest(sentence=sentence):
                found = found_in(sentence)
                self.assertNotIn("これ／それ／あれ／どれ", found)
                self.assertNotIn("から〜まで", found)
        self.assertEqual(found_in("これから三時まで会議です。").get("から〜まで"), "まで")

    def test_from_this(self) -> None:
        for sentence, pattern in (("これからすると、彼は来ないだろう。", "〜からすると"),
                                  ("これから見ると、問題はない。", "〜から見ると"),
                                  ("これから一つ選んでください。", "から〜まで")):
            with self.subTest(sentence=sentence):
                found = found_in(sentence)
                self.assertEqual(found.get("これ／それ／あれ／どれ"), "これ")
                self.assertIn(pattern, found)


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class AnErrandIsNoPlaceGoneToTests(unittest.TestCase):
    """Plan 314: 〜に行きます across a place takes a place (郵便局へ, 駅の前の
    本やさんへ), never a run that is itself what one goes off to do -- a する
    noun, a pastime or a verb's stem the deck keeps as a noun: 運動会の練習
    に、手伝いに来てほしい is "come to help with the practice", no "come to
    practise at 手伝い"."""

    def test_its_place(self) -> None:
        self.assertNotIn("〜に行きます", found_in("運動会の練習に、手伝いに来てほしいと頼むため"))
        for sentence, text in (("日よう日に、日本語のじしょを買いに、駅の前の本やさんへ行きました。", "に、駅の前の本やさんへ行き"),
                               ("手紙を出しに郵便局へ行った。", "に郵便局へ行っ"),
                               ("本を返しに図書館に行く。", "に図書館に行く")):
            with self.subTest(sentence=sentence):
                self.assertEqual(found_in(sentence).get("〜に行きます"), text)


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class EmphaticNegationTests(unittest.TestCase):
    """Plan 324: 〜はしない／〜もしない is は or も right after a verb's
    ます-stem and a negative する -- ありはしない, 知りもしなかった, 来はしま
    せんでした -- the stems the tokenizer files as nouns (あり read alone,
    読み, 笑い, 来) included. A noun before は or も is the topic of an
    ordinary する (電話はしない, 勉強もしない), and a form that is not the
    stem (食べてはしない, 行くはしない) is no point."""

    P = "〜はしない／〜もしない"

    def test_its_stems(self) -> None:
        for sentence, text in (("そんな話は、だれも信じはしないよ。", "はしない"),
                               ("彼は私の顔を見もしなかった。", "もしなかっ"),
                               ("ありはしないとわかっている", "はしない"),       # (あり alone is the noun 有り)
                               ("いくら探してもありはしない。", "はしない"),
                               ("来はしないよ。", "はしない"),
                               ("読みはしない。", "はしない"),
                               ("彼は笑いもしなかった。", "もしなかっ"),
                               ("社長は一言も話しはしませんでした。", "はしません"),
                               ("わたしはあなたとの約束を忘れはしません。", "はしません"),
                               ("しはしないと決めた。", "はしない")):
            with self.subTest(sentence=sentence):
                self.assertEqual(found_in(sentence).get(self.P), text)

    def test_a_noun_before_は_is_the_topic_of_する(self) -> None:
        for sentence in ("電話はしない。", "勉強もしない。", "あの子は勉強はしないが、本はよく読む。", "ダンスはしない。",
                         "運動はしません。", "食事もしないで寝た。", "掃除もしなかった。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn(self.P, found_in(sentence))

    def test_a_form_that_is_not_the_stem_is_no_point(self) -> None:
        for sentence in ("食べてはしない。", "行くはしない。", "高くはない。", "きれいではない。", "食べはする。",
                         "あの本はどこにもありません。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn(self.P, found_in(sentence))

    def test_its_particle_is_read_once(self) -> None:
        """The は of ありはしない is no topic and the も of 見もしなかった
        no "also": the point names what each does there, and the は and も
        of an ordinary sentence stay what they were."""
        self.assertNotIn("は", found_in("ありはしないとわかっている"))
        self.assertNotIn("も", found_in("来もしなかった"))
        self.assertEqual(found_in("私も行きます。").get("も"), "も")
        self.assertEqual(found_in("私は行く。").get("は"), "は")
        self.assertEqual(found_in("電話はしない。").get("は"), "は")


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class PhraseBreakTests(unittest.TestCase):
    """Plan 335: a lyric or a subtitle sets its phrases apart with a space,
    and a space closes the phrase before it. 何をしていたの　何を見ていたの
    asks twice, and the first の was read as the nominaliser 〜の while the
    second, at the end of the line, was the explaining の: the same two
    words got two readings."""

    N = "〜の"

    def test_a_final_no_before_a_space_explains(self) -> None:
        for sentence in ("何をしていたの　何を見ていたの", "何をしていたの 何を見ていたの", "どこへ行くの　誰と会うの",
                         "何をしていたの"):
            with self.subTest(sentence=sentence):
                self.assertNotIn(self.N, found_in(sentence))

    def test_a_no_inside_a_phrase_is_still_the_nominaliser(self) -> None:
        self.assertIn("〜のが好きです", found_in("歌うのが好きです。"))
        self.assertIn("の", found_in("私の　本"))     # (a noun's の, not an explaining one)
        self.assertNotIn(self.N, found_in("私の　本"))

    def test_its_gloss_is_the_same_on_both(self) -> None:
        from study import analysis
        for sentence in ("何をしていたの　何を見ていたの", "何をしていたの 何を見ていたの"):
            # (its lesson's use on this line, since plan 363)
            points = [g for g in analysis.analyze_local(sentence)["grammar"] if g["pattern"] == "〜の（文末）"]
            self.assertEqual(len(points), 2, sentence)
            for point in points:
                self.assertTrue(point["use"]["en"].startswith("(at the end) explains"), sentence)


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class LikenessInKanjiTests(unittest.TestCase):
    """Plan 335: よう, "the way things look", is 様 on a page as often as it
    is kana: わたしと同じ様な was a 様 and a な saying nothing, beside the
    同じような the same sentence in kana reads."""

    def test_its_points_written_with_the_kanji(self) -> None:
        for sentence, point, text in (("わたしと同じ様な", "〜ような", "様な"),
                                      ("夢の様な時間", "〜ような", "様な"),
                                      ("雪の様に白い", "〜ような", "様に"),
                                      ("走る様に歩く", "〜ように", "様に"),
                                      ("泣いている様です", "〜ようです", "様です"),
                                      ("知らない様だ", "〜ようです", "様だ"),
                                      ("分かる様になる", "〜ようになる", "様になる"),
                                      ("毎日食べる様にする", "〜ようにする", "様にする"),
                                      ("忘れるかの様だ", "〜かのようだ", "かの様だ"),
                                      ("彼が来る様なら", "〜ようなら", "様なら"),
                                      ("来てくれる様に言う", "〜ように言う", "様に言う")):
            with self.subTest(sentence=sentence):
                self.assertEqual(found_in(sentence).get(point), text)

    def test_a_line_may_stop_on_the_modifier(self) -> None:
        """ような waits for its noun on the next line of a song; it is no
        ようだ only where の, ので or のに follows."""
        for sentence in ("わたしと同じようなこと", "わたしと同じ様な", "夢のような"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜ような", found_in(sentence))
        self.assertNotIn("〜ような", found_in("熱があるようなので、早く帰ります。"))

    def test_a_word_that_has_the_kanji_is_not_the_point(self) -> None:
        for sentence in ("同様の問題がある。", "仕様がない。", "様子を見る。", "お客様が来た。", "山田様にお渡しします。",
                         "三月から五月にかけて、この丘では様々な花が咲く。"):
            with self.subTest(sentence=sentence):
                self.assertFalse({"〜ような", "〜ように", "〜ようです", "〜ようになる", "〜ようにする"} & set(found_in(sentence)))

    def test_a_wide_point_is_not_refused_for_a_kanji_inside_it(self) -> None:
        """The 様々 of the sentence is no business of 〜は〜が, which reaches over it."""
        self.assertIn("〜は〜が", found_in("三月から五月にかけて、この丘では様々な花が咲く。"))
        self.assertIn("〜のは〜だ", found_in("特に心に残っているのは、私たちのプランがお客様に断られた日のことです。"))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class ExtentAndComparisonTests(unittest.TestCase):
    """Plan 335: ほど and より had no point, though a song and half the
    sentences the app teaches say them. 〜ほど is a degree, 〜ほど〜ない a
    comparison that falls short, 〜より the thing compared against."""

    HODO, HODO_NAI, YORI = "〜ほど", "〜ほど〜ない", "〜より"

    def test_hodo_as_a_degree(self) -> None:
        for sentence, text in (("そんなことを心から願うほどに", "ほどに"), ("死ぬほど好き", "ほど"),
                               ("泣きたいほど嬉しい", "ほど"), ("涙が出るほど笑った", "ほど"),
                               ("歩けないほど疲れた", "ほど"), ("三時間ほど待った", "ほど"),
                               ("二週間ほど、お時間をいただけないでしょうか。", "ほど"),
                               ("八百円ほどかかりますので、問題ございません。", "ほど"),
                               ("使い込むほどに手になじむ感覚は、なかなか得られない。", "ほどに"),
                               ("これほどの損失", "ほど")):
            with self.subTest(sentence=sentence):
                found = found_in(sentence)
                self.assertEqual(found.get(self.HODO), text)
                self.assertNotIn(self.HODO_NAI, found)

    def test_the_ni_of_hodoni_is_its_adverbial_not_a_particle(self) -> None:
        self.assertNotIn("に", found_in("泣きたいほどに嬉しい"))
        # (二十箱ほどになる is 〜になる's に)
        self.assertIn("〜くなる／〜になる", found_in("二十箱ほどになると思います。"))

    def test_hodo_nai_is_a_comparison(self) -> None:
        for sentence in ("彼ほど速くない", "今日は昨日ほど寒くないです", "兄は父ほど背が高くありません",
                         "思ったほど難しくなかった", "それほど高くない", "この店はそれほど高くない",
                         "さほど難しくありません", "これほど便利なものはない"):
            with self.subTest(sentence=sentence):
                found = found_in(sentence)
                self.assertIn(self.HODO_NAI, found)
                self.assertNotIn(self.HODO, found)

    def test_the_more_the_more_is_its_own_point(self) -> None:
        found = found_in("読めば読むほど面白い")
        self.assertIn("〜ば〜ほど", found)
        self.assertNotIn(self.HODO, found)
        self.assertNotIn(self.HODO_NAI, found)

    def test_a_negative_that_is_not_the_hodo_s_is_no_comparison(self) -> None:
        # (どれほど…ことか, "how much": no level that is not reached)
        self.assertNotIn(self.HODO_NAI, found_in("どれほど眠れない夜を過ごしたことか。"))
        self.assertNotIn(self.HODO_NAI, found_in("どれほど周到に計画を立てても、思いどおりに進むとは限りません。"))

    def test_yori_after_what_is_compared_against(self) -> None:
        for sentence, text in (("自分が思うより強い", "より"), ("彼より背が高い", "より"),
                               ("思ったより安かったです。", "より"), ("予定より一週間ほど早く入荷できる", "より"),
                               ("電車に乗るより早く会社に着く", "より"), ("何よりも先に仕上げます。", "より")):
            with self.subTest(sentence=sentence):
                self.assertEqual(found_in(sentence).get(self.YORI), text)

    def test_yori_with_nohougaa_is_that_point_s(self) -> None:
        found = found_in("犬より猫のほうが好き")
        self.assertIn("〜より〜のほうが", found)
        self.assertNotIn(self.YORI, found)

    def test_yori_that_is_no_than(self) -> None:
        for sentence in ("母より。", "ケンより", "皆様に心よりお礼申し上げます。", "田中より折り返しお電話をさしあげる。",
                         "行くよりほかない。", "より良い方法を探す。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn(self.YORI, found_in(sentence))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class SubjectNoTests(unittest.TestCase):
    """Plan 335: 私の知らない横顔 -- の stands for が in a clause that
    describes a noun. The breakdown glossed it and gave it no point."""

    P = "〜の（主語）"

    def test_it_is_found_on_the_no(self) -> None:
        for sentence in ("わたしの知らない横顔で", "母の作った料理は、おいしいです。", "雨の降る日は、家で本を読みます。",
                         "彼の言うことは、いつも正しい。", "友達の多い人", "お金のない人", "海の見える部屋"):
            with self.subTest(sentence=sentence):
                self.assertEqual(found_in(sentence).get(self.P), "の")

    def test_a_plain_no_is_not_it(self) -> None:
        for sentence in ("母の料理", "日本の古い寺", "私のほしい本", "これは私のです。", "歌うのが好きです。"):
            with self.subTest(sentence=sentence):
                self.assertNotIn(self.P, found_in(sentence))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class LineEndsOnAConnectiveTests(unittest.TestCase):
    """Plan 335: a line of a song stops on a て and goes on in the next, and
    a greeting is said as a thing before さえ."""

    def test_a_line_that_stops_on_takute_links(self) -> None:
        for sentence in ("会いたくて", "時間を確認したくて", "食べたくて、寝た", "食べたくて…"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜くて／〜で", found_in(sentence))

    def test_a_sentence_that_trails_off_on_it_stays_unlit(self) -> None:
        self.assertNotIn("〜くて／〜で", found_in("時間を確認したくて。"))

    def test_a_greeting_before_sae(self) -> None:
        for sentence in ("さよならさえ言えずに", "ありがとうさえ言えない"):
            with self.subTest(sentence=sentence):
                self.assertEqual(found_in(sentence).get("〜さえ"), "さえ")


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class AnalyserHistoryTests(unittest.TestCase):
    """Plan 348: what the analyser's history showed unread, each point on
    sentences written for it and beside the lookalike it must leave alone
    (plan 272). A subtitle's line stops where its cue did, and speech says
    って for と."""

    def assertFound(self, pairs, found=True) -> None:
        for sentence, pattern in pairs:
            with self.subTest(sentence=sentence, pattern=pattern):
                (self.assertIn if found else self.assertNotIn)(pattern, found_in(sentence))

    def test_a_line_left_on_tara_is_an_if(self) -> None:
        # The result is the next line's; closing what is said, it suggests.
        self.assertFound((("この本が気に入ったら", "〜たら"), ("もし時間があったら", "〜たら"),
                          ("少し休んだら。", "〜たらどうですか")))
        self.assertFound((("少し休んだら。", "〜たら"),), found=False)

    def test_a_when_told_in_the_past(self) -> None:
        self.assertFound((("駅に着いた時だった。", "〜とき"), ("十歳の時でした。", "〜とき")))
        # The time a thing is due is no "when" (plan 152).
        self.assertFound((("もう帰るべき時だ。", "〜とき"), ("もう寝るべき時だった。", "〜とき")), found=False)

    def test_an_experience_before_its_noun(self) -> None:
        self.assertFound((("一度も見たことのない景色", "〜ことがある"), ("前に行ったことのある店", "〜ことがある")))
        self.assertFound((("今日は話すことのない日だ", "〜ことがある"),), found=False)

    def test_whether_after_the_explaining_no(self) -> None:
        self.assertFound((("本当に来るのかどうか分からない", "〜かどうか"),))
        self.assertFound((("どうかお願いします", "〜かどうか"),), found=False)

    def test_tte_said_for_to(self) -> None:
        self.assertFound((("母は来ないって言ってた", "〜と言います"), ("明日行くって言うよ", "〜と言います"),
                          ("猫っていう名前の店", "〜という"), ("先生っていうのは大変な仕事だ", "〜というのは")))
        # What was said is no name; 持っていった is 持って行った.
        self.assertFound((("明日行くって言うよ", "〜という"), ("荷物を持っていった", "〜という"),
                          ("荷物を持っていった", "〜と言います"), ("それっていえば", "〜と言います")), found=False)

    def test_while_still_a_student(self) -> None:
        self.assertFound((("学生のうちに旅行したい", "〜うちに"),))
        # The teacher's house.
        self.assertFound((("先生のうちに遊びに行った", "〜うちに"),), found=False)

    def test_a_thought_that_closes_on_ka(self) -> None:
        self.assertFound((("旅行に行こうかと思っています", "〜と思います"), ("ちょっと待って", "〜て／〜ないで（依頼）")))
        # "Thinking …" goes on in the next line; the west's や is a copula.
        self.assertFound((("いいかなと思って", "〜て／〜ないで（依頼）"), ("そうやと思う", "や")), found=False)
        self.assertFound((("本やノートを買った", "や"),))

    def test_nari_of_ones_own_way_and_a_word_of_its_own(self) -> None:
        self.assertFound((("子供なりに考えた", "〜なりに"), ("私なりに頑張った", "〜なりに")))
        # 道なり is "following the road".
        self.assertFound((("道なりに進んでください", "〜なりに"),), found=False)

    def test_naito_dame_is_a_must(self) -> None:
        self.assertFound((("もう帰らないとだめだよ", "〜ないといけない"),))
        # "If you don't go, it will be ruined."
        self.assertFound((("行かないとだめになる", "〜ないといけない"),), found=False)


class SpeakingOfAndNoWayTests(unittest.TestCase):
    """Plan 350: わけがない said without its が, and the N3 point
    〜というと／〜といえば (speaking of), each on sentences written for it
    and beside the lookalike it must leave alone (plan 272)."""

    def assertFound(self, pairs, found=True) -> None:
        for sentence, pattern in pairs:
            with self.subTest(sentence=sentence, pattern=pattern):
                (self.assertIn if found else self.assertNotIn)(pattern, found_in(sentence))

    def test_wakenai_is_wakeganai_said_short(self) -> None:
        # After a predicate's plain form or そんな, as its lesson's "Spoken:
        # わけない" says; in the past, and asked back with なくない.
        self.assertFound((("帰るわけなくない？", "〜わけがない"), ("そんなわけないでしょう。", "〜わけがない"),
                          ("あいつが来るわけないじゃん。", "〜わけがない"), ("高いわけない。", "〜わけがない"),
                          ("簡単なわけない。", "〜わけがない"), ("知らないわけないよ。", "〜わけがない"),
                          ("行けるわけなかった。", "〜わけがない"), ("帰る訳ない。", "〜わけがない"),
                          ("あいつが帰るわけなくね？", "〜わけがない")))
        # After の or a noun, わけない is the adjective "easy" (そんなのわけ
        # ないよ, わけない仕事), before a verb "easily" (わけなく解いた); 申し訳
        # ない is a word of its own, わけないで 分ける's.
        self.assertFound((("そんなのわけないよ。", "〜わけがない"), ("わけない仕事だ。", "〜わけがない"),
                          ("問題をわけなく解いた。", "〜わけがない"), ("申し訳ない。", "〜わけがない"),
                          ("申し訳なくない？", "〜わけがない"), ("お菓子をわけないで食べた。", "〜わけがない"),
                          ("こんなのわけなくできる。", "〜わけがない")), found=False)

    def test_a_noun_put_forward(self) -> None:
        self.assertFound((("育成っていうと、何ですか。", "〜というと／〜といえば"),
                          ("日本の夏といえば、花火だね。", "〜というと／〜といえば"),
                          ("東京というと人が多い。", "〜というと／〜といえば"),
                          ("夏と言えば花火だ。", "〜というと／〜といえば"),
                          ("東京って言えば、人が多いよね。", "〜というと／〜といえば"),
                          ("後ろというと、ロッカーですか。", "〜というと／〜といえば"),
                          ("山田さんというと、あの人ですか。", "〜というと／〜といえば"),
                          ("それっていえば、明日だね。", "〜というと／〜といえば")))
        # ...whose と is no "when" and whose という names nothing.
        self.assertFound((("東京というと人が多い。", "〜と"), ("東京というと人が多い。", "〜という"),
                          ("日本といえば、すしです。", "〜ば")), found=False)

    def test_what_is_said_is_no_topic(self) -> None:
        # A quote, a clause or a cry before と言うと is "when (I) say"; a
        # verb at once is what the saying sets off; どちらかといえば is "if
        # anything", 私はといえば "as for me", 何と言えば "what to say",
        # と言えばいい "just say", and というとき, というところ name a time
        # and a place.
        self.assertFound((("「おはよう」と言うと、弟はわらった。", "〜というと／〜といえば"),
                          ("私が早く帰ると言うと、みんな残念がった。", "〜というと／〜といえば"),
                          ("ありがとうと言うと、笑った。", "〜というと／〜といえば"),
                          ("バカって言うと怒るよ。", "〜というと／〜といえば"),
                          ("どちらかといえば好きだ。", "〜というと／〜といえば"),
                          ("どちらかというと牛肉が好きだ。", "〜というと／〜といえば"),
                          ("わたしはといえば、家にいた。", "〜というと／〜といえば"),
                          ("何と言えばいいか分からない。", "〜というと／〜といえば"),
                          ("ごめんと言えばいい。", "〜というと／〜といえば"),
                          ("荷物は、多かったといえば、多かったよ。", "〜というと／〜といえば"),
                          ("いざというときに困る。", "〜というと／〜といえば"),
                          ("幼稚園というところは楽しい。", "〜というと／〜といえば"),
                          ("そういえば、明日は休みだ。", "〜というと／〜といえば"),
                          ("というと、明日は休みですか。", "〜というと／〜といえば")), found=False)
        # (the quote's と is still the conditional's)
        self.assertFound((("「おはよう」と言うと、弟はわらった。", "〜と"),))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs the tokenizer")
class LessonsOwnFormsTests(unittest.TestCase):
    """Plan 363: the forms a lesson names in its own words ("Before a noun:
    における") and no example of it writes, which a page writes daily."""

    FOUND = (
        ("教育における問題を話す。", "〜において"), ("事実に基づく話だ。", "〜に基づいて"), ("規則に基づいた判断だ。", "〜に基づいて"),
        ("開発に伴う工事が続く。", "〜に伴って"), ("能力に応じた給料を払う。", "〜に応じて"), ("期待に反する結果だった。", "〜に反して"),
        ("会議に先立つ説明があった。", "〜に先立って"), ("川に沿った道を歩く。", "〜に沿って"), ("十年にわたる戦いが終わった。", "〜にわたって"),
        ("領土をめぐる争いが続く。", "〜をめぐって"), ("東京をはじめとする都市に多い。", "〜をはじめ"),
        ("彼を中心とした活動だ。", "〜を中心に"), ("君のおかげだ。", "〜おかげで"), ("雨のせいだ。", "〜せいで"),
        ("何でも人のせいにする。", "〜せいで"), ("去年に比べると寒い。", "〜に比べて"), ("友と共に歩く。", "〜とともに"),
        ("雪は降りそうもない。", "〜そうにない"), ("行きゃいいのに。", "〜ば"), ("見りゃ分かるよ。", "〜ば"), ("早けりゃ早いほどいい。", "〜ば"),
        ("触るな！", "〜な（禁止）"),
        # ...and the twins they name
        ("彼が来ないとすると困る。", "〜とすれば"), ("私にしてみれば迷惑だ。", "〜にしたら"), ("親にしてみたら心配だ。", "〜にしたら"),
        ("知ってるくせして黙っている。", "〜くせに"), ("その話には笑わないではいられない。", "〜ずにはいられない"),
        ("明日お見えになるとのことです。", "〜ということだ"), ("疲れてしょうがない。", "〜てしかたがない"),
        ("眠くて仕方がなかった。", "〜てしかたがない"), ("心配でしょうがない。", "〜てしかたがない"),
        ("わしは知らんのじゃ。", "〜んです／〜のです"), ("もう行くんじゃよ。", "〜んです／〜のです"), ("どうやら雨らしい。", "〜らしい"),
    )
    NOT_FOUND = (
        ("世界をめぐる旅に出る。", "〜をめぐって"), ("島をめぐる船に乗る。", "〜をめぐって"), ("向こうの島にわたる船だ。", "〜にわたって"),
        ("机の上における本は少ない。", "〜に基づいて"), ("学校をはじめる。", "〜をはじめ"), ("背が高いせいか目立つ。", "〜せいで"),
        ("そりゃそうだ。", "〜ば"), ("こりゃ大変だ。", "〜ば"), ("違うな。", "〜な（禁止）"), ("金があるな。", "〜な（禁止）"),
        ("よく見えるな。", "〜な（禁止）"),
        ("出ようとすると雨が降った。", "〜とすれば"), ("とのことで、安心した。", "〜ということだ"), ("もう飲んじゃった。", "〜んです／〜のです"),
        ("子犬らしい。", "〜らしい"), ("警察ともあろう者が嘘をつく。", "意向形 〜(よ)う"), ("肉だの魚だの買った。", "です／だ"),
        ("もちろんいいとも。", "も"), ("学生からなるチームだ。", "から〜まで"), ("数えたらきりがない。", "〜きり"),
        ("何と言っても母の料理だ。", "〜といっても"), ("廊下を走らないこと。", "〜こと"),
    )

    def test_the_form_is_found(self) -> None:
        for sentence, pattern in self.FOUND:
            self.assertIn(pattern, found_in(sentence), sentence)

    def test_its_lookalike_is_not(self) -> None:
        for sentence, pattern in self.NOT_FOUND:
            self.assertNotIn(pattern, found_in(sentence), sentence)


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs the tokenizer")
class LessonsOfSpeechTests(unittest.TestCase):
    """Plan 363: the points a dialogue, a song or a story is made of and no
    lesson taught. Each is read off what stands around its letters, which
    ordinary words hold everywhere, and is pinned beside them."""

    SAGE = "〜じゃ／〜のう（役割語）"
    WEST = "〜や／〜へん／〜ねん（関西弁）"
    FOUND = (
        ("もう行くの？", "〜の（文末）", "の"), ("なんで泣いてるん？", "〜の（文末）", "ん"), ("まだ慣れてないのかもね。", "〜の（文末）", "の"),
        ("猫ってかわいい。", "〜って", "って"), ("もう帰ったって。", "〜って", "って"), ("明日は雨だって。", "〜って", "って"),
        ("いいなあ。", "〜なあ", "なあ"), ("早く夏にならないかなあ。", "〜かな", "かなあ"), ("何分かな。", "〜かな", "かな"),
        ("もう行くわ。", "〜わ", "わ"), ("雨は降るわ、電車は止まるわ。", "〜わ〜わで", "わ"), ("行くぞ。", "〜ぞ／〜ぜ", "ぞ"), ("いいぜ。", "〜ぞ／〜ぜ", "ぜ"),
        ("大丈夫さ。", "〜さ（話し言葉）", "さ"), ("昨日さ、駅でさ、会ったんだ。", "〜さ（話し言葉）", "さ"),
        ("だって、眠いんだもん。", "〜もん", "もん"), ("時間がなかったんだもの。", "〜もん", "もの"), ("どこかしら。", "〜かしら", "かしら"),
        ("走ったって間に合わない。", "〜たって", "たって"), ("飲んだって治らない。", "〜たって", "だって"), ("いくら言ったって聞かない。", "〜たって", "たって"),
        ("逃げやがった。", "〜やがる", "やがっ"), ("何を見てやがる。", "〜やがる", "やがる"),
        ("分かったってば。", "〜ってば／〜ったら", "ってば"), ("お父さんったら、また寝てる。", "〜ってば／〜ったら", "ったら"),
        ("ここにいやがったか。", "〜やがる", "やがっ"), ("これは本やで。", WEST, "で"), ("これは何かしら。", "〜かしら", "かしら"),
        ("いつかさ、旅行しようよ。", "〜さ（話し言葉）", "さ"), ("いくら言ったって、誰も聞かない。", "〜たって", "たって"),
        ("行くったら行く。", "〜ってば／〜ったら", "ったら"),
        ("夏は海に限る。", "〜に限る", "に限る"), ("早く寝るに限るよ。", "〜に限る", "に限る"), ("一人二枚に限ります。", "〜に限る", "に限り"),
        ("さよならと共に去った。", "〜とともに", "と共に"), ("待つほかない。", "〜ほかない", "ほかない"), ("あきらめるよりほかはない。", "〜ほかない", "よりほかはない"),
        ("引き返すほかなかった。", "〜ほかない", "ほかなかっ"),
        ("わしは医者じゃ。", SAGE, "じゃ"), ("いい月じゃのう。", SAGE, "のう"), ("もう忘れたわい", SAGE, "わい"), ("美しい姫じゃった。", SAGE, "じゃっ"),
        ("お前のせいじゃ！", SAGE, "じゃ"), ("何と言うのじゃ。", SAGE, "じゃ"),
        ("行かへん。", WEST, "へん"), ("食べられへんかった。", WEST, "へんかっ"), ("好きやねん。", WEST, "ねん"), ("もう時間やで。", WEST, "で"),
        ("行ったやん！", WEST, "やん"), ("気にせんでもええやんか。", WEST, "やんか"), ("そうや。", WEST, "や"), ("雨やったら行かへん。", WEST, "やっ"),
    )
    NOT_FOUND = (
        ("私の本だ。", "〜の（文末）"), ("食べるのが好きだ。", "〜の（文末）"), ("赤いのをください。", "〜の（文末）"), ("行くのだ。", "〜の（文末）"),
        ("待って。", "〜って"), ("買って帰る。", "〜って"), ("雨にあって困る。", "〜って"),
        ("そこへ行くな。", "〜なあ"), ("できるかなあ。", "〜なあ"), ("静かな部屋だ。", "〜なあ"),
        ("わたしは行く。", "〜わ"), ("それでは、また。", "〜わ"), ("どうぞ。", "〜ぞ／〜ぜ"), ("ここぞとばかりに話した。", "〜ぞ／〜ぜ"),
        ("高さを測る。", "〜さ（話し言葉）"), ("この町の便利さ", "〜さ（話し言葉）"), ("大丈夫さ。", "〜さ"), ("寒さに負けた。", "〜さ（話し言葉）"),
        ("ものを買う。", "〜もん"), ("それは古いものだ。", "〜もん"), ("もんを開ける。", "〜もん"),
        ("子どもだって分かる。", "〜たって"), ("もう帰ったって。", "〜たって"), ("来るって言ったって聞いた。", "〜たって"), ("歌って踊る。", "〜たって"),
        ("いやがる子どもを連れていく。", "〜やがる"), ("やがて春が来る。", "〜やがる"),
        ("雨がふったら行かない。", "〜ってば／〜ったら"), ("走ったら間に合う。", "〜ってば／〜ったら"),
        ("その日に限って雨が降る。", "〜に限る"), ("女性に限らず人気だ。", "〜に限る"), ("雨が降るとは限らない。", "〜に限る"), ("主な機能に限れば使える。", "〜に限る"),
        ("この本のほかにない。", "〜ほかない"), ("ほかの人はいない。", "〜ほかない"), ("成功にほかならない。", "〜ほかない"),
        ("本じゃない。", SAGE), ("もう読んじゃった。", SAGE), ("じゃあ、またね。", SAGE), ("かのうせいがある。", SAGE), ("たわいない話だ。", SAGE),
        ("りんごや梨を買う。", WEST), ("たいへんだ。", WEST), ("駅で待つ。", WEST), ("宿題、全部やった？", WEST), ("この辺で休もう。", WEST),
        ("もう時間やで。", "や"),
        # (the exam papers' own lines, which the first draft misread)
        ("名前があるかさと、名前がないかさです。", "〜さ（話し言葉）"), ("とうめいなかさ", "〜さ（話し言葉）"),
        ("となりの本やで、本を見ていました。", WEST), ("駅のまえのラーメンやと、となりのビルです。", WEST),
        ("お湯がわいてから入れる。", SAGE), ("写真もいやがる人なので", "〜やがる"),
        ("毎日何かしら新しい発見がある。", "〜かしら"), ("大きいのと、小さいのと。", "〜の（文末）"),
        ("二十ページを読んでおくのは……。", "〜の（文末）"),
        ("きれいにしたって、先生言ってなかった？", "〜たって"), ("たくさんもらったって、中山さんが言ってた。", "〜たって"),
        ("朝、起きたって連絡があった。", "〜たって"),
    )

    def test_each_is_found(self) -> None:
        for sentence, pattern, written in self.FOUND:
            with self.subTest(sentence=sentence, pattern=pattern):
                self.assertIn((pattern, written), keys(sentence))

    def test_and_never_in_its_lookalike(self) -> None:
        for sentence, pattern in self.NOT_FOUND:
            with self.subTest(sentence=sentence, pattern=pattern):
                self.assertNotIn(pattern, found_in(sentence))

    def test_a_lesson_of_several_uses_says_which(self) -> None:
        """`use`, the line's own: a って that quotes is no topic's."""
        from study import analysis
        said = {}
        for sentence in ("猫ってかわいい。", "もう帰ったって。", "アイスって書いてある。"):
            point = next(g for g in analysis.analyze_local(sentence)["grammar"] if g["pattern"] == "〜って")
            self.assertEqual(set(point["use"]), {"en", "fr", "es"})
            said[sentence] = point["use"]["en"]
        self.assertEqual(len(set(said.values())), 3, said)
        self.assertNotIn("use", next(g for g in analysis.analyze_local("海に限る。")["grammar"] if g["pattern"] == "〜に限る"))

    def test_the_gate_reads_no_speech_inside_a_word(self) -> None:
        from study import difficulty
        for sentence in ("雨がふったら、家にいます。", "うたっていませんでした。", "たいへんです。", "じゃあ、またね。"):
            self.assertEqual([p for p, _ in difficulty.grammar_over_level(sentence, "N5") if p in difficulty.GATE_BLIND], [], sentence)


class NounsHazuTests(unittest.TestCase):
    """はず and つもり after a noun's の or a な-adjective's な, which their
    own lessons teach (plan 364), and the likeness that is neither."""

    def test_after_a_noun_or_a_na_adjective(self) -> None:
        for sentence, pattern in (("今日は休みのはずです。", "〜はずです"), ("あの店は静かなはずだ。", "〜はずです"),
                                  ("ほめたつもりです。", "〜つもりです"), ("お礼のつもりです。", "〜つもりです")):
            with self.subTest(sentence=sentence):
                self.assertIn(pattern, found_in(sentence))

    def test_not_in_another_word(self) -> None:
        for sentence, pattern in (("手がはずれた。", "〜はずです"), ("雪がつもりました。", "〜つもりです"),
                                  ("はずかしいです。", "〜はずです")):
            with self.subTest(sentence=sentence):
                self.assertNotIn(pattern, found_in(sentence))
