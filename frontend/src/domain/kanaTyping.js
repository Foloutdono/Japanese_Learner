import { kanaToRomaji } from '../lib/romaji'
import { cellsOf } from './games'

// ── A keyboard's letters, as a game's kana (plan 359) ──────────────
// The games are spelt on a kana keyboard drawn on the screen; on a
// computer the keys under the hands are Latin ones, so rōmaji typed there
// is read a syllable at a time into the same cells (sha → し や, a small
// kana being a cell of its own).

const BASE = 'あいうえおかきくけこがぎぐげごさしすせそざじずぜぞたちつてとだでどなにぬねのはひふへほばびぶべぼぱぴぷぺぽまみむめもやゆよらりるれろわを'
const SYLLABLES = new Map()
for (const c of BASE) SYLLABLES.set(kanaToRomaji(c), c)
for (const c of 'きぎしじちにひびぴみり') for (const y of 'ゃゅょ') SYLLABLES.set(kanaToRomaji(c + y), cellsOf(c + y))
// The spellings an IME takes beside Hepburn's.
for (const [latin, kana] of Object.entries({
  si: 'し', ti: 'ち', tu: 'つ', hu: 'ふ', zi: 'じ', di: 'ぢ', du: 'づ', wo: 'を',
  sya: 'しや', syu: 'しゆ', syo: 'しよ', tya: 'ちや', tyu: 'ちゆ', tyo: 'ちよ', zya: 'じや', zyu: 'じゆ', zyo: 'じよ',
  jya: 'じや', jyu: 'じゆ', jyo: 'じよ', fa: 'ふあ', fi: 'ふい', fe: 'ふえ', fo: 'ふお', thi: 'てい',
})) SYLLABLES.set(latin, kana)
SYLLABLES.set('o', 'お')
SYLLABLES.set('zu', 'ず')
SYLLABLES.set('ji', 'じ')
// What a syllable may begin with: letters that lead nowhere are dropped.
const BEGINNINGS = new Set([...SYLLABLES.keys()].flatMap(k => [k.slice(0, 1), k.slice(0, 2)]))

// What nn leaves behind it: its second n may still begin a kana (onna is
// おんな, honn is ほん), and is nothing if none follows.
const SPENT_N = 'N'

/** The letters shown as waiting, and the ones an Enter or a ⌫ is for. */
export const waiting = held => (held === SPENT_N ? '' : held)

/**
 * One letter more: `held` is what the letters before it left waiting.
 * Answers the kana it completes ('' for none yet) and what still waits.
 */
export function typeLetter(held, letter) {
  const c = letter.toLowerCase()
  if (c === '-') return { kana: held === 'n' ? 'んー' : 'ー', held: '' }
  if (!/^[a-z']$/.test(c)) return { kana: '', held }
  if (held === SPENT_N) return typeLetter(/[aiueoy]/.test(c) ? 'n' : '', letter)
  if (held === 'n' && c === "'") return { kana: 'ん', held: '' }
  if (held === 'n' && c === 'n') return { kana: 'ん', held: SPENT_N }
  if (held === 'n' && !/[aiueoy]/.test(c)) return { kana: 'ん', held: c }
  // kk, tt, ss: a small つ, and the consonant still waits.
  if (held && c === held && !/[aiueon]/.test(c)) return { kana: 'つ', held: c }
  const next = held + c
  if (SYLLABLES.has(next)) return { kana: SYLLABLES.get(next), held: '' }
  if (!BEGINNINGS.has(next)) return SYLLABLES.has(c) ? { kana: SYLLABLES.get(c), held: '' } : { kana: '', held: c }
  return { kana: '', held: next }
}
