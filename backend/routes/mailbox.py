"""郵便受け — the mailbox (plan 347). study/mailbox.py says which
letters there are and which are news to whom; this keeps what a learner
has read.

GET  /api/mailbox?lang=   the letters out today, newest first, each
                          with `unread`; the featured one apart.
POST /api/mailbox/read    {ids} or {all: true}: the letters read.

The envelope's badge is GET /api/profile's `mailboxUnread` (unread_count
below), so the HUD, mounted on every screen, asks the mailbox nothing
until it is opened.

No cascade from auth (ADR 0010): `user_id` is a bare column, and
DELETE /api/account and scripts/purge_orphans.py are what clear it.
"""
import logging
from datetime import date, datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field

from core.auth import get_user_id
from core.db import db_conn
from core.rls import enable_rls
from study import mailbox
from translations import spoken

router = APIRouter()
logger = logging.getLogger(__name__)


def _ensure_schema() -> None:
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("""
                CREATE TABLE IF NOT EXISTS mailbox_reads (
                    user_id   TEXT NOT NULL,
                    letter_id TEXT NOT NULL,
                    read_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                    PRIMARY KEY (user_id, letter_id)
                )
            """)
            enable_rls(cur, "mailbox_reads")
        conn.commit()
    finally:
        conn.close()


try:
    _ensure_schema()
except Exception:  # pragma: no cover - a missing DB must not stop import
    logger.exception("mailbox_reads schema could not be initialised")


def _today() -> date:
    return datetime.now(timezone.utc).date()


def _state(user_id: str) -> tuple[set[str], date | None]:
    """The ids the learner has read, and the day their account was made
    (None when they have no profile yet)."""
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT letter_id FROM mailbox_reads WHERE user_id = %s", (user_id,))
            read = {r["letter_id"] if isinstance(r, dict) else r[0] for r in cur.fetchall()}
            cur.execute("SELECT created_at FROM user_profiles WHERE user_id = %s", (user_id,))
            row = cur.fetchone()
    finally:
        conn.close()
    made = (row["created_at"] if isinstance(row, dict) else row[0]) if row else None
    return read, (made.astimezone(timezone.utc).date() if made else None)


def unread_count(user_id: str, today: date | None = None) -> int:
    """The badge: letters out, news to this learner and not read."""
    today = today or _today()
    read, joined = _state(user_id)
    return len(mailbox.unread(mailbox.published(today), read, joined, today))


@router.get("/api/mailbox")
def get_mailbox(
    lang: str = Query("en", max_length=16),
    user_id: str = Depends(get_user_id),
):
    lang = spoken(lang)
    today = _today()
    rows = mailbox.published(today)
    read, joined = _state(user_id)
    fresh = set(mailbox.unread(rows, read, joined, today))
    top = mailbox.featured(rows, today)

    def view(row):
        return {**mailbox.localised(row, lang), "unread": row["id"] in fresh}

    return {
        "today": today.isoformat(),
        "featured": view(top) if top else None,
        "letters": [view(r) for r in rows if top is None or r["id"] != top["id"]],
        "unread": len(fresh),
    }


class ReadRequest(BaseModel):
    ids: list[Annotated[str, Field(max_length=64)]] = Field(default_factory=list, max_length=mailbox.MAX_IDS)
    all: bool = False


@router.post("/api/mailbox/read")
def read_letters(body: ReadRequest, user_id: str = Depends(get_user_id)):
    today = _today()
    rows = mailbox.published(today)
    if body.all:
        read, joined = _state(user_id)
        chosen = mailbox.unread(rows, read, joined, today)
    else:
        out = {r["id"] for r in rows}
        chosen = [i for i in dict.fromkeys(body.ids) if i in out]
    if chosen:
        conn = db_conn()
        try:
            with conn.cursor() as cur:
                cur.executemany(
                    "INSERT INTO mailbox_reads (user_id, letter_id) VALUES (%s, %s) "
                    "ON CONFLICT DO NOTHING",
                    [(user_id, i) for i in chosen],
                )
            conn.commit()
        finally:
            conn.close()
    return {"unread": unread_count(user_id, today)}
