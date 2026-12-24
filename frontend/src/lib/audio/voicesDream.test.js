import { describe, it, expect, afterEach } from 'vitest'
import { VOICE_EVENTS, getVoice, getVoiceKey, resetVoices, setVoiceKey } from './voices'
import { DREAM_VOICES } from './recipesDream'

// The sounds follow the style (plan 360). What they sound like is the
// recipes' own business; what is held here is who speaks when.
const wear = skin => { globalThis.document = { documentElement: { getAttribute: () => (skin === 'station' ? null : skin) } } }
afterEach(() => { delete globalThis.document; resetVoices() })

// Scored to a scene's clock, or a place's own sound: the station's in
// either style.
const KEPT = ['exam-warning', 'board-flap', 'door-chime', 'door-slide', 'level-charge', 'pass-clip']

describe('Dream lake\'s voices', () => {
  it('speak for every moment but the six the station keeps', () => {
    const moments = VOICE_EVENTS.map(e => e.key)
    expect(Object.keys(DREAM_VOICES).filter(k => !moments.includes(k))).toEqual([])
    expect(moments.filter(k => !DREAM_VOICES[k]).sort()).toEqual([...KEPT].sort())
  })

  it('are each whole: a recipe, its prose, a level measured against the station\'s', () => {
    for (const [key, v] of Object.entries(DREAM_VOICES)) {
      expect(typeof v.play, key).toBe('function')
      expect(v.label && v.note, key).toBeTruthy()
      expect(v.level, key).toBeGreaterThan(0.2)
      expect(v.level, key).toBeLessThan(6)
    }
  })

  it('are heard in Dream lake alone', () => {
    wear('station')
    const station = getVoice('correct')
    expect(station).not.toBe(DREAM_VOICES.correct)
    wear('dream')
    expect(getVoice('correct')).toBe(DREAM_VOICES.correct)
    wear('station')
    expect(getVoice('correct')).toBe(station)
  })

  it('leave the palette\'s choice where the learner put it', () => {
    wear('station')
    const other = VOICE_EVENTS.find(e => e.key === 'correct').variants.at(-1).key
    setVoiceKey('correct', other)
    wear('dream')
    expect(getVoice('correct')).toBe(DREAM_VOICES.correct)
    expect(getVoiceKey('correct')).toBe(other)
    wear('station')
    expect(getVoice('correct').key).toBe(other)
  })

  it('leave the station\'s own where the style has none', () => {
    wear('station')
    const kept = KEPT.map(getVoice)
    wear('dream')
    expect(KEPT.map(getVoice)).toEqual(kept)
  })
})
