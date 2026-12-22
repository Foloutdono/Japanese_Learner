import { sampleStroke } from '../domain/strokePath'

// ── 筆 — a line drawn as a brush draws it (plan 353) ───────────────
// The drill sheet keeps the learner's hand: the finger's own line of
// each stroke traced right, in KanjiVG's 109-unit box (TraceBoard's
// onLine). Drawn as it came, a finger's line is a wobbling hairline; the
// sheet draws it as a brush would: the line smoothed, then given a body
// that lands heavy, runs, and lifts thin, with a round landing where the
// brush touched down. A stroke the board drew for the learner (three
// misses, « Montre-moi ») has no line of theirs, and is drawn from
// KanjiVG's own path the same way.
//
// Pure, apart from the seeded wobble: the same cell is drawn the same
// every time, in the run's strip (as SVG) and in the sheet's images (on
// a canvas, lib/drillSheet).

/** A small seeded random, so a cell's brush is the same on every draw. */
export function seeded(seed) {
  let s = (seed >>> 0) || 1
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** The line, its jitter taken out: each point the mean of its
    neighbours, then walked at even steps of `step` units. */
export function smooth(points, step = 1.6) {
  if (!points?.length) return []
  if (points.length < 3) return points.map(p => [p[0], p[1]])
  const avg = points.map((_, i) => {
    let x = 0
    let y = 0
    let n = 0
    for (let k = Math.max(0, i - 2); k <= Math.min(points.length - 1, i + 2); k++) {
      x += points[k][0]
      y += points[k][1]
      n++
    }
    return [x / n, y / n]
  })
  avg[0] = [points[0][0], points[0][1]]
  avg[avg.length - 1] = [points[points.length - 1][0], points[points.length - 1][1]]
  const out = [avg[0]]
  let carry = 0
  for (let i = 1; i < avg.length; i++) {
    const a = avg[i - 1]
    const b = avg[i]
    const d = dist(a, b)
    let at = step - carry
    while (at <= d) {
      const t = at / d
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
      at += step
    }
    carry = d - (at - step)
  }
  const last = avg[avg.length - 1]
  if (dist(out[out.length - 1], last) > 0.2) out.push(last)
  return out
}

/**
 * The brush's body around a line: an SVG path (`d`), the outline of a
 * stroke `width` units wide that lands at `press` times that, runs a
 * little thinner and lifts to `lift` of it, with a round landing.
 */
export function brushPath(points, width, rnd = seeded(1)) {
  if (!points?.length) return ''
  const pts = points.length === 1 ? [points[0], [points[0][0] + 0.01, points[0][1]]] : points
  const lengths = [0]
  for (let i = 1; i < pts.length; i++) lengths.push(lengths[i - 1] + dist(pts[i - 1], pts[i]))
  const total = lengths[lengths.length - 1] || 1
  const press = 1.15 + (rnd() - 0.4) * 0.2
  const lift = 0.32 + (rnd() - 0.3) * 0.17
  const left = []
  const right = []
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)]
    const b = pts[Math.min(pts.length - 1, i + 1)]
    const n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const nx = -(b[1] - a[1]) / n
    const ny = (b[0] - a[0]) / n
    const s = lengths[i] / total
    let f
    if (s < 0.12) f = press - (press - 0.92) * (s / 0.12)
    else if (s < 0.72) f = 0.92 - 0.1 * ((s - 0.12) / 0.6)
    else f = 0.82 - (0.82 - lift) * ((s - 0.72) / 0.28) ** 1.4
    const hw = (width * f) / 2
    left.push([p[0] + nx * hw, p[1] + ny * hw])
    right.push([p[0] - nx * hw, p[1] - ny * hw])
  })
  const f1 = n => n.toFixed(1)
  const poly = [...left, ...right.reverse()]
  let d = `M${poly.map(([x, y]) => `${f1(x)},${f1(y)}`).join(' ')}Z`
  const [sx, sy] = pts[0]
  const r = width * press * 0.47
  d += `M${f1(sx - r)},${f1(sy)}a${f1(r)},${f1(r)} 0 1,0 ${f1(2 * r)},0a${f1(r)},${f1(r)} 0 1,0 ${f1(-2 * r)},0Z`
  return d
}

/** Every stroke of a written cell as brush paths: the learner's own line
    where they drew it, KanjiVG's where the board did. `seed` makes two
    cells of one kanji differ as two hands do. */
export function cellPaths(strokes, lines, { width = 6.6, seed = 1 } = {}) {
  const rnd = seeded(seed)
  return strokes.map((d, i) => {
    const own = lines?.[i]
    const pts = own?.length > 1 ? smooth(own) : sampleStroke(d)
    return brushPath(pts, width, rnd)
  })
}
