import { quietAfter, voiceIn } from '../lib/audio/onset'

// ── 会話 said out loud, as data (plan 375) ──────────────────────────
// Conversation's Speak: a scene that goes on whatever was said, then the
// learner's replies to listen back to. How long a turn lasts and what a
// voice looks like in a bubble, with no microphone and no React. When a
// turn is over is shadowing's rule (domain/shadowing.isOver).

// Without the clip's length to go by, a line is taken to last what the
// app's reader needs for it: about seven characters a second.
const READ_S = 0.15
/** About how long a line lasts, in seconds. */
export const readingTime = jp => Math.max(1, jp.length * READ_S)

/** The longest a turn lasts, in ms: a moment to put the reply into
 *  Japanese, the learner having only its meaning, then the reply said at
 *  half the app's pace. */
export const turnMs = seconds => Math.round(7000 + seconds * 2200)

// A bubble's bars: more for a longer line, and never more than a narrow
// phone's bubble holds.
const FEWEST = 10
const MOST = 24
// A silence is still a bar, or the bubble would have holes.
const LOWEST = 0.12

/** Loudnesses as bars, each 0 to 1 of the loudest. */
export function barsOf(levels, seconds) {
  if (!levels.length) return []
  const count = Math.min(levels.length, MOST, Math.max(FEWEST, Math.round(6 + 5 * seconds)))
  const each = levels.length / count
  const bars = Array.from({ length: count }, (_, i) => {
    const own = levels.slice(Math.floor(i * each), Math.max(Math.floor(i * each) + 1, Math.floor((i + 1) * each)))
    return own.reduce((a, b) => a + b, 0) / own.length
  })
  const loudest = Math.max(...bars)
  return bars.map(v => +Math.max(LOWEST, loudest > 0 ? Math.sqrt(v / loudest) : 0).toFixed(2))
}

/** What the learner said in a take (lib/audio/onset's shape): how long it
 *  went on and its bars, from its first sound to its last, or null where
 *  no voice was heard. */
export function voiceOf(take, room = Infinity) {
  const voice = voiceIn(take, room)
  if (!voice) return null
  const { spoke } = quietAfter(take, room)
  const levels = take.filter(s => s.at >= voice.at && s.at <= voice.at + spoke).map(s => s.level)
  return { seconds: spoke / 1000, bars: barsOf(levels, spoke / 1000) }
}
