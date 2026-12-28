import { describe, it, expect } from 'vitest'
import { lineOf, mapOf } from './ladderLine'
import en from '../locales/en'

// ── 梯子 — a point's line and its walk, off the step the server served ──
const pos = (group, at, of, relapse = false) => ({ group, at, of, relapse })
const walk = step => mapOf(step, en).map(r => [r.name, r.state])

describe('the point\'s line at the card\'s head (plan 194)', () => {
  it('fills Choisir\'s three, then Construire\'s four, then the star', () => {
    expect(lineOf(pos('choose', 2, 3))).toMatchObject({ choose: ['on', 'now', ''], build: ['', '', '', ''], star: false })
    expect(lineOf(pos('build', 3, 4))).toMatchObject({ choose: ['on', 'on', 'on'], build: ['on', 'on', 'now', ''], star: false })
    expect(lineOf(pos('mastered', 1, 1))).toMatchObject({ build: ['on', 'on', 'on', 'on'], star: true })
  })

  it('is one of each in the relapse, and nothing off the ladder', () => {
    expect(lineOf(pos('build', 1, 1, true))).toMatchObject({ relapse: true, choose: ['on'], build: ['now'], star: false })
    expect(lineOf(null)).toBeNull()
  })
})

describe('the walk, stop by stop (LadderMap)', () => {
  it('says the stops done, the one asked and what is ahead of it', () => {
    const rows = walk(pos('build', 2, 4))
    expect(rows).toHaveLength(9)
    expect(rows.map(([, state]) => state)).toEqual(['done', 'done', 'done', 'done', 'done', 'now', 'ahead', 'ahead', 'ahead'])
    expect(rows[5][0]).toBe(`${en.lineBuild} 2`)
  })

  it('ends on the star, asked once the point is mastered', () => {
    expect(walk(pos('mastered', 1, 1)).at(-1)).toEqual([en.lineMastered, 'now'])
  })

  it('is short in the relapse', () => {
    expect(walk(pos('choose', 1, 1, true))).toEqual([
      [en.mapTutorial, 'done'], [en.lineChoose, 'now'], [en.lineBuild, 'ahead'], [en.lineMastered, 'ahead'],
    ])
    expect(mapOf(null, en)).toEqual([])
  })
})
