import json
import logging
import csv
import io
import random
from dataclasses import dataclass
from urllib.parse import quote
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Header, Query, Response
from pydantic import BaseModel, Field
from core.auth import EXCLUDE_MAX, CARD_ID_MAX, MODE_MAX, get_user_id, prefixed, unprefixed
from core import answers, bell, content_filter, credits, once
from core.db import db_conn
from core.pace import new_card_limit, resolve_pace
from core.rls import enable_rls
from core.srs_instance import srs
from srs.batch_cache import key as batch_key, pick_ids
from content.vocab_data import VOCAB_BY_LEVEL, vocab_to_id
import content.vocab_jmdict_data as jmdict_db
from content.kanji_data import KANJI_BY_LEVEL, kanji_to_id
from content.kana_data import KANA_SETS, kana_to_id
from content.grammar_points_data import (
    GRAMMAR_POINTS_BY_LEVEL as GRAMMAR_BY_LEVEL, gloss as grammar_gloss, grammar_to_id,
)
from translations import get_meaning, spoken
from content.jmdict_fr import pool_meaning
from translations.course import KANJI_GLOSSES, VOCAB_GLOSSES
from content.radical_data import RADICAL_BY_NUMBER, siblings_by_stroke
from content.kanji_readings import display_reading
from study import card_index, import_match
from study.duel_friends import blocked_between
from study.card_lookup import card_stats
from study.furigana import align_deck as align_furigana, align_sentence

# Reuse the exact same MCQ/choice-building + review-preview logic the
# Kanji/Vocab/Grammar screens use, instead of a second copy living
# here that could drift out of sync. Each _build_*_card already knows
# how to shape one card payload (choices, fill-in blanks, review
# previews, ...) for its own mode set — decks.py just needs to route
# to the right one per card. See SOURCES below.
from routes.kana import _build_kana_card
from routes.kanji import _build_kanji_card
from routes.vocab import _build_vocab_card
from routes.grammar import _build_grammar_card, ladder_positions, mark_tutorials
# The library attributes a deck to its author by display name. Reused
# rather than re-queried: this is the same bulk lookup the leaderboard
# goes through, which is also the precedent for showing one learner
# another learner's username at all.
from routes.profile import usernames_for
from study.structures import (
    ALL_KEYS as STRUCTURE_KEYS,
    decode_readings,
    describe as describe_structures,
    grammar_lesson,
    missing_required,
    normalise as normalise_fields,
    sentence_pairs,
    structure_for,
    usable_sentences,
)
from study.modes import (
    MODES,
    FLASHCARD as BASE_FLASHCARD,
    GRAMMAR as MODE_GRAMMAR,
    STANDARD as MODE_STANDARD,
    KANA as MODE_KANA,
    KANJI as MODE_KANJI,
    VOCAB as MODE_VOCAB,
    GRADED_FOR_SOURCE,
    GRADED_ORDER_FOR_SOURCE,
    SOURCES as MODE_SOURCES,
    resolve_for_source,
)
import psycopg2.extras

router = APIRouter()
logger = logging.getLogger(__name__)

MAX_BATCH = 25


# ── Source registry ──────────────────────────────────────────
# One entry per kind of card a deck can pull in from the rest of the
# app, on top of the user's own custom_cards. Browsing, adding,
# removing, computing a deck's available study modes, and building
# study-session cards ALL key off this dict — so wiring in a new
# source (kana, or a fuller dictionary-backed vocab search once those
# files are in) is just adding an entry here, not touching every
# endpoint below.
#
#   by_level:    {level: [entry, ...]} — same shape as
#                KANJI_BY_LEVEL/VOCAB_BY_LEVEL/GRAMMAR_BY_LEVEL
#   to_id:       entry, level -> raw id string (kanji_to_id-style)
#   valid_modes: study modes this source's cards support
#   build:       (raw_id, entry, level, level_list, mode, lang,
#                 stage, preview) -> full card payload for the
#                 frontend, in the uniform shape decks.py needs
#                 regardless of the underlying router's own signature
#
# NOT registered yet, on purpose — the natural next additions:
#   - "kana":  kana_data.py exists but there's no kana.py router to
#     borrow a _build_kana_card from yet, and kana-only quiz modes are
#     being reworked elsewhere in the app right now. Add it here once
#     that lands.
#   - a real dictionary-backed "vocab" search: today's browse only
#     searches the JLPT-leveled VOCAB_BY_LEVEL deck, not the full
#     dictionary. A JMdict pool word can be LINKED since plan 148 --
#     from the analyser's and the dictionary's ＋, under this same
#     "vocab" source (see POOL_LEVEL below) -- but browse does not
#     search the pool yet.

# The section builders take a resolved Mode now rather than a mode
# string (see _build_kanji_card's docstring for why `format` went away).
# A deck's session still arrives carrying whatever key get_deck_modes
# advertised, so resolve it here against the source it belongs to.
# Restructuring decks.py's own mode handling is the deck-structures
# phase, not this one.
def _wrap_kana(raw_id, entry, level, level_list, mode, lang, stage, preview):
    m = resolve_for_source(MODE_KANA, mode)
    if m is None:
        raise HTTPException(status_code=400, detail=f"Invalid kana mode: {mode!r}")
    # No `lang`: a kana has no meaning to translate. Its own builder
    # takes the set it belongs to as the distractor pool, which is what
    # `level` names for this source -- a KANA_SETS key rather than a
    # JLPT level (see content/kana_data.set_for).
    return _build_kana_card(entry, level_list, m, stage, preview)


def _wrap_kanji(raw_id, entry, level, level_list, mode, lang, stage, preview):
    m = resolve_for_source(MODE_KANJI, mode)
    if m is None:
        raise HTTPException(status_code=400, detail=f"Invalid kanji mode: {mode!r}")
    return _build_kanji_card(raw_id, entry, level_list, m, lang, stage, preview)


def _wrap_vocab(raw_id, entry, level, level_list, mode, lang, stage, preview):
    m = resolve_for_source(MODE_VOCAB, mode)
    if m is None:
        raise HTTPException(status_code=400, detail=f"Invalid vocab mode: {mode!r}")
    if jmdict_db.is_pool_id(raw_id):
        # A pool word (plan 148) and its neighbours, the distractors, in
        # the pool's own gloss -- its French line where it has one (plan
        # 210), JMdict's English otherwise: VOCAB_FR is the course's,
        # keyed by written form, and would hand a pool word a deck
        # homograph's French (routes/theme_vocab._entry_meaning, the
        # same rule).
        return _build_vocab_card(raw_id, entry, level_list, m, lang, stage, preview,
                                 meaning_of=lambda e: pool_meaning(e, lang))
    return _build_vocab_card(raw_id, entry, level_list, m, lang, stage, preview)


def _wrap_grammar(raw_id, entry, level, level_list, mode, lang, stage, preview, progress=None):
    m = resolve_for_source(MODE_GRAMMAR, mode)
    if m is None:
        raise HTTPException(status_code=400, detail=f"Invalid grammar mode: {mode!r}")
    card = _build_grammar_card(entry, level, level_list, m, lang, stage, preview, progress)
    if card is not None:
        card["card_id"] = raw_id
    return card


SOURCES = {
    "kana": {
        "by_level":    KANA_SETS,
        # kana_to_id takes the entry alone: a kana id carries no level,
        # because the same あ is あ in every set that lists it.
        "to_id":       lambda entry, level: kana_to_id(entry),
        "valid_modes": set(GRADED_FOR_SOURCE[MODE_KANA]),
        "build":       _wrap_kana,
    },
    "kanji": {
        "by_level":    KANJI_BY_LEVEL,
        "to_id":       kanji_to_id,
        "valid_modes": set(GRADED_FOR_SOURCE[MODE_KANJI]),
        "build":       _wrap_kanji,
    },
    "vocab": {
        "by_level":    VOCAB_BY_LEVEL,
        "to_id":       vocab_to_id,
        "valid_modes": set(GRADED_FOR_SOURCE[MODE_VOCAB]),
        "build":       _wrap_vocab,
    },
    "grammar": {
        "by_level":    GRAMMAR_BY_LEVEL,
        "to_id":       grammar_to_id,
        "valid_modes": set(GRADED_FOR_SOURCE[MODE_GRAMMAR]),
        "build":       _wrap_grammar,
    },
}

# ── A deck has ONE STRUCTURE ──────────────────────────────────
# `type` is the deck's structure, and it decides everything: which app
# cards can be browsed in, which personal cards can be written, and which
# study modes the deck offers.
#
# Mixed decks were dropped once because they made every other question
# harder for no gain. A deck holding kanji and grammar had to union two
# sources' modes, and then answer what a mode means for a card from the
# other source -- which is how a hand-written pair ended up eligible for a
# grammar session (see _eligible). One structure per deck makes the deck's
# modes simply the structure's modes.
#
# 'mixed' is back (plan 215) because a song is both: its words, studied
# as the words they are, and its lines, written cards read aloud -- one
# deck, not two (owner-directed). It comes back with the answer the first
# one lacked: in a mixed deck a CARD, not the deck, decides its modes. A
# written card is a `standard` pair and studies under standard's modes, an
# app card under its own source's, and a session in one mode serves only
# the cards whose source that mode belongs to (_mode_source). The deck's
# modes are the union over the sources it actually holds, in the
# registry's order.
#
# The old model also had this exactly backwards for personal cards: a
# kanji-typed deck accepted app kanji and NO hand-written cards at all,
# so a kanji deck was the one place a personal kanji card could not go.
# Now every structure accepts personal cards OF ITS OWN STRUCTURE, which
# is what makes "write your own kanji card" a thing that exists; a mixed
# deck's are front/back pairs.
#
# 'lyrics' (plan 264) is a song's deck, the analyser's song sheet's and
# the shelf's lyrics import's (components/decks/LyricsImportSheet.jsx):
# its words as app cards and its lines as written ones, in the order
# they are sung. It holds what a mixed deck holds, by the same rule, and
# is its own type so the modes a song wants (singing along, the lines in
# order) can be added to it later without changing what a mixed deck is.
MIXED = "mixed"
LYRICS = "lyrics"
STRUCTURES = ("standard", "kana", "kanji", "vocab", "grammar", MIXED, LYRICS)
# The structures where a card, not the deck, decides its modes.
CARD_LED = (MIXED, LYRICS)

# Structure -> the one app source it browses in. `standard` is a plain
# front/back pair with no app source behind it.
SOURCE_FOR_TYPE = {
    "kana":    {"kana"},
    "kanji":   {"kanji"},
    "vocab":   {"vocab"},
    "grammar": {"grammar"},
    MIXED:     {"kana", "kanji", "vocab", "grammar"},
    LYRICS:    {"kana", "kanji", "vocab", "grammar"},
}

# Structure -> the registry source its cards study under. A personal
# kanji-structure card gets kanji's modes, which is the whole point of
# giving personal cards a structure. A mixed deck's written cards are
# standard pairs; its app cards study under their own sources
# (_mode_source).
REGISTRY_SOURCE_FOR_TYPE = {
    "standard": MODE_STANDARD,
    "kana":     MODE_KANA,
    "kanji":    MODE_KANJI,
    "vocab":    MODE_VOCAB,
    "grammar":  MODE_GRAMMAR,
    MIXED:      MODE_STANDARD,
    LYRICS:     MODE_STANDARD,
}


def _allowed_sources(deck_type: str) -> set[str]:
    """App sources this structure browses in; empty for `standard`."""
    return SOURCE_FOR_TYPE.get(deck_type, set())


def _allows_custom(deck_type: str) -> bool:
    """
    Every structure accepts hand-written cards -- of its own structure.

    This used to return False for kanji/vocab/grammar, hiding "Add card"
    on exactly the decks where a personal card of that kind belongs.
    """
    return deck_type in REGISTRY_SOURCE_FOR_TYPE


def _registry_source(deck_type: str) -> str:
    """The study-mode source for a deck, falling back to `standard`."""
    return REGISTRY_SOURCE_FOR_TYPE.get(deck_type, MODE_STANDARD)


def _mode_source(deck_type: str, card_source: str) -> str:
    """The registry source ONE card of this deck studies under: the
    deck's own for every structure but mixed and lyrics, where a card
    brings its own -- an app card its source's, a written card ("custom")
    the standard pair's (plans 215, 264)."""
    if deck_type in CARD_LED:
        return MODE_STANDARD if card_source == "custom" else card_source
    return _registry_source(deck_type)


def _deck_modes(deck_type: str, held: set[str]) -> list[str]:
    """The modes a deck offers, given the card sources it holds ("custom"
    for a written card): its structure's, or, for a mixed or lyrics deck,
    every held source's in the registry's order -- the 種別 ladder of
    each, the written cards' last with standard."""
    if not held:
        return []
    if deck_type not in CARD_LED:
        return list(GRADED_ORDER_FOR_SOURCE[_registry_source(deck_type)])
    sources = {_mode_source(deck_type, s) for s in held}
    return [m for src in MODE_SOURCES if src in sources for m in GRADED_ORDER_FOR_SOURCE[src]]


# Card stage promotions worth a visual "stamp" on the frontend — same
# rule as kana.py/kanji.py/vocab.py/grammar.py's own copy.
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
    """Same shape as kanji.py/vocab.py/grammar.py's own helper — kept
    as a local copy here (rather than imported) because, unlike the
    MCQ/choice-building logic, this one has nothing source-specific in
    it and custom cards need it too (see get_deck_study_cards)."""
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


def _meaning_preview(source: str, entry: dict, lang: str) -> dict:
    """Front/kana/meaning fields for browsing + the deck card list —
    lighter than a full study-card payload (no choices, no SRS state),
    just enough to show what an entry is before/after it's added."""
    if source == "grammar":
        # The owned catalogue names this field `pattern`; the scraped
        # one said `grammar`. Both are read so a deck row written
        # before the switch still renders instead of showing a blank
        # front until the wipe clears it.
        return {"front": entry.get("pattern") or entry.get("grammar", ""),
                "kana": "", "meaning": grammar_gloss(entry, lang)}
    if source == "kana":
        # The romaji takes the meaning slot, exactly as the dictionary's
        # own catalogue does for a kana: it is the plain-language name
        # of the character, and there is nothing else to translate.
        return {"front": entry["kana"], "kana": entry["kana"], "meaning": entry["romaji"]}
    glosses = KANJI_GLOSSES if source == "kanji" else VOCAB_GLOSSES
    # A JMdict pool word (plan 148, an entry carrying its pool `seq`)
    # has no line in VOCAB_FR; get_meaning answers it from the pool's
    # own French layer (plan 215) -- see _wrap_vocab.
    meaning = get_meaning(entry, lang, glosses)
    return {"front": entry.get("kanji") or entry.get("kana", ""), "kana": entry.get("kana", ""), "meaning": meaning}


# ── A JMdict pool word in a deck (plan 148) ──────────────────
# The analyser and the dictionary offer every word the app holds a card
# for, and 212k of those are the JMdict pool beside the course
# (content/vocab_jmdict_data.py). A pool word joins a vocab deck as the
# vocab card it already is -- `vocab_jmdict_<id>`, the id the frequency
# line's JMdict tiers study it under, so one word keeps one SRS history
# -- with source "vocab" and this in the level column, which is NOT
# NULL: the pool has no JLPT level to put there. It is the row's marker
# for "not a level", never a level a builder is handed (_level_list).
POOL_LEVEL = "jmdict"


def _is_pool(raw_id: str) -> bool:
    return jmdict_db.is_pool_id(raw_id)


def _level_list(source: str, level: str, raw_id: str, entry: dict) -> list[dict]:
    """The distractor pool a linked card's builder draws wrong answers
    from: its JLPT level's deck, or, for a pool word, the pool words
    ranked beside it -- words of comparable frequency, as its own
    frequency tier would offer."""
    if source == "vocab" and _is_pool(raw_id):
        return jmdict_db.neighbours(entry)
    return SOURCES[source]["by_level"].get(level, [])


def _linked_entry(source: str, level: str | None, raw_id: str) -> dict | None:
    """
    The app entry a deck_cards row points at, or None when it no longer
    resolves — a card removed from the content since it was added.

    A JMdict pool word (plan 148) resolves by its id alone, from the
    pool's own table: it has no level for the check below to hold it
    to, and no place in card_index's import-time index, which covers
    the course.

    O(1), through study/card_index's import-time (source, raw_id) index,
    rather than the linear scan of the level's entry list this used to be
    at each of its three call sites. That scan ran once per linked card on
    every /study, /stats, /cards and /export request, against a list of up
    to 3,476 entries (N1 vocab) — so a deck of a few hundred N1 words cost
    hundreds of thousands of comparisons per request, on the study path a
    session hits repeatedly to refill its queue. The index is built once at
    import and already paid for by routes/today.py and routes/stats.py.

    The row's `level` is still checked, so this drops exactly what the scan
    dropped and no more: every raw id embeds the level that made it
    (`vocab_{level}_{kanji}_{kana}`), and the level is what the builders are
    handed as their distractor pool, so a row naming a level its id does not
    come from must not resolve.
    """
    if source == "vocab" and _is_pool(raw_id):
        return jmdict_db.entry_for_raw_id(raw_id)
    if level is None:
        return None
    entry = card_index.entry_for(source, raw_id)
    if entry is None:
        return None
    cfg = SOURCES.get(source)
    if cfg is None or cfg["to_id"](entry, level) != raw_id:
        return None
    return entry


# ── WHO MAY SEE WHAT ──────────────────────────────────────
#
# Until the library, every deck query in this file was `WHERE
# user_id = %s` and viewer == owner was a safe assumption. It no
# longer is: a FOLLOWED deck's content belongs to its author while
# the SRS progress over that content belongs to the reader. Those
# are two different user ids in the same request, and mixing them
# up is the one mistake in this feature that silently corrupts
# data rather than erroring.
#
# So the pair is resolved once, into a DeckAccess, and every helper
# takes that object rather than two loose strings — passing the
# viewer where the owner was meant should be unspellable, not
# merely discouraged.

OWNER  = "owner"   # a write: the content is the author's to change
READER = "reader"  # a read:  the author or someone following the deck
PUBLIC = "public"  # a read:  the above, or anyone at all if published

VISIBILITIES = ("private", "public")

# How long a deck the author deleted stays readable for the people who
# follow it, so they can make it theirs before it goes. Collected by
# scripts/prune_withdrawn.py.
WITHDRAWN_GRACE_DAYS = 30

# What a report can say. Closed, and deliberately coarse: a free-text
# field here would be learner-typed content on a moderation path.
REPORT_REASONS = ("spam", "offensive", "wrong", "copyright", "other")


@dataclass(frozen=True)
class DeckAccess:
    """Who owns a deck's rows, and who is reading them."""

    deck_id:     int   # COERCED — never the raw path string. See _deck_pk.
    owner_id:    str   # whose decks/custom_cards/deck_cards rows to read
    viewer_id:   str   # whose SRS state to read and write
    name:        str
    type:        str   # the structure
    description: str
    visibility:  str   # one of VISIBILITIES
    withdrawn:   bool  # the author deleted it; it lives for followers only
    role:        str   # 'owner' | 'follower' | 'visitor'

    @property
    def owned(self) -> bool:
        return self.role == "owner"


def _deck_pk(deck_id) -> int:
    """
    The path segment as the bigint `decks.id` actually is.

    Two bugs live at this seam, and coercing here closes both.

    A non-numeric id used to reach Postgres unconverted and raise out
    of the driver as a 500 rather than the 404 it plainly is — which
    also meant any literal route segment declared in the wrong order
    (see get_structures) failed loudly instead of harmlessly.

    Worse, Postgres happily casts '042' to 42, so `/api/decks/042/...`
    found the right deck while _build_pool went on building its raw
    ids — `custom_042_7` — from the *string*. That is a whole second,
    invisible SRS track for the same deck, reachable by typing a
    leading zero. Everything downstream now reads DeckAccess.deck_id,
    which is an int, so there is only one spelling of a deck again.
    """
    try:
        return int(str(deck_id).strip())
    except (TypeError, ValueError):
        raise HTTPException(status_code=404, detail="Deck not found")


def deck_access(conn, deck_id, viewer_id: str, need: str = READER) -> DeckAccess:
    """
    Resolve a deck for this viewer, or raise.

    Takes the caller's connection, the same contract _listed_cards has,
    so an endpoint that goes on to read cards does both on one.

    404, not 403, for a deck the viewer may not see at all: whether a
    private deck exists is itself the author's business. A FOLLOWER
    attempting a write is the one case that gets 403 — they can see the
    deck, so 404 would be a lie, and the UI needs to tell them to make
    it theirs first rather than that it is gone.
    """
    pk = _deck_pk(deck_id)
    with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
        cur.execute("""
            SELECT d.id, d.user_id AS owner_id, d.name, d.type,
                   d.description, d.visibility,
                   (d.withdrawn_at IS NOT NULL) AS withdrawn,
                   (s.user_id IS NOT NULL) AS followed
            FROM decks d
            LEFT JOIN deck_subscriptions s
                   ON s.deck_id = d.id AND s.user_id = %s
            WHERE d.id = %s
        """, (viewer_id, pk))
        row = cur.fetchone()

    if row is None:
        raise HTTPException(status_code=404, detail="Deck not found")

    # A withdrawn deck is one its author has already deleted: it is gone
    # for them and for the library, and exists only so the people who
    # follow it can copy it before it is collected.
    if row["owner_id"] == viewer_id and not row["withdrawn"]:
        role = "owner"
    elif row["followed"]:
        role = "follower"
    elif row["visibility"] == "public" and not row["withdrawn"]:
        role = "visitor"
    else:
        raise HTTPException(status_code=404, detail="Deck not found")

    if need == OWNER and role != "owner":
        raise HTTPException(status_code=403, detail="This deck belongs to someone else")
    if need == READER and role == "visitor":
        # Browsing the library is not studying from it; following is the
        # act that puts a deck on your shelf.
        raise HTTPException(status_code=404, detail="Deck not found")

    return DeckAccess(
        deck_id=row["id"], owner_id=row["owner_id"], viewer_id=viewer_id,
        name=row["name"], type=row["type"], description=row["description"],
        visibility=row["visibility"], withdrawn=row["withdrawn"], role=role,
    )


def resolve_deck(deck_id, viewer_id: str, need: str = READER) -> DeckAccess:
    """deck_access for the handlers that have no connection of their own."""
    conn = db_conn()
    try:
        return deck_access(conn, deck_id, viewer_id, need)
    finally:
        conn.close()


# Owned ∪ followed — the shelf, and the same definition routes/today.py
# needs when it builds the day's queue. Declared once here rather than
# written twice: the two drifting apart would mean a followed deck whose
# cards are due but which the shelf does not show, or the reverse.
VISIBLE_DECKS_CTE = """
    SELECT id AS deck_id, 'owner'::text AS role
      FROM decks WHERE user_id = %(me)s AND withdrawn_at IS NULL
    UNION ALL
    SELECT deck_id, 'follower'::text FROM deck_subscriptions WHERE user_id = %(me)s
"""


def _deck_payload(conn, access: DeckAccess) -> dict:
    """
    One deck as every screen that shows a deck wants it: the identity
    from the access object, the figures from the author's rows.

    `author` is None for your own deck — the shelf already knows whose
    that is, and the name would only be noise on it.
    """
    with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
        cur.execute("""
            SELECT
              d.created_at,
              d.published_at,
              (SELECT COUNT(*) FROM custom_cards WHERE deck_id = d.id) AS custom_count,
              (SELECT COUNT(*) FROM deck_cards
                WHERE deck_id = d.id AND user_id = d.user_id)          AS app_count,
              (SELECT COUNT(*) FROM deck_subscriptions WHERE deck_id = d.id) AS followers
            FROM decks d WHERE d.id = %s
        """, (access.deck_id,))
        row = dict(cur.fetchone())

    return {
        "id":           access.deck_id,
        "name":         access.name,
        "type":         access.type,
        "description":  access.description,
        "visibility":   access.visibility,
        "withdrawn":    access.withdrawn,
        "role":         access.role,
        "created_at":   row["created_at"],
        "published_at": row["published_at"],
        "card_count":   row["custom_count"] + row["app_count"],
        "followers":    row["followers"],
        "author":       None if access.owned
                        else usernames_for([access.owner_id]).get(access.owner_id),
    }


def _ensure_deck_schema() -> None:
    """
    Self-migrating, same pattern SRSEngine._init_db uses. This used to
    only create deck_cards, on the assumption `decks` and
    `custom_cards` already existed somewhere else in the schema — they
    didn't (UndefinedTable: relation "decks" does not exist), so the
    whole deck feature was 500ing on first request. All three tables
    are created here now, in dependency order, so decks.py is fully
    self-contained the same way srs.py is for its own tables.
    """
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("""
                CREATE TABLE IF NOT EXISTS decks (
                    id BIGSERIAL PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    name TEXT NOT NULL,
                    type TEXT NOT NULL DEFAULT 'standard',
                    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                )
            """)
            enable_rls(cur, "decks")
            cur.execute("""
                CREATE INDEX IF NOT EXISTS idx_decks_user
                ON decks(user_id)
            """)
            cur.execute("""
                CREATE TABLE IF NOT EXISTS custom_cards (
                    id BIGSERIAL PRIMARY KEY,
                    deck_id BIGINT NOT NULL REFERENCES decks(id) ON DELETE CASCADE,
                    user_id TEXT NOT NULL,
                    front TEXT NOT NULL,
                    back TEXT NOT NULL,
                    kana TEXT NOT NULL DEFAULT '',
                    hint TEXT NOT NULL DEFAULT '',
                    notes TEXT NOT NULL DEFAULT '',
                    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                )
            """)
            enable_rls(cur, "custom_cards")
            cur.execute("""
                CREATE INDEX IF NOT EXISTS idx_custom_cards_deck
                ON custom_cards(deck_id, user_id)
            """)
            # ── Personal cards gain a STRUCTURE ──
            # Additive and idempotent, not DROP/CREATE: this runs on every
            # startup, so a recreate would empty the table each time the
            # API restarts.
            #
            # front/back/kana move into `fields` keyed by the structure's
            # own names, because a kanji card's four fields do not fit
            # two columns and one column per structure would be sparse and
            # rigid. See study/structures.py.
            cur.execute("""
                ALTER TABLE custom_cards
                    ADD COLUMN IF NOT EXISTS structure TEXT NOT NULL DEFAULT 'standard',
                    ADD COLUMN IF NOT EXISTS fields JSONB NOT NULL DEFAULT '{}'::jsonb
            """)
            # Backfill any pre-structure row from the old columns, once:
            # only rows whose `fields` is still the empty default.
            cur.execute("""
                UPDATE custom_cards
                   SET fields = jsonb_build_object(
                           'front', COALESCE(front, ''),
                           'back',  COALESCE(back, ''))
                 WHERE fields = '{}'::jsonb
                   AND (front IS NOT NULL OR back IS NOT NULL)
            """)
            # `hint` was shown mid-quiz, which makes it help the learner
            # never asked for -- the thing HintBar exists to make opt-in.
            # `notes` stays as its own column: free-form, never shown
            # during a card.
            cur.execute("ALTER TABLE custom_cards DROP COLUMN IF EXISTS hint")
            for col in ("front", "back", "kana"):
                cur.execute(f"ALTER TABLE custom_cards ALTER COLUMN {col} DROP NOT NULL")
            # decks now exists before this runs (same transaction,
            # created just above), so this can safely FK to it — no
            # more "may import before decks exists" concern.
            cur.execute("""
                CREATE TABLE IF NOT EXISTS deck_cards (
                    deck_id BIGINT NOT NULL REFERENCES decks(id) ON DELETE CASCADE,
                    user_id TEXT NOT NULL,
                    source TEXT NOT NULL,
                    level TEXT NOT NULL,
                    raw_id TEXT NOT NULL,
                    added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                    PRIMARY KEY (deck_id, source, raw_id)
                )
            """)
            enable_rls(cur, "deck_cards")
            # A previous deploy created deck_cards before `decks`
            # existed, with deck_id as TEXT and no FK (see the comment
            # above _ensure_deck_schema) — CREATE TABLE IF NOT EXISTS
            # above is a no-op against that already-existing table, so
            # the stale TEXT column survives untouched and now mismatches
            # decks.id (BIGINT), breaking any join between them
            # (UndefinedFunction: operator does not exist: text = bigint).
            # This brings an existing deck_cards up to the same shape a
            # fresh one gets from the CREATE TABLE above. Safe to rerun
            # every startup: the ALTER is a no-op once the column is
            # already BIGINT, and the constraint is only added if it's
            # not already there. deck_cards was never reachable while
            # `decks` didn't exist (every endpoint that writes to it
            # checks the deck exists first), so there's no real data at
            # risk in the ::bigint cast.
            cur.execute("""
                ALTER TABLE deck_cards
                ALTER COLUMN deck_id TYPE BIGINT USING deck_id::bigint
            """)
            cur.execute("""
                DO $$
                BEGIN
                    IF NOT EXISTS (
                        SELECT 1 FROM pg_constraint WHERE conname = 'deck_cards_deck_id_fkey'
                    ) THEN
                        ALTER TABLE deck_cards
                        ADD CONSTRAINT deck_cards_deck_id_fkey
                        FOREIGN KEY (deck_id) REFERENCES decks(id) ON DELETE CASCADE;
                    END IF;
                END $$;
            """)
            cur.execute("""
                CREATE INDEX IF NOT EXISTS idx_deck_cards_deck
                ON deck_cards(deck_id, user_id)
            """)
            # ── The library: publication, and who follows what ──
            #
            # Publication is COLUMNS ON decks, not a side table: it is
            # 1:1 with a deck, has no lifetime of its own, and every
            # deck endpoint already selects from `decks` — a side table
            # would add a LEFT JOIN to all of them to answer a
            # three-field question. Additive and idempotent, like every
            # ALTER above it.
            #
            # `visibility` is 'private' | 'public' and is what the
            # AUTHOR chose. There is no CHECK constraint on purpose: the
            # enum is validated in Python against VISIBILITIES, the same
            # way DECK_TYPES is — one place to read, and a migration
            # never fights a constraint.
            #
            # `withdrawn_at` is a different question and must not be
            # folded into the same column: it is set when the author
            # DELETES a deck other learners follow. The deck then leaves
            # the author's shelf and their limits, survives only for its
            # followers (so "make it mine" still has something to copy),
            # and is collected for real by scripts/prune_withdrawn.py
            # after the grace period. Unpublishing, by contrast, changes
            # nothing for existing followers — it only delists.
            cur.execute("""
                ALTER TABLE decks
                    ADD COLUMN IF NOT EXISTS visibility   TEXT NOT NULL DEFAULT 'private',
                    ADD COLUMN IF NOT EXISTS description  TEXT NOT NULL DEFAULT '',
                    ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ,
                    ADD COLUMN IF NOT EXISTS withdrawn_at TIMESTAMPTZ
            """)
            # Partial: published decks are a small minority of the
            # table, and the library's only ordering is by publication
            # date.
            cur.execute("""
                CREATE INDEX IF NOT EXISTS idx_decks_public
                ON decks(published_at DESC) WHERE visibility = 'public'
            """)
            # A subscription is a LINK, never a copy. The deck, its
            # custom_cards and its deck_cards all stay the author's; the
            # follower's own SRS state is keyed on the same deck-scoped
            # raw id under their own user prefix (core/auth.prefixed),
            # so two followers of one deck never share progress and
            # neither shares the author's. POST /{id}/detach is what
            # turns a link into a real copy.
            cur.execute("""
                CREATE TABLE IF NOT EXISTS deck_subscriptions (
                    deck_id BIGINT NOT NULL REFERENCES decks(id) ON DELETE CASCADE,
                    user_id TEXT NOT NULL,
                    subscribed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                    PRIMARY KEY (deck_id, user_id)
                )
            """)
            enable_rls(cur, "deck_subscriptions")
            # The PK already indexes (deck_id, ...); this is the other
            # direction — "which decks does this learner follow" — asked
            # by GET /api/decks and by routes/today.py on every queue
            # build.
            cur.execute("""
                CREATE INDEX IF NOT EXISTS idx_deck_subscriptions_user
                ON deck_subscriptions(user_id)
            """)
            # When the follower last opened the deck (plan 132): the
            # library's Abonnements counts the author's cards added since.
            # NOT NULL with NOW() as the default, so a row older than the
            # column reads as seen at the deploy and reports nothing new
            # rather than every card the deck holds.
            cur.execute("""
                ALTER TABLE deck_subscriptions
                    ADD COLUMN IF NOT EXISTS seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            """)
            # Moderation is a queue, not a mechanism: a report records
            # that someone objected, and nothing is hidden automatically.
            # UNIQUE(deck_id, user_id) makes reporting idempotent —
            # tapping it twice is not two reports. `reason` is a closed
            # enum (REPORT_REASONS), never free text: a free-text field
            # here would be learner-typed content on a moderation path
            # with no way to refuse it.
            cur.execute("""
                CREATE TABLE IF NOT EXISTS deck_reports (
                    id BIGSERIAL PRIMARY KEY,
                    deck_id BIGINT NOT NULL REFERENCES decks(id) ON DELETE CASCADE,
                    user_id TEXT NOT NULL,
                    reason TEXT NOT NULL,
                    reported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                    UNIQUE (deck_id, user_id)
                )
            """)
            enable_rls(cur, "deck_reports")
        conn.commit()
    finally:
        conn.close()


_ensure_deck_schema()


# A deck's name, as the forms let it be typed (DecksScreen, the song
# sheets: maxLength 120). Bounded here too (plan 211): a client is not
# what holds a text param to a size.
DECK_NAME_MAX = 120


class DeckPayload(BaseModel):
    name: str = Field(max_length=DECK_NAME_MAX)
    # The deck's STRUCTURE, which decides what it can hold and which
    # modes it offers (see STRUCTURES). `standard` -- a plain front/back
    # pair -- is the default, being the only one that needs nothing.
    type: str = "standard"


class CardPayload(BaseModel):
    # The card's fields, keyed by its deck structure's own names (see
    # study/structures.py). front/back are still accepted so a `standard`
    # card can be posted the old way.
    fields: dict = {}
    notes:  str = ""
    front:  str | None = None
    back:   str | None = None

    def resolved(self) -> dict:
        """fields, falling back to a bare front/back post."""
        if self.fields:
            return self.fields
        return {"front": self.front or "", "back": self.back or ""}


class CardBatchPayload(BaseModel):
    # The import dialog's rows, each already in the deck's own fields
    # (components/decks/importCards.js reads the columns). One request for
    # the lot rather than one per card: an import of two hundred rows was
    # two hundred round trips, and a refused row went unreported.
    cards: list[CardPayload]


# One paste, one request. The dialog sends larger pastes in slices.
MAX_BATCH = 500


class ReviewPayload(BaseModel):
    card_id:    str = Field(max_length=CARD_ID_MAX)
    mode:       str = Field(max_length=MODE_MAX)
    quality:    int
    # Mirrors kanji.py/vocab.py/grammar.py's ReviewPayload.prev_stage
    # — sent back by the client from the card payload it was handed,
    # instead of looked up again here.
    prev_stage: str | None = None
    # How long ago the card was answered, in seconds, by the device's own
    # clock, for an answer that waited there (plan 368, core/answers.py).
    late_s: int | None = Field(default=None, ge=0, le=answers.LATE_BOUND_S)


class AppCardRef(BaseModel):
    source: str
    # None for a JMdict pool word, which has no level (plan 148); the row
    # stores POOL_LEVEL in its place. Any other card without one resolves
    # to nothing and is skipped.
    level:  str | None = None
    raw_id: str


class AddAppCardsPayload(BaseModel):
    cards: list[AppCardRef]


# One structure per deck. 'flashcard' is gone, now called 'standard' to
# match the study-mode registry's name for the same thing; 'mixed' was
# dropped and came back with a rule (see STRUCTURES).
DECK_TYPES = STRUCTURES


# ── DECK CRUD ─────────────────────────────────────────────

# A deck's counts, each read for the deck in hand on its own index
# (plan 212). They were joins against a GROUP BY over the whole of
# custom_cards, deck_cards and deck_subscriptions -- every learner's
# cards, private decks too -- which Postgres builds in full before the
# join, so the shelf and the library cost more as anyone, anywhere,
# added a card. `d` is the deck; a followed deck's app cards are its
# author's rows (a followed deck is a link, not a copy).
_CARD_COUNT = """(
    (SELECT COUNT(*) FROM custom_cards cc WHERE cc.deck_id = d.id)
  + (SELECT COUNT(*) FROM deck_cards dk WHERE dk.deck_id = d.id AND dk.user_id = d.user_id)
)"""
_FOLLOWERS = "(SELECT COUNT(*) FROM deck_subscriptions fs WHERE fs.deck_id = d.id)"


@router.get("/api/decks")
def get_decks(user_id: str = Depends(get_user_id)):
    """
    The shelf: decks this learner owns, plus every deck they follow from
    the library. `role` tells the two apart, and a followed deck carries
    its `author` so the shelf can say whose it is.

    The counts are the AUTHOR's rows in both cases — a followed deck is a
    link, not a copy, so there is only ever one set of cards to count.
    """
    conn = db_conn()
    try:
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            cur.execute(f"""
                WITH mine AS ({VISIBLE_DECKS_CTE})
                SELECT d.id, d.name, d.type, d.created_at, d.description,
                       d.visibility, d.user_id AS owner_id, m.role,
                       (d.withdrawn_at IS NOT NULL) AS withdrawn,
                       {_CARD_COUNT} AS card_count
                FROM mine m
                JOIN decks d ON d.id = m.deck_id
                ORDER BY d.created_at DESC
            """, {"me": user_id})
            decks = [dict(row) for row in cur.fetchall()]

        authors = usernames_for([d["owner_id"] for d in decks if d["role"] != "owner"])
        for d in decks:
            d["author"] = authors.get(d.pop("owner_id"))
        return {"decks": decks}
    finally:
        conn.close()


def _packed_kana(fields: dict) -> str:
    """
    A kanji card's readings, packed into the single ・-joined display
    string every other reading-showing surface in the app already reads
    (Readings/InlineReveal, DeckDetailScreen's own entry row) -- built
    from the canonical {on, kun} shape rather than stored twice.
    """
    readings = decode_readings(fields.get("readings"))
    return "・".join(readings["on"] + readings["kun"])


def _with_display(row: dict) -> dict:
    """
    Adds front/back/kana to a stored personal card, derived from its
    structure's own field names.

    Every consumer (the card list, the study builder, the CSV export)
    wants "the Japanese side and the meaning side" and none of them should
    have to know that a kanji card calls those `kanji` and `meaning` while
    a grammar card calls them `rule` and `meaning`. Derived here, once,
    rather than in each renderer.

    `fields.readings` is also normalised to its canonical {on, kun} shape
    here -- the one place a card written before that shape existed (a
    single ・-joined string) gets upgraded on the way out, so every
    consumer downstream (the edit form, the study builder) only ever
    sees the current shape. See decode_readings for how the old data is
    read without being lost.
    """
    spec = structure_for(row.get("structure", "standard"))
    fields = dict(row.get("fields") or {})
    kana = ""
    if spec.key == "kanji":
        fields["readings"] = decode_readings(fields.get("readings"))
        kana = _packed_kana(fields)
    elif spec.key == "vocab":
        kana = fields.get("reading") or ""
    return {
        **row,
        "fields": fields,
        "front": fields.get(spec.front_key, ""),
        "back":  fields.get(spec.back_key, ""),
        "kana":  kana,
    }


@router.get("/api/decks/structures")
def get_structures():
    """
    What a personal card looks like, per deck structure.

    Served rather than duplicated so the add-card form is GENERATED from
    the same definition the API validates against. The alternative --
    a hand-synced frontend copy -- is the exact shape of drift this
    project has already paid for twice (the four mode enumerations, and
    the two allowsCustomFor twins).

    Declared BEFORE every /api/decks/{deck_id} route on purpose:
    FastAPI matches in declaration order, so "structures" was being read
    as a deck id and reaching Postgres as `WHERE d.id = 'structures'`.

    Static: no deck id, no user, no query. See study/structures.py.
    """
    return {"structures": describe_structures()}


# ── THE LIBRARY ───────────────────────────────────────────
#
# Publishing a deck does not copy it anywhere. A follower gets a LINK:
# the deck, its cards and every later edit to them stay the author's,
# and what the follower owns is their own progress over that content.
# POST /{id}/detach is the one door out of that arrangement, and it
# makes a real copy.
#
# Both library routes are declared HERE, beside get_structures and
# BEFORE every /api/decks/{deck_id} route, for the reason written
# there: FastAPI matches in declaration order, so "library" would
# otherwise be read as a deck id.

LIBRARY_LIMIT = 24
LIBRARY_PREVIEW = 20
DESCRIPTION_MAX = 280

# Ordering the library offers. A dict rather than an interpolated
# parameter: this text is concatenated into SQL, so the set of things it
# can be has to be closed here rather than checked at the call site.
LIBRARY_SORTS = {
    "new":      "d.published_at DESC NULLS LAST, d.id DESC",
    "followed": "followers DESC, d.published_at DESC NULLS LAST, d.id DESC",
}


# Nobody a block stands between (plan 310): a learner who blocked
# another, or was blocked by them, finds none of the other's decks in
# the library, as the duels' _APART (study/duels.py) deals them no
# duel. Both ways, because the block says so ("you will no longer find
# each other"), and on `d`, the deck, against %(me)s.
_APART = """NOT EXISTS (
    SELECT 1 FROM pvp_blocks b
     WHERE (b.user_id = %(me)s AND b.blocked_id = d.user_id)
        OR (b.user_id = d.user_id AND b.blocked_id = %(me)s))"""


def _apart(conn, access: DeckAccess) -> bool:
    """Whether a block stands between the reader and the deck's author."""
    if access.owned:
        return False
    with conn.cursor() as cur:
        return blocked_between(cur, access.viewer_id, access.owner_id)


def _like(term: str) -> str:
    r"""`term` as a LIKE pattern, with LIKE's own punctuation neutralised.

    A learner who types "100%" is looking for a deck NAMED "100%", not
    for every deck there is. `%` and `_` are the wildcards and `\` is
    the escape, so all three are escaped before the pattern is built and
    the query names `\` as its ESCAPE character.
    """
    escaped = term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{escaped}%"


class DeckEditPayload(BaseModel):
    name: str | None = Field(default=None, max_length=DECK_NAME_MAX)
    description: str | None = None


class ReportPayload(BaseModel):
    reason: str


@router.get("/api/decks/library")
def get_library(page: int = Query(0, ge=0, le=10000),
                limit: int = Query(LIBRARY_LIMIT, ge=1, le=100),
                sort: str = "new", q: str = Query("", max_length=200), type: str | None = None,
                user_id: str = Depends(get_user_id)):
    """
    Published decks: newest or most-followed first, narrowed by a search
    term and by structure.

    Same page/limit/total/has_more envelope the dictionary uses, so the
    frontend pages it the way it already pages everything else.

    Your own decks are excluded, and so are the ones you already follow:
    both are on the shelf directly above this, and listing a deck twice
    on one screen — once as yours, once as something to discover — is
    the kind of noise a short library cannot afford.

    The narrowing happens HERE, where 教材's own shelf does it in the
    browser, and the difference is paging: that screen holds the whole
    shelf in one request, this one holds 24 rows of an open-ended list.
    Filtering client-side would search the page that happened to be
    loaded and print the whole library's tally beside the result.

    `types` is the set of structures the library actually holds, before
    either narrowing is applied — it is what the screen draws its chips
    from, so it must not change as the chips are used. A filter for a
    structure nobody has published can only ever return nothing.
    """
    order = LIBRARY_SORTS.get(sort)
    if order is None:
        raise HTTPException(status_code=400, detail="Unknown sort")
    if type is not None and type not in DECK_TYPES:
        raise HTTPException(status_code=400, detail="Unknown deck type")

    params = {"me": user_id, "limit": limit, "offset": page * limit}

    # Built from literals only — `type` is checked against DECK_TYPES
    # above and the term travels as a bound parameter — so this is safe
    # to interpolate, on the same terms as `order`.
    narrow = ""
    if type is not None:
        narrow += " AND d.type = %(type)s"
        params["type"] = type
    term = q.strip()
    if term:
        # The description is searched beside the name because a deck's
        # name is so often just a level or a lesson number, and what it
        # is actually about is in the line under it.
        narrow += (" AND (d.name ILIKE %(term)s ESCAPE '\\'"
                   " OR COALESCE(d.description, '') ILIKE %(term)s ESCAPE '\\')")
        params["term"] = _like(term)

    conn = db_conn()
    try:
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            cur.execute(f"""
                SELECT COUNT(*) AS n FROM decks d
                WHERE d.visibility = 'public' AND d.withdrawn_at IS NULL
                  AND d.user_id <> %(me)s
                  AND NOT EXISTS (
                      SELECT 1 FROM deck_subscriptions s
                      WHERE s.deck_id = d.id AND s.user_id = %(me)s
                  )
                  AND {_APART}
                  {narrow}
            """, params)
            total = cur.fetchone()["n"]

            cur.execute(f"""
                SELECT d.id, d.name, d.description, d.type, d.published_at,
                       d.user_id AS owner_id,
                       {_CARD_COUNT} AS card_count,
                       {_FOLLOWERS} AS followers,
                       (mine.user_id IS NOT NULL) AS followed
                FROM decks d
                LEFT JOIN deck_subscriptions mine
                       ON mine.deck_id = d.id AND mine.user_id = %(me)s
                WHERE d.visibility = 'public' AND d.withdrawn_at IS NULL
                  AND d.user_id <> %(me)s
                  AND mine.user_id IS NULL
                  AND {_APART}
                  {narrow}
                ORDER BY {order}
                LIMIT %(limit)s OFFSET %(offset)s
            """, params)
            rows = [dict(r) for r in cur.fetchall()]

            cur.execute(f"""
                SELECT DISTINCT d.type FROM decks d
                WHERE d.visibility = 'public' AND d.withdrawn_at IS NULL
                  AND d.user_id <> %(me)s
                  AND NOT EXISTS (
                      SELECT 1 FROM deck_subscriptions s
                      WHERE s.deck_id = d.id AND s.user_id = %(me)s
                  )
                  AND {_APART}
            """, {"me": user_id})
            present = {r["type"] for r in cur.fetchall()}
    finally:
        conn.close()

    authors = usernames_for([r["owner_id"] for r in rows])
    for r in rows:
        r["author"] = authors.get(r.pop("owner_id"))

    return {
        "results":  rows,
        "total":    total,
        "page":     page,
        "limit":    limit,
        "has_more": page * limit + limit < total,
        # In STRUCTURES' declared order rather than whatever the
        # DISTINCT happened to scan, so the same library always answers
        # the same way. Which order the CHIPS are drawn in is the
        # screen's own business (components/decks/deckTypes.js): this
        # says which structures exist, not how to arrange them.
        "types":    [t for t in DECK_TYPES if t in present],
    }


# How many weeks of new followers a publication's line draws.
PUBLISHED_WEEKS = 8


@router.get("/api/decks/library/home")
def get_library_home(user_id: str = Depends(get_user_id)):
    """
    The library's three sections beside its list (plan 132).

    `featured` — À la une: of the decks the list itself would show you
    (published, not yours, not followed), the one that gained the most
    followers over the last seven days, then the most followed, then the
    newest. A rule rather than a pick, so nobody curates it and it moves
    as learners follow; None when the library holds nothing for you.

    `following` — the decks you follow, each with `new_cards`: the
    author's cards added since you last opened it (`seen_at`, stamped by
    GET /api/decks/{id}), and `updated_at`, its newest card's date.

    `published` — your public decks with their followers, and `weeks`:
    new followers per week over the last PUBLISHED_WEEKS, oldest first.

    Declared before /api/decks/library/{deck_id}, which would otherwise
    read "home" as a deck id.
    """
    conn = db_conn()
    try:
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            cur.execute(f"""
                SELECT d.id, d.name, d.description, d.type, d.published_at,
                       d.user_id AS owner_id,
                       {_CARD_COUNT} AS card_count,
                       f.followers
                FROM decks d
                CROSS JOIN LATERAL (
                    SELECT COUNT(*) AS followers,
                           COUNT(*) FILTER (
                               WHERE subscribed_at > NOW() - INTERVAL '7 days') AS lately
                    FROM deck_subscriptions fs WHERE fs.deck_id = d.id
                ) f
                WHERE d.visibility = 'public' AND d.withdrawn_at IS NULL
                  AND d.user_id <> %(me)s
                  AND NOT EXISTS (
                      SELECT 1 FROM deck_subscriptions s
                      WHERE s.deck_id = d.id AND s.user_id = %(me)s
                  )
                  AND {_APART}
                ORDER BY f.lately DESC, f.followers DESC,
                         d.published_at DESC NULLS LAST, d.id DESC
                LIMIT 1
            """, {"me": user_id})
            row = cur.fetchone()
            featured = dict(row) if row else None

            # A block ends the follows between the two (study/duel_friends.
            # block); _APART here keeps out one a block made before it did.
            cur.execute(f"""
                SELECT d.id, d.name, d.type, d.user_id AS owner_id,
                       (d.withdrawn_at IS NOT NULL) AS withdrawn,
                       (SELECT COUNT(*) FROM custom_cards cc WHERE cc.deck_id = d.id)
                     + (SELECT COUNT(*) FROM deck_cards dk
                         WHERE dk.deck_id = d.id AND dk.user_id = d.user_id) AS card_count,
                       (SELECT COUNT(*) FROM custom_cards cc
                         WHERE cc.deck_id = d.id AND cc.created_at > s.seen_at)
                     + (SELECT COUNT(*) FROM deck_cards dk
                         WHERE dk.deck_id = d.id AND dk.user_id = d.user_id
                           AND dk.added_at > s.seen_at) AS new_cards,
                       GREATEST(
                         (SELECT MAX(cc.created_at) FROM custom_cards cc WHERE cc.deck_id = d.id),
                         (SELECT MAX(dk.added_at) FROM deck_cards dk
                           WHERE dk.deck_id = d.id AND dk.user_id = d.user_id)
                       ) AS updated_at
                FROM deck_subscriptions s
                JOIN decks d ON d.id = s.deck_id
                WHERE s.user_id = %(me)s
                  AND {_APART}
                ORDER BY new_cards DESC, updated_at DESC NULLS LAST, d.id DESC
            """, {"me": user_id})
            following = [dict(r) for r in cur.fetchall()]

            cur.execute("""
                SELECT d.id, d.name, d.type, d.published_at,
                       (SELECT COUNT(*) FROM custom_cards cc WHERE cc.deck_id = d.id)
                     + (SELECT COUNT(*) FROM deck_cards dk
                         WHERE dk.deck_id = d.id AND dk.user_id = d.user_id) AS card_count,
                       (SELECT COUNT(*) FROM deck_subscriptions s
                         WHERE s.deck_id = d.id) AS followers,
                       ARRAY(
                         SELECT COUNT(s.deck_id)
                         FROM generate_series(%(weeks)s - 1, 0, -1) AS w(n)
                         LEFT JOIN deck_subscriptions s
                           ON s.deck_id = d.id
                          AND s.subscribed_at >  NOW() - (w.n + 1) * INTERVAL '7 days'
                          AND s.subscribed_at <= NOW() - w.n * INTERVAL '7 days'
                         GROUP BY w.n ORDER BY w.n DESC
                       ) AS weeks
                FROM decks d
                WHERE d.user_id = %(me)s AND d.visibility = 'public'
                  AND d.withdrawn_at IS NULL
                ORDER BY followers DESC, d.published_at DESC NULLS LAST, d.id DESC
            """, {"me": user_id, "weeks": PUBLISHED_WEEKS})
            published = [dict(r) for r in cur.fetchall()]
    finally:
        conn.close()

    authors = usernames_for(
        ([featured["owner_id"]] if featured else []) + [r["owner_id"] for r in following])
    if featured:
        featured["author"] = authors.get(featured.pop("owner_id"))
    for r in following:
        r["author"] = authors.get(r.pop("owner_id"))
    return {"featured": featured, "following": following, "published": published}


@router.get("/api/decks/library/{deck_id}")
def get_library_deck(deck_id: str, lang: str = "fr", user_id: str = Depends(get_user_id)):
    """
    One published deck, with enough of its cards to judge it by.

    PUBLIC: this is the page you read BEFORE deciding to follow, so it
    answers to anyone while the deck is published — and goes on
    answering to the people already following it once it is not.
    """
    conn = db_conn()
    try:
        access = deck_access(conn, deck_id, user_id, need=PUBLIC)
        if _apart(conn, access):
            raise HTTPException(status_code=404, detail="Deck not found")
        payload = _deck_payload(conn, access)
        payload["followed"] = access.role == "follower"
        # Sliced from the same listing the deck screen uses rather than
        # a second query shaped differently: a preview that disagreed
        # with the deck you then followed would be the worst kind of
        # wrong.
        payload["preview"] = _listed_cards(conn, access, lang)[:LIBRARY_PREVIEW]
        return payload
    finally:
        conn.close()


# ── What the library refuses (plan 310) ──────────────────────
#
# Guideline 1.2's filter, in front of the report queue: a deck's name,
# its description and its written cards are read by
# core/content_filter.py before another learner can read them. That is
# when the deck is published, and any write to a deck another learner
# already reads (published, or followed since: a deck taken back out of
# the library is still read by its followers). A private deck is the
# learner's own notebook and is never read. The refusal is a code the
# screens map to their own words, with the field it was found in and,
# for a card, its id; never what in it.

def _refuse(field: str, **extra) -> None:
    raise HTTPException(status_code=422, detail={
        "code": content_filter.REFUSED, "message": content_filter.REFUSED,
        "field": field, **extra,
    })


def _read_by_others(cur, access: DeckAccess) -> bool:
    """Whether another learner reads this deck's text now."""
    if access.visibility == "public":
        return True
    cur.execute("SELECT 1 FROM deck_subscriptions WHERE deck_id = %s LIMIT 1",
                (access.deck_id,))
    return cur.fetchone() is not None


def _check_deck_text(cur, access: DeckAccess) -> None:
    """The deck's name and description, then every written card in its
    order, on a RealDictCursor: the first refused is the one named."""
    if content_filter.refused(access.name, name=True):
        _refuse("name")
    if content_filter.refused(access.description, name=True):
        _refuse("description")
    cur.execute("SELECT id, fields, notes FROM custom_cards WHERE deck_id = %s ORDER BY id",
                (access.deck_id,))
    for row in cur.fetchall():
        if content_filter.card_refused(row["fields"], row["notes"]):
            _refuse("card", card_id=row["id"])


@router.patch("/api/decks/{deck_id}")
def edit_deck(deck_id: str, payload: DeckEditPayload,
              user_id: str = Depends(get_user_id)):
    """
    Rename a deck, or write the description the library shows.

    A deck could not be renamed at all before the library — it was
    create-and-delete — which was survivable while a deck name was
    private and is not once other people read it.
    """
    access = resolve_deck(deck_id, user_id, need=OWNER)

    sets, params = [], []
    name = description = None
    if payload.name is not None:
        name = payload.name.strip()
        if not name:
            raise HTTPException(status_code=400, detail="A deck needs a name")
        sets.append("name = %s")
        params.append(name)
    if payload.description is not None:
        description = payload.description.strip()[:DESCRIPTION_MAX]
        sets.append("description = %s")
        params.append(description)
    if not sets:
        raise HTTPException(status_code=400, detail="Nothing to change")

    conn = db_conn()
    try:
        with conn.cursor() as cur:
            # Renaming a deck others read is posting it again (plan 310).
            if _read_by_others(cur, access):
                if content_filter.refused(name, name=True):
                    _refuse("name")
                if content_filter.refused(description, name=True):
                    _refuse("description")
            cur.execute(
                f"UPDATE decks SET {', '.join(sets)} WHERE id = %s AND user_id = %s",
                (*params, access.deck_id, access.owner_id),
            )
        conn.commit()
        return _deck_payload(conn, deck_access(conn, deck_id, user_id, need=PUBLIC))
    finally:
        conn.close()


@router.post("/api/decks/{deck_id}/publish")
def publish_deck(deck_id: str, user_id: str = Depends(get_user_id)):
    """
    Put a deck in the library.

    An empty deck is refused: it costs every browser of the library a
    tap to find out there is nothing in it, and the author loses
    nothing by publishing once they have written a card.
    """
    conn = db_conn()
    try:
        access = deck_access(conn, deck_id, user_id, need=OWNER)
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            cur.execute("""
                SELECT (SELECT COUNT(*) FROM custom_cards WHERE deck_id = %(d)s)
                     + (SELECT COUNT(*) FROM deck_cards
                         WHERE deck_id = %(d)s AND user_id = %(o)s) AS n
            """, {"d": access.deck_id, "o": access.owner_id})
            if cur.fetchone()["n"] == 0:
                raise HTTPException(status_code=400,
                                    detail="An empty deck cannot be published")
            # The filter reads the whole deck at the door (plan 310).
            _check_deck_text(cur, access)
            # published_at is set once and kept: it is the library's
            # ordering, and re-publishing a deck should not jump it back
            # to the top of the shelf.
            cur.execute("""
                UPDATE decks
                   SET visibility = 'public',
                       published_at = COALESCE(published_at, NOW())
                 WHERE id = %s AND user_id = %s
            """, (access.deck_id, access.owner_id))
        conn.commit()
        return _deck_payload(conn, deck_access(conn, deck_id, user_id, need=PUBLIC))
    finally:
        conn.close()


@router.delete("/api/decks/{deck_id}/publish")
def unpublish_deck(deck_id: str, user_id: str = Depends(get_user_id)):
    """
    Take a deck back out of the library.

    This DELISTS and nothing more: people already following it keep
    their link and notice nothing. Removing it from under them is what
    deleting the deck does, and that has its own warning and its own
    grace period — see delete_deck.
    """
    conn = db_conn()
    try:
        access = deck_access(conn, deck_id, user_id, need=OWNER)
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            cur.execute("UPDATE decks SET visibility = 'private' WHERE id = %s AND user_id = %s",
                        (access.deck_id, access.owner_id))
            cur.execute("SELECT COUNT(*) AS n FROM deck_subscriptions WHERE deck_id = %s",
                        (access.deck_id,))
            followers = cur.fetchone()["n"]
        conn.commit()
        return {"ok": True, "followers": followers}
    finally:
        conn.close()


@router.post("/api/decks/{deck_id}/subscribe")
def follow_deck(deck_id: str, user_id: str = Depends(get_user_id)):
    """Follow a published deck: it joins the shelf and the daily queue."""
    conn = db_conn()
    try:
        access = deck_access(conn, deck_id, user_id, need=PUBLIC)
        if access.owned:
            # Not 400: following your own deck is not a malformed
            # request, it is one the shelf would answer by listing the
            # deck twice.
            raise HTTPException(status_code=409, detail="This deck is already yours")
        if access.role == "follower":
            return {"ok": True, "followed": True}
        if access.visibility != "public" or access.withdrawn or _apart(conn, access):
            raise HTTPException(status_code=404, detail="Deck not found")
        with conn.cursor() as cur:
            cur.execute("""
                INSERT INTO deck_subscriptions (deck_id, user_id) VALUES (%s, %s)
                ON CONFLICT (deck_id, user_id) DO NOTHING
            """, (access.deck_id, user_id))
        conn.commit()
        return {"ok": True, "followed": True}
    finally:
        conn.close()


@router.delete("/api/decks/{deck_id}/subscribe")
def unfollow_deck(deck_id: str, user_id: str = Depends(get_user_id)):
    """
    Stop following a deck.

    The scheduler rows are KEPT on purpose. They are this learner's own
    work, they are keyed on a raw id nothing else can collide with, and
    following the deck again restores every one of them — which is the
    kinder answer to a mis-tap than starting the deck over. They are
    unreachable meanwhile: the daily queue only lists cards of decks on
    the shelf (routes/today.py), so nothing counts them as due.
    """
    conn = db_conn()
    try:
        access = deck_access(conn, deck_id, user_id)
        if access.owned:
            raise HTTPException(status_code=409, detail="This deck is your own")
        with conn.cursor() as cur:
            cur.execute("DELETE FROM deck_subscriptions WHERE deck_id = %s AND user_id = %s",
                        (access.deck_id, user_id))
        conn.commit()
        return {"ok": True, "followed": False}
    finally:
        conn.close()


@router.post("/api/decks/{deck_id}/report")
def report_deck(deck_id: str, payload: ReportPayload,
                user_id: str = Depends(get_user_id)):
    """
    Flag a published deck.

    Nothing is hidden automatically and nothing is counted toward a
    threshold: the row is a queue for a person to read. Reporting twice
    is one report — the UNIQUE makes that structural rather than a rule
    the client has to remember. A learner's first report of a deck rings
    the owner's bell (core/bell.py, plan 278); a changed reason does not.
    """
    if payload.reason not in REPORT_REASONS:
        raise HTTPException(status_code=400, detail="Unknown reason")
    conn = db_conn()
    try:
        access = deck_access(conn, deck_id, user_id, need=PUBLIC)
        if access.owned:
            raise HTTPException(status_code=400, detail="This deck is your own")
        with conn.cursor() as cur:
            cur.execute("""
                INSERT INTO deck_reports (deck_id, user_id, reason) VALUES (%s, %s, %s)
                ON CONFLICT (deck_id, user_id)
                DO UPDATE SET reason = EXCLUDED.reason, reported_at = NOW()
                RETURNING (xmax = 0)
            """, (access.deck_id, user_id, payload.reason))
            (first,) = cur.fetchone()
            cur.execute("SELECT count(*) FROM deck_reports WHERE deck_id = %s", (access.deck_id,))
            (reports,) = cur.fetchone()
        conn.commit()
        if first:
            bell.ring(bell.deck_post(deck_id=access.deck_id, reason=payload.reason, reports=reports))
        return {"ok": True}
    finally:
        conn.close()


@router.post("/api/decks/{deck_id}/detach")
def detach_deck(deck_id: str, user_id: str = Depends(get_user_id)):
    """
    "Make it mine" — turn a followed deck into a private copy.

    The copy carries the learner's PROGRESS, not just the cards. A
    personal card's raw id embeds its deck (`custom_{deck}_{card}`), so
    copying the rows alone would silently reset every card in the deck
    to new; the scheduler rows are re-keyed to the new ids here instead.

    Three things are deliberately not done:

    * review_log is NOT copied. Lifetime XP, the level and the streak
      are all SUM/COUNT over it, so a copy would pay the learner twice
      for one history. The old rows stay where they are — they still
      carry this learner's own prefix, so nothing about their totals
      moves — and only the SCHEDULER moves to the new ids.
    * card_first_review IS copied, and it is the non-obvious one:
      get_new_items_today takes MIN over review_log ∪ card_first_review
      per card, so without it every copied card counts as met today and
      spends a slot of the day's new-card pace on a card seen months
      ago.
    * None of it goes through srs.*. core/db and srs/storage are
      separate pools with separate transactions, so a call into the
      engine here would commit half this work independently; a crash
      between the halves would leave a deck with no progress, or
      progress with no deck.
    """
    conn = db_conn()
    try:
        access = deck_access(conn, deck_id, user_id)
        if access.owned:
            raise HTTPException(status_code=400, detail="This deck is already yours")

        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            # The lock, and the double-tap guard: the second caller
            # blocks here and then finds no subscription at all.
            cur.execute("""
                SELECT 1 FROM deck_subscriptions
                WHERE deck_id = %s AND user_id = %s FOR UPDATE
            """, (access.deck_id, user_id))
            if cur.fetchone() is None:
                raise HTTPException(status_code=404, detail="Deck not found")

            cur.execute("""
                SELECT (SELECT COUNT(*) FROM custom_cards
                         WHERE deck_id = %(d)s AND user_id = %(o)s)
                     + (SELECT COUNT(*) FROM deck_cards
                         WHERE deck_id = %(d)s AND user_id = %(o)s) AS n
            """, {"d": access.deck_id, "o": access.owner_id})
            # Read before the limit checks, not after: they run their
            # own queries on this same cursor and would consume the
            # result set out from under the fetch.
            incoming = cur.fetchone()["n"]
            # Both limits BEFORE the first insert, against the whole
            # batch: a free learner detaching a 400-card deck should be
            # refused cleanly, not land half a deck. (The CSV import is
            # per-row on purpose; this is not a file being salvaged.)
            credits.check_deck_limit(cur, user_id)
            credits.check_card_limit(cur, user_id, adding=incoming)

            cur.execute("""
                INSERT INTO decks (user_id, name, type, description)
                SELECT %s, d.name, d.type, d.description FROM decks d WHERE d.id = %s
                RETURNING id
            """, (user_id, access.deck_id))
            new_deck = cur.fetchone()["id"]

            # INSERT..SELECT..RETURNING cannot return a column of its
            # source, so the new ids are drawn from the sequence first
            # and the map read back out of the same CTE. AS MATERIALIZED
            # is load-bearing: it is what guarantees nextval runs once
            # per row and that the insert and the final SELECT see the
            # same values. `ins` is unreferenced by the outer query and
            # runs anyway — a data-modifying CTE always does.
            cur.execute("""
                WITH src AS MATERIALIZED (
                    SELECT id AS old_id, structure, fields, notes, created_at,
                           nextval(pg_get_serial_sequence('custom_cards', 'id')) AS new_id
                    FROM custom_cards
                    WHERE deck_id = %(src)s AND user_id = %(owner)s
                ),
                ins AS (
                    INSERT INTO custom_cards
                        (id, deck_id, user_id, structure, fields, notes, created_at)
                    SELECT new_id, %(new_deck)s, %(me)s, structure, fields, notes, created_at
                    FROM src
                )
                SELECT old_id, new_id FROM src
            """, {"src": access.deck_id, "owner": access.owner_id,
                  "new_deck": new_deck, "me": user_id})
            pairs = [(r["old_id"], r["new_id"]) for r in cur.fetchall()]

            # App-sourced links need no remap at all: their raw ids are
            # the app's own, so the progress is already shared and stays
            # exactly where it is.
            cur.execute("""
                INSERT INTO deck_cards (deck_id, user_id, source, level, raw_id, added_at)
                SELECT %s, %s, source, level, raw_id, added_at
                FROM deck_cards WHERE deck_id = %s AND user_id = %s
                ON CONFLICT (deck_id, source, raw_id) DO NOTHING
            """, (new_deck, user_id, access.deck_id, access.owner_id))

            if pairs:
                old_ids = [f"{user_id}:custom_{access.deck_id}_{o}" for o, _ in pairs]
                new_ids = [f"{user_id}:custom_{new_deck}_{n}" for _, n in pairs]
                ids = {"old": old_ids, "new": new_ids}

                # card_modes FKs to cards(id), so the registry first.
                cur.execute("""
                    INSERT INTO cards (id) SELECT x FROM unnest(%(new)s::text[]) AS t(x)
                    ON CONFLICT (id) DO NOTHING
                """, ids)
                cur.execute("""
                    WITH m AS (
                        SELECT * FROM unnest(%(old)s::text[], %(new)s::text[])
                        AS t(old_id, new_id)
                    )
                    INSERT INTO card_modes
                        (card_id, mode, difficulty, stability, interval_days,
                         repetitions, lapses, learning_step, is_learning,
                         next_review, total_reviews, correct_reviews, last_quality)
                    SELECT m.new_id, cm.mode, cm.difficulty, cm.stability, cm.interval_days,
                           cm.repetitions, cm.lapses, cm.learning_step, cm.is_learning,
                           cm.next_review, cm.total_reviews, cm.correct_reviews, cm.last_quality
                    FROM card_modes cm JOIN m ON m.old_id = cm.card_id
                    ON CONFLICT (card_id, mode) DO NOTHING
                """, ids)
                cur.execute("""
                    WITH m AS (
                        SELECT * FROM unnest(%(old)s::text[], %(new)s::text[])
                        AS t(old_id, new_id)
                    ),
                    firsts AS (
                        SELECT m.new_id, e.mode, MIN(e.at) AS first_at
                        FROM m JOIN (
                            SELECT card_id, mode, reviewed_at AS at FROM review_log
                             WHERE card_id = ANY(%(old)s::text[])
                            UNION ALL
                            SELECT card_id, mode, first_at AS at FROM card_first_review
                             WHERE card_id = ANY(%(old)s::text[])
                        ) e ON e.card_id = m.old_id
                        GROUP BY m.new_id, e.mode
                    )
                    INSERT INTO card_first_review (card_id, mode, first_at)
                    SELECT new_id, mode, first_at FROM firsts
                    ON CONFLICT (card_id, mode)
                    DO UPDATE SET first_at = LEAST(card_first_review.first_at,
                                                   EXCLUDED.first_at)
                """, ids)

                # Retire the old ids. review_log rows under them stay:
                # they are the learner's real history and their XP, and
                # they name a card no deck resolves — already true of
                # every card delete_card has ever removed.
                cur.execute("DELETE FROM card_modes WHERE card_id = ANY(%(old)s::text[])", ids)
                cur.execute("DELETE FROM card_first_review WHERE card_id = ANY(%(old)s::text[])", ids)
                cur.execute("DELETE FROM cards WHERE id = ANY(%(old)s::text[])", ids)

            cur.execute("DELETE FROM deck_subscriptions WHERE deck_id = %s AND user_id = %s",
                        (access.deck_id, user_id))
        conn.commit()
        return _deck_payload(conn, deck_access(conn, new_deck, user_id, need=OWNER))
    finally:
        conn.close()


@router.get("/api/decks/{deck_id}")
def get_deck(deck_id: str, user_id: str = Depends(get_user_id)):
    """
    Single-deck lookup — mainly so DeckDetailScreen/StudyScreen can
    reliably know a deck's `type` (needed now that type actually
    restricts what can be added to it — see SOURCE_FOR_TYPE) even when
    they're opened without the router `state` that normally carries
    the deck object (a page refresh, a direct link, ...), instead of
    silently falling back to "no restriction" in that case.

    PUBLIC, not READER: this is also the pre-follow preview, so a
    published deck answers to anyone. `role` is what the screen reads to
    decide whether to offer editing, following, or neither.
    """
    conn = db_conn()
    try:
        access = deck_access(conn, deck_id, user_id, need=PUBLIC)
        payload = _deck_payload(conn, access)
        if access.role == "follower":
            # A follower opening the deck has seen what the author added
            # (plan 132): the library's Abonnements counts from here.
            with conn.cursor() as cur:
                cur.execute("""
                    UPDATE deck_subscriptions SET seen_at = NOW()
                    WHERE deck_id = %s AND user_id = %s
                """, (access.deck_id, user_id))
            conn.commit()
        return payload
    finally:
        conn.close()


@router.post("/api/decks")
def create_deck(payload: DeckPayload, user_id: str = Depends(get_user_id)):
    if payload.type not in DECK_TYPES:
        raise HTTPException(status_code=400, detail="Invalid deck type")
    # As a rename does: a name of spaces is no name.
    name = payload.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="A deck needs a name")
    conn = db_conn()
    try:
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            # FREE_DECKS / PASS_DECKS (plan 069); a no-op until enforcement.
            credits.check_deck_limit(cur, user_id)
            cur.execute("""
                INSERT INTO decks (user_id, name, type)
                VALUES (%s, %s, %s)
                RETURNING id, name, type, created_at
            """, (user_id, name, payload.type))
            deck = dict(cur.fetchone())
        conn.commit()
        deck["card_count"] = 0
        return deck
    finally:
        conn.close()


@router.delete("/api/decks/{deck_id}")
def delete_deck(deck_id: str, user_id: str = Depends(get_user_id)):
    """
    Delete a deck — unless other learners follow it, in which case it is
    WITHDRAWN instead.

    Withdrawing is the "warn, then vanish" half of the library contract.
    The deck leaves the author's shelf and their limits immediately and
    their own progress on it is deleted, exactly as a delete would; what
    survives is the content, so the people following it can still read
    the warning and make it theirs before it goes.
    scripts/prune_withdrawn.py collects it for real after
    WITHDRAWN_GRACE_DAYS.

    The one path that does not get this courtesy is account deletion
    (routes/account.py), which erases everything at once on purpose —
    the deck holds the author's own typed text, and ADR 0010's "delete
    means delete" outranks a follower's convenience.
    """
    conn = db_conn()
    try:
        access = deck_access(conn, deck_id, user_id, need=OWNER)
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            cur.execute("SELECT id FROM custom_cards WHERE deck_id = %s AND user_id = %s",
                        (access.deck_id, access.owner_id))
            custom_keys = [f"{user_id}:custom_{access.deck_id}_{row['id']}"
                           for row in cur.fetchall()]
            # Read the followers BEFORE anything is deleted:
            # deck_subscriptions FKs to decks ON DELETE CASCADE, so after
            # the DELETE below there is nobody left to ask.
            cur.execute("SELECT user_id FROM deck_subscriptions WHERE deck_id = %s",
                        (access.deck_id,))
            followers = [row["user_id"] for row in cur.fetchall()]

        if followers:
            with conn.cursor() as cur:
                cur.execute("""
                    UPDATE decks SET visibility = 'private', withdrawn_at = NOW()
                    WHERE id = %s AND user_id = %s
                """, (access.deck_id, access.owner_id))
            conn.commit()
            srs.delete_cards(custom_keys)
            return {"ok": True, "withdrawn": True, "followers": len(followers)}

        with conn.cursor() as cur:
            cur.execute(
                "DELETE FROM decks WHERE id = %s AND user_id = %s",
                (access.deck_id, access.owner_id)
            )
            if cur.rowcount == 0:
                raise HTTPException(status_code=404, detail="Deck not found")
            # custom_cards and deck_cards both FK to decks(id) ON DELETE
            # CASCADE now, so this DELETE already removed them — the
            # explicit deck_cards delete below is just a harmless no-op
            # safety net (kept in case that FK is ever loosened). Their
            # SRS *progress*, however, is handled separately on purpose:
            # custom cards are deck-scoped, so their srs state is
            # deleted below via custom_keys; app-sourced cards
            # (kanji/vocab/grammar) are NOT deck-scoped (see SOURCES /
            # _build_pool), so deleting this deck must never touch
            # their SRS state — that's shared with the Kanji/Vocab/
            # Grammar screens and any other deck referencing the same
            # card.
            cur.execute("DELETE FROM deck_cards WHERE deck_id = %s AND user_id = %s",
                        (access.deck_id, access.owner_id))
        conn.commit()
        srs.delete_cards(custom_keys)
        return {"ok": True, "withdrawn": False}
    finally:
        conn.close()


# ── CARD CRUD (custom cards) ──────────────────────────────

def _srs_keys_for_readers(conn, deck_id: int, owner_id: str, card_ids) -> list[str]:
    """
    Every learner's SRS key for these personal cards — the author's and
    each follower's.

    A personal card's raw id is deck-scoped but not owner-scoped
    (`custom_{deck}_{card}`), so one card has as many SRS keys as there
    are people reading the deck. Deleting the card must retire all of
    them; deleting only the author's is what leaves followers with rows
    that no deck will ever resolve again.

    Call this BEFORE the delete when the deck row itself is going:
    deck_subscriptions cascades with it, and afterwards there is nobody
    left to ask.
    """
    with conn.cursor() as cur:
        cur.execute("SELECT user_id FROM deck_subscriptions WHERE deck_id = %s", (deck_id,))
        readers = [owner_id] + [row[0] for row in cur.fetchall()]
    return [f"{uid}:custom_{deck_id}_{cid}" for uid in readers for cid in card_ids]


def _listed_cards(conn, access: DeckAccess, lang: str = "fr") -> list[dict]:
    """
    Every card in a deck, custom and app-linked alike, normalised to the
    same front/back/kana shape and in one stable order (custom by
    creation, then linked by when they were added).

    Extracted from get_cards so the CSV export can be *the same list*
    rather than a second derivation of it. That mattered: `_with_display`
    already knows a kanji card's Japanese side is called `kanji` and a
    grammar card's is `rule`, and app-linked cards get their front/back
    from `_meaning_preview` instead — three sources of "the Japanese side
    and the meaning side" that an exporter re-deriving them would have to
    copy and then keep in step. It takes the caller's connection so the
    listing and the access check the caller has already done share one.

    It takes a DeckAccess rather than a deck id and a user id because
    the user id it wants is the deck's OWNER — a followed deck's cards
    are the author's rows — while almost every other user id in this
    file is the viewer. Two strings would let those be swapped silently;
    the object cannot be.
    """
    with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
        cur.execute("""
            SELECT id, structure, fields, notes, created_at
            FROM custom_cards
            WHERE deck_id = %s AND user_id = %s
            ORDER BY created_at ASC
        """, (access.deck_id, access.owner_id))
        custom = [_with_display(dict(row)) for row in cur.fetchall()]
        cur.execute("""
            SELECT source, level, raw_id, added_at
            FROM deck_cards
            WHERE deck_id = %s AND user_id = %s
            ORDER BY added_at ASC
        """, (access.deck_id, access.owner_id))
        app_links = [dict(row) for row in cur.fetchall()]
    cards = [{"origin": "custom", **c} for c in custom]

    for link in app_links:
        entry = _linked_entry(link["source"], link["level"], link["raw_id"])
        if entry is None:
            continue
        fields = _meaning_preview(link["source"], entry, lang)
        cards.append({
            "origin": "app", "source": link["source"],
            # A pool word's row stores POOL_LEVEL, which is not a level:
            # it is served as none, and the screen draws no badge for it.
            "level": None if _is_pool(link["raw_id"]) else link["level"],
            "raw_id": link["raw_id"], "added_at": link["added_at"],
            "front": fields["front"], "back": fields["meaning"], "kana": fields["kana"],
        })

    return cards


@router.get("/api/decks/{deck_id}/cards")
def get_cards(deck_id: str, lang: str = "fr", user_id: str = Depends(get_user_id)):
    """Combined listing for DeckDetailScreen: the user's own custom
    cards plus every app-sourced card (kanji/vocab/grammar) that's
    been added via /browse + /cards/app, tagged with `origin` so the
    frontend can tell an editable custom card apart from a linked one
    (which has no front/back to edit — just a remove action).

    READER: a followed deck lists the author's cards, and the screen
    reads `role` from GET /api/decks/{id} to know they are not editable.
    """
    conn = db_conn()
    try:
        access = deck_access(conn, deck_id, user_id)
        cards = _listed_cards(conn, access, lang)
    finally:
        conn.close()
    return {"cards": _with_states(cards, access, user_id)}


# A card's standing on its deck's page (plan 154): due if any of the
# deck's modes wants it now, else the furthest stage it has reached in
# any of them -- the merge card_lookup.card_stats makes for the
# dictionary. The four partition the deck, which is what the page's
# figures count.
_CARD_STATE = {"not_started": "new", "new": "new", "learning": "learning", "mastered": "mastered"}


def _with_states(cards: list[dict], access: DeckAccess, viewer_id: str) -> list[dict]:
    """Set `state` -- due, new, learning or mastered -- on each listed
    card, for the VIEWER: a follower's schedule is their own, under the
    ids _build_pool studies the cards by. Each card is read in its own
    modes, which in a mixed deck are its source's (_mode_source)."""
    groups: dict[str, list[tuple[dict, str]]] = {}
    for card in cards:
        custom = card["origin"] == "custom"
        raw_id = f"custom_{access.deck_id}_{card['id']}" if custom else card["raw_id"]
        source = _mode_source(access.type, "custom" if custom else card["source"])
        groups.setdefault(source, []).append((card, raw_id))
    for source, members in groups.items():
        modes = GRADED_ORDER_FOR_SOURCE[source]
        states = srs.get_states_for(prefixed([raw_id for _, raw_id in members], viewer_id), modes)
        for card, raw_id in members:
            stats = card_stats(states, viewer_id, raw_id, modes)
            card["state"] = "due" if stats["due"] else _CARD_STATE.get(stats["status"], "new")
    return cards


@router.post("/api/decks/{deck_id}/cards")
def add_card(deck_id: str, payload: CardPayload, user_id: str = Depends(get_user_id)):
    conn = db_conn()
    try:
        access = deck_access(conn, deck_id, user_id, need=OWNER)
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            if not _allows_custom(access.type):
                raise HTTPException(status_code=400, detail="This deck does not accept written cards")
            # The card takes the DECK's structure -- a deck holds one
            # shape, so there is nothing for the caller to choose and
            # nothing to disagree about.
            structure = access.type if access.type in STRUCTURE_KEYS else "standard"
            fields = normalise_fields(structure, payload.resolved())
            missing = missing_required(structure, fields)
            if missing:
                raise HTTPException(
                    status_code=400,
                    detail=f"A {structure} card needs: {', '.join(missing)}",
                )
            if (content_filter.card_refused(fields, payload.notes)
                    and _read_by_others(cur, access)):
                _refuse("card")
            # FREE_CARDS / PASS_CARDS (plan 069); a no-op until enforcement.
            credits.check_card_limit(cur, user_id)
            cur.execute("""
                INSERT INTO custom_cards (deck_id, user_id, structure, fields, notes)
                VALUES (%s, %s, %s, %s, %s)
                RETURNING id, structure, fields, notes, created_at
            """, (access.deck_id, access.owner_id, structure,
                  json.dumps(fields, ensure_ascii=False), payload.notes))
            card = _with_display(dict(cur.fetchone()))
        conn.commit()
        card["origin"] = "custom"
        return card
    finally:
        conn.close()


@router.post("/api/decks/{deck_id}/cards/batch")
def add_cards(deck_id: str, payload: CardBatchPayload, user_id: str = Depends(get_user_id)):
    """
    Several written cards at once -- the import dialog's.

    Each row is held to exactly what add_card holds one card to: the
    deck's structure, normalised, its required fields present, the card
    limit. A row that fails is reported by its index and the others land,
    so a paste with one bad line is not lost whole.
    """
    if len(payload.cards) > MAX_BATCH:
        raise HTTPException(status_code=400, detail=f"At most {MAX_BATCH} cards at a time")
    conn = db_conn()
    try:
        access = deck_access(conn, deck_id, user_id, need=OWNER)
        if not _allows_custom(access.type):
            raise HTTPException(status_code=400, detail="This deck does not accept written cards")
        structure = access.type if access.type in STRUCTURE_KEYS else "standard"
        inserted, errors = [], []
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            others = _read_by_others(cur, access)
            for i, card in enumerate(payload.cards):
                fields = normalise_fields(structure, card.resolved())
                missing = missing_required(structure, fields)
                if missing:
                    errors.append({"index": i, "missing": missing})
                    continue
                if others and content_filter.card_refused(fields, card.notes):
                    errors.append({"index": i, "code": content_filter.REFUSED})
                    continue
                try:
                    credits.check_card_limit(cur, user_id)
                except credits.LimitReached as e:
                    errors.append({"index": i, "limit": e.limit})
                    continue
                cur.execute("""
                    INSERT INTO custom_cards (deck_id, user_id, structure, fields, notes)
                    VALUES (%s, %s, %s, %s, %s)
                    RETURNING id, structure, fields, notes, created_at
                """, (access.deck_id, access.owner_id, structure,
                      json.dumps(fields, ensure_ascii=False), card.notes.strip()))
                inserted.append({**_with_display(dict(cur.fetchone())), "origin": "custom"})
        conn.commit()
        return {"inserted": len(inserted), "cards": inserted, "errors": errors}
    finally:
        conn.close()


class ImportMatchPayload(BaseModel):
    # The import dialog's whole rows, as it would post them to /cards/batch.
    cards: list[CardPayload] = Field(max_length=MAX_BATCH)
    lang: str = "fr"


@router.post("/api/decks/{deck_id}/import/match")
def match_import(deck_id: str, payload: ImportMatchPayload, user_id: str = Depends(get_user_id)):
    """
    The app's own cards the import dialog's rows may mean (plan 337) -- the
    step that lets a learner use the built-in 水 instead of a written copy of it.

    Reads only: nothing is added here, the learner chooses in the dialog
    and the chosen refs go to POST /cards/app, the rest to /cards/batch.
    One list of candidates per row, in the rows' order (`study/import_match`
    has the rule); `available` is false for a deck whose structure holds
    no app card (a plain front/back deck), and the dialog then asks for
    nothing more. `in_deck` marks a card the deck already holds, which
    /cards/app would take as a no-op.
    """
    lang = spoken(payload.lang)
    conn = db_conn()
    try:
        access = deck_access(conn, deck_id, user_id, need=OWNER)
        sources = _allowed_sources(access.type)
        if not sources:
            return {"available": False, "rows": [[] for _ in payload.cards]}
        with conn.cursor() as cur:
            cur.execute("""
                SELECT source, raw_id FROM deck_cards
                WHERE deck_id = %s AND user_id = %s
            """, (access.deck_id, access.owner_id))
            held = {(s, r) for s, r in cur.fetchall()}
    finally:
        conn.close()

    def gloss(source: str, entry: dict) -> str:
        # The learner's words are compared with the line they would be
        # shown and with the English the deck is keyed on.
        return f"{_meaning_preview(source, entry, lang)['meaning']} {entry.get('meaning', '')}"

    rows = []
    for card in payload.cards:
        found = import_match.candidates(access.type, card.resolved(), gloss)
        rows.append([
            {
                **_meaning_preview(c.source, c.entry, lang),
                "source": c.source, "level": c.level, "raw_id": c.raw_id,
                "exact": c.exact, "via": c.via, "meaning_agrees": c.meaning_agrees,
                "in_deck": (c.source, c.raw_id) in held,
            }
            for c in found
        ])
    return {"available": True, "rows": rows}


@router.delete("/api/decks/{deck_id}/cards/app")
def remove_app_card(deck_id: str, source: str, raw_id: str, user_id: str = Depends(get_user_id)):
    # raw_id (not level) is enough to identify the row — it's the
    # deck_cards primary key together with deck_id/source. Taken as a
    # query param rather than a path segment because some raw ids
    # embed a "/" (multi-reading vocab kana, e.g. "まいげつ/まいつき"),
    # which would otherwise split across path segments.
    #
    # Declared here — BEFORE the generic PUT/DELETE .../cards/{card_id}
    # routes just below — very much on purpose. FastAPI/Starlette
    # matches routes in declaration order, not by specificity: with
    # this route declared *after* the generic one, a request to
    # DELETE /cards/app was matching {card_id}="app" on the generic
    # route first, crashing there instead (custom_cards.id is bigint,
    # and casting the literal string "app" to it throws) — which is
    # what the frontend was seeing as an opaque CORS-looking fetch
    # failure, since the crash never made it to a clean JSON response.
    conn = db_conn()
    try:
        access = deck_access(conn, deck_id, user_id, need=OWNER)
        with conn.cursor() as cur:
            cur.execute("""
                DELETE FROM deck_cards
                WHERE deck_id = %s AND user_id = %s AND source = %s AND raw_id = %s
            """, (access.deck_id, access.owner_id, source, raw_id))
            if cur.rowcount == 0:
                raise HTTPException(status_code=404, detail="Card not found in deck")
        conn.commit()
        return {"ok": True}
    finally:
        conn.close()


@router.put("/api/decks/{deck_id}/cards/{card_id}")
def update_card(deck_id: str, card_id: str, payload: CardPayload,
                user_id: str = Depends(get_user_id)):
    conn = db_conn()
    try:
        access = deck_access(conn, deck_id, user_id, need=OWNER)
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            cur.execute("""
                SELECT structure FROM custom_cards
                WHERE id = %s AND deck_id = %s AND user_id = %s
            """, (card_id, access.deck_id, access.owner_id))
            existing = cur.fetchone()
            if not existing:
                raise HTTPException(status_code=404, detail="Card not found")
            structure = existing["structure"]
            fields = normalise_fields(structure, payload.resolved())
            missing = missing_required(structure, fields)
            if missing:
                raise HTTPException(
                    status_code=400,
                    detail=f"A {structure} card needs: {', '.join(missing)}",
                )
            if (content_filter.card_refused(fields, payload.notes)
                    and _read_by_others(cur, access)):
                _refuse("card", card_id=int(card_id))
            # Editing does NOT reset anyone's scheduler state, the
            # author's or a follower's: the raw id is unchanged, so a
            # mature card quietly starts asking a different question.
            # That is the live-link promise working as designed — an
            # author's corrections reach the people following the deck —
            # and it is written down here so it is read rather than
            # discovered.
            cur.execute("""
                UPDATE custom_cards
                SET fields = %s, notes = %s
                WHERE id = %s AND deck_id = %s AND user_id = %s
                RETURNING id, structure, fields, notes
            """, (json.dumps(fields, ensure_ascii=False), payload.notes,
                  card_id, access.deck_id, access.owner_id))
            card = _with_display(dict(cur.fetchone()))
        conn.commit()
        return dict(card)
    finally:
        conn.close()


@router.delete("/api/decks/{deck_id}/cards/{card_id}")
def delete_card(deck_id: str, card_id: str, user_id: str = Depends(get_user_id)):
    conn = db_conn()
    try:
        access = deck_access(conn, deck_id, user_id, need=OWNER)
        # Collected before the delete, and for every reader rather than
        # just the author — see _srs_keys_for_readers.
        keys = _srs_keys_for_readers(conn, access.deck_id, access.owner_id, [card_id])
        with conn.cursor() as cur:
            cur.execute("""
                DELETE FROM custom_cards
                WHERE id = %s AND deck_id = %s AND user_id = %s
            """, (card_id, access.deck_id, access.owner_id))
            if cur.rowcount == 0:
                raise HTTPException(status_code=404, detail="Card not found")
        conn.commit()
        srs.delete_cards(keys)
        return {"ok": True}
    finally:
        conn.close()


# ── APP-SOURCED CARDS (browse & add existing kanji/vocab/grammar) ──

@router.get("/api/decks/{deck_id}/browse")
def browse_app_cards(deck_id: str, source: str, level: str = "", query: str = "",
                     limit: int = Query(40, ge=1, le=200), lang: str = "fr",
                     user_id: str = Depends(get_user_id)):
    """
    Search the app's own built-in decks for cards to pull into a
    custom deck — backs the "browse existing cards" picker. Matching
    today is a plain substring check over each entry's own fields and
    is scoped to the JLPT-leveled decks (KANJI_BY_LEVEL/
    VOCAB_BY_LEVEL/GRAMMAR_BY_LEVEL) — good enough to try a level or a
    known word/kanji, not a real dictionary search yet. See SOURCES'
    docstring for where a fuller dictionary-backed source plugs in
    once those files are available.
    """
    cfg = SOURCES.get(source)
    if not cfg:
        raise HTTPException(status_code=400, detail="Unknown source")

    conn = db_conn()
    try:
        # OWNER: this is the add-picker, not a reading surface.
        access = deck_access(conn, deck_id, user_id, need=OWNER)
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            if source not in _allowed_sources(access.type):
                raise HTTPException(
                    status_code=400,
                    detail=f"This deck only accepts {access.type} cards",
                )
            cur.execute("""
                SELECT raw_id FROM deck_cards
                WHERE deck_id = %s AND user_id = %s AND source = %s
            """, (access.deck_id, access.owner_id, source))
            already = {row["raw_id"] for row in cur.fetchall()}
    finally:
        conn.close()

    levels = [level] if level else list(cfg["by_level"].keys())
    q = query.strip().lower()

    results = []
    for lvl in levels:
        for entry in cfg["by_level"].get(lvl, []):
            if q:
                haystack = " ".join(str(v) for v in entry.values()).lower()
                if q not in haystack:
                    continue
            raw_id = cfg["to_id"](entry, lvl)
            fields = _meaning_preview(source, entry, lang)
            results.append({
                "source": source, "level": lvl, "raw_id": raw_id,
                "front": fields["front"], "kana": fields["kana"], "meaning": fields["meaning"],
                "in_deck": raw_id in already,
            })
            if len(results) >= limit:
                break
        if len(results) >= limit:
            break

    return {"results": results}


@router.post("/api/decks/{deck_id}/cards/app")
def add_app_cards(deck_id: str, payload: AddAppCardsPayload, user_id: str = Depends(get_user_id)):
    conn = db_conn()
    try:
        access = deck_access(conn, deck_id, user_id, need=OWNER)
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            allowed = _allowed_sources(access.type)
            # The whole batch counts against the free tier's cards
            # (plan 069); a no-op until enforcement.
            credits.check_card_limit(cur, user_id, adding=len(payload.cards))

            # A ref that doesn't belong to this deck's structure, or that
            # no longer resolves to a real entry, is skipped rather than
            # 500ing: a stale browse result (the deck's type changed, or
            # the content did, since the picker was opened) shouldn't
            # take the rest of an otherwise-valid batch with it.
            #
            # Deduplicated on deck_cards' own key, because the batch is
            # ONE statement now: the per-row loop this replaces got that
            # for free — the second INSERT of a ref conflicted with the
            # first and counted nothing — and a payload naming the same
            # card twice is a thing a client can post.
            seen: set[tuple[str, str]] = set()
            rows = []
            for c in payload.cards:
                if c.source not in allowed:
                    continue
                if _linked_entry(c.source, c.level, c.raw_id) is None:
                    continue
                if (c.source, c.raw_id) in seen:
                    continue
                seen.add((c.source, c.raw_id))
                level = POOL_LEVEL if _is_pool(c.raw_id) else c.level
                rows.append((access.deck_id, access.owner_id, c.source, level, c.raw_id))

            added = 0
            if rows:
                # One statement rather than one per card. The payload is
                # unbounded (the browse picker alone offers 60 results to
                # select at once), and each card was a separate round
                # trip to Postgres. RETURNING counts what actually went
                # in, which is what the per-row `rowcount` was for: a
                # card already in the deck conflicts, is skipped, and
                # doesn't count.
                with conn.cursor() as write_cur:
                    inserted = psycopg2.extras.execute_values(write_cur, """
                        INSERT INTO deck_cards (deck_id, user_id, source, level, raw_id)
                        VALUES %s
                        ON CONFLICT (deck_id, source, raw_id) DO NOTHING
                        RETURNING raw_id
                    """, rows, page_size=1000, fetch=True)
                    added = len(inserted)
        conn.commit()
        return {"added": added}
    finally:
        conn.close()


@router.get("/api/decks/{deck_id}/modes")
def get_deck_modes(deck_id: str, user_id: str = Depends(get_user_id)):
    """
    The study modes this deck offers: its STRUCTURE's modes, from the
    registry, provided it has at least one card -- or, for a mixed deck,
    the modes of each source it holds (_deck_modes, plan 215).

    This used to union the modes of every source present in the deck,
    which is what made mixed decks expensive. Two sources meant two mode
    sets, and then a question the union could not answer -- what a
    kanji-only mode should do with a grammar card sitting in the same
    deck. One structure per deck removes the question rather than
    answering it.

    `composition` is still returned because the write-practice toggle and
    the empty-deck copy read it, but it no longer decides anything.
    """
    conn = db_conn()
    try:
        access = deck_access(conn, deck_id, user_id)
        deck_type = access.type
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            cur.execute(
                "SELECT COUNT(*) AS n FROM custom_cards WHERE deck_id = %s AND user_id = %s",
                (access.deck_id, access.owner_id),
            )
            custom_count = cur.fetchone()["n"]
            cur.execute("""
                SELECT source, COUNT(*) AS n FROM deck_cards
                WHERE deck_id = %s AND user_id = %s
                GROUP BY source
            """, (access.deck_id, access.owner_id))
            source_counts = {row["source"]: row["n"] for row in cur.fetchall()}
    finally:
        conn.close()

    # In the registry's own order, which is the 種別 ladder — not
    # sorted(), which is the alphabet and put b2f (recall) above f2b
    # (recognition) on every deck in the app.
    held = {source for source, n in source_counts.items() if n} | ({"custom"} if custom_count else set())
    modes = _deck_modes(deck_type, held)

    return {
        "modes": modes,
        "structure": deck_type,
        "composition": {"custom": custom_count, **source_counts},
    }


# ── STUDY ─────────────────────────────────────────────────

def build_pool_card(raw_id: str, mode: str, lang: str,
                    stage: str | None, preview: dict | None) -> dict | None:
    """One JMdict pool word's payload, as a deck serves it (plan 148),
    or None where the id no longer names a pool row or the mode is not
    a vocab one. Public for the daily queue, which serves a deck's pool
    words in the deck's own lane (routes/today.py) -- one builder, as
    build_personal_card is one."""
    entry = jmdict_db.entry_for_raw_id(raw_id)
    if entry is None:
        return None
    try:
        card = _wrap_vocab(raw_id, entry, POOL_LEVEL, jmdict_db.neighbours(entry),
                           mode, lang, stage, preview)
    except HTTPException:
        return None
    card["card_id"] = raw_id
    card["source"] = "vocab"
    return card


def build_personal_card(row: dict, raw_id: str, mode: str,
                        stage: str | None, preview: dict | None) -> dict:
    """
    One hand-written card's payload.

    Public and extracted from the deck study endpoint because the daily
    queue (routes/today.py) serves personal cards alongside app ones, and
    a second copy of this would be a second thing free to drift -- the
    exact failure that put a retired payload shape in frequency.py and
    theme_vocab.py.

    `row` is a custom_cards row: id / structure / fields / notes. Extra
    columns are ignored, so a caller that joined on decks for a name can
    pass what it already has.
    """
    m = MODES.get(mode)
    spec   = structure_for(row.get("structure", "standard"))
    fields = row.get("fields") or {}
    # readings/radical/furigana/fill_sentence, and (for kanji) the
    # packed `kana` every flashcard/InlineReveal render already
    # expects — see _custom_card_extras. Merged in rather than
    # inlined so this stays one dict literal per source, matching
    # the flat shape a builtin card's own payload has.
    extras = _custom_card_extras(spec, fields, m) if m else {}
    lesson = grammar_lesson(fields) if spec.key == "grammar" else None
    return {
        "card_id": raw_id, "source": "custom",
        "structure": spec.key,
        # front/back derived from the structure's own field names,
        # so the renderer needs to know nothing about structures:
        # a kanji card fronts its kanji, a grammar card its rule.
        "front": fields.get(spec.front_key, ""),
        "back":  fields.get(spec.back_key, ""),
        "fields": fields,
        "notes": row.get("notes", ""), "mode": mode,
        # f2b shows the front and asks for the back; b2f is the
        # other way up. Every other source's payload carries this,
        # and the renderer reads it rather than the mode string —
        # which used to be ignored entirely on the custom-card
        # path, so a "meaning → word" session always showed the
        # word first regardless of what it asked for.
        "direction": m.direction if m else None,
        "hints": {},
        "stage": stage,
        "review_preview": _build_review_preview(stage, preview),
        # The lesson behind a written grammar card's door, in the shape
        # the catalogue's points are drawn in (structures.grammar_lesson),
        # and the rule and formation read as the lesson reads them.
        **({
            "lesson": lesson,
            "grammar_furigana": lesson["pattern_furigana"],
            "structure_furigana": lesson["structure_furigana"],
        } if lesson else {}),
        **extras,
    }


def _build_pool(access: DeckAccess) -> list[dict]:
    """Every card belonging to this deck — custom and app-sourced
    alike — as a flat pool ready to be filtered/picked from. App-
    sourced raw ids are NOT deck-scoped (they're the same
    kanji_to_id/vocab_to_id/grammar_to_id used by the Kanji/Vocab/
    Grammar screens themselves), so studying a card here and studying
    it from its own screen share one SRS progress — same behaviour the
    old mix_levels parameter used to give, now backed by persisted
    membership instead of "whole JLPT level, recomputed every time".

    That last point is the one surprise a FOLLOWED deck carries:
    following a kanji deck does not open a private track for those
    kanji, because their ids are the app's own. Only the deck's written
    cards are deck-scoped, and those a follower does keep to themselves
    — `custom_{deck}_{card}` under their own prefix, never the
    author's."""
    conn = db_conn()
    try:
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            cur.execute("""
                SELECT id, structure, fields, notes
                FROM custom_cards WHERE deck_id = %s AND user_id = %s
            """, (access.deck_id, access.owner_id))
            custom = [dict(row) for row in cur.fetchall()]
            cur.execute("""
                SELECT source, level, raw_id FROM deck_cards
                WHERE deck_id = %s AND user_id = %s
            """, (access.deck_id, access.owner_id))
            app_links = [dict(row) for row in cur.fetchall()]
    finally:
        conn.close()

    pool = []
    for c in custom:
        pool.append({
            "raw_id": f"custom_{access.deck_id}_{c['id']}",
            "source": "custom", "level": None, "entry": c,
        })

    for link in app_links:
        entry = _linked_entry(link["source"], link["level"], link["raw_id"])
        if entry is None:
            continue
        pool.append({
            "raw_id": link["raw_id"], "source": link["source"],
            "level": link["level"], "entry": entry,
        })

    return pool


# What each mode base needs from a personal card, beyond the front/back
# every structure has. A base absent here needs nothing extra.
_MODE_NEEDS = {
    "readings":     ("readings",),
    "radical":      ("radical",),
    "write_kanji":  ("kanji",),
    "word_reading": ("reading",),
    "fill_in":      ("sentences",),
}


def _custom_card_extras(spec, fields: dict, mode) -> dict:
    """
    Everything a personal card's payload needs BEYOND front/back/direction
    for the mode it's about to be served in — the same extra shape the
    builtin _build_*_card functions attach for their own sources, so the
    renderer treats a personal card exactly like an app one and never has
    to ask "is this custom?" to know where to find its readings/radical/
    furigana. Empty for a base this doesn't apply to.
    """
    out: dict = {}

    if spec.key == "kana":
        # A builtin kana card's payload carries both halves at the top
        # level (routes/kana.py's _build_kana_card), and every kana
        # renderer reads them there rather than from front/back.
        out["kana"] = fields.get("kana", "")
        out["romaji"] = fields.get("romaji", "")

    elif spec.key == "kanji":
        readings = decode_readings(fields.get("readings"))
        # Packed for InlineReveal/Readings, which split ON/KUN by SCRIPT
        # (see content/kanji_readings.py) — matches how a builtin kanji
        # card's own `kana` field already works, so the flashcard/radical
        # renderers need no custom-card branch to show it.
        out["kana"] = "・".join(readings["on"] + readings["kun"])
        if mode.base == "readings":
            out["readings"] = {
                kind: [{"reading": r, "display": display_reading(r)} for r in vals]
                for kind, vals in readings.items()
            }
        elif mode.base == "radical":
            rad = RADICAL_BY_NUMBER.get(fields.get("radical"))
            if rad is not None:
                out["radical"] = rad
                # Same distractor rule as the builtin mode (routes/kanji.py):
                # same stroke-count bucket, because a 1-stroke radical
                # against a 12-stroke one isn't a real discrimination.
                pool = siblings_by_stroke(rad["number"])
                picks = random.sample(pool, min(3, len(pool)))
                options = [RADICAL_BY_NUMBER[n] for n in picks] + [rad]
                random.shuffle(options)
                out["hints"] = {
                    "indice_1": [
                        {"number": o["number"], "char": o["char"], "stroke_count": o["stroke_count"]}
                        for o in options
                    ],
                }

    elif spec.key == "vocab":
        word, reading = fields.get("word") or "", fields.get("reading") or ""
        if reading:
            out["kana"] = reading
            # align_furigana degrades to a single unreadinged part for a
            # kana-only word on its own (see furigana.align()), so this
            # needs no extra branch for that case.
            parts = align_furigana(word, reading)
            out["furigana"] = parts
            # Only where the registry actually offers indice_3 (the two
            # flashcard directions) — word_reading reads `furigana`
            # directly above as the ANSWER, not an opt-in hint.
            if "indice_3" in (mode.hints or ()):
                out.setdefault("hints", {})["indice_3"] = parts

    elif spec.key == "grammar" and mode.base == "fill_in":
        # _eligible already required at least one usable sentence before
        # a personal card reaches fill_in at all (see _card_answers) — a
        # random pick among them, same as _build_grammar_card's own.
        usable = set(usable_sentences(fields))
        pairs = [p for p in sentence_pairs(fields) if p["jp"] in usable]
        if pairs:
            # Furigana for the same reason the app's own grammar cards
            # carry it (routes/grammar.py): the question is which rule is
            # at work, and a kanji the learner cannot read turns it into a
            # different question. The translation is the one the learner
            # wrote beside it, if any; a sentence written without one (and
            # every card from before sentences carried one) shows none.
            pick = random.choice(pairs)
            out["fill_sentence"] = {"jp": pick["jp"], "furigana": align_sentence(pick["jp"])}
            if pick["tr"]:
                out["fill_sentence"]["tr"] = pick["tr"]

    return out


def _card_answers(entry: dict, m) -> bool:
    """Whether a personal card carries what this mode asks of it."""
    fields = entry.get("fields") or {}
    if m.base == "fill_in":
        # Stricter than "has sentences": fill_in shows one and asks which
        # rule is at work, so a sentence that does not contain its own rule
        # makes the question unanswerable. Verified, not assumed.
        return bool(usable_sentences(fields))
    if m.base in ("build", "write", "ladder"):
        # The ladder's exercises (plan 187e) are cut from the catalogue's
        # marked sentences and checked by the detector on its own points;
        # a written card has neither, so it is served on the flashcards.
        return False
    if m.base == "contrast":
        # The contrast drill asks which of a point and its rivals a
        # marked sentence uses (card_index.contrast_ok); a written card
        # names no catalogue rival to set against it, so it has no such
        # question to be served. It used to fall through to the default
        # below, all(()) -- True -- and be served a blank card.
        return False
    if m.base == "word_reading":
        # Stricter than "has a reading": the prompt shows `word`, so a
        # kana-only word (no kanji at all) would print its own answer —
        # the exact case the builtin mode's own eligible_for() excludes
        # for the app's deck (see routes/vocab.py's _select_cards).
        from study.furigana import is_kanji

        word = fields.get("word") or ""
        return bool(fields.get("reading")) and any(is_kanji(c) for c in word)
    return all(fields.get(k) for k in _MODE_NEEDS.get(m.base, ()))


def _eligible(pool_entry: dict, mode: str, deck_type: str) -> bool:
    """
    Whether this card can be served in this mode, for a deck of this
    structure.

    One rule now, because a deck has one structure: the mode must belong
    to that structure's registry source, and the card must be either a
    hand-written card (of that structure) or an app card from the source
    the structure browses in. In a mixed deck the mode must belong to the
    CARD's source (_mode_source), so a vocab session serves its words and
    a standard one its written pairs, and neither is asked of the other.

    What this replaces was `return "flashcard" in mode` for custom cards
    -- a substring test that namespacing quietly broke, since
    'grammar.flashcard.f2b' contains "flashcard" too, so a front/back pair
    could be handed to the branch that renders a rule and its example
    sentences.
    """
    if mode not in GRADED_FOR_SOURCE[_mode_source(deck_type, pool_entry["source"])]:
        return False

    if pool_entry["source"] == "custom":
        # Ask the CARD whether it carries what this mode needs, rather
        # than assuming a personal card is always a bare pair. A
        # kanji-structure card has readings and a radical number, so it can
        # answer kanji.readings and kanji.radical; a card missing an
        # optional field cannot, and is left out rather than served a
        # question with no answer.
        #
        # Keyed on what the mode ASKS (its base), not how it draws:
        # kanji.radical renders as a flashcard but wants a radical number.
        return _card_answers(pool_entry.get("entry") or {}, MODES[mode])

    # An app card answers the same question its own section asks: the
    # mode's pool rule (fill_in wants a sentence that pins the rule,
    # contrast a rival and a marked sentence, word_reading a kanji). It
    # went unasked here, and only never crashed because every grammar
    # point had a sentence; a mode with a smaller pool made it a path.
    return (
        pool_entry["source"] in _allowed_sources(deck_type)
        and card_index.eligible(pool_entry["source"], pool_entry["level"], mode, pool_entry["entry"])
    )


@router.get("/api/decks/{deck_id}/study")
def get_deck_study_cards(deck_id: str, mode: str = "standard.flashcard.f2b", lang: str = "fr",
                         count: int = Query(10, ge=1, le=100), exclude: str = Query("", max_length=EXCLUDE_MAX),
                         beyond_target: bool = Query(False),
                         user_id: str = Depends(get_user_id)):
    """
    Batched session endpoint — same shape (`{"cards": [...]}`, `count`
    + `exclude`) as /api/kanji/cards, /api/vocab/cards and
    /api/grammar/cards, so useCardSession can keep a deck's queue
    filled the same way it does for the built-in decks instead of
    fetching one card at a time. `beyond_target` is the 臨時列車: new
    cards past today's pace, on explicit request (core/pace.py).

    The content comes from the deck's owner and the scheduling from the
    caller: on a followed deck those are two different people, which is
    the whole of what makes a subscription a link rather than a copy.
    """
    access = resolve_deck(deck_id, user_id)

    pace = resolve_pace(user_id)
    pool = [p for p in _build_pool(access) if _eligible(p, mode, access.type)]
    if not pool:
        return {"cards": [], "pace": pace.payload() if pace else None}

    by_raw    = {p["raw_id"]: p for p in pool}
    raw_ids   = list(by_raw.keys())
    # prefixed() with the VIEWER, deliberately: a follower's progress on
    # the author's card is the follower's. Everything from here down —
    # the batch cache, the exclude set, the unprefix on the way out — is
    # keyed on them too, and must stay that way. Keying the cache on the
    # owner would have two followers of one deck drawing from each
    # other's picks.
    card_ids  = prefixed(raw_ids, user_id)
    cache_key = batch_key("user", user_id, "deck", access.deck_id, mode)
    # No pre-materialisation. get_new_cards selects over the ids passed
    # here rather than joining `cards`, so nothing has to exist in
    # card_modes before a card can be served — a scheduler row is written
    # on first review instead. This call used to write one row per deck
    # card per mode (3,476 of them for N1 vocab) on the first request.

    due = srs.get_due_cards(mode, card_ids=card_ids)
    exclude_ids = {f"{user_id}:{rid}" for rid in exclude.split(",") if rid}
    picked = pick_ids(
        cache_key, due,
        lambda limit: srs.get_new_cards(mode, limit=limit, card_ids=card_ids),
        max(1, min(count, MAX_BATCH)), exclude_ids,
        new_limit=new_card_limit(pace, beyond_target),
    )

    if not picked:
        return {"cards": [], "pace": pace.payload() if pace else None}

    states   = srs.get_bulk_stats(picked, mode)
    previews = srs.preview_reviews_bulk(picked, mode, user_id)
    # A grammar ladder card is asked on its step (plan 194).
    progress = ladder_positions(picked, mode)

    cards = []
    for card_id in picked:
        raw_id = unprefixed(card_id, user_id)
        p = by_raw.get(raw_id)
        if p is None:
            continue
        stage   = states.get(card_id)
        preview = previews.get(card_id)

        if p["source"] == "custom":
            cards.append(build_personal_card(p["entry"], raw_id, mode, stage, preview))
        else:
            cfg = SOURCES[p["source"]]
            level_list = _level_list(p["source"], p["level"], raw_id, p["entry"])
            card = (cfg["build"](raw_id, p["entry"], p["level"], level_list, mode, lang, stage, preview,
                                 progress.get(card_id))
                    if p["source"] == "grammar"
                    else cfg["build"](raw_id, p["entry"], p["level"], level_list, mode, lang, stage, preview))
            if card is None:
                # A builder that cannot make this mode for this card
                # (grammar.contrast on a point with no marked sentence);
                # _eligible keeps such a card out of the pool, so this is
                # the same defence twice, not a path.
                continue
            card["card_id"] = raw_id
            card["source"]  = f"builtin_{p['source']}"

            # No counterpart lookup any more: the builders attach the
            # distractors themselves as hints.indice_1 whenever the mode
            # offers that hint (see _build_kanji_card), so the flip to
            # multiple choice needs nothing extra here. The QCM_COUNTERPART
            # table existed only because `format` used to decide whether
            # choices were built at all.
            cards.append(card)

    logger.info(
        "deck study request deck_id=%s role=%s mode=%s user_id=%s pool=%d due=%d picked=%d",
        access.deck_id, access.role, mode, user_id, len(pool), len(due), len(cards),
    )
    # Each card's bar, new to mastered (plan 147).
    srs.attach_progress(cards, user_id)
    mark_tutorials(cards, user_id)
    return {"cards": cards, "pace": pace.payload() if pace else None}


@router.post("/api/decks/{deck_id}/review")
def review_deck_card(
    deck_id: str,
    payload: ReviewPayload,
    user_id: str = Depends(get_user_id),
    idempotency_key: str | None = Header(default=None, max_length=once.KEY_MAX),
):
    # The path segment used to be decorative here — the card id carries
    # its own user prefix, so a review could only ever write the
    # caller's own state whatever deck it named. It is checked now
    # because the library makes "which deck" a real question: a deck you
    # do not own and do not follow should not be a study surface.
    resolve_deck(deck_id, user_id)
    card_id = f"{user_id}:{payload.card_id}"

    # Counted once, however often it arrives, and dated when it was
    # given (plan 368, core/answers.py).
    def write(key, at):
        s = srs.review(card_id, payload.mode, payload.quality, key=key, at=at)
        # The fare, charged only now that the scheduler has accepted the
        # review (plan 069): a rejected review is not a ride. The plan's
        # price (core/credits.card_fare): the line whose reviews ride free is
        # a section line (FREE_REVIEW_SOURCES), and no deck structure is a
        # kana one (study/structures.py), so a personal card never is.
        fare = credits.spend_review(user_id, "personal", s, card_id)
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

    answer = answers.answer_once(user_id, "/api/decks/review", idempotency_key, card_id, payload.mode, payload.late_s, write)
    return {"card_id": payload.card_id, **answer}


@router.get("/api/decks/{deck_id}/stats")
def get_deck_stats(deck_id: str, mode: str = "standard.flashcard.f2b",
                   user_id: str = Depends(get_user_id)):
    access   = resolve_deck(deck_id, user_id)
    pool     = [p for p in _build_pool(access) if _eligible(p, mode, access.type)]
    card_ids = prefixed([p["raw_id"] for p in pool], user_id)

    if not card_ids:
        return {"total": 0, "new": 0, "learning": 0, "mastered": 0, "learned": 0, "due_now": 0}

    states  = srs.get_bulk_stats(card_ids, mode)
    due_now = len(srs.get_due_cards(mode, card_ids=card_ids))
    return {
        "total":    len(card_ids),
        "new":      sum(1 for s in states.values() if s == "new"),
        "learning": sum(1 for s in states.values() if s == "learning"),
        "mastered": sum(1 for s in states.values() if s == "mastered"),
        "learned":  srs.get_bulk_learned(card_ids, mode),
        "due_now":  due_now,
    }


# ── A cell a spreadsheet reads as a formula ───────────────
#
# Excel, Sheets and Calc all evaluate a cell whose value starts with
# =, +, - or @, so a deck's content decides what runs when the file is
# opened. That was survivable while a deck was your own; the library
# makes it somebody else's — the author of a deck you follow writes the
# cards, and export is offered to followers (see export_cards).
#
# The leading apostrophe is the neutraliser every spreadsheet honours.
# _csv_unlead takes it back off on the way in, so the round trip this
# pair promises still returns the card the author wrote rather than one
# apostrophe more each time through.
_FORMULA_LEAD = ("=", "+", "-", "@", "\t", "\r")


def _csv_lead(value: str) -> str:
    return "'" + value if value[:1] in _FORMULA_LEAD else value


def _csv_unlead(value: str) -> str:
    return value[1:] if value[:1] == "'" and value[1:2] in _FORMULA_LEAD else value


# A CSV of front/back pairs has no legitimate reason to be huge — the
# JSON batch endpoint this shares a dialog with caps at MAX_BATCH (500)
# rows per request. Read bounded rather than `await file.read()`, the
# same defence routes/ocr.py and routes/video.py already give their own
# uploads: without it, an authenticated caller could hand this endpoint
# an arbitrarily large body and have it read whole into memory (twice,
# once as bytes and again as the decoded str) before any row is looked
# at, on a backend sized for 512 MB.
_MAX_IMPORT_BYTES = 5 * 1024 * 1024
# Rows one file may land (plan 211): the Pass's whole card allowance.
# 5 MB of CSV is ~100k rows, each an INSERT -- and each, before, a
# COUNT of the learner's cards too.
_MAX_IMPORT_ROWS = credits.PASS_CARDS


# A plain def (plan 211): as an async def every row's queries ran on the
# event loop, and a large file held the whole API for minutes.
@router.post("/api/decks/{deck_id}/import")
def import_cards(deck_id: str, file: UploadFile = File(...),
                 user_id: str = Depends(get_user_id)):
    access = resolve_deck(deck_id, user_id, need=OWNER)
    if not _allows_custom(access.type):
        raise HTTPException(
            status_code=400,
            detail=f"This deck only accepts {access.type} cards — browse and add some instead",
        )

    content = file.file.read(_MAX_IMPORT_BYTES + 1)
    if len(content) > _MAX_IMPORT_BYTES:
        raise HTTPException(status_code=413, detail="CSV file is too large")
    try:
        text = content.decode('utf-8-sig')
    except UnicodeDecodeError:
        text = content.decode('latin-1')

    reader  = csv.DictReader(io.StringIO(text))
    headers = [h.strip().lower() for h in (reader.fieldnames or [])]

    if 'front' not in headers or 'back' not in headers:
        raise HTTPException(status_code=400, detail="CSV must contain 'front' and 'back' columns")

    inserted = 0
    errors   = []
    rows     = []
    for i, row in enumerate(reader, start=2):
        if len(rows) >= _MAX_IMPORT_ROWS:
            errors.append(f"Row {i} on: past {_MAX_IMPORT_ROWS} cards a file — skipped")
            break
        front = _csv_unlead((row.get('front') or '').strip())
        back  = _csv_unlead((row.get('back') or '').strip())
        if not front or not back:
            errors.append(f"Row {i}: missing front/back — skipped")
            continue
        rows.append((i, front, back, (row.get('notes') or '').strip()))

    conn     = db_conn()
    try:
        with conn.cursor() as cur:
            if _read_by_others(cur, access):
                kept = []
                for row in rows:
                    i, front, back, notes = row
                    if content_filter.card_refused({"front": front, "back": back}, notes):
                        errors.append(f"Row {i}: refused by the library's filter — skipped")
                    else:
                        kept.append(row)
                rows = kept
            # The whole file against the free tier at once (plan 069);
            # only a file that overruns it is checked row by row, so it
            # lands what fits and reports the rest.
            try:
                credits.check_card_limit(cur, user_id, adding=len(rows))
                per_row = False
            except credits.LimitReached:
                per_row = True
            for i, front, back, notes in rows:
                # CSV import writes `standard` cards: a spreadsheet of
                # front/back columns is exactly that shape, and asking a
                # CSV to carry a kanji card's four fields would need a
                # per-structure column contract nobody has asked for.
                if per_row:
                    try:
                        credits.check_card_limit(cur, user_id)
                    except credits.LimitReached as e:
                        errors.append(f"Row {i}: the deck limit of {e.limit} cards is reached — skipped")
                        continue
                cur.execute("""
                    INSERT INTO custom_cards (deck_id, user_id, structure, fields, notes)
                    VALUES (%s, %s, 'standard', %s, %s)
                """, (access.deck_id, access.owner_id,
                      json.dumps({"front": front, "back": back}, ensure_ascii=False),
                      notes))
                inserted += 1
        conn.commit()
    finally:
        conn.close()

    return {"inserted": inserted, "errors": errors, "ok": True}


# ── EXPORT ────────────────────────────────────────────────
#
# A deck name is user-authored, frequently Japanese, and goes into a
# response header — so it gets two forms, per RFC 6266/5987:
#
#   filename="..."       an ASCII-safe fallback, for clients that read
#                        only the plain parameter
#   filename*=UTF-8''..  percent-encoded, so 「京都の単語」 downloads under
#                        its own name rather than as mojibake or "deck-7"
#
# The sanitising is not cosmetic. CR and LF in a header value are a
# response-splitting vector, and a bare `"` ends the quoted string early;
# `/` and `\` would let the name climb out of the download folder. All
# three classes are removed rather than escaped, because a deck named
# with them has no legitimate filename to preserve.
_FILENAME_STRIP = '"\\/:*?<>|\r\n\t'
_FILENAME_MAX = 80


def _export_filename(name: str | None, deck_id: str) -> tuple[str, str]:
    """(ascii_fallback, utf8_name) for a deck's CSV download."""
    raw = (name or "").strip()
    # Control characters (C0 and DEL) go first — they are invisible in a
    # deck list and would otherwise survive into the header.
    cleaned = "".join(
        " " if ch in _FILENAME_STRIP else ch
        for ch in raw
        if ord(ch) >= 0x20 and ord(ch) != 0x7F
    )
    cleaned = "_".join(cleaned.split())             # collapse runs of space
    cleaned = cleaned.strip("._")[:_FILENAME_MAX]   # Windows dislikes both at the edges
    if not cleaned:
        cleaned = f"deck-{deck_id}"

    # The fallback keeps only what every filesystem and every header
    # parser agrees on; a fully Japanese name leaves nothing behind, so
    # it falls back to the deck id exactly as it should.
    ascii_only = "".join(
        ch for ch in cleaned if ch.isascii() and (ch.isalnum() or ch in "-_")
    )
    ascii_only = ascii_only.strip("-_") or f"deck-{deck_id}"
    return f"{ascii_only}.csv", f"{cleaned}.csv"


@router.get("/api/decks/{deck_id}/export")
def export_cards(deck_id: str, lang: str = "fr", user_id: str = Depends(get_user_id)):
    """
    The deck as a CSV the import endpoint above can read back.

    The format is deliberately the *import* contract and nothing more —
    a `front,back` header and one row per card — so that export → import
    round-trips. It is therefore lossy on purpose for a structured deck:
    a kanji card's readings, a vocab card's reading and a card's notes do
    not survive, because the CSV import writes `standard` cards and has
    no column contract for anything else. Widening the format here would
    produce a file the other half of the pair cannot read, which is the
    one thing this endpoint must not do.

    Access is checked explicitly rather than left to the WHERE clauses
    inside _listed_cards: those would return an empty list for a deck
    the caller cannot see, and a silent empty CSV is a worse answer than
    a 404 — it is indistinguishable from an empty deck of your own.

    READER, so a follower may export: the deck is already open to them
    card by card on the screen, and refusing the file would only be
    theatre. Note that this is a copy of someone else's deck that skips
    /detach — the lossy format is what keeps that from being the easy
    path, since a structured deck loses its readings and notes on the
    way out.
    """
    conn = db_conn()
    try:
        access = deck_access(conn, deck_id, user_id)
        cards = _listed_cards(conn, access, lang)
    finally:
        conn.close()

    buf = io.StringIO()
    # \r\n is csv's own default terminator and the one Excel expects.
    writer = csv.writer(buf, lineterminator="\r\n")
    writer.writerow(["front", "back"])
    for card in cards:
        writer.writerow([_csv_lead(card.get("front", "")), _csv_lead(card.get("back", ""))])

    # The BOM is the other half of import's `utf-8-sig` decode: without
    # it Excel reads a UTF-8 CSV as the local codepage and every Japanese
    # card in the file turns to mojibake. The import side already skips a
    # BOM, so writing one costs nothing on the round trip.
    body = ("\ufeff" + buf.getvalue()).encode("utf-8")

    ascii_name, utf8_name = _export_filename(access.name, access.deck_id)
    disposition = (
        f'attachment; filename="{ascii_name}"; '
        f"filename*=UTF-8''{quote(utf8_name, safe='')}"
    )
    return Response(
        content=body,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": disposition},
    )
