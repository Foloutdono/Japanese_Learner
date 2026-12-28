import { describe, it, expect } from 'vitest'
import { OFFERED, accent, cellsOf, clock, dayKey, finished, judge, karutaPoints, KARUTA_MS, layGrid, levelFor, shuffled, tailOf } from './games'

// ── 遊び — the solo games' rules (plan 359) ───────────────────────

describe('the level a game opens on', () => {
  it('is the learner’s own where it is offered, else the first that is', () => {
    expect(levelFor('crossword', 'N4')).toBe('N4')
    expect(levelFor('cross', 'N5')).toBe('N3')
    expect(levelFor('shiritori', 'N5')).toBe('N4')
    expect(levelFor('karuta', undefined)).toBe(OFFERED.karuta[0])
  })
})

describe('kana', () => {
  it('are written one a cell, full size, in hiragana', () => {
    expect(cellsOf('しゃしん')).toBe('しやしん')
    expect(cellsOf('スーツケース')).toBe('すーつけーす')
    expect(cellsOf('がっこう')).toBe('がつこう')
  })
  it('take ゛ and ゜, give them back, and refuse the one they cannot wear', () => {
    expect(accent('か', '゛')).toBe('が')
    expect(accent('が', '゛')).toBe('か')
    expect(accent('ば', '゜')).toBe('ぱ')
    expect(accent('ま', '゛')).toBe('ま')
    expect(accent('か', '゜')).toBe('か')
  })
  it('hand on the last one said, a long mark being none', () => {
    expect(tailOf('さくら')).toBe('ら')
    expect(tailOf('めにゆー')).toBe('ゆ')
  })
})

describe('the mystery’s marks', () => {
  const read = (tried, word) => judge([...tried], [...word])
  it('say a kana’s place, its accent, its presence or none of them', () => {
    expect(read('せんせい', 'せんせい')).toEqual(['right', 'right', 'right', 'right'])
    expect(read('かいもの', 'がいこく')).toEqual(['accent', 'right', 'none', 'none'])
    expect(read('いもうと', 'おとうと')).toEqual(['none', 'none', 'right', 'right'])
    expect(read('とけいや', 'おとうと')).toEqual(['near', 'none', 'none', 'none'])
  })
  it('never say a kana twice the word holds once', () => {
    expect(read('いいいい', 'せいよう')).toEqual(['none', 'right', 'none', 'none'])
    expect(read('ときとき', 'おとうと')).toEqual(['near', 'none', 'near', 'none'])
  })
})

describe('a grid', () => {
  it('shares a crossing cell, and a number between two words that start on it', () => {
    const { cells, words, numbers } = layGrid({ words: [
      { cells: 'いぬ', row: 0, col: 0, across: false },
      { cells: 'いえ', row: 0, col: 0, across: true },
      { cells: 'えき', row: 0, col: 1, across: false },
    ] })
    expect(cells['0-0'].words).toHaveLength(2)
    expect(cells['0-1']).toMatchObject({ answer: 'え' })
    expect(words.map(w => [w.cells, w.number])).toEqual([['いえ', 1], ['いぬ', 1], ['えき', 2]])
    expect(numbers).toEqual({ '0-0': 1, '0-1': 2 })
  })
})

describe('the figures', () => {
  it('pay a card by how soon it was taken', () => {
    expect(karutaPoints(0)).toBe(150)
    expect(karutaPoints(KARUTA_MS)).toBe(50)
    expect(karutaPoints(KARUTA_MS * 2)).toBe(50)
  })
  it('write a time, and the learner’s own day', () => {
    expect(clock(75)).toBe('1:15')
    expect(dayKey(new Date(2026, 0, 3, 23, 59))).toBe('2026-01-03')
  })
  it('deal everything they were given', () => {
    expect(shuffled([1, 2, 3, 4]).sort()).toEqual([1, 2, 3, 4])
  })
})

describe('a game ended with no connection', () => {
  const played = { crossword: { N5: { best: 90, plays: 3 } }, karuta: { N5: { best: 700, plays: 1 } } }
  it('moves the best as the server would, a grid the lower and a score the higher', () => {
    expect(finished(played, 'crossword', 'N5', 80).said).toEqual({ best: 80, record: true })
    expect(finished(played, 'crossword', 'N5', 120).said).toEqual({ best: 90, record: false })
    expect(finished(played, 'karuta', 'N5', 900).said).toEqual({ best: 900, record: true })
    expect(finished(played, 'karuta', 'N5', 700).said).toEqual({ best: 700, record: false })
  })
  it('counts one more, and leaves the rest as it was', () => {
    const { records } = finished(played, 'crossword', 'N5', 0)   // left with the answers shown
    expect(records).toEqual({ crossword: { N5: { best: 90, plays: 4 } }, karuta: played.karuta })
    // A first game is a best and no record beaten.
    expect(finished(undefined, 'pieces', 'N4', 12)).toEqual({
      records: { pieces: { N4: { best: 12, plays: 1 } } }, said: { best: 12, record: false },
    })
  })
})
