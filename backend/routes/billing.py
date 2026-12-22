"""
課金 — the stores' side of a plan (plan 354). See core/store_billing.py.

POST /api/billing/revenuecat  RevenueCat's webhook: checked by its
    Authorization header, kept as store_events rows, then each learner
    it names synced from RevenueCat's subscriber. 200 only once that is
    done, so a sync that fails is retried by RevenueCat itself.
POST /api/billing/sync  the app's call straight after a purchase or a
    restore: the learner's own entitlements read now, so the plan does
    not wait on the webhook. At most one call to RevenueCat per learner
    every SYNC_GAP_S; a call sooner answers what is stored.
"""
import json
import logging
import threading
import time

from fastapi import APIRouter, Depends, HTTPException, Request
from starlette.concurrency import run_in_threadpool

from core import store_billing
from core.auth import get_user_id

logger = logging.getLogger(__name__)
router = APIRouter()

# A webhook body is a few kilobytes; anything past this is not one.
BODY_MAX = 64 * 1024
SYNC_GAP_S = 5.0
_last_sync: dict[str, float] = {}
_last_lock = threading.Lock()


async def _body(request: Request) -> bytes:
    """The request's body, refused past BODY_MAX before it is all read."""
    declared = request.headers.get("content-length")
    if declared is not None and (not declared.isdigit() or int(declared) > BODY_MAX):
        raise HTTPException(status_code=413, detail="too_large")
    chunks, size = [], 0
    async for chunk in request.stream():
        size += len(chunk)
        if size > BODY_MAX:
            raise HTTPException(status_code=413, detail="too_large")
        chunks.append(chunk)
    return b"".join(chunks)


def _handle(event: dict) -> dict:
    added, uids = store_billing.receive(event)
    synced = 0
    for uid in uids:
        if store_billing.sync(uid) is None:
            # RevenueCat could not be read: a non-200 has it deliver the
            # event again, and its row is already kept (a no-op then).
            raise HTTPException(status_code=502, detail="sync_failed")
        synced += 1
    logger.info("revenuecat: %s, %d row(s), %d learner(s) synced", event.get("type"), added, synced)
    return {"ok": True, "synced": synced}


@router.post("/api/billing/revenuecat")
async def revenuecat_webhook(request: Request):
    if not store_billing.configured():
        raise HTTPException(status_code=503, detail="billing_off")
    if not store_billing.authorized(request.headers.get("authorization")):
        raise HTTPException(status_code=401, detail="unauthorized")
    try:
        body = json.loads(await _body(request))
    except (ValueError, UnicodeDecodeError):
        raise HTTPException(status_code=400, detail="bad_body")
    event = body.get("event") if isinstance(body, dict) else None
    if not isinstance(event, dict):
        raise HTTPException(status_code=400, detail="bad_body")
    if event.get("type") == "TEST":
        return {"ok": True, "synced": 0}
    return await run_in_threadpool(_handle, event)


@router.post("/api/billing/sync")
def billing_sync(user_id: str = Depends(get_user_id)):
    now = time.monotonic()
    with _last_lock:
        last = _last_sync.get(user_id)
        fresh = last is None or now - last >= SYNC_GAP_S
        if fresh:
            _last_sync[user_id] = now
            if len(_last_sync) > 10_000:
                # Forget the oldest half: a gap of seconds needs no
                # memory of yesterday's learners.
                for k, _ in sorted(_last_sync.items(), key=lambda kv: kv[1])[:5_000]:
                    _last_sync.pop(k, None)
    if not (fresh and store_billing.api_key()):
        return {**store_billing.stored(user_id), "synced": False}
    got = store_billing.sync(user_id)
    if got is None:
        return {**store_billing.stored(user_id), "synced": False}
    return {**got, "synced": True}
