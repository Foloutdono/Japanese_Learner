import logging
import random
from fastapi import APIRouter, Depends, Header, HTTPException, Query
from content.kana_data import KANA_SETS, kana_to_id, sound_of
from core.auth import EXCLUDE_MAX, CARD_ID_MAX, MODE_MAX, get_user_id, prefixed, unprefixed
from core import answers, credits, once
from core.pace import new_card_limit, resolve_pace
from core.srs_instance import srs
from srs.batch_cache import key as batch_key, pick_ids
from study.glyph_tour import mark_glyph_tours
from study.modes import (
    B2F, GRADED_FOR_SOURCE, INDICE_CHOICES, KANA, Mode, require_mode, resolve_for_source,
)
from pydantic import BaseModel, Field

router = APIRouter()
logger = logging.getLogger(__name__)

MAX_BATCH = 25

# Every card this line can review. The kana line rides free, so a card
# from any other line posted here would be rescheduled, paid XP and
# charged nothing -- the review endpoint answers only for its own cards.
KANA_CARD_IDS = frozenset(kana_to_id(k) for kana_list in KANA_SETS.values() for k in kana_list)


class ReviewPayload(BaseModel):
    card_id:    str = Field(max_length=CARD_ID_MAX)
    mode:       str = Field(max_length=MODE_MAX)
    quality:    int
    # The card's stage *before* this review, exactly as it was handed
    # back on the card payload (see _build_kana_card's "stage" field
    # below) — sent back by the client instead of looked up again here.
    # This used to be a second srs.get_bulk_stats() call made inline in
    # post_kana_review, on top of the one needed for the post-review
    # stage: two blocking bulk-stats round trips on the same request
    # that answers every rating, which is exactly the "never blocks
    # card navigation" rule the rest of this file is careful about
    # everywhere else (see loadProgress on the frontend, or how /stats
    # is deliberately its own request). Reusing the value already
    # computed once per batch removes that whole extra call from the
    # critical path.
    prev_stage: str | None = None
    # How long ago the card was answered, in seconds, by the device's own
    # clock, for an answer that waited there (plan 365, core/answers.py).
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

# See kanji.py's own copy of this pair for the full reasoning.
STAGE_DEMOTIONS = {
    ("mastered", "learning"): "learning",
}


def _stage_demotion(prev_stage: str | None, new_stage: str | None) -> str | None:
    if not prev_stage or not new_stage:
        return None
    return STAGE_DEMOTIONS.get((prev_stage, new_stage))


@router.get("/api/kana/sets")
def get_kana_sets():
    return {"sets": list(KANA_SETS.keys())}


def _build_review_preview(stage: str | None, preview: dict[int, dict] | None) -> dict | None:
    """Turns SRSEngine.preview_reviews_bulk()'s per-card output into
    the exact shape the frontend indexes by quality — xp/level as-is,
    plus stage_up/stage_down resolved against this card's *current*
    stage the same way post_*_review does after a real review (see
    _stage_promotion/_stage_demotion). None when no preview was
    computed (e.g. the legacy single-card endpoints below don't
    bother — see get_kana_card)."""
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


def _build_kana_card(kana_entry: dict, kana_list: list[dict], m: Mode, stage: str | None,
                      preview: dict[int, dict] | None = None) -> dict:
    """
    Takes a resolved Mode, not a mode string — same shape kanji.py and
    vocab.py already emit.

    The flat top-level `choices` list is gone. It encoded "the options are
    on screen", which is not a property of the exercise but of how much
    help the learner wants on the card in front of them, so the options
    ride in `hints.indice_1` and the client decides whether to show them.

    Choices are DIRECTION-AWARE, which the old builder was not: it always
    sampled romaji, so asking for the options on a b2f card (romaji shown,
    recall the kana) would have offered four romaji as candidate answers to
    a romaji prompt. The answer side is whatever the direction hides.
    """
    payload = {
        "card_id": kana_to_id(kana_entry),
        "mode":    m.key,
        # f2b: the kana is shown, recall the romaji.
        # b2f: the romaji is shown, recall the kana.
        "direction": m.direction,
        "kana":    kana_entry["kana"],
        "romaji":  kana_entry["romaji"],
        # The clip to play (frontend/public/sounds/kanas/<sound>.mp3):
        # the romaji except where two kana share one but not a sound
        # (content/kana_data.sound_of).
        "sound":   sound_of(kana_entry),
        # Current SRS stage, so the client can hand it straight back
        # as ReviewPayload.prev_stage without another lookup — see the
        # comment on that field for why that matters.
        "stage":   stage,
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
        field    = "kana" if m.direction == B2F else "romaji"
        answer   = kana_entry[field]
        # Distinct values: a set can spell two kana alike (じ/ぢ and
        # ず/づ are both ji/zu), and a pool with both dealt the same
        # choice twice.
        pool     = sorted({k[field] for k in kana_list} - {answer})
        choices  = random.sample(pool, min(3, len(pool))) + [answer]
        random.shuffle(choices)
        payload["hints"][INDICE_CHOICES] = choices

    return payload


def _select_cards(set_name: str, m: Mode, count: int, exclude_ids: set[str], user_id: str,
                  new_limit: int | None = None):
    """
    Used by /api/kana/cards: resolves the set,
    picks up to `count`
    due/new card ids (excluding anything already sitting unreviewed
    in the caller's queue), and builds the full payload for each.
    Returns (kana_list, cards) — kana_list is None for an unknown set.
    """
    mode = m.key
    kana_list = KANA_SETS.get(set_name)
    if not kana_list:
        return None, None

    raw_ids   = [kana_to_id(k) for k in kana_list]
    card_ids  = prefixed(raw_ids, user_id)
    cache_key = batch_key("user", user_id, mode, set_name)
    # No pre-materialisation. get_new_cards selects over the ids passed
    # here rather than joining `cards`, so nothing has to exist in
    # card_modes before a card can be served — a scheduler row is written
    # on first review instead. This call used to write one row per deck
    # card per mode (3,476 of them for N1 vocab) on the first request.

    due = srs.get_due_cards(mode, card_ids=card_ids)
    picked = pick_ids(
        cache_key, due,
        # The set in the syllabary's order (plan 186a).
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

    by_id = {kana_to_id(k): k for k in kana_list}
    cards = []
    for card_id in picked:
        raw_id = unprefixed(card_id, user_id)
        kana_entry = by_id.get(raw_id)
        if kana_entry is not None:
            cards.append(_build_kana_card(kana_entry, kana_list, m, states.get(card_id), previews.get(card_id)))

    logger.info(
        "kana study request set_name=%s mode=%s user_id=%s requested=%d due_count=%d picked=%d",
        set_name, mode, user_id, count, len(due), len(cards),
    )
    # Each card's bar, new to mastered (plan 147).
    srs.attach_progress(cards, user_id)
    return kana_list, cards


@router.get("/api/kana/cards")
def get_kana_cards(set_name: str, count: int = Query(10, ge=1, le=100), exclude: str = Query("", max_length=EXCLUDE_MAX),
                    beyond_target: bool = Query(False), lang: str = Query("fr", max_length=8),
                    m: Mode = Depends(require_mode(KANA)),
                    user_id: str = Depends(get_user_id)):
    """
    Returns up to `count` cards at
    once so the frontend can keep a session queue filled instead of
    fetching one card per answer. `exclude` is a comma-separated list
    of raw (unprefixed) card ids the client already has queued but
    hasn't reviewed yet. `beyond_target` is the 臨時列車: the learner
    explicitly asking for new cards past today's pace (core/pace.py).
    `lang` is the language of the words a first-sight tour shows (初見,
    plan 216): a kana never met before carries its tour.
    """
    pace = resolve_pace(user_id)
    kana_list, cards = _select_cards(
        set_name, m,
        count=max(1, min(count, MAX_BATCH)),
        exclude_ids={f"{user_id}:{cid}" for cid in exclude.split(",") if cid},
        user_id=user_id,
        new_limit=new_card_limit(pace, beyond_target),
    )
    if kana_list is None:
        return {"error": "Unknown set"}
    mark_glyph_tours(cards, user_id, lang)
    return {"cards": cards, "pace": pace.payload() if pace else None}


@router.get("/api/kana/stats")
def get_kana_stats(set_name: str, m: Mode = Depends(require_mode(KANA)),
                    user_id: str = Depends(get_user_id)):
    """
    Lightweight, per-set/mode progress (à apprendre / en cours / maîtrisé).
    Unlike /api/stats (which recomputes every category for the whole user),
    this only touches the card_ids for this one set and does a single
    bulk-state lookup, so it's cheap enough to call after every review.
    """
    mode = m.key
    kana_list = KANA_SETS.get(set_name)
    if not kana_list:
        return {"error": "Unknown set"}

    raw_ids  = [kana_to_id(k) for k in kana_list]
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


@router.get("/api/kana/review-cards")
def get_kana_review_cards(set_name: str, user_id: str = Depends(get_user_id)):
    """
    Every card in this set the user has already studied, in ANY graded
    mode — not just due ones — for a self-paced, ungraded browse of
    "cards I already know" instead of an SRS-driven session. `stage` is
    the most advanced stage reached across those modes (mastered beats
    learning beats new): progress is tracked per (card, mode) pair, and
    someone browsing what they've learned shouldn't have to pick which
    specific drill type's progress to check first.

    The mode list comes from the registry rather than a hand-kept
    constant, so a mode added to this source is browsed automatically
    instead of being silently absent from everyone's review deck.
    """
    kana_list = KANA_SETS.get(set_name)
    if not kana_list:
        return {"error": "Unknown set"}

    graded   = sorted(GRADED_FOR_SOURCE[KANA])
    raw_ids  = [kana_to_id(k) for k in kana_list]
    card_ids = prefixed(raw_ids, user_id)
    per_mode_states = {m: srs.get_bulk_stats(card_ids, m) for m in graded}

    cards = []
    for kana_entry, card_id in zip(kana_list, card_ids):
        stages = [per_mode_states[m].get(card_id, "new") for m in graded]
        stage = "mastered" if "mastered" in stages else "learning" if "learning" in stages else "new"
        if stage == "new":
            continue
        cards.append({
            "card_id": kana_to_id(kana_entry),
            "kana":    kana_entry["kana"],
            "romaji":  kana_entry["romaji"],
            "sound":   sound_of(kana_entry),
            "stage":   stage,
        })

    logger.info(
        "kana review request set_name=%s user_id=%s studied=%d/%d",
        set_name, user_id, len(cards), len(kana_list),
    )
    return {"cards": cards}


@router.post("/api/kana/review")
def post_kana_review(
    payload: ReviewPayload,
    user_id: str = Depends(get_user_id),
    idempotency_key: str | None = Header(default=None, max_length=once.KEY_MAX),
):
    # Refused before the scheduler, as require_mode does on the card
    # endpoints: a key this section does not grade would otherwise
    # schedule, log and charge a review under a mode nothing reads.
    if resolve_for_source(KANA, payload.mode) is None:
        raise HTTPException(status_code=400, detail=f"Invalid mode: {payload.mode!r}")
    if payload.card_id not in KANA_CARD_IDS:
        raise HTTPException(status_code=400, detail=f"Not a kana card: {payload.card_id!r}")
    card_id = f"{user_id}:{payload.card_id}"

    # Counted once, however often it arrives, and dated when it was
    # given (plan 365, core/answers.py).
    def write(key, at):
        s = srs.review(card_id, payload.mode, payload.quality, key=key, at=at)
        # 仮名 — a kana card is paid when it is met and its graduated reviews
        # ride free, on every plan (core/credits.py, FREE_REVIEW_SOURCES, the
        # owner's call of plan 342). Priced on this router's own constant,
        # never the client's mode key -- a free review is not something a
        # payload gets to ask for. A fare of nothing writes no ledger row and
        # still answers with the balance, which is what the HUD reconciles
        # against.
        fare = credits.spend_review(user_id, KANA, s, card_id)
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

    answer = answers.answer_once(user_id, "/api/kana/review", idempotency_key, card_id, payload.mode, payload.late_s, write)
    return {"card_id": payload.card_id, **answer}