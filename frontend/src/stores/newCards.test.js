import { describe, it, expect, vi, beforeEach } from 'vitest'

// ── 手札 — the day's new cards, told to the server (plan 362) ────
// The gate moves on the tap; the server hears every answer in order, one
// at a time, and the last is the one that stands. An answer it never
// heard is taken back, and a run waits for the ones on their way.

const apiJson = vi.fn()
vi.mock('../lib/api', () => ({ apiJson: (...a) => apiJson(...a) }))
const store = { today: null }
const refetchToday = vi.fn(async () => {})
vi.mock('./remote', () => ({
  peekStore: path => (path === '/api/today' ? store.today : null),
  seedStore: (path, data) => { if (path === '/api/today') store.today = data },
  refetchStore: path => refetchToday(path),
}))

const { chooseNewCards, newCardsSettled } = await import('./newCards')

const LANE = { id: 'w', kind: 'section', source: 'vocab', deck: 'N4', mode: 'vocab.flashcard.f2b', main: true }
const day = (due = 48) => ({
  lanes: [{ ...LANE, due, new: 10 }], total: due + 10, main_total: due + 10,
  new_cards: { count: 10, taken: true, lanes: [{ ...LANE, new: 10 }] },
})
// Each POST is answered by hand, in the order it was sent.
let calls
const said = () => calls.map(c => c.taken)
const tick = () => new Promise(r => setTimeout(r))

beforeEach(async () => {
  await newCardsSettled(50)
  calls = []
  store.today = day()
  refetchToday.mockClear()
  apiJson.mockReset().mockImplementation((path, _s, opts) => new Promise((ok, no) => {
    expect(path).toBe('/api/today/new')
    calls.push({ ...JSON.parse(opts.body), ok, no })
  }))
})

describe('chooseNewCards', () => {
  it('moves the gate at once, then asks the server for its own count', async () => {
    const heard = chooseNewCards({}, false)
    expect(store.today).toMatchObject({ total: 48, main_total: 48, new_cards: { taken: false } })
    expect(said()).toEqual([false])
    expect(refetchToday).not.toHaveBeenCalled()
    calls[0].ok({})
    await heard
    expect(refetchToday).toHaveBeenCalledTimes(1)
  })

  it('tells quick taps one at a time, and the last is the last heard', async () => {
    chooseNewCards({}, false)
    chooseNewCards({}, true)
    const heard = chooseNewCards({}, false)
    chooseNewCards({}, true)
    expect(said()).toEqual([false])
    calls[0].ok({})
    await tick()
    expect(said()).toEqual([false, true])
    calls[1].ok({})
    await heard
    expect(said()).toEqual([false, true])
    expect(store.today.total).toBe(58)
    expect(refetchToday).toHaveBeenCalledTimes(1)
  })

  it('takes back an answer the server never heard, and rejects nothing', async () => {
    const heard = chooseNewCards({}, false)
    calls[0].no(new Error('offline'))
    await heard
    expect(store.today).toMatchObject({ total: 58, new_cards: { taken: true } })
    // The next tap is told again.
    chooseNewCards({}, false)
    expect(said()).toEqual([false, false])
    calls[1].ok({})
  })

  it('leaves a day with nothing else on it to the server, turning the hand alone', () => {
    store.today = day(0)
    chooseNewCards({}, false)
    expect(store.today).toMatchObject({ main_total: 10, new_cards: { taken: false } })
    calls[0].ok({})
  })

  it('leaves the gate as it stands when told quietly', () => {
    chooseNewCards({}, false, { quiet: true })
    expect(store.today.new_cards.taken).toBe(true)
    expect(said()).toEqual([false])
    calls[0].ok({})
  })
})

describe('newCardsSettled', () => {
  it('waits for an answer on its way, no longer than it is let', async () => {
    await newCardsSettled()
    chooseNewCards({}, false)
    let done = false
    const waits = newCardsSettled(5000).then(() => { done = true })
    await tick()
    expect(done).toBe(false)
    await newCardsSettled(10)
    expect(done).toBe(false)
    calls[0].ok({})
    await waits
    expect(done).toBe(true)
  })
})
