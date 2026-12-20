import { privateFaces } from './shareTicket'
import { shareImage, saveBlob } from './platform'
import { intlLocale } from './locale'
import { cellPaths } from './brush'
import { track } from './track'
import { MARK_INK, MARK_ROAD } from '../components/ui/markPaths'
import { CELLS, cellMode, clock, marks as rowMarks, minutes, rowFigures, sheetFigures } from '../domain/drill'

// ── 練習帳 — the drill sheet as an image (plan 353) ────────────────
// The owner's pick of the canvas "Tsuji — Kanji drill sheet options",
// page "A · Notebook, refined", drawn as it is there (every measure
// below is the board's, in CSS px) and scaled for the file:
//
//   page    the sheet itself, A4's shape (600×848 on the board, the
//           file at twice that): one to five rows of sixteen cells in the
//           learner's own hand, each row's time, strokes and strokes
//           redone at its end, the teacher's red marks over the cells,
//           and the session under them: its timeline by kanji, a tick
//           a cell, and the time, the cells, the strokes, the streak;
//   desk    the default (the owner's pick): the page lying tilted on
//           the dark desk under the 辻 mark, the session's ticket over
//           its corner (start → end, the figures, the day of the
//           streak, the day's stamp). 4:5, 1080×1350, as the share
//           ticket (lib/shareTicket);
//   effort  the minutes as the figure, the eighty cells in one grid,
//           the timeline, the hardest kanji's first memory cell beside
//           its last, and the week's minutes. 4:5.
//
// A canvas cannot read the sheet's custom properties, and the images are
// the same whatever the learner's theme: the values below are
// index.css's (the paper's, the stamp's, the kanji line's on washi).

export const LOOKS = ['desk', 'page', 'effort']
export const PAGE_W = 600
export const PAGE_H = 848
export const SHARE_W = 1080
export const SHARE_H = 1350
const BOARD_W = 600
const BOARD_H = 750

const INK = {
  paper: '#f3ecdf', print: '#1c1811', soft: '#665c4a', edge: '#e2d8c4', deep: '#cfc2aa',
  well: '#fbf6ea', ghost: '#e7dccb', ink: '#1a1610', stamp: '#c33a2c', line: '#64518a',
  bgMain: '#17151a', bgDeep: '#0f0d12', lit: '#2a2630', onPanel: '#f3ecdf', bar: '#8a7f6a', seg: '#4a4236',
}

const SANS = '"Space Grotesk", "Noto Sans JP", system-ui, sans-serif'
const JP = '"Noto Sans JP", sans-serif'
const SERIF = '"Tsuji Share Serif", "Noto Serif JP", serif'

async function loadFonts(texts) {
  await privateFaces()
  const all = texts.join('')
  const wants = [`700 30px ${SANS}`, `500 30px ${SANS}`, `400 30px ${SANS}`, `700 30px ${JP}`, `400 30px ${JP}`, `900 60px ${SERIF}`]
  await Promise.all(wants.map(font => document.fonts.load(font, all).catch(() => [])))
}

// ── Drawing helpers, in board units (the context carries the scale) ──
function text(ctx, str, x, y, { size, weight = 700, family = SANS, color = INK.print, align = 'left', ls = 0 }) {
  ctx.font = `${weight} ${size}px ${family}`
  ctx.fillStyle = color
  ctx.textBaseline = 'alphabetic'
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${ls}px`
  ctx.textAlign = align
  ctx.fillText(String(str), x, y)
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px'
  return ctx.measureText(String(str)).width
}

/** The size at which `str` fits `room`, from `size` down to `min`. */
function fit(ctx, str, room, { size, min, weight = 700, family = SANS }) {
  let s = size
  for (; s > min; s -= 0.5) {
    ctx.font = `${weight} ${s}px ${family}`
    if (ctx.measureText(String(str)).width <= room) break
  }
  return s
}

function caption(ctx, str, x, y, color = INK.soft, align = 'left') {
  text(ctx, str.toUpperCase(), x, y, { size: 9.5, weight: 700, color, align, ls: 1.6 })
}

function hair(ctx, x1, y1, x2, y2, color, width = 1, dash = null) {
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = width
  if (dash) ctx.setLineDash(dash)
  ctx.beginPath()
  ctx.moveTo(x1, y1)
  ctx.lineTo(x2, y2)
  ctx.stroke()
  ctx.restore()
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/** The 辻 mark, its road in the metal where `road` is given. */
function mark(ctx, x, y, size, ink, road = ink) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size / 1000, size / 1000)
  ctx.fillStyle = road
  ctx.fill(new Path2D(MARK_ROAD))
  ctx.fillStyle = ink
  ctx.fill(new Path2D(MARK_INK))
  ctx.restore()
}

/** The seal: the mark in the stamp's ink, in its square, pressed askew. */
function seal(ctx, cx, cy, size, rot = -0.07) {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(rot)
  ctx.globalAlpha = 0.92
  ctx.strokeStyle = INK.stamp
  ctx.lineWidth = size * 0.06
  roundRect(ctx, -size / 2, -size / 2, size, size, size * 0.08)
  ctx.stroke()
  mark(ctx, -size * 0.36, -size * 0.36, size * 0.72, INK.stamp)
  ctx.restore()
}

function guides(ctx, x, y, s) {
  hair(ctx, x + s / 2, y + 1, x + s / 2, y + s - 1, INK.edge, 0.8, [2.5, 2.5])
  hair(ctx, x + 1, y + s / 2, x + s - 1, y + s / 2, INK.edge, 0.8, [2.5, 2.5])
}

/** A written cell's ink, inside the square at (x, y) of side `s`. */
function cellInk(ctx, kanji, cell, index, x, y, s) {
  const inner = s - 4
  ctx.save()
  ctx.translate(x + 2, y + 2)
  ctx.scale(inner / 109, inner / 109)
  if (cellMode(index) === 'trace') {
    ctx.strokeStyle = INK.ghost
    ctx.lineWidth = 5
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    for (const d of kanji.strokes) ctx.stroke(new Path2D(d))
  }
  ctx.fillStyle = INK.ink
  for (const d of cellPaths(kanji.strokes, cell.lines, { seed: kanji.char.codePointAt(0) * 31 + index })) {
    if (d) ctx.fill(new Path2D(d))
  }
  ctx.restore()
}

/** The model: the glyph drawn thin, its strokes numbered in the line's ink. */
function model(ctx, kanji, x, y, s) {
  ctx.fillStyle = INK.well
  ctx.fillRect(x, y, s, s)
  ctx.strokeStyle = INK.soft
  ctx.lineWidth = 1
  ctx.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1)
  guides(ctx, x, y, s)
  ctx.save()
  ctx.translate(x + 4, y + 4)
  const k = (s - 8) / 109
  ctx.scale(k, k)
  ctx.strokeStyle = INK.print
  ctx.lineWidth = 3.6
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  kanji.strokes.forEach(d => ctx.stroke(new Path2D(d)))
  kanji.strokes.forEach((d, i) => {
    const m = /M\s*([\d.]+)[ ,]+([\d.]+)/.exec(d)
    if (!m) return
    const cx = +m[1] - 6
    const cy = +m[2] - 5
    ctx.fillStyle = INK.line
    ctx.beginPath()
    ctx.arc(cx, cy, 5.6, 0, Math.PI * 2)
    ctx.fill()
    ctx.font = `700 7px ${SANS}`
    ctx.fillStyle = INK.paper
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(String(i + 1), cx, cy + 0.3)
  })
  ctx.restore()
}

// The teacher's red marks (domain/drill's marks).
function hanamaru(ctx, cx, cy, r) {
  ctx.save()
  ctx.strokeStyle = INK.stamp
  ctx.globalAlpha = 0.9
  ctx.lineWidth = r * 0.05
  ctx.lineCap = 'round'
  ctx.beginPath()
  for (let i = 0; i <= 160; i++) {
    const a = (i / 160) * 2.6 * 2 * Math.PI
    const rr = r * (0.12 + (a / (2.6 * 2 * Math.PI)) * 0.7)
    const px = cx + rr * Math.cos(a)
    const py = cy + rr * Math.sin(a) * 0.92
    if (i) ctx.lineTo(px, py)
    else ctx.moveTo(px, py)
  }
  ctx.stroke()
  ctx.lineWidth = r * 0.045
  for (let j = 0; j < 8; j++) {
    const a = (j / 8) * Math.PI * 2
    ctx.beginPath()
    ctx.ellipse(cx + r * 0.8 * Math.cos(a), cy + r * 0.76 * Math.sin(a), r * 0.17, r * 0.12, a, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.restore()
}

function ring(ctx, cx, cy, r, double) {
  ctx.save()
  ctx.strokeStyle = INK.stamp
  ctx.globalAlpha = 0.9
  ctx.lineWidth = r * 0.07
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.arc(cx, cy, r, -1.4, 2 * Math.PI - 1.55)
  ctx.stroke()
  if (double) {
    ctx.beginPath()
    ctx.arc(cx, cy, r * 0.62, -1.3, 2 * Math.PI - 1.5)
    ctx.stroke()
  }
  ctx.restore()
}

function tri(ctx, x, y, s) {
  ctx.save()
  ctx.strokeStyle = INK.stamp
  ctx.globalAlpha = 0.9
  ctx.lineWidth = s * 0.08
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(x, y - s / 2)
  ctx.lineTo(x + s * 0.48, y + s * 0.4)
  ctx.lineTo(x - s * 0.48, y + s * 0.38)
  ctx.closePath()
  ctx.stroke()
  ctx.restore()
}

function drawMark(ctx, kind, x, y, s) {
  const cx = x + s / 2
  const cy = y + s / 2
  if (kind === 'hana') hanamaru(ctx, cx, cy, s * 0.72)
  else if (kind === 'quick') ring(ctx, cx, cy, s * 0.56, true)
  else if (kind === 'redone') tri(ctx, x + s - 2, y + 2, s * 0.42)
}

/** A row's cells: `perLine` a line, the marks over them. */
function cellGrid(ctx, row, x, y, s, { perLine = 8, withMarks = true } = {}) {
  const lines = Math.ceil(CELLS / perLine)
  const m = withMarks ? rowMarks(row.cells) : []
  for (let i = 0; i < CELLS; i++) {
    const cx = x + (i % perLine) * (s - 1)
    const cy = y + Math.floor(i / perLine) * (s - 1)
    ctx.strokeStyle = INK.deep
    ctx.lineWidth = 1
    ctx.strokeRect(cx + 0.5, cy + 0.5, s - 1, s - 1)
    guides(ctx, cx, cy, s)
    if (row.cells[i]) cellInk(ctx, row.kanji, row.cells[i], i, cx, cy, s)
  }
  for (let i = 0; i < CELLS; i++) {
    if (!m[i]) continue
    drawMark(ctx, m[i], x + (i % perLine) * (s - 1), y + Math.floor(i / perLine) * (s - 1), s)
  }
  return lines * (s - 1) + 1
}

/** The session's timeline: a segment a kanji, as long as its time, a
    tick a cell. */
function timeline(ctx, rows, x, y, w, h, { labels = true } = {}) {
  const times = rows.map(r => rowFigures(r.cells, r.kanji.strokes.length).ms)
  const sum = times.reduce((a, b) => a + b, 0) || 1
  const gap = 2
  const room = w - gap * (rows.length - 1)
  let at = x
  rows.forEach((row, i) => {
    const sw = Math.max(4, (times[i] / sum) * room)
    if (labels) {
      text(ctx, row.kanji.char, at, y - 5, { size: 11, family: JP, color: INK.soft })
      text(ctx, clock(times[i]), at + 14, y - 5, { size: 10.5, weight: 500, color: INK.soft })
    }
    ctx.fillStyle = i % 2 ? INK.seg : INK.print
    ctx.fillRect(at, y, sw, h)
    ctx.fillStyle = 'rgba(243, 236, 223, 0.35)'
    const n = row.cells.filter(Boolean).length || CELLS
    for (let k = 1; k < n; k++) ctx.fillRect(at + (sw / n) * k, y, 0.8, h)
    at += sw + gap
  })
}

function figure(ctx, value, unit, label, x, y, size = 28) {
  const w = text(ctx, value, x, y, { size })
  if (unit) text(ctx, ` ${unit}`, x + w, y, { size: size * 0.5, weight: 500, color: INK.soft })
  caption(ctx, label, x, y + 18)
}

function when(d, lang) {
  const loc = intlLocale(lang)
  const day = d.end.toLocaleDateString(loc, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
  const time = x => x.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' })
  return { day, from: time(d.start), to: time(d.end) }
}

function subline(d) {
  const levels = [...new Set(d.rows.map(r => r.kanji.level).filter(Boolean))].join(' · ')
  return [d.t.drillSheetName, levels, d.sheet ? d.t.drillSheetNo(d.sheet) : null].filter(Boolean).join(' · ')
}

/** The largest cell a row's sixteen fit in, `w` wide and `h` tall: a
    line of 16, 8, 4 or 2 cells (plan 353b), the cells' side at most
    `most`. A narrower grid must win by more than two pixels, so a near
    tie keeps the wider one, which fills the row. {perLine, s, w, h} of
    the grid drawn. */
export function bestGrid(w, h, most = 96, lines = [16, 8, 4, 2]) {
  let best = null
  for (const perLine of lines) {
    const rows = Math.ceil(CELLS / perLine)
    const s = Math.floor(Math.min((w - 1) / perLine + 1, (h - 1) / rows + 1, most))
    if (!best || s > best.s + 2) best = { perLine, s, w: perLine * (s - 1) + 1, h: rows * (s - 1) + 1 }
  }
  return best
}

/** A row's figures, right-aligned at `right`, centred on `cy`. */
function rowFigs(ctx, d, row, right, cy, big = 18) {
  const rf = rowFigures(row.cells, row.kanji.strokes.length)
  text(ctx, clock(rf.ms), right, cy - 4, { size: big, align: 'right' })
  text(ctx, d.t.drillRowStrokes(rf.strokes), right, cy + 14, { size: 11, weight: 400, color: INK.soft, align: 'right' })
  text(ctx, d.t.drillRowRedone(rf.redone), right, cy + 28, { size: 11, weight: 400, color: INK.soft, align: 'right' })
}

/** A kanji's gloss and readings in a column `w` wide from (x, y). */
function legend(ctx, kanji, x, y, w, { size = 14, reading = 12, count = 3, gap = 14 } = {}) {
  const gloss = kanji.meaning.split(/[;,]/)[0]
  text(ctx, gloss, x, y, { size: fit(ctx, gloss, w, { size, min: 9 }), weight: 700 })
  kanji.readings.split('・').slice(0, count).forEach((rd, i) => {
    text(ctx, rd, x, y + size * 0.4 + reading + 2 + i * gap, { size: fit(ctx, rd, w, { size: reading, min: 8, weight: 400, family: JP }), weight: 400, family: JP, color: INK.soft })
  })
}

/**
 * The page's rows, laid out by how many kanji the sheet holds (plan
 * 353b), between `top` and `bottom`, so that a shorter sheet fills the
 * page with larger cells rather than standing in its middle:
 *   one     a head (the model large, the gloss, the readings and the
 *           figures beside it) over the sixteen cells, four by four,
 *           across the page;
 *   two to four  the model over its gloss and readings in a left column,
 *           the cells as large as the row allows, the figures at the
 *           right, a hairline between the rows;
 *   five    the model beside its legend, two lines of eight.
 */
function pageRows(ctx, d, top, bottom) {
  const n = d.rows.length
  const L = 26
  const R = 574
  if (n === 1) {
    const row = d.rows[0]
    const ms = 150
    model(ctx, row.kanji, L, top + 12, ms)
    legend(ctx, row.kanji, L + ms + 22, top + 46, R - L - ms - 22 - 110, { size: 28, reading: 17, count: 3, gap: 24 })
    rowFigs(ctx, d, row, R, top + 70, 30)
    const head = ms + 30
    hair(ctx, L, top + head + 0.5, R, top + head + 0.5, INK.edge)
    const g = bestGrid(R - L, bottom - top - head - 24, 132, [8, 4])
    cellGrid(ctx, row, L + (R - L - g.w) / 2, top + head + (bottom - top - head - g.h) / 2, g.s, { perLine: g.perLine, withMarks: d.marks })
    return
  }
  const slot = (bottom - top) / n
  const stacked = n <= 4
  const ms = stacked ? Math.min(112, Math.round(slot * 0.45)) : 58
  const left = stacked ? Math.max(ms, 92) : 142
  const figsW = 92
  d.rows.forEach((row, r) => {
    const y = top + slot * r
    const cy = y + slot / 2
    if (r > 0 && stacked) hair(ctx, L, y + 0.5, R, y + 0.5, INK.edge)
    if (stacked) {
      const legendH = 60
      const y0 = cy - (ms + legendH) / 2
      model(ctx, row.kanji, L, y0, ms)
      legend(ctx, row.kanji, L, y0 + ms + 20, left, { size: 14, reading: 11, count: 2, gap: 13 })
    } else {
      model(ctx, row.kanji, L, cy - ms / 2, ms)
      legend(ctx, row.kanji, L + ms + 10, cy - 11, left - ms - 10)
    }
    const gx = L + left + 16
    const gw = R - figsW - gx
    const g = bestGrid(gw, slot - 16, 96, stacked ? [8, 4] : [8])
    cellGrid(ctx, row, gx + (gw - g.w) / 2, cy - g.h / 2, g.s, { perLine: g.perLine, withMarks: d.marks })
    rowFigs(ctx, d, row, R, cy - 10)
  })
}

// ── The page ─────────────────────────────────────────────────────────
/** The sheet at (0, 0), PAGE_W × PAGE_H. */
export function drawPage(ctx, d) {
  const { t } = d
  const f = sheetFigures(d.rows)
  ctx.fillStyle = INK.paper
  ctx.fillRect(0, 0, PAGE_W, PAGE_H)
  ctx.fillStyle = INK.line
  ctx.fillRect(0, 0, PAGE_W, 6)

  text(ctx, '練習帳', 26, 68, { size: 34, weight: 900, family: SERIF })
  text(ctx, subline(d), 26, 92, { size: 13, weight: 400, color: INK.soft })
  const w = when(d, d.lang)
  if (d.name) text(ctx, d.name, 574, 64, { size: fit(ctx, d.name, 220, { size: 20, min: 12, family: SERIF }), weight: 900, family: SERIF, align: 'right' })
  text(ctx, `${w.day} · ${w.from} → ${w.to}`, 574, 90, { size: 12, weight: 500, color: INK.soft, align: 'right' })
  hair(ctx, 26, 108.5, 574, 108.5, INK.deep)

  pageRows(ctx, d, 118, 702)

  hair(ctx, 26, 702.5, 574, 702.5, INK.deep)
  timeline(ctx, d.rows, 26, 728, 548, 10)
  const figs = [
    [String(minutes(d.ms)), t.drillMin, t.drillFigTime],
    [String(f.cells), '', t.drillFigCells],
    [String(f.strokes), '', t.drillFigStrokes],
  ]
  if (d.streak) figs.push([String(d.streak), '', t.drillFigStreak])
  let x = 26
  for (const [v, u, l] of figs) {
    figure(ctx, v, u, l, x, 794)
    ctx.font = `700 28px ${SANS}`
    x += Math.max(ctx.measureText(v).width + (u ? 34 : 0), 60) + 30
  }
  text(ctx, 'Tsuji', 516, 792, { size: 12, weight: 400, color: INK.soft, align: 'right' })
  seal(ctx, 549, 786, 46)
}

// ── The desk ─────────────────────────────────────────────────────────
function ticket(ctx, d, x, y, w, h) {
  const { t } = d
  const f = sheetFigures(d.rows)
  const w2 = when(d, d.lang)
  ctx.save()
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)'
  ctx.shadowBlur = 30
  ctx.shadowOffsetY = 14
  ctx.fillStyle = INK.paper
  roundRect(ctx, x, y, w, h, 6)
  ctx.fill()
  ctx.restore()
  ctx.save()
  roundRect(ctx, x, y, w, h, 6)
  ctx.clip()
  ctx.fillStyle = '#4a4452'
  ctx.fillRect(x, y, 6, h)
  ctx.restore()
  // the notches punched in its sides
  ctx.save()
  ctx.globalCompositeOperation = 'destination-out'
  ctx.beginPath()
  ctx.arc(x, y + h / 2, 9, 0, Math.PI * 2)
  ctx.arc(x + w, y + h / 2, 9, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()

  text(ctx, '練習帳', x + 24, y + 30, { size: 15, weight: 900, family: SERIF })
  if (d.sheet) text(ctx, t.drillSheetNo(d.sheet), x + w - 20, y + 30, { size: 12, weight: 500, color: INK.soft, align: 'right' })
  const fw = text(ctx, w2.from, x + 24, y + 72, { size: 30 })
  text(ctx, '→', x + 24 + fw + 12, y + 70, { size: 16, weight: 400, color: INK.soft })
  text(ctx, w2.to, x + 24 + fw + 38, y + 72, { size: 30 })
  text(ctx, `${minutes(d.ms)} ${t.drillMin} · ${f.cells} ${t.drillFigCells.toLowerCase()} · ${f.strokes} ${t.drillFigStrokes.toLowerCase()}`, x + 24, y + 98, { size: 13, weight: 400, color: INK.soft })
  if (d.streak) text(ctx, t.drillDay(d.streak), x + 24, y + 118, { size: 13 })
  // the day's stamp
  ctx.save()
  ctx.translate(x + w - 52, y + h - 46)
  ctx.rotate(0.2)
  ctx.globalAlpha = 0.88
  ctx.strokeStyle = INK.stamp
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(0, 0, 31, 0, Math.PI * 2)
  ctx.stroke()
  mark(ctx, -11, -19, 22, INK.stamp)
  const stamp = d.end.toLocaleDateString(intlLocale(d.lang), { day: '2-digit', month: '2-digit', year: '2-digit' })
  text(ctx, stamp, 0, 17, { size: 8.5, weight: 500, color: INK.stamp, align: 'center' })
  ctx.restore()
}

export function drawDesk(ctx, d) {
  const g = ctx.createRadialGradient(240, 260, 20, 240, 260, 560)
  g.addColorStop(0, INK.lit)
  g.addColorStop(0.6, INK.bgMain)
  g.addColorStop(1, INK.bgDeep)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, BOARD_W, BOARD_H)
  mark(ctx, 36, 30, 24, INK.onPanel, '#c99a3e')
  text(ctx, 'TSUJI', 70, 48, { size: 12, color: INK.onPanel, ls: 3.6 })

  ctx.save()
  ctx.translate(86, 78)
  ctx.rotate(-0.061)
  ctx.scale(0.66, 0.66)
  ctx.save()
  ctx.shadowColor = 'rgba(0, 0, 0, 0.6)'
  ctx.shadowBlur = 50
  ctx.shadowOffsetY = 24
  ctx.fillStyle = INK.paper
  ctx.fillRect(0, 0, PAGE_W, PAGE_H)
  ctx.restore()
  drawPage(ctx, d)
  ctx.restore()

  ctx.save()
  ctx.translate(270, 552)
  ctx.rotate(0.07)
  ticket(ctx, d, 0, 0, 300, 158)
  ctx.restore()
}

// ── The effort ───────────────────────────────────────────────────────
export function drawEffort(ctx, d) {
  const { t } = d
  const f = sheetFigures(d.rows)
  ctx.fillStyle = INK.paper
  ctx.fillRect(0, 0, BOARD_W, BOARD_H)
  ctx.fillStyle = INK.line
  ctx.fillRect(0, 0, BOARD_W, 6)

  const mw = text(ctx, String(minutes(d.ms)), 26, 96, { size: 72 })
  text(ctx, t.drillMin, 26 + mw + 10, 96, { size: 24, weight: 500, color: INK.soft })
  text(ctx, t.drillWritten(f.cells, f.strokes), 26, 126, { size: 15, weight: 400, color: INK.soft })
  if (d.name) text(ctx, d.name, 574, 52, { size: fit(ctx, d.name, 220, { size: 20, min: 12, family: SERIF }), weight: 900, family: SERIF, align: 'right' })
  text(ctx, when(d, d.lang).day, 574, 74, { size: 12, weight: 500, color: INK.soft, align: 'right' })
  seal(ctx, 552, 110, 40)

  // The rows fill the same band whatever the sheet holds (plan 353b):
  // a shorter sheet takes larger cells, two lines of eight or four of
  // four, the glyph beside them grown with them.
  const gridTop = 156
  const band = 210
  const slot = band / d.rows.length
  // The glyph grows with the cells, its column with it; the time keeps
  // the right edge.
  const glyph = Math.round(Math.max(22, Math.min(44, slot * 0.45)))
  const gx0 = 26 + glyph + 12
  const room = 574 - 52 - gx0
  const g = bestGrid(room, slot - 8, 64, [16, 8, 4])
  const gx = gx0 + (room - g.w) / 2
  d.rows.forEach((row, r) => {
    const cy = gridTop + slot * r + slot / 2
    text(ctx, row.kanji.char, 26 + glyph / 2, cy + glyph * 0.36, { size: glyph, family: JP, align: 'center' })
    cellGrid(ctx, row, gx, cy - g.h / 2, g.s, { perLine: g.perLine, withMarks: false })
    text(ctx, clock(rowFigures(row.cells, row.kanji.strokes.length).ms), 574, cy + 5, { size: 14, align: 'right' })
  })
  const tlY = gridTop + band + 8
  timeline(ctx, d.rows, 26, tlY, 548, 8, { labels: false })
  const w = when(d, d.lang)
  text(ctx, w.from, 26, tlY + 24, { size: 11, weight: 500, color: INK.soft })
  text(ctx, w.to, 574, tlY + 24, { size: 11, weight: 500, color: INK.soft, align: 'right' })

  // the hardest kanji: its first memory cell beside its last
  const hardest = d.rows.reduce((a, b) => (rowFigures(b.cells, b.kanji.strokes.length).ms > rowFigures(a.cells, a.kanji.strokes.length).ms ? b : a))
  const first = hardest.cells.findIndex((c, i) => c && cellMode(i) === 'memory')
  const last = hardest.cells.length - 1
  const baY = tlY + 50
  if (first >= 0 && last > first) {
    for (const [i, x] of [[first, 26], [last, 170]]) {
      ctx.fillStyle = INK.well
      ctx.fillRect(x, baY, 78, 78)
      ctx.strokeStyle = INK.deep
      ctx.strokeRect(x + 0.5, baY + 0.5, 77, 77)
      guides(ctx, x, baY, 78)
      cellInk(ctx, hardest.kanji, hardest.cells[i], i, x + 4, baY + 4, 70)
    }
    text(ctx, '→', 137, baY + 46, { size: 22, weight: 400, color: INK.soft, align: 'center' })
    const rf = rowFigures(hardest.cells, hardest.kanji.strokes.length)
    text(ctx, t.drillFirstLast(hardest.kanji.char), 270, baY + 26, { size: 14 })
    const line = t.drillHardest(clock(rf.ms), hardest.kanji.strokes.length, rf.redone)
    text(ctx, line, 270, baY + 48, { size: fit(ctx, line, 304, { size: 13, min: 9, weight: 400 }), weight: 400, color: INK.soft })
  }

  // the week
  hair(ctx, 26, 590.5, 574, 590.5, INK.deep)
  const loc = intlLocale(d.lang)
  const bars = d.week ?? []
  const most = Math.max(1, ...bars.map(b => b.minutes ?? 0))
  bars.forEach((b, i) => {
    const cx = 52 + i * 50
    const name = b.date.toLocaleDateString(loc, { weekday: 'short' })
    text(ctx, name, cx, 712, { size: 11, weight: b.today ? 700 : 400, color: b.today ? INK.print : INK.soft, align: 'center' })
    if (b.minutes) {
      const h = 10 + (60 * b.minutes) / most
      ctx.fillStyle = b.today ? INK.print : INK.bar
      roundRect(ctx, cx - 11, 694 - h, 22, h, 2)
      ctx.fill()
      text(ctx, String(b.minutes), cx, 694 - h - 8, { size: 12, weight: b.today ? 700 : 500, color: b.today ? INK.print : INK.soft, align: 'center' })
    } else if (b.minutes === 0) {
      ctx.fillStyle = INK.deep
      ctx.fillRect(cx - 11, 692, 22, 2)
    }
  })
  const weekMin = bars.reduce((a, b) => a + (b.minutes ?? 0), 0)
  figure(ctx, String(weekMin), t.drillMin, t.drillFigWeek, 420, 632, 26)
  if (d.streak) figure(ctx, String(d.streak), '', t.drillFigStreak, 420, 686, 26)
  text(ctx, subline(d), 26, 736, { size: 11, weight: 400, color: INK.soft })
  text(ctx, 'Tsuji', 574, 736, { size: 11, weight: 400, color: INK.soft, align: 'right' })
}

// ── Files ────────────────────────────────────────────────────────────
const SIZE = {
  desk: [SHARE_W, SHARE_H, SHARE_W / BOARD_W, drawDesk],
  effort: [SHARE_W, SHARE_H, SHARE_W / BOARD_W, drawEffort],
  page: [PAGE_W * 2, PAGE_H * 2, 2, drawPage],
}

/** Draw the sheet's `look` on `canvas`. `d`: { rows, ms, start, end,
    name, sheet, streak, week, marks, t, lang }. */
export async function drawSheet(canvas, look, d) {
  const [w, h, scale, draw] = SIZE[look] ?? SIZE.desk
  await loadFonts([d.name ?? '', '練習帳', ...d.rows.map(r => r.kanji.char + r.kanji.readings + r.kanji.meaning)])
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  draw(ctx, d)
  return canvas
}

export async function renderSheetPng(look, d) {
  const canvas = await drawSheet(document.createElement('canvas'), look, d)
  return new Promise((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error('no image'))), 'image/png'))
}

const fileName = (look, d) => `tsuji-drill-${d.end.toISOString().slice(0, 10)}-${look}.png`

/** Hand the image to the system's share sheet (a download where there is none). */
export async function shareSheet(look, d) {
  let blob
  try {
    blob = await renderSheetPng(look, d)
  } catch {
    return 'failed'
  }
  const result = await shareImage(blob, fileName(look, d), d.t.drillShareText)
  if (result === 'shared' || result === 'downloaded') track('drill_share', { look, how: 'share' })
  return result
}

export async function saveSheet(look, d) {
  try {
    await saveBlob(await renderSheetPng(look, d), fileName(look, d))
    track('drill_share', { look, how: 'save' })
    return 'saved'
  } catch {
    return 'failed'
  }
}

/** Print the page: its image alone, in a frame of its own, through the
    browser's print dialog. */
export async function printSheet(d) {
  let url
  try {
    url = URL.createObjectURL(await renderSheetPng('page', d))
  } catch {
    return 'failed'
  }
  const frame = document.createElement('iframe')
  frame.className = 'drl-print-frame'
  frame.setAttribute('aria-hidden', 'true')
  document.body.appendChild(frame)
  const doc = frame.contentDocument
  doc.open()
  doc.write('<!doctype html><title>Tsuji</title><style>@page{size:A4;margin:0}html,body{margin:0}img{width:100%;height:auto;display:block}</style>')
  doc.close()
  const img = doc.createElement('img')
  img.alt = ''
  img.src = url
  await new Promise(resolve => { img.onload = resolve; img.onerror = resolve; doc.body.appendChild(img) })
  frame.contentWindow.focus()
  frame.contentWindow.print()
  track('drill_share', { look: 'page', how: 'print' })
  setTimeout(() => { frame.remove(); URL.revokeObjectURL(url) }, 60000)
  return 'printed'
}
