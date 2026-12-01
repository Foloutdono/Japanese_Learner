import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { LangProvider } from './LangContext'
import './index.css'

// ── 週報 · 月報 — Profile › Bilan on a phone (plan 345) ───────────────
// At 390×844: the bar, the two switches and the step over the image,
// the image of the period asked for with its words for a screen reader,
// the step back through earlier periods (never past the present), a
// switch of period starting again from the present one, the gate
// sharing what is shown in the look chosen, and nothing wider than
// the phone.

vi.mock('./lib/audio', async o => ({ ...(await o()), playClick: vi.fn(), playUi: vi.fn() }))
const asked = []
const apiJson = vi.fn(async path => {
  asked.push(path)
  const q = new URL(path, 'http://x').searchParams
  const month = q.get('period') === 'month'
  return {
    period: q.get('period'), back: Number(q.get('back')),
    start: month ? '2026-11-01' : '2026-11-23', end: month ? '2026-11-30' : '2026-11-29',
    level: 'N4', nextLevel: 'N3', before: 59, after: 62, dayOnTsuji: 213,
    kinds: [
      { kind: 'vocab', gain: 42, before: 61, after: 64 },
      { kind: 'kanji', gain: 18, before: 49, after: 52 },
      { kind: 'grammar', gain: 3, before: 67, after: 71 },
    ],
    days: [{ date: month ? '2026-11-01' : '2026-11-23', cards: 4 }],
  }
})
vi.mock('./lib/api', async o => ({ ...(await o()), apiJson: (...a) => apiJson(...a) }))
const shareRecap = vi.fn(async () => 'downloaded')
const renderRecapPng = vi.fn(async () => new Blob(['png'], { type: 'image/png' }))
vi.mock('./lib/recapCard', async o => ({ ...(await o()), shareRecap: (...a) => shareRecap(...a), renderRecapPng: (...a) => renderRecapPng(...a) }))
vi.mock('./stores/profileSummary', async o => ({
  ...(await o()),
  useProfileSummaryState: () => ({ summary: { cardName: 'Tifa', username: 'tifa' }, failed: false }),
}))

const { default: RecapScreen } = await import('./screens/RecapScreen')

const settle = (ms = 120) => new Promise(r => setTimeout(r, ms))
const $ = sel => document.querySelector(sel)
const $$ = sel => [...document.querySelectorAll(sel)]

beforeEach(() => {
  document.body.innerHTML = ''
  asked.length = 0
  apiJson.mockClear()
  shareRecap.mockClear()
  renderRecapPng.mockClear()
  try { localStorage.setItem('lang', 'fr') } catch { /* private mode */ }
  try { localStorage.setItem('jp-theme', 'light') } catch { /* private mode */ }
})
afterEach(() => {
  try { localStorage.removeItem('lang'); localStorage.removeItem('jp-theme') } catch { /* private mode */ }
})

async function mount(entry = '/profile/recap') {
  await render(
    <LangProvider>
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path="/profile/recap" element={<div className="phone"><RecapScreen session={null} /></div>} />
          <Route path="/profile" element={<p id="at-profile">profile</p>} />
        </Routes>
      </MemoryRouter>
    </LangProvider>
  )
  await settle()
}

describe('the recap at 390×844', () => {
  it("draws this week's image, in the app's own look, and says what it shows", async () => {
    await mount()
    expect($('.rcp h1').textContent).toBe('Bilan')
    expect(asked).toEqual(['/api/recap?period=week&back=0'])
    expect(renderRecapPng).toHaveBeenCalledTimes(1)
    const [input] = renderRecapPng.mock.calls[0]
    expect(input).toMatchObject({ theme: 'light', name: 'Tifa', lang: 'fr' })
    const img = $('.rcp__card img')
    expect(img.alt).toMatch(/SEMAINE 48/)
    expect(img.alt).toMatch(/59 → 62/)
    expect($('.rcp__when').textContent).toMatch(/SEMAINE 48/)
  })

  it("opens on the period Today's stub names, and a bad one on this week", async () => {
    await mount('/profile/recap?period=week&back=1')
    expect(asked).toEqual(['/api/recap?period=week&back=1'])
    expect($$('.rcp__arrow')[1].disabled).toBe(false)
    document.body.innerHTML = ''
    asked.length = 0
    await mount('/profile/recap?period=year&back=-4')
    expect(asked).toEqual(['/api/recap?period=week&back=0'])
  })

  it('steps back through earlier weeks and never past this one', async () => {
    await mount()
    const [earlier, later] = $$('.rcp__arrow')
    expect(later.disabled).toBe(true)
    earlier.click()
    await settle()
    expect(asked.at(-1)).toBe('/api/recap?period=week&back=1')
    expect(later.disabled).toBe(false)
    later.click()
    await settle()
    expect(asked.at(-1)).toBe('/api/recap?period=week&back=0')
  })

  it('starts a month from the present one, and redraws in the look chosen', async () => {
    await mount()
    $$('.rcp__arrow')[0].click()
    await settle()
    const [period, theme] = $$('.rcp__controls [role="radiogroup"]')
    period.querySelectorAll('[role="radio"]')[1].click()
    await settle()
    expect(asked.at(-1)).toBe('/api/recap?period=month&back=0')
    expect($('.rcp__when').textContent).toMatch(/NOVEMBRE/)
    theme.querySelectorAll('[role="radio"]')[1].click()
    await settle()
    expect(renderRecapPng.mock.calls.at(-1)[0]).toMatchObject({ theme: 'dark', data: { period: 'month' } })
  })

  it('shares what is shown, and says where it went', async () => {
    await mount()
    $('.rcp__foot button').click()
    await settle()
    expect(shareRecap).toHaveBeenCalledTimes(1)
    const [input] = shareRecap.mock.calls[0]
    expect(input.data.period).toBe('week')
    expect(input.blob).toBeInstanceOf(Blob)
    expect($('.rcp__status').textContent).toBe('Image enregistrée.')
  })

  it('is no wider than the phone', async () => {
    await mount()
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth)
    const card = $('.rcp__card').getBoundingClientRect()
    expect(card.width).toBeLessThanOrEqual(window.innerWidth)
    expect(card.height).toBeLessThanOrEqual(window.innerHeight)
  })
})
