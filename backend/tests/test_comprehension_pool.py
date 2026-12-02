# 読解 — the shared pool behind the comprehension exercise (plan 092).
#
# Since plan 342 the pool is all a learner is served: no text is
# generated on a learner's request (the owner's call), so the seeds
# written by hand (content/comprehension/) and whatever the pool already
# holds are read through, and a learner who has read every text of their
# level and language is handed one they read before, chosen to be worth
# reading again. These tests pin that it never reaches the model, that
# what a pooled text serves is what its reader needs, and the order of
# what is served first and again.
#
# Needs the database.
import json
from datetime import datetime, timedelta, timezone

import pytest

from core.auth import DEV_USER_ID
from core.db import db_conn
from routes import reading
from tests.conftest import acting_as
from tests.test_comprehension import _reply, MASHITA, KUDASAI

SECOND_LEARNER = "comprehension-pool-other"


def _sql(query, params=(), fetch=False):
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute(query, params)
            rows = cur.fetchall() if fetch else None
        conn.commit()
        return rows
    finally:
        conn.close()


@pytest.fixture
def empty_pool():
    """A pool with nothing in it, and the seeds put back afterwards: the
    table outlives a test, and the other files on this worker read the
    seeds a fresh process upserts."""
    def wipe():
        # comprehension_served cascades from the pool row.
        _sql("DELETE FROM comprehension_pool")
        _sql("DELETE FROM comprehension_served WHERE user_id IN (%s, %s)",
             (DEV_USER_ID, SECOND_LEARNER))
    wipe()
    yield
    wipe()
    reading._seed_comprehension_pool()


@pytest.fixture
def calls(monkeypatch):
    """The model, stubbed and counted: a learner's request must never
    reach it."""
    seen = []

    def _fake_chat(messages, *a, **kw):
        seen.append(messages)
        return _reply()

    monkeypatch.setattr(reading, "llm_configured", lambda: True)
    monkeypatch.setattr(reading, "_chat", _fake_chat)
    return seen


def _get(client, level="N5", lang="en"):
    r = client.get(f"/api/reading/comprehension?level={level}&lang={lang}")
    assert r.status_code == 200, r.text
    return r.json()


def _seed_pool(text, grammar=(), served_by=None, served_at=None, lang="en", version=None, words=()):
    """One exercise in the pool, optionally already read by someone."""
    exercise = {"text": text, "translation": "t",
                "breakdown": [{"jp": text, "translation": "t", "words": list(words)}],
                "questions": [], "grammar_points": [{"pattern": p} for p in grammar]}
    (pool_id,) = _sql(
        """
        INSERT INTO comprehension_pool (level, lang, generator_version, grammar, exercise)
        VALUES (%s, %s, %s, %s, %s) RETURNING id
        """,
        ("N5", lang, version or reading._POOL_VERSION, json.dumps(list(grammar)),
         json.dumps(exercise, ensure_ascii=False)),
        fetch=True,
    )[0]
    if served_by:
        _sql(
            "INSERT INTO comprehension_served (user_id, pool_id, served_at) "
            "VALUES (%s, %s, COALESCE(%s, NOW()))",
            (served_by, pool_id, served_at),
        )
    return pool_id


# ── it never reaches the model ───────────────────────────────
def test_a_cold_pool_is_refused_and_never_generated(client, calls, empty_pool):
    r = client.get("/api/reading/comprehension?level=N5&lang=en")
    assert r.status_code == 503, r.text
    assert r.json()["detail"] == "comprehension_unavailable"
    assert not calls
    assert _sql("SELECT COUNT(*) FROM comprehension_pool", fetch=True)[0][0] == 0


def test_reading_from_the_pool_is_neither_metered_nor_generated(client, calls, empty_pool):
    for i in range(3):
        _seed_pool(f"プール{i}のテキストです。")
    texts = set()
    for _ in range(3):
        body = _get(client)
        assert body["repeat"] is False
        texts.add(body["text"])
    assert len(texts) == 3
    assert not calls, "a learner's request must never reach the model"
    counted = _sql("SELECT COALESCE(SUM(count), 0) FROM daily_usage "
                   "WHERE feature = 'comprehension' AND user_id = %s", (DEV_USER_ID,), fetch=True)[0][0]
    assert counted == 0


def test_two_learners_read_the_same_text(client, calls, empty_pool):
    _seed_pool("みんなのテキストです。")
    first = _get(client)
    with acting_as(SECOND_LEARNER):
        second = _get(client)
    assert first["text"] == second["text"] == "みんなのテキストです。"
    assert not calls


def test_every_text_read_one_comes_back(client, calls, empty_pool):
    _seed_pool("一つだけのテキストです。")
    first = _get(client)
    second = _get(client)
    assert first["repeat"] is False and second["repeat"] is True
    assert second["text"] == first["text"]
    assert not calls


def test_a_version_bump_retires_the_pool(client, calls, empty_pool, monkeypatch):
    _seed_pool("古い版のテキストです。", version="comprehension-old")
    _seed_pool("今の版のテキストです。")
    assert _get(client)["text"] == "今の版のテキストです。"
    assert _get(client)["text"] == "今の版のテキストです。"      # the old one is never served
    assert not calls


def test_each_language_is_its_own_pool(client, calls, empty_pool):
    _seed_pool("英語のテキストです。", lang="en")
    _seed_pool("仏語のテキストです。", lang="fr")
    assert _get(client, lang="fr")["text"] == "仏語のテキストです。"
    with acting_as(SECOND_LEARNER):
        assert _get(client, lang="en")["text"] == "英語のテキストです。"


def test_a_lang_outside_the_app_s_is_read_as_english(client, calls, empty_pool):
    """Plan 211: a lang keys the pool, so one taken as sent read a pool
    nobody writes. A region tag is the language; anything else is
    English."""
    _seed_pool("英語のテキストです。", lang="en")
    _seed_pool("仏語のテキストです。", lang="fr")
    assert _get(client, lang="en1")["text"] == "英語のテキストです。"
    with acting_as(SECOND_LEARNER):
        assert _get(client, lang="fr-FR")["text"] == "仏語のテキストです。"


def test_the_response_hides_the_raw_word_lists(client, calls, empty_pool):
    # What is stored and what is served are different shapes: the
    # analysis carries the glosses, the raw lists never go over the wire.
    _seed_pool("言葉のテキストです。", words=[{"jp": "言葉", "gloss": "word"}])
    for body in (_get(client), _get(client)):
        for part in body["breakdown"]:
            assert "words" not in part


# ── what it serves ───────────────────────────────────────────
def test_it_prefers_an_exercise_whose_grammar_is_not_the_one_just_read(
    client, calls, empty_pool, monkeypatch
):
    """The pool keeps clear of what the learner has just read, or a
    serving quietly undoes the pedagogy."""
    _seed_pool("古い文です。", grammar=[MASHITA["pattern"]])
    _seed_pool("新しい文です。", grammar=[KUDASAI["pattern"]])
    monkeypatch.setattr(reading, "_recent_grammar_patterns",
                        lambda *a, **kw: {MASHITA["pattern"]})
    assert _get(client)["text"] == "新しい文です。"
    assert not calls


def test_it_serves_a_repeat_of_the_grammar_rather_than_nothing(
    client, calls, empty_pool, monkeypatch
):
    _seed_pool("同じ文法です。", grammar=[MASHITA["pattern"]])
    monkeypatch.setattr(reading, "_recent_grammar_patterns",
                        lambda *a, **kw: {MASHITA["pattern"]})
    assert _get(client)["text"] == "同じ文法です。"
    assert not calls


def test_repeats_rotate_oldest_first(client, calls, empty_pool):
    """Handing back the same text twice in a row would read as a bug.
    The oldest read goes first, and its turn moves it to the back."""
    now = datetime.now(timezone.utc)
    _seed_pool("古い方のテキストです。", served_by=DEV_USER_ID,
               served_at=now - timedelta(days=2))
    _seed_pool("新しい方のテキストです。", served_by=DEV_USER_ID,
               served_at=now - timedelta(days=1))
    assert _get(client)["text"] == "古い方のテキストです。"
    assert _get(client)["text"] == "新しい方のテキストです。"
    assert not calls


# ── what is served first, and again (plan 230) ───────────────

def _make_seed(pool_id, key):
    _sql("UPDATE comprehension_pool SET seed_key = %s WHERE id = %s", (key, pool_id))


def test_a_hand_written_seed_comes_before_a_generated_text(client, calls, empty_pool):
    """A seed is reviewed by hand; a model's text only by the gates. A
    new learner reads the seeds first, whatever else the pool holds."""
    for i in range(4):
        _seed_pool(f"生成された文{i}です。")
    _make_seed(_seed_pool("手で書いた文です。"), "seed:test-201:en")
    assert _get(client)["text"] == "手で書いた文です。"
    assert not calls


def test_a_generated_text_clear_of_the_grammar_beats_a_seed_that_is_not(
    client, calls, empty_pool, monkeypatch
):
    """Seeds first, but not at the cost of the grammar the learner has
    just read: the pool's one pedagogical promise stands above it."""
    _make_seed(_seed_pool("手で書いた文です。", grammar=[MASHITA["pattern"]]), "seed:test-201:en")
    _seed_pool("生成された文です。", grammar=[KUDASAI["pattern"]])
    monkeypatch.setattr(reading, "_recent_grammar_patterns", lambda *a, **kw: {MASHITA["pattern"]})
    assert _get(client)["text"] == "生成された文です。"
    assert not calls


def test_the_clear_text_is_found_behind_a_level_of_seeds(
    client, calls, empty_pool, monkeypatch
):
    """A level holds thirty seeds and more: the choice is made over every
    unread text, not over the first few a seed-first draw reached, where
    the generated text clear of the grammar was never among them."""
    for i in range(20):
        _make_seed(_seed_pool(f"手で書いた文{i}です。", grammar=[MASHITA["pattern"]]), f"seed:test-{i}:en")
    _seed_pool("生成された文です。", grammar=[KUDASAI["pattern"]])
    monkeypatch.setattr(reading, "_recent_grammar_patterns", lambda *a, **kw: {MASHITA["pattern"]})
    assert _get(client)["text"] == "生成された文です。"
    assert not calls


def _answered(text, score, total):
    _sql(
        """
        INSERT INTO comprehension_log
            (user_id, level, text, translation, questions, answers, score, total, grammar)
        VALUES (%s, 'N5', %s, 't', '[]', '[]', %s, %s, NULL)
        """,
        (DEV_USER_ID, text, score, total),
    )


@pytest.fixture
def no_answers():
    def wipe():
        _sql("DELETE FROM comprehension_log WHERE user_id = %s AND text LIKE %s", (DEV_USER_ID, "%のテキストです。"))
    wipe()
    yield
    wipe()


def test_a_text_answered_perfectly_is_repeated_last(client, calls, empty_pool, no_answers):
    """Every text read, the repeat worth having is one with something
    left in it: one answered without a mistake waits behind the others,
    however long ago it was read."""
    now = datetime.now(timezone.utc)
    _seed_pool("満点だったテキストです。", served_by=DEV_USER_ID, served_at=now - timedelta(days=3))
    _seed_pool("間違えたテキストです。", served_by=DEV_USER_ID, served_at=now - timedelta(days=2))
    # What they read last: never handed straight back, whatever its score.
    _seed_pool("今読んだテキストです。", served_by=DEV_USER_ID, served_at=now - timedelta(hours=1))
    _answered("満点だったテキストです。", 8, 8)
    _answered("間違えたテキストです。", 5, 8)
    assert _get(client)["text"] == "間違えたテキストです。"
    assert not calls


def test_the_text_just_repeated_never_comes_straight_back(client, calls, empty_pool, no_answers):
    """Even when it is the only one not yet mastered: the same text
    twice in a row reads as a bug, so the mastered one takes a turn."""
    now = datetime.now(timezone.utc)
    _seed_pool("満点だったテキストです。", served_by=DEV_USER_ID, served_at=now - timedelta(days=3))
    _seed_pool("間違えたテキストです。", served_by=DEV_USER_ID, served_at=now - timedelta(days=2))
    _seed_pool("今読んだテキストです。", served_by=DEV_USER_ID, served_at=now - timedelta(hours=1))
    _answered("満点だったテキストです。", 8, 8)
    _answered("今読んだテキストです。", 8, 8)
    texts = [_get(client)["text"] for _ in range(3)]
    assert texts == ["間違えたテキストです。", "満点だったテキストです。", "間違えたテキストです。"]
    assert not calls
