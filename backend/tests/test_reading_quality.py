# The reading screen grades with the app's six-segment rating bar, so a
# result carries the learner's own rating and not just pass/fail, and
# that rating is fed to the scheduler. These pin what could silently
# regress:
#
#   1. the rating survives the round trip and comes back on /history
#   2. `correct` stays independent of it, so every existing reader keeps
#      working and an older client posting only `correct` still does
#   3. the bound is enforced as a 422 the caller can read, not a 500
#   4. the rating reaches the scheduler unflattened, against the right
#      card, under a mode of its own
#
# Same shape as test_translation_quality.py -- the two screens grade the
# same curated sentence bank the same way, and a change to one that is
# not made to the other should show up as a failure here.

import pytest

from datetime import datetime, timezone

from core.auth import DEV_USER_ID
from core.db import db_conn
from core.srs_instance import srs
from routes.reading import SRS_MODE
from study import modes
from study.card_lookup import vocab_card_id_for_word


def _payload(**over):
    body = {
        "source": "level:N5",
        "level": "N5",
        "phrase": "五時に駅の前で会いましょう。",
        "romaji": "goji ni eki no mae de aimashou.",
        "answer": "goji ni eki no mae de aimashou",
        "correct": True,
    }
    body.update(over)
    return body


EKI = "vocab_N5_駅_えき"
MIZU = "vocab_N5_水_みず"


def _word(kanji):
    """A source_word exactly as the batch payload sends it -- kana empty."""
    return {"kanji": kanji, "kana": "", "level": "N5"}


def _modes_of(card_id):
    """Every mode the SRS holds for one card -> its (next_review, last_quality)."""
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT mode, next_review, last_quality FROM card_modes "
                "WHERE card_id = %s",
                (card_id,),
            )
            return {mode: (nr, q) for mode, nr, q in cur.fetchall()}
    finally:
        conn.close()


@pytest.fixture
def fresh(request):
    """Clear these cards so a review starts from a known state.

    Without this the assertions read whatever previous runs left in
    jp_test: the same rating schedules further out on every run, so a
    test that passed today could fail tomorrow for no reason in the code.
    """
    ids = [f"{DEV_USER_ID}:{c}" for c in request.param]
    srs.delete_cards(ids)
    return ids


# ── The log ──────────────────────────────────────────────────────────

def test_quality_round_trips(client):
    """The rating the learner gave comes back out of the log."""
    posted = client.post("/api/reading/result", json=_payload(quality=5))
    assert posted.status_code == 200, posted.text
    assert posted.json()["quality"] == 5

    history = client.get("/api/reading/history", params={"limit": 1})
    assert history.status_code == 200, history.text
    rows = history.json()
    assert rows, "the row just written should be the most recent"
    assert rows[0]["quality"] == 5


def test_quality_is_optional(client):
    """A client that posts only `correct` still works.

    Not hypothetical politeness: every row written before the column
    existed has no rating, and the endpoint has to keep accepting that
    shape rather than 422-ing an older build of the app.
    """
    posted = client.post("/api/reading/result", json=_payload())
    assert posted.status_code == 200, posted.text
    assert posted.json()["quality"] is None


def test_quality_is_independent_of_correct(client):
    """`correct` is not derived server-side, so the two can disagree.

    The client derives the pass/fail from the rating (q > 2) and posts
    both. Recomputing it here would silently overrule a caller that
    grades differently, so the endpoint stores what it is told.
    """
    posted = client.post("/api/reading/result", json=_payload(correct=False, quality=4))
    assert posted.status_code == 200, posted.text
    body = posted.json()
    assert body["correct"] is False
    assert body["quality"] == 4


@pytest.mark.parametrize("bad", [-1, 6, 99])
def test_quality_out_of_range_is_a_422(client, bad):
    """Out of 0..5 is a readable rejection, not a database error."""
    posted = client.post("/api/reading/result", json=_payload(quality=bad))
    assert posted.status_code == 422, posted.text


# ── Scheduling ───────────────────────────────────────────────────────
#
# A sentence has no card of its own; the thing scheduled is the
# vocabulary word it was chosen to practise, under its own mode.

@pytest.mark.parametrize("fresh", [[EKI]], indirect=True)
def test_rating_schedules_the_source_word(client, fresh):
    """The rating reaches the scheduler and moves the card."""
    posted = client.post("/api/reading/result", json=_payload(
        quality=5, source_word=_word("駅")))
    assert posted.status_code == 200, posted.text
    sched = posted.json()["scheduled"]
    assert sched is not None, "a resolvable word should have been scheduled"
    assert sched["mode"] == SRS_MODE
    assert sched["card_id"] == fresh[0]
    # The review lands in the future, which is the whole point. NOT
    # `interval_days >= 1`: a card's first passes are learning steps
    # measured in minutes and hours, so interval_days is legitimately 0
    # there and asserting otherwise tests the scheduler's step table
    # rather than this endpoint.
    assert datetime.fromisoformat(sched["next_review"]) > datetime.now(timezone.utc)
    assert sched["stage"]


@pytest.mark.parametrize("quality", [0, 1, 2, 3, 4, 5])
@pytest.mark.parametrize("fresh", [[EKI]], indirect=True)
def test_every_rating_reaches_the_scheduler_unflattened(client, fresh, quality):
    """All six ratings arrive as themselves, not as a pass/fail.

    Reading was a two-button pass/fail screen until now, so "derive the
    quality from `correct`" is the tempting shortcut and the most likely
    regression. Asserted on the stored last_quality rather than on the
    resulting interval, deliberately: the interval is the scheduler's
    policy and does not separate these six values everywhere -- inside
    the learning steps any quality >= 3 advances exactly one step -- so
    an interval assertion would pass under the very mutation it is meant
    to catch.
    """
    posted = client.post("/api/reading/result", json=_payload(
        quality=quality, source_word=_word("駅")))
    assert posted.status_code == 200, posted.text
    assert _modes_of(fresh[0])[SRS_MODE][1] == quality


@pytest.mark.parametrize("fresh", [[EKI, MIZU]], indirect=True)
def test_a_failed_rating_comes_back_sooner_than_a_pass(client, fresh):
    """And the rating changes the schedule, not only the record.

    Two fresh cards: one failed, one passed. The failure goes back to
    the first learning step and the pass moves on to the next, so the
    failed card is due first. This is the coarsest difference the
    scheduler makes, which is exactly why it is the one safe to assert
    from here.
    """
    failed = client.post("/api/reading/result", json=_payload(
        correct=False, quality=1, source_word=_word("駅")))
    passed = client.post("/api/reading/result", json=_payload(
        quality=5, source_word=_word("水")))
    assert failed.status_code == 200 and passed.status_code == 200
    f, p = failed.json()["scheduled"], passed.json()["scheduled"]
    assert f and p, "both words are in the N5 list"
    assert datetime.fromisoformat(f["next_review"]) < datetime.fromisoformat(p["next_review"]), (
        f"a failed rating should be due first -- got {f['next_review']} vs {p['next_review']}"
    )


@pytest.mark.parametrize("fresh", [[EKI]], indirect=True)
def test_reading_does_not_disturb_the_words_other_modes(client, fresh):
    """A reading session must not advance vocab's own schedule.

    card_modes is keyed (card_id, mode), and this is what that buys: the
    word's flashcard schedule is the vocab session's to move, and having
    read a sentence containing it is separate evidence. The mutation
    this catches is reusing an existing key -- `vocab.word_reading` reads
    temptingly right for a screen called reading, and would silently
    advance a schedule the vocab session owns.
    """
    card_id = fresh[0]
    # Every graded mode a vocab card can hold, not just one: seeding a
    # single mode would only catch a collision with THAT key, and the
    # tempting wrong key here is vocab.word_reading.
    seeded = sorted(modes.GRADED_FOR_SOURCE[modes.VOCAB])
    for mode in seeded:
        srs.review(card_id, mode, 4)
    before = _modes_of(card_id)
    assert set(seeded) <= set(before)

    posted = client.post("/api/reading/result", json=_payload(
        quality=0, source_word=_word("駅")))
    assert posted.status_code == 200, posted.text

    after = _modes_of(card_id)
    for mode in seeded:
        assert after[mode] == before[mode], (
            f"rating a sentence moved {mode}, which the vocab session owns"
        )
    assert SRS_MODE in after, "the reading rating wrote no schedule of its own"


def test_the_mode_is_deliberately_unregistered():
    """Registering it must be a deliberate act that breaks this test.

    The endpoint relies on card_index.locate() returning None for this
    key so daily_queue skips it (its `else: continue`) -- 読書 has no
    renderer in Today. Registering the key would give it a lane the
    client cannot draw, so it must not happen by accident.
    """
    assert SRS_MODE not in modes.SRS_MODES
    assert SRS_MODE not in modes.ALL_MODE_KEYS


@pytest.mark.parametrize("fresh", [[EKI]], indirect=True)
def test_reading_and_translation_keep_separate_schedules(client, fresh):
    """Two sentence screens, two tracks, one word.

    Reading and translation study the same curated bank and resolve to
    the same vocab card. Sharing a mode key would make a translation
    silently satisfy a reading review and vice versa; this pins that
    they are separate rows.
    """
    from routes.translation import SRS_MODE as TRANSLATION_MODE

    assert TRANSLATION_MODE != SRS_MODE
    card_id = fresh[0]

    read = client.post("/api/reading/result", json=_payload(
        quality=5, source_word=_word("駅")))
    trans = client.post("/api/translation/result", json={
        "source": "level:N5", "level": "N5",
        "translation_prompt": "Let's meet in front of the station at five.",
        "phrase": "五時に駅の前で会いましょう。",
        "romaji": "goji ni eki no mae de aimashou.",
        "answer": "x", "correct": False, "quality": 0,
        "source_word": _word("駅"),
    })
    assert read.status_code == 200 and trans.status_code == 200, trans.text

    held = _modes_of(card_id)
    assert SRS_MODE in held and TRANSLATION_MODE in held
    assert held[SRS_MODE][1] == 5
    assert held[TRANSLATION_MODE][1] == 0


def test_no_quality_schedules_nothing(client):
    """An older client posting only `correct` still logs, and no more."""
    posted = client.post("/api/reading/result", json=_payload(
        source_word=_word("駅")))
    assert posted.status_code == 200, posted.text
    assert posted.json()["scheduled"] is None


def test_unresolvable_word_still_logs(client):
    """The log is a fact about the learner; scheduling is best-effort."""
    posted = client.post("/api/reading/result", json=_payload(
        quality=4, source_word={"kanji": "無い言葉", "kana": "x", "level": "N5"}))
    assert posted.status_code == 200, posted.text
    assert posted.json()["scheduled"] is None
    assert posted.json()["quality"] == 4

    history = client.get("/api/reading/history", params={"limit": 1})
    assert history.json()[0]["quality"] == 4, "the rating was logged even so"


def test_the_resolver_is_the_shared_one():
    """Reading and translation must resolve a word identically.

    They serve the same sentences from the same bank; two copies of this
    lookup would drift, and the copy that drifted would schedule onto a
    card the other screen never touches. Translation schedules through
    reading's _schedule_rating, so there is one lookup by construction;
    this holds that it does not grow a copy of its own.
    """
    import routes.reading as reading
    import routes.translation as translation

    assert reading.vocab_card_id_for_word is vocab_card_id_for_word
    assert not hasattr(translation, "vocab_card_id_for_word"), \
        "translation resolves its word through reading._schedule_rating"


# ── Today must not promise what it cannot serve ──────────────────────

def test_an_unservable_schedule_is_not_advertised_as_next_due():
    """A sentence row must not become Today's "next review in ...".

    Today shows a countdown when nothing is due, taken from the soonest
    future row in card_modes. A sentence.reading row has no lane behind
    it -- daily_queue skips the mode -- so counting it would have the
    app promise a review at 10:15 and then present nothing at 10:15.

    The control is an engine constructed without a servable set, which
    is the behaviour before this was fixed; without it the assertion
    could pass merely because the row was never written. Run against a
    synthetic user so this is about THIS card and not about whatever
    else jp_test happens to hold.

    See tests/test_servable_modes.py for the rest of the aggregates this
    same filter corrects.
    """
    import os

    from srs.srs import SRSEngine

    user = "next-due-probe-user"
    card = f"{user}:{EKI}"
    unfiltered = SRSEngine(os.environ["DATABASE_URL"])
    srs.delete_cards([card])
    try:
        srs.review(card, SRS_MODE, 5)
        assert unfiltered.get_next_due_at(user) is not None, (
            "control: an engine counting every mode should see this row"
        )
        assert srs.get_next_due_at(user) is None, (
            "Today would have promised a review it cannot present"
        )

        # And the filter is not simply returning None for everything: a
        # real, servable schedule on the same card still comes back.
        srs.review(card, "vocab.flashcard.f2b", 5)
        assert srs.get_next_due_at(user) is not None
    finally:
        # delete_cards clears card_modes and cards but NOT review_log, and
        # jp_test is shared: left behind, these rows would sit under a
        # synthetic user forever, waiting for the first whole-table
        # aggregate anyone adds. conftest.py's header warns about exactly
        # this kind of leak.
        srs.delete_cards([card])
        conn = db_conn()
        try:
            with conn.cursor() as cur:
                cur.execute("DELETE FROM review_log WHERE card_id LIKE %s", (user + ":%",))
            conn.commit()
        finally:
            conn.close()


# ── The measurement, kept beside the grade ───────────────────────────

def test_the_accuracy_is_kept_beside_the_rating(client):
    """Both figures survive the round trip, and neither is derived from
    the other: a line the learner caught most of and rated down stays
    rated down, exactly as 書取's own row does."""
    posted = client.post("/api/reading/result", json=_payload(quality=1, correct=False, accuracy=92))
    assert posted.status_code == 200, posted.text
    assert posted.json()["accuracy"] == 92

    row = client.get("/api/reading/history", params={"limit": 1}).json()[0]
    assert row["accuracy"] == 92
    assert row["quality"] == 1
    assert row["correct"] is False


def test_a_rating_with_no_measurement_is_still_recorded(client):
    """The rating is a fact about what the learner did and must survive
    a measurement that never landed. NULL then means unmeasured -- not a
    sentence they caught none of."""
    posted = client.post("/api/reading/result", json=_payload(quality=4))
    assert posted.status_code == 200, posted.text
    assert posted.json()["accuracy"] is None

    row = client.get("/api/reading/history", params={"limit": 1}).json()[0]
    assert row["accuracy"] is None
    assert row["quality"] == 4


def test_an_accuracy_off_the_scale_is_refused(client):
    """A 422 the caller can read, not a 500 out of the driver -- the
    same bound `quality` is held to."""
    for bad in (-1, 101):
        assert client.post("/api/reading/result", json=_payload(accuracy=bad)).status_code == 422
# ── The measurement ──────────────────────────────────────────────────
#
# How much of the line the answer caught, printed beside the answer
# while the learner decides what to rate it. Auto-marking this run was
# tried and withdrawn for being brittle (routes/reading.normalize_romaji)
# -- a proportion is what that was reaching for, and it is safe in a way
# a verdict was not precisely because nothing depends on it: it is not
# the grade, it schedules nothing, and it writes nothing.

_SENTENCE = "五時に駅の前で会いましょう。"
_ROMAJI = "goji ni eki no mae de aimashou."


def _check(client, answer):
    r = client.post("/api/reading/check",
                    json={"phrase": _SENTENCE, "romaji": _ROMAJI, "answer": answer})
    assert r.status_code == 200, r.text
    return r.json()


def test_the_answer_is_measured_against_the_sentence_it_was_served_with(client):
    assert _check(client, _ROMAJI) == {"accuracy": 100, "matched": "romaji"}
    # The sentence itself, typed by a learner who reads kanji: still the
    # same line, so still full marks -- under the written form this time.
    assert _check(client, _SENTENCE) == {"accuracy": 100, "matched": "written"}


def test_the_spellings_a_learner_actually_types_are_the_same_answer(client):
    """The same forgiveness 書取 gives, from the same measure: は as wa,
    a missing macron, kunrei for Hepburn. A figure that reads low for a
    right answer teaches a learner to distrust a reading that was
    correct (study/dictation.measure_forms)."""
    for answer in ("goji ni eki no mae de aimasho",
                   "goziniekinomaedeaimasyou",
                   "GOJI NI EKI NO MAE DE AIMASHOU"):
        assert _check(client, answer)["accuracy"] == 100, answer


def test_half_an_answer_measures_around_half(client):
    assert 30 <= _check(client, "goji ni eki no")["accuracy"] <= 70


def test_reading_nothing_measures_nothing_rather_than_being_refused(client):
    """An empty answer is a learner saying they read none of it."""
    r = client.post("/api/reading/check", json={"phrase": _SENTENCE, "romaji": _ROMAJI})
    assert r.status_code == 200, r.text
    assert r.json()["accuracy"] == 0


def test_measuring_writes_nothing(client):
    """The row belongs to /result, once the learner has rated. A run
    abandoned at the reveal leaves no half-graded attempt behind."""
    before = client.get("/api/reading/history", params={"limit": 5}).json()
    _check(client, "goji ni")
    assert client.get("/api/reading/history", params={"limit": 5}).json() == before


# ── The row is kept, and kept once ───────────────────────────────────
#
# Production's reading_log had `phase` renamed to `source` by hand, on a
# docstring's suggestion, and kept no reading result after; and a
# failure after the commit made the run retry an answer already logged.

def _logged(table, phrase):
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute(
                f"SELECT COUNT(*) FROM {table} WHERE user_id = %s AND phrase = %s",
                (DEV_USER_ID, phrase),
            )
            return cur.fetchone()[0]
    finally:
        conn.close()


def _columns():
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT attname FROM pg_attribute WHERE attrelid = to_regclass('reading_log') "
                "AND attnum > 0 AND NOT attisdropped"
            )
            return {name for (name,) in cur.fetchall()}
    finally:
        conn.close()


def _rename(old, new):
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute(f"ALTER TABLE reading_log RENAME COLUMN {old} TO {new}")
        conn.commit()
    finally:
        conn.close()


def test_a_phase_column_renamed_to_source_is_restored(client):
    from routes.reading import _migrate_reading_log_schema

    _rename("phase", "source")
    try:
        _migrate_reading_log_schema()
        assert "phase" in _columns() and "source" not in _columns()
    finally:
        if "source" in _columns():
            _rename("source", "phase")

    phrase = "七時ごろ学校へ行きます。(restored)"
    posted = client.post("/api/reading/result", json=_payload(phrase=phrase, quality=4))
    assert posted.status_code == 200, posted.text
    assert _logged("reading_log", phrase) == 1


def test_restoring_phase_leaves_a_sound_table_alone():
    from routes.reading import _migrate_reading_log_schema

    before = _columns()
    _migrate_reading_log_schema()
    assert _columns() == before


@pytest.mark.parametrize("path, table, extra", [
    ("/api/reading/result", "reading_log", {}),
    ("/api/translation/result", "translation_log",
     {"translation_prompt": "Let's meet in front of the station at five."}),
])
def test_a_failure_after_the_log_still_answers_saved(client, monkeypatch, path, table, extra):
    """A 500 after the commit told the run the answer was lost, and its
    retry (lib/postResult.js) logged it a second time."""
    import routes.reading as reading

    def broken(*args, **kwargs):
        raise RuntimeError("the scheduler is down")

    monkeypatch.setattr(reading, "vocab_card_id_for_word", broken)
    phrase = f"五時に駅の前で会いましょう。({table} after the log)"
    posted = client.post(path, json=_payload(
        phrase=phrase, quality=4, source_word=_word("駅"), **extra))
    assert posted.status_code == 200, posted.text
    body = posted.json()
    assert body["scheduled"] is None
    assert body["xp_earned"] == 0
    assert _logged(table, phrase) == 1


def _log_count():
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT COUNT(*) FROM reading_log WHERE user_id = %s", (DEV_USER_ID,))
            return cur.fetchone()[0]
    finally:
        conn.close()


def test_a_retried_result_is_written_once(client):
    """lib/postResult.js sends its second try with the first's key: a
    row that landed before its reply was lost is not written again
    (core/once.py), and the second try is answered as the first was."""
    key = {"Idempotency-Key": "5d0b3a5e-8f0c-4c4e-9f1a-7b2a3c4d5e6f"}
    before = _log_count()
    first = client.post("/api/reading/result", json=_payload(quality=4), headers=key)
    second = client.post("/api/reading/result", json=_payload(quality=4), headers=key)
    assert first.status_code == second.status_code == 200, second.text
    assert second.json() == first.json()
    assert _log_count() == before + 1
    # Without a key, as an older client posts, each post is its own.
    client.post("/api/reading/result", json=_payload(quality=4))
    client.post("/api/reading/result", json=_payload(quality=4))
    assert _log_count() == before + 3
