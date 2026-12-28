import { describe, it, expect } from 'vitest'
import { barsOf, readingTime, turnMs, voiceOf } from './spokenScene'

// ── 会話 said out loud, as data (plan 375) ──
const SAMPLE = 20
/** A take in onset's shape: [milliseconds, level] stretches. */
const take = (...stretches) => {
  const out = []
  for (const [ms, level] of stretches) for (let i = 0; i < ms / SAMPLE; i++) out.push({ at: out.length * SAMPLE, level })
  return out
}

describe('a turn', () => {
  it('leaves a moment to find the Japanese, then twice the time the app needs', () => {
    for (const seconds of [1, 3, 6]) expect(turnMs(seconds)).toBeGreaterThanOrEqual(5000 + 2000 * seconds)
    expect(turnMs(4)).toBeGreaterThan(turnMs(2))
  })

  it('goes by the line’s length where the clip is not there to measure', () => {
    expect(readingTime('はい。')).toBe(1)
    expect(readingTime('じゃあ、ケーキも一つお願いします。')).toBeGreaterThan(2)
  })
})

describe('a bubble’s bars', () => {
  it('are more for a longer line, and never more than a narrow phone holds', () => {
    const many = Array(900).fill(0.2)
    const count = seconds => barsOf(many, seconds).length
    expect(count(1)).toBeLessThan(count(3))
    expect(count(3)).toBeLessThanOrEqual(24)
    expect(count(60)).toBe(24)
    expect(count(0.1)).toBe(10)
  })

  it('stand between a silence that still shows and the loudest', () => {
    const bars = barsOf([...Array(50).fill(0), ...Array(50).fill(0.3)], 2)
    expect(Math.max(...bars)).toBe(1)
    expect(Math.min(...bars)).toBeGreaterThan(0)
    expect(bars[0]).toBeLessThan(bars.at(-1))
  })

  it('are drawn of a line with no sound in it, and of nothing are none', () => {
    expect(barsOf(Array(100).fill(0), 1).every(b => b > 0 && b <= 1)).toBe(true)
    expect(barsOf([], 1)).toEqual([])
  })
})

describe('what was said in a take', () => {
  it('is measured from the first sound to the last, the quiet either side left out', () => {
    const said = voiceOf(take([1600, 0.002], [1400, 0.2], [1500, 0.002]))
    expect(said.seconds).toBeGreaterThan(1.2)
    expect(said.seconds).toBeLessThan(1.8)
    // The voice filled it: no bar is a silence's.
    expect(Math.min(...said.bars.slice(1, -1))).toBeGreaterThan(0.5)
  })

  it('is nothing where nobody spoke', () => {
    expect(voiceOf(take([6000, 0.002]))).toBeNull()
    expect(voiceOf([])).toBeNull()
  })
})
