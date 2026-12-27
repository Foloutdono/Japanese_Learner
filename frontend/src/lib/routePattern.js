// ── A path, reduced to the route it matched ──────────────────────────
//
// `/learn/vocab/theme/animaux/level/N4/recognition` is not a thing to
// store. Two reasons, and the first is the important one:
//
//   1. It carries content the learner chose, and one of them is a deck
//      name they typed. The trail is meant to say WHICH SCREEN, never
//      what was on it, and a raw pathname quietly breaks that on the
//      themes, the decks and the exams.
//   2. Every theme × level × mode would be its own value, so the one
//      question this answers -- which screens get opened -- would come
//      back as ten thousand rows of one.
//
// So a path is matched against the routes App.jsx declares and stored
// as the pattern. A path that matches nothing is `null` and its event
// is dropped rather than stored raw: an unrecognised path is exactly
// the case where guessing would leak something.

// Every route App.jsx declares. src/lib/routePattern.test.js reads the
// `path="…"` attributes out of App.jsx and fails if one of them is
// missing here, so adding a screen and forgetting this list is not a
// thing that can happen quietly.
export const ROUTES = [
  '/',
  // The front door under its web name (plan 167): `/` is the landing.
  '/app',
  '/today',
  '/today/run',
  '/today/clear',
  // 対戦 (plan 279): the departure, then a duel from its ticket to its
  // result, on the stage. The literal before the pattern it would match.
  '/duel/new',
  '/duel/:id',
  // 試乗 — the first ride (plan 098). Before any gate, so tabFor
  // answers null for it.
  '/ride',
  '/ride/intro',
  '/ride/cards',
  '/ride/reading',

  '/learn',
  '/learn/kana',
  '/learn/kana/:set',
  '/learn/kana/:set/:mode',
  '/learn/vocab',
  '/learn/vocab/levels',
  '/learn/vocab/tiers',
  '/learn/vocab/themes',
  '/learn/vocab/:level',
  '/learn/vocab/:level/:mode',
  '/learn/vocab/tier/:tier',
  '/learn/vocab/tier/:tier/:mode',
  '/learn/vocab/theme/:theme',
  '/learn/vocab/theme/:theme/:mode',
  '/learn/vocab/theme/:theme/level/:themeLevel',
  '/learn/vocab/theme/:theme/level/:themeLevel/:mode',
  '/learn/kanji',
  '/learn/kanji/levels',
  '/learn/kanji/tiers',
  '/learn/kanji/:level',
  '/learn/kanji/:level/:mode',
  '/learn/kanji/tier/:tier',
  '/learn/kanji/tier/:tier/:mode',
  '/learn/kanji/radicals',
  '/learn/kanji/radical/:radical',
  '/learn/basics',
  '/learn/basics/:unit',
  '/learn/kanji/radical/:radical/:mode',
  '/learn/grammar',
  '/learn/grammar/:level',
  '/learn/grammar/:level/:mode',
  '/learn/decks',
  '/learn/decks/library',
  '/learn/decks/library/:deck_id',
  '/learn/decks/:deck_id',
  '/learn/decks/:deck_id/study',
  '/learn/decks/:deck_id/study/:mode',

  '/practice',
  '/practice/exam',
  '/practice/exam/:examId',
  '/practice/exam/:examId/results',
  // The five sentence sections are generated from SENTENCE_SECTIONS in
  // App.jsx rather than written out, which is why the test allows these
  // eleven to have no literal `path="…"` of their own (the two /cards
  // pages since plan 159).
  '/practice/reading',
  '/practice/reading/levels',
  '/practice/reading/tiers',
  '/practice/reading/cards',
  '/practice/reading/level/:level',
  '/practice/reading/tier/:tier',
  '/practice/reading/mastery',
  '/practice/translation',
  '/practice/translation/levels',
  '/practice/translation/tiers',
  '/practice/translation/cards',
  '/practice/translation/level/:level',
  '/practice/translation/tier/:tier',
  '/practice/translation/mastery',
  '/practice/comprehension',
  '/practice/comprehension/:level',
  '/practice/dictation',
  '/practice/dictation/:level',
  '/practice/composition',
  '/practice/composition/:level',
  // 会話 (plan 217): its own station, and a run named by its scene
  // and the way it is ridden.
  '/practice/conversation',
  '/practice/conversation/:scenario/:mode',
  // 練習帳 (plan 353): the drill's station and its run (the kanji in
  // the query, never in the path).
  '/practice/drill',
  '/practice/drill/run',
  // 発話 (plan 366): Speaking's station, its quick answer at a grade, and its
  // shadowing (plan 367).
  '/practice/speaking',
  '/practice/speaking/:level',
  '/practice/speaking/shadowing/:level',
  // 遊び (plan 359): the gate's Play side, and a game on the stage.
  '/practice/games',
  '/practice/games/:game/:level',

  '/dictionary',
  '/dictionary/analyzer',

  '/profile',
  '/profile/stats',
  '/profile/tickets',
  // 週報 · 月報 (plan 345): the recap, shared as an image.
  '/profile/recap',
  // 番付 (plan 262): the whole board.
  '/profile/banzuke',
  // 対戦 (plan 279): the duels' hall, the friends, the Elo board.
  '/profile/duels',
  '/profile/duels/friends',
  '/profile/duels/board',
  '/profile/settings',
  '/profile/settings/:page',
]

// Split once at module load rather than on every navigation.
const SPLIT = ROUTES.map(pattern => ({ pattern, parts: pattern.split('/') }))

/**
 * The route pattern a pathname matched, or null.
 *
 * Scored rather than first-past-the-post, so the list above can be
 * written in whatever order reads best: `/learn/vocab/levels` and
 * `/learn/vocab/:level` both match "/learn/vocab/levels", and the one
 * with fewer parameters is always the one meant.
 */
export function routePattern(pathname) {
  if (typeof pathname !== 'string' || !pathname) return null
  // A trailing slash is the same screen; a query or a hash is not part
  // of the route at all (and `?exclude=…` on the exam carries ids).
  const clean = pathname.split(/[?#]/)[0].replace(/(.)\/+$/, '$1')
  const parts = clean.split('/')

  let best = null
  let bestParams = Infinity
  for (const { pattern, parts: candidate } of SPLIT) {
    if (candidate.length !== parts.length) continue
    let params = 0
    let ok = true
    for (let i = 0; i < candidate.length; i++) {
      if (candidate[i].startsWith(':')) { params++; continue }
      if (candidate[i] !== parts[i]) { ok = false; break }
    }
    if (ok && params < bestParams) {
      best = pattern
      bestParams = params
      if (params === 0) break   // an exact literal cannot be beaten
    }
  }
  return best
}

/**
 * The area of an API path (`/api/decks/9f3…?x=1` -> `/api/decks`), or null.
 *
 * Two segments and no more, for the reason routePattern exists: the
 * third segment of an API path is where an id, a deck slug or a theme
 * the learner named lives. The area is a name the backend's routers
 * chose, matched against a lowercase-word shape so that anything else
 * in that place records nothing at all.
 */
export function apiArea(path) {
  if (typeof path !== 'string') return null
  const m = /^\/api\/([a-z][a-z0-9_-]{0,30})(?:[/?#]|$)/.exec(path)
  return m ? `/api/${m[1]}` : null
}
