import BOXES from './lake.json'

// ── 夢の湖 — Dream lake behind Today's gate (plan 360) ──────────
// The style's own view, where the station has its print of the hour:
// one place by night and by day, the app's theme saying which (the
// hour and the season are the prints'). A look is shaped as print.json's
// are, so the gate reads its inks and its disc the same way, and the
// picture stands in the print's own frames: the light in its sky under
// the dial, its shore on the print's horizon.
//
// Its sky runs out into its ground: it is what stands there until the lake is
// up, and a horizon with nothing on it is a line across the screen.
//
// `disc.kind: 'foil'` is the dial as a disc (TodayDial): the foil turns,
// the label the count is set on stands still. `light` is the picture of its
// glow (scripts/dream-lake/fit.py's GLOWS says `glow` and `glowOp` again).
const LOOKS = {
  'dream-night': {
    view: '夢の湖',
    sky: [[0, '#0d2460'], [0.2, '#0d2460'], [0.4, '#0c3488'], [0.55, '#13549f'], [0.78, '#2b84ac'], [1, '#0b2a63']],
    band: '#0d2460',
    ground: '#0b2a63',
    disc: { kind: 'foil', light: 'glow-night', fill: ['#ffffff', '#dcebf8'], glow: '#6fb8ff', glowOp: 0.5, haloGlow: 0.4, maria: false, fare: '#f3fbff' },
    ink: { text: '#f3fbff', soft: '#d4e9fa', discSoft: '#33527e', countA: '#0a2250', countB: '#0a2250' },
  },
  'dream-day': {
    view: '夢の湖',
    sky: [[0, '#4a90dc'], [0.2, '#4a90dc'], [0.4, '#68b3f4'], [0.6, '#96d4fa'], [0.85, '#d3effd'], [1, '#bfe3f6']],
    band: '#4a90dc',
    ground: '#bfe3f6',
    disc: { kind: 'foil', light: 'glow-day', fill: ['#ffffff', '#eaf5fd'], glow: '#ffffff', glowOp: 0.7, haloGlow: 0, maria: false, fare: '#0a2250' },
    ink: { text: '#0a2250', soft: '#1b3c6e', discSoft: '#33527e', countA: '#0a2250', countB: '#0a2250' },
  },
}

/** The style's look by name (`dream-night`, `dream-day`), or undefined
 *  for a print's. */
export const dreamLook = name => LOOKS[name]

/** The look for the theme on the screen. */
export const dreamName = theme => (theme === 'light' ? 'dream-day' : 'dream-night')

// Each frame's picture (scripts/dream-lake/build.mjs) in the print's
// units: the phone's is the whole screen the canvas drew, a tab bar and
// a HUD taller than the print's frame; the desk's runs on under the
// rail, 256 wide. Both set the light in the sky on the dial's centre.
//
// `dial` is the disc's own size, over the print's sun: a disc wide enough
// to hold the count on its label, its lines' ring just off it and the
// fare's outside that. `rise` is how far up a short frame may take that
// dial (usePrint.js's LIFT is the print's, whose rings are narrower): the
// rings keep a margin under the HUD. `lift` is how much further than its print the
// picture goes up on a short frame, so that the train still runs between
// the missions and Adjust.
//
// `drift` is what is ever seen of the clouds' strip, as shares of it from the
// frame's middle (scripts/dream-lake/fit.py's DRIFT).
//
// The rest is the picture's camera, so what moves in it moves in the same
// place (DreamLake.jsx): `hz` the horizon down the frame, `lamp` the
// lamp's light, `mills` the first mill's (as a tangent), and the `line`'s:
// `depth` its focal length, `k` its units to the metre, where the train
// comes in and has gone by (`from`, `to`: metres up the line,
// print/dreamTrain.js), its `cars`, the seconds the lake is left alone
// (`rest`), where the canvas drew it (`drawn`), where it is when the lake
// opens, and how far before us the platform's edge is (`edge`, scene.py's).
// `laid` is how a car is laid out as it comes, each from where its front is
// `upto` metres up the line, by the cut of its pictures it wears there (CUTS):
// a phone keeps a moving picture at its file's own size, so each is about as
// big as it is seen there and no bigger, or it glitters. The desk's last, which
// goes by the closest, wears them whole. `nose` is its nose's, in units to the
// metre.
/** How big each cut of a car's pictures is, in points to the metre along it and
 *  up it (scripts/dream-lake/fit.py's SIZES; a phone is three times as dense as
 *  its layout, a desk twice), and whole; and how many of those go to a unit of
 *  the frame where it is laid out. A picture is laid out in its own
 *  proportions, or the browser draws it again as large as it is seen. */
export const CUTS = { s: [22, 34], m: [34, 56], l: [60, 80], whole: [88, 88] }
const POINTS = 7
const cut = (size, upto) => ({ size, upto, x: CUTS[size][0] / POINTS, y: CUTS[size][1] / POINTS })

export const LAKE = {
  phone: {
    name: '', x: 0, y: -43, w: 390, h: 844, dial: { disc: 98, halo: 114, fare: 128, light: '' }, rise: 38, lift: 1.6, drift: [-0.275, 0.15],
    hz: 0.712, lamp: [0.0706, 0.597], mills: -0.155,
    line: {
      depth: 420.3, k: 24, from: 84, to: -15, cars: 6, rest: 11, drawn: 6, opens: 27,
      laid: [cut('s'), cut('m', 28), cut('l', 14)],
      nose: [{ x: 4.75, y: 4.75 }, { upto: 20, x: 12, y: 12 }],
    },
  },
  desk: {
    name: '-wide', x: -250, y: -2, w: 1440, h: 900, dial: { disc: 117, halo: 136, fare: 152, light: '-wide' }, lift: 0, drift: [-0.405, 0.28],
    hz: 0.742, lamp: [0.933, 0.58], mills: -0.52,
    line: {
      depth: 810, k: 44, from: 154, to: -22, cars: 7, rest: 11, drawn: 3.5, opens: 34, edge: 11,
      laid: [cut('s'), cut('m', 46), cut('l', 26), cut('whole', 14)],
      nose: [{ x: 8.5, y: 8.5 }, { upto: 24, x: 22, y: 22 }],
    },
  },
}

// The mills on the far water (scene.py's MILLS, which has their towers): how
// far round from the first each stands, as a tangent, how far off, and how it
// is turned at rest. A hub's height and a blade's length, in metres.
const MILLS = [[0, 1500, 10], [0.08, 1850, 47], [0.152, 1660, 81]]
const HUB = 112, BLADE = 62, EYE = 4

/** Where a frame's mills turn: each hub, from the frame's middle and its
 *  horizon, and its blades' reach, in the frame's units. */
export const mills = device => MILLS.map(([round, far, rest]) => {
  const { mills: first, line: { depth } } = LAKE[device]
  const x = (first + round) * depth, m = Math.hypot(first + round, 1) * depth / far
  return { x, up: (HUB - EYE) * m, reach: BLADE * m, rest }
})

/** How many moments of the clouds there are (scripts/dream-lake/build.mjs). */
export const CLOUDS = 6

// The train's: its nose, what the water and the desk's tiles give back of it,
// its ceiling; and at each size it is laid out at, its sides, its tail and its
// people, near and far, who look up in the last of them alone.
const CAR = ['nose0', 'nose1', 'wet', 'wet-lead', 'ceiling']
const SHELL = ['body', 'side', 'tail']
const sized = (part, size) => (size === 'whole' ? part : `${part}-${size}`)
const train = device => [
  ...CAR, ...(device === 'desk' ? ['flat', 'flat-lead'] : []),
  ...LAKE[device].line.laid.flatMap(({ size }, i) => [
    ...SHELL, ...['lead', 'a', 'b'].flatMap(who => ['far', 'near0', ...(looksUp(i) ? ['near1'] : [])].map(depth => `${who}-${depth}`)),
  ].map(part => sized(part, size))),
].map(part => `car-${part}`)

/** Down the line nobody is seen to look up: from the third laying on they do. */
export const looksUp = laying => laying > 1
/** A picture of a car's, at the size a laying of it wears. */
export const carPicture = (part, { size }, time) => `car-${sized(part, size)}-${time}`
/** Where the brightest stars of a frame are: each a share of it across and
 *  down, and how bright. They breathe; the rest are one still field. */
export const glints = name => BOXES[name].glints ?? []

/** Every picture a view is made of, by name (skin/art.js): what it comes up
 *  with, and what it can wait for (`later`): the waves and the clouds' other
 *  moments, which only come round once it moves. */
export function lakePictures(look, device, later = false) {
  const time = look === 'dream-day' ? 'day' : 'night'
  const name = `lake-${time}${LAKE[device].name}`
  const parts = Object.keys(BOXES[name]).filter(part => part !== 'glints' && part.startsWith('wave') === later).map(part => `${name}-${part}`)
  if (later) return [...parts, ...Array.from({ length: CLOUDS - 1 }, (_, i) => `drift${i + 1}-${time}${LAKE[device].name}`)]
  return [
    ...parts,
    `glow-${time}${LAKE[device].dial.light}`, 'foil-shade',
    `drift0-${time}${LAKE[device].name}`,
    ...['mist', ...train(device)].map(part => `${part}-${time}`),
    ...(time === 'night' ? ['car-throw', 'car-glare', 'glint-night'] : []),
  ]
}
