"""
本日の運行 -- what this learner owes a review on right now, across every
section at once, and a single queue that serves it.

── Why this exists ───────────────────────────────────────────
The scheduler has always known what is due. Nothing collected it. A
learner had to pick a section, then a level, then a mode, and repeat
that for each of the four sections plus their own decks -- so the one
question a spaced-repetition system exists to answer, "what should I
study now", was the one question the app made the learner answer for
itself, twelve times over.

The parts were all present and unconnected: srs.get_due_cards could
answer per mode and per deck, /api/stats computed per-bucket due counts,
and the stats screen even rendered them as buttons. But those buttons
deep-link into a NORMAL session at that level and mode, which mixes the
due cards back in with new ones -- so tapping "17 due" did not give you
those 17 cards. And it all lived behind a reporting screen you visit
deliberately, which is the wrong place for the thing you open the app to
do.

── What a queue costs that a section session does not ────────
Two things have to be right that a single-section session gets for free:

1. THE MODE TRAVELS WITH THE CARD. A section session has one mode for
   its whole life, so the client can hold it in a variable. Here every
   card can be a different mode, and the review has to be posted back
   under the mode the card was SERVED in -- post it under the wrong one
   and the SRS advances a different row than the one the learner
   answered, permanently desynchronising the two. So `mode` is on the
   payload (it already was, for every source) and POST /api/today/review
   reads it from the client rather than from any session state.

2. NOTHING MAY BE SERVED THAT IS NOT DUE -- EXCEPT THE DAY'S RATION.
   For a long time get_new_cards was deliberately absent from this
   file: a queue that quietly tops itself up with new material cannot
   end, and a queue that cannot end cannot say "you are done for
   today". That rule left a learner who had just boarded on an empty
   gate -- nothing is due on day one -- and the owner asked (plan 098,
   2026-09-21) for the queue to carry the day's new cards too. It
   does, and the objection still holds, because the PACE is what
   bounds it: the ration is what is left of daily_new_target after
   today's first-ever reviews (core/pace.py), kana first for a learner
   who does not yet read them, then the chosen lines in turn
   (study/daily_queue.ration), each deck's cards in the order it teaches
   them (study/teaching_order, plan 186a). A learner with no stored target is
   served no ration at all. When the due set and the ration are both
   empty, this returns nothing and the client shows the next scheduled
   time from /api/today.
"""
import logging
import math
from collections import OrderedDict, defaultdict
from datetime import datetime, timedelta, timezone
from typing import NamedTuple

from fastapi import APIRouter, Depends, Header, HTTPException, Query
from pydantic import BaseModel, Field

import psycopg2.extras

from core.auth import EXCLUDE_MAX, CARD_ID_MAX, MODE_MAX, get_user_id, prefixed, unprefixed
from core import answers, credits, events, learner_modes, once, review_plan, rush
from core.db import db_conn
from core.lines import lines_or_all
from core.pace import resolve_pace
from core.srs_instance import srs
from core.user_level import resolve_level
from srs import xp as xp_math
from study import basics, card_index, daily_queue, teaching_order
from study import level_rule, main_modes, review_cap
from study.difficulty import LEVELS
from study.level_rule import kana_sets_for, primary_mode
from study.modes import KANA, KANJI, VOCAB, GRAMMAR, MODES, try_resolve

router = APIRouter()
logger = logging.getLogger(__name__)

MAX_BATCH = 25

# Section builders, imported rather than reimplemented -- a card in the
# daily queue must be indistinguishable from the same card met in its own
# section, or the queue becomes a second, subtly different app.
from routes.kana import _build_kana_card              # noqa: E402
from routes.kanji import _build_kanji_card, GLOSSES as KANJI_GLOSSES     # noqa: E402
from routes.vocab import _build_vocab_card, GLOSSES as VOCAB_GLOSSES     # noqa: E402
from translations import get_meaning                  # noqa: E402
from routes.grammar import _build_grammar_card, ladder_positions, mark_tutorials   # noqa: E402
from study.glyph_tour import mark_glyph_tours                  # noqa: E402
from routes.decks import build_personal_card, build_pool_card, VISIBLE_DECKS_CTE   # noqa: E402
from content.vocab_jmdict_data import POOL_ID_PREFIX                # noqa: E402
from routes.profile import _profile_row, bridge_rest_days, counted_from   # noqa: E402


# One adapter per section, each closing over that builder's own argument
# order so _build_section_card can call all four the same way. The
# builders' own signatures stay untouched on purpose -- kana.py/kanji.py/
# vocab.py/grammar.py each call their own builder directly too, and none
# of them has a use for the params this table exists to route (a kana
# card doesn't take raw_id/lang at all; grammar derives its own id and
# its "level" arg is this queue's deck_key under another name). Only the
# daily queue needs to dispatch across sources, so only this table knows
# the mapping.
_SECTION_BUILDERS = {
    KANA:    lambda raw_id, entry, deck_key, deck_list, m, lang, stage, preview:
        _build_kana_card(entry, deck_list, m, stage, preview),
    KANJI:   lambda raw_id, entry, deck_key, deck_list, m, lang, stage, preview:
        _build_kanji_card(raw_id, entry, deck_list, m, lang, stage, preview),
    VOCAB:   lambda raw_id, entry, deck_key, deck_list, m, lang, stage, preview:
        _build_vocab_card(raw_id, entry, deck_list, m, lang, stage, preview),
    GRAMMAR: lambda raw_id, entry, deck_key, deck_list, m, lang, stage, preview, progress=None:
        _build_grammar_card(entry, deck_key, deck_list, m, lang, stage, preview, progress),
}


# ── 運賃 — what a queued card costs (core/credits.py) ──────────
# The length of a run and its fare are not the same number, and both of
# them have to be right: the gate prints the count AND prices it, and
# under enforcement the queue has to stop serving the paid cards while
# going on serving the free ones. A card's price is its plan's
# (credits.card_fare, plan 342): a card met pays a new card's fare, a
# graduated one back a review's -- nothing on Pro, nothing on the kana
# line -- and a learning step's repeat nothing at all. Two callers, two
# shapes of the same question, so both are answered here beside each
# other rather than inline at either site.

def _lane_source(key: tuple) -> str:
    """The line a lane's cards are priced on: a section lane's source; a
    personal lane is never a line whose reviews ride free, because no
    deck structure is a kana one (study/structures.py)."""
    return key[1] if key[0] == daily_queue.SECTION else "personal"


def _review_source(raw_id: str, mode: str) -> str:
    """The line one posted review is priced on.

    Priced on the card, not on the mode key alone. Every other review
    endpoint knows its own source outright; this one is mixed and has
    to read the mode off the payload, so pricing on that key by itself
    would sell a free review to anything at all posted under `kana.*`.
    card_index.locate answers the real question -- which source this
    (card, mode) pair actually belongs to -- with the same lookup the
    queue used to put the card in a lane in the first place.

    Nothing it cannot place is priced as a kana card: a personal card,
    or content removed since it was last reviewed. Failing closed is the
    only safe direction for a price.
    """
    loc = card_index.locate(raw_id, mode)
    return loc[0] if loc else "personal"


def _pricer(user_id: str, due_rows: list[dict]):
    """One queued card's fare, `cost(key, raw_id)`, on the learner's plan.

    A card the due rows hold is back (a review, or a learning step's
    repeat, which their `repeat` says); any other card the queue deals
    is met in this mode for the first time -- the day's ration, a mode
    added beside a line's main one, a basics unit's new cards."""
    plan = credits.plan_of(user_id)
    cut = len(user_id) + 1
    due = {(row["card_id"][cut:], row["mode"]): bool(row.get("repeat")) for row in due_rows}

    def cost(key: tuple, raw_id: str) -> int:
        pair = (raw_id, key[-1])
        return credits.card_fare(plan, _lane_source(key), pair not in due, due.get(pair, False))
    return cost


def _affordable(user_id: str, picked: list[tuple], cost) -> list[tuple]:
    """Under enforcement, the paid cards a balance cannot cover, dropped
    from a batch (plan 069). Free cards -- a learning step's repeat, a
    kana review, a Pro learner's reviews -- ride regardless.

    This trims the BATCH where it used to shorten the requested count.
    A count clamped to the balance was right while every card cost the
    same; now a batch is mixed, and `count = min(count, 0)` would end a
    run of ten kana reviews -- which cost nothing -- because the vocab
    beside them could not be paid for. Order is the interleaved order, so
    what gets dropped is the paid cards PAST the balance rather than
    whichever ones happened to sort late.

    Nothing is dropped in shadow mode, or on Max.
    """
    if not credits.ENFORCE:
        return picked
    have = credits.balance(user_id)
    if have is None:
        return picked
    kept = []
    for key, raw_id in picked:
        fare = cost(key, raw_id)
        if fare > have:
            continue
        have -= fare
        kept.append((key, raw_id))
    return kept


def _build_section_card(source, deck_key, raw_id, mode, lang, stage, preview, progress=None):
    """One card, built by its own section's builder.

    `deck_list` is the level the card came from, which is what the
    builders draw MCQ distractors out of -- so a hint on a queued card
    offers the same plausible wrong answers it would in the section.
    """
    build = _SECTION_BUILDERS.get(source)
    if build is None:
        return None

    entry = card_index.entry_for(source, raw_id)
    if entry is None:
        return None

    m = MODES[mode]
    deck_list = [
        card_index.entry_for(source, rid)
        for rid in card_index.raw_ids(source, deck_key, mode)
    ]
    deck_list = [e for e in deck_list if e is not None]

    # The card's ladder row goes to the one builder that reads it: the
    # grammar ladder asks the exercise of the card's step (plan 194).
    card = (build(raw_id, entry, deck_key, deck_list, m, lang, stage, preview, progress)
            if source == GRAMMAR else build(raw_id, entry, deck_key, deck_list, m, lang, stage, preview))
    # Every builder already sets its own card_id (kana/grammar derive it
    # from `entry` the same way card_index just did to find it -- see
    # kana_to_id/grammar_to_id -- kanji/vocab take it as raw_id directly).
    # source/deck are genuinely queue-only context: a section's own
    # /cards endpoint never adds them because which section and level a
    # card came from is implied by which endpoint you called.
    card["source"] = source
    card["deck"] = deck_key
    return card


def _personal_rows(user_id: str, due_rows: list[dict]) -> dict:
    """
    (raw_id -> {deck_id, deck_name, structure, card}) for the personal
    cards among `due_rows` that are on this learner's shelf — their own
    decks and the ones they follow from the library alike.

    Only those (plan 212): every caller looks a due row up here and
    nothing else, and the whole shelf, each card's fields with it, was
    read on every open of Today -- a learner following a few big decks
    paid for all of their cards to count the dozen due.

    Looked up rather than parsed out of the id: a personal card's raw id
    is "custom_{deck_id}_{card_id}" and a deck id is free to contain an
    underscore, so splitting it is a guess. One query is cheaper than
    being wrong. That same raw id is what makes a followed deck cost
    nothing extra here: it is deck-scoped but not owner-scoped, so the
    follower's scheduler rows are already filed under it.

    The shelf is VISIBLE_DECKS_CTE, shared with GET /api/decks rather
    than written twice — the two drifting apart would mean a followed
    deck whose cards are due but which the shelf never shows, or the
    reverse.
    """
    prefix_len = len(user_id) + 1
    wanted = {row["card_id"][prefix_len:] for row in due_rows}
    # custom_{deck_id}_{card id}: the card's own id is its row's BIGSERIAL,
    # the one segment that cannot hold an underscore, so it is read off
    # the end and the whole raw id checked against the row below.
    card_ids = sorted({int(tail) for raw in wanted if raw.startswith("custom_")
                       for tail in [raw.rsplit("_", 1)[-1]] if tail.isdigit()})
    pool_ids = sorted(raw for raw in wanted if raw.startswith(POOL_ID_PREFIX))
    if not card_ids and not pool_ids:
        return {}

    rows, pooled = [], []
    conn = db_conn()
    try:
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            # Driven FROM the visible decks, not `WHERE ... OR EXISTS`:
            # the OR form can flip the planner off
            # idx_custom_cards_deck(deck_id, user_id) and onto a seq scan
            # of custom_cards, and this runs on every /api/today.
            #
            # The join stays `d.user_id = c.user_id` — a deck's cards are
            # its author's whoever is reading — and it is still what
            # keeps a stray custom_cards row whose user_id disagrees with
            # its deck out of the queue.
            if card_ids:
                cur.execute(
                    f"""
                    WITH visible AS ({VISIBLE_DECKS_CTE})
                    SELECT c.id, c.deck_id, c.structure, c.fields, c.notes,
                           d.name AS deck_name, d.type AS deck_type
                    FROM visible v
                    JOIN decks d        ON d.id = v.deck_id
                    JOIN custom_cards c ON c.deck_id = d.id AND c.user_id = d.user_id
                    WHERE c.id = ANY(%(ids)s)
                    """,
                    {"me": user_id, "ids": card_ids},
                )
                rows = [dict(r) for r in cur.fetchall()]
            # A JMdict pool word linked into a deck (plan 148) comes back
            # in that deck's lane too: the course's cards have their JLPT
            # stop's lane (card_index.locate), and a pool word has none,
            # so without this it would be learnt in a deck and never
            # asked again. Only the deck is looked up here; the word is
            # the pool's (build_pool_card).
            if pool_ids:
                cur.execute(
                    f"""
                    WITH visible AS ({VISIBLE_DECKS_CTE})
                    SELECT dk.raw_id, dk.deck_id, d.name AS deck_name
                    FROM visible v
                    JOIN decks d       ON d.id = v.deck_id
                    JOIN deck_cards dk ON dk.deck_id = d.id AND dk.user_id = d.user_id
                    WHERE dk.source = 'vocab' AND dk.raw_id = ANY(%(ids)s)
                    ORDER BY dk.added_at
                    """,
                    {"me": user_id, "ids": pool_ids},
                )
                pooled = [dict(r) for r in cur.fetchall()]
    finally:
        conn.close()

    out = {
        raw: r
        for r in rows
        for raw in [f"custom_{r['deck_id']}_{r['id']}"]
        if raw in wanted
    }
    for r in pooled:
        # A word in two decks is asked once, in the deck it went into
        # first.
        out.setdefault(r["raw_id"], {**r, "pool": True})
    return out


def _hold_line(user_id: str, level: str) -> str:
    """The level rule's line for this learner: their level, raised to
    their goal (daily_queue.hold_line). A failed goal lookup falls back
    to the level -- the rule as it stood -- rather than 500 the gate."""
    try:
        conn = db_conn()
        try:
            with conn.cursor() as cur:
                cur.execute("SELECT goal_level FROM user_profiles WHERE user_id = %s", (user_id,))
                row = cur.fetchone()
        finally:
            conn.close()
    except Exception:
        logger.exception("goal lookup for the level rule failed")
        return level
    return daily_queue.hold_line(level, row[0] if row else None)


def _label(key: tuple, modes: main_modes.Modes) -> dict:
    """daily_queue.label, and whether the lane rides in one of the
    learner's own modes (`main`, plan 273): its line's main mode or a
    mode added to it -- what the gate's 主 filter keeps. A personal
    deck's is its recognition card, as it always was."""
    lane = daily_queue.label(key)
    mode = key[-1]
    if key[0] == daily_queue.SECTION:
        lane["main"] = mode == modes.main_of(key[1]) or mode in modes.extras_of(key[1])
    else:
        lane["main"] = mode.endswith(".flashcard.f2b")
    return lane


# ── 新規 — the day's ration (study/daily_queue.ration) ─────────────
class Pools(NamedTuple):
    """What daily_queue.ration spends: kana lane -> never-met ids, line
    lane -> never-met ids, for a learner riding the basics the course's
    cards not yet met, in its order (None for everyone else), and the
    lanes of the modes added to Today (plan 273)."""
    kana: "OrderedDict[tuple, list[str]]"
    lines: "OrderedDict[tuple, list[str]]"
    course: list | None
    extra: "OrderedDict[tuple, list[str]] | None" = None


def _ration(pools: Pools, budget: int, grammar: int | None = None):
    return daily_queue.ration(pools.kana, pools.lines, budget, course=pools.course, grammar=grammar,
                              extra=pools.extra)


def _holds_rules(pools: Pools) -> bool:
    return any(key[1] == daily_queue.GRAMMAR for key in pools.lines) or any(
        key[1] == daily_queue.GRAMMAR for key, _ in (pools.course or ()))


def _grammar_allowance(user_id: str, pools: Pools, day) -> int | None:
    """How many never-met rules the ration may open on `day` (plan 222,
    daily_queue.grammar_allowance): none before a day of study is behind
    the learner, then GRAMMAR_PER_DAY less those met already today. The
    gate, the run, tomorrow and the ahead all ask it here, so they count
    the same cards. None (no cap) when the pools hold no rule, and
    nothing is read for it; 0 when the reads fail -- a lesson is the one
    new card that can wait."""
    if not _holds_rules(pools):
        return None
    try:
        first = srs.first_studied_day(user_id)
        today = datetime.now(timezone.utc).date()
        opened = srs.get_new_items_today(user_id, source=daily_queue.GRAMMAR) if day == today else 0
    except Exception:
        logger.exception("grammar allowance failed")
        return 0
    return daily_queue.grammar_allowance(first is not None and first < day, opened)


def _new_lanes(user_id: str, level: str, plan: review_plan.Plan = review_plan.NO_PLAN):
    """
    lane key -> new raw ids the run may introduce today, at most what
    is left of the pace. Empty when no target is stored, when today's
    is spent, or when the lookups fail -- a ration is a comfort, and
    nothing here may 500 the gate. Empty too while the review plan
    pauses the new cards (plan 217): a catch-up under way, or a
    declared absence about to start or running.
    """
    if plan.new_paused(datetime.now(timezone.utc).date()):
        return OrderedDict()
    pace = resolve_pace(user_id)
    if pace is None or pace.remaining <= 0:
        return OrderedDict()
    pools = _new_pools(user_id, level, pace.remaining)
    if pools is None:
        return OrderedDict()
    today = datetime.now(timezone.utc).date()
    return _ration(pools, pace.remaining, _grammar_allowance(user_id, pools, today))


def _course(user_id: str, lines, modes: main_modes.Modes | None = None) -> list[tuple[tuple, str, int]]:
    """(lane key, raw id, unit) for each card of the basics course
    (study/basics.py) in the learner's lines that they have never met,
    in the order the course deals them, each in its line's main mode
    (plan 273). Empty once the course is done -- and from the start for
    a learner who boarded above N5, whose N5 the level rule seeded known."""
    modes = modes or learner_modes.read(user_id)
    unmet: set[tuple[str, str]] = set()
    for source in basics.SOURCES:
        if source not in lines:
            continue
        ids = basics.course_ids(source)
        picked = srs.get_new_cards(primary_mode(source, modes), limit=len(ids),
                                   card_ids=prefixed(ids, user_id), ordered=True)
        unmet |= {(source, unprefixed(cid, user_id)) for cid in picked}
    return [
        ((daily_queue.SECTION, source, basics.LEVEL, primary_mode(source, modes)), raw_id, unit)
        for source, raw_id, unit in basics.sequence()
        if (source, raw_id) in unmet
    ]


def _riding_basics(level: str) -> bool:
    """The basics are N5's first stretch (plan 186e): a learner at N5 rides
    them, whatever their goal; one above N5 has them behind."""
    return level == basics.LEVEL


def _unit_label(n: int) -> dict:
    unit = basics.units()[n]
    return {"unit": n + 1, "of": len(basics.units()), "id": unit["id"], "jp": unit["jp"], "title": unit["title"]}


def _basics_status(user_id: str, level: str):
    """Where the learner stands on the basics (plan 186e), for the gate:
    the unit of the next card the course will deal, or done. None for a
    learner above N5, and when the profile cannot be read -- a label is
    a comfort, never a reason to fail the gate."""
    if not _riding_basics(level):
        return None
    try:
        course = _course(user_id, lines_or_all(_profile_row(user_id)[9]))
    except Exception:
        logger.exception("basics status failed")
        return None
    if not course:
        return {"done": True, "of": len(basics.units())}
    return {"done": False, **_unit_label(course[0][2])}


def _new_pools(user_id: str, level: str, budget: int):
    """The Pools of never-met cards, at most `budget` a lane -- what
    daily_queue.ration spends. None when the profile cannot be read."""
    try:
        row = _profile_row(user_id)
    except Exception:
        logger.exception("profile lookup for the ration failed")
        return None
    kana_known, lines = row[6], lines_or_all(row[9])
    # The mode each line is ridden in, and the modes added beside it
    # (plan 273).
    modes = learner_modes.read(user_id)

    # A course card comes through the course, in the course's order, and
    # never again through its line (daily_queue.ration's contract).
    course = _course(user_id, lines, modes) if _riding_basics(level) else None

    def fresh(source: str, deck_key: str, mode: str) -> list[str]:
        ids = teaching_order.raw_ids(source, deck_key, mode)
        if course is not None:
            ids = [raw_id for raw_id in ids if basics.unit_of(raw_id) is None]
        if not ids:
            return []
        # The first cards the deck teaches that the learner has never
        # met (plan 186a). The ration was a random draw once, which dealt
        # 〜なければなりません as readily as は on day one -- and, drawn
        # again on every request, served other cards than the gate had
        # counted. In order, the gate and the run agree.
        picked = srs.get_new_cards(mode, limit=budget, card_ids=prefixed(ids, user_id), ordered=True)
        return [unprefixed(cid, user_id) for cid in picked]

    kana_mode = primary_mode(KANA, modes)
    known_sets = set(kana_sets_for(kana_known))
    kana_lanes = OrderedDict()
    for set_name in card_index.deck_keys(KANA):
        if set_name in known_sets:
            continue
        ids = fresh(KANA, set_name, kana_mode)
        if ids:
            kana_lanes[(daily_queue.SECTION, KANA, set_name, kana_mode)] = ids

    line_lanes = OrderedDict()
    # The stops the ration may deal: up to the learner's level, and past
    # it to their goal (plan 357), the line whose reviews the day already
    # serves (_hold_line). The level is only ever moved by the learner,
    # so a ration that stopped at it dried up the day the level's last
    # card was met: an N5 learner riding to N3 had met every N5 word and
    # kanji, and Today went on dealing two rules a day and nothing else
    # while the arrival slipped.
    here = LEVELS.index(level)
    stops = LEVELS[:LEVELS.index(_hold_line(user_id, level)) + 1]
    for source in lines:
        mode = primary_mode(source, modes)
        # A main mode the learner chose (plan 273) starts below their
        # level too: the stops behind it are known in the default mode
        # (the level rule), not in this one, unless the switch carried
        # them across. So its new cards come from the lowest stop that
        # still has any, as an added mode's do. The default mode keeps
        # starts at the level, as it always has, and goes on to the next
        # stop once the level has none left.
        decks = stops if mode != main_modes.default_main(source) else stops[here:]
        for deck_key in decks:
            ids = fresh(source, deck_key, mode)
            if ids:
                line_lanes[(daily_queue.SECTION, source, deck_key, mode)] = ids
                break

    # 主 — the modes the learner added to a line (plan 273). Each deals
    # the cards its line's main mode has taught (graduated there), in
    # teaching order, from the lowest stop that has any left: the kanji
    # met at N5 are drawn before the N4 ones, and a kanji is known by
    # its meaning before it is asked to be drawn. Each takes its turn
    # in the ration's round robin, on the same pace (core/pace.py counts
    # them).
    extra_lanes = OrderedDict()
    for source in (KANA, *lines):
        taught = modes.main_of(source)
        decks = card_index.deck_keys(KANA) if source == KANA else stops
        for extra in modes.extras_of(source):
            for deck_key in decks:
                ids = teaching_order.raw_ids(source, deck_key, extra)
                picked = srs.get_taught_new(extra, taught, prefixed(ids, user_id), budget)
                if picked:
                    extra_lanes[(daily_queue.SECTION, source, deck_key, extra)] = [unprefixed(cid, user_id) for cid in picked]
                    break

    return Pools(kana_lanes, line_lanes,
                 None if course is None else [(key, raw_id) for key, raw_id, _ in course],
                 extra_lanes)


class DayQueue(NamedTuple):
    """What the day's queue holds now: the lanes /api/today counts and
    the run serves, and what they were read from -- the review plan
    (plan 217) and what its ceiling did to the reviews. `offered` is the
    day's new cards by lane, whether they are in the lanes (`fresh`) or
    the learner left them out of the day (plan 362)."""
    due_rows: list
    level: str
    lanes: "OrderedDict[tuple, list[str]]"
    fresh: dict
    plan: review_plan.Plan = review_plan.NO_PLAN
    cut: review_plan.Cut | None = None
    offered: dict | None = None

    @property
    def total(self) -> int:
        # One number, and it counts scheduler ROWS rather than distinct
        # cards -- see get_today.
        return sum(len(ids) for ids in self.lanes.values())

    def main_total(self, modes: main_modes.Modes) -> int:
        """The cards that make the day (plan 357, the owner's rule): the
        lanes ridden in the learner's own modes (_label's `main`, the
        gate's 主). Every other mode is a bonus: served, counted in
        `total`, and never what a day waits on."""
        return sum(len(ids) for key, ids in self.lanes.items() if _label(key, modes)["main"])


def _day_queue(user_id: str) -> DayQueue:
    """The day's queue as the gate counts it. One function for GET
    /api/today and POST /api/today/clear (plan 191), so a day is cleared
    on exactly the count the gate prints, never on a second reading of
    it that could drift."""
    due_rows = srs.get_due_rows(user_id)
    personal = _personal_rows(user_id, due_rows)
    level = resolve_level(user_id)
    # The stops beyond the learner's level AND goal wait (the level
    # rule, plan 074; daily_queue.hold_line): moving down sets them
    # aside, and the badge must not count what the run will not serve.
    due = daily_queue.hold_above(daily_queue.lanes(user_id, due_rows, personal), _hold_line(user_id, level))
    # 回復運転 (plan 217): the reviews cut to the day's share under the
    # learner's ceiling or catch-up -- so the gate prints the share, the
    # run serves it and the day is cleared on it. A catch-up whose work
    # is done (what is owed fits in one share) ends here, and the day is
    # cut again under what is left of the plan.
    plan = review_plan.read_plan(user_id)
    cut = review_plan.cut(user_id, due, due_rows, plan)
    settled = review_plan.settle(user_id, plan, cut.owed)
    if settled is not plan:
        plan = settled
        cut = review_plan.cut(user_id, due, due_rows, plan)
    # The day's ration of new cards rides beside the reviews (plan
    # 098): never past the hold's own line, so the hold never touches it.
    lanes, offered = daily_queue.merge_new(cut.lanes, _new_lanes(user_id, level, plan))
    # Left out of the day by the learner (plan 362): the day is its
    # reviews, and `offered` what the gate says taking them would add.
    if plan.new_declined(datetime.now(timezone.utc).date()):
        return DayQueue(due_rows, level, cut.lanes, {}, plan, cut, offered)
    return DayQueue(due_rows, level, lanes, offered, plan, cut, offered)


@router.get("/api/today")
def get_today(user_id: str = Depends(get_user_id)):
    """
    The number the home screen leads with, and the breakdown behind it.

    Cheap enough to call on every visit to the concourse: one indexed
    query over this user's own rows plus one over their personal cards,
    with no per-section round trips and no card building.
    """
    # 運休 (plan 191): a missed day a rest ticket covers is spent here,
    # before anything reads the streak.
    bridge_rest_days(user_id)
    queue = _day_queue(user_id)
    due_rows, level, lanes, fresh = queue.due_rows, queue.level, queue.lanes, queue.fresh

    cost = _pricer(user_id, due_rows)
    modes = learner_modes.read(user_id)
    by_source: dict[str, int] = defaultdict(int)
    breakdown = []
    for key, ids in lanes.items():
        lane = _label(key, modes)
        # Two figures, apart: what is owed and what is offered. The
        # gate adds them for the run's length and prints the second as
        # its own tag.
        lane["new"] = fresh.get(key, 0)
        lane["due"] = len(ids) - lane["new"]
        # 無料 — what of this lane rides free (core/credits.py), stated
        # on the lane rather than left for the gate to derive from a
        # mirrored table: the economy is the server's to declare, and the
        # gate has to both mark the row and leave it out of its own
        # arithmetic. `free` is the whole lane (Max); `freeCards` how
        # many of its cards ride free -- its learning steps' repeats, and
        # its reviews on a line or a plan that rides them (plan 342). A
        # card met is never among them but on Max.
        fares = [cost(key, rid) for rid in ids]
        lane["free"] = bool(fares) and not any(fares)
        lane["freeCards"] = sum(1 for f in fares if f == 0)
        breakdown.append(lane)
        by_source["personal" if key[0] == daily_queue.PERSONAL else key[1]] += len(ids)

    # One number, and it counts scheduler ROWS rather than distinct cards.
    #
    # A card can be due in two modes at once -- 土 under both
    # kanji.flashcard.f2b and kanji.write_kanji. An earlier cut of this
    # served each card once per session to avoid "repeating itself", but
    # that is the queue overruling the scheduler for the sake of tidiness:
    # recognising 土 and writing it are different skills on different
    # schedules, and the one you were not asked would sit deferred while
    # the badge insisted something was still due. Both are served, and
    # the badge is the number the session will actually clear.
    total = queue.total
    # The fare is what the run COSTS, which is no longer the same
    # number as what it CLEARS: a kana review is counted into `total`
    # -- a review the run really will get through -- and out of this
    # (core/credits.py), as are the learning steps' repeats and, on Pro,
    # every review.
    fare = sum(cost(key, rid) for key, ids in lanes.items() for rid in ids)
    # The engine restricts this to servable MODES (see
    # SRSEngine._servable_filter), which is what keeps the sentence
    # screens' own tracks -- scheduled under a mode with no lane behind
    # it -- from promising a review that will never be presented.
    #
    # Not a complete guarantee, and deliberately not described as one: a
    # registered mode on content that has since been removed still
    # answers here while daily_queue drops it (card_index.locate -> None),
    # so a countdown can still outlive its card. Narrowing that further
    # means asking the queue what it would actually build, which is a
    # bigger change than this one.
    main_total = queue.main_total(modes)
    next_due = srs.get_next_due_at(user_id) if main_total == 0 else None
    if main_total == 0 and queue.cut.held:
        # A share spent with reviews still held back (plan 217): the
        # earliest of those is overdue, and "opens at" an hour gone by
        # would be a lie. The gate opens when the next share does, at
        # the queue's midnight.
        next_due = datetime.combine(datetime.now(timezone.utc).date() + timedelta(days=1),
                                    datetime.min.time(), tzinfo=timezone.utc)

    logger.info(
        "today summary user_id=%s due_rows=%d served=%d lanes=%d",
        user_id, len(due_rows), total, len(lanes),
    )
    pace = resolve_pace(user_id)
    # 所要 (plan 135): what a review takes this learner, so the gate can
    # print what a run will take -- from the gaps between their reviews
    # and from what a card cost in their last twenty runs (plan 175). A
    # figure, never a reason to fail.
    try:
        spr = srs.get_review_pace(user_id) if total else None
    except Exception:
        logger.exception("review pace failed")
        spr = None
    # 済 (plan 199): a gate with nothing due draws the day it closed --
    # what was reviewed today, by line -- and what tomorrow brings. Only
    # then, and never a reason to fail.
    # The day is made by its main cards (plan 357), so a gate left with
    # nothing but the other modes carries it too.
    done = {}
    if main_total == 0:
        try:
            done["reviewed"] = srs.get_reviews_today_by_line(user_id)
        except Exception:
            logger.exception("today's reviews failed")
        done["tomorrow"] = _tomorrow(user_id, level, queue)
    return {
        **done,
        "seconds_per_review": spr,
        # 基礎 (plan 186e): the unit the course is at, for an N5 learner.
        "basics": _basics_status(user_id, level),
        # The fare gate prices the run against the balance (plan 069):
        # one credit a paid review, and the balance rides beside it.
        # It used to be `total` outright, back when every review cost
        # the same. Reading it counts what the refill has landed
        # (`pending`, plan 141) without claiming it.
        "fare": fare,
        "credits": credits.summary(user_id),
        # Counted from the lanes rather than from len(due_rows): rows
        # naming content that no longer exists are dropped above, and
        # promising a card the queue cannot build is worse than
        # reporting a smaller number.
        "total": total,
        # What the day waits on (plan 357): the rest of `total` is a bonus.
        "main_total": main_total,
        "by_source": dict(by_source),
        "lanes": breakdown,
        # Only when nothing is due -- "next review in 3 hours" is what
        # turns an empty queue into a finished day.
        "next_due": next_due.isoformat() if next_due else None,
        # The day's new-item gauge for the concourse strip -- and, since
        # plan 098, the budget the lanes' `new` figures were drawn
        # against (see the module docstring and _new_lanes).
        "pace": pace.payload() if pace else None,
        # The day's new cards as the learner's choice (plan 362).
        "new_cards": _new_choice(user_id, queue, modes),
        # 終着 and 運休 (plan 191): whether the day is cleared and what
        # clearing it pays, and the rest days.
        **_day_status(user_id),
        # 回復運転 (plan 217): the review plan and what it did today,
        # and the comeback offer when the gate has one (its notice).
        "review": _review_status(user_id, queue),
    }


# ── 手札 — the day's new cards, taken or left (plan 362) ──────────
# A learner asked to pause the new cards and see to their reviews. The
# day starts with its ration in it, as it always has; one tap on Today's
# hand of cards (the owner's pick of the canvas) leaves it out, and the
# same tap, Today's options or a cleared day's board takes it back. Left
# out, the day is its reviews: the dial, the run, the clear, the
# reminder and the widget all count without them (Plan.no_new), and the
# day after brings its own ration, never two.

def _new_choice(user_id: str, queue: DayQueue, modes: main_modes.Modes) -> dict | None:
    """GET /api/today's `new_cards`: how many the day may still bring,
    whether they are in it, and their lanes, so the gate can redraw the
    day on the tap without waiting for the answer. None when there is
    nothing to choose: no ration left, a plan that pauses them, or a day
    that is nothing but new cards (nothing owed, nothing reviewed yet),
    where leaving them would leave no day at all."""
    count = sum((queue.offered or {}).values())
    if not count:
        return None
    taken = not queue.plan.new_declined(datetime.now(timezone.utc).date())
    if taken and queue.main_total(modes) <= count and srs.get_reviews_today(user_id) == 0:
        return None
    return {
        "count": count,
        "taken": taken,
        "lanes": [{**_label(key, modes), "new": n} for key, n in queue.offered.items()],
    }


class NewCardsPayload(BaseModel):
    """The day's new cards: in the day, or left out of it."""
    taken: bool


@router.post("/api/today/new")
def post_today_new(payload: NewCardsPayload, user_id: str = Depends(get_user_id)):
    """Take the day's new cards or leave them out of it (plan 362), for
    today alone and as often as the learner changes their mind. Pays,
    spends and schedules nothing."""
    review_plan.take_new(user_id, payload.taken)
    return {"taken": payload.taken}


def _review_status(user_id: str, queue: DayQueue) -> dict:
    """GET /api/today's `review`: the learner's ceiling, how many reviews
    it holds back today (`held`, what an extra run would serve), the
    catch-up under way, the absence declared, and the comeback offer
    (core/review_plan.comeback) -- asked only past its floor and outside
    a declined week, so an ordinary day costs no forecast."""
    plan, cut = queue.plan, queue.cut
    today = datetime.now(timezone.utc).date()
    owed = cut.owed if plan.cap is not None else review_cap.owed(cut.lanes, set())
    offer = None
    if owed > review_plan.COMEBACK_FLOOR and not plan.catching_up and not plan.quiet(today):
        offer = review_plan.comeback(user_id, plan, owed, review_plan.daily_load(user_id),
                                     review_plan.days_away(user_id))
    # 増発 (plan 343): the new cards a catch-up left behind -- the offer
    # standing since it ended, priced for the sheet, or the rush under
    # way. Brought up to date here, on the gate's reading.
    current, target, running = rush.settle(user_id)
    rush_offer = rush.price(user_id, current, target) if target and current.offer_open(today) else None
    return {
        "cap": plan.review_cap,
        "held": cut.held,
        "catchup": plan.catchup_payload(today),
        "away": plan.away_payload(),
        "comeback": offer,
        "rush": {"offer": rush_offer, "running": running},
    }


# ── 終着 — the day cleared (plan 191) ────────────────────────────
# The run's end asks POST /api/today/clear whether it emptied the day.
# A day is cleared when the gate holds no main card (plan 357,
# DayQueue.main_total: a drill in another mode is a bonus) AND a card
# was reviewed today (UTC, the streak's day): an empty gate on a day
# nothing came due is no victory, and a run that leaves cards is a
# partial one. Paid once a UTC day, the day_clears row's primary key
# the guard (srs.record_day_clear): the day's bonus for the streak and,
# on a milestone, its jackpot (srs/xp.py).

# What a review is reckoned to take when the learner's pace is not yet
# known (srs.get_review_pace is None before twenty short gaps), for the
# minutes printed beside tomorrow's cards.
DEFAULT_SECONDS_PER_REVIEW = 10


def _clear_preview(streak: int) -> dict:
    """What clearing a day on day `streak` of the streak pays."""
    milestone = xp_math.milestone_at(streak)
    return {
        "streak": streak,
        "bonus": xp_math.day_clear_bonus(streak),
        "jackpot": xp_math.jackpot_for(milestone),
        "milestone": milestone,
    }


def _paid_preview(row: dict) -> dict:
    """A cleared day's preview: what it did pay, as recorded."""
    return {"streak": row["streak"], "bonus": row["bonus"],
            "jackpot": row["jackpot"], "milestone": row["milestone"]}


def _rest_next(after: int, held: int):
    """The streak day the next rest day is earned on, counted after day
    `after`; None while the learner holds as many as they may."""
    return None if held >= xp_math.REST_HELD_MAX else xp_math.next_rest_at(after)


def _day_status(user_id: str) -> dict:
    """GET /api/today's `day_clear` and `rest`. The preview's streak
    counts today (srs.streak_figures' `today`); a day already cleared
    previews what it paid."""
    today = datetime.now(timezone.utc).date()
    figures = srs.streak_figures(user_id)
    row = srs.get_day_clear(user_id, today)
    held = srs.rest_held(user_id)
    return {
        "day_clear": {
            "done": row is not None,
            "preview": _paid_preview(row) if row else _clear_preview(figures["today"]),
        },
        "rest": {
            "held": held,
            "unseen": srs.rest_unseen(user_id),
            "streak": figures["current"],
            "next_at": _rest_next(counted_from(figures, row is not None), held),
        },
    }


def _tomorrow(user_id: str, level: str, queue: DayQueue | None = None) -> dict:
    """Tomorrow's ride, as a cleared day prints it: the cards that fall
    due tomorrow (srs.get_due_forecast's second day) and a whole day's
    ration of new ones, and the minutes they take at the learner's pace,
    rounded up. A figure, never a reason to fail the clear.

    Under a review plan (plan 217) the reviews held back today ride
    tomorrow too, as much of them and of tomorrow's own as one share
    holds, and a plan that pauses the new cards tomorrow brings none."""
    plan = queue.plan if queue is not None else review_plan.read_plan(user_id)
    held = queue.cut.held if queue is not None and queue.cut is not None else 0
    try:
        due = srs.get_due_forecast(user_id, 2)[1]["count"]
    except Exception:
        logger.exception("tomorrow's forecast failed")
        due = 0
    due += held
    if plan.cap is not None:
        due = min(due, plan.cap)
    fresh = 0
    try:
        pace = resolve_pace(user_id)
        if pace is not None and not plan.new_paused(datetime.now(timezone.utc).date() + timedelta(days=1)):
            pools = _new_pools(user_id, level, pace.target)
            if pools is not None:
                tomorrow = datetime.now(timezone.utc).date() + timedelta(days=1)
                grammar = _grammar_allowance(user_id, pools, tomorrow)
                fresh = sum(len(ids) for ids in _ration(pools, pace.target, grammar).values())
    except Exception:
        logger.exception("tomorrow's ration failed")
    cards = due + fresh
    try:
        spr = srs.get_review_pace(user_id)
    except Exception:
        logger.exception("review pace failed")
        spr = None
    minutes = max(1, math.ceil(cards * (spr or DEFAULT_SECONDS_PER_REVIEW) / 60)) if cards else 0
    return {"cards": cards, "minutes": minutes}


def _level_figures(user_id: str) -> dict:
    """The learner's level and how far into it, for the bar a cleared day
    fills: {level, into, span}, `into` of `span` XP."""
    lifetime = srs.get_lifetime_xp(user_id)
    level = xp_math.level_from_xp(lifetime)
    floor = xp_math.xp_threshold(level)
    return {"level": level, "into": lifetime - floor, "span": xp_math.xp_threshold(level + 1) - floor}


class DayClearPayload(BaseModel):
    """`late_s`: how long ago the day was finished, by the device's own
    clock, for one finished with no connection (plan 369)."""
    late_s: int | None = Field(default=None, ge=0, le=answers.LATE_BOUND_S)


@router.post("/api/today/clear")
def post_today_clear(payload: DayClearPayload | None = None, user_id: str = Depends(get_user_id)):
    """
    終着 (plan 191): the run is over -- is the day?

    Not cleared while the gate still counts a main card (a run of a chosen
    length, one lane, the balance spent) or before a card was reviewed
    today: what is left, how long it takes and what clearing would pay.
    Cleared, the day's bonus is paid once (`already` on every call after
    the first, with no XP), and the answer carries what the ceremony
    draws: the streak and its milestone, the rest days, the week, the
    level after paying and tomorrow's ride. Always 200.

    A day finished with no connection is asked for once its answers have
    landed, `late_s` after the fact (_clear_late).
    """
    at = answers.answered_at(payload.late_s if payload else None)
    if at is not None:
        return _clear_late(user_id, at.date())
    today = datetime.now(timezone.utc).date()
    bridge_rest_days(user_id)
    queue = _day_queue(user_id)
    remaining = queue.main_total(learner_modes.read(user_id))
    figures = srs.streak_figures(user_id)

    if remaining > 0 or srs.get_reviews_today(user_id) == 0:
        spr = None
        if remaining:
            try:
                spr = srs.get_review_pace(user_id)
            except Exception:
                logger.exception("review pace failed")
        row = srs.get_day_clear(user_id, today)
        return {
            "cleared": False,
            "remaining": remaining,
            "seconds_per_review": spr,
            "preview": _paid_preview(row) if row else _clear_preview(figures["today"]),
        }

    # Today is studied, so the streak counts it.
    streak = figures["current"]
    milestone = xp_math.milestone_at(streak)
    bonus = xp_math.day_clear_bonus(streak)
    jackpot = xp_math.jackpot_for(milestone)
    paid = srs.record_day_clear(user_id, today, streak, bonus, jackpot, milestone)
    level = _level_figures(user_id)
    if paid is None:
        # Cleared already: the day as it was paid, and nothing more.
        row = srs.get_day_clear(user_id, today)
        streak, bonus, jackpot, milestone = row["streak"], row["bonus"], row["jackpot"], row["milestone"]
        rest_earned = bool(row["rest_earned"])
        xp = {"xp_earned": 0, "leveled_up": False, "new_level": level["level"]}
    else:
        rest_earned = paid["rest_earned"]
        xp = paid["xp"]
        events.record(user_id, "day_clear", {
            "streak": streak, "milestone": milestone, "tier": xp_math.clear_tier(milestone),
        })
        logger.info("day cleared user_id=%s streak=%d bonus=%d jackpot=%d rest=%s",
                    user_id, streak, bonus, jackpot, rest_earned)

    held = srs.rest_held(user_id)
    following = xp_math.next_milestone(streak)
    return {
        "cleared": True,
        "already": paid is None,
        "day": today.isoformat(),
        "streak": streak,
        "longest": figures["longest"],
        "bonus": bonus,
        "jackpot": jackpot,
        "milestone": milestone,
        "tier": xp_math.clear_tier(milestone),
        "next_milestone": following,
        "next_jackpot": xp_math.jackpot_for(following),
        "rest": {"held": held, "earned": rest_earned, "next_at": _rest_next(streak, held)},
        "week": srs.week_row(user_id),
        # The month's sheet (plan 191): the thirty days the month's
        # ceremony inks, only on the day it plays.
        "month": srs.week_row(user_id, 30) if xp_math.clear_tier(milestone) == "month" else None,
        "xp": xp,
        "level": level,
        "tomorrow": _tomorrow(user_id, queue.level, queue),
    }


def _clear_late(user_id: str, day) -> dict:
    """終着, after the fact (plan 369): a day finished with no connection,
    paid on the streak it stood on that day, once, like any other.

    The queue as it stood then cannot be counted again -- its rows have
    moved, and a card missed at the end of that run is due once more by
    now -- so what is read is that the day was studied, and the device is
    believed on the rest: it emptied the queue it had been given
    (routes/offline.py), and told the learner so. Nothing new is trusted
    by it: every answer it rests on is the client's word already."""
    if not srs.studied_on(user_id, day):
        return {"cleared": False, "remaining": 0, "seconds_per_review": None, "preview": _clear_preview(0)}
    streak = srs.streak_on(user_id, day)
    milestone = xp_math.milestone_at(streak)
    bonus, jackpot = xp_math.day_clear_bonus(streak), xp_math.jackpot_for(milestone)
    paid = srs.record_day_clear(user_id, day, streak, bonus, jackpot, milestone)
    if paid is not None:
        events.record(user_id, "day_clear", {
            "streak": streak, "milestone": milestone, "tier": xp_math.clear_tier(milestone),
        })
        logger.info("late day cleared user_id=%s day=%s streak=%d", user_id, day.isoformat(), streak)
    return {"cleared": True, "already": paid is None, "day": day.isoformat(), "streak": streak,
            "bonus": bonus, "jackpot": jackpot, "milestone": milestone, "late": True}


@router.post("/api/today/rest/seen")
def post_today_rest_seen(user_id: str = Depends(get_user_id)):
    """運休 (plan 191): the learner has been told the rest days that kept
    their streak -- Today stops showing them."""
    srs.mark_rest_seen(user_id)
    return {"ok": True}


@router.get("/api/today/forecast")
def get_today_forecast(user_id: str = Depends(get_user_id)):
    """
    区間 (plan 135): what comes due each of the next seven days, today
    first -- the bars under the journey beside the desk's fare gate. Its
    own request rather than a field of /api/today, which the phone and
    the tab badge read on every visit and neither draws this. Today's
    bar is the gate's own total on the client, not this figure: the
    gate counts the lanes the queue can serve, this counts rows.
    """
    return {"days": srs.get_due_forecast(user_id, 7)}


# ── 発車案内 — the day ahead, for what the app says while closed (plan 156) ──
# The native shells schedule the daily nudge as dated notifications, one
# a day at the learner's hour, and hand a home or lock screen widget the
# figures it prints. Both are decided while the app is open and shown
# while it is not, so both need what the gate WILL hold at a time to
# come, not what it holds now. The device names the instants -- it
# alone knows its own time zone and the hour's daylight saving -- and
# this counts each the way /api/today counts now: the same lanes, the
# same level hold, the same ration of new cards.
#
# A count for tomorrow assumes nothing is reviewed in between. That is
# the one case in which it is ever read: any opening of the app plans
# again from the state it finds.
AHEAD_MAX_POINTS = 8
AHEAD_MAX_DAYS = 8
# A word the widget prints with its answer is one the learner will not
# be asked for sooner than this, in any mode.
SETTLED_DAYS = 7
AHEAD_WORDS = 8


def _instants(raw: str) -> list[datetime]:
    now = datetime.now(timezone.utc)
    # Counted before any is parsed: past the bound, none needs reading.
    parts = [p.strip() for p in raw.split(",") if p.strip()]
    if not parts or len(parts) > AHEAD_MAX_POINTS:
        raise HTTPException(status_code=422, detail=f"between 1 and {AHEAD_MAX_POINTS} instants")
    out = []
    for part in parts:
        try:
            t = datetime.fromisoformat(part.replace("Z", "+00:00"))
        except ValueError:
            raise HTTPException(status_code=422, detail=f"not an instant: {part}")
        if t.tzinfo is None:
            raise HTTPException(status_code=422, detail=f"an instant needs its offset: {part}")
        if not (now - timedelta(days=1) <= t <= now + timedelta(days=AHEAD_MAX_DAYS)):
            raise HTTPException(status_code=422, detail=f"out of range: {part}")
        out.append(t.astimezone(timezone.utc))
    return out


def _short_gloss(text: str) -> str:
    """The first sense or two of a gloss, short enough for a widget's
    one line: "soil; earth; ground" -> "soil; earth"."""
    parts = [p.strip() for p in (text or "").split(";") if p.strip()]
    gloss = "; ".join(parts[:2])
    return gloss if len(gloss) <= 32 or len(parts) < 2 else parts[0]


def _settled_word(source: str, raw_id: str, lang: str) -> dict | None:
    entry = card_index.entry_for(source, raw_id)
    if entry is None:
        return None
    if source == VOCAB:
        kanji = entry.get("kanji") or ""
        kana = (entry.get("kana") or "").split("/")[0].strip()
        jp, reading = (kanji, kana) if kanji else (kana, "")
        meaning = get_meaning(entry, lang, VOCAB_GLOSSES)
    elif source == KANJI:
        jp = entry.get("kanji") or ""
        # "ド・ト・つち": the character's readings, the first three.
        reading = "・".join((entry.get("kana") or "").split("・")[:3])
        meaning = get_meaning(entry, lang, KANJI_GLOSSES)
    else:
        return None
    if not jp or not meaning:
        return None
    return {"jp": jp, "reading": reading, "meaning": _short_gloss(meaning), "source": source}


def _settled_words(user_id: str, lang: str) -> list[dict]:
    now = datetime.now(timezone.utc)
    rows = srs.get_settled_cards(
        user_id, now + timedelta(days=SETTLED_DAYS), now.date().isoformat(), AHEAD_WORDS * 4,
        kinds=("vocab_", "kanji_"),
    )
    words = []
    for card_id, mode in rows:
        raw_id = unprefixed(card_id, user_id)
        loc = card_index.locate(raw_id, mode)
        if loc is None or loc[0] not in (VOCAB, KANJI):
            continue
        word = _settled_word(loc[0], raw_id, lang)
        if word:
            words.append(word)
        if len(words) >= AHEAD_WORDS:
            break
    return words


@router.get("/api/today/ahead")
def get_today_ahead(at: str = Query(..., description="comma-separated ISO instants, offset included"),
                    since: str | None = None, lang: str = "fr",
                    user_id: str = Depends(get_user_id)):
    """
    For each instant in `at`: what the gate will hold then -- the total,
    the new cards among it and the lanes, busiest first. With `since`
    (the learner's midnight, from the device), whether anything has
    been answered today. And the words a widget may print with their
    answer: known, and not asked for again this week.
    """
    instants = _instants(at)
    started = None
    if since:
        try:
            started = datetime.fromisoformat(since.replace("Z", "+00:00"))
        except ValueError:
            raise HTTPException(status_code=422, detail="since is not an instant")
        if started.tzinfo is None:
            raise HTTPException(status_code=422, detail="since needs its offset")

    due_rows = srs.get_due_rows(user_id, until=max(instants))
    personal = _personal_rows(user_id, due_rows)
    level = resolve_level(user_id)
    line = _hold_line(user_id, level)

    # The ration: what is left of today's pace for an instant today (the
    # pace's day is UTC, core/pace.py), a whole day's for any later one.
    # Drawn once at the larger budget and spent twice.
    pace = resolve_pace(user_id)
    today_new = later_new = OrderedDict()
    if pace is not None:
        pools = _new_pools(user_id, level, pace.target)
        if pools is not None:
            now_day = datetime.now(timezone.utc).date()
            today_new = _ration(pools, pace.remaining, _grammar_allowance(user_id, pools, now_day))
            later_new = _ration(pools, pace.target,
                                _grammar_allowance(user_id, pools, now_day + timedelta(days=1)))
    today_utc = datetime.now(timezone.utc).date()

    # 回復運転 (plan 217): what the gate will hold is the day's share
    # under the learner's ceiling or catch-up -- today's what is left of
    # it, a later day's a whole one -- and no new card on a day the plan
    # pauses them, nor today once the learner left them out (plan 362).
    # Without a ceiling, a point whose reviews would put the comeback
    # offer on the gate says so (`comeback`), and the notification
    # invites back rather than counting the backlog.
    plan = review_plan.read_plan(user_id)
    prefix = len(user_id) + 1
    row_of = {(r["card_id"][prefix:], r["mode"]): r for r in due_rows}
    load = None
    modes = learner_modes.read(user_id)

    points = []
    for t in instants:
        rows = [r for r in due_rows if r["next_review"] <= t]
        due = daily_queue.hold_above(daily_queue.lanes(user_id, rows, personal), line)
        if plan.cap is not None:
            if t.date() == today_utc:
                due = review_plan.cut(user_id, due, rows, plan).lanes
            else:
                due, _held = review_cap.share(due, row_of, plan.cap, 0, set(), t)
        offered = today_new if t.date() == today_utc else later_new
        if plan.no_new(t.date()):
            offered = OrderedDict()
        lanes, fresh = daily_queue.merge_new(due, offered)
        reviews = review_cap.owed(due, set())
        comeback = False
        if plan.cap is None and reviews > review_plan.COMEBACK_FLOOR:
            if load is None:
                load = review_plan.daily_load(user_id)
            comeback = reviews > review_plan.COMEBACK_LOADS * load
        breakdown = []
        for key, ids in lanes.items():
            lane = _label(key, modes)
            lane["count"] = len(ids)
            lane["new"] = fresh.get(key, 0)
            breakdown.append(lane)
        breakdown.sort(key=lambda lane: -lane["count"])
        points.append({
            "at": t.isoformat(),
            "total": sum(len(ids) for ids in lanes.values()),
            "new": sum(fresh.values()),
            "lanes": breakdown,
            "comeback": comeback,
        })

    try:
        spr = srs.get_review_pace(user_id)
    except Exception:
        logger.exception("review pace failed")
        spr = None
    try:
        words = _settled_words(user_id, lang)
    except Exception:
        # A widget without its word is a smaller widget, not a broken one.
        logger.exception("settled words failed")
        words = []
    return {
        "points": points,
        "seconds_per_review": spr,
        "rode_today": srs.reviewed_since(user_id, started) if started else None,
        "words": words,
    }


def _queue_cards(user_id: str, picked: list[tuple], personal: dict, lang: str, riding: bool) -> list[dict]:
    """The queue's cards as the client draws them: each (lane key, raw
    id) of `picked` built by its own section, with its stage, its rating
    preview, its lane, its bar and the lesson a first meeting opens on.
    The run's batch and the pack a phone keeps for the coming days (plan
    369, routes/offline.py) are built here alike. `riding`: the learner
    is on the basics, whose unit each card names."""
    # One bulk lookup per mode for just the handful being served, exactly
    # as the section endpoints do -- so every card arrives carrying its
    # own stage and full rating preview and the client never has to ask
    # again mid-review.
    by_mode: dict[str, list[str]] = defaultdict(list)
    for key, raw_id in picked:
        by_mode[key[-1]].append(raw_id)

    states: dict = {}
    previews: dict = {}
    progresses: dict = {}
    for mode, ids in by_mode.items():
        card_ids = prefixed(ids, user_id)
        states.update({(cid, mode): v for cid, v in srs.get_bulk_stats(card_ids, mode).items()})
        previews.update({(cid, mode): v for cid, v in srs.preview_reviews_bulk(card_ids, mode, user_id).items()})
        progresses.update({(cid, mode): v for cid, v in ladder_positions(card_ids, mode).items()})

    modes = learner_modes.read(user_id)
    cards = []
    for key, raw_id in picked:
        mode = key[-1]
        card_id = f"{user_id}:{raw_id}"
        stage = states.get((card_id, mode))
        preview = previews.get((card_id, mode))

        if key[0] == daily_queue.SECTION:
            _, source, deck_key, _ = key
            card = _build_section_card(source, deck_key, raw_id, mode, lang, stage, preview,
                                       progresses.get((card_id, mode)))
        else:
            _, deck_id, deck_name, _ = key
            row = personal[raw_id]
            if row.get("pool"):
                card = build_pool_card(raw_id, mode, lang, stage, preview)
            else:
                card = build_personal_card(row, raw_id, mode, stage, preview)
            if card is not None:
                # `source` stays "custom", as decks.py set it: the
                # frontend's structureKeyOf reads that exact string to
                # know a card carries its fields under `fields` keyed by
                # its structure's own names. Which DECK it came from is
                # display information and rides alongside.
                card["deck"] = deck_name
                card["deck_id"] = deck_id

        if card is not None:
            # What the queue shows above the card so the learner knows
            # which part of their study this came from. The section
            # screens have a header for this; the queue has to carry it.
            card["lane"] = _label(key, modes)
            # 基礎 (plan 186e): the course's unit a card belongs to, for
            # a learner riding it.
            unit = basics.unit_of(raw_id) if riding and key[0] == daily_queue.SECTION else None
            if unit is not None:
                card["basics"] = _unit_label(unit)
            cards.append(card)
    # Each card's bar, new to mastered (plan 147).
    srs.attach_progress(cards, user_id)
    mark_tutorials(cards, user_id)
    mark_glyph_tours(cards, user_id, lang)
    return cards


@router.get("/api/today/cards")
def get_today_cards(count: int = Query(10, ge=1, le=MAX_BATCH), exclude: str = Query("", max_length=EXCLUDE_MAX), lanes: str = "", lang: str = "fr",
                    only: str = "", quota: str = "", unit: str = "", extra: bool = False,
                    user_id: str = Depends(get_user_id)):
    """
    The queue itself: up to `count` due cards, mixed across sections and
    personal decks, each carrying the mode it must be reviewed under.

    `exclude` is what the client already holds but has not answered yet,
    same contract as every section's /cards endpoint -- except that here
    each token is "rawid|mode", not a bare id.

    The mode has to be part of it. A section session has one mode, so an
    id identifies a card unambiguously; this queue can hold the same card
    under two modes, and excluding by bare id would silently drop the
    one the learner has NOT seen along with the one they have. `|` is
    the separator because neither a card id nor a registry mode key can
    contain one.

    `only` is one raw id, and it serves that card alone -- what the
    dictionary panel's "review this card" boards for an entry it has
    just told the reader is due. It is not a lane filter: `lanes` and
    the level rule shape what a mixed DAY serves, and a learner who
    pressed the action on one entry is not asking for a day. The credit
    gate still applies, because a card that cannot be paid for cannot be
    paid for wherever it was started from.

    `unit` is a unit of the basics (plan 186g), boarded from its station
    on the Learn gate: that unit's cards alone, its due reviews first and
    then the cards never met in the order the course deals them -- its
    rules, each opening on its lesson, then its words, then its kanji --
    in the learner's lines, whatever the day's ration or the learner's
    level, since they chose the unit. Like `only`, not a day.

    `extra` is the run past the day's share (plan 217): the reviews the
    learner's ceiling or catch-up held back today, boarded on purpose
    from a cleared gate -- the ceiling is a default, never a lock, as the
    pace's 臨時列車 is. It serves the due reviews uncut and no new card.
    """
    count = max(1, min(count, MAX_BATCH))
    # The day's never-met rules, each a lesson: spaced out in the batch
    # (daily_queue.space_rules, plan 222).
    new_rules: set[str] = set()

    due_rows = srs.get_due_rows(user_id)
    personal = _personal_rows(user_id, due_rows)
    all_lanes = daily_queue.lanes(user_id, due_rows, personal)
    level = resolve_level(user_id)
    riding = _riding_basics(level)
    if unit:
        return _unit_cards(user_id, unit, all_lanes, due_rows, count, exclude, lang)
    if only:
        chosen = daily_queue.keep_card(all_lanes, only)
    else:
        # The ration rides with the reviews (plan 098): drawn again per
        # batch against what is left of the pace by now, so a run that
        # has met three new cards is offered three fewer. The lane
        # choice applies to it like any lane -- a switched-off line
        # offers nothing new either.
        due = daily_queue.hold_above(all_lanes, _hold_line(user_id, level))
        if extra:
            merged = due
        else:
            # The day's share (plan 217), cut as the gate cut it: the
            # run serves what the gate counted.
            plan = review_plan.read_plan(user_id)
            # Nor a new card the learner left out of the day (plan 362).
            declined = plan.new_declined(datetime.now(timezone.utc).date())
            new_lanes = OrderedDict() if declined else _new_lanes(user_id, level, plan)
            new_rules = {raw_id for key, ids in new_lanes.items()
                         if key[1] == daily_queue.GRAMMAR for raw_id in ids}
            merged, _fresh = daily_queue.merge_new(
                review_plan.cut(user_id, due, due_rows, plan).lanes, new_lanes,
            )
        chosen = daily_queue.keep_lanes(merged, daily_queue.parse_lane_ids(lanes))
    chosen = daily_queue.drop_seen(chosen, daily_queue.parse_exclude(exclude))
    if quota and not only:
        # A run of a chosen length (plan 135): what each lane still owes
        # it, as the run counts it, and nothing past that.
        chosen = daily_queue.keep_quota(chosen, daily_queue.parse_quota(quota))
    # Under enforcement a run stops at the balance -- at its worth of
    # PAID cards (plan 069, and _affordable above): the free cards go
    # on being served, so an empty balance ends the run only once the
    # kana reviews in it are cleared too. Max has no balance to stop at,
    # and in shadow mode the queue is untouched.
    cost = _pricer(user_id, due_rows)
    picked = _affordable(user_id, daily_queue.space_rules(daily_queue.interleave(chosen, count), new_rules), cost)
    if not picked:
        return {"cards": [], "beyond": 0}
    # 残り — what the queue still holds past this batch and past what
    # the client already has in hand, as the queue would serve it (the
    # balance's cut included). The run's "left" count is this plus the
    # cards it holds unanswered, measured afresh at every batch: the
    # gate's total less what was cleared is a snapshot, and it read 0
    # while the queue went on serving -- a card rated a miss is due
    # again minutes later, and others fall due as the run goes on.
    owed = sum(len(ids) for ids in chosen.values())
    beyond = len(_affordable(user_id, daily_queue.interleave(chosen, owed), cost)) - len(picked)

    cards = _queue_cards(user_id, picked, personal, lang, riding)
    logger.info(
        "today queue user_id=%s lanes=%d chosen=%s requested=%d served=%d",
        user_id, len(chosen), only or lanes or "all", count, len(cards),
    )
    return {"cards": cards, "beyond": beyond}


def _unit_cards(user_id: str, unit_id: str, all_lanes, due_rows, count: int, exclude: str, lang: str) -> dict:
    """One unit of the basics as a run (plan 186g): see get_today_cards'
    `unit`. A card due under another mode than its line's primary one
    rides too -- it is the unit's card, and it is due."""
    n = next((i for i, u in enumerate(basics.units()) if u["id"] == unit_id), None)
    if n is None:
        raise HTTPException(status_code=404, detail="no such unit")
    lines = lines_or_all(_profile_row(user_id)[9])
    modes = learner_modes.read(user_id)
    sources = [source for source in basics.SOURCES if source in lines]
    ids = {raw_id for source in sources for raw_id in basics.units()[n]["cards"][source]}
    skip = daily_queue.parse_exclude(exclude)
    due = daily_queue.drop_seen(
        OrderedDict((key, [rid for rid in held if rid in ids]) for key, held in all_lanes.items()
                    if key[0] == daily_queue.SECTION),
        skip,
    )
    order = daily_queue.interleave(due, sum(len(v) for v in due.values()))
    held = {(rid, key[-1]) for key, rid in order}
    for source in sources:
        unit_ids = basics.units()[n]["cards"][source]
        mode = primary_mode(source, modes)
        fresh = srs.get_new_cards(mode, limit=len(unit_ids), card_ids=prefixed(unit_ids, user_id), ordered=True)
        key = (daily_queue.SECTION, source, basics.LEVEL, mode)
        order += [(key, rid) for rid in (unprefixed(cid, user_id) for cid in fresh)
                  if (rid, mode) not in skip and (rid, mode) not in held]
    cost = _pricer(user_id, due_rows)
    picked = _affordable(user_id, order[:count], cost)
    if not picked:
        return {"cards": [], "beyond": 0}
    beyond = len(_affordable(user_id, order, cost)) - len(picked)
    by_mode: dict[str, list[str]] = defaultdict(list)
    for key, raw_id in picked:
        by_mode[key[-1]].append(f"{user_id}:{raw_id}")
    states: dict = {}
    previews: dict = {}
    progresses: dict = {}
    for mode, card_ids in by_mode.items():
        states.update({(cid, mode): v for cid, v in srs.get_bulk_stats(card_ids, mode).items()})
        previews.update({(cid, mode): v for cid, v in srs.preview_reviews_bulk(card_ids, mode, user_id).items()})
        progresses.update({(cid, mode): v for cid, v in ladder_positions(card_ids, mode).items()})
    cards = []
    for key, raw_id in picked:
        _, source, deck_key, mode = key
        card_id = f"{user_id}:{raw_id}"
        stage = states.get((card_id, mode))
        preview = previews.get((card_id, mode))
        card = _build_section_card(source, deck_key, raw_id, mode, lang, stage, preview,
                                   progresses.get((card_id, mode)))
        if card is None:
            continue
        card["lane"] = _label(key, modes)
        card["basics"] = _unit_label(n)
        cards.append(card)
    logger.info("basics unit run user_id=%s unit=%s served=%d", user_id, unit_id, len(cards))
    srs.attach_progress(cards, user_id)
    mark_tutorials(cards, user_id)
    mark_glyph_tours(cards, user_id, lang)
    return {"cards": cards, "beyond": beyond}


def _note_unit_done(user_id: str, raw_id: str) -> None:
    """基礎 (plan 186f): a first review that leaves its unit of the
    basics with nothing unmet in the learner's lines is that unit done,
    recorded as `basics_unit_done`. Only a course card's first review at
    N5 asks, and nothing here may fail the review."""
    unit = basics.unit_of(raw_id)
    if unit is None:
        return
    try:
        if not _riding_basics(resolve_level(user_id)):
            return
        course = _course(user_id, lines_or_all(_profile_row(user_id)[9]))
        if all(n != unit for _, _, n in course):
            events.record(user_id, "basics_unit_done", {"unit": unit + 1})
    except Exception:
        logger.exception("basics unit check failed")


@router.post("/api/today/basics/skip")
def post_basics_skip(user_id: str = Depends(get_user_id)):
    """Skip the basics (plan 186f), for a learner who knows them: every
    course card not yet met is marked known, in its line's primary mode,
    as the level rule marks the stops behind a level -- a row that exists
    is left alone, the first checks spread over the same weeks -- and the
    ration goes on to the rest of N5. Undone by nothing but study, as the
    level rule is; a card the learner is shown again and misses comes back
    like any other."""
    level = resolve_level(user_id)
    if not _riding_basics(level):
        return {"markedKnown": 0, "basics": None}
    at = _basics_status(user_id, level)
    marked = 0
    modes = learner_modes.read(user_id)
    for source in basics.SOURCES:
        marked += srs.seed_known(prefixed(basics.course_ids(source), user_id), primary_mode(source, modes),
                                 spread_days=level_rule.SPREAD_DAYS)
    if at and not at.get("done"):
        events.record(user_id, "basics_skipped", {"unit": at["unit"]})
    logger.info("basics skipped user_id=%s marked_known=%d", user_id, marked)
    return {"markedKnown": marked, "basics": _basics_status(user_id, level)}


class TodayReviewPayload(BaseModel):
    card_id: str = Field(max_length=CARD_ID_MAX)
    mode: str = Field(max_length=MODE_MAX)
    quality: int
    prev_stage: str | None = None
    # How long ago the card was answered, in seconds, by the device's own
    # clock, for an answer that waited there (plan 368, core/answers.py).
    late_s: int | None = Field(default=None, ge=0, le=answers.LATE_BOUND_S)


@router.post("/api/today/review")
def post_today_review(
    payload: TodayReviewPayload,
    user_id: str = Depends(get_user_id),
    idempotency_key: str | None = Header(default=None, max_length=once.KEY_MAX),
):
    """
    Same contract as every section's review endpoint. It exists as its
    own route rather than dispatching to theirs because the queue is
    mixed-mode: the client would otherwise have to know which of six
    endpoints a given card belongs to, and getting that wrong is silent.

    The mode is validated against the registry here for the same reason
    require_mode exists on the section endpoints -- an unrecognised key
    would otherwise materialise a card_modes row under a garbage mode,
    and nothing downstream would ever look at it again.
    """
    m = try_resolve(payload.mode)
    if m is None or not m.graded:
        raise HTTPException(status_code=400, detail=f"Invalid mode: {payload.mode!r}")

    card_id = f"{user_id}:{payload.card_id}"

    # Counted once, however often it arrives, and dated when it was
    # given (plan 368, core/answers.py).
    def write(key, at):
        s = srs.review(card_id, payload.mode, payload.quality, key=key, at=at)
        # The fare, charged only now that the scheduler has accepted the
        # review (plan 069): a rejected review is not a ride. The plan's
        # price for a card met or back (credits.card_fare) -- see
        # _review_source, which is careful to price the CARD and not the
        # mode key the client chose to send -- and nothing on a learning
        # step's repeat.
        fare = credits.spend_review(user_id, _review_source(payload.card_id, payload.mode), s, card_id)
        if payload.prev_stage in (None, "new"):
            _note_unit_done(user_id, payload.card_id)
        return {
            "card_id": payload.card_id,
            "interval": s["interval"],
            "next_review": s["next_review"],
            "xp_earned": s["xp_earned"],
            "leveled_up": s["leveled_up"],
            "new_level": s["new_level"],
            "stage": s["stage"],
            "credits": fare,
        }

    answer = answers.answer_once(user_id, "/api/today/review", idempotency_key, card_id, payload.mode, payload.late_s, write)
    return {"card_id": payload.card_id, **answer}


# A saved queue is at most a couple of batches (MAX_BATCH each), so this
# is generous; it only exists so one request cannot ask about a deck.
MAX_STALE_CHECK = 200


class SavedCard(BaseModel):
    card_id: str = Field(max_length=CARD_ID_MAX)
    mode: str = Field(max_length=MODE_MAX)
    # One of the day's new cards, saved in the day's own run (plan 362).
    new: bool = False


class StaleCheckPayload(BaseModel):
    cards: list[SavedCard] = Field(default_factory=list, max_length=MAX_STALE_CHECK)


@router.post("/api/today/stale")
def post_today_stale(payload: StaleCheckPayload, user_id: str = Depends(get_user_id)):
    """
    Which of a saved queue's cards have been answered since it was saved.

    Every study screen keeps its queue in the browser and resumes it on
    the next visit, so a card can wait there for days -- and in the
    meantime be answered in Today, in another section that holds the
    same card (N5 vocab and a theme share ids), on another device, or in
    the stamp that holds the queue after a rating while the learner
    walks away. Replayed as saved, it came back days before it was due.
    The client asks here before it resumes a saved queue and drops
    whatever comes back (hooks/useCardSession.js).

    Here rather than on each section's router because the question is
    the same for all of them -- a card's schedule is its (id, mode) row
    whichever screen served it -- and because Today, being mixed-mode,
    already speaks in (id, mode) pairs. Scoped by the caller's own
    prefix like every review endpoint, so it can only ever read the
    caller's rows.

    A new card of the day's run is stale too once the day holds none
    (Plan.no_new): saved before the learner left them out of it (plan
    362), it would be dealt all the same.
    """
    pairs = [(f"{user_id}:{c.card_id}", c.mode) for c in payload.cards]
    stale = set(srs.get_stale(pairs))
    fresh = {pair for pair, c in zip(pairs, payload.cards) if c.new}
    if fresh and review_plan.read_plan(user_id).no_new(datetime.now(timezone.utc).date()):
        stale |= fresh
    return {"stale": [
        {"card_id": unprefixed(card_id, user_id), "mode": mode}
        for card_id, mode in pairs if (card_id, mode) in stale
    ]}
