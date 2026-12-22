# 例文 -- the course's example sentences, corrected (plan 227):
# datas/vocab/example_fixes.json, a layer over the Tatoeba sentences
# JMdict files under the deck's words (content/example_fixes.py).
import pytest

from content import example_fixes, jmdict_fr
from content.vocab_data import VOCAB_BY_LEVEL
from content.vocab_extras import get_vocab_extras
from scripts.vocab_examples import _originals, problems


@pytest.fixture(scope="module")
def originals():
    return _originals()


def test_every_correction_is_of_a_shown_sentence_and_keeps_its_words(originals):
    found = [p for orig, fix in example_fixes.fixes().items() for p in problems({"orig": orig, **fix}, originals)]
    assert not found, "\n".join(found[:40])


def _first_rewritten():
    for orig, fix in example_fixes.fixes().items():
        if fix["jp"] != orig:
            return orig, fix
    pytest.skip("no rewritten sentence yet")


def test_a_card_shows_the_corrected_sentence_and_its_french(originals):
    orig, fix = _first_rewritten()
    word = next(w for w in originals[orig]["words"] if w["shown"])
    shown = get_vocab_extras(word["kanji"], word["kana"], word["meaning"], "fr")["examples"]
    jps = [ex["jp"] for ex in shown]
    assert fix["jp"] in jps and orig not in jps
    ex = shown[jps.index(fix["jp"])]
    assert ex["en"] == fix["en"] and ex["tr"] == fix["fr"] and ex["tr_lang"] == "fr"
    # ...and the French layer answers it wherever a sentence is looked up.
    assert jmdict_fr.example(fix["jp"]) == fix["fr"]


def test_a_correction_never_reaches_a_word_its_sentence_lost():
    # A sentence filed under a pool word keeps its original there when
    # the correction no longer carries the word.
    orig = "元の文。"
    fixed = {"jp": "新しい文。", "en": "New.", "fr": "Nouveau.", "why": "test"}
    saved = example_fixes.fixes
    example_fixes.fixes = lambda: {orig: fixed}
    try:
        assert example_fixes.for_word({"jp": orig, "en": "Old."}, lambda s: False) == {"jp": orig, "en": "Old."}
        assert example_fixes.for_word({"jp": orig, "en": "Old."}, lambda s: True)["jp"] == "新しい文。"
    finally:
        example_fixes.fixes = saved


def test_every_sentence_a_card_shows_has_its_french():
    missing = []
    for level, words in VOCAB_BY_LEVEL.items():
        for w in words:
            for ex in get_vocab_extras(w.get("kanji") or "", w["kana"], w.get("meaning", ""), "fr")["examples"]:
                if ex.get("tr_lang") != "fr":
                    missing.append(f"{level} {w.get('kanji') or w['kana']}: {ex['jp']}")
    assert not missing, "\n".join(missing[:40])


# ── The sentences written where JMdict gives a word none ─────


@pytest.fixture(scope="module")
def gap_cards():
    from scripts.vocab_examples import _gap_cards
    return _gap_cards()


def test_every_written_sentence_shows_its_word_at_its_level(gap_cards):
    from scripts.vocab_examples import PER_WORD, _added_found, _taken
    entries = [{"key": key, "level": level, **ex}
               for (level, key) in gap_cards
               for ex in example_fixes.written().get(key, [])]
    found = _added_found(entries, gap_cards, _taken())
    assert not found, "\n".join(found[:40])
    stray = set(example_fixes.written()) - {key for _, key in gap_cards}
    assert not stray, f"written sentences for words JMdict now gives some: {sorted(stray)[:20]}"
    assert all(PER_WORD[0] <= len(exs) <= PER_WORD[1] for exs in example_fixes.written().values())


def test_a_word_jmdict_gives_no_sentence_shows_the_written_ones_in_french():
    written = example_fixes.written()
    if not written:
        pytest.skip("no written sentence yet")
    for level, words in VOCAB_BY_LEVEL.items():
        for w in words:
            key = f"{w.get('kanji') or ''}::{w['kana']}"
            if key in written:
                shown = get_vocab_extras(w.get("kanji") or "", w["kana"], w.get("meaning", ""), "fr")["examples"]
                assert [ex["jp"] for ex in shown] == [ex["jp"] for ex in written[key]]
                assert [ex["tr"] for ex in shown] == [ex["fr"] for ex in written[key]]
                assert jmdict_fr.example(written[key][0]["jp"]) == written[key][0]["fr"]
                return


def test_every_deck_word_shows_a_sentence(gap_cards):
    """Plan 227 wrote two for each of the 1,128 words JMdict gave none.
    Ratchet: lower the bound as words gain sentences, never raise it."""
    without = sorted(key for _, key in gap_cards if key not in example_fixes.written())
    assert len(without) == 0, without[:20]


def test_a_merged_batch_keeps_what_was_written_before(tmp_path, monkeypatch, gap_cards):
    """`merge-added` once wrote the new batch alone, over every other word's
    sentences."""
    import json

    from scripts import vocab_examples

    def entry(level, key, ex):
        return {"level": level, "key": key, **ex}

    before = example_fixes.written()
    (new, again, copied) = [pair for pair in gap_cards if len(before.get(pair[1], [])) > 1][:3]
    held = {key: exs for key, exs in before.items() if key != new[1]}
    path = tmp_path / "example_added.json"
    path.write_text("untouched", encoding="utf-8")
    monkeypatch.setattr(example_fixes, "ADDED_PATH", str(path))
    monkeypatch.setattr(example_fixes, "written", lambda: held)
    monkeypatch.setattr(vocab_examples, "_gap_cards", lambda: gap_cards)

    def merge(name, entries):
        folder = tmp_path / name
        folder.mkdir()
        (folder / "added_01.json").write_text(json.dumps({"added": entries}), encoding="utf-8")
        return vocab_examples.cmd_merge_added(str(folder))

    # Nothing to merge, or a sentence another word already has: nothing is written.
    assert merge("empty", []) == 1
    assert merge("repeat", [entry(*new, before[copied[1]][0])]) == 1
    assert path.read_text(encoding="utf-8") == "untouched"

    # A new word joins the others; a word written again takes its new sentences.
    batch = [entry(*new, ex) for ex in before[new[1]]] + [entry(*again, before[again[1]][0])]
    assert merge("batch", batch) == 0
    after = json.loads(path.read_text(encoding="utf-8"))["added"]
    assert after == {**before, again[1]: before[again[1]][:1]}


def test_a_kana_card_reads_the_senses_of_its_own_word():
    """Plan 227: six kana cards had a curated row matched to another
    word read alike -- だんだん "thank you", いくら "salted salmon roe"."""
    import re
    from content.vocab_extras import _SENSES_OF, _find_senses
    words = lambda text: set(re.findall(r"[a-z]+", text.lower())) - {"to", "of", "the", "a"}
    cards = {f"{w.get('kanji') or ''}::{w['kana']}": w for ws in VOCAB_BY_LEVEL.values() for w in ws}
    for key in _SENSES_OF:
        kanji, kana = key.split("::")
        first = "; ".join(_find_senses(kanji, kana)[0]["glossary"])
        assert words(first) & words(cards[key]["meaning"]), (key, first)
    assert "thank" not in "; ".join(_find_senses("", "だんだん")[0]["glossary"])


def test_every_sentence_a_card_shows_carries_its_word():
    """Plan 297: a card showed sentences its word is not in -- どっち's
    and そっち's in どちら and そちら, ママ's in まま, 空く's in 開く --
    which the page cannot mark. A sentence is a card's when the page
    marks the word in it."""
    missing = []
    for level, words in VOCAB_BY_LEVEL.items():
        for w in words:
            for ex in get_vocab_extras(w.get("kanji") or "", w["kana"], w.get("meaning", ""), "en")["examples"]:
                if not any(seg["highlight"] for seg in ex["segments"]):
                    missing.append(f"{level} {w.get('kanji') or ''}::{w['kana']}: {ex['jp']}")
    assert not missing, "\n".join(missing[:40])


def test_a_kana_card_keeps_its_own_word_of_a_row_two_words_share():
    """Plan 297: ママ's row held まま's entry before its own, so the card
    listed "as (it is)" and showed 「足の向くままに歩いた。」. It keeps
    its own entry, and of まま's sentences the ones plan 227 rewrote into
    ママ's."""
    extras = get_vocab_extras("", "ママ", "Mama", "en")
    assert [s["glossary"].split(";")[0] for s in extras["senses"]] == ["mom", "female proprietress (of a bar, etc.)"]
    shown = [ex["jp"] for ex in extras["examples"]]
    assert "足の向くままに歩いた。" not in shown
    assert "ママは台所で料理をしている。" in shown
    assert all(ex["sense_number"] == 1 for ex in extras["examples"])


def test_a_card_lists_the_senses_its_gloss_reaches():
    """Plan 297: 回り teaches "circumference, surroundings, circulation",
    and its row held only 回り's rotations, so 「家のまわりに花を植えた。」
    stood under no sense. It lists 周り;回り's senses first."""
    extras = get_vocab_extras("回り", "まわり", "circumference, surroundings, circulation", "en")
    glosses = {s["number"]: s["glossary"] for s in extras["senses"]}
    assert "surroundings" in glosses[2] and "rotation" in glosses.values()
    ex = next(ex for ex in extras["examples"] if ex["jp"] == "家のまわりに花を植えた。")
    assert ex["sense_number"] == 2


def test_no_card_marks_another_cards_spelling():
    """Plan 297: a card showed sentences of another card read alike, its
    word marked in the other card's kanji -- 速い under 早い, 跳べ under
    飛ぶ, 作る under 造る, 延ばし under 伸ばす. A marked kanji the card's
    spelling lacks may be a variant with no card of its own (5日 under
    五日), never the spelling of a card read alike."""
    import re
    from content.vocab_extras import _readings
    kanji_of = lambda text: set(re.findall(r"[一-鿿々]", text))
    spellings: dict[str, set] = {}
    for words in VOCAB_BY_LEVEL.values():
        for w in words:
            for reading in _readings(w["kana"]):
                spellings.setdefault(reading, set()).add(w.get("kanji") or "")
    found = []
    for level, words in VOCAB_BY_LEVEL.items():
        for w in words:
            kanji = w.get("kanji") or ""
            if not kanji:
                continue
            others = {s for r in _readings(w["kana"]) for s in spellings[r]} - {kanji, ""}
            for ex in get_vocab_extras(kanji, w["kana"], w.get("meaning", ""), "en")["examples"]:
                marked = "".join(seg["text"] for seg in ex["segments"] if seg["highlight"])
                alien = kanji_of(marked) - set(kanji)
                hit = sorted(o for o in others if alien and alien <= kanji_of(o))
                if hit:
                    found.append(f"{level} {kanji}::{w['kana']}: {marked} is {hit}'s: {ex['jp']}")
    assert not found, "\n".join(found[:40])
