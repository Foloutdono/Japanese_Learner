import { useRegisterRunKeys } from '../../stores/runKeys'

// ── 机 — the foot of a practice run's right page (plans 129, 131, 370) ──
// What stands under the breakdown: the asking (問, components/study/
// AskPanel.jsx), once the sentence on the page across is graded -- before
// that an answer to "what does this mean?" is the answer key, and the page
// itself is not open. It hands the run's keys to the head's "?" as well.
// A run passes it as StudyStage's `panel`, drawn only on the desk; a phone
// asks on a page of its own (components/study/AskPage.jsx, plan 197).
//
//   keys  [[cap, what it does], …]
//   ask   the asking's panel
export function RunLines({ keys = [], ask = null }) {
  useRegisterRunKeys(keys)
  return ask || null
}
