"""Every part of a line says what it is (plan 363, study/part_senses).

The owner's rule: no part of a sentence stands dark with nothing to
press. The lines here were written for this test, in the voices a film, a
song, a news item and an old man speak in, so that a rule is held to text
it was not written on."""
import unittest

from content.vocab_jmdict_data import get_by_key
from study import analysis, card_lookup, morphology, part_senses, particle_glosses

SPOKEN = """鏡の中のあんたが、|え、本当に。|良さそうじゃの。|あんた、何してんの|そんなこと言ったって無理だよ|もう帰ろうぜ
やっべえ、遅刻だ|いいじゃん、別に|だってしょうがないじゃない|あいつ、来ないってさ|なんだよ、それ|ふざけんな|うるせえな
てめえ、何様のつもりだ|俺に任せとけ|行くしかねえだろ|なんでやねん|ほんまかいな|知らんけど|めっちゃうまいわ|あかんて|行かへんの？
せやな|わしはもう年じゃ|おぬし、何者じゃ|かたじけない|拙者は侍でござる|参るぞ|よかろう|左様でございます|少々お待ちくださいませ
お客様がお見えになりました|申し訳ございません|警察によりますと男は逃走中です|君がいるから生きてゆける|涙が止まらないの|夢見てた明日へ
はあ？意味わかんない|えーっと、どこだっけ|よっしゃー！|くそっ、やられた|いただきまーす|お疲れっす|なんつーか、微妙
食ったら寝るべ|うまくいきゃいいけどな|早くしろってば|言わんこっちゃない|やるっきゃない|逃げんじゃねえよ|泣くなって
見せてみ|寝とけ|助けてくれてありがとな|あたしだって頑張ってるもん|ってことはさ、嘘だったわけ？|こりゃ参ったな|んなわけあるか
勝手にしやがれ|怖くなんかないさ|きゃあ！|んー、どうかな|ほっといてくれ|手をつけて|壁にぶつけられっぱなし|全体的なことを
主たる目的は|負けじと走る|至れり尽くせりだ|よりけりだな|行くまいと思う|ぷんと怒る|ガクンと落ちる|カナリアが鳴く|髪型を変えた|便数が増える
や、それほどでも。|で、どうした|と、いうわけで|も、いいや|誰かいるのか|まだいるんだ|湖のほとりで|彼はハンサムだ""".replace("\n", "|").split("|")


def _written(token: dict) -> bool:
    return token["pos"] not in ("symbol", "punctuation") and any("ぁ" <= c <= "ヿ" or "一" <= c <= "鿿" for c in token["surface"])


def _token(line: str, surface: str) -> dict:
    return next(t for t in analysis.analyze_local(line)["tokens"] if t["surface"] == surface)


def _said(line: str, surface: str) -> list:
    """What the line says of each `surface` in it: the token's own line, or
    the use its lesson has there (`use`, plan 363)."""
    found = analysis.analyze_local(line)
    return [t.get("gloss") or next((g["use"] for g in found["grammar"] if "use" in g and any(
        a <= t["start"] and t["end"] <= b for a, b in g["segments"])), None)
            for t in found["tokens"] if t["surface"] == surface]


def _card(line: str, surface: str) -> str:
    entry = (_token(line, surface).get("vocab_match") or {}).get("entry") or {}
    return entry.get("kanji") or entry.get("kana") or ""


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs the tokenizer")
class EveryPartSaysSomethingTests(unittest.TestCase):
    def test_no_part_of_a_spoken_line_is_silent(self) -> None:
        silent = [(line, t["surface"]) for line in SPOKEN for t in analysis.analyze_local(line)["tokens"]
                  if _written(t) and not (t.get("vocab_match") or t.get("grammar") or t.get("gloss"))]
        self.assertEqual(silent, [])

    def test_the_last_reader_speaks_every_language(self) -> None:
        for line in SPOKEN:
            morphemes = morphology.tokenize(line)
            for i, m in enumerate(morphemes):
                said = part_senses.say(morphemes, i)
                if said is not None:
                    self.assertEqual({lang for lang in said if said[lang].strip()}, set(part_senses.LANGS), (line, m.surface))
        for table in (part_senses._PARTICLES, part_senses._ENDINGS, part_senses._SUFFIXES, part_senses._PREFIXES, part_senses._WORDS):
            for key, row in table.items():
                self.assertEqual(len(row), len(part_senses.LANGS), key)
                self.assertNotIn(row[0], row[1:], key)
        for same, table in ((part_senses._SAME_PARTICLE, part_senses._PARTICLES), (part_senses._SAME_ENDING, part_senses._ENDINGS),
                            (part_senses._SAME_SUFFIX, part_senses._SUFFIXES)):
            self.assertLessEqual(set(same.values()), set(table))

    def test_it_is_asked_last_and_says_so(self) -> None:
        # A part with a card, a point or a line of its own keeps it.
        for line, surface in (("良さそうじゃの。", "じゃ"), ("良さそうじゃの。", "の"), ("鏡の中のあんたが、", "あんた")):
            self.assertNotIn("broad", _token(line, surface), line)
        self.assertTrue(_token("説明していると擁護しました。", "と")["broad"])
        # (a mark, and a word in Latin letters, are no part of the Japanese)
        self.assertNotIn("gloss", _token("はい、OK。", "、"))

    def test_a_verb_two_cards_are_spelled_as_names_them_both(self) -> None:
        token = _token("手をつけて", "つけ")
        if not token.get("vocab_match"):
            names = {m["entry"].get("kanji") or m["entry"]["kana"] for m in token["maybe"]}
            self.assertGreater(len(names), 1)
            self.assertTrue(all(name in token["gloss"]["en"] for name in names))
        # ...and where the line names one, that one is its card.
        self.assertEqual(_card("こっちむいて", "むい"), "向く")
        self.assertEqual(_card("皮をむいて", "むい"), "剥く")
        self.assertEqual(_card("雨のふる日", "ふる"), "降る")

    def test_node_said_short(self) -> None:
        for line in ("来てたんで助かった。", "寒いんで、窓を閉めた。"):
            self.assertTrue(any(t["surface"] in ("ん", "んで") and t.get("gloss") == particle_glosses._GLOSSES["んで"]
                                or "〜ので" in {p["pattern"] for p in t["grammar"]}
                                for t in analysis.analyze_local(line)["tokens"]), line)
        self.assertNotIn(particle_glosses._GLOSSES["んで"], [t.get("gloss") for t in analysis.analyze_local("もう行くんです。")["tokens"]])

    def test_the_old_copula_and_what_closes_it(self) -> None:
        for line in ("良さそうじゃの。", "そうじゃの。", "いい天気じゃのう", "雨じゃから帰る"):
            self.assertEqual(_said(line, "じゃ")[0], particle_glosses._GLOSSES["じゃ_da"], line)
        self.assertEqual(_said("良さそうじゃの。", "の")[0], particle_glosses._GLOSSES["のう"])
        # じゃない is no old man's, and もう行くの asks.
        self.assertNotEqual(_said("本じゃない", "じゃ")[0], particle_glosses._GLOSSES["じゃ_da"])
        self.assertEqual(_said("もう行くの？", "の")[0], particle_glosses._GLOSSES["の_explain"])


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs the tokenizer")
class SpelledAsTheDeckTests(unittest.TestCase):
    def test_a_kana_card_is_found_whatever_the_tokenizer_calls_it(self) -> None:
        for line, surface in (("彼はハンサムだ", "ハンサム"), ("顔がそっくりです", "そっくり"), ("赤いユニフォーム", "ユニフォーム"),
                              ("湖のほとりに立つ", "ほとり"), ("どんな人ですか", "どんな")):
            self.assertEqual(_card(line, surface), surface)
        # Never the half of a longer word, nor the letters a point is written in.
        self.assertIn("スマートフォン", [t["surface"] for t in analysis.analyze_local("今はスマートフォンだ")["tokens"]])
        self.assertEqual(_card("雨みたいだ", "みたい"), "")
        self.assertEqual(_card("どんなに頑張っても", "どんな"), "")

    def test_someone_is_there(self) -> None:
        for line in ("誰かいるのか。", "いるみたいだ。", "友達といると楽しい。", "いい子でいるんだよ。"):
            self.assertEqual(_card(line, "いる"), "居る", line)
        # What it asks for, it needs: nothing says which here.
        self.assertEqual(_card("これ、いる？", "いる"), "")
        self.assertEqual(_card("お金がいる", "いる"), "要る")

    def test_a_long_word_in_kana_is_the_pools_by_its_sound(self) -> None:
        for line, surface, kanji in (("カナリアがいる", "カナリア", "金糸雀"), ("ジャガイモの皮", "ジャガイモ", "じゃが芋"),
                                     ("車がぬかるみにはまった", "ぬかるみ", "泥濘")):
            self.assertIsNotNone(get_by_key(kanji, card_lookup.morphology.kata_to_hira(surface)) or get_by_key(kanji, surface))
            self.assertEqual(_card(line, surface), kanji)
        # かいな closes a doubt; the arm is what a particle follows.
        self.assertEqual(_card("ほんまかいな", "かいな"), "")
        self.assertEqual(_card("かいなを枕に", "かいな"), "腕")


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs the tokenizer")
class ExpressionTests(unittest.TestCase):
    """What its words do not say is read whole, wherever it stands
    (card_lookup._EXPRESSIONS), and its letters elsewhere are its words."""

    def test_an_expression_is_one_card(self) -> None:
        for line, whole, card in (
                ("数えたらきりがない。", "きりがない", "切りがない"), ("もしかすると彼は来ないかも。", "もしかすると", "もしかすると"),
                ("それはどうでもよかった。", "どうでもよかっ", "どうでも良い"), ("何と言っても母の料理だ。", "何と言っても", "何と言っても"),
                ("映画、つまんなかった。", "つまんなかっ", "つまらない"), ("もうどうしようもない。", "どうしようもない", "どうしようもない"),
                ("いつの間にか寝ていた。", "いつの間にか", "いつのまにか"), ("雨ならしょうがないね。", "しょうがない", "しょうがない"),
                ("一か八かやってみる。", "一か八か", "一か八か"), ("まあ、今のところ大丈夫。", "今のところ", "今のところ")):
            self.assertEqual(_card(line, whole), card, line)
        self.assertEqual(_token("一か八かやってみる。", "一か八か")["reading"], "いちかばちか")

    def test_its_letters_elsewhere_are_its_words(self) -> None:
        for line, whole in (("疲れてしょうがない。", "しょうがない"), ("説明のしようがない。", "しようがない"), ("良くも悪くもない。", "よくも"),
                            ("よくも悪くもない。", "よくも"), ("ズボンのそのくせが取れない。", "そのくせ"), ("その間違いない？", "間違いなかっ")):
            self.assertNotIn(whole, [t["surface"] for t in analysis.analyze_local(line)["tokens"]], line)

    def test_every_expression_has_its_card_in_every_language(self) -> None:
        from content import jmdict_fr
        for spelled, (kanji, kana) in card_lookup._EXPRESSIONS.items():
            deck = [e for _, e in card_lookup._VOCAB_BY_KANA.get(kana, ()) if e.get("kana") == kana and not e.get("kanji")]
            if deck:
                continue
            self.assertIsNotNone(get_by_key(kanji, kana), spelled)
            for lang in jmdict_fr.LANGS:
                self.assertTrue(jmdict_fr.pool_line(kanji, kana, lang), f"{spelled} has no {lang}")


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs the tokenizer")
class ConstructionGlossTests(unittest.TestCase):
    """The constructions no lesson teaches, told by the words around the
    part (particle_glosses._plan_363)."""

    def _says(self, line: str, surface: str, key: str) -> None:
        self.assertEqual(_said(line, surface)[0], particle_glosses._GLOSSES[key], line)

    def _never(self, line: str, surface: str, key: str) -> None:
        self.assertNotIn(particle_glosses._GLOSSES[key], _said(line, surface), line)

    def test_each_is_said(self) -> None:
        for line, surface, key in (
                ("雨は降るわ風は吹くわで大変だった。", "わ", "わ_list"),
                ("雨は降るわ風は吹くわで大変だった。", "で", "わ_with"),
                ("学生からなるチームだ。", "から", "からなる"),
                ("好きなだけ食べて。", "な", "な_before_dake"),
                ("一晩中しゃべりまくる。", "まくる", "まくる"), ("もう見てらんない。", "らん", "らん_cannot"),
                ("廊下を走らないこと。", "こと", "こと_rule"), ("普通言わないだろうが。", "が", "が_unsaid"),
                ("下の名前で呼んじゃ。", "じゃ", "ちゃ_tewa"), ("やめときなよ。", "な", "な_order"), ("もう食べなって。", "って", "って_insist")):
            self._says(line, surface, key)

    def test_what_gained_a_lesson_opens_it(self) -> None:
        """Glossed by plan 363, taught since plan 364: the point is on the
        part, and its lesson says what the line did."""
        for line, surface, pattern in (
                ("行ったら行ったで楽しい。", "で", "〜ば〜で"), ("来てちょうだい。", "て", "〜てくれ／〜てちょうだい"),
                ("私としたことが忘れた。", "と", "〜としたことが"), ("警察ともあろう者が。", "と", "〜ともあろう"),
                ("肉だの魚だの買った。", "だ", "〜だの〜だの"), ("もちろんいいとも。", "と", "〜とも（もちろん）"),
                ("教えてやるよ。", "て", "〜てやる"), ("雨まで降ってきた。", "まで", "〜まで（強調）")):
            points = [g["pattern"] for t in analysis.analyze_local(line)["tokens"] if t["surface"].startswith(surface)
                      for g in t.get("grammar") or []]
            self.assertIn(pattern, points, line)

    def test_and_never_of_its_lookalike(self) -> None:
        for line, surface, key in (
                ("友だちとも話した。", "と", "とも_end"), ("もう行くわ。", "わ", "わ_list"), ("りんごだの。", "だ", "だの"),
                ("春からなるべく早く寝る。", "から", "からなる"), ("腕をまくる。", "まくる", "まくる"), ("趣味は走ること。", "こと", "こと_rule"),
                ("雨だが、行く。", "が", "が_unsaid"), ("曲者じゃ！", "じゃ", "ちゃ_tewa"), ("静かな部屋だ。", "な", "な_before_dake")):
            self._never(line, surface, key)

    def test_what_the_tokenizer_miscut(self) -> None:
        for line, surface, card in (("りんごを皮ごと食べる。", "皮ごと", None), ("雨が降ってはやみ、降ってはやむ。", "やみ", "止む"),
                                    ("いてっ。", "いてっ", "痛い"), ("あのやろう、覚えてろ。", "やろう", "野郎"),
                                    ("お忙しいところすみません。", "すみません", "すみません")):
            if card is None:
                self.assertIn(surface, "".join(t["surface"] for t in analysis.analyze_local(line)["tokens"]))
                self.assertNotIn("皮籠", [t.get("lemma") for t in analysis.analyze_local(line)["tokens"]])
            else:
                self.assertEqual(_card(line, surface), card, line)
        self.assertEqual(_card("闇の中を歩く。", "闇"), "闇")
        self.assertEqual(_card("あの、やろうよ。", "やろう"), "やる")


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs the tokenizer")
class LinesAroundTests(unittest.TestCase):
    def test_a_part_the_line_leaves_dark_is_read_with_the_lines_beside_it(self) -> None:
        alone = analysis.analyze_local("まい")
        within = analysis.analyze_local("まい", before="雨は降る", after="と思う。")
        self.assertEqual([t["surface"] for t in alone["tokens"]], [t["surface"] for t in within["tokens"]])
        self.assertTrue(alone["tokens"][0]["broad"])
        self.assertIn("〜まい", {p["pattern"] for t in within["tokens"] for p in t["grammar"]})
        for point in within["grammar"]:
            self.assertTrue(all(0 <= s < e <= len("まい") for s, e in point["segments"]))


if __name__ == "__main__":
    unittest.main()
