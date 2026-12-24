import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { sampleStroke } from './strokePath'
import { strokeNumbers } from './strokeNumbers'

// A stroke's number beside its start, on KanjiVG's own files: no number
// may cover another, which one offset from every start let happen
// wherever two strokes share a corner (日's 1 under its 2).
const strokesOf = char => {
  const file = new URL(`../../../backend/kanjivg/${char.codePointAt(0).toString(16).padStart(5, '0')}.svg`, import.meta.url)
  return [...readFileSync(file, 'utf8').matchAll(/<path[^>]* d="([^"]+)"/g)].map(m => sampleStroke(m[1]))
}
const SIZES = [13, 11.5, 10, 9, 8]
const placed = char => {
  const strokes = strokesOf(char)
  return { strokes, ...strokeNumbers(strokes, SIZES) }
}
// The ink of the figures themselves, a little inside the box they are placed by.
const covers = ([ax, ay], [bx, by], an, bn, size) =>
  Math.abs(ax - bx) < ((`${an}`.length + `${bn}`.length) * 0.6 * size) / 2 - 0.5 && Math.abs(ay - by) < 0.7 * size - 0.5

describe('strokeNumbers', () => {
  it.each([...'一日口国書語車発校週間新飲駅電曜議鬱'])('keeps every number of %s clear of the others', char => {
    const { strokes, size, at } = placed(char)
    expect(at).toHaveLength(strokes.length)
    const over = at.flatMap((a, i) => at.slice(i + 1).flatMap((b, k) => (covers(a, b, i + 1, i + k + 2, size) ? [[i + 1, i + k + 2]] : [])))
    expect(over).toEqual([])
  })

  it('stands a number by the start of its own stroke', () => {
    for (const char of '日発校語') {
      const { strokes, size, at } = placed(char)
      at.forEach(([x, y], i) => {
        const [sx, sy] = strokes[i][0]
        expect(Math.hypot(x - sx, y - sy), `${char} ${i + 1}`).toBeLessThan(size * 1.4)
      })
    }
  })

  it('stands behind the stroke: left of one that crosses, above one that falls', () => {
    const [across] = strokeNumbers([sampleStroke('M20,54L90,54')], SIZES).at
    expect(across[0]).toBeLessThan(20)
    expect(Math.abs(across[1] - 54)).toBeLessThan(5)
    const [down] = strokeNumbers([sampleStroke('M54,20L54,90')], SIZES).at
    expect(down[1]).toBeLessThan(20)
    expect(Math.abs(down[0] - 54)).toBeLessThan(5)
  })

  it('is set as large as the strokes leave room for', () => {
    expect(placed('日').size).toBe(13)
    expect(placed('鬱').size).toBeLessThan(13)
  })

  it('answers for a kanji with no strokes, and for a stroke that draws nothing', () => {
    expect(strokeNumbers([], SIZES).at).toEqual([])
    expect(strokeNumbers([[]], SIZES).at).toHaveLength(1)
  })
})
