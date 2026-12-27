import { useContext } from 'react'
import { createPortal } from 'react-dom'
import { RunFootContext, RunPanelsContext } from './runPanels'

// ── 冊 — the keys of a step, in the desk frame's foot (plan 370) ──
// What moves a run on -- Next, a tour's gate, a browse's two arrows --
// stands under the pages on the desk, where the turn and the rating keys do
// (StudyStage's `.desk-run__foot`), so a hand has one place to press. On a
// phone it is the row the run draws in its own column. A step with a field
// in it stays on the card: the answer is written there.
//   here   false for one that is not a run's step at all (a tour replayed
//          in the lesson's sheet), which keeps its row where it is drawn.
export function RunFoot({ className = 'stage__foot', here = true, children }) {
  const panels = useContext(RunPanelsContext)
  const foot = useContext(RunFootContext)
  const row = <div className={className}>{children}</div>
  if (!here || !panels) return row
  return foot ? createPortal(row, foot) : null
}
