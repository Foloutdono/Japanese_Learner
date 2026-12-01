import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// ── 週報 · 月報 — the recap's image (plan 345) ───────────────────────
// C4 drawn onto a 1080×1920 canvas in both looks and both periods:
// the ground, the ring's known arc and the period's own arc in the
// look's two inks, the foot's band on paper; and the image handed to
// the share sheet where there is one, else downloaded, `recap_share`
// tracked with the period and the look alone.

const track = vi.fn()
vi.mock('./track', () => ({ track: (...a) => track(...a) }))

const { drawRecap, renderRecapPng, shareRecap, RECAP_W, RECAP_H, RECAP_INKS } = await import('./recapCard')
const en = (await import('../locales/en/index.js')).default
const fr = (await import('../locales/fr/index.js')).default
const id = (await import('../locales/id/index.js')).default

const WEEK = {
  period: 'week', back: 0, start: '2026-11-23', end: '2026-11-29',
  level: 'N4', nextLevel: 'N3', before: 59, after: 62, dayOnTsuji: 213,
  kinds: [
    { kind: 'vocab', gain: 42, before: 61, after: 64 },
    { kind: 'kanji', gain: 18, before: 49, after: 52 },
    { kind: 'grammar', gain: 3, before: 67, after: 71 },
  ],
  days: [12, 9, 7, 14, 0, 8, 13].map((cards, i) => ({ date: `2026-11-${23 + i}`, cards })),
}
const MONTH = {
  ...WEEK, period: 'month', start: '2026-11-01', end: '2026-11-30', before: 46, after: 62,
  days: Array.from({ length: 30 }, (_, i) => ({ date: `2026-11-${String(i + 1).padStart(2, '0')}`, cards: i % 7 === 6 ? 0 : 9 })),
}
const input = { data: WEEK, theme: 'light', name: 'Tifa', t: en, lang: 'en' }

const realShare = navigator.share
const realCanShare = navigator.canShare

beforeEach(() => track.mockClear())
afterEach(() => {
  Object.defineProperty(navigator, 'share', { value: realShare, configurable: true, writable: true })
  Object.defineProperty(navigator, 'canShare', { value: realCanShare, configurable: true, writable: true })
  vi.restoreAllMocks()
})

function rgb(hex) {
  return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
}
function near(px, hex) {
  return rgb(hex).every((v, i) => Math.abs(v - px[i]) < 12)
}
function pixel(ctx, x, y) {
  return [...ctx.getImageData(x, y, 1, 1).data]
}
// A point on the ring's stroke (radius 370 round 540, 681) at `pct` of the way round.
function onRing(pct) {
  const a = -Math.PI / 2 + (pct / 100) * Math.PI * 2
  return [Math.round(540 + 370 * Math.cos(a)), Math.round(681 + 370 * Math.sin(a))]
}

describe('the recap image', () => {
  for (const theme of ['light', 'dark']) {
    for (const data of [WEEK, MONTH]) {
      it(`draws ${theme}, ${data.period}, at 1080×1920 in its two inks`, async () => {
        const c = RECAP_INKS[theme]
        const canvas = document.createElement('canvas')
        await drawRecap(canvas, { ...input, data, theme })
        expect([canvas.width, canvas.height]).toEqual([RECAP_W, RECAP_H])
        const ctx = canvas.getContext('2d')
        expect(near(pixel(ctx, 8, 8), c.bg)).toBe(true)
        // Known up to the start's share, the period's own after it, the track past the end.
        expect(near(pixel(ctx, ...onRing(data.before / 2)), c.known)).toBe(true)
        expect(near(pixel(ctx, ...onRing((data.before + data.after) / 2)), c.fresh)).toBe(true)
        expect(near(pixel(ctx, ...onRing(90)), c.track)).toBe(true)
        if (c.footBg) expect(near(pixel(ctx, 80, 1770), c.footBg)).toBe(true)
      })
    }
  }

  // The biggest a recap can say: six-figure gains, the whole level in a
  // month, an N1 learner (no next stop) on day 12,345, a 24-character
  // name, and the languages whose words and dates run longest.
  const HUGE = {
    ...MONTH, start: '2026-09-01', end: '2026-09-30', level: 'N1', nextLevel: null,
    before: 0, after: 100, dayOnTsuji: 12345,
    kinds: [
      { kind: 'vocab', gain: 123456, before: 0, after: 100 },
      { kind: 'kanji', gain: 98765, before: 3, after: 100 },
      { kind: 'grammar', gain: 1234, before: 99, after: 100 },
    ],
    days: MONTH.days.map((d, i) => ({ date: `2026-09-${d.date.slice(-2)}`, cards: i % 3 ? 999 : 4 })),
  }
  const NEW_YEAR = { ...HUGE, period: 'week', start: '2026-12-28', end: '2027-01-03', days: WEEK.days.map(d => ({ ...d, cards: 5000 })) }

  // Columns of the image that hold nothing but the ground.
  function bare(ctx, c, x0, x1, y0, y1) {
    const { data } = ctx.getImageData(x0, y0, x1 - x0, y1 - y0)
    const [r, g, b] = rgb(c.bg)
    for (let i = 0; i < data.length; i += 4) {
      if (Math.abs(data[i] - r) > 12 || Math.abs(data[i + 1] - g) > 12 || Math.abs(data[i + 2] - b) > 12) return false
    }
    return true
  }

  for (const [data, theme, t, lang, name] of [
    [HUGE, 'light', en, 'en', 'Bartholomew-Alexander Mo'],
    [HUGE, 'dark', id, 'id', 'Wiwik Sulistyowati Putri'],
    [NEW_YEAR, 'dark', fr, 'fr', '山田 花子'],
  ]) {
    it(`keeps every figure in its place at the biggest (${lang}, ${data.period})`, async () => {
      const c = RECAP_INKS[theme]
      const canvas = document.createElement('canvas')
      await drawRecap(canvas, { data, theme, name, t, lang })
      const ctx = canvas.getContext('2d')
      // Nothing reaches the side margins.
      expect(bare(ctx, c, 0, 48, 0, RECAP_H)).toBe(true)
      expect(bare(ctx, c, RECAP_W - 48, RECAP_W, 0, RECAP_H)).toBe(true)
      // No gain runs into the next column: the gutter between them stays clear.
      const colW = (RECAP_W - 128) / 3
      for (const i of [1, 2]) {
        const edge = Math.round(64 + colW * i)
        expect(bare(ctx, c, edge - 20, edge - 2, 1180, 1300)).toBe(true)
      }
    })
  }

  it('makes a PNG', async () => {
    const blob = await renderRecapPng(input)
    expect(blob.type).toBe('image/png')
    expect(blob.size).toBeGreaterThan(10000)
  })

  it('downloads it where the system cannot share a file, and tracks the share', async () => {
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true, writable: true })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const blob = new Blob(['png'], { type: 'image/png' })
    await expect(shareRecap({ ...input, blob })).resolves.toBe('downloaded')
    expect(click.mock.contexts[0].download).toBe('tsuji-week-2026-11-23.png')
    expect(track).toHaveBeenCalledWith('recap_share', { period: 'week', theme: 'light' })
  })

  it('hands the image to the share sheet where there is one', async () => {
    const share = vi.fn(async () => {})
    Object.defineProperty(navigator, 'share', { value: share, configurable: true, writable: true })
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true, writable: true })
    await expect(shareRecap({ ...input, theme: 'dark', blob: new Blob(['png'], { type: 'image/png' }) })).resolves.toBe('shared')
    const [{ files, text }] = share.mock.calls[0]
    expect(files[0].type).toBe('image/png')
    expect(text).toBe(en.rcpShareText('week'))
    expect(track).toHaveBeenCalledWith('recap_share', { period: 'week', theme: 'dark' })
  })

  it('tracks nothing when the share sheet is closed', async () => {
    const share = vi.fn(async () => { throw new DOMException('closed', 'AbortError') })
    Object.defineProperty(navigator, 'share', { value: share, configurable: true, writable: true })
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true, writable: true })
    await expect(shareRecap({ ...input, blob: new Blob(['png'], { type: 'image/png' }) })).resolves.toBe('cancelled')
    expect(track).not.toHaveBeenCalled()
  })
})
