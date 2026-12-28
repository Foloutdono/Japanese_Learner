import { describe, it, expect, vi, beforeEach } from 'vitest'

// ── 仮乗車券 — the guest pass ─────────────────────────────────────
// The rules that decide whether someone is riding without an account,
// how that pass is minted, and how it becomes a real one. All three
// matter more than they look: the mint has a failure mode that is
// pure project configuration (anonymous sign-ins are a dashboard
// toggle) and must degrade to "ask for an account" rather than to a
// dead button, and the claim must never be reported as finished when
// the address is still only pending confirmation.

const auth = {
  signInAnonymously: vi.fn(),
  updateUser: vi.fn(),
  setSession: vi.fn(),
}
vi.mock('./supabase', () => ({ supabase: { auth } }))
// The confirmation's return is lib/oauth.js's to decide (and its test's
// to pin); here it is only carried onto the call.
vi.mock('./oauth', () => ({ emailRedirectTarget: () => 'https://app.test/' }))

const {
  isGuest, startGuest, claimAccount, parkGuest, forgetParkedGuest, shouldAskToKeep, shouldOfferToKeep, noteAskedToKeep,
} = await import('./guest')

// The node lane has no localStorage: a Map stands in for it.
const store = new Map()
vi.stubGlobal('localStorage', {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { store.set(k, String(v)) },
  removeItem: k => { store.delete(k) },
})

beforeEach(() => {
  auth.signInAnonymously.mockReset()
  auth.updateUser.mockReset()
  auth.setSession.mockReset()
  store.clear()
})

describe('a pass put down at the boarding', () => {
  const guest = { access_token: 'a', refresh_token: 'r', user: { is_anonymous: true } }

  it('is taken up again by the next Board, not minted anew', async () => {
    parkGuest(guest)
    auth.setSession.mockResolvedValue({ data: { session: guest }, error: null })
    expect(await startGuest()).toEqual({ ok: true })
    expect(auth.setSession).toHaveBeenCalledWith({ access_token: 'a', refresh_token: 'r' })
    expect(auth.signInAnonymously).not.toHaveBeenCalled()
  })

  it('is used once: the Board after it mints', async () => {
    parkGuest(guest)
    auth.setSession.mockResolvedValue({ data: { session: guest }, error: null })
    await startGuest()
    auth.signInAnonymously.mockResolvedValue({ data: { session: { user: {} } }, error: null })
    await startGuest()
    expect(auth.signInAnonymously).toHaveBeenCalledTimes(1)
    expect(auth.setSession).toHaveBeenCalledTimes(1)
  })

  it('falls back to minting when the old tokens are dead', async () => {
    parkGuest(guest)
    auth.setSession.mockResolvedValue({ data: {}, error: { message: 'refresh_token_not_found' } })
    auth.signInAnonymously.mockResolvedValue({ data: { session: { user: {} } }, error: null })
    expect(await startGuest()).toEqual({ ok: true })
    expect(auth.signInAnonymously).toHaveBeenCalledTimes(1)
  })

  it('never takes back a pass that became an account', async () => {
    parkGuest(guest)
    auth.setSession.mockResolvedValue({
      data: { session: { user: { is_anonymous: false } } }, error: null,
    })
    auth.signInAnonymously.mockResolvedValue({ data: { session: { user: {} } }, error: null })
    await startGuest()
    expect(auth.signInAnonymously).toHaveBeenCalledTimes(1)
  })

  it('is not kept for a real account, nor once forgotten', async () => {
    parkGuest({ access_token: 'a', refresh_token: 'r', user: { email: 'a@b.co' } })
    expect(store.size).toBe(0)
    parkGuest(guest)
    forgetParkedGuest()
    auth.signInAnonymously.mockResolvedValue({ data: { session: { user: {} } }, error: null })
    await startGuest()
    expect(auth.setSession).not.toHaveBeenCalled()
  })
})

describe('who is a guest', () => {
  it('is the session Supabase marks anonymous, and only that', () => {
    expect(isGuest({ user: { is_anonymous: true } })).toBe(true)
    expect(isGuest({ user: { is_anonymous: false } })).toBe(false)
    // A real account carries no flag at all on older tokens — absent
    // must never read as "guest", or every learner would be offered
    // an account they already have.
    expect(isGuest({ user: { email: 'a@b.co' } })).toBe(false)
    expect(isGuest(null)).toBe(false)
    expect(isGuest(undefined)).toBe(false)
    expect(isGuest({})).toBe(false)
  })
})

describe('minting the pass', () => {
  it('reports the session it got', async () => {
    auth.signInAnonymously.mockResolvedValue({ data: { session: { user: {} } }, error: null })
    expect(await startGuest()).toEqual({ ok: true })
  })

  it('calls the disabled provider unavailable, by code', async () => {
    auth.signInAnonymously.mockResolvedValue({
      data: {}, error: { code: 'anonymous_provider_disabled', message: 'Signups not allowed' },
    })
    expect(await startGuest()).toEqual({ ok: false, unavailable: true })
  })

  it('recognises it by message too, for deployments that send no code', async () => {
    auth.signInAnonymously.mockResolvedValue({
      data: {}, error: { message: 'Anonymous sign-ins are disabled' },
    })
    expect(await startGuest()).toEqual({ ok: false, unavailable: true })
  })

  it('treats a success with no session as unavailable rather than boarding nobody', async () => {
    auth.signInAnonymously.mockResolvedValue({ data: { session: null }, error: null })
    expect(await startGuest()).toEqual({ ok: false, unavailable: true })
  })

  it('passes anything else back as a message, not as configuration', async () => {
    auth.signInAnonymously.mockResolvedValue({ data: {}, error: { message: 'rate limit' } })
    expect(await startGuest()).toEqual({ ok: false, message: 'rate limit' })
  })

  it('survives a transport failure, which supabase-js throws rather than returns', async () => {
    auth.signInAnonymously.mockRejectedValue(new Error('offline'))
    expect(await startGuest()).toEqual({ ok: false, message: 'offline' })
  })
})

describe('claiming the pass', () => {
  it('is done when the address is on the user and the flag is gone', async () => {
    auth.updateUser.mockResolvedValue({
      data: { user: { email: 'a@b.co', is_anonymous: false } }, error: null,
    })
    expect(await claimAccount({ email: 'a@b.co', password: 'hunter22' }))
      .toEqual({ ok: true, needsConfirmation: false })
  })

  it('is only pending while the address waits on its link', async () => {
    // "Confirm email" on: the password is set, the address is not yet
    // the user's. Saying "account created" here would be a lie the
    // learner discovers on their next device.
    auth.updateUser.mockResolvedValue({
      data: { user: { email: null, is_anonymous: true } }, error: null,
    })
    expect(await claimAccount({ email: 'a@b.co', password: 'hunter22' }))
      .toEqual({ ok: true, needsConfirmation: true })
  })

  it('reports the address already in use rather than swallowing it', async () => {
    auth.updateUser.mockResolvedValue({ data: {}, error: { message: 'already registered' } })
    expect(await claimAccount({ email: 'a@b.co', password: 'hunter22' }))
      .toEqual({ ok: false, code: undefined, message: 'already registered' })
  })

  // The message is a developer's English, and on this call it can name
  // the wrong field entirely: for a guest — who has no current address
  // — Supabase quotes the address it was about to MAIL, which is the
  // empty one, and refuses `patou@gmail.com` as `""`. The code is the
  // only part of the refusal that stays true, so it is what comes out
  // of here (lib/authErrors.js turns it into a sentence).
  it('carries the code out, not just the sentence', async () => {
    auth.updateUser.mockResolvedValue({
      data: {},
      error: { code: 'email_address_invalid', message: 'Email address "" is invalid' },
    })
    expect(await claimAccount({ email: 'patou@gmail.com', password: 'hunter22' }))
      .toEqual({ ok: false, code: 'email_address_invalid', message: 'Email address "" is invalid' })
  })

  it('sends exactly the credentials it was given', async () => {
    auth.updateUser.mockResolvedValue({ data: { user: { email: 'a@b.co', is_anonymous: false } }, error: null })
    await claimAccount({ email: 'a@b.co', password: 'hunter22' })
    expect(auth.updateUser).toHaveBeenCalledWith(
      { email: 'a@b.co', password: 'hunter22' }, { emailRedirectTo: 'https://app.test/' })
  })

  // The confirmation e-mail is written from the dashboard's template,
  // which branches on the user's metadata: `lang` rides along on the
  // same call, before the mail goes (plan 215).
  it('tells the template which language to write the confirmation in', async () => {
    auth.updateUser.mockResolvedValue({ data: { user: { email: null, is_anonymous: true } }, error: null })
    await claimAccount({ email: 'a@b.co', password: 'hunter22', lang: 'fr' })
    expect(auth.updateUser).toHaveBeenCalledWith(
      { email: 'a@b.co', password: 'hunter22', data: { lang: 'fr' } }, { emailRedirectTo: 'https://app.test/' })
  })
})

// Plan 270: a guest is asked for an account further and further apart --
// a day, two, four, a week, two weeks, a month, then never -- and never
// one whose address is on its way or who has an account.
describe('asking a guest to keep the card', () => {
  const guest = { user: { id: 'g1', is_anonymous: true } }
  const day = (d, h = 9) => new Date(2026, 9, d, h)

  it('asks a guest never asked', () => {
    expect(shouldAskToKeep(guest, day(1))).toBe(true)
  })

  it('waits a day, two, four, a week, two weeks and a month, then stops', () => {
    // The day of each ask, counted from the first.
    let at = 1
    noteAskedToKeep('g1', day(at))
    for (const gap of [1, 2, 4, 7, 14, 30]) {
      const due = new Date(2026, 9, at + gap, 9)
      expect(shouldAskToKeep(guest, new Date(2026, 9, at + gap - 1, 23))).toBe(false)
      expect(shouldAskToKeep(guest, due)).toBe(true)
      noteAskedToKeep('g1', due)
      at += gap
    }
    expect(shouldAskToKeep(guest, new Date(2027, 9, 1))).toBe(false)
  })

  it('counts two asks on one day once', () => {
    noteAskedToKeep('g1', day(1, 8))
    noteAskedToKeep('g1', day(1, 20))
    expect(shouldAskToKeep(guest, day(2))).toBe(true)
  })

  it('keeps each user apart', () => {
    noteAskedToKeep('other', day(1))
    expect(shouldAskToKeep(guest, day(1))).toBe(true)
  })

  it('never asks an account, or a guest whose address is on its way', () => {
    expect(shouldAskToKeep({ user: { id: 'a1', is_anonymous: false, email: 'a@b.c' } }, day(1))).toBe(false)
    expect(shouldAskToKeep({ user: { ...guest.user, new_email: 'a@b.c' } }, day(1))).toBe(false)
    expect(shouldAskToKeep(null, day(1))).toBe(false)
  })

  // Plan 366: the first finished day's board offers it, as a row.
  it('is offered on the board the day of the first ask, and not where a sheet asks', () => {
    // Never asked: the sheet's to ask, not the row's.
    expect(shouldOfferToKeep(guest, day(1))).toBe(false)
    noteAskedToKeep('g1', day(1, 8))
    expect(shouldOfferToKeep(guest, day(1, 9))).toBe(true)
    // The second day the sheet asks by itself.
    expect(shouldAskToKeep(guest, day(2))).toBe(true)
    expect(shouldOfferToKeep(guest, day(2))).toBe(false)
    noteAskedToKeep('g1', day(2))
    expect(shouldOfferToKeep(guest, day(2, 20))).toBe(false)
  })

  it('counts an offer opened as one more ask, two days before the next', () => {
    noteAskedToKeep('g1', day(1, 8))
    noteAskedToKeep('g1', day(1, 20), { again: true })
    expect(shouldOfferToKeep(guest, day(1, 21))).toBe(false)
    expect(shouldAskToKeep(guest, day(2))).toBe(false)
    expect(shouldAskToKeep(guest, day(3))).toBe(true)
  })

  it('never offers it to an account, or to a guest whose address is on its way', () => {
    noteAskedToKeep('g1', day(1))
    expect(shouldOfferToKeep({ user: { ...guest.user, new_email: 'a@b.c' } }, day(1))).toBe(false)
    expect(shouldOfferToKeep({ user: { id: 'g1', is_anonymous: false, email: 'a@b.c' } }, day(1))).toBe(false)
    expect(shouldOfferToKeep(null, day(1))).toBe(false)
  })

  it('reads an unreadable note as none', () => {
    store.set('tsuji.keepAsked', 'not json')
    expect(shouldAskToKeep(guest, day(1))).toBe(true)
    store.set('tsuji.keepAsked', JSON.stringify({ g1: '2026-10-01' }))
    expect(shouldAskToKeep(guest, day(1))).toBe(true)
    noteAskedToKeep('g1', day(1))
    expect(shouldAskToKeep(guest, day(1))).toBe(false)
  })
})
