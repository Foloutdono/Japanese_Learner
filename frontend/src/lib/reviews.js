import { apiJson, ApiError } from './api'
import { invalidateMine } from './cachedJson'
import { applySpend, reconcileCredits, markRunOut, peekCredits } from '../stores/credits'
import { cardFare } from '../domain/credits'

// ── Posting a review, with the fare (plan 069) ─────────────────
// Every study screen used to fire its review POST and forget it. It
// still does not wait on the response for anything the card shows —
// but the response now carries `credits`, and a 402 mid-run is the one
// failure the learner must hear about. So the six call sites go
// through here: the balance drops by the fare the moment the rating
// lands, the server's figure replaces it when the response arrives,
// and an out_of_credits refusal raises the run-out sheet
// (stores/credits.js) instead of vanishing into a catch.
//
// Resolves to the response body; rejects only with the ApiError, after
// the sheet is up, so a caller may still `.catch(() => {})` as before.
// The review POSTs not yet answered (see reviewsSettled, below).
const inFlight = new Set()

export async function postReview(path, session, body, { cleared = 0, first } = {}) {
  // The optimistic decrement has to know the fare as well as the
  // server does (domain/credits.js, cardFare): a HUD figure that drops
  // on a free review and springs back a moment later when the response
  // lands reads as a charge that was taken and refunded. The mode is on
  // every review body, the key the server prices the review by; the
  // plan is the summary's; and whether the card is met for the first
  // time (a new card's fare, plan 342) is the caller's `first`, or the
  // card's stage before the answer when the body carries it.
  const met = first ?? body?.prev_stage === 'new'
  applySpend(cardFare(peekCredits(), body?.mode, { first: met }))
  const request = apiJson(path, session, { method: 'POST', body: JSON.stringify(body) })
  inFlight.add(request)
  try {
    const res = await request
    reconcileCredits(res?.credits)
    return res
  } catch (e) {
    if (e instanceof ApiError && e.code === 'out_of_credits') {
      markRunOut({ balance: e.body?.balance ?? 0, nextCreditAt: e.body?.nextCreditAt ?? null, cleared })
    }
    throw e
  } finally {
    inFlight.delete(request)
    // The figures beside the stops (the tiers met, a platform's own,
    // plan 211) are the ones a review moves: the next screen asks again.
    invalidateMine()
  }
}

// ── 終着 — the reviews still on their way (plan 191) ─────────────────
// A review is fired and forgotten, so the day's last one can still be in
// the air when the run hands over to its finish -- and the finish asks
// the server whether the day is cleared (POST /api/today/clear), which
// counts the queue the server holds. Asked before that last review
// lands, the answer is "one card left". The finish waits on this first:
// every review posted so far settled, or `timeoutMs`, whichever is
// sooner (a review that never answers must not hold the ceremony).
export function reviewsSettled(timeoutMs = 8000) {
  if (inFlight.size === 0) return Promise.resolve()
  let timer = null
  const ceiling = new Promise(resolve => { timer = setTimeout(resolve, timeoutMs) })
  return Promise.race([Promise.allSettled([...inFlight]), ceiling]).then(() => clearTimeout(timer))
}

// ── What a saved queue must not replay ─────────────────────────
// A study screen resumes its saved queue on the next visit, and that
// queue is per screen and per device: a card answered since — in
// Today, in another section holding the same card, on another device —
// would come straight back out of it, days before it was due. This is
// the `checkCached` every run screen hands useCardSession: of the saved
// (card_id, mode) pairs, the ones answered since and not due again.
// `day`: the queue is the day's own run, whose new cards go back too when
// the day holds none any more (the learner left them out of it since,
// plan 362); a section's or a unit's were boarded on purpose and stay.
// Rejects like any apiJson call; the hook then plays the queue as saved.
export async function staleCards(session, cards, signal, { day = false } = {}) {
  const asked = (cards ?? []).map(({ card_id, mode, stage }) => ({
    card_id, mode, ...(day && stage === 'new' ? { new: true } : null),
  }))
  const res = await apiJson('/api/today/stale', session, {
    method: 'POST',
    body: JSON.stringify({ cards: asked }),
    signal,
  })
  return Array.isArray(res?.stale) ? res.stale : []
}
