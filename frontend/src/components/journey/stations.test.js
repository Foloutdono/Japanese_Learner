import { describe, it, expect } from 'vitest'
import { journeyStations } from './stations'

const VOLUMES = {
  vocab: { N5: 667, N4: 634, N3: 1832, N2: 1796, N1: 3476 },
  kanji: { N5: 103, N4: 166, N3: 367, N2: 367, N1: 1232 },
  grammar: { N5: 71, N4: 71, N3: 71, N2: 71, N1: 71 },
  kana: 224,
}

describe('journeyStations', () => {
  // itemsTotal comes from routes/journey.py, priced at the learner's
  // lines: the stops must be priced the same way, or a vocab-only ride
  // draws its middle stops past where they stand.
  it('places the stops at the lines the learner rides', () => {
    const total = 634 + 1832 // N4 -> N3, vocab alone
    const stops = journeyStations(VOLUMES, 'N4', 'N3', total, ['vocab'])
    expect(stops.map(s => s.label)).toEqual(['発', 'N4', 'N3'])
    expect(stops[1].pos).toBeCloseTo((634 / total) * 100)
    expect(stops[2].pos).toBe(100)
  })

  it('reads every line when none is stored', () => {
    const total = 871 + 2270
    const stops = journeyStations(VOLUMES, 'N4', 'N3', total, null)
    expect(stops[1].pos).toBeCloseTo((871 / total) * 100)
  })
})
