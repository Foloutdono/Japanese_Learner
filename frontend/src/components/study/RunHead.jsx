import { useEffect, useState } from 'react'
import { useLang } from '../../LangContext'
import { useRunTally, tallyAccuracy } from '../../stores/runTally'
import { useProfileSummary } from '../../stores/profileSummary'
import { useCredits } from '../../stores/credits'
import { useEscHeld } from '../../stores/escHold'
import { xpClimb } from '../../domain/passCard'
import { deckShares, runMinutesLeft } from '../../domain/runHead'
import { Leave } from '../chrome/Bar'
import { LeaveKey } from '../chrome/DeskKeys'
import { RunHelp } from '../chrome/RunHelp'
import { FareFigure } from '../chrome/Hud'
import { useXpGain } from '../chrome/useXpGain'
import { Wave } from '../offers/icons'

// ── 机 — a run's head on the desk (plan 370) ────────────────────────
// The owner's pick A of the canvas "Tsuji: the computer version, redrawn":
// one row across the window over the page. At one end the way out and where
// the run is; in the middle how far it has come, a line of text over a thin
// track; at the other end what is done to the card in hand and to the run.
//
// It takes the place of the three panels' left column (plans 126, 129),
// which said the same things as eleven figures in two boxes: what the
// learner reads during a run is how much is left and how it goes.
//
//   trip     { done, of }: a run that has a length (Today's queue, a text's
//            questions). The track is the share done. `marked: false` where
//            nothing says an answer was right (Speaking): no share is said.
//   stats    a deck's { new, learning, mastered, total }: a run that has no
//            end. The track is the deck by its three stages, named.
//   neither  a practice run: the track is the climb to the next level,
//            which is what each answer moves.
//   label    (n) → what the figures count where it is not a card ("sentences").
export function RunHead({ onLeave, leaveLabel, leaveWord = false, where, sub, trip, stats, label, records, onPass, children }) {
  const { t } = useLang()
  const held = useEscHeld()
  return (
    <header className="desk-runhead">
      <span className="desk-runhead__place">
        <Leave
          onClick={onLeave} bare={!leaveWord} keys={held ? undefined : 'Escape'}
          title={leaveWord ? undefined : `${leaveLabel}${held ? '' : ` (${t.keyEscape})`}`}
        >
          {leaveWord ? leaveLabel : <span className="sr-only">{leaveLabel}</span>}
        </Leave>
        <LeaveKey onLeave={onLeave} />
        <span className="desk-runhead__where">
          <h1 className="desk-runhead__name">{where}</h1>
          {sub && <span className="desk-runhead__sub">{sub}</span>}
        </span>
      </span>
      {records ? <RunTrack trip={trip} stats={stats} label={label} /> : <span />}
      <span className="desk-runhead__acts">
        {children}
        <RunHelp />
        {onPass && <Balance onPass={onPass} />}
      </span>
    </header>
  )
}

// What is left to ride on, a door to the balance as the phone's floor has
// it (RunConsole.jsx); nothing on a plan without a count.
function Balance({ onPass }) {
  const { t } = useLang()
  const credits = useCredits()
  const balance = credits?.unlimited ? null : credits?.balance
  if (balance == null) return null
  return (
    <button
      type="button" className={`desk-runhead__bal${balance <= 5 ? ' desk-runhead__bal--low' : ''}`} onClick={onPass}
      aria-label={[t.passLabel, t.pvpCredits(balance)].join(' · ')} title={t.pvpCredits(balance)} aria-haspopup="dialog" data-guide="hud.pass"
    >
      <Wave />
      <b>{balance}</b>
    </button>
  )
}

function useClock(everyMs) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), everyMs)
    return () => clearInterval(id)
  }, [everyMs])
  return now
}

function RunTrack({ trip, stats, label }) {
  const { t } = useLang()
  const tally = useRunTally()
  const summary = useProfileSummary()
  const now = useClock(30000)
  const { gain, clear } = useXpGain(summary)
  const right = tallyAccuracy(tally)
  const minutes = trip ? runMinutesLeft(tally, trip.of - trip.done, now) : null
  const shares = trip ? null : deckShares(stats)
  const { into, span, share } = xpClimb(summary)
  const filled = trip ? (trip.of > 0 ? Math.min(1, trip.done / trip.of) : 0) : share
  return (
    <div className="desk-runhead__run" role="group" aria-label={t.deskRunLabel}>
      <span className="desk-runhead__line">
        {trip ? (
          <span className="desk-runhead__far"><b>{trip.done}</b> {t.runOf(trip.of)}</span>
        ) : shares ? (
          shares.map(s => (
            <span key={s.stage} className={`desk-runhead__stage desk-runhead__stage--${s.stage}`}><b>{s.count}</b> {t[s.label]}</span>
          ))
        ) : (
          <span className="desk-runhead__far"><b>{t.levelShort} {summary?.level ?? ''}</b></span>
        )}
        {minutes != null && <span className="desk-runhead__note">{t.runMinutesLeft(minutes)}</span>}
        <span className="desk-runhead__figs">
          {!trip && tally.reviewed > 0 && <span><b>{tally.reviewed}</b> {(label ?? t.selfReviews)(tally.reviewed)}</span>}
          {right !== null && trip?.marked !== false && <span><b>{right}%</b> {t.runRight}</span>}
          <span className="desk-runhead__xp">
            {tally.xp > 0 && <><b>+{tally.xp}</b> XP</>}
            <FareFigure gain={gain} className="hud-fare desk-runhead__fare" onEnd={clear} />
          </span>
        </span>
      </span>
      {shares ? (
        <span className="desk-runhead__track" aria-hidden="true">
          {shares.map(s => s.count > 0 && (
            <span key={s.stage} className={`desk-runhead__part desk-runhead__part--${s.stage}`} style={{ flexGrow: s.count }} />
          ))}
        </span>
      ) : (
        <span
          className="desk-runhead__track" role="progressbar" aria-label={trip ? t.deskRunLabel : t.level}
          aria-valuemin={0} aria-valuemax={trip ? trip.of : span} aria-valuenow={trip ? trip.done : into}
        >
          <span className="desk-runhead__fill" style={{ '--run-far': filled }} />
        </span>
      )}
    </div>
  )
}
