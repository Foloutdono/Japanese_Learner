import { describe, it, expect } from 'vitest'
import { grammarLookup, lineLookup, lookupKey, partLookup, pointOn, tokenLookup, wordLookup } from './lookup'

describe('tokenLookup', () => {
  it('opens a deck word on its lemma', () => {
    const token = { surface: '出ました', vocab_match: { entry: { kanji: '出る', kana: 'でる' } }, kanji_matches: [{ kanji: '出' }] }
    expect(tokenLookup(token)).toEqual({ category: 'vocab', term: '出る', kana: 'でる' })
  })

  it('opens a lone kanji when the token is no deck word', () => {
    expect(tokenLookup({ surface: '駅', vocab_match: null, kanji_matches: [{ kanji: '駅' }] }))
      .toEqual({ category: 'kanji', term: '駅' })
  })

  it('has no entry for a particle, punctuation, or a compound of kanji the deck lacks', () => {
    expect(tokenLookup({ surface: 'は', vocab_match: null, kanji_matches: [] })).toBeNull()
    expect(tokenLookup({ surface: '。' })).toBeNull()
    expect(tokenLookup({ surface: '駅前', vocab_match: null, kanji_matches: [{ kanji: '駅' }, { kanji: '前' }] })).toBeNull()
    expect(tokenLookup(null)).toBeNull()
    expect(lookupKey(tokenLookup(null))).toBeNull()
  })
})

// ── Every part of a line has a card (plan 362, the owner's rule) ──
// The three lines the owner sent dark: 鏡の中のあんたが、, え、本当に。,
// 良さそうじゃの。 A word opens its entry, a rule's word its rule, and what
// neither explains the card of the line the breakdown wrote for it.
describe('lineLookup', () => {
  const at = (surface, start, more = {}) => ({ surface, reading: surface, start, end: start + surface.length, vocab_match: null, kanji_matches: [], ...more })
  const analysis = {
    text: '良さそうじゃの。',
    grammar: [
      { raw_id: 'g_like', kind: 'pattern', start: 0, end: 7, segments: [[0, 7]] },
      { raw_id: 'g_sou', kind: 'pattern', start: 2, end: 4, segments: [[2, 4]] },
      { raw_id: 'g_no', kind: 'marker', start: 6, end: 7, segments: [[6, 7]] },
    ],
  }

  it('opens the entry of a word, whatever rule is written on it', () => {
    const yosa = at('良さ', 0, { pos: 'adjective', vocab_match: { entry: { kanji: '良い', kana: 'よい' } } })
    expect(lineLookup(yosa, analysis)).toMatchObject({ category: 'vocab', term: '良い' })
  })

  it('opens the rule a part is written in: its marker, then the tightest one', () => {
    expect(lineLookup(at('そう', 2, { pos: 'other' }), analysis)).toEqual({ category: 'grammar', id: 'g_sou' })
    expect(lineLookup(at('の', 6, { pos: 'particle' }), analysis)).toEqual({ category: 'grammar', id: 'g_no' })
    expect(pointOn(at('じゃ', 4, { pos: 'auxiliary' }), analysis.grammar).raw_id).toBe('g_like')
    expect(pointOn(at('。', 7), analysis.grammar)).toBeNull()
  })

  it('opens the line the breakdown wrote for a part with neither', () => {
    const anta = at('あんた', 0, { pos: 'pronoun', gloss: { en: 'you (casual)' } })
    const door = lineLookup(anta, { text: 'あんたが、', grammar: [] })
    expect(door).toMatchObject({ category: 'part', term: 'あんた', part: { gloss: { en: 'you (casual)' }, line: 'あんたが、', start: 0, end: 3 } })
    expect(wordLookup(anta, { text: 'あんたが、' })).toEqual(door)
    expect(tokenLookup(anta).category).toBe('part')
  })

  it('opens a card even where the app has no line for the part yet', () => {
    expect(lineLookup(at('ぬけけ', 0, { pos: 'auxiliary' }), { text: 'ぬけけ', grammar: [] })).toMatchObject({ category: 'part', term: 'ぬけけ' })
  })

  it('opens nothing on a mark or a word of a song in Latin letters', () => {
    expect(lineLookup(at('、', 3, { pos: 'symbol' }), { text: 'あんた、', grammar: [] })).toBeNull()
    expect(lineLookup(at('baby', 0, { pos: 'noun' }), { text: 'baby', grammar: [] })).toBeNull()
    expect(lineLookup(null, analysis)).toBeNull()
  })

  it('tells two parts spelled alike apart, in a line and across lines', () => {
    const no = (start, line) => lookupKey(partLookup(at('の', start, { pos: 'particle' }), { text: line }))
    expect(no(1, '君のなの')).not.toBe(no(3, '君のなの'))
    expect(no(1, '君のなの')).not.toBe(no(1, '猫の'))
  })
})

// ── The use a lesson has on this line (plan 362) ──
describe('a lesson of several uses, opened from a line', () => {
  const tte = use => ({ raw_id: 'grammar_N4_〜って', pattern: '〜って', use })
  const quotes = { en: 'quotes', fr: 'cite', es: 'cita' }
  const rumour = { en: 'they say', fr: 'il paraît', es: 'dicen' }

  it('carries the use, and is another card where the use is another', () => {
    expect(grammarLookup(tte(quotes))).toEqual({ category: 'grammar', id: 'grammar_N4_〜って', use: quotes })
    expect(lookupKey(grammarLookup(tte(quotes)))).not.toBe(lookupKey(grammarLookup(tte(rumour))))
  })

  it('carries nothing for a lesson of one use', () => {
    expect(grammarLookup(tte(undefined))).toEqual({ category: 'grammar', id: 'grammar_N4_〜って' })
  })
})
