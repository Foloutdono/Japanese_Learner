// ── 好み — the learner's switches of how a run behaves (plan 348) ──
// The client's half of backend study/study_prefs.py, held equal by
// tests/test_study_prefs.py: every switch reads on until the learner
// turns it off in Réglages › Personalize, so a learner who never opens
// the page sees no change.
//
//   stage_before_reveal  the card's stage word and progress band while
//                        its question stands (CardTransition)
//   kanji_tour           the discovery tour before a kanji never met
//   kana_tour            the same for a kana (both read by the server,
//                        study/glyph_tour.mark_glyph_tours)

export const PREF_KEYS = ['stage_before_reveal', 'kanji_tour', 'kana_tour']

export const PREF_DEFAULTS = Object.freeze(Object.fromEntries(PREF_KEYS.map(k => [k, true])))

/** Every switch answered: what `stored` says where it says a boolean,
 *  the default elsewhere. */
export function resolvePrefs(stored) {
  const src = stored && typeof stored === 'object' ? stored : {}
  return Object.fromEntries(PREF_KEYS.map(k => [k, typeof src[k] === 'boolean' ? src[k] : PREF_DEFAULTS[k]]))
}

/** How many switches stand off their default: the settings row's value. */
export function changedCount(prefs) {
  return PREF_KEYS.filter(k => prefs?.[k] !== undefined && prefs[k] !== PREF_DEFAULTS[k]).length
}
