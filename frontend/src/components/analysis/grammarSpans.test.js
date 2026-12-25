import { describe, expect, it } from 'vitest'
import { nestPoints, numberedPointsOf, pointIndexOf } from './grammarSpans'

// 行ったんだけど: た, ん(だ), けど, and the whole んだけど.
const at = (id, ...segments) => ({ raw_id: id, pattern: id, start: segments[0][0], end: segments.at(-1)[1], segments })
const TA = at('ta', [2, 3])
const NDESU = at('n', [3, 5])
const KEDO = at('kedo', [5, 7])
const NDAKEDO = at('ndakedo', [3, 7])
const names = points => points.map(p => p.raw_id)

describe('a point and the points written in it (plan 364)', () => {
  it('a whole carries its parts, in the line’s order, and they leave the list', () => {
    const points = numberedPointsOf({ grammar: [KEDO, NDAKEDO, TA, NDESU] })
    expect(names(points)).toEqual(['ta', 'ndakedo'])
    expect(names(points[1].parts)).toEqual(['n', 'kedo'])
    expect(points[0].parts).toBeUndefined()
  })

  it('keeps two points on the same letters side by side: neither is a part', () => {
    expect(names(nestPoints([at('a', [0, 2]), at('b', [0, 2])]))).toEqual(['a', 'b'])
  })

  it('never nests what only shares letters, nor what lies between a point’s pieces', () => {
    expect(names(nestPoints([at('a', [0, 3]), at('b', [2, 5])]))).toEqual(['a', 'b'])
    // から〜まで reaches over its middle and does not own it.
    expect(names(nestPoints([at('karamade', [2, 4], [7, 9]), at('ni', [5, 6]), at('kara', [2, 4])]))).toEqual(['karamade', 'ni'])
  })

  it('files a part under the tightest whole that holds it', () => {
    const [whole] = nestPoints([at('iwarete', [0, 6]), at('rarete', [2, 6]), at('teiru', [4, 6]), at('to', [0, 1])])
    expect(names(whole.parts)).toEqual(['rarete', 'to'])
    expect(names(whole.parts[0].parts)).toEqual(['teiru'])
  })

  it('leaves a point with no place on the line as it came', () => {
    const bare = [{ raw_id: 'x' }, { raw_id: 'y' }]
    expect(nestPoints(bare)).toEqual(bare)
  })

  it('finds the card a lesson belongs to by the whole or by a part of it', () => {
    const points = numberedPointsOf({ grammar: [TA, NDESU, KEDO, NDAKEDO] })
    expect(pointIndexOf(points, 'kedo')).toBe(1)
    expect(pointIndexOf(points, 'ndakedo')).toBe(1)
    expect(pointIndexOf(points, 'nowhere')).toBe(-1)
  })
})
