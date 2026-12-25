"""
The points that group others (plan 364, study/grammar_groups.py): each is
found where the whole is said, with its lookalike left alone, beside its
parts and never in place of them, and it moves no level.

The sentences are written for these tests, not taken from the lines that
showed the gap (plan 272).
"""
import unittest

import pytest

from content.grammar_points_data import GRAMMAR_POINTS_BY_LEVEL, find
from study import difficulty, exam_levels, grammar_detect, grammar_groups
from study.grammar_lesson import lesson_payload


def found_in(sentence: str) -> dict[str, str]:
    """{pattern: what it is written on} for every point of a sentence."""
    return {p: sentence[s:e] for p, _lv, s, e in grammar_detect.points_in(sentence)}


# (sentence, the group, the letters it is written on)
FOUND = (
    ("この町には大きな川がある。", "〜には／〜では", "には"),
    ("日本では車は左を走ります。", "〜には／〜では", "では"),
    ("そうなんですね。", "そうですね／そうですか", "そうなんですね"),
    ("荷物が届かないんですが、どうすればいいですか。", "〜んですが／〜んだけど", "んですが"),
    ("昨日電話したんだけど、出なかったね。", "〜んですが／〜んだけど", "んだけど"),
    ("もう全部終わったんだよ。", "〜んだよ／〜んだね", "んだよ"),
    ("この店、朝は早いよね。", "〜よね", "よね"),
    ("駅に着いたとき、母が待っていた。", "〜ていた", "ていた"),
    ("ちょっとこれ、持ってくれない？", "〜てくれない／〜てもらえない（依頼）", "てくれない"),
    ("本当のことを話してもらいたい。", "〜てもらいたい／〜ていただきたい", "てもらいたい"),
    ("迎えに来てくれてありがとう。", "〜てくれてありがとう", "てくれてありがとう"),
    ("だから電気がついていたのか。", "〜のか", "のか"),
    ("父は一人で行かせてくれた。", "〜させてくれる／〜させてもらう", "せてくれ"),
    ("遅れたのはバスが来なかったからだ。", "〜のは〜からだ", None),
    ("いつか店を開きたいと思っている。", "〜と思っている", "と思っている"),
    ("年を取ると、早く走れなくなる。", "〜なくなる", "なくなる"),
    ("あの人、先生なんじゃない？", "〜んじゃない／〜のではないか", None),
    ("もう大人なんだから、自分で決めなさい。", "〜んだから", None),
    ("田中さん、結婚するんだって。", "〜んだって", "んだって"),
    ("行くんだったら、かさを持って行きなさい。", "〜んだったら／〜のなら", "んだったら"),
    ("もっと早く言えばいいのに。", "〜ばいいのに／〜たらいいのに", None),
    ("今日は早く寝るつもりだった。", "〜つもりだった／〜つもりはなかった", "つもりだった"),
    ("怒らせるつもりはなかった。", "〜つもりだった／〜つもりはなかった", "つもりはなかった"),
    ("会議は三時に終わるはずだった。", "〜はずだった", "はずだった"),
    ("何度聞いても、答えようとしない。", "〜ようとしない", "ようとしない"),
    ("安いというか、ただみたいな値段だ。", "〜というか", "というか"),
    ("荷物がないということは、もう出発したんですね。", "〜ということは", "ということは"),
    ("この湖には神がすむと言われている。", "〜と言われている／〜とされている", "と言われている"),
    ("壁に古い絵がかけられている。", "〜られている", "られている"),
    ("この窓は、外から開かないようになっている。", "〜ようになっている", "ようになっている"),
    ("寒くならないうちに、帰りましょう。", "〜ないうちに", "ないうちに"),
    ("着てみると、思ったより軽かった。", "〜てみると／〜てみたら", "てみると"),
    ("来週あたり休もうかなと思っています。", "〜かなと思う／〜かと思う", None),
    ("窓を閉めてもらってもいいですか。", "〜てもらってもいいですか", "てもらってもいいですか"),
    ("写真、撮ってもらっていい？", "〜てもらってもいいですか", "てもらっていい"),
    ("こんな遠くまで来るんじゃなかった。", "〜んじゃなかった", "んじゃなかった"),
    ("頼まれたら、手伝わないわけにはいかない。", "〜ないわけにはいかない", "ないわけにはいかない"),
    ("気持ちは分からなくもない。", "〜なくはない／〜なくもない", "なくもない"),
    ("関心がなくはない。", "〜なくはない／〜なくもない", "なくはない"),
    ("原因は一つではないと考えられる。", "〜と思われる／〜と考えられる", "と考えられる"),
)

# (sentence, the group it must not find)
NOT_FOUND = (
    ("学生ではありません。", "〜には／〜では"),
    ("では、始めましょう。", "〜には／〜では"),
    ("そうですが、今日は行けません。", "そうですね／そうですか"),
    ("そうならいいね。", "そうですね／そうですか"),
    ("子どもが泣いているが、だれもいない。", "〜んですが／〜んだけど"),
    ("読んだけど、よく分からなかった。", "〜んですが／〜んだけど"),
    ("もう読んだよ。", "〜んだよ／〜んだね"),
    ("駅の前に大きな板があった。", "〜ていた"),
    ("だれも手伝ってくれない。", "〜てくれない／〜てもらえない（依頼）"),
    ("財布の中のお金がなくなった。", "〜なくなる"),
    ("昨日もう読んだから、返します。", "〜んだから"),
    ("だれだって、そう思う。", "〜んだって"),
    ("この本なら、もう読んだよ。", "〜んだったら／〜のなら"),
    ("駅前は湖のようになっている。", "〜ようになっている"),
    ("この花は何という名前ですか。", "〜というか"),
    ("彼が言ったのは本当だと思う。", "〜と思われる／〜と考えられる"),
    ("自分でやってみると言った。", "〜てみると／〜てみたら"),
    ("そんなことを言ったんじゃなかった。", "〜んじゃなかった"),
    ("この部屋は高くはない。", "〜なくはない／〜なくもない"),
    ("ここで待ってもいいですか。", "〜てもらってもいいですか"),
    ("行くわけにはいかない。", "〜ないわけにはいかない"),
)


class GroupsTests(unittest.TestCase):
    def test_each_group_has_a_line_that_finds_it(self) -> None:
        self.assertEqual(set(grammar_groups.GROUPS) - {g for _, g, _ in FOUND}, set())

    def test_each_is_found(self) -> None:
        for sentence, group, written in FOUND:
            with self.subTest(sentence=sentence, group=group):
                found = found_in(sentence)
                self.assertIn(group, found)
                if written:
                    self.assertEqual(found[group], written)

    def test_and_never_in_its_lookalike(self) -> None:
        for sentence, group in NOT_FOUND:
            with self.subTest(sentence=sentence, group=group):
                self.assertNotIn(group, found_in(sentence))

    def test_a_group_stands_beside_its_parts(self) -> None:
        """The singles keep their lessons and their place on the line."""
        for sentence, group, _ in FOUND:
            with self.subTest(sentence=sentence, group=group):
                parts = set(find(group)[1]["parts"])
                self.assertTrue(parts & set(found_in(sentence)), parts)

    def test_every_group_is_a_lesson_with_parts(self) -> None:
        for group in grammar_groups.GROUPS:
            with self.subTest(group=group):
                self.assertIsNotNone(find(group), "no lesson in the catalogue")
                self.assertGreaterEqual(len(find(group)[1]["parts"]), 2)

    def test_a_group_moves_no_level(self) -> None:
        """An N4 whole made of N5 points does not take a line out of N5's
        reach: the gates read the parts."""
        for sentence, group, _ in FOUND:
            with self.subTest(sentence=sentence):
                self.assertNotIn(group, [p for p, _ in difficulty.grammar_over_level(sentence, "N5")])
                self.assertNotIn(group, [p for p, _ in exam_levels.grammar_above(sentence, "N5")])


@pytest.mark.parametrize("lang", ("en", "fr", "es", "id"))
def test_the_lesson_names_its_parts_and_the_part_its_wholes(lang) -> None:
    level, whole = find("〜んですが／〜んだけど")
    payload = lesson_payload(level, whole, lang)
    assert [p["pattern"] for p in payload["parts"]] == whole["parts"]
    assert all(p["raw_id"] and p["meaning"] and p["level"] for p in payload["parts"])
    level, single = find("〜んです／〜のです")
    assert "〜んですが／〜んだけど" in [g["pattern"] for g in lesson_payload(level, single, lang)["groups"]]


def test_a_point_with_no_parts_says_none() -> None:
    level, entry = find("は")
    payload = lesson_payload(level, entry, "en")
    assert payload["parts"] == []
    assert payload["groups"], "は goes into 〜は〜が"


def test_a_part_is_never_filed_above_its_whole() -> None:
    rank = {level: i for i, level in enumerate(GRAMMAR_POINTS_BY_LEVEL)}
    order = [rank[level] for level in ("N5", "N4", "N3", "N2", "N1")]
    assert order in (sorted(order), sorted(order, reverse=True))
    for level, entries in GRAMMAR_POINTS_BY_LEVEL.items():
        for entry in entries:
            for part in entry.get("parts", []):
                at = find(part)
                assert at is not None, (entry["pattern"], part)
                assert difficulty.rank(at[0]) <= difficulty.rank(level), (entry["pattern"], part)
