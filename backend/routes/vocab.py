import logging
import random
from fastapi import APIRouter, Depends, Header, HTTPException, Query
from content.vocab_data import VOCAB_BY_LEVEL, vocab_to_id
from core.auth import EXCLUDE_MAX, CARD_ID_MAX, MODE_MAX, get_user_id, prefixed, unprefixed
from core import answers, credits, once
from core.pace import new_card_limit, resolve_pace
from core.srs_instance import srs
from srs.batch_cache import key as batch_key, pick_ids
from translations import get_meaning
from translations.course import VOCAB_GLOSSES
from study.modes import (
    VOCAB, GRADED_FOR_SOURCE, INDICE_CHOICES, INDICE_FURIGANA, WORD_READING,
    Mode, eligible_for, require_mode, resolve_for_source,
)
from study.furigana import align_deck as align_furigana
from content.word_register import register_of, registers_of
from study.mcq import pick_distractors
from study import teaching_order
from pydantic import BaseModel, Field

router = APIRouter()
logger = logging.getLogger(__name__)

class ReviewPayload(BaseModel):
    card_id:    str = Field(max_length=CARD_ID_MAX)
    mode:       str = Field(max_length=MODE_MAX)
    quality:    int
    # The card's stage *before* this review, exactly as it was handed
    # back on the card payload (see _build_vocab_card's "stage" field
    # below) — sent back by the client instead of looked up again
    # here. Mirrors kana.py/kanji.py's ReviewPayload.prev_stage.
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

# See kanji.py's own copy of this pair for the full reasoning — same
# duplication pattern this file already follows for STAGE_PROMOTIONS.
STAGE_DEMOTIONS = {
    ("mastered", "learning"): "learning",
}


def _stage_demotion(prev_stage: str | None, new_stage: str | None) -> str | None:
    if not prev_stage or not new_stage:
        return None
    return STAGE_DEMOTIONS.get((prev_stage, new_stage))

GLOSSES = VOCAB_GLOSSES
MAX_BATCH = 25


def _build_review_preview(stage: str | None, preview: dict[int, dict] | None) -> dict | None:
    """Turns SRSEngine.preview_reviews_bulk()'s per-card output into
    the exact shape the frontend indexes by quality — xp/level as-is,
    plus stage_up resolved against this card's *current* stage the
    same way post_vocab_review does after a real review (see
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


def _build_vocab_card(raw_id: str, word: dict, vocab_list: list[dict], m: Mode, lang: str, stage: str | None,
                       preview: dict[int, dict] | None = None, meaning_of=None) -> dict:
    """
    Takes a resolved Mode. See _build_kanji_card for why `format` is gone
    and the choices moved into `hints.indice_1`. This builder is also
    where the unguarded `MODE_INFO[mode]` lookup used to live — the one
    that 500'd on any key outside that dict, with no `write`-style escape
    hatch of its own.
    """
    # `meaning_of` exists for the theme router, whose pool mixes deck
    # words with JMdict-pool ones. The default lookup keys the French
    # gloss table by surface form, so a pool word sharing a surface with
    # a deck word of a DIFFERENT sense would collect the deck word's
    # translation. One theme entry does today (潮 "tide" beside the
    # deck's own 潮) -- it was 44 before the theme rebuild dropped the
    # keyword-matched padding, and it is not zero. Letting the caller say
    # how a meaning is resolved keeps that right for the prompt AND for
    # the distractors, which a post-hoc correction of the payload could
    # not.
    resolve_meaning = meaning_of or (lambda e: get_meaning(e, lang, GLOSSES))
    meaning = resolve_meaning(word)

    payload = {
        "card_id":   raw_id,
        "mode":      m.key,
        "direction": m.direction,
        "kanji":     word.get("kanji", ""),
        "kana":      word.get("kana", ""),
        "meaning":   meaning,
        # The register it expects, where another card has the same face
        # and only that tells them apart (明日 あした / あす, plan 377).
        # `registers` is the pair it is one of, as the card prints it.
        "register":  register_of(word),
        "registers": registers_of(word),
        # Current SRS stage, so the client can hand it straight back
        # as ReviewPayload.prev_stage without another lookup — see the
        # comment on that field for why that matters.
        "stage":     stage,
        # Exact xp/level/stage-up outcome for every possible rating,
        # precomputed now so postReview on the frontend never has to
        # guess or wait on a round trip to know what just happened —
        # see preview_reviews_bulk's docstring for the full reasoning.
        "review_preview": _build_review_preview(stage, preview),
        "hints": {},
    }

    if INDICE_FURIGANA in m.hints and word.get("kanji"):
        # Furigana over the kanji it belongs to, not one blanket reading
        # over the whole word. Computed here because the per-kanji reading
        # data lives on this side (content/kanji_readings.py); the client
        # renders the parts rather than guessing at the split.
        #
        # A word whose reading will not divide cleanly comes back as one
        # part carrying the whole reading, which is exactly what the old
        # rendering did -- so the hint degrades to the previous behaviour
        # rather than to nothing.
        payload["hints"][INDICE_FURIGANA] = align_furigana(
            word["kanji"], (word.get("kana") or "").split("/")[0].strip(),
        )

    if m.base == WORD_READING and word.get("kanji"):
        # Not a hint — the reading IS the answer in this mode, so the
        # reveal shows it over the kanji it belongs to rather than as a
        # separate kana line underneath the word. Same per-kanji split
        # indice_3 uses (study/furigana.py); a word whose reading will
        # not divide comes back as one part carrying the whole reading,
        # which renders as a single ruby over the word — the previous
        # behaviour, not nothing.
        payload["furigana"] = align_furigana(
            word["kanji"], (word.get("kana") or "").split("/")[0].strip(),
        )

    if INDICE_CHOICES in m.hints:
        choice_entries = pick_distractors(
            vocab_list, resolve_meaning, meaning,
        ) + [word]
        random.shuffle(choice_entries)
        payload["hints"][INDICE_CHOICES] = [
            {
                "kanji":   c.get("kanji", ""),
                "kana":    c.get("kana", ""),
                "meaning": resolve_meaning(c),
            }
            for c in choice_entries
        ]

    return payload


def _select_cards(level: str, m: Mode, lang: str, count: int, exclude_ids: set[str], user_id: str,
                  new_limit: int | None = None):
    """
    Used by /api/vocab/cards. Returns
    (vocab_list, cards) — vocab_list is None for an unknown level or
    invalid mode (callers re-check which, to keep the exact original
    error messages).
    """
    vocab_list = VOCAB_BY_LEVEL.get(level)
    if not vocab_list:
        return None, None
    # Mode validity is settled upstream by require_mode, so the only
    # remaining failure here is an unknown level.
    mode = m.key

    # `word_reading` shows the word and asks for its kana reading, so a
    # kana-only entry would print the answer as the prompt. 1,129 of the
    # 8,405 deck entries are kana-only; they are removed from the POOL
    # rather than skipped at build time, because an entry left in the pool
    # is still selectable and comes back as a missing card that reads
    # to the client as "deck exhausted".
    pool = [w for w in vocab_list if eligible_for(m, w)]
    if not pool:
        return vocab_list, []

    # The level in the order it teaches (plan 186a): commonest first.
    # The pool itself is sorted, so its entries and ids stay paired.
    pool.sort(key=lambda w: teaching_order.rank(VOCAB, vocab_to_id(w, level)))
    raw_ids   = [vocab_to_id(w, level) for w in pool]
    card_ids  = prefixed(raw_ids, user_id)
    cache_key = batch_key("user", user_id, mode, level)
    # No pre-materialisation. get_new_cards selects over the ids passed
    # here rather than joining `cards`, so nothing has to exist in
    # card_modes before a card can be served — a scheduler row is written
    # on first review instead. This call used to write one row per deck
    # card per mode (3,476 of them for N1 vocab) on the first request.

    due = srs.get_due_cards(mode, card_ids=card_ids)
    picked = pick_ids(
        cache_key, due,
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

    # The ids were computed above; a scan of the pool per picked card
    # rebuilt each one again (3,229 × 25 on N1).
    word_by_id = dict(zip(raw_ids, pool))
    cards = []
    for card_id in picked:
        raw_id = unprefixed(card_id, user_id)
        word = word_by_id.get(raw_id)
        if word is not None:
            cards.append(_build_vocab_card(raw_id, word, vocab_list, m, lang, states.get(card_id), previews.get(card_id)))

    logger.info(
        "vocab study request level=%s mode=%s user_id=%s requested=%d due_count=%d picked=%d",
        level, mode, user_id, count, len(due), len(cards),
    )
    # Each card's bar, new to mastered (plan 147).
    srs.attach_progress(cards, user_id)
    return vocab_list, cards


@router.get("/api/vocab/cards")
def get_vocab_cards(level: str, lang: str = "fr", count: int = Query(10, ge=1, le=100), exclude: str = Query("", max_length=EXCLUDE_MAX),
                    beyond_target: bool = Query(False),
                    m: Mode = Depends(require_mode(VOCAB)),
                    user_id: str = Depends(get_user_id)):
    """
    Returns up to `count` cards at
    once so the frontend can keep a session queue filled instead of
    fetching one card per answer. `exclude` is a comma-separated list
    of raw (unprefixed) card ids the client already has queued but
    hasn't reviewed yet. `beyond_target` is the 臨時列車: the learner
    explicitly asking for new cards past today's pace (core/pace.py).
    """
    pace = resolve_pace(user_id)
    vocab_list, cards = _select_cards(
        level, m, lang,
        count=max(1, min(count, MAX_BATCH)),
        exclude_ids={f"{user_id}:{cid}" for cid in exclude.split(",") if cid},
        user_id=user_id,
        new_limit=new_card_limit(pace, beyond_target),
    )
    if vocab_list is None:
        return {"error": "Unknown level"}
    return {"cards": cards, "pace": pace.payload() if pace else None}


@router.get("/api/vocab/review-cards")
def get_vocab_review_cards(level: str, lang: str = "fr", user_id: str = Depends(get_user_id)):
    """
    Every card in this level the user has already studied, in ANY mode
    (qcm/flashcard, either direction) — not just due ones — for a
    self-paced, ungraded browse of "words I already know" instead of
    an SRS-driven session. `stage` is the most advanced stage reached
    across those modes — see kana.py's own review-cards endpoint for
    the full rationale (mirrored here).
    """
    vocab_list = VOCAB_BY_LEVEL.get(level)
    if not vocab_list:
        return {"error": "Unknown level"}

    raw_ids  = [vocab_to_id(w, level) for w in vocab_list]
    card_ids = prefixed(raw_ids, user_id)
    graded = sorted(GRADED_FOR_SOURCE[VOCAB])
    per_mode_states = {m: srs.get_bulk_stats(card_ids, m) for m in graded}

    cards = []
    for word, card_id in zip(vocab_list, card_ids):
        stages = [per_mode_states[m].get(card_id, "new") for m in graded]
        stage = "mastered" if "mastered" in stages else "learning" if "learning" in stages else "new"
        if stage == "new":
            continue
        cards.append({
            "card_id": vocab_to_id(word, level),
            "kanji":   word.get("kanji", ""),
            "kana":    word.get("kana", ""),
            "meaning": get_meaning(word, lang, GLOSSES),
            "stage":   stage,
        })

    logger.info(
        "vocab review request level=%s user_id=%s studied=%d/%d",
        level, user_id, len(cards), len(vocab_list),
    )
    return {"cards": cards}


@router.post("/api/vocab/review")
def post_vocab_review(
    payload: ReviewPayload,
    user_id: str = Depends(get_user_id),
    idempotency_key: str | None = Header(default=None, max_length=once.KEY_MAX),
):
    # Refused before the scheduler, as require_mode does on the card
    # endpoints: a key this section does not grade would otherwise
    # schedule, log and charge a review under a mode nothing reads.
    if resolve_for_source(VOCAB, payload.mode) is None:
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
        fare = credits.spend_review(user_id, VOCAB, s, card_id)
        # No extra bulk-stats calls needed at all now — review() returns
        # the post-review stage directly (it already has the updated
        # total_reviews/interval_days in hand from the save), and the
        # pre-review stage comes from the client, which already had it on
        # the card payload (see _select_cards / _build_vocab_card). That's
        # two full DB round trips removed from the critical path of every
        # single review — this endpoint used to be the slowest of the
        # three for exactly that reason.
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

    answer = answers.answer_once(user_id, "/api/vocab/review", idempotency_key, card_id, payload.mode, payload.late_s, write)
    return {"card_id": payload.card_id, **answer}


@router.get("/api/vocab/stats")
def get_vocab_stats(level: str, m: Mode = Depends(require_mode(VOCAB)),
                     user_id: str = Depends(get_user_id)):
    """
    Lightweight, per-level/mode progress (à apprendre / en cours / maîtrisé).
    Scoped to a single level+mode (unlike /api/stats, which recomputes
    every category for the whole user) so it's cheap enough to call after
    every review.
    """
    vocab_list = VOCAB_BY_LEVEL.get(level)
    if not vocab_list:
        return {"error": "Unknown level"}
    mode = m.key

    raw_ids  = [vocab_to_id(w, level) for w in vocab_list]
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