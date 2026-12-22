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

/** /api/drill/kanji's query for a sheet: its kanji where it names them,
    else a grade's or the latest answered, `count` of them. The run and
    the station's blank sheet (plan 353d) ask it alike. */
export function drillQuery({ chars = '', level = null, count = SHEET, lang = 'en' } = {}) {
  const q = new URLSearchParams({ source: chars ? 'list' : level ? 'level' : 'recent', lang })
  if (chars) q.set('chars', [...chars].slice(0, SHEET).join(''))
  if (level) q.set('level', level)
  if (!chars) q.set('count', String(clampCount(count)))
  return q
}

/** 'trace' for a cell written over the glyph, 'memory' for a blind one. */
export const cellMode = i => (i < TRACED ? 'trace' : 'memory')

/** Whether a cell had a stroke redone: begun away from its start, lifted
    short, or drawn by the board after three misses. */
export const redone = cell => (cell?.misses ?? 0) > 0 || (cell?.given?.length ?? 0) > 0

/**
 * The teacher's red pen over a row's cells (the owner's pick: from the
 * tracing check; plan 353c drew it as a teacher does). Only a memory cell
 * is marked:
 *   'maru'   ○, clean and among the quickest quarter of the clean cells,
 *            or the quickest clean one (so a row with anything clean has
 *            its ○, and the red stays a few circles, not half the row);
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
  for (const i of clean) if (cells[i].ms <= quarter) out[i] = 'maru'
  out[best] = 'maru'
  return out
}

/**
 * The one mark the teacher gives the whole sheet, at its head: a
 * はなまる ('hana') where three memory cells in four were written clean,
 * a large ○ ('maru') where two in five were, and nothing below that.
 */
export function sheetMark(rows) {
  let memory = 0
  let clean = 0
  for (const row of rows) {
    row.cells.forEach((cell, i) => {
      if (cellMode(i) !== 'memory' || !cell) return
      memory++
      if (!redone(cell)) clean++
    })
  }
  if (!memory) return null
  if (clean / memory >= 0.75) return 'hana'
  if (clean / memory >= 0.4) return 'maru'
  return null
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
