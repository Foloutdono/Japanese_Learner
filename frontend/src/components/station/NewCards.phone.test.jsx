import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { LangProvider } from '../../LangContext'
import { appFonts } from '../../testing/appFonts'
import '../../index.css'

// ── 手札 — the day's new cards at the thumb (plan 362) ───────────
// The owner's pick, the hand of cards, lit: at the print's free corner
// the day's new cards, in the day until a tap leaves them out of it. The
// real gate and the real store over a small server, so what is held here
// is what the learner sees: the count that moves, the corner that never
// touches the dial, the same choice in the services, and the way back to
// them once the reviews are done.

const lane = (source, mode, due, fresh = 0, main = true) => ({
  id: `s~${source}~N4~${mode}`, kind: 'section', source, deck: 'N4', mode, due, new: fresh, main, free: false, freeCards: 0,
})
const DAY = [
  lane('vocab', 'vocab.flashcard.f2b', 27, 5),
  lane('kanji', 'kanji.flashcard.f2b', 13, 3),
  lane('grammar', 'grammar.ladder', 8, 2),
  lane('kanji', 'kanji.write_kanji', 6, 0, false),
]
const count = ls => ls.reduce((n, l) => n + l.due + l.new, 0)
const server = vi.hoisted(() => ({ taken: true, choice: true, reviewed: false, cleared: false, told: [], asked: 0 }))
const answer = () => {
  const lanes = DAY.map(l => ({ ...l, due: server.reviewed && l.main ? 0 : l.due, new: server.taken ? l.new : 0 }))
    .filter(l => l.due + l.new > 0)
  const left = count(lanes.filter(l => l.main))
  return {
    lanes, total: count(lanes), main_total: left, by_source: {}, next_due: null, seconds_per_review: 11,
    pace: { target: 10, newToday: 0, remaining: 10 },
    new_cards: server.choice
      ? { count: 10, taken: server.taken, lanes: DAY.filter(l => l.new).map(l => ({ id: l.id, kind: l.kind, source: l.source, deck: l.deck, mode: l.mode, main: l.main, new: l.new })) }
      : null,
    ...(left ? {} : { reviewed: { total: 48, by_line: { vocab: 27, kanji: 13, grammar: 8 } }, tomorrow: { cards: 51, minutes: 9 }, }),
    day_clear: { done: server.cleared, preview: {} },
  }
}
const reply = (path, _session, opts) => {
  if (path === '/api/today/new') { server.taken = JSON.parse(opts.body).taken; server.told.push(server.taken); return { taken: server.taken } }
  if (path === '/api/today/clear') {
    const left = answer().main_total
    server.asked += 1
    server.cleared = left === 0
    return { cleared: left === 0, left, streak: 4, bonus: 25 }
  }
  return path === '/api/today' ? answer() : {}
}
vi.mock('../../lib/api', () => ({
  api: p => p,
  apiFetch: vi.fn(async (...a) => ({ ok: true, status: 200, json: async () => reply(...a) })),
  apiJson: vi.fn(async (...a) => reply(...a)),
  apiJsonWithTimeout: vi.fn(async (...a) => reply(...a)), apiUpload: vi.fn(),
  ApiError: class extends Error {},
}))
vi.mock('../../lib/supabase', () => ({
  supabase: { auth: {
    getSession: async () => ({ data: { session: { access_token: 'tok' } } }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
  } },
}))
vi.mock('../../lib/audio', async o => ({ ...(await o()), playUi: vi.fn(), playClick: vi.fn(), playFlip: vi.fn(), playAnnouncement: vi.fn() }))
vi.mock('../../lib/track', async o => ({ ...(await o()), track: vi.fn(), flush: vi.fn() }))
const begin = vi.hoisted(() => vi.fn())
vi.mock('../../stores/departure', () => ({ beginDeparture: begin, useDeparture: () => null }))
vi.mock('../../stores/credits', async o => ({ ...(await o()),
  useCredits: () => ({ balance: null, cap: 120, unlimited: true, enforced: false }),
}))
vi.mock('../../stores/profileSummary', async o => ({ ...(await o()),
  useProfileSummary: () => ({ level: 12, jlptLevel: 'N4', streak: 3, week: [], guided: { today: true } }),
  useProfileSummaryState: () => ({ summary: null, failed: false }),
  refreshSummary: vi.fn(async () => {}),
}))
vi.mock('../../stores/agenda', () => ({ useAgenda: () => ({ blocks: [], failed: false }), saveAgenda: vi.fn() }))

const { Shell } = await import('../chrome/Shell')
const { default: TodayScreen } = await import('../../screens/TodayScreen')
const { forgetToday } = await import('../../stores/today')
const { resetDayClear } = await import('../../stores/dayClear')

const settle = (ms = 300) => new Promise(r => setTimeout(r, ms))
const $ = s => document.querySelector(s)
const text = el => el.textContent.replace(/\s+/g, ' ').trim()
const due = () => Number($('.tdy-dial__count').textContent)
const hand = () => $('.tdy-hand')

// In the app's own frame: without it the print has no height to fill, and
// its dial is drawn at a third of its size, beside the hand.
async function mount(lang = 'fr', entry = '/today') {
  localStorage.setItem('lang', lang)
  const screen = await render(
    <LangProvider>
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route element={<Shell />}>
            <Route path="/today" element={<TodayScreen session={{}} />} />
            <Route path="/today/clear" element={<TodayScreen session={{}} />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </LangProvider>
  )
  await vi.waitFor(() => expect($('.tdy-hero')).not.toBeNull())
  await settle()
  return screen
}

beforeEach(async () => {
  Object.assign(server, { taken: true, choice: true, reviewed: false, cleared: false, told: [], asked: 0 })
  begin.mockClear()
  localStorage.clear()
  document.documentElement.removeAttribute('data-skin')
  forgetToday()
  resetDayClear()
  await page.viewport(390, 844)
})

describe('the hand of new cards on a phone', () => {
  it('stands lit over a day with them in it, and a tap leaves them out, a tap takes them back', async () => {
    await mount()
    expect(hand().getAttribute('aria-pressed')).toBe('true')
    expect(hand().getAttribute('aria-label').replace(/\s+/g, ' ')).toBe('Nouvelles cartes du jour : 10')
    expect(due()).toBe(58)
    hand().click()
    // The gate moves on the tap, before any answer.
    await settle(20)
    expect(hand().getAttribute('aria-pressed')).toBe('false')
    expect(text(hand())).toBe('+10nouvelles')
    expect(due()).toBe(48)
    await settle()
    expect([due(), server.told]).toEqual([48, [false]])
    hand().click()
    await settle()
    expect([due(), server.told]).toEqual([58, [false, true]])
    expect(hand().getAttribute('aria-pressed')).toBe('true')
  })

  it('is not there on a day with no choice to make', async () => {
    server.choice = false
    await mount()
    expect(hand()).toBeNull()
    $('.tdy-door').click()
    await settle()
    expect(document.querySelectorAll('.tdy-sheet .tdy-seg')).toHaveLength(2)
  })

  // The words are measured in the app's own faces: the lane has none.
  it.each([['station', 390, 844], ['station', 360, 725], ['station', 320, 640], ['dream', 390, 844], ['dream', 360, 725], ['dream', 320, 640]])(
    'is a thumb\'s, keeps its words on its card and off the dial, in %s at %i px', async (skin, width, height) => {
      await page.viewport(width, height)
      if (skin === 'dream') document.documentElement.setAttribute('data-skin', 'dream')
      const drop = await appFonts()
      try {
        const screen = await mount('fr')
        const box = hand().getBoundingClientRect()
        expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
        expect(box.left).toBeGreaterThanOrEqual(0)
        // Its figure and its word on the front card, whichever way it leans.
        const card = $('.tdy-hand__card--a')
        card.style.rotate = '0deg'
        for (const el of card.children) expect(el.offsetWidth, el.className).toBeLessThanOrEqual(card.clientWidth - 4)
        card.style.rotate = ''
        // Clear of the date's slip and well clear of the count itself: the
        // middle of the dial answers to the dial, drawn at its own size.
        const dial = $('.tdy-dial__gate').getBoundingClientRect()
        expect(dial.width).toBeGreaterThan(width / 2)
        expect(Math.abs(dial.left + dial.width / 2 - width / 2)).toBeLessThan(8)
        expect(box.right).toBeLessThan($('.tpr-title').getBoundingClientRect().left)
        expect($('.tdy-dial__count').getBoundingClientRect().left - box.right).toBeGreaterThan(24)
        // What a finger lands on there is the hand, though the print's
        // words let a tap through to it.
        expect(hand().contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2))).toBe(true)
        await screen.unmount()
      } finally { drop?.() }
    })

  it('has its switch in the services, first, each side with what it rides', async () => {
    await mount()
    $('.tdy-door').click()
    await settle()
    const seg = () => $('.tdy-sheet .tdy-seg')
    const sides = () => [...seg().querySelectorAll('[role="radio"]')]
    expect(sides().map(text)).toEqual(['Avec nouvelles58', 'Révisions seules48'])
    expect(sides().map(o => o.getAttribute('aria-checked'))).toEqual(['true', 'false'])
    sides()[1].click()
    await settle()
    expect(sides().map(o => o.getAttribute('aria-checked'))).toEqual(['false', 'true'])
    // The figures say what each side rides, chosen or not.
    expect(sides().map(text)).toEqual(['Avec nouvelles58', 'Révisions seules48'])
    expect([due(), server.told]).toEqual([48, [false]])
    expect(hand().getAttribute('aria-pressed')).toBe('false')
  })

  it('a day done without them opens its board on the way to them, the corner bare', async () => {
    Object.assign(server, { taken: false, reviewed: true, cleared: true })
    await mount()
    expect(hand()).toBeNull()
    const rows = [...document.querySelectorAll('.tdy-board .tdy-next')]
    expect(text(rows[0])).toBe('Nouvelles10cartesApprendre')
    rows[0].click()
    await settle(50)
    expect(server.told).toEqual([true])
    expect(begin.mock.calls[0][0].path).toBe('/today/run?lanes=' + encodeURIComponent(DAY.slice(0, 3).map(l => l.id).join(',')))
  })
  // Every review done and the run left at its new cards: leaving them out
  // is what is missing, so the day is cleared there and then.
  it('left out once the reviews are done, the day is cleared', async () => {
    Object.assign(server, { reviewed: true })
    await mount('fr', { pathname: '/today/clear', state: { run: { at: 1, cleared: 48, xp: 200, minutes: 9, cards: [] } } })
    await vi.waitFor(() => expect(hand()).not.toBeNull(), { timeout: 6000 })
    expect([server.asked, server.cleared]).toEqual([1, false])
    hand().click()
    await vi.waitFor(() => expect(server.cleared).toBe(true), { timeout: 3000 })
    expect([server.asked, server.told]).toEqual([2, [false]])
    await vi.waitFor(() => expect($('[data-action="new-cards-go"]')).not.toBeNull(), { timeout: 9000 })
    expect(hand()).toBeNull()
  }, 20000)
})
