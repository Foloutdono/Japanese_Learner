import logging
import random
from fastapi import APIRouter, Depends, Header, HTTPException, Query
from content.kanji_data import KANJI_BY_LEVEL, LEVELS, kanji_to_id
from core.auth import EXCLUDE_MAX, CARD_ID_MAX, MODE_MAX, get_user_id, prefixed, unprefixed
from core import answers, credits, once
from core.pace import new_card_limit, resolve_pace
from core.srs_instance import srs
from srs.batch_cache import key as batch_key, pick_ids
from translations import get_meaning
from translations.course import KANJI_GLOSSES
from study.modes import (
    KANJI, GRADED_FOR_SOURCE, INDICE_CHOICES, RADICAL, READINGS,
    Mode, eligible_for, require_mode, resolve_for_source,
)
from study.mcq import pick_distractors
from study.kanji_words import course_shares
from study.glyph_tour import mark_glyph_tours
from study import teaching_order
from content.kanji_readings import split_readings, display_reading
from content.radical_data import (
    radical_for, siblings_by_stroke, RADICAL_BY_NUMBER,
    DECK_BY_RADICAL, deck_kanji_for, info_for,
)
import content.kanji_pool_data as kanji_db
from pydantic import BaseModel, Field

router = APIRouter()
logger = logging.getLogger(__name__)

class ReviewPayload(BaseModel):
    card_id:    str = Field(max_length=CARD_ID_MAX)
    mode:       str = Field(max_length=MODE_MAX)
    quality:    int
    # The card's stage *before* this review, exactly as it was handed
    # back on the card payload (see _build_kanji_card's "stage" field
    # below) — sent back by the client instead of looked up again here.
    # This used to be a second srs.get_bulk_stats() call made inline in
    # post_kanji_review, on top of the one needed for the post-review
    # stage: two blocking bulk-stats round trips on the same request
    # that answers every rating, which is exactly the "never blocks
    # card navigation" rule the rest of this file is careful about
    # everywhere else (see loadProgress on the frontend, or how /stats
    # is deliberately its own request). Reusing the value already
    # computed once per batch removes that whole extra call from the
    # critical path.
    prev_stage: str | None = None
    # How long ago the card was answered, in seconds, by the device's own
    # clock, for an answer that waited there (plan 368, core/answers.py).
    late_s: int | None = Field(default=None, ge=0, le=answers.LATE_BOUND_S)

# Card stage promotions worth a visual "stamp" on the frontend (see
# CardStamp.jsx) — only the two forward crossings the SRS ladder can
# make in one review: new → learning, learning → mastered. Anything
# else (no change, or dropping back out of mastered on a lapsed
# review) is None, and the frontend simply doesn't stamp the card.
STAGE_PROMOTIONS = {
    ("new", "learning"): "learning",
    ("learning", "mastered"): "mastered",
}


def _stage_promotion(prev_stage: str | None, new_stage: str | None) -> str | None:
    if not prev_stage or not new_stage:
        return None
    return STAGE_PROMOTIONS.get((prev_stage, new_stage))

# The one demotion worth its own "burn away, then reappear" animation
# on the frontend (see CardStamp.jsx's `demoted` prop) — a lapsed
# review dropping a mastered card back down to learning. new/learning
# have no reachable "down" transition of their own: a review always
# leaves total_reviews > 0, so the post-review stage can never be
# "new" again.
STAGE_DEMOTIONS = {
    ("mastered", "learning"): "learning",
}


def _stage_demotion(prev_stage: str | None, new_stage: str | None) -> str | None:
    if not prev_stage or not new_stage:
        return None
    return STAGE_DEMOTIONS.get((prev_stage, new_stage))

GLOSSES = KANJI_GLOSSES
MAX_BATCH = 25


def _build_review_preview(stage: str | None, preview: dict[int, dict] | None) -> dict | None:
    """Turns SRSEngine.preview_reviews_bulk()'s per-card output into
    the exact shape the frontend indexes by quality — xp/level as-is,
    plus stage_up resolved against this card's *current* stage the
    same way post_kanji_review does after a real review (see
    _stage_promotion)."""
    if not preview:
        return None
    return {
        str(quality): {
            "xp_earned":  p["xp_earned"],
            "leveled_up": p["leveled_up"],
            "new_level":  p["new_level"],
            "stage_up":   _stage_promotion(stage, p["stage"]),
            "stage_down": _stage_demotion(stage, p["stage"]),
            # When the card comes back after this rating (plan 126).
            "due_in":     p["due_in"],
            # Where it leaves the card's bar (plan 147).
            "progress":   p.get("progress"),
        }
        for quality, p in preview.items()
    }


def _radical_number(entry: dict) -> int | None:
    """The radical number for eligible_for; None when uncovered."""
    rad = radical_for(entry.get("kanji", ""))
    return None if rad is None else rad["number"]


def _build_kanji_card(raw_id: str, entry: dict, kanji_list: list[dict], m: Mode, lang: str, stage: str | None,
                       preview: dict[int, dict] | None = None) -> dict:
    """
    Takes a resolved Mode, not a mode string.

    The old `format` field ('qcm' | 'flashcard') is gone. It encoded "are
    the choices on screen", which is not a property of the exercise — it
    is how much help the learner wants on the card in front of them. So
    the choices now ride in `hints.indice_1` whenever the mode offers that
    hint, and the client decides whether to show them. That also removes
    the `QCM_FLASHCARD_MODES[mode]` lookup that would KeyError on any key
    outside that dict.
    """
    meaning = get_meaning(entry, lang, GLOSSES)
    payload = {
        "card_id":      raw_id,
        "mode":         m.key,
        # f2b: the kanji is shown, recall the meaning.
        # b2f: the meaning is shown, recall the kanji.
        "direction":    m.direction,
        "kanji":        entry.get("kanji", ""),
        "kana":         entry.get("kana", ""),
        # How many of the course's words use each reading, so the card can
        # print the share of the few it shows (plan 177).
        "reading_shares": course_shares(entry.get("kanji", "")),
        "meaning":      meaning,
        "stroke_count": entry.get("stroke_count", ""),
        # Current SRS stage, so the client can hand it straight back
        # as ReviewPayload.prev_stage without another lookup — see the
        # comment on that field for why that matters.
        "stage":        stage,
        # Exact xp/level/stage-up outcome for every possible rating,
        # precomputed now so postReview on the frontend never has to
        # guess or wait on a round trip to know what just happened —
        # see preview_reviews_bulk's docstring for the full reasoning.
        "review_preview": _build_review_preview(stage, preview),
        "hints": {},
    }

    if INDICE_CHOICES in m.hints:
        # Built unconditionally for a hint-capable mode, because the
        # learner can ask for them mid-card and a second round trip at
        # that moment would stall the card.
        choice_entries = pick_distractors(
            kanji_list, lambda k: get_meaning(k, lang, GLOSSES), meaning,
        ) + [entry]
        random.shuffle(choice_entries)
        payload["hints"][INDICE_CHOICES] = [
            {"kanji": c.get("kanji", ""), "meaning": get_meaning(c, lang, GLOSSES)}
            for c in choice_entries
        ]

    if m.base == READINGS:
        # The deck packs every reading into one ・-separated string; the
        # mode asks for them by type, so they are split here rather than
        # on the client. See content/kanji_readings.py for why splitting
        # by script is the convention and not a guess.
        #
        # Both the stored and the display form travel: "ま.ず" marks where
        # the okurigana starts, which matters for showing the answer, but
        # a learner typing "まず" has not made a mistake, so the comparison
        # needs the dotless form too.
        split = split_readings(entry.get("kana"))
        payload["readings"] = {
            kind: [{"reading": r, "display": display_reading(r)} for r in readings]
            for kind, readings in split.items()
        }

    if m.base == RADICAL:
        # Distractors come from the SAME stroke-count bucket. Drawn from
        # all 214 the mode would be trivial by accident -- a 1-stroke
        # radical against three 12-stroke ones is a shape-recognition
        # task, not a radical one.
        rad = radical_for(entry.get("kanji", ""))
        if rad is not None:
            payload["radical"] = rad
            pool = siblings_by_stroke(rad["number"])
            picks = random.sample(pool, min(3, len(pool)))
            options = [RADICAL_BY_NUMBER[n] for n in picks] + [RADICAL_BY_NUMBER[rad["number"]]]
            random.shuffle(options)
            payload["hints"][INDICE_CHOICES] = [
                {"number": o["number"], "char": o["char"], "stroke_count": o["stroke_count"]}
                for o in options
            ]

    return payload


# ── 部首 — the second axis (plan 086) ─────────────────────────
# A radical is a GROUPING of the same cards, never a second copy: 海
# studied under 氵 and under N4 has to be one SRS row, or a learner's
# progress forks in two. So a radical pool is built from the same
# entries at their native level and the same kanji_to_id, and the only
# thing that differs is which entries are in it and in what order. Same
# invariant theme_vocab.py holds for the vocabulary's themes.


def _require_radical(number: int) -> None:
    """A radical the index does not know is a 404, not a 200 carrying
    {"error": ...} — lib/api.js only treats a non-ok RESPONSE as an
    error, so a 200 with an error body reaches the run as "deck
    exhausted" and fires the completion fanfare (theme_vocab.py's
    _require_theme documents the same trap). A KNOWN radical with no
    course kanji under it is an empty pool, which is a different
    answer: the lesson prints an empty family, the drill is done at
    once."""
    if number not in RADICAL_BY_NUMBER:
        raise HTTPException(status_code=404, detail=f"Unknown radical: {number}")


def _rows_for(level: str | None, radical: int | None) -> list[tuple[str, dict]] | None:
    """The pool as (level, entry) rows, or None for an unknown level.
    The radical axis wins when both are given — the run never sends
    both, and a radical is the more specific ask."""
    if radical is not None:
        _require_radical(radical)
        return deck_kanji_for(radical)
    kanji_list = KANJI_BY_LEVEL.get(level or "")
    if not kanji_list:
        return None
    return [(level, k) for k in kanji_list]


def _scope(level: str | None, radical: int | None) -> str:
    """The batch-cache scope: a radical's new-card batch must not be
    served to a level, nor one radical's to another (the theme key in
    theme_vocab.py, for the same reason)."""
    return f"radical:{radical}" if radical is not None else str(level)


def _distractor_pool(rows: list[tuple[str, dict]], radical: int | None) -> list[dict]:
    """Where a card's wrong answers come from. A level is its own pool,
    as ever. A radical family is a BETTER pool than a level while it is
    big enough — 泳 against 洗, 池 and 湖 is a discrimination inside the
    family, which is the whole thing the learner came to learn — but a
    family of three cannot fill a four-slot grid, so a small one is
    widened with the whole course. Not just the card's own level: the
    build takes one list for the whole batch."""
    entries = [e for _, e in rows]
    if radical is None or len(entries) >= 8:
        return entries
    seen = {e["kanji"] for e in entries}
    for level in LEVELS:
        for e in KANJI_BY_LEVEL.get(level, []):
            if e["kanji"] not in seen:
                seen.add(e["kanji"])
                entries.append(e)
    return entries


def _select_cards(level: str | None, m: Mode, lang: str, count: int, exclude_ids: set[str], user_id: str,
                  new_limit: int | None = None, radical: int | None = None):
    """
    Used by /api/kanji/cards. Returns
    (kanji_list, cards) — kanji_list is None for an unknown level or
    invalid mode (callers re-check which, to keep the exact original
    error messages). `radical` scopes the pool to one radical's family
    instead of a level (see _rows_for); an unknown radical raises 404.
    """
    rows = _rows_for(level, radical)
    if rows is None:
        return None, None
    kanji_list = _distractor_pool(rows, radical)
    # Mode validity is settled upstream by require_mode, so the only
    # remaining failure here is an unknown level.
    mode = m.key

    # Not every entry can be served in every mode -- `radical` needs a
    # radical number, which the KANJIDIC2 dump happens to have for 100% of
    # this deck but is not guaranteed to. Filtering the POOL rather than
    # skipping at build time matters: an ineligible entry left in the pool
    # is still selectable, still counts toward the deck total, and comes
    # back as a silently missing card that reads as "deck exhausted".
    pool = [(lv, k) for lv, k in rows if eligible_for(m, {**k, "radical": _radical_number(k)})]
    if not pool:
        return kanji_list, []

    if radical is None:
        # A level in the order it teaches (plan 186a): commonest first.
        # The pool itself is sorted, so its entries and ids stay paired.
        pool.sort(key=lambda p: teaching_order.rank(KANJI, kanji_to_id(p[1], p[0])))
    raw_ids   = [kanji_to_id(k, lv) for lv, k in pool]
    by_raw_id = dict(zip(raw_ids, (k for _, k in pool)))
    card_ids  = prefixed(raw_ids, user_id)
    cache_key = batch_key("user", user_id, mode, _scope(level, radical))
    # No pre-materialisation. get_new_cards selects over the ids passed
    # here rather than joining `cards`, so nothing has to exist in
    # card_modes before a card can be served — a scheduler row is written
    # on first review instead. This call used to write one row per deck
    # card per mode (3,476 of them for N1 vocab) on the first request.

    due = srs.get_due_cards(mode, card_ids=card_ids)
    picked = pick_ids(
        cache_key, due,
        # A family is served easy-first (N5 before N1 — see
        # radical_data.DECK_BY_RADICAL's order), a level commonest first.
        lambda limit: srs.get_new_cards(mode, limit=limit, card_ids=card_ids, ordered=True),
        count, exclude_ids, new_limit=new_limit,
    )

    # One bulk-stats call for just the handful of cards actually being
    # returned (at most MAX_BATCH), not the whole deck — cheap, and it
    # means every card handed to the client already carries its own
    # stage, so reviewing it later needs no extra lookup to know what
    # it was before.
    states = srs.get_bulk_stats(picked, mode)
    # Same idea, but for the full xp/level/stage outcome of every
    # possible rating (0-5) — see preview_reviews_bulk and
    # _build_review_preview above.
    previews = srs.preview_reviews_bulk(picked, mode, user_id)

    cards = []
    for card_id in picked:
        raw_id = unprefixed(card_id, user_id)
        entry = by_raw_id.get(raw_id)
        if entry is not None:
            cards.append(_build_kanji_card(raw_id, entry, kanji_list, m, lang, states.get(card_id), previews.get(card_id)))

    logger.info(
        "kanji study request scope=%s mode=%s user_id=%s requested=%d due_count=%d picked=%d",
        _scope(level, radical), mode, user_id, count, len(due), len(cards),
    )
    # Each card's bar, new to mastered (plan 147).
    srs.attach_progress(cards, user_id)
    return kanji_list, cards


@router.get("/api/kanji/cards")
def get_kanji_cards(level: str | None = None, lang: str = "fr", count: int = Query(10, ge=1, le=100), exclude: str = Query("", max_length=EXCLUDE_MAX),
                    beyond_target: bool = Query(False), radical: int | None = None,
                    m: Mode = Depends(require_mode(KANJI)),
                    user_id: str = Depends(get_user_id)):
    """
    Returns up to `count` cards at
    once so the frontend can keep a session queue filled instead of
    fetching one card per answer. `exclude` is a comma-separated list
    of raw (unprefixed) card ids the client already has queued but
    hasn't reviewed yet. `beyond_target` is the 臨時列車: the learner
    explicitly asking for new cards past today's pace (core/pace.py).
    `radical` scopes the batch to one radical's family instead of a
    level (plan 086). A kanji never met before carries its first-sight
    tour (初見, plan 216).
    """
    pace = resolve_pace(user_id)
    kanji_list, cards = _select_cards(
        level, m, lang,
        count=max(1, min(count, MAX_BATCH)),
        exclude_ids={f"{user_id}:{cid}" for cid in exclude.split(",") if cid},
        user_id=user_id,
        new_limit=new_card_limit(pace, beyond_target),
        radical=radical,
    )
    if kanji_list is None:
        return {"error": "Unknown level"}
    mark_glyph_tours(cards, user_id, lang)
    return {"cards": cards, "pace": pace.payload() if pace else None}


@router.get("/api/kanji/review-cards")
def get_kanji_review_cards(level: str | None = None, lang: str = "fr", radical: int | None = None,
                           user_id: str = Depends(get_user_id)):
    """
    Every card in this level the user has already studied, in ANY mode
    (qcm/flashcard either direction, or write) — not just due ones —
    for a self-paced, ungraded browse of "kanji I already know"
    instead of an SRS-driven session. `stage` is the most advanced
    stage reached across those modes — see kana.py's own review-cards
    endpoint for the full rationale (mirrored here). `radical` browses
    one radical's family instead (plan 086).
    """
    rows = _rows_for(level, radical)
    if rows is None:
        return {"error": "Unknown level"}

    raw_ids  = [kanji_to_id(k, lv) for lv, k in rows]
    card_ids = prefixed(raw_ids, user_id)
    graded = sorted(GRADED_FOR_SOURCE[KANJI])
    per_mode_states = {m: srs.get_bulk_stats(card_ids, m) for m in graded}

    cards = []
    for (lv, entry), raw_id, card_id in zip(rows, raw_ids, card_ids):
        stages = [per_mode_states[m].get(card_id, "new") for m in graded]
        stage = "mastered" if "mastered" in stages else "learning" if "learning" in stages else "new"
        if stage == "new":
            continue
        cards.append({
            "card_id":      raw_id,
            "kanji":        entry.get("kanji", ""),
            "kana":         entry.get("kana", ""),
            "reading_shares": course_shares(entry.get("kanji", "")),
            "meaning":      get_meaning(entry, lang, GLOSSES),
            "stroke_count": entry.get("stroke_count", ""),
            "stage":        stage,
        })

    logger.info(
        "kanji review request scope=%s user_id=%s studied=%d/%d",
        _scope(level, radical), user_id, len(cards), len(rows),
    )
    return {"cards": cards}


@router.post("/api/kanji/review")
def post_kanji_review(
    payload: ReviewPayload,
    user_id: str = Depends(get_user_id),
    idempotency_key: str | None = Header(default=None, max_length=once.KEY_MAX),
):
    # Refused before the scheduler, as require_mode does on the card
    # endpoints: a key this section does not grade would otherwise
    # schedule, log and charge a review under a mode nothing reads.
    if resolve_for_source(KANJI, payload.mode) is None:
        raise HTTPException(status_code=400, detail=f"Invalid mode: {payload.mode!r}")
    card_id = f"{user_id}:{payload.card_id}"

    # Counted once, however often it arrives, and dated when it was
    # given (plan 368, core/answers.py).
    def write(key, at):
        s = srs.review(card_id, payload.mode, payload.quality, key=key, at=at)
        # The fare, charged only now that the scheduler has accepted the
        # review (plan 069): a rejected review is not a ride. Priced by
        # THIS router's source rather than by the client's mode key, so a
        # `kana.*` posted here pays a graduated review too (core/credits.py,
        # FREE_REVIEW_SOURCES); the plan's price for a card met or back, and
        # nothing on a learning step's repeat (credits.card_fare, plan 342).
        fare = credits.spend_review(user_id, KANJI, s, card_id)
        # No extra bulk-stats call needed at all now — review() returns
        # the post-review stage directly (it already has the updated
        # total_reviews/interval_days in hand from the save), and the
        # pre-review stage comes from the client, which already had it on
        # the card payload (see _select_cards). That's one full DB round
        # trip removed from the critical path of every single review.
        return {
            "card_id": payload.card_id,
            "interval": s["interval"],
            "next_review": s["next_review"],
            "xp_earned": s["xp_earned"],
            "leveled_up": s["leveled_up"],
            "new_level": s["new_level"],
            "stage_up": _stage_promotion(payload.prev_stage, s["stage"]),
            "stage_down": _stage_demotion(payload.prev_stage, s["stage"]),
            "credits": fare,
        }

    answer = answers.answer_once(user_id, "/api/kanji/review", idempotency_key, card_id, payload.mode, payload.late_s, write)
    return {"card_id": payload.card_id, **answer}


@router.get("/api/kanji/stats")
def get_kanji_stats(level: str | None = None, radical: int | None = None,
                     m: Mode = Depends(require_mode(KANJI)),
                     user_id: str = Depends(get_user_id)):
    """
    Lightweight, per-level/mode progress (à apprendre / en cours / maîtrisé).
    Scoped to a single level+mode (unlike /api/stats, which recomputes
    every category for the whole user) so it's cheap enough to call after
    every review. `radical` scopes it to one family instead (plan 086).
    """
    rows = _rows_for(level, radical)
    if rows is None:
        return {"error": "Unknown level"}
    mode = m.key

    raw_ids  = [kanji_to_id(k, lv) for lv, k in rows]
    card_ids = prefixed(raw_ids, user_id)

    states  = srs.get_bulk_stats(card_ids, mode)
    due     = srs.get_due_cards(mode, limit=len(card_ids), card_ids=card_ids)

    return {
        "total":    len(card_ids),
        "new":      sum(1 for s in states.values() if s == "new"),
        "learning": sum(1 for s in states.values() if s == "learning"),
        "mastered": sum(1 for s in states.values() if s == "mastered"),
        "learned":  srs.get_bulk_learned(card_ids, mode),
        "due_now":  len(due),
    }

# ── 部首 — the index and the lesson (plan 086) ───────────────
# Two reads for the study-by-radical screens. Both count the COURSE's
# kanji, not KANJIDIC2's: /api/dictionary/radicals says 氵 files 656
# characters, which is true of the language and useless as a
# denominator — the course teaches 123 of them, and 123 is the number
# a learner can finish. Progress is per character, best mode wins, the
# same three figures /api/stats prints on a level's stop (started,
# learned, total; routes/stats.py's _item_stats), summed the same way
# (srs.whole_cards, plan 184), so the radical index and the JLPT line
# cannot disagree about what "learned" means.

_GRADED_KANJI_MODES = sorted(GRADED_FOR_SOURCE[KANJI])


def _family_progress(cache: dict, user_id: str, raw_ids: list[str]) -> tuple[dict[str, str], int, int]:
    """(stage per raw id, started, learned) over one get_user_states()
    read. A card's stage is the best it has reached in any graded mode;
    `started` counts cards reviewed at all, `learned` is what the
    family's cards add up to -- each for its best mode's progress, 0.0
    new to 1.0 mastered, the sum shown whole."""
    stages: dict[str, str] = {}
    started = 0
    progresses: list[float] = []
    for raw_id in raw_ids:
        best_stage = "new"
        best = 0.0
        reviewed = False
        for mode in _GRADED_KANJI_MODES:
            item = cache.get((f"{user_id}:{raw_id}", mode))
            if item is None or item["total_reviews"] == 0:
                continue
            reviewed = True
            if item["state"] == "mastered" or (item["state"] == "learning" and best_stage != "mastered"):
                best_stage = item["state"]
            best = max(best, item["progress"])
        stages[raw_id] = best_stage
        if reviewed:
            started += 1
        progresses.append(best)
    return stages, started, srs.whole_cards(progresses)


@router.get("/api/kanji/radicals")
def get_kanji_radicals(lang: str = "fr", user_id: str = Depends(get_user_id)):
    """The radical index as a study source: every radical the course
    reaches, grouped by stroke count, each with its meaning, how many
    course kanji it files and how many of those the learner has met
    and learned. Radicals filing nothing the course teaches are left
    out — twenty of the 214."""
    cache = srs.get_user_states(user_id)
    groups: dict[int, list[dict]] = {}
    for number, rows in DECK_BY_RADICAL.items():
        info = info_for(number, lang)
        raw_ids = [kanji_to_id(k, lv) for lv, k in rows]
        _, started, learned = _family_progress(cache, user_id, raw_ids)
        groups.setdefault(info["stroke_count"], []).append({
            "number":       info["number"],
            "char":         info["char"],
            "glyph":        info["glyph"],
            "stroke_count": info["stroke_count"],
            "meaning":      info["meaning"],
            "count":        len(rows),
            "started":      started,
            "learned":      learned,
        })
    return {
        "groups": [
            {"stroke_count": n, "radicals": sorted(groups[n], key=lambda r: r["number"])}
            for n in sorted(groups)
        ],
    }


@router.get("/api/kanji/radical/{number}")
def get_kanji_radical(number: int, lang: str = "fr", user_id: str = Depends(get_user_id)):
    """One radical as a lesson: what it means, what it is called, the
    forms it takes and where it sits, then its family — the course's
    kanji filed under it, grouped by level, each with the learner's own
    stage on it. The stroke diagram is the glyph's KanjiVG file — every
    glyph the table chooses has one (the index's own U+FA5D for 艹 does
    not, which is one more reason the lesson prints `glyph` and not
    `char`); the None branch is kept for a rebuilt database."""
    _require_radical(number)
    info = info_for(number, lang)
    rows = deck_kanji_for(number)
    raw_ids = [kanji_to_id(k, lv) for lv, k in rows]
    cache = srs.get_user_states(user_id)
    stages, started, learned = _family_progress(cache, user_id, raw_ids)

    levels: dict[str, list[dict]] = {}
    for (lv, entry), raw_id in zip(rows, raw_ids):
        row = kanji_db.get(entry["kanji"])
        levels.setdefault(lv, []).append({
            "card_id":      raw_id,
            "kanji":        entry["kanji"],
            "kana":         entry.get("kana", ""),
            "meaning":      get_meaning(entry, lang, GLOSSES),
            "stroke_count": row["stroke_count"] if row else None,
            "stage":        stages[raw_id],
        })

    glyph_row = kanji_db.get(info["glyph"])
    return {
        **info,
        "svg_url": f"/kanjivg/{glyph_row['codepoint']}.svg" if glyph_row and glyph_row["has_svg"] else None,
        "total":   len(rows),
        "started": started,
        "learned": learned,
        "levels":  [{"level": lv, "kanji": levels[lv]} for lv in LEVELS if lv in levels],
    }
