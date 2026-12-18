import { useEffect, useSyncExternalStore } from 'react'
import { track } from '../lib/track'
import { apiJson } from '../lib/api'
import { useProfileSummary, refreshSummary } from './profileSummary'
import { PREF_KEYS, resolvePrefs } from '../domain/studyPrefs'

// ── 好み — the learner's switches (plan 348) ──────────────────────
// The rating bar's shape (stores/ratingScale.js): the profile is the
// source of truth (user_profiles.study_prefs, on the /api/profile every
// screen already fetches), so a switch follows the learner between
// devices, and localStorage mirrors the last answer so the first card of
// a session is drawn as the learner set it rather than corrected under
// them (a stage word that flashes before it hides has already told).

const KEY = 'tsuji.studyPrefs'

function read() {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? resolvePrefs(JSON.parse(raw)) : null
  } catch {
    // Private mode, blocked site data, a mangled value: no mirror.
    return null
  }
}

let mirrored = read()

function mirror(prefs) {
  mirrored = prefs
  try { localStorage.setItem(KEY, JSON.stringify(prefs)) } catch { /* see read() */ }
}

// The switches just flipped, until the profile says them back, so a
// switch answers the finger rather than the refetch.
let pending = null
const listeners = new Set()
const subscribe = l => { listeners.add(l); return () => listeners.delete(l) }
const getPending = () => pending
function setPending(next) {
  pending = next
  listeners.forEach(l => l())
}

// One save at a time, in the order flipped.
let saving = Promise.resolve()

/** { stage_before_reveal, kanji_tour, kana_tour } -- every switch a
 *  boolean, never null. */
export function useStudyPrefs() {
  const summary = useProfileSummary()
  const flipped = useSyncExternalStore(subscribe, getPending)
  const served = summary?.studyPrefs ? resolvePrefs(summary.studyPrefs) : null
  const servedKey = served ? JSON.stringify(served) : null
  useEffect(() => { if (servedKey) mirror(JSON.parse(servedKey)) }, [servedKey])
  return { ...resolvePrefs(served ?? mirrored), ...(flipped ?? {}) }
}

/** Turn one switch on or off, the mirror first so a reload during the
 *  request comes back to what the learner just chose. */
export function setStudyPref(key, on, session) {
  if (!PREF_KEYS.includes(key)) throw new Error(`unknown switch ${key}`)
  track('setting_change', { setting: key, value: on ? 'on' : 'off' })   // plan 218
  const mine = { ...(pending ?? {}), [key]: on }
  mirror({ ...resolvePrefs(mirrored), [key]: on })
  setPending(mine)
  const saved = saving.then(() => apiJson('/api/profile/learning', session, {
    method: 'PATCH',
    body: JSON.stringify({ studyPrefs: { [key]: on } }),
  }))
  saving = saved.catch(() => {})
  return saved
    .then(() => refreshSummary())
    .finally(() => { if (pending === mine) setPending(null) })
}
