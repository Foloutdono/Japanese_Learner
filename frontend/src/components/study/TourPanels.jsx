import { useLang } from '../../LangContext'
import { CheckIcon, CrossIcon } from '../ui/Icons'
import { ExampleSentence } from '../dictionary/ExampleSentence'
import { LessonInline } from './GrammarLesson'
import { FuriganaParts } from './Readings'
import { stopKind, stopsOf, twistIndex, twistsOf } from '../../domain/tourStops'
import { AskPanel } from './AskPanel'

// ── 発見 on the desk: what the tour draws round itself (plans 187f, 370) ──
// The tour stands on the frame's two pages (StudyStage): the stop in hand is
// the left one (GrammarTour with `desk`), under the line of its stops
// (TourStops), and the right one is the plate, which fills in as each stop
// is passed -- the lines found, numbered, the ones not yet found sealed, the
// examples and the neighbour at the terminus (TourLedger) -- with the asking
// at its foot (TourAsk, plan 204: the practice runs' asking, its thread the
// stop's, sealed until the stop's question is answered). All three read the
// tour's own view (GrammarTour's `onView`): where it is, the misses, whether
// the rule was given, each twist's and the scene's answers. A twist's stop is
// named by its notion (plan 189); the quiz's (plan 194) says its score as it
// goes. The run passes its useAsk as `ask`; the thread comes in the view.

/** How a stop went, as the line prints it beside the stop's name. */
function result(t, stop, i, view) {
  const passed = i < view.at
  const here = i === view.at
  if (stop === 'guess' && (passed || (here && view.misses > 0))) {
    if (passed && view.helped) return { text: t.tourRuleGiven }
    if (passed && view.misses === 0) return { ok: true }
    return { text: t.tourTries(view.misses), no: here }
  }
  if (stop === 'quiz' && view.quiz && (passed || view.quiz.answered > 0)) {
    return { text: `${view.quiz.right}/${view.quiz.total}` }
  }
  const answer = stop === 'scene' ? view.scene : twistIndex(stop) >= 0 ? view.twists?.[twistIndex(stop)] : null
  if (answer != null) {
    return answer ? { ok: true } : { no: true, text: t.tourMissed }
  }
  return passed ? { ok: true } : null
}

/** A stop's name on the line: the scene's place, a twist's notion. */
function name(t, tour, stop) {
  if (stop === 'scene') return tour.scene.place_caption
  const i = twistIndex(stop)
  if (i >= 0) return twistsOf(tour)[i].notion ?? t.tourStops.twist
  return t.tourStops[stop]
}

/** The tour's stops as one line over the stop in hand: where the learner is
 *  is named, the others are a dot each with how they went, named on hover and
 *  to a screen reader. */
export function TourStops({ point, view }) {
  const { t } = useLang()
  const tour = point.tour
  const at = view?.at ?? 0
  return (
    <ol className="tour-route__stops" aria-label={t.tourRouteAria}>
      {stopsOf(tour).map((stop, i) => {
        const state = i < at ? 'done' : i === at ? 'here' : 'ahead'
        const res = view ? result(t, stop, i, { ...view, at }) : null
        const word = name(t, tour, stop)
        return (
          <li key={stop} className={`tour-route__stop tour-route__stop--${state}`} title={state === 'here' ? undefined : word}
              aria-current={state === 'here' ? 'step' : undefined} data-stop={stopKind(stop)}
              data-twist={twistIndex(stop) >= 0 ? twistIndex(stop) : undefined}>
            <span className={`tour-route__dot${res?.no ? ' tour-route__dot--no' : ''}`} aria-hidden="true">
              {res?.no ? <CrossIcon size={12} /> : res && (res.ok || state !== 'here') ? <CheckIcon size={12} /> : null}
            </span>
            <span className={state === 'here' ? 'tour-route__name' : 'sr-only'}>{word}</span>
            {res?.text && <span className={state === 'here' ? 'tour-route__res' : 'sr-only'}>{res.text}</span>}
          </li>
        )
      })}
    </ol>
  )
}

/** The asking at the foot of the plate. */
export function TourAsk({ view, ask }) {
  const { t } = useLang()
  const target = ask ? view?.ask : null
  if (!target) return null
  return <AskPanel key={target.key} ask={ask} askKey={target.key} context={target.context} open={target.open} sealed={t.askSealedTour} />
}

/** The right page: the plate, its lines found so far. */
export function TourLedger({ point, view }) {
  const { t } = useLang()
  const tour = point.tour
  const stops = stopsOf(tour)
  const at = view?.at ?? 0
  const found = stops.indexOf('found')
  const terminus = stops[at] === 'terminus'
  const first = tour.look[0]

  // The rule once it is found; each twist once it is answered, under its
  // notion; the neighbour once the stop that met it is behind (the last
  // twist where there are any, else the found).
  const twists = twistsOf(tour)
  const lines = [{ open: at >= found, say: <LessonInline text={tour.rule ?? point.meaning} />, ex: first }]
  twists.forEach((twist, i) => lines.push({
    open: view?.twists?.[i] != null || terminus,
    head: twist.notion,
    say: <LessonInline text={twist.why} />,
  }))
  if (tour.rival) {
    const met = twists.length ? view?.twists?.[twists.length - 1] != null : at > found
    lines.push({
      open: met || terminus,
      say: <span lang="ja">{t.tourNotLike(tour.rival.pattern)}</span>,
      note: <LessonInline text={tour.rival.text} />,
    })
  }

  return (
    <section className="tour-ledger" aria-label={t.tourLedgerAria}>
      <header className="tour-ledger__head">
        {point.structure && <p className="tour-ledger__structure">{point.structure}</p>}
        <p className="tour-ledger__pattern" lang="ja">
          {point.pattern_furigana?.length ? <FuriganaParts parts={point.pattern_furigana} /> : point.pattern}
        </p>
      </header>
      <div className="tour-ledger__edge" aria-hidden="true" />
      <ol className="tour-ledger__lines">
        {lines.map((line, i) => (
          <li key={i} className={`tour-ledger__line${line.open ? '' : ' tour-ledger__line--sealed'}`}>
            <span className="tour-ledger__n">{i + 1}</span>
            {line.open ? (
              <div className="tour-ledger__body">
                {line.head && <p className="tour-ledger__notion">{line.head}</p>}
                <p className="tour-ledger__say">{line.say}</p>
                {line.note && <p className="tour-ledger__note">{line.note}</p>}
                {line.ex && <ExampleSentence ex={{ ...line.ex, segments: line.ex.furigana }} showTr={false} />}
              </div>
            ) : (
              <span className="tour-ledger__sealed">{t.tourToFind}</span>
            )}
          </li>
        ))}
      </ol>
      {terminus ? (
        <div className="tour-ledger__examples">
          {tour.look.slice(1).map(ex => (
            <ExampleSentence key={ex.jp} ex={{ ...ex, segments: ex.furigana }} />
          ))}
        </div>
      ) : (
        <p className="tour-ledger__later">{t.tourLedgerLater}</p>
      )}
    </section>
  )
}
