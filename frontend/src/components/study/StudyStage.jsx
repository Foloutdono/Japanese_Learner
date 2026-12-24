import { useState } from 'react'
import { StageHead } from '../chrome/StageHead'
import { LevelBar } from '../chrome/LevelBar'
import { XpToast } from '../rewards/XpToast'
import { openBalance } from '../../stores/credits'
import { useDesk } from '../../hooks/useDesk'
import { useLang } from '../../LangContext'
import { EntryDockContext } from './entryDock'
import { RunPanelsContext, RunConsoleContext } from './runPanels'
import { RunPanel } from './RunPanel'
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
// `side` is the desk's column beside the card (plan 114): the session
// panel on a card run (components/study/SessionPanel.jsx), the sentence
// breakdown on a graded practice run. Drawn only on the desk, where the
// stage makes room for it on the right (index.css, the 机 block); a
// phone never renders it, and a run that passes none gets the phone's
// single column centred on the desk as before. Inside a stage with a
// side, a revealed card docks its dictionary entry there (entryDock).
//
// `records` says the run rates and keeps a tally (stores/runTally): on
// the desk, with a side, the run then stands on three panels (plan 126,
// `.desk-run--panels`): at the left the session panel (RunPanel — this
// run's figures, the level bar as a row of it, the deck's composition
// from `progress`, the remaining count, which leaves the head) over the
// run's own `panel` (the card panel, components/study/CardPanel.jsx);
// the card in the middle with its tiles framed under it; the card's
// details at the right (`side`). The elements under it print no key
// caps (RunPanelsContext — the card panel lists the keys), and no level
// strip docks on the floor. The six card runs pass it, and since plan
// 129 the five practice runs do too (reading, translation, dictation,
// composition, comprehension): their `panel` is the run's lines
// (components/study/RunLines.jsx), their `side` the sentence's
// breakdown, the lesson or the text, and `recordsLabel` names what the
// figures count. A browse and the rides pass none, and keep the side
// alone. A phone reads nothing of it. A run whose batch failed stands an empty column
// (side={null}, plan 123) and no panels beside its error; `done` is the
// run's end, and one that rated nothing keeps no three zeros either
// (RunRecords).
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
// the head draws the card's flag after the screen's own aside
// (components/feedback/FeedbackSheet.jsx, CardFlag); null before the
// answer and after the rating, so the flag is there only while the
// card's answer is. Its sheet is App's (FeedbackHost). Beside it the
// eye that sets the card aside (plan 328, ./SetAside.jsx), whose sheet
// is App's too (SetAsideHost).
// `aside` is for what the learner presses (StageHead, 両端).
// `menu` (plan 361): below the desk the head is one row, and what was
// pressed in it, the report's two and the aside's switches, stands
// behind its three dots (./RunMenu.jsx, whose props these are). A run
// that passes one keeps its `aside` for the desk; one that passes none
// (a drill's clock) draws its aside on both. `keepSub` is StageHead's.
export function StudyStage({
  color, onLeave, leaveLabel, leaveWord, where, sub, keepSub = false, remaining, pass = true, aside,
  toast, onToastDone, className = '', levelBar = true, side, sideLabel, records = false, done = false,
  panel = null, progress = null, recordsLabel = null, meter = true, report = null, menu = null, children,
}) {
  const desk = useDesk()
  const { t } = useLang()
  const split = desk && side !== undefined
  const panels = split && records && side !== null
  const runConsole = !desk && records && meter !== false
  const classes = ['container', 'stage', className].filter(Boolean).join(' ')
  // 進級 (plans 142, 173): on the desk the level-up's card docks at the
  // top of a run's column rather than floating over it -- the left column
  // on three panels, whose level bar row it just topped off, else the
  // side. Held as state from the column's ref so the card is portalled
  // into the element that is actually standing.
  const [dock, setDock] = useState(null)
  return (
    <RunPanelsContext.Provider value={panels}>
    <RunConsoleContext.Provider value={runConsole}>
    <div className={split ? `screen desk-run${panels ? ' desk-run--panels' : ''}` : 'screen'}>
      {toast !== undefined && <XpToast toast={toast} onDone={onToastDone} dock={split ? dock : null} />}
      {panels && (
        <aside className="desk-run__left" aria-label={t.deskRunLabel} ref={setDock}>
          <RunPanel remaining={remaining} progress={progress} done={done} label={recordsLabel} />
          {panel}
        </aside>
      )}
      <main id="main-content" className={classes} style={color ? { '--line-color': color } : undefined}>
        <EntryDockContext.Provider value={split}>
          <StageHead
            onLeave={onLeave} leaveLabel={leaveLabel} leaveWord={leaveWord}
            where={where} sub={sub} keepSub={keepSub} remaining={panels ? undefined : remaining}
            pass={pass} onPass={openBalance} keys={!panels} help={panels}
            aside={!desk ? (menu ? null : aside)
              : report ? <>{aside}<CardSetAside card={report.card} /><CardFlag card={report.card} /></> : aside}
            menu={!desk && (menu || report) ? <RunMenu card={report?.card ?? null} {...menu} /> : null}
          />
          {runConsole && meter !== true && meter}
          {children}
        </EntryDockContext.Provider>
      </main>
      {/* The level bar, docked under whatever the stage docks (the
          rating bar, the field): the fare's home on a run, since the
          stage frame took the HUD away. See components/chrome/LevelBar.jsx.
          `levelBar={false}` is for the one phase that is bounded to the
          screen and can pay nothing — the comprehension passage. On the
          desk's panels the session panel draws it instead. */}
      {levelBar && !panels && (runConsole || (!desk && pass)
        ? <RunFloor onPass={pass ? openBalance : null} trip={runConsole} />
        : <LevelBar />)}
      {split && <RunSide label={sideLabel} color={color} ref={panels ? undefined : setDock}>{side}</RunSide>}
    </div>
    </RunConsoleContext.Provider>
    </RunPanelsContext.Provider>
  )
}

// The run's side column, and the line it is on (plan 115). It is the
// stage's sibling, not its child, so it does not inherit the stage's
// --line-color: what it holds (a breakdown's open rail, a word's
// underline) fell back to --accent, which is kana's vermillion, on
// every other line. It wears the run's colour itself; a docked
// dictionary entry keeps the dictionary's gold (.desk-entry). Exported
// for a run that is not a StudyStage — the exam runner draws its own.
// `ref` is the column's, for the level-up's pass to dock in (plan 142).
export function RunSide({ label, color, children, ref }) {
  return (
    <aside ref={ref} className="desk-run__side" aria-label={label} style={color ? { '--line-color': color } : undefined} data-guide="run.side">
      {children}
    </aside>
  )
}
