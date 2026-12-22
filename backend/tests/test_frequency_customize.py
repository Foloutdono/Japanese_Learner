"""POST /api/frequency/{domain}/customize holds what it is sent: a key
that is not a string, or a tier past the domain's tiers (or the INTEGER
column), is a 422 rather than a 500, and a learner's overrides are
bounded across requests, not only within one (plan 211)."""
import os

os.environ.setdefault("DATABASE_URL", "postgresql://postgres:dev@localhost:5433/jp_test")
os.environ.setdefault("DEV_USER_ID", "test-user")

from fastapi.testclient import TestClient

import content.frequency_data as freq
from main import app
from routes import frequency

client = TestClient(app)
URL = "/api/frequency/kanji/customize"


def _reset():
    client.post("/api/frequency/kanji/reset", json={"keys": []})


def _a_key():
    return freq.standard_order("kanji")[0]


def test_a_valid_override_is_applied():
    _reset()
    r = client.post(URL, json={"overrides": [{"key": _a_key(), "tier": 2}]})
    assert r.status_code == 200
    assert r.json()["applied"] == 1
    assert r.json()["overrides"] == {_a_key(): 2}
    _reset()


def test_an_unknown_key_is_skipped_not_refused():
    _reset()
    r = client.post(URL, json={"overrides": [{"key": "not-a-kanji", "tier": 1}]})
    assert r.status_code == 200
    assert r.json()["skipped_unknown_keys"] == ["not-a-kanji"]


def test_a_key_that_is_not_a_string_is_a_422():
    for key in ([1], 5, None, ""):
        r = client.post(URL, json={"overrides": [{"key": key, "tier": 1}]})
        assert r.status_code == 422, key


def test_a_tier_out_of_range_is_a_422():
    last = freq.tier_count("kanji", min(freq.TIER_SIZES))
    for tier in (0, -1, True, "2", last + 1, 2**31, 10**18):
        r = client.post(URL, json={"overrides": [{"key": _a_key(), "tier": tier}]})
        assert r.status_code == 422, tier
    r = client.post(URL, json={"overrides": [{"key": _a_key(), "tier": last}]})
    assert r.status_code == 200
    _reset()


def test_the_overrides_are_bounded_across_requests(monkeypatch):
    _reset()
    monkeypatch.setattr(frequency, "OVERRIDES_MAX", 2)
    keys = freq.standard_order("kanji")[:3]
    ok = client.post(URL, json={"overrides": [{"key": k, "tier": 1} for k in keys[:2]]})
    assert ok.status_code == 200
    # Moving a key already held is not a new one.
    again = client.post(URL, json={"overrides": [{"key": keys[0], "tier": 3}]})
    assert again.status_code == 200
    over = client.post(URL, json={"overrides": [{"key": keys[2], "tier": 1}]})
    assert over.status_code == 422
    assert set(client.post(URL, json={"overrides": []}).json()["overrides"]) == set(keys[:2])
    _reset()
