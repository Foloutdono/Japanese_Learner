import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('./api', () => ({ apiFetch: vi.fn() }))
import { apiFetch } from './api'
import { postResult, TRY_TIMEOUT_MS } from './postResult'

const reply = (status, body = {}) => ({ ok: status >= 200 && status < 300, status, json: async () => body })

beforeEach(() => {
  vi.useFakeTimers()
  apiFetch.mockReset()
})
afterEach(() => vi.useRealTimers())

const post = () => {
  const done = postResult('/api/reading/result', { access_token: 't' }, { phrase: 'x' })
  return vi.runAllTimersAsync().then(() => done)
}

describe('postResult (plan 178)', () => {
  it('is saved on the first answer, with its body', async () => {
    apiFetch.mockResolvedValueOnce(reply(200, { xp_earned: 7 }))
    expect(await post()).toEqual({ saved: true, data: { xp_earned: 7 } })
    expect(apiFetch).toHaveBeenCalledTimes(1)
    expect(apiFetch.mock.calls[0][2]).toMatchObject({ method: 'POST', body: JSON.stringify({ phrase: 'x' }) })
  })

  it('tries once more after a server error, and again after the network', async () => {
    apiFetch.mockResolvedValueOnce(reply(500)).mockResolvedValueOnce(reply(200, { xp_earned: 1 }))
    expect(await post()).toEqual({ saved: true, data: { xp_earned: 1 } })
    apiFetch.mockReset()
    apiFetch.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(reply(200))
    expect((await post()).saved).toBe(true)
    expect(apiFetch).toHaveBeenCalledTimes(2)
  })

  it('says so when neither try landed, and never rejects', async () => {
    apiFetch.mockResolvedValue(reply(503))
    expect(await post()).toEqual({ saved: false, data: null })
    expect(apiFetch).toHaveBeenCalledTimes(2)
    apiFetch.mockReset()
    apiFetch.mockRejectedValue(new Error('offline'))
    expect(await post()).toEqual({ saved: false, data: null })
  })

  it('does not retry what a retry cannot fix', async () => {
    apiFetch.mockResolvedValue(reply(422))
    expect(await post()).toEqual({ saved: false, data: null })
    expect(apiFetch).toHaveBeenCalledTimes(1)
  })

  it('sends one key on both tries, and a new one for the next result', async () => {
    apiFetch.mockResolvedValueOnce(reply(502)).mockResolvedValueOnce(reply(200))
    await post()
    const [first, second] = apiFetch.mock.calls.map(c => c[2].headers['Idempotency-Key'])
    expect(first).toMatch(/^[A-Za-z0-9_-]{8,64}$/)
    expect(second).toBe(first)
    apiFetch.mockReset()
    apiFetch.mockResolvedValueOnce(reply(200))
    await post()
    expect(apiFetch.mock.calls[0][2].headers['Idempotency-Key']).not.toBe(first)
  })

  it('gives up a try that hangs, and makes the second', async () => {
    apiFetch
      .mockImplementationOnce((path, session, init) => new Promise((resolve, reject) => {
        init.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
      }))
      .mockResolvedValueOnce(reply(200, { ok: 1 }))
    const done = postResult('/api/reading/result', { access_token: 't' }, { phrase: 'x' })
    await vi.advanceTimersByTimeAsync(TRY_TIMEOUT_MS)
    await vi.runAllTimersAsync()
    expect(await done).toEqual({ saved: true, data: { ok: 1 } })
    expect(apiFetch).toHaveBeenCalledTimes(2)
  })
})
