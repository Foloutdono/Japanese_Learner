import { track } from './track'
import { MARK_INK, MARK_ROAD } from '../components/ui/markPaths'
import { recapHead, recapShare, recapGain, recapKinds, recapDayLabels, recapFoot } from '../domain/recap'

// ── 週報 · 月報 — the recap, drawn as an image (plan 345) ─────────────
// The owner's pick of the canvas "Tsuji progress recap", C4: a 9:16
// story, drawn as it is on its board (1080×1920, CSS px = image px).
// The learner's name across the head over a rule, the period on its
// right; the level as a ring whose arc is the share met at the
// period's start and the period's own share after it, the level and
// that evolution in its middle; the period's new words, kanji and
// grammar points in three columns, a bar under each for its share of
// the level; the new cards day by day; and a foot with the days on
// Tsuji, the next stop and the mark.
//
// The poster's sizes and its two inks are the board's, not the app's
// tokens: the image leaves the app (a story, a chat), the way the
// share ticket does (lib/shareTicket.js), and DESIGN.md's scales are
// for the screens. The fonts are the app's own (Space Grotesk 500 and
// 700, Noto Sans JP for a name in another script), loaded before the
// first stroke.
//
//   renderRecapPng(input) -> Promise<Blob>
//   shareRecap(input)     -> Promise<'shared' | 'downloaded' | 'cancelled' | 'failed'>
//
// input: { data (/api/recap), theme ('light' | 'dark'), name, t, lang, blob? }

export const RECAP_W = 1080
export const RECAP_H = 1920

// The two looks: `known` what the learner held at the period's start,
// `fresh` what the period brought.
export const RECAP_INKS = {
  light: {
    bg: '#f1ece2', ink: '#0f0e0d', muted: '#4e4a43', empty: '#8a8377',
    known: '#0f0e0d', fresh: '#c7351c', track: '#d9d1c1',
    footBg: '#0f0e0d', footInk: '#f1ece2', road: '#c99a3e',
  },
  dark: {
    bg: '#0f0e0d', ink: '#f1ece2', muted: '#b5afa4', empty: '#6e6860',
    known: '#e2462b', fresh: '#f1ece2', track: '#2a2826',
    footBg: null, footInk: '#f1ece2', road: '#c99a3e',
  },
}

const SANS = '"Space Grotesk", "Noto Sans JP", system-ui, sans-serif'
const PAD_X = 64
const INNER = RECAP_W - PAD_X * 2

async function loadFonts(texts) {
  if (typeof document === 'undefined' || !document.fonts?.load) return
  const all = texts.join('')
  // A face that cannot load is drawn in its fallback: never a reason to fail.
  await Promise.all([
    `700 100px ${SANS}`, `500 100px ${SANS}`, '700 100px "Noto Sans JP"',
  ].map(font => document.fonts.load(font, all).catch(() => [])))
}

// The narrow no-break space French and others group digits with (12 345,
// 62 %) has no glyph in Space Grotesk: drawn a character at a time it
// measured nothing, and +12 345 read +12345. The plain no-break space
// keeps the gap and the line whole.
const SPACES = /[\u202f\u2009]/g
function glyphs(str) {
  return [...str.replace(SPACES, '\u00a0')]
}

/** Text at a baseline with CSS's letter-spacing (`ls`, px), drawn a
 *  character at a time when spaced, so every browser draws it alike.
 *  Returns its width. */
function text(ctx, str, x, y, { size, weight = 700, color, align = 'left', ls = 0 }) {
  ctx.font = `${weight} ${size}px ${SANS}`
  ctx.fillStyle = color
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  const chars = glyphs(str)
  str = chars.join('')
  const width = ls ? chars.reduce((w, c) => w + ctx.measureText(c).width + ls, 0) - ls : ctx.measureText(str).width
  let at = align === 'center' ? x - width / 2 : align === 'right' ? x - width : x
  if (!ls) {
    ctx.fillText(str, at, y)
    return width
  }
  for (const c of chars) {
    ctx.fillText(c, at, y)
    at += ctx.measureText(c).width + ls
  }
  return width
}

/** The largest size, from `size` down to `min`, at which `str` fits
 *  `room`, measured as text() draws it (`ls` a fraction of the size,
 *  none after the last character). The floor is low on purpose: a
 *  figure shrinks before it runs into its neighbour. */
function fit(ctx, str, room, { size, min, weight = 700, ls = 0 }) {
  const chars = glyphs(str)
  for (let s = size; s > min; s -= 2) {
    ctx.font = `${weight} ${s}px ${SANS}`
    const w = chars.reduce((acc, c) => acc + ctx.measureText(c).width + ls * s, 0) - (chars.length ? ls * s : 0)
    if (w <= room) return s
  }
  return min
}

function ring(ctx, cx, cy, r, width, from, to, color) {
  if (to <= from) return
  const start = -Math.PI / 2 + (from / 100) * Math.PI * 2
  const end = -Math.PI / 2 + (to / 100) * Math.PI * 2
  ctx.beginPath()
  ctx.arc(cx, cy, r, start, end)
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.lineCap = 'butt'
  ctx.stroke()
}

function mark(ctx, x, y, size, ink, road) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size / 1000, size / 1000)
  ctx.fillStyle = road
  ctx.fill(new Path2D(MARK_ROAD))
  ctx.fillStyle = ink
  ctx.fill(new Path2D(MARK_INK))
  ctx.restore()
}

/** Draw the recap on `canvas` (sized to 1080×1920 here). */
export async function drawRecap(canvas, { data, theme = 'light', name = '', t, lang }) {
  const c = RECAP_INKS[theme] ?? RECAP_INKS.light
  const head = recapHead(data, t, lang)
  const share = recapShare(data, lang)
  const kinds = recapKinds(data, t)
  const labels = recapDayLabels(data, lang)
  const foot = recapFoot(data, t, lang)
  const shown = name.toLocaleUpperCase()
  await loadFonts([shown, head.title, head.sub, data.level, foot, ...kinds.map(k => k.label), ...labels.map(l => l.text)])

  canvas.width = RECAP_W
  canvas.height = RECAP_H
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = c.bg
  ctx.fillRect(0, 0, RECAP_W, RECAP_H)

  // The head: the name, the period on its right, a rule under both.
  ctx.font = `700 26px ${SANS}`
  const titleW = ctx.measureText(head.title).width
  ctx.font = `500 26px ${SANS}`
  const sideW = Math.max(titleW, ctx.measureText(head.sub).width)
  const nameRoom = INNER - sideW - 32
  const nameSize = fit(ctx, shown, nameRoom, { size: 170, min: 32, ls: -0.06 })
  text(ctx, shown, PAD_X - nameSize * 0.04, 184, { size: nameSize, color: c.ink, ls: -0.06 * nameSize })
  text(ctx, head.title, RECAP_W - PAD_X, 148, { size: 26, color: c.ink, align: 'right' })
  text(ctx, head.sub, RECAP_W - PAD_X, 182, { size: 26, weight: 500, color: c.muted, align: 'right' })
  ctx.fillStyle = c.ink
  ctx.fillRect(PAD_X, 204, INNER, 3)

  // The ring: 860 across, 120 thick; the track, then what was known,
  // then the period's own.
  const cx = RECAP_W / 2
  const cy = 251 + 430
  ring(ctx, cx, cy, 370, 120, 0, 100, c.track)
  ring(ctx, cx, cy, 370, 120, 0, data.before, c.known)
  ring(ctx, cx, cy, 370, 120, data.before, data.after, c.fresh)
  text(ctx, data.level, cx, 757, { size: 330, color: c.ink, align: 'center', ls: -0.07 * 330 })
  if (share.before) {
    ctx.font = `700 72px ${SANS}`
    const parts = [[share.before, c.known], [' → ', c.ink], [share.after, c.fresh]]
    const whole = parts.reduce((w, [s]) => w + ctx.measureText(s).width, 0)
    let at = cx - whole / 2
    for (const [s, color] of parts) at += text(ctx, s, at, 836, { size: 72, color })
  } else {
    text(ctx, share.after, cx, 836, { size: 72, color: c.ink, align: 'center' })
  }

  // The three columns under a rule: the gain, its name, the level's bar.
  ctx.fillStyle = c.ink
  ctx.fillRect(PAD_X, 1163, INNER, 3)
  const colW = INNER / 3
  kinds.forEach((k, i) => {
    const x = PAD_X + colW * i
    const gain = recapGain(k.gain, lang)
    const size = fit(ctx, gain, colW - 24, { size: data.period === 'month' ? 132 : 150, min: 32, ls: -0.07 })
    text(ctx, gain, x - size * 0.02, 1293, { size, color: c.fresh, ls: -0.07 * size })
    text(ctx, k.label.toLocaleUpperCase(), x, 1335, { size: 32, color: c.ink })
    const barW = colW - 24
    ctx.fillStyle = c.track
    ctx.fillRect(x, 1355, barW, 14)
    ctx.fillStyle = c.known
    ctx.fillRect(x, 1355, (barW * k.before) / 100, 14)
    ctx.fillStyle = c.fresh
    ctx.fillRect(x + (barW * k.before) / 100, 1355, (barW * (k.after - k.before)) / 100, 14)
  })

  // The days: a bar a day, as tall as the cards first met that day.
  const days = data.days ?? []
  const gap = days.length > 7 ? 6 : 14
  const barW = (INNER - gap * (days.length - 1)) / Math.max(days.length, 1)
  const most = Math.max(1, ...days.map(d => d.cards ?? 0))
  ctx.fillStyle = c.fresh
  days.forEach((d, i) => {
    if (!d.cards) return
    const h = Math.round(20 + (d.cards / most) * 176)
    ctx.fillRect(PAD_X + i * (barW + gap), 1615 - h, barW, h)
  })
  ctx.fillStyle = c.ink
  ctx.fillRect(PAD_X, 1615, INNER, 3)
  if (data.period === 'month') {
    labels.forEach((l, i) => {
      const align = i === 0 ? 'left' : i === labels.length - 1 ? 'right' : 'center'
      const x = align === 'left' ? PAD_X : align === 'right' ? RECAP_W - PAD_X : PAD_X + l.index * (barW + gap) + barW / 2
      text(ctx, l.text, x, 1655, { size: 24, color: c.ink, align })
    })
  } else {
    labels.forEach(l => {
      const day = days[l.index]
      text(ctx, l.text, PAD_X + l.index * (barW + gap) + barW / 2, 1655, {
        size: 24, color: day?.cards ? c.ink : c.empty, align: 'center',
      })
    })
  }

  // The foot: a band on paper, a rule on sumi; the days, the next stop, the mark.
  const footY = 1764
  if (c.footBg) {
    ctx.fillStyle = c.footBg
    ctx.fillRect(PAD_X, footY, INNER, 100)
  } else {
    ctx.fillStyle = c.ink
    ctx.fillRect(PAD_X, footY, INNER, 3)
  }
  const footSize = fit(ctx, foot, INNER - 56 - 56 - 32, { size: 28, min: 16 })
  text(ctx, foot, PAD_X + 28, footY + 60, { size: footSize, color: c.footInk })
  mark(ctx, RECAP_W - PAD_X - 28 - 56, footY + 22, 56, c.footInk, c.road)
  return canvas
}

export async function renderRecapPng(input) {
  const canvas = await drawRecap(document.createElement('canvas'), input)
  return new Promise((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error('no image'))), 'image/png'))
}

/** Share the recap's image, or download it where the system cannot share a file. */
export async function shareRecap(input) {
  const { data, theme, t } = input
  let blob = input.blob
  if (!blob) {
    try {
      blob = await renderRecapPng(input)
    } catch {
      return 'failed'
    }
  }
  const props = { period: data.period, theme }
  const name = `tsuji-${data.period}-${data.start}.png`
  const file = typeof File === 'function' ? new File([blob], name, { type: 'image/png' }) : null
  if (file && typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text: t?.rcpShareText?.(data.period) })
      track('recap_share', props)
      return 'shared'
    } catch (e) {
      if (e?.name === 'AbortError') return 'cancelled'
      // Refused (the tap forgotten, a policy): the download below.
    }
  }
  try {
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = name
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch {
    return 'failed'
  }
  track('recap_share', props)
  return 'downloaded'
}
