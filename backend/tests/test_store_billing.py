"""課金 — the stores' side of a plan (plan 354): RevenueCat's webhook, the
sync it triggers, and the plan the credits read from it. RevenueCat is
never called: core.store_billing.fetch is patched with a subscriber."""
import uuid
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

import pytest

import core.store_billing as sb
import routes.account as account
from core import credits
from core.db import db_conn

NOW = datetime.now(timezone.utc)
AUTH = "Bearer test-hook-secret"


def _iso(d):
    return d.strftime("%Y-%m-%dT%H:%M:%SZ")


def subscriber(**ents):
    """A RevenueCat subscriber whose entitlements are {id: expiry}."""
    return {"entitlements": {
        k: {"expires_date": None if v is None else _iso(v), "grace_period_expires_date": None,
            "product_identifier": f"tsuji_{k}_monthly", "purchase_date": _iso(NOW - timedelta(days=3))}
        for k, v in ents.items()
    }, "subscriptions": {}}


@pytest.fixture
def configured(monkeypatch):
    monkeypatch.setenv("REVENUECAT_WEBHOOK_AUTH", AUTH)
    monkeypatch.setenv("REVENUECAT_API_KEY", "sk_test")


@pytest.fixture
def learner():
    made = []

    def make(plan=None, until=None):
        user = f"bill-{uuid.uuid4().hex[:10]}"
        from routes.profile import ensure_profile_row
        ensure_profile_row(user)
        conn = db_conn()
        try:
            with conn.cursor() as cur:
                cur.execute("UPDATE user_profiles SET plan = COALESCE(%s, plan), plan_until = %s "
                            "WHERE user_id = %s", (plan, until, user))
            conn.commit()
        finally:
            conn.close()
        made.append(user)
        return user

    yield make
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            for user in made:
                for table in ("store_events", "credit_ledger", "event_log", "user_profiles"):
                    cur.execute(f"DELETE FROM {table} WHERE user_id = %s", (user,))
        conn.commit()
    finally:
        conn.close()
    for user in made:
        credits.forget(user)


def _rows(user):
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT type, store, price_usd FROM store_events WHERE user_id = %s ORDER BY at", (user,))
            return cur.fetchall()
    finally:
        conn.close()


def _event(user, kind="INITIAL_PURCHASE", **extra):
    return {"api_version": "1.0", "event": {
        "id": extra.pop("id", uuid.uuid4().hex), "type": kind, "app_user_id": user,
        "original_app_user_id": user, "aliases": [user], "store": "APP_STORE",
        "environment": "SANDBOX", "product_id": "tsuji_pro_yearly", "period_type": "TRIAL",
        "price": 0, "currency": "EUR", "price_in_purchased_currency": 0,
        "event_timestamp_ms": int(NOW.timestamp() * 1000), **extra}}


# ── What an entitlement is worth ──────────────────────────────────────

def test_an_active_entitlement_is_its_plan_and_the_higher_wins():
    assert sb.plan_of(subscriber(pro=NOW + timedelta(days=30)), NOW) == ("pro", NOW.replace(microsecond=0) + timedelta(days=30))
    plan, _ = sb.plan_of(subscriber(pro=NOW + timedelta(days=30), max=NOW + timedelta(days=2)), NOW)
    assert plan == "max"


def test_an_expired_entitlement_is_none_and_a_grace_period_keeps_it():
    assert sb.plan_of(subscriber(pro=NOW - timedelta(hours=1)), NOW) == (None, None)
    sub = subscriber(pro=NOW - timedelta(hours=1))
    sub["entitlements"]["pro"]["grace_period_expires_date"] = _iso(NOW + timedelta(days=6))
    assert sb.plan_of(sub, NOW)[0] == "pro"


def test_an_entitlement_without_expiry_is_for_good_and_an_unknown_one_is_nothing():
    assert sb.plan_of(subscriber(max=None), NOW) == ("max", None)
    assert sb.plan_of(subscriber(gold=NOW + timedelta(days=9)), NOW) == (None, None)
    assert sb.plan_of({}, NOW) == (None, None)


def test_the_ids_an_event_names_leave_out_revenuecats_anonymous_ones():
    ev = {"app_user_id": "a", "original_app_user_id": "$RCAnonymousID:12", "aliases": ["a", "b"],
          "transferred_from": ["c"], "transferred_to": "a"}
    assert sb.named(ev) == ["a", "b", "c"]


# ── The plan the credits read ─────────────────────────────────────────

def test_the_better_of_the_given_and_the_bought_plan_is_ridden():
    bits = {"plan": "max", "plan_until": NOW + timedelta(days=7), "store_plan": "pro", "store_until": NOW + timedelta(days=30)}
    assert credits._plan_of(bits, NOW) == "max"
    # The week of Max ends on the Pro that was paid for, not on Free.
    assert credits._plan_of(bits, NOW + timedelta(days=8)) == "pro"
    assert credits._plan_of({**bits, "plan": "free", "plan_until": None}, NOW) == "pro"


def test_a_bought_plan_is_read_a_day_past_its_expiry_for_a_late_renewal():
    bits = {"plan": "free", "plan_until": None, "store_plan": "pro", "store_until": NOW - timedelta(hours=2)}
    assert credits._plan_of(bits, NOW) == "pro"
    assert credits._plan_of({**bits, "store_until": NOW - timedelta(days=2)}, NOW) == "free"
    assert credits._plan_of({**bits, "store_plan": "gold"}, NOW) == "free"


# ── The webhook ───────────────────────────────────────────────────────

def test_the_webhook_is_off_without_its_variables(client, monkeypatch, learner):
    monkeypatch.delenv("REVENUECAT_WEBHOOK_AUTH", raising=False)
    monkeypatch.delenv("REVENUECAT_API_KEY", raising=False)
    r = client.post("/api/billing/revenuecat", json=_event(learner()), headers={"Authorization": AUTH})
    assert r.status_code == 503


def test_the_webhook_refuses_a_wrong_header(client, configured, learner):
    user = learner()
    for header in ({}, {"Authorization": "Bearer nope"}):
        r = client.post("/api/billing/revenuecat", json=_event(user), headers=header)
        assert r.status_code == 401
    assert _rows(user) == []


def test_a_purchase_is_kept_once_however_often_it_comes_and_the_plan_is_ridden(client, configured, learner):
    user = learner()
    body = _event(user, id="evt-" + uuid.uuid4().hex)
    with patch.object(sb, "fetch", return_value=subscriber(pro=NOW + timedelta(days=37))) as fetch:
        for _ in range(2):
            r = client.post("/api/billing/revenuecat", json=body, headers={"Authorization": AUTH})
            assert r.status_code == 200
    assert fetch.call_count == 2
    assert _rows(user) == [("INITIAL_PURCHASE", "APP_STORE", 0)]
    credits.forget(user)
    assert credits.entitlement(user) == "pro"


def test_an_expiration_brings_the_store_plan_down_and_leaves_the_given_one(client, configured, learner):
    user = learner(plan="max", until=NOW + timedelta(days=3))
    with patch.object(sb, "fetch", return_value=subscriber(pro=NOW - timedelta(days=3))):
        r = client.post("/api/billing/revenuecat", json=_event(user, "EXPIRATION"), headers={"Authorization": AUTH})
    assert r.status_code == 200
    assert sb.stored(user) == {"plan": None, "until": None}
    credits.forget(user)
    assert credits.entitlement(user) == "max"  # the referral's week stands


def test_a_sync_that_fails_is_a_failure_revenuecat_retries(client, configured, learner):
    user = learner()
    with patch.object(sb, "fetch", return_value=None):
        r = client.post("/api/billing/revenuecat", json=_event(user), headers={"Authorization": AUTH})
    assert r.status_code == 502
    assert len(_rows(user)) == 1  # kept: the retry adds nothing


def test_a_transfer_syncs_both_learners_and_strangers_are_ignored(client, configured, learner):
    a, b = learner(), learner()
    body = _event(b, "TRANSFER", transferred_from=[a], transferred_to=[b])
    body["event"]["aliases"] = [b, "not-a-learner"]
    with patch.object(sb, "fetch", return_value=subscriber()) as fetch:
        r = client.post("/api/billing/revenuecat", json=body, headers={"Authorization": AUTH})
    assert r.status_code == 200
    assert sorted(c.args[0] for c in fetch.call_args_list) == sorted([a, b])


def test_a_test_event_and_a_bad_body_change_nothing(client, configured):
    assert client.post("/api/billing/revenuecat", json={"event": {"type": "TEST", "id": "t"}},
                       headers={"Authorization": AUTH}).status_code == 200
    assert client.post("/api/billing/revenuecat", content=b"[1,2]",
                       headers={"Authorization": AUTH, "Content-Type": "application/json"}).status_code == 400
    big = b'{"event": {"id": "' + b"x" * 70_000 + b'"}}'
    assert client.post("/api/billing/revenuecat", content=big,
                       headers={"Authorization": AUTH, "Content-Type": "application/json"}).status_code == 413


# ── The app's sync ────────────────────────────────────────────────────

def test_the_apps_sync_reads_revenuecat_at_most_once_in_its_gap(client, configured):
    from core.auth import DEV_USER_ID
    import routes.billing as billing
    billing._last_sync.pop(DEV_USER_ID, None)
    from routes.profile import ensure_profile_row
    ensure_profile_row(DEV_USER_ID)
    try:
        with patch.object(sb, "fetch", return_value=subscriber(max=NOW + timedelta(days=30))) as fetch:
            first = client.post("/api/billing/sync").json()
            second = client.post("/api/billing/sync").json()
        assert first["plan"] == "max" and first["synced"] is True
        assert second["plan"] == "max" and second["synced"] is False
        assert fetch.call_count == 1
    finally:
        conn = db_conn()
        try:
            with conn.cursor() as cur:
                cur.execute("UPDATE user_profiles SET store_plan = NULL, store_until = NULL WHERE user_id = %s",
                            (DEV_USER_ID,))
            conn.commit()
        finally:
            conn.close()
        credits.forget(DEV_USER_ID)


def test_the_store_events_are_erased_with_the_account():
    assert "store_events" in {entry[0] for entry in account.PLAN}
