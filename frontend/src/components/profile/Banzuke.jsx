import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Seg } from '../chrome/Console'
import { Way, Ways } from '../station/Ways'
import { useDesk } from '../../hooks/useDesk'
import { ChevronIcon } from '../ui/Icons'
import { boardRows, moveOf } from '../../domain/banzuke'
import { LearnerSheet } from './LearnerSheet'
import { intlLocale } from '../../lib/locale'
import { shutProps, useDoors } from '../../hooks/useDoors'

// ── The ranking (canvas ProfileInserts, plan 074) ─────────────
// One list of rows: the rank in a roundel (gold, silver and bronze for
// the first three), the name, the XP. Two boards ride in: this week and
// lifetime (通算). The head is the board's period tabs and nothing above
// them: the tabs name the board. The week is the one you can actually
// move tonight, so it is the one the board opens on. Only the week
// board's tabs render both periods; without it the head keeps the
// lifetime tab alone, so the board still says what it is.
//
// Since plan 262 the board is a window on the whole one: its top three,
// a dashed hairline, and the learner between their two neighbours, so the board
// says who is within reach rather than who is out of it
// (domain/banzuke.boardRows). A row says how far it moved since the day
// began, a name opens that learner's card (LearnerSheet), the learner's
// own gap to the next place is printed under the board, and the board's
// foot is the door to the whole of it (/profile/banzuke).
const MEDAL = { 1: 'gold', 2: 'silver', 3: 'bronze' }

export function Move({ e, t }) {
  const dir = moveOf(e)
  if (!dir) return null
  const n = Math.abs(e.move)
  return (
    <span className={`bz-move bz-move--${dir}`} aria-label={dir === 'up' ? t.bzMoveUp(n) : t.bzMoveDown(n)}>
      <span aria-hidden="true">{dir === 'up' ? '▲' : '▼'}{n}</span>
    </span>
  )
}

// The name, a way to the learner's card when the board can open one.
export function Name({ e, t, onPick }) {
  if (!onPick) return <span className="leaderboard-row__name">{e.username}</span>
  return (
    <button type="button" className="leaderboard-row__name bz-pick" aria-label={t.bzRowAria(e.username)} onClick={() => onPick(e.username)}>
      {e.username}
    </button>
  )
}

export function Row({ e, isMe, lang, t, onPick, className = '', rowRef }) {
  const medal = MEDAL[e.rank]
  return (
    <div ref={rowRef} className={`leaderboard-row${isMe ? ' leaderboard-row--me' : ''}${className ? ` ${className}` : ''}`}>
      <span className={`leaderboard-row__rank${medal ? ` leaderboard-row__rank--${medal}` : ''}`}>
        <span className="bz-num">{e.rank ?? '—'}</span>
      </span>
      <Name e={e} t={t} onPick={onPick} />
      <Move e={e} t={t} />
      <span className="leaderboard-row__xp">{e.xp.toLocaleString(intlLocale(lang))} XP</span>
    </div>
  )
}

// The learner's own gap to the next place, at the board's foot: short,
// "+19 XP → CalmTsuki880", so it holds one line beside the door, and the
// sentence for a screen reader (plan 262's A1).
function GapTo({ me, t, lang }) {
  if (!me?.gap) return <span className="bz__gap-to" />
  const xp = me.gap.xp.toLocaleString(intlLocale(lang))
  return (
    <p className="bz__gap-to">
      <span className="sr-only">{t.bzGapTo(xp, me.gap.username)}</span>
      <span aria-hidden="true"><b className="bz__gap-xp">+{xp} XP</b> → {me.gap.username}</span>
    </p>
  )
}

// The board's foot: the door to the whole of it.
function WholeDoor({ t }) {
  const doors = useDoors()
  return (
    <Link to="/profile/banzuke" className="bz__whole" {...shutProps(doors('/profile/banzuke'))}>
      <span>{t.bzWhole}</span>
      <ChevronIcon direction="right" size={15} />
    </Link>
  )
}

// On the desk (plan 370) the head is the ranking's name with the two
// periods as words at its end, on the open page of the learner's spread; it
// was one board of both periods, their ranks down its middle (plan 248).
export function Banzuke({ all, week, t, lang, session = null }) {
  const desk = useDesk()
  const [scope, setScope] = useState(week ? 'week' : 'all')
  const [picked, setPicked] = useState(null)
  const onPick = session ? setPicked : undefined
  const sheet = picked && <LearnerSheet username={picked} session={session} onClose={() => setPicked(null)} />

  const board = scope === 'week' && week ? week : all
  if (!board) return null
  const options = week
    ? [
        { key: 'week', label: t.periodWeek },
        { key: 'all', label: t.periodAll },
      ]
    : [{ key: 'all', label: t.periodAll }]
  return (
    <>
      <Board board={board} guide="profile.board" lang={lang} t={t} onPick={onPick}>
        {desk ? (
          <>
            <h2 className="desk-self__name">{t.ranking}</h2>
            <Ways label={t.ranking}>
              {options.map(o => <Way key={o.key} on={o.key === scope} onClick={() => setScope(o.key)}>{o.label}</Way>)}
            </Ways>
          </>
        ) : (
          // The label is the board's accessible name; the tabs show it.
          <Seg
            full
            className="bz__seg"
            label={t.ranking}
            value={scope}
            onChange={setScope}
            options={options}
          />
        )}
      </Board>
      {sheet}
    </>
  )
}

// One board: its head (the caller's), then the rows, the gap to the
// next place and the door to the whole board.
function Board({ board, guide, lang, t, onPick, children }) {
  const { me } = board
  return (
    <section className="banzuke" data-guide={guide}>
      <div className="bz__head">{children}</div>
      {boardRows(board).map((r, i) => (r.gap
        ? <div key={`gap${i}`} className="bz__cut" aria-hidden="true" />
        : <Row key={r.e.rank} e={r.e} isMe={me != null && r.e.username === me.username} lang={lang} t={t} onPick={onPick} />
      ))}
      <div className="bz__foot">
        <GapTo me={me} t={t} lang={lang} />
        <WholeDoor t={t} />
      </div>
    </section>
  )
}
