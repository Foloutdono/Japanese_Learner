import { describe, it, expect } from 'vitest'
import { PREF_KEYS, PREF_DEFAULTS, AUTO_REVEAL_SECONDS, allowed, resolvePrefs, PRESETS, PRESET_IDS, presetOf } from './studyPrefs'

describe('studyPrefs (plan 349)', () => {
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

  it('holds every preset to choices the server takes', () => {
    expect(PRESET_IDS).toEqual(Object.keys(PRESETS))
    for (const id of PRESET_IDS) {
      expect(resolvePrefs(PRESETS[id])).toEqual(PRESETS[id])
    }
    expect(PRESETS.balanced).toEqual(PREF_DEFAULTS)
    // No two presets alike, or one of them could never be chosen.
    const seen = new Set(PRESET_IDS.map(id => JSON.stringify(PRESETS[id])))
    expect(seen.size).toBe(PRESET_IDS.length)
  })

  it('reads the preset a learner stands on, and what they changed', () => {
    expect(presetOf(null)).toEqual({ id: 'balanced', changed: [] })
    expect(presetOf(PRESETS.focused)).toEqual({ id: 'focused', changed: [] })
    expect(presetOf(PRESETS.guided)).toEqual({ id: 'guided', changed: [] })
    expect(presetOf({ ...PREF_DEFAULTS, kana_tour: false }))
      .toEqual({ id: 'balanced', changed: ['kana_tour'] })
    expect(presetOf({ ...PRESETS.focused, auto_reveal: 0 }))
      .toEqual({ id: 'focused', changed: ['auto_reveal'] })
  })
})
