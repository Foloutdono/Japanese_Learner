import { describe, expect, it } from 'vitest'
import { SAMPLE_MS, quietAfter, roomLevel, stillSpeaking, takeOf, voiceIn } from './onset.js'

/** A take as the recorder samples it: `parts` are [ms, level]. */
function take(...parts) {
  const out = []
  let at = 0
  for (const [ms, level] of parts) {
    for (const end = at + ms; at < end; at += SAMPLE_MS) out.push({ at, level })
  }
  return out
}

describe('when a voice begins', () => {
  it('is the length of the silence before it, in a quiet room and in a loud one', () => {
    for (const room of [0.0005, 0.004, 0.03]) {
      const { at } = voiceIn(take([1200, room], [900, room * 12 + 0.02], [500, room]))
      expect(at, String(room)).toBe(1200)
    }
  })

  it('is nowhere in a room, however loud the room', () => {
    for (const room of [0, 0.0008, 0.02]) expect(voiceIn(take([3000, room]))).toBeNull()
    expect(voiceIn([])).toBeNull()
  })

  it('is not a knock on the table, nor the tap that began the take', () => {
    // 60 ms, then the word a second later.
    const knocked = take([500, 0.002], [60, 0.4], [1000, 0.002], [600, 0.2])
    expect(voiceIn(knocked).at).toBe(1560)
    expect(voiceIn(take([80, 0.5], [2000, 0.002]))).toBeNull()
  })

  it('holds a voice together over the breath inside a word', () => {
    // っ: a syllable, a stop of 60 ms, the rest.
    const voice = voiceIn(take([800, 0.002], [80, 0.1], [60, 0.002], [400, 0.1]))
    expect(voice.at).toBe(800)
  })

  it('is heard in a take that is all voice, by the quietest the room has been', () => {
    const all = take([1500, 0.08])
    expect(roomLevel(all)).toBe(0.08)
    expect(voiceIn(all)).toBeNull()
    expect(voiceIn(all, 0.002).at).toBe(160)
  })
})

describe('a voice still going as the ring empties', () => {
  it('is one the take ends on', () => {
    expect(stillSpeaking(take([2000, 0.002], [1000, 0.1]))).toBe(true)
    expect(stillSpeaking(take([1000, 0.002], [1000, 0.1], [1000, 0.002]))).toBe(false)
    expect(stillSpeaking(take([3000, 0.002]))).toBe(false)
  })
})

describe('a recording read back', () => {
  it('begins where its sound does, and says how loud it is', () => {
    const rate = 16_000
    const samples = new Float32Array(rate * 2)
    for (let i = rate; i < samples.length; i++) samples[i] = 0.4 * Math.sin(i / 8)
    const { take: read, peak } = takeOf(samples, rate)
    expect(peak).toBeCloseTo(0.4, 2)
    expect(voiceIn(read).at).toBeCloseTo(1000, -1)
  })
})

describe('quietAfter', () => {
  it('says how long a voice went on, and how long it has been quiet since', () => {
    const { quiet, spoke } = quietAfter(take([1000, 0.002], [900, 0.2], [600, 0.002]))
    expect(spoke).toBeGreaterThan(800)
    expect(spoke).toBeLessThan(1000)
    expect(quiet).toBeGreaterThan(500)
    expect(quiet).toBeLessThan(700)
  })

  it('counts from the last of the voice, over a pause in it', () => {
    const { quiet, spoke } = quietAfter(take([1000, 0.002], [400, 0.2], [500, 0.002], [400, 0.2], [100, 0.002]))
    expect(spoke).toBeGreaterThan(1200)
    expect(quiet).toBeLessThan(200)
  })

  it('has nothing to say of a room', () => {
    expect(quietAfter(take([2000, 0.002]))).toBeNull()
  })
})
