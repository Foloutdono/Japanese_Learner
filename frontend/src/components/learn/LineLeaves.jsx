import { Link, useNavigate } from 'react-router-dom'
import { useLang } from '../../LangContext'
import { playUi } from '../../lib/audio'
import { board } from '../../stores/boarding'
import { useBasics } from '../../stores/basics'
import { useListWalk, WALK_KEYS } from '../../hooks/useListWalk'
import { shutProps, useDoors } from '../../hooks/useDoors'
import { deckItems, lineStops } from '../../domain/lineProgress'
import { dueByDeck, laneTypeOf, runPathFor } from '../../domain/lanes'
import { modeLabel } from '../../domain/studyModes'
import { FoldingScreen, Leaf, LeafSlip } from '../station/FoldingScreen'
import { leavesOf } from '../station/leaves'
import { StopRecord } from './LineSheet'
import { ChevronIcon } from '../ui/Icons'

// ── 屏風 — the Learn gate on the desk (plan 370) ─────────────────
// The four lines as the four leaves of one folding screen (the owner's pick
// A). A leaf says its line's name, the stop the learner stands at with that
// stop's figure, and the whole line under it, a level a row. It is one door:
// pressed anywhere it departs for the stop it names, as the plate's head did
// (plan 094); its levels are doors of their own, walked with the arrows, and
// at its foot is what can be ridden from here:
//
//   the last ride   the run last boarded from a station (stores/learnRide),
//                   in the gate's metal, on the one leaf it belongs to; a
//                   learner with none is offered their line's stop.
//   what is due     the day's own run narrowed to this line, as a deck's
//                   page narrows it to the deck.
//
// Under the screen, one quiet line: the learner's decks, each with what it
// is due, and the library. They were two panels as tall as the lines
// (plan 132), nearly empty for most.

const SLIP = { kana: '仮名', vocab: '単語', kanji: '漢字', grammar: '文法' }

/**
 * lines     [{ section, source, off }], in the gate's order
 * stopOf    (source) → the learner's stop there, or null
 * ride      the last ride ({ line, stop, mode, path }) or null
 * basics    { section, at } while an N5 learner rides the course, or null
 * onOpen(section, to)   depart for a station's page
 * onRide(path)          board a run
 */
export function LineLeaves({ lines, stats, today, stopOf, ride, basics, onOpen, onRide }) {
  const { t } = useLang()
  const count = lines.length + (basics ? 1 : 0)
  const leaves = leavesOf(Array(count).fill(1))
  const lead = basics ? 1 : 0
  const inHand = ride?.line ?? null
  return (
    <FoldingScreen widths={Array(count).fill(1)} view="torii" className="lrn-screen">
      {basics && <BasicsLeaf at={leaves[0]} index={0} {...basics} onOpen={to => onOpen(basics.section, to)} />}
      {lines.map(({ section, source, off }, i) => {
        const stop = stopOf(source)
        const to = stop ? `${section.path}/${stop}` : section.path
        const name = t.nudgeLine[source]
        return (
          <Leaf
            key={section.path}
            at={leaves[i + lead]}
            index={i + lead}
            className={`lrn-leaf${off ? ' lrn-leaf--off' : ''}`}
            style={{ '--line-color': section.color }}
            aria-labelledby={`leaf-${source}`}
            data-guide={i === 0 ? 'learn.plate' : undefined}
          >
            <LeafSlip>{SLIP[source]}</LeafSlip>
            <div className="lrn-leaf__foot">
              <h2 className="lrn-leaf__name" id={`leaf-${source}`}>
                <button type="button" className="lrn-leaf__door" onClick={() => onOpen(section, to)}>{name}</button>
              </h2>
              <p className="lrn-leaf__at">{off ? t.plateOffRoute : <StopRecord source={source} stop={stop} stats={stats} />}</p>
              <LineRows
                label={name}
                guide={i === 0 ? 'learn.stops' : undefined}
                rows={lineStops(stats, source).map(s => ({ ...s, ...deckItems(stats, source, s.key) }))}
                here={stop}
                onPick={key => onOpen(section, `${section.path}/${key}`)}
              />
              <LeafGo
                source={source}
                today={today}
                ride={inHand === source ? ride : null}
                start={!inHand && i === 0 && !basics ? () => onOpen(section, to) : null}
                onRide={onRide}
              />
            </div>
          </Leaf>
        )
      })}
    </FoldingScreen>
  )
}

/** A line's stops, a row each: its name, its share, how many it holds.
 *  Learned in the line's ink, met and not yet learned in half of it; the
 *  stop the learner stands at in full ink, on a thicker bar. */
function LineRows({ label, rows, here, guide, shut = null, onPick }) {
  const onWalk = useListWalk(true)
  const at = Math.max(0, rows.findIndex(r => r.key === here))
  return (
    <div className="lrn-rows" role="group" aria-label={label} data-guide={guide} onKeyDown={onWalk} aria-keyshortcuts={WALK_KEYS}>
      {rows.map((row, i) => (
        <button
          key={row.key}
          type="button"
          className={`lrn-row${row.key === here ? ' lrn-row--here' : ''}`}
          aria-current={row.key === here ? 'location' : undefined}
          tabIndex={i === at ? 0 : -1}
          {...shutProps(shut, () => onPick(row.key))}
        >
          <span className="lrn-row__name" lang={row.jp ? 'ja' : undefined}>{row.label}</span>
          <span className="desk-line__bar" aria-hidden="true">
            <i className="desk-line__met" style={{ width: share(row.started, row.total) }} />
            <i className="desk-line__learned" style={{ width: share(row.learned, row.total) }} />
          </span>
          {row.total > 0 && <span className="lrn-row__fig"><span className="sr-only">{row.learned} / </span>{row.total}</span>}
        </button>
      ))}
    </div>
  )
}

const share = (n, total) => `${total > 0 ? Math.round(Math.min(1, n / total) * 1000) / 10 : 0}%`

function LeafGo({ source, today, ride, start, onRide }) {
  const { t } = useLang()
  const navigate = useNavigate()
  const doors = useDoors()
  const due = today?.by_source?.[source] ?? 0
  const lanes = today?.lanes ?? []
  const mine = lanes.some(l => laneTypeOf(l) === source)
  function review() {
    playUi('click-screen-selection')
    const others = new Set(lanes.filter(l => laneTypeOf(l) !== source).map(l => l.id))
    board(() => navigate(runPathFor(lanes, others), { state: { from: '/learn' } }))
  }
  return (
    <div className="lrn-leaf__go">
      {ride && (
        <button type="button" className="btn-primary lrn-go" {...shutProps(doors(ride.path), () => onRide(ride.path))}
          aria-label={`${t.practiceResume}: ${ride.stop}, ${modeLabel(t, ride.mode)}`} title={modeLabel(t, ride.mode)}>
          {t.practiceResume}
        </button>
      )}
      {start && <button type="button" className="btn-primary lrn-go" onClick={start}>{t.start}</button>}
      {due > 0 && (mine
        ? <button type="button" className="lrn-due" title={`${due} ${t.dueUnit}`} onClick={review}><b>{due}</b> <span>{t.dueUnit}</span></button>
        : <span className="lrn-due" title={`${due} ${t.dueUnit}`}><b>{due}</b> <span>{t.dueUnit}</span></span>)}
      {!ride && !start && <span className="lrn-leaf__open" aria-hidden="true">{t.libraryOpen}<ChevronIcon direction="right" size={16} /></span>}
    </div>
  )
}

// 基礎 (plan 186g): while an N5 learner rides the basics course it has a
// leaf before the lines, its units where they have their levels.
const UNITS_SHOWN = 5

function BasicsLeaf({ at, index, section, course, onOpen }) {
  const { t } = useLang()
  const units = useBasics().data?.units ?? []
  const first = Math.max(0, Math.min(course.unit - 2, units.length - UNITS_SHOWN))
  const shown = units.slice(first, first + UNITS_SHOWN)
  const to = `/learn/basics/${course.id}`
  const shut = useDoors()(to)
  return (
    <Leaf at={at} index={index} className="lrn-leaf" style={{ '--line-color': section.color }} aria-labelledby="leaf-basics">
      <LeafSlip>{section.icon}</LeafSlip>
      <div className="lrn-leaf__foot">
        <h2 className="lrn-leaf__name" id="leaf-basics">
          <button type="button" className="lrn-leaf__door" {...shutProps(shut, () => onOpen(to))}>{section.title}</button>
        </h2>
        <p className="lrn-leaf__at">{t.basicsUnit(course.unit, course.of)}</p>
        <LineRows
          label={section.title}
          rows={shown.map(u => ({ key: u.id, label: u.jp, jp: true, started: u.met, learned: u.met, total: u.total }))}
          here={course.id}
          shut={shut}
          onPick={id => onOpen(`/learn/basics/${id}`)}
        />
        <div className="lrn-leaf__go">
          <button type="button" className="btn-primary lrn-go" {...shutProps(shut, () => onOpen(to))}>{t.practiceResume}</button>
        </div>
      </div>
    </Leaf>
  )
}

const DECKS_SHOWN = 3

/** The decks and the library, on one line under the screen. */
export function DecksLine({ decks, today }) {
  const { t } = useLang()
  const navigate = useNavigate()
  const due = dueByDeck(today)
  const all = decks ?? []
  // What is due first, so a shelf longer than the line names the decks the
  // day is about.
  const shown = [...all].sort((a, b) => (due.get(String(b.id)) ?? 0) - (due.get(String(a.id)) ?? 0)).slice(0, DECKS_SHOWN)
  const click = () => playUi('click-mode-selection')
  const doors = useDoors()
  const mine = shutProps(doors('/learn/decks'), click)
  return (
    <footer className="lrn-decks">
      <section className="lrn-decks__part" aria-labelledby="lrn-decks-mine" data-guide="learn.shelf">
        <h2 className="lrn-decks__name" id="lrn-decks-mine">
          <Link to="/learn/decks" {...mine}>{t.decksTitle}</Link>
        </h2>
        {decks && all.length === 0 && <span className="lrn-decks__say">{t.learnNoDecks}</span>}
        {shown.map(deck => {
          const n = due.get(String(deck.id)) ?? 0
          return (
            <Link key={deck.id} className="lrn-deck" to={`/learn/decks/${deck.id}`} state={{ deck }} {...mine}>
              <span className="lrn-deck__name">{deck.name}</span>
              {n > 0 && <span className="lrn-deck__due"><b>{n}</b> {t.dueUnit}</span>}
            </Link>
          )
        })}
        {all.length > shown.length
          ? <Link className="gate-link" to="/learn/decks" {...mine}>{t.learnAllDecks(all.length)}<ChevronIcon direction="right" size={16} /></Link>
          : decks && (
            <button type="button" className="gate-link" {...shutProps(doors('/learn/decks'), () => { click(); navigate('/learn/decks', { state: { create: true } }) })}>
              {t.newDeck}<ChevronIcon direction="right" size={16} />
            </button>
          )}
      </section>
      <section className="lrn-decks__part" aria-labelledby="lrn-decks-library" data-guide="learn.library">
        <h2 className="lrn-decks__name" id="lrn-decks-library">{t.library}</h2>
        <span className="lrn-decks__say">{t.learnLibrarySay}</span>
        <Link className="gate-link" to="/learn/decks/library" {...shutProps(doors('/learn/decks/library'), click)}>{t.libraryBrowse}<ChevronIcon direction="right" size={16} /></Link>
      </section>
    </footer>
  )
}
