import { useState } from 'react'
import { useLang } from '../../LangContext'
import { apiJson } from '../../lib/api'
import { playClick, playUi } from '../../lib/audio'
import { intlLocale } from '../../lib/locale'
import { refreshToday } from '../../stores/today'
import { useJourneyStatus } from '../../stores/journey'
import { arrivals, choiceKind, fortnight, minutesFor, peakOf, scaleOf } from '../../domain/rushProjection'
import { Sheet } from '../chrome/Sheet'
import { ForwardIcon } from '../ui/Icons'
import { useDesk } from '../../hooks/useDesk'
import { useRadioWalk, radioTab } from '../../hooks/useRadioWalk'

// ── 増発 — the rush sheet (plan 343, the owner's pick A) ──────────
// The comeback sheet's sequel (ComebackSheet, plan 217): the day a
// catch-up ends, the new cards it paused are offered back. One line of
// welcome, how many words stayed at the station, then a figure a day
// on top of the pace as the service cards Settings draws (.svc): half
// the pace (gently), the pace (the double) and twice it (full speed),
// each with the days it takes. Under them, what the choice does:
//
//   the arrival   the goal's date at the pace, without the rush and
//                 with it (domain/rushProjection.arrivals, the journey's
//                 straight line), when the learner has a goal
//   the fortnight a bar a day: what it already holds, and in the
//                 selection's gold what the choice adds -- its new cards
//                 and the reviews they bring -- drawn at one scale for
//                 every choice, and its busiest day in cards and minutes
//
// Every figure is priced by the server (core/rush.price); this sheet
// sums and draws. "Add N a day" posts the choice (POST
// /api/review-plan/rush) and the gate redraws on the larger ration, the
// notice gone with the offer. "Not now" shuts it: the notice stays.
//
// Props:
//   offer             today.review.rush.offer
//   secondsPerReview  today.seconds_per_review, for the minutes
//   session
//   onClose()

export function RushSheet({ offer, secondsPerReview, session, onClose }) {
  const { t, lang } = useLang()
  const desk = useDesk()
  const onWalk = useRadioWalk(desk, { check: true })
  const { data: status } = useJourneyStatus()
  const [perDay, setPerDay] = useState(offer.default_per_day)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  // The clock read once, as the sheet opens: its dates hold still while
  // it is read.
  const [now] = useState(() => new Date())

  const choice = offer.choices.find(c => c.per_day === perDay) ?? offer.choices[0]
  const days = fortnight(offer, choice)
  const scale = scaleOf(offer)
  const peak = peakOf(days)
  const arrive = arrivals(status, offer.missed, offer.pace, now)
  const dayMonth = new Intl.DateTimeFormat(intlLocale(lang, 'en'), { day: 'numeric', month: 'short' })
  const last = new Date(now.getTime() + (days.length - 1) * 86400000)
  const names = { gentle: t.rushGentle, double: t.rushDouble, gallop: t.rushGallop }

  function go() {
    if (busy) return
    playUi('click')
    setBusy(true)
    setFailed(false)
    apiJson('/api/review-plan/rush', session, { method: 'POST', body: JSON.stringify({ perDay: choice.per_day }) })
      .then(() => refreshToday())
      .then(() => onClose())
      .catch(() => setFailed(true))
      .finally(() => setBusy(false))
  }

  return (
    <Sheet open onClose={onClose} title={t.rushCap} icon={ForwardIcon} line="var(--accent2)" label={t.rushLabel} className="tdy-sheet cb-sheet rush-sheet" initialFocus=".rush-sheet .svc--on">
      <div className="cb-lead">
        <p className="cb-lead__hello">{t.rushHello}</p>
        <p className="slip__hint">{t.rushMissed(offer.missed)}</p>
      </div>
      <div className="svc-grid" role="radiogroup" aria-label={t.rushChoices} onKeyDown={onWalk}>
        {offer.choices.map((c, i) => {
          const on = c.per_day === choice.per_day
          return (
            <button
              key={c.per_day}
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={radioTab(desk, i, offer.choices.indexOf(choice))}
              disabled={busy}
              className={`svc${on ? ' svc--on' : ''}`}
              data-per-day={c.per_day}
              onClick={() => { if (!on) { playClick(); setPerDay(c.per_day) } }}
            >
              <span className="svc__jp">{names[choiceKind(c.per_day, offer.pace)]}</span>
              <span className="svc__pace">{t.rushPlus(c.per_day)}</span>
              <span className="svc__words">{t.rushOverDays(c.days)}</span>
            </button>
          )
        })}
      </div>

      <div className="rush-proj">
        {arrive && (
          <div className="rush-proj__arrive">
            <p className="rush-proj__at">
              <span className="rush-proj__cap">{t.rushWithout(arrive.goal)}</span>
              <b className="rush-proj__date">{dayMonth.format(arrive.without)}</b>
            </p>
            <p className="rush-proj__at rush-proj__at--with">
              <span className="rush-proj__cap">{t.rushWith(arrive.goal)}</span>
              <b className="rush-proj__date">{dayMonth.format(arrive.with)}</b>
              <span className="rush-proj__sooner">{t.rushSooner(arrive.sooner)}</span>
            </p>
          </div>
        )}
        <div className="rush-proj__chart" role="img" aria-label={t.rushChart(days.length, peak.cards)}>
          {days.map((d, k) => (
            <span key={k} className="rush-proj__day" aria-hidden="true">
              <span className="rush-proj__added" style={{ height: `${(d.added / scale) * 100}%` }} />
              <span className="rush-proj__base" style={{ height: `${(d.base / scale) * 100}%` }} />
            </span>
          ))}
        </div>
        <div className="rush-proj__axis" aria-hidden="true">
          <span>{t.rushToday}</span>
          <span>{dayMonth.format(last)}</span>
        </div>
        <ul className="rush-proj__key">
          <li><span className="rush-proj__swatch" aria-hidden="true" />{t.rushBase}</li>
          <li><span className="rush-proj__swatch rush-proj__swatch--added" aria-hidden="true" />{t.rushAdded}</li>
        </ul>
        <p className="rush-proj__peak">
          <span>{t.rushPeak}</span>
          <b>{t.rushPeakFig(peak.cards, minutesFor(peak.cards, secondsPerReview))}</b>
        </p>
      </div>

      <p className="slip__hint">{t.rushOnTop(offer.pace)}</p>
      {failed && <p className="hint" role="alert">{t.rushError}</p>}
      <div className="tdy-sheet__foot">
        <button type="button" className="btn-depart btn-depart--sheet" disabled={busy} data-action="rush-go" onClick={go}>
          <span className="btn-depart__jp">{t.rushGo(choice.per_day)}</span>
        </button>
        <button type="button" className="rush-later" disabled={busy} data-action="rush-later" onClick={() => { playClick(); onClose() }}>
          {t.rushLater}
        </button>
      </div>
    </Sheet>
  )
}
