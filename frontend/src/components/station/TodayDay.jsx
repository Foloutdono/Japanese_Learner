import { Link } from 'react-router-dom'
import { useLang } from '../../LangContext'
import { useProfileSummary } from '../../stores/profileSummary'
import { useAgenda } from '../../stores/agenda'
import { useMinute } from '../../hooks/useMinute'
import { subjectInfo } from '../../lib/agenda'
import { whenLabel } from '../../lib/ahead'
import { clock, upcoming } from '../../domain/agenda'
import { utcToday, weekdayKanji } from '../../domain/dayClear'
import { playClick } from '../../lib/audio'
import { Slot } from '../dayclear/kit/WeekStamps'
import { AGENDA_PATH } from '../agenda/AgendaNext'

// Where a catch-up is changed or stopped (plan 217).
const REVIEWS_PATH = '/profile/settings/reviews'

// The next block of the agenda: when it is (`null` for one under way), its
// hour and its subject.
function nextBlock(blocks, now, t, lang) {
  const next = blocks?.length ? upcoming(blocks, now, 1)[0] : null
  if (!next) return null
  return {
    when: next.now ? null : whenLabel(next.start, now, t, lang),
    hour: next.now ? t.agdNow : clock(next.block.start),
    title: subjectInfo(next.block.subject, t).title,
  }
}

// ── 覚 — the day's notes on the desk (plan 370) ───────────────────
// Under the week's bars, what the day holds besides its cards, each a
// figure and its word: the basics' unit, the catch-up, the agenda's next
// block. The streak is the week's own head and the new cards the panel's
// switch, so neither is said again here.
export function DayNotes({ today }) {
  const { t, lang } = useLang()
  const { blocks } = useAgenda()
  const now = useMinute()
  const basics = today?.basics
  const catchup = today?.review?.catchup
  const next = nextBlock(blocks, now, t, lang)
  const unit = basics && !basics.done
  if (!unit && !catchup && !next) return null
  return (
    <p className="desk-bd__notes" aria-label={t.todayDayLabel} role="group">
      {unit && <span title={basics.title?.[lang] ?? basics.title?.en}>{t.todayLesson} <b>{basics.unit}/{basics.of}</b></span>}
      {catchup && (
        <Link to={REVIEWS_PATH} onClick={() => playClick()}>
          {catchup.of
            ? <><b>{catchup.day}/{catchup.of}</b> {t.todayCatchupDay}</>
            : <><b>{catchup.per_day}</b> {t.todayCatchupGentle}</>}
        </Link>
      )}
      {next && (
        <Link to={AGENDA_PATH} onClick={() => playClick()}>
          {next.when !== t.nudgeWhen.today && next.when} <b>{next.hour}</b> {next.title}
        </Link>
      )}
    </p>
  )
}

// ── 今日 — the day, in four figures (plan 199) ──────────────────
// What the gate's strip, the basics line and the agenda's card used to
// say over the gate, said once where the learner goes for more: the
// services sheet on a phone, the column beside the dial on the desk.
// A hairline lattice of bare figures (DESIGN.md, Surfaces), each with
// what it counts under it in the learner's words:
//
//   the streak     today's stamp, the rally's own slot, and the days
//   the new cards  learned today of the day's target
//   the basics     the unit the next new card comes from (N5 only)
//   the agenda     the next block, its hour and its subject; a door
//   the catch-up   which day of the spread, or the share a day for a
//                  gentle one (plan 217); a door to Settings › Reviews
//
// A figure the learner does not have is not drawn, and the lattice
// never shows a bare cell: an odd last one takes the row.
//
// The desk says the same in the week's own words (DayNotes, plan 370).
export function TodayDay({ today }) {
  const { t, lang } = useLang()
  const summary = useProfileSummary()
  const { blocks } = useAgenda()
  const now = useMinute()

  const cells = []
  if (summary?.streak > 0) {
    cells.push(
      <div key="streak" className="tdy-day__cell">
        <span className="tdy-day__fig">
          <Slot glyph={weekdayKanji(utcToday())} state="now" tilt={-4} aria-hidden="true" />
          {summary.streak}
        </span>
        <span className="tdy-day__what">{t.todayStreakDays(summary.streak)}</span>
      </div>,
    )
  }
  const pace = today?.pace
  if (pace?.target) {
    cells.push(
      <div key="new" className="tdy-day__cell">
        <span className="tdy-day__fig">{pace.newToday}<small>/ {pace.target}</small></span>
        <span className="tdy-day__what">{t.todayNewToday}</span>
      </div>,
    )
  }
  const basics = today?.basics
  if (basics && !basics.done) {
    const title = basics.title?.[lang] ?? basics.title?.en ?? ''
    cells.push(
      <div key="basics" className="tdy-day__cell">
        <span className="tdy-day__fig">{basics.unit}<small>/ {basics.of}</small></span>
        <span className="tdy-day__what">{t.todayLesson} · <b>{title}</b></span>
      </div>,
    )
  }
  const catchup = today?.review?.catchup
  if (catchup) {
    cells.push(
      <Link
        key="catchup"
        to={REVIEWS_PATH}
        className="tdy-day__cell tdy-day__cell--door"
        onClick={() => playClick()}
      >
        {catchup.of ? (
          <>
            <span className="tdy-day__fig">{catchup.day}<small>/ {catchup.of}</small></span>
            <span className="tdy-day__what">{t.todayCatchupDay}</span>
          </>
        ) : (
          <>
            <span className="tdy-day__fig">{catchup.per_day}</span>
            <span className="tdy-day__what">{t.todayCatchupGentle}</span>
          </>
        )}
      </Link>,
    )
  }
  const next = nextBlock(blocks, now, t, lang)
  if (next) {
    cells.push(
      <Link
        key="agenda"
        to={AGENDA_PATH}
        className="tdy-day__cell tdy-day__cell--door"
        onClick={() => playClick()}
      >
        <span className="tdy-day__fig">{next.hour}</span>
        <span className="tdy-day__what">
          {next.when ? <>{next.when} · </> : null}
          <b>{next.title}</b>
        </span>
      </Link>,
    )
  }
  if (!cells.length) return null

  return (
    <div
      className={`tdy-day${cells.length % 2 ? ' tdy-day--odd' : ''}`}
      aria-label={t.todayDayLabel}
      role="group"
    >
      {cells}
    </div>
  )
}
