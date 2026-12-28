import { describe, expect, it } from 'vitest'
import vectors from './schedule.vectors.json'
import { answer, ladderPosition, progressOf, reviewXp, stageOf, LADDER_MODE } from './schedule'

// What the server's own rules answered (backend scripts/schedule_vectors.py),
// walk by walk. Numbers to nine places: the two languages add floats alike.
const near = row => row.map(x => Number(x.toFixed(9)))

describe('the scheduler on the device', () => {
  it('answers what the server answers, on every walk', () => {
    let seen = 0
    for (const { mode, from, answers } of vectors.walks) {
      let row = from
      for (const { q, s, due, stage, progress, step } of answers) {
        const after = answer(row, mode, q)
        const where = `${mode} ${JSON.stringify(row)} answered ${q}`
        expect(near(after.row), where).toEqual(near(s))
        expect(after.due, where).toBe(due)
        expect(stageOf(after.row), where).toBe(stage)
        expect(progressOf(after.row), where).toBeCloseTo(progress, 9)
        if (mode === LADDER_MODE) expect(ladderPosition(after.row), where).toEqual(step)
        row = after.row
        seen += 1
      }
    }
    expect(seen).toBeGreaterThan(800)
  })

  it('pays what the server pays', () => {
    for (const [q, n, xp] of vectors.xp) expect(reviewXp(q, n)).toBe(xp)
  })
})
