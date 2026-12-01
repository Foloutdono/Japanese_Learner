import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import { LangProvider } from './LangContext'
import './index.css'

// ── 週報 · 月報 — the recap's stub on Today, on a phone (plan 345) ───
// The owner's pick T3 at 390×844: nothing unless the profile names a
// period; named, the week at a glance (the ring's two arcs, the share's
// evolution, the gains) whole within the row; opened, Profile › Recap
// on that period, and the period seen on the account; closed, gone and
// seen, never opening anything.

vi.mock('./lib/audio', async o => ({ ...(await o()), playClick: vi.fn(), playUi: vi.fn() }))
const calls = []
const apiJson = vi.fn(async (path, _session, init) => {
  calls.push({ path, init })
  if (path.startsWith('/api/recap?')) {
    return {
      period: 'week', back: 1, start: '2026-11-23', end: '2026-11-29',
      level: 'N4', nextLevel: 'N3', before: 59, after: 62, dayOnTsuji: 213,
      kinds: [
        { kind: 'vocab', gain: 42, before: 61, after: 64 },
        { kind: 'kanji', gain: 18, before: 49, after: 52 },
        { kind: 'grammar', gain: 3, before: 67, after: 71 },
      ],
      days: [],
    }
  }
  return { ok: true }
})
vi.mock('./lib/api', async o => ({ ...(await o()), apiJson: (...a) => apiJson(...a) }))
let summary = null
const refreshSummary = vi.fn()
vi.mock('./stores/profileSummary', async o => ({
  ...(await o()),
  useProfileSummary: () => summary,
  refreshSummary: () => refreshSummary(),
}))
const countUse = vi.fn()
vi.mock('./lib/screenTrail', async o => ({ ...(await o()), countUse: (...a) => countUse(...a) }))

const { RecapLine } = await import('./components/station/RecapLine')

const settle = (ms = 120) => new Promise(r => setTimeout(r, ms))
const $ = sel => document.querySelector(sel)

function Where() {
  const loc = useLocation()
  return <p id="at">{loc.pathname}{loc.search}</p>
}

async function mount(props = {}) {
  await render(
    <LangProvider>
      <MemoryRouter initialEntries={['/today']}>
        <Routes>
          <Route path="/today" element={<div className="phone"><div className="tdy__foot"><RecapLine session={null} {...props} /></div></div>} />
          <Route path="/profile/recap" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </LangProvider>
  )
  await settle()
}

beforeEach(() => {
  document.body.innerHTML = ''
  calls.length = 0
  apiJson.mockClear()
  refreshSummary.mockClear()
  countUse.mockClear()
  summary = { recapOffer: { period: 'week', back: 1, start: '2026-11-23' } }
  try { localStorage.setItem('lang', 'en') } catch { /* private mode */ }
})
afterEach(() => {
  try { localStorage.removeItem('lang') } catch { /* private mode */ }
})

describe("the recap's stub on Today at 390×844", () => {
  it('says nothing, and asks nothing, when the profile names no period', async () => {
    summary = { recapOffer: null }
    await mount()
    expect($('.tdy-recap')).toBeNull()
    expect(calls).toEqual([])
  })

  it('waits while a finish plays on the gate', async () => {
    await mount({ hold: true })
    expect($('.tdy-recap')).toBeNull()
  })

  it('shows the week at a glance, whole within the row', async () => {
    await mount()
    expect(calls[0].path).toBe('/api/recap?period=week&back=1')
    expect($('.tdy-recap__level').textContent).toBe('N4')
    expect($('.tdy-recap__cap').textContent).toBe('Your week · 59 → 62%')
    expect($('.tdy-recap__gains').textContent.replace(/\s+/g, ' ').trim()).toBe('+42 words +18 kanji +3')
    const ring = $('.tdy-recap__ring')
    expect(ring.style.getPropertyValue('--rcp-before')).toBe('59%')
    expect(ring.style.getPropertyValue('--rcp-after')).toBe('62%')
    expect($('.tdy-recap__open').getAttribute('aria-label')).toMatch(/42 new words, 18 new kanji, 3 new grammar points/)
    const row = $('.tdy-recap').getBoundingClientRect()
    const gains = $('.tdy-recap__gains')
    expect(row.right).toBeLessThanOrEqual(window.innerWidth)
    expect(gains.scrollWidth).toBeLessThanOrEqual(gains.clientWidth + 1)
  })

  it('keeps a big month whole: each figure with its word, nothing cut', async () => {
    const big = vi.fn(async () => ({
      period: 'month', back: 1, start: '2026-11-01', end: '2026-11-30',
      level: 'N1', nextLevel: null, before: 0, after: 100, dayOnTsuji: 12345,
      kinds: [
        { kind: 'vocab', gain: 12345, before: 0, after: 100 },
        { kind: 'kanji', gain: 9876, before: 0, after: 100 },
        { kind: 'grammar', gain: 1234, before: 0, after: 100 },
      ],
      days: [],
    }))
    apiJson.mockImplementationOnce(big)
    summary = { recapOffer: { period: 'month', back: 1, start: '2026-11-01' } }
    await mount()
    const row = $('.tdy-recap').getBoundingClientRect()
    const gains = [...document.querySelectorAll('.tdy-recap__gain')]
    expect(gains.map(g => g.textContent.replace(/\s+/g, ' ').trim())).toEqual(['+12,345 words', '+9,876 kanji', '+1,234'])
    for (const g of gains) {
      const r = g.getBoundingClientRect()
      expect(r.left).toBeGreaterThanOrEqual(row.left)
      expect(r.right).toBeLessThanOrEqual(row.right)
      expect(g.scrollWidth).toBeLessThanOrEqual(g.clientWidth + 1)
    }
    expect($('.tdy-recap__cap').textContent).toBe('Your month · 0 → 100%')
    expect(row.right).toBeLessThanOrEqual(window.innerWidth)
  })

  it('opens the recap on that period, and the period is seen', async () => {
    await mount()
    $('.tdy-recap__open').click()
    await settle()
    expect($('#at').textContent).toBe('/profile/recap?period=week&back=1')
    const seen = calls.find(c => c.path === '/api/recap/seen')
    expect(JSON.parse(seen.init.body)).toEqual({ period: 'week', start: '2026-11-23' })
    expect(countUse).toHaveBeenCalledWith('recap', 'open')
    expect(refreshSummary).toHaveBeenCalled()
  })

  it('closes for good with its ✕, seen and opening nothing', async () => {
    await mount()
    $('.tdy-recap .tdy-cb__hide').click()
    await settle()
    expect($('.tdy-recap')).toBeNull()
    expect($('#at')).toBeNull()
    expect(calls.some(c => c.path === '/api/recap/seen')).toBe(true)
    expect(countUse).toHaveBeenCalledWith('recap', 'hide')
  })
})
