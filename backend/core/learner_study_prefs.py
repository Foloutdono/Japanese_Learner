# ── 好み — a learner's switches, read off the account (plan 348) ──
# study/study_prefs.py says what they mean; this reads the learner's
# choice. A comfort like the card contents: a failed read answers with
# every switch at its default, and never fails the request that asked.
import logging

from study import study_prefs

logger = logging.getLogger(__name__)


def read(user_id: str) -> dict[str, bool]:
    """The learner's switches, every one answered (study_prefs.resolve)."""
    from core.db import db_conn

    try:
        conn = db_conn()
        try:
            with conn.cursor() as cur:
                cur.execute("SELECT study_prefs FROM user_profiles WHERE user_id = %s", (user_id,))
                row = cur.fetchone()
        finally:
            conn.close()
    except Exception:
        logger.exception("study prefs lookup failed")
        return study_prefs.resolve(None)
    if not row:
        return study_prefs.resolve(None)
    return study_prefs.resolve(row.get("study_prefs") if isinstance(row, dict) else row[0])
