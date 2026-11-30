"""
One counter for every daily ceiling (plan 125).

routes/ocr.py and routes/reading.py each grew a table of their own --
ocr_usage, comprehension_usage, the same three columns -- and each said
so: two counters is a coincidence, three is a pattern, and the third
would be the moment to generalise. 作文's tutor review was the third,
and it counted here, in daily_usage keyed by (learner, feature, local
day). Plan 320 moved the two older ones in ("ocr", "comprehension"):
scripts/migrate_daily_usage.py folds their rows into this table and
drops them. Every model call's ceiling counts here now.

The rules are the two routes' own, kept:

  - the day is the LEARNER's (user_profiles.tz_offset_min through
    core.credits.local_today), so an allowance comes back at their
    midnight and the screen's "tomorrow" is true;
  - the slot is claimed BEFORE the model call, so two requests at once
    cannot both slip under the ceiling, and a call a model was paid for
    costs one even when its reply is then refused or unreadable;
  - a call that failed with no model paid (llm_shared.LLMUnavailable
    and nothing on the meter) gives its slot back (refund_unbilled,
    the owner's rule of 2026-11-11): a provider outage must not spend a
    learner's allowance. A retry in an outage then costs nothing,
    because it reaches nothing;
  - a database failure fails OPEN (0, under any cap): comprehension's
    choice rather than OCR's, because a hiccup must not refuse a run
    that works without the model.

claim() only counts, and release() only gives back. The route decides what over the cap means -- a 429
naming core.credits.resets_at, or a repeat served from a pool -- and
says it in its own words.

Since plan 342 a ceiling is a plan's (core/ai_limits.py): a route asks
`ceiling(user_id, feature, today)` for the allowance it holds a call
to, which is its own `today` until CREDITS_ENFORCE=1, and claim()
records on `ai_use` what the plan's allowance would have said. Every
call made inside refund_unbilled is priced (study/llm_shared's meter)
and added to the learner's day under ai_limits.COST_FEATURE, the cost
ceiling's count; under enforcement a day past that ceiling is past
every allowance.
"""
import logging
from contextlib import contextmanager

from core import ai_limits
from core import credits
from core.credits import local_today
from core.db import db_conn
from core.pool import PoolBusy
from core.rls import enable_rls

logger = logging.getLogger(__name__)


def _init_db() -> None:
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS daily_usage (
                    user_id TEXT NOT NULL,
                    feature TEXT NOT NULL,
                    day     DATE NOT NULL,
                    count   INTEGER NOT NULL DEFAULT 0,
                    PRIMARY KEY (user_id, feature, day)
                )
                """
            )
            enable_rls(cur, "daily_usage")
        conn.commit()
    finally:
        conn.close()


try:
    _init_db()
except Exception:  # pragma: no cover - a missing DB must not stop import
    logger.exception("daily_usage could not be initialised")


def claim(user_id: str, feature: str, limit: int) -> int:
    """Take one of today's `feature` slots for `user_id` and return how
    many are taken, this one included.

    Over `limit` is the caller's reading of the number; `limit` is used
    here for one thing, logging the crossing once, so an operator sees
    a ceiling being reached without a query."""
    try:
        conn = db_conn()
    except PoolBusy:
        # Not a hiccup but a server out of connections (plan 211): open
        # here, a flood that dried the pool would also have lifted every
        # model call's ceiling. The 503 refuses the call instead.
        raise
    except Exception:
        logger.exception("daily_usage: no connection; %s counted as under the cap", feature)
        return 0
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT tz_offset_min FROM user_profiles WHERE user_id = %s",
                (user_id,),
            )
            row = cur.fetchone()
            cur.execute(
                """
                INSERT INTO daily_usage (user_id, feature, day, count)
                VALUES (%s, %s, %s, 1)
                ON CONFLICT (user_id, feature, day)
                DO UPDATE SET count = daily_usage.count + 1
                RETURNING count
                """,
                (user_id, feature, local_today(row[0] if row else None)),
            )
            (count,) = cur.fetchone()
        conn.commit()
    except Exception:
        logger.exception("daily_usage: counter failed; %s counted as under the cap", feature)
        return 0
    finally:
        conn.close()
    if count == limit + 1:
        logger.info("daily limit crossed feature=%s user=%s limit=%d", feature, user_id, limit)
    plan = _plan(user_id)
    planned = ai_limits.plan_limit(feature, plan)
    # 足跡 (plan 218): daily_usage is pruned at thirty days, so how much
    # the rationed features are used, and how often a ceiling is met,
    # would be a month's question only. The event folds into
    # event_daily and outlives it. Never the prompt, only the count --
    # and since plan 342 the plan's allowance beside the route's, so the
    # shadow mode says how often it would have been met.
    from core import events
    props = {"feature": feature, "count": count, "limit": limit, "over": count > limit, "plan": plan}
    if planned is not None:
        props.update(plan_limit=planned, plan_over=count > planned)
    events.record(user_id, "ai_use", props)
    # Under enforcement a day past the cost ceiling is past every
    # allowance: the route reads `over` and takes its way without the
    # model, as at its own ceiling.
    if credits.ENFORCE and count <= limit and spent_today(user_id) >= ai_limits.cost_ceiling_micro(plan):
        return limit + 1
    return count


def _plan(user_id: str) -> str:
    try:
        return credits.plan_of(user_id)
    except Exception:
        logger.exception("daily_usage: the plan could not be read; counted as free")
        return "free"


def ceiling(user_id: str, feature: str, today: int) -> int:
    """The allowance a route holds `feature` to for this learner: its own
    `today` until enforcement, the plan's after (core/ai_limits.py)."""
    if not credits.ENFORCE:
        return today
    return ai_limits.ceiling(_plan(user_id), feature, today)


def spent_today(user_id: str) -> int:
    """What the learner's model calls have cost on their local day, in
    micro-dollars (0 when it cannot be read: the counter fails open)."""
    try:
        conn = db_conn()
    except Exception:
        return 0
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT tz_offset_min FROM user_profiles WHERE user_id = %s", (user_id,))
            row = cur.fetchone()
            cur.execute("SELECT count FROM daily_usage WHERE user_id = %s AND feature = %s AND day = %s",
                        (user_id, ai_limits.COST_FEATURE, local_today(row[0] if row else None)))
            got = cur.fetchone()
        return int(got[0]) if got else 0
    except Exception:
        logger.exception("daily_usage: the day's cost could not be read")
        return 0
    finally:
        conn.close()


def add_cost(user_id: str, feature: str, dollars: float) -> None:
    """Add a call's cost to the learner's day (ai_limits.COST_FEATURE, in
    micro-dollars), and record `ai_ceiling` the once a day it takes them
    past their plan's ceiling. Fails quietly: a cost that could not be
    counted costs the ceiling a little, never the learner a reply."""
    micro = max(0, round(dollars * ai_limits.MICRO))
    if micro <= 0:
        return
    try:
        conn = db_conn()
    except Exception:
        logger.exception("daily_usage: no connection; the call's cost not counted")
        return
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT tz_offset_min FROM user_profiles WHERE user_id = %s", (user_id,))
            row = cur.fetchone()
            cur.execute(
                """
                INSERT INTO daily_usage (user_id, feature, day, count)
                VALUES (%s, %s, %s, %s)
                ON CONFLICT (user_id, feature, day)
                DO UPDATE SET count = daily_usage.count + EXCLUDED.count
                RETURNING count
                """,
                (user_id, ai_limits.COST_FEATURE, local_today(row[0] if row else None), micro),
            )
            (after,) = cur.fetchone()
        conn.commit()
    except Exception:
        logger.exception("daily_usage: the call's cost could not be counted")
        return
    finally:
        conn.close()
    plan = _plan(user_id)
    cap = ai_limits.cost_ceiling_micro(plan)
    if after - micro < cap <= after:
        logger.info("ai cost ceiling crossed user=%s plan=%s feature=%s", user_id, plan, feature)
        from core import events
        events.record(user_id, "ai_ceiling", {"plan": plan, "feature": feature})



def release(user_id: str, feature: str) -> None:
    """Give back one of today's `feature` slots for `user_id`: the one
    claim() took for a call no model was paid for. Never below 0, and a
    day with no row is left without one.

    The day is the learner's today, as claim() reads it: a call that
    straddled their midnight gives back today's slot rather than
    yesterday's, which can only leave them one more, never one fewer.

    Fails quietly, as claim() fails open: a refund that could not be
    written costs the learner the slot, which is today's behaviour."""
    try:
        conn = db_conn()
    except Exception:
        logger.exception("daily_usage: no connection; %s slot not given back", feature)
        return
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT tz_offset_min FROM user_profiles WHERE user_id = %s",
                (user_id,),
            )
            row = cur.fetchone()
            cur.execute(
                """
                UPDATE daily_usage SET count = count - 1
                 WHERE user_id = %s AND feature = %s AND day = %s AND count > 0
                RETURNING count
                """,
                (user_id, feature, local_today(row[0] if row else None)),
            )
            given = cur.fetchone()
        conn.commit()
    except Exception:
        logger.exception("daily_usage: refund failed; %s slot not given back", feature)
        return
    finally:
        conn.close()
    if given is None:
        return
    # 足跡: ai_use counted the claim when it was taken; this says it was
    # given back, so the dashboard's calls are the claims less these.
    from core import events
    events.record(user_id, "ai_refund", {"feature": feature})


def _unavailable(exc: BaseException) -> bool:
    """Whether `exc` is, or was raised while handling, an LLMUnavailable:
    the routes turn it into an HTTPException(503) inside their except."""
    from study.llm_shared import LLMUnavailable
    seen = set()
    while exc is not None and id(exc) not in seen:
        if isinstance(exc, LLMUnavailable):
            return True
        seen.add(id(exc))
        exc = exc.__cause__ or exc.__context__
    return False


@contextmanager
def refund_unbilled(user_id: str, feature: str):
    """Around the model calls a claimed slot pays for: the slot is given
    back if the block fails with LLMUnavailable (raised, or the cause of
    what was raised) and no call inside it was billed (llm_shared's
    meter). A success, a billed reply refused or unreadable, a timeout
    mid-answer or any other error keeps it. The exception goes on as it
    was. Whatever the block's calls cost is added to the learner's day
    (add_cost)."""
    from study.llm_shared import metered
    with metered() as meter:
        try:
            yield
        except BaseException as e:
            if not meter.billed and _unavailable(e):
                release(user_id, feature)
            raise
        finally:
            # What the block's calls cost, onto the learner's day (plan
            # 342), whether its reply was used or not: a billed reply is
            # paid for either way.
            if meter.cost > 0:
                add_cost(user_id, feature, meter.cost)
