import { describe, expect, it } from 'vitest'
import { firstReadings } from './kanjiReadings'

describe('firstReadings', () => {
  it("names three on'yomi and four kun'yomi, an affix's form never twice", () => {
    const ue = 'ジョウ・ショウ・シャン・うえ・~うえ・うわ~・かみ・あ.げる・~あ.げる・あ.がる・~あ.がる・あ.がり・のぼ.る・たてまつ.る'
    expect(firstReadings(ue)).toEqual({ on: ['ジョウ', 'ショウ', 'シャン'], kun: ['うえ', 'うわ', 'かみ', 'あ.げる'] })
    expect(firstReadings('ニチ・ジツ・ひ・~び・~か')).toEqual({ on: ['ニチ', 'ジツ'], kun: ['ひ', 'び', 'か'] })
  })

  it('takes a kanji with one script, or none', () => {
    expect(firstReadings('はたけ')).toEqual({ on: [], kun: ['はたけ'] })
    expect(firstReadings('')).toEqual({ on: [], kun: [] })
    expect(firstReadings(undefined)).toEqual({ on: [], kun: [] })
  })
})
