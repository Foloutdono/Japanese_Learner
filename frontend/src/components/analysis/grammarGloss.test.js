import { describe, expect, it } from 'vitest'
import { grammarGloss, grammarStructure } from './grammarGloss'

// A lesson of several uses says which one this line has (plan 363).
describe('grammarGloss', () => {
  const meaning = { en: 'casual quoting', fr: 'citation familière', es: 'cita', id: 'kutipan santai' }
  const use = { en: 'as for', fr: 'quant à', es: 'en cuanto a' }

  it('reads the use the point has on this line before the lesson’s own gloss', () => {
    expect(grammarGloss({ meaning, use }, 'fr')).toBe('quant à')
    expect(grammarGloss({ meaning, use }, 'en')).toBe('as for')
  })

  it('keeps the lesson’s gloss where the use is not written in the language', () => {
    expect(grammarGloss({ meaning, use }, 'id')).toBe('kutipan santai')
  })

  it('reads a point with no use, a localised string and nothing as before', () => {
    expect(grammarGloss({ meaning }, 'es')).toBe('cita')
    expect(grammarGloss({ meaning: 'déjà localisé' }, 'fr')).toBe('déjà localisé')
    expect(grammarGloss({ meaning: { en: 'only' } }, 'fr')).toBe('only')
    expect(grammarGloss(null, 'fr')).toBe('')
  })

  it('welds French punctuation to its word, and leaves the other languages be', () => {
    expect(grammarGloss({ meaning, use: { fr: "n'est-ce pas !, tu sais" } }, 'fr')).toBe("n'est-ce pas\u00A0!, tu sais")
    expect(grammarGloss({ meaning: 'as for : x' }, 'en')).toBe('as for : x')
  })

  it('reads the formation in the language, its English otherwise', () => {
    expect(grammarStructure({ structure: 'a', structure_fr: 'b' }, 'fr')).toBe('b')
  })
})
