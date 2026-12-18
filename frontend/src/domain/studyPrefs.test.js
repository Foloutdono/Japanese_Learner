import { describe, it, expect } from 'vitest'
import { PREF_KEYS, PREF_DEFAULTS, AUTO_REVEAL_SECONDS, allowed, resolvePrefs, changedCount } from './studyPrefs'

describe('studyPrefs (plan 348)', () => {
  it('reads every default when never chosen', () => {
    expect(resolvePrefs(null)).toEqual(PREF_DEFAULTS)
    expect(PREF_KEYS).toContain('auto_reveal')
  })

  it('keeps a choice it may take and drops anything else', () => {
    expect(resolvePrefs({ kanji_tour: false, kana_tour: 'no', auto_reveal: 7, gone: false }))
      .toEqual({ ...PREF_DEFAULTS, kanji_tour: false })
    expect(resolvePrefs({ auto_reveal: 10 }).auto_reveal).toBe(10)
  })

  it('takes a switch as a boolean and a delay as a listed number', () => {
    expect(allowed('kana_tour', false)).toBe(true)
    expect(allowed('kana_tour', 0)).toBe(false)
    expect(AUTO_REVEAL_SECONDS.every(n => allowed('auto_reveal', n))).toBe(true)
    expect(allowed('auto_reveal', true)).toBe(false)
    expect(allowed('auto_reveal', 7)).toBe(false)
    expect(allowed('nope', true)).toBe(false)
  })

  it('counts the choices off their default', () => {
    expect(changedCount(PREF_DEFAULTS)).toBe(0)
    expect(changedCount({ ...PREF_DEFAULTS, kanji_tour: false, auto_reveal: 5 })).toBe(2)
  })
})
