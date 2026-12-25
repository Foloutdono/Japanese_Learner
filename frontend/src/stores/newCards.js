import { apiJson } from '../lib/api'
import { withNewCards, mainLeft } from '../domain/lanes'
import { peekStore, refetchStore, seedStore } from './remote'

// ── 手札 — the day's new cards, taken or left (plan 362) ─────────
// The day starts with its new cards in it; a tap on Today's hand of
// cards leaves them out, for that day alone, and the same tap, the
// services' switch or a day done's board takes them back (POST
// /api/today/new). The gate moves on the tap -- the dial, the badge, the
// lanes, from the lanes the answer names (domain/lanes.withNewCards) --
// and the server's own count follows.
//
// Two taps in a row are told in order, one request at a time and the
// last word the one that stands: two requests at once could land the
// other way round. A run boarded on the heels of a tap waits for it
// (newCardsSettled), or the server would deal the day as it was.

const DAY = '/api/today'   // stores/today.js's store, by its path

let wanted = null     // the last answer given
let telling = null    // the requests under way, as one promise

/** How the gate shows an answer the server has not counted yet. A day
 *  left with nothing on it waits for the server, whose answer brings what
 *  a day done is drawn from (what was reviewed, tomorrow): only the hand
 *  of cards turns. */
function show(taken) {
  const today = peekStore(DAY)
  if (!today?.new_cards) return
  const next = withNewCards(today, taken)
  seedStore(DAY, mainLeft(next) > 0 ? next : { ...today, new_cards: { ...today.new_cards, taken } })
}

async function tell(session, heard) {
  try {
    while (wanted !== heard) {
      const taken = wanted
      await apiJson('/api/today/new', session, { method: 'POST', body: JSON.stringify({ taken }) })
      heard = taken
    }
  } catch {
    // Not heard: the gate goes back to the last answer that was.
    show(heard)
  }
  telling = null
  refetchStore(DAY)
}

/**
 * The learner takes the day's new cards or leaves them. `quiet` leaves
 * the gate as it stands (a day done's board, whose run departs over it).
 * Resolves once the server has heard it, or refused; never rejects.
 */
export function chooseNewCards(session, taken, { quiet = false } = {}) {
  const heard = peekStore(DAY)?.new_cards?.taken ?? !taken
  wanted = taken
  if (!quiet) show(taken)
  telling ??= tell(session, heard)
  return telling
}

/** Every answer given so far heard by the server, or refused; `timeoutMs`
 *  at most, so a request that never lands holds no run. */
export function newCardsSettled(timeoutMs = 4000) {
  if (!telling) return Promise.resolve()
  let timer = null
  const ceiling = new Promise(resolve => { timer = setTimeout(resolve, timeoutMs) })
  return Promise.race([telling, ceiling]).then(() => clearTimeout(timer))
}
