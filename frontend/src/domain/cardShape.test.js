import { describe, it, expect } from 'vitest'
import { normalizeCard, readingOf, spokenAs } from './cardShape'

// How a card is said (plan 358): lib/audio's speakJapanese is told what
// the reading alone cannot say.
describe('spokenAs', () => {
  it('sends a word with its kanji, for its accent', () => {
    expect(spokenAs({ source: 'vocab', kanji: '橋', kana: 'はし' })).toEqual({ written: '橋', own: false })
    expect(spokenAs({ source: 'builtin_vocab', kanji: '橋', kana: 'はし' })).toEqual({ written: '橋', own: false })
  })

  it("sends a kanji's reading alone: it is a piece of words", () => {
    expect(spokenAs({ source: 'kanji', kanji: '土', kana: 'ド・ト・つち' })).toEqual({ own: false })
  })

  it("keeps a learner's own card on the device", () => {
    const word = normalizeCard({ source: 'custom', structure: 'vocab', fields: { word: '橋' }, kana: 'はし' })
    expect(spokenAs(word)).toEqual({ written: '橋', own: true })
    const kanji = normalizeCard({ source: 'custom', structure: 'kanji', fields: { kanji: '土' }, kana: 'ド' })
    expect(spokenAs(kanji)).toEqual({ own: true })
  })
})

describe('readingOf', () => {
  it('says the reading, never the romaji a screen prints beside it', () => {
    expect(readingOf({ kana: 'えき' })).toBe('えき')
    expect(readingOf({ kana: 'えき eki', said: 'えき' })).toBe('えき')
  })
})
