import { privateFaces } from './shareTicket'
import { shareImage, saveBlob } from './platform'
import { intlLocale } from './locale'
import { cellPaths } from './brush'
import { track } from './track'
import { MARK_INK, MARK_ROAD } from '../components/ui/markPaths'
import { CELLS, cellMode, clock, marks as rowMarks, minutes, rowFigures, sheetFigures, sheetMark } from '../domain/drill'

// ── 練習帳 — the drill sheet as an image (plan 353, 353c) ─────────────
// One look, the page (the owner's call, plan 353c: the desk and the
// effort are gone), drawn as a school's kanji worksheet is: A4's shape,
// 600×848 in the board's units and the file at twice that.
//
//   the head    漢字練習帳, the levels and the sheet's number, and the
//               name and the date written on their lines;
//   a block     a kanji, numbered in its frame: the model with its
//               strokes numbered in colour over a dashed cross, its
//               meaning, its on'yomi (ink) and kun'yomi (pine), the words
//               it is read in, its strokes one by one and their count,
//               then the sixteen cells in the learner's own hand, the two
//               traced over the grey glyph; the kanji's time on its frame;
//   the foot    the time, the cells, the strokes, the streak, the seal,
//               and KanjiVG's credit for the stroke order.
//
// A blank sheet (plan 353d, from the station) is the same page for a
// pen on paper: white, the cells empty but for the grey glyph of the two
// traced ones, no name, date, figures or marks.
//
// The teacher's marks are a red pen's, never a stamp's: thin, its
// pressure rising and lifting, a little off round, ○ over the cells
// written well and quick, a small △ in the corner of one redone, and one
// はなまる (or a large ○) for the whole sheet at its head. They can be
// taken off (the owner's answer).
//
// A canvas cannot read the sheet's custom properties, and the image is
// the same whatever the learner's theme: the values below are
// index.css's (the paper's, the stamp's, the lines' on washi).

export const PAGE_W = 600
export const PAGE_H = 848

const INK = {
  paper: '#f3ecdf', print: '#1c1811', soft: '#665c4a', edge: '#e2d8c4', deep: '#cfc2aa',
  well: '#fbf6ea', ghost: '#e2d6c3', ink: '#1a1610', stamp: '#c33a2c', line: '#64518a',
  frame: '#3a3226', kun: '#4a682e', rule: '#bdb3cf', guide: '#d8d0e2', before: '#c4b8a4',
  pen: '#c3312a',
}

// The model's strokes, each in a line's colour on washi (index.css), so
// that a stroke and its number read as one.
// The ground the page is drawn on: washi for a written sheet, white for
// a blank one (plan 353d) and for a written one the learner whitens to
// print (`white`, plan 353e), so the printer spends no toner on a tint.
// Set by drawPage before anything is drawn.
const WASHI = { paper: INK.paper, well: INK.well, ghost: INK.ghost }
const WHITE = { paper: '#ffffff', well: '#ffffff', ghost: '#d6cdbd' }
let ground = WASHI

const STROKE_INKS = ['#9d3625', '#25638d', '#4a682e', '#64518a', '#186b6a', '#9e653e', '#995e84', '#2c8096', '#8a6f51', '#a15d6e']

const SANS = '"Space Grotesk", "Noto Sans JP", system-ui, sans-serif'
const JP = '"Noto Sans JP", sans-serif'
const SERIF = '"Tsuji Share Serif", "Noto Serif JP", serif'

async function loadFonts(texts) {
  await privateFaces()
  const all = texts.join('')
  const wants = [`700 30px ${SANS}`, `500 30px ${SANS}`, `400 30px ${SANS}`, `700 30px ${JP}`, `500 30px ${JP}`, `400 30px ${JP}`, `900 60px ${SERIF}`, `700 30px ${SERIF}`]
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


// ── The kanji's text ─────────────────────────────────────────────────
const isOn = r => /^[\u30a0-\u30ff]/.test(r.replace(/^[-~]/, ''))
/** く.る as a worksheet prints it, く(る). */
const okurigana = r => {
  const [stem, tail] = r.split('.')
  return tail ? `${stem}(${tail})` : stem
}

/** {on, kun}: the deck's packed readings, split by script, the first
    three and four of each: a sheet prints what a learner meets first. */
export function readingsOf(packed) {
  const all = String(packed ?? '').split('・').map(r => r.trim()).filter(Boolean)
  const on = all.filter(isOn).map(r => r.replace(/^[-~]|[-~]$/g, ''))
  const kun = all.filter(r => !isOn(r)).map(r => okurigana(r.replace(/^[-~]|[-~]$/g, '')))
  return { on: [...new Set(on)].slice(0, 3), kun: [...new Set(kun)].slice(0, 4) }
}

const glossOf = kanji => String(kanji.meaning ?? '').split(/[;,]/)[0].trim()

// ── The squares ──────────────────────────────────────────────────────
function guides(ctx, x, y, s, color = INK.guide) {
  hair(ctx, x + s / 2, y + 1, x + s / 2, y + s - 1, color, 0.7, [2.2, 2.2])
  hair(ctx, x + 1, y + s / 2, x + s - 1, y + s / 2, color, 0.7, [2.2, 2.2])
}

/** A written cell's ink, inside the square at (x, y) of side `s`. */
function cellInk(ctx, kanji, cell, index, x, y, s) {
  const inner = s - 4
  ctx.save()
  ctx.translate(x + 2, y + 2)
  ctx.scale(inner / 109, inner / 109)
  if (cellMode(index) === 'trace') {
    ctx.strokeStyle = ground.ghost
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

const startOf = d => {
  const m = /M\s*([\d.]+)[ ,]+([\d.]+)/.exec(d)
  return m ? [+m[1], +m[2]] : null
}

/** The model: the glyph in its square over a dashed cross, each stroke in
    its own colour with its number by where it begins. */
function model(ctx, kanji, x, y, s) {
  ctx.fillStyle = ground.well
  ctx.fillRect(x, y, s, s)
  ctx.strokeStyle = INK.rule
  ctx.lineWidth = 1
  ctx.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1)
  guides(ctx, x, y, s)
  ctx.save()
  ctx.translate(x + 5, y + 5)
  const k = (s - 10) / 109
  ctx.scale(k, k)
  ctx.lineWidth = 3.4
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  kanji.strokes.forEach((d, i) => {
    ctx.strokeStyle = STROKE_INKS[i % STROKE_INKS.length]
    ctx.stroke(new Path2D(d))
  })
  // The numbers last, haloed in the square's paper so a stroke never
  // crosses one.
  const size = Math.max(7, Math.min(10, 9 / Math.max(k, 0.5)))
  ctx.font = `700 ${size}px ${SANS}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  kanji.strokes.forEach((d, i) => {
    const at = startOf(d)
    if (!at) return
    const nx = Math.max(size / 2, Math.min(109 - size / 2, at[0] - size * 0.75))
    const ny = Math.max(size / 2, Math.min(109 - size / 2, at[1] - size * 0.55))
    ctx.strokeStyle = ground.well
    ctx.lineWidth = size * 0.45
    ctx.strokeText(String(i + 1), nx, ny)
    ctx.fillStyle = STROKE_INKS[i % STROKE_INKS.length]
    ctx.fillText(String(i + 1), nx, ny)
  })
  ctx.restore()
}

/** How the strokes one by one fit `room`: on one row, the count after
    them, if each figure can keep most of its size there, else on as many
    rows as it takes, up to `rows`. {ps, gap, perRow, rows, room} */
function progressionFit(count, room, most, rows = 1) {
  const countW = most * 1.7
  const gap = Math.max(1.5, most * 0.14)
  let fit = null
  for (let r = 1; r <= rows; r++) {
    const perRow = Math.ceil(count / r)
    const ps = Math.max(8, Math.min(most, (room - (r === 1 ? countW : 0)) / perRow - gap))
    fit = { ps, gap, perRow, rows: r, room, w: Math.min(room, perRow * (ps + gap) + (r === 1 ? countW : 0)) }
    if (ps >= most * 0.8) break
  }
  return fit
}

/** The strokes one by one, as a worksheet shows them: each figure the
    strokes so far, the new one in ink, the ones before it pale; then the
    count, after the last (or under it, where the row is full). */
function progression(ctx, kanji, x, y, fit) {
  const n = kanji.strokes.length
  const { ps, gap, perRow } = fit
  let end = [x, y]
  for (let i = 0; i < n; i++) {
    const px = x + (i % perRow) * (ps + gap)
    const py = y + Math.floor(i / perRow) * (ps + gap * 2)
    ctx.save()
    ctx.translate(px, py)
    ctx.scale(ps / 109, ps / 109)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.lineWidth = ps < 14 ? 7.5 : 6
    for (let j = 0; j <= i; j++) {
      ctx.strokeStyle = j === i ? INK.print : INK.before
      ctx.stroke(new Path2D(kanji.strokes[j]))
    }
    ctx.restore()
    end = [px + ps + gap, py]
  }
  const size = Math.max(9, Math.min(13, ps * 0.75))
  ctx.font = `500 ${size}px ${SANS}`
  if (end[0] + ctx.measureText(`(${n})`).width + 2 > x + fit.room) end = [x, end[1] + ps + gap * 2]
  text(ctx, `(${n})`, end[0] + 2, end[1] + ps * 0.8, { size, weight: 500, color: INK.soft })
}

/** A label of a reading, 音 or 訓, in a small square. */
function readingTag(ctx, label, x, y, size, color) {
  const b = size * 1.15
  ctx.strokeStyle = color
  ctx.lineWidth = 0.8
  ctx.strokeRect(x + 0.4, y - b * 0.84 + 0.4, b - 0.8, b - 0.8)
  text(ctx, label, x + b / 2, y - b * 0.18, { size: size * 0.78, weight: 500, family: JP, color, align: 'center' })
  return b + size * 0.45
}

/** A line of readings after its tag, shrunk to fit `room`. */
function readingLine(ctx, label, list, x, y, room, size, color) {
  if (!list.length) return 0
  const tag = readingTag(ctx, label, x, y, size, color)
  const str = list.join('・')
  const fs = fit(ctx, str, room - tag, { size, min: Math.min(size, 8), weight: 500, family: JP })
  const w = text(ctx, str, x + tag, y, { size: fs, weight: 500, family: JP, color })
  return tag + w
}

/** The words the kanji is read in, one line each, or a single line. */
function wordLines(ctx, words, x, y, room, { size, lines }) {
  const take = words.slice(0, lines > 1 ? lines : 2)
  if (!take.length) return
  const one = w => [w.kanji || w.kana, w.kanji ? w.kana : '', String(w.meaning ?? '').split(/[;,]/)[0]]
  if (lines > 1) {
    take.forEach((w, i) => {
      const [a, b, c] = one(w)
      const yy = y + i * size * 1.55
      let at = x + text(ctx, a, x, yy, { size, weight: 500, family: JP })
      if (b) at += text(ctx, ` ${b}`, at, yy, { size: size * 0.8, weight: 400, family: JP, color: INK.soft })
      const left = x + room - at - size * 0.6
      if (c && left > 20) text(ctx, c, at + size * 0.6, yy, { size: fit(ctx, c, left, { size: size * 0.8, min: 7, weight: 400 }), weight: 400, color: INK.soft })
    })
    return
  }
  let at = x
  for (const w of take) {
    const [a, b] = one(w)
    if (at + size * 4 > x + room) break
    at += text(ctx, a, at, y, { size, weight: 500, family: JP })
    if (b) at += text(ctx, ` ${b}`, at, y, { size: size * 0.8, weight: 400, family: JP, color: INK.soft })
    at += size * 1.1
  }
}

/** A row's cells: `perLine` a line, in the worksheet's pale rule. */
function cellGrid(ctx, row, x, y, s, perLine) {
  for (let i = 0; i < CELLS; i++) {
    const cx = x + (i % perLine) * (s - 1)
    const cy = y + Math.floor(i / perLine) * (s - 1)
    ctx.fillStyle = ground.well
    ctx.fillRect(cx, cy, s, s)
    guides(ctx, cx, cy, s)
  }
  ctx.strokeStyle = INK.rule
  ctx.lineWidth = 1
  for (let i = 0; i < CELLS; i++) {
    const cx = x + (i % perLine) * (s - 1)
    const cy = y + Math.floor(i / perLine) * (s - 1)
    ctx.strokeRect(cx + 0.5, cy + 0.5, s - 1, s - 1)
  }
  for (let i = 0; i < CELLS; i++) {
    const cx = x + (i % perLine) * (s - 1)
    const cy = y + Math.floor(i / perLine) * (s - 1)
    if (row.cells[i]) cellInk(ctx, row.kanji, row.cells[i], i, cx, cy, s)
    else if (cellMode(i) === 'trace') ghost(ctx, row.kanji, cx, cy, s)
  }
}

/** The grey glyph a blank sheet's traced cells are written over. */
function ghost(ctx, kanji, x, y, s) {
  const inner = s - 4
  ctx.save()
  ctx.translate(x + 2, y + 2)
  ctx.scale(inner / 109, inner / 109)
  ctx.strokeStyle = ground.ghost
  ctx.lineWidth = 5
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const d of kanji.strokes) ctx.stroke(new Path2D(d))
  ctx.restore()
}

function cellMarks(ctx, row, x, y, s, perLine) {
  rowMarks(row.cells).forEach((m, i) => {
    if (!m) return
    const cx = x + (i % perLine) * (s - 1)
    const cy = y + Math.floor(i / perLine) * (s - 1)
    const seed = row.kanji.char.codePointAt(0) * 97 + i * 13
    if (m === 'maru') penCircle(ctx, cx + s / 2, cy + s / 2, s * 0.41, seed)
    else if (m === 'redone') penTriangle(ctx, cx + s * 0.8, cy + s * 0.21, s * 0.25, seed)
  })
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

// ── The teacher's red pen ────────────────────────────────────────────
// A seeded hand, so a sheet drawn twice is drawn the same.
function hand(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A slow wander in [-1, 1] along a stroke. */
function wander(r) {
  const p1 = r() * 6.283
  const p2 = r() * 6.283
  const f1 = 0.8 + r() * 1.2
  const f2 = 2.5 + r() * 2.5
  return t => 0.65 * Math.sin(t * 6.283 * f1 + p1) + 0.35 * Math.sin(t * 6.283 * f2 + p2)
}

const smooth = (a, b, t) => {
  const u = Math.max(0, Math.min(1, (t - a) / (b - a)))
  return u * u * (3 - 2 * u)
}

/** A pen's line through `pts`: the nib pressed down quickly, a breath of
    pressure along the way, lifted at the end. Filled as one shape, in the
    red ink over the paper and the learner's ink alike. */
function pen(ctx, pts, width, r) {
  if (pts.length < 2) return
  const lens = [0]
  for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  const total = lens[lens.length - 1] || 1
  const breath = wander(r)
  const half = lens.map(l => {
    const t = l / total
    const press = (0.4 + 0.6 * smooth(0, 0.07, t)) * (1 - 0.6 * smooth(0.72, 1, t))
    return (width / 2) * press * (1 + 0.14 * breath(t))
  })
  const left = []
  const right = []
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)]
    const b = pts[Math.min(pts.length - 1, i + 1)]
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const n = Math.hypot(dx, dy) || 1
    left.push([p[0] - (dy / n) * half[i], p[1] + (dx / n) * half[i]])
    right.push([p[0] + (dy / n) * half[i], p[1] - (dx / n) * half[i]])
  })
  ctx.save()
  ctx.globalCompositeOperation = 'multiply'
  ctx.globalAlpha = 0.86
  ctx.fillStyle = INK.pen
  ctx.beginPath()
  ctx.moveTo(left[0][0], left[0][1])
  for (const p of left) ctx.lineTo(p[0], p[1])
  for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1])
  ctx.closePath()
  ctx.fill()
  ctx.beginPath()
  ctx.arc(pts[0][0], pts[0][1], half[0], 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

/** ○, as a hand draws it: begun near the top, round anticlockwise, a
    little off true, its end running past its start and out. */
function penCircle(ctx, cx, cy, R, seed, width = Math.max(1.1, Math.min(2.1, R * 0.075))) {
  const r = hand(seed)
  const drift = wander(r)
  const ox = cx + (r() - 0.5) * R * 0.1
  const oy = cy + (r() - 0.5) * R * 0.1
  const ry = 0.9 + r() * 0.08
  const tilt = (r() - 0.5) * 0.6
  const a0 = -Math.PI * (0.58 + r() * 0.12)
  const sweep = Math.PI * 2 * (1.07 + r() * 0.07)
  const pts = []
  for (let i = 0; i <= 72; i++) {
    const t = i / 72
    const a = a0 - t * sweep
    const k = 1 + 0.035 * drift(t) - 0.03 * (1 - smooth(0, 0.15, t)) + 0.09 * smooth(0.82, 1, t)
    const X = R * k * Math.cos(a)
    const Y = R * ry * k * Math.sin(a)
    pts.push([ox + X * Math.cos(tilt) - Y * Math.sin(tilt), oy + X * Math.sin(tilt) + Y * Math.cos(tilt)])
  }
  pen(ctx, pts, width, r)
}

/** △, small, in a cell's corner: from its apex down to the left, across,
    and back up past where it began. */
function penTriangle(ctx, cx, cy, h, seed) {
  const r = hand(seed)
  const tilt = (r() - 0.5) * 0.25
  const v = [[0, -h * 0.56], [-h * 0.54, h * 0.4], [h * 0.52, h * 0.38], [0, -h * 0.56]]
  const pts = []
  for (let side = 0; side < 3; side++) {
    const [a, b] = [v[side], v[side + 1]]
    const bow = (r() - 0.5) * h * 0.08
    const nx = -(b[1] - a[1])
    const ny = b[0] - a[0]
    const n = Math.hypot(nx, ny) || 1
    for (let i = side ? 1 : 0; i <= 12; i++) {
      const u = i / 12
      const k = Math.sin(Math.PI * u) * bow
      pts.push([a[0] + (b[0] - a[0]) * u + (nx / n) * k, a[1] + (b[1] - a[1]) * u + (ny / n) * k])
    }
  }
  // past the apex, as the pen lifts
  const last = pts[pts.length - 1]
  pts.push([last[0] + h * 0.08, last[1] - h * 0.1])
  const turned = pts.map(([x, y]) => [cx + x * Math.cos(tilt) - y * Math.sin(tilt), cy + x * Math.sin(tilt) + y * Math.cos(tilt)])
  pen(ctx, turned, Math.max(1, Math.min(1.8, h * 0.1)), r)
}

/** はなまる: a spiral wound out from the middle, run on into the petals
    round it in one stroke. */
function penHanamaru(ctx, cx, cy, R, seed) {
  const r = hand(seed)
  const drift = wander(r)
  const petals = 7
  const lean = r() * Math.PI * 2
  const a0 = -Math.PI * (0.4 + r() * 0.2)
  const turns = 2.1 + r() * 0.3
  const inner = R * 0.42
  const pts = []
  const spiralN = 110
  for (let i = 0; i <= spiralN; i++) {
    const t = i / spiralN
    const a = a0 - t * turns * Math.PI * 2
    const rr = (R * 0.05 + (inner - R * 0.05) * t) * (1 + 0.04 * drift(t))
    pts.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a) * 0.94])
  }
  const aS = a0 - turns * Math.PI * 2
  // Round once and a little past, so the pen comes back onto the line it
  // ran out of the spiral on, at the first petal's crown, and stops there.
  const over = 0.035
  const ring = Math.PI * 2 * (1 + over)
  const petalN = 260
  for (let i = 1; i <= petalN; i++) {
    const u = i / petalN
    const a = aS - u * ring
    const frac = (u * (1 + over) * petals + 0.5) % 1
    const bump = Math.pow(Math.sin(Math.PI * frac), 0.62)
    // a wobble that repeats each turn, so the end lands where it began
    const petal = R * (0.66 + 0.34 * bump) * (1 + 0.03 * Math.sin(u * (1 + over) * Math.PI * 4 + lean))
    const rr = inner + (petal - inner) * smooth(0, over / (1 + over), u)
    pts.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a) * 0.94])
  }
  pen(ctx, pts, Math.max(1.3, Math.min(2.2, R * 0.055)), r)
}

// ── The page ─────────────────────────────────────────────────────────
const L = 30
const R = 570
const TOP = 116
const BOTTOM = 758
const GAP = 12
const PAD = 12

function when(d, lang) {
  const loc = intlLocale(lang)
  const day = d.end.toLocaleDateString(loc, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
  const time = x => x.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' })
  return { day, from: time(d.start), to: time(d.end) }
}

function subline(d) {
  const levels = [...new Set(d.rows.map(r => r.kanji.level).filter(Boolean))].join(' · ')
  return [levels, d.t.drillSheetName, d.sheet ? d.t.drillSheetNo(d.sheet) : null].filter(Boolean).join(' · ')
}

/** A label on a block's frame, the frame's line broken under it. */
function frameTab(ctx, str, x, y, { align = 'left', size = 10, color = INK.soft, weight = 500 } = {}) {
  ctx.font = `${weight} ${size}px ${SANS}`
  const w = ctx.measureText(str).width
  const left = align === 'right' ? x - w - 12 : x
  ctx.fillStyle = ground.paper
  ctx.fillRect(left, y - 2, w + 12, 4)
  text(ctx, str, left + 6, y + size * 0.36, { size, weight, color })
}

function numberTab(ctx, n, x, y) {
  const w = 20
  ctx.fillStyle = INK.frame
  ctx.fillRect(x, y - 9, w, 18)
  text(ctx, String(n), x + w / 2, y + 4.5, { size: 12, weight: 700, color: INK.paper, align: 'center' })
}

/** How a block is laid out at a block's height `h`: the model above the
    cells, across the page (one or two kanji), or beside them (three to
    five), and the lines of the kanji's text the room allows. */
function layoutFor(n, h) {
  const inner = R - L - PAD * 2
  if (n <= 2) {
    // The cells first, then the head takes what they leave, so a grid
    // the page's width bounds grows the model rather than a margin.
    const least = n === 1 ? 180 : 122
    const g = bestGrid(inner, h - least - PAD * 2 - 10, 130, n === 1 ? [4, 8] : [8, 4])
    const head = Math.min(n === 1 ? 210 : 160, Math.max(least, h - PAD * 2 - 10 - g.h - 8))
    return { side: false, head, ms: head - PAD - 6, g }
  }
  const ms = Math.min(112, h - PAD * 2)
  const lines = h >= 190 ? 3 : h >= 140 ? 2 : 1
  const strip = lines === 3 ? 66 : lines === 2 ? 46 : 22
  const room = inner - ms - 16
  const g = bestGrid(room, h - PAD * 2 - strip - 4, 96, [8, 16, 4])
  return { side: true, ms, lines, strip, room, g }
}

function drawBlock(ctx, d, row, index, y, h, lay) {
  const k = row.kanji
  const w = R - L
  ctx.strokeStyle = INK.frame
  ctx.lineWidth = 1
  roundRect(ctx, L + 0.5, y + 0.5, w - 1, h - 1, 3)
  ctx.stroke()
  numberTab(ctx, index + 1, L + 12, y)
  const rf = rowFigures(row.cells, k.strokes.length)
  if (!d.blank) frameTab(ctx, `${clock(rf.ms)} · ${d.t.drillRowStrokes(rf.strokes)} · ${d.t.drillRowRedone(rf.redone)}`, R - 12, y, { align: 'right' })

  const { on, kun } = readingsOf(k.readings)
  const words = k.words ?? []
  const gloss = glossOf(k)
  const mx = L + PAD
  const my = y + PAD + 4

  if (!lay.side) {
    const big = d.rows.length === 1
    model(ctx, k, mx, my, lay.ms)
    const ix = mx + lay.ms + 18
    const room = R - PAD - ix
    const gs = big ? 26 : 20
    const gw = text(ctx, gloss, ix, my + gs * 0.92, { size: fit(ctx, gloss, room * 0.45, { size: gs, min: 12, family: SERIF }), weight: 700, family: SERIF })
    // The strokes one by one at the right of the meaning's line.
    const pf = progressionFit(k.strokes.length, room - gw - 24, big ? 24 : 18, 2)
    progression(ctx, k, ix + room - pf.w, my + (pf.rows > 1 ? -2 : gs * 0.92 - pf.ps * 0.86), pf)
    const rs = big ? 15 : 13
    let ly = my + gs + rs + (big ? 14 : 10) + (pf.rows > 1 && !big ? 6 : 0)
    if (on.length) { readingLine(ctx, '音', on, ix, ly, room, rs, INK.print); ly += rs * 1.75 }
    if (kun.length) { readingLine(ctx, '訓', kun, ix, ly, room, rs, INK.kun); ly += rs * 1.75 }
    if (big) wordLines(ctx, words, ix, ly + 6, room, { size: 13, lines: 3 })
    else wordLines(ctx, words, ix, ly + 2, room, { size: 11.5, lines: 1 })
    const top = y + lay.head + PAD
    hair(ctx, mx, top - 8.5, R - PAD, top - 8.5, INK.edge, 1, [3, 3])
    const gx = L + (w - lay.g.w) / 2
    const gy = top + (y + h - PAD - top - lay.g.h) / 2
    cellGrid(ctx, row, gx, gy, lay.g.s, lay.g.perLine)
    if (d.marks) cellMarks(ctx, row, gx, gy, lay.g.s, lay.g.perLine)
    return
  }

  model(ctx, k, mx, y + (h - lay.ms) / 2, lay.ms)
  const ix = mx + lay.ms + 16
  const room = lay.room
  // Where the cells leave room beside them, the strokes one by one stand
  // there in a column; else they take a line of the strip.
  const slack = room - lay.g.w
  const column = slack >= 70
  const ly = y + PAD + 15
  const gs = lay.lines === 3 ? 17 : lay.lines === 2 ? 15 : 14
  const rs = lay.lines === 3 ? 12.5 : 11.5
  const gw = text(ctx, gloss, ix, ly, { size: fit(ctx, gloss, room * 0.3, { size: gs, min: 10, family: SERIF }), weight: 700, family: SERIF })
  let at = ix + gw + 12
  const progOnLine = !column && lay.lines === 1
  const lineEnd = ix + room - (progOnLine ? Math.min(room * 0.4, k.strokes.length * 16 + 26) + 10 : 0)
  const half = (lineEnd - at) / (on.length && kun.length ? 2 : 1)
  if (on.length) at += readingLine(ctx, '音', on, at, ly, half - 8, rs, INK.print) + 10
  if (kun.length) readingLine(ctx, '訓', kun, at, ly, lineEnd - at, rs, INK.kun)
  if (progOnLine) {
    const pf = progressionFit(k.strokes.length, ix + room - lineEnd - 10, 14, 1)
    progression(ctx, k, ix + room - pf.w, ly - 12, pf)
  } else if (!column) {
    const ps = lay.lines === 3 ? 18 : 16
    const pf = progressionFit(k.strokes.length, lay.lines === 3 ? room : room * 0.6, ps, lay.lines === 3 ? 2 : 1)
    progression(ctx, k, ix, ly + 9, pf)
    if (lay.lines === 3 && pf.rows === 1) wordLines(ctx, words, ix, ly + 9 + ps + 18, room, { size: 11.5, lines: 1 })
    else if (lay.lines === 2) wordLines(ctx, words, ix + pf.w + 18, ly + 9 + ps * 0.8, room - pf.w - 18, { size: 11, lines: 1 })
  } else if (lay.lines >= 2) {
    wordLines(ctx, words, ix, ly + 22, room, { size: 11.5, lines: 1 })
  }
  const top = y + PAD + lay.strip + 4
  const gx = column ? ix : ix + (room - lay.g.w) / 2
  const gy = top + (y + h - PAD - top - lay.g.h) / 2
  cellGrid(ctx, row, gx, gy, lay.g.s, lay.g.perLine)
  if (d.marks) cellMarks(ctx, row, gx, gy, lay.g.s, lay.g.perLine)
  if (column) {
    const rows = Math.max(1, Math.floor((lay.g.h + 6) / (15 * 0.8 + 6)))
    const pf = progressionFit(k.strokes.length, slack - 18, 15, rows)
    progression(ctx, k, gx + lay.g.w + 18, gy + 2, pf)
  }
}

function figure(ctx, value, unit, label, x, y, size = 22) {
  const w = text(ctx, value, x, y, { size })
  if (unit) text(ctx, ` ${unit}`, x + w, y, { size: size * 0.55, weight: 500, color: INK.soft })
  caption(ctx, label, x, y + 15)
}

/** The sheet at (0, 0), PAGE_W × PAGE_H. */
export function drawPage(ctx, d) {
  const { t } = d
  const f = sheetFigures(d.rows)
  ground = d.blank || d.white ? WHITE : WASHI
  ctx.fillStyle = ground.paper
  ctx.fillRect(0, 0, PAGE_W, PAGE_H)

  // The head: the title, and the name and the date on their lines.
  text(ctx, '漢字練習帳', L, 60, { size: 30, weight: 900, family: SERIF })
  text(ctx, subline(d), L, 84, { size: 11.5, weight: 400, color: INK.soft })
  const fx = 316
  const fr = 500
  const w = when(d, d.lang)
  text(ctx, '名前', fx, 52, { size: 10.5, weight: 500, family: JP, color: INK.soft })
  hair(ctx, fx + 30, 55.5, fr, 55.5, INK.deep)
  if (d.name) text(ctx, d.name, fx + 36, 51, { size: fit(ctx, d.name, fr - fx - 40, { size: 17, min: 10, family: SERIF }), weight: 700, family: SERIF })
  text(ctx, '日付', fx, 82, { size: 10.5, weight: 500, family: JP, color: INK.soft })
  hair(ctx, fx + 30, 85.5, fr, 85.5, INK.deep)
  const date = `${w.day} · ${w.from}–${w.to}`
  if (!d.blank) text(ctx, date, fx + 36, 81, { size: fit(ctx, date, fr - fx - 40, { size: 11.5, min: 8, weight: 500 }), weight: 500 })
  hair(ctx, L, 99, R, 99, INK.frame, 1.2)
  hair(ctx, L, 102.5, R, 102.5, INK.frame, 0.5)

  // The blocks, as tall as the page lets them be.
  const n = d.rows.length
  const h = (BOTTOM - TOP - GAP * (n - 1)) / n
  const lay = layoutFor(n, h)
  d.rows.forEach((row, i) => drawBlock(ctx, d, row, i, TOP + i * (h + GAP), h, lay))

  // The foot.
  hair(ctx, L, 772.5, R, 772.5, INK.deep)
  const figs = [
    [String(minutes(d.ms)), t.drillMin, t.drillFigTime],
    [String(f.cells), '', t.drillFigCells],
    [String(f.strokes), '', t.drillFigStrokes],
  ]
  if (d.streak) figs.push([String(d.streak), '', t.drillFigStreak])
  let x = L
  // A blank sheet has nothing counted yet: its foot is the seal alone.
  for (const [v, u, l] of d.blank ? [] : figs) {
    figure(ctx, v, u, l, x, 804)
    ctx.font = `700 22px ${SANS}`
    x += Math.max(ctx.measureText(v).width + (u ? 28 : 0), 56) + 28
  }
  seal(ctx, R - 20, 798, 38)
  text(ctx, 'Tsuji', R - 48, 802, { size: 11, weight: 400, color: INK.soft, align: 'right' })
  text(ctx, '筆順 KanjiVG · CC BY-SA 3.0', L, 838, { size: 8, weight: 400, color: INK.soft })

  // The teacher's one mark for the sheet, at its head, over the lines.
  if (d.marks && !d.blank) {
    const m = sheetMark(d.rows)
    const seed = Math.round(d.end.getTime() / 1000) % 100000
    if (m === 'hana') penHanamaru(ctx, 538, 58, 30, seed)
    else if (m === 'maru') penCircle(ctx, 538, 58, 26, seed, 2.2)
  }
}

// ── Files ────────────────────────────────────────────────────────────
/** Draw the page on `canvas`, at twice the board's size. `d`: { rows,
    ms, start, end, name, sheet, streak, marks, white, blank, t, lang }. */
export async function drawSheet(canvas, d) {
  const words = d.rows.flatMap(r => (r.kanji.words ?? []).map(w => `${w.kanji}${w.kana}${w.meaning}`))
  await loadFonts([d.name ?? '', '漢字練習帳名前日付音訓筆順', ...words, ...d.rows.map(r => r.kanji.char + r.kanji.readings + r.kanji.meaning)])
  canvas.width = PAGE_W * 2
  canvas.height = PAGE_H * 2
  const ctx = canvas.getContext('2d')
  ctx.setTransform(2, 0, 0, 2, 0, 0)
  drawPage(ctx, d)
  return canvas
}

export async function renderSheetPng(d) {
  const canvas = await drawSheet(document.createElement('canvas'), d)
  return new Promise((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error('no image'))), 'image/png'))
}

const fileName = d => `tsuji-drill-${d.blank ? 'blank-' : ''}${d.end.toISOString().slice(0, 10)}.png`
const how = (d, act) => (d.blank ? `${act}_blank` : act)

/** Hand the image to the system's share sheet (a download where there is none). */
export async function shareSheet(d) {
  let blob
  try {
    blob = await renderSheetPng(d)
  } catch {
    return 'failed'
  }
  const result = await shareImage(blob, fileName(d), d.t.drillShareText)
  if (result === 'shared' || result === 'downloaded') track('drill_share', { how: how(d, 'share') })
  return result
}

export async function saveSheet(d) {
  try {
    await saveBlob(await renderSheetPng(d), fileName(d))
    track('drill_share', { how: how(d, 'save') })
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
    url = URL.createObjectURL(await renderSheetPng(d))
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
  track('drill_share', { how: how(d, 'print') })
  setTimeout(() => { frame.remove(); URL.revokeObjectURL(url) }, 60000)
  return 'printed'
}
