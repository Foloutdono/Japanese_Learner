import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useLang } from '../LangContext'
import { apiJson } from '../lib/api'
import { stopwatch } from '../lib/dwell'
import { cellPaths } from '../lib/brush'
import { playClick } from '../lib/audio'
import { track } from '../lib/track'
import { sampleStroke } from '../domain/strokePath'
import { strokeNumbers } from '../domain/strokeNumbers'
import { firstReadings } from '../domain/kanjiReadings'
import { BLIND_TOL, CELLS, SHEET, cellMode, clampCount, clock, drillQuery, finishPayload } from '../domain/drill'
import { useTraceRun } from '../hooks/useTraceRun'
import { usePracticeXp } from '../hooks/usePracticeXp'
import { startTally } from '../stores/runTally'
import { StudyStage } from '../components/study/StudyStage'
import { TraceBoard } from '../components/study/TraceBoard'
import { GlossList } from '../components/study/gloss'
import { Loading } from '../components/ui/Loading'
import Empty from '../components/ui/Empty'
import { EyeIcon, UndoIcon } from '../components/ui/Icons'
import { DrillDone } from '../components/drill/DrillDone'

// ── 練習帳 — the kanji drill sheet's run (plan 353) ─────────────────
// The owner's pick A of the canvas "Tsuji — Kanji drill sheet options",
// refined on its second page. Five kanji; each is watched (its strokes
// drawn in, in order), traced twice on the board with its help (the
// hollow, the dot, the chevrons: TraceBoard, plan 263), then written
// fourteen times from memory on the blind board, washi instead of sumi,
// with nothing of the glyph under the hand. The strokes are judged as
// the tour judges them; a cell is done when its last stroke is, and the
// run moves on by itself.
//
// Over the board, the kanji (its model with the strokes numbered, its
// gloss and readings) and the row of its sixteen cells filling with the
// learner's own hand (lib/brush). Over all of it, the engaged time
// (lib/dwell: a hidden tab is not counted), which the sheet keeps.
//
// The sheet's kanji come from /api/drill/kanji: `?k=` (a kanji run's, a
// dictionary entry's), `?level=`, or the learner's latest. A sheet
// written pays its XP and a studied day once (/api/drill/finish) and
// costs nothing (the owner's call). The learner's lines never leave the
// device: they are drawn into the sheet here and kept in no request.

const STROKE_MS = 450
// The model's numbers, in its own units: the largest a kanji leaves room for.
const NUMBER_SIZES = [13, 11.5, 10, 9, 8]
// The meanings the card names, in characters: two lines beside the model
// on a phone. All of 発's took five and put the board under the fold.
const GLOSS_ROOM = 36

export default function DrillRun({ session }) {
  const { t, lang } = useLang()
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const chars = params.get('k') ?? ''
  const level = params.get('level')
  const source = chars ? 'list' : level ? 'level' : 'recent'
  const count = clampCount(params.get('n') ?? SHEET)
  const back = location.state?.from ?? '/practice/drill'

  const [kanji, setKanji] = useState(null)
  const [failed, setFailed] = useState(false)
  // The rows written so far: { kanji, cells: [cell] } in the sheet's order.
  const [rows, setRows] = useState([])
  const [k, setK] = useState(0)
  const [phase, setPhase] = useState('watch')
  const [replay, setReplay] = useState(0)
  const [result, setResult] = useState(null)
  const fare = usePracticeXp()

  const total = useRef(null)
  const lap = useRef(null)
  const [now, setNow] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const q = drillQuery({ chars, level, count, lang })
    apiJson(`/api/drill/kanji?${q}`, session, { signal: controller.signal })
      .then(body => {
        const list = (body?.kanji ?? []).slice(0, SHEET)
        setKanji(list)
        setRows(list.map(kj => ({ kanji: kj, cells: [] })))
        if (list.length) {
          startTally('drill')
          track('drill_start', { source, count: list.length })
        }
      })
      .catch(err => { if (err?.name !== 'AbortError') setFailed(true) })
    return () => controller.abort()
  }, [session, source, chars, level, count, lang])

  // The clocks: the sheet's engaged time, and a lap per cell.
  useEffect(() => {
    if (!kanji?.length) return undefined
    total.current = stopwatch()
    lap.current = stopwatch()
    const id = setInterval(() => setNow(total.current.read()), 1000)
    return () => {
      clearInterval(id)
      total.current?.stop()
      lap.current?.stop()
    }
  }, [kanji])

  const row = rows[k]
  const cellIndex = row?.cells.length ?? 0

  function begin() {
    playClick()
    lap.current?.lap()
    setPhase('cell')
  }

  function cellDone(cell) {
    const ms = lap.current?.lap() ?? 0
    const next = rows.map((r, i) => (i === k ? { ...r, cells: [...r.cells, { ...cell, ms }] } : r))
    setRows(next)
    if (next[k].cells.length < CELLS) return
    if (k + 1 < next.length) {
      setK(k + 1)
      setPhase('watch')
      return
    }
    finish(next)
  }

  function finish(done) {
    const ms = total.current?.read() ?? 0
    total.current?.stop()
    lap.current?.stop()
    setPhase('done')
    const payload = finishPayload(done, ms)
    setResult({ ms, end: new Date(), rows: done, sheet: null, paid: null })
    track('drill_finish', { cells: payload.cells, kanji: done.length })
    apiJson('/api/drill/finish', session, { method: 'POST', body: JSON.stringify(payload) })
      .then(res => {
        fare.pay(res, 4)
        setResult(r => ({ ...r, sheet: res?.sheet ?? null, paid: true }))
      })
      .catch(() => setResult(r => ({ ...r, paid: false })))
  }

  function leave() {
    navigate(back)
  }

  const where = t.drillTitle
  const sub = kanji?.length && phase !== 'done' ? t.drillKanjiOf(k + 1, kanji.length) : undefined

  let body
  if (failed) body = <p className="drl-note">{t.notAvailable}</p>
  else if (!kanji) body = <Loading />
  else if (!kanji.length) body = <Empty message={t.drillNone} />
  else if (phase === 'done') {
    body = <DrillDone result={result} session={session} onAgain={() => navigate(back)} />
  } else {
    const mode = phase === 'watch' ? 'watch' : cellMode(cellIndex)
    body = (
      <div className="drl-run">
        <KanjiCard kanji={row.kanji} at={k} count={kanji.length} />
        <CellStrip row={row} current={phase === 'cell' ? cellIndex : -1} />
        <div className="drl-phase">
          <span className="drl-phase__name">{mode === 'watch' ? t.drillWatch : mode === 'trace' ? t.drillTrace : t.drillMemory}</span>
          {mode !== 'watch' && <span className="drl-phase__cell">{t.drillCell(cellIndex + 1, CELLS)}</span>}
        </div>
        {phase === 'watch'
          ? (
            <>
              <div className="drl-board">
                <TraceBoard
                  key={`watch:${k}:${replay}`}
                  strokes={row.kanji.strokes}
                  at={0}
                  shownFrom={0}
                  label={t.drillWatchAria(row.kanji.char)}
                />
              </div>
              <div className="drl-acts">
                <button type="button" className="drl-act" onClick={() => { playClick(); setReplay(r => r + 1) }}>
                  <UndoIcon size={18} />
                  <span>{t.drillReplay}</span>
                </button>
                <button type="button" className="btn-primary drl-go" onClick={begin}>{t.drillStart}</button>
              </div>
            </>
          )
          : <DrillCell key={`${k}:${cellIndex}`} kanji={row.kanji} mode={mode} onDone={cellDone} />}
      </div>
    )
  }

  return (
    <StudyStage
      color="var(--line-kanji)"
      className="stage--drill"
      onLeave={leave}
      leaveLabel={t.drillLeave}
      where={where}
      sub={sub}
      keepSub
      pass={false}
      toast={fare.toast}
      onToastDone={fare.toastDone}
      aside={kanji?.length && phase !== 'done'
        ? <span className="drl-clock" role="timer" aria-label={t.drillTime}>{clock(now)}</span>
        : null}
    >
      {body}
    </StudyStage>
  )
}

/** One cell on the board: traced over the glyph, or blind. Done when its
    last stroke is, then handed up after a beat. */
function DrillCell({ kanji, mode, onDone }) {
  const { t } = useLang()
  const { trace, verdict, show, reset } = useTraceRun()
  const lines = useRef([])
  const count = kanji.strokes.length
  const shown = trace.shownFrom != null
  const finished = trace.at >= count || shown
  const blind = mode === 'memory'

  useEffect(() => {
    if (!finished) return undefined
    const wait = shown ? (count - trace.shownFrom) * STROKE_MS + 700 : 380
    const given = shown ? [...trace.given, ...Array.from({ length: count - trace.shownFrom }, (_, i) => trace.shownFrom + i)] : trace.given
    const id = setTimeout(() => onDone({ lines: lines.current.slice(), misses: trace.misses, given }), wait)
    return () => clearTimeout(id)
    // The cell is keyed: it finishes once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished])

  function onVerdict(v) {
    if (v === 'ok') playClick()
    verdict(v)
  }

  function redo() {
    playClick()
    lines.current = []
    reset()
  }

  const n = Math.min(trace.at + 1, count)
  return (
    <>
      <div className={`drl-board${blind ? ' drl-board--paper' : ''}`}>
        <TraceBoard
          strokes={kanji.strokes}
          at={trace.at}
          given={trace.given}
          shownFrom={trace.shownFrom}
          blind={blind}
          tol={blind ? BLIND_TOL : undefined}
          label={blind ? t.drillMemoryAria(kanji.char, n, count) : t.glyphBoardAria(kanji.char, n, count)}
          onVerdict={onVerdict}
          onLine={pts => { lines.current[trace.at] = pts }}
        />
        <span className="drl-board__pips" aria-hidden="true">
          {kanji.strokes.map((_, i) => <span key={i} className={i < trace.at ? 'is-done' : i === trace.at ? 'is-here' : ''} />)}
        </span>
      </div>
      <p className="drl-hint" aria-live="polite">{blind ? t.drillMemoryHint : t.drillTraceHint}</p>
      <div className="drl-acts">
        <button type="button" className="drl-act" onClick={redo} disabled={finished}>
          <UndoIcon size={18} />
          <span>{t.drillRedo}</span>
        </button>
        <button type="button" className="drl-act" onClick={() => { playClick(); show() }} disabled={finished}>
          <EyeIcon size={18} />
          <span>{t.glyphShowMe}</span>
        </button>
      </div>
    </>
  )
}

/** The kanji asked: its model, the strokes numbered, its first meanings
    and readings, and where it stands among the sheet's five. */
function KanjiCard({ kanji, at, count }) {
  const { on, kun } = firstReadings(kanji.readings)
  const readings = [...on, ...kun].join('・')
  const numbers = useMemo(() => strokeNumbers(kanji.strokes.map(d => sampleStroke(d)), NUMBER_SIZES), [kanji])
  return (
    <div className="drl-card">
      <svg className="drl-card__model" viewBox="0 0 109 109" aria-hidden="true">
        {kanji.strokes.map((d, i) => <path key={i} d={d} />)}
        {numbers.at.map(([x, y], i) => (
          <text key={i} className="drl-card__n" x={x} y={y} fontSize={numbers.size} textAnchor="middle" dominantBaseline="central">{i + 1}</text>
        ))}
      </svg>
      <span className="drl-card__text">
        <span className="drl-card__gloss"><GlossList meaning={kanji.meaning} room={GLOSS_ROOM} /></span>
        <span className="drl-card__readings" lang="ja">{readings}</span>
      </span>
      <span className="drl-card__pips" aria-hidden="true">
        {Array.from({ length: count }, (_, i) => <span key={i} className={i < at ? 'is-done' : i === at ? 'is-here' : ''} />)}
      </span>
    </div>
  )
}

/** The kanji's sixteen cells, two lines of eight, filling with the
    learner's hand as the row is written. */
function CellStrip({ row, current }) {
  return (
    <div className="drl-strip" aria-hidden="true">
      {Array.from({ length: CELLS }, (_, i) => (
        <span key={i} className={`drl-strip__cell${i === current ? ' is-here' : ''}`}>
          {row.cells[i] && <CellInk kanji={row.kanji} cell={row.cells[i]} index={i} />}
        </span>
      ))}
    </div>
  )
}

/** A written cell: the learner's strokes as a brush draws them, over the
    glyph's ghost where it was traced. Exported for the sheet's preview. */
export function CellInk({ kanji, cell, index, className = 'drl-ink' }) {
  const paths = useMemo(
    () => cellPaths(kanji.strokes, cell.lines, { seed: kanji.char.codePointAt(0) * 31 + index }),
    [kanji, cell, index],
  )
  return (
    <svg className={className} viewBox="0 0 109 109">
      {cellMode(index) === 'trace' && kanji.strokes.map((d, i) => <path key={`g${i}`} className="drl-ink__ghost" d={d} />)}
      {paths.map((d, i) => <path key={i} className="drl-ink__brush" d={d} />)}
    </svg>
  )
}
