"""模試 — a paper is never generated on a learner's request (plan 342).

The seeded papers (content/exam_seed/, ten an exam id) are what is
served: the first one the learner has not sat, and once they have sat
every one, the one they sat longest ago, `again`. A revision skipped as
"a different paper" comes back last.
"""
import uuid
from datetime import datetime, timedelta, timezone

from core.db import db_conn
from routes import exams
from routes.account import delete_user_rows
from tests.conftest import acting_as

EXAM = "n5-vocab-01"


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


def test_every_paper_sat_one_comes_back_and_none_is_generated(client, monkeypatch):
    from study.exam_seed import seed_exam_papers
    user = f"exam-{uuid.uuid4().hex[:10]}"
    # Other files delete this exam id's papers; the seeds are put back.
    seed_exam_papers()
    monkeypatch.setattr(exams, "_start_generation", lambda *a, **kw: (_ for _ in ()).throw(AssertionError("generated")))
    version = exams.EXAM_GENERATORS[EXAM][0]
    revisions = [r for (r,) in _sql("SELECT revision FROM exam_papers WHERE exam_id = %s AND generator_version = %s "
                                     "ORDER BY revision", (EXAM, version), fetch=True)]
    assert len(revisions) >= 2
    now = datetime.now(timezone.utc)
    try:
        # Every paper sat, the second one longest ago.
        for i, rev in enumerate(revisions):
            at = now - timedelta(days=30 if i == 1 else 1, minutes=i)
            _sql("INSERT INTO exam_attempts (user_id, exam_id, revision, section_id, answers, review, per_section, "
                 "correct, total, started_at, finished_at) VALUES (%s, %s, %s, 's', '{}', '[]', '{}', 0, 0, %s, %s)",
                 (user, EXAM, rev, at, at))
        with acting_as(user):
            r = client.get(f"/api/exams/{EXAM}")
            assert r.status_code == 200, r.text
            body = r.json()
            assert body["again"] is True and body["revision"] == revisions[1]
            # Skipped as "a different paper": the others first.
            r = client.get(f"/api/exams/{EXAM}", params={"exclude": str(revisions[1])})
            assert r.json()["revision"] != revisions[1]
    finally:
        conn = db_conn()
        try:
            with conn.cursor() as cur:
                delete_user_rows(cur, user)
            conn.commit()
        finally:
            conn.close()


def test_a_start_after_the_finish_is_clamped_not_refused():
    # A clock set back during the paper: the submit still scores, and the
    # time it took is nothing rather than negative.
    payload = exams.SubmitAttemptPayload(section_id="s", answers={}, started_at=2000, finished_at=1000)
    assert (payload.started_at, payload.finished_at) == (1000, 1000)
    payload = exams.SubmitAttemptPayload(section_id="s", answers={}, started_at=1000, finished_at=2000)
    assert (payload.started_at, payload.finished_at) == (1000, 2000)
