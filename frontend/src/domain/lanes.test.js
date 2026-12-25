import { describe, it, expect } from 'vitest'
import { splitTake, parseQuota, quotaParam, runPathFor, laneCount, isMainLane, mainRunPath, withNewCards } from './lanes'

// ── 区間 — the run's length dealt as the queue deals (plan 135) ──
// backend study/daily_queue.interleave takes one card from each lane in
// turn, in the queue's order; the gate prints each lane's share of a
// shorter run, so the split has to be the same deal.

const lane = (id, due, fresh = 0) => ({ id, due, new: fresh })
const QUEUE = [lane('a', 5), lane('b', 1), lane('c', 3, 1)]

describe('splitTake', () => {
  it('deals round-robin in the queue\'s order, a short lane dropping out', () => {
    expect(Object.fromEntries(splitTake(QUEUE, 6))).toEqual({ a: 3, b: 1, c: 2 })
    expect(Object.fromEntries(splitTake(QUEUE, 2))).toEqual({ a: 1, b: 1, c: 0 })
  })

  it('counts new cards into a lane, as the run serves them', () => {
    expect(laneCount(QUEUE[2])).toBe(4)
    expect(Object.fromEntries(splitTake(QUEUE, 9))).toEqual({ a: 4, b: 1, c: 4 })
  })

  it('gives every lane whole with no length, or one past the total', () => {
    const whole = { a: 5, b: 1, c: 4 }
    expect(Object.fromEntries(splitTake(QUEUE, null))).toEqual(whole)
    expect(Object.fromEntries(splitTake(QUEUE, 50))).toEqual(whole)
  })
})

describe('the quota in the run\'s URL', () => {
  it('round-trips, lanes at zero left out, ids with colons elsewhere kept whole', () => {
    const q = new Map([['s~kanji~N5~kanji.flashcard.f2b', 3], ['p~7~vocab.flashcard.f2b', 0], ['b', 2]])
    const raw = quotaParam(q)
    expect(raw).toBe('b:2,s~kanji~N5~kanji.flashcard.f2b:3')
    expect(Object.fromEntries(parseQuota(raw))).toEqual({ b: 2, 's~kanji~N5~kanji.flashcard.f2b': 3 })
    expect(parseQuota('junk,:4,x:y').size).toBe(0)
  })

  it('carries a quota only when the length cuts the choice', () => {
    expect(runPathFor(QUEUE, new Set(), null)).toBe('/today/run')
    expect(runPathFor(QUEUE, new Set(), 50)).toBe('/today/run')
    expect(runPathFor(QUEUE, new Set(), 2)).toBe(`/today/run?quota=${encodeURIComponent('a:1,b:1')}`)
    // Dealt over the lanes still on.
    expect(runPathFor(QUEUE, new Set(['a']), 2)).toBe(`/today/run?quota=${encodeURIComponent('b:1,c:1')}`)
  })
})

// ── 主 — a line's main flashcard, the one the gate can board alone ──
describe('isMainLane', () => {
  it('is the recognition flashcard of every line, a deck\'s included', () => {
    for (const mode of ['kana.flashcard.f2b', 'vocab.flashcard.f2b', 'kanji.flashcard.f2b', 'grammar.flashcard.f2b', 'standard.flashcard.f2b']) {
      expect(isMainLane({ mode })).toBe(true)
    }
  })
  it('is none of the other modes', () => {
    for (const mode of ['vocab.flashcard.b2f', 'vocab.word_reading', 'kanji.readings', 'kanji.write_kanji', 'kana.write_romaji', 'grammar.fill_in', 'grammar.contrast']) {
      expect(isMainLane({ mode })).toBe(false)
    }
    expect(isMainLane({})).toBe(false)
    expect(isMainLane(null)).toBe(false)
  })
  // Plan 273: the learner chooses a line's main mode and adds others
  // beside it, and the server says which lanes ride in them.
  it('is what the server says when it says it', () => {
    expect(isMainLane({ mode: 'kanji.write_kanji', main: true })).toBe(true)
    expect(isMainLane({ mode: 'kanji.flashcard.f2b', main: false })).toBe(false)
  })
})

// ── 主 — the run the widget's Depart boards (plan 341) ───────────
describe('mainRunPath', () => {
  const lane = (id, main, due, extra = {}) => ({ id, main, due, new: 0, ...extra })

  it('names the main lanes alone, as the gate boards them with 主 on', () => {
    const lanes = [lane('v', true, 3), lane('w', false, 4), lane('k', true, 2, { new: 1 })]
    expect(mainRunPath(lanes)).toBe(runPathFor(lanes, new Set(['w'])))
    expect(mainRunPath(lanes)).toBe(`/today/run?lanes=${encodeURIComponent('v,k')}`)
  })

  it('is the plain run when every lane is a main one, as the gate\u2019s is', () => {
    expect(mainRunPath([lane('v', true, 3), lane('k', true, 2)])).toBe('/today/run')
  })

  it('leaves a main lane with nothing in it out, and is null when no main lane holds a card', () => {
    expect(mainRunPath([lane('v', true, 3), lane('k', true, 0), lane('w', false, 9)])).toBe(`/today/run?lanes=v`)
    // An empty `lanes` means the whole queue to the run, so no path at all.
    expect(mainRunPath([lane('v', true, 0), lane('w', false, 9)])).toBeNull()
    expect(mainRunPath([])).toBeNull()
    expect(mainRunPath(undefined)).toBeNull()
  })
})

// ── 手札 — the day with its new cards, or without (plan 362) ─────
describe('withNewCards', () => {
  const WORDS = { id: 'w', kind: 'section', source: 'vocab', deck: 'N4', mode: 'vocab.flashcard.f2b', main: true }
  const RULES = { id: 'g', kind: 'section', source: 'grammar', deck: 'N4', mode: 'grammar.ladder', main: true }
  const DRILL = { id: 'd', kind: 'section', source: 'kanji', deck: 'N4', mode: 'kanji.write_kanji', main: false, due: 6, new: 0 }
  // Words back and new, a rule nobody has met: its lane is the new cards'.
  const DAY = {
    lanes: [{ ...WORDS, due: 20, new: 5 }, { ...RULES, due: 0, new: 2 }, DRILL],
    total: 33, main_total: 27,
    new_cards: { count: 7, taken: true, lanes: [{ ...WORDS, new: 5 }, { ...RULES, new: 2 }] },
  }

  it('leaves them out: the reviews alone, and no lane they held alone', () => {
    const out = withNewCards(DAY, false)
    expect(out.lanes.map(l => [l.id, l.due, l.new])).toEqual([['w', 20, 0], ['d', 6, 0]])
    expect([out.total, out.main_total]).toEqual([26, 20])
    expect(out.new_cards).toEqual({ ...DAY.new_cards, taken: false })
    // What the store holds is never written on.
    expect(DAY.lanes).toHaveLength(3)
  })

  it('takes them back: the day as it was, whichever lanes were left', () => {
    const back = withNewCards(withNewCards(DAY, false), true)
    expect([back.total, back.main_total]).toEqual([33, 27])
    expect(Object.fromEntries(back.lanes.map(l => [l.id, laneCount(l)]))).toEqual({ w: 25, g: 2, d: 6 })
    expect(back.lanes.find(l => l.id === 'g')).toMatchObject({ due: 0, new: 2, main: true })
  })

  it('is the day itself where there is nothing to choose, or it is chosen', () => {
    expect(withNewCards(DAY, true)).toBe(DAY)
    const plain = { ...DAY, new_cards: null }
    expect(withNewCards(plain, false)).toBe(plain)
    expect(withNewCards(null, false)).toBe(null)
  })
})
