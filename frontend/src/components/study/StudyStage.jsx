import { useState } from 'react'
import { StageHead } from '../chrome/StageHead'
import { LevelBar } from '../chrome/LevelBar'
import { XpToast } from '../rewards/XpToast'
import { openBalance } from '../../stores/credits'
import { useDesk } from '../../hooks/useDesk'
import { EntryDockContext } from './entryDock'
import { RunCardContext, RunConsoleContext, RunFootContext, RunPanelsContext } from './runPanels'
import { RunHead } from './RunHead'
import { CardKeys } from './CardKeys'
import { RunFloor } from './RunConsole'
import { CardFlag } from '../feedback/FeedbackSheet'
import { CardSetAside } from './SetAside'
import { RunMenu } from './RunMenu'

// ── The run's frame (plan 070) ────────────────────────────────
// The canvas's <main class="stage">: both bars have left, the head
// row is what a session keeps (‹ the way out, where you are, the
// remaining count, the pocket pass), and everything a screen puts
// inside — the progress hairline, the assist toggles, the card, the
// answer widget, the rating bar — stacks under it in one column. On
// a phone the card grows to fill the column and the rating bar docks
// on the bottom edge (index.css, the ≤768px block on .stage).
//
// A frame, deliberately, not a session: the six study screens keep
// their own useCardSession/useReviewGates wiring and per-mode logic
// (this plan re-skins the stage, not the session), and hand this
// component the head's words and the toast. Kana/Vocab/Kanji/Grammar/
// Study leave to their mode picker; Today leaves to the gate.
//
// ── 見開き — the desk's frame (plan 370) ──
// The owner's pick A of the canvas "Tsuji: the computer version, redrawn":
// a run is one card in the middle of the window, closed, and its answer
// opens it. A head across the window (RunHead), the page in the middle
// (this <main>: whatever the screen puts on a phone's stage stands on it),
// the page beside it (`side`, then `panel` at its foot), and the foot under
// both (`.desk-run__foot`), where the turn, the hints and the rating keys
// portal themselves (RunFootContext).
//
// Which of the two it is, closed or open, is the side's own: until there
// is something to read beside the card its content is a SealedPanel or
// nothing, and the sheet of styles keeps the page alone in the middle
// (index.css, `.desk-run--panels`, 三面's successor). So no run says it.
//
//   side     what is read beside the card once it is answered: its entry
//            (SessionPanel), a sentence's breakdown, a lesson, a text. Null
//            where a batch failed, undefined where there is none. Inside a
//            stage with a side a revealed card docks its entry there
//            (entryDock).
//   panel    the asking under it (RunLines, the tour's), a practice run's.
//   card     the card in hand (RunCardContext): what each rating would do
//            stands on its key, and its meaning heads the page beside it.
//   keys     what its keyboard does (CardKeys), listed behind the head's ?.
//   trip     { done, of }, progress, recordsLabel: what the head counts
//            (RunHead says which it draws).
//   records  the run rates and keeps a tally (stores/runTally).
//
// Below the desk a run with `records` wears the console instead (plan
// 174, components/study/RunConsole.jsx): the level on the floor in place
// of the level bar, and no hairline of its own (RunConsoleContext). The
// console's meter under the head (a segment a rating) is gone since plan
// 326, the owner's call, to give the card's strip its room: the head's
// remaining pill says the count, or a practice run's score, again.
// `meter={false}` keeps a run on the old floor: the comprehension run,
// whose answers are graded together at its end. A node for `meter`
// stands under the head (the conversation's route and stub, plan 237),
// null for nothing there yet; the floor stays the console's.
// `report` (plan 222, door B): `{ card }` once a card is answered, and
// the head draws the card's flag (components/feedback/FeedbackSheet.jsx,
// CardFlag); null before the answer and after the rating, so the flag is
// there only while the card's answer is. Its sheet is App's
// (FeedbackHost). Beside it the eye that sets the card aside (plan 328,
// ./SetAside.jsx), whose sheet is App's too (SetAsideHost).
// `aside` is for what the learner presses (StageHead, 両端).
// `menu` (plan 361): what else can be pressed in a run's head, behind one
// button (./RunMenu.jsx, whose props these are): on a phone always, on the
// desk where it opens Personalize, so a head there holds one button for
// how the run goes and not three. A run that passes none, or none of the
// personalizing, draws its aside. `keepSub` is StageHead's.
export function StudyStage({
  color, onLeave, leaveLabel, leaveWord, where, sub, keepSub = false, remaining, pass = true, aside,
  toast, onToastDone, className = '', levelBar = true, side, sideLabel, records = false,
  panel = null, card = null, keys = 'card', trip = null, progress = null, recordsLabel = null, meter = true, report = null, menu = null, children,
}) {
  const desk = useDesk()
  const classes = ['container', 'stage', className].filter(Boolean).join(' ')
  // Held as state from its ref, so what is portalled there goes into the
  // element that is actually standing.
  const [foot, setFoot] = useState(null)
  if (desk) {
    const tuned = Boolean(menu?.session)
    return (
      <RunPanelsContext.Provider value>
      <RunCardContext.Provider value={card}>
      <RunFootContext.Provider value={foot}>
      <EntryDockContext.Provider value={side !== undefined}>
        <div className="screen desk-run desk-run--panels" style={color ? { '--line-color': color } : undefined}>
          {toast !== undefined && <XpToast toast={toast} onDone={onToastDone} />}
          <RunHead
            onLeave={onLeave} leaveLabel={leaveLabel} leaveWord={leaveWord} where={where} sub={sub}
            records={records} trip={trip} stats={progress} label={recordsLabel} onPass={pass ? openBalance : null}
          >
            {report && <><CardSetAside card={report.card} /><CardFlag card={report.card} /></>}
            {tuned ? <RunMenu {...menu} /> : aside}
          </RunHead>
          <main id="main-content" className={`${classes} stage--leaf`} style={color ? { '--line-color': color } : undefined}>{children}</main>
          {card && <CardKeys keys={keys} />}
          {side != null && <RunSide label={sideLabel} color={color}>{side}{panel}</RunSide>}
          <div className="desk-run__foot" ref={setFoot} />
        </div>
      </EntryDockContext.Provider>
      </RunFootContext.Provider>
      </RunCardContext.Provider>
      </RunPanelsContext.Provider>
    )
  }
  const runConsole = records && meter !== false
  return (
    <RunConsoleContext.Provider value={runConsole}>
    <div className="screen">
      {toast !== undefined && <XpToast toast={toast} onDone={onToastDone} />}
      <main id="main-content" className={classes} style={color ? { '--line-color': color } : undefined}>
        <StageHead
          onLeave={onLeave} leaveLabel={leaveLabel} leaveWord={leaveWord}
          where={where} sub={sub} keepSub={keepSub} remaining={remaining}
          aside={menu ? null : aside}
          menu={menu || report ? <RunMenu card={report?.card ?? null} {...menu} /> : null}
        />
        {runConsole && meter !== true && meter}
        {children}
      </main>
      {/* The level bar, docked under whatever the stage docks (the
          rating bar, the field): the fare's home on a run, since the
          stage frame took the HUD away. See components/chrome/LevelBar.jsx.
          `levelBar={false}` is for the one phase that is bounded to the
          screen and can pay nothing — the comprehension passage. */}
      {levelBar && (runConsole || pass
        ? <RunFloor onPass={pass ? openBalance : null} trip={runConsole} />
        : <LevelBar />)}
    </div>
    </RunConsoleContext.Provider>
  )
}

// The run's side, and the line it is on (plan 115). It is the stage's
// sibling, not its child, so it does not inherit the stage's --line-color:
// what it holds (a breakdown's open rail, a word's underline) fell back to
// --accent, which is kana's vermillion, on every other line. It wears the
// run's colour itself; a docked dictionary entry keeps the dictionary's
// gold (.desk-entry). Exported for a run that is not a StudyStage — the
// exam runner draws its own.
export function RunSide({ label, color, children, ref }) {
  return (
    <aside ref={ref} className="desk-run__side" aria-label={label} style={color ? { '--line-color': color } : undefined}>
      {children}
    </aside>
  )
}
