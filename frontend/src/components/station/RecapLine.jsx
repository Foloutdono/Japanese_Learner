import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLang } from '../../LangContext'
import { apiJson } from '../../lib/api'
import { playClick } from '../../lib/audio'
import { countUse } from '../../lib/screenTrail'
import { refreshSummary, useProfileSummary } from '../../stores/profileSummary'
import { useDesk } from '../../hooks/useDesk'
import { recapGain, recapShare } from '../../domain/recap'
import { ChevronIcon, CrossIcon } from '../ui/Icons'

// ── 週報 · 月報 — the recap's stub on Today (plan 345) ───────────────
// The owner's pick T3 of the canvas: the week (or the month) just ended
// at a glance, under the run's row -- the level as a small ring, the
// period's own share of it in paper over what was known in the stamp's
// red (the recap's dark look, since the row is a panel on the print),
// the share's evolution, the new words, kanji and grammar points, and
// the way to Profile › Recap, which opens on that period. Its ✕ closes
// it; either way the period is seen on the account (POST
// /api/recap/seen) and the stub does not come back until the next one.
//
// Only while GET /api/profile's `recapOffer` names a period (routes/
// recap.offer_open: its window, not seen, new cards in it), so a
// learner it has nothing for asks /api/recap nothing. Counted as the
// gate's uses (feature_use recap · open, hide).
//
// Props:
//   session
//   hold     a finish plays on the gate: the stub waits for its rest

export function RecapLine({ session = null, hold = false }) {
  const summary = useProfileSummary()
  const offer = summary?.recapOffer ?? null
  if (!offer || hold) return null
  return <Stub key={`${offer.period}:${offer.start}`} offer={offer} session={session} />
}

function Stub({ offer, session }) {
  const { t, lang } = useLang()
  const navigate = useNavigate()
  const desk = useDesk()
  const [data, setData] = useState(null)
  const [gone, setGone] = useState(false)

  useEffect(() => {
    let live = true
    apiJson(`/api/recap?period=${offer.period}&back=${offer.back}`, session)
      .then(answer => { if (live) setData(answer) })
      .catch(() => {})
    return () => { live = false }
  }, [offer.period, offer.back, session])

  if (gone || !data) return null

  function seen(action) {
    countUse('recap', action)
    setGone(true)
    apiJson('/api/recap/seen', session, {
      method: 'POST',
      body: JSON.stringify({ period: offer.period, start: offer.start }),
    })
      .then(() => refreshSummary())
      .catch(() => {})
  }

  function open() {
    playClick()
    seen('open')
    navigate(`/profile/recap?period=${offer.period}&back=${offer.back}`)
  }

  function hide() {
    playClick()
    seen('hide')
  }

  const share = recapShare(data, lang)
  const shareText = share.before ? `${share.before} → ${share.after}` : share.after
  const gain = kind => data.kinds?.find(k => k.kind === kind)?.gain ?? 0
  const words = gain('vocab')
  const kanji = gain('kanji')
  const grammar = gain('grammar')
  const when = offer.period === 'month' ? t.rcpOfferMonth : t.rcpOfferWeek

  return (
    <div className="tdy-cb tdy-recap">
      <button
        type="button"
        className="tdy-cb__open tdy-recap__open"
        onClick={open}
        data-action="recap-open"
        aria-label={t.rcpOfferAria(when, data.level, shareText, words, kanji, grammar)}
      >
        <span
          className="tdy-recap__ring"
          style={{ '--rcp-before': `${data.before}%`, '--rcp-after': `${data.after}%` }}
          aria-hidden="true"
        >
          <span className="tdy-recap__level">{data.level}</span>
        </span>
        <span className="tdy-recap__body" aria-hidden="true">
          <span className="tdy-recap__cap">{when} · {shareText}</span>
          {/* Each figure with its word, whole: a long month wraps between
              them, never inside one, and nothing is cut. */}
          <span className="tdy-recap__gains">
            <span className="tdy-recap__gain">{recapGain(words, lang)} <small>{t.rcpOfferWords}</small></span>{' '}
            <span className="tdy-recap__gain">{recapGain(kanji, lang)} <small>{t.rcpOfferKanji}</small></span>{' '}
            <span className="tdy-recap__gain">{recapGain(grammar, lang)}</span>
          </span>
          <span className="tdy-door__go">{t.rcpOfferGo}<ChevronIcon direction="right" size={16} /></span>
        </span>
      </button>
      <button
        type="button"
        className="tdy-cb__hide"
        onClick={hide}
        aria-label={t.rcpOfferHide}
        title={desk ? t.rcpOfferHide : undefined}
        data-action="recap-hide"
      >
        <CrossIcon size={14} />
      </button>
    </div>
  )
}
