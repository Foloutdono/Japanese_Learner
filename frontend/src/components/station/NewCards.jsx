import { useLang } from '../../LangContext'
import { useDesk } from '../../hooks/useDesk'
import { playFlip } from '../../lib/audio'
import { countUse } from '../../lib/screenTrail'
import { chooseNewCards } from '../../stores/newCards'
import { Seg } from '../chrome/Console'
import { ChevronIcon } from '../ui/Icons'

// ── 手札 — the day's new cards, taken or left (plan 362) ─────────
// The owner's pick of the canvas "Tsuji — the day's new cards, a
// choice" (the hand of cards, lit): a learner asked to pause the new
// cards and see to their reviews. The day starts with them in it, and
// says so at the print's free corner, across the dial from its title
// slip: a small hand of cards, face up, their number on the front one.
// A tap leaves them out -- the hand folds to the one empty place they
// would take, the dial counts the reviews alone -- and the same tap
// deals them back. It is the day's answer and no other's: tomorrow
// starts with its own.
//
// The same choice is said in words in the services (NewCardsSeg), and
// on a day done without them the board opens on the way to them
// (NewCardsRow), the corner bare. The server says whether there is a
// choice at all (`today.new_cards`, routes/today._new_choice): none
// while a plan pauses the new cards, none on a day that is nothing else.

function choose(session, taken, opts) {
  playFlip()
  countUse('new_cards', taken ? 'take' : 'leave')
  return chooseNewCards(session, taken, opts)
}

/** The hand of cards at the print's corner. `hold`: a finish plays. */
export function NewCardsHand({ choice, session, hold = false }) {
  const { t } = useLang()
  const desk = useDesk()
  if (!choice || hold) return null
  const { count: n, taken } = choice
  return (
    <button
      type="button"
      className={`tdy-hand${taken ? '' : ' tdy-hand--out'}${n > 99 ? ' tdy-hand--long' : ''}`}
      aria-pressed={taken}
      aria-label={t.newCardsLabel(n)}
      title={desk ? (taken ? t.newCardsLeave : t.newCardsTake) : undefined}
      data-action="new-cards"
      onClick={() => choose(session, !taken)}
    >
      <span className="tdy-hand__card tdy-hand__card--c" aria-hidden="true" />
      <span className="tdy-hand__card tdy-hand__card--b" aria-hidden="true" />
      <span className="tdy-hand__card tdy-hand__card--a" aria-hidden="true">
        <b className="tdy-hand__n">{!taken && <i>+</i>}{n}</b>
        <span className="tdy-hand__w">{t.newCardsWord(n)}</span>
      </span>
    </button>
  )
}

/** The services' first switch: what the chosen lines ride with the day's
 *  new cards and without them (`owed` their reviews, `fresh` their new). */
export function NewCardsSeg({ choice, owed, fresh, session }) {
  const { t } = useLang()
  if (!choice) return null
  return (
    <Seg
      full
      className="tdy-seg"
      label={t.newCardsLabel(choice.count)}
      options={[
        { key: 'with', label: t.newCardsWith, figure: owed + fresh },
        { key: 'only', label: t.newCardsOnly, figure: owed },
      ]}
      value={choice.taken ? 'with' : 'only'}
      onChange={key => choose(session, key === 'with')}
    />
  )
}

/** The desk's own switch, a row of the run's panel (plan 370): there the
 *  corner stays bare, since the panel stands beside the dial. */
export function NewCardsSwitch({ choice, session }) {
  const { t } = useLang()
  if (!choice) return null
  const { count: n, taken } = choice
  return (
    <button type="button" role="switch" className="desk-bd__switch" aria-checked={taken} data-action="new-cards" onClick={() => choose(session, !taken)}>
      <span>{t.newCardsName}<small>{n}</small></span>
      <span className="bz-switch" aria-hidden="true"><span className="bz-switch__knob" /></span>
    </button>
  )
}

/** A day done without them: the board's row that takes them and rides
 *  them (`onRide`), its run dealt once the server has the answer. */
export function NewCardsRow({ choice, session, onRide }) {
  const { t } = useLang()
  const n = choice.count
  function go() {
    choose(session, true, { quiet: true })
    onRide()
  }
  return (
    <button type="button" className="tdy-next tdy-board__go" data-action="new-cards-go" onClick={go}>
      <span className="tdy-next__day">{t.newCardsRow}</span>
      <b className="tdy-next__n">{n}<small>{t.todayCardsUnit(n)}</small></b>
      <span className="tdy-board__way">{t.newCardsGo}<ChevronIcon direction="right" size={16} /></span>
    </button>
  )
}
