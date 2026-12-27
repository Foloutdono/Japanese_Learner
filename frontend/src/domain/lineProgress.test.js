import { describe, it, expect } from 'vitest'
import { levelShare, lineMarks, lineStops, lineTotals, stopsAround, stopsTravelled, ORIGIN_STOP, LEVEL_STOPS, KANA_STOPS } from './lineProgress'

// The unit is CARDS, not (card x mode) drills, and it comes from
// /api/stats' `items` block rather than being recomputed here out of
// the per-mode buckets. Those buckets are still in the payload — the
// stats screen's bars are drawn per mode and should be — so a fixture
// carries both, and the point of most of these tests is that the map
// reads the one and ignores the other.

const stats = {
  // Per-mode buckets, the stats screen's unit. Deliberately telling a
  // DIFFERENT story from the items block below, so a test cannot pass
  // by accident on the old arithmetic.
  vocab: {
    N5: {
      'vocab.flashcard.f2b': { total: 100, new: 0, learning: 0, mastered: 100 },
      'vocab.mcq.meaning':   { total: 100, new: 100, learning: 0, mastered: 0 },
    },
  },
  kana: {
    hiragana_basic: { 'kana.mcq.reading': { total: 46, new: 46, learning: 0, mastered: 0 } },
  },
  // Per-card, the map's unit.
  items: {
    vocab: {
      N5: { total: 665, learned: 532, score: 0.8 },
      N4: { total: 634, learned: 0, score: 0 },
      // N3..N1 absent from the payload entirely.
    },
    kana: {
      hiragana_basic: { total: 71, learned: 71, score: 1 },
    },
  },
}

describe('lineStops', () => {
  it('walks JLPT levels N5→N1 and takes each stop score from the items block', () => {
    const stops = lineStops(stats, 'vocab')
    expect(stops.map(s => s.key)).toEqual(LEVEL_STOPS)
    // 0.8 is the items block's answer. The per-mode buckets in the same
    // fixture would give (100 + 0) / 200 = 0.5, so this fails if the
    // map ever goes back to counting drills.
    expect(stops[0].score).toBeCloseTo(0.8)
    // N4 untouched -> 0; N3..N1 absent -> 0, but still drawn.
    expect(stops.slice(1).map(s => s.score)).toEqual([0, 0, 0, 0])
  })

  it('walks the four kana sets with their specimen labels', () => {
    const stops = lineStops(stats, 'kana')
    expect(stops.map(s => s.key)).toEqual(KANA_STOPS.map(s => s.key))
    expect(stops[0].label).toBe('あ')
    expect(stops[0].score).toBe(1)
    expect(stops[1].score).toBe(0)
  })

  it('draws a full-length, zero-score line from a missing or foreign payload', () => {
    // A failed fetch, the onboarding test's today-shaped mock, and a
    // backend deployed before this block existed must all fall through
    // to "nobody on this line yet", never a crash. The frontend and the
    // backend ship separately, so that last one is a real window.
    const noItems = { kanji: { N5: { m: { total: 10, mastered: 10 } } } }
    for (const bad of [null, undefined, {}, { total: 0, lanes: [] }, noItems]) {
      const stops = lineStops(bad, 'kanji')
      expect(stops).toHaveLength(5)
      expect(stopsTravelled(stops)).toBe(0)
    }
  })

  it('clamps a corrupt score into the range the map can draw', () => {
    const weird = { items: { kanji: { N5: { total: 10, learned: 99, score: 4 }, N4: { score: -2 } } } }
    const stops = lineStops(weird, 'kanji')
    expect(stops[0].score).toBe(1)
    expect(stops[1].score).toBe(0)
  })
})

describe('lineTotals', () => {
  it('counts cards learned out of cards there are, summed over the line', () => {
    expect(lineTotals(stats, 'vocab')).toEqual({ learned: 532, total: 665 + 634 })
  })

  it('never reports more learned than the deck holds', () => {
    const weird = { items: { kanji: { N5: { total: 10, learned: 99, score: 1 } } } }
    expect(lineTotals(weird, 'kanji')).toEqual({ learned: 10, total: 10 })
  })

  it('zeros out rather than throwing on a payload it does not recognise', () => {
    for (const bad of [null, undefined, {}, { items: 'nope' }]) {
      expect(lineTotals(bad, 'kanji')).toEqual({ learned: 0, total: 0 })
    }
  })
})

describe('stopsTravelled', () => {
  it('sums the stop scores into the marker position', () => {
    expect(stopsTravelled(lineStops(stats, 'vocab'))).toBeCloseTo(0.8)
  })
})

describe('lineMarks', () => {
  // A station is the completion of the leg behind it, so there is one
  // more station than there is work: the novice's stop, which is where
  // a learner who has done none of the line stands. Without it the map
  // opened on N5's station with the train parked on it, handing out a
  // level for having boarded.
  it('opens the line at the novice’s stop, then names one station per leg', () => {
    const marks = lineMarks(lineStops(stats, 'vocab'))
    expect(marks.map(m => m.label)).toEqual([ORIGIN_STOP.label, ...LEVEL_STOPS])
    expect(marks[0]).toEqual(ORIGIN_STOP)
    expect(marks).toHaveLength(LEVEL_STOPS.length + 1)
  })

  it('does the same for the kana line, keeping the specimen order', () => {
    const marks = lineMarks(lineStops(stats, 'kana'))
    expect(marks.map(m => m.label)).toEqual([ORIGIN_STOP.label, ...KANA_STOPS.map(s => s.label)])
  })

  // The one that pins the promise: k stops travelled IS station k, so
  // the marker never stands on a station whose level is unfinished.
  it('reaches station k at exactly k stops travelled', () => {
    const stops = lineStops(stats, 'vocab')
    const marks = lineMarks(stops)
    // N5 four fifths done in the fixture, nothing else touched: short
    // of station 1, past station 0.
    const travelled = stopsTravelled(stops)
    expect(travelled).toBeGreaterThan(0)
    expect(travelled).toBeLessThan(1)
    expect(marks[1].label).toBe('N5')
  })

  // Every label the map prints is either a word of the interface, a
  // level code or a Japanese specimen, and it says which — the drawing
  // reads the flag for lang="ja" rather than guessing from the key's
  // spelling. The origin is the novice's stop, a word: not Japanese.
  it('marks the Japanese labels as Japanese and the level codes as not', () => {
    const kana = lineMarks(lineStops(stats, 'kana'))
    expect(kana[0].jp).toBeFalsy()
    expect(kana.slice(1).every(m => m.jp)).toBe(true)
    expect(lineMarks(lineStops(stats, 'vocab')).map(m => Boolean(m.jp)))
      .toEqual([false, false, false, false, false, false])
  })
})

describe('stopsAround', () => {
  it('stands at the novice stop with the first stop ahead on a line nobody has ridden', () => {
    const around = stopsAround(lineStops(null, 'kanji'))
    expect(around.prev).toBeNull()
    expect(around.here.label).toBe('Novice')
    expect(around.next.label).toBe('N5')
    expect(around.leg).toBe(0)
  })

  it('stands at the last level FINISHED, with the leg being ridden as the fill', () => {
    // The fixture has N5 at 0.8: four fifths of N5 is not N5, so the
    // plate still says Novice with N5 ahead and the stripe four fifths in.
    const stops = lineStops(stats, 'vocab')
    expect(stopsAround(stops).here.label).toBe('Novice')
    expect(stopsAround(stops).leg).toBeCloseTo(0.8)
    const done = stops.map((s, i) => ({ ...s, score: i === 0 ? 1 : i === 1 ? 0.3 : 0 }))
    const around = stopsAround(done)
    expect(around.prev.label).toBe('Novice')
    expect(around.here.label).toBe('N5')
    expect(around.next.label).toBe('N4')
    expect(around.leg).toBeCloseTo(0.3)
  })

  it('has nothing ahead at the terminus, and the stripe is the whole line', () => {
    const stops = lineStops(null, 'kana').map(s => ({ ...s, score: 1 }))
    const around = stopsAround(stops)
    expect(around.here.label).toBe('キャ')
    expect(around.next).toBeNull()
    expect(around.leg).toBe(1)
  })
})

describe('how far into one level the learner is (plan 370)', () => {
  const lv = (learned, total) => ({ learned, total })
  const items = { items: {
    vocab: { N5: lv(108, 730), N4: lv(0, 663) },
    kanji: { N5: lv(33, 103) },
    grammar: { N5: lv(13, 103) },
    kana: { hiragana_basic: lv(46, 46) },
  } }

  it('adds the three lines of that level up, floored, the kana left out', () => {
    expect(levelShare(items, 'N5')).toBe(Math.floor(((108 + 33 + 13) / (730 + 103 + 103)) * 100))
    expect(levelShare(items, 'N4')).toBe(0)
  })

  it('is nothing with no level, and before anything has arrived', () => {
    expect(levelShare(items, null)).toBeNull()
    expect(levelShare({ items: {} }, 'N5')).toBeNull()
  })
})
