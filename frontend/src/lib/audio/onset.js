// ── 間 — how long the learner was silent before they spoke (plan 366) ──
// Quick answer's one figure. The recorder (./recorder.js) samples how loud
// the microphone is, every SAMPLE_MS from the moment the sentence was put
// up; this reads, once the sentence is over, when a voice began in it.
//
// Pure, and read afterwards rather than live: with the whole take in hand
// the room's own noise and the voice's own loudness are both known, so
// "a voice" is a level between the two, whatever the phone, the room and
// the learner. A threshold fixed ahead is right for one of them.
//
// A take is an array of { at, level }: milliseconds since the prompt, and
// the RMS of the microphone then, 0 to 1.

export const SAMPLE_MS = 20

// The first of a take says nothing about the learner: the tap that began
// it is still ringing in the phone's own case.
export const DEAF_MS = 150

// A voice is at least this long without a break longer than GAP_MS: a
// knock on the table is shorter, a syllable is not.
const VOICE_MS = 100
const GAP_MS = 60

// And at least this loud: three times the room, and past what a
// microphone hisses in an empty one.
const OVER_ROOM = 3
const FAINTEST = 0.006

/** The room's level: the tenth of a take that is quietest. */
export function roomLevel(take) {
  const levels = take.filter(s => s.at >= DEAF_MS).map(s => s.level).sort((a, b) => a - b)
  return levels.length ? levels[Math.floor(levels.length / 10)] : null
}

/**
 * When a voice began in the take, or null where none did.
 * `room` is the quietest the room has been this run: a learner who spoke
 * through a whole take leaves it no silence of its own to measure.
 */
export function voiceIn(take, room = Infinity) {
  const heard = take.filter(s => s.at >= DEAF_MS)
  if (!heard.length) return null
  const floor = Math.min(roomLevel(take), room)
  const peak = heard.reduce((max, s) => Math.max(max, s.level), 0)
  if (peak < Math.max(floor * OVER_ROOM, FAINTEST)) return null
  const line = Math.max(floor * 2, floor + (peak - floor) * 0.15, FAINTEST / 2)

  let began = null
  let last = null
  for (const { at, level } of heard) {
    if (level < line) continue
    if (began == null || at - last > GAP_MS + SAMPLE_MS) began = at
    last = at
    if (last - began >= VOICE_MS) return { at: began, line }
  }
  return null
}

/** Whether a voice is still going at the end of the take: what keeps the
 *  recording on a moment past the clock (SpeakingRun, GRACE_MS). */
export function stillSpeaking(take, room = Infinity) {
  const voice = voiceIn(take, room)
  if (!voice) return false
  const end = take[take.length - 1].at
  return take.some(s => s.at > end - 250 && s.level >= voice.line)
}

/** How long it has been quiet since the last of a voice, and how long that
 *  voice went on, in ms: what tells a line that is over from a breath in
 *  the middle of one (ShadowRun). Null while no voice has been heard. */
export function quietAfter(take, room = Infinity) {
  const voice = voiceIn(take, room)
  if (!voice) return null
  let last = voice.at
  for (const s of take) if (s.level >= voice.line) last = Math.max(last, s.at)
  return { quiet: take[take.length - 1].at - last, spoke: last - voice.at }
}

/** A decoded recording as a take, to find where its voice begins and play
 *  it from there: { take, peak }. */
export function takeOf(samples, sampleRate) {
  const step = Math.max(1, Math.round(sampleRate * SAMPLE_MS / 1000))
  const take = []
  let peak = 0
  for (let i = 0; i + step <= samples.length; i += step) {
    let sum = 0
    for (let k = i; k < i + step; k++) {
      sum += samples[k] * samples[k]
      peak = Math.max(peak, Math.abs(samples[k]))
    }
    take.push({ at: (i / sampleRate) * 1000, level: Math.sqrt(sum / step) })
  }
  return { take, peak }
}
