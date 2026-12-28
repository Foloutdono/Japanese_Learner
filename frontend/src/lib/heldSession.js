// ── The session, while the server that renews it is away (plan 371) ───
// A session's token lasts an hour, and supabase-js renews one past it
// before handing it over. With no connection that is half a minute of
// tries and then "no session", which the app reads as signed out: a
// learner who had not opened it for an hour could not open it at all in
// the metro.
//
// The session itself is not over, only its token, and the token is the
// server's business: everything the app shows offline is the device's own.
// So a session on the device stands whenever its renewal gets no answer.
// Back online the first request is refused (401) and lib/api.js renews it,
// as it does any token gone stale. A renewal the server refuses is still
// a sign-out.

import { isAuthRetryableFetchError } from '@supabase/supabase-js'

// A token is renewed when it has less than this left (auth-js's margin).
const MARGIN_MS = 90_000
// How long a renewal is waited for before the session on the device is
// handed over; an answer that comes later is the auth listener's.
const PATIENCE_MS = 4000

const expiring = session => !((session?.expires_at ?? 0) * 1000 - Date.now() > MARGIN_MS)

/** Whether an auth error means the server gave no answer. */
export const noAnswer = error => Boolean(error) && isAuthRetryableFetchError(error)

/** Wrap `auth.getSession` so it answers with the session on this device
 *  while no renewal can be had. `storage` is what auth-js keeps it in. */
export function holdSession(auth, storage, { patience = PATIENCE_MS } = {}) {
  const renewed = auth.getSession.bind(auth)
  const onDevice = async () => {
    try {
      const kept = JSON.parse(await storage.getItem(auth.storageKey) ?? 'null')
      return kept?.access_token && kept.refresh_token && kept.user ? kept : null
    } catch {
      return null
    }
  }
  auth.getSession = async () => {
    const kept = await onDevice()
    if (!kept || !expiring(kept)) return renewed()
    const standing = { data: { session: kept }, error: null }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return standing
    let late = null
    const asked = renewed().then(answer => (
      answer.data?.session || !noAnswer(answer.error) ? answer : standing), () => standing)
    const patient = new Promise(resolve => { late = setTimeout(() => resolve(standing), patience) })
    return Promise.race([asked, patient]).finally(() => clearTimeout(late))
  }
}
