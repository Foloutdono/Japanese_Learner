import { useEffect, useState } from 'react'
import { useLang } from '../../LangContext'
import { playClick } from '../../lib/audio'
import { countUse } from '../../lib/screenTrail'
import { track } from '../../lib/track'
import { countRushOffer, hideRush, rushHidden } from '../../stores/rush'
import { useDesk } from '../../hooks/useDesk'
import { ChevronIcon, CrossIcon } from '../ui/Icons'
import { RushSheet } from './RushSheet'

// ── 増発 — the rush notice (plan 342) ────────────────────────────
// The comeback notice's sequel, in its shape (ComebackLine, plan 254):
// the day a catch-up ends, the new cards it paused stand on the gate
// as one quiet row -- a ring, how many words were missed, and the way
// to the sheet that offers them back (RushSheet), which this row opens
// and nothing else does. Its ✕ closes it until the next day on this
// device (stores/rush); taken or lapsed, the offer leaves GET
// /api/today and the row goes with it.
//
// The offer is counted when the row is put before the learner
// (rush_offer, once a visit), the sheet opened and the row closed as
// the gate's uses (feature_use rush · open, hide).
//
// Props:
//   today    GET /api/today: its review.rush.offer, and the seconds a
//            review the sheet prices its minutes at
//   session
//   hold     a finish plays on the gate: the row waits for its rest

export default function RushLine({ today, session, hold = false }) {
  const { t } = useLang()
  const desk = useDesk()
  const [hidden, setHidden] = useState(() => rushHidden())
  const [open, setOpen] = useState(false)
  const offer = today?.review?.rush?.offer ?? null
  const shown = Boolean(offer) && !hidden && !hold
  const missed = offer?.missed ?? 0

  useEffect(() => {
    if (shown && countRushOffer()) track('rush_offer', { missed })
  }, [shown, missed])

  if (!shown) return null

  function show() {
    playClick()
    countUse('rush', 'open')
    setOpen(true)
  }

  function hide() {
    playClick()
    countUse('rush', 'hide')
    hideRush()
    setHidden(true)
  }

  return (
    <div className="tdy-cb tdy-rush">
      <button type="button" className="tdy-cb__open" onClick={show} aria-haspopup="dialog" data-action="rush-open">
        <span className="tdy-cb__ring tdy-rush__ring" aria-hidden="true" />
        <span className="tdy-door__what"><b>{missed}</b> {t.rushLineMissed(missed)}</span>
        <span className="tdy-door__go">{t.rushLineGo}<ChevronIcon direction="right" size={16} /></span>
      </button>
      <button
        type="button"
        className="tdy-cb__hide"
        onClick={hide}
        aria-label={t.rushHide}
        title={desk ? t.rushHide : undefined}
        data-action="rush-hide"
      >
        <CrossIcon size={14} />
      </button>
      {open && (
        <RushSheet
          offer={offer}
          secondsPerReview={today.seconds_per_review}
          session={session}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  )
}
