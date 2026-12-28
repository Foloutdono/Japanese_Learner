// ── 復唱 — shadowing, as data (plan 372) ─────────────────────────────
// Five lines, each said by Tsuji and then by the learner until the two
// melodies meet: where the band and the line go, how long a turn lasts and
// what a set came to, with no microphone and no React. The measuring is
// lib/audio/melody.js; what a line's melody is, backend/study/melody.py.

export const BASE = '/practice/speaking/shadowing'

/** The run at a grade. */
export const shadowAt = level => `${BASE}/${level}`

// ── The drawing ──────────────────────────────────────────────────────

/** The rows a line is drawn on: one, or two where the server cut it (a
 *  phone holds thirteen sounds across). [{ from, to }] */
export function rowsOf(melody) {
  const count = melody.sounds.length
  return melody.cut ? [{ from: 0, to: melody.cut }, { from: melody.cut, to: count }] : [{ from: 0, to: count }]
}

// Semitones either side of the middle a drawing shows at least, so a line
// said nearly flat is drawn nearly flat.
const LEAST = 6
/** How far the drawing reaches either side of the middle: the model's own
 *  reach, so the band never moves between two tries. */
export function reachOf(melody) {
  return Math.max(LEAST, ...melody.pitch.map(p => (p == null ? 0 : Math.abs(p))))
}

/** A row's heights as points: x a sound's middle in units of a sound, y
 *  from 0 (top) to 1. A sound with no height (whispered, or not heard) is
 *  passed over: the line runs from the one before to the one after. */
export function pointsOf(heights, { from, to }, reach) {
  return heights.slice(from, to).flatMap((h, i) => (
    h == null ? [] : [[i + 0.5, 0.5 - Math.max(-1, Math.min(1, h / reach)) / 2]]
  ))
}

/** A smooth path through the points that never passes one (monotone
 *  cubic): a rise that overshot would draw a height nobody said. */
export function curveOf(points, height) {
  const at = points.map(([x, y]) => [x, y * height])
  if (at.length < 2) return ''
  const slopes = at.slice(1).map(([x, y], i) => (y - at[i][1]) / (x - at[i][0]))
  const leans = at.map((_, i) => {
    if (i === 0) return slopes[0]
    if (i === at.length - 1) return slopes[i - 1]
    const [a, b] = [slopes[i - 1], slopes[i]]
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
  })
  const n = v => +v.toFixed(2)
  return at.reduce((path, [x, y], i) => {
    if (!i) return `M${n(x)} ${n(y)}`
    const [px, py] = at[i - 1]
    const third = (x - px) / 3
    return `${path}C${n(px + third)} ${n(py + leans[i - 1] * third)} ${n(x - third)} ${n(y - leans[i] * third)} ${n(x)} ${n(y)}`
  }, '')
}

// ── A turn ───────────────────────────────────────────────────────────

/** Between Tsuji's last sound and the learner's turn: the room's echo, and
 *  the hundredths a wireless speaker is late. */
export const GAP_MS = 250

/** The longest a turn lasts: a line said at less than half Tsuji's pace,
 *  and a breath to begin it. */
export const turnMs = seconds => Math.round(seconds * 2200 + 3500)

/** Whether the learner has finished. A silence ends a line that has gone
 *  on for about as long as it should; in the middle of one it may be a
 *  word being looked for, and is given longer. */
export function isOver(voice, seconds) {
  if (!voice) return false
  return voice.quiet >= (voice.spoke >= seconds * 600 ? 900 : 2200)
}

// ── What it came to ──────────────────────────────────────────────────

/** A line's record with one more try in it: { tries, heard, first, best,
 *  last }, the three being what melody.follow answered, or null. */
export function withTry(own, result, heard) {
  const was = own ?? { tries: 0, heard: false, first: null, best: null }
  return {
    tries: was.tries + 1,
    heard: was.heard || heard,
    first: was.first ?? result,
    best: result && (!was.best || result.match > was.best.match) ? result : was.best,
    last: result,
  }
}

const mean = list => (list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length) : null)

/**
 * A set's end. `now` is the average of each line's best try; `from` that of
 * their first ones, null where no line was said better than at first.
 */
export function setFigures(lines, records) {
  const rows = lines.map((_, i) => records[i] ?? null)
  const measured = rows.filter(r => r?.best)
  const now = mean(measured.map(r => r.best.match))
  const first = mean(measured.map(r => r.first.match))
  return { rows, now, from: first != null && first < now ? first : null }
}

/** What the server is told of a set (routes/speaking.ShadowPayload). */
export function finishPayload(level, lines, rows, recorded) {
  return {
    level,
    lines: lines.map((line, i) => ({
      id: line.id,
      first_match: rows[i]?.first?.match ?? null,
      best_match: rows[i]?.best?.match ?? null,
      // Without the microphone the learner is taken at their word.
      heard: !recorded || Boolean(rows[i]?.heard),
    })),
  }
}
