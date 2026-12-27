import { describe, it, expect, vi, beforeEach } from 'vitest'

// ── 本乗車券 — a guest who becomes an account, told once (plan 366) ────
const { track } = vi.hoisted(() => ({ track: vi.fn() }))
vi.mock('./track', () => ({ track }))
vi.mock('./supabase', () => ({ supabase: { auth: {} } }))

// The node lane has no localStorage: a Map stands in for it.
const disk = new Map()
vi.stubGlobal('localStorage', {
  getItem: k => disk.get(k) ?? null,
  setItem: (k, v) => { disk.set(k, String(v)) },
  removeItem: k => { disk.delete(k) },
})

const { noteClaimDoor, watchClaim } = await import('./claimTrail')

const guest = (id = 'u1') => ({ user: { id, is_anonymous: true } })
const account = (id = 'u1') => ({ user: { id, is_anonymous: false } })

beforeEach(() => {
  disk.clear()
  track.mockReset()
})

describe('who keeps the card', () => {
  it('says so when the guest becomes an account, from the last ask shown', () => {
    watchClaim(guest())
    noteClaimDoor('boarding')
    noteClaimDoor('today')
    expect(track).not.toHaveBeenCalled()
    watchClaim(account())
    expect(track).toHaveBeenCalledExactlyOnceWith('account_claimed', { from: 'today' })
  })

  it('credits Settings when no ask came first: its slip is always there', () => {
    watchClaim(guest())
    watchClaim(account())
    expect(track).toHaveBeenCalledExactlyOnceWith('account_claimed', { from: 'settings' })
  })

  it('holds across the page leaving for Google and coming back', async () => {
    watchClaim(guest())
    noteClaimDoor('boarding')
    vi.resetModules()
    const again = await import('./claimTrail')
    again.watchClaim(account())
    expect(track).toHaveBeenCalledExactlyOnceWith('account_claimed', { from: 'boarding' })
  })

  it('says it once, however many sessions follow', () => {
    watchClaim(guest())
    watchClaim(account())
    watchClaim(account())
    watchClaim(account())
    expect(track).toHaveBeenCalledTimes(1)
  })

  it('says nothing of a token refreshed, and keeps the ask through it', () => {
    watchClaim(guest())
    noteClaimDoor('today')
    watchClaim(guest())
    expect(track).not.toHaveBeenCalled()
    watchClaim(account())
    expect(track).toHaveBeenCalledWith('account_claimed', { from: 'today' })
  })

  it('says nothing of a guest who signs out, or into somebody else', () => {
    watchClaim(guest())
    watchClaim(null)
    watchClaim(account())
    watchClaim(guest('u2'))
    watchClaim(account('u3'))
    watchClaim(account('u2'))
    expect(track).not.toHaveBeenCalled()
  })

  it('says nothing of an account that was never a guest here', () => {
    noteClaimDoor('settings')
    watchClaim(account())
    expect(track).not.toHaveBeenCalled()
    expect(disk.size).toBe(0)
  })

  it('starts a new guest with no ask behind them', () => {
    watchClaim(guest())
    noteClaimDoor('today')
    watchClaim(guest('u2'))
    watchClaim(account('u2'))
    expect(track).toHaveBeenCalledExactlyOnceWith('account_claimed', { from: 'settings' })
  })
})
