import { useState } from 'react'
import { SHEET, clampCount } from '../domain/drill'

// ── 練習帳 — how many kanji a dealt sheet holds (plan 353b) ─────────
// One to five, chosen on the drill's station or its page in the
// practice sheet, and kept on the device so the next sheet is dealt the
// same: a preference of the hand, not of the account, read at once.

const KEY = 'drill.count'

export function readDrillCount() {
  try {
    const kept = localStorage.getItem(KEY)
    return kept == null ? SHEET : clampCount(kept)
  } catch {
    return SHEET
  }
}

export function useDrillCount() {
  const [count, setCount] = useState(readDrillCount)
  function choose(n) {
    const next = clampCount(n)
    setCount(next)
    try { localStorage.setItem(KEY, String(next)) } catch { /* a private window keeps nothing */ }
  }
  return [count, choose]
}
