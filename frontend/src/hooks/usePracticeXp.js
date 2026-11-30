import { useCallback, useState } from 'react'
import { applyXpGain } from '../stores/profileSummary'
import { reconcileCredits } from '../stores/credits'
import { countXp } from '../stores/runTally'

// ── The fare on a practice run ──────────────────────────────
// Reading, translation, comprehension, dictation and the exam grade an
// answer without scheduling a card, so nothing goes through
// useReviewGates. The grading endpoints pay the fare instead
// (srs.award_practice) and report it top-level in review()'s own
// shape, and this hook is the half of useReviewGates that turns that
// into what a card run shows: the level bar moving (applyXpGain, the
// one running total every level bar reads) and XpToast's tick and
// announcement — or the level-up's pass, when the gain crosses a line.
//
// `leveledUp` comes from applyXpGain's running total, not from the
// response, for the same reason useReviewGates ignores the preview's:
// the server judged this one answer against the ledger, and the cache
// has seen every gain since the last fetch.
//
// Returns { toast, toastDone, pay }: pass `toast`/`toastDone` to
// StudyStage, and call `pay(response, quality)` on a graded answer. It
// takes the response's `credits` too, the balance a practice unit's
// fare left (plan 342).
//
// The fare also goes on this run's tally (stores/runTally, plan 129),
// the XP the desk's session panel prints: the run counted the answer
// when it was rated, and the fare joins it here. A run that keeps no
// tally (the exam) adds to one nobody reads, and the next run's start
// clears it.
export function usePracticeXp() {
  const [toast, setToast] = useState(null)

  const pay = useCallback((response, quality = null) => {
    // The unit's credits (plan 342): a graded sentence, text, scenario or
    // paper costs its fare, and the response carries the balance it left
    // in a review's own shape, which the HUD takes as a card run's does.
    if (response?.credits) reconcileCredits(response.credits)
    const amount = typeof response?.xp_earned === 'number' ? response.xp_earned : 0
    if (amount <= 0) return
    const { leveledUp, newLevel } = applyXpGain({ amount })
    countXp(amount)
    setToast({ amount, id: Date.now(), leveledUp, newLevel, quality })
  }, [])

  const toastDone = useCallback(() => setToast(null), [])

  return { toast, toastDone, pay }
}
