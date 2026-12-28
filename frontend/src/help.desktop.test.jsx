import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import { LangProvider } from './LangContext'
import './index.css'

// ── 机 — Help on the rail (the owner's ask, 2026-09-30) ─────────────
// A round key at the rail's foot, beside the mailbox's (plan 370; a pill at
// the masthead's end before the rail went slim), plays the lit gate's guide
// again on demand, whatever its stamp says: in place on the gate's own screen,
// after walking to the gate from a station behind it, and from the "?"
// key -- never from a field. The profile here has seen every guide, so
// nothing opens by itself.

const apiJson = vi.fn(async () => ({}))
vi.mock('./lib/api', () => ({
  api: p => p,
  apiFetch: vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) })),
  apiJson: (...a) => apiJson(...a),
  apiJsonWithTimeout: vi.fn(),
  apiUpload: vi.fn(),
  ApiError: class ApiError extends Error {},
}))
vi.mock('./lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: { access_token: 'tok', user: { id: 'u1' } } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    },
  },
}))
const GUIDED = { today: true, learn: true, practice: true, dictionary: true, profile: true }
vi.mock('./stores/profileSummary', async (o) => ({ ...(await o()),
  useProfileSummary: () => ({ level: 12, xp: 1200, xpPrevLevel: 1000, xpForNext: 1500, username: 'Aiko', streak: 3, guided: GUIDED }),
  useProfileSummaryState: () => ({ summary: null, failed: false }),
  refreshSummary: vi.fn(),
}))
vi.mock('./stores/journey', () => ({
  useJourneyStatus: () => ({ data: null, failed: false }),
  refreshJourney: vi.fn(),
  seedJourneyStatus: vi.fn(),
  openStatus: vi.fn(),
}))
vi.mock('./stores/credits', async (o) => ({ ...(await o()),
  useCredits: () => null,
  openBalance: vi.fn(),
}))
vi.mock('./stores/today', () => ({
  useTodaySummary: () => ({ data: { total: 0, by_source: {}, lanes: [], next_due: null }, failed: false }),
  refreshToday: vi.fn(),
  seedTodaySummary: vi.fn(),
}))
vi.mock('./lib/track', () => ({ track: vi.fn(), flush: vi.fn() }))
vi.mock('./lib/audio', async (o) => ({ ...(await o()), playClick: vi.fn() }))
globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })

const { Shell } = await import('./components/chrome/Shell')
const { Guide } = await import('./components/guide/Guide')
const { useGuide } = await import('./hooks/useGuide')
const { default: fr } = await import('./locales/fr/index.js')

const settle = (ms = 120) => new Promise(r => setTimeout(r, ms))
const help = () => document.querySelector('.desk-rail [data-action="guide"]')
const note = () => document.querySelector('.guide-callout--live')
const where = () => document.querySelector('[data-testid="where"]').textContent

// The Learn gate's screen, reduced to what its guide points at.
function LearnGate() {
  const guide = useGuide('learn', true)
  return (
    <main id="main-content">
      <div className="plate" data-guide="learn.plate" style={{ height: 120 }} />
      {guide.open && <Guide gate="learn" onEnd={guide.onEnd} />}
    </main>
  )
}

function Where() {
  return <span data-testid="where">{useLocation().pathname}</span>
}

function mount(path) {
  return render(
    <LangProvider>
      <MemoryRouter initialEntries={[path]}>
        <Where />
        <Routes>
          <Route element={<Shell />}>
            <Route path="/learn" element={<LearnGate />} />
            <Route path="/learn/vocab" element={<main id="main-content"><input aria-label="field" /></main>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </LangProvider>
  )
}

beforeEach(() => { apiJson.mockClear() })

describe('Help on the rail', () => {
  it("stands over the learner's card, naming the lit gate's tour", async () => {
    await mount('/learn')
    await settle()
    const btn = help()
    expect(btn).toBeTruthy()
    const gate = document.querySelector('[data-tab="learn"] .desk-gate__label').textContent
    expect(btn.getAttribute('aria-label')).toBe(`${fr.guideHelp} — ${fr.guideHelpTour(gate)}`)
    expect(btn.title).toBe(fr.guideHelpTour(gate))
    expect(btn.getAttribute('aria-keyshortcuts')).toBe('?')
    // A roundel, the ? the font's outline: a shape the renderer cannot
    // snap, in its middle by geometry.
    const box = btn.getBoundingClientRect()
    expect(Math.round(box.width)).toBe(Math.round(box.height))
    expect(btn.querySelector('svg path').getAttribute('d')).toBeTruthy()
    const q = btn.querySelector('svg').getBoundingClientRect()
    expect(Math.abs((q.top + q.bottom) / 2 - (box.top + box.bottom) / 2)).toBeLessThan(0.5)
    expect(Math.abs((q.left + q.right) / 2 - (box.left + box.right) / 2)).toBeLessThan(0.5)
    // One row with the mailbox's key, over the card.
    const mail = document.querySelector('.desk-aid--mail').getBoundingClientRect()
    expect(Math.round(mail.top)).toBe(Math.round(box.top))
    expect(mail.right).toBeLessThanOrEqual(box.left)
    expect(box.bottom).toBeLessThanOrEqual(document.querySelector('.desk-pass').getBoundingClientRect().top)
    // A stamped gate opens nothing by itself.
    expect(note()).toBeNull()
  })

  it("plays the gate's guide again in place, and posts no second stamp", async () => {
    await mount('/learn')
    await settle()
    help().click()
    await settle(400)
    expect(note()).toBeTruthy()
    expect(note().querySelector('.guide-callout__text').textContent).toBe(fr.guideLearnPlateDesk)
    expect(where()).toBe('/learn')
    note().querySelector('[data-action="guide-next"]').click()
    await settle()
    expect(note()).toBeNull()
    expect(apiJson).not.toHaveBeenCalled()
  })

  it('walks to the gate from a station behind it, and plays it there', async () => {
    await mount('/learn/vocab')
    await settle()
    help().click()
    await settle(400)
    expect(where()).toBe('/learn')
    expect(note()).toBeTruthy()
  })

  it('answers "?", but never from a field', async () => {
    await mount('/learn/vocab')
    await settle()
    const field = document.querySelector('input')
    field.focus()
    field.dispatchEvent(new KeyboardEvent('keydown', { key: '?', bubbles: true }))
    await settle()
    expect(where()).toBe('/learn/vocab')
    field.blur()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '?', bubbles: true }))
    await settle(400)
    expect(where()).toBe('/learn')
    expect(note()).toBeTruthy()
  })
})
