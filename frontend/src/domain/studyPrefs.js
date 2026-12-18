// ── 好み — the learner's choices of how a run behaves (plan 348) ──
// The client's half of backend study/study_prefs.py, held equal by
// tests/test_study_prefs.py: each choice reads its default until the
// learner chooses in Réglages › Personalize, and every default is the
// app as it was, so a learner who never opens the page sees no change.
//
//   stage_before_reveal  the stage word and band, and a grammar point's
//                        ring, while the question stands (CardTransition,
//                        PointLine)
//   kanji_tour           the discovery tour before a kanji never met
//   kana_tour            the same for a kana (both read by the server,
//                        study/glyph_tour.mark_glyph_tours)
//   tour_trace           the tour's tracing stop (GlyphGate)
//   grammar_tour         the tour before a grammar point never met (the
//                        server's routes/grammar.mark_tutorials)
//   breakdown_romaji     the rōmaji beside each word of a breakdown
//                        (SentenceBreakdown's WordRows)
//   auto_reveal          seconds a flip card waits before turning by
//                        itself, 0 never (QuizComponents' Flashcard)

export const PREF_DEFAULTS = Object.freeze({
  stage_before_reveal: true,
  kanji_tour: true,
  kana_tour: true,
  tour_trace: true,
  grammar_tour: true,
  breakdown_romaji: false,
  auto_reveal: 0,
})

export const PREF_KEYS = Object.keys(PREF_DEFAULTS)

// What a choice that is not on or off may take.
export const AUTO_REVEAL_SECONDS = [0, 5, 10, 20]
const CHOICES = { auto_reveal: AUTO_REVEAL_SECONDS }

/** Whether `value` is one `key` may take: a switch's boolean, a delay's
 *  listed number. */
export function allowed(key, value) {
  if (!(key in PREF_DEFAULTS)) return false
  if (typeof value !== typeof PREF_DEFAULTS[key]) return false
  return CHOICES[key] ? CHOICES[key].includes(value) : true
}

/** Every choice answered: what `stored` says where it may, the default
 *  elsewhere. */
export function resolvePrefs(stored) {
  const src = stored && typeof stored === 'object' ? stored : {}
  return Object.fromEntries(PREF_KEYS.map(k => [k, allowed(k, src[k]) ? src[k] : PREF_DEFAULTS[k]]))
}

// ── The presets (plan 348, the owner's pick B) ──────────────────
// Réglages › Personalize opens on three ways of studying, each every
// choice at once: Balanced is the app as it comes (the defaults), Guided
// adds the breakdown's rōmaji, Focused takes the tours and the progress
// before the answer away and turns a card after ten seconds. The page's
// lines say exactly this, in every language: a change here is a change
// there.
export const PRESETS = Object.freeze({
  guided: Object.freeze({ ...PREF_DEFAULTS, breakdown_romaji: true }),
  balanced: PREF_DEFAULTS,
  focused: Object.freeze({
    stage_before_reveal: false,
    kanji_tour: false,
    kana_tour: false,
    tour_trace: false,
    grammar_tour: false,
    breakdown_romaji: false,
    auto_reveal: 10,
  }),
})

export const PRESET_IDS = ['guided', 'balanced', 'focused']

// Which preset a learner's choices stand on: the one they differ from
// least, a tie going to the app as it comes. `changed` lists the keys
// that differ from it, in PREF_KEYS' order; empty, the preset is theirs.
const NEAREST_FIRST = ['balanced', 'guided', 'focused']

export function presetOf(prefs) {
  const mine = resolvePrefs(prefs)
  let best = null
  for (const id of NEAREST_FIRST) {
    const changed = PREF_KEYS.filter(k => mine[k] !== PRESETS[id][k])
    if (!best || changed.length < best.changed.length) best = { id, changed }
  }
  return best
}
