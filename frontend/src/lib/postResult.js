import { apiFetch } from './api'

// ── A practice result, posted and not lost quietly (plan 178) ──────────
// Reading's and translation's runs post each rated sentence to its own
// /result endpoint, and that row IS the learner's history -- the station's
// record, its missed sentences, the last ride, the daily streak. They did
// it fire-and-forget, `.catch(() => {})`: a post that failed (a dropped
// connection, a server error) cost the sentence its place in the record
// and showed nothing, so a record that stayed empty had no symptom to
// report. This tries twice, a beat apart, on what a retry can fix --
// the network, a 5xx, a 429 -- and tells the caller whether the row
// landed, so the run can say so when it did not.
//
// A first try that failed may have landed all the same (the reply lost,
// not the row), so both tries carry one key, `Idempotency-Key`, and the
// server answers the second what it answered the first rather than write
// the row, schedule the card and charge the fare again (core/once.py).
// A try that hangs is given up after TRY_TIMEOUT_MS, and the second goes.
//
// Resolves { saved, data }: `data` is the response body, null unless it
// was saved. Never rejects: the run goes on whatever the answer. A run that
// offers to send a result again itself hands the first sending's `key`
// back, so the two are still one (ConversationSpeak).
const RETRY_AFTER_MS = 1500
export const TRY_TIMEOUT_MS = 15000

const worthRetrying = status => status >= 500 || status === 429 || status === 408

export function resultKey() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  return `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`
}

export async function postResult(path, session, body, key = resultKey()) {
  const headers = { 'Idempotency-Key': key }
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (attempt > 0) await new Promise(resolve => setTimeout(resolve, RETRY_AFTER_MS))
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), TRY_TIMEOUT_MS)
    try {
      const response = await apiFetch(path, session, {
        method: 'POST', body: JSON.stringify(body), headers, signal: controller.signal,
      })
      if (response.ok) return { saved: true, data: await response.json().catch(() => null) }
      if (!worthRetrying(response.status)) break
    } catch {
      // The network, or a try that hung: worth the second try.
    } finally {
      clearTimeout(timer)
    }
  }
  return { saved: false, data: null }
}
