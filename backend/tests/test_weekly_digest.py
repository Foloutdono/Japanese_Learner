# ── 足跡 — the weekly digest's sections, against real rows ──
# The digest is SQL in a script nothing imports, so the way it breaks is
# silently: a renamed property or a typo in a FILTER turns a table into
# "_Nothing yet._" and the Monday summary just looks quiet. These seed
# one learner's rows under names no other test uses and read each
# section back.
from datetime import datetime, timedelta, timezone

import pytest

from core import events
from core.db import db_conn
from scripts import weekly_digest as digest

USER = "digest-test-learner"
DOOR = "digest-test-door"
AREA = "/api/digesttest"


@pytest.fixture(autouse=True)
def seeded():
    def wipe():
        conn = db_conn()
        try:
            with conn.cursor() as cur:
                cur.execute("DELETE FROM event_log WHERE user_id = %s", (USER,))
            conn.commit()
        finally:
            conn.close()

    wipe()
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            now = datetime.now(timezone.utc)
            rows = [(name, events.clean(name, props), now) for name, props in [
                ("app_open", {"boot_ms": 800, "cold": False}),
                ("boarding_done", {"level": "N5", "source": "assistant", "page": "kana"}),
                ("offer_view", {"where": DOOR}),
                ("offer_intent", {"where": DOOR, "ms": 3000}),
                ("ride_done", {"skipped": True, "at": "digest-test-ride", "ms": 4000}),
                ("run_start", {"kind": "digesttest", "mode": "m", "level": "N5"}),
                ("run_complete", {"kind": "digesttest", "mode": "m", "level": "N5", "items": 5, "secs": 30}),
                ("api_error", {"path": AREA, "status": 503}),
                ("api_error", {"path": AREA, "status": 0}),
                ("install_prompt", {"outcome": "digest-test-accepted"}),
                # The credits' shadow mode (plan 342): a practice unit
                # that would have been refused, a plan's allowance met.
                ("fare_blocked", {"balance": 0, "fare": 1, "kind": "practice", "plan": "free",
                                  "platform": "reading"}),
                ("ai_use", {"feature": "ocr", "count": 2, "limit": 20, "over": False, "plan": "free",
                            "plan_limit": 1, "plan_over": True}),
                ("ai_ceiling", {"plan": "free", "feature": "ocr"}),
            ]]
            events.write(cur, USER, rows)
            # One session of three events, ninety seconds apart end to end.
            t0 = now - timedelta(minutes=10)
            sid = "digest-test-sid"
            events.write(cur, USER, [
                ("session_start", {}, t0, None, sid),
                ("screen_view", {"route": "/today", "tab": "today"}, t0 + timedelta(seconds=30), None, sid),
                ("screen_view", {"route": "/learn", "tab": "learn"}, t0 + timedelta(seconds=90), None, sid),
            ])
        conn.commit()
    finally:
        conn.close()
    yield
    wipe()


def section(fn, days=7):
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            return fn(cur, days)
    finally:
        conn.close()


def test_engagement_counts_the_learner_who_did_anything_today():
    out = section(digest.engagement)
    assert "_Nothing yet._" not in out
    assert "stickiness" in out


def test_fare_reads_the_refusals_by_kind_platform_and_plan_and_the_ais_shadow():
    out = section(digest.fare)
    assert any(line.startswith("| fare_blocked | practice | reading | free |") for line in out.splitlines())
    assert "Credits spent, by use:" in out
    row = next(line for line in out.splitlines() if line.startswith("| ocr | free |"))
    assert row.split("|")[3].strip() != "0" and row.split("|")[4].strip() != "0"


def test_offer_reads_a_door_as_seen_then_pressed():
    out = section(digest.offer)
    row = next(line for line in out.splitlines() if DOOR in line)
    assert row == f"| {DOOR} | 1 | 1 | 0 | 100% | 3000 ms |"


def test_ride_and_guides_reads_the_skip_and_the_time():
    out = section(digest.ride_and_guides)
    row = next(line for line in out.splitlines() if "digest-test-ride" in line)
    assert row == "| ride_done | digest-test-ride | 1 | 1 | 100% | 4000 ms |"


def test_arrivals_reads_the_source_beside_the_page():
    out = section(digest.arrivals)
    assert any(line.startswith("| assistant | kana | ") for line in out.splitlines())


def test_use_splits_by_level_now_that_runs_carry_one():
    out = section(digest.use)
    row = next(line for line in out.splitlines() if "digesttest" in line)
    assert row == "| digesttest | N5 | 1 | 1 | 0 | 100% |"


def test_friction_lists_a_failed_area_per_status_and_the_install_answers():
    out = section(digest.friction)
    assert f"| {AREA} | 503 | 1 | 1 |" in out
    assert f"| {AREA} | 0 | 1 | 1 |" in out
    assert "| digest-test-accepted | 1 |" in out


def test_sessions_reads_length_and_screens_from_the_session_id():
    out = section(digest.sessions)
    assert "_Nothing yet._" not in out
    assert "1 min 30 s" in out
    assert "**Sessions per day**" in out


def test_time_spent_reads_engaged_minutes_per_screen_and_the_features():
    # Plan 218: screen_leave carries engaged ms, feature_use a count per
    # screen left. A route of its own so no other test's rows join it.
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            now = datetime.now(timezone.utc)
            events.write(cur, USER, [
                ("screen_leave", {"route": "/digest-test", "tab": "today", "ms": 90000}, now),
                ("screen_leave", {"route": "/digest-test", "tab": "today", "ms": 30000}, now),
                ("feature_use", {"feature": "speech", "action": "play", "route": "/digest-test", "n": 7}, now),
            ])
        conn.commit()
    finally:
        conn.close()
    out = section(digest.time_spent)
    assert "| /digest-test | 2.0 | 60.0 | 1 |" in out
    assert "**Features used**" in out
    assert "| speech | play |" in out


def test_messages_are_counted_by_kind_and_card_and_never_read():
    # Plan 222: the digest lands on a GitHub run page, so the words a
    # learner wrote never appear in it -- the kinds, the cards and how
    # many asked for an answer do.
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM feedback WHERE user_id = %s", (USER,))
            cur.execute(
                "INSERT INTO feedback (user_id, kind, body, reply) VALUES (%s, 'idea', %s, TRUE)",
                (USER, "digest-test-secret-words"),
            )
            cur.execute(
                "INSERT INTO feedback (user_id, kind, body, reasons, card_id) "
                "VALUES (%s, 'card', '', ARRAY['reading', 'meaning'], 'digest-test-card')",
                (USER,),
            )
        conn.commit()
        out = section(digest.messages)
    finally:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM feedback WHERE user_id = %s", (USER,))
        conn.commit()
        conn.close()
    assert "| digest-test-card | 1 | 1 | meaning, reading |" in out
    assert "digest-test-secret-words" not in out
    assert "read_feedback" in out


def test_duels_are_counted_and_name_nobody():
    # Plan 279: the sprints by what they were played against, how they
    # end, and the friends' and reports' gestures by kind -- never a
    # username, never who reported whom.
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            now = datetime.now(timezone.utc)
            events.write(cur, USER, [(name, events.clean(name, props), now) for name, props in [
                ("pvp_duel_start", {"kind": "ranked", "mode": "async", "level": "N5", "against": "ghost"}),
                ("pvp_duel_done", {"kind": "ranked", "mode": "async", "level": "N5", "outcome": "win",
                                   "rights": 12, "wait_h": 2.5}),
                ("pvp_report", {"reason": "spam"}),
            ]])
        conn.commit()
    finally:
        conn.close()
    out = section(digest.duels)
    assert "| ranked | ghost | 1 | 1 |" in out
    assert "| ranked | win | 1 | 2.5 |" in out
    assert "| pvp_report | spam | 1 |" in out
    assert "read_reports" in out
