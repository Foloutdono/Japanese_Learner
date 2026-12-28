import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { AuthApiError, AuthRetryableFetchError } from '@supabase/supabase-js'
import { holdSession, noAnswer } from './heldSession'

// ── The session stands while its renewal cannot be had (plan 374) ─────
const NOW = Date.UTC(2026, 11, 28, 8)
const session = left => ({ access_token: 'a', refresh_token: 'r', user: { id: 'aiko' }, expires_at: NOW / 1000 + left })
const none = error => ({ data: { session: null }, error })

function client(kept, renew) {
  const auth = { storageKey: 'k', getSession: vi.fn(renew) }
  const renewed = auth.getSession
  holdSession(auth, { getItem: async key => (key === 'k' && kept ? JSON.stringify(kept) : null) }, { patience: 50 })
  return { auth, renewed }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
  vi.stubGlobal('navigator', { onLine: true })
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('getSession', () => {
  it('is the client’s own while the token is good, or there is none', async () => {
    const answer = { data: { session: session(3000) }, error: null }
    const { auth, renewed } = client(session(3000), async () => answer)
    expect(await auth.getSession()).toBe(answer)
    expect(renewed).toHaveBeenCalledTimes(1)
    const empty = client(null, async () => none(null))
    expect((await empty.auth.getSession()).data.session).toBeNull()
  })

  it('renews a token gone old, when it can', async () => {
    const fresh = { data: { session: session(3600) }, error: null }
    expect(await client(session(-10), async () => fresh).auth.getSession()).toBe(fresh)
  })

  it('hands over the one on this device when no answer came', async () => {
    const kept = session(-7200)
    const { auth } = client(kept, async () => none(new AuthRetryableFetchError('Failed to fetch', 0)))
    expect((await auth.getSession()).data.session).toEqual(kept)
    const thrown = client(kept, async () => { throw new TypeError('Failed to fetch') })
    expect((await thrown.auth.getSession()).data.session).toEqual(kept)
  })

  it('does not wait for a renewal that hangs, nor ask for one with no network', async () => {
    const kept = session(-7200)
    const { auth } = client(kept, () => new Promise(() => {}))
    const asked = auth.getSession()
    await vi.advanceTimersByTimeAsync(60)
    expect((await asked).data.session).toEqual(kept)
    vi.stubGlobal('navigator', { onLine: false })
    const off = client(kept, async () => none(null))
    expect((await off.auth.getSession()).data.session).toEqual(kept)
    expect(off.renewed).not.toHaveBeenCalled()
  })

  it('is a sign-out when the server refuses it', async () => {
    const { auth } = client(session(-10), async () => none(new AuthApiError('Invalid Refresh Token', 400, 'refresh_token_not_found')))
    expect((await auth.getSession()).data.session).toBeNull()
  })

  it('knows no answer from a refusal', () => {
    expect(noAnswer(new AuthRetryableFetchError('x', 503))).toBe(true)
    expect(noAnswer(new AuthApiError('x', 400))).toBe(false)
    expect(noAnswer(null)).toBe(false)
  })
})
