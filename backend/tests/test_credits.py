"""
回数券 — the credits ledger (plan 069), on synthetic learners.

Every test runs on its own probe-<uuid> user so the rows it writes are
its own and are erased on the way out (delete_user_rows, the account
route's own plan). The economy's rules, one each: a new account is
arrives with a full card and is welcomed at the first ride's end, once
(plan 342), the welcome above the cap and spent down before the refill
has anything to do; the refill lands one credit
every REFILL_EVERY through the day and waits to be claimed (plan 141),
never past the cap, and a full tank banks nothing; a claim is paid out
once; a fare claims what has landed before it charges, and is charged
only after the scheduler accepted the review; a learning step's repeat
is charged nothing, the first sight and the graduated reviews are, and
the gate prices a run the same way; a kana card is paid when met and
its reviews ride free; Pro rides its reviews, Max everything; a
practice unit is paid once and waived by its mission; shadow mode
records what there is and never blocks; enforcement refuses with the
402 shapes; the plan's deck count; the learner's day follows their
clock; and the ledger is in the account's deletion plan.
"""
import uuid
from datetime import date, datetime, timedelta, timezone

import pytest

import core.auth as auth
from core import credits
from core.db import db_conn
from core.srs_instance import srs
from routes.account import PLAN, delete_user_rows


def _tables(plan):
    return [t for t, _c, _w in plan]


@pytest.fixture
def uid():
    user = f"probe-{uuid.uuid4()}"
    yield user
    credits.forget(user)
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            delete_user_rows(cur, user)
        conn.commit()
    finally:
        conn.close()


def _rows(user):
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT delta, reason, ref FROM credit_ledger WHERE user_id = %s ORDER BY id", (user,))
            return cur.fetchall()
    finally:
        conn.close()


def _set_profile(user, **cols):
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            sets = ", ".join(f"{k} = %s" for k in cols)
            cur.execute(f"UPDATE user_profiles SET {sets} WHERE user_id = %s", (*cols.values(), user))
        conn.commit()
    finally:
        conn.close()
    credits.forget(user)


# ── The seed and the refill ──────────────────────────────────────

EVERY = credits.REFILL_EVERY


def _clock_back(user, by):
    """Put the refill's clock `by` in the past: what an absence is."""
    _set_profile(user, credits_accrued_at=datetime.now(timezone.utc) - by)


def _down_to(user, n):
    """Spend the welcome down to `n` -- the refill only has anything to
    do under the cap -- with a grant, which also restarts the clock."""
    have = credits.read_fresh(user)["balance"]
    credits.grant(user, n - have, "test")
    assert credits.read_fresh(user)["balance"] == n


def test_a_new_account_arrives_with_a_full_card(uid):
    s = credits.summary(uid)
    assert s["balance"] == credits.CAP == 120
    assert s["cap"] == credits.CAP and s["dailyRefill"] == credits.DAILY_REFILL == 90
    assert s["signupBonus"] == credits.SIGNUP_BONUS
    assert s["plan"] == "free" and s["unlimited"] is False
    assert s["enforced"] is False
    assert _rows(uid) == [(credits.CAP, "grant", "arrival")]
    # Nothing is owed on top of it, and nothing is coming: the card is full.
    assert s["pending"] == 0
    assert s["nextCreditAt"] is None and s["fullAt"] is None
    assert credits.claim(uid)["claimed"] == 0
    assert _rows(uid) == [(credits.CAP, "grant", "arrival")]


def test_the_welcome_is_the_first_rides_end_and_is_paid_once(uid):
    credits.summary(uid)
    s = credits.welcome(uid)
    assert s["balance"] == credits.CAP + credits.SIGNUP_BONUS
    assert _rows(uid)[-1] == (credits.SIGNUP_BONUS, "grant", "welcome")
    # Deliberately over the cap -- the cap bounds the refill, not what a
    # learner may hold -- and paid once: a second end of the ride, a
    # change of plan, pays nothing.
    assert credits.SIGNUP_BONUS > credits.CAP
    assert credits.welcome(uid) is None
    _set_profile(uid, plan="pro")
    assert credits.welcome(uid) is None
    assert [r for r in _rows(uid) if r[2] == "welcome"] == [(credits.SIGNUP_BONUS, "grant", "welcome")]


def test_an_account_welcomed_by_the_old_rule_is_never_welcomed_again(uid):
    # Before plan 342 the welcome was paid at the first read, as the
    # ledger's first row; the row is what says it was paid.
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("INSERT INTO credit_ledger (user_id, delta, reason, ref) VALUES (%s, 200, 'grant', 'welcome')",
                        (uid,))
        conn.commit()
    finally:
        conn.close()
    credits.summary(uid)
    assert credits.welcome(uid) is None
    assert credits.read_fresh(uid)["balance"] == 200


def test_the_ride_pays_the_welcome_unless_it_was_skipped(client, uid):
    from tests.conftest import acting_as
    with acting_as(uid):
        credits.summary(uid)
        r = client.post("/api/onboarding/ride/done", json={"skipped": True})
        assert r.status_code == 200 and r.json()["credits"] is None
        assert not [row for row in _rows(uid) if row[2] == "welcome"]
        # Replayed from Settings and finished: paid, then.
        client.delete("/api/onboarding/ride/done")
        r = client.post("/api/onboarding/ride/done", json={"skipped": False})
        assert r.json()["credits"]["balance"] == credits.CAP + credits.SIGNUP_BONUS
        client.delete("/api/onboarding/ride/done")
        r = client.post("/api/onboarding/ride/done", json={"skipped": False})
        assert r.json()["credits"] is None
    assert len([row for row in _rows(uid) if row[2] == "welcome"]) == 1


def test_the_refill_is_a_plans_day_spread_over_the_day():
    assert credits.REFILL_EVERY == timedelta(minutes=16)
    assert credits.REFILL_EVERY * credits.DAILY_REFILL == timedelta(days=1)
    assert credits.refill_every("pro") == timedelta(minutes=8)
    assert credits.refill_every("pro") * credits.REFILL["pro"] == timedelta(days=1)
    assert (credits.REFILL, credits.REFILL_CAP) == ({"free": 90, "pro": 180}, {"free": 120, "pro": 250})
    assert credits.summary(auth.DEV_USER_ID)["refillEvery"] == 16 * 60


def test_the_accrual_rule():
    t0 = datetime(2026, 9, 1, 8, 0, tzinfo=timezone.utc)
    # One credit per whole 16 minutes; the minutes towards the next are
    # kept on the clock.
    assert credits.accrual(10, t0, t0 + timedelta(minutes=15)) == (0, t0)
    assert credits.accrual(10, t0, t0 + timedelta(minutes=16)) == (1, t0 + EVERY)
    assert credits.accrual(10, t0, t0 + timedelta(minutes=50)) == (3, t0 + 3 * EVERY)
    # Never past the cap, and a tank that fills drops the remainder:
    # the clock is `now`, not the last credit's minute.
    now = t0 + timedelta(hours=10)
    assert credits.accrual(credits.CAP - 4, t0, now) == (4, now)
    # A full tank does not read the clock at all.
    assert credits.accrual(credits.CAP, t0, now) == (0, t0)
    assert credits.accrual(credits.CAP + credits.SIGNUP_BONUS, t0, now) == (0, t0)
    # And a day of absence from empty is the day's ninety.
    assert credits.accrual(0, t0, t0 + timedelta(days=1))[0] == credits.DAILY_REFILL
    # Pro's day: twice as fast, to its own cap.
    assert credits.accrual(10, t0, t0 + timedelta(minutes=16), "pro") == (2, t0 + timedelta(minutes=16))
    assert credits.accrual(200, t0, now, "pro") == (50, now)
    assert credits.accrual(credits.CAP, t0, t0 + timedelta(minutes=16), "pro")[0] == 2


def test_the_schedule_names_the_next_credit_and_the_full_tank():
    t0 = datetime(2026, 9, 1, 8, 0, tzinfo=timezone.utc)
    assert credits.schedule(110, 0, t0) == (t0 + EVERY, t0 + 10 * EVERY)
    assert credits.schedule(110, 4, t0) == (t0 + EVERY, t0 + 6 * EVERY)
    assert credits.schedule(110, 10, t0) == (None, None)
    assert credits.schedule(credits.CAP + credits.SIGNUP_BONUS, 0, t0) == (None, None)
    assert credits.schedule(240, 0, t0, "pro") == (t0 + timedelta(minutes=8), t0 + timedelta(minutes=80))


def test_a_clock_set_under_the_old_rule_starts_from_the_balance(uid):
    # The owner's call (plan 342): an account the 30 a day and the 50
    # filled is not paid at once what the bigger tank has room for.
    credits.summary(uid)
    _down_to(uid, 40)
    _set_profile(uid, credits_rule=None, credits_accrued_at=datetime.now(timezone.utc) - timedelta(days=3))
    s = credits.summary(uid)
    assert s["balance"] == 40 and s["pending"] == 0
    assert datetime.fromisoformat(s["nextCreditAt"]) - datetime.now(timezone.utc) > EVERY - timedelta(minutes=1)
    # Moved once: from there the refill runs as any other.
    _clock_back(uid, 2 * EVERY)
    assert credits.summary(uid)["pending"] == 2


def test_the_refill_lands_through_the_day_and_waits_to_be_claimed(uid):
    credits.summary(uid)
    _down_to(uid, 10)
    rows = len(_rows(uid))
    # Fifty minutes away: three credits have landed. Reading the
    # balance counts them and writes nothing.
    _clock_back(uid, timedelta(minutes=50))
    s = credits.summary(uid)
    assert s["balance"] == 10 and s["pending"] == 3
    assert len(_rows(uid)) == rows
    assert credits.balance(uid) == 13  # what a fare can draw on
    # 50 minutes is three credits and two minutes towards the fourth,
    # so the next is 14 minutes off, and the tank is full once the
    # others have landed after it.
    nxt = datetime.fromisoformat(s["nextCreditAt"])
    full = datetime.fromisoformat(s["fullAt"])
    assert timedelta(minutes=13) < nxt - datetime.now(timezone.utc) <= timedelta(minutes=14)
    assert full - nxt == (credits.CAP - 13 - 1) * EVERY
    # The claim writes them as one refill row, and only once.
    c = credits.claim(uid)
    assert c["claimed"] == 3 and c["balance"] == 13 and c["pending"] == 0
    assert _rows(uid)[-1] == (3, "refill", None)
    assert credits.claim(uid)["claimed"] == 0
    assert len(_rows(uid)) == rows + 1
    # The minutes towards the fourth were kept.
    assert credits.summary(uid)["nextCreditAt"] == s["nextCreditAt"]


def test_the_refill_holds_at_the_cap_and_a_full_tank_banks_nothing(uid):
    credits.summary(uid)
    _down_to(uid, credits.CAP - 5)
    # A day away: the 90 of it would overflow, so the 5 that fit land.
    _clock_back(uid, timedelta(days=1))
    s = credits.summary(uid)
    assert s["pending"] == 5 and s["nextCreditAt"] is None and s["fullAt"] is None
    assert credits.claim(uid)["balance"] == credits.CAP
    # Full, the clock does not run: a week later nothing is owed...
    _clock_back(uid, timedelta(days=7))
    assert credits.summary(uid)["pending"] == 0
    # ...and the fare that takes it back under the cap starts the clock
    # from that moment, not from a week ago.
    assert credits.spend(uid, 1, "c1")["balance"] == credits.CAP - 1
    s = credits.summary(uid)
    assert s["pending"] == 0
    assert datetime.fromisoformat(s["nextCreditAt"]) - datetime.now(timezone.utc) > EVERY - timedelta(minutes=1)


def test_a_balance_over_the_cap_is_spent_down_before_the_refill_resumes(uid):
    credits.summary(uid)
    credits.welcome(uid)
    # A balance over the cap (the welcome on a full card) takes nothing,
    # however long away.
    _clock_back(uid, timedelta(days=3))
    assert credits.summary(uid)["pending"] == 0
    # Spent down to the cap exactly, still nothing.
    credits.grant(uid, -credits.SIGNUP_BONUS, "test")
    _clock_back(uid, timedelta(days=3))
    assert credits.summary(uid)["pending"] == 0
    # The fare that takes it under starts the refill, from then.
    credits.spend(uid, 1, "c1")
    assert credits.summary(uid)["pending"] == 0
    _clock_back(uid, EVERY)
    assert credits.summary(uid)["pending"] == 1


def test_two_workers_claiming_at_once_pay_out_once(uid):
    # The clock's conditional UPDATE is the lock: the second worker's
    # UPDATE waits on the first's row, finds the clock moved when it
    # commits, and pays nothing -- it reports the first one's balance.
    import threading
    credits.summary(uid)
    _down_to(uid, 10)
    _clock_back(uid, 3 * EVERY)
    first, second = db_conn(), db_conn()
    try:
        now = datetime.now(timezone.utc)
        with first.cursor() as cur:
            a = credits._settle(cur, uid, now, claim=True)
        got = {}

        def race():
            with second.cursor() as cur:
                got["b"] = credits._settle(cur, uid, now, claim=True)
            second.commit()

        t = threading.Thread(target=race)
        t.start()
        t.join(0.3)
        assert t.is_alive()  # waiting on the first worker's row lock
        first.commit()
        t.join(5)
        assert not t.is_alive()
    finally:
        first.close()
        second.close()
    credits.forget(uid)
    assert a["claimed"] == 3 and got["b"]["claimed"] == 0
    assert got["b"]["balance"] == 13
    assert [r for r in _rows(uid) if r[1] == "refill"] == [(3, "refill", None)]


def test_a_fare_claims_what_has_landed_before_it_charges(uid, monkeypatch):
    monkeypatch.setattr(credits, "ENFORCE", True)
    credits.summary(uid)
    _down_to(uid, 0)
    # Nothing in the balance, two credits landed and unclaimed: the fare
    # is not refused, because they are the learner's.
    _clock_back(uid, 2 * EVERY)
    assert credits.spend(uid, 1, "c1") == {"balance": 1, "unlimited": False}
    assert [(d, r) for d, r, _f in _rows(uid)][-2:] == [(2, "refill"), (-1, "review")]
    assert credits.summary(uid)["pending"] == 0


def test_a_clock_from_before_the_refill_filled_starts_where_the_lump_left_off(uid):
    # An account from the midnight rule: its last lump taken two days
    # ago, the clock never run. It is owed from the midnight after that
    # day -- a day and a bit, capped like any other absence.
    credits.summary(uid)
    _down_to(uid, 0)
    _set_profile(uid, credits_accrued_at=None, tz_offset_min=0,
                 credits_refilled_on=datetime.now(timezone.utc).date() - timedelta(days=2))
    assert credits.summary(uid)["pending"] >= credits.DAILY_REFILL
    # Refilled today, it starts filling now rather than at a midnight
    # that no longer means anything.
    _set_profile(uid, credits_accrued_at=None, tz_offset_min=0,
                 credits_refilled_on=datetime.now(timezone.utc).date())
    s = credits.summary(uid)
    assert s["pending"] == 0
    assert datetime.fromisoformat(s["nextCreditAt"]) - datetime.now(timezone.utc) > EVERY - timedelta(minutes=1)
    # A profile that never took a lump either starts now as well.
    _set_profile(uid, credits_accrued_at=None, credits_refilled_on=None)
    assert credits.summary(uid)["pending"] == 0


def test_the_claim_route(client):
    user = auth.DEV_USER_ID
    body = client.post("/api/credits/claim").json()
    assert body["claimed"] >= 0 and body["pending"] == 0
    assert client.post("/api/credits/claim").json()["claimed"] == 0
    got = client.get("/api/credits").json()
    assert got["balance"] == credits.read_fresh(user)["balance"]
    for key in ("pending", "nextCreditAt", "fullAt", "refillEvery"):
        assert key in got


def test_the_learners_day_is_their_midnight():
    # 23:30 UTC on the 1st is already the 2nd for a learner at UTC+1,
    # and still the 1st at UTC-5.
    at = datetime(2026, 9, 1, 23, 30, tzinfo=timezone.utc)
    assert credits.local_today(60, at) == date(2026, 9, 2)
    assert credits.local_today(-300, at) == date(2026, 9, 1)
    assert credits.local_today(None, at) == date(2026, 9, 1)
    # The next midnight -- when the daily allowances elsewhere reset --
    # as a UTC instant.
    assert credits.next_midnight(60, at) == datetime(2026, 9, 2, 23, 0, tzinfo=timezone.utc)
    assert credits.next_midnight(0, at) == datetime(2026, 9, 2, 0, 0, tzinfo=timezone.utc)


# ── The fare ───────────────────────────────────────────────────

def test_a_review_costs_one_credit_after_the_scheduler_accepts_it(client):
    user = auth.DEV_USER_ID
    before = credits.read_fresh(user)["balance"]
    # Vocab, not kana: the kana line rides free now, so it is no longer
    # a witness for "a review costs a credit" (see below for its own).
    # A card never met, so its review is a first sight and paid (a
    # learning step's repeat would ride free, below).
    card = f"probe_credit_card_{uuid.uuid4().hex[:8]}"
    r = client.post("/api/vocab/review", json={"card_id": card, "mode": "vocab.flashcard.f2b", "quality": 4})
    assert r.status_code == 200
    body = r.json()
    assert body["credits"] == {"balance": before - 1, "unlimited": False}
    assert credits.read_fresh(user)["balance"] == before - 1
    # A rejected review is not a ride: the mode is refused before the
    # scheduler, and nothing is charged.
    r = client.post("/api/today/review", json={"card_id": card, "mode": "banana", "quality": 4})
    assert r.status_code == 400
    assert credits.read_fresh(user)["balance"] == before - 1
    # The fare is in every review response, and the summary beside the
    # run's total -- at most it, never past it: the free lanes count
    # into what the run CLEARS and out of what it COSTS.
    today = client.get("/api/today").json()
    assert 0 <= today["fare"] <= today["total"]
    assert today["credits"]["balance"] == before - 1
    assert client.get("/api/credits").json()["balance"] == before - 1


# ── 折り返し — a learning step's repeat rides free ───────────────

def _is_learning(card_id, mode="vocab.flashcard.f2b"):
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT is_learning FROM card_modes WHERE card_id = %s AND mode = %s", (card_id, mode))
            return cur.fetchone()[0]
    finally:
        conn.close()


def _review(client, card, quality, mode="vocab.flashcard.f2b"):
    r = client.post("/api/vocab/review", json={"card_id": card, "mode": mode, "quality": quality})
    assert r.status_code == 200
    return r.json()


def test_the_repeat_rule():
    assert not srs.is_repeat(0, True)      # the first sight: paid
    assert srs.is_repeat(1, True)          # a learning step again: free
    assert srs.is_repeat(9, True)          # relearning a lapse: free
    assert not srs.is_repeat(9, False)     # graduated: paid


def test_the_card_fares_by_plan():
    fare = credits.card_fare
    # Free: a card met and a card back are a credit each; a repeat nothing.
    assert fare("free", "vocab", True, False) == 1
    assert fare("free", "vocab", False, False) == 1
    assert fare("free", "vocab", False, True) == 0
    # Pro rides its reviews and pays the cards it meets.
    assert fare("pro", "vocab.flashcard.f2b", True, False) == 1
    assert fare("pro", "vocab.flashcard.f2b", False, False) == 0
    # Max pays nothing at all.
    assert fare("max", "grammar", True, False) == 0
    assert fare("max", "grammar", False, False) == 0
    # A plan nobody knows is priced as Free, never as nothing.
    assert fare("gold", "vocab", False, False) == 1


def test_only_the_first_sight_and_the_graduated_reviews_are_paid(client, uid):
    from tests.conftest import acting_as
    card = f"probe_fare_{uuid.uuid4().hex[:8]}"
    with acting_as(uid):
        start = credits.read_fresh(uid)["balance"]
        # Met: paid. Perfect climbs two steps, so the next graduates it.
        body = _review(client, card, 5)
        assert body["credits"]["balance"] == start - 1
        # A learning step's repeat, graduating the card: free.
        body = _review(client, card, 5)
        assert body["credits"]["balance"] == start - 1
        assert _is_learning(f"{uid}:{card}") is False
        # Graduated, asked again and missed: paid -- it was graduated
        # when it was asked.
        body = _review(client, card, 1)
        assert body["credits"]["balance"] == start - 2
        # The relearning that miss sent it into: free.
        body = _review(client, card, 4)
        assert body["credits"]["balance"] == start - 2
    # Two rows, one a card met and one a card back: no row of zero for a
    # repeat (plan 342 names the first apart).
    assert [r[1] for r in _rows(uid) if r[2] == f"{uid}:{card}"] == ["new_card", "review"]


def test_on_pro_a_card_back_rides_free_and_a_card_met_does_not(client, uid):
    from tests.conftest import acting_as
    card = f"probe_pro_{uuid.uuid4().hex[:8]}"
    credits.summary(uid)
    _set_profile(uid, plan="pro")
    with acting_as(uid):
        start = credits.read_fresh(uid)["balance"]
        assert _review(client, card, 5)["credits"]["balance"] == start - 1   # met
        _review(client, card, 5)                                               # graduates
        assert _review(client, card, 1)["credits"]["balance"] == start - 1   # back: free
    assert [r[1] for r in _rows(uid) if r[2] == f"{uid}:{card}"] == ["new_card"]


def test_the_gate_prices_a_repeat_at_nothing(client, uid, monkeypatch):
    from study import card_index
    from tests.conftest import acting_as
    mode = "vocab.flashcard.f2b"
    learning, graduated = card_index.raw_ids("vocab", "N5", mode)[:2]
    with acting_as(uid):
        credits.summary(uid)
        _review(client, learning, 4, mode)          # in its steps
        _review(client, graduated, 5, mode)
        _review(client, graduated, 5, mode)         # graduated
        assert _is_learning(f"{uid}:{graduated}") is False
        conn = db_conn()
        try:
            with conn.cursor() as cur:
                cur.execute("UPDATE card_modes SET next_review = NOW() - INTERVAL '1 minute' "
                            "WHERE card_id LIKE %s", (f"{uid}:%",))
            conn.commit()
        finally:
            conn.close()
        # No pace stored, so no ration: the run is the two due cards.
        today = client.get("/api/today").json()
        assert today["total"] == 2
        # One is a repeat: the run clears two and costs one.
        assert today["fare"] == 1
        (lane,) = today["lanes"]
        assert (lane["free"], lane["freeCards"]) == (False, 1)
        # On Pro both ride free: the lane is free whole.
        _set_profile(uid, plan="pro")
        today = client.get("/api/today").json()
        assert today["fare"] == 0
        (lane,) = today["lanes"]
        assert (lane["free"], lane["freeCards"]) == (True, 2)
        _set_profile(uid, plan="free")
        # Under enforcement at zero, the repeat still boards and the
        # graduated card waits for the refill.
        credits.grant(uid, -credits.read_fresh(uid)["balance"], "test")
        monkeypatch.setattr(credits, "ENFORCE", True)
        cards = client.get("/api/today/cards", params={"count": 10}).json()["cards"]
        assert [c["card_id"] for c in cards] == [learning]


# ── 仮名 — a kana card is paid when it is met, its reviews ride free ──

def test_the_kana_line_rides_its_reviews_free():
    # The rule itself: one table, read by every review endpoint.
    assert credits.FREE_REVIEW_SOURCES == frozenset({"kana"})
    for plan in ("free", "pro"):
        assert credits.card_fare(plan, "kana", True, False) == 1, plan
        assert credits.card_fare(plan, "kana.flashcard.f2b", False, False) == 0, plan
        assert credits.card_fare(plan, "kana.write_kana", False, False) == 0, plan
    for paid in ("vocab.flashcard.f2b", "kanji.readings", "grammar.fill_in",
                 "standard.flashcard.f2b", "vocab", "kanji", "grammar", "personal"):
        assert credits.card_fare("free", paid, False, False) == 1, paid
    # A source is matched whole, and a missing one is not a free review.
    assert not credits.is_free_review("kanamoji.flashcard.f2b")
    assert credits.card_fare("free", None, False, False) == 1
    assert credits.card_fare("free", "", False, False) == 1
    # And the client is told rather than left to mirror it in the dark
    # (frontend/src/domain/credits.js).
    p = credits.summary(auth.DEV_USER_ID)["prices"]
    assert p["freeReviewSources"] == ["kana"] and (p["new"], p["due"]) == (1, 1)
    assert p["practice"] == credits.PRACTICE_FARES


def test_a_kana_card_is_paid_when_met_and_its_reviews_ride_free(client, uid):
    from tests.conftest import acting_as
    body = {"card_id": "kana_\u3042", "mode": "kana.flashcard.f2b", "quality": 5}
    with acting_as(uid):
        before = credits.read_fresh(uid)["balance"]
        # Met: a new card's credit (plan 342; it rode free before).
        r = client.post("/api/kana/review", json=body)
        assert r.status_code == 200
        assert r.json()["credits"] == {"balance": before - 1, "unlimited": False}
        client.post("/api/kana/review", json=body)      # a repeat, graduating it
        rows = len(_rows(uid))
        # Back, graduated: nothing, and no row of zero -- in its section
        # and in the daily queue, which prices the same card the same.
        for path in ("/api/kana/review", "/api/today/review"):
            r = client.post(path, json=body)
            assert r.status_code == 200
            assert r.json()["credits"] == {"balance": before - 1, "unlimited": False}
        assert len(_rows(uid)) == rows
    assert [r[1] for r in _rows(uid) if r[2] == f"{uid}:kana_\u3042"] == ["new_card"]


def test_the_queue_prices_the_card_and_not_the_mode_key_it_is_sent(client, uid):
    # A free review is not something a payload gets to ask for. The
    # mixed queue is the one endpoint that must read the mode off the
    # client, so it prices the CARD -- card_index answers which source a
    # (card, mode) pair really belongs to -- and anything it cannot
    # place is priced as no free line.
    from routes.today import _review_source
    from tests.conftest import acting_as
    assert _review_source("kana_\u3042", "kana.flashcard.f2b") == "kana"
    assert _review_source("probe_not_a_card", "kana.flashcard.f2b") == "personal"
    assert _review_source("custom_1_abc", "kana.flashcard.f2b") == "personal"
    # And through the route: a card it cannot place, met then back
    # graduated under `kana.*`, pays both times.
    card = f"probe_not_a_card_{uuid.uuid4().hex[:8]}"
    with acting_as(uid):
        before = credits.read_fresh(uid)["balance"]
        for q in (5, 5, 1):
            r = client.post("/api/today/review", json={"card_id": card, "mode": "kana.flashcard.f2b", "quality": q})
            assert r.status_code == 200
        assert credits.read_fresh(uid)["balance"] == before - 2


def test_enforcement_never_refuses_a_free_review(uid, monkeypatch):
    monkeypatch.setattr(credits, "ENFORCE", True)
    credits.summary(uid)
    _down_to(uid, 0)
    # The paid fare is refused at zero -- the rule the 402 exists for...
    with pytest.raises(credits.OutOfCredits):
        credits.spend_review(uid, "vocab", {"first": False, "repeat": False}, "c1")
    # ...and a free one is not a fare at all, so there is nothing to
    # refuse: an empty balance still rides a kana review and a repeat.
    assert credits.spend_review(uid, "kana", {"first": False, "repeat": False}, "c2") == {
        "balance": 0, "unlimited": False,
    }
    assert credits.spend_review(uid, "vocab", {"first": False, "repeat": True}, "c3") == {
        "balance": 0, "unlimited": False,
    }
    assert [r[1] for r in _rows(uid)] == ["grant", "grant"]


def test_shadow_mode_records_what_there_is_and_never_blocks(uid, caplog):
    credits.summary(uid)
    _down_to(uid, 1)
    assert credits.spend(uid, 1, "c1") == {"balance": 0, "unlimited": False}
    # Empty, and still not refused: the ledger records nothing (there
    # was nothing to record), the balance never goes below zero, and
    # the refusal that WOULD have happened is logged.
    with caplog.at_level("INFO", logger="core.credits"):
        assert credits.spend(uid, 1, "c2") == {"balance": 0, "unlimited": False}
    assert "would have blocked" in caplog.text
    assert credits.balance(uid) == 0
    fares = lambda: [d for d, r, _f in _rows(uid) if r == "review"]
    assert fares() == [-1]
    # Three credits with two left: the two are charged, not three.
    credits.grant(uid, 2, "test")
    assert credits.spend(uid, 3, "c3")["balance"] == 0
    assert fares() == [-1, -2]
    # A card met that would have waited is a stop of its own kind.
    credits.spend_review(uid, "vocab", {"first": True, "repeat": False}, "c4")
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT kind, cards FROM credit_stops WHERE user_id = %s ORDER BY id", (uid,))
            assert cur.fetchall() == [("review", 1), ("review", 1), ("new_card", 1)]
    finally:
        conn.close()


def test_enforcement_refuses_with_the_402_shapes(uid, monkeypatch):
    monkeypatch.setattr(credits, "ENFORCE", True)
    credits.summary(uid)
    _down_to(uid, 0)
    with pytest.raises(credits.OutOfCredits) as e:
        credits.spend(uid, 1, "c1")
    assert e.value.balance == 0 and e.value.next_credit_at.endswith("+00:00")
    assert _rows(uid)[-1][1] == "grant"  # nothing charged
    # The plan's counts.
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            for i in range(credits.FREE_DECKS):
                cur.execute("INSERT INTO decks (user_id, name, type) VALUES (%s, %s, 'standard')", (uid, f"d{i}"))
            with pytest.raises(credits.LimitReached) as e:
                credits.check_deck_limit(cur, uid)
            assert e.value.what == "decks" and e.value.limit == credits.FREE_DECKS
            credits.check_card_limit(cur, uid, adding=credits.FREE_CARDS)
            with pytest.raises(credits.LimitReached):
                credits.check_card_limit(cur, uid, adding=credits.FREE_CARDS + 1)
        conn.rollback()
    finally:
        conn.close()


def test_every_door_is_open_on_every_plan(client, monkeypatch):
    # Plan 342: the pass gate is gone. Under enforcement a free learner
    # reaches the practice routers; what a plan sets there is its fares.
    monkeypatch.setattr(credits, "ENFORCE", True)
    credits.forget(auth.DEV_USER_ID)
    assert client.get("/api/reading/history").status_code == 200
    credits.forget(auth.DEV_USER_ID)


def test_the_402s_reach_the_client_flat(client, uid, monkeypatch):
    # The route-level shape, through the app's handlers: a card met on
    # an empty balance, refused.
    from tests.conftest import acting_as
    monkeypatch.setattr(credits, "ENFORCE", True)
    credits.summary(uid)
    _down_to(uid, 0)
    with acting_as(uid):
        r = client.post("/api/vocab/review", json={"card_id": f"probe_402_{uuid.uuid4().hex[:8]}",
                                                   "mode": "vocab.flashcard.f2b", "quality": 4})
    assert r.status_code == 402
    assert r.json()["detail"] == "out_of_credits" and r.json()["balance"] == 0


def test_max_never_spends_and_prints_no_balance(uid):
    credits.summary(uid)
    for plan in ("max", "pass"):       # a pass set by hand reads as Max
        _set_profile(uid, plan=plan, plan_until=None)
        s = credits.summary(uid)
        assert s["unlimited"] is True and s["balance"] is None and s["plan"] == "max"
        assert credits.spend(uid, 1, "c1") == {"balance": None, "unlimited": True}
        assert credits.pay_practice(uid, "reading", "r1")["paid"] == 0
    assert [r[1] for r in _rows(uid)] == ["grant"]
    assert credits.deck_limit(uid) == credits.PASS_DECKS
    # An expired plan is Free again.
    _set_profile(uid, plan="max", plan_until=datetime.now(timezone.utc) - timedelta(days=1))
    assert credits.summary(uid)["unlimited"] is False
    assert credits.entitlement(uid) == "free"


def test_pro_refills_its_own_day_to_its_own_cap(uid):
    credits.summary(uid)
    _set_profile(uid, plan="pro")
    s = credits.summary(uid)
    assert s["plan"] == "pro" and s["cap"] == 250 and s["dailyRefill"] == 180
    assert s["refillEvery"] == 8 * 60 and s["prices"]["due"] == 0
    # The card it arrived with is Free's; the bigger tank fills from it.
    _clock_back(uid, timedelta(minutes=80))
    assert credits.summary(uid)["pending"] == 10
    assert credits.deck_limit(uid) == credits.DECK_LIMITS["pro"]
    # Back on Free with 130: over Free's cap, the refill waits.
    credits.claim(uid)
    _set_profile(uid, plan="free")
    _clock_back(uid, timedelta(days=1))
    assert credits.summary(uid)["pending"] == 0


# ── 練習 — a practice unit's fare (plan 342) ──────────────────────

def test_a_practice_unit_is_paid_once_its_ref_and_waived_by_its_mission(uid, monkeypatch):
    credits.summary(uid)
    start = credits.read_fresh(uid)["balance"]
    assert credits.pay_practice(uid, "comprehension", "41")["paid"] == 2
    # The same ref is paid once.
    assert credits.pay_practice(uid, "comprehension", "41")["paid"] == 0
    assert credits.pay_practice(uid, "reading", "7")["paid"] == 1
    assert credits.read_fresh(uid)["balance"] == start - 3
    assert [(d, r, f) for d, r, f in _rows(uid) if r == "practice"] == [
        (-2, "practice", "comprehension:41"), (-1, "practice", "reading:7")]
    # A mission open for it waives it.
    from study import missions
    monkeypatch.setattr(missions, "waives_on", lambda cur, u, key, **kw: key == "dictation")
    assert credits.pay_practice(uid, "dictation", "9")["paid"] == 0
    assert credits.pay_practice(uid, "translation", "9")["paid"] == 1


def test_the_tz_offset_lands_on_the_profile(client):
    r = client.patch("/api/profile/learning", json={"tzOffsetMin": 120})
    assert r.status_code == 200 and r.json()["tzOffsetMin"] == 120
    assert client.patch("/api/profile/learning", json={"tzOffsetMin": 9000}).status_code == 422


def test_the_ledger_is_in_the_deletion_plan():
    assert "credit_ledger" in _tables(PLAN)
    assert _tables(PLAN).index("credit_ledger") < _tables(PLAN).index("user_profiles")


def test_a_refund_to_a_learner_erased_since_makes_no_account_again(uid):
    # A duel's fare given back once its closing is committed, to a
    # learner erased in the meantime: no profile, no welcome, no row.
    credits.refund(uid, 2, "duel", "duel:1")
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT COUNT(*) FROM user_profiles WHERE user_id = %s", (uid,))
            assert cur.fetchone()[0] == 0
    finally:
        conn.close()
    assert _rows(uid) == []
    # A learner still here is given it back.
    credits.summary(uid)
    credits.refund(uid, 2, "duel", "duel:1")
    assert _rows(uid)[-1] == (2, "duel", "duel:1")


def test_the_free_line_reviews_only_its_own_cards(client):
    # The kana endpoint prices by its own line, so it must refuse what
    # is not a kana card: a vocab card posted there -- under its own
    # mode or under a kana one -- would be rescheduled and paid XP for
    # nothing. Refused before the scheduler, so nothing moves.
    user = auth.DEV_USER_ID
    before = credits.read_fresh(user)["balance"]
    card = f"probe_free_ride_{uuid.uuid4().hex[:8]}"
    for body in (
        {"card_id": card, "mode": "vocab.flashcard.f2b", "quality": 4},
        {"card_id": card, "mode": "kana.flashcard.f2b", "quality": 4},
        {"card_id": "kana_あ", "mode": "banana", "quality": 4},
    ):
        r = client.post("/api/kana/review", json=body)
        assert r.status_code == 400, body
    assert credits.read_fresh(user)["balance"] == before
    assert srs.get_bulk_stats([f"{user}:{card}"], "vocab.flashcard.f2b") in ({}, {f"{user}:{card}": "new"})
    assert srs.get_bulk_stats([f"{user}:{card}"], "kana.flashcard.f2b") in ({}, {f"{user}:{card}": "new"})


@pytest.mark.parametrize("line", ["vocab", "kanji", "grammar"])
def test_a_section_review_refuses_another_lines_mode(client, line):
    card = f"probe_cross_line_{uuid.uuid4().hex[:8]}"
    for mode in ("kana.flashcard.f2b", "banana"):
        r = client.post(f"/api/{line}/review", json={"card_id": card, "mode": mode, "quality": 4})
        assert r.status_code == 400, (line, mode)
