import { describe, expect, it } from 'vitest'
import { bestGrid } from './drillSheet'

// ── 練習帳 — a shorter sheet fills its page (plan 353b) ──────────────
describe('the cells a row is given', () => {
  it('takes two lines of eight on a full page, four by four for one kanji', () => {
    expect(bestGrid(306, 101, 96, [8]).perLine).toBe(8)
    const one = bestGrid(548, 386, 132, [8, 4])
    expect(one.perLine).toBe(4)
    expect(one.s).toBeGreaterThan(90)
  })

  it('grows the cells as the rows grow, and never past the room', () => {
    const sizes = [5, 4, 3, 2, 1].map(n => bestGrid(456, 584 / n - 16, 96, [8, 4]))
    for (let i = 1; i < sizes.length; i++) expect(sizes[i].s).toBeGreaterThanOrEqual(sizes[i - 1].s)
    for (const [i, g] of sizes.entries()) {
      expect(g.w).toBeLessThanOrEqual(456)
      expect(g.h).toBeLessThanOrEqual(584 / (5 - i) - 16)
    }
  })

  it('keeps the wider grid on a near tie, which fills the row', () => {
    // 16 a line: 30px; 8 a line: 31px. One pixel is no reason to leave
    // half the row empty.
    expect(bestGrid(470, 62, 64, [16, 8, 4]).perLine).toBe(16)
  })
})
