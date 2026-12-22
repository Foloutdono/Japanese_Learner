import { useState } from 'react'

// ── 練習帳 — the written sheet's paper (plan 353e) ──────────────────
// Washi, the sheet's own tint, or white, for a printer that should spend
// no ink on a tint (the owner: "the yellow background is not adapted for
// printing"). Kept on the device: a preference of the printer at hand,
// not of the account, read at once.

const KEY = 'drill.white'

export function readDrillWhite() {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

export function useDrillWhite() {
  const [white, setWhite] = useState(readDrillWhite)
  function choose(on) {
    setWhite(on)
    try { localStorage.setItem(KEY, on ? '1' : '0') } catch { /* a private window keeps nothing */ }
  }
  return [white, choose]
}
