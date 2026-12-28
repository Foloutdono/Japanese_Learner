import { describe, it, expect, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import { LangProvider } from './LangContext'
import './index.css'

// ── 机 — the desk's header and its one key (plan 114) ────────────
// A phone screen's ‹ way out is a pill in its bar's corner, because a
// phone has no other way up. The desk has the rail, which already opens
// every gate and every place: a way out to one of those is not drawn, and
// any other is a chevron before the page's name (plan 370: the rail went
// slim, so the page says itself, in the serif, with the gate's other
// stations at the head's far end). And "/" is the dictionary's search from
// anywhere the rail is. The phone's side is deskfree.phone.

vi.mock('./lib/api', () => ({
  api: p => p,
  apiFetch: vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) })),
  apiJson: vi.fn(async () => ({})),
  apiJsonWithTimeout: vi.fn(),
  apiUpload: vi.fn(),
  ApiError: class extends Error {},
}))
vi.mock('./stores/profileSummary', async o => ({ ...(await o()),
  useProfileSummary: () => ({ level: 12, xp: 1200, xpPrevLevel: 1000, xpForNext: 1500, username: 'Aiko', streak: 3 }),
  useProfileSummaryState: () => ({ summary: null, failed: false }),
}))
vi.mock('./stores/journey', () => ({
  useJourneyStatus: () => ({ data: null, failed: false }),
  refreshJourney: vi.fn(), seedJourneyStatus: vi.fn(), openStatus: vi.fn(),
}))
vi.mock('./stores/today', () => ({
  useTodaySummary: () => ({ data: { total: 0, by_source: {}, lanes: [], next_due: null }, failed: false }),
  refreshToday: vi.fn(), seedTodaySummary: vi.fn(),
}))
vi.mock('./lib/audio', async o => ({ ...(await o()), playClick: vi.fn() }))
globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })

const { Bar, Leave } = await import('./components/chrome/Bar')
const { DeskRail } = await import('./components/chrome/DeskRail')

const settle = (ms = 60) => new Promise(r => setTimeout(r, ms))
const $ = s => document.querySelector(s)
const where = { path: null, state: null }
function Probe() {
  const loc = useLocation()
  where.path = loc.pathname
  where.state = loc.state
  return null
}

function mountBar(aside, path = '/learn/kanji/tier/1') {
  return render(
    <LangProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="*" element={<><Bar code="KJ" title="Kanji" sub="1–200" aside={aside} /><Probe /></>} />
        </Routes>
      </MemoryRouter>
    </LangProvider>
  )
}

describe('the way up', () => {
  it('draws no second door to a place the rail opens', async () => {
    for (const to of ['/learn', '/profile', '/profile/stats', '/dictionary/analyzer']) {
      const screen = await mountBar(<Leave to={to}>Back</Leave>)
      await settle()
      expect($('.stage__leave'), to).toBeNull()
      expect($('.desk-crumb'), to).toBeNull()
      await screen.unmount()
    }
  })

  it('turns any other way out into a chevron before the name', async () => {
    await mountBar(<Leave to="/learn/kanji/tiers">Paliers</Leave>)
    await settle()
    const crumb = $('.desk-head > nav.desk-crumb')
    expect(crumb).not.toBeNull()
    expect(crumb.nextElementSibling).toBe($('h1.desk-head__name'))
    expect(crumb.getAttribute('aria-label')).toBeTruthy()
    // A place, so a link (plan 123): it opens in a new tab too. Where it
    // leads is said to a screen reader and under the pointer.
    const up = crumb.querySelector('a.desk-crumb__up')
    expect(up.textContent).toBe('Paliers')
    expect(up.querySelector('.sr-only').textContent).toBe('Paliers')
    expect(up.title).toBe('Paliers')
    expect(up.getAttribute('href')).toBe('/learn/kanji/tiers')
    // No pill, and it stands on the name's line.
    expect(getComputedStyle(up).borderTopWidth).toBe('0px')
    const mid = el => { const b = el.getBoundingClientRect(); return (b.top + b.bottom) / 2 }
    expect(Math.abs(mid(up) - mid($('.desk-head__name')))).toBeLessThan(4)

    up.click()
    await settle()
    expect(where.path).toBe('/learn/kanji/tiers')
  })

  it('keeps a way out that is a state', async () => {
    const onClick = vi.fn()
    await mountBar(<Leave onClick={onClick}>Niveaux</Leave>)
    await settle()
    $('.desk-crumb__up').click()
    expect(onClick).toHaveBeenCalledOnce()
  })

  it('leaves an aside that is not a way out at the head\'s far end', async () => {
    await mountBar(<button type="button" className="probe-new">+ New</button>)
    await settle()
    expect($('.desk-head__end .probe-new')).not.toBeNull()
    expect($('.desk-crumb')).toBeNull()
  })
})

// Plan 370: the slim rail says which gate, so the page says itself.
describe('the head', () => {
  it('prints the name in the serif and what it is about beside it, with no roundel and no stripe', async () => {
    await mountBar(undefined)
    await settle()
    expect($('.bar__roundel')).toBeNull()
    expect($('.bar__stripe')).toBeNull()
    const h1 = $('h1')
    expect(h1.textContent).toBe('Kanji')
    expect(h1.classList.contains('sr-only')).toBe(false)
    expect(getComputedStyle(h1).fontFamily).toContain('Serif')
    const note = $('.desk-head__note')
    expect(note.textContent).toBe('1–200')
    expect(note.getBoundingClientRect().left).toBeGreaterThan(h1.getBoundingClientRect().right)
  })

  it('names the gate\'s other stations as words, the open one lit', async () => {
    await mountBar(undefined)
    await settle()
    const ways = [...document.querySelectorAll('.desk-stations .desk-way-to')]
    expect(ways.map(a => a.getAttribute('href'))).toEqual(['/learn/kana', '/learn/vocab', '/learn/kanji', '/learn/grammar'])
    expect($('.desk-stations').getAttribute('aria-label')).toBeTruthy()
    // Under a station, it is where the page is; on it, it is the page.
    expect(ways.map(a => a.getAttribute('aria-current'))).toEqual([null, null, 'true', null])
    ways[1].click()
    await settle()
    expect(where.path).toBe('/learn/vocab')
    expect(document.querySelectorAll('.desk-stations .desk-way-to')[1].getAttribute('aria-current')).toBe('page')
  })

  it('names none where the gate has more than a line of them, or on a place of the rail\'s', async () => {
    for (const path of ['/practice/reading', '/profile/stats', '/learn/decks']) {
      const screen = await mountBar(undefined, path)
      await settle()
      expect($('.desk-stations'), path).toBeNull()
      await screen.unmount()
    }
  })
})

describe('the search key', () => {
  function mountRail(path) {
    return render(
      <LangProvider>
        <MemoryRouter initialEntries={[path]}>
          <DeskRail />
          <Routes><Route path="*" element={<><Probe /><input className="probe-field" aria-label="field" /></>} /></Routes>
        </MemoryRouter>
      </LangProvider>
    )
  }
  const slash = target => (target ?? window).dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true }))

  it('is the Dictionary gate\'s, said to a screen reader', async () => {
    await mountRail('/learn')
    await settle()
    expect($('[data-tab="dictionary"]').getAttribute('aria-keyshortcuts')).toBe('/')
  })

  // Learn's head and Practice's hold the search (HeadSearch): there the key
  // puts the hand in it.
  it('goes to the head\'s own field where the page has one', async () => {
    await mountRail('/learn')
    await settle()
    const box = document.createElement('div')
    box.className = 'desk-find'
    box.innerHTML = '<input aria-label="find">'
    document.body.append(box)
    slash()
    await settle()
    expect(document.activeElement).toBe(box.firstChild)
    expect(where.path).toBe('/learn')
    box.remove()
  })

  it('opens the dictionary with its field asked for, from anywhere the rail is', async () => {
    await mountRail('/learn/vocab/N5')
    await settle()
    slash()
    await settle()
    expect(where.path).toBe('/dictionary')
    expect(where.state).toEqual({ focusSearch: true })
  })

  it('types a slash in a field, and does nothing under a dialog', async () => {
    await mountRail('/learn')
    await settle()
    slash($('.probe-field'))
    await settle()
    expect(where.path).toBe('/learn')

    const dialog = document.createElement('div')
    dialog.setAttribute('aria-modal', 'true')
    document.body.append(dialog)
    slash()
    await settle()
    expect(where.path).toBe('/learn')
    dialog.remove()
  })
})
