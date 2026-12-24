// ── 夢の湖 — the train on Dream lake's viaduct (plan 360) ─────────
// The picture's line and its camera, said again for the browser: the
// train runs along the curve the picture was built round
// (scripts/dream-lake/scene.py, `turn` and P.head), seen by the eye the
// picture was seen by, so it is the picture's own train wherever it is.
//
// A car is a few flat pictures of itself stood up in space: its side,
// and for the lead car a face folded along its lean and its near corner.
// The browser's perspective does the rest, and one animation carries a
// car down the line, which the compositor turns by itself (no script runs
// while it goes). Metres everywhere; x right, y away, z up, as scene.py.

const RAD = Math.PI / 180
const EYE = 3.2                      // the camera's height over the water
const RAIL = 2.92
export const FLOOR = 1.5             // the platform's, whose tiles mirror the train
const LEN = 19.5, HALF = 1.45, SILL = 0.92
export const APART = LEN + 0.55             // a car's nose to the next one's
const SPEED = 7                      // metres a second

// The curve: it opens as it goes away, .3 of a degree a metre.
const R = 1 / (0.3 * RAD)
const S0 = 62 * RAD
const bend = s => (62 - 0.3 * s) * RAD
const at = s => [-11.5 + R * (Math.sin(S0) - Math.sin(bend(s))), 21 + R * (Math.cos(bend(s)) - Math.cos(S0))]

/** Where a car stands, its nose `s` metres up the line: the point under
 *  the back of it, and how far it is turned. It rides on its bogies, so it
 *  cuts the curve. */
export function pose(s) {
  const [ax, ay] = at(s + 2.9), [bx, by] = at(s + LEN - 2.9)
  const d = Math.hypot(ax - bx, ay - by)
  const dx = (ax - bx) / d, dy = (ay - by) / d
  return { x: (ax + bx) / 2 - dx * LEN / 2, y: (ay + by) / 2 - dy * LEN / 2, turn: Math.atan2(dy, dx) - Math.PI / 2 }
}

const n = v => +v.toFixed(3)
/** A length in the frame's units (index.css, .tpr-lake's --lake-u). */
export const units = v => `calc(var(--lake-u) * ${n(v)})`

/** A car's place as a transform, `k` units to the metre, seen from
 *  `depth` units before the glass (the frame's `perspective`); given back
 *  by a mirror that lies `mirrored` metres up, the water or the tiles. */
export function carAt(s, k, depth, mirrored = null) {
  const p = pose(s)
  // atan2 turns over behind us: kept on the one side, or a car would spin
  // round between two steps.
  const turn = p.turn < -Math.PI ? p.turn + 2 * Math.PI : p.turn
  const back = mirrored == null ? '' : `translateY(${units(2 * (EYE - mirrored) * k)}) scaleY(-1) `
  return `${back}translate3d(${units(p.x * k)}, ${units((EYE - RAIL) * k)}, ${units(depth - p.y * k)}) rotateY(${n(turn / RAD)}deg)`
}

/** The run: a car's keyframes from out of the frame on the right (`from`
 *  metres up the line) until it has gone by on the left (`to`), how long
 *  the whole round is, with the lake left alone for `rest` seconds, and
 *  each car's start behind the lead's. */
export function run({ from, to, cars, rest, k, depth, mirrored }) {
  const went = (from - to) / SPEED
  const round = went + (cars - 1) * APART / SPEED + rest
  const steps = Math.ceil((from - to) / 4)
  const frames = Array.from({ length: steps + 1 }, (_, i) => ({
    offset: +(i / steps * went / round).toFixed(6),
    transform: carAt(from + (to - from) * i / steps, k, depth, mirrored),
  }))
  frames.push({ offset: 1, transform: frames[steps].transform })
  return { frames, round: round * 1000, behind: APART / SPEED * 1000, when: s => (from - s) / SPEED * 1000 }
}

// ── the pictures, stood up ──
// A flat picture is placed by where its corner goes and which way its two
// edges run, a car's own way round: x to its right as it goes, y ahead,
// z over the rail.
function plane(corner, u, v, k) {
  // To the page's axes: x right, y down, z toward us (y ahead is away).
  const css = ([x, y, z]) => [x, -z, -y]
  const U = css(u), V = css(v)
  const N = [U[1] * V[2] - U[2] * V[1], U[2] * V[0] - U[0] * V[2], U[0] * V[1] - U[1] * V[0]]
  const l = Math.hypot(...N) || 1
  const O = css(corner).map(a => units(a * k))
  return `translate3d(${O.join(', ')}) matrix3d(${[...U, 0, ...V, 0, ...N.map(a => a / l), 0, 0, 0, 0, 1].map(a => +a.toFixed(5)).join(',')})`
}

// The studio's boxes (scene.py's STUDIO_BOX): what each picture shows.
const SIDE = { w: 21, h: 5.6, top: 5.35 }
// Over this there is nothing on it.
const ROOF = 3.98
const ARM = { w: 2.4, h: 1.8, top: 5.45, ahead: 17 }

/** A car's side: which of its picture's width it takes, and where it
 *  stands: a unit out from the car, over the face's near edge and never
 *  across it, or the cut shows. The water's (`wet`) is drawn out long,
 *  over the roof too. */
export function side(k, { from = 0, to = 1, wet = false } = {}) {
  const roof = wet ? SIDE.top : ROOF
  return {
    width: (to - from) * SIDE.w * k,
    height: (SIDE.h - SIDE.top + roof) * k,
    size: `100% ${units(SIDE.h * k)}`,
    transform: plane([-HALF - 1 / k, LEN + 0.75 - from * SIDE.w, roof], [0, -1, 0], [0, 0, -1], k),
  }
}

/** The arm that takes the current off the wire, down the middle of the
 *  roof. */
export function arm(k) {
  return { width: ARM.w * k, height: ARM.h * k, transform: plane([0, ARM.ahead, ARM.top], [0, -1, 0], [0, 0, -1], k) }
}

// The lead car's face as scene.py leans and rounds it: back `lean` as it
// goes up, back `round` toward its corners. The two add up, so any cell of
// the grid between them is flat.
const lean = z => 0.95 * Math.max(0, Math.min(1, (z - 0.95) / 1.85)) ** 1.7
const FACE = { w: 4, h: 4.4, top: 4.25 }
const ROWS = [2.86, 2.4, 1.85, 0.95, -0.92]
const COLS = [[1.45, 0.05], [-0.95, 0.10], [-1.45, 0.48]]   // x, and how far back

/** The face's cells: a piece of its picture each, and where it stands. */
export function face(k) {
  // A hair over its neighbours, or the seam between two shows: half a unit,
  // however small it is laid out.
  const o = 0.5 / k
  const cells = []
  for (let r = 0; r < ROWS.length - 1; r++) {
    for (let c = 0; c < COLS.length - 1; c++) {
      const [z0, z1] = [ROWS[r], ROWS[r + 1]], [[x0, b0], [x1, b1]] = [COLS[c], COLS[c + 1]]
      const w = x0 - x1, h = z0 - z1
      const l0 = lean(z0), l1 = lean(z1)
      cells.push({
        width: (w + 2 * o) * k,
        height: (h + 2 * o) * k,
        x: -(FACE.w / 2 - x0 - o) * k,
        y: -(FACE.top - SILL - z0 - o) * k,
        transform: plane(
          [x0 + o, LEN - b0 - l0 + o * ((b1 - b0) / w + (l1 - l0) / h), z0 + SILL + o],
          [-1, -(b1 - b0) / w, 0], [0, (l0 - l1) / h, -1], k),
      })
    }
  }
  return { cells, size: `${units(FACE.w * k)} ${units(FACE.h * k)}` }
}
