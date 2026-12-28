import { useEffect } from 'react'

/**
 * Keep the screen on while `active`. A round of quick answer (plan 371)
 * is a minute of talking with no finger on the glass, and a phone locks
 * after thirty seconds of that. The browser drops the lock by itself when
 * the page is hidden; one that has no such lock keeps its own habits.
 */
export function useWakeLock(active) {
  useEffect(() => {
    if (!active || !navigator.wakeLock?.request) return undefined
    let lock = null
    let over = false
    navigator.wakeLock.request('screen').then(held => {
      if (over) held.release().catch(() => {})
      else lock = held
    }, () => {})
    return () => {
      over = true
      lock?.release().catch(() => {})
    }
  }, [active])
}
