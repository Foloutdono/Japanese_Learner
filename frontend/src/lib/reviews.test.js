import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'

// ── One helper for the fare (plan 069) ────────────────────────
// The six review sites post through here: the balance drops before
// the response, the response's figure replaces it, and a 402
// out_of_credits raises the run-out sheet while the caller still gets
// its rejection.

const apiJson = vi.fn()
vi.mock('./api', async (importOriginal) => {
  const real = await importOriginal()
  return { ...real, apiJson: (...a) => apiJson(...a) }
})
vi.mock('./supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: null } }) } },
}))

const { ApiError } = await import('./api')
const credits = await import('../stores/credits')
const outbox = await import('./outbox')
const { postReview, reviewsSettled, staleCards, watchResends } = await import('./reviews')

const FREE = { balance: 10, cap: 50, dailyRefill: 30, nextCreditAt: null, plan: 'free', unlimited: false, enforced: true }

beforeEach(() => {
  apiJson.mockReset()
  credits.seedCredits(FREE)
  credits.clearRunOut()
})

describe('postReview', () => {
  it('charges before the response and reconciles after it', async () => {
    let seen
    apiJson.mockImplementation(async () => {
      seen = credits.peekBalance()
      return { xp_earned: 4, credits: { balance: 7, unlimited: false } }
    })
    const res = await postReview('/api/kana/review', { access_token: 't' }, { card_id: 'x', mode: 'm', quality: 4 })
    expect(seen).toBe(9)
    expect(res.xp_earned).toBe(4)
    expect(credits.peekBalance()).toBe(7)
    expect(apiJson).toHaveBeenCalledWith('/api/kana/review', { access_token: 't' }, expect.objectContaining({ method: 'POST' }))
  })

  it('charges nothing at all for a review on a free line', async () => {
    // 無料 — a HUD figure that drops on a kana review and springs back
    // when the response lands reads as a charge taken and refunded.
    let seen
    apiJson.mockImplementation(async () => {
      seen = credits.peekBalance()
      return { xp_earned: 4, credits: { balance: 10, unlimited: false } }
    })
    await postReview('/api/kana/review', {}, { card_id: 'x', mode: 'kana.flashcard.f2b', quality: 4 })
    expect(seen).toBe(10)
    expect(credits.peekBalance()).toBe(10)
    // The mode is what says so, not the path: the same card met in the
    // day's queue is the same free ride.
    await postReview('/api/today/review', {}, { card_id: 'x', mode: 'kana.write_kana', quality: 4 })
    expect(seen).toBe(10)
  })

  it('raises the run-out sheet on a 402 out_of_credits and still rejects', async () => {
    apiJson.mockRejectedValue(new ApiError(402, { detail: 'out_of_credits', balance: 0, nextCreditAt: '2026-09-07T00:48:00+00:00' }, '/api/today/review'))
    await expect(postReview('/api/today/review', {}, {}, { cleared: 12 })).rejects.toBeInstanceOf(ApiError)
    expect(credits.peekRunOut()).toEqual({ balance: 0, nextCreditAt: '2026-09-07T00:48:00+00:00', cleared: 12 })
    expect(credits.peekBalance()).toBe(0)
  })

  it('leaves the sheet down on any other failure', async () => {
    vi.useFakeTimers()
    try {
      apiJson.mockRejectedValue(new ApiError(500, { detail: 'boom' }, '/api/today/review'))
      const refused = expect(postReview('/api/today/review', {}, {})).rejects.toBeInstanceOf(ApiError)
      await vi.runAllTimersAsync()
      await refused
      expect(credits.peekRunOut()).toBe(null)
    } finally {
      vi.useRealTimers()
    }
  })

  it('reads the code off the refusal', () => {
    expect(new ApiError(402, { detail: 'pass_required' }, '/x').code).toBe('pass_required')
    expect(new ApiError(400, { detail: "Invalid mode for kana: 'banana'" }, '/x').code).toBe(null)
    expect(new ApiError(500, null, '/x').code).toBe(null)
  })

  // A refusal that explains itself for the logs (routes/video.py, plan
  // 210): the code is read off the object, and the English message is
  // the error's message rather than "[object Object]".
  it('reads the code off a { code, message } detail', () => {
    const e = new ApiError(400, { detail: { code: 'not_utf8', message: 'Subtitle file must be UTF-8 text' } }, '/x')
    expect(e.code).toBe('not_utf8')
    expect(e.message).toBe('Subtitle file must be UTF-8 text')
    expect(new ApiError(422, { detail: { code: 'overlap', blocks: [] } }, '/x').code).toBe('overlap')
    expect(new ApiError(400, { detail: { code: 'Not A Code' } }, '/x').code).toBe(null)
  })
})

// ── 届く — an answer that waited (plan 365) ─────────────────────
describe('the answers that wait on the device', () => {
  const SESSION = { access_token: 't', user: { id: 'u' } }
  const disk = new Map()
  const page = Object.assign(new EventTarget(), { visibilityState: 'visible' })
  let stop = null

  beforeEach(() => {
    vi.useFakeTimers()
    disk.clear()
    page.visibilityState = 'visible'
    vi.stubGlobal('localStorage', {
      getItem: k => disk.get(k) ?? null, setItem: (k, v) => { disk.set(k, v) }, removeItem: k => { disk.delete(k) },
      key: i => [...disk.keys()][i] ?? null, get length() { return disk.size },
    })
    vi.stubGlobal('document', page)
    vi.stubGlobal('window', new EventTarget())
    vi.stubGlobal('navigator', { onLine: true })
    outbox.ownOutbox('u')
  })
  afterEach(() => {
    stop?.()
    stop = null
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  // The cards posted, in order (the stores ask for their own figures too).
  const posted = () => apiJson.mock.calls.filter(([p]) => p.endsWith('/review')).map(c => JSON.parse(c[2].body).card_id)
  const answer = async id => {
    const done = postReview('/api/vocab/review', SESSION, { card_id: id, mode: 'm', quality: 4 }).catch(e => e)
    await vi.runAllTimersAsync()
    return done
  }

  it('takes the fare once, however many tries it is', async () => {
    apiJson.mockRejectedValue(new TypeError('offline'))
    await answer('a')
    expect(credits.peekBalance()).toBe(9)
    expect(disk.size).toBe(1)
  })

  it('go with the next answer that lands', async () => {
    apiJson.mockRejectedValue(new TypeError('offline'))
    await answer('a')
    apiJson.mockReset()
    apiJson.mockImplementation(async () => ({ credits: { balance: 8, unlimited: false } }))
    await answer('b')
    expect(posted()).toEqual(['b', 'a'])
    expect(disk.size).toBe(0)
    expect(credits.peekBalance()).toBe(8)
  })

  it('go when the connection is back, when the page is, and once a minute, never while nothing waits', async () => {
    apiJson.mockResolvedValue({})
    stop = watchResends(() => SESSION)
    window.dispatchEvent(new Event('online'))
    await vi.advanceTimersByTimeAsync(180_000)
    expect(apiJson).not.toHaveBeenCalled()

    for (const sign of [
      () => window.dispatchEvent(new Event('online')),
      () => page.dispatchEvent(new Event('visibilitychange')),
      () => {},
    ]) {
      outbox.park('u', '/api/vocab/review', { card_id: 'a', mode: 'm', quality: 4 })
      sign()
      await vi.advanceTimersByTimeAsync(61_000)
      expect(disk.size).toBe(0)
    }
    expect(posted()).toEqual(['a', 'a', 'a'])

    // Hidden, or known to be offline: not now.
    outbox.park('u', '/api/vocab/review', { card_id: 'a', mode: 'm', quality: 4 })
    page.visibilityState = 'hidden'
    page.dispatchEvent(new Event('visibilitychange'))
    page.visibilityState = 'visible'
    navigator.onLine = false
    page.dispatchEvent(new Event('visibilitychange'))
    await vi.advanceTimersByTimeAsync(1000)
    expect(posted()).toHaveLength(3)
  })

  it('raise no sheet when one is refused later', async () => {
    outbox.park('u', '/api/vocab/review', { card_id: 'a', mode: 'm', quality: 4 })
    apiJson.mockRejectedValue(new ApiError(402, { detail: 'out_of_credits', balance: 0 }, '/api/vocab/review'))
    stop = watchResends(() => SESSION)
    await vi.advanceTimersByTimeAsync(1000)
    expect(posted()).toEqual(['a'])
    expect(credits.peekRunOut()).toBe(null)
    expect(disk.size).toBe(0)
  })

  it('hold the finish through both tries', async () => {
    apiJson.mockRejectedValueOnce(new TypeError('offline')).mockResolvedValue({})
    const done = postReview('/api/vocab/review', SESSION, { card_id: 'a', mode: 'm', quality: 4 })
    let settled = false
    reviewsSettled().then(() => { settled = true })
    await vi.advanceTimersByTimeAsync(500)
    expect(settled).toBe(false)
    await vi.advanceTimersByTimeAsync(2000)
    await done
    expect(settled).toBe(true)
  })
})

// ── A saved queue, and the day's new cards left since (plan 362) ─
describe('staleCards', () => {
  const SAVED = [{ card_id: 'a', mode: 'm', stage: 'review' }, { card_id: 'b', mode: 'm', stage: 'new' }]
  const asked = () => JSON.parse(apiJson.mock.calls.at(-1)[2].body).cards

  it('says which of the day\'s cards are new, and of no other run\'s', async () => {
    apiJson.mockResolvedValue({ stale: [{ card_id: 'b', mode: 'm' }] })
    expect(await staleCards({}, SAVED, undefined, { day: true })).toEqual([{ card_id: 'b', mode: 'm' }])
    expect(asked()).toEqual([{ card_id: 'a', mode: 'm' }, { card_id: 'b', mode: 'm', new: true }])
    await staleCards({}, SAVED)
    expect(asked()).toEqual([{ card_id: 'a', mode: 'm' }, { card_id: 'b', mode: 'm' }])
  })
})
