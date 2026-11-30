import { describe, it, expect, vi, beforeEach } from 'vitest'
import { useSyncExternalStore } from 'react'
import { render } from 'vitest-browser-react'
import { userEvent } from 'vitest/browser'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { LangProvider } from '../../LangContext'
import '../../index.css'

// ── 増発 — the rush notice and its sheet (plan 342) ───────────────
// The day a catch-up ends, the new cards it paused stand on the gate as
// a notice, the comeback's sequel in its shape: how many words were
// missed and the way to the sheet. The sheet offers a figure a day on
// top of the pace (half of it, the pace, twice it; the pace lit), each
// priced by the server, and draws what it does: the goal's date without
// it and with it, and the fortnight's bars at one scale. The answer is
// posted and the gate redrawn, the notice gone with the offer; "Not
// now" gives the notice back; its ✕ hides it for the day.

const todayRef = { current: null }
const watchers = new Set()
function setToday(next) {
  todayRef.current = next
  watchers.forEach(fn => fn())
}
const refreshToday = vi.fn(async () => {})
vi.mock('../../stores/today', () => ({
  useTodaySummary: () => ({
    data: useSyncExternalStore(fn => { watchers.add(fn); return () => watchers.delete(fn) }, () => todayRef.current),
    failed: false,
  }),
  refreshToday: (...a) => refreshToday(...a),
  refetchToday: vi.fn(() => Promise.resolve()),
  seedTodaySummary: vi.fn(),
}))
vi.mock('../../stores/profileSummary', async (o) => ({ ...(await o()),
  useProfileSummary: () => ({ username: 'Aiko', week: [], streak: 3, level: 12 }),
  refreshSummary: vi.fn(async () => {}),
}))
const apiJson = vi.fn(async () => ({}))
vi.mock('../../lib/api', async (o) => ({ ...(await o()), apiJson: (...a) => apiJson(...a) }))
vi.mock('../../lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'tok', user: { id: 'u1' } } } }) } },
}))
const track = vi.fn()
vi.mock('../../lib/track', () => ({ track: (...a) => track(...a), flush: vi.fn() }))
const countUse = vi.fn()
vi.mock('../../lib/screenTrail', async (o) => ({ ...(await o()), countUse: (...a) => countUse(...a) }))
vi.mock('../../stores/credits', async (o) => ({
  ...(await o()),
  useCredits: () => ({ balance: 30, cap: 50, dailyRefill: 30, nextCreditAt: null, plan: 'free', unlimited: false, enforced: false }),
}))
vi.mock('../../stores/departure', () => ({ beginDeparture: vi.fn(), useDeparture: () => null }))
vi.mock('../../stores/journey', async (o) => ({ ...(await o()),
  useJourneyStatus: () => ({ data: STATUS }),
}))
vi.mock('../../lib/audio', async (o) => ({ ...(await o()), playAnnouncement: vi.fn() }))
globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })

const { default: TodayScreen } = await import('../../screens/TodayScreen')
const { resetRush } = await import('../../stores/rush')
const { utcToday } = await import('../../domain/dayClear')

const settle = (ms = 80) => new Promise(r => setTimeout(r, ms))
const $ = sel => document.querySelector(sel)
const $$ = sel => [...document.querySelectorAll(sel)]

// The server's pricing (core/rush.price) for 140 missed at ten a day:
// each choice's new cards and the reviews the scheduler gives them.
function priced(perDay, missed = 140) {
  const fresh = []
  let left = missed
  for (let k = 0; k < 14; k++) { const n = Math.min(perDay, left); fresh.push(n); left -= n }
  const reviews = fresh.map((_, k) => [1, 3, 7].reduce((s, o) => s + (k - o >= 0 ? fresh[k - o] : 0), 0))
  return { per_day: perDay, days: Math.ceil(missed / perDay), new: fresh, reviews }
}
const OFFER = {
  missed: 140, pace: 10, default_per_day: 10,
  base: Array(14).fill(55),
  choices: [priced(5), priced(10), priced(20)],
}
// Eight hundred items to N4 at ten a day: eighty days, sixty-six once
// the hundred and forty come sooner.
function STATUS_OF() {
  return { goalLevel: 'N4', itemsTotal: 1000, itemsDone: 200, plannedPerDay: 10 }
}
let STATUS = STATUS_OF()

function today(over = {}) {
  return {
    total: 12, fare: 12, seconds_per_review: 10,
    lanes: [{ id: 's~vocab~N5~vocab.flashcard.f2b', kind: 'section', source: 'vocab', deck: 'N5', mode: 'vocab.flashcard.f2b', due: 2, new: 10 }],
    by_source: { vocab: 12 }, next_due: null, pace: null, basics: null,
    day_clear: { done: false, preview: { streak: 4, bonus: 45, jackpot: 0, milestone: null } },
    rest: { held: 0, unseen: [], streak: 3, next_at: 7 },
    review: { cap: null, held: 0, catchup: null, away: null, comeback: null, rush: { offer: OFFER, running: null } },
    ...over,
  }
}

function mount() {
  return render(
    <LangProvider>
      <MemoryRouter initialEntries={['/today']}>
        <Routes>
          <Route path="/today" element={<TodayScreen session={{ access_token: 'tok' }} />} />
        </Routes>
      </MemoryRouter>
    </LangProvider>
  )
}

async function openSheet() {
  await userEvent.click($('[data-action="rush-open"]'))
  await settle()
}

const peakText = () => $('.rush-proj__peak b').textContent

describe('the rush notice', () => {
  beforeEach(() => {
    apiJson.mockClear()
    refreshToday.mockReset()
    track.mockClear()
    countUse.mockClear()
    resetRush()
    STATUS = STATUS_OF()
    todayRef.current = today()
  })

  it('stands on the gate, never a sheet over it, and counts the offer once a visit', async () => {
    const view = await mount()
    await settle()
    expect($('[role="dialog"]')).toBeNull()
    const line = $('.tdy-rush')
    expect(line).not.toBeNull()
    expect(line.querySelector('.tdy-door__what').textContent).toBe('140 nouveaux mots en retard')
    expect(line.querySelector('.tdy-door__go').textContent).toBe('Rattraper')
    expect(track).toHaveBeenCalledWith('rush_offer', { missed: 140 })
    await view.unmount()
    await mount()
    await settle()
    expect(track.mock.calls.filter(c => c[0] === 'rush_offer')).toHaveLength(1)
  })

  it('opens on half the pace, the pace and twice it, the pace lit, each priced by the server', async () => {
    await mount()
    await settle()
    await openSheet()
    expect(countUse).toHaveBeenCalledWith('rush', 'open')
    expect($$('.rush-sheet .svc').map(b => b.dataset.perDay)).toEqual(['5', '10', '20'])
    expect($('.rush-sheet .svc--on').dataset.perDay).toBe('10')
    expect($$('.rush-sheet .svc__jp').map(n => n.textContent)).toEqual(['Doucement', 'Le double', 'Au galop'])
    expect($('.rush-sheet .svc--on').textContent).toContain('en 14 jours')
    expect($('[data-action="rush-go"]').textContent).toBe('Ajouter 10 par jour')
  })

  it('draws the goal sooner and the fortnight, at one scale for every choice', async () => {
    await mount()
    await settle()
    await openSheet()
    expect($('.rush-proj__at--with .rush-proj__sooner').textContent).toBe('14 jours plus tôt')
    expect($$('.rush-proj__cap').map(c => c.textContent)).toEqual(['N4 · sans rattraper', 'N4 · en rattrapant'])
    expect($$('.rush-proj__day')).toHaveLength(14)
    const base = $('.rush-proj__base').style.height
    const at10 = peakText()
    await userEvent.click($('.rush-sheet [data-per-day="20"]'))
    // The busiest day grows; the day's own bar keeps its height.
    expect(peakText()).not.toBe(at10)
    expect(parseInt(peakText(), 10)).toBeGreaterThan(parseInt(at10, 10))
    expect($('.rush-proj__base').style.height).toBe(base)
  })

  it('draws no arrival without a goal', async () => {
    STATUS = { ...STATUS_OF(), goalLevel: null }
    await mount()
    await settle()
    await openSheet()
    expect($('.rush-proj__arrive')).toBeNull()
    expect($('.rush-proj__chart')).not.toBeNull()
  })

  it('posts the figure picked, then redraws the gate without the notice', async () => {
    refreshToday.mockImplementation(async () => {
      setToday(today({ review: { cap: null, held: 0, catchup: null, away: null, comeback: null,
        rush: { offer: null, running: { per_day: 5, left: 140, total: 140 } } } }))
    })
    await mount()
    await settle()
    await openSheet()
    await userEvent.click($('.rush-sheet [data-per-day="5"]'))
    await userEvent.click($('[data-action="rush-go"]'))
    await settle()
    expect(apiJson).toHaveBeenCalledWith('/api/review-plan/rush', expect.anything(),
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ perDay: 5 }) }))
    expect(refreshToday).toHaveBeenCalled()
    expect($('.rush-sheet')).toBeNull()
    expect($('.tdy-rush')).toBeNull()
  })

  it('"not now" gives the notice back and posts nothing', async () => {
    await mount()
    await settle()
    await openSheet()
    await userEvent.click($('[data-action="rush-later"]'))
    await settle()
    expect($('.rush-sheet')).toBeNull()
    expect($('.tdy-rush')).not.toBeNull()
    expect(apiJson).not.toHaveBeenCalledWith('/api/review-plan/rush', expect.anything(), expect.anything())
  })

  it('closed with its ✕, stays away for the rest of the day', async () => {
    const view = await mount()
    await settle()
    await userEvent.click($('[data-action="rush-hide"]'))
    await settle()
    expect($('.tdy-rush')).toBeNull()
    expect(countUse).toHaveBeenCalledWith('rush', 'hide')
    expect(localStorage.getItem('tsuji.rushHidden')).toBe(utcToday())
    await view.unmount()
    await mount()
    await settle()
    expect($('.tdy-rush')).toBeNull()
  })
})
