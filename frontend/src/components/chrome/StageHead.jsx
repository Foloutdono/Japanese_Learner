import { Leave } from './Bar'
import { HudPass } from './Hud'
import { RunHelp } from './RunHelp'
import { LeaveKey } from './DeskKeys'
import { useDesk } from '../../hooks/useDesk'
import { useLang } from '../../LangContext'
import { useEscHeld } from '../../stores/escHold'

// ── The head of a run (plan 068; used from plan 070) ──────────
// Both bars have left; this row is what a session keeps: the way out
// (‹ Gate, ‹ Kanji, ‹ Practice), where you are in two registers, the
// remaining count as a gold pill, and the same pocket pass the HUD
// shows — the balance, inside the run (plan 069).
//
// `aside` is a screen's own control in the row, before the pass — the
// writing-practice toggle a kanji session keeps (plan 070).
//
// `pass` is on by default, and on the desk a run that spends nothing
// still keeps it: a learner deciding what to do next is exactly who
// wants to see what is left. It comes off only where the surface is a
// whole mode outside the fare: the practice sessions and the exam
// runner (docs/design/mobile/README.md).
//
// ── One row, on a phone (plan 361) ──
// The owner found the head and the hint pills under it took too much of
// a phone's screen, and picked "Hints under the thumb" of the canvas
// "Tsuji — the two bars". Below the desk the head is one row of 44px:
// the way out, the name with what counts beside it (the remaining
// figure; the `sub` only where `keepSub` says it is told nowhere else:
// a race's clock, a drill's kanji, a game's level), and `menu`, the
// three dots that hold what was pressed here (study/RunMenu.jsx). The
// balance is the floor's (study/RunConsole.jsx), and the mode is the
// card's foot's to say. `aside` still stands before the dots, for what
// is read and never pressed (a clock, the lives left).
//
// On the desk Esc takes the way out too (plan 115, DeskKeys), its cap
// printed on it -- unless a door in the run's side holds the key
// (stores/escHold, plan 123), when the cap goes: it said "leave" while
// Esc closed the entry.
// `keys` off (plan 126): the run's panels list the keys, so the way out
// prints no cap there. They list them behind `help`, a "?" in this row
// (RunHelp, from stores/runKeys), which a run on the panels turns on.
//
// 両端 -- doors at the ends, the place in the middle (2026-10-20, the
// owner's pick C of the canvas "Tsuji -- the run's head, centred"). The
// name used to start wherever the way out ended, so it stood off the
// screen's middle by however long "‹ Niveaux" or "‹ Pratique" was. Now
// the row is three: the way out at one end, what you can press at the
// other (the screen's `aside`, the "?", the pass), both ends growing
// alike so the name stands on the middle, and under the name everything
// that counts -- the sub and the remaining pill. The way out is its chevron alone, its place kept
// as its name and its tooltip, since a lone ‹ is what leaves a run on
// every phone; `leaveWord` prints the word for a way out that is not a
// way back (the first ride's Passer).
export function StageHead({ onLeave, leaveLabel, leaveWord = false, where, sub, keepSub = false, remaining, pass = true, onPass, aside, menu = null, keys = true, help = false }) {
  const desk = useDesk()
  const { t } = useLang() ?? {}
  const held = useEscHeld()
  const esc = desk && !held && keys
  if (!desk) {
    return (
      <div className="stage__head stage__head--row">
        <span className="stage__end">
          <Leave onClick={onLeave} bare={!leaveWord} title={leaveWord ? undefined : leaveLabel}>
            {leaveWord ? leaveLabel : <span className="sr-only">{leaveLabel}</span>}
          </Leave>
        </span>
        <span className="stage__where">
          <h1 className="stage__where-jp">{where}</h1>
          {keepSub && sub && <span className="stage__where-latin">{sub}</span>}
          {remaining != null && <span className="stage__where-latin stage__left">{remaining}</span>}
        </span>
        <span className="stage__end stage__end--end">{aside}{menu}</span>
      </div>
    )
  }
  const counts = sub || remaining != null
  return (
    <div className="stage__head">
      <span className="stage__end">
        <Leave onClick={onLeave} keys={esc ? 'Escape' : undefined} bare={!leaveWord} title={leaveWord ? undefined : leaveLabel}>
          {leaveWord ? leaveLabel : <span className="sr-only">{leaveLabel}</span>}
          {esc && <kbd className="desk-kbd" aria-hidden="true">{t?.keyEscape}</kbd>}
        </Leave>
      </span>
      <LeaveKey onLeave={onLeave} />
      <span className="stage__where">
        <h1 className="stage__where-jp">{where}</h1>
        {counts && (
          <span className="stage__where-line">
            {sub && <span className="stage__where-latin">{sub}</span>}
            {remaining != null && <span className="today-remaining">{remaining}</span>}
          </span>
        )}
      </span>
      <span className="stage__end stage__end--end">
        {aside}
        {help && <RunHelp />}
        {pass && <HudPass onClick={onPass} />}
      </span>
    </div>
  )
}
