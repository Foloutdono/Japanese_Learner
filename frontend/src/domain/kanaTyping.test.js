import { describe, it, expect } from 'vitest'
import { typeLetter, waiting } from './kanaTyping'

/** What a word typed letter by letter puts in the cells, and what waits. */
function typed(word) {
  let held = ''
  let out = ''
  for (const c of word) {
    const r = typeLetter(held, c)
    held = r.held
    out += r.kana
  }
  return [out, waiting(held)]
}

// ── A computer's Latin keys, in the games (plan 358) ──────────────
describe('rōmaji typed in a game', () => {
  it.each([
    ['sakura', 'さくら'], ['shashin', 'しやし', 'n'], ['gakkou', 'がつこう'], ['kitte', 'きつて'],
    ['konnichi', 'こんにち'], ['konnnichi', 'こんにち'], ['onna', 'おんな'], ["tan'i", 'たんい'], ['zasshi', 'ざつし'], ['jisho', 'じしよ'], ['tsukue', 'つくえ'], ['fune', 'ふね'],
    ['su-pa-', 'すーぱー'], ["kin'en", 'きんえ', 'n'], ['syukudai', 'しゆくだい'], ['ryokou', 'りよこう'],
    ['shinbun', 'しんぶ', 'n'], ['OKANE', 'おかね'],
  ])('%s is %s', (latin, kana, held = '') => {
    expect(typed(latin)).toEqual([kana, held])
  })
  it('two n are a ん, and the next kana starts clean', () => {
    expect(typed('honn')).toEqual(['ほん', ''])
  })
  it('a letter that leads nowhere is dropped for the next', () => {
    expect(typed('kqxsa')).toEqual(['さ', ''])
    expect(typeLetter('', '5')).toEqual({ kana: '', held: '' })
  })
})
