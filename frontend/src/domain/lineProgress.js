// ── 路線図 — how far down each line you have travelled ────────
// Each SRS section is a line with stops, and the learner stands
// somewhere on it: the Learn gate's plate prints the stop reached and
// the one ahead (plan 094), the pass's ghost track draws the whole
// line. This is the arithmetic behind both, kept here so the plate
// and the profile's ledger cannot drift apart about how far along a
// line you are.
//
// A stop's score is /api/stats' own per-deck figure, 0..1, and the
// unit is CARDS: a kanji is one kanji whether or not you can also
// write it and name its radical. It used to be computed here out of
// the per-mode buckets, which counted (card x mode) drills — so the
// kanji line's denominator was 11,175 rather than 2,235, and a learner
// who never drew a kanji was capped at four fifths of the line with
// nothing on screen saying why. The per-mode view still exists and is
// still the right unit for the stats screen's bars; it is the wrong
// one for a map. See routes/stats.py's `items` block for the score
// itself, which is continuous: every card counts for how far its best
// mode has come, 0 new to 1 mastered (the card's own bar, plan 147 —
// the learning steps the first half, the interval the second), so a
// card still in the steps is not worth nothing, and one pass over a
// deck does not buy half of it either. The figures a stop prints are
// that same sum (plan 184): `learned` is the score times the stop's
// cards, shown whole, so a week of work moves it where the count of
// cards held for 21 days sat at 0 for three weeks.
//
// The deck orders are the app's own: JLPT levels walk N5 → N1, and
// kana walks the four sets in the order the kana screen teaches them.
// A deck key the stats payload doesn't know scores 0 rather than
// disappearing — the line's length is the section's real extent, not
// the part of it the learner has data for.
//
// A stop is a LEG of the line — the work N4 is — and the station the
// map draws for it stands at the END of that leg, which is what
// `lineMarks` builds. Reaching N4's station therefore means N4 is
// finished, the promise the pass's ghost track already makes
// (components/journey/stations.js prices its stops the same way). It
// used to mean the opposite: the stations sat at the leg's start, so a
// learner who had answered no N5 card at all was drawn parked on N5's
// platform, and the line claimed a level that had not been begun.

export const LEVEL_STOPS = ['N5', 'N4', 'N3', 'N2', 'N1']

// The novice's stop, at the origin of every line: the one station that
// is not a leg's completion, because nothing lies behind it. It exists
// so the line has a platform to stand on before its first level is
// done — the boarding office signs the same stop (domain/goalMath.js's
// NOVICE_GOAL, the ride that ends at kana). Not the ghost track's 発:
// that glyph names a DEPARTURE, the place one journey happened to
// start from, while a line's origin is a standing — knowing none of it
// yet — and the novice's stop names that.
//
// It used to print the glyph 初 (初級, 初心者), the one stop label on a
// Learn plate that asked the learner to read Japanese to find out
// where they stand; `t` names the string table's key instead, so the
// stop speaks the interface's language like every other label on the
// plate (components/station/LinePlate.jsx resolves it).
export const ORIGIN_STOP = { key: 'novice', label: 'Novice', t: 'originStop' }

// The four sections that have a track at all, by route: the SRS lines
// /api/stats aggregates. Shared by the Learn gate's plates and the
// profile's ride ledger so the two can never disagree about which lines
// exist. A new Learn section hangs a plate with no foot by default; adding a
// TRACK means the stats endpoint actually aggregates it, so this list
// is deliberately closed here.
export const TRACKED_LINES = { '/learn/kana': 'kana', '/learn/vocab': 'vocab', '/learn/kanji': 'kanji', '/learn/grammar': 'grammar' }

// One glyph per kana set — a stop label has room for a specimen, not
// for "HIRAGANA_COMBINATIONS". Same sets, same order as
// domain/kanaSets.js; the slug is what joins them.
export const KANA_STOPS = [
  { key: 'hiragana_basic',  label: 'あ',   jp: true },
  { key: 'hiragana_combos', label: 'きゃ', jp: true },
  { key: 'katakana_basic',  label: 'ア',   jp: true },
  { key: 'katakana_combos', label: 'キャ', jp: true },
]

/** A stop's name on one line: a level's code, or a kana set's specimen
 *  glyph (the Learn gate's folded plates and their sheet, plan 291). */
export function stopLabel(source, key) {
  if (source === 'kana') return KANA_STOPS.find(s => s.key === key)?.label ?? key
  return key
}

/** One deck's `items` entry, defended against every shape that isn't
 *  one: a failed fetch, an older backend that predates the block, a
 *  test's today-shaped mock. The map must still draw.
 *
 *  Exported because the station pages read the same entry to print the
 *  same figures (components/selection/LevelSelector.jsx,
 *  screens/KanaScreen.jsx): three copies of `Number(x) || 0` over one
 *  payload is three chances to disagree about what a missing field
 *  means. `learned` is what the deck's cards add up to, each for how
 *  far it has come and the sum already whole (11.5 arrives as 11,
 *  plan 184), reaching `total` only when every card is mastered.
 *  `started` is the backend's own count of cards met at all — never
 *  below `learned`, since a card counts for at most one and a card
 *  that counts was met (routes/stats.py's `_item_stats`). */
export function deckItems(stats, source, deckKey) {
  const entry = stats?.items?.[source]?.[deckKey]
  if (!entry || typeof entry !== 'object') return { score: 0, started: 0, learned: 0, total: 0 }
  const total = Number(entry.total) || 0
  const learned = Math.min(total, Math.max(0, Number(entry.learned) || 0))
  return {
    score: Math.min(1, Math.max(0, Number(entry.score) || 0)),
    started: Math.min(total, Math.max(learned, Number(entry.started) || 0)),
    learned,
    total,
  }
}

/** The deck keys of one line, in the order the app teaches them. */
function lineOrder(source) {
  return source === 'kana'
    ? KANA_STOPS
    : LEVEL_STOPS.map(key => ({ key, label: key, jp: false }))
}

/**
 * The stops of one line, each with its completion score.
 * `stats` is /api/stats' payload (or null/garbage — a failed fetch
 * must still draw the map, just with nobody on it yet).
 */
export function lineStops(stats, source) {
  return lineOrder(source).map(({ key, label, jp = false }) => ({
    key,
    label,
    // Whether the label is a specimen glyph or a level code — carried
    // from the stop vocabulary rather than sniffed off the key at the
    // drawing end, so `lang="ja"` is a fact about the label and not a
    // guess about its spelling.
    jp,
    score: deckItems(stats, source, key).score,
  }))
}

/** Total distance travelled, in stops — the train marker's position. */
export function stopsTravelled(stops) {
  return stops.reduce((sum, s) => sum + s.score, 0)
}

/**
 * The stations one line draws, in order: the novice's stop at the
 * origin, then one per leg AT THE POINT THAT LEG IS FINISHED. A
 * station is therefore a completion — stand on N4's and N4 is done —
 * and the last one is the end of the line.
 *
 * Mark k is reached at exactly k stops travelled, so `stopsTravelled`
 * is the marker's index as well as its distance: the map fills a
 * station when the train is on or past it, and that one rule says both
 * "you have been here" and "this level is finished". The two used to
 * be separate rules over two different positions, which is how the
 * train came to sit on a platform of a level nobody had started.
 */
export function lineMarks(stops) {
  return [ORIGIN_STOP, ...stops.map(({ key, label, jp = false }) => ({ key, label, jp }))]
}

/**
 * Cards learned and cards there are, on one line — the profile
 * ledger's figure, and the fraction its rail fills to, so that one row
 * cannot print two different answers about the same line. It used to
 * count (card, mode) pairs while the rail beside it averaged the stop
 * scores: finish N5 vocab and nothing else and the rail said 20% while
 * the figure said 1,838 / 24,118, which is 7.6%.
 *
 * "Learned" is whole cards only — a count of things you know should
 * not be fractional — so it is each stop's figure, already the floor of
 * its cards' progress, added up: the stops' printed figures add up to
 * the line's, whatever fractions each stop dropped.
 * Garbage in, zeros out, like lineStops: a failed stats fetch must
 * never throw here.
 */
export function lineTotals(stats, source) {
  let learned = 0
  let total = 0
  for (const { key } of lineOrder(source)) {
    const deck = deckItems(stats, source, key)
    learned += deck.learned
    total += deck.total
  }
  return { learned, total }
}

/**
 * How far into one JLPT level the learner is, in whole percent: the items
 * the vocabulary, kanji and grammar stops of that level print, added up.
 * Null while nobody is placed or nothing has arrived. What the desk's Learn
 * gate says beside its name (plan 370).
 */
export function levelShare(stats, level) {
  if (!level) return null
  const decks = ['vocab', 'kanji', 'grammar'].map(source => deckItems(stats, source, level))
  const total = decks.reduce((n, d) => n + d.total, 0)
  return total > 0 ? Math.floor((decks.reduce((n, d) => n + d.learned, 0) / total) * 100) : null
}

/**
 * The stop you have reached, the one behind it and the one ahead —
 * what a station plate prints at its foot (plan 094,
 * components/station/LinePlate.jsx). Read off the same marks the map
 * drew, so the plate and the ledger cannot disagree about where you
 * stand. A station is the END of the leg it names, so `reached`
 * counts whole legs finished: N5 half done is still standing at the
 * novice's stop, with N5 ahead. `leg` is the leg being ridden, 0..1 —
 * the stripe's fill — and 1 at the terminus, where there is no leg
 * left and the stripe is the line entire.
 */
export function stopsAround(stops) {
  const marks = lineMarks(stops)
  const reached = Math.min(marks.length - 1, Math.floor(stopsTravelled(stops)))
  return {
    prev: marks[reached - 1] ?? null,
    here: marks[reached],
    next: marks[reached + 1] ?? null,
    leg: stops[reached] ? stops[reached].score : 1,
  }
}
