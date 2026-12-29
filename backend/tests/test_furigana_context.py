"""
Furigana a learner can trust, end to end.

The furigana over every sentence the app prints comes from the
tokenizer (study/morphology.tokenize), put right in context
(study/reading_context.py), divided per kanji (study/furigana.py) and,
in a dictionary entry's examples, read the way the entry reads its own
headword (content/vocab_extras._read_as_headword). A wrong reading at
any of those steps is taught: the learner has no way to know better.

Four kinds of test here:

  * the context rules one by one, on hand-made tokens, so each is
    pinned down without the tokenizer and so is where it must NOT fire;
  * whole sentences through the real tokenizer, for the readings that
    went wrong (お母さん read おははさん, 大きい おうきい, 一本 いちぽん,
    日曜日 にちようひ ...) and their neighbours that must stay right;
  * the dictation bank, whose hand-written kana is the one gold reading
    the repo holds: every line's furigana must spell it;
  * every sentence the app ships, held to the shape the renderer needs:
    the parts spell the sentence, a reading is kana over a kanji, and a
    word's parts say which word they are.
"""
import glob
import json
import os
import re
import unittest

from study import morphology
from study import reading_context as rc
from study.furigana import align, align_deck, align_sentence
from study.reading_context import correct_readings, numeral_furigana, read_numeral, read_number

NEEDS_TOKENIZER = unittest.skipUnless(morphology.MORPHOLOGY_AVAILABLE, "needs fugashi/unidic-lite")

_KANJI = re.compile(r"[一-鿿々]")
_KANA = re.compile(r"^[ぁ-ゖァ-ヺー]+$")


def _tok(surface, reading, pos1="名詞", pos2="普通名詞", pos3="一般", pos="noun"):
    return {"surface": surface, "reading": reading, "pos": pos, "lemma": surface,
            "tags": (pos1, pos2, pos3)}


def _particle(surface):
    return _tok(surface, surface, "助詞", "格助詞", "*", "particle")


def _read(*tokens, word_reading=lambda c: []):
    return correct_readings(list(tokens), word_reading=word_reading)


def _ruby(sentence):
    """The sentence's readings as 'kanji[reading]' words, joined by
    word: 'お母[かあ]' reads 母 with かあ. What a learner sees above the
    line, and nothing else."""
    words, current = [], None
    for part in align_sentence(sentence):
        if part.get("reading") is None:
            current = None
            continue
        if current is not None and part.get("word") == current:
            words[-1] += f"{part['text']}[{part['reading']}]"
        else:
            words.append(f"{part['text']}[{part['reading']}]")
        current = part.get("word")
    return " ".join(words)


class ContextRuleTests(unittest.TestCase):
    """Each rule on its own tokens: where it fires, and where it must not."""

    def test_family_words_before_an_honorific(self) -> None:
        for kanji, reading in (("母", "かあ"), ("父", "とう"), ("兄", "にい"), ("姉", "ねえ")):
            with self.subTest(kanji):
                got = _read(_tok("お", "お", "接頭辞", "*", "*", "prefix"),
                            _tok(kanji, "x"), _tok("さん", "さん", "接尾辞", "名詞的"))
                self.assertEqual(got[1], reading)
                # Without お too: 母さん is かあさん.
                self.assertEqual(_read(_tok(kanji, "x"), _tok("さん", "さん", "接尾辞"))[0], reading)
                # And お〜様 / お〜ちゃん.
                self.assertEqual(_read(_tok("お", "お", "接頭辞"), _tok(kanji, "x"), _tok("様", "さま"))[1], reading)

    def test_family_word_alone_keeps_its_own_reading(self) -> None:
        # 母は -- the relation, not the address.
        self.assertEqual(_read(_tok("母", "はは"), _particle("は")), ["はは", "は"])
        # 母様 without お: ははさま is a word; nothing to put right.
        self.assertEqual(_read(_tok("母", "はは"), _tok("様", "さま"))[0], "はは")

    def test_grandparents_only_after_o(self) -> None:
        self.assertEqual(_read(_tok("お", "お", "接頭辞"), _tok("祖母", "そぼ"), _tok("さん", "さん"))[1], "ばあ")
        self.assertEqual(_read(_tok("祖母", "そぼ"), _tok("さん", "さん"))[0], "そぼ")

    def test_family_word_as_one_token(self) -> None:
        self.assertEqual(_read(_tok("お母さん", "おははさん")), ["おかあさん"])
        self.assertEqual(_read(_tok("お姉さん", "おあねさん")), ["おねえさん"])

    def test_nani_before_a_particle(self) -> None:
        # (やら and は since plan 304: 何やら, 何はさておき; かしら: 何かしら)
        for after in ("を", "が", "も", "か", "に", "へ", "から", "まで", "やら", "は", "かしら"):
            with self.subTest(after):
                self.assertEqual(_read(_tok("何", "なん", "代名詞", "*", "*"), _particle(after))[0], "なに")
        # At the end of a question too: 何？
        self.assertEqual(_read(_tok("何", "なん"), _tok("？", "？", "補助記号"))[0], "なに")
        self.assertEqual(_read(_tok("何", "なん"))[0], "なに")

    def test_nan_stays_where_it_is_nan(self) -> None:
        for after in ("の", "で", "です", "だ", "と", "本", "時", "人"):
            with self.subTest(after):
                self.assertEqual(_read(_tok("何", "なん"), _tok(after, "x"))[0], "なん")

    def test_nani_before_one(self) -> None:
        # 何一つ, 何ひとつ, 何一人, 何1つ: "not a single one" (plan 304).
        for one, counter in (("一", "つ"), ("ひと", "つ"), ("1", "つ"), ("１", "つ"), ("一人", "")):
            with self.subTest(one):
                tokens = [_tok("何", "なん", "代名詞", "*", "*", "pronoun"), _tok(one, "ひと", "名詞", "数詞")]
                if counter:
                    tokens.append(_tok(counter, counter, "接尾辞", "名詞的", "助数詞", "suffix"))
                self.assertEqual(_read(*tokens)[0], "なに")
        # 何十, 何百 are one token and keep なん; a counter after 何 too.
        self.assertEqual(_read(_tok("何十", "なんじゅう", "名詞", "数詞"), _tok("人", "にん", "接尾辞"))[0],
                         "なんじゅう")
        self.assertEqual(_read(_tok("何", "なん", "名詞", "数詞"), _tok("人", "にん", "接尾辞"))[0], "なん")

    def test_nani_before_the_ge_of_nanige(self) -> None:
        # 何気ない, 何気なく: UniDic cuts 何 + 気 read げ, a manner.
        self.assertEqual(_read(_tok("何", "なん"), _tok("気", "げ", "接尾辞", "形状詞的", "*", "suffix"),
                               _tok("なく", "なく", "形容詞"))[0], "なに")
        # 何の気なしに: の between, and its 気 is き, a mind.
        self.assertEqual(_read(_tok("何", "なん"), _particle("の"), _tok("気", "き"), _tok("なし", "なし"))[0], "なん")
        self.assertEqual(_read(_tok("何", "なん"), _tok("気", "き"))[0], "なん")

    def test_nani_ni_mo(self) -> None:
        # UniDic reads 何に as the なんに of なんにも, "(not) anything at
        # all", which only a negative goes with (plan 304).
        def ni():
            return _tok("何に", "なんに", "代名詞", "*", "*", "pronoun")

        def word(surface, reading, lemma, pos, pos1, pos2="一般"):
            return dict(_tok(surface, reading, pos1, pos2, "*", pos), lemma=lemma)

        mashite = word("まして", "まして", "況して", "adverb", "副詞")
        # まして takes the に as what it surpasses: なに, whatever follows.
        self.assertEqual(_read(ni(), _particle("も"), mashite, word("大切", "たいせつ", "大切", "noun", "形状詞"))[0],
                         "なにに")
        self.assertEqual(_read(ni(), _particle("も"), mashite, _tok("、", "、", "補助記号"),
                               word("遅れ", "おくれ", "遅れる", "verb", "動詞"),
                               word("ない", "ない", "ない", "auxiliary", "助動詞"))[0], "なにに")
        # 増して, and a verb said with nothing negative after it.
        self.assertEqual(_read(ni(), _particle("も"), word("増し", "まし", "増す", "verb", "動詞"),
                               _particle("て"))[0], "なにに")
        self.assertEqual(_read(ni(), _particle("も"), word("なれる", "なれる", "成る", "verb", "動詞"))[0], "なにに")
        # なんにも where a negative follows: 何にもない, 何にも知らない,
        # 何にもすることがない, 何にもせずに.
        self.assertEqual(_read(ni(), _particle("も"), word("ない", "ない", "無い", "adjective", "形容詞"))[0], "なんに")
        self.assertEqual(_read(ni(), _particle("も"), word("知ら", "しら", "知る", "verb", "動詞"),
                               word("ない", "ない", "ない", "auxiliary", "助動詞"))[0], "なんに")
        self.assertEqual(_read(ni(), _particle("も"), word("する", "する", "為る", "verb", "動詞"),
                               word("こと", "こと", "事", "noun", "名詞"), _particle("が"),
                               word("ない", "ない", "無い", "adjective", "形容詞"))[0], "なんに")
        self.assertEqual(_read(ni(), _particle("も"), word("せ", "せ", "為る", "verb", "動詞"),
                               word("ず", "ず", "ず", "auxiliary", "助動詞"))[0], "なんに")
        # 何にも。, the answer, says nothing either way: UniDic's reading.
        self.assertEqual(_read(ni(), _particle("も"), _tok("。", "。", "補助記号"))[0], "なんに")
        self.assertEqual(_read(ni(), _particle("も"))[0], "なんに")

    def test_nani_ni_mo_against_what_it_is_measured(self) -> None:
        # A verb that sets its subject against the に takes 何にも as that
        # に, negative or not: なににも (plan 304b).
        def ni():
            return _tok("何に", "なんに", "代名詞", "*", "*", "pronoun")

        def verb(surface, lemma):
            return dict(_tok(surface, surface, "動詞", "一般", "*", "verb"), lemma=lemma)

        def aux(surface, lemma):
            return dict(_tok(surface, surface, "助動詞", "*", "*", "auxiliary"), lemma=lemma)

        for surface, lemma in (("代え", "変える"), ("替え", "変える"), ("換え", "変える"), ("負け", "負ける"),
                               ("劣ら", "劣る"), ("比べ", "比べる"), ("勝ら", "勝る")):
            with self.subTest(surface):
                self.assertEqual(_read(ni(), _particle("も"), verb(surface, lemma), aux("ない", "ない"))[0],
                                 "なにに")
        self.assertEqual(_read(ni(), _particle("も"), verb("代え", "変える"), aux("られ", "られる"),
                               aux("ない", "ない"))[0], "なにに")
        # Past an adverb: 何にも決して負けない.
        self.assertEqual(_read(ni(), _particle("も"), dict(_tok("決して", "けっして", "副詞", "*", "*", "adverb")),
                               verb("負け", "負ける"), aux("ない", "ない"))[0], "なにに")
        # 変える written 変 or in kana is "change" too, which takes を:
        # UniDic's reading. So are a verb whose を or が なんにも stands for
        # (何にも食べられない, 何にも知らない) and 何にもならない, "lead
        # nowhere" (JMdict's なんにもならない).
        for surface, lemma in (("変え", "変える"), ("かえ", "変える"), ("食べ", "食べる"), ("知ら", "知る"),
                               ("なら", "成る")):
            with self.subTest(surface):
                self.assertEqual(_read(ni(), _particle("も"), verb(surface, lemma), aux("ない", "ない"))[0],
                                 "なんに")
        # A noun between: 何にも興味がない is the tokenizer's.
        self.assertEqual(_read(ni(), _particle("も"), _tok("興味", "きょうみ"), _particle("が"),
                               dict(_tok("ない", "ない", "形容詞", "非自立可能", "*", "adjective"), lemma="無い"))[0],
                         "なんに")

    def test_youbi(self) -> None:
        self.assertEqual(_read(_tok("日曜", "にちよう"), _tok("日", "ひ"))[1], "び")
        self.assertEqual(_read(_tok("何よう", "なによう"), _tok("日", "ひ"))[1], "び")
        # 日 after anything else keeps UniDic's reading, but in a word the
        # course reads whole (毎日, plan 373).
        self.assertEqual(_read(_tok("寒い", "さむい", pos="adjective"), _tok("日", "ひ"))[1], "ひ")
        self.assertEqual(_read(_tok("毎", "まい"), _tok("日", "ひ"))[1], "にち")

    def test_juu_all_through(self) -> None:
        for before in ("世界", "日本", "一日", "今日", "家", "年"):
            with self.subTest(before):
                self.assertEqual(_read(_tok(before, "x"), _tok("中", "ちゅう", "接尾辞"))[1], "じゅう")
        # "during": 工事中, 会議中, 午前中 stay ちゅう.
        for before in ("工事", "会議", "午前", "来月", "授業"):
            with self.subTest(before):
                self.assertEqual(_read(_tok(before, "x"), _tok("中", "ちゅう", "接尾辞"))[1], "ちゅう")

    def test_ichinichijuu_split_by_the_tokenizer(self) -> None:
        self.assertEqual(_read(_tok("一", "いち", "名詞", "数詞"), _tok("日中", "にっちゅう"))[1], "にちじゅう")
        # 日中 alone is にっちゅう, the daytime.
        self.assertEqual(_read(_tok("日中", "にっちゅう"))[0], "にっちゅう")

    def test_ie_after_juu(self) -> None:
        self.assertEqual(_read(_tok("日中", "にちじゅう"), _tok("家", "か", "接尾辞"))[1], "いえ")
        # 専門家 keeps か.
        self.assertEqual(_read(_tok("専門", "せんもん"), _tok("家", "か", "接尾辞"))[1], "か")

    def test_whole_words(self) -> None:
        self.assertEqual(_read(_tok("日本", "にっぽん"))[0], "にほん")
        self.assertEqual(_read(_tok("明日", "あす"))[0], "あした")
        self.assertEqual(_read(_tok("私", "わたくし", "代名詞"))[0], "わたし")
        self.assertEqual(_read(_tok("何時", "なんどき"))[0], "なんじ")
        self.assertEqual(_read(_tok("上手", "かみて"))[0], "じょうず")
        self.assertEqual(_read(_tok("下手", "しもて"))[0], "へた")
        # A reading that is already right is left: 私 わたし, 日本 にほん.
        self.assertEqual(_read(_tok("私", "わたし"))[0], "わたし")
        self.assertEqual(_read(_tok("日本", "にほん"))[0], "にほん")

    def test_heads(self) -> None:
        self.assertEqual(_read(_tok("言う", "ゆう", "動詞"))[0], "いう")
        self.assertEqual(_read(_tok("言っ", "いっ", "動詞"))[0], "いっ")
        self.assertEqual(_read(_tok("丸い", "まりい", "形容詞"))[0], "まるい")
        self.assertEqual(_read(_tok("込む", "ごむ", "動詞"))[0], "こむ")

    def test_kaku_a_picture(self) -> None:
        got = _read(_tok("絵", "え"), _particle("を"), _tok("描く", "えがく", "動詞"))
        self.assertEqual(got[2], "かく")
        # 心に描く, the figurative one, stays えがく.
        got = _read(_tok("心", "こころ"), _particle("に"), _tok("描く", "えがく", "動詞"))
        self.assertEqual(got[2], "えがく")

    def test_mi_the_fruit(self) -> None:
        self.assertEqual(_read(_tok("実", "じつ"), _particle("を"))[0], "み")
        # 実の母, 実は: じつ.
        self.assertEqual(_read(_tok("実", "じつ"), _particle("の"))[0], "じつ")
        self.assertEqual(_read(_tok("実", "じつ"), _particle("は"))[0], "じつ")
        # 実を言うと, "to tell the truth", and 実を取る, "the substance".
        self.assertEqual(_read(_tok("実", "じつ"), _particle("を"), _tok("言う", "いう", "動詞"))[0], "じつ")
        self.assertEqual(_read(_tok("実", "じつ"), _particle("を"), _tok("取る", "とる", "動詞"))[0], "じつ")
        # By the verb, not its first letter: 実がいっぱいなった is the fruit.
        self.assertEqual(_read(_tok("実", "じつ"), _particle("が"), _tok("いっぱい", "いっぱい"))[0], "み")

    def test_gimi_a_touch_of(self) -> None:
        """〜気味 after a noun or a verb's stem is ぎみ; 気味 alone is きみ
        (plan 192)."""
        kimi = lambda: _tok("気味", "きみ")
        self.assertEqual(_read(_tok("風邪", "かぜ"), kimi())[1], "ぎみ")
        self.assertEqual(_read(_tok("太り", "ふとり", "動詞", "一般", "*", "verb"), kimi())[1], "ぎみ")
        # 気味が悪い, なんだか気味が悪い: the noun, きみ.
        self.assertEqual(_read(kimi(), _particle("が"))[0], "きみ")
        self.assertEqual(_read(_particle("か"), kimi(), _particle("が"))[1], "きみ")

    def test_busoku_a_shortage_of(self) -> None:
        """〜不足 after a noun is ぶそく, the compound's voiced half; after
        a particle or a prefix it is ふそく (plan 193)."""
        fusoku = lambda: _tok("不足", "ふそく")
        self.assertEqual(_read(_tok("睡眠", "すいみん"), fusoku())[1], "ぶそく")
        self.assertEqual(_read(_tok("人手", "ひとで"), fusoku())[1], "ぶそく")
        self.assertEqual(_read(_tok("水", "みず"), _particle("が"), fusoku())[2], "ふそく")
        self.assertEqual(_read(_tok("過", "か", "接頭辞", "*", "*", "prefix"), fusoku())[1], "ふそく")
        self.assertEqual(_read(fusoku(), _particle("を"))[0], "ふそく")

    def test_sakari_the_peak(self) -> None:
        """盛り alone is もり to UniDic, a serving; the peak where the
        sentence says so (plan 153)."""
        mori = lambda: _tok("盛り", "もり")
        cop = _tok("だ", "だ", "助動詞", "*", "*", "auxiliary")
        self.assertEqual(_read(_particle("が"), mori(), cop)[1], "さかり")
        self.assertEqual(_read(_tok("今", "いま"), _particle("を"), mori(), _particle("と"))[2], "さかり")
        self.assertEqual(_read(mori(), _particle("を"), _tok("過ぎ", "すぎ", "動詞"))[0], "さかり")
        self.assertEqual(_read(mori(), _particle("の"), _tok("つい", "つい", "動詞"))[0], "さかり")
        self.assertEqual(_read(_tok("夏", "なつ"), _particle("の"), mori())[2], "さかり")
        # A serving: ご飯の盛り, 盛りがいい -- untouched.
        self.assertEqual(_read(_tok("ご飯", "ごはん"), _particle("の"), mori())[2], "もり")
        self.assertEqual(_read(mori(), _particle("が"), _tok("いい", "いい", "形容詞"))[0], "もり")

    def test_a_suffix_with_nothing_to_attach_to(self) -> None:
        taught = {"酒": ["さけ"], "国": ["くに"], "形": ["かたち"], "的": ["まと"]}.get
        # 以来|酒を: 以来 is adverbial, so 酒 is a word, さけ.
        got = _read(_tok("以来", "いらい", "名詞", "普通名詞", "副詞可能"),
                    _tok("酒", "しゅ", "接尾辞", "名詞的"), _particle("を"),
                    word_reading=lambda c: taught(c) or [])
        self.assertEqual(got[1], "さけ")
        # いい|形と: after a verb.
        got = _read(_tok("いい", "いい", "動詞", "一般", "*", "verb"),
                    _tok("形", "がた", "接尾辞", "名詞的"), _particle("と"),
                    word_reading=lambda c: taught(c) or [])
        self.assertEqual(got[1], "かたち")
        # 日本|酒: a real suffix on a real noun -- untouched.
        got = _read(_tok("日本", "にほん", "名詞", "固有名詞", "地名"),
                    _tok("酒", "しゅ", "接尾辞", "名詞的"), _particle("を"),
                    word_reading=lambda c: taught(c) or [])
        self.assertEqual(got[1], "しゅ")
        # 積極|的に after a na-adjective's stem: a suffix, てき.
        got = _read(_tok("積極", "せっきょく", "形状詞", "一般", "*"),
                    _tok("的", "てき", "接尾辞", "形状詞的"), _particle("に"),
                    word_reading=lambda c: taught(c) or [])
        self.assertEqual(got[1], "てき")
        # And a suffix whose reading the deck already knows is left.
        got = _read(_tok("来月", "らいげつ", "名詞", "普通名詞", "副詞可能"),
                    _tok("国", "くに", "接尾辞"), _particle("へ"),
                    word_reading=lambda c: taught(c) or [])
        self.assertEqual(got[1], "くに")

    def test_nouns_alone(self) -> None:
        self.assertEqual(_read(_tok("この", "この", "連体詞", "*", "*"), _tok("間", "かん"), _particle("の"))[1], "あいだ")
        self.assertEqual(_read(_tok("懸命", "けんめい", "形状詞"), _tok("体", "たい"), _particle("を"))[1], "からだ")
        self.assertEqual(_read(_tok("米", "べい"), _particle("を"))[0], "こめ")
        # 一週|間, 日米: part of a compound, untouched.
        self.assertEqual(_read(_tok("一週", "いっしゅう"), _tok("間", "かん"), _particle("の"))[1], "かん")
        # Without a particle after, it is not known to stand alone.
        self.assertEqual(_read(_tok("この", "この", "連体詞"), _tok("間", "かん"))[1], "かん")

    def test_ima(self) -> None:
        self.assertEqual(_read(_tok("今", "こん", "接頭辞", "*", "*"), _tok("地下", "ちか"))[0], "いま")
        for period in ("世紀", "学期", "年度", "大会"):
            with self.subTest(period):
                self.assertEqual(_read(_tok("今", "こん", "接頭辞"), _tok(period, "x"))[0], "こん")

    def test_nothing_to_put_right_changes_nothing(self) -> None:
        tokens = [_tok("学校", "がっこう"), _particle("へ"), _tok("行く", "いく", "動詞"),
                  _tok("。", "。", "補助記号")]
        self.assertEqual(_read(*tokens), [t["reading"] for t in tokens])
        self.assertEqual(_read(), [])


class CounterTests(unittest.TestCase):
    """A numeral and a counter are read together: いっぽん, さんぼん,
    よっか, くじ. UniDic reads each in its citation form."""

    def _pair(self, numeral, counter, num_reading=None, ctr_reading="", pos="suffix"):
        num_reading = num_reading or read_numeral(numeral) or numeral
        got = _read(_tok(numeral, num_reading, "名詞", "数詞"), _tok(counter, ctr_reading, pos=pos))
        return got[0] + got[1] if any(c in "一二三四五六七八九十百千万何" for c in numeral) else got[1]

    def test_hon(self) -> None:
        expected = {"一": "いっぽん", "二": "にほん", "三": "さんぼん", "四": "よんほん",
                    "五": "ごほん", "六": "ろっぽん", "七": "ななほん", "八": "はっぽん",
                    "九": "きゅうほん", "十": "じゅっぽん", "百": "ひゃっぽん", "千": "せんぼん",
                    "何": "なんぼん"}
        for numeral, reading in expected.items():
            with self.subTest(numeral):
                self.assertEqual(self._pair(numeral, "本", "なん" if numeral == "何" else None, "ぽん"), reading)

    def test_fun(self) -> None:
        expected = {"一": "いっぷん", "二": "にふん", "三": "さんぷん", "四": "よんぷん",
                    "五": "ごふん", "六": "ろっぷん", "七": "ななふん", "八": "はっぷん",
                    "九": "きゅうふん", "十": "じゅっぷん", "二十": "にじゅっぷん",
                    "三十": "さんじゅっぷん", "何": "なんぷん"}
        for numeral, reading in expected.items():
            with self.subTest(numeral):
                self.assertEqual(self._pair(numeral, "分", "なん" if numeral == "何" else None, "ふん"), reading)

    def test_hai_and_hiki(self) -> None:
        self.assertEqual(self._pair("一", "杯", None, "はい"), "いっぱい")
        self.assertEqual(self._pair("三", "杯", None, "はい"), "さんばい")
        self.assertEqual(self._pair("六", "匹", None, "ひき"), "ろっぴき")
        self.assertEqual(self._pair("三", "匹", None, "ひき"), "さんびき")
        self.assertEqual(self._pair("二", "匹", None, "ひき"), "にひき")

    def test_kst_counters_geminate(self) -> None:
        cases = [("一", "回", "かい", "いっかい"), ("六", "回", "かい", "ろっかい"),
                 ("八", "回", "かい", "はっかい"), ("十", "回", "かい", "じゅっかい"),
                 ("百", "回", "かい", "ひゃっかい"), ("二", "回", "かい", "にかい"),
                 ("一", "冊", "さつ", "いっさつ"), ("六", "冊", "さつ", "ろくさつ"),
                 ("八", "冊", "さつ", "はっさつ"), ("一", "個", "こ", "いっこ"),
                 ("六", "個", "こ", "ろっこ"), ("一", "歳", "さい", "いっさい"),
                 ("十", "歳", "さい", "じゅっさい"), ("三", "階", "かい", "さんがい"),
                 ("何", "階", "かい", "なんがい"), ("三", "足", "そく", "さんぞく"),
                 ("三", "軒", "けん", "さんげん"), ("一", "週間", "しゅうかん", "いっしゅうかん")]
        for numeral, counter, base, reading in cases:
            with self.subTest(numeral + counter):
                self.assertEqual(self._pair(numeral, counter, "なん" if numeral == "何" else None, base), reading)

    def test_days(self) -> None:
        cases = {"二": "ふつか", "三": "みっか", "四": "よっか", "五": "いつか", "六": "むいか",
                 "七": "なのか", "八": "ようか", "九": "ここのか", "十": "とおか", "二十": "はつか"}
        for numeral, reading in cases.items():
            with self.subTest(numeral):
                self.assertEqual(self._pair(numeral, "日", None, "にち"), reading)
        # 11, 12, 13, 15: にち.
        self.assertEqual(self._pair("十一", "日", None, "か"), "じゅういちにち")
        self.assertEqual(self._pair("十五", "日", None, "か"), "じゅうごにち")
        # 14 split by the tokenizer: 十|四|日.
        got = _read(_tok("十", "じゅう", "名詞", "数詞"), _tok("四", "よん", "名詞", "数詞"), _tok("日", "にち"))
        self.assertEqual("".join(got), "じゅうよっか")
        # 十|二|日 is the twelfth, never ふつか.
        got = _read(_tok("十", "じゅう", "名詞", "数詞"), _tok("二", "に", "名詞", "数詞"), _tok("日", "か"))
        self.assertEqual("".join(got), "じゅうににち")

    def test_days_after_arabic_digits(self) -> None:
        # The digits carry no furigana; the 日 over them still must be right.
        for digits, reading in (("8", "か"), ("１０", "か"), ("20", "か"), ("24", "か"),
                                ("12", "にち"), ("40", "にち"), ("31", "にち")):
            with self.subTest(digits):
                self.assertEqual(self._pair(digits, "日", digits, "じつ"), reading)

    def test_counters_after_arabic_digits(self) -> None:
        for digits, counter, base, reading in (("3", "本", "ぽん", "ぼん"), ("1", "本", "ほん", "ぽん"),
                                               ("10", "分", "ふん", "ぷん"), ("2", "分", "ぷん", "ふん"),
                                               ("１", "匹", "ひき", "ぴき"), ("100", "本", "ほん", "ぽん")):
            with self.subTest(digits + counter):
                self.assertEqual(self._pair(digits, counter, digits, base), reading)

    def test_hours_months_and_people(self) -> None:
        self.assertEqual(self._pair("四", "時", None, "じ"), "よじ")
        self.assertEqual(self._pair("七", "時", None, "じ"), "しちじ")
        self.assertEqual(self._pair("九", "時", None, "じ"), "くじ")
        self.assertEqual(self._pair("四", "時間", None, "じかん"), "よじかん")
        self.assertEqual(self._pair("九", "時間", None, "じかん"), "くじかん")
        self.assertEqual(self._pair("四", "月", None, "がつ"), "しがつ")
        self.assertEqual(self._pair("七", "月", None, "がつ"), "しちがつ")
        self.assertEqual(self._pair("九", "月", None, "がつ"), "くがつ")
        self.assertEqual(self._pair("四", "人", None, "にん"), "よにん")
        self.assertEqual(self._pair("四", "年", None, "ねん"), "よねん")
        self.assertEqual(self._pair("四", "円", None, "えん"), "よえん")
        # The ones that need nothing.
        self.assertEqual(self._pair("三", "時", None, "じ"), "さんじ")
        self.assertEqual(self._pair("十", "月", None, "がつ"), "じゅうがつ")
        # 月 read つき is not the month's name.
        self.assertEqual(self._pair("四", "月", None, "つき"), "よんつき")

    def test_native_numbers(self) -> None:
        for numeral, reading in (("一", "ひと"), ("二", "ふた"), ("三", "みっ"), ("四", "よっ"),
                                 ("五", "いつ"), ("六", "むっ"), ("七", "なな"), ("八", "やっ"),
                                 ("九", "ここの")):
            with self.subTest(numeral):
                self.assertEqual(_read(_tok(numeral, "x", "名詞", "数詞"), _tok("つ", "つ", "接尾辞"))[0], reading)

    def test_a_numeral_and_counter_read_as_a_name(self) -> None:
        # UniDic reads 三本 alone as the surname みもと.
        self.assertEqual(_read(_tok("三本", "みもと", "名詞", "固有名詞")), ["さんぼん"])
        # One it read right is left: 一杯 いっぱい, 千本 せんぼん.
        self.assertEqual(_read(_tok("一杯", "いっぱい")), ["いっぱい"])
        self.assertEqual(_read(_tok("千本", "せんぼん")), ["せんぼん"])

    def test_what_is_not_a_counter_is_left(self) -> None:
        # 三分の一 is a third: さんぶんのいち, never さんぷん.
        got = _read(_tok("三", "さん", "名詞", "数詞"), _tok("分", "ぶん"), _particle("の"),
                    _tok("一", "いち", "名詞", "数詞"))
        self.assertEqual(got[:2], ["さん", "ぶん"])
        # 十分の休憩 is a ten-minute break.
        got = _read(_tok("十", "じゅう", "名詞", "数詞"), _tok("分", "ぶん"), _particle("の"),
                    _tok("休憩", "きゅうけい"))
        self.assertEqual(got[:2], ["じゅっ", "ぷん"])
        # 本 read もと is not the counter (三本木, a name).
        self.assertEqual(_read(_tok("三", "さん", "名詞", "数詞"), _tok("本", "もと"))[1], "もと")
        # A voiced counter never makes the numeral geminate.
        self.assertEqual(_read(_tok("一", "いち", "名詞", "数詞"), _tok("通", "どおり"))[0], "いち")

    def test_native_one_and_two(self) -> None:
        self.assertEqual(_read(_tok("一", "いち", "名詞", "数詞"), _tok("切れ", "きれ"))[0], "ひと")
        self.assertEqual(_read(_tok("二", "に", "名詞", "数詞"), _tok("口", "くち"))[0], "ふた")
        self.assertEqual(_read(_tok("一", "いち", "名詞", "数詞"), _tok("晩", "ばん"))[0], "ひと")
        # 一月 is January, いちがつ.
        self.assertEqual(_read(_tok("一", "いち", "名詞", "数詞"), _tok("月", "がつ"))[0], "いち")

    def test_hitotsuki_a_span(self) -> None:
        """一月 is ひとつき, "one month", where what follows measures it;
        January otherwise, and never inside 十一月."""
        ichi = lambda: _tok("一", "いち", "名詞", "数詞")
        gatsu = lambda: _tok("月", "がつ", "名詞", "普通名詞", "助数詞可能")
        verb = lambda s, lemma: {**_tok(s, s, "動詞", "一般", "*", "verb"), "lemma": lemma}
        adj = lambda s, lemma: {**_tok(s, s, "形容詞", "一般", "*", "adjective"), "lemma": lemma}
        span = ["ひと", "つき"]
        self.assertEqual(_read(ichi(), gatsu(), verb("かかり", "掛かる"))[:2], span)
        self.assertEqual(_read(ichi(), gatsu(), _particle("が"), verb("たち", "経つ"))[:2], span)
        self.assertEqual(_read(ichi(), gatsu(), _tok("前", "まえ"))[:2], span)
        self.assertEqual(_read(ichi(), gatsu(), _particle("の"), _tok("間", "あいだ"))[:2], span)
        self.assertEqual(_read(ichi(), gatsu(), _particle("ほど"))[:2], span)
        # 一月も before a verb's negative in its clause: "not for a month".
        aux = lambda s, lemma: {**_tok(s, s, "助動詞", "*", "*", "auxiliary"), "lemma": lemma}
        te = {**_tok("て", "て", "助詞", "接続助詞", "*", "particle")}
        self.assertEqual(_read(ichi(), gatsu(), _particle("も"), verb("会っ", "会う"), te,
                               verb("い", "居る"), aux("ませ", "ます"), aux("ん", "ず"))[:2], span)
        self.assertEqual(_read(ichi(), gatsu(), _particle("も"), _tok("連絡", "れんらく"), _particle("が"),
                               verb("来", "来る"), aux("ない", "ない"))[:2], span)
        # The month: a date, 一月に, and what could still be it.
        self.assertEqual(_read(ichi(), gatsu(), _particle("に"))[:2], ["いち", "がつ"])
        self.assertEqual(_read(ichi(), gatsu(), _particle("も"))[:2], ["いち", "がつ"])
        # An adjective's ない (無い) is no verb's negative: 一月も寒くない.
        self.assertEqual(_read(ichi(), gatsu(), _particle("も"), adj("寒く", "寒い"),
                               adj("ない", "無い"))[:2], ["いち", "がつ"])
        # Another month after it: 一月も二月も.
        self.assertEqual(_read(ichi(), gatsu(), _particle("も"), _tok("二", "に", "名詞", "数詞"), gatsu(),
                               _particle("も"), verb("降ら", "降る"), aux("ない", "ない"))[:2], ["いち", "がつ"])
        # A negative in the next clause is not this one's: 一月も寒かったが、
        # 雪は降らなかった is January.
        but = _tok("が", "が", "助詞", "接続助詞", "*", "particle")
        self.assertEqual(_read(ichi(), gatsu(), _particle("も"), adj("寒かっ", "寒い"), aux("た", "た"), but,
                               _tok("雪", "ゆき"), _particle("は"), verb("降ら", "降る"),
                               aux("なかっ", "ない"))[:2], ["いち", "がつ"])
        # 一月も待ったが、来なかった: the wait is the span.
        self.assertEqual(_read(ichi(), gatsu(), _particle("も"), verb("待っ", "待つ"), aux("た", "た"), but,
                               verb("来", "来る"), aux("なかっ", "ない"))[:2], span)
        # Affirmative, a time spent: 一月も勉強した, 一月も日本にいました.
        self.assertEqual(_read(ichi(), gatsu(), _particle("も"), _tok("勉強", "べんきょう"),
                               verb("し", "為る"), aux("た", "た"))[:2], span)
        self.assertEqual(_read(ichi(), gatsu(), _particle("も"), _tok("日本", "にほん"), _particle("に"),
                               verb("い", "居る"), aux("まし", "ます"), aux("た", "た"))[:2], span)
        # ... but not what the month itself does, nor a subject, an
        # adjective or a copula before the verb.
        month = ["いち", "がつ"]
        self.assertEqual(_read(ichi(), gatsu(), _particle("も"), verb("終わり", "終わる"),
                               aux("まし", "ます"), aux("た", "た"))[:2], month)
        self.assertEqual(_read(ichi(), gatsu(), _particle("も"), verb("来", "来る"), aux("ます", "ます"))[:2], month)
        self.assertEqual(_read(ichi(), gatsu(), _particle("も"), _tok("雪", "ゆき"), _particle("が"),
                               verb("降っ", "降る"), aux("た", "た"))[:2], month)
        self.assertEqual(_read(ichi(), gatsu(), _particle("も"), adj("寒い", "寒い"), _tok("日", "ひ"),
                               _particle("が"), verb("続い", "続く"))[:2], month)
        self.assertEqual(_read(ichi(), gatsu(), _particle("も"), _tok("休み", "やすみ"),
                               aux("です", "です"))[:2], month)
        self.assertEqual(_read(ichi(), gatsu(), _particle("が"), verb("過ぎ", "過ぎる"))[:2], ["いち", "がつ"])
        self.assertEqual(_read(ichi(), gatsu())[:2], ["いち", "がつ"])
        # November.
        self.assertEqual(_read(_tok("十", "じゅう", "名詞", "数詞"), ichi(), gatsu(), _tok("前", "まえ"))[1:3],
                         ["いち", "がつ"])
        # 三切れ is さんきれ: the native number stops at two.
        self.assertEqual(_read(_tok("三", "さん", "名詞", "数詞"), _tok("切れ", "きれ"))[0], "さん")

    def test_read_numeral(self) -> None:
        for numeral, reading in (("一", "いち"), ("十", "じゅう"), ("十一", "じゅういち"),
                                 ("二十", "にじゅう"), ("百", "ひゃく"), ("三百", "さんびゃく"),
                                 ("六百", "ろっぴゃく"), ("八百", "はっぴゃく"), ("千", "せん"),
                                 ("三千", "さんぜん"), ("八千", "はっせん"),
                                 ("二千二十六", "にせんにじゅうろく")):
            with self.subTest(numeral):
                self.assertEqual(read_numeral(numeral), reading)
        for not_a_number in ("何", "", "一万", "一二", "本"):
            self.assertIsNone(read_numeral(not_a_number), not_a_number)


class NumberReadingTests(unittest.TestCase):
    """Plan 177: the tokenizer reads 100 as "100", and a number is a thing
    furigana is for -- ひゃく over 100, さんびゃく over 300."""

    def test_the_numbers_the_sound_changes_in(self) -> None:
        expected = {
            "0": "ぜろ", "1": "いち", "10": "じゅう", "11": "じゅういち", "20": "にじゅう",
            "100": "ひゃく", "300": "さんびゃく", "600": "ろっぴゃく", "800": "はっぴゃく",
            "1000": "せん", "3000": "さんぜん", "8000": "はっせん", "2020": "にせんにじゅう",
            "10000": "いちまん", "11000": "いちまんせん", "30000": "さんまん", "100000": "じゅうまん",
            "1000000": "ひゃくまん", "100000000": "いちおく", "１０００": "せん",
        }
        for digits, reading in expected.items():
            with self.subTest(digits):
                self.assertEqual(read_number(digits), reading)

    def test_commas_and_decimals(self) -> None:
        self.assertEqual(read_number("1,000"), "せん")
        self.assertEqual(read_number("12,345"), "いちまんにせんさんびゃくよんじゅうご")
        self.assertEqual(read_number("3.5"), "さんてんご")
        self.assertEqual(read_number("0.05"), "れいてんぜろご")
        self.assertEqual(read_number("1,000.5"), "せんてんご")

    def test_what_is_not_a_quantity_has_no_reading(self) -> None:
        # A list, a code and a telephone number's worth of digits.
        for text in ("1,2,3", "12,34", "007", "0312345678901234567", "3.", ".5", "3.x", ""):
            with self.subTest(text):
                self.assertIsNone(read_number(text))

    def test_a_counter_changes_the_number(self) -> None:
        cases = [
            # (digits, counter, the tokenizer's reading of it) -> (numeral, counter)
            (("1", "本", "ぽん"), ("いっ", None)), (("3", "本", "ぼん"), ("さん", None)),
            (("6", "回", "かい"), ("ろっ", None)), (("6", "冊", "さつ"), ("ろく", None)),
            (("100", "回", "かい"), ("ひゃっ", None)), (("100", "円", "えん"), ("ひゃく", None)),
            (("30", "分", "ぷん"), ("さんじゅっ", None)), (("10", "歳", "さい"), ("じゅっ", None)),
            (("4", "時", "じ"), ("よ", None)), (("7", "時", "じ"), ("しち", None)),
            (("9", "時", "じ"), ("く", None)), (("14", "時", "じ"), ("じゅうよ", None)),
            (("4", "月", "がつ"), ("し", None)), (("9", "月", "がつ"), ("く", None)),
            # 7月 comes back つき from the tokenizer; the month is がつ.
            (("7", "月", "つき"), ("しち", "がつ")),
            (("1", "人", "にん"), ("ひと", "り")), (("2", "人", "にん"), ("ふた", "り")),
            (("3", "人", "にん"), ("さん", None)), (("4", "人", "にん"), ("よ", None)),
            (("3", "つ", "つ"), ("みっ", None)), (("8", "つ", "つ"), ("やっ", None)),
            (("3", "日", "か"), ("みっ", None)), (("14", "日", "か"), ("じゅうよっ", None)),
            (("20", "日", "か"), ("はつ", None)), (("10", "日", "か"), ("とお", None)),
            (("12", "日", "にち"), ("じゅうに", None)), (("1", "日", "にち"), ("いち", None)),
            (("3", "日間", "かかん"), ("みっ", None)), (("11", "日間", "にちかん"), ("じゅういち", None)),
        ]
        for (digits, counter, reading), expected in cases:
            with self.subTest(digits + counter):
                self.assertEqual(numeral_furigana(digits, counter, reading, "suffix"), expected)

    def test_the_first_of_the_month_is_told_by_the_month_before_it(self) -> None:
        self.assertEqual(numeral_furigana("1", "日", "にち", "suffix", before="月"), ("つい", "たち"))
        self.assertEqual(numeral_furigana("1", "日", "にち", "suffix", before="毎"), ("いち", None))

    def test_a_number_alone_or_with_a_counter_this_does_not_know(self) -> None:
        self.assertEqual(numeral_furigana("100"), ("ひゃく", None))
        self.assertEqual(numeral_furigana("3.5", "倍", "ばい", "suffix"), ("さんてんご", None))
        self.assertEqual(numeral_furigana("007", "号", "ごう", "suffix"), (None, None))


@NEEDS_TOKENIZER
class NumberFuriganaTests(unittest.TestCase):
    """The same, through the tokenizer: what the learner sees over a number."""

    CASES = {
        "100円です。": "100[ひゃく]円[えん]",
        "300円": "300[さんびゃく]円[えん]",
        "1000人": "1000[せん]人[にん]",
        "１０００円": "１０００[せん]円[えん]",
        "1,000円": "1,000[せん]円[えん]",
        "3.5倍": "3.5[さんてんご] 倍[ばい]",
        "2020年": "2020[にせんにじゅう]年[ねん]",
        "100万円": "100[ひゃく] 万[まん] 円[えん]",
        # A counter and its number are one word, and keep their euphony.
        "1本": "1[いっ]本[ぽん]",
        "3本": "3[さん]本[ぼん]",
        "6回": "6[ろっ]回[かい]",
        "30分": "30[さんじゅっ]分[ぷん]",
        "3日": "3[みっ]日[か]",
        "3日間": "3[みっ]日[か]間[かん]",
        "20日": "20[はつ]日[か]",
        "3月1日": "3[さん]月[がつ] 1[つい]日[たち]",
        "7月": "7[しち]月[がつ]",
        "4時": "4[よ]時[じ]",
        "10時30分": "10[じゅう]時[じ] 30[さんじゅっ]分[ぷん]",
        "1人で行く": "1[ひと]人[り] 行[い]",
        "3人": "3[さん]人[にん]",
        "第3課": "第[だい] 3[さん]課[か]",
        "1か月": "1[いっ] 月[げつ]",
        # Kanji numerals were always read by the tokenizer.
        "三百円": "三[さん]百[びゃく] 円[えん]",
    }

    def test_numbers_carry_furigana(self) -> None:
        for sentence, expected in self.CASES.items():
            with self.subTest(sentence):
                self.assertEqual(_ruby(sentence), expected)

    def test_a_native_counter_is_set_over_the_number_alone(self) -> None:
        # 3つ: みっ over the 3, and つ is kana.
        self.assertEqual(_ruby("りんごが3つある。"), "3[みっ]")
        self.assertEqual(_ruby("りんごを1つください。"), "1[ひと]")

    def test_what_is_not_a_quantity_stays_bare(self) -> None:
        for sentence in ("2024/10/04", "10:30", "3-5人", "5G", "MP3", "A4", "電話は0312345678"):
            with self.subTest(sentence):
                digits = [p for p in align_sentence(sentence)
                          if p.get("reading") and any(c.isdigit() for c in p["text"])]
                self.assertEqual(digits, [])
        # ...where a unit after a figure makes it one (plan 272): 100m走 is
        # ひゃくメートル走, 600W ろっぴゃくワット.
        for sentence, reading in (("100m走", "ひゃく"), ("600Wで加熱", "ろっぴゃく")):
            with self.subTest(sentence):
                self.assertIn(reading, [p.get("reading") for p in align_sentence(sentence)])

    def test_the_parts_still_spell_the_sentence(self) -> None:
        for sentence in self.CASES:
            with self.subTest(sentence):
                self.assertEqual("".join(p["text"] for p in align_sentence(sentence)), sentence)


@NEEDS_TOKENIZER
class SentenceReadingTests(unittest.TestCase):
    """Whole sentences through the real tokenizer: what the learner sees."""

    CASES = {
        # The screenshot's two sentences.
        "お母さんに口答えしてはいけませんよ。": "母[かあ] 口[くち]答[ごた]",
        "彼は毎年軽井沢へ行く。": "彼[かれ] 毎[まい]年[とし] 軽[かる]井[い]沢[ざわ] 行[い]",
        # Spelled, not pronounced.
        "この魚はとても大きいです。": "魚[さかな] 大[おお]",
        "この道は工事中なので、通れません。": "道[みち] 工[こう]事[じ] 中[ちゅう] 通[とお]",
        "気温が下がると道路が凍る。": "気[き]温[おん] 下[さ] 道[どう]路[ろ] 凍[こお]",
        "残業が続きそうだ。": "残[ざん]業[ぎょう] 続[つづ]",
        "十日に会いましょう。": "十[とお] 日[か] 会[あ]",
        # The family.
        "お父さんとお兄さんとお姉さん": "父[とう] 兄[にい] 姉[ねえ]",
        "母は元気です。": "母[はは] 元[げん]気[き]",
        # Counters.
        "水を一本ください。": "水[みず] 一[いっ] 本[ぽん]",
        "花を三本ずつ買いました。": "花[はな] 三[さん] 本[ぼん] 買[か]",
        "駅までは歩いて三十分かかる。": "駅[えき] 歩[ある] 三[さん]十[じゅっ] 分[ぷん]",
        "学校は九時からです。": "学[がっ]校[こう] 九[く] 時[じ]",
        "四月四日に四人で来た。": "四[し] 月[がつ] 四[よっ] 日[か] 四[よ] 人[にん] 来[き]",
        "りんごが八つある。": "八[やっ]",
        # 何.
        "何を食べますか。": "何[なに] 食[た]",
        "これは何ですか。": "何[なん]",
        "今、何時ですか。": "今[いま] 何[なん]時[じ]",
        # Whole words.
        "明日、日本へ行きます。": "明日[あした] 日本[にほん] 行[い]",
        "日曜日は休みです。": "日[にち]曜[よう] 日[び] 休[やす]",
        "あの人は世界中を旅しています。": "人[ひと] 世[せ]界[かい] 中[じゅう] 旅[たび]",
        # (一日 and 中, "all through", never 日中 cut after a lone 一, plan 314)
        "一日中家にいた。": "一[いち] 日[にち] 中[じゅう] 家[いえ]",
        "私たちは学生です。": "私[わたし] 学[がく]生[せい]",
        "絵を描くのが好きです。": "絵[え] 描[か] 好[す]",
        "努力が実を結んだ。": "努[ど]力[りょく] 実[み] 結[むす]",
        "桜の花は４月が盛りだ。": "桜[さくら] 花[はな] ４[し]月[がつ] 盛[さか]",
        "彼はもう盛りを過ぎた。": "彼[かれ] 盛[さか] 過[す]",
        "ご飯の盛りが少ない。": "飯[はん] 盛[も] 少[すく]",
        "言うまでもない。": "言[い]",
        "一月かかりました。": "一[ひと] 月[つき]",
        "一月も会っていません。": "一[ひと] 月[つき] 会[あ]",
        "一月も寒くない。": "一[いち] 月[がつ] 寒[さむ]",
        "一月も勉強しました。": "一[ひと] 月[つき] 勉[べん]強[きょう]",
        "一月も終わりました。": "一[いち] 月[がつ] 終[お]",
        "一月に日本へ行きます。": "一[いち] 月[がつ] 日本[にほん] 行[い]",
    }

    def test_sentences(self) -> None:
        for sentence, expected in self.CASES.items():
            with self.subTest(sentence):
                self.assertEqual(_ruby(sentence), expected)

    def test_the_dictation_bank_reads_as_written(self) -> None:
        # content/listening_clips.py's kana is written by hand, line by
        # line: the one gold reading in the repo. Every line's furigana,
        # read out with the kana it sits among, must spell it -- with no
        # line let off. One was until the content audit's dictation run
        # (#334): 駅までバスで十分です, 十分 being じゅうぶん (enough) or
        # じゅっぷん (ten minutes) with nothing in the writing to say
        # which. That line counts 三十分 now, so a line the reading and
        # the writing disagree over is a defect here again rather than
        # an entry on a list.
        from content import listening_clips

        def plain(s):
            s = "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in s)
            return re.sub(r"[\s、。！？!?「」,.]", "", s)

        wrong = []
        rows = [row for level in listening_clips.BY_LEVEL.values() for row in level]
        for row in rows:
            said = "".join(p.get("reading") or p["text"] for p in align_sentence(row["jp"]))
            if plain(said) != plain(row["kana"]):
                wrong.append((row["jp"], plain(said), plain(row["kana"])))
        self.assertGreater(len(rows), 100, "the bank would pass vacuously")
        self.assertEqual(wrong, [])

    # 何 read by what follows it (plan 304): なに before one, やら, は
    # and the にも of まして, which the voice engine said and the furigana
    # did not; なん where it is なん.
    NANI = {
        "急いで出てきたので、何一つ持ってこなかった。": "なに",
        "部屋には何ひとつ残っていなかった。": "なに",
        "ホームで駅員さんが何やら話している。": "なに",
        "何やら変な音がする。": "なに",
        "何にもまして大切なのは、健康だ。": "なに",
        "旅では、何にもまして時間を守ることが大切だ。": "なに",
        "何にもまして、遅れないことが大切だ。": "なに",
        "家族は何にも代えがたい宝物だ。": "なに",
        # (and what the に is measured against, negative or not, plan 304b)
        "家族は何にも代えられない。": "なに",
        "健康は何にも替えられない宝だ。": "なに",
        "この店の味は何にも劣らない。": "なに",
        "彼の努力は何にも負けない。": "なに",
        "あの景色は何にも比べられない。": "なに",
        "駅に着いたら、何はさておき切符を買おう。": "なに",
        "何はともあれ、無事でよかった。": "なに",
        # かしら and the げ of 何気ない, which the scan found beside them.
        "毎日何かしら新しい発見がある。": "なに",
        "何気なく窓の外を見た。": "なに",
        "何気ない一言に傷ついた。": "なに",
        # The lookalikes.
        "何の気なしに言った。": "なん",
        "これは何ですか。": "なん",
        "それは何の本ですか。": "なん",
        "兄は何でも食べます。": "なん",
        "何と言いましたか。": "なん",
        "教室に学生は何人いますか。": "なん",
        "何十人も来た。": "なん",
        "冷蔵庫には何にもない。": "なん",
        "彼は何にも知らない。": "なん",
        "週末は何にもすることがない。": "なん",
        "熱があって、何にも食べられない。": "なん",
        "今さら謝っても、何にもならない。": "なん",
    }

    def test_nani_by_what_follows(self) -> None:
        for sentence, reading in self.NANI.items():
            with self.subTest(sentence):
                parts = [p for p in align_sentence(sentence) if p["text"].startswith("何")]
                self.assertEqual(len(parts), 1, parts)
                self.assertTrue(parts[0].get("reading", "").startswith(reading), parts)
        # 何人 is なんにん whole.
        self.assertIn("何[なん]人[にん]", _ruby("教室に学生は何人いますか。"))

    def test_the_breakdown_reads_nani_by_what_follows(self) -> None:
        # The rows a breakdown prints carry the same reading.
        from study.analysis import analyze_local

        for sentence, word, reading in (("急いで出てきたので、何一つ持ってこなかった。", "何", "なに"),
                                        ("ホームで駅員さんが何やら話している。", "何", "なに"),
                                        # (cut 何 + 〜にもまして's に since plan 306)
                                        ("何にもまして大切なのは、健康だ。", "何", "なに"),
                                        ("駅に着いたら、何はさておき切符を買おう。", "何", "なに"),
                                        # (one word since plan 363, and its two parts where it asks)
                                        ("毎日何かしら新しい発見がある。", "何かしら", "なにかしら"),
                                        ("何気なく窓の外を見た。", "何", "なに"),
                                        ("これは何ですか。", "何", "なん"),
                                        ("家族は何にも代えられない。", "何に", "なにに"),
                                        ("彼は何にも知らない。", "何に", "なんに")):
            with self.subTest(sentence):
                tokens = {t["surface"]: t for t in analyze_local(sentence)["tokens"]}
                self.assertEqual(tokens[word]["reading"], reading)
                self.assertEqual(tokens[word]["furigana"][0], {"text": "何", "reading": reading[:2]})

    def test_the_analyser_reads_as_spelled(self) -> None:
        # The breakdown's rows print a word's reading beside it.
        from study.analysis import analyze_local

        tokens = {t["surface"]: t for t in analyze_local("大きい通りを通った。")["tokens"]}
        self.assertEqual(tokens["大きい"]["reading"], "おおきい")
        self.assertEqual([(p["text"], p.get("reading")) for p in tokens["大きい"]["furigana"]],
                         [("大", "おお"), ("きい", None)])


class WordsUniDicReadsOtherwiseTests(unittest.TestCase):
    """Plan 333: the readings UniDic gives a word in the one shape it knows,
    where the sentence says another. Each rule on hand-made tokens (where it
    fires and where it must not), then whole sentences through the
    tokenizer, the counter-case beside each."""

    @staticmethod
    def _verb(surface, lemma):
        return {"surface": surface, "reading": surface, "pos": "verb", "lemma": lemma, "tags": ("動詞",)}

    def test_a_lone_side_beside_a_place_is_soba(self) -> None:
        gawa = _tok("側", "がわ")
        # 彼の側にいる / ずっと側にいて / 側にある
        self.assertEqual(_read(_tok("彼", "かれ", pos="pronoun"), _particle("の"), gawa, _particle("に"),
                               self._verb("いる", "居る"))[2], "そば")
        self.assertEqual(_read(_tok("ずっと", "ずっと", pos="adverb"), gawa, _particle("に"),
                               self._verb("いて", "居る"))[1], "そば")
        self.assertEqual(_read(gawa, _particle("に"), self._verb("ある", "有る"))[0], "そば")

    def test_a_side_stays_a_side(self) -> None:
        gawa = _tok("側", "がわ")
        # 会社側は, 見る側が: a noun or a verb before it
        self.assertEqual(_read(_tok("会社", "かいしゃ"), gawa, _particle("は"))[1], "がわ")
        self.assertEqual(_read(self._verb("見る", "見る"), gawa, _particle("が"))[1], "がわ")
        # こちらの側にいる, 相手の側に立つ, 私の側から見る
        self.assertEqual(_read(_tok("こちら", "こちら", pos="pronoun"), _particle("の"), gawa, _particle("に"),
                               self._verb("いる", "居る"))[2], "がわ")
        self.assertEqual(_read(_tok("相手", "あいて"), _particle("の"), gawa, _particle("に"),
                               self._verb("立つ", "立つ"))[2], "がわ")
        self.assertEqual(_read(_tok("私", "わたし", pos="pronoun"), _particle("の"), gawa, _particle("から"),
                               self._verb("見る", "見る"))[2], "がわ")
        # 私の側に責任がある: the being is an abstract subject's, a side
        self.assertEqual(_read(_tok("私", "わたし", pos="pronoun"), _particle("の"), gawa, _particle("に"),
                               _tok("責任", "せきにん"), _particle("が"), self._verb("ある", "有る"))[2], "がわ")

    def test_under_a_rule_is_moto(self) -> None:
        shita = _tok("下", "した")
        self.assertEqual(_read(_tok("法", "ほう"), _particle("の"), shita, _particle("に"))[2], "もと")
        self.assertEqual(_read(_tok("机", "つくえ"), _particle("の"), shita, _particle("に"))[2], "した")

    def test_the_day_after_tomorrow_and_the_day_before_yesterday(self) -> None:
        self.assertEqual(_read(_tok("明後日", "みょうごにち"))[0], "あさって")
        self.assertEqual(_read(_tok("一昨", "いっさく"), _tok("日", "び"))[:2], ["おとと", "い"])
        self.assertEqual(_read(_tok("一昨", "いっさく"), _tok("年", "ねん"))[:2], ["おとと", "し"])
        # 一昨々日 is another word
        self.assertEqual(_read(_tok("一昨", "いっさく"), _tok("々", ""), _tok("日", "にち"))[0], "いっさく")

    def test_at_present_and_the_inferior(self) -> None:
        self.assertEqual(_read(_tok("目下", "めした"), _particle("の"), _tok("問題", "もんだい"))[0], "もっか")
        self.assertEqual(_read(_tok("目下", "めした"), _particle("の"), _tok("人", "ひと"))[0], "めした")
        self.assertEqual(_read(_tok("目上", "めうえ"), _particle("と"), _tok("目下", "めした"))[2], "めした")

    def test_a_chill_and_the_cold_air(self) -> None:
        self.assertEqual(_read(_tok("寒気", "かんき"), _particle("が"), self._verb("する", "為る"))[0], "さむけ")
        self.assertEqual(_read(_tok("寒気", "かんき"), _particle("が"), self._verb("入る", "入る"))[0], "かんき")
        self.assertEqual(_read(_tok("寒気", "かんき"))[0], "かんき")

    def test_nobody_about_and_popular(self) -> None:
        ninki = _tok("人気", "にんき")
        no = _particle("の")
        nai = {"surface": "ない", "reading": "ない", "pos": "adjective", "lemma": "無い", "tags": ("形容詞",)}
        self.assertEqual(_read(ninki, no, nai, _tok("道", "みち"))[0], "ひとけ")
        self.assertEqual(_read(ninki, no, nai, _tok("商品", "しょうひん"))[0], "にんき")
        self.assertEqual(_read(ninki, _particle("が"), nai)[0], "にんき")

    CASES = {
        "あんなに側にいたのに": "側[そば]",
        "彼の側に座った。": "彼[かれ] 側[そば] 座[すわ]",
        "ずっと側にいて": "側[そば]",
        "お母さんの側にいる。": "母[かあ] 側[そば]",
        "電話の側に置く。": "電[でん]話[わ] 側[そば] 置[お]",
        # 立つ and つく are ambiguous (彼の側に立つ takes his side): left a side
        "窓の側に立つ。": "窓[まど] 側[がわ] 立[た]",
        "川の側を歩く。": "川[かわ] 側[そば] 歩[ある]",
        # a side
        "私の側から見ると変だ。": "私[わたし] 側[がわ] 見[み] 変[へん]",
        "会社側は否定した。": "会[かい]社[しゃ] 側[がわ] 否[ひ]定[てい]",
        "敵の側につく。": "敵[てき] 側[がわ]",
        "見る側と見られる側": "見[み] 側[がわ] 見[み] 側[がわ]",
        "道の右側を歩く。": "道[みち] 右[みぎ]側[がわ] 歩[ある]",
        "私の側にも責任がある。": "私[わたし] 側[がわ] 責[せき]任[にん]",
        "明後日会いましょう。": "明後日[あさって] 会[あ]",
        "一昨年に結婚した。": "一昨[おとと] 年[し] 結[けっ]婚[こん]",
        "一昨日は雨だった。": "一昨[おとと] 日[い] 雨[あめ]",
        "法の下に平等だ。": "法[ほう] 下[もと] 平[びょう]等[どう]",
        "机の下にある。": "机[つくえ] 下[した]",
        "目下の問題だ。": "目[もっ]下[か] 問[もん]題[だい]",
        "目上と目下の人": "目[め]上[うえ] 目[め]下[した] 人[ひと]",
        "寒気がする。": "寒[さむ]気[け]",
        "寒気団が来る。": "寒[かん]気[き] 団[だん] 来[く]",
        "人気のない道を歩く。": "人[ひと]気[け] 道[みち] 歩[ある]",
        "人気のない商品": "人[にん]気[き] 商[しょう]品[ひん]",
        "このお店は人気がある。": "店[みせ] 人[にん]気[き]",
    }

    @NEEDS_TOKENIZER
    def test_sentences(self) -> None:
        for sentence, expected in self.CASES.items():
            with self.subTest(sentence):
                self.assertEqual(_ruby(sentence), expected)

    @NEEDS_TOKENIZER
    def test_the_breakdown_prints_the_same_reading(self) -> None:
        from study.analysis import analyze_local

        for sentence, word, reading in (("あんなに側にいたのに", "側", "そば"),
                                        ("会社側は否定した。", "側", "がわ")):
            with self.subTest(sentence):
                tokens = [t for t in analyze_local(sentence)["tokens"] if t["surface"].endswith(word)]
                self.assertEqual(tokens[0]["reading"], reading)


@NEEDS_TOKENIZER
class WordsTheSentenceTellsApartTests(unittest.TestCase):
    """Plan 373: what the page printed over a line and the voice did not say.
    Each rule on a sentence it must read, beside the lookalike it must
    leave alone; the voice then says what is printed (study/spoken.py)."""

    # (the sentence, its furigana, the lookalike, its furigana)
    PAIRS = [
        ("カナダ人から来ました。", "人[じん] 来[き]",
         "その人は来ました。", "人[ひと] 来[き]"),
        ("配送会社に電話した。", "配[はい]送[そう] 会社[がいしゃ] 電[でん]話[わ]",
         "昨日会社に行った。", "昨日[きのう] 会[かい]社[しゃ] 行[い]"),
        ("二十ページを読みましょう。", "二[に]十[じゅっ] 読[よ]",
         "一ページを読みましょう。", "一[いち] 読[よ]"),
        ("１０世紀の詩だ。", "１０[じゅっ]世[せい]紀[き] 詩[し]",
         "八世紀の詩だ。", "八[はっ] 世[せい]紀[き] 詩[し]"),
        ("何発も打ち上げられた。", "何[なん] 発[ぱつ] 打[う] 上[あ]",
         "三発も打った。", "三[さん] 発[ぱつ] 打[う]"),
        ("２００戸が焼けた。", "２００[にひゃっ]戸[こ] 焼[や]",
         "３戸が焼けた。", "３[さん]戸[こ] 焼[や]"),
        ("船便で送る。", "船[ふな]便[びん] 送[おく]",
         "船で送る。", "船[ふね] 送[おく]"),
        ("もう九時十分だよ。", "九[く] 時[じ] 十[じゅっ]分[ぷん]",
         "時間は十分だよ。", "時[じ]間[かん] 十[じゅう]分[ぶん]"),
        ("駅まで十分で着く。", "駅[えき] 十[じゅっ] 分[ぷん] 着[つ]",
         "これで十分だ。", "十[じゅう]分[ぶん]"),
        ("何分ごとに来ますか。", "何[なん] 分[ぷん] 来[き]",
         "何分よろしくお願いします。", "何[なに]分[ぶん] 願[ねが]"),
        ("金の時計を買った。", "金[きん] 時計[とけい] 買[か]",
         "金の問題だ。", "金[かね] 問[もん]題[だい]"),
        ("鉛と金を量った。", "鉛[なまり] 金[きん] 量[はか]",
         "時は金なり。", "時[とき] 金[かね]"),
        ("種をまいた。", "種[たね]",
         "この種の昆虫は多い。", "種[しゅ] 昆[こん]虫[ちゅう] 多[おお]"),
        ("傘の柄が折れた。", "傘[かさ] 柄[え] 折[お]",
         "柄が派手だ。", "柄[がら] 派[は]手[で]"),
        ("オリーブの実から油が取れる。", "実[み] 油[あぶら] 取[と]",
         "実の親に会った。", "実[じつ] 親[おや] 会[あ]"),
        ("彼のほうに分がある。", "彼[かれ] 分[ぶ]",
         "君の分がある。", "君[きみ] 分[ぶん]"),
        ("三角形の角の和を求める。", "三[さん]角[かく] 形[けい] 角[かく] 和[わ] 求[もと]",
         "角を右に曲がる。", "角[かど] 右[みぎ] 曲[ま]"),
        ("高い値をつけた。", "高[たか] 値[ね]",
         "xの値を求める。", "値[あたい] 求[もと]"),
        ("もっと分別があってもいい年だ。", "分[ふん]別[べつ] 年[とし]",
         "ごみの分別をする。", "分[ぶん]別[べつ]"),
        ("先頭を行く人が止まった。", "先[せん]頭[とう] 行[い] 人[ひと] 止[と]",
         "注文を行う人が多い。", "注[ちゅう]文[もん] 行[おこな] 人[ひと] 多[おお]"),
        ("一日中雨だった。", "一[いち] 日[にち] 中[じゅう] 雨[あめ]",
         "二、三日中に連絡します。", "二[に] 三[さん] 日[にち] 中[ちゅう] 連[れん]絡[らく]"),
        ("一度家に帰る。", "一[いち] 度[ど] 家[いえ] 帰[かえ]",
         "画家になる。", "画[が]家[か]"),
        ("セーヌ川が流れる。", "川[がわ] 流[なが]",
         "この川が流れる。", "川[かわ] 流[なが]"),
        ("お札の枚数を数える。", "札[さつ] 枚[まい]数[すう] 数[かぞ]",
         "神社でお札をもらう。", "神[じん]社[じゃ] 札[ふだ]"),
        ("辛い物を食べる。", "辛[から] 物[もの] 食[た]",
         "辛い別れだった。", "辛[つら] 別[わか]"),
        ("門を潜る。", "門[もん] 潜[くぐ]",
         "海に潜る。", "海[うみ] 潜[もぐ]"),
        ("祖父の腕時計だ。", "祖[そ]父[ふ] 腕[うで] 時計[どけい]",
         "祖父の時計だ。", "祖[そ]父[ふ] 時計[とけい]"),
        ("水道管が割れた。", "水[すい] 道[どう]管[かん] 割[わ]",
         "水を飲む。", "水[みず] 飲[の]"),
        ("彼は無愛想だ。", "彼[かれ] 無[ぶ] 愛[あい]想[そう]",
         "彼は愛想がない。", "彼[かれ] 愛[あい]想[そ]"),
        ("朝食前に走る。", "朝[ちょう] 食[しょく]前[まえ] 走[はし]",
         "朝の前に走る。", "朝[あさ] 前[まえ] 走[はし]"),
        ("千羽鶴を折った。", "千[せん]羽[ば] 鶴[づる] 折[お]",
         "鶴を折った。", "鶴[つる] 折[お]"),
        ("彼は人付き合いが苦手だ。", "彼[かれ] 人[ひと] 付[づ] 合[あ] 苦[にが]手[て]",
         "気持ちを付き合わせる。", "気[き]持[も] 付[つ] 合[あ]"),
        ("緩い坂だ。", "緩[ゆる] 坂[さか]",
         "緩やかな坂だ。", "緩[ゆる] 坂[さか]"),
        ("番号を書き留める。", "番[ばん]号[ごう] 書[か] 留[と]",
         "門で引き留める。", "門[もん] 引[ひ] 留[と]"),
        ("一日千秋の思いだ。", "一[いち] 日[じつ] 千[せん]秋[しゅう] 思[おも]",
         "千秋さんに会う。", "千[ち]秋[あき] 会[あ]"),
        ("この種の種をまく。", "種[しゅ] 種[たね]",
         "人気のない道だ。", "人[ひと]気[け] 道[みち]"),
        ("線を１本引きなさい。", "線[せん] １[いっ]本[ぽん] 引[ひ]",
         "本引きという遊びがある。", "本[ほん]引[び] 遊[あそ]"),
        ("大きな鉢に入れる。", "大[おお] 鉢[はち] 入[い]",
         "金魚鉢に入れる。", "金[きん]魚[ぎょ] 鉢[ばち] 入[い]"),
        ("上手を行く。", "上[うわ]手[て] 行[い]",
         "上手に話す。", "上[じょう]手[ず] 話[はな]"),
        ("堀部長に聞く。", "堀[ほり]部[ぶ] 長[ちょう] 聞[き]",
         "阿部さんに聞く。", "阿[あ]部[べ] 聞[き]"),
        ("部屋の模様替えをする。", "部屋[へや] 模[も]様[よう] 替[が]",
         "着替えをする。", "着[き]替[が]"),
        ("私がいない間も続けて。", "私[わたし] 間[あいだ] 続[つづ]",
         "知らない間に終わった。", "知[し] 間[あいだ] 終[お]"),
        ("彼は無作法だ。", "彼[かれ] 無[ぶ] 作[さ]法[ほう]",
         "彼は無気力だ。", "彼[かれ] 無[む] 気[き]力[りょく]"),
        ("私は不器用だ。", "私[わたし] 不[ぶ] 器[き]用[よう]",
         "それは不公平だ。", "不[ふ] 公[こう]平[へい]"),
        ("バス会社に聞く。", "会社[がいしゃ] 聞[き]",
         "バスの会社に聞く。", "会[かい]社[しゃ] 聞[き]"),
        ("電車で立ち通した。", "電[でん]車[しゃ] 立[た] 通[とお]",
         "電車で立ち通しだ。", "電[でん]車[しゃ] 立[た] 通[どお]"),
        ("Ａ４判の紙だ。", "４[よん] 判[ばん] 紙[かみ]",
         "新しい判だ。", "新[あたら] 判[はん]"),
        ("五・七・五で作る。", "五[ご] 七[しち] 五[ご] 作[つく]",
         "二・三・七を選ぶ。", "二[に] 三[さん] 七[なな] 選[えら]"),
        ("年に五分の利息がつく。", "年[ねん] 五[ご] 分[ぶ] 利[り]息[そく]",
         "五分の遅れだ。", "五[ご] 分[ふん] 遅[おく]"),
        ("預けると年に五回届く。", "預[あず] 年[ねん] 五[ご] 回[かい] 届[とど]",
         "話すと年に見えない。", "話[はな] 年[とし] 見[み]"),
        ("4時の間です。", "4[よ]時[じ] 間[あいだ]",
         "時の間に消えた。", "時[とき] 間[ま] 消[き]"),
        ("その後どこで会ったの。", "後[ご] 会[あ]",
         "その後で会った。", "後[あと] 会[あ]"),
        ("お家に帰る。", "家[うち] 帰[かえ]",
         "お家騒動が起きた。", "家[いえ] 騒[そう]動[どう] 起[お]"),
        ("痛いので、明日耳鼻科に行きます。", "痛[いた] 明日[あした] 耳[じ]鼻[び] 科[か] 行[い]",
         "明日行きます。", "明日[あした] 行[い]"),
        ("要点を箇条書きにする。", "要[よう]点[てん] 箇[か]条[じょう] 書[が]",
         "手紙を書き始める。", "手[て]紙[がみ] 書[か] 始[はじ]"),
    ]

    def test_each_word_is_read_as_its_sentence_means_it(self) -> None:
        for sentence, furigana, lookalike, left in self.PAIRS:
            with self.subTest(sentence):
                self.assertEqual(_ruby(sentence), furigana)
                self.assertEqual(_ruby(lookalike), left)

    def test_a_word_the_dictionary_files_under_another_spelling_keeps_its_own(self) -> None:
        # JMdict's 奴等 is めら alone, since やつら is under 奴ら.
        self.assertEqual(_ruby("俺を奴等と一緒にするな。"), "俺[おれ] 奴[やつ] 等[ら] 一[いっ]緒[しょ]")
        # ...where あんないしょ is another word's, 案内書.
        self.assertEqual(_ruby("案内所はどこですか。"), "案[あん]内[ない] 所[じょ]")

    def test_a_compounds_reading_is_shared_out_among_its_words(self) -> None:
        # 水 + 道管, 朝 + 食 + 前: each kanji on a reading of its own.
        self.assertEqual(rc._shared_out("すいどうかん", ["水", "道管"], ["みず", "どうかん"]), ["すい", "どうかん"])
        self.assertEqual(rc._shared_out("ちょうしょくまえ", ["朝", "食", "前"], ["あさ", "しょく", "ぜん"]),
                         ["ちょう", "しょく", "まえ"])
        self.assertEqual(rc._shared_out("さきおととい", ["一昨", "昨日"], ["いっさく", "きのう"]), ["さき", "おととい"])


class AlignEdgeTests(unittest.TestCase):
    """align() is given readings from many places; none of them may make
    it print a wrong one."""

    def test_a_reading_holding_a_kanji_is_no_reading(self) -> None:
        # An unknown word the tokenizer echoes back: 軽鴨 over 軽鴨 would
        # teach nothing, and dividing it as if it were kana is worse.
        self.assertEqual(align_deck("軽鴨", "軽鴨"), [{"text": "軽鴨"}])
        self.assertEqual(align_deck("軽鴨です", "かる鴨です"), [{"text": "軽鴨です"}])

    def test_kana_only_text_has_no_furigana(self) -> None:
        self.assertEqual(align_deck("ひらがな", "ひらがな"), [{"text": "ひらがな"}])
        self.assertEqual(align_deck("カタカナ", "かたかな"), [{"text": "カタカナ"}])

    def test_no_reading(self) -> None:
        self.assertEqual(align_deck("学校", ""), [{"text": "学校"}])
        self.assertEqual(align_deck("", "がっこう"), [])

    def test_the_parts_always_spell_the_text(self) -> None:
        cases = [("食べる", "たべる"), ("食べる", "たべた"), ("お母さん", "おかあさん"),
                 ("時々", "ときどき"), ("取り扱い", "とりあつかい"), ("今朝", "けさ"),
                 ("大人", "おとな"), ("五つ", "いつつ"), ("日本", "にほん"),
                 ("見る", "みる"), ("一人々々", "ひとりひとり"), ("ＡＢＣ", "えーびーしー"),
                 ("学校へ行く", "がっこうへいく"), ("行く", "")]
        for text, reading in cases:
            with self.subTest(text):
                parts = align_deck(text, reading)
                self.assertEqual("".join(p["text"] for p in parts), text)
                for p in parts:
                    if p.get("reading"):
                        self.assertTrue(_KANJI.search(p["text"]), p)
                        self.assertTrue(_KANA.match(p["reading"]), p)

    def test_okurigana_is_never_read_twice(self) -> None:
        # べる over 食べる's べる would print the kana twice.
        parts = align_deck("食べる", "たべる")
        self.assertEqual([(p["text"], p.get("reading")) for p in parts], [("食", "た"), ("べる", None)])

    def test_iteration_mark(self) -> None:
        self.assertEqual([(p["text"], p.get("reading")) for p in align_deck("人々", "ひとびと")],
                         [("人", "ひと"), ("々", "びと")])


@NEEDS_TOKENIZER
class HeadwordExampleTests(unittest.TestCase):
    """A dictionary entry's examples read its headword as the entry does."""

    def _annotate(self, sentence, kanji, kana):
        from content.vocab_extras import _annotate_sentence

        return _annotate_sentence(sentence, kanji, kana)

    def _rubies(self, parts):
        return [(p["text"], p["reading"], p["highlight"]) for p in parts if p.get("reading")]

    def test_the_entrys_reading_wins_over_its_headword(self) -> None:
        parts = self._annotate("お母さんに口答えしてはいけませんよ。", "お母さん", "おかあさん")
        self.assertIn(("母", "かあ", True), self._rubies(parts))

    def test_the_same_kanji_inside_an_honorific_is_not_the_entry(self) -> None:
        # The entry 母 (はは) does not make お母さん's 母 はは.
        parts = self._annotate("母はお母さんではない。", "母", "はは")
        self.assertEqual(self._rubies(parts)[:2], [("母", "はは", True), ("母", "かあ", False)])

    def test_a_reading_the_tokenizer_agrees_with_is_kept(self) -> None:
        # 毎月 is まいげつ or まいつき; the tokenizer's is one of them.
        parts = self._annotate("毎月一回行く。", "毎月", "まいげつ/まいつき")
        self.assertEqual(self._rubies(parts)[:2], [("毎", "まい", True), ("月", "つき", True)])
        parts = self._annotate("昨夜は雨だった。", "昨夜", "ゆうべ/さくや")
        self.assertEqual("".join(r for _t, r, _h in self._rubies(parts)[:2]), "さくや")

    def test_an_inflected_headword(self) -> None:
        parts = self._annotate("昨日は大きかった。", "大きい", "おおきい")
        self.assertIn(("大", "おお", True), self._rubies(parts))

    def test_a_words_parts_share_its_word_and_the_next_word_does_not(self) -> None:
        parts = self._annotate("彼は毎年軽井沢へ行く。", "毎年", "まいとし/まいねん")
        words = {p["text"]: p["word"] for p in parts if p.get("reading")}
        self.assertEqual(words["毎"], words["年"])
        self.assertEqual(words["軽"], words["井"])
        self.assertEqual(words["井"], words["沢"])
        self.assertNotEqual(words["年"], words["軽"])
        self.assertNotEqual(words["彼"], words["毎"])


def _shipped_sentences() -> list[str]:
    """Every Japanese sentence the app ships in its content: the grammar
    catalogue's, the reading bank's, the dictation bank's and the
    comprehension seeds'."""
    here = os.path.join(os.path.dirname(__file__), "..", "content")
    found: set[str] = set()

    def walk(node):
        if isinstance(node, dict):
            for key, value in node.items():
                if key in ("jp", "ja", "sentence") and isinstance(value, str):
                    found.add(value)
                else:
                    walk(value)
        elif isinstance(node, (list, tuple)):
            for value in node:
                walk(value)

    for path in glob.glob(os.path.join(here, "grammar", "N*.json")) + glob.glob(
            os.path.join(here, "comprehension", "*.json")):
        with open(path, encoding="utf-8") as f:
            walk(json.load(f))
    from content import listening_clips, reading_sentences

    walk(reading_sentences.BY_LEVEL)
    walk(listening_clips.BY_LEVEL)
    return sorted(s for s in found if _KANJI.search(s))


@NEEDS_TOKENIZER
class ShippedSentenceTests(unittest.TestCase):
    """Every sentence the app ships, held to the shape the renderer
    relies on. A break in any of these is furigana that prints wrong."""

    @classmethod
    def setUpClass(cls) -> None:
        cls.sentences = _shipped_sentences()

    def test_there_are_sentences(self) -> None:
        self.assertGreater(len(self.sentences), 1500, "every check below would pass vacuously")

    def test_every_sentence_is_well_formed(self) -> None:
        problems = []
        for sentence in self.sentences:
            parts = align_sentence(sentence)
            if "".join(p["text"] for p in parts) != sentence:
                problems.append((sentence, "the parts do not spell the sentence"))
                continue
            last_word = -1
            for a, b in zip(parts, parts[1:]):
                if a.get("reading") is None and b.get("reading") is None:
                    problems.append((sentence, f"two bare parts side by side: {a['text']}|{b['text']}"))
            for p in parts:
                reading = p.get("reading")
                if reading is None:
                    continue
                if not _KANJI.search(p["text"]):
                    problems.append((sentence, f"a reading over kana: {p}"))
                if not _KANA.match(reading):
                    problems.append((sentence, f"a reading that is not kana: {p}"))
                if reading == p["text"]:
                    problems.append((sentence, f"a reading equal to its text: {p}"))
                if not isinstance(p.get("word"), int):
                    problems.append((sentence, f"a part that does not say its word: {p}"))
                elif p["word"] < last_word:
                    problems.append((sentence, f"a word's parts out of order: {p}"))
                else:
                    last_word = p["word"]
        self.assertEqual(problems, [])

    def test_no_reading_is_the_sound_instead_of_the_spelling(self) -> None:
        # The tokenizer's `pron` spells a long vowel as it sounds (おう
        # for 大's おお, とう for 通's とお, ず for 続's づ); a kanji's
        # reading is never that where the kanji's own readings say
        # otherwise: 大 is だい, たい or おお and never おう. Checked over
        # the kanji whose readings have a spelling the sound loses.
        sounded = {"大": "おう", "多": "おう", "通": "とう", "遠": "とう", "氷": "こう",
                   "凍": "こう", "続": "つず", "十": "とう"}
        wrong = []
        for sentence in self.sentences:
            for p in align_sentence(sentence):
                reading = p.get("reading") or ""
                if p["text"] in sounded and reading.startswith(sounded[p["text"]]):
                    wrong.append((sentence, p["text"], reading))
        self.assertEqual(wrong, [])


if __name__ == "__main__":
    unittest.main()
