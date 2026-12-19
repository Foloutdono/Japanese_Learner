"""
Claim the content audit's next slice, so that any number of runs can
audit at once (plan 351).

    python -m scripts.audit_claim                          # the ledger: filed, claimed, abandoned, next free
    python -m scripts.audit_claim --claim                  # take the next free deal; prints it as JSON
    python -m scripts.audit_claim --file 701 --body r.md   # the run's report, into the issue it claimed
    python -m scripts.audit_claim --release 701            # give a claim back, unaudited

── Deals ─────────────────────────────────────────────────────
scripts/audit_slice.py deals the slices in one order, the rotation's:
deal n is slice_for(n), the areas in turn. Until FIRST_CLAIMED the
calendar took them, one deal a Tuesday or Friday, so the slice was a
function of the date and two runs on one day audited the same slice.
From FIRST_CLAIMED (deal 27, the run of 2026-12-22) a deal is claimed:
a run, whenever it starts and however many start with it, takes the
lowest deal no other run holds. Ten runs launched together audit ten
slices, and the scheduled run after them takes the eleventh.

── The ledger is the issues ──────────────────────────────────
Nothing is stored anywhere else. A claim is the run's own issue, opened
at once as a stub whose first line is a marker,

    <!-- content-audit deal=27 state=claimed -->

and the run's report replaces the stub (--file), its marker turned to
state=filed. Read over every issue labelled content-audit:

- a deal is FILED when an issue carries its marker with state=filed,
  open or closed, whatever the reason: a report the maintainer declined
  was still made;
- else it is HELD by an open stub younger than CLAIM_TTL; of two, the
  first opened (the lower number) holds it, and the other's run closes
  its own stub and claims again;
- else it is FREE: never claimed, or its stub abandoned (open, no report
  after CLAIM_TTL: the run died) or given back.

A run takes the lowest free deal, so a deal an earlier run abandoned is
taken again before any new one, which is what UNFILED did by hand for
the calendar's runs. A stub that loses, is released or is abandoned is
closed, renamed and taken off the label, so the label lists the reports
and the live claims and nothing else. The marker is the ledger: an
issue's first line is not edited by hand.

── Why a claim is final ──────────────────────────────────────
Issue numbers only grow. A run opens its stub, waits SETTLE seconds, and
reads the ledger again: if its stub is then the lowest live one for the
deal, no stub opened later can be lower, so the deal is the run's for
good. A run first waits a random moment (up to JITTER), so runs launched
in the same second rarely race at all; a race costs a closed stub, never
a slice audited twice.

Reads and writes go through `gh api` (REST), as everything a Routine's
session does on GitHub. The status (no flag) only reads.
"""
import argparse
import dataclasses
import datetime as dt
import json
import random
import re
import subprocess
import sys
import time

from scripts import audit_slice

REPO = "Foloutdono/Japanese_Learner"
LABEL = "content-audit"
# A run takes twenty to forty minutes; one with no report after six
# hours has died, and its deal is free again.
CLAIM_TTL = dt.timedelta(hours=6)
# How long a run waits between opening its stub and reading the ledger
# again, for any stub opened just before its own to be listed.
SETTLE = 10.0
# The most a run waits before its first claim, in seconds.
JITTER = 45.0
# Claims a run tries before giving up: each lost one means another run
# took that deal, so this many runs would have to start within seconds.
ATTEMPTS = 8

_MARK = re.compile(r"<!--\s*content-audit\s+deal=(\d+)\s+state=([a-z]+)\s*-->")


def marker(deal: int, state: str) -> str:
    return f"<!-- content-audit deal={deal} state={state} -->"


def read_marker(body: str | None) -> tuple[int, str] | None:
    found = _MARK.search(body or "")
    return (int(found.group(1)), found.group(2)) if found else None


def strip_markers(text: str) -> str:
    return _MARK.sub("", text).lstrip("\n")


def _when(stamp: str) -> dt.datetime:
    return dt.datetime.fromisoformat(stamp.replace("Z", "+00:00"))


def utcnow() -> dt.datetime:
    return dt.datetime.now(dt.timezone.utc)


# ── the ledger ────────────────────────────────────────────────

@dataclasses.dataclass(frozen=True)
class Entry:
    number: int
    deal: int
    state: str
    open: bool
    opened: dt.datetime
    url: str
    title: str


def entries(issues: list[dict]) -> list[Entry]:
    """The issues that carry a marker, lowest number first."""
    out = []
    for issue in issues:
        mark = read_marker(issue.get("body"))
        if mark is None or "pull_request" in issue:
            continue
        out.append(Entry(number=issue["number"], deal=mark[0], state=mark[1],
                         open=issue["state"] == "open", opened=_when(issue["created_at"]),
                         url=issue.get("html_url", ""), title=issue.get("title", "")))
    return sorted(out, key=lambda e: e.number)


@dataclasses.dataclass
class Ledger:
    filed: dict[int, Entry]
    held: dict[int, Entry]
    abandoned: list[Entry]

    def taken(self, deal: int) -> bool:
        return deal < audit_slice.FIRST_CLAIMED or deal in self.filed or deal in self.held

    def free(self, count: int, start: int = audit_slice.FIRST_CLAIMED) -> list[int]:
        """The `count` lowest free deals from `start`."""
        out, deal = [], max(start, audit_slice.FIRST_CLAIMED)
        while len(out) < count:
            if not self.taken(deal):
                out.append(deal)
            deal += 1
        return out


def ledger(issues: list[dict], now: dt.datetime) -> Ledger:
    """What every deal is, read off the issues alone (the module's rules)."""
    marked = entries(issues)
    filed: dict[int, Entry] = {}
    for entry in marked:
        if entry.state == "filed":
            filed.setdefault(entry.deal, entry)
    held: dict[int, Entry] = {}
    abandoned = []
    for entry in marked:
        if entry.state != "claimed" or not entry.open or entry.deal in filed:
            continue
        if now - entry.opened >= CLAIM_TTL:
            abandoned.append(entry)
        else:
            held.setdefault(entry.deal, entry)
    return Ledger(filed=filed, held=held, abandoned=abandoned)


# ── GitHub ────────────────────────────────────────────────────

class GitHub:
    """The four calls the ledger needs, through `gh api`."""

    def __init__(self, repo: str = REPO):
        self.repo = repo

    def _api(self, path: str, method: str = "GET", payload: dict | None = None):
        cmd = ["gh", "api", path, "-X", method]
        if payload is not None:
            cmd += ["--input", "-"]
        done = subprocess.run(cmd, input=None if payload is None else json.dumps(payload),
                              capture_output=True, text=True)
        if done.returncode:
            raise RuntimeError(f"gh api {method} {path}: "
                               f"{(done.stderr or done.stdout).strip()}")
        return json.loads(done.stdout) if done.stdout.strip() else None

    def issues(self) -> list[dict]:
        # Paged by hand: --paginate can stop after the first page.
        out, page = [], 1
        while True:
            batch = self._api(f"repos/{self.repo}/issues?labels={LABEL}"
                              f"&state=all&per_page=100&page={page}")
            out += batch
            if len(batch) < 100:
                return out
            page += 1

    def create(self, title: str, body: str) -> dict:
        return self._api(f"repos/{self.repo}/issues", "POST",
                         {"title": title, "body": body, "labels": [LABEL]})

    def update(self, number: int, fields: dict) -> dict:
        return self._api(f"repos/{self.repo}/issues/{number}", "PATCH", fields)


# ── claiming ──────────────────────────────────────────────────

def title_of(chosen: dict) -> str:
    return f"audit: {chosen['id']} — {chosen['title']}"


def stub_body(deal: int, chosen: dict, now: dt.datetime) -> str:
    hours = int(CLAIM_TTL.total_seconds() // 3600)
    return (f"{marker(deal, 'claimed')}\n"
            f"**Claimed, not yet audited.** Deal {deal}: `{chosen['id']}`, {chosen['title']} "
            f"(`{chosen['source']}`), claimed {now:%Y-%m-%d %H:%M} UTC.\n\n"
            f"The run that claimed it replaces this body with its report. A claim with no "
            f"report after {hours} hours is abandoned, and the next run takes the deal again "
            f"(`python -m scripts.audit_claim`; docs/content-audit/PLAYBOOK.md).\n")


def retire(gh, number: int, deal: int, state: str, note: str) -> None:
    """Close a stub that holds nothing: lost, released or abandoned. Off
    the label, so the label lists reports and live claims alone."""
    gh.update(number, {"state": "closed", "state_reason": "not_planned", "labels": [],
                       "title": f"audit claim {state}: deal {deal}",
                       "body": f"{marker(deal, state)}\n{note}\n"})


def claim(gh, now=utcnow, sleep=time.sleep, rand=random.random,
          jitter: float = JITTER, settle: float = SETTLE, log=None) -> dict:
    """Take the lowest free deal; the result names it and its issue."""
    log = log or (lambda line: print(line, file=sys.stderr))
    sleep(rand() * jitter)
    for _ in range(ATTEMPTS):
        deal = ledger(gh.issues(), now()).free(1)[0]
        chosen = audit_slice.slice_for(deal)
        stub = gh.create(title_of(chosen), stub_body(deal, chosen, now()))
        sleep(settle)
        book = ledger(gh.issues(), now())
        holder = book.held.get(deal)
        if holder is not None and holder.number == stub["number"]:
            for old in book.abandoned:
                if old.deal == deal:
                    retire(gh, old.number, deal, "abandoned",
                           f"No report after {CLAIM_TTL}; deal {deal} was taken again "
                           f"in #{stub['number']}.")
            return {"deal": deal, "slice": chosen["id"], "title": chosen["title"],
                    "issue": stub["number"], "url": stub.get("html_url", "")}
        first = f"#{holder.number}" if holder else "a run whose claim is not listed yet"
        log(f"deal {deal} was claimed first by {first}; claiming again")
        retire(gh, stub["number"], deal, "lost",
               f"Deal {deal} was claimed first by {first}; this run claimed again.")
    raise RuntimeError(f"no deal claimed after {ATTEMPTS} tries")


def _own_claim(gh, number: int, now: dt.datetime) -> tuple[Entry, Ledger]:
    issues = gh.issues()
    book = ledger(issues, now)
    mine = next((e for e in entries(issues) if e.number == number), None)
    if mine is None or mine.state != "claimed" or not mine.open:
        raise RuntimeError(f"#{number} is not an open content-audit claim")
    return mine, book


def file_report(gh, number: int, report: str, now=utcnow) -> str:
    """The report replaces the stub, its marker turned to filed."""
    mine, book = _own_claim(gh, number, now())
    if mine.deal in book.filed:
        raise RuntimeError(f"deal {mine.deal} was already filed in #{book.filed[mine.deal].number}")
    holder = book.held.get(mine.deal)
    if holder is not None and holder.number != number:
        # Only after CLAIM_TTL: this run was taken for dead.
        raise RuntimeError(f"#{number} no longer holds deal {mine.deal}: #{holder.number} took it")
    if not report.strip():
        raise RuntimeError("the report is empty")
    done = gh.update(number, {"body": f"{marker(mine.deal, 'filed')}\n{strip_markers(report)}"})
    return done.get("html_url", "") if done else ""


def release(gh, number: int, now=utcnow) -> None:
    mine, _ = _own_claim(gh, number, now())
    retire(gh, number, mine.deal, "released",
           f"Given back unaudited by the run that claimed it; deal {mine.deal} is free again.")


# ── cli ───────────────────────────────────────────────────────

def status(gh, now: dt.datetime, out=print) -> None:
    book = ledger(gh.issues(), now)
    for deal, entry in sorted(book.filed.items())[-5:]:
        out(f"filed      deal {deal:<4} #{entry.number:<5} {entry.title}")
    for deal, entry in sorted(book.held.items()):
        minutes = int((now - entry.opened).total_seconds() // 60)
        out(f"claimed    deal {deal:<4} #{entry.number:<5} {entry.title}  ({minutes} min ago)")
    for entry in book.abandoned:
        hours = (now - entry.opened).total_seconds() / 3600
        out(f"abandoned  deal {entry.deal:<4} #{entry.number:<5} {entry.title}  "
            f"(no report after {hours:.0f} h: the next claim takes it)")
    top = max([audit_slice.FIRST_CLAIMED - 1, *book.filed, *book.held])
    out(f"highest deal taken: {top}")
    out("next free:")
    for deal in book.free(6):
        chosen = audit_slice.slice_for(deal)
        out(f"           deal {deal:<4}        {chosen['id']:<26} {chosen['title']}")


def main(argv=None, gh=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--claim", action="store_true", help="take the next free deal")
    parser.add_argument("--file", type=int, metavar="ISSUE", help="file the report into this claim")
    parser.add_argument("--body", metavar="PATH", help="the report, with --file")
    parser.add_argument("--release", type=int, metavar="ISSUE", help="give this claim back")
    parser.add_argument("--no-wait", action="store_true", help="claim without the random wait")
    parser.add_argument("--repo", default=REPO)
    args = parser.parse_args(argv)
    gh = gh or GitHub(args.repo)
    try:
        if args.claim:
            print(json.dumps(claim(gh, jitter=0 if args.no_wait else JITTER),
                             ensure_ascii=False))
        elif args.file is not None:
            if not args.body:
                parser.error("--file needs --body")
            with open(args.body, encoding="utf-8") as f:
                print(file_report(gh, args.file, f.read()))
        elif args.release is not None:
            release(gh, args.release)
            print(f"#{args.release} released")
        else:
            status(gh, utcnow())
    except RuntimeError as err:
        print(err, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
