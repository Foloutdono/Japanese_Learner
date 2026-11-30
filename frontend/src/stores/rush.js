import { utcToday } from '../domain/dayClear'

// ── 増発 — the rush notice, hidden for the day (plan 342) ─────────
// The comeback notice's rules (stores/comeback), for its sequel: the
// new cards a catch-up left behind stand on the gate as a notice, never
// a sheet over it. Closed with its ✕, it keeps out of the way until the
// next day (the queue's, UTC) on this device, and comes back while the
// server still offers it (core/rush.OFFER_DAYS). A browser that keeps
// nothing holds it for the visit.
const HIDDEN_KEY = 'tsuji.rushHidden'
let hiddenOn = null

/** Whether the rush notice was closed on this day. */
export function rushHidden(day = utcToday()) {
  if (hiddenOn === day) return true
  try { return window.localStorage.getItem(HIDDEN_KEY) === day } catch { return false }
}

/** The rush notice was closed: out of the way for the rest of the day. */
export function hideRush(day = utcToday()) {
  hiddenOn = day
  try { window.localStorage.setItem(HIDDEN_KEY, day) } catch { /* the visit's, at worst */ }
}

// The offer is counted once a visit (rush_offer): going back and forth
// between the tabs mounts the notice again, and is not a second offer.
let counted = false

/** Whether this visit has counted the offer yet; the first ask counts it. */
export function countRushOffer() {
  if (counted) return false
  counted = true
  return true
}

/** Tests only: no notice closed, no offer counted. */
export function resetRush() {
  hiddenOn = null
  counted = false
  try { window.localStorage.removeItem(HIDDEN_KEY) } catch { /* nothing kept */ }
}
