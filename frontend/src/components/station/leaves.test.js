import { describe, it, expect } from 'vitest'
import { leavesOf, outline, pct } from './leaves'

// ── 屏風 — a folding screen's geometry (plan 370) ──────────────────

describe('where the leaves stand', () => {
  it('covers the screen edge to edge, each leaf its share', () => {
    const leaves = leavesOf([1, 1, 1, 1, 1])
    expect(leaves.map(l => Math.round(l.x))).toEqual([0, 20, 40, 60, 80])
    expect(leaves.reduce((n, l) => n + l.w, 0)).toBeCloseTo(100, 6)
  })

  it('gives an open leaf its width and leaves the others alike', () => {
    const leaves = leavesOf([1, 4, 1, 1])
    expect(leaves[1].w).toBeCloseTo((4 / 7) * 100, 6)
    expect(new Set([0, 2, 3].map(i => leaves[i].w)).size).toBe(1)
    for (let i = 1; i < leaves.length; i++) expect(leaves[i].x).toBeCloseTo(leaves[i - 1].x + leaves[i - 1].w, 6)
  })
})

describe('the outline of the screen', () => {
  it('folds in at every other edge, at the top and at the foot', () => {
    const shape = outline(leavesOf([1, 1]))
    expect(shape).toBe('polygon(0% 0, 50% var(--byobu-z), 100% 0, 100% 100%, 50% calc(100% - var(--byobu-z)), 0% 100%)')
  })

  it('has as many corners for as many leaves, so one shape becomes another', () => {
    const corners = widths => outline(leavesOf(widths)).split(',').length
    expect(corners([1, 1, 4, 1])).toBe(corners([4, 1, 1, 1]))
  })

  it('writes a share short', () => {
    expect(pct(100 / 3)).toBe('33.333%')
    expect(pct(20)).toBe('20%')
  })
})
