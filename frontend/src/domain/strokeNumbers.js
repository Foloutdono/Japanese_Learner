// ── 筆順の番号 — where a stroke's number stands beside it ─────────────
// A model is read by its numbers, and two strokes of a kanji often start
// in one corner (日's first two, 口's): set at one offset from its start,
// the second number covers the first. So each is placed: beside its own
// start, behind the way its stroke goes (above a stroke that falls, left
// of one that crosses), off the other numbers and, where it can be, off
// the ink. In KanjiVG's units, as the strokes are.

const BOX = 109
// A digit's width in its own size, and the height of one.
const WIDE = 0.62
const TALL = 0.74
// From the stroke's start to the number's edge, and one step further out
// when the near places are taken.
const CLEAR = 2.6
const FURTHER = 3.4
const WAYS = Array.from({ length: 16 }, (_, k) => (k * Math.PI) / 8)

const half = (n, size) => [(String(n).length * WIDE * size) / 2, (TALL * size) / 2]

/** How much of two boxes is shared, in square units. */
function shared(a, b) {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x - a.w, b.x - b.w)
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y - a.h, b.y - b.h)
  return w > 0 && h > 0 ? w * h : 0
}

/** The places a number may stand, each with what it costs by itself. */
function places(guide, n, size, guides) {
  const [sx, sy] = guide[0]
  const ahead = guide[Math.min(guide.length - 1, 4)]
  const back = Math.atan2(sy - ahead[1], sx - ahead[0])
  const [w, h] = half(n, size)
  return [0, FURTHER].flatMap(out => WAYS.map(way => {
    const cos = Math.cos(way)
    const sin = Math.sin(way)
    const reach = Math.min(w / Math.max(Math.abs(cos), 1e-6), h / Math.max(Math.abs(sin), 1e-6)) + CLEAR + out
    const at = { x: sx + cos * reach, y: sy + sin * reach, w, h }
    let ink = 0
    for (const points of guides) {
      for (const [x, y] of points) {
        if (Math.abs(x - at.x) < w + 1 && Math.abs(y - at.y) < h + 1) ink += 1
      }
    }
    // Nearer to another stroke's start than to its own, it names that one.
    const own = Math.hypot(at.x - sx, at.y - sy)
    const lost = guides.filter(g => g !== guide && Math.hypot(at.x - g[0][0], at.y - g[0][1]) < own - 0.5).length
    const off = Math.max(0, w - at.x, at.x + w - BOX, h - at.y, at.y + h - BOX)
    return { ...at, cost: (1 - Math.cos(way - back)) * 2 + ink + lost * 2 + off + (out ? 1.5 : 0) }
  }))
}

function placeAt(guides, size) {
  const options = guides.map((g, i) => places(g, i + 1, size, guides))
  const best = (i, others) => options[i].reduce((kept, at) => {
    const cost = at.cost + others.reduce((sum, o) => sum + shared(at, o), 0) * 2
    return !kept || cost < kept.cost ? { at, cost } : kept
  }, null).at
  const set = []
  guides.forEach((_, i) => set.push(best(i, set)))
  // Once more, each knowing where all the others stand.
  guides.forEach((_, i) => { set[i] = best(i, set.filter((_, k) => k !== i)) })
  const crossed = set.reduce((sum, a, i) => sum + set.slice(i + 1).reduce((s, b) => s + shared(a, b), 0), 0)
  return { size, crossed, at: set.map(({ x, y }) => [x, y]) }
}

/** The numbers of a kanji's strokes (`strokes`, each its sampled points,
    domain/strokePath): the largest of `sizes` at which none covers
    another, or the one where they cover least, and each one's centre. */
export function strokeNumbers(strokes, sizes) {
  const guides = strokes.map(points => (points.length ? points : [[0, 0]]))
  let kept = null
  for (const size of sizes) {
    const next = placeAt(guides, size)
    if (!kept || next.crossed < kept.crossed) kept = next
    if (kept.crossed === 0) break
  }
  return { size: kept.size, at: kept.at }
}
