"""What a model call costs, in dollars (plan 342).

The one table of model prices: scripts/llm_cost_model.py (the estimate)
and scripts/llm_usage_report.py (the measurement) read it from here, and
so does the request path, which totals what each learner's calls cost a
day against their plan's ceiling (core/ai_limits.py). It lived in the
cost model until then; the request path does not import scripts/.

Prices are $ per 1M tokens, as published in September 2026. They move;
this is the one thing here with a short shelf life.
"""

# name -> (input $/1M, output $/1M)
PRICES = {
    "Qwen3.7 Flash":         (0.03, 0.13),
    "GPT-5-nano":            (0.05, 0.40),
    "Gemini 2.5 Flash-Lite": (0.10, 0.40),
    "GPT-5.6 Luna":          (0.20, 1.20),
    "Gemini 3.1 Flash-Lite": (0.25, 1.50),
    "GPT-5-mini":            (0.25, 2.00),
    "Gemini 3.5 Flash-Lite": (0.30, 2.50),
    "DeepSeek V4 Flash":     (0.44, 1.32),
    "Claude Haiku 4.5":      (1.00, 5.00),
    "Claude Sonnet 5":       (2.00, 10.00),
}

# The API model id a provider bills under -> the PRICES row above.
# Only ids this project can actually be configured with, and only where
# a published price was found: scripts/llm_usage_report.py totals an
# unknown id's tokens and declines to guess what they cost, which is the
# correct answer for a report until someone reads the invoice.
MODEL_IDS = {
    "gemini-3.1-flash-lite": "Gemini 3.1 Flash-Lite",
    "gemini-2.5-flash-lite": "Gemini 2.5 Flash-Lite",
    "gpt-5-mini": "GPT-5-mini",
    "gpt-5-nano": "GPT-5-nano",
    "claude-haiku-4-5": "Claude Haiku 4.5",
    "claude-sonnet-5": "Claude Sonnet 5",
}

# Cached input bills at about a tenth of the price (both providers).
CACHE_READ_RATE = 0.10

# What a learner's ceiling prices a call of an unknown model at: the
# primary's price (the "AI worst case" sheet's), never nothing. A ceiling
# that read an unpriced model as free would stop no abuse at all.
FALLBACK = "Gemini 3.1 Flash-Lite"


def price_of(model_id: str) -> tuple[float, float] | None:
    """(input, output) $/1M for a billed model id, or None when unknown.
    A provider's prefix (`models/`, `google/`) is not part of the id."""
    name = MODEL_IDS.get(model_id) or MODEL_IDS.get((model_id or "").rsplit("/", 1)[-1])
    return PRICES.get(name) if name else None


def call_cost(model_id: str, tokens_in: int, tokens_out: int, cached: int = 0) -> float:
    """What one billed response cost, in dollars: the input at its price,
    the cached part of it at CACHE_READ_RATE, the output (reasoning
    included, which providers bill as output) at its own. An unknown
    model is priced as FALLBACK."""
    pin, pout = price_of(model_id) or PRICES[FALLBACK]
    cached = max(0, min(cached, tokens_in))
    return ((tokens_in - cached) * pin + cached * pin * CACHE_READ_RATE + tokens_out * pout) / 1_000_000
