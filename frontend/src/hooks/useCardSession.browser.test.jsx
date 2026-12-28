import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render } from 'vitest-browser-react'

// ── A saved queue asks before it replays ─────────────────────────
// Every run screen keeps its queue in localStorage and resumed it
// exactly as saved, so a card answered since — in Today, in another
// section holding the same card, on another device, or while a stamp
// held the queue — came straight back out of it, days before it was
// due. `checkCached` is asked first now; these pin what the hook does
// with its answer, and with no answer.

vi.mock('../lib/track', () => ({ track: vi.fn() }))

const { useCardSession, sessionKey } = await import('./useCardSession')
const { park } = await import('../lib/outbox')
const { track } = await import('../lib/track')

const settle = ms => new Promise(r => setTimeout(r, ms))

function deferred() {
  let resolve, reject
  const promise = new Promise((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

const card = (id, mode = 'm') => ({ card_id: id, mode })

// A probe rather than a screen, as in useReviewGates.browser.test.jsx.
// `seen` is every card that was ever on screen, so a test can say a
// stale card was never shown, not merely that it is gone by the end.
let api
let seen
function Probe(props) {
  api = useCardSession(props)
  if (api.current && seen[seen.length - 1] !== api.current.card_id) seen.push(api.current.card_id)
  return <div data-loading={String(api.loading)} />
}

let n = 0
function freshKey() {
  n += 1
  return sessionKey('test', `k${n}`, 'm')
}

function save(key, cards) {
  window.localStorage.setItem(key, JSON.stringify(cards))
}

function saved(key) {
  return JSON.parse(window.localStorage.getItem(key) ?? '[]').map(c => c.card_id)
}

const byMode = c => `${c.card_id}|${c.mode}`

// Never resolves: these tests are about the saved queue, not the refill.
const pendingBatch = () => new Promise(() => {})

beforeEach(() => {
  window.localStorage.clear()
  seen = []
})

describe('useCardSession resuming a saved queue', () => {
  it('plays the saved queue at once when there is nothing to ask', async () => {
    const key = freshKey()
    save(key, [card('a'), card('b')])
    await render(<Probe storageKey={key} fetchBatch={vi.fn(pendingBatch)} mode="m" />)
    expect(api.current?.card_id).toBe('a')
    expect(api.loading).toBe(false)
  })

  it('holds the queue until the check answers, then drops what it named', async () => {
    const key = freshKey()
    save(key, [card('a'), card('b'), card('c')])
    const check = deferred()
    const checkCached = vi.fn(() => check.promise)
    const fetchBatch = vi.fn(pendingBatch)
    await render(<Probe storageKey={key} fetchBatch={fetchBatch} mode="m" checkCached={checkCached} />)

    expect(api.loading, 'held back while the check is out').toBe(true)
    expect(api.current).toBeNull()
    expect(checkCached).toHaveBeenCalledTimes(1)
    expect(checkCached.mock.calls[0][0]).toEqual([
      { card_id: 'a', mode: 'm' }, { card_id: 'b', mode: 'm' }, { card_id: 'c', mode: 'm' },
    ])
    expect(fetchBatch, 'no refill while the saved queue is held back').not.toHaveBeenCalled()

    check.resolve([{ card_id: 'a', mode: 'm' }])
    await vi.waitFor(() => expect(api.current?.card_id).toBe('b'))
    expect(seen, 'the answered card was never on screen').toEqual(['b'])
    expect(api.queueLength).toBe(2)
    expect(saved(key), 'and it is gone from the saved copy too').toEqual(['b', 'c'])
  })

  it('reads the mode as half of a card', async () => {
    // Today's queue can hold 土 as a flashcard and 土 as a writing
    // drill; answering one says nothing about the other.
    const key = freshKey()
    save(key, [card('tsuchi', 'kanji.flashcard.f2b'), card('tsuchi', 'kanji.write_kanji')])
    const checkCached = vi.fn(async () => [{ card_id: 'tsuchi', mode: 'kanji.flashcard.f2b' }])
    await render(<Probe storageKey={key} fetchBatch={vi.fn(pendingBatch)} checkCached={checkCached}
      cardKey={c => `${c.card_id}|${c.mode}`} />)

    await vi.waitFor(() => expect(api.current).not.toBeNull())
    expect(api.current.mode).toBe('kanji.write_kanji')
    expect(api.queueLength).toBe(1)
  })

  it('plays the queue as saved when the check fails', async () => {
    const key = freshKey()
    save(key, [card('a'), card('b')])
    const checkCached = vi.fn(async () => { throw new Error('offline') })
    await render(<Probe storageKey={key} fetchBatch={vi.fn(pendingBatch)} mode="m" checkCached={checkCached} />)

    await vi.waitFor(() => expect(api.current?.card_id).toBe('a'))
    expect(api.queueLength).toBe(2)
  })

  it('refills rather than finishing when every saved card was answered', async () => {
    const key = freshKey()
    save(key, [card('a'), card('b')])
    const checkCached = vi.fn(async () => [card('a'), card('b')])
    const fetchBatch = vi.fn(async () => [card('z')])
    await render(<Probe storageKey={key} fetchBatch={fetchBatch} mode="m" checkCached={checkCached} />)

    await vi.waitFor(() => expect(api.current?.card_id).toBe('z'))
    expect(api.done).toBe(false)
    expect(seen).toEqual(['z'])
  })

  it('stops waiting on a slow check, and trims behind the card on screen when it lands', async () => {
    // A cold backend can take thirty seconds; the saved queue exists so
    // a returning learner is not staring at a spinner for them.
    const key = freshKey()
    save(key, [card('a'), card('b'), card('c')])
    const check = deferred()
    await render(<Probe storageKey={key} fetchBatch={vi.fn(pendingBatch)} mode="m"
      checkCached={() => check.promise} />)

    await settle(2800)
    expect(api.current?.card_id, 'shown as saved once the wait is up').toBe('a')
    expect(api.queueLength).toBe(3)

    // 'a' is on screen and may be mid-answer: advance() pops the head,
    // so dropping it here would pop 'b' in its place.
    check.resolve([card('a'), card('b')])
    await vi.waitFor(() => expect(api.queueLength).toBe(2))
    expect(api.current?.card_id).toBe('a')
    expect(saved(key)).toEqual(['a', 'c'])
  }, 10000)
})

// ── A card just answered is not handed straight back ─────────────
// A review POST is fire-and-forget, so a refill can reach the backend
// before it lands, while the card is still due there. Four of the six
// run screens had no guard, and a learner answering kana every two
// seconds met the same three or four again ten seconds later.
describe('useCardSession and the cards just answered', () => {
  it('keeps them out of the refill whose backend has not seen their reviews', async () => {
    const key = freshKey()
    // A backend that never hears a review: it serves whatever the
    // request does not exclude.
    const pool = ['a', 'b', 'c', 'd', 'e', 'f']
    const fetchBatch = vi.fn(async (count, exclude) => pool.filter(id => !exclude.includes(id)).slice(0, count).map(id => card(id)))
    await render(<Probe storageKey={key} fetchBatch={fetchBatch} batchSize={4} mode="m" />)
    await vi.waitFor(() => expect(api.queueLength).toBe(6))

    api.advance()
    await vi.waitFor(() => expect(api.current?.card_id).toBe('b'))
    api.advance()
    await vi.waitFor(() => expect(fetchBatch.mock.calls.length).toBeGreaterThanOrEqual(3))
    await settle(50)

    const [, exclude, , answered] = fetchBatch.mock.calls.at(-1)
    expect(exclude).toEqual(expect.arrayContaining(['a', 'b']))
    expect([...answered].sort()).toEqual(['a', 'b'])
    expect(api.queueLength, 'nothing handed back').toBe(4)
    expect(saved(key)).toEqual(['c', 'd', 'e', 'f'])
  })

  // An answer that never reached the server waits on the device (plan
  // 365): the server still deals its card, in this run or the next.
  it('keeps out the cards whose answer waits on the device, in their own mode', async () => {
    park('learner', '/api/vocab/review', { card_id: 'a', mode: 'm', quality: 4 })
    park('learner', '/api/vocab/review', { card_id: 'b', mode: 'other', quality: 4 })
    // A backend that hears neither the answer nor the exclusion.
    const fetchBatch = vi.fn(async () => ['a', 'b', 'c'].map(id => card(id)))
    await render(<Probe storageKey={freshKey()} fetchBatch={fetchBatch} batchSize={4} mode="m" />)
    await vi.waitFor(() => expect(api.queueLength).toBe(2))
    expect(fetchBatch.mock.calls[0][1]).toEqual(['a'])
    expect(api.current.card_id).toBe('b')
  })

  it('tells two modes of one card apart in a run of several', async () => {
    park('learner', '/api/today/review', { card_id: 'a', mode: 'm', quality: 4 })
    const fetchBatch = vi.fn(async () => [card('a'), card('a', 'other')])
    await render(<Probe storageKey={freshKey()} fetchBatch={fetchBatch} batchSize={4} cardKey={byMode} />)
    await vi.waitFor(() => expect(api.queueLength).toBe(1))
    expect(fetchBatch.mock.calls[0][1]).toEqual(['a|m'])
    expect(api.current.mode).toBe('other')
  })
})

describe('useCardSession and a queue saved by an older payload', () => {
  it('fetches afresh rather than resuming a queue saved before the forecast', async () => {
    // Plan 126 added `due_in` to every rating's preview; a queue saved
    // under v6 has none, and resumed it drew "—" on every verdict tile.
    const key = freshKey()
    const old = key.replace(/^jp-session:v\d+:/, 'jp-session:v6:')
    expect(old, 'the payload moved past v6').not.toBe(key)
    save(old, [{ ...card('stale'), review_preview: { 4: { xp_earned: 10 } } }])
    const fetchBatch = vi.fn(async () => [{ ...card('fresh'), review_preview: { 4: { xp_earned: 10, due_in: 86400 } } }])
    await render(<Probe storageKey={key} fetchBatch={fetchBatch} mode="m" />)

    await vi.waitFor(() => expect(api.current?.card_id).toBe('fresh'))
    expect(seen, 'the v6 card was never on screen').toEqual(['fresh'])
    expect(api.current.review_preview[4].due_in).toBe(86400)
  })
})

// 足跡 — a run says its level only when the key's segment is one.
describe('useCardSession and the trail', () => {
  beforeEach(() => track.mockClear())

  it('records the level of a run whose key names one', async () => {
    await render(<Probe storageKey={sessionKey('vocab', 'N4', 'm')} fetchBatch={vi.fn(pendingBatch)} mode="m" />)
    // `where` is the door, from the screen the run is on (plan 218);
    // this harness runs on no route the app declared.
    expect(track).toHaveBeenCalledWith('run_start', { kind: 'vocab', mode: 'm', level: 'N4', where: 'other' })
  })

  it('records no level for a theme or a deck, whose segment is a name the learner chose', async () => {
    await render(<Probe storageKey={sessionKey('vocab', 'theme', 'mes-animaux', 'N4', 'm')} fetchBatch={vi.fn(pendingBatch)} mode="m" />)
    await render(<Probe storageKey={sessionKey('deck', 'N5-ma-liste', 'm')} fetchBatch={vi.fn(pendingBatch)} mode="m" />)
    const starts = track.mock.calls.filter(c => c[0] === 'run_start').map(c => c[1])
    expect(starts).toEqual([
      { kind: 'vocab', mode: 'm', level: undefined, where: 'other' },
      { kind: 'deck', mode: 'm', level: undefined, where: 'other' },
    ])
  })
})

// ── 回送 — a card set aside leaves the run (plan 328) ──────────────
describe('useCardSession and a card set aside', () => {
  it('drops the card in every mode it holds, unanswered, and keeps it out of a batch on its way', async () => {
    const { cardSetAside } = await import('../stores/setAside')
    const key = freshKey()
    // A mixed-mode queue, as Today's is (no session mode).
    save(key, [card('a', 'm1'), card('b'), card('a', 'm2'), card('c')])
    const batch = deferred()
    const fetchBatch = vi.fn(() => batch.promise)
    await render(<Probe storageKey={key} fetchBatch={fetchBatch} cardKey={c => `${c.card_id}|${c.mode}`} />)
    expect(api.current?.card_id).toBe('a')

    cardSetAside('a')
    await vi.waitFor(() => expect(api.current?.card_id).toBe('b'))
    expect(saved(key)).toEqual(['b', 'c'])

    // The batch asked for before the card was set aside still names it.
    batch.resolve([card('a', 'm3'), card('d')])
    await vi.waitFor(() => expect(saved(key)).toEqual(['b', 'c', 'd']))
  })
})
