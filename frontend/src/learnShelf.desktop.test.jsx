import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { LangProvider } from './LangContext'
import './index.css'

// ── 棚 — the decks and the library, under the lines (plans 132, 370) ──
// The Learn gate on the desk ends on one quiet line: the learner's decks,
// each a door with what it is due, and the library. They were two panels as
// tall as the lines, nearly empty for most. The screen over it is
// gates.desktop; the library's own page is shelf.desktop.

const SHELF = [
  { id: 11, name: 'Verbes du quotidien', type: 'vocab', card_count: 48, role: 'owner', visibility: 'private' },
  { id: 12, name: 'Kanji de la cuisine', type: 'kanji', card_count: 32, role: 'owner', visibility: 'public' },
]
let decks = SHELF
const apiJson = vi.fn()
vi.mock('./lib/api', () => ({
  api: p => p,
  apiFetch: vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) })),
  apiJson: (...a) => apiJson(...a),
  apiJsonWithTimeout: vi.fn(async () => ({})),
  apiUpload: vi.fn(),
  ApiError: class extends Error {},
}))
vi.mock('./lib/audio', async o => ({ ...(await o()), playUi: vi.fn(), playAnnouncement: vi.fn(), playClick: vi.fn() }))
vi.mock('./lib/track', () => ({ track: vi.fn() }))
vi.mock('./stores/boarding', () => ({ board: commit => commit() }))
vi.mock('./stores/today', () => ({
  useTodaySummary: () => ({ data: { total: 5, by_source: { personal: 5 }, lanes: [{ kind: 'personal', deck_id: 11, due: 5 }] }, failed: false }),
  refreshToday: vi.fn(), seedTodaySummary: vi.fn(),
}))
vi.mock('./stores/profileSummary', async o => ({ ...(await o()), useProfileSummary: () => ({ jlptLevel: 'N5' }) }))
vi.mock('./hooks/useGuide', () => ({ useGuide: () => ({ open: false, onEnd() {} }) }))
globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })

beforeEach(() => {
  decks = SHELF
  apiJson.mockReset()
  apiJson.mockImplementation(async url => (String(url) === '/api/decks' ? { decks } : {}))
})

const { default: LearnScreen } = await import('./screens/LearnScreen')

const settle = (ms = 400) => new Promise(r => setTimeout(r, ms))
const $ = s => document.querySelector(s)
const $$ = s => [...document.querySelectorAll(s)]
const seen = { path: null, state: null }
function Probe() {
  const { pathname, search, state } = useLocation()
  seen.path = pathname + search
  seen.state = state
  return null
}
function mount() {
  return render(
    <LangProvider>
      <MemoryRouter initialEntries={['/learn']}>
        <div className="phone phone--desk">
          <div className="phone__content"><LearnScreen session={{}} /></div>
        </div>
        <Probe />
      </MemoryRouter>
    </LangProvider>
  )
}
const mine = () => $('[data-guide="learn.shelf"]')

describe('the decks, on the line under the lines', () => {
  it('names each deck as a door, what is due first', async () => {
    decks = [SHELF[1], SHELF[0]]
    await mount()
    await settle()
    const doors = $$('.lrn-deck')
    expect(doors.map(d => d.querySelector('.lrn-deck__name').textContent)).toEqual(['Verbes du quotidien', 'Kanji de la cuisine'])
    expect(doors[0].getAttribute('href')).toBe('/learn/decks/11')
    expect(doors[0].querySelector('.lrn-deck__due b').textContent).toBe('5')
    expect(doors[1].querySelector('.lrn-deck__due')).toBeNull()
    expect(mine().querySelector('h2 a').getAttribute('href')).toBe('/learn/decks')
  })

  it('names three and leads to the rest', async () => {
    decks = [...SHELF, { ...SHELF[0], id: 13, name: 'Trains' }, { ...SHELF[0], id: 14, name: 'Fruits' }]
    await mount()
    await settle()
    expect($$('.lrn-deck')).toHaveLength(3)
    const all = mine().querySelector('.gate-link')
    expect(all.getAttribute('href')).toBe('/learn/decks')
    expect(all.textContent).toMatch(/4/)
  })

  it('offers a first deck to a learner with none', async () => {
    decks = []
    await mount()
    await settle()
    expect(mine().querySelector('.lrn-decks__say').textContent.length).toBeGreaterThan(0)
    mine().querySelector('button.gate-link').click()
    await settle(100)
    expect(seen.path).toBe('/learn/decks')
    expect(seen.state).toEqual({ create: true })
  })

  it('leads to the library beside them', async () => {
    await mount()
    await settle()
    $('[data-guide="learn.library"] .gate-link').click()
    await settle(100)
    expect(seen.path).toBe('/learn/decks/library')
  })
})

// 検索 (plan 370): a word looked up from the gate's head. The query goes in
// the router's state and never in the address, which the trail reads.
describe('the dictionary asked from the head', () => {
  it('opens the dictionary on the word, and keeps it out of the address', async () => {
    await mount()
    await settle()
    const field = $('.desk-find input[type="search"]')
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    set.call(field, ' métro ')
    field.dispatchEvent(new Event('input', { bubbles: true }))
    await settle(100)
    field.form.requestSubmit()
    await settle(100)
    expect(seen.path).toBe('/dictionary')
    expect(seen.state).toEqual({ focusSearch: true, query: 'métro' })
  })
})
