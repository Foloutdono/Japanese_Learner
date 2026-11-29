// ── 主 — which cards the gate boards, kept per browser (plan 199, 341) ──
// The main flashcards are the default (plan 199), so what is kept is the
// learner leaving them: '0' is every mode, and nothing kept (a first
// visit, a private window, the '1' an earlier build wrote) is the main
// cards. The gate's switch (components/station/GateCard) and the widget
// (components/chrome/NativeBridge, plan 341) read the one choice, so the
// widget counts and boards what the gate would.
const MAIN_KEY = 'tsuji.gateMain'
const CHANGED = 'tsuji:gate-main'

export function readMain() {
  try {
    return window.localStorage.getItem(MAIN_KEY) !== '0'
  } catch {
    return true
  }
}

export function writeMain(on) {
  try {
    if (on) window.localStorage.removeItem(MAIN_KEY)
    else window.localStorage.setItem(MAIN_KEY, '0')
  } catch { /* private window: the choice lasts the visit */ }
  window.dispatchEvent(new Event(CHANGED))
}

/** Told when the choice is written, so what is planned from it (the
 *  widget) is planned again. Returns the way to stop listening. */
export function onMainChange(handler) {
  window.addEventListener(CHANGED, handler)
  return () => window.removeEventListener(CHANGED, handler)
}
