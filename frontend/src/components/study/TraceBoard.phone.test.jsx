import { describe, it, expect, vi, afterEach } from 'vitest'
import { render } from 'vitest-browser-react'
import '../../index.css'
import { TraceBoard } from './TraceBoard'

// ── The writing board's cues, read in every look ─────────────────────
// The stroke asked is a hollow lane, arrows inside it and a numbered dot
// (plan 263), and each is told from what it stands on by its ink alone.
// Dream lake lights the board, and the lane and the number went on being
// painted with the station's sumi: the stroke to draw looked drawn, its
// arrows and its number dark on dark. By night the line's own pigment,
// lit for a dark page, was pale on the lit board. Measured here as
// painted, in the two styles, by night and by day, on lines handed down
// as the tour and the stroke sheet hand them and as the drill names its
// own.

vi.mock('../../lib/audio', async o => ({ ...(await o()), playUi: vi.fn(), playClick: vi.fn() }))

const STROKES = ['M20,30L90,30', 'M54,12L54,96']
const canvas = document.createElement('canvas')
canvas.width = canvas.height = 1
const ctx = canvas.getContext('2d', { willReadFrequently: true })
const luminance = css => {
  ctx.fillStyle = css
  ctx.fillRect(0, 0, 1, 1)
  const [r, g, b] = [...ctx.getImageData(0, 0, 1, 1).data].map(v => v / 255).map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}
const root = document.documentElement
afterEach(() => { root.removeAttribute('data-skin'); root.removeAttribute('data-theme') })

const LOOKS = [['station', 'dark'], ['station', 'light'], ['dream', 'dark'], ['dream', 'light']]
const WHERE = [
  ['a kana’s tour', { style: { '--line-color': 'var(--line-kana)' } }],
  ['a kanji’s tour', { style: { '--line-color': 'var(--line-kanji)' } }],
  ['the dictionary’s stroke sheet', { style: { '--line-color': 'var(--line-jisho)' } }],
  ['the drill', { className: 'drl-board' }],
]

describe('the board’s cues', () => {
  for (const [skin, theme] of LOOKS) {
    it.each(WHERE)(`${skin}, ${theme}: %s reads`, async (_, where) => {
      root.setAttribute('data-theme', theme)
      if (skin === 'dream') root.setAttribute('data-skin', 'dream')
      await render(<div {...where} style={{ ...where.style, width: 320 }}><TraceBoard strokes={STROKES} at={0} label="un" /></div>)
      const css = (sel, prop) => getComputedStyle(document.querySelector(sel))[prop]
      const lane = css('.gt-hollow__in', 'stroke')
      const edge = css('.gt-hollow__edge', 'stroke')
      const dot = css('.gt-start', 'fill')
      const swatch = document.createElement('i')
      swatch.style.color = 'var(--gt-ground)'
      document.querySelector('.gt-board').append(swatch)
      const paper = getComputedStyle(swatch).color
      // The lane is empty: near the board it is cut in, far from its ink.
      expect(contrast(lane, paper)).toBeLessThan(1.6)
      expect(contrast(css('.gt-stroke', 'stroke'), lane)).toBeGreaterThan(7)
      // Its edge, its arrows and its number stand out.
      expect(contrast(edge, paper)).toBeGreaterThan(3)
      expect(contrast(css('.gt-chevron', 'stroke'), lane)).toBeGreaterThan(3)
      expect(contrast(css('.gt-start__n', 'fill'), dot)).toBeGreaterThan(3)
    })
  }

  it('lights Dream lake’s board, and cuts the lane out of it', async () => {
    root.setAttribute('data-skin', 'dream')
    await render(<div style={{ '--line-color': 'var(--line-kana)', width: 320 }}><TraceBoard strokes={STROKES} at={0} label="un" /></div>)
    expect(luminance(getComputedStyle(document.querySelector('.gt-hollow__in')).stroke)).toBeGreaterThan(0.6)
  })
})
