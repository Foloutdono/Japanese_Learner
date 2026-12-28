// ── 即答 — quick answer, as data (plan 371) ─────────────────────────
// Five sentences, three rounds, a figure a sentence: what the run counts
// and what its end says, with no microphone and no React. The rounds'
// seconds come with the batch (backend/study/speaking.ROUNDS); their
// names are the app's own three paces.

export const BASE = '/practice/speaking'

/** The three services, slowest first: t.paceName's keys. */
export const PACES = ['local', 'rapid', 'express']

// A learner still speaking when the ring is empty is heard out, this long
// at most.
export const GRACE_MS = 1500

// The Japanese stands for as long as it is being said, and this long
// after: the beat in which it is compared with what was just said.
const REST_MS = 1200
// Without the clip's length to go by (the sound off, the device's own
// voice, no network), a line is given the time to be read: about seven
// characters a second, the app's reader's own pace.
const READ_MS = 150

/** How long an answer stands. `clip` is its voice's length, or null. */
export function standsFor(jp, clip) {
  return Math.round((clip ?? 600 + READ_MS * jp.length) + REST_MS)
}

// Three of the five: fewer, and the two averages are about two different
// sets of sentences.
const MOST = 3

const mean = list => (list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length) : null)

/**
 * What a set came to. `waits` is a list per round of each sentence's
 * silence in milliseconds, null where nothing was heard.
 *
 *   rows   per sentence, its waits round by round, and whether it was
 *          heard in any
 *   now    the last round's average, null where that round heard nothing
 *   from   the first round's, over the sentences the last one heard too;
 *          null where those are too few of the set to be compared with it
 */
export function setFigures(count, waits) {
  const rows = Array.from({ length: count }, (_, i) => {
    const own = waits.map(round => round?.[i] ?? null)
    return { waits: own, heard: own.some(w => w != null) }
  })
  const first = r => r.waits[0]
  const last = r => r.waits[r.waits.length - 1]
  const spoken = rows.filter(r => last(r) != null)
  const both = spoken.filter(r => first(r) != null)
  const now = mean(spoken.map(last))
  const from = both.length && both.length >= Math.min(MOST, spoken.length) ? mean(both.map(first)) : null
  return { rows, now, from, silent: rows.every(r => !r.heard) }
}

/** The axis the waits are drawn on, in ms: the longest of them, and never
 *  so short that a tenth of a second reads as a stride. */
export function axisOf(rows) {
  return Math.max(3000, ...rows.flatMap(r => r.waits.filter(w => w != null)))
}

/** What the server is told of a set (routes/speaking.FinishPayload). */
export function finishPayload(level, sentences, rows, recorded) {
  return {
    level,
    sentences: sentences.map((s, i) => ({
      id: s.id,
      first_ms: recorded ? rows[i].waits[0] : null,
      last_ms: recorded ? rows[i].waits[rows[i].waits.length - 1] : null,
      // Without the microphone the learner is taken at their word.
      heard: !recorded || rows[i].heard,
    })),
  }
}
