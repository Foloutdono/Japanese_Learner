import { getAudioContext } from './context'

// ── The silence before a clip (plan 372) ─────────────────────────────
// An MP3 begins with a few hundredths of a second that are the encoder's
// and not the voice's. Some browsers take them off when they decode it and
// some leave them, and which is written nowhere: Chromium leaves 46 ms of
// ours. That is nothing to an ear and a third of a sound of Japanese to
// melody.js, which has to know when each one is said.
//
// So this browser is asked: a tenth of a second of silence with one click
// at its middle, encoded as every clip of the app is (backend/study/
// voice_engine.encode_mp3; tests/test_melody.py makes the like of it and
// fails when the clips' encoding is no longer this one's), decoded once. How far the click is from where it was put
// is how late every clip is.
const CLICK = '//NkxAAAAANIAAAAAExBTUVVVVXwxEBihXhewDRCvBqJAOL/gaVgMPGU/wGtgAKAaQB2V/4ZZCysS0GzYt//4BVwxwMEBYYIMIv/'
  + '/iNBAcZMQTJ4nH///QY3IYTgsgqk+SP///4hcd4XVj6FKCtBOiIgAKTFjDVf////+PRECsLkJAToUSJl83ppuT5l//////NkxHwA'
  + 'AANIAUAAAP//5ocHMNBSg+xxitx3mg0xZg7BBAipBymM2fFLkYRBCzwjtbYXMhsquFsQtVSwW0DKBZqdHgJYM4DZGdf8CYhMAVkT'
  + 'QN6kp/w2guQVpLByRyf/iWlAexkSx1L//1GxNckS4OH//8uD2Jw5hnHsPpGHCQRxN///+OIkx7GZKmJdOIqf//NkxP8m9DqEAZSY'
  + 'AFTL/////My8ZmpiSpONSSNx3Fo9To9SYSJwpEkbGKpMQU1FNC4wqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq'
  + 'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NkxOYgS4qsAZBoAKqqqqqq'
  + 'qqpMQU1FNC4wqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq'
  + 'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NkxHwAAANIAcAAAKqqqqqqqqpMQU1F'
  + 'NC4wqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq'
  + 'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NkxHwAAANIAAAAAKqqqqqqqqpMQU1FNC4wqqqq'
  + 'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq'
  + 'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NkxHwAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq'
  + 'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq'
  + 'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq'
const CLICK_AT = 1202.5 / 24000
// Where the click could not be decoded: Chromium's.
const USUAL = 0.046

let lead = null

/** Resolves to the seconds of silence this browser leaves before a clip. */
export function clipLead() {
  lead ??= decoded().catch(() => USUAL)
  return lead
}

async function decoded() {
  const ctx = getAudioContext()
  if (!ctx) { lead = null; return USUAL }
  const bytes = Uint8Array.from(atob(CLICK), ch => ch.charCodeAt(0))
  const buffer = await ctx.decodeAudioData(bytes.buffer)
  const samples = buffer.getChannelData(0)
  let loudest = 0
  for (let i = 1; i < samples.length; i++) if (Math.abs(samples[i]) > Math.abs(samples[loudest])) loudest = i
  const late = loudest / buffer.sampleRate - CLICK_AT
  return late > -0.02 && late < 0.12 ? Math.max(0, late) : USUAL
}
