import { describe, it, expect } from 'vitest'
import { deckShares, runMinutesLeft } from './runHead'

// ── 机 — what a run's head works out (plan 370) ────────────────────

describe('a deck by its stages', () => {
  it('is new, in progress and mastered, in that order, whatever is missing', () => {
    expect(deckShares({ total: 24, new: 20, mastered: 1 })).toEqual([
      { stage: 'new', label: 'progressNew', count: 20 },
      { stage: 'learning', label: 'progressLearning', count: 0 },
      { stage: 'mastered', label: 'progressMastered', count: 1 },
    ])
  })

  it('is nothing for a run with no deck', () => {
    expect(deckShares(undefined)).toBeNull()
    expect(deckShares({ total: 0 })).toBeNull()
  })
})

describe('the minutes left', () => {
  const at = 1_000_000
  const run = (reviewed, seconds) => [{ startedAt: at, reviewed }, at + seconds * 1000]
  const left = (reviewed, seconds, cards) => { const [tally, now] = run(reviewed, seconds); return runMinutesLeft(tally, cards, now) }

  it('reads the pace of this run', () => {
    // Ten cards in two minutes: thirty more are six.
    expect(left(10, 120, 30)).toBe(6)
  })

  it('says nothing before it has a pace: a minute, and three cards', () => {
    expect(left(10, 59, 30)).toBeNull()
    expect(left(2, 120, 30)).toBeNull()
    expect(left(3, 60, 30)).toBe(10)
    expect(runMinutesLeft(null, 30, at)).toBeNull()
    expect(runMinutesLeft({ reviewed: 9 }, 30, at)).toBeNull()
  })

  it('says a minute at least while a card is left, and nothing once none is', () => {
    expect(left(60, 60, 1)).toBe(1)
    expect(left(60, 60, 0)).toBeNull()
    expect(left(60, 60, -1)).toBeNull()
  })
})
