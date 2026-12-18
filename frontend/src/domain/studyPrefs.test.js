import { describe, it, expect } from 'vitest'
import { PREF_KEYS, PREF_DEFAULTS, resolvePrefs, changedCount } from './studyPrefs'

describe('studyPrefs (plan 348)', () => {
  it('reads every switch on when never chosen', () => {
    expect(resolvePrefs(null)).toEqual(Object.fromEntries(PREF_KEYS.map(k => [k, true])))
    expect(Object.values(PREF_DEFAULTS).every(Boolean)).toBe(true)
  })

  it('keeps a boolean choice and drops anything else', () => {
    expect(resolvePrefs({ kanji_tour: false, kana_tour: 'no', gone: false }))
      .toEqual({ stage_before_reveal: true, kanji_tour: false, kana_tour: true })
  })

  it('counts the switches off their default', () => {
    expect(changedCount(PREF_DEFAULTS)).toBe(0)
    expect(changedCount({ ...PREF_DEFAULTS, kanji_tour: false, kana_tour: false })).toBe(2)
  })
})
