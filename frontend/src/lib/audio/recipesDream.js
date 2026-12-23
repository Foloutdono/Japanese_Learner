import { tones, bar, noiseTicks, noiseSweep, thump } from './synth'

// ── Dream lake's voices (plan 358) ────────────────────────
// What the app's second style sounds like: water, glass and the small
// electronics of a handheld, in D with its major seventh and its raised
// fourth, where the station's own voices are bells and wood in C. One
// voice per moment, not a palette: they are chosen by the style, and a
// style is one choice.
//
// Each is written to stand where the station's default stands. `level`
// is measured against it (scripts/measure-voices.mjs, as the variants of
// recipes.js are), so the trims in settings.js, the sound page's sliders
// and the mute all mean in this style what they mean in the other. A
// moment with no voice here keeps the station's: the exam's warning, the
// flap board, the doors, the pass's clip, and the level-up's charge,
// whose swell is scored to the scene's clock.

// Two of a note a few cents apart: the slow beat between them is the
// shimmer.
const wide = (note, cents = 6) => [-1, 1].map(side => ({
  ...note,
  freq: note.freq * 2 ** (side * cents / 1200),
  to: note.to && note.to * 2 ** (side * cents / 1200),
  peak: note.peak * 0.6,
}))

// A drop of water: a sine that climbs nearly an octave as it closes.
const drop = (freq, at = 0, peak = 0.14, dur = 0.07) => ({ freq, to: freq * 1.9, at, dur, peak, attack: 0.006 })

const glass = (freq, at, dur, peak) => ({ freq, at, dur, peak, material: 'glass' })

const pad = (ctx, bus, freqs, { at = 0, dur, peak, attack = 0.25 }) => tones(ctx, bus, freqs.flatMap((freq, i) => (
  wide({ freq, at: at + i * 0.03, dur, peak, attack, type: 'triangle', floor: 0.12 }, 7)
)))

/** The style's voice for a moment, by the moment's key. */
export const DREAM_VOICES = {
  click: {
    key: 'dream',
    label: 'Cursor',
    note: 'a short pitched tick, the cursor of a menu moving',
    level: 1.235,
    play: (ctx, bus) => tones(ctx, bus, [{ freq: 1864.66, to: 1396.9, dur: 0.034, peak: 0.15, type: 'triangle' }, { freq: 3729.3, dur: 0.014, peak: 0.04 }]),
  },
  toggle: {
    key: 'dream',
    label: 'Slide lock',
    note: 'a latch sliding home',
    level: 1.281,
    play: (ctx, bus) => { noiseTicks(ctx, bus, [{ freq: 2600, peak: 0.12, q: 4, dur: 0.012 }]); tones(ctx, bus, [{ freq: 739.99, to: 1479.98, at: 0.012, dur: 0.075, peak: 0.13, type: 'triangle' }]) },
  },
  'click-menu': {
    key: 'dream',
    label: 'Panel up',
    note: 'a breath of air and three notes up: a panel rising',
    level: 0.998,
    space: 0.1,
    play: (ctx, bus) => { noiseSweep(ctx, bus, { dur: 0.16, peak: 0.035, from: 900, mid: 2600, to: 4200, q: 0.8, hold: 0.5, attack: 0.04 }); tones(ctx, bus, [880, 1108.73, 1661.22].map((f, i) => ({ freq: f, at: i * 0.032, dur: 0.09, peak: 0.095 - i * 0.012, type: 'triangle' }))) },
  },
  'click-close-menu': {
    key: 'dream',
    label: 'Panel down',
    note: 'the same three notes down, the air let out',
    level: 0.981,
    space: 0.1,
    play: (ctx, bus) => { noiseSweep(ctx, bus, { dur: 0.16, peak: 0.035, from: 4200, mid: 2200, to: 800, q: 0.8, hold: 0.4, attack: 0.02 }); tones(ctx, bus, [1661.22, 1108.73, 880].map((f, i) => ({ freq: f, at: i * 0.032, dur: 0.09, peak: 0.075 + i * 0.012, type: 'triangle' }))) },
  },
  'click-mode-selection': {
    key: 'dream',
    label: 'Droplet',
    note: 'one drop of water',
    level: 0.645,
    space: 0.06,
    play: (ctx, bus) => tones(ctx, bus, [drop(740, 0, 0.17, 0.062), { freq: 2959.96, at: 0.03, dur: 0.05, peak: 0.022 }]),
  },
  'click-screen-selection': {
    key: 'dream',
    label: 'Ripple',
    note: 'a drop, and two rings of glass after it',
    level: 1.031,
    space: 0.24,
    play: (ctx, bus) => { tones(ctx, bus, [drop(554.37, 0, 0.13, 0.09)]); bar(ctx, bus, [glass(1318.51, 0.05, 0.38, 0.085), glass(1975.53, 0.11, 0.5, 0.07)]) },
  },
  correct: {
    key: 'dream',
    label: 'Two bubbles',
    note: 'two bubbles rising into a glass fifth',
    level: 1.003,
    space: 0.22,
    play: (ctx, bus) => { tones(ctx, bus, [drop(739.99, 0, 0.13, 0.08), drop(1108.73, 0.075, 0.12, 0.08)]); bar(ctx, bus, [glass(1479.98, 0.13, 0.5, 0.10), glass(2217.46, 0.17, 0.42, 0.05)]) },
  },
  wrong: {
    key: 'dream',
    label: 'Sinking',
    note: 'a note that sinks a third, never a buzz',
    level: 0.87,
    space: 0.14,
    play: (ctx, bus) => tones(ctx, bus, [...wide({ freq: 392, to: 311.13, dur: 0.30, peak: 0.17, type: 'triangle', attack: 0.014 }, 9), ...wide({ freq: 784, to: 622.25, dur: 0.20, peak: 0.07, attack: 0.014 }, 9)]),
  },
  'card-flip': {
    key: 'dream',
    label: 'Tray',
    note: 'a disc tray sliding, and its catch',
    level: 0.93,
    space: 0.05,
    play: (ctx, bus) => { noiseSweep(ctx, bus, { dur: 0.09, peak: 0.20, from: 1200, mid: 3800, to: 5200, q: 1.1, hold: 0.35, attack: 0.02 }); noiseTicks(ctx, bus, [{ at: 0.085, freq: 2100, peak: 0.5, q: 5, dur: 0.02 }]); tones(ctx, bus, [{ freq: 1479.98, at: 0.085, dur: 0.07, peak: 0.05, type: 'triangle' }]) },
  },
  'card-transition': {
    key: 'dream',
    label: 'Slip',
    note: 'a card slipped away, almost only air',
    level: 0.699,
    space: 0.08,
    play: (ctx, bus) => { noiseSweep(ctx, bus, { dur: 0.19, peak: 0.10, from: 4200, mid: 2400, to: 900, q: 0.9, hold: 0.3, attack: 0.03 }); tones(ctx, bus, [{ freq: 988, to: 659, dur: 0.12, peak: 0.02 }]) },
  },
  'gate-chime': {
    key: 'dream',
    label: 'Disc spins up',
    note: 'a disc spinning up, then five notes of glass',
    level: 1.627,
    space: 0.34,
    play: (ctx, bus) => {
      noiseSweep(ctx, bus, { dur: 0.62, peak: 0.075, from: 260, mid: 1300, to: 5200, q: 1.6, swell: 0.8 })
      tones(ctx, bus, [{ freq: 110, to: 440, dur: 0.62, peak: 0.05, type: 'sawtooth', attack: 0.4 }, { freq: 220, to: 880, dur: 0.62, peak: 0.05, attack: 0.45 }])
      bar(ctx, bus, [880, 1108.73, 1318.51, 1661.22, 2217.46].map((f, i) => glass(f, 0.50 + i * 0.062, 0.7 + i * 0.12, 0.10 - i * 0.008)))
    },
  },
  'platform-chime': {
    key: 'dream',
    label: 'Boot',
    note: 'the machine waking: a slow chord and four bells',
    level: 1.653,
    space: 0.42,
    play: (ctx, bus) => { pad(ctx, bus, [146.83, 293.66, 440, 554.37, 659.26], { dur: 2.9, peak: 0.055, attack: 0.9 }); bar(ctx, bus, [1108.73, 1661.22, 2217.46, 1318.51].map((f, i) => glass(f, 0.75 + i * 0.21, 1.4, 0.075))) ; noiseSweep(ctx, bus, { dur: 1.1, peak: 0.02, from: 500, mid: 3000, to: 7000, q: 0.7, swell: 0.9 }) },
  },
  arrival: {
    key: 'dream',
    label: 'Lake',
    note: 'three bells down onto a still chord',
    level: 1.534,
    space: 0.36,
    play: (ctx, bus) => { bar(ctx, bus, [glass(1108.73, 0, 0.8, 0.10), glass(880, 0.20, 0.9, 0.10), glass(587.33, 0.42, 1.5, 0.12)]); pad(ctx, bus, [293.66, 440, 659.26], { at: 0.32, dur: 1.7, peak: 0.045, attack: 0.3 }) },
  },
  'fare-tick': {
    key: 'dream',
    label: 'Write',
    note: 'two square blips, a byte written',
    level: 2.6,
    play: (ctx, bus) => tones(ctx, bus, [{ freq: 2637.02, dur: 0.022, peak: 0.07, type: 'square' }, { freq: 3951.07, at: 0.036, dur: 0.040, peak: 0.055, type: 'square' }]),
  },
  'card-stamp': {
    key: 'dream',
    label: 'Saved',
    note: 'a soft press and two small bells: saved',
    level: 0.76,
    space: 0.12,
    play: (ctx, bus) => { thump(ctx, bus, { from: 210, to: 105, dur: 0.10, peak: 0.13 }); noiseTicks(ctx, bus, [{ freq: 1900, peak: 0.2, q: 6, dur: 0.02 }]); bar(ctx, bus, [glass(1661.22, 0.07, 0.26, 0.055), glass(2217.46, 0.12, 0.32, 0.05)]) },
  },
  'level-burst': {
    key: 'dream',
    label: 'Chrome',
    note: 'a crash of air, a low hit, a chrome chord and a fall of bells',
    level: 2.064,
    space: 0.4,
    play: (ctx, bus) => {
      noiseSweep(ctx, bus, { dur: 0.5, peak: 0.16, from: 6500, mid: 3200, to: 700, q: 0.6, hold: 0.08, attack: 0.004 }); thump(ctx, bus, { from: 150, to: 48, dur: 0.42, peak: 0.34 })
      pad(ctx, bus, [146.83, 293.66, 440, 554.37, 659.26, 830.61], { dur: 2.6, peak: 0.075, attack: 0.03 })
      bar(ctx, bus, [glass(1108.73, 0, 1.3, 0.13), glass(1661.22, 0.02, 1.3, 0.11), ...[3322.44, 2959.96, 2637.02, 2217.46, 1975.53, 1661.22, 2217.46, 3322.44].map((f, i) => glass(f, 0.18 + i * 0.085, 0.55, 0.05))])
    },
  },
  'day-clear': {
    key: 'dream',
    label: 'Low tide',
    note: 'a slow chord under three drops and three bells: the tide going out',
    level: 2.012,
    space: 0.42,
    play: (ctx, bus) => { pad(ctx, bus, [220, 329.63, 554.37, 830.61], { dur: 2.7, peak: 0.055, attack: 0.5 }); tones(ctx, bus, [drop(739.99, 0.10, 0.06, 0.09), drop(1108.73, 0.42, 0.05, 0.09), drop(880, 0.86, 0.05, 0.09)]); bar(ctx, bus, [glass(1661.22, 0.24, 1.0, 0.07), glass(1318.51, 0.56, 1.0, 0.07), glass(1108.73, 0.98, 1.6, 0.08)]) },
  },
  milestone: {
    key: 'dream',
    label: 'Pocket tune',
    note: 'eight notes on a pocket console',
    level: 2.039,
    space: 0.26,
    play: (ctx, bus) => {
      const n = [[739.99, 0, .16], [880, .15, .16], [1108.73, .30, .16], [1318.51, .45, .30], [1244.51, .75, .15], [1108.73, .90, .15], [880, 1.05, .22], [1108.73, 1.28, .95]]
      tones(ctx, bus, n.flatMap(([f, at, dur]) => [{ freq: f, at, dur: dur * 1.15, peak: 0.055, type: 'square', attack: 0.006 }, { freq: f / 2, at, dur: dur * 1.3, peak: 0.06, type: 'triangle' }]))
      bar(ctx, bus, [glass(2217.46, 1.28, 1.0, 0.05), glass(1661.22, 1.36, 1.0, 0.045)])
    },
  },
}
