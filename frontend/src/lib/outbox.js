import { apiJson } from './api'
import { track } from './track'

// ── 届く — a card's answer waits here until it lands (plan 365) ─────────
// The six study runs post an answer and move on: the card has left the
// screen, and nobody waits on the reply. A post that failed (a tunnel, a
// dropped 4G, the server restarting) used to lose the answer, its XP and
// its schedule, with nothing on screen to say so, and the card came back
// as if it had never been answered.
//
// So an answer is written on the device before it is sent, and leaves
// only once the server has said it heard it. Sent twice, a beat apart, as
// a practice result is (lib/postResult.js); if neither try lands it stays
// here and goes with the next sign of a connection (lib/reviews.js,
// watchResends). Every try carries the answer's own key, and the server
// counts it once however often it arrives (backend core/answers.py), so a
// try that landed with its reply lost costs nothing.
//
// One item an answer, never a list in one item: two tabs would each write
// back the list they had read, and lose the other's.
const PREFIX = 'tsuji.outbox:'
const RETRY_AFTER_MS = 1500
export const TRY_TIMEOUT_MS = 15000
// The longest an answer waits: core/answers.py's LATE_MAX_S, past which
// the server would date it wrong. Held equal by outbox.test.js.
export const KEEP_MS = 172_800_000
// More than a day of answers; past it the oldest go first.
export const MAX_PARKED = 300

const prefixOf = userId => `${PREFIX}${userId}:`

function answerKey() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  return `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`
}

// Whose answers these are, for a caller that holds no session
// (hooks/useCardSession), and what stops a resend when the learner
// changes under it: an answer never goes under another's token.
let owner = null

/** The learner signed in now, null for none (App.jsx's listener). */
export function ownOutbox(userId) {
  owner = userId ?? null
}

// The answers being sent now, so a resend does not send them too.
const inAir = new Set()

function drop(entry) {
  try { localStorage.removeItem(entry.item) } catch { /* it goes with its age */ }
}

/** The answers waiting for `userId`, oldest first. */
function waiting(userId) {
  const found = []
  if (!userId) return found
  try {
    const prefix = prefixOf(userId)
    for (let i = 0; i < localStorage.length; i += 1) {
      const item = localStorage.key(i)
      if (!item?.startsWith(prefix)) continue
      let kept = null
      try { kept = JSON.parse(localStorage.getItem(item)) } catch { /* not ours to read */ }
      if (kept?.path && kept.body && Number.isFinite(kept.at)) {
        found.push({ item, key: item.slice(prefix.length), path: kept.path, body: kept.body, at: kept.at })
      } else {
        found.push({ item, at: 0 })   // unreadable: past any age, let go below
      }
    }
  } catch {
    // Storage unavailable: nothing was kept, so nothing waits.
  }
  return found.sort((a, b) => a.at - b.at)
}

/** Keep an answer before it is sent. Without storage, or a learner to
 *  keep it for, it is sent all the same, only not kept. */
export function park(userId, path, body) {
  const key = answerKey()
  const entry = { item: userId ? `${prefixOf(userId)}${key}` : null, key, path, body, at: Date.now() }
  if (!userId) return entry
  owner = userId
  const kept = waiting(userId)
  kept.slice(0, Math.max(0, kept.length - MAX_PARKED + 1)).forEach(drop)
  try {
    localStorage.setItem(entry.item, JSON.stringify({ path, body, at: entry.at }))
  } catch { /* full, or none: see above */ }
  return entry
}

// What another try can mend: the network, a hang, the server away, and a
// 401, which lib/api.js answers with a fresh session.
const stands = e => !(e?.status >= 400 && e.status < 500) || [401, 408, 429].includes(e.status)

async function send(entry, session) {
  const late = Math.round((Date.now() - entry.at) / 1000)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TRY_TIMEOUT_MS)
  try {
    const res = await apiJson(entry.path, session, {
      method: 'POST',
      // Said as an age on this device's clock, never as a time: a phone a
      // day wrong still counts forty seconds right.
      body: JSON.stringify(late > 0 ? { ...entry.body, late_s: late } : entry.body),
      headers: { 'Idempotency-Key': entry.key },
      signal: controller.signal,
    })
    // A 200 that is no JSON is not the server's: a hotel's sign-in page.
    if (res === null) throw new Error('not an answer')
    drop(entry)
    return res
  } catch (e) {
    // Refused, not lost: the same answer would be refused again. A 402
    // too: the server writes the answer before it asks for the fare.
    if (!stands(e)) drop(entry)
    throw e
  } finally {
    clearTimeout(timer)
  }
}

/** Send an answer just given: two tries, then it waits. Resolves to the
 *  reply, rejects with the last try's error. */
export async function deliver(entry, session) {
  inAir.add(entry.key)
  try {
    try {
      return await send(entry, session)
    } catch (e) {
      if (!stands(e) || e?.status === 401) throw e
      await new Promise(resolve => setTimeout(resolve, RETRY_AFTER_MS))
      return await send(entry, session)
    }
  } finally {
    inAir.delete(entry.key)
  }
}

/** The (card_id, mode) pairs whose answer the server may not have heard,
 *  for a queue that must not deal them again. */
export function parkedPairs() {
  return waiting(owner).filter(e => e.key).map(({ body }) => ({ card_id: body.card_id, mode: body.mode }))
}

/** Whether an answer waits that is not on its way already. */
export function hasWaiting(userId) {
  return waiting(userId).some(e => !inAir.has(e.key))
}

const NOTHING = { sent: 0, already: 0, dropped: 0, credits: null }
let flushing = null

/** Send what waits for this learner, oldest first, one at a time, and
 *  stop at the first that does not land: the rest would not either.
 *  Resolves, never rejects: { sent, already, dropped, credits }. */
export function flushOutbox(session) {
  const userId = session?.user?.id
  if (flushing) return flushing
  if (!hasWaiting(userId)) return Promise.resolve(NOTHING)
  owner = userId
  flushing = resend(userId, session).finally(() => { flushing = null })
  return flushing
}

async function resend(userId, session) {
  const done = { ...NOTHING }
  let oldest = null
  for (const entry of waiting(userId)) {
    if (owner !== userId) break
    if (inAir.has(entry.key)) continue
    if (Date.now() - entry.at > KEEP_MS) {
      drop(entry)
      done.dropped += 1
      continue
    }
    inAir.add(entry.key)
    try {
      const res = await send(entry, session)
      done.sent += 1
      if (res.already) done.already += 1
      if (res.credits) done.credits = res.credits
      oldest = Math.max(oldest ?? 0, Date.now() - entry.at)
    } catch (e) {
      if (stands(e)) break
      done.dropped += 1
    } finally {
      inAir.delete(entry.key)
    }
  }
  // Counts and an age, never which cards.
  if (done.sent || done.dropped) {
    track('reviews_resent', {
      n: done.sent, already: done.already, dropped: done.dropped,
      ...(oldest === null ? null : { mins: Math.round(oldest / 60_000) }),
    })
  }
  return done
}

/** The account was erased: its answers have nowhere to go. */
export function forgetOutbox(userId) {
  waiting(userId).forEach(drop)
}
