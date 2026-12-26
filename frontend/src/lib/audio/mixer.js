import { getAudioContext } from './context'
import { SOUND_CATEGORIES, getVolume, isMuted, onSettingsChange, trimFor } from './settings'

// ── The mixing desk ───────────────────────────────────────
//
//   source → trim → category bus → master bus → makeup → limiter → ceiling → destination
//
// The old implementation multiplied master × category × trim into a
// single number and baked it into each source at the moment it
// started. That has three consequences worth naming, because all
// three were live bugs:
//
//   • dragging a volume slider did nothing to anything already
//     playing — including the looping ambiance, the one sound where
//     it matters most;
//   • muting did not silence a sound in flight, only prevent the next
//     one;
//   • every change was a hard jump, and a gain node jumping is a
//     click in the speakers.
//
// Routing through two persistent gain nodes fixes all three: the
// sliders now move buses, live, on a short ramp.

// ── The output stage ──────────────────────────────────────
// The assets are mastered for a hierarchy, not for loudness: the voice
// sits near -20 LUFS, the chrome's sounds near -30 and the lake near
// -40, while a music app plays at about -14. Full volume therefore
// sounded far under anything else on the phone, and no slider could
// help, since 1 was already the top. The hierarchy between the sounds
// is right and stays exactly as it is: one makeup gain after the master
// lifts all of it together, and a limiter after that catches the peaks
// the lift would push past full scale (a kana clip peaks at -6 dBFS
// before it). Level between the sounds is settings.js's BASE_GAIN; how
// loud the app is against everything else is this.
//
// The limiter alone does not keep the peaks under full scale. The Web
// Audio compressor adds a makeup gain of its own that cannot be turned
// off (1.14 dB at these settings), lets the first milliseconds of a hit
// through, and still rises 1 dB for every 20 pushed into it: measured on
// the app's own clips, a loud voice left it at 1.10 with every slider at
// 100% and at 1.45 with them at 200%, and the device cut the rest off
// flat, which is heard as a crackle. So its own gain is taken back out,
// and the last stage bends whatever is still over KNEE towards full
// scale instead of letting the device cut it.
const MAKEUP = 3.2           // +10 dB: the voice from about -21 to -12 LUFS
const LIMIT_AT = -2          // dBFS, where the limiter starts to hold
const LIMITER_GAIN = 1.14    // what the compressor adds by itself at LIMIT_AT
const KNEE = 0.85            // under this the ceiling changes nothing
const CEILING = 0.98         // and over it, nothing leaves louder than this
const CURVE_RANGE = 2        // the loudest sample the curve is drawn for

const RAMP = 0.06   // seconds — long enough to avoid a click, short
                    // enough that a slider still feels instant

let master = null
const buses = {}

function ramp(param, value, seconds = RAMP) {
  const ctx = getAudioContext()
  if (!ctx) return
  const now = ctx.currentTime
  // Read the current value first so the ramp starts from wherever an
  // earlier, still-running ramp had reached.
  param.cancelScheduledValues(now)
  param.setValueAtTime(param.value, now)
  param.linearRampToValueAtTime(value, now + seconds)
}

// The ceiling's curve. A shaper reads its input over -1..1 only, so the
// stage before it divides by CURVE_RANGE and the curve is drawn that much
// wider. Straight up to KNEE, then a tanh that leaves at the same slope.
function ceilingCurve() {
  const points = 8193   // odd, so that silence is a point of its own
  const curve = new Float32Array(points)
  const room = CEILING - KNEE
  for (let i = 0; i < points; i++) {
    const x = (i / (points - 1) * 2 - 1) * CURVE_RANGE
    const over = Math.abs(x) - KNEE
    curve[i] = over <= 0 ? x : Math.sign(x) * (KNEE + room * Math.tanh(over / room))
  }
  return curve
}

// master → makeup → limiter → ceiling → the speakers. Returns the node
// master feeds. A context without a compressor (a test's double) skips
// both and keeps the lift, so nothing here is a reason for silence.
export function outputStage(ctx) {
  const makeup = ctx.createGain()
  makeup.gain.value = MAKEUP
  if (typeof ctx.createDynamicsCompressor !== 'function') {
    makeup.connect(ctx.destination)
    return makeup
  }
  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = LIMIT_AT
  limiter.knee.value = 0
  limiter.ratio.value = 20
  limiter.attack.value = 0.001
  limiter.release.value = 0.12
  const fit = ctx.createGain()
  fit.gain.value = 1 / (LIMITER_GAIN * CURVE_RANGE)
  const ceiling = ctx.createWaveShaper()
  ceiling.curve = ceilingCurve()
  makeup.connect(limiter)
  limiter.connect(fit)
  fit.connect(ceiling)
  ceiling.connect(ctx.destination)
  return makeup
}

function build() {
  const ctx = getAudioContext()
  if (!ctx || master) return master

  master = ctx.createGain()
  master.gain.value = isMuted() ? 0 : getVolume('master')
  master.connect(outputStage(ctx))

  SOUND_CATEGORIES.forEach(cat => {
    const bus = ctx.createGain()
    bus.gain.value = getVolume(cat)
    bus.connect(master)
    buses[cat] = bus
  })

  return master
}

export function busFor(category) {
  build()
  return buses[category] ?? master
}

export function applySettings() {
  if (!master) return
  ramp(master.gain, isMuted() ? 0 : getVolume('master'))
  SOUND_CATEGORIES.forEach(cat => {
    if (buses[cat]) ramp(buses[cat].gain, getVolume(cat))
  })
}

onSettingsChange(applySettings)

// ── Playing one thing ─────────────────────────────────────
/**
 * Route a decoded buffer through its category bus and start it.
 * Returns the source so callers that need to stop it (the ambiance
 * loop) can, and disconnects itself on end so a long session doesn't
 * accumulate dead nodes hanging off the graph.
 */
export function playBuffer(buffer, category, soundName, { when = 0, loop = false, loopStart = 0, loopEnd = 0, fadeIn = 0, offset = 0, gain = 1 } = {}) {
  const ctx = getAudioContext()
  if (!ctx || !buffer) return null

  const bus = busFor(category)
  if (!bus) return null

  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.loop = loop
  // A loop region rather than the whole buffer: the ambiance's files
  // carry a pad of themselves at each end (plan 219), so the seam falls
  // inside the file wherever its decoder put the first sample.
  if (loop && loopEnd > loopStart) {
    source.loopStart = loopStart
    source.loopEnd = loopEnd
  }

  const trim = ctx.createGain()
  // `gain` is a per-play correction on top of the sound's own trim —
  // used by playKana to even out a recorded set whose levels span 25dB.
  const level = trimFor(category, soundName) * gain
  trim.gain.value = fadeIn > 0 ? 0 : level

  source.connect(trim)
  trim.connect(bus)

  const startAt = when || ctx.currentTime
  // `offset` skips into the buffer — used to drop leading silence so a
  // sample fires on the tap rather than a fifth of a second later.
  source.start(startAt, offset)
  if (fadeIn > 0) {
    trim.gain.setValueAtTime(0, startAt)
    trim.gain.linearRampToValueAtTime(level, startAt + fadeIn)
  }

  source.onended = () => {
    try { source.disconnect() } catch { /* already torn down */ }
    try { trim.disconnect() } catch { /* already torn down */ }
  }

  return { source, gain: trim, level }
}

/** Fade a node out over `seconds`, then stop and unhook it. */
export function fadeOutAndStop(handle, seconds = 0.4) {
  if (!handle) return
  const ctx = getAudioContext()
  const { source, gain } = handle
  if (!ctx) {
    try { source.stop() } catch { /* never started */ }
    return
  }
  const now = ctx.currentTime
  try {
    gain.gain.cancelScheduledValues(now)
    gain.gain.setValueAtTime(gain.gain.value, now)
    gain.gain.linearRampToValueAtTime(0, now + seconds)
  } catch { /* param already detached */ }
  try { source.stop(now + seconds + 0.02) } catch { /* already stopped */ }
}

export { ramp }
