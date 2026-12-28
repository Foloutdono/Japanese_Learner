import { playClick } from '../../lib/audio'
import { FuriganaParts } from '../study/Readings'
import { ChevronIcon } from '../ui/Icons'

// ── A scene's own furniture (plan 237) ──────────────────────────────
// The owner's pick D of the canvas "Tsuji — la scène, new directions",
// shared by every way of riding a scenario (screens/ConversationRun.jsx,
// screens/ConversationSpeak.jsx): the ticket it is told on, the route that
// stands in the run's meter once the talk is under way, and the ticket's
// stub hung under it.

/** The scene before it starts, and beside it on the desk once it has:
 *  a ticket -- the place at its head, what is going on, the tear, and
 *  the mission as its numbered steps. */
export function Ticket({ script, t }) {
  return (
    <article className="kaiwa-ticket">
      <div className="kaiwa-ticket__head" aria-label={script.place.name}>
        <span className="kaiwa-ticket__place" lang="ja"><FuriganaParts parts={script.place.parts} /></span>
        <span className="kaiwa-ticket__name" aria-hidden="true">{script.place.name}</span>
      </div>
      <p className="kaiwa-ticket__situation">{script.situation}</p>
      <div className="kaiwa-ticket__tear" aria-hidden="true" />
      <section className="kaiwa-ticket__mission" aria-label={t.cvsGoal}>
        <span className="cap" aria-hidden="true">{t.cvsGoal}</span>
        <Steps steps={script.steps} />
      </section>
    </article>
  )
}

/** The mission's steps, a gold ring a number. */
function Steps({ steps }) {
  return (
    <ol className="kaiwa-steps">
      {steps.map((step, i) => (
        <li key={step} className="kaiwa-step">
          <span className="kaiwa-step__n" aria-hidden="true">{i + 1}</span>
          {step}
        </li>
      ))}
    </ol>
  )
}

/** The run's meter on a phone: the place, then a stop a reply on its
 *  line -- the ones behind marked right or wrong, or, with no mark on
 *  them yet (null), said; the one in hand ringed -- and how far along the
 *  talk is. A free talk runs past the script's length as it goes. */
export function Route({ script, marks, t }) {
  const stops = Math.max(script.turns.length, marks.length + 1)
  const at = Math.min(marks.length + 1, stops)
  return (
    <div className="kaiwa-route" role="img" aria-label={t.cvsRouteAria(script.place.name, at, stops)}>
      <span className="kaiwa-route__place" lang="ja" aria-hidden="true">{script.place.jp}</span>
      <span className="kaiwa-route__line" aria-hidden="true">
        {Array.from({ length: stops }, (_, i) => (
          <i key={i} className={`kaiwa-route__stop${stopClass(marks, i)}`} />
        ))}
      </span>
      <b className="kaiwa-route__n" aria-hidden="true">{at}<small>/ {stops}</small></b>
    </div>
  )
}

function stopClass(marks, i) {
  if (i > marks.length) return ''
  if (i === marks.length) return ' kaiwa-route__stop--now'
  return marks[i] == null ? ' kaiwa-route__stop--said' : marks[i] ? ' kaiwa-route__stop--ok' : ' kaiwa-route__stop--no'
}

/** The ticket's stub, hung under the route: the mission folded to its
 *  rings, its steps on a tap. */
export function Stub({ steps, open, onToggle, t }) {
  return (
    <section className={`kaiwa-stub${open ? ' kaiwa-stub--open' : ''}`}>
      <button type="button" className="kaiwa-stub__toggle" aria-expanded={open} onClick={() => { playClick(); onToggle() }}>
        <span className="cap">{t.cvsGoal}</span>
        <span className="kaiwa-stub__rings" aria-hidden="true">
          {!open && steps.map((step, i) => <span key={step} className="kaiwa-step__n">{i + 1}</span>)}
        </span>
        <ChevronIcon direction={open ? 'up' : 'down'} size={16} className="kaiwa-stub__chev" />
      </button>
      {open && <Steps steps={steps} />}
    </section>
  )
}
