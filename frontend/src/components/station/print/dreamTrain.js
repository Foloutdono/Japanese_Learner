// ── 夢の湖 — the train on Dream lake's viaduct (plan 360) ─────────
// The picture's line and its camera, said again for the browser: the
// train runs along the curve the picture was built round
// (scripts/dream-lake/scene.py, `turn` and P.head), seen by the eye the
// picture was seen by, so it is the picture's own train wherever it is.
//
// A car is a few flat pictures of itself stood up in space: its side, its
// four near wheels, which turn, and for the lead car a face folded along
// its lean and its near corner. What it lights goes with it, flat pictures
// too: its windows' light on the wall, its lamps' on the line ahead, and
// their glare, which faces us wherever it is. The browser's perspective
// does the rest, and one animation carries a car down the line, which the
// compositor turns by itself (no script runs while it goes). Metres
// everywhere; x right, y away, z up, as scene.py.

const RAD = Math.PI / 180
export const EYE = 4                 // the camera's height over the water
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

// How it rides the joints of the rails: a centimetre or two, up and down.
// In the car's own round, never a turn of its own inside it: Chromium then
// loses the tail of a car whose nose has gone past us.
const ride = s => 0.016 * Math.sin(s * 1.9) + 0.012 * Math.sin(s * 0.77 + 1)

/** A car's place as a transform, `k` units to the metre, seen from
 *  `depth` units before the glass (the frame's `perspective`); given back
 *  by a mirror that lies `mirrored` metres up, the water or the tiles. */
export function carAt(s, k, depth, mirrored = null) {
  const p = pose(s)
  // atan2 turns over behind us: kept on the one side, or a car would spin
  // round between two steps.
  const turn = p.turn < -Math.PI ? p.turn + 2 * Math.PI : p.turn
  const back = mirrored == null ? '' : `translateY(${units(2 * (EYE - mirrored) * k)}) scaleY(-1) `
  return `${back}translate3d(${units(p.x * k)}, ${units((EYE - RAIL + ride(s)) * k)}, ${units(depth - p.y * k)}) rotateY(${n(turn / RAD)}deg)`
}

// Its lamps: how far to each side, over the rail, and back from the nose.
const LAMP = { x: 0.97, z: 2.03, back: 0.3 }

/** One of the lead's lamps (`hand`, -1 or 1) as we see it, its nose `s`
 *  metres up the line: where its glare stands, facing us, and how much of
 *  it is turned our way. The water draws it out (`mirrored`). */
export function lampAt(s, hand, k, depth, mirrored = null) {
  const p = pose(s), c = Math.cos(p.turn), i = Math.sin(p.turn)
  const x = p.x + c * hand * LAMP.x - i * (LEN - LAMP.back), y = p.y + i * hand * LAMP.x + c * (LEN - LAMP.back)
  // Its own way is (-sin, cos): how nearly that is the way to the eye.
  const facing = Math.max(0, (i * x - c * y) / Math.hypot(x, y))
  const back = mirrored == null ? '' : `translateY(${units(2 * (EYE - mirrored) * k)}) scaleY(-1) `
  return {
    transform: `${back}translate3d(${units(x * k)}, ${units((EYE - RAIL - LAMP.z) * k)}, ${units(depth - y * k)})`,
    opacity: n(Math.min(1, facing ** 1.3 * 1.25)),
  }
}

/** The run: a car's keyframes from out of the frame on the right (`from`
 *  metres up the line) until it has gone by on the left (`to`), each what
 *  `place` says of it there; how long the whole round is, with the lake
 *  left alone for `rest` seconds; and each car's start behind the lead's. */
export function run({ from, to, cars, rest }, place) {
  const went = (from - to) / SPEED
  const round = went + (cars - 1) * APART / SPEED + rest
  const steps = Math.ceil((from - to) / 4)
  const frames = Array.from({ length: steps + 1 }, (_, i) => ({
    offset: +(i / steps * went / round).toFixed(6),
    ...place(from + (to - from) * i / steps),
  }))
  frames.push({ ...frames[steps], offset: 1 })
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
// Where a side's picture stops, short of the box; and where the last car's
// does, which has nobody behind it to walk through to.
const END = 0.9905, TAIL = 0.964
// Over this there is nothing on it.
const ROOF = 3.98
const ARM = { w: 2.4, h: 1.8, top: 5.45, ahead: 17 }

/** A car's side: which of its picture's width it takes, and where it
 *  stands: a little out from the car, over the wheels and the face's near
 *  edge and never across it, or the cut shows. The water's (`wet`) is drawn out long,
 *  over the roof too. */
export function side(k, { from = 0, last = false, wet = false } = {}) {
  const roof = wet ? SIDE.top : ROOF
  return {
    width: ((last ? TAIL : END) - from) * SIDE.w * k,
    height: (SIDE.h - SIDE.top + roof) * k,
    size: `${units((END - from) * SIDE.w * k)} ${units(SIDE.h * k)}`,
    transform: plane([-HALF - 1.5 / k, LEN + 0.75 - from * SIDE.w, roof], [0, -1, 0], [0, 0, -1], k),
  }
}

// Its wheels: how big they are, and where, from the back of it.
const WHEEL = 0.43
const AXLES = [1.85, 3.95, LEN - 3.95, LEN - 1.85]
/** Once round, in milliseconds: what they roll. */
export const TURN = 2 * Math.PI * WHEEL / SPEED * 1000

/** The near wheels, just behind the side, seen where its picture has
 *  nothing: `at(deg)` is each one's transform, turned that far. */
export function wheels(k) {
  const r = n(WHEEL * k)
  return AXLES.map(y => {
    const there = plane([-HALF - 1 / k, y + WHEEL, 2 * WHEEL], [0, -1, 0], [0, 0, -1], k)
    return { size: 2 * r, at: deg => `${there} translate(${units(r)}, ${units(r)}) rotate(${deg}deg) translate(${units(-r)}, ${units(-r)})` }
  })
}

// How far out the viaduct's near wall stands, and what of it, of the lake
// and of the platform the light comes down over (art.py's `shine`).
const CAST = { out: 2.39, w: 25.5, h: 5.2, top: 0.04, spare: 3 }

/** What a car's windows throw, on the wall it goes by. */
export function cast(k) {
  return { width: CAST.w * k, height: CAST.h * k, transform: plane([-CAST.out, LEN + CAST.spare, CAST.top], [0, -1, 0], [0, 0, -1], k) }
}

// A soft picture lying on the line, `w` metres of it from `ahead`: laid out
// a third of the size it is seen at, since it has no edge to lose.
const SOFT = 3
const lying = (ahead, w, wide, z, k) => ({
  width: w * k / SOFT,
  height: wide * k / SOFT,
  transform: plane([wide / 2, LEN + ahead, z], [0, -SOFT, 0], [-SOFT, 0, 0], k),
})

/** What its lamps push ahead of it, flat on the line. */
export const beam = k => lying(24, 24, 4.6, -0.28, k)

/** What it keeps the light off, under it. */
export const shade = k => lying(1.2, 22, 3, -0.3, k)

/** A lamp's glare, in metres each way. */
export const GLARE = 6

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
