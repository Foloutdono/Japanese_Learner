import { describe, it, expect, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { LangProvider } from './LangContext'
import POINTS from './testing/grammarPoints.json'
import KANA from './testing/kanaRows.json'
import './index.css'

// ── 机 — the dictionary's book on a laptop's width (plans 128, 370) ──
// At 1440 the book is as wide as the page allows, its entry on a page
// wide enough to be read without the eye losing its line, and every kana
// of a chart is in the window.

vi.mock('./lib/api', () => ({
  api: p => p,
  apiFetch: vi.fn(async path => {
    const rows = KANA[new URLSearchParams(String(path).split('?')[1] ?? '').get('category')] ?? POINTS
    return { ok: true, status: 200, json: async () => ({ results: rows, total: rows.length, has_more: false }) }
  }),
  apiJson: vi.fn(async () => ({ decks: [] })),
  apiJsonWithTimeout: vi.fn(), apiUpload: vi.fn(),
  ApiError: class extends Error {},
}))
vi.mock('./lib/audio', async o => ({ ...(await o()), playUi: vi.fn(), playClick: vi.fn(), speakJapanese: vi.fn() }))
globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })

const { default: DictionaryScreen } = await import('./screens/DictionaryScreen')
const settle = (ms = 250) => new Promise(r => setTimeout(r, ms))

async function mount(category = 'grammar') {
  await render(
    <LangProvider>
      <MemoryRouter initialEntries={[`/dictionary?category=${category}`]}>
        <div className="phone phone--desk">
          <div className="phone__content">
            <Routes><Route path="/dictionary" element={<DictionaryScreen session={{}} />} /></Routes>
          </div>
        </div>
      </MemoryRouter>
    </LangProvider>
  )
  await settle()
}

describe('a grammar point on a wide desk (plan 370)', () => {
  it('gives the entry the wider page, its lines short enough to read', async () => {
    await mount()
    const page = document.querySelector('.desk-tome__b')
    expect(page.querySelector('.desk-lemma__word').textContent).toBe('は')
    expect(page.getBoundingClientRect().width).toBeGreaterThan(document.querySelector('.desk-tome__a').getBoundingClientRect().width)
    expect(document.querySelector('.desk-tome').getBoundingClientRect().bottom).toBeLessThanOrEqual(innerHeight)
    // Eighty characters of the text's own size, at most.
    for (const p of page.querySelectorAll('.gl-sec p')) {
      expect(p.getBoundingClientRect().width).toBeLessThanOrEqual(48 * parseFloat(getComputedStyle(p).fontSize))
    }
    // The record, the rule and the first use are read before any scroll.
    expect(page.querySelector('.gl-sec--rule').getBoundingClientRect().bottom).toBeLessThanOrEqual(page.getBoundingClientRect().bottom)
  })
})

// ── plan 128 — the kana charts on a laptop's width ──
// At 1440 the three columns stand in one row and the whole of either
// syllabary -- katakana's twelve rows a column the tallest -- ends above
// the window's foot, every cell one width, no kana (a pair like きゃ or
// ファ) wider than its cell.
describe('the kana charts on a wide desk (plan 128)', () => {
  it.each(['hiragana', 'katakana'])('stands the whole of %s in the window', async category => {
    await mount(category)
    const cols = [...document.querySelectorAll('.syllabary-col')].map(c => c.getBoundingClientRect())
    expect(cols).toHaveLength(3)
    expect(new Set(cols.map(c => Math.round(c.top))).size).toBe(1)
    expect(Math.max(...cols.map(c => c.bottom))).toBeLessThanOrEqual(innerHeight)
    const cells = [...document.querySelectorAll('.syllabary-cell--kana')]
    const widths = cells.map(c => c.getBoundingClientRect().width)
    expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(1.5)
    expect(cells.filter(c => c.querySelector('.syllabary-cell__char').scrollWidth > c.clientWidth)).toEqual([])
  })
})
