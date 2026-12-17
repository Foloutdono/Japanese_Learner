"""郵便受け — the mailbox (plan 347, the owner's pick of the canvas
"Tsuji — mailbox": A+, the envelope beside the HUD's gear, and behind it
the featured-card list).

What Tsuji tells its learners -- an update, an event, a piece of news --
is a letter in content/mailbox.json, written by hand in every language
the app speaks, and held to problems() below by tests/test_mailbox.py.
A letter says what the app does today, never a promise.

What a learner has read is a row of `mailbox_reads` (routes/mailbox.py);
nothing else is kept. Which letters are unread for a learner:

  - an update or a piece of news published on or after the day their
    account was made: one published before it told them nothing they
    did not meet the app with, so it stands in the list already read;
  - an event while it has not closed, whoever the learner is.

The badge on the envelope is the count of those not read yet; reading a
letter, or marking them all read, is what lowers it. Opening the sheet
alone does not: it is an inbox, and a letter left unread stays so.

The featured card at the head of the list is the event open or next to
open, else the newest letter.
"""
from __future__ import annotations

import json
import re
from datetime import date
from functools import lru_cache
from pathlib import Path

from translations import SPOKEN

PATH = Path(__file__).resolve().parent.parent / "content" / "mailbox.json"

KINDS = ("update", "event", "news")
TEXTS = ("title", "lead", "body")
# A letter's id is its key in mailbox_reads: short and plain, and never
# reused for another letter, or its readers would have read it already.
ID_RE = re.compile(r"^[a-z0-9][a-z0-9-]{0,47}$")
# Where an action may lead: one of the app's own paths, never a site.
ROUTE_RE = re.compile(r"^/[a-z0-9/_-]*$")
IMAGE_RE = re.compile(r"^/mailbox/[a-z0-9-]+\.(jpg|webp|png)$")
# The most ids one request may mark read (routes/mailbox.py).
MAX_IDS = 50


@lru_cache(maxsize=1)
def letters() -> tuple[dict, ...]:
    """Every letter of the file, newest first (a tie keeps the file's
    order)."""
    with PATH.open(encoding="utf-8") as fh:
        rows = json.load(fh)["letters"]
    return tuple(sorted(rows, key=lambda r: r["date"], reverse=True))


def ids() -> frozenset[str]:
    return frozenset(r["id"] for r in letters())


def _day(value) -> date | None:
    try:
        return date.fromisoformat(value)
    except (TypeError, ValueError):
        return None


def _whole(text, where: str) -> list[str]:
    if not isinstance(text, dict):
        return [f"{where}: not a table of languages"]
    out = []
    for lang in SPOKEN:
        value = text.get(lang)
        if not isinstance(value, str) or not value.strip():
            out.append(f"{where}: no {lang}")
    extra = set(text) - set(SPOKEN)
    if extra:
        out.append(f"{where}: unknown languages {sorted(extra)}")
    return out


def problems(rows) -> list[str]:
    """What is wrong with a list of letters, as lines; [] when nothing."""
    out: list[str] = []
    seen: set[str] = set()
    for i, row in enumerate(rows):
        lid = row.get("id")
        where = f"letter {lid or i}"
        if not isinstance(lid, str) or not ID_RE.match(lid):
            out.append(f"{where}: id must be lowercase letters, digits and -")
        elif lid in seen:
            out.append(f"{where}: id used twice")
        else:
            seen.add(lid)
        kind = row.get("kind")
        if kind not in KINDS:
            out.append(f"{where}: kind must be one of {KINDS}")
        if _day(row.get("date")) is None:
            out.append(f"{where}: date must be YYYY-MM-DD")
        for key in TEXTS:
            out += _whole(row.get(key), f"{where} {key}")
        opens, closes = _day(row.get("opens")), _day(row.get("closes"))
        if kind == "event":
            if opens is None or closes is None:
                out.append(f"{where}: an event has opens and closes, YYYY-MM-DD")
            elif closes < opens:
                out.append(f"{where}: closes before it opens")
            elif _day(row.get("date")) and _day(row.get("date")) > opens:
                out.append(f"{where}: published after it opens")
        elif "opens" in row or "closes" in row:
            out.append(f"{where}: only an event has dates")
        action = row.get("action")
        if action is not None:
            if not isinstance(action, dict) or not ROUTE_RE.match(str(action.get("to", ""))):
                out.append(f"{where}: action.to must be one of the app's paths")
            else:
                out += _whole(action.get("label"), f"{where} action label")
        image = row.get("image")
        if image is not None and not (isinstance(image, str) and IMAGE_RE.match(image)):
            out.append(f"{where}: image must be /mailbox/<name>.jpg|webp|png")
        known = {"id", "kind", "date", "opens", "closes", "action", "image", *TEXTS}
        extra = set(row) - known
        if extra:
            out.append(f"{where}: unknown keys {sorted(extra)}")
    return out


def published(today: date) -> list[dict]:
    """The letters out by `today`, newest first."""
    return [r for r in letters() if _day(r["date"]) <= today]


def is_open(letter: dict, today: date) -> bool:
    """An event that has not closed yet (open, or still to open)."""
    return letter["kind"] == "event" and _day(letter["closes"]) >= today


def counts(letter: dict, joined: date | None, today: date) -> bool:
    """Whether the letter is news to a learner whose account was made on
    `joined` (None: not known, every letter counts)."""
    if letter["kind"] == "event":
        return is_open(letter, today)
    return joined is None or _day(letter["date"]) >= joined


def unread(rows, read: set[str], joined: date | None, today: date) -> list[str]:
    """The ids of `rows` the learner has not read and that count."""
    return [r["id"] for r in rows if r["id"] not in read and counts(r, joined, today)]


def featured(rows, today: date) -> dict | None:
    """The event open or next to open (the soonest to close, then to
    open), else the newest letter."""
    events = [r for r in rows if is_open(r, today)]
    if events:
        return min(events, key=lambda r: (r["closes"], r["opens"]))
    return rows[0] if rows else None


def localised(letter: dict, lang: str) -> dict:
    """A letter as the screen reads it, in `lang` (a spoken one); a
    language a letter is not written in yet reads its English."""
    def say(text: dict) -> str:
        return text.get(lang) or text["en"]

    out = {
        "id": letter["id"],
        "kind": letter["kind"],
        "date": letter["date"],
        **{key: say(letter[key]) for key in TEXTS},
    }
    if letter["kind"] == "event":
        out["opens"], out["closes"] = letter["opens"], letter["closes"]
    if "action" in letter:
        out["action"] = {"to": letter["action"]["to"], "label": say(letter["action"]["label"])}
    if "image" in letter:
        out["image"] = letter["image"]
    return out
