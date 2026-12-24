import { useSyncExternalStore } from 'react'

// ── 郵便受け — the mailbox sheet, open or not (plan 347) ────────────
// The pass's sheet (the HUD's right door) and the desk rail's row open it;
// App renders the sheet beside <Routes/> (components/mailbox/
// MailboxSheet.jsx), for the status sheet's reason: it opens from the
// chrome, outside every screen. Same shape as stores/feedbackSheet: a
// value and a set of listeners. The count of letters is not here:
// it is /api/profile's `mailboxUnread` (stores/profileSummary).
const listeners = new Set()
let open = false

function notify() { listeners.forEach(fn => fn()) }
function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) }

export function openMailbox() {
  if (open) return
  open = true
  notify()
}

export function closeMailbox() {
  if (!open) return
  open = false
  notify()
}

export function useMailboxOpen() {
  return useSyncExternalStore(subscribe, () => open, () => false)
}

// The count on the pass's sheet and the rail's row: 9+ past nine.
export function mailCount(n) {
  return n > 9 ? '9+' : String(n)
}
