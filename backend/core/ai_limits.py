"""
The model features' daily allowances, by plan (plan 342).

The owner's table (docs/business/tsuji-costs.xlsx, "AI worst case";
docs/business/strategie-monetisation.md, "L'IA : limites et plafond, mais
rien n'est bloqué"): each feature a model serves has its allowance a
local day on each plan, and over all of them a ceiling on what the day's
calls may cost the business, per learner, in dollars of model time. The
learner never sees the ceiling: it only stops an abuser, and it is what
guarantees no subscriber costs more than they pay.

Past an allowance nothing is refused: translation, conversation and the
analyser each go on in their version without the model (the routes'
own fall-backs), and only what the model alone does (free talk, a new
deep explanation, a song's lyrics sorted) waits for the next day.

-- Shadow mode, as the credits ----------------------------------------
Until CREDITS_ENFORCE=1 the routes keep the ceilings they had
(`today`, each route's own constant): nobody is cut from thirty
compositions a day to three while nothing is sold. What is recorded is
what the plan's allowance and the ceiling would have done -- `plan_limit`
and `plan_over` on every `ai_use`, and `ai_ceiling` the first time a
learner's day crosses their ceiling -- which is what is read before
enforcement. Under enforcement `ceiling()` answers the plan's allowance
and core/daily_limit.claim treats a day past the cost ceiling as past
every allowance.

A feature the owner's table does not list (a song heard, a video's kind,
the operator's paper and text generation, gone from the learner's path)
keeps its route's ceiling on every plan, and counts towards the cost
ceiling like any other.
"""
from core import credits

# feature (core/daily_limit's key) -> {plan: units a local day}
AI_LIMITS = {
    "composition":         {"free": 3, "pro": 15, "max": 25},   # a sentence reviewed
    "translation_review":  {"free": 3, "pro": 15, "max": 25},   # a sentence reviewed
    "conversation_talk":   {"free": 6, "pro": 18, "max": 30},   # a line of free talk
    "conversation_review": {"free": 2, "pro": 8, "max": 15},    # a translated reply reviewed
    "ask":                 {"free": 5, "pro": 20, "max": 40},   # a question to the tutor (問)
    "deep_analysis":       {"free": 5, "pro": 15, "max": 30},   # an explanation the cache lacked
    "ocr":                 {"free": 1, "pro": 5, "max": 15},    # a photo read
    "line_translation":    {"free": 2, "pro": 8, "max": 20},    # a block of 20 lines translated
    "lyrics_sort":         {"free": 0, "pro": 2, "max": 5},     # a song's lines sorted
    "exam_study":          {"free": 15, "pro": 40, "max": 80},  # a sat question translated (plan 354)
}

# What a learner's model calls may cost a local day, in dollars.
COST_CEILING_USD = {"free": 0.01, "pro": 0.08, "max": 0.10}

# daily_usage's key for the day's cost, counted in micro-dollars (an
# INTEGER column; a dollar is 1,000,000). Not a feature anybody claims.
COST_FEATURE = "ai_cost"
MICRO = 1_000_000


def plan_limit(feature: str, plan: str) -> int | None:
    """The plan's allowance for `feature`, or None when the table names
    none (the route's own ceiling holds on every plan)."""
    row = AI_LIMITS.get(feature)
    return None if row is None else row.get(plan, row["free"])


def ceiling(plan: str, feature: str, today: int) -> int:
    """The allowance a route holds a call to: its own `today` in shadow
    mode, the plan's under enforcement (the module docstring)."""
    if not credits.ENFORCE:
        return today
    limit = plan_limit(feature, plan)
    return today if limit is None else limit


def cost_ceiling_micro(plan: str) -> int:
    return round(COST_CEILING_USD.get(plan, COST_CEILING_USD["free"]) * MICRO)
