import { useLang } from '../../LangContext'
import { useForecast } from '../../stores/forecast'
import { useTodaySummary } from '../../stores/today'
import { useLeft } from '../../stores/gateRun'
import { useProfileSummary } from '../../stores/profileSummary'
import { intlLocale } from '../../lib/locale'

// ── 七日 — the week ahead (plans 135, 199) ──────────────────────────
// The owner's pick (A·2 of the Today canvas) drew the next seven days on
// the desk: a bar a day, its count over it and its weekday under it,
// today's in gold; and, when the gate's run is shorter than the day,
// what it leaves for tomorrow. It stands under the day's figures in
// Today's column since plan 199. Desk only. Today's bar is the gate's
// own total (/api/today), not the forecast's first figure, which counts
// scheduler rows the queue may not serve: the two numbers on one screen
// must agree. On a day with nothing left to review it is what the day
// reviewed (/api/today's `reviewed`), the figure the cleared dial prints
// beside it: a bar of 0 under "266 cartes aujourd'hui" read as a day off.
//
// Named since plan 370: the week over the days in a row, its days in the
// learner's own words.

function todayFigure(today, forecast) {
  if (!today) return forecast
  const due = today.total ?? forecast
  return due > 0 ? due : today.reviewed?.total ?? 0
}

export function WeekAhead() {
  const { t, lang } = useLang()
  const { data } = useForecast()
  const { data: today } = useTodaySummary()
  const left = useLeft()
  const streak = useProfileSummary()?.streak ?? 0
  const days = data?.days
  if (!days?.length) return null
  const counts = days.map((d, i) => (i === 0 ? todayFigure(today, d.count) : d.count))
  const top = Math.max(1, ...counts)
  const weekday = new Intl.DateTimeFormat(intlLocale(lang), { weekday: 'short', timeZone: 'UTC' })

  return (
    <section className="desk-week" aria-label={t.weekAhead} data-guide="today.week">
      <header className="desk-week__head">
        <h2>{t.weekTitle}</h2>
        {streak > 0 && <span><b>{streak}</b> {t.todayStreakDays(streak)}</span>}
      </header>
      <ol className="desk-week__bars">
        {days.map((d, i) => (
          <li key={d.date} className={`desk-week__day${i === 0 ? ' desk-week__day--today' : ''}`}>
            <span className="desk-week__n">{counts[i]}</span>
            <span className="desk-week__bar" style={{ '--week-share': counts[i] / top }} aria-hidden="true" />
            <span className="desk-week__d">{weekday.format(new Date(`${d.date}T12:00:00Z`))}</span>
          </li>
        ))}
      </ol>
      {left > 0 && (
        <p className="desk-week__left">
          <span>{t.weekLeft}</span>
          <b>{left}</b>
        </p>
      )}
    </section>
  )
}
