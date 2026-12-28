import { useLang } from '../../LangContext'
import { useProfileSummary } from '../../stores/profileSummary'
import { useJourneyStatus } from '../../stores/journey'
import { useCredits, useClaimLanded } from '../../stores/credits'
import { openPass, usePassOpen } from '../../stores/passSheet'
import { useOnline } from '../../hooks/useOnline'
import { usePackState } from '../../stores/pack'
import { returned } from '../../stores/offlineWords'
import { useXpGain } from './useXpGain'
import { journeyModel, journeyPositions } from '../../domain/goalMath'
import { showsCap } from '../../domain/credits'
import { cardTier, xpClimb } from '../../domain/passCard'
import { StruckMark } from '../offers/StruckMark'
import { Wave } from '../offers/icons'
import { InfinitySign } from '../pass/InfinitySign'
import { mailCount } from '../../stores/mailbox'
import { playClick } from '../../lib/audio'
import { statusOf, showStatus } from './hudStatus'
import { StripRefill } from '../credits/RefillCard'

// ── 運行案内 — the HUD (plan 068; its two doors, plan 361) ───────────
// The bar across the top of every tab screen, on a phone: sumi, two
// registers of ink, no line colour. It had grown to seven objects (the
// gear, the envelope and its count, the goal's ring, its share, its
// drift, the level's mark, the balance) and five targets, and the owner
// found it hard to read. Since plan 361, the owner's pick B of the
// canvas "Tsuji — the two bars", it is two doors and a line:
//
//   goal    where you are going, said in words on two lines: the
//           destination and the share of its items done, then how the
//           journey stands ("100 days ahead"), in the state's ink. Tap →
//           the status sheet (components/journey/StatusSheet.jsx). With
//           no connection the second line says so and how many days the
//           device holds, and for a moment after it what went up
//           (plan 374), in the bar's own ink: nothing is wrong.
//   pass    what you carry: the balance, and the level on a plate, its
//           struck 辻 filled to the climb. A dot on the plate while
//           letters wait. Tap → the pass, opened (PassSheet.jsx): the
//           profile, the credits, the mailbox and the settings.
//   line    the bar's own foot, filled to the share done in the state's
//           ink, a tick where the plan stands today. It is the chrome's
//           edge too, so it is drawn with no journey to fill it.
//
// The desk has no bar: its rail holds the card (DeskPass.jsx).

// The figure itself: the amount, and a unit in the caption register so
// a bare number under a level roundel cannot be read as levels. `key`
// on the caller remounts it per gain so the rise replays; the caller
// clears its gain off this element's own animationend, never off a
// timer guessing at the CSS.
export function FareFigure({ gain, className, onEnd }) {
  if (!gain) return null
  return (
    <span
      key={gain.id}
      className={className}
      aria-hidden="true"
      onAnimationEnd={e => { if (e.animationName === 'hud-fare') onEnd() }}
    >
      +{gain.delta}<span className="hud-fare__unit">xp</span>
    </span>
  )
}

// The journey as the bar reads it: the words of the goal's door, and the
// line's two marks. Nothing for a learner with no contract yet, unless
// the network is gone, which the bar always owns up to.
function useGoalReading() {
  const { t } = useLang()
  const online = useOnline()
  const days = usePackState()?.days
  const sent = returned.use()
  const { data } = useJourneyStatus()
  const model = data ? journeyModel(data) : null
  const panel = statusOf(model)
  const goal = panel && model.hasGoal ? data.goalLevel : null
  const { youF, planF } = goal ? journeyPositions(data, model) : { youF: 0, planF: null }
  const says = !panel ? null
    : panel.days == null ? t.hudStatus[panel.status]
      : panel.status === 'ahead' ? t.hudAhead(panel.days) : t.hudLate(panel.days)
  return {
    goal,
    status: online && !sent ? panel?.status : 'offline',
    says: !online ? (days ? t.hudOfflineDays(days) : t.hudOffline) : sent ? t.hudBack(sent) : says,
    pct: t.percent(Math.floor(youF)),
    state: panel?.status,
    youF, planF,
  }
}

function GoalDoor({ goal, status, says, pct }) {
  const { t } = useLang()
  if (!says) return null
  return (
    <button
      type="button"
      className={`hud__goal hud__st--${status}`}
      onClick={() => { playClick(); showStatus() }}
      aria-label={[t.hudStatusLabel, goal, goal && pct, says].filter(Boolean).join(' · ')}
      aria-haspopup="dialog"
      data-guide="hud.status"
    >
      {goal && <span className="hud__dest">{goal}<b>{pct}</b></span>}
      <span className="hud__says">{says}</span>
    </button>
  )
}

// The bar's foot: the share done, and where the plan stands today.
function GoalLine({ goal, state, youF, planF }) {
  return (
    <span className={`hud__line${goal ? ` hud__st--${state}` : ''}`} aria-hidden="true">
      {goal && <i className="hud__done" style={{ width: `${youF}%` }} />}
      {planF != null && <i className="hud__plan" style={{ '--plan': `${planF}%` }} />}
    </span>
  )
}

// What the learner carries. The plate's inks are the bar's, not the
// card's plan: at this size the three materials read as three chips. A
// review's XP rises off the door's left edge, clear of the balance, and
// the card the refill charges drops out from under the plate.
function PassDoor() {
  const { t } = useLang()
  const summary = useProfileSummary()
  const credits = useCredits()
  const open = usePassOpen()
  const landed = useClaimLanded()
  const { gain, clear } = useXpGain(summary)
  // The figure flies over the goal's end: it waits for what came back to be read.
  const flying = returned.use() ? null : gain
  const { share } = xpClimb(summary)
  const balance = credits?.unlimited ? null : credits?.balance
  const unread = summary?.mailboxUnread ?? 0
  const label = [
    t.passLabel,
    summary && `${t.level} ${summary.level}`,
    credits?.unlimited ? t.cardUnlimited : balance != null && t.pvpCredits(balance),
    unread > 0 && `${t.mbxTitle} — ${t.mbxUnread(unread > 9 ? mailCount(unread) : unread)}`,
  ].filter(Boolean).join(' · ')
  return (
    <button
      type="button"
      className={`hud__pass${flying ? ' hud__pass--gain' : ''}`}
      onClick={() => { playClick(); openPass() }}
      aria-label={label}
      aria-haspopup="dialog"
      aria-expanded={open}
      data-guide="hud.pass"
    >
      {balance != null && (
        <span className={`hud__bal${balance <= 5 ? ' hud__bal--low' : ''}`}>
          {landed > 0 && <i key={landed} className="hstrip__landed" aria-hidden="true" />}
          <Wave />
          <b>{balance}</b>
        </span>
      )}
      <span className="hud__plate" data-guide="hud.level">
        <StruckMark xp={share} className="hud__mark" />
        <b>{summary?.level ?? ''}</b>
        {unread > 0 && <i className="hud__dot" />}
        <StripRefill />
      </span>
      <FareFigure gain={flying} className="hud-fare" onEnd={clear} />
    </button>
  )
}

export function Hud({ away = false, arrive = false }) {
  const reading = useGoalReading()
  return (
    <header className={away ? 'hud hud--away' : arrive ? 'hud hud--arrive' : 'hud'}>
      <div className="hud__inner">
        <GoalDoor {...reading} />
        <PassDoor />
      </div>
      <GoalLine {...reading} />
    </header>
  )
}

// ── 帯 — the balance on a strip of the card (plan 173) ──────────────
// The card at pocket size, in the card's own stuff (domain/passCard.js's
// cardTier: white plastic and its band, charcoal, satin platinum): the
// contactless mark and the balance at the level's size, its cap a step
// under; ∞ drawn on a plan without one. The strip's edge goes warning at
// ≤5 and danger at 0 (plan 069). It was the HUD's until plan 361, with
// the level as its other half; a run's head keeps it on the desk
// (StageHead.jsx).

/** The balance half: the mark and the figure. */
function HudBalance({ onClick }) {
  const { t } = useLang()
  const credits = useCredits()
  const landed = useClaimLanded()
  const balance = credits?.unlimited ? null : credits?.balance
  const label = [t.passLabel, credits?.unlimited ? t.cardUnlimited : balance != null ? `${balance} / ${credits.cap}` : null].filter(Boolean).join(' · ')
  return (
    <button type="button" className="hstrip__bal" onClick={onClick} aria-label={label} title={label} data-guide="hud.pass">
      {landed > 0 && <i key={landed} className="hstrip__landed" aria-hidden="true" />}
      <Wave />
      {credits?.unlimited && <span className="hstrip__fig hstrip__fig--inf"><InfinitySign /></span>}
      {balance != null && (
        <span className="hstrip__fig">
          <b>{balance}</b>
          {showsCap(balance, credits.cap) && <small>/{credits.cap}</small>}
        </span>
      )}
    </button>
  )
}

function stripClass(credits, solo = false) {
  const balance = credits?.unlimited ? null : credits?.balance
  return [
    'hstrip', `hstrip--${cardTier(credits)}`,
    solo ? 'hstrip--solo' : '',
    balance != null && balance > 0 && balance <= 5 ? 'hstrip--low' : '',
    balance === 0 ? 'hstrip--out' : '',
  ].filter(Boolean).join(' ')
}

export function HudPass({ onClick }) {
  const credits = useCredits()
  return (
    <div className={stripClass(credits, true)}>
      <HudBalance onClick={onClick} />
      <StripRefill />
    </div>
  )
}
