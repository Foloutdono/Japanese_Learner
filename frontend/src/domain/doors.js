import { OFFLINE_GAMES } from './games'
import { modeLabel } from './studyModes'

// ── 離線 — which doors need a connection (plan 374) ──────────────────
// With no connection the app is what the device keeps: the days ahead,
// their cards, four games, and every screen as it was last read. The rest
// needs the server, and says so before it is opened: a door to it is
// dimmed (hooks/useDoors), and a page reached all the same says the one
// sentence rather than an empty list (components/chrome/Reached.jsx).
//
// A path here is one App.jsx declares; doors.test.js holds every one of
// them to a side, so a new screen says which it is on.

// In the order they are asked: a path is the first that knows it.
const NEEDS = [
  [/^\/practice\/(exam|reading|comprehension|dictation|translation|composition|conversation|speaking|drill)(\/|$)/, ([, id]) => ({ id })],
  [/^\/practice\/games\/([^/]+)\/([^/]+)$/, ([, game, level], holds) => (
    OFFLINE_GAMES.includes(game) && holds.games.has(level) ? null : { id: 'game', game })],
  // The desk's hall holds the games under the duels: it opens, and the
  // duels in it are dimmed.
  [/^\/profile\/duels$/, (_, holds) => (holds.desk ? null : { id: 'duels' })],
  [/^\/(profile\/duels|duel)\//, () => ({ id: 'duels' })],
  [/^\/profile\/banzuke$/, () => ({ id: 'board' })],
  [/^\/dictionary\/analyzer$/, () => ({ id: 'analyzer' })],
  [/^\/learn\/decks\/library(\/|$)/, () => ({ id: 'library' })],
  [/^\/learn\/decks(\/|$)/, () => ({ id: 'decks' })],
  [/^\/learn\/basics(\/|$)/, () => ({ id: 'basics' })],
  [/^\/learn\/(vocab|kanji)\/tiers?(\/|$)/, () => ({ id: 'tiers' })],
  [/^\/learn\/vocab\/themes?(\/|$)/, () => ({ id: 'themes' })],
  [/^\/learn\/kanji\/radicals?(\/|$)/, () => ({ id: 'radicals' })],
  // A stop's run, in a mode the coming days ride.
  [/^\/learn\/(kana|vocab|kanji|grammar)\/([^/]+)\/([^/]+)$/, ([, source, stop, mode], holds) => (
    holds.lanes.has(`${source} ${stop} ${mode}`) ? null : { id: 'mode', mode })],
]

/** What stands in the way of `path` with no connection, or null when the
 *  device has it: `{ id }`, with the game or the mode when it is one.
 *  `holds`: { lanes, games } (stores/pack.js), and `desk`. */
export function shutBy(path, holds) {
  const [at] = path.split(/[?#]/)
  for (const [shape, need] of NEEDS) {
    const found = shape.exec(at)
    if (found) return need(found, holds)
  }
  return null
}

// The names said of several, for the languages that say so in the verb.
const MANY = new Set(['duels', 'decks', 'basics', 'themes', 'radicals', 'crossword'])

/** The one sentence: what it is, and that it comes back. */
export function shutLine({ id, game, mode }, t) {
  const name = game ? t.games.names[game] : mode ? modeLabel(t, mode) : t.shutNames[id]
  return t.shutLine(name, MANY.has(game ?? id))
}
