import { useSyncExternalStore } from 'react'

// ── Audio settings ────────────────────────────────────────
// Mute and per-category volume, persisted to localStorage and
// published to both React (useMuted / useVolumes) and the mixer
// (which subscribes to apply them to live gain nodes).
//
// Deliberately knows nothing about the Web Audio graph — it is the
// model, mixer.js is the view. That split is what lets the settings
// screen move a slider before any AudioContext has ever been created.

const MUTE_KEY   = 'jp-app-muted'
const VOLUME_KEY = 'jp-app-volumes'

export const SOUND_CATEGORIES = ['kana', 'tts', 'sfx', 'ui', 'jingle', 'announcement', 'ambiance']

// How far a slider goes (plan 349): past full, since full was still
// quiet beside a phone's other apps for some learners. The output
// stage (mixer.js: a limiter, then a ceiling) holds what the boost
// pushes past full scale, so a slider at 200% is louder, never clipped
// (mixer.browser.test.js).
export const MAX_VOLUME = 2

export const DEFAULT_VOLUMES = {
  master:       1,
  kana:         1,
  tts:          1,
  sfx:          1,
  ui:           1,
  jingle:       1,
  announcement: 1,
  ambiance:     1,
}

// Per-sound trim, applied on the source itself rather than on the
// category bus — this is mastering, not user preference: it's how
// loud each asset was recorded, and it must not move when someone
// drags the "effects" slider. A category key can be a single number
// or a per-sound map.
export const BASE_GAIN = {
  kana: 0.8,
  // The card readings, dictation and the tours' lines: 1.1 since plan
  // 349 (from 0.9, +1.7 dB), the owner's call that the voice sat a
  // shade under the rest at full volume.
  tts:  1.1,
  // ── Levelling the effects ───────────────────────────────
  // Measured, not guessed: each number is target ÷ measured, where
  // "measured" is the loudest 42ms window of RMS at the bus. That
  // metric rather than peak, because peak lies about short sounds --
  // a 30ms tick and a 1s melody at the same peak are nowhere near the
  // same loudness, and the ear integrates over roughly this window.
  //
  // The targets are a hierarchy, not a flat normalisation. What sets
  // a sound's level here is how often it fires: anything you hear
  // dozens of times a screen has to sit under conversation, and
  // anything you hear four times in the whole progression can afford
  // to be an event. Flattening them would make the chrome nag and the
  // ceremony fall flat.
  //
  //   0.024  card turning -- ambient texture, under even the click
  //   0.023  the hour's flaps -- levelled by peak to the chrome's
  //   0.030  the chrome: click, toggle, menus, option picks
  //   0.042  correct/wrong -- BELOW the fare tick on purpose, so the
  //          XP landing a beat later is not masked by the answer
  //   0.044  the fare tick, the reward `correct` must not bury
  //   0.045  a screen change, a shade above an option pick
  //   0.047  the gate's punch (the milestone ticket's clipper), above
  //          the fare tick; it was the level-up's too until plan 200
  //   0.060  doors running open
  //   0.070  the gate -- every departure, so it comes DOWN 38%
  //   0.075  the door chime
  //   0.080  arriving
  //   0.100  the platform sign (onboarding only)
  //   0.115  the level-up's burst (plan 200), under 0.060 for its build
  sfx: {
    // The flip sits with the chrome, at the click's 0.030: its voices
    // are written at the click's loudness through the click's trim.
    'card-flip':       1.17,
    'card-transition': 1.60,
    'door-slide':      1.10,
    // 対戦 (plan 285): the duel's sounds are files, mastered by their
    // build (scripts/duel-music) so a right answer sits at the 0.042 of
    // `correct` and the rest where the canvas set them around it.
    duel:              1,
  },
  ui: {
    click:                    1.17,
    toggle:                   1.04,
    'click-menu':             1.09,
    'click-close-menu':       1.05,
    'click-mode-selection':   1.24,
    'click-screen-selection': 1.01,
    correct:                  0.75,
    wrong:                    0.64,
    'gate-chime':             0.62,
    'door-chime':             0.45,
    'platform-chime':         0.74,
    arrival:                  0.64,
    // These two are levelled by PEAK, not by the window RMS the rest
    // use. Both are noise bursts a few milliseconds long, and the
    // 42ms window that measures a chime fairly under-reads a
    // transient badly -- chasing the RMS target drove the fare tick
    // to a 0.36 peak and the clatter to 0.62, two to five times
    // hotter than any chime, while both still *read* quiet. Matched
    // instead to the tonal peak range, with the level above the
    // tick so a level still lands bigger than a fare. The level's
    // voice is the pass's punch now (plan 142), not the board's
    // clatter: measured at 0.36 peak after this trim, over the coin's
    // 0.26 and the stamp's 0.17, under the clatter's 0.47 -- one cut is
    // a shorter sound than eight drums, and needs less to be heard.
    'fare-tick':              1.70,
    'pass-clip':              2.70,
    // The level-up (plan 200) is two sounds, the build and the burst. Both
    // are written as music, not as the noise bursts above, so they are
    // levelled by the window like the chimes: the burst to 0.115, over the
    // day-clear's 0.096 -- it is the rarest sound in the app -- with a
    // peak of 0.43 on the bus, and the build to 0.060 at its last
    // instant, half the burst's weight, so the hit is the louder of the
    // two by 6dB.
    'level-charge':           0.30,
    'level-burst':            0.27,
    // The seal's press: the same knock the mode picker's 'stamp'
    // voice makes, levelled with the fare tick it lands beside.
    'card-stamp':             1.70,
    // Its voices are written at the 0.060 of the doors running open,
    // so this is unity.
    'exam-warning':           1.00,
    // The hour's flaps (the boarding): three noise ticks in 60ms,
    // levelled by peak for the fare tick's reason, to the chrome's --
    // the click's 0.185 and the pick's 0.175. That leaves its window
    // at 0.023, a shade under the chrome's 0.030, which is where a
    // sound that runs while the train is dragged belongs.
    'board-flap':             2.07,
    // 終着 (plan 191): the day cleared and a milestone's melody, at the
    // arrival's trim (the chimes' family) until the listening panel's
    // next round measures them.
    'day-clear':              0.64,
    'milestone':              0.62,
  },
  jingle:       0.3,
  announcement: 1,
  // The lake (plan 219) and the duel's music (plan 285), which plays on
  // the ambiance's bus while a sprint runs: its build sets its level
  // against the duel's sounds, as the canvas mixed them.
  ambiance:     { lake: 0.45, duel: 1 },
}

export const clamp01 = n => Math.min(1, Math.max(0, n))

function readMuted() {
  if (typeof window === 'undefined') return false
  try { return window.localStorage.getItem(MUTE_KEY) === '1' } catch { return false }
}

function readVolumes() {
  if (typeof window === 'undefined') return { ...DEFAULT_VOLUMES }
  try {
    const saved = JSON.parse(window.localStorage.getItem(VOLUME_KEY) ?? 'null')
    if (!saved || typeof saved !== 'object') return { ...DEFAULT_VOLUMES }
    return { ...DEFAULT_VOLUMES, ...saved }
  } catch {
    return { ...DEFAULT_VOLUMES }
  }
}

let muted   = readMuted()
let volumes = readVolumes()

const muteListeners   = new Set()
const volumeListeners = new Set()
// The mixer registers here so a slider reaches the gain nodes without
// settings.js having to import the audio graph.
const changeListeners = new Set()

export function onSettingsChange(fn) {
  changeListeners.add(fn)
  return () => changeListeners.delete(fn)
}

export function isMuted() { return muted }

export function setMuted(value) {
  if (value === muted) return
  muted = value
  // Storage is unavailable in private mode and under some policies.
  // The setting still applies for this session; it just won't persist.
  try { window.localStorage.setItem(MUTE_KEY, muted ? '1' : '0') } catch { /* not persisted */ }
  changeListeners.forEach(fn => fn())
  muteListeners.forEach(fn => fn())
}

export function toggleMute() { setMuted(!muted) }

export function getVolumes() { return volumes }

export function getVolume(category) {
  return category === 'master' ? volumes.master : (volumes[category] ?? 1)
}

export function setVolume(category, value) {
  const next = Math.min(MAX_VOLUME, Math.max(0, Number(value) || 0))
  if (volumes[category] === next) return
  volumes = { ...volumes, [category]: next }
  try { window.localStorage.setItem(VOLUME_KEY, JSON.stringify(volumes)) } catch { /* not persisted */ }
  changeListeners.forEach(fn => fn())
  volumeListeners.forEach(fn => fn())
}

// The per-sound trim for one asset — everything else (category
// volume, master, mute) now lives on the mixer's buses, so it applies
// to sounds already playing rather than only to the next one.
// A trim may lift as well as cut, which is why this is not clamp01.
// For a recorded asset a gain above 1 is suspicious -- the file was
// mastered once and 1.0 is its own level. For a synthesised one there
// is no such reference: a recipe's absolute output is an accident of
// how many oscillators it happens to stack and how hard its filter
// bites, so the level has to be free to move in both directions. The
// split-flap clatter the level-up played until plan 142 needed +3.5 to
// sit where a level-up belongs, and under clamp01 the only way to grant
// it was to pull the whole app down to meet it.
//
// The ceiling is a guard, not a target: nothing in the palette asks
// for more than 3.5, and every shipped sound was measured after
// trimming to confirm it still peaks under 0.5 with headroom to spare.
const MAX_TRIM = 4

export function trimFor(category, soundName) {
  const categoryGain = BASE_GAIN[category]
  const base = (categoryGain && typeof categoryGain === 'object')
    ? (categoryGain[soundName] ?? 1)
    : (categoryGain ?? 1)
  return Math.min(MAX_TRIM, Math.max(0, base))
}

/**
 * What a synthesised voice plays at: its event's trim, times the
 * voice's own `level` -- the measured correction that puts an
 * alternative at its event's loudness (see recipes.js) -- and its send
 * into the hall. Here, beside the table, because it is the table's
 * other half; voices.js plays through it and so does the listening
 * panel (scripts/sound-panel.mjs), which must not load the app's
 * audio graph to learn a level.
 */
export function voiceLevel(event, variant) {
  return {
    gain: trimFor(event.category, event.key) * (variant.level ?? 1),
    space: variant.space ?? 0,
  }
}

function subscribeMute(fn)    { muteListeners.add(fn);   return () => muteListeners.delete(fn) }
function subscribeVolumes(fn) { volumeListeners.add(fn); return () => volumeListeners.delete(fn) }

export function useMuted()   { return useSyncExternalStore(subscribeMute, isMuted, () => false) }
export function useVolumes() { return useSyncExternalStore(subscribeVolumes, getVolumes, () => DEFAULT_VOLUMES) }
