import { useSyncExternalStore } from 'react'
import { api } from './origin'

// ── Is the server there? (plan 371) ─────────────────────────────────
// navigator.onLine says only that a route exists: a hotel's wifi, a
// tunnel's dead 4G and a server restarting all read "online". So the
// app's own requests say it (lib/api.js): one that got no answer puts the
// server out of reach, any answer brings it back. While it is out, the
// device answers what it can (lib/offline.js) without trying first, and a
// question with nothing on it is asked now and then until one lands.

const ASK_AFTER_MS = [4000, 8000, 15000, 30000]
const ASK_TIMEOUT_MS = 8000

let silent = false
// The browser said there is no network, and the server answered all the
// same (a VPN's adapter does this on Windows): it is not believed again
// until it next says so.
let lying = false
let asks = 0
let timer = null
const listeners = new Set()

const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false && !lying

/** The server cannot be reached, as far as this device knows. */
export const isOut = () => silent || offline()

// How many times the server has answered, so a page can tell whether it has
// had anything since it was opened (components/chrome/Reached.jsx).
let answers = 0
export const heardTimes = () => answers

let was = isOut()
function moved() {
  const now = isOut()
  if (now === was) return
  was = now
  listeners.forEach(fn => fn(now))
}

export function onReach(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** The same, for a screen. */
export const useOut = () => useSyncExternalStore(onReach, isOut, () => false)

function askLater() {
  if (timer || !isOut()) return
  timer = setTimeout(async () => {
    timer = null
    if (!isOut()) return
    if (document.visibilityState !== 'hidden') await ask()
    askLater()
  }, ASK_AFTER_MS[Math.min(asks, ASK_AFTER_MS.length - 1)])
  asks += 1
}

/** Ask the server whether it is there, now. Resolves to whether it is. */
export async function ask() {
  const controller = new AbortController()
  const late = setTimeout(() => controller.abort(), ASK_TIMEOUT_MS)
  try {
    const response = await fetch(api('/api/health'), { signal: controller.signal, cache: 'no-store' })
    // A hotel's sign-in page answers 200 to anything, in HTML, and a proxy
    // with nobody behind it 502 or 504: the server speaks JSON.
    if (response.status !== 502 && response.status !== 504 && await response.json()) { heard(); return true }
  } catch { /* still out */ } finally {
    clearTimeout(late)
  }
  unheard()
  return false
}

/** The server answered. */
export function heard() {
  answers += 1
  silent = false
  lying = typeof navigator !== 'undefined' && navigator.onLine === false
  asks = 0
  clearTimeout(timer)
  timer = null
  moved()
}

/** A request got no answer. */
export function unheard() {
  silent = true
  moved()
  askLater()
}

// Whatever just came back (the network, the app from the background) is
// worth a question at once rather than at the next turn.
function look() {
  moved()
  if (!isOut()) return
  asks = 0
  clearTimeout(timer)
  timer = null
  ask()
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => { lying = false; look() })
  window.addEventListener('offline', () => { lying = false; moved(); askLater() })
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') look() })
}

/** Tests only. */
export function resetReach() {
  clearTimeout(timer)
  timer = null
  silent = false
  lying = false
  asks = 0
  was = isOut()
}
