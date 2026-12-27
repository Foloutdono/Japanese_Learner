import { useState, useEffect, useLayoutEffect, useRef } from 'react'
import { useLang } from '../../LangContext'
import { modeLabel } from '../../domain/studyModes'
import { kanaSetLabel } from '../../domain/kanaSets'
import { sectionFor } from '../../config/stations'
import { LINE_COLOR } from '../../config/tabs'
import { beginDeparture } from '../../stores/departure'
import { holdAmbianceHour, playAnnouncement, playClick } from '../../lib/audio'
import { Chip, Chips, Seg } from '../chrome/Console'
import { Sheet } from '../chrome/Sheet'
import { DepartKey } from '../chrome/DeskKeys'
import { GateButton } from '../ui/GateButton'
import { useDesk } from '../../hooks/useDesk'
import { useMinute } from '../../hooks/useMinute'
import { Loading } from '../ui/Loading'
import { CheckIcon, ChevronIcon, PlusIcon, CalendarIcon } from '../ui/Icons'
import LevelFitLine from './LevelFitLine'
import ComebackLine from './ComebackLine'
import RushLine from './RushLine'
import { NewCardsHand, NewCardsRow, NewCardsSeg, NewCardsSwitch } from './NewCards'
import { RecapLine } from './RecapLine'
import { useCredits } from '../../stores/credits'
import { useProfileSummary } from '../../stores/profileSummary'
import { useSkin } from '../../stores/skin'
import { useShownTheme } from '../../stores/theme'
import { useLearnerModes, setExtraModes, MODE_LINES } from '../../stores/learnerModes'
import { publishLeft } from '../../stores/gateRun'
import { runFit, isFreeLane, laneFreeShare, nextCreditClock, refillClock } from '../../domain/credits'
import { LINE_ORDER, laneTypeOf, laneWhere as whereOf, runPathFor, untilNext, splitTake, laneCount, isMainLane, mainLeft, TAKE_STEPS } from '../../domain/lanes'
import { restWeek, sealDate, ticketDate, utcToday, weekdayKanji } from '../../domain/dayClear'
import { longDate } from '../dayclear/aria'
import { WeekStamps } from '../dayclear/kit/WeekStamps'
import { Odometer } from '../dayclear/kit/Odometer'
import { VERDICT_INK } from '../dayclear/kit/constants'
import { Cranes, Lanterns, NightVeil } from '../dayclear/FinishSky'
import { KeepRow, MissRow, MonthTicket, ShareRow, TicketRow } from '../dayclear/FinishBoard'
import PileSheet from '../dayclear/PileSheet'
import { shareTicket } from '../../lib/shareTicket'
import { readMain, writeMain } from '../../lib/gateMain'
import { WeekAhead } from '../journey/WeekAhead'
import { TodayDial, FareKey, LineKeys, ThreadKey } from './TodayDial'
import { DayNotes, TodayDay } from './TodayDay'
import { DuelKey } from '../pvp/DuelKey'
import { DuelBoard } from '../pvp/DuelRow'
import { TodayPrint, PrintTitle } from './TodayPrint'
import { BELOW, at, frameOf, lookOf, printHour, printName, printVars, usePrintFrame, preloadPrint } from './print/usePrint'
import { dreamName } from './print/dreamLake'
import { MissionsGate } from '../missions/Missions'
import { ReferralNotice } from '../referral/Referral'

// ── 改札 — the fare gate ─────────────────────────────────────
// The day's reviews, first thing on Today, and the run's picker: each
// lane is a switch, the run covers the lanes that are on, and the
// screen's one filled action departs with them (plan 070).
//
// 一目 (plan 199, the owner's pick A2 of the canvas "Tsuji — Today at a
// glance"): the gate is read at a glance. The run is a dial -- a ring
// of the lines round the count, its minutes and the hour it ends --
// and, while the balance cannot pay for all of it, a thinner ring
// inside saying what boards and what waits; under it the legend, one
// row saying what the run is (which cards, how many, how many
// services) and the gate. Every choice that shapes the run lives a tap
// away on a phone (the services sheet: which cards, how many with what
// each takes, the lines and their modes, and the day in four figures)
// and in the column beside the dial on the desk. A day with nothing due
// is the dial closed round the day's stamp (ClearedGate).
//
// Two manners carry over: nothing is rendered after the fetch failed
// (the screen owns up instead), and the wait is drawn (plan 067).
//
// 無料 — the kana lanes ride free (domain/credits.js), counted out of
// what the balance has to cover, and marked on their line.
//
// Departing: the ticket-gate cutscene (stores/departure) and then
// /today/run, carrying the chosen lanes in the query — omitted when
// every lane is on, since an empty `lanes` already means the whole
// queue on the backend and the run's session key must not churn.

// Grouped by type, in the lines' order, because the pigment is what
// tells one lane from another and the backend's order interleaves them.
// Stable, so the backend's urgency order within a type survives.
const TYPE_ORDER = LINE_ORDER
function orderLanes(lanes) {
  const rank = l => { const i = TYPE_ORDER.indexOf(laneTypeOf(l)); return i < 0 ? TYPE_ORDER.length : i }
  return [...lanes].sort((a, b) => rank(a) - rank(b))
}

// A line's own name, the same one its gate and its station carry.
const LINE_TITLE = {
  kana: t => t.kanaTitle,
  vocab: t => t.vocabTitle,
  kanji: t => t.kanjiTitle,
  grammar: t => t.grammarTitle,
  personal: t => t.decksTitle,
}
const titlesOf = t => Object.fromEntries(Object.entries(LINE_TITLE).map(([k, f]) => [k, f(t)]))

// 終着 (plan 250): the day's run finishes here. `finish` is the finish's
// state (components/dayclear/useFinish.js): while its answer is awaited
// the print stands with the dial waiting; a clear plays on the cleared
// gate, a partial run on the open one, and both end as Today.
const CLEARED = new Set(['day', 'ticket', 'month'])

export default function GateCard({ today, failed, session = null, finish = null, onKeep = null }) {
  const { t, lang } = useLang()
  const desk = useDesk()
  const credits = useCredits()
  // The lanes switched OFF, by id. Kept as the exceptions rather than
  // the choice so a refetched lane list (a review landed elsewhere)
  // keeps the learner's own switches and every new lane arrives on.
  const [off, setOff] = useState(() => new Set())
  // 区間 (plan 135): the run's length, null for the whole choice.
  // Remembered across visits: a learner who rides fifty a day picks it
  // once.
  const [take, setTakeState] = useState(readTake)
  function setTake(next) {
    setTakeState(next)
    writeTake(next)
  }
  // 主 — the main flashcards alone: each line's recognition
  // card rides and every other mode stays on the platform. A filter
  // over the learner's own switches rather than a rewrite of them, so
  // "every mode" gives back the choice as it stood. The default since
  // plan 199 (the owner's ask), and remembered like the run's length.
  const [main, setMainState] = useState(readMain)
  function setMain(next) {
    setMainState(next)
    writeMain(next)
  }

  if (failed) return null
  if (!today || finish?.status === 'loading') return <PrintWait desk={desk} t={t} finishing={Boolean(finish)} />

  const cleared = finish && CLEARED.has(finish.kind) ? finish : null
  // The day is its main cards (plan 357): once it is cleared, what is left
  // in the other modes is a row of the board, not a gate still open --
  // unless the learner rides every mode, who keeps the gate for them.
  const dayDone = main && mainLeft(today) === 0 && Boolean(today.day_clear?.done)
  if (cleared || dayDone || (today.total ?? 0) === 0) return <ClearedGate today={today} desk={desk} finish={cleared} session={session} onKeep={onKeep} />

  const lanes = orderLanes(today.lanes ?? [])
  const isOn = lane => !off.has(lane.id) && (!main || isMainLane(lane))
  const metered = Boolean(credits && !credits.unlimited)
  // Switch these lanes on or off. Turning on a mode the main-only
  // filter holds back is leaving the filter: what the gate shows stays
  // as it is, the filter's lanes now the learner's own switches, and
  // the lane asked for joins them.
  function choose(ids, on) {
    if (main && on && lanes.some(l => ids.includes(l.id) && !isMainLane(l))) {
      const next = new Set(lanes.filter(l => !isOn(l)).map(l => l.id))
      for (const id of ids) next.delete(id)
      setOff(next)
      setMain(false)
      return
    }
    setOff(prev => {
      const next = new Set(prev)
      for (const id of ids) {
        if (on) next.delete(id)
        else next.add(id)
      }
      return next
    })
  }
  const toggle = id => choose([id], !isOn(lanes.find(l => l.id === id)))
  // ── 路線ごと — the lines in today's queue, as switches ──
  // A line's switch says whether it rides today: lit while any of its
  // lanes does, so a tap takes the line out of the day; unlit, a tap
  // puts it back as the choice of cards would board it (its main
  // flashcard under Principales, every mode under every mode). With the
  // main cards the default (plan 199) most lines ride in part, and a
  // switch lit only for a whole line would have read "off" on every
  // line that rides.
  const lines = TYPE_ORDER
    .map(type => {
      const own = lanes.filter(l => laneTypeOf(l) === type)
      const riding = own.filter(isOn).length
      return { type, lanes: own, due: own.reduce((n, l) => n + laneCount(l), 0), riding, on: riding > 0 }
    })
    .filter(line => line.lanes.length > 0)

  function toggleLine(line) {
    if (line.on) { choose(line.lanes.filter(isOn).map(l => l.id), false); return }
    const want = main ? line.lanes.filter(isMainLane) : line.lanes
    choose((want.length ? want : line.lanes).map(l => l.id), true)
  }

  // What the filter leaves out travels as switched off.
  const offNow = new Set(lanes.filter(l => !isOn(l)).map(l => l.id))
  const Gate = desk ? DeskGate : PhoneGate
  return (
    <Gate
      today={today} lanes={lanes} lines={lines} isOn={isOn} off={offNow}
      toggle={toggle} toggleLine={toggleLine} take={take} setTake={setTake}
      main={main} setMain={setMain} chosen={lanes.filter(l => !off.has(l.id))}
      credits={credits} metered={metered} enforced={Boolean(credits?.enforced)} t={t} lang={lang}
      session={session} finish={finish?.kind === 'partial' ? finish : null}
    />
  )
}

// ── The run a choice makes, for either gate ─────────────────────
// The switches say which lanes; the length (区間, plan 135) how many of
// their cards, dealt the way the queue deals (domain/lanes.splitTake),
// in the queue's order -- `today.lanes` as the server sent them. What
// rides free and what the balance covers are counted on that share.
function runOf({ today, isOn, take, metered, credits, enforced, lang }) {
  const queue = (today.lanes ?? []).filter(isOn)
  const chosenTotal = queue.reduce((n, l) => n + laneCount(l), 0)
  const cut = take != null && take < chosenTotal ? take : null
  const shares = splitTake(queue, cut)
  const share = lane => (isOn(lane) ? shares.get(lane.id) ?? 0 : 0)
  const taken = cut ?? chosenTotal
  // Of the chosen cards, the ones that cost nothing: a free line's and
  // the learning steps' repeats on any line. A pass is not asked.
  const free = metered ? queue.reduce((n, l) => n + laneFreeShare(l, shares.get(l.id) ?? 0), 0) : 0
  const balance = metered ? credits.balance : null
  const { rides, waits } = runFit(taken, balance, free)
  const spr = today.seconds_per_review
  const minutes = minutesFor(taken, spr)
  // The unit is honest about what the figure is: "due" while any of it
  // is owed, "new" when the whole run is the day's ration (a first day,
  // or a day with nothing yet to review).
  const owed = queue.reduce((n, l) => n + (l.due ?? 0), 0)
  // The day's new cards on the lines chosen, in the day or left out of it
  // (plan 362).
  const fresh = (today.new_cards?.lanes ?? []).filter(isOn).reduce((n, l) => n + l.new, 0)
  // Closed only under enforcement, and only at zero WITH nothing free
  // in the run: the gate never blocks in shadow mode (plan 069), and
  // it must never block a run the balance is not being asked to pay
  // for. Nothing chosen is not a run.
  const closed = Boolean(enforced && metered && balance === 0 && free === 0)
  return {
    queue, chosenTotal, cut, share, taken, free, balance, rides, waits, minutes, owed, fresh, closed, spr,
    // When the refill lands its next credit (plan 141) -- what a paid
    // lane that cannot board is waiting for.
    clock: nextCreditClock(credits, lang),
  }
}

// What `n` cards take at the learner's pace, rounded, never under a
// minute; nothing before the pace is known.
function minutesFor(n, spr) {
  return spr && n > 0 ? Math.max(1, Math.round((n * spr) / 60)) : null
}

// The two choices: which modes (each line's main flashcard, the
// default, or every one) and how many cards, each option with what it
// rides -- and a length with the minutes it takes, so the consequence of
// a choice is printed before it is made (DESIGN.md, Settings).
function choicesOf(chosen, chosenTotal, spr, t) {
  const everyMode = chosen.reduce((n, l) => n + laneCount(l), 0)
  const mainCards = chosen.filter(isMainLane).reduce((n, l) => n + laneCount(l), 0)
  const steps = TAKE_STEPS.filter(n => n < chosenTotal)
  const sub = n => {
    const m = minutesFor(n, spr)
    return m == null ? null : `${m} ${t.gateMinutes}`
  }
  return {
    kinds: [
      { key: 'main', label: t.gateModesMainName, figure: mainCards },
      { key: 'all', label: t.gateModesAllName, figure: everyMode },
    ],
    steps,
    lengths: [
      ...steps.map(n => ({ key: String(n), label: String(n), sub: sub(n) })),
      { key: 'all', label: t.gateTakeWord, sub: sub(chosenTotal) },
    ],
  }
}

// Same tap the board rows used to make: the announcement, then the
// gate. The section is Today's, with the run's path, and `stage`: the
// run is drawn on the stage, so on the desk the gate spans the window
// from its first frame (TicketGate).
function departWith(today, off, cut, t) {
  playAnnouncement('today')
  beginDeparture({ ...sectionFor('/today', t), path: runPathFor(today.lanes ?? [], off, cut), stage: true })
}

// Each line's share of the run and what is chosen of it, in the lines'
// order: the dial's arcs and the legend.
function mixOf(lines, isOn, share) {
  return lines
    .map(line => ({
      type: line.type,
      chosen: line.lanes.filter(isOn).reduce((n, l) => n + laneCount(l), 0),
      n: line.lanes.reduce((n, l) => n + share(l), 0),
    }))
    .filter(part => part.chosen > 0)
}

// ── The dial's middle: the count and what it is; on the print the
// disc holds them, and the minutes and the hour they end are a line
// under the rings (the clock read once a minute, so it moves with it).
function unitOf({ taken, cut, chosenTotal, owed }, t) {
  return cut != null ? t.gateTakeOf(chosenTotal) : (owed === 0 && taken > 0 ? t.newUnit : t.dueUnit)
}

function DialCount({ run, t, roll = null }) {
  // Three figures: a style whose digits are wide sets them smaller.
  const long = Math.max(run.taken, roll?.from ?? 0) > 99 ? ' tdy-dial__count--long' : ''
  return (
    <>
      {roll ? (
        // 途中下車 (plan 250, B4·a): the count rolls down from what the gate
        // held before the run to what it holds now.
        <span className={`tdy-dial__count tdy-dial__count--roll${long}`}>
          <Odometer value={roll.rolled ? run.taken : roll.from} />
          <span className="sr-only">{run.taken}</span>
        </span>
      ) : (
        <span className={`tdy-dial__count${long}`}>{run.taken}</span>
      )}
      <span className="tdy-dial__unit">{unitOf(run, t)}</span>
    </>
  )
}

function DialTime({ run, t, lang, style }) {
  const now = useMinute()
  const { minutes } = run
  if (minutes == null) return null
  const ends = refillClock(new Date(now.getTime() + minutes * 60_000).toISOString(), lang)
  return (
    <p className="tdy-dial__line tpr-at" style={style}>
      <b className="tdy-dial__time" role="img" aria-label={t.gateMinutesLabel(minutes)}>≈ {minutes} {t.gateMinutes}</b>
      {ends && <> · <span className="tdy-dial__end">{t.gateEndsAt(ends)}</span></>}
    </p>
  )
}

// ── 浮世絵 — the gate on the print of the hour (plan 205) ─────────
// The owner's pick of the canvas "Tsuji — Today, the visit card"
// (round 9): the gate stands on a print of the hour (TodayPrint), its
// dial the print's sun or moon, the lines under the dial set on the
// sky, the title slip down the right edge; on a phone the row and the
// gate at the thumb over the print's foreground, on the desk the gate
// under the dial and the services' board hung beside it. Everything
// placed on the print is placed in its units (print/usePrint.js), so it
// stands where the canvas drew it at any size. The frame chooses the
// print (`print`, null until it has been measured): a wide one in the
// phone's layout takes the desk's.
function usePrint(layout, anchorRef, hourOverride = null) {
  const now = useMinute()
  const dream = useSkin() === 'dream'
  const theme = useShownTheme()
  // A month's finish is a night's, whatever the hour (plan 250, B3·b).
  // Dream lake has two (plan 360), and the theme says which.
  const hour = hourOverride ?? (dream ? (theme === 'light' ? 'day' : 'night') : printHour(now))
  // The season's print at that hour (plan 261), or the lake at it.
  const lookAt = h => (dream ? dreamName(h === 'night' ? 'dark' : 'light') : printName(now, h))
  const look = lookAt(hour)
  const [frameRef, box] = usePrintFrame(layout, anchorRef)
  const print = box?.print ?? layout
  const frame = frameOf(look, print)
  return {
    now, hour, look, frame, frameRef, box, print: box?.print ?? null,
    // The night's look, which a month's finish turns to (plan 250).
    nightLook: lookAt('night'),
    style: printVars(look, print, box), dial: { frame, disc: lookOf(look).disc },
  }
}

// The wait, drawn: the print of the hour comes first, the dial empty
// over it until the day has.
function PrintWait({ desk, t, finishing = false }) {
  const layout = desk ? 'desk' : 'phone'
  const p = usePrint(layout)
  const { frame } = p
  return (
    <div className={`tdy tdy--print tdy--${layout}`} style={p.style} data-hour={p.hour}>
      {finishing && !desk && <FinishGround />}
      <TodayPrint look={p.look} device={p.print} frameRef={p.frameRef} />
      <section className="tdy-hero tdy-hero--print tdy-wait" aria-busy="true" aria-label={t.fareGate}>
        <PrintTitle now={p.now} look={p.look} />
        <TodayDial parts={[]} print={p.dial} className="tpr-at" style={at(frame.cx, frame.cy)}><Loading tight /></TodayDial>
      </section>
    </div>
  )
}

// What the dial and its legend draw, for either gate.
function dialOf({ lines, isOn, run, metered }) {
  const mix = mixOf(lines, isOn, run.share)
  const parts = mix.map(m => ({ key: m.type, n: m.chosen, lit: m.n }))
  const short = metered && run.waits > 0
  return { mix, parts, short, fare: short ? { rides: run.rides, total: run.taken } : null }
}

// A lane as a switch's content: its tick, where over what, its tags
// and what it puts in the run.
function LaneRow({ lane, on, metered, t }) {
  return (
    <>
      <span className="lane__tick" aria-hidden="true">{on && <CheckIcon size={11} />}</span>
      <span className="lane__names">
        <span className="lane__where">{whereOf(lane, t, kanaSetLabel)}</span>
        <span className="lane__mode">{modeLabel(t, lane.mode)}</span>
      </span>
      {metered && isFreeLane(lane) && <span className="lane__free">{t.freeFare}</span>}
      {lane.new > 0 && <span className="lane__new">{t.laneNew(lane.new)}</span>}
      <span className="lane__due">{laneCount(lane)}</span>
    </>
  )
}

// ── 線 — a line in the services: its switch, its share, its modes ──
// The head is the line's switch (its tick, its name, its share of the
// run, and what it holds today when that is more). Under it, a line of
// one mode says it; a line of several lists them as switches behind a
// chevron, on the desk as on a phone (plan 199b, the owner's word: the
// details are not opened by default). `bare` (the desk's panel) keeps a
// closed line to its one row: what rides of it is a tap away.
// Opened, a line whose modes the learner chooses (plan 273) also offers
// its other modes, to add to Today or take off (LineModes).
function LineRow({ line, isOn, share, toggle, toggleLine, metered, open, onOpen, bare = false, session, t }) {
  const many = line.lanes.length > 1
  const modal = MODE_LINES.includes(line.type)
  const opens = many || modal
  const title = LINE_TITLE[line.type]?.(t) ?? line.type
  const lineShare = line.lanes.reduce((n, l) => n + share(l), 0)
  const free = metered && line.lanes.every(isFreeLane)
  const riding = line.lanes.filter(isOn)
  const fresh = riding.reduce((n, l) => n + (l.new ?? 0), 0)
  const said = l => `${whereOf(l, t, kanaSetLabel)} · ${modeLabel(t, l.mode)}`
  const sub = riding.length
    ? [riding.map(said).join(' · '), fresh > 0 ? t.laneNew(fresh) : null].filter(Boolean).join(' · ')
    : t.gateLineNone
  return (
    <li className={`tdy-line${line.on ? '' : ' tdy-line--off'}`} style={{ '--lane-color': LINE_COLOR[line.type] }}>
      <button type="button" className="tdy-line__head" aria-pressed={line.on} onClick={() => toggleLine(line)}>
        <span className="lane__tick" aria-hidden="true">{line.on && <CheckIcon size={12} />}</span>
        <span className="tdy-line__name">
          {title}
          {free && <span className="tdy-line__tag">{t.freeFare}</span>}
        </span>
        <span className="tdy-line__n">
          {line.on ? lineShare : line.due}
          {line.on && lineShare !== line.due && <small> / {line.due}</small>}
        </span>
      </button>
      {opens && (
        <button type="button" className="tdy-line__more" aria-expanded={open} aria-label={t.gateLineModes(title)} onClick={() => { playClick(); onOpen() }}>
          <ChevronIcon direction={open ? 'up' : 'down'} size={16} />
        </button>
      )}
      {opens && open ? (
        <>
          {many ? (
            <div className="tdy-line__lanes" role="group" aria-label={t.gateLineModes(title)}>
              {line.lanes.map(lane => {
                const on = isOn(lane)
                return (
                  <button key={lane.id} type="button" className={`lane${on ? '' : ' lane--off'}`} aria-pressed={on} onClick={() => toggle(lane.id)}>
                    <LaneRow lane={lane} on={on} metered={metered} t={t} />
                  </button>
                )
              })}
            </div>
          ) : (
            <span className="tdy-line__sub">{sub}</span>
          )}
          {modal && <LineModes line={line.type} session={session} t={t} />}
        </>
      ) : bare ? null : (
        <span className="tdy-line__sub">{sub}</span>
      )}
    </li>
  )
}

// ── 主 — a line's other modes, added to Today or taken off (plan 273) ──
// Each a chip, lit while Today deals it beside the line's main mode: a
// tap adds it (its first cards come once the main mode has taught
// them) or takes it off, for every day after this one too. The modes
// are asked when a line is opened, never before.
function LineModes({ line, session, t }) {
  const { data } = useLearnerModes()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  if (!data) return null
  const main = data.main?.[line]
  const extras = (data.choices?.extra?.[line] ?? []).filter(mode => mode !== main)
  const added = data.extra?.[line] ?? []
  if (!extras.length) return null
  function flip(mode) {
    playClick()
    setBusy(true)
    setFailed(false)
    const next = added.includes(mode) ? added.filter(m => m !== mode) : [...added, mode]
    setExtraModes(line, next, session)
      .catch(() => setFailed(true))
      .finally(() => setBusy(false))
  }
  return (
    <div className="tdy-line__add">
      <span className="tdy-line__add-name" aria-hidden="true">{t.gateLineAdd}</span>
      <Chips label={t.gateLineAdd}>
        {extras.map(mode => {
          const on = added.includes(mode)
          const name = modeLabel(t, mode)
          return (
            <Chip key={mode} on={on} disabled={busy} data-mode={mode} aria-label={on ? t.gateModeRemove(name) : t.gateModeAdd(name)} onClick={() => flip(mode)}>
              {on ? <CheckIcon size={12} /> : <PlusIcon size={12} />}
              {name}
            </Chip>
          )
        })}
      </Chips>
      {failed && <span className="hint" role="alert">{t.onbPassError}</span>}
    </div>
  )
}

// Which lines stand open, a line's modes under it.
function useOpenLines() {
  const [open, setOpen] = useState(() => new Set())
  const flip = type => setOpen(prev => {
    const next = new Set(prev)
    if (next.has(type)) next.delete(type)
    else next.add(type)
    return next
  })
  return [open, flip]
}

// ── 選 — the services: the choices and the lines ─────────────────
// The sheet's body on a phone. No title over any choice (the owner's
// word on the canvas): each option says what it is and what it rides.
function Services({ lines, isOn, run, toggle, toggleLine, choices, main, setMain, setTake, newCards = null, metered, session, t }) {
  const { share, cut } = run
  const [open, flip] = useOpenLines()
  return (
    <>
      <div className="tdy-asks">
        {/* 手札 (plan 362): the day's new cards, in it or left out. */}
        <NewCardsSeg choice={newCards} owed={run.owed} fresh={run.fresh} session={session} />
        <Seg full className="tdy-seg" label={t.gateWhich} options={choices.kinds} value={main ? 'main' : 'all'} onChange={key => setMain(key === 'main')} />
        {choices.steps.length > 0 && (
          <Seg full className="tdy-seg tdy-seg--two" label={t.gateHowMany} options={choices.lengths} value={cut != null ? String(cut) : 'all'} onChange={key => setTake(key === 'all' ? null : Number(key))} />
        )}
      </div>
      <ul className="tdy-lines" aria-label={t.todayLines}>
        {lines.map(line => (
          <LineRow
            key={line.type}
            line={line} isOn={isOn} share={share} toggle={toggle} toggleLine={toggleLine} metered={metered} t={t}
            open={open.has(line.type)}
            onOpen={() => flip(line.type)}
            session={session}
          />
        ))}
      </ul>
    </>
  )
}

// ── 今宵 — the run's panel on the desk (plan 370) ─────────────────
// The owner's pick A of the canvas "Tsuji — the computer version": one
// panel over the print, read down as one sentence. What the run is and
// how long it takes; how many of its cards, one control; its lines, a
// row each; then the two things that are on or off, a switch each (the
// day's new cards, every mode). The week it belongs to under them.
function RunBoard({ today, evening, lines, isOn, run, toggle, toggleLine, choices, main, setMain, setTake, metered, session, t }) {
  const { share, cut, minutes } = run
  const [open, flip] = useOpenLines()
  // A day whose lanes are all main ones has no other mode to switch on.
  const others = (today.lanes ?? []).some(l => !isMainLane(l))
  const [mains, every] = choices.kinds
  return (
    <section className="tdy-desk__panel desk-bd" aria-labelledby="run-board">
      <header className="desk-bd__head">
        <h2 id="run-board">{evening ? t.tonightTitle : t.todayTitle}</h2>
        {minutes != null && <span>{t.gateMinutesLabel(minutes)}</span>}
      </header>
      {choices.steps.length > 0 && (
        <Seg
          full className="tdy-seg desk-bd__take" label={t.gateHowMany}
          options={[
            ...choices.steps.map(n => ({ key: String(n), label: String(n) })),
            { key: 'all', label: t.gateTakeWord, figure: run.chosenTotal },
          ]}
          value={cut != null ? String(cut) : 'all'} onChange={key => setTake(key === 'all' ? null : Number(key))}
        />
      )}
      <ul className="tdy-lines" aria-label={t.todayLines}>
        {lines.map(line => (
          <LineRow
            key={line.type}
            line={line} isOn={isOn} share={share} toggle={toggle} toggleLine={toggleLine} metered={metered} t={t}
            open={open.has(line.type)}
            onOpen={() => flip(line.type)}
            bare
            session={session}
          />
        ))}
      </ul>
      <div className="desk-bd__switches">
        {/* 手札 (plan 362): the day's new cards, in it or left out. */}
        <NewCardsSwitch choice={today.new_cards} session={session} />
        {others && (
          <button type="button" role="switch" className="desk-bd__switch" aria-checked={!main} data-action="every-mode" onClick={() => { playClick(); setMain(!main) }}>
            <span>{t.gateModesAllName}{every.figure > mains.figure && <small>+{every.figure - mains.figure}</small>}</span>
            <span className="bz-switch" aria-hidden="true"><span className="bz-switch__knob" /></span>
          </button>
        )}
      </div>
      <DeskWeek today={today} />
    </section>
  )
}

// ── 一押し — the gate on a phone (plan 166, redrawn by plan 199) ──
// The dial and its legend on the room's middle, and at the thumb the
// row that says what the run is (and opens the services) over the gate.
// The foot never leaves the screen (owner-directed): it docks on the
// tab bar on the page's own ground, and the air gives way first.
function PhoneGate({ today, lanes, lines, isOn, off, toggle, toggleLine, take, setTake, main, setMain, chosen, credits, metered, enforced, t, lang, session, finish = null }) {
  const [open, setOpen] = useState(false)
  const run = runOf({ today, isOn, take, metered, credits, enforced, lang })
  const choices = choicesOf(chosen, run.chosenTotal, run.spr, t)
  const { mix, parts, short, fare } = dialOf({ lines, isOn, run, metered })
  const fin = finish
  const thread = fin && !short ? threadOf(today, fin) : null
  const riding = lanes.filter(isOn).length
  const depart = () => { setOpen(false); departWith(today, off, run.cut, t) }
  const gate = (
    <GateButton
      label={fin ? t.finContinue : t.depart}
      onClick={depart}
      aria-label={t.todayDue(run.taken)}
      disabled={run.closed || run.taken === 0}
      arrive={Boolean(fin?.live)}
      arriveDelay={fin ? fin.ms('KEY') : 0}
    />
  )

  const p = usePrint('phone')
  const { frame } = p
  return (
    <div className={finishClass('tdy tdy--print tdy--phone', fin)} style={p.style} data-hour={p.hour}>
      {fin && <FinishGround />}
      <TodayPrint look={p.look} device={p.print} frameRef={p.frameRef} />
      <section className="tdy-hero tdy-hero--print" aria-label={t.fareGate}>
        <PrintTitle now={p.now} look={p.look} />
        <NewCardsHand choice={today.new_cards} session={session} hold={Boolean(fin?.playing)} />
        <TodayDial parts={parts} fare={fare} thread={thread} print={p.dial} className="tpr-at" style={at(frame.cx, frame.cy)}>
          <span className="tdy-dial__gate" data-guide="today.gate" aria-hidden="true" />
          <DialCount run={run} t={t} roll={rollOf(run, fin)} />
        </TodayDial>
        {fin
          ? <FinishStake today={today} fin={fin} t={t} style={at(frame.cx, frame.cy + frame.fare + BELOW.time)} />
          : <DialTime run={run} t={t} lang={lang} style={at(frame.cx, frame.cy + frame.fare + BELOW.time)} />}
        <div className="tpr-at" style={at(frame.cx, frame.cy + frame.fare + BELOW.keys)}>
          {short
            ? <FareKey rides={run.rides} waits={run.waits} clock={run.clock} t={t} />
            : thread
              ? fin.at('KEY') && <ThreadKey done={thread.rides} left={thread.total - thread.rides} t={t} className="clrk-fade" />
              : <LineKeys mix={mix} titles={titlesOf(t)} label={t.todayLines} />}
        </div>
        {/* 任務 (plan 331): the day's missions, one pill under the legend, a
            clear step below it since the pill grew to its rails (plan 339). */}
        {!fin && <MissionsGate session={session} style={at(frame.cx, frame.cy + frame.fare + BELOW.keys + 38)} />}
      </section>
      <span className="tdy__air" aria-hidden="true" />

      <div className="tdy__foot">
        {/* The reviews piled up (plan 254), the new cards a catch-up
            paused (plan 343) and the level that does not fit (plan 224),
            over the run's own row. */}
        <ComebackLine today={today} session={session} hold={Boolean(fin?.playing)} />
        {/* 増発 (plan 343): the new cards a catch-up just paused, offered back. */}
        <RushLine today={today} session={session} hold={Boolean(fin?.playing)} />
        <LevelFitLine session={session} />
        {/* 縁 (plan 332): the referral's slip, only while it has something to say. */}
        <ReferralNotice session={session} />
        {/* 週報 · 月報 (plan 345): the period just ended, once, at a glance. */}
        <RecapLine session={session} hold={Boolean(fin?.playing)} />
        <button type="button" className="tdy-door" onClick={() => { playClick(); setOpen(true) }} aria-haspopup="dialog">
          <span className="tdy-door__what">
            <b>{main ? t.gateModesMainName : t.gateModesAllName}</b>
            {' · '}{run.cut ?? t.gateTakeAllWord}
            {' · '}{t.gateServicesN(riding)}
          </span>
          <span className="tdy-door__go">{t.gateAdjust}<ChevronIcon direction="right" size={16} /></span>
        </button>
        {/* The duels' key beside the gate (plan 287). */}
        <div className="tdy-gaterow">
          {gate}
          <DuelKey hold={Boolean(fin?.playing)} arrive={Boolean(fin?.live)} arriveDelay={fin ? fin.ms('KEY') : 0} />
        </div>
      </div>

      <Sheet open={open} onClose={() => setOpen(false)} title={t.todayTitle} icon={CalendarIcon} label={t.gateServicesTitle} className="tdy-sheet">
        <Services
          lines={lines} isOn={isOn} run={run} toggle={toggle} toggleLine={toggleLine}
          choices={choices} main={main} setMain={setMain} setTake={setTake}
          newCards={today.new_cards} metered={metered} session={session} t={t}
        />
        <TodayDay today={today} />
        <div className="tdy-sheet__foot">{gate}</div>
      </Sheet>
    </div>
  )
}

// ── 机 — the gate as the desk draws it (plans 199, 205, 370) ──────
// The print across the whole window; on it the dial, the minutes it
// takes and the day's missions, the gate at its foot. Beside them the
// run's panel (RunBoard), whose lines are the dial's legend: nothing
// under the dial says again what the panel says of them. Over the panel
// the few lines that have something to tell, when they do.
// The sky the frame cut off the print's top, in its units, given back to
// the dial: it hangs as far under the window's edge as the canvas hung
// it, as long as what stands under it (the minutes, the missions) keeps
// clear of the gate.
const UNDER_DIAL = 62
const GATE_ROOM = 172
function skyRoom({ box, frame }) {
  if (!box) return 0
  const { u, y, h } = box
  const free = (h - GATE_ROOM - y) / u - (frame.cy + frame.fare + UNDER_DIAL)
  return Math.max(0, Math.min(-y / u, free))
}

function DeskGate({ today, lines, isOn, off, toggle, toggleLine, take, setTake, main, setMain, chosen, credits, metered, enforced, t, lang, session, finish = null }) {
  const run = runOf({ today, isOn, take, metered, credits, enforced, lang })
  const choices = choicesOf(chosen, run.chosenTotal, run.spr, t)
  const { parts, short, fare } = dialOf({ lines, isOn, run, metered })
  const fin = finish
  const thread = fin && !short ? threadOf(today, fin) : null
  // What this choice leaves for tomorrow, for the week ahead beside it.
  const left = Math.max(0, (today.total ?? 0) - run.taken)
  useEffect(() => {
    publishLeft(left)
    return () => publishLeft(0)
  }, [left])
  const depart = () => departWith(today, off, run.cut, t)
  const closed = run.closed || run.taken === 0
  // The print centres on the gate's column, so the dial stands over the gate.
  const hero = useRef(null)
  const p = usePrint('desk', hero)
  const { frame } = p
  const cy = frame.cy + skyRoom(p)
  const evening = p.now.getHours() >= 18 || p.now.getHours() < 4

  return (
    <div className={finishClass('tdy-desk tdy--print tdy--desk', fin)} style={p.style} data-hour={p.hour}>
      <TodayPrint look={p.look} device={p.print} frameRef={p.frameRef} />
      <section className="tdy-hero tdy-hero--print" aria-label={t.fareGate}>
        <PrintTitle now={p.now} look={p.look} />
        <TodayDial parts={parts} fare={fare} thread={thread} print={p.dial} className="tpr-at" style={at(frame.cx, cy)}>
          <span className="tdy-dial__gate" data-guide="today.gate" aria-hidden="true" />
          <DialCount run={run} t={t} roll={rollOf(run, fin)} />
        </TodayDial>
        {fin
          ? <FinishStake today={today} fin={fin} t={t} style={at(frame.cx, cy + frame.fare + 28)} />
          : <DialTime run={run} t={t} lang={lang} style={at(frame.cx, cy + frame.fare + 28)} />}
        {/* What follows the minutes, one column: nothing in it is run
            into, in either style (plan 360). */}
        <div className="tdy-desk__keys tpr-at tpr-at--top" style={at(frame.cx, cy + frame.fare + 62)}>
          {short && <FareKey rides={run.rides} waits={run.waits} clock={run.clock} t={t} />}
          {thread && fin.at('KEY') && <ThreadKey done={thread.rides} left={thread.total - thread.rides} t={t} className="clrk-fade" />}
          {!fin && <MissionsGate session={session} inline />}
        </div>
      </section>
      <div className="tdy-desk__hero" ref={hero}>
        <div className="tdy-desk__go" style={{ '--tdy-axis': frame.cx }}>
          <div className="tdy-gaterow">
            <GateButton
              label={fin ? t.finContinue : t.depart}
              onClick={depart}
              aria-label={t.todayDue(run.taken)}
              keys
              disabled={closed}
              arrive={Boolean(fin?.live)}
              arriveDelay={fin ? fin.ms('KEY') : 0}
            />
            <DuelKey hold={Boolean(fin?.playing)} arrive={Boolean(fin?.live)} arriveDelay={fin ? fin.ms('KEY') : 0} />
          </div>
        </div>
      </div>
      <aside className="tdy-desk__col">
        <ComebackLine today={today} session={session} hold={Boolean(fin?.playing)} />
        {/* 増発 (plan 343): the new cards a catch-up just paused, offered back. */}
        <RushLine today={today} session={session} hold={Boolean(fin?.playing)} />
        <LevelFitLine session={session} />
        <ReferralNotice session={session} />
        {/* 週報 · 月報 (plan 345): the period just ended, once, at a glance. */}
        <RecapLine session={session} hold={Boolean(fin?.playing)} />
        <RunBoard
          today={today} evening={evening} lines={lines} isOn={isOn} run={run} toggle={toggle} toggleLine={toggleLine}
          choices={choices} main={main} setMain={setMain} setTake={setTake} metered={metered} session={session} t={t}
        />
      </aside>
      <DepartKey onDepart={depart} disabled={closed} />
    </div>
  )
}

// ── 終着 — the finish's marks on an open gate (plan 250, B4·a) ─────
// A run that left cards comes back to the gate for them; the dial's
// thin ring says the day (what it has ridden solid, what waits dotted,
// a stop where the learner got off), the count rolls down from what the
// gate held, and the line under the dial says what the rest is for.

/** The finish's state on a gate's root: a skip and reduced motion, as
 *  the kit's primitives read them (index.css, 191:primitives). */
function finishClass(base, fin) {
  if (!fin) return base
  return [base, 'tdy--fin', fin.skipped && 'clrk--skip', fin.reduced && 'clrk--reduced'].filter(Boolean).join(' ')
}

/** What stands under the phone's bars while a finish has sent them away
 *  (stores/stage's useChromeAway): the print's sky over its top, its
 *  ground under its foot, so the bars arrive over the print. */
function FinishGround() {
  return <div className="tdy-fin-ground" aria-hidden="true" />
}

/** The day's thread: what today has reviewed and what is left of it. */
function threadOf(today, fin) {
  const left = mainLeft(today)
  const done = today.reviewed?.total ?? fin.run?.cleared ?? 0
  if (!(left > 0) || !(done > 0)) return null
  return { rides: done, total: done + left, ride: fin.at('THREAD'), stop: fin.at('STOP') }
}

/** The count's roll, from what the gate held before the run. */
function rollOf(run, fin) {
  if (!fin) return null
  return { from: run.taken + (fin.run?.cleared ?? 0), rolled: fin.at('ROLL') }
}

/** Under the dial: the minutes the rest of the day takes and what
 *  clearing it pays, the day's stamp and its prime. */
function FinishStake({ today, fin, t, style }) {
  if (!fin.at('LINE')) return null
  const minutes = minutesFor(mainLeft(today), today.seconds_per_review)
  const preview = fin.result?.preview
  const stake = (preview?.bonus ?? 0) + (preview?.jackpot ?? 0)
  return (
    <p className="tdy-dial__line tdy-fin-stake tpr-at clrk-fade" style={style}>
      {minutes != null && <><b className="tdy-dial__time" role="img" aria-label={t.gateMinutesLabel(minutes)}>≈ {minutes} {t.gateMinutes}</b>{' '}</>}
      {t.finStake}
      {stake > 0 && <>{' · '}<b className="tdy-fin-stake__xp">+{stake}&#160;{t.clrXpUnit}</b></>}
    </p>
  )
}

// The week the run belongs to: the days in a row, a bar a day, and what
// else the day holds in a line (the basics' unit, a catch-up, the next
// block of the agenda). The panel's foot, and a panel of its own beside
// a cleared dial.
function DeskWeek({ today, fade = false }) {
  return (
    <div className={`desk-bd__week${fade ? ' clrk-fade' : ''}`}>
      <WeekAhead />
      <DayNotes today={today} />
    </div>
  )
}

// ── 済 — a day with nothing due (plans 199, 206) ─────────────────
// The owner's ruling on the canvas: the empty gate looked cheap. The
// dial closes round the day it was: its ring is today's reviews by line
// (/api/today's `reviewed`). Under it what the day was and the week's
// stamps; at the foot tomorrow as a row of a departure board, and the
// gate shut, saying when it opens. On the print (plan 206, the owner's
// pick G3 of the canvas, round 10) the disc itself is the day's
// 駅スタンプ, cut in red where the sun or the moon was (TodayDial's
// CutSeal), and the last train has gone from the viaduct. A day with
// nothing reviewed and nothing due stamps nothing: the hour's own disc,
// saying the learner is up to date.
//
// 終着 (plan 250): the day's run finishes here (`finish`, useFinish's
// state, timed by its beats). Every day the seal is slammed onto the
// disc, the ring closing round it; the day's fare and its prime under
// what the day was, the week's stamp pressed; the board takes the run's
// wrong pile (À revoir, a door to its cards). On a streak's ticket
// (3, 7, 14) a crane a day crosses the print and the ticket comes to
// the board, punched there; on a month (30 and on) night falls, a
// lantern a day is set on the lake and the gold ticket rises out of
// their light under the moon. What the finish adds stays for the visit.
function ClearedGate({ today, desk, finish = null, session = null, onKeep = null }) {
  const { t, lang } = useLang()
  const summary = useProfileSummary()
  const fin = finish
  const kind = fin?.kind ?? null
  const model = fin?.model ?? null
  // A beat has come (always, without a finish); the transients play only
  // on a clock running as drawn. (`at` is the print's place.)
  const came = beat => !fin || fin.at(beat)
  const live = Boolean(fin?.live)
  const day = fin?.result?.day ?? utcToday()
  const reviewed = today.reviewed
  const stamped = Boolean(fin) || (reviewed?.total ?? 0) > 0
  const parts = TYPE_ORDER
    .map(key => ({ key, n: reviewed?.by_line?.[key] ?? 0 }))
    .filter(p => p.n > 0)
  // The week: the answer's on a finish (today's stamp counted), the
  // profile's otherwise.
  const streak = model ? model.streak : summary?.streak ?? 0
  const week = model?.week?.length ? model.week : summary?.streak > 0 ? restWeek(summary.week, [], day) : null
  const tomorrow = today.tomorrow
  const opens = opensWords(today.next_due, t, lang)
  const held = today.review?.held ?? 0
  // The other modes' cards, a bonus past the day (plan 357).
  const bonus = Math.max(0, (today.total ?? 0) - mainLeft(today))
  const [pile, setPile] = useState(false)
  function ride(path) {
    playAnnouncement('today')
    beginDeparture({ ...sectionFor('/today', t), path, stage: true })
  }
  function share() {
    if (!model?.ticket) return
    shareTicket({
      days: model.ticket.days,
      day: fin.result.day,
      t,
      lang,
      figures: { reviews: summary?.totalReviews, words: summary?.wordsLearned, level: summary?.jlptLevel },
    })
  }
  // On the desk the print centres on the gate's column, as DeskGate's does.
  const heroRef = useRef(null)
  // A month's finish is a night's (B3·b): the print turns under the veil.
  const p = usePrint(desk ? 'desk' : 'phone', desk ? heroRef : null, fin?.night ? 'night' : null)
  const { frame } = p
  const nightFalls = kind === 'month' && p.hour !== 'night'
  // The night the finish turns to: the season's (plan 261).
  const { nightLook } = p
  useEffect(() => {
    if (kind === 'month' && p.print) preloadPrint(nightLook, p.print)
  }, [kind, p.print, nightLook])
  // ... and heard: the night's lake from the dusk on, for as long as the
  // print holds the night (plan 250b).
  useEffect(() => (kind === 'month' ? holdAmbianceHour('night') : undefined), [kind])
  const sealBeat = kind === 'day' ? 'SLAM' : 'PRESS_SEAL'
  const seal = stamped && came(sealBeat)
    ? { day: weekdayKanji(day), foot: sealDate(day), label: t.clrSealAria(longDate(day, lang)) }
    : null
  // The stamp comes down until its way in has ended; then it is the disc.
  const stamp = seal && fin && !came('SEALED') ? (kind === 'day' ? 'slam' : 'press') : null
  const k = frame.disc / 80
  // Under the dial, in the print's units: the day's fare in the legend's
  // place on the everyday finish, and the week under it.
  const fareLine = kind === 'day'
  const weekAt = fareLine ? BELOW.under : BELOW.week
  // The room the lines take over a phone's foot (printVars' --tpr-room),
  // down to the lowest the finish draws.
  const lowest = kind === 'month' ? 214 * k : weekAt + 14
  const style = { ...p.style, '--tpr-room': p.style['--tpr-room'] + lowest - (BELOW.week + 14) }
  // The month's ticket takes the room the desk's foot leaves it.
  const footRef = useRef(null)
  const ticketRef = useRef(null)
  const fit = useTicketFit(desk && kind === 'month' && came('TICKET'), footRef, ticketRef, p.box)

  const fx = live && (
    <>
      {kind === 'day' && came('IMPACT') && <span className="tdy-dial__flash" aria-hidden="true" />}
      {came(kind === 'day' ? 'LAND' : 'BLOOM') && <span className="tdy-dial__bloom" aria-hidden="true" />}
    </>
  )
  // The slam's hit shakes what stands on the print, not the print.
  const shake = kind === 'day' && live && came('LAND') ? ' clrk-shake' : ''
  const hero = (
    <section className={`tdy-hero tdy-hero--print tdy-hero--clear${shake}`} aria-label={t.fareGate}>
      {live && nightFalls && came('DUSK') && !came('TICKET') && <NightVeil sky={printVars(nightLook, p.print ?? (desk ? 'desk' : 'phone'), null)['--tpr-sky']} />}
      <PrintTitle now={p.now} look={p.look} />
      {kind === 'month' && came('LANTERNS') && (
        <Lanterns days={model.ticket.days} frame={frame} desk={p.print === 'desk'} play={!fin.reduced} label={t.finLanternsAria(model.ticket.days)} />
      )}
      <TodayDial
        parts={came('RING') ? parts : []}
        print={p.dial}
        seal={seal}
        stamp={stamp}
        ringIn={kind === 'day' && live}
        fx={fx}
        className="tpr-at"
        style={at(frame.cx, frame.cy)}
      >
        <span className="tdy-dial__gate" data-guide="today.gate" aria-hidden="true" />
        {!stamped && <span className="tdy-dial__clear">{t.todayNothingDueShort}</span>}
      </TodayDial>
      {kind === 'ticket' && live && came('CRANES') && !came('END') && (
        <Cranes streak={model.streak} frame={frame} desk={p.print === 'desk'} label={t.finCranesAria(model.streak)} />
      )}
      {kind === 'month' && came('TICKET') && (
        <MonthTicket
          days={model.ticket.days}
          date={model.ticket.date ?? ticketDate(day)}
          jackpot={model.fare.jackpot}
          rest={model.rest?.earned ? model.rest : null}
          clip={live ? fin.ms('CLIP') - fin.ms('TICKET') : null}
          glow={live}
          ref={ticketRef}
          style={monthTicketAt(frame, p.print === 'desk', fit)}
        />
      )}
      {stamped && kind !== 'month' && came('RECAP') && (
        <p className={`tdy-recap tdy-dial__line tpr-at${fin ? ' clrk-fade' : ''}`} style={at(frame.cx, frame.cy + frame.fare + BELOW.time)}>
          <b>{reviewed?.total ?? model.count}</b> {t.todayReviewedUnit(reviewed?.total ?? model.count)}
        </p>
      )}
      {fareLine && came('FARE_LINE') && (
        <p className="tdy-recap tdy-fin-fare tdy-dial__line tpr-at clrk-fade" style={at(frame.cx, frame.cy + frame.fare + BELOW.keys)}>
          <b className="tdy-fin-fare__xp">+{model.fare.total}&#160;{t.clrXpUnit}</b>
          {model.fare.bonus > 0 && <>{' · '}{t.finFareOf} <b className="tdy-fin-fare__xp">+{model.fare.bonus}</b> {t.finFarePrime}</>}
        </p>
      )}
      {week && kind !== 'month' && came('WEEK') && (
        <div
          className={`tdy-rally tpr-at${fin ? ' clrk-fade' : ''}${kind === 'ticket' && live ? ' tdy-rally--rings' : ''}`}
          style={at(frame.cx, frame.cy + frame.fare + weekAt)}
        >
          <WeekStamps
            week={week}
            pending={Boolean(fin) && !came('PRESS')}
            press={Boolean(fin) && live}
            gold={kind === 'ticket' && week.every(d => d.state !== 'missed')}
            label={t.todayWeekStamps(streak)}
            slotProps={kind === 'ticket' && live ? (entry, i) => ({ style: { '--rd': `${200 + i * 40}ms` } }) : undefined}
          />
          <span className="tdy-rally__n" aria-hidden="true">
            {fin
              ? <b><Odometer value={came('ROLL') ? streak : Math.max(0, streak - 1)} /></b>
              : <b>{streak}</b>}
            {t.todayStreakDays(streak)}
          </span>
        </div>
      )}
    </section>
  )
  // 回復運転 (plan 217): the share is spent and reviews wait past it --
  // the way on, for a learner who wants more, is the board's first row
  // over tomorrow's, on its glass, so it reads on every print (plan 238,
  // the owner's pick A of the canvas "Tsuji — Réviser plus"). The
  // ceiling is a default, never a lock.
  const missed = kind === 'day' ? (model?.piles?.[0] ?? 0) : 0
  // The day's new cards left out of it (plan 362) come first: the way on
  // the learner may still take today.
  const waiting = today.new_cards && !today.new_cards.taken ? today.new_cards : null
  const rows = [
    waiting && (
      <NewCardsRow
        key="new" choice={waiting} session={session}
        onRide={() => ride(`/today/run?lanes=${encodeURIComponent(waiting.lanes.map(l => l.id).join(','))}`)}
      />
    ),
    held > 0 && (
      <button key="held" type="button" className="tdy-next tdy-board__go" data-action="review-extra" onClick={() => ride('/today/run?extra=1')}>
        <span className="tdy-next__day">{t.todayHeld}</span>
        <b className="tdy-next__n">{held}<small>{t.todayCardsUnit(held)}</small></b>
        <span className="tdy-board__way">{t.todayHeldGo}<ChevronIcon direction="right" size={16} /></span>
      </button>
    ),
    bonus > 0 && (
      <button
        key="bonus" type="button" className="tdy-next tdy-board__go" data-action="review-bonus"
        onClick={() => ride(runPathFor(today.lanes ?? [], new Set((today.lanes ?? []).filter(isMainLane).map(l => l.id)), null))}
      >
        <span className="tdy-next__day">{t.todayBonus}</span>
        <b className="tdy-next__n">{bonus}<small>{t.todayCardsUnit(bonus)}</small></b>
        <span className="tdy-board__way">{t.todayHeldGo}<ChevronIcon direction="right" size={16} /></span>
      </button>
    ),
    missed > 0 && <MissRow key="miss" count={missed} onOpen={() => { playClick(); setPile(true) }} />,
    kind === 'ticket' && (
      <TicketRow
        key="ticket"
        days={model.ticket.days}
        jackpot={model.fare.jackpot}
        rest={Boolean(model.rest?.earned)}
        punch={live ? fin.ms('PUNCH') - fin.ms('BOARD') : null}
      />
    ),
    kind === 'month' && <ShareRow key="share" onShare={() => { playClick(); share() }} />,
    kind !== 'month' && tomorrow?.cards > 0 && (
      <div key="tomorrow" className="tdy-next" role="group" aria-label={t.nudgeWhen.tomorrow}>
        <span className="tdy-next__day">{t.nudgeWhen.tomorrow}</span>
        <b className="tdy-next__n">{tomorrow.cards}<small>{t.todayCardsUnit(tomorrow.cards)}</small></b>
        <span className="tdy-next__min">≈ {tomorrow.minutes} {t.gateMinutes}</span>
      </div>
    ),
    // A guest's card, offered on the first day done (plan 366): last,
    // under what the day has left to do, and once the finish has ended.
    onKeep && stamped && !fin?.playing && <KeepRow key="keep" onKeep={() => { playClick(); onKeep() }} />,
  ].filter(Boolean)
  // A month's foot holds its place from the first beat, unseen until its
  // own: the ticket under the moon is drawn to the room it leaves.
  const hold = kind === 'month'
  const boardCome = came('BOARD')
  const gateCome = came('GATE')
  // The day's board: over the gate on a phone, in the column on the desk,
  // where the print crosses the whole window and what stands under the
  // dial needs the room down to the gate (plan 370).
  const board = (boardCome || (hold && !desk)) && (
    <DuelBoard
      rows={rows}
      ask={!fin?.playing}
      className={`tdy-board${fin ? (boardCome ? ' clrk-arrive' : ' clrk-held') : ''}`}
    />
  )
  const foot = (
    <>
      {/* 週報 · 月報 (plan 345): the period just ended, once -- on a
          cleared day too, which a Sunday evening often is. On the desk
          it stands in the column. */}
      {!desk && <RecapLine session={session} hold={Boolean(fin?.playing)} />}
      {/* The duels as the board's row once the day is done (plan 287):
          the gate is shut, and the key with it. */}
      {!desk && board}
      {(gateCome || hold) && (
        <GateButton
          label={opens ?? t.depart}
          aria-label={opens ?? t.todayNothingDueShort}
          disabled
          arrive={live && gateCome}
          className={gateCome ? '' : 'clrk-held'}
        />
      )}
    </>
  )
  const sheet = pile && model && (
    <PileSheet
      name={t.clrPiles[0]}
      count={missed}
      cards={model.cards.filter(c => c.verdict === 0)}
      ink={VERDICT_INK[0]}
      onClose={() => setPile(false)}
    />
  )

  if (desk) {
    return (
      <div className={finishClass('tdy-desk tdy--print tdy--desk tdy--clear', fin)} style={style} data-hour={p.hour}>
        <TodayPrint look={p.look} device={p.print} frameRef={p.frameRef} train={false} />
        {hero}
        <div className="tdy-desk__hero" ref={heroRef}>
          <div className="tdy-desk__go tdy-desk__go--clear" style={{ '--tdy-axis': frame.cx }} ref={footRef}>{foot}</div>
        </div>
        <aside className="tdy-desk__col">
          {(board || came('CHROME')) && (
            <section className="tdy-desk__panel desk-bd" aria-label={t.todayDayLabel}>
              {board}
              {came('CHROME') && <DeskWeek today={today} fade={Boolean(fin)} />}
            </section>
          )}
          {came('CHROME') && <RecapLine session={session} hold={Boolean(fin?.playing)} />}
        </aside>
        {sheet}
      </div>
    )
  }
  return (
    <div className={finishClass('tdy tdy--print tdy--phone tdy--clear', fin)} style={style} data-hour={p.hour}>
      {fin && <FinishGround />}
      <TodayPrint look={p.look} device={p.print} frameRef={p.frameRef} train={false} />
      {hero}
      <span className="tdy__air" aria-hidden="true" />
      <div className="tdy__foot">{foot}</div>
      {sheet}
    </div>
  )
}

// The month's gold ticket under the moon (B3·b), in the print's units:
// its top a little under the dial's rings, and how far its foot rises
// from, the lake's middle under the horizon. The kit's ticket is 206px
// tall, drawn at three quarters of the print's scale (four fifths on the
// desk's print, as the canvas drew it), or at `fit` where the window
// leaves it less (useTicketFit).
function monthTicketAt(frame, desk, fit = null) {
  const k = frame.disc / 80
  const top = frame.cy + frame.fare + 14 * k
  const zoom = Math.min(desk ? 0.8 : 0.76, fit ?? Infinity)
  return { '--at-x': frame.cx, '--at-y': top, '--tk-zoom': zoom, '--rise': frame.horizon + 30 - (top + 206 * zoom) }
}

// A short desk (1280×600) has less room under the moon than the canvas
// drew: there the ticket is drawn smaller, down to the room between its
// top and the foot (the gate, in its place from the first beat), never
// under it. The phone's column grows to hold
// it instead (--tpr-room). The zoom on the print it may take, or null
// while unmeasured; measured from the layout (offsetHeight is the
// ticket's height unzoomed, the rest line under it as it is).
function useTicketFit(on, footRef, ticketRef, box) {
  const [fit, setFit] = useState(null)
  useLayoutEffect(() => {
    const foot = footRef.current
    const ticket = ticketRef.current
    if (!on || !foot || !ticket || !box || typeof ResizeObserver === 'undefined') return undefined
    const measure = () => {
      const body = ticket.querySelector('.tdy-mtkt__hold')
      if (!body?.offsetHeight) return
      const rest = ticket.querySelector('.tdy-mtkt__rest')
      const under = rest ? rest.offsetHeight + (parseFloat(getComputedStyle(ticket).rowGap) || 0) : 0
      const room = foot.getBoundingClientRect().top - ticket.getBoundingClientRect().top - under
      setFit(Math.max(0, room) / (body.offsetHeight * box.u))
    }
    const ro = new ResizeObserver(measure)
    ro.observe(foot)
    ro.observe(ticket)
    return () => ro.disconnect()
  }, [on, footRef, ticketRef, box])
  return on ? fit : null
}

// When the shut gate opens: its hour within the day, else the day.
function opensWords(iso, t, lang) {
  if (!iso) return null
  const at = new Date(iso)
  if (!Number.isFinite(at.getTime())) return null
  if (at.getTime() - Date.now() < 20 * 3600_000) return t.gateOpensAt(refillClock(iso, lang))
  const when = untilNext(iso, lang)
  return when ? t.gateOpensIn(when) : null
}

// ── 区間 — the run's length, kept per browser (plan 135) ─────────
const TAKE_KEY = 'tsuji.gateTake'
// 主 — which cards, kept the same way, is lib/gateMain.js's: the widget
// reads it too (plan 341).
function readTake() {
  try {
    const n = Number.parseInt(window.localStorage.getItem(TAKE_KEY) ?? '', 10)
    return TAKE_STEPS.includes(n) ? n : null
  } catch {
    return null
  }
}
function writeTake(n) {
  try {
    if (n == null) window.localStorage.removeItem(TAKE_KEY)
    else window.localStorage.setItem(TAKE_KEY, String(n))
  } catch { /* private window: the choice lasts the visit */ }
}
