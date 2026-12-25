"""Which grammar points a sentence is shown to use.

The substring matcher this replaced answered a different question well
enough: the level gate only needs to know whether a sentence is too
hard, and may miss a point (the sentence merely goes through). A
breakdown is read by a learner. A point it misses is a rule left
untaught, and one it invents is a lesson about something that is not in
the sentence -- and it is a card they can press, a chip they can mine,
an explanation they will believe.

So the tests below are mostly about the false hits, which is where a
substring test over 541 patterns spends its time: 「気が」 is really
inside 天気が, 「ました」 is really inside every polite past sentence
whether or not もう is anywhere near it, and 「なり」 is really inside
になりました. The rest pin the things the catalogue's own lessons teach
the matcher (study/grammar_detect's rule 3), and the recall it is held
to over those lessons.
"""
import unittest

from content.grammar_points_data import GRAMMAR_POINTS_BY_LEVEL
from study import grammar_detect, morphology


def patterns(sentence: str) -> list[str]:
    return [p for p, _lv, _s, _e, _k in grammar_detect.detect(sentence)]


def kinds(sentence: str) -> dict[str, str]:
    return {p: kind for p, _lv, _s, _e, kind in grammar_detect.detect(sentence)}


@unittest.skipUnless(
    morphology.MORPHOLOGY_AVAILABLE,
    "detection falls back to the substring rule without a tokenizer",
)
class WordBoundaryTests(unittest.TestCase):
    """Rule 1: a hit lands on words, not on characters."""

    def test_a_point_is_not_found_inside_a_noun(self) -> None:
        """天気が is one word and a particle. 〜気がする begins in the
        middle of the noun, which is not somewhere a grammar point
        begins."""
        self.assertNotIn("〜気がする", patterns("今日は天気がいいです。"))

    def test_a_point_may_begin_inside_a_word_that_conjugates(self) -> None:
        """大きく is one token, and 〜くて is the て on the end of it: a
        pattern attaches to an inflected stem, so a hit that starts
        mid-word is ordinary when the word is one that inflects."""
        self.assertIn("〜くて／〜で", patterns("この店は大きくて新しいです。"))

    def test_a_point_may_run_into_the_word_it_attaches_to(self) -> None:
        """なくしてしまいました conjugates しまう past where the
        catalogue writes it; the hit ends inside しまい."""
        self.assertIn("〜てしまう", patterns("大切な物をなくしてしまいました。"))

    def test_the_front_of_one_word_is_never_a_point(self) -> None:
        """です is not で followed by something. A hit that starts where
        a word starts and stops inside that same word is reading half a
        word."""
        self.assertNotIn("〜くて／〜で", patterns("今日は天気がいいです。"))

    def test_a_reading_that_spans_two_words_is_not_a_point(self) -> None:
        """The case test_difficulty_points has carried a note about
        since it was written: がくせい + です was reported as the N3
        〜せいで, せい|で straddling the two."""
        self.assertNotIn("〜せいで", patterns("わたしはがくせいです。"))

    def test_a_space_between_phrases_moves_no_word(self) -> None:
        """A subtitle's phrases are set apart by spaces, which the
        tokenizer drops. The words after one are where they are
        written: the は past the space is on its particle, and so found."""
        self.assertIn("は", patterns("はしゃぐ声に ただ僕は見惚れていた"))
        self.assertIn("の", patterns("SHAKE 果てなき夢の底"))
        line = "SHAKE 白々しく光る 街の灯りに"
        spans = {p: line[s:e] for p, _lv, s, e, _k in grammar_detect.detect(line)}
        self.assertEqual((spans.get("の"), spans.get("に")), ("の", "に"))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class EveryPartTests(unittest.TestCase):
    """Rule 2: a pattern written in two parts needs both of them."""

    def test_a_two_part_point_needs_its_first_half(self) -> None:
        """もう〜ました fired on every ました in the catalogue -- 137 of
        them -- because the matcher kept the longest piece and dropped
        もう."""
        self.assertNotIn("もう〜ました", patterns("きのう映画を見ました。"))

    def test_a_two_part_point_is_found_when_both_halves_are_there(self) -> None:
        self.assertIn("もう〜ました", patterns("その本はもう読みました。"))

    def test_from_here_to_there_needs_both_ends(self) -> None:
        self.assertIn("から〜まで", patterns("学校から駅まで歩きます。"))
        self.assertNotIn("から〜まで", patterns("さむいから、家にいます。"))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class ShapeFromTheLessonsTests(unittest.TestCase):
    """Rule 3: a point looks the way its own example sentences look."""

    def test_a_verb_is_not_a_particle_that_is_spelled_the_same(self) -> None:
        """〜なり (N1) is a particle. なり in 先生になりました is 成る,
        and every ...になりました in the app used to report it."""
        self.assertNotIn("〜なり", patterns("友だちは日本語の先生になりました。"))

    def test_the_word_in_front_tells_two_points_apart(self) -> None:
        """の after a noun is the possessive; の after a verb is the
        nominalizer. Same particle, and the catalogue's `structure` line
        says exactly this -- which is what its examples show."""
        self.assertIn("の", patterns("これはわたしのかさです。"))
        self.assertNotIn("〜の", patterns("これはわたしのかさです。"))

    def test_a_reading_a_lesson_shows_only_beside_the_real_one_is_a_coincidence(self) -> None:
        """安いし、近いし、この店にします。 shows 〜し as the particle it is
        twice, and once more as the し of します, a verb on a token of
        its own. Seen in no other lesson and never alone, the verb
        reading teaches nothing: 食べようとしました is not listing
        reasons, and neither is 宿題をしました."""
        self.assertNotIn("〜し", found_in("食べようとしました。"))
        self.assertNotIn("〜し", found_in("宿題をしました。"))
        self.assertEqual(patterns("安いし、近いし、この店にします。").count("〜し"), 2)
        self.assertIn("〜し", found_in("雨は強いし、風もあるし、出かけたくない。"))

    def test_a_lesson_teaches_the_matcher_its_own_point(self) -> None:
        for level, points in GRAMMAR_POINTS_BY_LEVEL.items():
            for point in points:
                pattern = point.get("pattern", "")
                if pattern != "〜てください":
                    continue
                for example in point.get("examples", []):
                    with self.subTest(sentence=example["jp"]):
                        self.assertIn(pattern, patterns(example["jp"]))

    def test_two_spellings_of_one_word_attach_to_the_same_words(self) -> None:
        """です／だ: the lessons show だ once, after しずか, and です after
        nouns. Read apart, だ followed a na-adjective and nothing else, and
        a plain sentence ending in a noun had no copula. The past だ of
        読んだ is た, and still not it."""
        for sentence in ("明日は雨だ。", "甘くない夜だな", "この店はしずかだ。", "しずかです。"):
            with self.subTest(sentence=sentence):
                self.assertIn("です／だ", patterns(sentence))
        self.assertNotIn("です／だ", patterns("本を読んだ。"))
        # Spellings that are different kinds of word keep their own
        # words: 〜くなる grows out of an adjective, 〜になる follows a noun.
        self.assertNotIn("〜くなる／〜になる", patterns("学校に行く。"))

    def test_half_a_word_is_not_a_point_that_stands_on_its_own(self) -> None:
        """〜し lists reasons and stands as its own word in every one of
        its lessons. The し inside なくして is a verb ending."""
        self.assertIn("〜し", patterns("安いし、近いし、この店にします。"))
        self.assertNotIn("〜し", patterns("大切な物をなくしてしまいました。"))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class WhatIsReportedTests(unittest.TestCase):

    def test_a_point_inside_a_longer_one_is_that_ones_own(self) -> None:
        """The と of 食べようとした belongs to 〜ようとする, and is not
        the conditional 〜と; the ます inside ました is the ました."""
        found = patterns("食べようとしました")
        self.assertIn("〜ようとする", found)
        self.assertNotIn("〜と", found)
        self.assertIn("〜ました／〜ませんでした", found)
        self.assertNotIn("〜ます／〜ません", found)

    def test_a_marker_inside_a_construction_is_still_the_particle_it_is(self) -> None:
        """The が of ことができます is the subject が, and the row it
        stands on opens it; the construction is reported over it too."""
        found = found_in("日よう日に来ることができます。")
        self.assertIn("〜ことができます", found)
        self.assertEqual(found["が"], "が")
        kinds = {h["pattern"]: h["kind"] for h in grammar_detect.hits("日よう日に来ることができます。")}
        self.assertEqual(kinds["が"], "marker")

    def test_a_multi_part_point_explains_nothing_it_encloses(self) -> None:
        """もう〜ました reaches from もう to the end of the sentence, and
        everything the learner is reading lies between the two."""
        found = patterns("外はもうくらくなりました。")
        self.assertIn("もう〜ました", found)
        self.assertIn("〜くなる／〜になる", found)

    def test_a_hit_says_which_pieces_it_is_written_on(self) -> None:
        """hits() beside detect(): the same list, each hit with the
        (start, end) pieces it is written on. One piece for a point in
        one piece; one per part for a two-part point, and the clause
        between the parts is in neither (plan 095)."""
        sentence = "駅から家まで歩きました。"
        full = grammar_detect.hits(sentence)
        self.assertEqual(
            [(h["pattern"], h["level"], h["start"], h["end"], h["kind"]) for h in full],
            grammar_detect.detect(sentence),
        )
        kara_made = next(h for h in full if h["pattern"] == "から〜まで")
        self.assertEqual(kara_made["segments"], [(1, 3), (4, 6)])
        mashita = next(h for h in full if h["pattern"] == "〜ました／〜ませんでした")
        self.assertEqual(mashita["segments"], [(mashita["start"], mashita["end"])])
        for h in full:
            with self.subTest(pattern=h["pattern"]):
                # The pieces are in order, do not overlap, and span
                # exactly the hit's own stretch.
                self.assertEqual(h["segments"][0][0], h["start"])
                self.assertEqual(h["segments"][-1][1], h["end"])
                for (_s1, e1), (s2, _e2) in zip(h["segments"], h["segments"][1:]):
                    self.assertLessEqual(e1, s2)

    def test_without_a_tokenizer_a_hit_is_still_written_on_one_piece(self) -> None:
        original = morphology.tokenize
        morphology.tokenize = lambda text: None
        try:
            for h in grammar_detect.hits("なくしてしまいました。"):
                with self.subTest(pattern=h["pattern"]):
                    self.assertEqual(h["segments"], [(h["start"], h["end"])])
        finally:
            morphology.tokenize = original

    def test_a_marker_is_told_from_a_construction(self) -> None:
        """A screen puts the two in different places: a marker on the
        row of the very particle it is, a construction in the chips over
        the sentence it shapes."""
        found = kinds("今日は学校へ行きません。")
        self.assertEqual(found.get("は"), "marker")
        self.assertEqual(found.get("へ"), "marker")
        self.assertEqual(found.get("〜ます／〜ません"), "pattern")

    def test_a_sense_the_text_cannot_show_is_not_claimed(self) -> None:
        """〜を（移動） is を with a verb of movement. Nothing in the
        surface says which を this is, and the catalogue's own
        parenthesis is what says so -- the plain point is reported and
        the qualified one is not guessed at."""
        found = patterns("公園を歩きます。")
        self.assertIn("を", found)
        self.assertNotIn("〜を（移動）", found)

    def test_an_occurrence_is_reported_once_per_place_it_happens(self) -> None:
        """A point's needles nest (ています, ていま), which is one
        occurrence and one card. Two real occurrences are two."""
        self.assertEqual(patterns("安いし、近いし、この店にします。").count("〜し"), 2)
        self.assertEqual(patterns("雨がふっています。").count("〜ています"), 1)

    def test_a_span_is_inside_the_sentence_and_not_empty(self) -> None:
        sentence = "子どもは野さいを食べようとしない。"
        for pattern, _level, start, end in grammar_detect.points_in(sentence):
            with self.subTest(pattern=pattern):
                self.assertLess(start, end)
                self.assertLessEqual(end, len(sentence))

    def test_nothing_in_a_bare_word(self) -> None:
        self.assertEqual(grammar_detect.detect("犬"), [])
        self.assertEqual(grammar_detect.detect(""), [])


def found_in(sentence: str) -> dict[str, str]:
    """pattern -> the text it was found on."""
    return {p: sentence[a:b] for p, _lv, a, b, _k in grammar_detect.detect(sentence)}


class ByDictionaryFormTests(unittest.TestCase):
    """The second pass (plan 095): a tail found as the dictionary form of
    a token rather than as letters, so every conjugation of it is found
    at once, and the form points found as the form the tokenizer names.
    Each case pairs a hit with the sentence that must NOT be one."""

    def test_a_short_tail_is_found_on_a_stem_and_not_after_a_particle(self) -> None:
        self.assertEqual(found_in("食べすぎました。")["〜すぎる"], "すぎ")
        self.assertEqual(found_in("高すぎる。")["〜すぎる"], "すぎる")
        self.assertNotIn("〜すぎる", found_in("三時を過ぎました。"))

    def test_a_te_tail_is_found_by_its_verb_and_not_on_the_verb_alone(self) -> None:
        self.assertEqual(found_in("ちょっと見てみます。")["〜てみる"], "てみ")
        self.assertNotIn("〜てみる", found_in("映画を見ます。"))
        self.assertEqual(found_in("買っておきました。")["〜ておく"], "ておき")
        self.assertEqual(found_in("駅まで歩いていった。")["〜ていく／〜てくる"], "ていっ")
        self.assertEqual(found_in("食べていた。")["〜ています"], "てい")

    def test_a_conjugated_tail_is_the_same_tail(self) -> None:
        self.assertEqual(found_in("食べたかった。")["〜たいです"], "たかっ")
        self.assertEqual(found_in("食べやすいです。")["〜やすい／〜にくい"], "やすい")
        self.assertEqual(found_in("雨が降り始めた。")["〜はじめる／〜おわる／〜つづける"], "始め")

    def test_the_imperative_of_a_tail_is_its_own_point(self) -> None:
        """書いてください is 〜てください and never the honorific verb
        くださる behind 〜てくださる; 教えてくださいました is the verb."""
        request = found_in("書いてください。")
        self.assertIn("〜てください", request)
        self.assertNotIn("〜てくださる／〜ていただく", request)
        honorific = found_in("先生が教えてくださいました。")
        self.assertIn("〜てくださる／〜ていただく", honorific)
        # And the letters てください inside くださいました are not the
        # request: the first pass learned from 〜てください's lessons
        # that it ends in the imperative (rule 3, the form).
        self.assertNotIn("〜てください", honorific)

    def test_the_passive_and_the_potential(self) -> None:
        # A う-verb: れる is the passive and nothing else.
        polite = found_in("先生に名前をよばれました。")
        self.assertEqual(polite["受身形 〜られる"], "れ")
        self.assertNotIn("可能形 〜(ら)れる", polite)
        # A う-verb conjugating as 下一段 is the potential and nothing else.
        skill = found_in("私は漢字が書けます。")
        self.assertEqual(skill["可能形 〜(ら)れる"], "書け")
        self.assertNotIn("受身形 〜られる", skill)
        # A る-verb's られる is both, and both are said (module docstring)
        # -- where the sentence does not say which: 生で食べられます, said
        # of a fish, is what one can do with it (plan 272).
        both = found_in("窓が開けられる。")
        self.assertEqual(both["受身形 〜られる"], "られる")
        self.assertEqual(both["可能形 〜(ら)れる"], "られる")
        can = found_in("この魚は生で食べられます。")
        self.assertEqual(can["可能形 〜(ら)れる"], "られ")
        self.assertNotIn("受身形 〜られる", can)
        # 見える is in view, not able to look.
        self.assertNotIn("可能形 〜(ら)れる", found_in("山が見えます。"))

    def test_the_causative_and_its_passive(self) -> None:
        make = found_in("母は妹に野さいを食べさせました。")
        self.assertEqual(make["使役形 〜させる"], "させ")
        self.assertNotIn("受身形 〜られる", make)
        made = found_in("父にきらいな野さいを食べさせられました。")
        self.assertEqual(made["使役受身形 〜させられる"], "させられ")
        self.assertNotIn("使役形 〜させる", made)
        self.assertNotIn("受身形 〜られる", made)

    def test_the_volitional_is_the_verb_s_and_not_an_auxiliary_s(self) -> None:
        self.assertEqual(found_in("そろそろ帰ろう。")["意向形 〜(よ)う"], "帰ろう")
        self.assertEqual(found_in("行こうと思います。")["意向形 〜(よ)う"], "行こう")
        self.assertNotIn("意向形 〜(よ)う", found_in("雨でしょう。"))
        self.assertNotIn("意向形 〜(よ)う", found_in("行きましょう。"))

    def test_the_imperative_ends_its_clause_and_is_not_a_polite_request(self) -> None:
        self.assertEqual(found_in("早く起きろ。")["命令形 〜ろ／〜え"], "起きろ")
        self.assertEqual(found_in("駅で少し待てと言われました。")["命令形 〜ろ／〜え"], "待て")
        self.assertNotIn("命令形 〜ろ／〜え", found_in("書いてください。"))
        self.assertNotIn("命令形 〜ろ／〜え", found_in("食べなさい。"))

    def test_a_form_hit_is_one_piece_with_the_kind_of_a_construction(self) -> None:
        for h in grammar_detect.hits("食べすぎました。"):
            if h["pattern"] == "〜すぎる":
                self.assertEqual(h["segments"], [(h["start"], h["end"])])
                self.assertEqual(h["kind"], "pattern")
                break
        else:
            self.fail("〜すぎる not found")

    def test_every_form_rule_names_a_point_the_catalogue_files(self) -> None:
        """A rename in the catalogue is a rename here: a rule keyed on a
        pattern nobody files would be a rule that never fires."""
        from content.grammar_points_data import find
        for pattern in grammar_detect._CLASS_RULES:
            with self.subTest(pattern=pattern):
                self.assertIsNotNone(find(pattern))
                self.assertTrue(grammar_detect._confirmed(find(pattern)[0], pattern),
                                f"{pattern}'s own lessons do not show its rule working")

    def test_a_rule_is_held_to_its_own_lessons(self) -> None:
        """The stem rule for 〜すぎる is confirmed by 〜すぎる's examples;
        a point whose lessons never show its rule is not trusted."""
        self.assertTrue(grammar_detect._confirmed("N4", "〜すぎる"))
        self.assertFalse(grammar_detect._confirmed("N1", "〜すぎる"))  # not filed there

    def test_a_tail_is_read_on_a_stem(self) -> None:
        """たい on its own is the fish; on a stem it is the auxiliary."""
        core = grammar_detect._tail_core("たいです")
        self.assertEqual([(pos, reading) for pos, reading, _form in core], [("auxiliary", "たい")])
        self.assertIsNone(grammar_detect._tail_core("ます"), "a tail of politeness alone is no rule")
        self.assertIsNone(grammar_detect._tail_core("ませんでした"), "nor one of politeness and tense")
        self.assertIsNone(grammar_detect._tail_core("ことがある"), "a noun-first tail is the first pass's")
        # A form written on purpose is kept, and must be matched.
        self.assertEqual(grammar_detect._tail_core("ましょうか")[0][2], "意志推量形")

    def test_a_tail_s_form_is_part_of_the_tail(self) -> None:
        """食べますか is 〜ますか and not 〜ましょうか; 行きません is
        〜ます／〜ません and not 〜ました／〜ませんでした."""
        asks = found_in("いっしょに食べますか。")
        self.assertNotIn("〜ましょうか", asks)
        self.assertIn("〜ましょうか", found_in("いっしょに食べましょうか。"))
        negative = found_in("今日は学校へ行きません。")
        self.assertIn("〜ます／〜ません", negative)
        self.assertNotIn("〜ました／〜ませんでした", negative)

    def test_a_tail_written_in_a_form_is_that_form_and_a_dictionary_form_tail_is_any(self) -> None:
        """べき, べく and べからず are one word in three forms and three
        lessons; なきゃ is not every ない; and a tail in its dictionary
        form (〜ています) is found however it is conjugated."""
        should = found_in("学生は毎日勉強するべきだ。")
        self.assertIn("〜べきだ", should)
        self.assertNotIn("〜べく", should)
        self.assertNotIn("〜べからず", should)
        self.assertNotIn("〜なきゃ／〜なくちゃ", found_in("今日は食べない。"))
        self.assertIn("〜なきゃ／〜なくちゃ", found_in("早く食べなきゃ。"))
        for sentence in ("雨が降っている。", "雨が降っていた。", "雨が降っていて、寒い。"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜ています", found_in(sentence))

    def test_a_rule_its_lessons_never_show_is_never_used(self) -> None:
        """〜があります／います would read as a stem rule on いる, and no
        example of the point puts いる on a stem -- so the rule is dead,
        and 食べている is not 〜があります／います."""
        self.assertFalse(grammar_detect._confirmed("N5", "〜があります／います"))


class WithoutMorphologyTests(unittest.TestCase):
    """fugashi/unidic-lite is optional (morphology.MORPHOLOGY_AVAILABLE),
    and every rule above needs it. What must not happen is detection
    disappearing with it."""

    def test_it_falls_back_to_the_substring_rule(self) -> None:
        sentence = "この本を読んでください。"
        real = morphology.tokenize
        morphology.tokenize = lambda _text: None
        try:
            found = [p for p, _lv, _s, _e, _k in grammar_detect.detect(sentence)]
        finally:
            morphology.tokenize = real
        self.assertIn("〜てください", found)

    def test_a_hit_it_cannot_judge_is_still_a_hit_with_a_span(self) -> None:
        real = morphology.tokenize
        morphology.tokenize = lambda _text: None
        try:
            hits = grammar_detect.detect("この本を読んでください。")
        finally:
            morphology.tokenize = real
        for pattern, level, start, end, kind in hits:
            with self.subTest(pattern=pattern):
                self.assertLess(start, end)
                # Nothing can be called a marker without a tokenizer to
                # say what part of speech it landed on.
                self.assertEqual(kind, "pattern")


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class EveryKeyTests(unittest.TestCase):
    """Plan 149: the keys a real sentence holds. On JMdict's example
    sentences 71% of the particles and auxiliaries were covered by a
    point; 96% now. Each case pairs a key with the sentence that must
    NOT have it, since a false key is a lesson about something absent."""

    def test_a_point_attaches_to_a_kind_of_word(self) -> None:
        # A pronoun, a suffix and a particle phrase are nouns to は.
        for sentence, particle in (("彼は学生です。", "は"), ("私たちは行きます。", "は"),
                                   ("学校では話しません。", "は"), ("それを買いました。", "を")):
            with self.subTest(sentence=sentence):
                self.assertEqual(found_in(sentence).get(particle), particle)
        # ...but a particle phrase is a noun to a particle alone, and an
        # adjective is not a verb: 次第に is an adverb, 近いところ a place.
        self.assertNotIn("〜次第だ", found_in("天気は次第に悪くなった。"))
        self.assertNotIn("〜ところだ", found_in("駅に近いところに住んでいます。"))
        # A lesson that shows an auxiliary does not admit a verb.
        self.assertNotIn("〜ことがある", found_in("友だちと助けあうことが大切だ。"))

    def test_a_conjugated_tail_is_found_in_every_form(self) -> None:
        for sentence in ("子どもは大きくなった。", "先生になって、うれしい。", "しずかになった。",
                         "さらば桃源郷真っさらになったんだ"):
            with self.subTest(sentence=sentence):
                self.assertIn("〜くなる／〜になる", found_in(sentence))
        self.assertIn("〜気がする", found_in("だれかに見られている気がした。"))
        self.assertIn("〜はずがない", found_in("彼が間違えるはずがありません。"))
        self.assertIn("〜なくてはいけない", found_in("今日は早く帰らなくてはいけません。"))

    def test_a_cut_never_drops_the_word_a_pattern_means(self) -> None:
        self.assertNotIn("〜ことはない", found_in("私の言いたいことはもっと広い。"))
        self.assertNotIn("〜気がする", found_in("気がついたら、朝だった。"))
        self.assertNotIn("〜ことになる", found_in("残念なことに、試合は中止になった。"))

    def test_the_copula_in_the_forms_its_lesson_teaches(self) -> None:
        for sentence, written in (("学生だった。", "だった"), ("学生でした。", "でした"),
                                  ("学生ではありません。", "ではあり"), ("学生じゃない。", "じゃ"),
                                  ("この本は高いです。", "です"), ("学生である。", "である")):
            with self.subTest(sentence=sentence):
                self.assertEqual(found_in(sentence).get("です／だ"), written)
                self.assertEqual(kinds(sentence).get("です／だ"), "marker")
        # The forms other points own.
        self.assertNotIn("です／だ", found_in("明日は雨だろう。"))
        self.assertNotIn("です／だ", found_in("しずかな店です。".replace("です。", "。")))
        # The で of ではない is the copula, not the particle of place.
        self.assertNotIn("で", found_in("学生ではない。"))

    def test_the_explanatory_no_in_every_register(self) -> None:
        for sentence, written in (("どうしたんだ？", "んだ"), ("行くのです。", "のです"),
                                  ("あなたの安全なのです。", "なのです"), ("神髄なのである。", "なのである"),
                                  ("行くんでしょう。", "んでしょう")):
            with self.subTest(sentence=sentence):
                self.assertEqual(found_in(sentence).get("〜んです／〜のです"), written)
        # ので, "because", is cut の + で by the tokenizer.
        because = found_in("電車が遅れたので遅刻した。")
        self.assertIn("〜ので", because)
        self.assertNotIn("〜んです／〜のです", because)

    def test_going_to_do_with_the_verbs_its_lesson_names(self) -> None:
        self.assertEqual(found_in("足跡を辿って会いにきて")["〜に行きます"], "にき")
        self.assertIn("〜に行きます", found_in("パンを買いに行った。"))
        self.assertNotIn("〜に行きます", found_in("学校に行った。"))

    def test_a_lone_te_links_two_clauses(self) -> None:
        self.assertEqual(found_in("駅まであるいて、電車にのります。")["〜て、〜て"], "て")
        # (rain that keeps one home is the cause, as 〜て（理由）'s own lesson
        # says it: 雨がふって、行きませんでした, plan 306)
        self.assertEqual(found_in("雨がふって、行けません。")["〜て（理由）"], "て")
        self.assertIn("〜て、〜て", found_in("手をあらって、ごはんを食べました。"))
        self.assertNotIn("〜て、〜て", found_in("ちょっと待って！"))
        self.assertNotIn("〜て、〜て", found_in("雨がふっている。"))

    def test_a_sense_the_lessons_show_apart_is_taught(self) -> None:
        self.assertEqual(found_in("しずかに話してください。")["〜く／〜に（副詞形）"], "に")
        self.assertEqual(found_in("雨だが、行く。")["〜が（逆接）"], "が")
        self.assertNotIn("〜が（逆接）", found_in("ねこがいます。"))
        # A cause the noun shows is the reason's で, whose lesson it is (で's
        # is a place or a means, plan 272); a means keeps the plain point.
        self.assertIn("〜で（理由）", found_in("病気で休みました。"))
        self.assertNotIn("で", found_in("病気で休みました。"))
        self.assertNotIn("〜で（理由）", found_in("電車で学校へ行きます。"))
        self.assertNotIn("〜て（理由）", found_in("足跡を辿って会いにきて"))

    def test_the_adjectives_where_their_forms_are_written(self) -> None:
        self.assertEqual(found_in("しずかな町に住んでいる。")["い形容詞／な形容詞"], "な")
        self.assertEqual(found_in("この本は高かった。")["い形容詞／な形容詞"], "高かった")
        self.assertEqual(found_in("高くないです。")["い形容詞／な形容詞"], "高くない")
        self.assertNotIn("い形容詞／な形容詞", found_in("高い山が見えます。"))
        self.assertNotIn("い形容詞／な形容詞", found_in("しずかなのだ。"))

    def test_from_and_until_alone(self) -> None:
        self.assertEqual(found_in("東京から来ました。")["から〜まで"], "から")
        self.assertEqual(found_in("五時まで働く。")["から〜まで"], "まで")
        self.assertNotIn("から〜まで", found_in("雨だから、行かない。"))

    def test_the_plain_past_and_the_plain_negative(self) -> None:
        self.assertEqual(found_in("きのう、えいがを見た。")["た形 〜た"], "た")
        self.assertEqual(found_in("本を読んだ。")["た形 〜た"], "だ")
        self.assertNotIn("た形 〜た", found_in("えいがを見ました。"))
        self.assertNotIn("た形 〜た", found_in("雨がふったら、行かない。"))
        self.assertEqual(found_in("今日は学校に行かない。")["ない形 〜ない"], "ない")
        self.assertEqual(found_in("あの人はお金がない。")["ない形 〜ない"], "ない")
        self.assertEqual(found_in("できなかった。")["ない形 〜ない"], "なかっ")
        self.assertNotIn("ない形 〜ない", found_in("学生ではない。"))
        self.assertNotIn("ない形 〜ない", found_in("行かなければならない。"))
        self.assertNotIn("ない形 〜ない", found_in("水しか飲みません。"))

    def test_the_spoken_short_forms(self) -> None:
        self.assertEqual(found_in("何してるの？")["〜ています"], "てる")
        self.assertEqual(found_in("食べちゃった。")["〜てしまう"], "ちゃっ")
        self.assertEqual(found_in("買っとく。")["〜ておく"], "とく")

    def test_a_dictionary_form_tail_told_or_proposed(self) -> None:
        self.assertIn("〜てあげる／てくれる／てもらう", found_in("駅まで送ってくれた。"))
        # said as an order, it is the point of its own (plan 364)
        self.assertIn("〜てくれ／〜てちょうだい", found_in("もう、やめてくれ。"))
        self.assertIn("〜てみる", found_in("ちょっと見てみよう。"))

    def test_a_final_particle_after_a_plain_form(self) -> None:
        self.assertEqual(found_in("それでいいよ。").get("よ"), "よ")
        self.assertEqual(found_in("やめたほうがいいね。").get("ね"), "ね")

    def test_a_multi_part_point_stays_in_one_clause(self) -> None:
        self.assertNotIn("もう〜ない", found_in("もう始まっている。前半は見られない。"))
        # Particles alone may stand across a comma.
        self.assertIn("〜は〜が", found_in("弟は今、漢字が読めます。"))

    def test_what_the_structure_line_names(self) -> None:
        """Plan 188: the kinds of word a point's `structure` line names in
        front of it, and the one form it asks of a verb there."""
        self.assertEqual(grammar_detect._structure("〜くせに"), (frozenset({"verb", "adjective", "auxiliary"}), "plain"))
        self.assertEqual(grammar_detect._structure("〜っこない"), (frozenset({"verb"}), "stem"))
        self.assertEqual(grammar_detect._structure("〜こと"), (frozenset({"verb"}), "plain"))
        # an opener after a sentence names no word
        self.assertEqual(grammar_detect._structure("ところが"), (frozenset(), ""))
        # a predicate the lessons never put before it, admitted by the line
        self.assertIn("〜くせに", found_in("若いくせに、すぐ疲れる。"))
        # never a noun the line names: the plain 〜らしい's lessons hold the
        # predicates, its sense-qualified sibling the nouns
        self.assertNotIn("〜らしい", found_in("今日は春らしい、いい天気だ。"))

    def test_a_word_s_letters_are_its_own(self) -> None:
        self.assertNotIn("か", found_in("何匹かの猫がいた。"))
        self.assertNotIn("か", found_in("何かを取り出した。"))
        # A question word + でも is "any-" (plan 150), and its で is no
        # particle of place, its も no "also".
        some = found_in("誰でも入れます。")
        self.assertEqual(some.get("何でも／誰でも／いつでも／どこでも"), "誰でも")
        self.assertNotIn("〜でも", some)
        self.assertNotIn("で", some)
        self.assertNotIn("も", some)
        self.assertNotIn("で", found_in("ところで、来週はどうしますか。"))


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class TheCatalogueIsTheMeasureTests(unittest.TestCase):
    """The catalogue's 2,169 example sentences are ground truth: each
    one was written to demonstrate exactly one point, and detection
    should find that point in it.

    A ratchet, not a target. The floors are below what the module scores
    today (94.0% of sentences, 527 of 545 points, after plan 150; 96.3%
    and 533 of 545 after plan 188; 96.8% and 534 of 545 after plan 193) so
    that ordinary catalogue edits do not fail the build, and far above
    what the substring matcher scored (77.6%) so that a regression to it
    does.
    """

    @classmethod
    def setUpClass(cls) -> None:
        cls.sentences = 0
        cls.found = 0
        cls.points = 0
        cls.points_found = 0
        for level, points in GRAMMAR_POINTS_BY_LEVEL.items():
            for point in points:
                pattern = point.get("pattern", "")
                examples = [ex["jp"] for ex in point.get("examples", []) if ex.get("jp")]
                if not pattern or not examples:
                    continue
                cls.points += 1
                hits = 0
                for sentence in examples:
                    cls.sentences += 1
                    if (pattern, level) in {
                        (p, lv) for p, lv, _s, _e, _k in grammar_detect.detect(sentence)
                    }:
                        cls.found += 1
                        hits += 1
                cls.points_found += bool(hits)

    def test_a_lesson_sentence_shows_its_own_point(self) -> None:
        share = self.found / self.sentences
        self.assertGreaterEqual(
            share, 0.95,
            f"detection found the point its own example was written for in "
            f"{self.found}/{self.sentences} sentences ({share:.1%})",
        )

    def test_nearly_every_point_is_visible_somewhere_in_its_own_lesson(self) -> None:
        share = self.points_found / self.points
        self.assertGreaterEqual(
            share, 0.97,
            f"{self.points_found}/{self.points} points were found in at least "
            f"one of their own examples ({share:.1%}) -- see the module "
            f"docstring for the four kinds that are refusals, not misses",
        )


@unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs a tokenizer")
class CanFindTests(unittest.TestCase):
    """Where the detector may say "not in this sentence" (plan 125):
    only on a point it finds in that point's own lesson. 作文 prints its
    found / not-found hint on those and holds its tongue on the rest."""

    def test_a_point_its_own_lesson_shows_is_trusted(self) -> None:
        self.assertTrue(grammar_detect.can_find("〜てください"))
        self.assertTrue(grammar_detect.can_find("〜ながら"))

    def test_a_point_no_rule_reads_is_not(self) -> None:
        for pattern in ("自動詞／他動詞", "〜上に"):
            self.assertFalse(grammar_detect.can_find(pattern), pattern)

    def test_a_point_read_only_in_part_is_not(self) -> None:
        """い形容詞／な形容詞 is lit where its lesson's forms are written
        (plan 149), not on 大きいです, which uses the point all the same:
        作文 must not hear "not found" from it."""
        self.assertIn("い形容詞／な形容詞", found_in("しずかな店です。"))
        self.assertFalse(grammar_detect.can_find("い形容詞／な形容詞"))

    def test_an_unknown_pattern_is_not(self) -> None:
        self.assertFalse(grammar_detect.can_find("〜not a point"))

    def test_nearly_every_point_is_trusted(self) -> None:
        trusted = sum(
            grammar_detect.can_find(point["pattern"])
            for points in GRAMMAR_POINTS_BY_LEVEL.values()
            for point in points
        )
        # A ratchet: 517 of 541 when written, 524 of 543 after plan 149,
        # 526 of 545 after plan 150, 532 of 545 after plan 188, 533 after
        # plan 193.
        # Lower it only when a plan lowers the figure, never to make a
        # build pass.
        self.assertGreaterEqual(trusted, 528, f"{trusted} points trusted")
