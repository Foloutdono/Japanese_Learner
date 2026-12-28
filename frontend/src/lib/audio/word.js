import { api } from '../origin'
import { getBuffer } from './context'
import { playBuffer, fadeOutAndStop } from './mixer'
import { getVolume, isMuted } from './settings'
import { spokenForm, stopSpeaking, voicedUrl, wordClipPath, writtenForm } from './speech'

// ── A word said on a clock (plan 359) ──────────────────────────────
// Karuta starts a card's time as its word is said, so it needs to know
// when that is, and whether it is heard at all. lib/audio/speech.js says
// neither, and hands a late clip to the device, so a game's word is the
// server's clip alone, awaited, and answers whether it plays. It is asked
// for with its kanji, which its accent is read from (plan 358).

/** The clip of a word: the one its card says, accent and all. By its name,
 *  which is what the device keeps it under (lib/packFiles.js), or whole. */
export function clipName({ kana, written }) {
  const spoken = spokenForm(kana)
  return voicedUrl(wordClipPath(spoken, writtenForm(written, spoken)))
}
export const clipUrl = word => api(clipName(word))
// How long a clip may take before the word is written instead.
const PATIENCE_MS = 2500
let playing = null

/** A word's clip, ahead of its turn. */
export function loadWord(word) {
  return getBuffer(clipUrl(word)).catch(() => null)
}

/** Says a word, over the last one: true once it plays, false where it
 *  cannot be heard. */
export async function playWord(word) {
  if (isMuted() || getVolume('tts') <= 0) return false
  const buffer = await Promise.race([loadWord(word), new Promise(r => setTimeout(() => r(null), PATIENCE_MS))])
  if (!buffer) return false
  stopSpeaking()
  if (playing) fadeOutAndStop(playing, 0.05)
  playing = playBuffer(buffer, 'tts', word.kana)
  return Boolean(playing)
}
