# ── A card's answer is counted once (plan 368) ───────────────
#
# The client sends an answer again until it hears it is written
# (frontend lib/outbox.js), and a first try whose reply was lost was
# written all the same. core/answers.py is what keeps the second from
# scheduling the card, logging the row and charging the fare again, past
# a restart too, and what dates a late answer when it was given.
#
# Runs as a synthetic learner on the real DB and cleans up after itself.
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from core import answers, credits, once
from core.auth import get_user_id
from core.db import db_conn
from core.srs_instance import srs
from main import app
from routes import decks as decks_routes
from routes.account import delete_user_rows

VOCAB = ("vocab_N5_水_みず", "vocab.flashcard.f2b")


@pytest.fixture
def learner():
    uid = f"answers-test-{uuid.uuid4()}"
    once.forget_all()
    app.dependency_overrides[get_user_id] = lambda: uid
    yield uid
    app.dependency_overrides.pop(get_user_id, None)
    once.forget_all()
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            delete_user_rows(cur, uid)
        conn.commit()
    finally:
        conn.close()


@pytest.fixture
def http(learner):
    # A 500 is an answer here, as it is to a phone.
    return TestClient(app, raise_server_exceptions=False)


def _key():
    return str(uuid.uuid4())


def _post(http, key=None, card=VOCAB, quality=5, route="/api/vocab/review", **extra):
    headers = {"Idempotency-Key": key} if key else {}
    return http.post(route, json={"card_id": card[0], "mode": card[1], "quality": quality, **extra}, headers=headers)


def _rows(uid):
    """(quality, client_key, reviewed_at) per logged answer, oldest first."""
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT quality, client_key, reviewed_at FROM review_log WHERE card_id LIKE %s ORDER BY id",
                        (f"{uid}:%",))
            return cur.fetchall()
    finally:
        conn.close()


def _state(uid, card=VOCAB):
    return srs._load_state(f"{uid}:{card[0]}", card[1])


def _ago(row):
    return (datetime.now(timezone.utc) - row[2]).total_seconds()


def test_a_second_try_is_answered_as_the_first_was(http, learner):
    key = _key()
    first, second = _post(http, key), _post(http, key)
    assert first.status_code == second.status_code == 200, second.text
    assert second.json() == first.json()
    assert [(q, k) for q, k, _ in _rows(learner)] == [(5, key)]
    assert _state(learner).total_reviews == 1


def test_a_try_after_a_restart_is_already_written(http, learner):
    key = _key()
    assert "already" not in _post(http, key).json()
    before = _state(learner)
    once.forget_all()   # the process restarted: core/once.py remembers nothing
    again = _post(http, key, late_s=300)
    assert again.status_code == 200
    assert again.json() == {"card_id": VOCAB[0], "already": True}
    assert len(_rows(learner)) == 1
    assert _state(learner) == before


def test_a_failure_past_the_write_is_not_written_twice(http, learner, monkeypatch):
    """The row is written, then the fare fails: the reply is a 500, and the
    second try must find the answer rather than give it again."""
    def fails(*_a, **_k):
        raise RuntimeError("the ledger is away")
    key = _key()
    with monkeypatch.context() as m:
        m.setattr(credits, "spend_review", fails)
        assert _post(http, key).status_code == 500
    assert _post(http, key).json()["already"] is True
    assert len(_rows(learner)) == 1
    assert _state(learner).total_reviews == 1


def test_answers_without_a_key_are_each_their_own(http, learner):
    # An older client's, and a key of another shape is no key.
    _post(http)
    _post(http)
    _post(http, "short")
    assert [k for _, k, _ in _rows(learner)] == [None, None, None]


def test_a_late_answer_is_dated_when_it_was_given(http, learner):
    assert _post(http, _key(), late_s=7200).status_code == 200
    [row] = _rows(learner)
    assert _ago(row) == pytest.approx(7200, abs=10)
    # And the schedule starts there: it is due as if it had landed then.
    on_time = srs.review(f"{learner}:vocab_N5_火_ひ", VOCAB[1], 5)
    late = _state(learner).next_review
    assert (datetime.fromisoformat(str(on_time["next_review"])) - late).total_seconds() == pytest.approx(7200, abs=10)


def test_a_slow_request_is_not_a_late_answer(http, learner):
    _post(http, _key(), late_s=answers.LATE_FLOOR_S - 1)
    assert _ago(_rows(learner)[0]) < 10


def test_no_answer_is_dated_past_two_weeks(http, learner):
    _post(http, _key(), late_s=answers.LATE_BOUND_S)
    assert _ago(_rows(learner)[0]) == pytest.approx(answers.LATE_MAX_S, abs=10)
    assert _post(http, _key(), late_s=answers.LATE_BOUND_S + 1).status_code == 422
    assert _post(http, _key(), late_s=-1).status_code == 422


def test_an_old_answer_never_passes_a_newer_one(http, learner):
    """The card was answered since, here or on another device: the old
    answer replayed over it would move the card back."""
    _post(http, _key(), quality=5)
    before = _state(learner)
    late = _post(http, _key(), quality=0, late_s=3600)
    assert late.json()["already"] is True
    assert _state(learner) == before
    assert len(_rows(learner)) == 1
    # The same card in another mode is another card.
    other = _post(http, _key(), card=(VOCAB[0], "vocab.flashcard.b2f"), late_s=3600)
    assert "already" not in other.json()


def test_a_key_is_the_learners_own(http, learner):
    key = _key()
    stranger = f"answers-other-{uuid.uuid4()}"
    srs.review(f"{stranger}:{VOCAB[0]}", VOCAB[1], 5, key=key)
    try:
        assert "already" not in _post(http, key).json()
        assert len(_rows(learner)) == 1
    finally:
        conn = db_conn()
        try:
            with conn.cursor() as cur:
                delete_user_rows(cur, stranger)
            conn.commit()
        finally:
            conn.close()


@pytest.mark.parametrize("route, card", [
    ("/api/today/review", VOCAB),
    ("/api/vocab/review", VOCAB),
    ("/api/kana/review", ("kana_あ", "kana.flashcard.f2b")),
    ("/api/kanji/review", ("kanji_N5_水", "kanji.flashcard.f2b")),
    ("/api/grammar/review", ("grammar_N5_は", "grammar.ladder")),
    ("/api/decks/any/review", ("card_1", "standard.flashcard.f2b")),
])
def test_every_run_answers_through_the_same_door(http, learner, monkeypatch, route, card):
    monkeypatch.setattr(decks_routes, "resolve_deck", lambda *_a: None)
    key = _key()
    first = _post(http, key, card=card, route=route, late_s=600)
    assert first.status_code == 200, first.text
    assert first.json()["card_id"] == card[0] and "credits" in first.json()
    once.forget_all()
    assert _post(http, key, card=card, route=route, late_s=660).json() == {"card_id": card[0], "already": True}
    [row] = _rows(learner)
    assert row[1] == key and _ago(row) == pytest.approx(600, abs=10)


def test_what_a_run_refuses_is_still_refused(http, learner):
    assert _post(http, _key(), card=(VOCAB[0], "vocab.no_such_mode")).status_code == 400
    assert _rows(learner) == []
