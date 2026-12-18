"""
好み — the small choices of how a run behaves (plan 349).

Réglages › Personalize holds a learner's choices, kept on the account
(user_profiles.study_prefs, NULL for never chosen) so they follow the
learner between devices:

  stage_before_reveal  the card's stage word and progress band, and a
                       grammar point's ring, while its question stands
                       (off: drawn only once answered)
  kanji_tour           the discovery tour before a kanji never met
                       (study/glyph_tour.py; off: straight to its card)
  kana_tour            the same for a kana
  tour_trace           the tour's tracing stop (off: read, then words)
  grammar_tour         the tour before a grammar point never met
                       (routes/grammar.mark_tutorials; off: its card)
  breakdown_romaji     the rōmaji beside each word of a breakdown
  auto_reveal          seconds a flip card waits before it turns by
                       itself; 0 never

Each reads its default until the learner chooses, and every default is
the app as it was, so a learner who never opens the page sees no change.
A new choice is one line of DEFAULTS (and, past on/off, of CHOICES) here,
of `PREF_DEFAULTS` in frontend/src/domain/studyPrefs.js
(tests/test_study_prefs.py holds the two equal) and its locale lines.
Pure here; routes/profile.py stores it, core/learner_study_prefs.py reads
it for the server's own use (the tours).
"""

# Each choice and what it reads as when the learner never chose.
DEFAULTS: dict[str, bool | int] = {
    "stage_before_reveal": True,
    "kanji_tour": True,
    "kana_tour": True,
    "tour_trace": True,
    "grammar_tour": True,
    "breakdown_romaji": False,
    "auto_reveal": 0,
}
KEYS = tuple(DEFAULTS)

# The values a choice may take: a switch's two, or the closed set of a
# choice that is not on or off.
CHOICES: dict[str, tuple] = {
    key: (True, False) for key, default in DEFAULTS.items() if isinstance(default, bool)
} | {
    "auto_reveal": (0, 5, 10, 20),
}


def _allowed(key: str, value) -> bool:
    # True == 1 in Python: the type is the default's, so a switch takes
    # no number and a delay no boolean.
    return type(value) is type(DEFAULTS[key]) and value in CHOICES[key]


def clean(value):
    """A client's {key: value} -> the stored map; None stays None (the
    field was not sent). Raises ValueError on a key not on offer or a
    value it may not take, so a validator can hand it straight on."""
    if value is None:
        return None
    if not isinstance(value, dict):
        raise ValueError("must be a map of choice to value")
    out = {}
    for key, chosen in value.items():
        if key not in DEFAULTS:
            raise ValueError(f"unknown choice {key!r}; must be among {', '.join(KEYS)}")
        if not _allowed(key, chosen):
            raise ValueError(f"{key} must be one of {', '.join(map(str, CHOICES[key]))}")
        out[key] = chosen
    return out


def resolve(stored) -> dict:
    """Every choice answered: the learner's, the default where they made
    none or the stored value is no longer on offer."""
    stored = stored if isinstance(stored, dict) else {}
    return {
        key: stored[key] if key in stored and _allowed(key, stored[key]) else default
        for key, default in DEFAULTS.items()
    }
