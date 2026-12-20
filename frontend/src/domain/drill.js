// ── 練習帳 — the kanji drill sheet, as data (plan 353) ─────────────
// A sheet is five kanji, sixteen cells each: two traced with the board's
// help, fourteen written from memory on the blind board. What a cell
// keeps is the learner's hand (the finger's own line of each stroke
// traced right, in KanjiVG's 109-unit box, or null where the board drew
// the stroke for them), how many tries went wrong on the way, and the
// engaged time it took. Everything here is pure: the run (DrillRun) and
// the sheet's images (lib/drillSheet) read the same figures.

export const SHEET = 5
export const CELLS = 16
export const TRACED = 2

/** The blind board's tolerances: wider than the guided board's
    (domain/trace's TRACE), since nothing shows where a stroke starts. */
export const BLIND_TOL = { reach: 22, near: 16, look: 20, done: 0.94 }

export const DRILL_RUN = '/practice/drill/run'

/** How many kanji a dealt sheet holds, kept between two (plan 353b). */
export const clampCount = n => Math.max(1, Math.min(SHEET, Math.round(Number(n)) || SHEET))

/** The run's address: chosen kanji (`chars`, a string of them, at most
    the sheet's five), or `count` dealt from a grade or the learner's
    latest. */
export function drillPath({ level = null, chars = '', count = SHEET } = {}) {
  const q = new URLSearchParams()
  if (chars) q.set('k', [...chars].slice(0, SHEET).join(''))
  else {
    if (level) q.set('level', level)
    if (clampCount(count) !== SHEET) q.set('n', String(clampCount(count)))
  }
  const s = q.toString()
  return s ? `${DRILL_RUN}?${s}` : DRILL_RUN
}

/** 'trace' for a cell written over the glyph, 'memory' for a blind one. */
export const cellMode = i => (i < TRACED ? 'trace' : 'memory')

/** Whether a cell had a stroke redone: begun away from its start, lifted
    short, or drawn by the board after three misses. */
export const redone = cell => (cell?.misses ?? 0) > 0 || (cell?.given?.length ?? 0) > 0

/**
 * The teacher's red marks over a row's cells (the owner's pick: from the
 * tracing check). Only a memory cell is marked:
 *   'hana'   はなまる, the row's best -- clean, and the quickest clean one
 *            (the later of two as quick);
 *   'quick'  ◎, clean and among the quickest quarter of the clean cells
 *            (so the red stays a few rings, not half the row);
 *   'redone' △, a stroke redone;
 * and null for the rest (a traced cell, a clean but slow one).
 */
export function marks(cells) {
  const out = cells.map(() => null)
  const clean = []
  cells.forEach((cell, i) => {
    if (cellMode(i) !== 'memory' || !cell) return
    if (redone(cell)) out[i] = 'redone'
    else clean.push(i)
  })
  if (!clean.length) return out
  const times = clean.map(i => cells[i].ms).sort((a, b) => a - b)
  const quarter = times[Math.floor((times.length - 1) / 4)]
  let best = clean[0]
  for (const i of clean) if (cells[i].ms <= cells[best].ms) best = i
  for (const i of clean) if (cells[i].ms <= quarter) out[i] = 'quick'
  out[best] = 'hana'
  return out
}

/** A row's figures: its time, the strokes written in it and the tries
    that went wrong. */
export function rowFigures(cells, strokeCount) {
  let ms = 0
  let misses = 0
  let written = 0
  for (const cell of cells) {
    if (!cell) continue
    ms += cell.ms ?? 0
    misses += (cell.misses ?? 0) + (cell.given?.length ?? 0)
    written += strokeCount
  }
  return { ms, strokes: written, redone: misses }
}

/** The sheet's figures, over its rows ({kanji, cells}). */
export function sheetFigures(rows) {
  let ms = 0
  let cells = 0
  let strokes = 0
  let redoneCount = 0
  for (const row of rows) {
    const f = rowFigures(row.cells, row.kanji.strokes.length)
    ms += f.ms
    strokes += f.strokes
    redoneCount += f.redone
    cells += row.cells.filter(Boolean).length
  }
  return { ms, cells, strokes, redone: redoneCount }
}

/** "m:ss" for a time in milliseconds. */
export function clock(ms) {
  const s = Math.max(0, Math.round(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** Whole minutes, never under one for a sheet that took any time. */
export const minutes = ms => (ms > 0 ? Math.max(1, Math.round(ms / 60000)) : 0)

/**
 * The learner's week, Monday to Sunday in their own time: the minutes
 * written each day, from /api/drill/finish's `week` ({at, seconds}).
 * `now` is the day the sheet was finished. Days to come are null.
 */
export function weekBars(week, now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const monday = new Date(today)
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7))
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday)
    d.setDate(monday.getDate() + i)
    return { date: d, seconds: 0, future: d > today }
  })
  for (const { at, seconds } of week ?? []) {
    const t = new Date(at)
    const day = new Date(t.getFullYear(), t.getMonth(), t.getDate())
    const i = Math.round((day - monday) / 86400000)
    if (i >= 0 && i < 7) days[i].seconds += seconds
  }
  return days.map(d => ({ date: d.date, minutes: d.future ? null : minutes(d.seconds * 1000), today: +d.date === +today }))
}

/** The grade /api/drill/finish is told per kanji: its strokes redone. */
export function finishPayload(rows, ms) {
  const f = sheetFigures(rows)
  return {
    kanji: rows.map(r => r.kanji.char).join(''),
    redone: rows.map(r => rowFigures(r.cells, r.kanji.strokes.length).redone),
    cells: f.cells,
    seconds: Math.round(ms / 1000),
    strokes: f.strokes,
  }
}
