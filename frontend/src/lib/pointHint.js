import { useSyncExternalStore } from 'react'

// ── The translation run's point hint ─────────────────────────────
// Whether the grammar point a sentence was written for is shown over
// the English while the learner writes. Hidden unless switched on: the
// tag names the very construction the answer is meant to use, so with
// it up the exercise is half answered. Once the answer is in, the tag
// stays (it is checked or crossed by the tutor's word on it).
//
// One setting for the run, kept across visits like mute and speak on
// reveal (lib/audio/reveal.js), in a module of its own for the same
// reason: it is no part of settings.js, which the landing page bundles.

const KEY = 'jp-app-translation-point-hint'

// Off unless switched on.
function read() {
  if (typeof window === 'undefined') return false
  try { return window.localStorage.getItem(KEY) === '1' } catch { return false }
}

let on = read()
const listeners = new Set()

export function isPointHint() { return on }

export function setPointHint(value) {
  if (value === on) return
  on = value
  // Unavailable in private mode and under some policies: the switch
  // still holds for this session, it just won't persist.
  try { window.localStorage.setItem(KEY, on ? '1' : '0') } catch { /* not persisted */ }
  listeners.forEach(fn => fn())
}

export function togglePointHint() { setPointHint(!on) }

function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) }

export function usePointHint() { return useSyncExternalStore(subscribe, isPointHint, () => false) }
