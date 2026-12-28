import { describe, it, expect } from 'vitest'
import {
  clearFrom, daysLeft, dealFrom, dressCard, gateFrom, lanesOn, openPack, sectionFrom, staleIn, statsFrom, takeAnswer,
  wantedCards,
} from './pack'

// ── 離線 — a day dealt from the pack (plan 369) ──────────────────────
const DAY = 86_400_000
const T0 = Date.UTC(2026, 11, 28, 8)
const VOCAB = 's~vocab~N5~vocab.flashcard.f2b'
const KANJI = 's~kanji~N5~kanji.flashcard.f2b'
const RULES = 's~grammar~N5~grammar.ladder'
const BONUS = 's~vocab~N5~vocab.quiz.f2b'
const modeOf = lane => lane.split('~')[3]
const lane = (id, main = true) => ({ id, kind: 'section', source: id.split('~')[1], deck: 'N5', mode: modeOf(id), main })

// A row met long ago: interval 5 days, answered ten times.
const MET = [5, 5, 5, 3, 0, 0, 0, 10, 9, 4]
const LEARNING = [5, 0.5, 0, 0, 1, 1, 1, 4, 2, 1]
const row = (id, due, over = {}) => ({ id, mode: modeOf(over.lane ?? VOCAB), lane: VOCAB, due: new Date(due).toISOString(), s: MET, ...over })
const fresh = (id, l = VOCAB) => ({ id, mode: modeOf(l), lane: l })

const clears = Object.fromEntries([...Array(40).keys()].map(n => [String(n + 1), {
  streak: n + 1, bonus: 25 + 5 * (n + 1), jackpot: n + 1 === 7 ? 250 : 0, milestone: n + 1 === 7 ? 7 : null,
  tier: n + 1 === 7 ? 'week' : 'day', next_milestone: 7, next_jackpot: 250, next_rest: 7, earns_rest: n + 1 === 7,
}]))

function index(over = {}) {
  const day = n => new Date(T0 + n * DAY).toISOString().slice(0, 10)
  return {
    issued_at: new Date(T0).toISOString(), rev: '1', more: 0,
    rows: [row('a', T0 - DAY), row('b', T0 - 2 * DAY), row('c', T0 + DAY)],
    days: [...Array(7).keys()].map(n => ({ day: day(n), fresh: [fresh(`n${n}`), fresh(`k${n}`, KANJI)] })),
    lanes: Object.fromEntries([lane(VOCAB), lane(KANJI), lane(RULES), lane(BONUS, false)].map(l => [l.id, l])),
    cap: null, spent: 0, cleared: false, xp: 1000,
    pace: { target: 2, newToday: 0, remaining: 2, rush: 0 }, reviewed: { total: 0, by_line: {} },
    streak: { today: 5, current: 4, longest: 9, held: 1, held_max: 2, clears },
    week: [...Array(30).keys()].map(n => ({ day: day(n - 29), state: n === 29 ? 'today' : n > 24 ? 'studied' : 'missed' })),
    ...over,
  }
}
const open = over => openPack(index(over))
const give = (pack, id, at, { lane: l = VOCAB, quality = 5 } = {}) => takeAnswer(pack, { id, mode: modeOf(l), quality, at })
const ids = ({ picked }) => picked.map(c => c.id)

describe('the day', () => {
  it('holds what is due, the oldest first, and the day’s new cards after, a line at a time', () => {
    const pack = open()
    expect(ids(dealFrom(pack, T0))).toEqual(['b', 'k0', 'a', 'n0'])
    expect(gateFrom(pack, T0)).toMatchObject({
      total: 4, main_total: 4, by_source: { vocab: 3, kanji: 1 }, day_clear: { done: false, preview: { streak: 5, bonus: 50 } },
      lanes: [{ id: VOCAB, new: 1, due: 2 }, { id: KANJI, new: 1, due: 0 }],
    })
  })

  it('leaves out an answered card, and brings a missed one back in its minutes', () => {
    const pack = open()
    give(pack, 'a', T0)
    give(pack, 'b', T0 + 1000, { quality: 0 })
    expect(ids(dealFrom(pack, T0 + 2000))).toEqual(['n0', 'k0'])
    expect(ids(dealFrom(pack, T0 + DAY / 24))).toContain('b')
    expect(staleIn(pack, T0 + 2000, [{ card_id: 'a', mode: modeOf(VOCAB) }, { card_id: 'n0', mode: modeOf(VOCAB) }]))
      .toEqual([{ card_id: 'a', mode: modeOf(VOCAB) }])
  })

  it('has a new day’s own new cards, and owes none of a day missed', () => {
    const pack = open()
    give(pack, 'n0', T0)
    // The next day: its two, the first of what was never met.
    expect([...lanesOn(pack, T0 + DAY).lanes.values()].flat().filter(c => c.isNew).map(c => c.id).sort()).toEqual(['k0', 'n1'])
    expect(gateFrom(pack, T0).pace).toMatchObject({ newToday: 1, remaining: 1 })
    expect(daysLeft(pack, T0 + 2 * DAY)).toBe(5)
    expect(daysLeft(pack, T0 + 30 * DAY)).toBe(0)
  })

  it('counts and deals only the cards whose contents are here', () => {
    const pack = open()
    const ready = key => !key.startsWith('b|') && !key.startsWith('n0|')
    expect(lanesOn(pack, T0, { ready }).missing).toBe(2)
    expect(ids(dealFrom(pack, T0, { ready }))).toEqual(['a', 'k0'])
    expect(gateFrom(pack, T0, { ready }).total).toBe(2)
  })

  it('keeps the lines and the numbers the learner boarded, what they answered left out', () => {
    const pack = open()
    expect(ids(dealFrom(pack, T0, { lanes: new Set([KANJI]) }))).toEqual(['k0'])
    expect(dealFrom(pack, T0, { quota: new Map([[VOCAB, 2]]) })).toMatchObject({ beyond: 0, picked: [{ id: 'b' }, { id: 'a' }] })
    expect(dealFrom(pack, T0, { count: 1, exclude: new Set([`b|${modeOf(VOCAB)}`]) })).toMatchObject({ beyond: 2, picked: [{ id: 'a' }] })
    expect(ids(dealFrom(pack, T0, { only: 'a' }))).toEqual(['a'])
  })

  it('cuts the reviews to a ceiling’s share, the ones still being learned first', () => {
    const rows = [row('old', T0 - 9 * DAY), row('young', T0 - DAY), row('step', T0 - 1000, { s: LEARNING })]
    const pack = open({ rows, cap: 2, spent: 0 })
    expect(ids(dealFrom(pack, T0, { lanes: new Set([VOCAB]) }))).toEqual(['young', 'step', 'n0'])
    expect(gateFrom(pack, T0).review.held).toBe(1)
    // Two done, the ceiling is reached: the third waits for tomorrow.
    give(pack, 'young', T0)
    give(pack, 'step', T0 + 1)
    expect(ids(dealFrom(pack, T0 + 2, { lanes: new Set([VOCAB]) }))).toEqual(['n0'])
    // A run past the day takes everything due, and nothing new.
    expect(ids(dealFrom(pack, T0 + 2, { extra: true }))).toEqual(['old'])
  })

  it('opens a rule after three other cards', () => {
    const pack = open({
      rows: [...'abcde'].map((id, n) => row(id, T0 - DAY + n)),
      days: [{ day: '2026-12-28', fresh: [fresh('r1', RULES), fresh('r2', RULES)] }],
    })
    expect(ids(dealFrom(pack, T0))).toEqual(['a', 'b', 'c', 'r1', 'd', 'e', 'r2'])
  })
})

describe('a section’s run', () => {
  const vocab = { source: 'vocab', deck: 'N5', mode: modeOf(VOCAB) }
  it('is what its deck is owed, then the coming days’ new cards, held to the pace', () => {
    const pack = open()
    expect(sectionFrom(pack, T0, vocab)).toMatchObject({ pace: { remaining: 2 }, picked: [{ id: 'b' }, { id: 'a' }, { id: 'n0' }, { id: 'n1' }] })
    // One in the queue already spends its place.
    expect(ids(sectionFrom(pack, T0, { ...vocab, exclude: new Set(['b', 'n0']) }))).toEqual(['a', 'n1'])
    for (const id of ['a', 'b', 'n0', 'n1']) give(pack, id, T0)
    expect(sectionFrom(pack, T0 + 1, vocab)).toMatchObject({ pace: { remaining: 0 }, picked: [] })
    expect(ids(sectionFrom(pack, T0 + 1, { ...vocab, beyond: true, count: 3 }))).toEqual(['n2', 'n3', 'n4'])
  })
  it('is not one the coming days hold nothing of', () => {
    expect(sectionFrom(open(), T0, { ...vocab, deck: 'N4' })).toBeNull()
    expect(sectionFrom(open(), T0, { ...vocab, mode: 'vocab.word_reading' })).toBeNull()
  })
  it('leaves the figures of the lines where the answers took them', () => {
    const last = {
      vocab: { N5: { [modeOf(VOCAB)]: { total: 730, new: 700, learning: 30, due_now: 9 } }, N4: {} },
      items: { vocab: { N5: { total: 730, started: 30 } } },
    }
    const pack = open()
    give(pack, 'n0', T0 - 5000)   // counted by the answer kept after it
    give(pack, 'n1', T0)
    give(pack, 'a', T0)
    const now = statsFrom(pack, T0 + 1000, last, T0 - 1000)
    expect(now.vocab.N5[modeOf(VOCAB)]).toEqual({ total: 730, new: 699, learning: 31, due_now: 1 })
    expect(now.items.vocab.N5.started).toBe(31)
    expect(last.items.vocab.N5.started).toBe(30)
  })
})

describe('a card', () => {
  it('says where it stands and where each answer takes it', () => {
    const pack = open()
    const card = dressCard(pack, T0, { id: 'n0', mode: modeOf(VOCAB) }, { card_id: 'n0', tutorial: true, glyph_tour: {} })
    expect(card).toMatchObject({ stage: 'new', tutorial: true, glyph_tour: {} })
    expect(card.review_preview['5']).toMatchObject({ stage_up: 'learning', xp_earned: 20 })
    give(pack, 'n0', T0, { quality: 1 })
    const again = dressCard(pack, T0 + 1000, { id: 'n0', mode: modeOf(VOCAB) }, { card_id: 'n0', tutorial: true, glyph_tour: {} })
    expect(again).toMatchObject({ stage: 'learning', tutorial: false })
    expect(again.glyph_tour).toBeUndefined()
  })

  it('on the ladder asks the exercise of the step it is at', () => {
    const pack = open({ days: [{ day: '2026-12-28', fresh: [fresh('r', RULES)] }] })
    const kept = {
      card_id: 'r', lesson: 'L', lane: 'here', step: { step: 0 }, exercise: 'grammar.contrast',
      steps: { 0: { exercise: 'grammar.contrast' }, 1: { card_id: 'r', exercise: 'grammar.contrast', asked: 'second' } },
    }
    const at = { id: 'r', mode: 'grammar.ladder' }
    expect(dressCard(pack, T0, at, kept)).toMatchObject({ step: { step: 0 }, lesson: 'L' })
    give(pack, 'r', T0, { lane: RULES })
    const next = dressCard(pack, T0 + DAY, at, kept)
    expect(next).toMatchObject({ step: { step: 1 }, asked: 'second', lesson: 'L', lane: 'here', tutorial: false })
    expect(next.steps).toBeUndefined()
    expect(next.review_preview['5']).toMatchObject({ passed: true })
  })
})

describe('the day’s end', () => {
  const all = (pack, at) => [...lanesOn(pack, at).lanes.values()].flat().forEach(c => give(pack, c.id, at, { lane: c.lane }))

  it('is refused while a main card is left, and paid once on the streak it reaches', () => {
    const pack = open()
    expect(clearFrom(pack, T0)).toMatchObject({ cleared: false, remaining: 4 })
    all(pack, T0)
    const before = pack.answers.reduce((n, a) => n + a.xp, 1000)
    const paid = clearFrom(pack, T0 + 1000)
    expect(paid).toMatchObject({ cleared: true, already: false, streak: 5, bonus: 50, day: '2026-12-28', longest: 9, rest: { held: 1, earned: false } })
    expect(paid.level).toMatchObject({ level: paid.xp.new_level })
    expect(paid.week.map(d => d.state).slice(-2)).toEqual(['studied', 'studied'])
    expect(paid.month).toBeNull()
    expect(clearFrom(pack, T0 + 2000)).toMatchObject({ cleared: true, already: true, bonus: 50, xp: { xp_earned: 0 } })
    expect(gateFrom(pack, T0 + 2000)).toMatchObject({
      total: 0, day_clear: { done: true, preview: { streak: 5, bonus: 50 } }, reviewed: { total: 4, by_line: { vocab: 3, kanji: 1 } },
    })
    expect(before).toBeGreaterThan(1000)
  })

  it('does not wait for a mode added beside the main one', () => {
    const pack = open({ rows: [row('q', T0 - 1, { lane: BONUS, mode: modeOf(BONUS) })], days: [{ day: '2026-12-28', fresh: [] }] })
    expect(gateFrom(pack, T0)).toMatchObject({ total: 1, main_total: 0 })
    give(pack, 'x', T0)   // a card of a section's run: the day is studied
    expect(clearFrom(pack, T0).cleared).toBe(true)
  })

  it('is not said of a day whose cards are not all here', () => {
    const pack = open()
    const ready = key => !key.startsWith('b|')
    for (const id of ['a', 'n0']) give(pack, id, T0)
    give(pack, 'k0', T0, { lane: KANJI })
    expect(clearFrom(pack, T0, { ready })).toMatchObject({ cleared: false, remaining: 1 })
  })

  it('walks the streak over the days, a rest ticket for a day missed, and breaks it past them', () => {
    const pack = open()
    all(pack, T0)
    all(pack, T0 + DAY)
    expect(clearFrom(pack, T0 + DAY)).toMatchObject({ streak: 6 })
    // A day missed takes the ticket held; the day after counts on.
    all(pack, T0 + 3 * DAY)
    const seventh = clearFrom(pack, T0 + 3 * DAY)
    expect(seventh).toMatchObject({ streak: 7, milestone: 7, jackpot: 250, rest: { held: 1, earned: true } })
    expect(seventh.week.map(d => d.state).slice(-4)).toEqual(['studied', 'studied', 'rest', 'studied'])
    // Two missed with one held: none is spent, and it starts again.
    const broken = open()
    all(broken, T0)
    all(broken, T0 + 3 * DAY)
    expect(clearFrom(broken, T0 + 3 * DAY)).toMatchObject({ streak: 1, rest: { held: 1 } })
  })

  it('is done already where the server cleared it before the pack was made', () => {
    const pack = open({ rows: [], cleared: true, reviewed: { total: 3, by_line: { vocab: 3 } }, days: [{ day: '2026-12-28', fresh: [] }], streak: { ...index().streak, current: 5 } })
    expect(gateFrom(pack, T0)).toMatchObject({ day_clear: { done: true }, reviewed: { total: 3 } })
    expect(clearFrom(pack, T0)).toMatchObject({ cleared: true, already: true, streak: 5 })
  })
})

describe('what is asked for first', () => {
  it('is the nearest day’s cards', () => {
    const order = wantedCards(open()).map(c => c.id)
    expect(order.slice(0, 4).sort()).toEqual(['a', 'b', 'k0', 'n0'])
    expect(order.indexOf('c')).toBeLessThan(order.indexOf('n2'))
  })
  it('and a card assumed known then missed spends a new card’s place', () => {
    const known = [5, 30, 30, 3, 0, 0, 0, 1, 1, 4]
    const pack = open({ rows: [row('a', T0 - DAY, { s: known })] })
    give(pack, 'a', T0, { quality: 1 })
    expect(gateFrom(pack, T0).pace.newToday).toBe(1)
  })
})
