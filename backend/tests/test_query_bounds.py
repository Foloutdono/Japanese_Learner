import os

os.environ.setdefault("DATABASE_URL", "postgresql://postgres:dev@localhost:5433/jp_test")
os.environ.setdefault("DEV_USER_ID", "test-user")

from fastapi.testclient import TestClient
from main import app
from pathlib import Path
import re

from core.auth import CARD_ID_MAX, EXCLUDE_IDS_MAX, EXCLUDE_MAX
from study import duel_paper

client = TestClient(app)


class TestQueryBounds:
    """One entry per (path, param, cap) from plans/011's table -- confirms
    the FastAPI-level Query bound actually rejects an out-of-range value
    with a 422, and still accepts an in-range one with a 200.

    Named TestQueryBounds (not QueryBoundsTests) so pytest's default
    discovery (classes prefixed `Test`) actually collects it.
    """

    # NOTE: the plan's own example CASES used route paths that don't
    # actually exist ("/api/kana", "/api/vocab", "/api/kanji", "/api/grammar",
    # "/api/profile/leaderboard") -- the real routes are the "/cards"-suffixed
    # forms below, and the leaderboard route is mounted at "/api/leaderboard"
    # (see routes/kana.py:210, routes/vocab.py:243, routes/kanji.py:266,
    # routes/grammar.py:274, routes/profile.py:268). Using the wrong paths
    # would 404 instead of exercising the Query bound, so they're corrected
    # here to the routes actually decorated in backend/routes/*.py.
    #
    # The card endpoints also require a `mode` query param (a separate,
    # unrelated `Depends(require_mode(...))` dependency -- see
    # study/modes.py) with no default, so it's included directly in the
    # base path for those four cases; otherwise a valid `count` alone
    # would still 422 on the missing `mode`, unrelated to what this test
    # is checking.
    CASES = [
        # (path, param, valid_value, over_cap_value)
        ("/api/kana/cards?set_name=hiragana&mode=kana.flashcard.f2b", "count", 10, 100000),
        ("/api/vocab/cards?level=N5&mode=vocab.flashcard.f2b", "count", 10, 100000),
        ("/api/kanji/cards?level=N5&mode=kanji.flashcard.f2b", "count", 10, 100000),
        ("/api/grammar/cards?level=N5&mode=grammar.flashcard.f2b", "count", 10, 100000),
        ("/api/dictionary", "limit", 10, 100000),
        ("/api/leaderboard", "limit", 10, 100000),
        # plan 262: the whole board is paged, never asked for at once.
        ("/api/leaderboard", "offset", 0, 100001),
        ("/api/leaderboard", "around", 2, 6),
        ("/api/leaderboard", "division", 0, 6),
        # plan 211: a learner flicking a selector, or crafting a URL,
        # cannot ask for unbounded work.
        ("/api/dictionary", "page", 1, 100000),
        ("/api/dictionary/favorites", "page", 0, 100000),
        # A negative page was a negative OFFSET, which Postgres refuses (500).
        ("/api/decks/library", "page", 0, 100000),
        ("/api/frequency/vocab/tiers", "tier_size", 200, 1),
        ("/api/frequency/vocab_jmdict/tiers", "tier_size", 500, 100000),
        ("/api/frequency/vocab/tiers/started", "tier_size", 100, 7),
        ("/api/frequency/vocab/stats?tier=1&mode=vocab.flashcard.f2b", "tier_size", 1000, 3),
        ("/api/reading/batch?source=frequency&domain=vocab&tier=1", "tier_size", 200, 1),
        # plan 322: the video library is paged, never asked for at once.
        ("/api/video/library", "limit", 10, 49),
        ("/api/video/library", "offset", 0, 10001),
        # plan 279: the duels' pages and the live poll.
        ("/api/pvp/history", "limit", 20, 51),
        ("/api/pvp/history", "offset", 0, 10001),
        ("/api/pvp/board", "limit", 20, 201),
        ("/api/pvp/board", "offset", 0, 100001),
        ("/api/pvp/board", "around", 2, 6),
        # The live poll's version runs to a paper's last question.
        ("/api/pvp/duels/1/live", "v", 0, duel_paper.ITEMS + 1),
    ]

    def test_an_overlong_query_string_returns_422(self):
        assert client.get("/api/dictionary?q=" + "a" * 201).status_code == 422
        assert client.get("/api/dictionary?q=" + "a" * 20).status_code != 422
        assert client.get("/api/decks/library?q=" + "a" * 201).status_code == 422
        assert client.get("/api/decks/library?q=" + "a" * 20).status_code != 422

    def test_over_cap_value_returns_422(self):
        for path, param, _valid, over_cap in self.CASES:
            sep = "&" if "?" in path else "?"
            resp = client.get(f"{path}{sep}{param}={over_cap}")
            assert resp.status_code == 422, f"{path} did not reject {param}={over_cap}: got {resp.status_code}"

    def test_negative_value_returns_422(self):
        for path, param, _valid, _over_cap in self.CASES:
            sep = "&" if "?" in path else "?"
            resp = client.get(f"{path}{sep}{param}=-1")
            assert resp.status_code == 422, f"{path} did not reject {param}=-1: got {resp.status_code}"

    # A tier counts from 1: below it, its bounds are negative and a slice
    # reads them from the end of the order (tier -1 served the rarest 200).
    TIER_PATHS = [
        "/api/frequency/vocab/cards?mode=vocab.flashcard.f2b&tier={}",
        "/api/frequency/kanji/card?mode=kanji.flashcard.f2b&tier={}",
        "/api/frequency/vocab/stats?mode=vocab.flashcard.f2b&tier={}",
        "/api/frequency/vocab/tier/{}/items",
        "/api/reading/batch?source=frequency&domain=vocab&tier={}",
        "/api/translation/batch?source=frequency&domain=vocab&tier={}",
    ]

    def test_a_tier_below_one_returns_422(self):
        for path in self.TIER_PATHS:
            for tier in (0, -1):
                resp = client.get(path.format(tier))
                assert resp.status_code == 422, f"{path} accepted tier={tier}: {resp.status_code}"
            assert client.get(path.format(1)).status_code != 422, f"{path} rejected tier=1"

    def test_in_range_value_is_still_accepted(self):
        for path, param, valid, _over_cap in self.CASES:
            sep = "&" if "?" in path else "?"
            resp = client.get(f"{path}{sep}{param}={valid}")
            assert resp.status_code != 422, f"{path} rejected a valid {param}={valid}: {resp.text}"

    # A review's body names its card and mode: bounded like a query
    # param, so an id cannot be a megabyte stored in `cards`.
    REVIEW_BODIES = [
        "/api/kana/review", "/api/vocab/review", "/api/kanji/review",
        "/api/grammar/review", "/api/today/review",
    ]

    def test_an_overlong_review_card_id_or_mode_returns_422(self):
        for path in self.REVIEW_BODIES:
            for field in ("card_id", "mode"):
                body = {"card_id": "vocab_N5_水_みず", "mode": "vocab.flashcard.f2b", "quality": 4}
                body[field] = "a" * (CARD_ID_MAX + 1)
                resp = client.post(path, json=body)
                assert resp.status_code == 422, f"{path} accepted a long {field}: {resp.status_code}"
        resp = client.post("/api/today/stale", json={"cards": [{"card_id": "a" * (CARD_ID_MAX + 1), "mode": "m"}]})
        assert resp.status_code == 422
        resp = client.post("/api/decks/1/review", json={"card_id": "a" * (CARD_ID_MAX + 1), "mode": "m", "quality": 4})
        assert resp.status_code == 422

    def test_an_exam_s_exclude_and_question_id_are_bounded(self):
        from routes.exams import _ATTEMPT_ID_MAX, _EXCLUDE_MAX
        assert client.get("/api/exams/n5-vocab-01?exclude=" + "1" * (_EXCLUDE_MAX + 1)).status_code == 422
        assert client.get("/api/exams/n5-vocab-01?exclude=1,2").status_code != 422
        long_id = "q" * (_ATTEMPT_ID_MAX + 1)
        assert client.get(f"/api/exams/n5-vocab-01/revisions/1/questions/{long_id}/study").status_code == 422

    def test_an_exam_attempt_body_is_bounded(self):
        """A submit names a section, its answers and two instants: an
        overlong one is a 422, and an instant past Postgres's range is
        a 422 rather than to_timestamp()'s 500."""
        from routes.exams import _ATTEMPT_ANSWERS_MAX, _ATTEMPT_ID_MAX, _ATTEMPT_MS_MAX
        ok = {"section_id": "vocabulary", "answers": {"q1": "1"}, "started_at": 1, "finished_at": 2}
        for bad in (
            {"section_id": "a" * (_ATTEMPT_ID_MAX + 1)},
            {"answers": {"a" * (_ATTEMPT_ID_MAX + 1): "1"}},
            {"answers": {"q1": "a" * (_ATTEMPT_ID_MAX + 1)}},
            {"answers": {f"q{i}": "1" for i in range(_ATTEMPT_ANSWERS_MAX + 1)}},
            {"started_at": -1},
            {"finished_at": _ATTEMPT_MS_MAX + 1},
            {"finished_at": 10**19},
        ):
            resp = client.post("/api/exams/n5-vocab-01/attempts", json={**ok, **bad})
            assert resp.status_code == 422, f"accepted {list(bad)}: {resp.status_code}"

    def test_a_deck_name_is_bounded_and_not_blank(self):
        from routes.decks import DECK_NAME_MAX
        resp = client.post("/api/decks", json={"name": "a" * (DECK_NAME_MAX + 1), "type": "standard"})
        assert resp.status_code == 422
        resp = client.patch("/api/decks/1", json={"name": "a" * (DECK_NAME_MAX + 1)})
        assert resp.status_code == 422
        resp = client.post("/api/decks", json={"name": "   ", "type": "standard"})
        assert resp.status_code == 400

    def test_a_translation_block_index_is_bounded(self):
        """plan 211: a Passage's or a video's translation block is asked
        by a line's index, bounded like any other parameter."""
        from routes.phrase import MAX_LINE_INDEX
        for path in ("/api/phrase/history/1/translations", "/api/video/session/1/translations"):
            for index in (-1, MAX_LINE_INDEX):
                resp = client.post(path, json={"index": index})
                assert resp.status_code == 422, f"{path} accepted index {index}: {resp.status_code}"


def test_card_extras_ids_are_bounded():
    """plan 326: a run asks for its batch's strips, never a deck's -- the
    id list is bounded at the query, and the extras at thirty cards."""
    assert client.get("/api/card-extras", params={"ids": "x" * 3001}).status_code == 422
    assert client.get("/api/card-extras", params={"ids": "vocab_N4_届ける_とどける"}).status_code == 200
    assert client.get("/api/card-extras", params={"ids": "a", "lang": "x" * 9}).status_code == 422
    assert client.get("/api/card-extras", params={"ids": "a", "help": "everything"}).status_code == 422


# plan 211: a card batch's `exclude` (the ids a run holds or has just
# answered) is bounded at the query on every route that takes one.
EXCLUDE_PATHS = [
    "/api/kana/cards?set_name=hiragana&mode=kana.flashcard.f2b",
    "/api/vocab/cards?level=N5&mode=vocab.flashcard.f2b",
    "/api/vocab/theme/animaux/cards?mode=vocab.flashcard.f2b",
    "/api/kanji/cards?level=N5&mode=kanji.flashcard.f2b",
    "/api/grammar/cards?level=N5&mode=grammar.flashcard.f2b",
    "/api/frequency/vocab/cards?tier=1&mode=vocab.flashcard.f2b",
    "/api/decks/1/study",
    "/api/today/cards",
    "/api/reading/batch?source=level&level=N5",
    "/api/translation/batch?source=level&level=N5",
    "/api/dictation/batch?level=N5",
    "/api/composition/batch?level=N5",
    "/api/speaking/batch?level=N5",
    "/api/speaking/shadow/batch?level=N5",
]


def test_a_card_batch_s_exclude_is_bounded():
    for path in EXCLUDE_PATHS:
        resp = client.get(path, params={"exclude": "a" * (EXCLUDE_MAX + 1)})
        assert resp.status_code == 422, f"{path} accepted an overlong exclude: {resp.status_code}"
        assert any(e["loc"][-1] == "exclude" for e in resp.json()["detail"]), f"{path}: {resp.text}"


def test_the_longest_run_s_exclude_is_accepted():
    """What a run can send at most -- EXCLUDE_IDS_MAX entries of the
    longest id and mode the course serves -- is under the bound."""
    entry = "grammar_N4_何でも／誰でも／いつでも／どこでも|grammar.flashcard.f2b"
    full = ",".join([entry] * EXCLUDE_IDS_MAX)
    assert len(full) <= EXCLUDE_MAX
    for path in EXCLUDE_PATHS:
        resp = client.get(path, params={"exclude": full})
        assert resp.status_code != 422 or not any(
            e["loc"][-1] == "exclude" for e in resp.json()["detail"]
        ), f"{path} rejected a run's exclude: {resp.text}"


def test_the_client_caps_exclude_at_the_server_s_bound():
    """useCardSession keeps the list under the bound (excludeFor); the two
    sides' figures are one."""
    src = (Path(__file__).resolve().parents[2] / "frontend/src/hooks/useCardSession.js").read_text()
    assert re.search(rf"export const EXCLUDE_IDS_MAX = {EXCLUDE_IDS_MAX}\n", src)
    assert re.search(r"export const EXCLUDE_MAX = EXCLUDE_IDS_MAX \* (\d+)\n", src).group(1) == str(EXCLUDE_MAX // EXCLUDE_IDS_MAX)
