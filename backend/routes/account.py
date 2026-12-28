"""
DELETE /api/account — the learner erases their own account.

Both stores require it: Apple's guideline 5.1.1(v) says an app that
lets people create an account must let them delete it in the app, and
Google Play's data-deletion policy wants the same path reachable from a
web page. Until this route existed the only erasure was the operator
running scripts/wipe_srs.py by hand.

-- What it deletes ---------------------------------------------
Every row that is the learner's, in one transaction, in FK order
(children first), and then the Supabase auth user. PLAN below is the
same shape as scripts/wipe_srs.py's — (table, user-scoping clause,
why) — so tests/test_account.py can pin the order and the scoping keys
the way test_wipe_srs.py does. The difference from the wipe: the wipe
keeps identity and history (a wipe is "start over"); this keeps
nothing, because after it there is no learner to keep it for.

review_daily, card_first_review and review_compaction are review_log's
rolled-up half (plan 078). They are the learner's history in a smaller
shape, not a cache of it, so they go the same way and at the same time:
leaving them would let a deleted learner's XP go on counting on the
番付, which is exactly the leak this route exists to close.

SHARED names the tables that hold no learner rows at all and must never
appear in PLAN: exam papers are a pool other learners' attempts
reference, the sentence cache is keyed by content, the grammar
sentences are generated content. The exam MP3s on disk are hash-named
per paper and shared the same way. tests/test_account.py's completeness
guard asserts that every table data_structure.sql declares is in
exactly one of the two lists, so a table added later cannot be
forgotten by this route.

-- The order of the two halves ---------------------------------
Rows first, commit, then GoTrue. The invariant the store policy cares
about is "the database never holds data for an auth user that no longer
exists". Auth-first would risk the opposite: the sign-in gone, the rows
orphaned, and no way for the learner to come back and retry. Rows-first
means a GoTrue failure leaves a signed-in but empty account, the
response says so (502), and a second attempt is idempotent — every
DELETE counts 0 and a 404 from GoTrue counts as gone.

-- A window worth knowing --------------------------------------
Tokens are verified locally against Supabase's JWKS with no revocation
check (core/auth.py), so a token minted before the deletion stays valid
until it expires, about an hour. A second tab holding one could, in
that window, make a request that lazily re-seeds a user_profiles row
(routes/profile.py's ensure_profile_row) — a random username under a
dead uuid, no personal data. The deleting device signs out at once, and
the row is harmless; documented rather than engineered around.

-- Apple's grant (plan 321) ----------------------------------------
A learner who signed in with Apple on the iPhone has a grant Apple asks
us to revoke when the account goes (core/apple_signin.py). It is revoked
first, while the token that does it is still in apple_grants, and never
holds the deletion up: Apple unreachable is logged and the erasure goes
on, since a deletion that waits on a third party is one a learner cannot
finish. POST /api/account/apple is where that token comes from: the app
posts the sign-in's one-use authorization code straight after it.
"""
import logging

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

import core.apple_signin as apple_signin
import core.auth as auth
from core.auth import get_user_id
from core.db import db_conn
from core.srs_instance import srs
from core.user_level import forget_stored_level

router = APIRouter()
logger = logging.getLogger(__name__)

# Children before parents: card_modes -> cards; custom_cards,
# deck_cards, deck_subscriptions and deck_reports -> decks;
# video_session_jobs -> video_sessions. user_profiles last, so a run
# that fails midway leaves an account that can still sign in and try
# again.
#
# Deleting an account deletes its published decks OUTRIGHT, with none
# of the grace period routes/decks.delete_deck gives a withdrawn deck:
# a deck holds this learner's own typed text, and ADR 0010's "delete
# means delete" outranks a follower's convenience. Note that the
# `decks` step therefore also cascades away OTHER learners'
# deck_subscriptions rows, which the deck_subscriptions step below
# does not count — it counts only what this learner followed.
PLAN = [
    ("review_log",          "card_id LIKE %(prefix)s",  "review history: XP, level, streak, leaderboard standing"),
    ("review_daily",        "user_id = %(user)s",       "the rolled-up half of that same history — XP and reviews per day"),
    ("card_first_review",   "card_id LIKE %(prefix)s",  "when each card was first met, kept past its rolled-up rows"),
    ("review_compaction",   "user_id = %(user)s",       "how far the rollup has run, and the best-run high-water mark"),
    ("card_modes",          "card_id LIKE %(prefix)s",  "per-(card, mode) scheduler state"),
    ("cards",               "id LIKE %(prefix)s",       "the card id registry — every id embeds the user's own id"),
    ("xp_ledger",           "user_id = %(user)s",       "XP awarded outside a review"),
    ("day_clears",          "user_id = %(user)s",       "the days cleared and the milestone tickets (plan 191)"),
    ("rest_tickets",        "user_id = %(user)s",       "the rest days earned and the missed days they bridged"),
    ("card_set_aside",      "user_id = %(user)s",       "the cards the learner set aside, never to be served (plan 328)"),
    ("custom_cards",        "user_id = %(user)s",       "hand-written personal cards"),
    ("deck_cards",          "user_id = %(user)s",       "app cards attached to a personal deck"),
    ("deck_reports",        "user_id = %(user)s",       "library decks this learner reported"),
    ("deck_subscriptions",  "user_id = %(user)s",       "published decks this learner follows from the library"),
    ("decks",               "user_id = %(user)s",       "the personal decks themselves"),
    ("video_session_jobs",  "session_id IN (SELECT id FROM video_sessions WHERE user_id = %(user)s)",
                                                        "claim locks of this learner's transcript jobs"),
    ("video_sessions",      "user_id = %(user)s",       "uploaded and pasted transcripts"),
    ("phrase_history",      "user_id = %(user)s",       "the sentence bank"),
    ("reading_log",         "user_id = %(user)s",       "reading practice history"),
    ("comprehension_log",   "user_id = %(user)s",       "reading comprehension history"),
    ("comprehension_served", "user_id = %(user)s",      "which pooled exercises this learner has read"),
    ("translation_log",     "user_id = %(user)s",       "translation practice history"),
    ("dictation_log",       "user_id = %(user)s",       "dictation practice history"),
    ("drill_log",           "user_id = %(user)s",       "the kanji drill sheets written: figures only (plan 353)"),
    ("speaking_log",        "user_id = %(user)s",       "speaking practice: which sentences, the waits and the marks, never a sound (plan 371)"),
    ("game_records",        "user_id = %(user)s",       "the solo games' records: figures only (plan 359)"),
    ("composition_log",     "user_id = %(user)s",       "composition practice history"),
    ("conversation_log",    "user_id = %(user)s",       "conversation practice history (plan 217)"),
    ("exam_attempts",       "user_id = %(user)s",       "exam history (the papers are a shared pool and stay)"),
    ("frequency_overrides", "user_id = %(user)s",       "per-user frequency-tier tweaks"),
    ("daily_usage",         "user_id = %(user)s",       "the daily counters, per feature (the asking, the OCR, new exercises...)"),
    ("dictionary_favorites", "user_id = %(user)s",      "the dictionary's shelf of kept entries"),
    ("mailbox_reads",        "user_id = %(user)s",      "the mailbox's letters read (plan 347)"),
    ("agenda_blocks",       "user_id = %(user)s",       "the weekly agenda: study blocks and their reminders"),
    ("grammar_tours",       "user_id = %(user)s",       "how each grammar point's first tour went (plan 187)"),
    ("glyph_tours",         "user_id = %(user)s",       "how each kana and kanji's first tour went (plan 216)"),
    ("credit_ledger",       "user_id = %(user)s",       "the credit ledger: refills, fares, grants"),
    ("credit_stops",        "user_id = %(user)s",       "where the credits stopped a run: the offer's week"),
    ("event_log",           "user_id = %(user)s",       "足跡: which screens were opened, and when"),
    ("event_daily",         "user_id = %(user)s",       "the rolled-up half of that same trail"),
    ("banzuke_division",    "user_id = %(user)s",       "the board's division, this week and the last (plan 262)"),
    ("banzuke_rank",        "user_id = %(user)s",       "the board's place at the start of the day, for the moves"),
    ("feedback",            "user_id = %(user)s",       "the messages written to us: problems, ideas, cards reported (plan 222)"),
    ("apple_grants",        "user_id = %(user)s",       "the Sign in with Apple grant, kept to revoke it here (plan 321)"),
    ("missions",            "user_id = %(user)s",       "the day's and the week's missions, their goals and what they paid (plan 331)"),
    ("mission_marks",       "user_id = %(user)s",       "the discoveries and the achievements reached (plan 331)"),
    ("referral_rewards",    "sponsor_id = %(user)s OR filleul_id = %(user)s",
                                                        "the referral's rewards, earned by or through this learner (plan 332)"),
    ("referrals",           "filleul_id = %(user)s OR sponsor_id = %(user)s",
                                                        "who named whom as parrain, both ways (plan 332)"),
    # 対戦 (plan 279). A duel whose only real player is this learner goes
    # whole (the cascade takes its rows, a ghost's copy with them), read
    # off pvp_entries, so it comes first; a duel shared with another
    # learner stays theirs, and only this learner's entry goes.
    ("pvp_duels",           "id IN (SELECT duel_id FROM pvp_entries WHERE user_id = %(user)s) "
                            "AND NOT EXISTS (SELECT 1 FROM pvp_entries o WHERE o.duel_id = pvp_duels.id "
                            "AND o.user_id <> %(user)s AND o.role <> 'ghost')",
                            "the duels no other learner played: their papers, and any ghost's copy"),
    ("pvp_entries",         "user_id = %(user)s",       "this learner's runs in the duels: answers, scores, Elo, a ghost's copy"),
    ("pvp_ratings",         "user_id = %(user)s",       "the Elo, its record and the level it started from"),
    ("pvp_friends",         "user_id = %(user)s OR friend_id = %(user)s", "the friendships, in both directions"),
    ("pvp_requests",        "user_id = %(user)s OR target_id = %(user)s", "the friend requests sent and received"),
    ("pvp_blocks",          "user_id = %(user)s OR blocked_id = %(user)s", "the blocks, by and of this learner"),
    ("pvp_reports",         "user_id = %(user)s OR reported_id = %(user)s", "the reports by this learner, and of them: a report names a person"),
    ("user_profiles",       "user_id = %(user)s",       "identity: username, level, goal, preferences"),
]

# Considered and kept, on record — see the module docstring.
SHARED = {
    "comprehension_pool":    "generated exercises are a shared pool, like exam_papers; only who READ one is personal (comprehension_served, in PLAN)",
    "exam_papers":           "generated papers are a shared pool; other learners' attempts reference them",
    "exam_generation_jobs":  "claim locks keyed by exam id, not by user",
    "exam_translations":     "a sat question's translations, keyed by a hash of the text; shared across every caller",
    "grammar_sentences":     "generated content cache keyed by (level, pattern)",
    "phrase_analysis_cache": "keyed by a hash of the phrase; shared across every caller",
    "banzuke_marks":         "which board week was settled and which day's places taken; no learner's rows",
    "video_library":         "every whole YouTube video a link fetch made ready, once, for every learner (plan 322); anonymous, no learner on a row: a learner's own sessions of it are video_sessions, in PLAN",
}


def prefix_pattern(user_id: str) -> str:
    # The same escaping SRSEngine applies to its own LIKE patterns: a
    # Supabase uuid carries none of these, but DEV_USER_ID is free
    # text and an underscore in it is a LIKE wildcard.
    safe = user_id.replace("\\", "\\\\").replace("%", r"\%").replace("_", r"\_")
    return f"{safe}:%"


def user_ids_present(cur) -> set[str]:
    """Every user id that still has a row anywhere in PLAN.

    Derived from PLAN's own clauses rather than a hand-kept list, so a
    table added to the deletion plan is discovered here too. Two shapes,
    matching the two ways a row is tied to a learner:

      card_id LIKE %(prefix)s   the id namespacing (core/auth.py) --
                                the user id is the part before the colon
      user_id = %(user)s        an ordinary column

    video_session_jobs and pvp_duels, the entries scoped through a
    subquery, are skipped: neither can hold a user its own table does
    not -- a job's parent video_sessions, a duel's players in
    pvp_entries.

    This is what makes scripts/purge_orphans.py able to answer "who is
    in the database", which no single table can: a learner deleted
    before they ever opened the profile screen has review rows and no
    user_profiles row at all.
    """
    found: set[str] = set()
    for table, clause, _why in PLAN:
        if "%(prefix)s" in clause:
            column = clause.split()[0]
            cur.execute(
                f'SELECT DISTINCT split_part("{column}", \':\', 1) FROM "{table}"'
            )
        elif clause.startswith("user_id = %(user)s"):
            cur.execute(f'SELECT DISTINCT user_id FROM "{table}"')
        else:
            continue
        found.update(row[0] for row in cur.fetchall() if row[0])
    return found


def delete_user_rows(cur, user_id: str, after: list | None = None) -> dict[str, int]:
    """Run PLAN on an open cursor; the caller owns the transaction.

    First the duels still unresolved that another learner is in are
    cancelled for them (study/duels.leave_all), what was played kept and
    their fares given back in this same transaction. What that moves for
    them in this process -- their XP's history, their credits -- goes on
    `after`, to forget once the caller has committed. The account's
    deletion and purge_orphans pass it; a test's clean-up has nobody to
    tell."""
    from study import duels
    duels.leave_all(cur, after if after is not None else [], user_id)
    params = {"user": user_id, "prefix": prefix_pattern(user_id)}
    counts: dict[str, int] = {}
    for table, clause, _why in PLAN:
        cur.execute(f'DELETE FROM "{table}" WHERE {clause}', params)
        counts[table] = cur.rowcount
    return counts


class AuthDeleteError(RuntimeError):
    """The Supabase user could not be removed; the rows are already gone."""


def _delete_auth_user(user_id: str) -> bool:
    """True when the Supabase user is gone — deleted now, or already
    absent (404). False when there is no Supabase user to delete, which
    is the DEV_USER_ID case. Raises AuthDeleteError on anything else."""
    if auth.DEV_USER_ID:
        logger.warning("account delete: DEV_USER_ID is set, no Supabase user for %s", user_id)
        return False
    if not (auth.SUPABASE_URL and auth.SUPABASE_SERVICE_KEY):
        raise AuthDeleteError("SUPABASE_URL / SUPABASE_SERVICE_KEY are not set")
    try:
        r = httpx.delete(
            f"{auth.SUPABASE_URL}/auth/v1/admin/users/{user_id}",
            headers={
                "Authorization": f"Bearer {auth.SUPABASE_SERVICE_KEY}",
                "apikey": auth.SUPABASE_SERVICE_KEY,
            },
            timeout=10,
        )
    except httpx.RequestError as e:
        raise AuthDeleteError(str(e)) from e
    if r.status_code in (200, 204, 404):
        return True
    raise AuthDeleteError(f"{r.status_code} {r.text[:200]}")


class AppleGrant(BaseModel):
    # Apple's authorization codes run to about a hundred characters.
    code: str = Field(min_length=1, max_length=1024)


@router.post("/api/account/apple")
def keep_apple_grant(body: AppleGrant, user_id: str = Depends(get_user_id)):
    """The code a Sign in with Apple has just brought, exchanged and
    kept so the account's deletion can revoke the grant (plan 321).
    `kept` is false where there is no key to exchange it with: the
    sign-in stands either way, and the app does not wait on it."""
    return {"kept": apple_signin.keep(user_id, body.code)}


@router.delete("/api/account")
def delete_account(user_id: str = Depends(get_user_id)):
    logger.info("Deleting account user_id=%s", user_id)
    # Before the rows: the token that revokes the grant is one of them.
    apple_revoked = apple_signin.revoke_for(user_id)
    after: list = []
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            counts = delete_user_rows(cur, user_id, after)
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
    # The other players' cached XP and credits, which the duels' closing
    # moved (study/duels.leave_all), forgotten now it is committed. A
    # cache that fails to forget must not stop the erasure halfway: the
    # rows are gone, and the sign-in still has to follow them.
    for task in after:
        try:
            task()
        except Exception:
            logger.exception("account delete: a duel's after-task failed user_id=%s", user_id)
    forget_stored_level(user_id)
    srs.forget_history(user_id)
    try:
        auth_deleted = _delete_auth_user(user_id)
    except AuthDeleteError:
        logger.exception("account delete: rows erased, Supabase user remains user_id=%s", user_id)
        raise HTTPException(
            status_code=502,
            detail="Your data was erased, but the sign-in account could not be removed yet. Please try again.",
        )
    return {"ok": True, "deleted": counts, "auth_deleted": auth_deleted, "apple_revoked": apple_revoked}
