import hashlib
import os
import threading
import time
from collections import OrderedDict

import httpx
import jwt
import logging
from fastapi import Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

logger = logging.getLogger(__name__)

SUPABASE_URL         = os.environ.get("SUPABASE_URL")
SUPABASE_SERVICE_KEY = os.environ.get("SUPABASE_SERVICE_KEY")

# Local JWT verification (see get_user_id below): Supabase's newer
# projects sign tokens asymmetrically and publish the public verification
# key set as JWKS -- no secret to configure, these keys verify signatures
# and cannot create them, which is why the endpoint needs no auth.
#
# The path matters. Supabase exposes TWO JWKS-ish routes:
#   /auth/v1/.well-known/jwks.json  -> 200, public, what we want
#   /auth/v1/jwks                   -> 401 unless an apikey header is sent,
#                                      which PyJWKClient does not send
# This pointed at the second one until 2026-08-26, so local verification
# never once succeeded in production: every request 401'd here, logged a
# traceback, and fell through to the httpx round trip below. Two network
# calls per request where zero were intended.
#
# PyJWKClient fetches and caches lazily; constructing it here does NOT
# make a network call (the first fetch happens on first use in
# get_user_id), so this is safe even when DEV_USER_ID means the path
# below is never exercised.
# The timeout is explicit because PyJWKClient's own default is 30s and
# this runs on the request path. An unknown `kid` is the case that
# matters: get_signing_key refetches the JWKS with refresh=True, which
# SKIPS the cache, so a token carrying a junk kid costs a fresh HTTP
# fetch every time. Sync routes run on FastAPI's bounded worker
# threadpool, so at 30s apiece a caller sending junk kids could hold
# every thread and take the API down without ever authenticating. A
# timeout here only costs the fallback below, which still authenticates.
_jwks_client = (
    jwt.PyJWKClient(f"{SUPABASE_URL}/auth/v1/.well-known/jwks.json", timeout=5)
    if SUPABASE_URL
    else None
)

# ── Local development ─────────────────────────────────────────
# Identity comes from an HTTP round trip to Supabase on every request,
# so a fresh checkout cannot serve a single authenticated route
# without production credentials — and the credential it would need is
# SUPABASE_SERVICE_KEY, the one that bypasses row-level security on
# the entire project. Nobody should be copying that onto a laptop to
# look at a layout.
#
# DEV_USER_ID removes the requirement: when it is set, every request
# is that user and no token is read at all. Three things keep it from
# becoming a production hole:
#
#   - it is opt-in via a variable that simply does not exist in a
#     deployed environment, rather than a default that has to be
#     turned off;
#   - it announces itself on every start (below), so an instance
#     running without auth cannot be quietly mistaken for one with it;
#   - it changes nothing about the path taken when it is unset — the
#     token check below is the same code it always was.
DEV_USER_ID = os.environ.get("DEV_USER_ID")

if DEV_USER_ID:
    print(
        "\n" + "!" * 70
        # ASCII only: cmd.exe is cp1252 and turns an em dash into "?",
        # which is not what a security warning should look like.
        + f"\n!!  AUTH DISABLED - DEV_USER_ID is set ({DEV_USER_ID!r})."
        + "\n!!  Every request is treated as this user; no token is verified."
        + "\n!!  This must never be set on a deployed instance."
        + "\n" + "!" * 70 + "\n",
        flush=True,
    )

# auto_error=False so that a request carrying no Authorization header
# reaches get_user_id instead of being rejected by the dependency
# itself — in dev mode there is no token to send, and HTTPBearer would
# turn that into a 403 before any of the logic below ran. Without a
# DEV_USER_ID the very next line still rejects it.
security = HTTPBearer(auto_error=False)

def get_user_id(credentials: HTTPAuthorizationCredentials | None = Depends(security)) -> str:
    if DEV_USER_ID:
        return DEV_USER_ID

    if credentials is None:
        raise HTTPException(status_code=401, detail="Missing token")

    token = credentials.credentials

    if _jwks_client is not None:
        try:
            signing_key = _jwks_client.get_signing_key_from_jwt(token)
            claims = jwt.decode(
                token,
                signing_key.key,
                algorithms=["ES256"],
                # Supabase-issued tokens are scoped to "authenticated";
                # checked separately from the signature so a token minted
                # for a different purpose (e.g. a service-role token)
                # is rejected even though it verifies against the same key.
                audience="authenticated",
            )
            user_id = claims.get("sub")
            if not user_id:
                raise HTTPException(status_code=401, detail="Invalid token")
            return user_id
        except jwt.InvalidTokenError:
            # The token was checked against a real key and failed --
            # a definitive rejection, not an infrastructure problem.
            # Falling back to the network check would only reject it
            # again, over the network, for no benefit.
            raise HTTPException(status_code=401, detail="Invalid token")
        except jwt.PyJWKClientError:
            # Could not resolve a signing key -- JWKS endpoint
            # unreachable, malformed, or an unknown kid even after a
            # refresh attempt. This is the one case worth falling back
            # for: the token itself was never actually checked.
            logger.warning("Local JWT verification unavailable, falling back to network check", exc_info=True)

    # No JWKS client configured, or it just failed to resolve a key --
    # fall back to the network check, remembered a minute per token.
    return _network_check(token)


# The network check's verdicts, a minute per token (plan 211). A token
# whose `kid` no key matches reaches it on every request, and that
# needs no account: a caller sending junk tokens had the API make a
# Supabase round trip each, on the bounded threadpool. A definitive
# answer is kept, either way; "the auth service did not answer" never.
_FALLBACK_TTL = 60.0
_FALLBACK_MAX = 4096
_fallback_lock = threading.Lock()
_fallback: OrderedDict[str, tuple[float, str | None]] = OrderedDict()


def _network_check(token: str) -> str:
    digest = hashlib.sha256(token.encode()).hexdigest()
    now = time.monotonic()
    with _fallback_lock:
        hit = _fallback.get(digest)
    if hit is not None and now - hit[0] < _FALLBACK_TTL:
        if hit[1] is None:
            raise HTTPException(status_code=401, detail="Invalid token")
        return hit[1]
    try:
        user_id = _ask_supabase(token)
    except HTTPException as e:
        if e.status_code == 401 and e.detail == "Invalid token":
            _remember(digest, now, None)
        raise
    _remember(digest, now, user_id)
    return user_id


def _remember(digest: str, at: float, user_id: str | None) -> None:
    with _fallback_lock:
        _fallback[digest] = (at, user_id)
        _fallback.move_to_end(digest)
        while len(_fallback) > _FALLBACK_MAX:
            _fallback.popitem(last=False)


def _ask_supabase(token: str) -> str:
    try:
        response = httpx.get(
            f"{SUPABASE_URL}/auth/v1/user",
            headers={
                "Authorization": f"Bearer {token}",
                "apikey":        SUPABASE_SERVICE_KEY,
            },
            # Already bounded without this -- httpx (unlike requests)
            # defaults to 5s -- but that 5s applies to EACH phase, and
            # connect is the one that hangs when the host is unreachable.
            # Stated explicitly, and tightened where it costs nothing, on
            # a call that runs per request on a bounded threadpool.
            timeout=httpx.Timeout(5.0, connect=2.0),
        )
        if response.status_code in (401, 403):
            raise HTTPException(status_code=401, detail="Invalid token")
        if response.status_code != 200:
            # Supabase's own trouble says nothing about the token, so
            # it is not remembered as a verdict (_network_check), and it
            # is a 503, never a 401: lib/api.js answers a 401 by
            # refreshing the session and, failing that, signing the
            # learner out, so an auth outage read as a 401 logged
            # everybody out of a session that was fine.
            raise HTTPException(status_code=503, detail="Auth service unavailable")
        user_id = response.json().get("id")
        if not user_id:
            raise HTTPException(status_code=401, detail="Invalid token")
        return user_id
    except httpx.RequestError:
        raise HTTPException(status_code=503, detail="Auth service unavailable")


def prefixed(card_ids: list[str], user_id: str) -> list[str]:
    return [f"{user_id}:{cid}" for cid in card_ids]

def unprefixed(card_id: str, user_id: str) -> str:
    prefix = f"{user_id}:"
    return card_id[len(prefix):] if card_id.startswith(prefix) else card_id


# The bounds of a card id and a mode key a request body may carry (plan
# 211: no text param without one). The longest id the course serves is
# under thirty characters, a mode key under twenty-five; these leave
# room for a custom or pool card and refuse a megabyte stored as an id.
CARD_ID_MAX = 160
MODE_MAX = 64
# A card-batch route's `exclude` (plan 211): the ids a run holds or has
# just answered, so the next batch does not hand them back. A run names
# at most EXCLUDE_IDS_MAX of them, the most recent (useCardSession's
# `excludeFor`, held equal by tests/test_query_bounds.py; the practice
# runs send 40 or 250 ten-character keys); 64 characters an entry covers
# an id and its mode with room (the longest the course serves, a grammar
# point with its mode, is under 55). Held at the query, before a split
# builds a set of a megabyte's entries.
EXCLUDE_IDS_MAX = 200
EXCLUDE_MAX = EXCLUDE_IDS_MAX * 64
