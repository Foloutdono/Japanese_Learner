import { api } from '../origin'
import { getBuffer } from './context'
import { playBuffer, fadeOutAndStop } from './mixer'
import { getVolume, isMuted } from './settings'
import { spokenForm, stopSpeaking, voicedUrl } from './speech'

// ── A word said on a clock (plan 358) ──────────────────────────────
// Karuta starts a card's time as its word is said, so it needs to know
// when that is, and whether it is heard at all. lib/audio/speech.js asks
// the device first and is told neither, so a game's word is the server's
// own clip (/api/tts), awaited, and answers whether it plays.

const urlOf = kana => api(voicedUrl(`/api/tts?text=${encodeURIComponent(spokenForm(kana))}`))
// How long a clip may take before the word is written instead.
const PATIENCE_MS = 2500
let playing = null

/** A word's clip, ahead of its turn. */
export function loadWord(kana) {
  return getBuffer(urlOf(kana)).catch(() => null)
}

/** Says a word, over the last one: true once it plays, false where it
 *  cannot be heard. */
export async function playWord(kana) {
  if (isMuted() || getVolume('tts') <= 0) return false
  const buffer = await Promise.race([loadWord(kana), new Promise(r => setTimeout(() => r(null), PATIENCE_MS))])
  if (!buffer) return false
  stopSpeaking()
  if (playing) fadeOutAndStop(playing, 0.05)
  playing = playBuffer(buffer, 'tts', kana)
  return Boolean(playing)
}
