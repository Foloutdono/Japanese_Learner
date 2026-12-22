"""core/once: a result posted twice is written once."""
import threading
import time

import pytest

from core import once


@pytest.fixture(autouse=True)
def _clean():
    once.forget_all()
    yield
    once.forget_all()


def _counter():
    calls = []

    def fn():
        calls.append(1)
        return {"n": len(calls)}

    return calls, fn


KEY = "0f8b6c1e-4d2a-4f7e-9a1b-2c3d4e5f6a7b"


def test_a_key_runs_once_and_answers_the_same():
    calls, fn = _counter()
    assert once.run_once("u", "/r", KEY, fn) == {"n": 1}
    assert once.run_once("u", "/r", KEY, fn) == {"n": 1}
    assert len(calls) == 1


def test_no_key_or_a_malformed_one_runs_every_time():
    calls, fn = _counter()
    once.run_once("u", "/r", None, fn)
    once.run_once("u", "/r", None, fn)
    once.run_once("u", "/r", "bad key!", fn)
    once.run_once("u", "/r", "bad key!", fn)
    assert len(calls) == 4


def test_the_key_is_the_learners_and_the_routes():
    calls, fn = _counter()
    once.run_once("u", "/r", KEY, fn)
    once.run_once("v", "/r", KEY, fn)
    once.run_once("u", "/s", KEY, fn)
    assert len(calls) == 3


def test_a_body_that_raised_runs_again():
    tries = []

    def fn():
        tries.append(1)
        if len(tries) == 1:
            raise RuntimeError("db down")
        return "ok"

    with pytest.raises(RuntimeError):
        once.run_once("u", "/r", KEY, fn)
    assert once.run_once("u", "/r", KEY, fn) == "ok"
    assert len(tries) == 2


def test_a_retry_that_arrives_mid_run_waits_for_the_first():
    started, release = threading.Event(), threading.Event()
    calls = []

    def slow():
        calls.append(1)
        started.set()
        release.wait(5)
        return "first"

    results = []
    t1 = threading.Thread(target=lambda: results.append(once.run_once("u", "/r", KEY, slow)))
    t1.start()
    started.wait(5)
    t2 = threading.Thread(target=lambda: results.append(once.run_once("u", "/r", KEY, slow)))
    t2.start()
    time.sleep(0.05)
    release.set()
    t1.join(5)
    t2.join(5)
    assert results == ["first", "first"]
    assert len(calls) == 1


def test_old_keys_are_forgotten(monkeypatch):
    calls, fn = _counter()
    monkeypatch.setattr(once, "MAX_KEYS", 2)
    for k in ("aaaaaaaa", "bbbbbbbb", "cccccccc"):
        once.run_once("u", "/r", k, fn)
    assert len(once._entries) <= 2
    once.run_once("u", "/r", "aaaaaaaa", fn)
    assert len(calls) == 4
