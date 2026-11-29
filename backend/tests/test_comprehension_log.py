# 読解 — the comprehension endpoint, where the exercise meets the SRS
# and the log (plan 084). Needs the database; the generator itself is
# exercised without one in test_comprehension.py.
import json

import pytest

from core.auth import DEV_USER_ID
from core.db import db_conn
from routes import reading
from study.answer_balance import MIN_QUESTIONS_FOR_BALANCE_CHECK, position_skew
from tests.test_comprehension import _reply, MASHITA, SENTENCE_1


@pytest.fixture
def served(monkeypatch):
    """The fixture's text, written around 〜ました, alone in the N5/en
    pool: the model's answer the generator makes of it (its one network
    call stubbed), stored as a pooled text. No text is generated on a
    learner's request (plan 342), so the pool is what is served.

    The pool is emptied first, seeds included (plan 111): with anything
    else unread in the N5/en bucket the endpoint serves that, and this
    file is about the text meeting the SRS. The seeds are put back
    afterwards for the files that read them."""
    def run(sql, params=()):
        conn = db_conn()
        try:
            with conn.cursor() as cur:
                cur.execute(sql, params)
            conn.commit()
        finally:
            conn.close()
    run("DELETE FROM comprehension_pool")
    monkeypatch.setattr(reading, "llm_configured", lambda: True)
    monkeypatch.setattr(reading, "_chat", lambda messages, *a, **kw: _reply())
    data = reading._call_llm_comprehension("N5", "en", grammar_seeds=[MASHITA], word_seeds=[])
    run(
        "INSERT INTO comprehension_pool (level, lang, generator_version, grammar, exercise) "
        "VALUES (%s, %s, %s, %s, %s)",
        ("N5", "en", reading._POOL_VERSION,
         json.dumps([g["pattern"] for g in data.get("grammar_points", [])]),
         json.dumps(data, ensure_ascii=False)),
    )
    yield
    run("DELETE FROM comprehension_pool")
    reading._seed_comprehension_pool()


@pytest.fixture(autouse=True)
def _reset_generation_counter():
    """The daily new-exercise counter is persistent, and every test here
    that opens the endpoint spends one. Cleared around each test so a
    day's worth of runs cannot push this module over the ceiling."""
    def wipe():
        conn = db_conn()
        try:
            with conn.cursor() as cur:
                cur.execute("DELETE FROM daily_usage WHERE feature = 'comprehension' AND user_id = %s",
                            (DEV_USER_ID,))
            conn.commit()
        finally:
            conn.close()
    wipe()
    yield
    wipe()


@pytest.fixture
def clean_log():
    yield
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM comprehension_log WHERE user_id = %s", (DEV_USER_ID,))
        conn.commit()
    finally:
        conn.close()


def test_each_sentence_carries_its_analysis(client, served):
    r = client.get("/api/reading/comprehension?level=N5&lang=en")
    assert r.status_code == 200, r.text
    body = r.json()

    assert [p["pattern"] for p in body["grammar_points"]] == [MASHITA["pattern"]]

    first = body["breakdown"][0]
    assert first["jp"] == SENTENCE_1
    # The raw word list is not sent; the analysis carries the glosses.
    assert "words" not in first
    analysis = first["analysis"]
    assert analysis["available"] is True
    assert "".join(t["surface"] for t in analysis["tokens"]) == SENTENCE_1

    eki = next(t for t in analysis["tokens"] if t["surface"] == "駅")
    assert eki["furigana"][0]["reading"] == "えき"
    assert eki["meaning"] == "station"
    assert eki["vocab_match"]["stats"]["status"] in ("not_started", "new", "learning", "mastered")

    # 会いました is one word to the model and three morphemes to the
    # tokenizer; the gloss lands on the first with the run's extent.
    ai = next(t for t in analysis["tokens"] if t["surface"] == "会い")
    assert ai["meaning"] == "met"
    assert analysis["tokens"][ai["span_end"]]["surface"] == "た"

    assert isinstance(analysis["unknown_count"], int)
    assert any(g["pattern"] == MASHITA["pattern"] for g in analysis["grammar"])


def test_the_served_paper_does_not_answer_every_question_in_slot_A(client, served):
    """The fixture answers all eight questions in slot A, which is the
    habit study/answer_balance exists for. What the learner is served
    is re-rolled, and the option that was right is still the right one:
    position moves, content does not."""
    r = client.get("/api/reading/comprehension?level=N5&lang=en")
    assert r.status_code == 200, r.text
    questions = r.json()["questions"]

    assert len(questions) >= MIN_QUESTIONS_FOR_BALANCE_CHECK, "too short to measure a spread"
    assert position_skew([q["correct"] for q in questions]) is None
    for q in questions:
        assert sorted(q["options"]) == ["a", "b", "c", "d"]
        assert q["options"][q["correct"]] == "a"


def test_the_result_records_the_seeded_grammar(client, clean_log):
    payload = {
        "level": "N5",
        "text": SENTENCE_1,
        "translation": "I met a friend at the station.",
        "questions": [{"question": "q", "options": ["a", "b", "c", "d"], "correct": 0}],
        "answers": [0],
        "breakdown": [{"jp": SENTENCE_1, "translation": "", "note": ""}],
        "grammar_points": ["〜てから", "〜ました／〜ませんでした"],
    }
    r = client.post("/api/reading/comprehension/result", json=payload)
    assert r.status_code == 200, r.text
    assert r.json()["score"] == 1

    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT grammar FROM comprehension_log WHERE id = %s", (r.json()["id"],))
            (grammar,) = cur.fetchone()
    finally:
        conn.close()
    assert grammar == ["〜てから", "〜ました／〜ませんでした"]

    recent = reading._recent_grammar_patterns(DEV_USER_ID)
    assert "〜てから" in recent and "〜ました／〜ませんでした" in recent


def test_an_older_client_that_sends_no_grammar_still_posts(client, clean_log):
    payload = {
        "level": "N5",
        "text": SENTENCE_1,
        "translation": "x",
        "questions": [{"question": "q", "options": ["a", "b", "c", "d"], "correct": 1}],
        "answers": [0],
    }
    r = client.post("/api/reading/comprehension/result", json=payload)
    assert r.status_code == 200, r.text
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT grammar FROM comprehension_log WHERE id = %s", (r.json()["id"],))
            (grammar,) = cur.fetchone()
    finally:
        conn.close()
    assert grammar is None
    # Nothing read back from a row with no seeds.
    assert isinstance(reading._recent_grammar_patterns(DEV_USER_ID), set)
