"""
課金 — what the stores sold a learner (plan 354).

The App Store and Google Play sell Pro and Max; RevenueCat (ADR 0024)
holds the receipts of both and says, per learner, which of its
entitlements are active and until when. The app identifies the learner
to RevenueCat by their Supabase user id (src/lib/billing.js), so an
app_user_id here IS a user id.

Nothing here reconstructs a plan from the events. RevenueCat delivers
them at least once, out of order, retried for some eighty minutes, and
recommends reading the subscriber after each one: so a webhook (POST
/api/billing/revenuecat) is kept as a row of store_events, for the
offer's conversion and the revenue, and then each learner it names is
SYNCED -- GET /v1/subscribers/{id}, its entitlements read as a plan
(plan_of), written to user_profiles.store_plan and store_until. The app
asks for the same sync straight after a purchase or a restore (POST
/api/billing/sync), so the learner does not wait on the webhook.

store_plan is apart from plan/plan_until, which stay the hand's and the
referral's week of Max (study/referral.py): core/credits reads the
better of the two, so a week of Max over a paid Pro ends on Pro, and a
purchase never overwrites a plan given by hand.

Nothing is sold while the variables are unset: the webhook answers 503
(RevenueCat retries, then shows the failure in its dashboard), a sync
answers what is stored, and the app does not offer a purchase
(HAS_STORE in src/domain/credits.js).

    REVENUECAT_WEBHOOK_AUTH  the Authorization header set on the webhook
                             in RevenueCat's dashboard, compared whole
    REVENUECAT_API_KEY       a secret API key (sk_...), for the one call
                             made: GET /v1/subscribers
"""
import hmac
import logging
import os
from datetime import datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation
from urllib.parse import quote

import httpx

from core.db import db_conn
from core.rls import enable_rls

logger = logging.getLogger(__name__)

API = "https://api.revenuecat.com/v1"
TIMEOUT_S = 10

# RevenueCat's entitlement ids, as the dashboard names them, and the
# plan each one is. A learner holding both reads as the higher.
ENTITLEMENTS = {"pro": "pro", "max": "max"}
RANK = {"free": 0, "pro": 1, "max": 2}

# The webhook's body is RevenueCat's, but an unauthenticated caller can
# send anything until the header is checked: fields are cut to these.
_ID_MAX = 128
_FIELD_MAX = 64
_ALIASES_MAX = 20


def webhook_auth() -> str:
    return os.environ.get("REVENUECAT_WEBHOOK_AUTH", "").strip()


def api_key() -> str:
    return os.environ.get("REVENUECAT_API_KEY", "").strip()


def configured() -> bool:
    """Both halves set: the webhook can be checked and a sync made.
    Read at each call, so a key added on Render needs no code change."""
    return bool(webhook_auth() and api_key())


def authorized(header: str | None) -> bool:
    expected = webhook_auth()
    if not expected or header is None:
        return False
    return hmac.compare_digest(header.strip().encode(), expected.encode())


# ── Reading RevenueCat's answer ──────────────────────────────────

def _instant(value) -> datetime | None:
    if not isinstance(value, str) or not value:
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00")).astimezone(timezone.utc)
    except ValueError:
        return None


def plan_of(subscriber: dict, now: datetime | None = None) -> tuple[str | None, datetime | None]:
    """The plan a subscriber's entitlements give now, and when it lapses:
    (None, None) for none. An entitlement is active until its expiry or
    its grace period's, whichever is later (a billing retry the store
    still honours); one with no expiry is for good (until None)."""
    now = now or datetime.now(timezone.utc)
    ents = subscriber.get("entitlements") if isinstance(subscriber, dict) else None
    if not isinstance(ents, dict):
        return None, None
    best, best_until = None, None
    for ent_id, plan in ENTITLEMENTS.items():
        e = ents.get(ent_id)
        if not isinstance(e, dict):
            continue
        ends = [d for d in (_instant(e.get("expires_date")), _instant(e.get("grace_period_expires_date"))) if d]
        if e.get("expires_date") is None:
            until = None
        elif ends:
            until = max(ends)
        else:
            continue  # an expiry it cannot read is no entitlement
        if until is not None and until <= now:
            continue
        if best is None or RANK[plan] > RANK[best]:
            best, best_until = plan, until
    return best, best_until


def fetch(user_id: str) -> dict | None:
    """RevenueCat's subscriber for a learner, or None when it cannot be
    had (no key, a network error, a refusal). The id is URL-encoded, as
    RevenueCat asks."""
    key = api_key()
    if not key:
        return None
    try:
        r = httpx.get(
            f"{API}/subscribers/{quote(user_id, safe='')}",
            headers={"Authorization": f"Bearer {key}"},
            timeout=TIMEOUT_S,
        )
    except httpx.RequestError as e:
        logger.warning("revenuecat: subscriber fetch failed: %s", type(e).__name__)
        return None
    if r.status_code not in (200, 201):
        logger.warning("revenuecat: subscriber fetch refused: %s", r.status_code)
        return None
    try:
        sub = r.json().get("subscriber")
    except ValueError:
        return None
    return sub if isinstance(sub, dict) else None


# ── Writing it ───────────────────────────────────────────────────

def write(cur, user_id: str, plan: str | None, until: datetime | None) -> bool:
    """Store what the store says, on the caller's cursor. False for a
    learner with no profile row (nothing to write on)."""
    cur.execute(
        "UPDATE user_profiles SET store_plan = %s, store_until = %s WHERE user_id = %s",
        (plan, until, user_id),
    )
    return cur.rowcount > 0


def sync(user_id: str) -> dict | None:
    """Read the learner's entitlements from RevenueCat and store them:
    {"plan": "pro" | "max" | None, "until": ISO | None}, or None when
    RevenueCat could not be read (nothing is changed then)."""
    sub = fetch(user_id)
    if sub is None:
        return None
    plan, until = plan_of(sub)
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            if not write(cur, user_id, plan, until):
                conn.rollback()
                return {"plan": None, "until": None}
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
    from core import credits
    credits.forget(user_id)
    return {"plan": plan, "until": until.isoformat() if until else None}


def stored(user_id: str) -> dict:
    """What was last synced, read without calling RevenueCat."""
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT store_plan, store_until FROM user_profiles WHERE user_id = %s", (user_id,))
            row = cur.fetchone()
    finally:
        conn.close()
    if row is None:
        return {"plan": None, "until": None}
    return {"plan": row[0], "until": row[1].isoformat() if row[1] else None}


# ── The webhook's events ─────────────────────────────────────────

def _str(value, limit: int = _FIELD_MAX) -> str | None:
    return value[:limit] if isinstance(value, str) and value else None


def _money(value, digits: int) -> Decimal | None:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    try:
        d = Decimal(str(value)).quantize(Decimal("0.01"))
    except InvalidOperation:
        return None
    return d if abs(d) < Decimal(10) ** digits else None


def _ids(value) -> list[str]:
    if isinstance(value, str):
        value = [value]
    if not isinstance(value, list):
        return []
    return [v for v in value[:_ALIASES_MAX] if isinstance(v, str) and 0 < len(v) <= _ID_MAX]


def named(event: dict) -> list[str]:
    """Every id an event names, in order, once: the learner it is about
    and, for a transfer, the ones the purchase moved between. RevenueCat's
    own anonymous ids ($RCAnonymousID:...) name nobody here."""
    seen: list[str] = []
    for key in ("app_user_id", "original_app_user_id", "aliases", "transferred_from", "transferred_to"):
        for v in _ids(event.get(key)):
            if not v.startswith("$RCAnonymousID") and v not in seen:
                seen.append(v)
    return seen


def learners(cur, ids: list[str]) -> list[str]:
    """The ids that are learners here, in the event's order."""
    if not ids:
        return []
    cur.execute("SELECT user_id FROM user_profiles WHERE user_id = ANY(%s)", (ids,))
    known = {r[0] for r in cur.fetchall()}
    return [i for i in ids if i in known]


def record(cur, event: dict, user_ids: list[str]) -> int:
    """One store_events row per learner the event names; a delivery seen
    before adds nothing (its id is the key). How many rows were new."""
    event_id = _str(event.get("id"), _ID_MAX)
    kind = _str(event.get("type"))
    if not event_id or not kind:
        return 0
    ms = event.get("event_timestamp_ms")
    at = (datetime.fromtimestamp(ms / 1000, tz=timezone.utc)
          if isinstance(ms, (int, float)) and not isinstance(ms, bool) and 0 < ms < 4e12
          else datetime.now(timezone.utc))
    added = 0
    for uid in user_ids:
        cur.execute(
            "INSERT INTO store_events (event_id, user_id, type, store, environment, product_id, "
            "period_type, price_usd, currency, price_local, at) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s) "
            "ON CONFLICT (event_id, user_id) DO NOTHING",
            (event_id, uid, kind, _str(event.get("store")), _str(event.get("environment")),
             _str(event.get("product_id"), _ID_MAX), _str(event.get("period_type")),
             _money(event.get("price"), 8), _str(event.get("currency"), 8),
             _money(event.get("price_in_purchased_currency"), 10), at),
        )
        added += cur.rowcount
    return added


def receive(event: dict) -> tuple[int, list[str]]:
    """Keep a webhook's event and say which learners it names, for the
    sync that follows. (rows added, learners)."""
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            uids = learners(cur, named(event))
            added = record(cur, event, uids)
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
    return added, uids


def _init_db() -> None:
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("""
                CREATE TABLE IF NOT EXISTS store_events (
                    event_id      TEXT NOT NULL,
                    user_id       TEXT NOT NULL,
                    type          TEXT NOT NULL,
                    store         TEXT,
                    environment   TEXT,
                    product_id    TEXT,
                    period_type   TEXT,
                    price_usd     NUMERIC(10, 2),
                    currency      TEXT,
                    price_local   NUMERIC(12, 2),
                    at            TIMESTAMPTZ NOT NULL,
                    received_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                    PRIMARY KEY (event_id, user_id)
                )
            """)
            enable_rls(cur, "store_events")
            cur.execute("CREATE INDEX IF NOT EXISTS idx_store_events_user ON store_events(user_id, at)")
        conn.commit()
    finally:
        conn.close()


try:
    _init_db()
except Exception:  # pragma: no cover - a missing DB must not stop import
    logger.exception("store_events could not be initialised")
