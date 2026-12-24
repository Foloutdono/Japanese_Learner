import { useSyncExternalStore } from 'react'

// ── 定期入れ — the pass, opened (plan 361) ──────────────────────────
// The HUD's right door opens it on a phone; App renders the sheet beside
// <Routes/> (components/chrome/PassSheet.jsx) for the mailbox's reason:
// it opens from the chrome, outside every screen. Same shape as
// stores/mailbox: a value and a set of listeners.
const listeners = new Set()
let open = false

function notify() { listeners.forEach(fn => fn()) }
function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) }

export function openPass() {
  if (open) return
  open = true
  notify()
}

export function closePass() {
  if (!open) return
  open = false
  notify()
}

export function usePassOpen() {
  return useSyncExternalStore(subscribe, () => open, () => false)
}
