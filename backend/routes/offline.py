"""離線 -- the coming days, made ahead for a phone with no connection
(plan 374).

Three requests, asked in the background while there is a connection:

  GET  /api/offline/pack    what the coming days hold: every review due
                            over them with its scheduler state, and each
                            day's new cards. No card is built, so it is
                            the gate's own reading and little more.
  POST /api/offline/cards   the cards themselves, a few at a time: what
                            /api/today/cards serves, with what a card asks
                            for once in hand (its strip, the page after a
                            miss, its entry in the dictionary, Construire's
                            right answers, the ladder's next exercises). The device keeps them, so a
                            day later it asks only for the new ones.
  GET  /api/offline/games   a few deals of the solo games that need no
                            dictionary, at one level.

Nothing is written here. The answers come back through the routes they
always do, dated (core/answers.py), a day finished through POST
/api/today/clear, a game through its own /done.
"""
import copy
import logging
import random
from collections import OrderedDict, defaultdict
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field

from core import learner_card_contents, learner_modes, review_plan
from core.auth import CARD_ID_MAX, MODE_MAX, get_user_id, prefixed
from core.pace import resolve_pace
from core.srs_instance import srs
from core.user_level import resolve_level
from routes import favorites, today
from routes import games as solo
from routes.grammar import _build_ladder_card
from srs import ladder
from srs import xp as xp_math
from srs.models import CardState
from study import card_index, daily_queue, games, grammar_ladder, offline_pack, review_cap
from study.card_extras import extras_for, help_for, lang_of
from study.modes import GRAMMAR, KANA, KANJI, MODES, STATUS_MODES, VOCAB
from translations import spoken

logger = logging.getLogger(__name__)
router = APIRouter()

# The cards one request may ask for: each is built, and a ladder card
# once per exercise its week may ask.
MAX_CARDS = 10


def _state(state: CardState) -> list:
    """The scheduler's row, in the order domain/schedule.js reads it."""
    return [state.difficulty, state.stability, state.interval_days, state.repetitions, state.lapses,
            state.learning_step, int(state.is_learning), state.total_reviews, state.correct_reviews,
            state.last_quality]


def _clears(figures: dict) -> dict:
    """What clearing a day pays, by the streak it is cleared on: every
    streak the week can reach, kept or begun again."""
    here = figures["today"]
    reach = {*range(1, offline_pack.DAYS + 2), *range(here, here + offline_pack.DAYS + 1)}
    out = {}
    for streak in sorted(n for n in reach if n > 0):
        milestone = xp_math.milestone_at(streak)
        following = xp_math.next_milestone(streak)
        out[str(streak)] = {
            "streak": streak, "bonus": xp_math.day_clear_bonus(streak), "milestone": milestone,
            "jackpot": xp_math.jackpot_for(milestone), "tier": xp_math.clear_tier(milestone),
            "next_milestone": following, "next_jackpot": xp_math.jackpot_for(following),
            "next_rest": xp_math.next_rest_at(streak),
            "earns_rest": milestone is not None and milestone >= xp_math.REST_FROM,
        }
    return out


@router.get("/api/offline/pack")
def get_pack(user_id: str = Depends(get_user_id)):
    """What the next offline_pack.DAYS days hold. `rows` are the reviews,
    each a card, its mode, its lane, when it is due and its state, the
    ones owed now in the order the queue deals them and then by the hour
    they fall due; `more` how many past MAX_REVIEWS were left out.
    `days` is each day's new cards in their order, today's what is left
    of today's. The rest is what the gate prints of a day: the streak's
    payments, the week, the day's reviews so far."""
    now = datetime.now(timezone.utc)
    day = now.date()
    plan = review_plan.read_plan(user_id)
    level = resolve_level(user_id)
    due_rows = srs.get_due_rows(user_id, until=now + timedelta(days=offline_pack.DAYS))
    personal = today._personal_rows(user_id, due_rows)
    lanes = daily_queue.hold_above(daily_queue.lanes(user_id, due_rows, personal), today._hold_line(user_id, level))
    cut = len(user_id) + 1
    row_of = {(r["card_id"][cut:], r["mode"]): r for r in due_rows}

    owed, later = OrderedDict(), []
    for key, ids in lanes.items():
        for raw_id in ids:
            if row_of[(raw_id, key[-1])]["next_review"] <= now:
                owed.setdefault(key, []).append(raw_id)
            else:
                later.append((key, raw_id))
    first = daily_queue.interleave(owed, sum(len(v) for v in owed.values()))
    if plan.cap is not None:
        # Under a ceiling the share takes the rows still in memory first
        # (study/review_cap.rank), so those are the ones to carry.
        first.sort(key=lambda item: review_cap.rank(row_of[(item[1], item[0][-1])], now))
    later.sort(key=lambda item: row_of[(item[1], item[0][-1])]["next_review"])
    carried = [*first, *later][:offline_pack.MAX_REVIEWS]

    # The new cards, each day's dealt from what the day before it left.
    pace = resolve_pace(user_id)
    rations = [OrderedDict() for _ in range(offline_pack.DAYS)]
    if pace is not None:
        budgets = [0 if plan.no_new(day + timedelta(days=n)) else (pace.target if n else pace.remaining)
                   for n in range(offline_pack.DAYS)]
        pools = today._new_pools(user_id, level, max(1, sum(budgets))) if any(budgets) else None
        if pools is not None:
            allowances = [today._grammar_allowance(user_id, pools, day + timedelta(days=n))
                          for n in range(offline_pack.DAYS)]
            rations = offline_pack.rations_ahead(pools, budgets, allowances, today._ration)

    modes = learner_modes.read(user_id)
    labels = {}

    def lane_of(key) -> str:
        label = today._label(key, modes)
        labels[label["id"]] = label
        return label["id"]

    states: dict = {}
    by_mode: dict[str, list[str]] = defaultdict(list)
    for key, raw_id in carried:
        by_mode[key[-1]].append(raw_id)
    for mode, ids in by_mode.items():
        states.update({(cid[cut:], mode): v for cid, v in srs._load_states_bulk(prefixed(ids, user_id), mode).items()})

    spent, exempt = review_plan.spent_today(user_id, lanes) if plan.cap is not None else (0, set())
    rows = []
    for key, raw_id in carried:
        mode = key[-1]
        row = {"id": raw_id, "mode": mode, "lane": lane_of(key),
               "due": row_of[(raw_id, mode)]["next_review"].isoformat(), "s": _state(states[(raw_id, mode)])}
        if (raw_id, mode) in exempt:
            row["x"] = 1
        rows.append(row)
    days = []
    for n, ration in enumerate(rations):
        rules = {raw_id for key, ids in ration.items() if key[1] == GRAMMAR for raw_id in ids}
        days.append({
            "day": (day + timedelta(days=n)).isoformat(),
            "fresh": [{"id": raw_id, "mode": key[-1], "lane": lane_of(key)}
                      for key, raw_id in offline_pack.day_order(ration, rules)],
        })

    figures = srs.streak_figures(user_id)
    lifetime = srs.get_lifetime_xp(user_id)
    logger.info("offline pack user_id=%s rows=%d fresh=%d", user_id, len(rows), sum(len(d["fresh"]) for d in days))
    return {
        "issued_at": now.isoformat(),
        "rev": offline_pack.REV,
        "rows": rows,
        "more": len(first) + len(later) - len(carried),
        "days": days,
        "lanes": labels,
        "cap": plan.cap,
        "spent": spent,
        "cleared": srs.get_day_clear(user_id, day) is not None,
        "pace": pace.payload() if pace else None,
        "reviewed": srs.get_reviews_today_by_line(user_id),
        "streak": {
            "today": figures["today"], "current": figures["current"], "longest": figures["longest"],
            "held": srs.rest_held(user_id), "held_max": xp_math.REST_HELD_MAX,
            "clears": _clears(figures),
        },
        "week": srs.week_row(user_id, 30),
        "xp": lifetime,
    }


class PackCard(BaseModel):
    card_id: str = Field(max_length=CARD_ID_MAX)
    mode: str = Field(max_length=MODE_MAX)


class PackCards(BaseModel):
    cards: list[PackCard] = Field(min_length=1, max_length=MAX_CARDS)
    lang: str = Field(default="fr", max_length=8)


# The ladder's steps a week of passes can reach from each (srs/ladder.py's
# waits: ten minutes, an hour, then one, two and four days).
_WEEK_OF_STEPS = {
    0: (0, 1, 2, 3, 4, 5), 1: (1, 2, 3, 4, 5), 2: (2, 3, 4, 5), 3: (3, 4, 5, 6), 4: (4, 5, 6), 5: (5, 6),
    6: (6,), ladder.MASTERED: (ladder.MASTERED, ladder.RELAPSE_PICK, ladder.RELAPSE_BUILD),
    ladder.RELAPSE_PICK: (ladder.RELAPSE_PICK, ladder.RELAPSE_BUILD), ladder.RELAPSE_BUILD: (ladder.RELAPSE_BUILD,),
}


def _with_check(card: dict, level: str, lang: str) -> dict:
    """Construire's right answers beside its question, since the device
    judges it alone (domain/buildCheck.js)."""
    if card.get("build"):
        key = card["build"]["key"]
        found = grammar_ladder.build_answers(level, card["grammar"], key, lang)
        if found:
            card["build"] = {**card["build"], "answers": found}
    return card


def _ladder_steps(card: dict, state: CardState, lang: str) -> dict:
    """The exercises the point may ask this week after this one, by step:
    each a ladder card of its own, without the lesson they all share."""
    level, m = card["deck"], MODES[ladder.LADDER_MODE]
    entry = card_index.entry_for(GRAMMAR, card["card_id"])
    deck = [e for e in (card_index.entry_for(GRAMMAR, rid) for rid in card_index.raw_ids(GRAMMAR, level, m.key)) if e]
    out = {}
    here = ladder.step_of(state)
    for turn, step in enumerate(_WEEK_OF_STEPS[here]):
        ahead = copy.copy(state)
        ahead.total_reviews += turn
        if turn:
            ladder._place(ahead, step, datetime.now(timezone.utc))
            if step == here:
                continue
        built = _build_ladder_card(entry, level, deck, m, lang, None, None, ahead)
        if built is None:
            continue
        for shared in ("lesson", "review_preview", "stage"):
            built.pop(shared, None)
        out[str(step)] = _with_check(built, level, lang)
    return out


def _entries(cards: list[dict], user_id: str, lang: str) -> dict:
    """Each card's own entry in the dictionary, by its id: what the page
    facing a run on the desk is, and what a phone's magnifier opens. One
    the dictionary has none of (a card a learner wrote) is absent."""
    out = {}
    for source in (KANA, KANJI, VOCAB, GRAMMAR):
        decks = {c["card_id"]: c.get("deck") for c in cards if c.get("source") == source}
        states = srs.get_states_for(prefixed(list(decks), user_id), STATUS_MODES[source])
        for raw_id, deck in decks.items():
            entry = card_index.entry_for(source, raw_id)
            if entry is None:
                continue
            kind = source
            if source == KANA:
                # The script the run opens it under (study/CardPrompt.jsx).
                kind, key = "hiragana" if (deck or "").startswith("hiragana") else "katakana", entry["kana"]
            elif source == VOCAB:
                key = f"{entry.get('kanji', '')}{favorites.VOCAB_SEP}{entry.get('kana', '')}"
            else:
                key = entry["kanji"] if source == KANJI else raw_id
            row = favorites._resolve(kind, key, lang, states, user_id)
            if row is not None:
                out[raw_id] = row
    return out


@router.post("/api/offline/cards")
def post_cards(payload: PackCards, user_id: str = Depends(get_user_id)):
    """The cards asked for, as the day's run serves them, each with what
    it asks for once in hand. One the learner no longer holds is absent."""
    lang = spoken(payload.lang)
    asked = list(dict.fromkeys((c.card_id, c.mode) for c in payload.cards if c.mode in MODES))
    rows = [{"card_id": f"{user_id}:{raw_id}", "mode": mode} for raw_id, mode in asked]
    personal = today._personal_rows(user_id, rows)
    lanes = daily_queue.lanes(user_id, rows, personal)
    picked = [(key, raw_id) for key, ids in lanes.items() for raw_id in ids]
    cards = today._queue_cards(user_id, picked, personal, lang, today._riding_basics(resolve_level(user_id)))
    on_ladder = [c for c in cards if c["mode"] == ladder.LADDER_MODE]
    if on_ladder:
        states = srs._load_states_bulk(prefixed([c["card_id"] for c in on_ladder], user_id), ladder.LADDER_MODE)
        for card in on_ladder:
            card["steps"] = _ladder_steps(card, states[f"{user_id}:{card['card_id']}"], lang)
    for card in cards:
        if card.get("source") == GRAMMAR:
            _with_check(card, card["deck"], lang)
    ids = [c["card_id"] for c in cards]
    chosen = learner_card_contents.read(user_id)
    return {
        "cards": cards,
        "extras": extras_for(ids, chosen, lang_of(lang)) if any(chosen.values()) else {},
        "help": help_for(ids, lang_of(lang)),
        "entries": _entries(cards, user_id, lang),
    }


# ── The games ─────────────────────────────────────────────────────────

@router.get("/api/offline/games")
def get_games(
    level: Literal["N5", "N4", "N3", "N2", "N1"],
    lang: str = Query("en", max_length=8),
    user_id: str = Depends(get_user_id),
):
    """offline_pack.DEALS deals of each game a device plays by itself, at
    one level: what /api/games/{game}/{level} deals, on the learner's own
    words. No game is started by it, so none is counted."""
    words, kanji = solo._met(user_id, "karuta", level), solo._met(user_id, "pieces", level)
    rng = random.Random()
    return {"games": {
        game: [games.deal(game, level, spoken(lang), kanji if game == "pieces" else words, rng)
               for _ in range(offline_pack.DEALS)]
        for game in games.OFFLINE if level in games.OFFERED[game]
    }}
