"""遊び, the solo games (plan 359): what each is dealt, which levels it
is offered at, and what a game finished keeps."""
import random
import re
import uuid
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import pytest

from content import vocab_jmdict_data
from core.db import db_conn
from routes.account import delete_user_rows
from study import games
from tests.conftest import acting_as
from translations import SPOKEN

DAY = date(2026, 12, 23)
CASES = [(g, lv) for g in games.GAMES for lv in games.OFFERED[g]]


@pytest.fixture
def uid():
    u = f"games-test-{uuid.uuid4()}"
    yield u
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            delete_user_rows(cur, u)
        conn.commit()
    finally:
        conn.close()


def _today():
    return datetime.now(timezone.utc).date()


def _deal(game, level, lang="fr", met=frozenset(), seed=1, day=None):
    return games.deal(game, level, lang, set(met), random.Random(seed), day)


# ── Kana ─────────────────────────────────────────────────────────

def test_a_small_kana_takes_a_cell_of_its_own():
    assert games.cells("しゃしん") == "しやしん"
    assert games.cells("パーティー") == "ぱーていー"
    assert games.cells("がっこう") == "がつこう"


@pytest.mark.parametrize("spelt,written", [
    ("しやしん", "写真"), ("がつこう", "学校"), ("ふおーく", "フォーク"), ("ぱーていー", "パーティー"),
])
def test_cells_find_the_word_they_spell(spelt, written):
    assert games.find(spelt, "fr")["written"] == written


def test_a_word_only_the_dictionary_has_is_found_and_nonsense_is_not():
    # しゃかりき is on no card; its small kana comes back.
    found = games.find("しやかりき", "en")
    assert found and found["kana"] in ("しゃかりき", "シャカリキ")
    assert games.find("ああむか", "en") is None


def test_a_clue_is_one_short_sense():
    assert games.clue("étude, assiduité ; remise, réduction") == "étude, assiduité"
    assert games.clue("serviteur (de Dieu)") == "serviteur"
    assert games.clue("(préfixe)") is None
    assert games.clue("tofu (comme dans 冷奴)") == "tofu"
    assert games.clue("comme 冷奴") is None
    assert games.clue("x" * 60) is None


# ── The levels ───────────────────────────────────────────────────

def test_a_level_is_offered_where_the_course_fills_it():
    """The owner's rule: only the levels with enough to play with."""
    for lv in games.LEVELS:
        assert len(games.words(lv)) >= 500
        assert len(games._four(lv)) >= 120
        assert sum(1 for e in games.get_kanji(lv) if games.parts(e["kanji"])) >= 3 * games.ROUND
    for lv in games.OFFERED["cross"]:
        assert len(games.centres(lv)) >= 60
    assert len(games.centres("N4")) < 60
    # Shiritori: the words whose last kana no word of the level begins.
    for lv in games.LEVELS:
        pool = [w["cells"] for x in games.LEVELS[:games.LEVELS.index(lv) + 1] for w in games.words(x)]
        starts = {w[0] for w in pool}
        ends = [games.tail(w) for w in pool if games.tail(w) != "ん"]
        dead = sum(e not in starts for e in ends) / len(ends)
        assert (dead < 0.02) == (lv in games.OFFERED["shiritori"]), (lv, dead)


def test_the_client_offers_the_same_games_and_levels():
    text = (Path(__file__).resolve().parents[2] / "frontend/src/domain/games.js").read_text(encoding="utf-8")
    block = text[text.index("export const OFFERED"):text.index("// END OFFERED")]
    theirs = {m[1]: re.findall(r"N\d", m[2]) for m in re.finditer(r"(\w+): \[([^\]]*)\]", block)}
    assert theirs == {g: list(lv) for g, lv in games.OFFERED.items()}
    assert int(re.search(r"export const CHAIN = (\d+)", text)[1]) == games.CHAIN
    lower = re.search(r"export const LOWER = \[([^\]]*)\]", text)[1]
    assert set(re.findall(r"\w+", lower)) == games.LOWER
    offline = re.search(r"export const OFFLINE_GAMES = \[([^\]]*)\]", text)[1]
    assert re.findall(r"\w+", offline) == list(games.OFFLINE)


# ── The deals ────────────────────────────────────────────────────

@pytest.mark.parametrize("level", games.OFFERED["crossword"])
@pytest.mark.parametrize("lang", SPOKEN)
def test_a_grid_is_whole_and_every_crossing_agrees(level, lang):
    side, target = games.GRID.get(level, games.GRID_ELSE)
    for seed in range(3):
        g = _deal("crossword", level, lang, seed=seed)
        assert g["rows"] <= side and g["cols"] <= side
        assert len(g["words"]) >= target - 1
        grid, used = {}, set()
        for w in g["words"]:
            assert games.clue(w["meaning"]) == w["meaning"]
            assert w["cells"] not in used
            used.add(w["cells"])
            for n, c in enumerate(w["cells"]):
                at = (w["row"] + (0 if w["across"] else n), w["col"] + (n if w["across"] else 0))
                assert 0 <= at[0] < g["rows"] and 0 <= at[1] < g["cols"]
                assert grid.setdefault(at, c) == c
        # Every run of two cells or more is a word of the grid.
        for across in (True, False):
            for r, c in grid:
                before = (r, c - 1) if across else (r - 1, c)
                if before in grid:
                    continue
                run, at = "", (r, c)
                while at in grid:
                    run += grid[at]
                    at = (at[0], at[1] + 1) if across else (at[0] + 1, at[1])
                assert len(run) == 1 or run in used


def test_the_days_word_is_everyones_and_moves_on():
    for lv in games.LEVELS:
        assert _deal("mystery", lv, day=DAY, seed=1) == _deal("mystery", lv, day=DAY, seed=2)
        month = [games.of_the_day(lv, DAY + timedelta(days=n))["id"] for n in range(60)]
        assert len(set(month)) == 60
        assert all(len(games.of_the_day(lv, DAY + timedelta(days=n))["cells"]) == 4 for n in range(60))


@pytest.mark.parametrize("level", games.OFFERED["karuta"])
@pytest.mark.parametrize("lang", SPOKEN)
def test_no_two_cards_can_be_taken_for_one_another(level, lang):
    for seed in range(5):
        k = _deal("karuta", level, lang, seed=seed)
        assert len(k["cards"]) == games.LAID and len(set(k["said"])) == games.SAID
        assert len({c["cells"] for c in k["cards"]}) == games.LAID
        heads = [h for c in k["cards"] for h in {h.strip().lower() for h in c["meaning"].split(",")}]
        assert len(heads) == len(set(heads))


@pytest.mark.parametrize("level", games.OFFERED["karuta"])
def test_every_card_can_be_said(level):
    from study.word_tts import speakable
    assert all(speakable(c["kana"]) for c in _deal("karuta", level)["cards"])


@pytest.mark.parametrize("level", games.OFFERED["shiritori"])
def test_the_app_never_ends_the_chain(level):
    s = _deal("shiritori", level)
    assert all(games.tail(w["cells"]) != "ん" for w in s["words"])
    starts = [w["cells"][0] for w in s["words"]]
    assert starts.count(s["start"]) >= 10 and s["goal"] == games.CHAIN


@pytest.mark.parametrize("level", games.OFFERED["pieces"])
def test_a_wrong_piece_is_none_of_the_kanjis(level):
    p = _deal("pieces", level)
    assert len(p["kanji"]) == games.ROUND
    for k in p["kanji"]:
        assert k["meaning"] and k["readings"]
        right, wrong = {x["name"] for x in k["parts"]}, {x["name"] for x in k["wrong"]}
        assert len(k["parts"]) in (2, 3) and len(right) + len(wrong) == games.TRAY and not right & wrong


def test_a_kanjis_parts_are_all_its_strokes():
    from study.glyph_tour import strokes
    for lv in games.LEVELS:
        for e in games.get_kanji(lv)[:120]:
            made = games.parts(e["kanji"])
            if made:
                assert sorted(s for _, p in made for s in p) == sorted(strokes(e["kanji"]))
    # Drawn whole, and split round another part.
    assert games.parts("人") is None and games.parts("国") is None


@pytest.mark.parametrize("level", games.OFFERED["cross"])
def test_only_the_centre_makes_all_four(level):
    taught = {w["written"] for lv in games.LEVELS for w in games.words(lv)}
    for seed in range(3):
        c = _deal("cross", level, seed=seed)
        assert len(c["crosses"]) == games.ROUND
        for x in c["crosses"]:
            a, b, d, e = x["around"]
            assert [w["written"] for w in x["words"]] == [a + x["centre"], b + x["centre"], x["centre"] + d, x["centre"] + e]
            assert len({x["centre"], *x["wrong"]}) == games.TRAY
            for w in x["wrong"]:
                four = [a + w, b + w, w + d, w + e]
                assert not all(f in taught or vocab_jmdict_data.has_form(f) for f in four)


def test_a_learner_plays_on_the_words_they_have_met():
    own = {w["id"] for w in games.words("N5")[200:300]}
    spelt = {w["cells"] for w in games.words("N5")[200:300]}
    assert {w["cells"] for w in _deal("crossword", "N5", met=own)["words"]} <= spelt
    # Too few: the level's.
    few = set(list(own)[:10])
    assert not {w["cells"] for w in _deal("crossword", "N5", met=few)["words"]} <= spelt


# ── The routes ───────────────────────────────────────────────────

@pytest.mark.parametrize("game,level", CASES)
def test_every_offered_game_is_dealt(client, uid, game, level):
    with acting_as(uid):
        assert client.get(f"/api/games/{game}/{level}", params={"lang": "fr"}).status_code == 200


def test_a_level_not_offered_is_no_game(client, uid):
    with acting_as(uid):
        assert client.get("/api/games/cross/N5").status_code == 404
        assert client.post("/api/games/shiritori/N5/done", json={"score": 3}).status_code == 404
        assert client.get("/api/games/mystery/N5", params={"day": "2020-01-01"}).status_code == 422


def test_a_card_set_aside_is_not_a_word_met(client, uid):
    from routes.games import _met
    conn = db_conn()
    kept, aside = [w["id"] for w in games.words("N5")[:2]]
    try:
        with conn.cursor() as cur:
            for raw in (kept, aside):
                cur.execute("INSERT INTO cards(id) VALUES (%s) ON CONFLICT DO NOTHING", (f"{uid}:{raw}",))
                cur.execute("INSERT INTO card_modes(card_id, mode, total_reviews) VALUES (%s, 'vocab.flashcard.f2b', 1)", (f"{uid}:{raw}",))
        conn.commit()
    finally:
        conn.close()
    with acting_as(uid):
        client.post("/api/cards/set-aside", json={"cardId": aside})
    assert _met(uid, "crossword", "N5") == {kept}


def test_a_record_is_the_best_and_a_miss_is_none(client, uid):
    def done(game, score, level="N5", **more):
        r = client.post(f"/api/games/{game}/{level}/done", json={"score": score, **more})
        assert r.status_code == 200, r.text
        return r.json()
    with acting_as(uid):
        assert done("karuta", 900) == {"best": 900, "record": False}
        assert done("karuta", 700) == {"best": 900, "record": False}
        assert done("karuta", 1000) == {"best": 1000, "record": True}
        # A grid is best at its quickest; a word not found is no best.
        done("crossword", 200)
        assert done("crossword", 150) == {"best": 150, "record": True}
        assert done("mystery", 0) == {"best": None, "record": False}
        assert done("mystery", 4) == {"best": 4, "record": False}
        assert client.post("/api/games/karuta/N5/done", json={"score": 9999}).status_code == 422
        records = client.get("/api/games").json()["records"]
    assert records["karuta"]["N5"] == {"best": 1000, "plays": 3}
    assert records["mystery"]["N5"]["best"] == 4


def test_the_days_word_counts_once(client, uid):
    day = _today().isoformat()
    with acting_as(uid):
        client.post("/api/games/mystery/N4/done", json={"score": 5, "day": day})
        client.post("/api/games/mystery/N4/done", json={"score": 1, "day": day})
        client.post("/api/games/mystery/N4/done", json={"score": 3})
        row = client.get("/api/games").json()["records"]["mystery"]["N4"]
    assert row == {"best": 3, "plays": 2, "day": {"date": day, "score": 5}}


def test_a_game_pays_nothing_and_is_no_studied_day(client, uid):
    with acting_as(uid):
        client.post("/api/games/karuta/N5/done", json={"score": 500})
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT COUNT(*) FROM xp_ledger WHERE user_id = %s", (uid,))
            assert cur.fetchone()[0] == 0
            cur.execute("SELECT COUNT(*) FROM credit_ledger WHERE user_id = %s AND reason NOT IN ('grant', 'refill')", (uid,))
            assert cur.fetchone()[0] == 0
    finally:
        conn.close()


def test_a_word_is_asked_in_kana_alone(client, uid):
    with acting_as(uid):
        assert client.get("/api/games/word", params={"kana": "しやしん", "lang": "fr"}).json()["word"]["written"] == "写真"
        assert client.get("/api/games/word", params={"kana": "abc"}).status_code == 422
        assert client.get("/api/games/word", params={"kana": "あ" * 8}).status_code == 422
