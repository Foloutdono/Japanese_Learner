"""The content audit's claims (plan 351), held to what they promise.

scripts/audit_claim.py lets any number of runs audit at once: each
claims the lowest deal no other run holds, its own issue is the claim,
and the issues are the whole ledger. What must hold: two runs never
audit one deal, a run that dies gives its deal back to the next one, a
report filed or declined keeps its deal for good, and no claimed deal
is one the calendar already dealt.

GitHub is an in-memory stand-in here, consistent as the real one is
after SETTLE: the rules are the module's, not the network's.
"""
import datetime as dt
import threading
import unittest

from scripts import audit_claim as claims
from scripts import audit_slice as audit

NOW = dt.datetime(2026, 12, 22, 6, 10, tzinfo=dt.timezone.utc)


class FakeGitHub:
    """Issues in memory, numbered as GitHub numbers them: only upward."""

    def __init__(self, now=NOW):
        self.store: dict[int, dict] = {}
        self.number = 700
        self.now = now
        self.lock = threading.Lock()
        self.before_create = None

    def add(self, body: str, *, opened=None, state="open", labels=(claims.LABEL,), title="t") -> int:
        with self.lock:
            self.number += 1
            self.store[self.number] = {
                "number": self.number, "title": title, "body": body, "state": state,
                "labels": [{"name": name} for name in labels],
                "created_at": (opened or self.now).isoformat().replace("+00:00", "Z"),
                "html_url": f"https://github.test/issues/{self.number}"}
            return self.number

    def issues(self) -> list[dict]:
        with self.lock:
            return [dict(issue) for issue in self.store.values()
                    if any(label["name"] == claims.LABEL for label in issue["labels"])]

    def create(self, title: str, body: str) -> dict:
        if self.before_create:
            hook, self.before_create = self.before_create, None
            hook()
        number = self.add(body, title=title)
        return dict(self.store[number])

    def update(self, number: int, fields: dict) -> dict:
        with self.lock:
            issue = self.store[number]
            for key, value in fields.items():
                if key == "labels":
                    issue["labels"] = [{"name": name} for name in value]
                elif key != "state_reason":
                    issue[key] = value
            return dict(issue)


def _claim(gh, **kw) -> dict:
    return claims.claim(gh, now=lambda: gh.now, sleep=lambda _s: None,
                        rand=lambda: 0.0, log=lambda _line: None, **kw)


class LedgerTests(unittest.TestCase):
    def test_the_first_claimed_deal_follows_the_calendars_last_run(self) -> None:
        """Deal 27 is the run 2026-12-22 would have been: nothing the
        calendar dealt is claimed again, and nothing is skipped."""
        self.assertEqual(audit.run_date(audit.FIRST_CLAIMED - 1), dt.date(2026, 12, 18))
        self.assertEqual(audit.run_index(dt.date(2026, 12, 22)), audit.FIRST_CLAIMED)
        self.assertEqual(claims.ledger([], NOW).free(1), [audit.FIRST_CLAIMED])

    def test_a_marker_reads_back(self) -> None:
        body = claims.marker(31, "claimed") + "\nIn progress."
        self.assertEqual(claims.read_marker(body), (31, "claimed"))
        self.assertIsNone(claims.read_marker("## audit: vocab-3 — no marker"))
        self.assertEqual(claims.strip_markers(body), "In progress.")

    def test_a_report_keeps_its_deal_however_it_was_closed(self) -> None:
        gh = FakeGitHub()
        gh.add(claims.marker(27, "filed") + "\nreport", state="closed")
        self.assertEqual(claims.ledger(gh.issues(), NOW).free(2), [28, 29])

    def test_the_first_stub_opened_holds_the_deal(self) -> None:
        gh = FakeGitHub()
        first = gh.add(claims.marker(27, "claimed"))
        gh.add(claims.marker(27, "claimed"))
        self.assertEqual(claims.ledger(gh.issues(), NOW).held[27].number, first)

    def test_a_stub_with_no_report_after_the_ttl_is_abandoned(self) -> None:
        gh = FakeGitHub()
        gh.add(claims.marker(27, "claimed"), opened=NOW - claims.CLAIM_TTL)
        gh.add(claims.marker(28, "claimed"), opened=NOW - claims.CLAIM_TTL + dt.timedelta(minutes=1))
        book = claims.ledger(gh.issues(), NOW)
        self.assertEqual([e.deal for e in book.abandoned], [27])
        self.assertEqual(book.free(2), [27, 29])

    def test_a_closed_stub_holds_nothing(self) -> None:
        gh = FakeGitHub()
        gh.add(claims.marker(27, "claimed"), state="closed")
        self.assertEqual(claims.ledger(gh.issues(), NOW).free(1), [27])

    def test_an_issue_without_a_marker_is_not_in_the_ledger(self) -> None:
        """The calendar's issues (#124 ... #661) carry none."""
        gh = FakeGitHub()
        gh.add("## audit: reading-N5-3 — N5 reading sentences 51–75")
        self.assertEqual(claims.entries(gh.issues()), [])


class ClaimTests(unittest.TestCase):
    def test_a_claim_opens_the_deals_issue(self) -> None:
        gh = FakeGitHub()
        got = _claim(gh)
        issue = gh.store[got["issue"]]
        self.assertEqual(got["deal"], audit.FIRST_CLAIMED)
        self.assertEqual(got["slice"], audit.slice_for(audit.FIRST_CLAIMED)["id"])
        self.assertEqual(claims.read_marker(issue["body"]), (audit.FIRST_CLAIMED, "claimed"))
        self.assertTrue(issue["title"].startswith(f"audit: {got['slice']} — "))

    def test_runs_one_after_another_take_the_deals_in_order(self) -> None:
        gh = FakeGitHub()
        self.assertEqual([_claim(gh)["deal"] for _ in range(4)], [27, 28, 29, 30])

    def test_a_run_that_loses_the_race_closes_its_stub_and_takes_the_next(self) -> None:
        gh = FakeGitHub()
        rival = {}
        # Another run opens its stub for deal 27 between this run's read
        # and its own stub: it is lower, so it holds the deal.
        gh.before_create = lambda: rival.setdefault("n", gh.add(claims.marker(27, "claimed")))
        got = _claim(gh)
        self.assertEqual(got["deal"], 28)
        lost = [i for i in gh.store.values() if claims.read_marker(i["body"]) == (27, "lost")]
        self.assertEqual(len(lost), 1)
        self.assertEqual(lost[0]["state"], "closed")
        self.assertEqual(lost[0]["labels"], [])
        self.assertEqual(claims.ledger(gh.issues(), NOW).held[27].number, rival["n"])

    def test_runs_launched_together_audit_different_deals(self) -> None:
        gh = FakeGitHub()
        results, start = [], threading.Barrier(6)

        def run() -> None:
            start.wait()
            results.append(claims.claim(gh, now=lambda: NOW, sleep=lambda s: None if s == 0 else threading.Event().wait(0.05),
                                        rand=lambda: 0.0, log=lambda _line: None))

        threads = [threading.Thread(target=run) for _ in range(6)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join(10)
        deals = sorted(r["deal"] for r in results)
        self.assertEqual(deals, list(range(27, 33)))
        book = claims.ledger(gh.issues(), NOW)
        self.assertEqual(sorted(book.held), deals)
        # Every stub but the six claims was closed and taken off the label.
        self.assertEqual(len(gh.issues()), 6)

    def test_an_abandoned_deal_is_taken_again_first_and_its_stub_closed(self) -> None:
        gh = FakeGitHub()
        gh.add(claims.marker(27, "filed") + "\nreport")
        dead = gh.add(claims.marker(28, "claimed"), opened=NOW - dt.timedelta(hours=7))
        gh.add(claims.marker(29, "claimed"))
        got = _claim(gh)
        self.assertEqual(got["deal"], 28)
        self.assertEqual(gh.store[dead]["state"], "closed")
        self.assertEqual(claims.read_marker(gh.store[dead]["body"]), (28, "abandoned"))
        self.assertIn(f"#{got['issue']}", gh.store[dead]["body"])


class ReportTests(unittest.TestCase):
    def test_the_report_replaces_the_stub(self) -> None:
        gh = FakeGitHub()
        got = _claim(gh)
        claims.file_report(gh, got["issue"], "## audit: x — y\n\nclean\n", now=lambda: NOW)
        body = gh.store[got["issue"]]["body"]
        self.assertEqual(claims.read_marker(body), (got["deal"], "filed"))
        self.assertTrue(body.endswith("clean\n"))
        self.assertEqual(claims.ledger(gh.issues(), NOW).free(1), [got["deal"] + 1])

    def test_a_marker_copied_into_the_report_is_not_doubled(self) -> None:
        gh = FakeGitHub()
        got = _claim(gh)
        claims.file_report(gh, got["issue"], claims.marker(27, "claimed") + "\nreport", now=lambda: NOW)
        self.assertEqual(gh.store[got["issue"]]["body"].count("content-audit deal="), 1)

    def test_a_run_taken_for_dead_cannot_file_over_the_one_that_took_its_deal(self) -> None:
        gh = FakeGitHub()
        slow = gh.add(claims.marker(27, "claimed"), opened=NOW - dt.timedelta(hours=7))
        got = _claim(gh)
        self.assertEqual(got["deal"], 27)
        with self.assertRaises(RuntimeError):
            claims.file_report(gh, slow, "late report", now=lambda: NOW)

    def test_a_slow_run_nobody_replaced_still_files(self) -> None:
        gh = FakeGitHub()
        slow = gh.add(claims.marker(27, "claimed"), opened=NOW - dt.timedelta(hours=7))
        claims.file_report(gh, slow, "late report", now=lambda: NOW)
        self.assertEqual(claims.read_marker(gh.store[slow]["body"]), (27, "filed"))

    def test_an_empty_report_is_refused(self) -> None:
        gh = FakeGitHub()
        got = _claim(gh)
        with self.assertRaises(RuntimeError):
            claims.file_report(gh, got["issue"], "  \n", now=lambda: NOW)

    def test_a_released_claim_frees_its_deal(self) -> None:
        gh = FakeGitHub()
        got = _claim(gh)
        claims.release(gh, got["issue"], now=lambda: NOW)
        self.assertEqual(gh.store[got["issue"]]["state"], "closed")
        self.assertEqual(claims.ledger(gh.issues(), NOW).free(1), [got["deal"]])

    def test_the_status_reads_and_writes_nothing(self) -> None:
        gh = FakeGitHub()
        gh.add(claims.marker(27, "filed") + "\nreport")
        before = {n: dict(i) for n, i in gh.store.items()}
        lines = []
        claims.status(gh, NOW, out=lines.append)
        self.assertEqual(gh.store, before)
        self.assertIn("highest deal taken: 27", lines)


if __name__ == "__main__":
    unittest.main()
