// ── 夢の湖 — the train on Dream lake's beam (plan 360) ────────────
// The picture's line and its camera, said again for the browser: the
// train runs along the curve the picture was built round
// (scripts/dream-lake/scene.py, `line` and `place`), seen by the eye the
// picture was seen by, so it is the picture's own train wherever it is.
//
// A car is a window stood up where its side is (scene.py's SIDE), and what
// one sees through it: its shell, its panes clear; behind them, on two
// planes of their own, the people and the seats on our side and all that is
// further in, each slid on the glass as it is from where we stand. What its
// paint mirrors is on it. The nose is round, and no plane will do: it was
// photographed at thirty places down the line (NOSE), across a window that
// cuts its corner, and each is melted into the next. The browser's
// perspective does the rest, by animations the compositor turns by itself.
//
// But the compositor draws a texture smaller by the pixels it happens to
// fall on: a car down the line, seen a tenth as long as it was laid out, was
// a different handful of its window posts at every frame, and glittered. So
// a car is laid out a few times over, each for a stretch of the line (its
// `laid`, dreamLake.js), and one melts into the next as it comes. What is not
// on its stretch is put away (AWAY), or a phone would keep every one of them.
// Metres everywhere; x right, y away, z up, as scene.py.

const RAD = Math.PI / 180
export const EYE = 4                 // the camera's height over the water
const BEAM = 3.7                     // the beam's top
export const FLOOR = 2.35            // the platform's, whose tiles mirror the train
const YAW = 17, KERB = 1.05          // how it is turned; its edge's stones, and the yellow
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

// How it is laid out, `l`: units to the metre along the car (x) and up it (y).
// Seen from ahead of it a car is short for its height, and so it is laid.

/** The size a window is laid out at. */
export const size = (w, l) => ({ width: units(WINDOWS[w].w * l.x), height: units((WINDOWS[w].tall ?? TALL) * l.y) })

/** A car's window as a transform, `k` units to the metre and seen from
 *  `depth` of them before the glass (the frame's `perspective`); given back by
 *  a mirror that lies `mirrored` metres up, the water or the tiles. */
export function carAt(s, w, { k, l = { x: k, y: k }, depth, mirrored = null }) {
  const p = pose(s), { x, y, turn, z } = WINDOWS[w]
  const [X, Y] = on(p, x, y)
  const back = mirrored == null ? '' : `translateY(${units(2 * (EYE - mirrored) * k)}) scaleY(-1) `
  return `${back}translate3d(${units(X * k)}, ${units((EYE - BEAM - z) * k)}, ${units(depth - Y * k)}) rotateY(${n(p.turn / RAD + turn)}deg) scale(${(k / l.x).toFixed(4)}, ${(k / l.y).toFixed(4)})`
}

// The planes behind the glass (scene.py's DEPTHS and BAND): how far across
// the car, and the pictures that stand on them, laid out smaller than they
// are seen (`laid`) by as much as they are less looked at: a texture is as
// big as its layout, and there are three to a car.
const INSIDE = { near: { x: -1, laid: 0.85 }, far: { x: 1, laid: 0.6 } }
const BAND = { top: 2.13, w: LEN + 3.6, h: 1.71 }
export const within = (depth, l) => ({ width: units(BAND.w * l.x * INSIDE[depth].laid), height: units(BAND.h * l.y * INSIDE[depth].laid) })

/** The ceiling, which is all there is to see over those as it goes by: a plain
 *  strip behind the windows' heads, a dot of it drawn out. */
export const ceiling = (w, l) => {
  const before = WINDOWS[w].y - LEN + (w === 'body' ? cut + 0.45 : 0.3)
  const [long, tall] = [(WINDOWS[w].y - before - 0.3) * l.x, 0.6 * l.y]
  return { left: units(before * l.x), top: units((TOP - BAND.top) * l.y), width: units(DOT), height: units(DOT), scale: `${n(long / DOT)} ${n(tall / DOT)}` }
}
const DOT = 3

/** What is on one of them, slid and shrunk on the glass as the eye goes by:
 *  in the window's own axes. */
export function insideAt(s, depth, w, l) {
  const { out, along } = eye(pose(s)), f = out / (out + INSIDE[depth].x + HALF), up = EYE - BEAM
  const x = (LEN - along) * (1 - f) - (LEN - WINDOWS[w].y), y = TOP - up - (BAND.top - up) * f
  return `translate(${units(x * l.x)}, ${units(y * l.y)}) scale(${(f / INSIDE[depth].laid).toFixed(4)})`
}

// Where the last car's cab begins, from its front: nothing is seen through its
// tail, which is round (art.py's TAIL).
const TAIL = 11.2
/** What of a car's window its people are seen in: as far as its last pillar,
 *  or its end wall shows past its tail, over the car behind it. */
export const cabin = (w, l) => ({ left: 0, top: 0, height: '100%', width: units((w === 'last' ? FRONT + TAIL : WINDOWS[w].w - GAP - 0.2) * l.x) })

// Its lamps: how far to each side, over the beam, and back from the tip.
const LAMP = { x: 1.2, z: 1.045, back: 1.2 }

/** One of the lead's lamps (`hand`, -1 or 1) as we see it, its nose `s`
 *  metres up the line: where its glare stands, facing us, and how much of
 *  it is turned our way. The water draws it out (`mirrored`). */
export function lampAt(s, hand, { k, depth, mirrored = null }) {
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

// Where what is not to be seen is put, in the frame's units. Hidden by its
// opacity alone, an animated layer keeps its texture: a phone held every
// laying of every car at once, some ninety pictures, ran out, and dropped the
// sky. So far off, the browser keeps nothing of it. Never `visibility`, which
// wakes the main thread.
const AWAY = -20000
const put = (away, transform = '') => `translateX(${units(away ? AWAY : 0)}) ${transform}`.trim()
/** The same, for what else comes and goes on the lake. */
export const aside = away => put(away)
/** How long before it is seen it is back, in metres of the line: a second,
 *  for a slow phone to draw it in. */
const READY = 7
const INSTANT = 1e-5

/** The run: a car's keyframes from out of the frame on the right (`from`
 *  metres up the line) until it has gone by on the left (`to`), each what
 *  `place` says of it there; how long the whole round is, with the lake
 *  left alone for `rest` seconds; and each car's start behind the lead's.
 *  `on` is the stretch of the line it is wanted for, if not the whole of it:
 *  it waits at either end of it, `aside` where it is not to be seen. */
export function run({ from, to, cars, rest }, place, { on: [in_, out] = [from, to], aside = false } = {}) {
  const went = (from - to) / SPEED
  const round = went + (cars - 1) * APART / SPEED + rest
  const steps = Math.ceil((from - to) / 4)
  const when = s => (from - s) / SPEED * 1000
  // Every laying of a car is placed at the same steps, or two would part
  // between them as one melts into the other.
  const step = s => (from - s) / (from - to) * steps
  const first = Math.max(0, Math.floor(step(in_ + READY))), last = Math.min(steps, Math.ceil(step(out)))
  const frame = (i, away = false) => {
    const { transform, ...more } = place(from + (to - from) * i / steps)
    return { ...more, ...(transform && { transform: aside ? put(away, transform) : transform }) }
  }
  const at = i => +(i / steps * went / round).toFixed(6)
  const frames = Array.from({ length: last - first + 1 }, (_, i) => ({ offset: at(first + i), ...frame(first + i) }))
  if (first) frames.unshift({ offset: 0, ...frame(first, true) }, { offset: at(first) - INSTANT, ...frame(first, true) })
  frames.push({ offset: at(last) + INSTANT, ...frame(last, true) }, { offset: 1, ...frame(last, true) })
  return { frames, round: round * 1000, behind: APART / SPEED * 1000, when, share: s => Math.min(1, Math.max(0, when(s) / 1000 / round)) }
}

/** What of the frame the platform's tiles fill, as a polygon in a box of it
 *  (`top` and `tall`, its shares), so that they alone mirror the train: they
 *  stop short of its edge, `edge` metres before us, which goes away to the
 *  right by `YAW` (scene.py's `platform`). */
export function tiles({ w, h, hz, line: { depth, edge } }, top, tall) {
  const turn = YAW * RAD, far = edge * Math.cos(turn) - KERB
  const y = x => ((hz * h + (EYE - FLOOR) * depth * (Math.cos(turn) - (x - w / 2) / depth * Math.sin(turn)) / far) / h - top) / tall * 100
  return `polygon(0 ${n(y(0))}%, 100% ${n(y(w))}%, 100% 100%, 0 100%)`
}

// ── nearer and nearer ──

// How long one laying of a car is in melting into the next, in metres of the
// line.
const MELT = 2.5

/** The stretch of the line the `i`th of a car's layings (`laid`) is seen on,
 *  its front where it comes in and where it goes: `upto` is where each one
 *  begins. It is whole until the next has come in over it. */
export const stretch = (laid, i, { from, to }) => [i ? laid[i].upto : from, i + 1 < laid.length ? laid[i + 1].upto - MELT : to]

/** It comes in over the one before it, and goes under the next. */
export function meltRun({ share }, laid, i, trip) {
  const [in_, out] = stretch(laid, i, trip)
  const frames = i ? [{ offset: 0, opacity: 0 }, { offset: share(in_), opacity: 0 }, { offset: share(in_ - MELT), opacity: 1 }] : [{ offset: 0, opacity: 1 }]
  if (i + 1 < laid.length) frames.push({ offset: share(out), opacity: 1 }, { offset: share(out) + INSTANT, opacity: 0 })
  return [...frames, { offset: 1, opacity: i + 1 < laid.length ? 0 : 1 }]
}

/** The one it is seen as, standing still. */
export const laidAt = (laid, s) => laid.findLastIndex((l, i) => !i || s <= l.upto - MELT)

// ── the nose ──

/** Where on the line it was seen (build.mjs reads them here): each as far
 *  from the next as a pixel and a half of it slips. */
export const NOSE = [
  150, 81.4, 38.2, 29.3, 23.8, 19.8, 16.7, 14.1, 11.9, 9.9, 8.3, 6.7, 5.4, 4.1, 3, 1.9, 0.9, 0,
  -0.8, -1.7, -2.4, -3.2, -3.9, -4.5, -5.2, -5.8, -6.4, -6.9, -7.5, -8,
]
/** The two sheets it is dealt to by turns, five across. */
export const SHEET = { across: 5, down: 3 }

/** The `i`th of its pictures, on which sheet (`hand`) and where. Each is a box
 *  of its own: one sheet moved under a window had to be drawn anew at every
 *  picture, and on a phone the nose came by with half of it missing. */
export function noseCell(i) {
  const j = (i - i % 2) / 2
  return {
    hand: i % 2,
    style: {
      backgroundSize: `${SHEET.across * 100}% ${SHEET.down * 100}%`,
      backgroundPosition: `${n(j % SHEET.across * 100 / (SHEET.across - 1))}% ${n(Math.floor(j / SHEET.across) * 100 / (SHEET.down - 1))}%`,
    },
  }
}

/** Those of them that are seen on a stretch of the line. */
export const noseOn = ([in_, out]) => NOSE.flatMap((_, i) => ((NOSE[i - 1] ?? Infinity) > out && (NOSE[i + 1] ?? -Infinity) < in_ ? [i] : []))

/** One of them on the way: it comes in over the one before it as that one's
 *  place is left behind, is whole at its own, and goes once the next is
 *  whole over it. */
export function noseRun({ share }, i) {
  const frames = [], add = (at, away, opacity) => frames.push({ offset: Math.min(1, at), transform: put(away), opacity })
  const before = i ? share(NOSE[i - 1]) : 0, own = share(NOSE[i])
  // What comes in before the line begins is there from the first.
  if (before > 0) {
    const ready = share(NOSE[i - 1] + READY)
    if (ready > INSTANT) { add(0, true, 0); add(ready - INSTANT, true, 0) }
    add(ready > INSTANT ? ready : 0, false, 0)
    add(before, false, 0)
  }
  add(own > before ? own : 0, false, 1)
  if (i + 1 < NOSE.length) {
    const gone = share(NOSE[i + 1])
    add(gone, false, 1)
    add(gone + INSTANT, true, 0)
    add(1, true, 0)
  } else add(1, false, 1)
  // Of those crowded at the start (places further than the line goes) the last.
  const going = frames.filter((f, k) => f.offset > 0 || !(frames[k + 1]?.offset === 0))
  return going[0].offset > 0 ? [{ ...going[0], offset: 0 }, ...going] : going
}

/** The picture nearest to where it stands still. */
export const noseStill = s => NOSE.reduce((best, v, j) => (Math.abs(v - s) < Math.abs(NOSE[best] - s) ? j : best), 0)
