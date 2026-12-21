import { describe, expect, it } from 'vitest'
import { CELLS, TRACED, cellMode, clampCount, clock, drillPath, drillQuery, finishPayload, marks, minutes, rowFigures, sheetFigures, sheetMark } from './drill'

const cell = (ms, misses = 0, given = []) => ({ lines: [], ms, misses, given })

describe('the drill sheet (plan 353)', () => {
  it('traces two cells and writes fourteen from memory', () => {
    expect(CELLS).toBe(16)
    expect(Array.from({ length: CELLS }, (_, i) => cellMode(i)).filter(m => m === 'trace')).toHaveLength(TRACED)
  })

  it('marks only memory cells: the quickest clean ones circled, the redone ones', () => {
    const cells = [cell(1000), cell(900), cell(5000, 1), cell(4000), cell(3000), cell(2500), cell(2500, 0, [1])]
    const m = marks(cells)
    expect(m[0]).toBeNull()
    expect(m[1]).toBeNull()
    expect(m[2]).toBe('redone')
    expect(m[6]).toBe('redone')
    expect(m[5]).toBe('maru')
    // Three clean cells: the quickest quarter is the quickest alone.
    expect(m[4]).toBeNull()
    expect(m[3]).toBeNull()
  })

  it('circles the quickest quarter of the clean cells, no more', () => {
    const times = [8000, 3000, 7000, 2000, 6000, 1000, 5000, 4000]
    const m = marks([cell(1), cell(1), ...times.map(ms => cell(ms))])
    expect(m.filter(x => x === 'maru')).toHaveLength(2)
    expect(m[7]).toBe('maru')
    expect(m[5]).toBe('maru')
  })

  it('circles the later of two equally quick cells', () => {
    const m = marks([cell(1), cell(1), cell(2000), cell(2000)])
    expect(m[3]).toBe('maru')
  })

  it('leaves a row with nothing clean without a circle', () => {
    expect(marks([cell(1), cell(1), cell(2000, 2)])).toEqual([null, null, 'redone'])
  })

  it('gives the sheet one mark at its head, by its clean memory cells', () => {
    const row = cells => ({ kanji: { char: '人', strokes: ['a'] }, cells: [cell(1), cell(1), ...cells] })
    expect(sheetMark([row([cell(9), cell(9), cell(9), cell(9, 1)])])).toBe('hana')
    expect(sheetMark([row([cell(9), cell(9), cell(9, 1), cell(9, 1)])])).toBe('maru')
    expect(sheetMark([row([cell(9), cell(9, 1), cell(9, 1), cell(9, 1)])])).toBeNull()
    expect(sheetMark([row([])])).toBeNull()
  })

  it('counts a row and a sheet', () => {
    const cells = [cell(1000), cell(1000, 1), cell(2000, 0, [0, 2])]
    expect(rowFigures(cells, 3)).toEqual({ ms: 4000, strokes: 9, redone: 3 })
    const rows = [{ kanji: { char: '人', strokes: ['a', 'b'] }, cells: [cell(1000), cell(1000)] }, { kanji: { char: '口', strokes: ['a', 'b', 'c'] }, cells }]
    expect(sheetFigures(rows)).toEqual({ ms: 6000, cells: 5, strokes: 13, redone: 3 })
    expect(finishPayload(rows, 6400)).toEqual({ kanji: '人口', redone: [0, 3], cells: 5, seconds: 6, strokes: 13 })
  })

  it('prints a time as a clock and in minutes', () => {
    expect(clock(185000)).toBe('3:05')
    expect(minutes(20000)).toBe(1)
    expect(minutes(0)).toBe(0)
    expect(minutes(24 * 60000 + 10000)).toBe(24)
  })

})

describe('a sheet of one to five (plan 353b)', () => {
  it('addresses the count dealt, and chosen kanji whatever the count', () => {
    expect(drillPath()).toBe('/practice/drill/run')
    expect(drillPath({ count: 5 })).toBe('/practice/drill/run')
    expect(drillPath({ level: 'N4', count: 2 })).toBe('/practice/drill/run?level=N4&n=2')
    expect(drillPath({ count: 1 })).toBe('/practice/drill/run?n=1')
    expect(drillPath({ chars: '山川', count: 4 })).toBe('/practice/drill/run?k=%E5%B1%B1%E5%B7%9D')
    expect(drillPath({ chars: '一二三四五六' })).toBe(`/practice/drill/run?k=${encodeURIComponent('一二三四五')}`)
  })

  it('holds a count between one and five', () => {
    // A count that is none (0, a word) is the full sheet.
    expect([0, 1, 3, 5, 9, 'x', '2', -2].map(clampCount)).toEqual([5, 1, 3, 5, 5, 5, 2, 1])
  })
  it('asks the run and the blank sheet the same kanji (plan 353d)', () => {
    expect(Object.fromEntries(drillQuery({ chars: '山川日人本口', lang: 'fr' }))).toEqual({ source: 'list', lang: 'fr', chars: '山川日人本' })
    expect(Object.fromEntries(drillQuery({ level: 'N4', count: 3, lang: 'en' }))).toEqual({ source: 'level', lang: 'en', level: 'N4', count: '3' })
    expect(Object.fromEntries(drillQuery({ count: 9 }))).toEqual({ source: 'recent', lang: 'en', count: '5' })
  })
})
