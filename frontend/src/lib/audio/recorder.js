import { getAudioContext, setRecordingSession } from './context'
import { playBuffer, fadeOutAndStop } from './mixer'
import { stopSpeaking } from './speech'
import { SAMPLE_MS, takeOf, voiceIn } from './onset'

// ── 録音 — the learner's own voice, on their own device (plan 371) ──
// The one module that opens the microphone. What it records is kept in
// memory as long as the run that asked for it holds it, is played back
// from there, and is gone with it: nothing here writes to a disk and
// nothing here, or behind it, sends a sound anywhere (CLAUDE.md, "A
// learner's voice stays on their device").
//
// ── Why the browser's own clean-up is off ──
// Echo cancellation, noise suppression and automatic gain are made for a
// call. On an Android phone the first puts the whole device in its call
// mode, where the app's own voice comes out of the earpiece, thin; the
// second eats the start of a word, which is what is measured; the third
// raises a silence until it reads as a voice. They are worth nothing
// here: the app never records while it is speaking, so there is no echo.
const HEARING = { echoCancellation: false, noiseSuppression: false, autoGainControl: false }

/** Whether this device can record at all: an API, and a page allowed to
 *  ask for it (a plain-http address is not). */
export function canRecord() {
  return typeof window !== 'undefined'
    && Boolean(navigator.mediaDevices?.getUserMedia)
    && typeof window.MediaRecorder === 'function'
}

/**
 * Open the microphone. Resolves to a recorder, or throws an Error whose
 * `reason` is 'refused' (the learner or the system said no) or 'missing'
 * (no microphone, another app holding it, no way to record).
 *
 *   start()          begin a take: the clock starts here
 *   take()           what has been heard so far (onset.js's shape)
 *   level()          how loud it is now, 0 to 1
 *   stop()           end it: resolves to the recording, or null
 *   close()          let the microphone go
 */
export async function openRecorder() {
  if (!canRecord()) throw problem('missing')
  setRecordingSession(true)
  let stream
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: HEARING })
  } catch (err) {
    setRecordingSession(false)
    throw problem(err?.name === 'NotAllowedError' || err?.name === 'SecurityError' ? 'refused' : 'missing')
  }
  const ctx = getAudioContext()
  if (!ctx) {
    stream.getTracks().forEach(track => track.stop())
    setRecordingSession(false)
    throw problem('missing')
  }

  // Listened to beside the recording: an analyser needs no output, so
  // the learner never hears themselves live.
  const source = ctx.createMediaStreamSource(stream)
  const ear = ctx.createAnalyser()
  ear.fftSize = 1024
  source.connect(ear)
  const wave = new Float32Array(ear.fftSize)
  const loudness = () => {
    ear.getFloatTimeDomainData(wave)
    let sum = 0
    for (const v of wave) sum += v * v
    return Math.sqrt(sum / wave.length)
  }

  let take = []
  let sampling = null
  let recorder = null
  let chunks = []

  function endTake() {
    clearInterval(sampling)
    sampling = null
  }

  return {
    start() {
      endTake()
      take = []
      chunks = []
      const began = performance.now()
      const mine = chunks
      recorder = new MediaRecorder(stream)
      recorder.ondataavailable = e => { if (e.data?.size) mine.push(e.data) }
      recorder.start()
      sampling = setInterval(() => take.push({ at: performance.now() - began, level: loudness() }), SAMPLE_MS)
    },
    take: () => take,
    level: loudness,
    stop() {
      endTake()
      const ending = recorder
      const mine = chunks
      recorder = null
      if (!ending || ending.state === 'inactive') return Promise.resolve(null)
      return new Promise(resolve => {
        ending.onstop = () => resolve(mine.length ? new Blob(mine, { type: ending.mimeType }) : null)
        ending.onerror = () => resolve(null)
        try { ending.stop() } catch { resolve(null) }
      })
    },
    close() {
      endTake()
      try { if (recorder && recorder.state !== 'inactive') recorder.stop() } catch { /* already over */ }
      recorder = null
      try { source.disconnect() } catch { /* already gone */ }
      stream.getTracks().forEach(track => track.stop())
      setRecordingSession(false)
    },
  }
}

function problem(reason) {
  return Object.assign(new Error(`microphone ${reason}`), { reason })
}

// ── Played back ──────────────────────────────────────────────────────
// A phone held at arm's length records a voice far under the app's own,
// so it is raised to stand beside it, and no further than LOUDEST: past
// that the room comes up with it.
const BESIDE = 0.6
const LOUDEST = 8
// A breath before the voice, so its first sound is not cut.
const LEAD_MS = 200

let playing = null
let asked = 0

/** A recording as sound, or null where this device cannot read back what
 *  it wrote. */
export async function decoded(blob) {
  const ctx = getAudioContext()
  if (!ctx || !blob) return null
  try {
    return await ctx.decodeAudioData(await blob.arrayBuffer())
  } catch {
    return null
  }
}

/** Play a recording from where its voice begins. Resolves to whether it
 *  could be played. */
export async function playRecording(blob) {
  stopRecording()
  stopSpeaking()
  const mine = asked
  const buffer = await decoded(blob)
  if (!buffer) return false
  if (mine !== asked) return true
  const { take, peak } = takeOf(buffer.getChannelData(0), buffer.sampleRate)
  const voice = voiceIn(take)
  playing = playBuffer(buffer, 'tts', 'recording', {
    offset: Math.max(0, (voice?.at ?? 0) - LEAD_MS) / 1000,
    gain: peak > 0 ? Math.min(LOUDEST, BESIDE / peak) : 1,
  })
  return Boolean(playing)
}

export function stopRecording() {
  asked += 1
  if (playing) fadeOutAndStop(playing, 0.05)
  playing = null
}
