// ── 夢の湖 — Dream lake behind Today's gate (plan 358) ──────────
// The style's own view, where the station has its print of the hour:
// one place by night and by day, the app's theme saying which (the
// hour and the season are the prints'). A look is shaped as print.json's
// are, so the gate reads its inks and its disc the same way, and the
// picture stands in the print's own frames: the light in its sky under
// the dial, its shore on the print's horizon.
//
// `disc.kind: 'foil'` is the dial as a disc (TodayDial): the foil turns,
// the label the count is set on stands still.
const LOOKS = {
  'dream-night': {
    view: '夢の湖',
    sky: [[0, '#081f63'], [0.3, '#0c3488'], [0.55, '#13549f'], [0.8, '#2f93b4'], [1, '#c78f93']],
    band: '#061746',
    ground: '#0b2a63',
    disc: { kind: 'foil', fill: ['#ffffff', '#dcebf8'], glow: '#6fb8ff', glowOp: 0.5, haloGlow: 0.4, maria: false, fare: '#f3fbff' },
    ink: { text: '#f3fbff', soft: '#d4e9fa', discSoft: '#33527e', countA: '#0a2250', countB: '#0a2250' },
  },
  'dream-day': {
    view: '夢の湖',
    sky: [[0, '#4f9fec'], [0.3, '#68b3f4'], [0.6, '#96d4fa'], [0.85, '#d3effd'], [1, '#ecf8fd']],
    band: '#4896e6',
    ground: '#bfe3f6',
    disc: { kind: 'foil', fill: ['#ffffff', '#eaf5fd'], glow: '#ffffff', glowOp: 0.7, haloGlow: 0, maria: false, fare: '#0a2250' },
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
// fare's outside that.
export const LAKE = {
  phone: { file: 'lake', x: 0, y: -43, w: 390, h: 844, dial: { disc: 98, halo: 114, fare: 128 } },
  desk: { file: 'lake', wide: true, x: -250, y: -2, w: 1440, h: 900, dial: { disc: 117, halo: 136, fare: 152 } },
}
