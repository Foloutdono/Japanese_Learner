import { useSyncExternalStore } from 'react'

// ── 難所 — the cards whose page was opened today (plan 367) ─────────
// A card missed four times or more opens a page when it is missed again
// (components/study/MissPage), once a day per card: the first miss of
// the day is told, the next ones that day are a learning step doing its
// work. While it is on this list a word comes back over its sentence
// (components/study/CardStrip); the day after, it is asked bare.
//
// Kept on the device under the learner's id, so a reload in the middle
// of a run remembers. The day is the learner's own date. Card ids are
// the app's: nothing a learner typed is here. A browser that keeps
// nothing remembers for the visit.
const KEY = 'tsuji.missedToday'

const listeners = new Set()
let state = null        // { user, day, ids: [] }

const localDay = (now = new Date()) =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`

const userOf = session => session?.user?.id ?? ''

function listFor(user, day = localDay()) {
  if (!state) {
    try {
      const kept = JSON.parse(window.localStorage.getItem(KEY) ?? 'null')
      if (kept && Array.isArray(kept.ids)) state = kept
    } catch { /* unreadable: an empty list */ }
  }
  if (state?.user !== user || state?.day !== day) state = { user, day, ids: [] }
  return state.ids
}

/** Whether `cardId`'s page was opened today, on this device. */
export function missedToday(cardId, session) {
  return Boolean(cardId) && listFor(userOf(session)).includes(cardId)
}

/** Its page was read: not again today. */
export function markMissedToday(cardId, session) {
  if (!cardId || missedToday(cardId, session)) return
  state = { ...state, ids: [...state.ids, cardId] }
  try { window.localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* the visit's, at worst */ }
  listeners.forEach(fn => fn())
}

function subscribe(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** `missedToday`, for a card on screen. */
export function useMissedToday(cardId, session) {
  return useSyncExternalStore(subscribe, () => missedToday(cardId, session), () => false)
}

/** Tests only: read the device's list again. */
export function resetMissedToday() {
  state = null
}
