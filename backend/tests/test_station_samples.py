# ── The station's samples and the tiers' met counts (plans 137, 251) ──
# The desk's station prints, on each platform, the card it will ask --
# since plan 251 each exercise is a car whose face is that card -- and
# the practice stations print, on each grade, the first things it
# teaches. Both come from /api/station/{source}/samples, and the things
# worth pinning are the ones that would print something untrue on the
# screen rather than fail:
#
#   * a sample is the stop's own content, in the order a learner meets
#     it (frequency for vocab and kanji, the catalogue for grammar, the
#     chart for kana) -- never another level's words
#   * a specimen is a card the platforms can actually ask: a vocab word
#     with a kanji (the reading platform serves no other), a grammar
#     point with a sentence and a contrast blank whose choices hold it,
#     and Construire's and Écrire's cards as their runs ask them
#   * a gloss is in the language asked for
#
# And /api/frequency/{domain}/tiers/started counts a tier's met cards
# the way /api/stats counts a level's: reviewed in any mode, once.
import random
import re

import pytest

from content import comprehension_seed, listening_clips, reading_sentences
from study import conversation
from content import frequency_data as freq
from content.grammar_points_data import GRAMMAR_POINTS_BY_LEVEL
from content.kana_data import KANA_SETS
from content.vocab_data import VOCAB_BY_LEVEL
from core.db import db_conn
from study.grammar_forms import choice_forms
from study.grammar_lesson import contrast_payload
from routes.station import station_samples
from study.grammar_ladder import build_payload
from tests.conftest import acting_as

LEVELS = ["N5", "N4", "N3", "N2", "N1"]


def _stops(client, source, lang="fr"):
    r = client.get(f"/api/station/{source}/samples?lang={lang}")
    assert r.status_code == 200
    return r.json()["stops"]


def test_every_line_answers_every_stop(client):
    assert list(_stops(client, "kana")) == list(KANA_SETS)
    for source in ("kanji", "vocab", "grammar"):
        assert list(_stops(client, source)) == LEVELS
    for source in ("kana", "kanji", "vocab", "grammar"):
        for stop in _stops(client, source).values():
            assert stop["sample"], source
            assert stop["card"]["jp"], source


def test_an_unknown_line_is_a_404_and_an_unknown_language_is_english(client):
    """A language the app does not speak reads English, never French (ADR
    0023; plan 312 moved the samples off French)."""
    assert client.get("/api/station/radicals/samples").status_code == 404
    assert _stops(client, "vocab", lang="xx") == _stops(client, "vocab", lang="en")
    assert _stops(client, "vocab", lang="xx") != _stops(client, "vocab", lang="fr")


def test_a_vocab_sample_is_the_level_s_own_words_in_frequency_order(client):
    stops = _stops(client, "vocab")
    for level in LEVELS:
        own = {e.get("kanji") or e.get("kana") for e in VOCAB_BY_LEVEL[level]}
        assert set(stops[level]["sample"]) <= own, level
    first = next(
        k for k in freq.standard_order("vocab")
        if (freq.resolve("vocab", k) or (None,))[0] == "N5"
    )
    kanji, _, kana = first.partition("::")
    assert stops["N5"]["sample"][0] == (kanji or kana)


def test_a_vocab_specimen_is_a_word_every_platform_can_ask(client):
    for level, stop in _stops(client, "vocab").items():
        card = stop["card"]
        entry = next(e for e in VOCAB_BY_LEVEL[level] if e.get("kanji") == card["jp"])
        assert card["reading"] == entry["kana"].split("/")[0].strip()
        assert card["meaning"]


def test_the_gloss_is_in_the_language_asked_for(client):
    fr = _stops(client, "vocab", "fr")["N5"]["card"]["meaning"]
    en = _stops(client, "vocab", "en")["N5"]["card"]["meaning"]
    assert fr and en and fr != en


def test_a_grammar_specimen_carries_its_sentence_and_its_blank(client):
    for level, stop in _stops(client, "grammar").items():
        patterns = [p["pattern"] for p in GRAMMAR_POINTS_BY_LEVEL[level]]
        assert stop["sample"] == patterns[: len(stop["sample"])]
        card = stop["card"]
        assert card["jp"] in patterns
        if "blank" in card:
            assert card["sentence"]
            assert len(card["blank"]["choices"]) >= 2
            assert card["blank"]["before"] or card["blank"]["after"]
            # The lesson's own rivals, so the specimen is the same on
            # every process rather than drawn with random fillers, and the
            # point last; each tile the form its rule takes in the hole, as
            # the run's are (plan 254).
            entry = next(p for p in GRAMMAR_POINTS_BY_LEVEL[level] if p["pattern"] == card["jp"])
            named = list(dict.fromkeys(r["pattern"] for r in entry.get("compare", []) if r["pattern"] != card["jp"]))
            drill = contrast_payload(level, entry, GRAMMAR_POINTS_BY_LEVEL[level], "en", random.Random(0), authored=False)
            rules = named[:3] or [drill["rules"][c] for c in drill["choices"] if drill["rules"][c] != card["jp"]][:3]
            forms = choice_forms(card["jp"], "".join(p["text"] for p in drill["fill"]), [card["jp"]] + rules,
                                 {r["pattern"]: r["en"] for r in entry.get("compare", [])})
            assert card["blank"]["choices"] == [forms[r].text for r in rules + [card["jp"]]]


def test_a_grammar_specimen_shows_construire_and_ecrire_as_their_runs_ask_them(client):
    """Plan 251: Construire's car shows the first sentence its run asks,
    the same words around the same holes, each hole holding what goes in
    it; Écrire's shows one of the point's own examples to say, from its
    translation, with the words offered for it."""
    built = written = 0
    for lang in ("fr", "en"):
        for level, stop in _stops(client, "grammar", lang).items():
            card = stop["card"]
            entry = next(p for p in GRAMMAR_POINTS_BY_LEVEL[level] if p["pattern"] == card["jp"])
            run = build_payload(level, entry, lang)
            if run is None:
                assert "build" not in card, level
            else:
                built += 1
                build = card["build"]
                assert build["tr"] == run["tr"]
                assert ["gap" in p for p in build["pieces"]] == ["gap" in p for p in run["pieces"]]
                around = [p["text"] for p in build["pieces"] if "text" in p]
                asked = ["".join(part["text"] for part in p["furigana"]) for p in run["pieces"] if "furigana" in p]
                assert around == asked, level
                assert all(p["gap"] for p in build["pieces"] if "gap" in p)
            write = card.get("write")
            if write:
                written += 1
                example = next(e for e in entry["examples"] if e["jp"] == write["model"])
                assert write["situation"] == example[lang]
                assert all(h["text"] for h in write["helpers"])
    assert built and written


def test_a_kana_specimen_is_the_set_s_first_kana(client):
    for slug, stop in _stops(client, "kana").items():
        assert stop["card"] == {"jp": KANA_SETS[slug][0]["kana"], "romaji": KANA_SETS[slug][0]["romaji"]}


# ── the tiers' met counts ──
# A learner of their own: the suite's shared user carries whatever
# earlier files reviewed, and a count over every tier would read it.
LEARNER = "tiers-started-learner"


@pytest.fixture
def seeded():
    """The words at ranks 1 and 201 met (the first in two modes, still
    one card), and the word at rank 2 with a row but no review behind
    it."""
    order = freq.standard_order("vocab")
    ids = [freq.to_id("vocab", order[rank]) for rank in (0, 200, 1)]
    rows = [
        (ids[0], "vocab.flashcard.f2b", 2),
        (ids[0], "vocab.flashcard.b2f", 1),
        (ids[1], "vocab.flashcard.f2b", 1),
        (ids[2], "vocab.flashcard.f2b", 0),
    ]
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            for raw_id, mode, reviews in rows:
                full = f"{LEARNER}:{raw_id}"
                cur.execute("INSERT INTO cards(id) VALUES (%s) ON CONFLICT DO NOTHING", (full,))
                cur.execute(
                    """
                    INSERT INTO card_modes(card_id, mode, interval_days, next_review,
                                           total_reviews, correct_reviews, is_learning, learning_step)
                    VALUES (%s, %s, 1, NOW() + INTERVAL '1 day', %s, %s, FALSE, 0)
                    ON CONFLICT (card_id, mode) DO UPDATE SET total_reviews = EXCLUDED.total_reviews
                    """,
                    (full, mode, reviews, reviews),
                )
        conn.commit()
        yield
    finally:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM card_modes WHERE card_id LIKE %s", (f"{LEARNER}:%",))
            cur.execute("DELETE FROM cards WHERE id LIKE %s", (f"{LEARNER}:%",))
        conn.commit()
        conn.close()


def test_a_tier_counts_its_met_cards_once_each(client, seeded):
    with acting_as(LEARNER):
        body = client.get("/api/frequency/vocab/tiers/started?tier_size=200").json()
    assert body["started"] == {"1": 1, "2": 1}


def test_another_size_regroups_the_same_cards(client, seeded):
    with acting_as(LEARNER):
        body = client.get("/api/frequency/vocab/tiers/started?tier_size=500").json()
    assert body["started"] == {"1": 2}


def test_the_jmdict_pool_answers_no_figures(client, seeded):
    with acting_as(LEARNER):
        body = client.get("/api/frequency/vocab_jmdict/tiers/started").json()
    assert body["started"] == {}


def test_a_learner_with_nothing_met_answers_an_empty_map(client):
    with acting_as("tiers-started-nobody"):
        assert client.get("/api/frequency/kanji/tiers/started").json()["started"] == {}


# ── the tiers' samples (plan 183) ──
# The desk's vocabulary sources offer a started tier again with the
# first words it teaches: the tier's own, in rank order, as the page
# writes them.
def _written(key):
    kanji, _, kana = key.partition("::")
    return kanji or kana.split("/")[0].strip()


def test_a_tier_samples_its_own_first_words_in_rank_order(client):
    order = freq.standard_order("vocab")
    for size in (200, 500):
        tiers = client.get(f"/api/frequency/vocab/tiers?tier_size={size}").json()["tiers"]
        for tier in (tiers[0], tiers[1], tiers[-1]):
            first = tier["start_rank"] - 1
            assert tier["sample"] == [_written(k) for k in order[first:first + 6]]


def test_the_jmdict_pool_carries_no_sample(client):
    tiers = client.get("/api/frequency/vocab_jmdict/tiers").json()["tiers"]
    assert tiers and all("sample" not in t for t in tiers)


# ── The practice platforms' samples (plan 159) ──
# The practice stations filled on the desk print, per grade, the bank's
# first item as the platform's specimen, the grammar the bank is written
# around and the bank's size. What is pinned is what would print
# something untrue: a size that is not the bank's, a specimen that is
# not what the run serves first, a question in the wrong language, an
# exam item whose word is not in its sentence.
PRACTICE = ("reading", "translation", "comprehension", "dictation", "composition", "conversation", "speaking", "exam")
KANA_ONLY = re.compile(r"^[ぁ-ゟ゠-ヿー]+$")


def test_every_practice_platform_answers_every_grade(client):
    for source in PRACTICE:
        assert list(_stops(client, source)) == LEVELS, source
    for source in PRACTICE[:-1]:
        for level, stop in _stops(client, source).items():
            assert stop["sample"] and stop["card"], (source, level)
            assert stop["size"] > 0, (source, level)


def test_the_sizes_are_the_banks(client):
    for source in ("reading", "translation"):
        for level, stop in _stops(client, source).items():
            assert stop["size"] == len(reading_sentences.BY_LEVEL[level])
    for level, stop in _stops(client, "dictation").items():
        assert stop["size"] == len(listening_clips.BY_LEVEL[level])
        assert stop["points"] == []
    for level, stop in _stops(client, "composition").items():
        patterns = [p["pattern"] for p in GRAMMAR_POINTS_BY_LEVEL[level]]
        assert stop["size"] == len(patterns)
        assert stop["points"] == patterns
        assert stop["sample"] == patterns[:6]
    seeds = comprehension_seed.by_level()
    for level, stop in _stops(client, "comprehension").items():
        assert stop["size"] == len(seeds[level][0]["questions"])
        assert stop["sample"] == [s["title"] for s in seeds[level]]


def test_the_reading_card_is_the_bank_s_first_sentence(client):
    for source in ("reading", "translation"):
        for level, stop in _stops(client, source).items():
            first = reading_sentences.BY_LEVEL[level][0]
            # In the reader's language (plan 192: the bank holds every
            # sentence in English and French).
            assert stop["card"] == {
                "jp": first["jp"], "en": first["en"], "grammar": first["grammar"],
                "translation": first["fr"], "translation_lang": "fr",
            }
            assert stop["sample"] == [first["jp"]]
            # The bank's points, each once, in the bank's order.
            points = [row["grammar"] for row in reading_sentences.BY_LEVEL[level]]
            assert stop["points"] == list(dict.fromkeys(points))
        for level, stop in _stops(client, source, "en").items():
            first = reading_sentences.BY_LEVEL[level][0]
            assert (stop["card"]["translation"], stop["card"]["translation_lang"]) == (first["en"], "en")


def test_a_comprehension_card_is_the_first_seed_s_opening_and_first_question(client):
    seeds = comprehension_seed.by_level()
    for level, stop in _stops(client, "comprehension").items():
        card, first = stop["card"], seeds[level][0]
        assert card["title"] == first["title"]
        assert first["text"].startswith(card["text"])
        # Cut at the end of the third sentence, after a closing quote.
        assert re.search(r"。[」』）)]*$", card["text"]) and card["text"].count("。") == 3
        assert len(card["options"]) == 4


def test_comprehension_asks_in_the_language_asked_for(client):
    fr = _stops(client, "comprehension", "fr")
    en = _stops(client, "comprehension", "en")
    for level in LEVELS:
        question = comprehension_seed.by_level()[level][0]["questions"][0]
        assert fr[level]["card"]["question"] == question["question"]["fr"]
        assert en[level]["card"]["question"] == question["question"]["en"]
        assert fr[level]["card"]["options"] == question["options"]["fr"]
        assert fr[level]["card"]["options"] != en[level]["card"]["options"]
        # The Japanese is the same whatever the language.
        assert fr[level]["card"]["text"] == en[level]["card"]["text"]


def test_a_composition_card_is_the_catalogue_s_first_point_glossed(client):
    fr = _stops(client, "composition", "fr")["N5"]["card"]
    en = _stops(client, "composition", "en")["N5"]["card"]
    assert fr["jp"] == en["jp"] == GRAMMAR_POINTS_BY_LEVEL["N5"][0]["pattern"]
    assert fr["meaning"] and en["meaning"] and fr["meaning"] != en["meaning"]


def test_a_dictation_card_is_the_level_s_first_clip(client):
    for level, stop in _stops(client, "dictation").items():
        assert stop["card"] == {"jp": listening_clips.BY_LEVEL[level][0]["jp"]}


def test_an_exam_specimen_is_drawn_from_the_grade_s_content(client):
    seeds = comprehension_seed.by_level()
    for level, stop in _stops(client, "exam").items():
        assert stop["sample"] == []
        card = stop["card"]
        # 漢字読み: the word stands in its sentence as written, with a
        # kanji to read, and the reading is kana.
        vocab = card["vocab"]
        assert vocab["word"] in vocab["sentence"]
        assert re.search(r"[一-鿿]", vocab["word"])
        assert KANA_ONLY.match(vocab["reading"]), vocab
        assert any(row["jp"] == vocab["sentence"] for row in reading_sentences.BY_LEVEL[level])
        first = reading_sentences.BY_LEVEL[level][0]
        assert card["grammar"] == {"sentence": first["jp"], "point": first["grammar"]}
        assert card["reading"]["title"] == seeds[level][0]["title"]
        assert seeds[level][0]["text"].startswith(card["reading"]["text"])
        assert card["reading"]["text"].count("。") == 2


def test_the_exam_vocab_reading_is_the_deck_s(client):
    stop = _stops(client, "exam")["N5"]["card"]["vocab"]
    entry = next(e for e in VOCAB_BY_LEVEL["N5"] if e.get("kanji") == stop["word"])
    assert stop["reading"] == entry["kana"].split("/")[0].strip()


def test_the_exam_vocab_carries_the_paper_s_four_readings(client):
    # Plan 165: the Practice gate prints the 漢字読み question whole. Its
    # four choices are the paper's own -- the reading and three of the
    # generator's near-misses -- dealt the same on every call, never
    # another of the card's accepted readings.
    first = _stops(client, "exam")
    for level, stop in first.items():
        vocab = stop["card"]["vocab"]
        options = vocab["options"]
        assert len(options) == 4 and len(set(options)) == 4, (level, options)
        assert vocab["reading"] in options
        entry = next(e for lvl in LEVELS for e in VOCAB_BY_LEVEL[lvl] if e.get("kanji") == vocab["word"])
        accepted = {r.strip() for r in entry["kana"].split("/")}
        assert accepted & set(options) == {vocab["reading"]}, (level, options)
        assert all(KANA_ONLY.match(o) for o in options), (level, options)
    station_samples.cache_clear()
    assert _stops(client, "exam") == first


def test_a_conversation_card_is_the_grade_s_first_scene(client):
    # Plan 244: 会話 is the desk gate's seventh train, and its card is
    # the scene a learner meets first at the grade -- its place, its
    # title and the line it opens on -- in the learner's language.
    fr = _stops(client, "conversation", "fr")
    en = _stops(client, "conversation", "en")
    for level in LEVELS:
        scenes = conversation.bank()[level]
        first = scenes[0]
        card = fr[level]["card"]
        assert card["opener"] == first["turns"][0]["them"]["jp"]
        assert card["place"] == {"jp": first["place"]["jp"], "name": first["place"]["fr"]}
        assert card["title"] == first["title"]["fr"]
        assert card["them"] == first["them"]["fr"]
        assert en[level]["card"]["title"] == first["title"]["en"]
        assert en[level]["card"]["opener"] == card["opener"]
        assert fr[level]["size"] == len(scenes)
        assert fr[level]["sample"] == [scene["title"]["fr"] for scene in scenes]
        assert fr[level]["points"] == []


def test_an_unknown_practice_line_is_still_a_404(client):
    assert client.get("/api/station/listening/samples").status_code == 404
    assert client.get("/api/station/exams/samples").status_code == 404


def test_a_contrast_without_a_blank_falls_to_the_next_point(monkeypatch):
    # A payload with no blank part draws no card: _grammar_line tries the
    # next point rather than raising out of its generator (a bare next()
    # there was a StopIteration, which Python turns into a RuntimeError).
    from routes import station

    level = "N5"
    points = GRAMMAR_POINTS_BY_LEVEL[level]
    real = station.contrast_payload
    # The point whose card the station draws today: the one to take away.
    drawn = station._grammar_line("en")[level]["card"]
    assert "blank" in drawn
    first = drawn["jp"]
    entry = next(p for p in points if p["pattern"] == first)

    def no_blank_first(lvl, entry, *args, **kwargs):
        payload = real(lvl, entry, *args, **kwargs)
        if payload and entry["pattern"] == first:
            payload = {**payload, "furigana": [p for p in payload["furigana"] if not p.get("blank")]}
        return payload

    monkeypatch.setattr(station, "contrast_payload", no_blank_first)
    assert station._grammar_card(level, entry, points, "en") is None
    card = station._grammar_line("en")[level]["card"]
    assert "blank" in card and card["jp"] != first
