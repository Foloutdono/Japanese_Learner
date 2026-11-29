import { describe, it, expect } from 'vitest'
import {
  aheadInstants, aheadQuery, laneLine, localMidnight, minutesFor, planNudges, whenLabel, widgetPayload,
  NUDGE_IDS, TRAIN_ACTIONS,
} from './ahead'
import en from '../locales/en/index.js'

// ── 発車案内 — the day ahead (plan 156) ────────────────────────
// What the notifications and the widget say is decided here, from the
// answer of GET /api/today/ahead. The rules: one a day at most, none on
// a day with nothing due, none today once the learner has ridden, and
// every figure the gate's own.

const t = en
const kanaSetLabel = (_t, deck) => `set:${deck}`
// A Sunday, 10:00 on the device's clock.
const NOW = new Date(2026, 8, 27, 10, 0)
const at = (day, h = 19, m = 0) => new Date(2026, 8, 27 + day, h, m)

const lane = (source, deck, count, extra = {}) => ({ kind: 'section', source, deck, mode: 'm', count, new: 0, ...extra })

function ahead(points, over = {}) {
  return { points, seconds_per_review: 10, rode_today: false, words: [], ...over }
}

describe('aheadInstants', () => {
  it('names the hour on each of the next seven days, today while it is ahead', () => {
    const got = aheadInstants({ hour: 19, minute: 0 }, NOW)
    expect(got).toHaveLength(7)
    expect(got[0]).toEqual(at(0))
    expect(got[6]).toEqual(at(6))
  })
  it('starts tomorrow once today’s hour has passed', () => {
    const got = aheadInstants({ hour: 7, minute: 30 }, NOW)
    expect(got).toHaveLength(7)
    expect(got[0]).toEqual(at(1, 7, 30))
  })
  it('skips an hour a minute away', () => {
    expect(aheadInstants({ hour: 10, minute: 0 }, new Date(2026, 8, 27, 9, 59, 30))[0]).toEqual(at(1, 10))
  })
})

describe('aheadQuery', () => {
  it('sends the instants and the device’s midnight as instants', () => {
    const q = new URLSearchParams(aheadQuery([at(0), at(1)], NOW, 'fr').split('?')[1])
    expect(q.get('at').split(',')).toEqual([at(0).toISOString(), at(1).toISOString()])
    expect(q.get('since')).toBe(localMidnight(NOW).toISOString())
    expect(q.get('lang')).toBe('fr')
  })
})

describe('minutesFor', () => {
  it('rounds to the minute, never below one, and says nothing without a pace', () => {
    expect(minutesFor(42, 10)).toBe(7)
    expect(minutesFor(2, 10)).toBe(1)
    expect(minutesFor(42, null)).toBeNull()
    expect(minutesFor(0, 10)).toBeNull()
  })
})

describe('laneLine', () => {
  it('names a line and level, a kana set, or the deck', () => {
    expect(laneLine(lane('vocab', 'N5', 3), t, kanaSetLabel)).toBe('Vocabulary N5')
    expect(laneLine(lane('kana', 'hiragana_basic', 3), t, kanaSetLabel)).toBe('set:hiragana_basic')
    expect(laneLine({ kind: 'personal', deck_name: 'Anime', count: 2 }, t, kanaSetLabel)).toBe('Anime')
  })
})

describe('planNudges', () => {
  const plan = (a, platform = 'android', now = NOW) =>
    planNudges({ ahead: a, time: '19:00', t, kanaSetLabel, now, platform })

  it('writes the train’s count, its minutes and its new cards', () => {
    const [n] = plan(ahead([{ at: at(0).toISOString(), total: 42, new: 3, lanes: [lane('vocab', 'N5', 30), lane('kanji', 'N5', 12)] }]))
    expect(n.id).toBe(NUDGE_IDS[0])
    expect(n.at).toEqual(at(0))
    expect(n.title).toBe('19:00 · 42 cards')
    expect(n.body).toBe('About 7 min · 3 new')
    expect(n.lines).toEqual(['Vocabulary N5 · 30', 'Kanji N5 · 12'])
    expect(n.extra).toEqual({ to: '/today' })
  })

  it('carries Depart on the day’s train (plan 293)', () => {
    const [n] = plan(ahead([{ at: at(0).toISOString(), total: 4, new: 0, lanes: [] }]))
    expect(n.actionType).toBe(TRAIN_ACTIONS)
  })

  it('lists five lanes on Android and three on iOS, so nothing is cut on the lock screen', () => {
    const lanes = ['vocab', 'kanji', 'grammar', 'kana', 'vocab'].map((s, i) => lane(s, `N${5 - i}`, 9 - i))
    const a = ahead([{ at: at(0).toISOString(), total: 35, new: 0, lanes }])
    expect(plan(a, 'android')[0].lines).toHaveLength(5)
    const [ios] = plan(a, 'ios')
    expect(ios.lines).toHaveLength(3)
    expect(ios.body.split('\n')).toHaveLength(4)
  })

  it('puts the lanes under the body on iOS, in the expanded list on Android', () => {
    const a = ahead([{ at: at(0).toISOString(), total: 5, new: 0, lanes: [lane('vocab', 'N5', 5)] }])
    expect(plan(a, 'ios')[0].body).toBe('About a minute\nVocabulary N5 · 5')
    expect(plan(a, 'android')[0].body).toBe('About a minute')
  })

  it('sends nothing on a day with nothing due', () => {
    const got = plan(ahead([
      { at: at(0).toISOString(), total: 0, new: 0, lanes: [] },
      { at: at(1).toISOString(), total: 4, new: 0, lanes: [] },
    ]))
    expect(got.map(n => n.at)).toEqual([at(1)])
    // Ids are handed out in order, so a skipped day leaves no hole.
    expect(got[0].id).toBe(NUDGE_IDS[0])
  })

  it('stays silent today once the learner has ridden, and not tomorrow', () => {
    const got = plan(ahead([
      { at: at(0).toISOString(), total: 12, new: 0, lanes: [] },
      { at: at(1).toISOString(), total: 30, new: 0, lanes: [] },
    ], { rode_today: true }))
    expect(got.map(n => n.at)).toEqual([at(1)])
  })

  it('falls back to the gate’s words before there is a pace', () => {
    const [n] = plan(ahead([{ at: at(1).toISOString(), total: 8, new: 0, lanes: [] }], { seconds_per_review: null }))
    expect(n.body).toBe(t.brdNotifText)
  })

  it('invites back instead of counting a backlog the gate will offer the paces for (plan 217)', () => {
    const [n] = plan(ahead([{ at: at(1).toISOString(), total: 412, new: 0, comeback: true, lanes: [lane('vocab', 'N5', 412)] }]))
    expect(n.title).toBe('Your 19:00 train · ease back in?')
    expect(n.body).toBe(t.nudgeComebackBody)
    expect(n.title).not.toContain('412')
    expect(n.lines).toEqual([])
    expect(n.extra).toEqual({ to: '/today' })
    // Its door is the gate's paces: no Depart past them.
    expect(n.actionType).toBeUndefined()
  })

  it('never schedules one that would fire while the app is open', () => {
    const now = new Date(2026, 8, 27, 18, 59, 30)
    expect(plan(ahead([{ at: at(0).toISOString(), total: 8, new: 0, lanes: [] }]), 'android', now)).toEqual([])
  })
})

describe('widgetPayload', () => {
  const today = { total: 24, seconds_per_review: 10, lanes: [
    { kind: 'section', source: 'vocab', due: 18, new: 2, main: true },
    { kind: 'section', source: 'kanji', due: 4, new: 0, main: true },
    { kind: 'section', source: 'grammar', due: 0, new: 0, main: true },
  ] }
  const a = ahead([
    { at: at(1).toISOString(), total: 40, new: 5, lanes: [lane('vocab', 'N5', 40, { new: 5, main: true })] },
    { at: at(2).toISOString(), total: 61, new: 5, lanes: [lane('vocab', 'N5', 61, { new: 5, main: true })] },
  ], { words: [{ jp: '山', reading: 'やま', meaning: 'mountain', source: 'vocab' }] })

  it('counts now from the gate, then each day ahead from its midnight', () => {
    const w = widgetPayload({ today, ahead: a, t, now: NOW })
    expect(w.points).toEqual([
      { from: NOW.getTime(), total: 24, unit: 'cards', minutes: '4 min', meta: '4 min · 2 new' },
      { from: localMidnight(at(1)).getTime(), total: 40, unit: 'cards', minutes: '7 min', meta: '7 min · 5 new' },
      { from: localMidnight(at(2)).getTime(), total: 61, unit: 'cards', minutes: '10 min', meta: '10 min · 5 new' },
    ])
  })

  it('heads the board with the learner’s hour, and with nothing that is not a clock (plan 293)', () => {
    expect(widgetPayload({ today, ahead: a, t, now: NOW, time: '07:30' }).hour).toBe('07:30')
    expect(widgetPayload({ today, ahead: a, t, now: NOW, time: null }).hour).toBe('')
    expect(widgetPayload({ today, ahead: a, t, now: NOW, time: 'soon' }).hour).toBe('')
  })

  it('leaves the new cards out of the line under the count when there are none', () => {
    const quiet = { ...today, lanes: today.lanes.map(l => ({ ...l, new: 0 })) }
    expect(widgetPayload({ today: quiet, ahead: null, t, now: NOW }).points[0].meta).toBe('4 min')
  })

  it('carries the stripe’s lanes, the words and every label, in the learner’s language', () => {
    const w = widgetPayload({ today, ahead: a, t, now: NOW })
    expect(w.lanes).toEqual([{ line: 'vocab', n: 20 }, { line: 'kanji', n: 4 }])
    expect(w.words).toEqual([{ jp: '山', reading: 'やま', meaning: 'mountain' }])
    expect(w.labels).toEqual({ title: t.widgetTitle, clear: t.widgetClear, depart: t.depart })
  })

  it('draws the stripe a bar a line, in the lines’ order, never a bar a lane', () => {
    // The backend's order interleaves the lines; a line rides at several
    // levels and in several modes. The board showed a dozen bars, the
    // same pigment again and again, a lane of one card a dot.
    const busy = { total: 261, seconds_per_review: 10, lanes: [
      { kind: 'section', source: 'kanji', deck: 'N5', due: 40, new: 0, main: true },
      { kind: 'section', source: 'vocab', deck: 'N5', due: 60, new: 5, main: true },
      { kind: 'section', source: 'kana', deck: 'hiragana', due: 2, new: 0, main: true },
      { kind: 'section', source: 'kanji', deck: 'N4', due: 30, new: 1, main: true },
      { kind: 'personal', source: 'personal', deck_name: 'Mine', due: 3, new: 0, main: true },
      { kind: 'section', source: 'vocab', deck: 'N4', due: 90, new: 10, main: true },
      { kind: 'section', source: 'grammar', deck: 'N5', due: 0, new: 0, main: true },
      { kind: 'section', source: 'kanji', deck: 'N3', due: 1, new: 0, main: true },
      { kind: 'section', source: 'grammar', deck: 'N4', due: 12, new: 2, main: true },
      { kind: 'section', source: 'kana', deck: 'katakana', due: 5, new: 0, main: true },
    ] }
    expect(widgetPayload({ today: busy, ahead: null, t, now: NOW }).lanes).toEqual([
      { line: 'kana', n: 7 },
      { line: 'vocab', n: 165 },
      { line: 'kanji', n: 72 },
      { line: 'grammar', n: 14 },
      { line: 'personal', n: 3 },
    ])
  })

  // Plan 339: the board counts what its Depart boards, the main cards.
  describe('the main cards (plan 340)', () => {
    const mixed = { total: 33, seconds_per_review: 10, lanes: [
      { kind: 'section', source: 'vocab', due: 18, new: 2, main: true },
      { kind: 'section', source: 'vocab', due: 6, new: 0, main: false },
      { kind: 'section', source: 'kanji', due: 4, new: 1, main: true },
      { kind: 'section', source: 'kana', due: 2, new: 0, main: false },
    ] }
    const days = ahead([{
      at: at(1).toISOString(), total: 50, new: 6,
      lanes: [lane('vocab', 'N5', 30, { new: 4, main: true }), lane('kanji', 'N5', 12, { new: 0, main: false }), lane('kana', 'hiragana', 8, { new: 2, main: false })],
    }])

    it('counts them alone by default, now and for each day ahead', () => {
      const w = widgetPayload({ today: mixed, ahead: days, t, now: NOW })
      expect(w.points[0]).toMatchObject({ total: 25, meta: '4 min · 3 new' })
      expect(w.points[1]).toMatchObject({ total: 30, meta: '5 min · 4 new' })
    })

    it('stripes the main lines alone', () => {
      expect(widgetPayload({ today: mixed, ahead: null, t, now: NOW }).lanes)
        .toEqual([{ line: 'vocab', n: 20 }, { line: 'kanji', n: 5 }])
    })

    it('is every mode, as the gate\u2019s switch gives, when asked', () => {
      const w = widgetPayload({ today: mixed, ahead: days, t, now: NOW, main: false })
      expect(w.points[0]).toMatchObject({ total: 33 })
      expect(w.points[1]).toMatchObject({ total: 50 })
      expect(w.lanes.map(l => l.n)).toEqual([2, 26, 5])
    })

    it('reads a lane without the server\u2019s flag as the app always has: its recognition card', () => {
      const plain = { total: 9, lanes: [
        { kind: 'section', source: 'vocab', mode: 'vocab.flashcard.f2b', due: 5, new: 0 },
        { kind: 'section', source: 'vocab', mode: 'vocab.word_reading', due: 4, new: 0 },
      ] }
      expect(widgetPayload({ today: plain, ahead: null, t, now: NOW }).points[0].total).toBe(5)
    })

    it('is clear when no main lane holds a card, though others do', () => {
      const other = { total: 4, lanes: [{ kind: 'section', source: 'kanji', due: 4, new: 0, main: false }] }
      const w = widgetPayload({ today: other, ahead: null, t, now: NOW })
      expect(w.points[0].total).toBe(0)
      expect(w.lanes).toEqual([])
    })

    it('keeps an older server\u2019s whole figure where it sends no lanes', () => {
      const old = ahead([{ at: at(1).toISOString(), total: 40, new: 5 }])
      expect(widgetPayload({ today: null, ahead: old, t, now: NOW }).points[1].total).toBe(40)
    })
  })

  it('still counts when the plan could not be fetched', () => {
    const w = widgetPayload({ today, ahead: null, t, now: NOW })
    expect(w.points).toEqual([{ from: NOW.getTime(), total: 24, unit: 'cards', minutes: '4 min', meta: '4 min · 2 new' }])
    expect(w.words).toEqual([])
  })
})

describe('whenLabel', () => {
  it('says today, tomorrow, then the day of the week', () => {
    expect(whenLabel(at(0), NOW, t, 'en')).toBe('Today')
    expect(whenLabel(at(1, 7, 30), NOW, t, 'en')).toBe('Tomorrow')
    // 29 September 2026 is a Tuesday.
    expect(whenLabel(at(2), NOW, t, 'en')).toBe('Tuesday')
    expect(whenLabel(at(2), NOW, t, 'fr')).toBe('Mardi')
  })
})
