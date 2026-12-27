"""郵便受け — the mailbox (plan 347): the letters are whole and well
formed, a letter is news only to whom it can be, and what a learner has
read is theirs alone."""
import re
from datetime import date, datetime, timezone

import pytest

from core.auth import DEV_USER_ID
from core.db import db_conn
from routes import mailbox as route
from study import mailbox
from tests.conftest import OTHER_USER, acting_as
from translations import SPOKEN


def _wipe(*users):
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            for user in users:
                cur.execute("DELETE FROM mailbox_reads WHERE user_id = %s", (user,))
        conn.commit()
    finally:
        conn.close()


@pytest.fixture(autouse=True)
def clean_reads():
    _wipe(DEV_USER_ID, OTHER_USER)
    yield
    _wipe(DEV_USER_ID, OTHER_USER)


def _letter(**over):
    text = {lang: "x" for lang in SPOKEN}
    row = {"id": "a", "kind": "update", "date": "2026-12-01",
           "title": text, "lead": text, "body": text}
    row.update(over)
    return row


# ── The content ───────────────────────────────────────────────


def test_every_letter_is_whole_and_well_formed():
    assert mailbox.problems(mailbox.letters()) == []
    assert mailbox.letters(), "the mailbox has letters"


def _declared_routes():
    """The paths App.jsx declares, each a pattern: a `:param` stands for
    one segment (/profile/settings/:page reaches .../personalize)."""
    app = (mailbox.PATH.parent.parent.parent / "frontend" / "src" / "App.jsx").read_text(encoding="utf-8")
    return [
        re.compile("^" + re.sub(r":[A-Za-z_]+", "[^/]+", path) + "$")
        # The sentence stations are drawn from one list, by their base.
        for path in re.findall(r'<Route path="([^"]+)"', app) + re.findall(r"\{ base: '([^']+)'", app)
    ]


def test_an_action_leads_to_a_path_the_app_declares():
    routes = _declared_routes()
    assert any(r.match("/profile/settings/personalize") for r in routes)
    assert not any(r.match("/profile/settings/personalize/extra") for r in routes)
    for row in mailbox.letters():
        if "action" in row:
            assert any(r.match(row["action"]["to"]) for r in routes), row["id"]


def test_problems_names_what_is_wrong():
    assert mailbox.problems([_letter()]) == []
    assert any("no id" in p for p in mailbox.problems([_letter(title={"en": "x"})]))
    assert any("twice" in p for p in mailbox.problems([_letter(), _letter()]))
    assert any("kind" in p for p in mailbox.problems([_letter(kind="promo")]))
    assert any("opens and closes" in p for p in mailbox.problems([_letter(kind="event")]))
    assert any("closes before" in p for p in mailbox.problems(
        [_letter(kind="event", opens="2026-12-10", closes="2026-12-09")]))
    assert any("only an event" in p for p in mailbox.problems([_letter(opens="2026-12-10")]))
    assert any("app's paths" in p for p in mailbox.problems(
        [_letter(action={"to": "https://example.com", "label": {l: "x" for l in SPOKEN}})]))
    assert any("unknown keys" in p for p in mailbox.problems([_letter(promise="soon")]))


# ── Who a letter is news to ───────────────────────────────────


def test_an_update_is_news_only_to_who_met_the_app_before_it():
    row = _letter(date="2026-12-01")
    today = date(2026, 12, 17)
    assert mailbox.counts(row, date(2026, 11, 1), today)
    assert mailbox.counts(row, date(2026, 12, 1), today)
    assert not mailbox.counts(row, date(2026, 12, 2), today)
    assert mailbox.counts(row, None, today)


def test_an_event_is_news_to_everyone_until_it_closes():
    row = _letter(kind="event", date="2026-12-01", opens="2026-12-20", closes="2026-12-27")
    joined_after = date(2026, 12, 15)
    assert mailbox.counts(row, joined_after, date(2026, 12, 16))
    assert mailbox.counts(row, joined_after, date(2026, 12, 27))
    assert not mailbox.counts(row, joined_after, date(2026, 12, 28))


def test_the_featured_letter_is_the_open_event_else_the_newest():
    news = _letter(id="n", date="2026-12-10")
    old = _letter(id="o", date="2026-12-01")
    later = _letter(id="e2", kind="event", date="2026-12-01", opens="2027-01-05", closes="2027-01-10")
    soon = _letter(id="e1", kind="event", date="2026-12-01", opens="2026-12-20", closes="2026-12-24")
    today = date(2026, 12, 17)
    assert mailbox.featured([news, old], today)["id"] == "n"
    assert mailbox.featured([news, later, soon, old], today)["id"] == "e1"
    assert mailbox.featured([news, later, soon, old], date(2026, 12, 25))["id"] == "e2"
    assert mailbox.featured([], today) is None


def test_a_letter_dated_ahead_waits_for_its_day():
    newest = mailbox.letters()[0]
    day = date.fromisoformat(newest["date"])
    assert newest in mailbox.published(day)
    assert newest not in mailbox.published(date.fromordinal(day.toordinal() - 1))


# ── The route ─────────────────────────────────────────────────


def _joined(user_id: str, when: datetime):
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "INSERT INTO user_profiles (user_id, username, created_at) VALUES (%s, %s, %s) "
                "ON CONFLICT (user_id) DO UPDATE SET created_at = EXCLUDED.created_at",
                (user_id, f"mbx-{user_id[-6:]}", when),
            )
        conn.commit()
    finally:
        conn.close()


@pytest.fixture
def old_account():
    _joined(DEV_USER_ID, datetime(2026, 1, 1, tzinfo=timezone.utc))


def test_the_mailbox_reads_in_the_learners_language(client, old_account):
    body = client.get("/api/mailbox?lang=fr").json()
    first = mailbox.letters()[0]
    every = [body["featured"], *body["letters"]]
    assert [r["id"] for r in every] == [r["id"] for r in mailbox.published(route._today())]
    assert body["featured"]["title"] == first["title"]["fr"]
    assert body["unread"] == len(every) == sum(r["unread"] for r in every)


def test_reading_lowers_the_badge_and_is_the_learners_alone(client, old_account):
    total = client.get("/api/mailbox").json()["unread"]
    assert route.unread_count(DEV_USER_ID) == total
    one = mailbox.letters()[0]["id"]
    assert client.post("/api/mailbox/read", json={"ids": [one, one, "no-such"]}).json()["unread"] == total - 1
    assert client.get("/api/profile").json()["mailboxUnread"] == total - 1
    body = client.get("/api/mailbox").json()
    assert body["featured"]["unread"] is False
    with acting_as(OTHER_USER):
        assert client.get("/api/mailbox").json()["featured"]["unread"] is True
    assert client.post("/api/mailbox/read", json={"all": True}).json()["unread"] == 0


def test_a_new_account_starts_with_the_old_letters_read(client):
    _joined(DEV_USER_ID, datetime.now(timezone.utc))
    try:
        body = client.get("/api/mailbox").json()
        today = route._today().isoformat()
        assert all(not r["unread"] for r in body["letters"] if r["date"] < today)
    finally:
        _joined(DEV_USER_ID, datetime(2026, 1, 1, tzinfo=timezone.utc))


def test_marking_read_is_bounded(client):
    many = [f"x{i}" for i in range(mailbox.MAX_IDS + 1)]
    assert client.post("/api/mailbox/read", json={"ids": many}).status_code == 422
    assert client.post("/api/mailbox/read", json={"ids": ["x" * 65]}).status_code == 422
