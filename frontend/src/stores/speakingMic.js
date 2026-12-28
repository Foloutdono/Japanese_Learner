import { useSyncExternalStore } from 'react'

// ── The microphone, as the learner answered it (plan 371) ───────────
// Quick answer asks once, on its first run, whether to record: 'on' or
// 'off', and null for never asked. Kept on the device, because it is the
// device's microphone: a phone may have it and a computer not.
const KEY = 'jp-speaking-mic'

let choice = read()
const listeners = new Set()

function read() {
  try {
    const kept = localStorage.getItem(KEY)
    return kept === 'on' || kept === 'off' ? kept : null
  } catch {
    return null
  }
}

export function setSpeakingMic(value) {
  choice = value
  try { localStorage.setItem(KEY, value) } catch { /* kept for this visit */ }
  listeners.forEach(fn => fn())
}

/** What the storage holds now, for a test that wrote it. */
export function reloadSpeakingMic() {
  choice = read()
  listeners.forEach(fn => fn())
}

function subscribe(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function useSpeakingMic() {
  return useSyncExternalStore(subscribe, () => choice, () => choice)
}
