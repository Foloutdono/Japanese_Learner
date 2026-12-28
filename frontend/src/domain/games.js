// ── 遊び — the solo games, as data (plan 359) ──────────────────────
// Six games on the Practice gate's Play side, beside the duels. What
// every one of them reads about a kana, a level and a figure lives here,
// with no network and no React.

// The levels each is offered at: those the course fills well enough to
// play with (backend/study/games.OFFERED, held equal by
// backend/tests/test_games.py). The games' order everywhere.
export const OFFERED = {
  crossword: ['N5', 'N4', 'N3', 'N2', 'N1'],
  mystery: ['N5', 'N4', 'N3', 'N2', 'N1'],
  karuta: ['N5', 'N4', 'N3', 'N2', 'N1'],
  shiritori: ['N4', 'N3', 'N2', 'N1'],
  pieces: ['N5', 'N4', 'N3', 'N2', 'N1'],
  cross: ['N3', 'N2', 'N1'],
}
// END OFFERED

export const GAME_IDS = Object.keys(OFFERED)

// The ones played with no connection (plan 371), from deals the device
// keeps: the other two ask the dictionary about every word typed.
// backend/study/games.OFFLINE, held equal by the same test.
export const OFFLINE_GAMES = ['crossword', 'karuta', 'pieces', 'cross']
// END OFFLINE

// Best at its least: a grid's seconds, a word's tries.
export const LOWER = ['crossword', 'mystery']

/** The records (GET /api/games) with one more game in them, played with no
 *  connection, and what its end says: routes/games.post_done's own answer. */
export function finished(records, game, level, score) {
  const lower = LOWER.includes(game)
  const mine = lower && score === 0 ? null : score
  const before = records?.[game]?.[level] ?? { best: null, plays: 0 }
  const beaten = mine !== null && before.best !== null && (lower ? mine < before.best : mine > before.best)
  const best = beaten || before.best === null ? mine : before.best
  return {
    records: { ...records, [game]: { ...records?.[game], [level]: { ...before, best, plays: before.plays + 1 } } },
    said: { best, record: beaten },
  }
}

// The words that take shiritori to its terminus.
export const CHAIN = 8

export const GAMES_PATH = '/practice/games'

/** A game's stage. `free` asks the mystery for another word than the day's. */
export const gamePath = (game, level) => `${GAMES_PATH}/${game}/${level}`

/** The level a game opens on: the learner's own, or the nearest it is
 *  offered at (a learner at N5 is offered the cross's N3). */
export function levelFor(game, own) {
  const offered = OFFERED[game]
  return offered.includes(own) ? own : offered[0]
}

// ── Kana ──
const FULL = Object.fromEntries([...'ぁぃぅぇぉっゃゅょゎ'].map((c, i) => [c, 'あいうえおつやゆよわ'[i]]))

/** A word as a grid writes it: hiragana, every kana full size, one a
 *  cell (the server's games.cells). */
export function cellsOf(kana) {
  return [...kana.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60))].map(c => FULL[c] ?? c).join('')
}

/** A kana without its ゛ or ゜. */
export const bare = c => c.normalize('NFD')[0]

/** `c` with ゛ or ゜ put on, or taken off when it wears it already; a
 *  kana that takes none is returned as it was. */
export function accent(c, mark) {
  const plain = bare(c)
  const worn = (plain + (mark === '゛' ? '\u3099' : '\u309a')).normalize('NFC')
  if (worn.length > 1) return c
  return worn === c ? plain : worn
}

/** The kana the next word of a chain starts with: a long mark is none. */
export function tailOf(cells) {
  const spoken = cells.replace(/ー+$/, '') || cells
  return spoken[spoken.length - 1]
}

// ── Mot mystère ──
/**
 * Each kana of a try against the word: 'right' (its place), 'accent' (its
 * place, but for ゛ or ゜), 'near' (elsewhere in the word) or 'none'. A
 * kana of the word answers one kana of the try at most.
 */
export function judge(tried, word) {
  const out = Array(tried.length).fill('none')
  const left = [...word]
  tried.forEach((c, i) => { if (c === word[i]) { out[i] = 'right'; left[i] = null } })
  tried.forEach((c, i) => { if (out[i] === 'none' && left[i] && bare(c) === bare(word[i])) { out[i] = 'accent'; left[i] = null } })
  tried.forEach((c, i) => {
    if (out[i] !== 'none') return
    const at = left.indexOf(c)
    if (at >= 0) { out[i] = 'near'; left[at] = null }
  })
  return out
}

/** The marks a try is read by without its colours, and shared as. */
export const MARKS = { right: '○', near: '△', accent: '゛', none: '・' }

// ── Mots croisés ──
/**
 * A dealt grid, laid out: `cells` by "row-col" (its answer and the words
 * through it), and the words in reading order, numbered as a grid
 * numbers them (two words that start on one cell share its number).
 */
export function layGrid(deal) {
  const cells = {}
  const numbers = {}
  let n = 0
  const words = [...deal.words].sort((a, b) => a.row - b.row || a.col - b.col || b.across - a.across).map((w, i) => {
    const at = [...w.cells].map((c, k) => {
      const id = `${w.row + (w.across ? 0 : k)}-${w.col + (w.across ? k : 0)}`
      ;(cells[id] ??= { answer: c, words: [] }).words.push(i)
      return id
    })
    numbers[at[0]] ??= ++n
    return { ...w, at, number: numbers[at[0]] }
  })
  return { cells, words, numbers }
}

// ── Karuta ──
// A card's time, and its points: fifty for the right card, a hundred
// more for one taken at once.
export const KARUTA_MS = 6500
export function karutaPoints(ms) {
  return 50 + Math.round(100 * Math.max(0, 1 - ms / KARUTA_MS))
}

/** 75 → "1:15". */
export function clock(seconds) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

/** The learner's own day as the server reads one. */
export function dayKey(now = new Date()) {
  const two = n => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`
}

/** `list` in a random order. */
export function shuffled(list, random = Math.random) {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
