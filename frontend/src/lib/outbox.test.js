import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'

// ── 届く — an answer waits until it lands (plan 368) ─────────────────
const { apiFetch, track } = vi.hoisted(() => ({ apiFetch: vi.fn(), track: vi.fn() }))
vi.mock('./api', async () => {
  class ApiError extends Error {
    constructor(status) { super(String(status)); this.status = status }
  }
  // The real one's contract: throws on a refusal, null for a body that is
  // no JSON, gives up when its signal does.
  const apiJson = async (path, session, options) => {
    const res = await Promise.race([
      apiFetch(path, session, options),
      new Promise((_, reject) => { options.signal.onabort = () => reject(new DOMException('Aborted', 'AbortError')) }),
    ])
    if (res.status >= 400) throw new ApiError(res.status)
    return res.body
  }
  return { ApiError, apiJson }
})
vi.mock('./track', () => ({ track }))
const reach = vi.hoisted(() => ({ out: false }))
vi.mock('./reach', () => ({ isOut: () => reach.out }))

// The node lane has no localStorage: a Map stands in for it.
const disk = new Map()
const storage = {
  getItem: k => disk.get(k) ?? null,
  setItem: (k, v) => { disk.set(k, String(v)) },
  removeItem: k => { disk.delete(k) },
  key: i => [...disk.keys()][i] ?? null,
  get length() { return disk.size },
}
vi.stubGlobal('localStorage', storage)

const {
  deliver, flushOutbox, forgetOutbox, hasBacklog, hasWaiting, ownOutbox, park, parkedPairs, parkedSince,
  KEEP_MS, MAX_PARKED, TRY_TIMEOUT_MS,
} = await import('./outbox')

const AIKO = { access_token: 'a', user: { id: 'aiko' } }
const BEN = { access_token: 'b', user: { id: 'ben' } }
const PATH = '/api/vocab/review'
const body = (id, extra) => ({ card_id: id, mode: 'm', quality: 4, ...extra })
const ok = (more = {}) => ({ status: 200, body: { card_id: 'x', ...more } })
const sent = i => { const [path, session, o] = apiFetch.mock.calls[i]; return { path, session, key: o.headers['Idempotency-Key'], body: JSON.parse(o.body) } }

// Give an answer and let every timer it waits on run.
async function give(id, session = AIKO) {
  const done = deliver(park(session.user.id, PATH, body(id)), session).then(r => ({ r }), e => ({ e }))
  await vi.runAllTimersAsync()
  return done
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-27T10:00:00Z'))
  disk.clear()
  apiFetch.mockReset()
  track.mockReset()
  reach.out = false
  ownOutbox('aiko')
})
afterEach(() => vi.useRealTimers())

describe('an answer just given', () => {
  it('is kept before it is sent, and let go once the server has it', async () => {
    let keptWhenSent
    apiFetch.mockImplementation(async () => { keptWhenSent = disk.size; return ok({ xp_earned: 4 }) })
    expect((await give('a')).r).toEqual({ card_id: 'x', xp_earned: 4 })
    expect(keptWhenSent).toBe(1)
    expect(disk.size).toBe(0)
    // On time, it says nothing of when.
    expect(sent(0).body).toEqual(body('a'))
  })

  it('goes twice under one key, and says how late the second is', async () => {
    apiFetch.mockResolvedValueOnce({ status: 502 }).mockResolvedValueOnce(ok())
    await give('a')
    expect(apiFetch).toHaveBeenCalledTimes(2)
    expect(sent(0).key).toMatch(/^[A-Za-z0-9_-]{8,64}$/)
    expect(sent(1).key).toBe(sent(0).key)
    expect(sent(1).body.late_s).toBe(2)
    expect(disk.size).toBe(0)
  })

  it('waits when neither try landed: the network, the server, a hang, or a page that is not ours', async () => {
    for (const fails of [
      () => Promise.reject(new TypeError('offline')),
      () => Promise.resolve({ status: 503 }),
      () => new Promise(() => {}),
      () => Promise.resolve({ status: 200, body: null }),
    ]) {
      disk.clear()
      apiFetch.mockReset()
      apiFetch.mockImplementation(fails)
      expect((await give('a')).e).toBeTruthy()
      expect(apiFetch).toHaveBeenCalledTimes(2)
      expect(disk.size).toBe(1)
    }
    expect(TRY_TIMEOUT_MS).toBe(15000)
  })

  it('is let go when it is refused, a fare included: the same answer would be refused again', async () => {
    for (const status of [400, 402, 404, 422]) {
      apiFetch.mockReset()
      apiFetch.mockResolvedValue({ status })
      expect((await give('a')).e.status).toBe(status)
      expect(apiFetch).toHaveBeenCalledTimes(1)
      expect(disk.size).toBe(0)
    }
  })

  it('waits out a session being mended, without a second try on the same token', async () => {
    apiFetch.mockResolvedValue({ status: 401 })
    await give('a')
    expect(apiFetch).toHaveBeenCalledTimes(1)
    expect(disk.size).toBe(1)
  })

  it('is sent all the same where nothing can be kept', async () => {
    const full = vi.spyOn(storage, 'setItem').mockImplementation(() => { throw new Error('quota') })
    apiFetch.mockResolvedValue(ok())
    expect((await give('a')).r).toBeTruthy()
    full.mockRestore()
    // No learner to keep it for.
    expect(await deliver(park(undefined, PATH, body('b')), {})).toBeTruthy()
    expect(disk.size).toBe(0)
  })

  it('keeps the newest past the bound', async () => {
    for (let i = 0; i < MAX_PARKED + 4; i += 1) {
      disk.set(`tsuji.outbox:aiko:key${i}`, JSON.stringify({ path: PATH, body: body(`c${i}`), at: Date.now() + i }))
    }
    vi.setSystemTime(Date.now() + MAX_PARKED + 10)
    park('aiko', PATH, body('last'))
    expect(disk.size).toBe(MAX_PARKED)
    expect(parkedPairs()[0].card_id).toBe('c5')
    expect(parkedPairs().at(-1).card_id).toBe('last')
  })

  it('waits at once when the server is known to be out of reach (plan 374)', async () => {
    reach.out = true
    expect((await give('a')).e).toBeTruthy()
    expect(apiFetch).not.toHaveBeenCalled()
    expect(disk.size).toBe(1)
  })
})

describe('the answers that wait', () => {
  // Answers given with no connection, a minute apart.
  async function offline(session = AIKO, ids = ['a', 'b', 'c']) {
    apiFetch.mockRejectedValue(new TypeError('offline'))
    for (const id of ids) {
      await give(id, session)
      vi.setSystemTime(Date.now() + 60_000)
    }
    apiFetch.mockReset()
  }

  it('go oldest first, each with its own key and its own age, and are counted', async () => {
    await offline()
    apiFetch.mockResolvedValueOnce(ok({ already: true })).mockResolvedValue(ok({ credits: { balance: 3 } }))
    expect(await flushOutbox(AIKO)).toEqual({ sent: 3, answers: 3, already: 1, dropped: 0, days: 0, credits: { balance: 3 } })
    const calls = [0, 1, 2].map(sent)
    expect(calls.map(c => c.body.card_id)).toEqual(['a', 'b', 'c'])
    expect(new Set(calls.map(c => c.key)).size).toBe(3)
    expect(calls[0].body.late_s).toBeGreaterThan(calls[1].body.late_s)
    expect(calls[2].body.late_s).toBeGreaterThanOrEqual(60)
    expect(disk.size).toBe(0)
    expect(track).toHaveBeenCalledExactlyOnceWith('reviews_resent', { n: 3, already: 1, dropped: 0, days: 0, mins: 3 })
  })

  it('stop at the first that does not land, and say nothing of it', async () => {
    await offline(AIKO, ['a', 'b', 'c', 'd', 'e'])
    apiFetch.mockRejectedValue(new TypeError('still offline'))
    expect((await flushOutbox(AIKO)).sent).toBe(0)
    // The three that left together, and none after them.
    expect(apiFetch).toHaveBeenCalledTimes(3)
    expect(disk.size).toBe(5)
    expect(track).not.toHaveBeenCalled()
  })

  // Plan 374: a week of them goes up three at a time, and never out of an
  // order that counts.
  it('leave a few at a time: a card in its own order, a finished day after every answer before it', async () => {
    await offline(AIKO, ['a', 'b', 'a', 'c'])
    park('aiko', '/api/today/clear', {})
    vi.setSystemTime(Date.now() + 60_000)
    await offline(AIKO, ['d'])
    const together = []
    let now = []
    apiFetch.mockImplementation(async (path, session, o) => {
      now.push(JSON.parse(o.body).card_id ?? path)
      await Promise.resolve()
      if (now.length) { together.push(now); now = [] }
      return ok()
    })
    const done = await flushOutbox(AIKO)
    expect(together).toEqual([['a', 'b'], ['a', 'c'], ['/api/today/clear'], ['d']])
    expect(done).toMatchObject({ sent: 6, answers: 5, days: 1 })
    expect(parkedPairs()).toEqual([])
  })

  // localStorage hands its items back in no order of ours, and two things
  // can be kept within the same millisecond: a game's two figures were sent
  // the later one first.
  it('go in the order they were given, two in one millisecond too', async () => {
    const given = ['a', 'b', 'c', 'd', 'e']
    given.forEach(id => park('aiko', PATH, body(id)))
    const backwards = [...disk].reverse()
    disk.clear()
    backwards.forEach(([k, v]) => disk.set(k, v))
    expect(parkedPairs().map(e => e.card_id)).toEqual(given)
    // One the server failed on is written again, and keeps its place.
    apiFetch.mockResolvedValueOnce({ status: 500 }).mockResolvedValue({ status: 502 })
    await flushOutbox(AIKO)
    expect(parkedPairs().map(e => e.card_id)).toEqual(given)
  })

  it('do not wait for ever behind one the server fails on', async () => {
    await offline(AIKO, ['bad'])
    apiFetch.mockResolvedValue({ status: 500 })
    for (let i = 0; i < 4; i += 1) await flushOutbox(AIKO)
    expect(disk.size).toBe(1)
    await flushOutbox(AIKO)
    expect(disk.size).toBe(0)
    // A server that is only away is waited for as long as it takes.
    await offline(AIKO, ['a'])
    apiFetch.mockResolvedValue({ status: 502 })
    for (let i = 0; i < 9; i += 1) await flushOutbox(AIKO)
    expect(disk.size).toBe(1)
  })

  it('say that the server is behind once one is twenty seconds old', async () => {
    park('aiko', PATH, body('a'))
    expect(hasBacklog('aiko')).toBe(false)
    vi.setSystemTime(Date.now() + 21_000)
    expect(hasBacklog('aiko')).toBe(true)
    expect(hasBacklog('ben')).toBe(false)
    const at = Date.now()
    vi.setSystemTime(at + 1000)
    park('aiko', PATH, body('b'))
    expect(parkedSince('aiko', at).map(e => e.body.card_id)).toEqual(['b'])
  })

  it('pass one that is refused', async () => {
    await offline()
    apiFetch.mockResolvedValueOnce({ status: 404 }).mockResolvedValue(ok())
    expect(await flushOutbox(AIKO)).toMatchObject({ sent: 2, dropped: 1 })
    expect(disk.size).toBe(0)
  })

  it('are let go past two weeks, the age the server stops believing', async () => {
    await offline()
    vi.setSystemTime(Date.now() + KEEP_MS)
    expect(await flushOutbox(AIKO)).toMatchObject({ sent: 0, dropped: 3 })
    expect(apiFetch).not.toHaveBeenCalled()
    const LATE_MAX_S = readFileSync(new URL('../../../backend/core/answers.py', import.meta.url), 'utf8')
      .match(/^LATE_MAX_S = ([\d_]+)$/m)[1].replaceAll('_', '')
    expect(Number(LATE_MAX_S) * 1000).toBe(KEEP_MS)
  })

  it('are asked for once at a time, and leave alone the one on its way', async () => {
    await offline()
    let land
    apiFetch.mockReturnValueOnce(new Promise(r => { land = r })).mockResolvedValue(ok())
    // 'd' is in the air when the others are sent again.
    const d = deliver(park('aiko', PATH, body('d')), AIKO)
    const both = [flushOutbox(AIKO), flushOutbox(AIKO)]
    await Promise.all(both)
    expect(apiFetch.mock.calls.map((_, i) => sent(i).body.card_id)).toEqual(['d', 'a', 'b', 'c'])
    expect(hasWaiting('aiko')).toBe(false)
    land(ok())
    await d
    expect(disk.size).toBe(0)
  })

  it('never go under another learner', async () => {
    await offline(AIKO, ['a', 'b', 'c', 'd', 'e'])
    ownOutbox('ben')
    expect(hasWaiting('ben')).toBe(false)
    expect(parkedPairs()).toEqual([])
    await flushOutbox(BEN)
    expect(apiFetch).not.toHaveBeenCalled()
    expect(disk.size).toBe(5)
    // Nor does a resend go on once the learner has changed under it.
    apiFetch.mockImplementation(async () => { ownOutbox('ben'); return ok() })
    await flushOutbox(AIKO)
    expect(apiFetch).toHaveBeenCalledTimes(3)
    expect(sent(0).session).toBe(AIKO)
    expect(disk.size).toBe(2)
  })

  it('name their cards, for the queue', async () => {
    await offline()
    expect(parkedPairs()).toEqual([
      { card_id: 'a', mode: 'm' }, { card_id: 'b', mode: 'm' }, { card_id: 'c', mode: 'm' },
    ])
  })

  it('go with the account, and what cannot be read goes too', async () => {
    await offline()
    await give('z', BEN)
    forgetOutbox('aiko')
    expect([...disk.keys()].every(k => k.includes(':ben:'))).toBe(true)
    disk.clear()
    disk.set('tsuji.outbox:aiko:odd', '{not json')
    ownOutbox('aiko')
    expect(parkedPairs()).toEqual([])
    await flushOutbox(AIKO)
    expect(disk.size).toBe(0)
  })
})
