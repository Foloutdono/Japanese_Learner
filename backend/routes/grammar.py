import logging
import random
from fastapi import APIRouter, Depends, Header, HTTPException, Query
from core.auth import EXCLUDE_MAX, CARD_ID_MAX, MODE_MAX, get_user_id, prefixed, unprefixed
from core import answers, credits, learner_study_prefs, once
from core.pace import new_card_limit, resolve_pace
from core.srs_instance import srs
from srs.batch_cache import key as batch_key, pick_ids
from content.grammar_points_data import (
    GRAMMAR_POINTS_BY_LEVEL, entry_by_id, gloss, grammar_to_id,
)
from content.grammar_sentences_data import get_sentences
from study import card_index
from study.card_lookup import GRAMMAR_STATUS_MODES, card_stats
from study.grammar_examples import (
    example_payload, furigana_by_pattern, pattern_furigana, structure_furigana, structure_text,
)
from study.grammar_lesson import contrast_payload, lesson_payload
from study.grammar_tour import tour_payload
from srs import ladder as ladder_steps
from srs.models import CardState
from study import grammar_ladder
from study.modes import (
    B2F, BUILD, CONTRAST, GRAMMAR, GRADED_FOR_SOURCE, GRADED_ORDER_FOR_SOURCE, INDICE_CHOICES,
    INDICE_SENTENCES, LADDER, MODES, WRITE, Mode, require_mode, resolve_for_source,
)
from study.grammar_match import verifiable
from study.mcq import meaning_key, pick_distractors
from pydantic import BaseModel, Field, model_validator
from core.db import db_conn
from core.rls import enable_rls
from routes.reading import known_lang

# The grammar section runs on the project's own catalogue,
# content/grammar/*.json (plan 087) -- one file per level, each point
# carrying its bilingual gloss, its lesson, its rivals and its example
# sentences. content/grammar_data.py, the file scraped from
# jlptsensei.com, serves nothing and is only the corpus the provenance
# test holds our wording apart from.
#
# Every grammar card id is grammar_{level}_{pattern} (grammar_to_id), so
# the pattern text is the learner's progress: see content/grammar/
# renames.py for what happens when a point moves.
GRAMMAR_BY_LEVEL = GRAMMAR_POINTS_BY_LEVEL

router = APIRouter()
logger = logging.getLogger(__name__)

MAX_BATCH = 25


class ReviewPayload(BaseModel):
    card_id:    str = Field(max_length=CARD_ID_MAX)
    mode:       str = Field(max_length=MODE_MAX)
    quality:    int
    # The card's stage *before* this review, exactly as it was handed
    # back on the card payload (see _build_grammar_card's "stage" field
    # below) — sent back by the client instead of looked up again here.
    # Mirrors kana.py/vocab.py/kanji.py's own ReviewPayload.
    prev_stage: str | None = None
    # How long ago the card was answered, in seconds, by the device's own
    # clock, for an answer that waited there (plan 365, core/answers.py).
    late_s: int | None = Field(default=None, ge=0, le=answers.LATE_BOUND_S)


# Card stage promotions worth a visual "stamp" on the frontend (see
# CardStamp.jsx) — only the two forward crossings the SRS ladder can
# make in one review: new → learning, learning → mastered. Anything
# else (no change, or dropping back out of mastered on a lapsed
# review) is None, and the frontend simply doesn't stamp the card.
# Duplicated from kana.py rather than shared — see that file's own
# copy for the same rationale; grammar didn't have this concept at all
# before, so this brings it up to parity with kana/vocab/kanji.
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


def _build_review_preview(stage: str | None, preview: dict[int, dict] | None) -> dict | None:
    """Turns SRSEngine.preview_reviews_bulk()'s per-card output into
    the exact shape the frontend indexes by quality — xp/level as-is,
    plus stage_up/stage_down resolved against this card's *current*
    stage the same way post_grammar_review does after a real review
    (see _stage_promotion/_stage_demotion). None when no preview was
    computed."""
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
            # A ladder card only (plan 198): where this rating leaves the
            # point on its line, and whether it passes.
            **({"step": p["step"], "passed": p["passed"]} if "step" in p else {}),
        }
        for quality, p in preview.items()
    }


@router.get("/api/grammar/levels")
def get_grammar_levels():
    return {"levels": list(GRAMMAR_BY_LEVEL.keys())}


# The mode each base of the ladder's chain is asked in: the flashcard is
# the recognition face, the one Today's main lane was before the ladder.
_LADDER_MODES = {
    grammar_ladder.FLASHCARD: "grammar.flashcard.f2b",
    grammar_ladder.FILL_IN:   "grammar.fill_in",
    grammar_ladder.CONTRAST:  "grammar.contrast",
    grammar_ladder.BUILD:     "grammar.build",
}


def ladder_positions(card_ids: list[str], mode: str) -> dict[str, CardState]:
    """Each card's ladder row, which its step is read from (plan 194),
    keyed like card_ids (prefixed). Empty for any other mode: only the
    ladder builds by step, and nobody else should pay the query."""
    if mode != f"{GRAMMAR}.{LADDER}" or not card_ids:
        return {}
    return srs._load_states_bulk(card_ids, mode)


def _build_ladder_card(entry: dict, level: str, grammar_list: list[dict], m: Mode, lang: str,
                       stage: str | None, preview: dict[int, dict] | None,
                       state: CardState | None) -> dict | None:
    """A ladder card: the exercise its step asks (srs/ladder.py, plan 194),
    built by that exercise's own builder, under the ladder's key. Where the
    point cannot be asked on its step the card takes the next exercise of
    the step's chain, down to the flashcard, which every point can be.
    `exercise` is the mode the client draws, `step` where the point stands
    on its line, `asked` the kind of step the exercise stands for; `mode`
    stays the ladder, which is what the review is filed under."""
    state = state or CardState(card_id=entry["pattern"], mode=m.key)
    kind = ladder_steps.exercise_of(state)
    for base in grammar_ladder.chain_for(kind):
        sub = MODES[_LADDER_MODES[base]]
        if not card_index.eligible(GRAMMAR, level, sub.key, entry):
            continue
        card = _build_grammar_card(entry, level, grammar_list, sub, lang, stage, preview,
                                   turn=state.total_reviews)
        if card is None:
            continue
        card["mode"] = m.key
        card["exercise"] = sub.key
        card["step"] = ladder_steps.position(state)
        card["asked"] = grammar_ladder.KIND_OF_BASE[base]
        return card
    return None


def _build_grammar_card(entry: dict, level: str, grammar_list: list[dict], m: Mode, lang: str,
                        stage: str | None = None, preview: dict[int, dict] | None = None,
                        ladder: CardState | None = None, turn: int | None = None) -> dict | None:
    """
    Takes a resolved Mode, matching kana/kanji/vocab. The flat `choices`
    list and the `format`-style mode string are gone: the options are a
    hint the learner switches on, not a property of the exercise.

    Everything a learner reads is in `lang` already -- the gloss, the
    sentences' translations, the lesson -- so the client never swaps a
    language in. A NEW card carries its `lesson` (plan 087): the run
    shows it before the card, and a round trip at that moment would
    stall the queue. Every card carries `raw_id`, the catalogue id the
    lesson door asks for even when a deck or the daily queue has
    overwritten `card_id`.

    None when the mode cannot be built for this point -- only contrast,
    when the point has no marked sentence, which the pool filter should
    already have ruled out. Callers skip a None.
    """
    if m.base == LADDER:
        return _build_ladder_card(entry, level, grammar_list, m, lang, stage, preview, ladder)

    pattern   = entry["pattern"]
    sentences = get_sentences(level, pattern)
    raw_id    = grammar_to_id(entry, level)

    payload = {
        "card_id":   raw_id,
        "raw_id":    raw_id,
        "mode":      m.key,
        # f2b: the pattern is shown, recall what it means.
        # b2f: the meaning is shown, recall the pattern.
        "direction": m.direction,
        "grammar":   pattern,
        # The pattern's furigana, printed on every face that shows it:
        # a reading names no rule, so it gives nothing away -- the same
        # call fill_in's sentence makes below -- and without it 〜の中で
        # asks a learner who cannot read 中 a kanji question.
        "grammar_furigana": pattern_furigana(pattern, entry.get("reading")),
        # The formation line in the learner's language (plan 215), read
        # the same way (`structure_reading`).
        "structure": structure_text(entry, lang),
        "structure_furigana": structure_furigana(entry, lang),
        "meaning":   gloss(entry, lang),
        "register":  entry.get("register"),
        # Current SRS stage, so the client can hand it straight back as
        # ReviewPayload.prev_stage without another lookup.
        "stage":     stage,
        # Exact xp/level/stage-up outcome for every possible rating, so
        # postReview never has to guess or wait on a round trip.
        "review_preview": _build_review_preview(stage, preview),
        "hints": {},
    }

    if INDICE_CHOICES in m.hints:
        # Built unconditionally for a hint-capable mode: the learner can
        # ask for the options mid-card, and a round trip at that moment
        # would stall the card.
        #
        # fill_in shows the sentence and asks WHICH RULE is at work, and
        # b2f shows the meaning and asks for the rule, so their options are
        # patterns; f2b asks what a rule means, so its are meanings. (b2f
        # was served meanings, while every run graded it against the
        # pattern: no option could be right.)
        if m.base == "fill_in":
            choices = pick_distractors(
                [g["pattern"] for g in grammar_list if verifiable(g["pattern"])],
                lambda p: p, pattern,
            ) + [pattern]
        elif m.direction == B2F:
            # Never a rival that means the same thing: two right answers.
            same = meaning_key(gloss(entry, lang))
            choices = pick_distractors(
                [g["pattern"] for g in grammar_list if meaning_key(gloss(g, lang)) != same],
                lambda p: p, pattern,
            ) + [pattern]
        else:
            choices = pick_distractors(
                [gloss(g, lang) for g in grammar_list], lambda x: x, gloss(entry, lang),
            ) + [gloss(entry, lang)]
        random.shuffle(choices)
        payload["hints"][INDICE_CHOICES] = choices
        if m.base == "fill_in" or m.direction == B2F:
            # Options that are patterns are read like the rule is.
            payload["choices_furigana"] = furigana_by_pattern(choices)

    if INDICE_SENTENCES in m.hints and sentences:
        # The translation travels with the sentence but the CLIENT keeps it
        # hidden until asked for -- that is the whole shape of indice_2.
        # Sending it up front costs nothing and means revealing it is
        # instant rather than another request mid-card. Furigana and the
        # pattern's highlight ride along, the same shape the lesson prints.
        payload["hints"][INDICE_SENTENCES] = [example_payload(ex, pattern, lang) for ex in sentences]

    if m.base == "fill_in":
        # Shown INTACT. Blanking the rule out has no unique answer among
        # ALL rules -- 食べて＿＿＿ takes いる, から, もいい and はいけない
        # alike -- so the question is "which rule is at work here", which
        # always has exactly one right answer. (The contrast mode below
        # blanks it, because its choices are the point's own rivals.)
        #
        # Furigana so the question stays a grammar question: a learner who
        # cannot yet read 飲 is being asked the wrong thing otherwise. It
        # gives nothing away -- a reading names no rule.
        #
        # The translation travels with the sentence and the CLIENT holds it
        # back until the answer is out. It cannot be shown alongside the
        # question: "only" in "I drank only water" IS だけ, so the front
        # would print its own answer in English. `highlight` is stripped
        # for the same reason: the mark would point at the answer.
        first = example_payload(sentences[0], pattern, lang)
        payload["fill_sentence"] = {
            "jp": first["jp"],
            "tr": first["tr"],
            "furigana": [{k: v for k, v in part.items() if k != "highlight"} for part in first["furigana"]],
        }

    if m.base == CONTRAST:
        contrast = contrast_payload(level, entry, grammar_list, lang, turn=turn)
        if contrast is None:
            return None
        # Every question carries the ruby of its own options: an authored
        # question's fillings (plan 201), or the form each rule takes in
        # the hole, cut from the catalogue's reading (plan 254).
        payload["choices_furigana"] = contrast.pop("readings")
        contrast.pop("rules", None)
        payload["contrast"] = contrast

    if m.base == BUILD:
        # Another sentence each review: the ladder passes its review count,
        # the platform of its own a draw.
        built = grammar_ladder.build_payload(level, entry, lang,
                                             random.randrange(1 << 16) if turn is None else turn)
        if built is None:
            return None
        payload["build"] = built

    if m.base == WRITE:
        written = grammar_ladder.write_payload(level, entry, lang)
        if written is None:
            return None
        payload["write"] = written

    if stage == "new":
        # The tour rides with the lesson (plan 187): the gate asks it
        # first and keeps the lesson for a point it cannot be drawn on.
        payload["lesson"] = {**lesson_payload(level, entry, lang), "tour": tour_payload(level, entry, lang)}

    return payload


def mark_tutorials(cards: list[dict], user_id: str) -> list[dict]:
    """Set `tutorial` on each catalogue card that carries its lesson: True
    when the point's tutorial is still due -- never toured (no
    grammar_tours row) and never reviewed on any grammar track. Once per
    POINT, not per mode (plan 194): a point met on the ladder is not
    toured again when it opens on another platform, and a point studied
    before the tour existed is never toured at all. Two queries a batch,
    for its new cards only."""
    pending = [c for c in cards if c.get("lesson") is not None and str(c.get("raw_id", "")).startswith("grammar_")]
    for c in cards:
        c.setdefault("tutorial", False)
    if not pending:
        return cards
    # A learner who turned the tour off in Réglages › Personalize (plan
    # 349) meets a new point on its card; its lesson stays a tap away.
    if not learner_study_prefs.read(user_id)["grammar_tour"]:
        return cards
    raw_ids = sorted({c["raw_id"] for c in pending})
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT card_id FROM grammar_tours WHERE user_id = %s AND card_id = ANY(%s)",
                        (user_id, raw_ids))
            toured = {row[0] for row in cur.fetchall()}
            cur.execute(
                "SELECT DISTINCT card_id FROM card_modes WHERE card_id = ANY(%s) "
                "AND mode LIKE 'grammar.%%' AND total_reviews > 0",
                (prefixed(raw_ids, user_id),),
            )
            studied = {unprefixed(row[0], user_id) for row in cur.fetchall()}
    finally:
        conn.close()
    for c in pending:
        c["tutorial"] = c["raw_id"] not in toured and c["raw_id"] not in studied
    return cards


def _select_cards(level: str, m: Mode, lang: str, count: int, exclude_ids: set[str], user_id: str,
                  new_limit: int | None = None):
    """
    Used by /api/grammar/cards: resolves the
    level, picks up to
    `count` due/new card ids (excluding anything already sitting
    unreviewed in the caller's queue), and builds the full payload for
    each. Returns (grammar_list, cards) — grammar_list is None for an
    unknown level *or* an invalid mode (callers re-check which, to
    return the right error message — see get_grammar_card). Mirrors
    kanji.py's _select_cards.
    """
    grammar_list = GRAMMAR_BY_LEVEL.get(level)
    if not grammar_list:
        return None, None
    # Mode validity is settled upstream by require_mode; an unknown level
    # is the only failure left here.
    mode = m.key

    # fill_in needs a sentence that verifiably contains its rule, and
    # contrast a marked sentence and a rival; a point without is removed
    # from the POOL rather than skipped at build time -- an ineligible
    # entry left in the pool is still selectable and comes back as a
    # missing card the client reads as "deck exhausted". One rule, shared
    # with the stats denominator: card_index.eligible.
    pool = [g for g in grammar_list if card_index.eligible(GRAMMAR, level, mode, g)]
    if not pool:
        return grammar_list, []

    raw_ids   = [grammar_to_id(g, level) for g in pool]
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
        # The level in the order its catalogue teaches it (plan 186a).
        lambda limit: srs.get_new_cards(mode, limit=limit, card_ids=card_ids, ordered=True),
        count, exclude_ids, new_limit=new_limit,
    )

    # One bulk-stats call for just the handful of cards actually being
    # returned (at most MAX_BATCH), not the whole level — cheap, and it
    # means every card handed to the client already carries its own
    # stage, so reviewing it later needs no extra lookup to know what
    # it was before.
    states = srs.get_bulk_stats(picked, mode)
    # Same idea, but for the full xp/level/stage outcome of every
    # possible rating (0-5) — see preview_reviews_bulk and
    # _build_review_preview above.
    previews = srs.preview_reviews_bulk(picked, mode, user_id)
    # The ladder's step is read from the card's row (plan 194).
    positions = ladder_positions(picked, mode)

    cards = []
    for card_id in picked:
        raw_id = unprefixed(card_id, user_id)
        found = entry_by_id(raw_id)
        if found is None or found[0] != level:
            continue
        card = _build_grammar_card(found[1], level, grammar_list, m, lang, states.get(card_id), previews.get(card_id),
                                   positions.get(card_id))
        if card is not None:
            cards.append(card)

    logger.info(
        "grammar study request level=%s mode=%s user_id=%s requested=%d due_count=%d picked=%d",
        level, mode, user_id, count, len(due), len(cards),
    )
    # Each card's bar, new to mastered (plan 147).
    srs.attach_progress(cards, user_id)
    mark_tutorials(cards, user_id)
    return grammar_list, cards


@router.get("/api/grammar/cards")
def get_grammar_cards(level: str, lang: str = "fr", count: int = Query(10, ge=1, le=100), exclude: str = Query("", max_length=EXCLUDE_MAX),
                      beyond_target: bool = Query(False),
                      m: Mode = Depends(require_mode(GRAMMAR)),
                      user_id: str = Depends(get_user_id)):
    """
    Returns up to `count` cards at
    once so the frontend can keep a session queue filled instead of
    fetching one card per answer (see useCardSession). `exclude` is a
    comma-separated list of raw (unprefixed) card ids the client
    already has queued but hasn't reviewed yet. `beyond_target` is the
    臨時列車: new cards past today's pace, on request (core/pace.py).
    """
    pace = resolve_pace(user_id)
    grammar_list, cards = _select_cards(
        level, m, known_lang(lang),
        count=max(1, min(count, MAX_BATCH)),
        exclude_ids={f"{user_id}:{cid}" for cid in exclude.split(",") if cid},
        user_id=user_id,
        new_limit=new_card_limit(pace, beyond_target),
    )
    if grammar_list is None:
        raise HTTPException(status_code=404, detail=f"Unknown level: {level}")
    return {"cards": cards, "pace": pace.payload() if pace else None}


def _folded_stages(grammar_list: list[dict], level: str, user_id: str) -> dict[str, str]:
    """raw_id -> the most advanced stage reached across every graded mode,
    or "new" -- the reading the browse and the index both give a point."""
    raw_ids  = [grammar_to_id(g, level) for g in grammar_list]
    card_ids = prefixed(raw_ids, user_id)
    graded = sorted(GRADED_FOR_SOURCE[GRAMMAR])
    per_mode_states = {k: srs.get_bulk_stats(card_ids, k) for k in graded}
    out = {}
    for raw_id, card_id in zip(raw_ids, card_ids):
        stages = [per_mode_states[k].get(card_id, "new") for k in graded]
        out[raw_id] = "mastered" if "mastered" in stages else "learning" if "learning" in stages else "new"
    return out


def _folded_progress(grammar_list: list[dict], level: str, user_id: str) -> dict[str, float]:
    """raw_id -> the furthest any graded mode has taken the point, 0.0 new
    to 1.0 mastered (srs._progress, plan 184) -- the figure the index's
    `learned` adds up, the same reading /api/stats gives a level's stop."""
    raw_ids  = [grammar_to_id(g, level) for g in grammar_list]
    card_ids = prefixed(raw_ids, user_id)
    per_mode = [srs.get_bulk_progress(card_ids, k) for k in sorted(GRADED_FOR_SOURCE[GRAMMAR])]
    return {
        raw_id: max((found.get(card_id, 0.0) for found in per_mode), default=0.0)
        for raw_id, card_id in zip(raw_ids, card_ids)
    }


@router.get("/api/grammar/review-cards")
def get_grammar_review_cards(level: str, lang: str = "fr", user_id: str = Depends(get_user_id)):
    """
    Every card in this level the user has already studied, in ANY mode
    (flashcard/mcq/fill/contrast) — not just due ones — for a self-paced,
    ungraded browse of "grammar points I already know" instead of an
    SRS-driven session. `stage` is the most advanced stage reached
    across those modes — see kana.py's own review-cards endpoint for
    the full rationale (mirrored here).
    """
    lang = known_lang(lang)
    grammar_list = GRAMMAR_BY_LEVEL.get(level)
    if not grammar_list:
        raise HTTPException(status_code=404, detail=f"Unknown level: {level}")

    stages = _folded_stages(grammar_list, level, user_id)
    cards = []
    for entry in grammar_list:
        raw_id = grammar_to_id(entry, level)
        stage = stages[raw_id]
        if stage == "new":
            continue
        cards.append({
            "card_id":   raw_id,
            "raw_id":    raw_id,
            "grammar":   entry["pattern"],
            "grammar_furigana": pattern_furigana(entry["pattern"], entry.get("reading")),
            "structure": structure_text(entry, lang),
            "structure_furigana": structure_furigana(entry, lang),
            "meaning":   gloss(entry, lang),
            "stage":     stage,
        })

    logger.info(
        "grammar review request level=%s user_id=%s studied=%d/%d",
        level, user_id, len(cards), len(grammar_list),
    )
    return {"cards": cards}


@router.get("/api/grammar/points")
def get_grammar_points(level: str, lang: str = "fr", user_id: str = Depends(get_user_id)):
    """
    The level's index (plan 087): every point with its gloss and the
    stage the learner has reached, plus the figures the station's door
    prints (learned over total, started while the two disagree) and how
    many cards each mode can serve here -- so a platform with nothing
    behind it (contrast, at a level whose lessons are not written yet)
    is not offered.

    The figures are /api/stats' own for a level's stop (plan 184):
    `started` the points met at all, `learned` what the points add up
    to, each for how far it has come and the sum shown whole.
    """
    lang = known_lang(lang)
    grammar_list = GRAMMAR_BY_LEVEL.get(level)
    if not grammar_list:
        raise HTTPException(status_code=404, detail=f"Unknown level: {level}")

    stages = _folded_stages(grammar_list, level, user_id)
    progress = _folded_progress(grammar_list, level, user_id)
    points = []
    for entry in grammar_list:
        raw_id = grammar_to_id(entry, level)
        points.append({
            "raw_id":  raw_id,
            "pattern": entry["pattern"],
            "meaning": gloss(entry, lang),
            "stage":   stages[raw_id],
            "rich":    bool(entry.get("steps")),
        })
    return {
        "level":   level,
        "points":  points,
        "learned": srs.whole_cards(progress.values()),
        "started": sum(1 for p in points if p["stage"] != "new"),
        "total":   len(points),
        "totals":  {k: card_index.total(GRAMMAR, level, k) for k in GRADED_ORDER_FOR_SOURCE[GRAMMAR]},
    }


@router.get("/api/grammar/point")
def get_grammar_point(id: str, lang: str = "fr", user_id: str = Depends(get_user_id)):
    """
    One point as a lesson (plan 087): what the run's door, the station's
    sheet and a chip anywhere in the app open. `id` is the raw card id
    (grammar_{level}_{pattern}), as a query parameter and never a path
    segment because it embeds 〜 and ／.

    An unknown id is a 404, not a 200 carrying {"error": ...}: lib/api.js
    treats only a non-ok response as an error (routes/kanji.py's
    _require_radical documents the trap).
    """
    # The tour's lru_cache is keyed by it (plan 211): never as sent.
    lang = known_lang(lang)
    found = entry_by_id(id)
    if found is None:
        raise HTTPException(status_code=404, detail=f"Unknown grammar point: {id}")
    level, entry = found
    states = srs.get_user_states(user_id)
    return {
        "raw_id":    id,
        "level":     level,
        "pattern":   entry["pattern"],
        "structure": structure_text(entry, lang),
        "meaning":   gloss(entry, lang),
        **lesson_payload(level, entry, lang),
        "tour":      tour_payload(level, entry, lang),
        # How the point was first met (plan 187e): what the plate prints
        # beside its two ghosts, or None for a point never toured.
        "tour_record": _tour_record(user_id, id),
        "status":    card_stats(states, user_id, id, GRAMMAR_STATUS_MODES),
    }


# ── 発見 — the tour's record (plan 187b) ─────────────────────────
# One row per point a learner was toured through, the FIRST tour only:
# the guesses it took and whether the rule had to be given. A replay
# never changes it (plan 187, Q4), and the tour grades no card (Q1): this
# is what the plate prints of how the point was met, nothing the
# scheduler reads. No cascade from auth (ADR 0010): DELETE /api/account
# and scripts/purge_orphans.py clear it.
def _ensure_tour_schema() -> None:
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("""
                CREATE TABLE IF NOT EXISTS grammar_tours (
                    user_id  TEXT NOT NULL,
                    card_id  TEXT NOT NULL,
                    tries    SMALLINT NOT NULL,
                    helped   BOOLEAN NOT NULL,
                    done_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                    PRIMARY KEY (user_id, card_id)
                )
            """)
            enable_rls(cur, "grammar_tours")
            # The tutorial's closing quiz (plan 194): how many of its
            # questions were right, out of how many.
            cur.execute("ALTER TABLE grammar_tours ADD COLUMN IF NOT EXISTS quiz_right SMALLINT")
            cur.execute("ALTER TABLE grammar_tours ADD COLUMN IF NOT EXISTS quiz_total SMALLINT")
        conn.commit()
    finally:
        conn.close()


try:
    _ensure_tour_schema()
except Exception:  # pragma: no cover - a missing DB must not stop import
    logger.exception("grammar_tours schema could not be initialised")


def _tour_record(user_id: str, raw_id: str) -> dict | None:
    """The learner's first tour of the point: {done_at, tries, helped,
    quiz_right, quiz_total}."""
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT done_at, tries, helped, quiz_right, quiz_total FROM grammar_tours "
                        "WHERE user_id = %s AND card_id = %s",
                        (user_id, raw_id))
            row = cur.fetchone()
    finally:
        conn.close()
    if row is None:
        return None
    return {"done_at": row[0].isoformat(), "tries": row[1], "helped": row[2],
            "quiz_right": row[3], "quiz_total": row[4]}


class TourPayload(BaseModel):
    raw_id: str = Field(min_length=1, max_length=200)
    # Wrong guesses before the right one (the tour gives the rule after two).
    tries: int = Field(ge=0, le=9)
    helped: bool = False
    # The closing quiz (plan 194); absent for a point toured by its lesson.
    quiz_right: int | None = Field(default=None, ge=0, le=20)
    quiz_total: int | None = Field(default=None, ge=0, le=20)

    @model_validator(mode="after")
    def _quiz_whole(self):
        """Both quiz figures or neither, and never more right than asked:
        the plate prints them as a score."""
        if (self.quiz_right is None) != (self.quiz_total is None):
            raise ValueError("quiz_right and quiz_total go together")
        if self.quiz_right is not None and self.quiz_right > self.quiz_total:
            raise ValueError("quiz_right exceeds quiz_total")
        return self


@router.post("/api/grammar/tour")
def post_grammar_tour(payload: TourPayload, user_id: str = Depends(get_user_id)):
    """The terminus of a point's tour. `recorded` is False when the
    learner had been toured through it already: the first tour stands."""
    if entry_by_id(payload.raw_id) is None:
        raise HTTPException(status_code=404, detail=f"Unknown grammar point: {payload.raw_id}")
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "INSERT INTO grammar_tours (user_id, card_id, tries, helped, quiz_right, quiz_total) "
                "VALUES (%s, %s, %s, %s, %s, %s) ON CONFLICT (user_id, card_id) DO NOTHING",
                (user_id, payload.raw_id, payload.tries, payload.helped,
                 payload.quiz_right, payload.quiz_total),
            )
            recorded = cur.rowcount == 1
        conn.commit()
    finally:
        conn.close()
    return {"recorded": recorded}


class BuildCheck(BaseModel):
    raw_id: str = Field(min_length=1, max_length=200)
    key: str = Field(min_length=1, max_length=16)
    # One answer a gap; a point is cut in two pieces at most.
    answers: list[str] = Field(min_length=1, max_length=grammar_ladder.MAX_GAPS)


@router.post("/api/grammar/build/check")
def check_grammar_build(body: BuildCheck, lang: str = "fr", user_id: str = Depends(get_user_id)):
    """Construire's verdict (plan 194): what was typed in each gap against
    the point as written or read, the correction to draw, and the
    sentence lit. Free and local, nothing kept; the learner then rates
    themselves, as with every exercise (ADR 0013)."""
    lang = known_lang(lang)
    found = entry_by_id(body.raw_id)
    if found is None:
        raise HTTPException(status_code=404, detail=f"Unknown grammar point: {body.raw_id}")
    answers = [a[:40] for a in body.answers]
    verdict = grammar_ladder.check_build(found[0], found[1]["pattern"], body.key, answers, lang)
    if verdict is None:
        raise HTTPException(status_code=404, detail=f"No sentence {body.key} for {body.raw_id}")
    return verdict


@router.post("/api/grammar/review")
def post_grammar_review(
    payload: ReviewPayload,
    user_id: str = Depends(get_user_id),
    idempotency_key: str | None = Header(default=None, max_length=once.KEY_MAX),
):
    # Refused before the scheduler, as require_mode does on the card
    # endpoints: a key this section does not grade would otherwise
    # schedule, log and charge a review under a mode nothing reads.
    if resolve_for_source(GRAMMAR, payload.mode) is None:
        raise HTTPException(status_code=400, detail=f"Invalid mode: {payload.mode!r}")
    card_id = f"{user_id}:{payload.card_id}"

    # Counted once, however often it arrives, and dated when it was
    # given (plan 365, core/answers.py).
    def write(key, at):
        s = srs.review(card_id, payload.mode, payload.quality, key=key, at=at)
        # The fare, charged only now that the scheduler has accepted the
        # review (plan 069): a rejected review is not a ride. Priced by
        # THIS router's source rather than by the client's mode key, so a
        # `kana.*` posted here pays a graduated review too (core/credits.py,
        # FREE_REVIEW_SOURCES); the plan's price for a card met or back, and
        # nothing on a learning step's repeat (credits.card_fare, plan 342).
        fare = credits.spend_review(user_id, GRAMMAR, s, card_id)
        # xp_earned/leveled_up/new_level were already being computed by
        # srs.review() (same engine kana/vocab/kanji use) but previously
        # dropped on the floor here — grammar reviews were earning XP with
        # no way for the frontend to ever surface it. stage_up is resolved
        # the same way post_kana_review does, from the stage the client
        # already had on the card payload.
        return {
            "card_id":     payload.card_id,
            "interval":    s["interval"],
            "next_review": s["next_review"],
            "xp_earned":   s["xp_earned"],
            "leveled_up":  s["leveled_up"],
            "new_level":   s["new_level"],
            "stage_up":    _stage_promotion(payload.prev_stage, s["stage"]),
            "stage_down":  _stage_demotion(payload.prev_stage, s["stage"]),
            "credits":     fare,
        }

    answer = answers.answer_once(user_id, "/api/grammar/review", idempotency_key, card_id, payload.mode, payload.late_s, write)
    return {"card_id": payload.card_id, **answer}


def _mode_bucket(level: str, mode: str, user_id: str) -> dict:
    """The four figures of one level+mode, sized by the cards the mode
    can actually serve there (card_index), not by the whole level: a
    denominator counting cards fill_in or contrast can never reach reads
    as a learner stalled just short of 100%."""
    raw_ids  = card_index.raw_ids(GRAMMAR, level, mode)
    card_ids = prefixed(raw_ids, user_id)
    states = srs.get_bulk_stats(card_ids, mode) if card_ids else {}
    due    = srs.get_due_cards(mode, limit=len(card_ids), card_ids=card_ids) if card_ids else []
    return {
        "total":    len(card_ids),
        "new":      sum(1 for s in states.values() if s == "new"),
        "learning": sum(1 for s in states.values() if s == "learning"),
        "mastered": sum(1 for s in states.values() if s == "mastered"),
        "learned":  srs.get_bulk_learned(card_ids, mode),
        "due_now":  len(due),
    }


@router.get("/api/grammar/level-stats")
def get_grammar_level_stats(level: str, mode: str, user_id: str = Depends(get_user_id)):
    """
    Lightweight, per-level/mode progress (à apprendre / en cours /
    maîtrisé) — for GrammarScreen's DeckProgress bar. Unlike
    /api/grammar/stats below (which recomputes every level and every
    mode for the whole user at once), this only touches the card_ids
    for one level+mode, so it's cheap enough to call after every
    review — same shape and purpose as /api/kana/stats and
    /api/vocab/stats. Kept as a separate endpoint rather than
    repurposing /api/grammar/stats, since that one may already have
    other callers (e.g. a stats overview screen) expecting its
    all-levels shape.
    """
    if not GRAMMAR_BY_LEVEL.get(level):
        raise HTTPException(status_code=404, detail=f"Unknown level: {level}")
    if mode not in GRADED_FOR_SOURCE[GRAMMAR]:
        raise HTTPException(status_code=400, detail=f"Invalid mode: {mode!r}")
    return _mode_bucket(level, mode, user_id)


@router.get("/api/grammar/stats")
def get_grammar_stats(user_id: str = Depends(get_user_id)):
    return {
        level: {mode: _mode_bucket(level, mode, user_id) for mode in sorted(GRADED_FOR_SOURCE[GRAMMAR])}
        for level in GRAMMAR_BY_LEVEL
    }
