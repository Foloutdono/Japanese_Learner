import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { LangProvider } from '../LangContext'
import { StageFrame } from '../components/chrome/Shell'
import '../index.css'

// ── 練習帳 — a kanji written on the owner's phone (360×725) ───────────
// The board is what the screen is for, so it stands whole on it as the
// kanji opens and as it is written. A kanji of many meanings pushed it
// under the fold (発 has eight in French, five lines of the card), and so
// did one of many readings (上's nineteen, five lines too).

const HATSU = {
  char: '発', level: 'N4', words: [],
  meaning: 'départ; décharge; dégagement; publier; émettre; partir de; divulguer; compteur de coups de feu',
  readings: 'ハツ・ホツ・た.つ・あば.く・おこ.る・つか.わす・はな.つ',
  strokes: ['M26,20L48,16', 'M20,34L36,46', 'M78,10L68,22', 'M50,18L14,62'],
}
const UE = {
  char: '上', level: 'N5', words: [], meaning: 'dessus',
  readings: 'ジョウ・ショウ・シャン・うえ・~うえ・うわ~・かみ・あ.げる・~あ.げる・あ.がる・~あ.がる・あ.がり・~あ.がり・のぼ.る・のぼ.り・のぼ.せる・のぼ.す・たてまつ.る',
  strokes: ['M52,16L52,90', 'M53,50L80,48', 'M14,90L96,88'],
}
vi.mock('../lib/api', async o => ({
  ...(await o()),
  apiFetch: vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) })),
  apiJson: vi.fn(async path => (path.startsWith('/api/drill/kanji') ? { kanji: [path.includes(encodeURIComponent('上')) || path.includes('上') ? UE : HATSU], cells: 16, traced: 2 } : {})),
}))
vi.mock('../lib/audio', async o => ({ ...(await o()), playUi: vi.fn(), playClick: vi.fn() }))
globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })

const { default: DrillRun } = await import('./DrillRun')

const $ = sel => document.querySelector(sel)
const box = sel => $(sel).getBoundingClientRect()
const root = document.documentElement

beforeEach(async () => { await page.viewport(360, 725) })
afterEach(async () => {
  root.removeAttribute('data-skin')
  root.removeAttribute('data-theme')
  document.scrollingElement.scrollTop = 0
  await page.viewport(390, 844)
})

const LOOKS = [['station', 'dark'], ['station', 'light'], ['dream', 'dark'], ['dream', 'light']]
const open = async (k, [skin, theme] = LOOKS[0]) => {
  root.setAttribute('data-theme', theme)
  if (skin === 'dream') root.setAttribute('data-skin', 'dream')
  await render(
    <LangProvider>
      <MemoryRouter initialEntries={[`/practice/drill/run?k=${k}`]}>
        <Routes><Route element={<StageFrame />}><Route path="/practice/drill/run" element={<DrillRun session={{}} />} /></Route></Routes>
      </MemoryRouter>
    </LangProvider>
  )
  await vi.waitFor(() => expect($('.drl-go')).not.toBeNull())
  await document.fonts.ready
}
/** How many lines an element's text takes, by its own line's height. */
const linesOf = el => {
  const one = el.cloneNode(false)
  one.textContent = 'あ'
  el.after(one)
  const h = one.getBoundingClientRect().height
  one.remove()
  return Math.round(el.getBoundingClientRect().height / h)
}
const canvas = document.createElement('canvas')
canvas.width = canvas.height = 1
const ctx = canvas.getContext('2d', { willReadFrequently: true })
const luminance = css => {
  ctx.fillStyle = css
  ctx.fillRect(0, 0, 1, 1)
  const [r, g, b] = [...ctx.getImageData(0, 0, 1, 1).data].map(v => v / 255).map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

describe('the drill on a phone', () => {
  describe.each(LOOKS.filter(([, theme]) => theme === 'light'))('%s', (...look) => {
    it.each([
      ['発', ['Départ', 'décharge', 'dégagement'], 'ハツ・ホツ・た.つ・あば.く・おこ.る・つか.わす'],
      ['上', ['Dessus'], 'ジョウ・ショウ・シャン・うえ・うわ・かみ・あ.げる'],
    ])('stands the whole board on the screen under %s', async (k, meanings, readings) => {
      await open(k, look)
      const gloss = $('.drl-card__gloss')
      expect([...gloss.querySelectorAll('.gloss__item')].map(el => el.textContent.replace(/^·/, ''))).toEqual(meanings)
      expect(linesOf(gloss)).toBeLessThanOrEqual(2)
      expect($('.drl-card__readings').textContent).toBe(readings)
      expect(linesOf($('.drl-card__readings'))).toBeLessThanOrEqual(2)

      const floor = () => box('.lvlbar, .run-floor').top
      expect(box('.gt-board').bottom).toBeLessThanOrEqual(floor())
      $('.drl-go').click()
      await vi.waitFor(() => expect($('.gt-start')).not.toBeNull())
      expect(document.scrollingElement.scrollTop).toBe(0)
      expect(box('.gt-board').bottom).toBeLessThanOrEqual(floor())
    })
  })

  // The clock stands on the page itself, and wore the ink of a dark panel:
  // by day, cream on cream.
  it.each(LOOKS)('reads the clock on the page (%s, %s)', async (...look) => {
    await open('上', look)
    const page = document.createElement('i')
    page.style.color = 'var(--bg-main)'
    $('.drl-clock').after(page)
    const [hi, lo] = [luminance(getComputedStyle($('.drl-clock')).color), luminance(getComputedStyle(page).color)].sort((a, b) => b - a)
    expect((hi + 0.05) / (lo + 0.05)).toBeGreaterThan(7)
  })
})
