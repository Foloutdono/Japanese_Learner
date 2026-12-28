import { describe, it, expect } from 'vitest'
import { curveOf, finishPayload, isOver, pointsOf, reachOf, rowsOf, setFigures, shadowAt, turnMs, withTry } from './shadowing'

const melody = { sounds: ['い', 'きゃ', 'ん', 'す'], cut: null, seconds: 0.8, pitch: [-2, 3, 1, null] }
const at = match => ({ match, me: [0, 0, 0, null] })

describe('the drawing', () => {
  it('stands on one row, or on the two the server cut', () => {
    expect(rowsOf(melody)).toEqual([{ from: 0, to: 4 }])
    expect(rowsOf({ ...melody, cut: 3 })).toEqual([{ from: 0, to: 3 }, { from: 3, to: 4 }])
  })

  it('reaches as far as Tsuji does, and never makes a flat line look steep', () => {
    expect(reachOf(melody)).toBe(6)
    expect(reachOf({ pitch: [-9, 2, null] })).toBe(9)
  })

  it('puts a height over its sound, passes a whispered one, and keeps to its room', () => {
    expect(pointsOf([-6, 0, null, 99], { from: 0, to: 4 }, 6)).toEqual([[0.5, 1], [1.5, 0.5], [3.5, 0]])
    // The second row counts its sounds from its own edge.
    expect(pointsOf([0, 0, 0], { from: 2, to: 3 }, 6)).toEqual([[0.5, 0.5]])
  })

  it('joins them by a curve that passes no height nobody said', () => {
    const curve = curveOf([[0.5, 0.2], [1.5, 0.8], [2.5, 0.8], [3.5, 0.1]], 100)
    const ys = [...curve.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(m => Number(m[2]))
    expect(Math.max(...ys)).toBeLessThanOrEqual(80)
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(10)
    expect(curveOf([[0.5, 0.2]], 100)).toBe('')
  })
})

describe('a turn', () => {
  it('ends on a silence, which is longer in the middle of a line', () => {
    expect(isOver(null, 2)).toBe(false)
    expect(isOver({ spoke: 1800, quiet: 600 }, 2)).toBe(false)
    expect(isOver({ spoke: 1800, quiet: 900 }, 2)).toBe(true)
    // Two sounds, and a word being looked for.
    expect(isOver({ spoke: 300, quiet: 900 }, 2)).toBe(false)
    expect(isOver({ spoke: 300, quiet: 2200 }, 2)).toBe(true)
    expect(turnMs(2)).toBe(7900)
  })
})

describe('what a set came to', () => {
  it('keeps a line’s first try and its best', () => {
    const own = [at(40), at(90), at(70)].reduce((r, m) => withTry(r, m, true), null)
    expect(own).toMatchObject({ tries: 3, heard: true, first: { match: 40 }, best: { match: 90 }, last: { match: 70 } })
    // A try nobody was heard in is a try, and changes neither.
    expect(withTry(own, null, false)).toMatchObject({ tries: 4, heard: true, first: { match: 40 }, best: { match: 90 }, last: null })
    // The first that could be read is the first there is.
    expect(withTry(withTry(null, null, false), at(50), true).first.match).toBe(50)
  })

  const lines = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
  const twice = withTry(withTry(null, at(40), true), at(90), true)
  const once = withTry(null, at(80), true)

  it('is the best tries’ average, from the first ones’, over the lines measured', () => {
    expect(setFigures(lines, [twice, once])).toMatchObject({ now: 85, from: 60 })
    expect(setFigures(lines, [once, once])).toMatchObject({ now: 80, from: null })
    expect(setFigures(lines, [])).toMatchObject({ now: null, from: null, rows: [null, null, null] })
  })

  it('is told to the server without a word of the recording', () => {
    const { rows } = setFigures(lines, [twice, once])
    expect(finishPayload('N5', lines, rows, true)).toEqual({
      level: 'N5',
      lines: [
        { id: 'a', first_match: 40, best_match: 90, heard: true },
        { id: 'b', first_match: 80, best_match: 80, heard: true },
        { id: 'c', first_match: null, best_match: null, heard: false },
      ],
    })
    // Without a microphone the learner is taken at their word.
    expect(finishPayload('N5', lines, [null, null, null], false).lines.every(l => l.heard && l.best_match === null)).toBe(true)
  })

  it('has its run beside quick answer’s', () => {
    expect(shadowAt('N4')).toBe('/practice/speaking/shadowing/N4')
  })
})
