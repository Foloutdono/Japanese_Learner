import { describe, expect, it } from 'vitest'
import { axisOf, finishPayload, setFigures, standsFor } from './speaking.js'

describe('what a set came to', () => {
  it('is the last round against the first', () => {
    const f = setFigures(5, [
      [3000, 3200, 3400, 3000, 3400],
      [2000, 2000, 2000, 2000, 2000],
      [800, 900, 1000, 900, 900],
    ])
    expect(f).toMatchObject({ now: 900, from: 3200, silent: false })
    expect(f.rows[2].waits).toEqual([3400, 2000, 1000])
  })

  it('compares the same sentences: one the last round did not hear is in neither', () => {
    const f = setFigures(5, [
      [1000, 1000, 1000, 9000, 1000],
      [],
      [500, 500, 500, null, 500],
    ])
    expect(f).toMatchObject({ now: 500, from: 1000 })
    expect(f.rows[3].heard).toBe(true)
  })

  it('claims no progress from two sentences of five', () => {
    const f = setFigures(5, [[4000, 4000, null, null, null], [], [900, 900, 900, 900, 900]])
    expect(f).toMatchObject({ now: 900, from: null })
  })

  it('says nothing of a set where nothing was heard', () => {
    const f = setFigures(5, [[], [], []])
    expect(f).toMatchObject({ now: null, from: null, silent: true })
    expect(axisOf(f.rows)).toBe(3000)
  })

  it('is told to the server round by round, or as said where nothing recorded', () => {
    const { rows } = setFigures(2, [[3000, null], [2000, null], [900, null]])
    const asked = [{ id: 'a' }, { id: 'b' }]
    expect(finishPayload('N5', asked, rows, true)).toEqual({ level: 'N5', sentences: [
      { id: 'a', first_ms: 3000, last_ms: 900, heard: true },
      { id: 'b', first_ms: null, last_ms: null, heard: false },
    ] })
    expect(finishPayload('N5', asked, rows, false).sentences[1]).toEqual({ id: 'b', first_ms: null, last_ms: null, heard: true })
  })
})

it('an answer stands past its voice, or for the time to read it', () => {
  expect(standsFor('水を飲みます。', 1500)).toBe(2700)
  expect(standsFor('この本はあまりおもしろくないです。', null)).toBeGreaterThan(standsFor('水を飲みます。', null))
})
