import { describe, it, expect } from 'vitest'
import { clipUrl } from './word'

// ── A game's word is said as its card says it (plan 359) ──────────
describe('the clip of a karuta word', () => {
  it('is asked for with the kanji its accent is read from', () => {
    const url = new URL(clipUrl({ kana: 'はし', written: '橋' }), 'https://tsuji.app')
    expect(url.pathname).toBe('/api/tts/word')
    expect(url.searchParams.get('written')).toBe('橋')
  })
  it('is its reading alone where the word is written in kana', () => {
    const url = new URL(clipUrl({ kana: 'コーヒー', written: 'コーヒー' }), 'https://tsuji.app')
    expect(url.pathname).toBe('/api/tts')
    expect(url.searchParams.get('text')).toBe('コーヒー')
  })
})
