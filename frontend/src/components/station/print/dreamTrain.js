// ── 夢の湖 — the train on Dream lake's beam (plan 360) ────────────
// The picture's line and its camera, said again for the browser: the
// train runs along the curve the picture was built round
// (scripts/dream-lake/scene.py, `line` and `place`), seen by the eye the
// picture was seen by, so it is the picture's own train wherever it is.
//
// A car is a window stood up where its side is (scene.py's SIDE), and what
// one sees through it: its shell, its panes clear; behind them, on two
// planes of their own, the people and the seats on our side and all that is
// further in, each slid on the glass as it is from where we stand; and over
// them the sky its paint gives back, which stays where it is while the train
// goes by under it. The nose is round, and no plane will do: it was
// photographed at thirty places down the line (NOSE), across a window that
// cuts its corner, and each is melted into the next. The browser's
// perspective does the rest, by animations the compositor turns by itself.
// Metres everywhere; x right, y away, z up, as scene.py.

const RAD = Math.PI / 180
export const EYE = 4                 // the camera's height over the water
const BEAM = 3.7                     // the beam's top
export const FLOOR = 1.5             // the platform's, whose tiles mirror the train
const LEN = 16.4, HALF = 1.58, GAP = 0.42
export const APART = LEN + GAP              // a car's nose to the next one's
const SPEED = 7                      // metres a second

// The windows' head and foot, over the beam: every one of them's.
const TOP = 3.02, TALL = 4.12

// The curve: it opens as it goes away, .3 of a degree a metre.
const R = 1 / (0.3 * RAD)
const S0 = 62 * RAD
const bend = s => (62 - 0.3 * s) * RAD
const at = s => [-11.5 + R * (Math.sin(S0) - Math.sin(bend(s))), 17.5 + R * (Math.cos(bend(s)) - Math.cos(S0))]

/** Where a car stands, its nose `s` metres up the line: the point under
 *  the back of it, and how far it is turned. It holds the beam near its
 *  ends, so it cuts the curve. */
export function pose(s) {
  const [ax, ay] = at(s + 2.6), [bx, by] = at(s + LEN - 2.6)
  const d = Math.hypot(ax - bx, ay - by)
  const dx = (ax - bx) / d, dy = (ay - by) / d
  // atan2 turns over behind us: kept on the one side, or a car would spin
  // round between two steps.
  const turn = Math.atan2(dy, dx) - Math.PI / 2
  return { x: (ax + bx) / 2 - dx * LEN / 2, y: (ay + by) / 2 - dy * LEN / 2, turn: turn < -Math.PI ? turn + 2 * Math.PI : turn }
}

/** A place on a car (x to its right, y ahead), in the scene. */
const on = (p, x, y) => [p.x + Math.cos(p.turn) * x - Math.sin(p.turn) * y, p.y + Math.sin(p.turn) * x + Math.cos(p.turn) * y]

/** Where the eye is, seen from the car: how far out from its side, and how
 *  far along it. */
function eye(p) {
  const c = Math.cos(p.turn), i = Math.sin(p.turn)
  return { out: p.x * c + p.y * i - HALF, along: p.x * i - p.y * c }
}

const n = v => +v.toFixed(3)
/** A length in the frame's units (index.css, .tpr-lake's --lake-u). */
export const units = v => `calc(var(--lake-u) * ${n(v)})`

// What stands on a car: its top corner on our left, and which way it runs
// from there, in degrees round from the car's own right.
const cut = 4.9                      // how far back from its tip the nose is its own picture
const CORNER = Math.atan2(-5, -2.58) // the chamfer's, from (1, LEN + .1) to (-HALF, LEN - cut)
// How far before its own front a car is drawn, seen past the round tail of the
// one before it, which is laid over it (art.py's `coach`).
const FRONT = 1.75
export const WINDOWS = {
  side: { x: -HALF, y: LEN, turn: -90, w: APART, z: TOP },
  // The lead's side, from where the nose leaves it.
  body: { x: -HALF, y: LEN - cut, turn: -90, w: APART - cut, z: TOP },
  // A car behind it; and the last, which ends in a nose that looks back.
  coach: { x: -HALF, y: LEN + FRONT, turn: -90, w: APART + FRONT, z: TOP },
  last: { x: -HALF, y: LEN + FRONT, turn: -90, w: LEN + FRONT, z: TOP },
  // The lead whole, on the one plane: its nose is seen further on.
  flat: { x: -HALF, y: LEN + 2.4, turn: -90, w: APART + 2.4, z: TOP },
  nose: { x: -HALF - Math.cos(CORNER) * 5.45, y: LEN - cut - Math.sin(CORNER) * 5.45, turn: CORNER / RAD, w: 6, z: TOP },
  // What the car's windows throw down on all it goes by.
  cast: { x: -HALF - 0.1, y: LEN + 3, turn: -90, w: LEN + 6, z: 1.6, tall: 5.2 },
}

/** The size a window is laid out at, `k` units to the metre. */
export const size = (w, k) => ({ width: units(WINDOWS[w].w * k), height: units((WINDOWS[w].tall ?? TALL) * k) })

/** A car's window as a transform, seen from `depth` units before the glass
 *  (the frame's `perspective`); given back by a mirror that lies `mirrored`
 *  metres up, the water or the tiles. */
export function carAt(s, w, k, depth, mirrored = null) {
  const p = pose(s), { x, y, turn, z } = WINDOWS[w]
  const [X, Y] = on(p, x, y)
  const back = mirrored == null ? '' : `translateY(${units(2 * (EYE - mirrored) * k)}) scaleY(-1) `
  return `${back}translate3d(${units(X * k)}, ${units((EYE - BEAM - z) * k)}, ${units(depth - Y * k)}) rotateY(${n(p.turn / RAD + turn)}deg)`
}

// The planes behind the glass (scene.py's DEPTHS and BAND): how far across
// the car, and the pictures that stand on them, laid out smaller than they
// are seen (`laid`) by as much as they are less looked at: a texture is as
// big as its layout, and there are three to a car.
const INSIDE = { near: { x: -1, laid: 0.85 }, far: { x: 1, laid: 0.6 } }
const BAND = { top: 2.13, w: LEN + 3.6, h: 1.71 }
export const within = (depth, k) => ({ width: units(BAND.w * k * INSIDE[depth].laid), height: units(BAND.h * k * INSIDE[depth].laid) })

/** The ceiling, which is all there is to see over those as it goes by: a plain
 *  strip behind the windows' heads. */
export const ceiling = (w, k) => {
  const before = WINDOWS[w].y - LEN + (w === 'body' ? cut + 0.45 : 0.3)
  return { left: units(before * k), width: units((WINDOWS[w].y - before - 0.3) * k), top: units((TOP - BAND.top) * k), height: units(0.6 * k) }
}

/** What is on one of them, slid and shrunk on the glass as the eye goes by:
 *  in the window's own axes. */
export function insideAt(s, depth, w, k) {
  const { out, along } = eye(pose(s)), f = out / (out + INSIDE[depth].x + HALF), up = EYE - BEAM
  const x = (LEN - along) * (1 - f) - (LEN - WINDOWS[w].y), y = TOP - up - (BAND.top - up) * f
  return `translate(${units(x * k)}, ${units(y * k)}) scale(${(f / INSIDE[depth].laid).toFixed(4)})`
}

// The sky its paint gives back, on a strip from MIRRORS[0] to MIRRORS[1]
// degrees round from straight ahead (art.py's `gloss`), laid out `STRIP`
// metres long, small and soft as it is, and drawn up.
const MIRRORS = [5, 130], STRIP = 10, HIGH = 0.5
export const sky = k => ({ width: units(STRIP * k), height: units(HIGH * k) })

// Where the last car's cab begins, from its front: nothing is seen through its
// tail, which is round (art.py's TAIL).
const TAIL = 11.2
/** What of a car's window its people are seen in: as far as its last pillar,
 *  or its end wall shows past its tail, over the car behind it. */
export const cabin = (w, k) => ({ left: 0, top: 0, height: '100%', width: units((w === 'last' ? FRONT + TAIL : WINDOWS[w].w - GAP - 0.2) * k) })

/** What of a car's window its paint fills, which is all the sky is seen on:
 *  under its head and over its foot, round at its tail, and at the lead's
 *  other end down toward the nose. */
export const outline = (w, k) => {
  const m = v => units(v * k), lead = w === 'body'
  return {
    top: m(0.27), height: m(TALL - 0.36), left: 0, width: m(WINDOWS[w].w - (w === 'last' ? 0 : GAP)),
    borderRadius: `${lead ? m(5) : 0} ${m(1.6)} ${m(0.9)} ${lead ? m(0.6) : 0} / ${lead ? m(0.75) : 0} ${m(1.35)} ${m(1.1)} ${lead ? m(0.5) : 0}`,
  }
}

/** Where that strip is on a car: which way each of its ends looks, by the
 *  mirror it is. */
export function skyAt(s, w, k) {
  const p = pose(s), facing = Math.atan2(-Math.cos(p.turn), -Math.sin(p.turn)) / RAD
  const looks = y => {
    const [x, z] = on(p, -HALF, y)
    return ((2 * facing - Math.atan2(x, z) / RAD + 180) % 360 + 360) % 360
  }
  const { y, w: long } = WINDOWS[w], a = looks(y), b = looks(y - long)
  const deg = long / (b - a)                                      // metres of the car to a degree
  const wide = (MIRRORS[1] - MIRRORS[0]) * deg
  return `translateX(${units((MIRRORS[0] - a) * deg * k)}) scale(${(wide / STRIP).toFixed(4)}, ${(TALL / HIGH).toFixed(4)})`
}

// Its lamps: how far to each side, over the beam, and back from the tip.
const LAMP = { x: 1.2, z: 1.045, back: 1.2 }

/** One of the lead's lamps (`hand`, -1 or 1) as we see it, its nose `s`
 *  metres up the line: where its glare stands, facing us, and how much of
 *  it is turned our way. The water draws it out (`mirrored`). */
export function lampAt(s, hand, k, depth, mirrored = null) {
  const p = pose(s), [x, y] = on(p, hand * LAMP.x, LEN - LAMP.back)
  // It looks ahead and out: how nearly that is the way to the eye.
  const [ax, ay] = [-Math.sin(p.turn) + 0.45 * hand * Math.cos(p.turn), Math.cos(p.turn) + 0.45 * hand * Math.sin(p.turn)]
  const facing = Math.max(0, -(ax * x + ay * y) / Math.hypot(x, y) / Math.hypot(ax, ay))
  const back = mirrored == null ? '' : `translateY(${units(2 * (EYE - mirrored) * k)}) scaleY(-1) `
  return {
    transform: `${back}translate3d(${units(x * k)}, ${units((EYE - BEAM - LAMP.z) * k)}, ${units(depth - y * k)})`,
    opacity: n(Math.min(1, facing ** 1.6 * 1.1)),
  }
}

/** A lamp's glare, in metres each way. */
export const GLARE = 5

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
  const when = s => (from - s) / SPEED * 1000
  return { frames, round: round * 1000, behind: APART / SPEED * 1000, when, share: s => Math.min(1, Math.max(0, when(s) / 1000 / round)) }
}

// ── the nose ──

/** Where on the line it was seen (build.mjs reads them here): each as far
 *  from the next as a pixel and a half of it slips. */
export const NOSE = [
  150, 81.4, 38.2, 29.3, 23.8, 19.8, 16.7, 14.1, 11.9, 9.9, 8.3, 6.7, 5.4, 4.1, 3, 1.9, 0.9, 0,
  -0.8, -1.7, -2.4, -3.2, -3.9, -4.5, -5.2, -5.8, -6.4, -6.9, -7.5, -8,
]
/** The two sheets it is dealt to by turns, five across. */
export const SHEET = { across: 5, down: 3 }
const cell = j => `translate(${-(j % SHEET.across) * 100 / SHEET.across}%, ${n(-Math.floor(j / SHEET.across) * 100 / SHEET.down)}%)`

/** One of its two sheets on the way (`hand`, 0 or 1), as keyframes. The one
 *  under is always whole; the one over it comes and goes, and each changes
 *  its picture while it is not seen. */
export function noseRun({ share }, hand) {
  const turns = [], fades = []
  const last = NOSE.length - 1
  for (let i = 0; i <= last; i++) {
    const at = share(NOSE[i])
    fades.push({ offset: at, opacity: i % 2 })
    // At the other's places this one changes.
    if (i % 2 !== hand) {
      const before = i - 1, after = i + 1
      if (before >= 0) turns.push({ offset: at, transform: cell((before - hand) / 2) })
      if (after <= last) turns.push({ offset: Math.min(1, at + 1e-5), transform: cell((after - hand) / 2) })
    }
  }
  return { turns: whole(turns), fades: whole(fades) }
}

/** The picture nearest to where it stands still. */
export function noseStill(s) {
  const i = NOSE.reduce((best, v, j) => (Math.abs(v - s) < Math.abs(NOSE[best] - s) ? j : best), 0)
  return { hand: i % 2, transform: cell((i - i % 2) / 2) }
}

// Keyframes that go all the way: held before the first and after the last,
// and of those crowded at the start (places further than the line goes) the
// last alone.
function whole(frames) {
  const going = frames.filter((f, i) => f.offset > 0 || frames[i + 1]?.offset > 0 || i === frames.length - 1)
  return [{ ...going[0], offset: 0 }, ...going.filter(f => f.offset > 0 && f.offset < 1), { ...going[going.length - 1], offset: 1 }]
}
