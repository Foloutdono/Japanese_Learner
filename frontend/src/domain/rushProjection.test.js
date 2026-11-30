import { describe, it, expect } from 'vitest'
import { arrivals, choiceKind, fortnight, minutesFor, peakOf, scaleOf } from './rushProjection'

// ── 増発 — the rush's fortnight and its arrival (plan 343) ──────────

const offer = {
  base: [10, 10, 10],
  choices: [
    { per_day: 5, new: [5, 5, 0], reviews: [0, 5, 5] },
    { per_day: 10, new: [10, 0, 0], reviews: [0, 10, 0] },
  ],
}

describe('the rush projection', () => {
  it('adds a choice’s new cards and their reviews to each day', () => {
    expect(fortnight(offer, offer.choices[0])).toEqual([
      { base: 10, added: 5, total: 15 },
      { base: 10, added: 10, total: 20 },
      { base: 10, added: 5, total: 15 },
    ])
  })

  it('draws every choice at the tallest day any of them makes', () => {
    expect(scaleOf(offer)).toBe(20)
  })

  it('finds the busiest day, the first of a tie', () => {
    expect(peakOf(fortnight(offer, offer.choices[1]))).toEqual({ cards: 20, day: 0 })
  })

  it('prices minutes at the learner’s seconds, ten without them', () => {
    expect(minutesFor(60, 12)).toBe(12)
    expect(minutesFor(61, null)).toBe(11)
    expect(minutesFor(0, 10)).toBe(1)
  })

  it('names a figure by the pace beside it', () => {
    expect([5, 10, 20].map(n => choiceKind(n, 10))).toEqual(['gentle', 'double', 'gallop'])
  })

  it('brings the goal sooner by the missed over the pace, and draws nothing without one', () => {
    const now = new Date('2026-11-30T12:00:00Z')
    const status = { goalLevel: 'N4', itemsTotal: 1000, itemsDone: 200 }
    const a = arrivals(status, 140, 10, now)
    expect(a.goal).toBe('N4')
    expect(a.sooner).toBe(14)
    expect(Math.round((a.without - now) / 86400000)).toBe(80)
    expect(Math.round((a.with - now) / 86400000)).toBe(66)
    expect(arrivals({ ...status, goalLevel: null }, 140, 10, now)).toBeNull()
    expect(arrivals({ ...status, goalLevel: 'novice' }, 140, 10, now)).toBeNull()
    expect(arrivals({ ...status, itemsDone: 1000 }, 140, 10, now)).toBeNull()
    expect(arrivals(null, 140, 10, now)).toBeNull()
    // Fewer left than were missed: only what is left comes sooner.
    expect(arrivals({ ...status, itemsDone: 950 }, 140, 10, now).sooner).toBe(5)
  })
})
