import { track } from './track'
import { isGuest } from './guest'

// ── 本乗車券 — who keeps the card, and from which ask (plan 366) ────────
// A guest who makes an account keeps their user id: nothing on the server
// says it happened, and with Google on the web the page leaves and comes
// back, so nothing in memory saw it either. So the device notes the guest
// it holds and the last ask it showed them, and when the same id comes
// back as an account, `account_claimed` says so, once, and from where.
const KEY = 'tsuji.guest'

// Settings' slip is always there: a claim that no ask came before is its.
const ALWAYS_OPEN = 'settings'

function read() {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY))
    return kept?.id ? kept : null
  } catch {
    return null
  }
}

function write(note) {
  try {
    if (note) localStorage.setItem(KEY, JSON.stringify(note))
    else localStorage.removeItem(KEY)
  } catch { /* not kept: this claim goes uncounted */ }
}

/** The guest was just shown a way to keep the card: 'boarding', 'today',
 *  'finish' or 'settings'. The last one shown is the one credited. */
export function noteClaimDoor(from) {
  const note = read()
  if (note) write({ ...note, from })
}

/** Called with every session the auth client gives (App.jsx). */
export function watchClaim(session) {
  const note = read()
  const id = session?.user?.id
  if (isGuest(session)) {
    if (note?.id !== id) write({ id })
    return
  }
  if (!note) return
  write(null)
  if (note.id === id) track('account_claimed', { from: note.from ?? ALWAYS_OPEN })
}
