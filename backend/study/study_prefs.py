"""
好み — the small switches of how a run behaves (plan 348).

Réglages › Personalize holds a learner's switches, each on or off, kept
on the account (user_profiles.study_prefs, NULL for never chosen) so they
follow the learner between devices:

  stage_before_reveal  the card's stage word and progress band while its
                       question stands (off: drawn only once answered)
  kanji_tour           the discovery tour before a kanji never met
                       (study/glyph_tour.py; off: straight to its card)
  kana_tour            the same for a kana

Every switch reads on until the learner turns it off, so a learner who
never opens the page sees no change. A new switch is one line of
DEFAULTS here, of `PREF_KEYS` in frontend/src/domain/studyPrefs.js
(tests/test_study_prefs.py holds the two equal) and its locale lines.
Pure here; routes/profile.py stores it, core/learner_study_prefs.py reads
it for the server's own use (the tours).
"""

# Each switch and what it reads as when the learner never chose.
DEFAULTS: dict[str, bool] = {
    "stage_before_reveal": True,
    "kanji_tour": True,
    "kana_tour": True,
}
KEYS = tuple(DEFAULTS)


def clean(value):
    """A client's {key: bool} -> the stored map; None stays None (the
    field was not sent). Raises ValueError on a key not on offer or a
    value that is not a boolean, so a validator can hand it straight on."""
    if value is None:
        return None
    if not isinstance(value, dict):
        raise ValueError("must be a map of switch to true or false")
    out = {}
    for key, on in value.items():
        if key not in DEFAULTS:
            raise ValueError(f"unknown switch {key!r}; must be among {', '.join(KEYS)}")
        if not isinstance(on, bool):
            raise ValueError(f"{key} must be true or false")
        out[key] = on
    return out


def resolve(stored) -> dict[str, bool]:
    """Every switch answered: the learner's choice, the default where they
    made none. A stored key no longer offered is dropped."""
    stored = stored if isinstance(stored, dict) else {}
    return {
        key: stored[key] if isinstance(stored.get(key), bool) else default
        for key, default in DEFAULTS.items()
    }
