import { useNavigate } from 'react-router-dom'
import { useLang } from '../../LangContext'
import { useProfileSummary } from '../../stores/profileSummary'
import { useJourneyStatus } from '../../stores/journey'
import { useCredits, useClaimOffer, useClaimLanded, openBalance } from '../../stores/credits'
import { useOnline } from '../../hooks/useOnline'
import { useXpGain } from './useXpGain'
import { FareFigure } from './Hud'
import { statusOf, showStatus } from './hudStatus'
import { journeyModel } from '../../domain/goalMath'
import { CAP, showsCap, nextCreditClock } from '../../domain/credits'
import { cardTier, holderName, xpClimb } from '../../domain/passCard'
import { StruckMark } from '../offers/StruckMark'
import { CardFace, CardSkin } from '../pass/PassCard'
import { InfinitySign } from '../pass/InfinitySign'
import { playClick } from '../../lib/audio'
import { RefillPrint } from '../credits/RefillCard'
import { intlLocale } from '../../lib/locale'

// ── 定期券 — the learner's card at the rail's foot (plans 127, 173, 370) ──
// The HUD's three instruments, at the foot of the desk's rail. Plan 173
// carried the card in a holder, a case the rail's whole width with three
// doors cut in it; plan 370 (the owner's pick A of the canvas "Tsuji: the
// computer version, redrawn") made the rail a slim strip of pictograms, and
// the card itself stands at its foot, small, in its own material, over what
// it holds:
//
//   the card     its stuff (white with the band, charcoal, platinum), the
//                level on it and the struck 辻 filled to the share of the
//                level climbed; the fare rises off it. → the profile.
//   the balance  the figure over the cap, ∞ on a plan without one, in the
//                warning ink at five or fewer and the danger ink at none,
//                what it counts under it and how full the card is.
//                → the balance sheet.
//   the journey  its lamp and the drift in days over what it is a drift
//                of, or the word alone. → the status sheet (showStatus).
//
// The card and its two figures stand in one holder: loose on the page's
// ground they were a stack of numbers that said nothing of themselves.
// Each is said in full to a screen reader and under the pointer, and on
// the sheet it opens. Desk only: the phone carries the same
// doors on its HUD.
//
// On arrival with credits the refill landed (plan 278), the card steps out
// beside the rail at the size its print is read at, is charged there -- the
// balance counting up (RefillPrint) -- and goes back, and the figure takes
// the new balance with a glint. It takes no pointer and nothing waits on it.
export function DeskPass() {
  const { t, lang } = useLang()
  const navigate = useNavigate()
  const summary = useProfileSummary()
  const { gain, clear } = useXpGain(summary)
  const credits = useCredits()
  const offer = useClaimOffer()
  const landed = useClaimLanded()
  const online = useOnline()
  const { data } = useJourneyStatus()

  const tier = cardTier(credits)
  const climb = xpClimb(summary)
  const n = v => v.toLocaleString(intlLocale(lang))
  const levelLabel = summary ? `${t.level} ${summary.level} · ${n(climb.into)} / ${n(climb.span)} xp` : t.profileTitle

  const unlimited = Boolean(credits?.unlimited)
  const balance = unlimited ? null : credits?.balance
  const cap = credits?.cap ?? CAP
  const low = balance != null && balance > 0 && balance <= 5
  const out = balance === 0
  // What the figure counts, or when the refill lands the next credit
  // (plan 141), or what it costs on Pro; Max's needs no counting.
  const next = balance != null && balance < cap ? nextCreditClock(credits, lang) : null
  const note = unlimited ? t.cardNoCreditShort
    : next ? t.balanceRefillLine(next)
      : tier === 'pro' ? t.cardPerExercise : t.creditsUnit
  const balanceLabel = [t.passLabel, unlimited ? t.cardUnlimited : balance != null ? `${balance} / ${cap}` : null, note].filter(Boolean).join(' · ')

  // No contract yet (never onboarded): nothing to judge, no journey.
  const panel = online ? statusOf(data ? journeyModel(data) : null) : { status: 'offline', days: null }
  const word = panel && (panel.status === 'offline' ? t.hudOffline : t.hudStatus[panel.status])
  const drift = panel?.days ? t.hudDays(panel.days) : null
  const statusLabel = [t.hudStatusLabel, word, drift].filter(Boolean).join(' · ')

  const classes = ['desk-pass', `desk-pass--${tier}`, low ? 'desk-pass--low' : '', out ? 'desk-pass--out' : ''].filter(Boolean).join(' ')
  return (
    <div className={classes}>
      {offer && (
        <span className="desk-pass__refill">
          <CardFace tier={tier} name={holderName(summary)} level={summary?.level ?? ''} share={climb.share}>
            <RefillPrint key={offer.id} offer={offer} cap={cap} />
          </CardFace>
        </span>
      )}
      <button
        type="button"
        className={`desk-pass__card${gain ? ' desk-pass__card--gain' : ''}`}
        data-guide="hud.level"
        aria-label={levelLabel}
        title={levelLabel}
        onClick={() => { playClick(); navigate('/profile') }}
      >
        <CardSkin tier={tier} />
        <StruckMark xp={climb.share} etched={tier === 'max'} className="desk-pass__mark" />
        <b className="desk-pass__level">{summary?.level ?? ''}</b>
        <FareFigure gain={gain} className="hud-fare" onEnd={clear} />
      </button>
      <button
        type="button"
        className="desk-pass__cr"
        data-guide="hud.pass"
        aria-label={balanceLabel}
        title={balanceLabel}
        onClick={() => { playClick(); openBalance() }}
      >
        {landed > 0 && <i key={landed} className="desk-pass__landed" aria-hidden="true" />}
        {unlimited && <InfinitySign />}
        {balance != null && <span className="desk-pass__fig"><b>{balance}</b>{showsCap(balance, cap) && <small>/{cap}</small>}</span>}
        <small className="desk-pass__of">{t.creditsUnit}</small>
        {balance != null && <i className="desk-pass__left" aria-hidden="true" style={{ '--pass-left': Math.min(1, balance / cap) }} />}
      </button>
      {panel && (
        <button
          type="button"
          className={`desk-pass__st desk-pass__st--${panel.status}`}
          data-guide="hud.status"
          aria-label={statusLabel}
          title={statusLabel}
          onClick={() => { playClick(); showStatus() }}
        >
          <span className="desk-pass__fig"><i className="desk-pass__lamp" aria-hidden="true" />{drift ?? word}</span>
          {drift && <small className="desk-pass__of">{word}</small>}
        </button>
      )}
    </div>
  )
}
