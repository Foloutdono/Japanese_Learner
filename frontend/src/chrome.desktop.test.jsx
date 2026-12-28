import { describe, it, expect, vi, afterEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { LangProvider } from './LangContext'
import { DESK_QUERY } from './hooks/useDesk'
import { DESK_PLACE_IDS } from './config/tabs'
import './index.css'
import '@fontsource/space-grotesk/latin-500.css'
import '@fontsource/space-grotesk/latin-700.css'
import '@fontsource/m-plus-rounded-1c/latin-800.css'
import en from './locales/en'
import es from './locales/es'
import fr from './locales/fr'
import id from './locales/id'
import { contrast, groundsOf, over } from './testing/grounds'

// ── 机 — the desk's chrome at its tightest (plan 113) ───────────
// The `desktop` lane: 1100×800 from the first paint, the first width
// the desk answers and the narrowest one it has to fit. What
// chrome.phone.test.jsx is for the phone's chrome, this is for the rail
// (plan 370: a slim strip on the page's own ground): the HUD and the tab
// bar are gone, one column down the left edge holds both, every gate and
// every place is captioned, French words whole, the learner's card stands
// at its foot, and nothing in it wears a line's pigment. The stores
// behind it are stubbed the same way.

const apiFetch = vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) }))
vi.mock('./lib/api', () => ({
  api: p => p,
  apiFetch: (...a) => apiFetch(...a),
  apiJson: vi.fn(async () => ({})),
  apiJsonWithTimeout: vi.fn(),
  apiUpload: vi.fn(),
  ApiError: class ApiError extends Error {},
}))
vi.mock('./lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: { access_token: 'tok' } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    },
  },
}))
vi.mock('./stores/profileSummary', async (o) => ({ ...(await o()),
  useProfileSummary: () => ({ level: 12, xp: 1200, xpPrevLevel: 1000, xpForNext: 1500, username: 'Aiko', streak: 3 }),
  useProfileSummaryState: () => ({ summary: null, failed: false }),
  refreshSummary: vi.fn(),
}))
const journeyRef = { current: null }
vi.mock('./stores/journey', () => ({
  useJourneyStatus: () => ({ data: journeyRef.current, failed: false }),
  refreshJourney: vi.fn(),
  seedJourneyStatus: vi.fn(),
  openStatus: vi.fn(),
}))
// The balance on the rail's pass (plan 127): null is the store before
// the API has answered.
const creditsRef = { current: null }
vi.mock('./stores/credits', async (o) => ({ ...(await o()),
  useCredits: () => creditsRef.current,
  openBalance: vi.fn(),
}))
const todayRef = { current: { total: 24, by_source: {}, lanes: [], next_due: null } }
vi.mock('./stores/today', () => ({
  useTodaySummary: () => ({ data: todayRef.current, failed: false }),
  refreshToday: vi.fn(),
  seedTodaySummary: vi.fn(),
}))
vi.mock('./lib/audio', async (importOriginal) => ({
  ...(await importOriginal()),
  playClick: vi.fn(),
}))
globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })

const { Shell, StageFrame } = await import('./components/chrome/Shell')

const settle = (ms = 60) => new Promise(r => setTimeout(r, ms))
const RAIL_W = 96

function mountShell(path = '/today', screen = <main id="main-content">here</main>) {
  return render(
    <LangProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route element={<Shell />}>
            <Route path="/today" element={screen} />
            <Route path="/learn" element={screen} />
            <Route path="/learn/decks" element={screen} />
            <Route path="/learn/decks/:id" element={screen} />
            <Route path="/learn/decks/library/:id" element={screen} />
            <Route path="/learn/vocab/:level" element={screen} />
            <Route path="/practice" element={screen} />
            <Route path="/dictionary" element={screen} />
            <Route path="/dictionary/analyzer" element={screen} />
            <Route path="/profile" element={screen} />
            <Route path="/profile/stats" element={screen} />
            <Route path="/profile/settings/:page" element={screen} />
            <Route path="/profile/duels" element={screen} />
            <Route path="/profile/duels/friends" element={screen} />
            <Route path="/profile/duels/board" element={screen} />
          </Route>
          <Route element={<StageFrame />}>
            <Route path="/learn/kana/:set/:mode" element={screen} />
          </Route>
        </Routes>
      </MemoryRouter>
    </LangProvider>
  )
}

const rail = () => document.querySelector('.desk-rail')
const gates = () => [...document.querySelectorAll('.desk-rail [data-tab]')]
const places = () => [...document.querySelectorAll('.desk-rail [data-place]')]

afterEach(() => {
  journeyRef.current = null
  creditsRef.current = null
  todayRef.current = { total: 24, by_source: {}, lanes: [], next_due: null }
})

describe('the desktop lane', () => {
  it('is the first width the desk answers', () => {
    expect(window.innerWidth).toBe(1100)
    expect(window.matchMedia(DESK_QUERY).matches).toBe(true)
    // One pixel under is the phone's frame, centred.
    expect(window.matchMedia('(max-width: 1099px)').matches).toBe(false)
  })
})

describe('the rail', () => {
  it('replaces both bars: no HUD, no tab bar, one column down the left edge', async () => {
    await mountShell()
    await settle()
    expect(document.querySelector('.phone').className).toBe('phone phone--desk')
    expect(document.querySelector('.hud')).toBeNull()
    expect(document.querySelector('.tabbar')).toBeNull()
    const box = rail().getBoundingClientRect()
    expect(box.left).toBe(0)
    expect(box.top).toBe(0)
    expect(box.width).toBe(RAIL_W)
    expect(box.height).toBe(window.innerHeight)
    expect(getComputedStyle(rail()).position).toBe('fixed')
    // A banner, as the HUD was.
    expect(rail().tagName).toBe('HEADER')
  })

  it('docks nothing over a tab bar that is not there, and sets the screen beside the rail', async () => {
    await mountShell()
    await settle(420)
    expect(document.documentElement.dataset.chrome).toBe('shell')
    const content = document.querySelector('.phone__content')
    expect(getComputedStyle(content).paddingBottom).toBe('0px')
    const c = content.getBoundingClientRect()
    expect(c.left).toBeGreaterThanOrEqual(rail().getBoundingClientRect().right)
    expect(c.right).toBeLessThanOrEqual(window.innerWidth)
    // No sideways scroll anywhere on the desk.
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth)
  })

  it('stands on the page\'s own ground, with no wall and no edge (plan 370)', async () => {
    await mountShell()
    await settle()
    const cs = getComputedStyle(rail())
    expect(cs.backgroundColor).toBe('rgba(0, 0, 0, 0)')
    expect(cs.borderRightWidth).toBe('0px')
  })

  it('names the app at its head: 辻, its name said', async () => {
    await mountShell()
    await settle()
    const glyph = rail().querySelector('.desk-rail__glyph')
    // The mark (plan 158), named as the text was, in the text's box:
    // 1em square at the glyph's rung.
    const mark = glyph.querySelector('svg.mark')
    expect(mark.getAttribute('aria-label')).toBe('辻')
    const em = parseFloat(getComputedStyle(glyph).fontSize)
    expect(mark.getBoundingClientRect().width).toBeCloseTo(em, 1)
    expect(mark.getBoundingClientRect().height).toBeCloseTo(em, 1)
    expect(glyph.getAttribute('lang')).toBe('ja')
    const name = rail().querySelector('.desk-rail__name')
    expect(name.textContent).toBe('Tsuji')
    expect(name.classList.contains('sr-only')).toBe(true)
  })

  it('lists the five gates and the duels\' after Practice, Today first, every one of them captioned', async () => {
    await mountShell('/learn')
    await settle()
    expect(gates().map(g => g.dataset.tab)).toEqual(['today', 'learn', 'practice', 'duels', 'dictionary', 'profile'])
    // The duels' path is the phone's, behind the pass (plan 279).
    expect(gates().map(g => g.getAttribute('href')))
      .toEqual(['/today', '/learn', '/practice', '/profile/duels', '/dictionary', '/profile'])
    for (const gate of gates()) {
      const label = gate.querySelector('.desk-gate__label')
      expect(label.textContent.trim().length).toBeGreaterThan(0)
      expect(getComputedStyle(label).display).not.toBe('none')
      // In French, the longest (DICTIONNAIRE, AUJOURD'HUI) — never cut.
      expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth)
    }
    // The gates' list is the navigation, under the tab bar's own name
    // and guide anchor.
    const nav = rail().querySelector('nav')
    expect(nav.getAttribute('aria-label')).toBeTruthy()
    expect(nav.dataset.guide).toBe('tabbar')
  })

  it('lights the gate you are on, and says it is where a nested screen stands', async () => {
    const shell = await mountShell('/learn')
    await settle()
    const learn = () => gates().find(g => g.dataset.tab === 'learn')
    expect(learn().classList.contains('desk-gate--on')).toBe(true)
    expect(learn().getAttribute('aria-current')).toBe('page')
    expect(gates().filter(g => g.classList.contains('desk-gate--on'))).toHaveLength(1)
    await shell.unmount()
    await mountShell('/learn/vocab/N5')
    await settle()
    expect(learn().classList.contains('desk-gate--on')).toBe(true)
    expect(learn().getAttribute('aria-current')).toBe('true')
    // The stations are beside the page's own name (Bar.jsx), never here.
    expect(rail().querySelectorAll('a')).toHaveLength(gates().length + places().length)
  })

  it('lists the four places past a hairline, each a pictogram and its word (plan 269)', async () => {
    await mountShell('/today')
    await settle()
    expect(places().map(p => p.dataset.place)).toEqual(DESK_PLACE_IDS)
    expect(places().map(p => p.getAttribute('href'))).toEqual([
      '/dictionary/analyzer', '/learn/decks', '/profile/stats', '/profile/settings',
    ])
    const rule = rail().querySelector('.desk-rail__rule')
    expect(rule.getBoundingClientRect().top).toBeGreaterThan(gates().at(-1).getBoundingClientRect().bottom)
    expect(rule.getBoundingClientRect().bottom).toBeLessThan(places()[0].getBoundingClientRect().top)
    for (const p of places()) {
      expect(p.querySelector('.desk-gate__ico svg'), p.dataset.place).not.toBeNull()
      const label = p.querySelector('.desk-gate__label')
      expect(label.textContent.trim().length).toBeGreaterThan(0)
      expect(label.scrollWidth, label.textContent).toBeLessThanOrEqual(label.clientWidth)
    }
    // The profile's guide stops on the two places it used to find as
    // stations (plan 143).
    expect(places().map(p => p.dataset.guide)).toEqual([undefined, undefined, 'profile.stats', 'profile.settings'])
  })

  it('lights the place you stand in, and not the gate its path is behind', async () => {
    for (const [path, id] of [
      ['/dictionary/analyzer', 'analyzer'],
      ['/learn/decks', 'library'],
      ['/learn/decks/abc', 'library'],
      ['/learn/decks/library/abc', 'library'],
      ['/profile/stats', 'stats'],
      ['/profile/settings/sound', 'settings'],
    ]) {
      const shell = await mountShell(path)
      await settle()
      const lit = places().filter(p => p.getAttribute('aria-current') === 'page')
      expect(lit.map(p => p.dataset.place), path).toEqual([id])
      expect(lit[0].classList.contains('desk-gate--on'), path).toBe(true)
      expect(gates().filter(g => g.classList.contains('desk-gate--on') || g.getAttribute('aria-current')), path).toHaveLength(0)
      await shell.unmount()
    }
  })

  it('lights the duels\' gate in their hall and behind it, the pass\'s dark (plan 279)', async () => {
    for (const path of ['/profile/duels', '/profile/duels/friends', '/profile/duels/board']) {
      const shell = await mountShell(path)
      await settle()
      const lit = gates().filter(g => g.classList.contains('desk-gate--on'))
      expect(lit.map(g => g.dataset.tab), path).toEqual(['duels'])
      expect(lit[0].getAttribute('aria-current'), path).toBe(path === '/profile/duels' ? 'page' : 'true')
      await shell.unmount()
    }
    // On the pass's own screen, the pass is lit and the duels' is a gate.
    const shell = await mountShell('/profile')
    await settle()
    expect(gates().filter(g => g.classList.contains('desk-gate--on')).map(g => g.dataset.tab)).toEqual(['profile'])
    await shell.unmount()
  })

  it('keeps its gates where they are on a place, with no guide to play there', async () => {
    const shell = await mountShell('/learn')
    await settle()
    const top = gates()[0].getBoundingClientRect().top
    expect(rail().querySelector('[data-action="guide"]')).not.toBeNull()
    await shell.unmount()
    await mountShell('/profile/stats')
    await settle()
    expect(gates()[0].getBoundingClientRect().top).toBe(top)
    expect(rail().querySelector('[data-action="guide"]')).toBeNull()
  })

  it('carries the due count on Today, capped at 99+, with the real number spoken', async () => {
    await mountShell('/learn')
    await settle()
    const today = () => gates().find(g => g.dataset.tab === 'today')
    expect(today().querySelector('.desk-gate__due').textContent).toBe('24')
    expect(today().getAttribute('aria-label')).toMatch(/24/)
    expect(gates().filter(g => g.querySelector('.desk-gate__due'))).toHaveLength(1)
  })

  it('says 99+ rather than a third figure', async () => {
    todayRef.current = { total: 312, by_source: {}, lanes: [], next_due: null }
    await mountShell('/learn')
    await settle()
    const today = gates().find(g => g.dataset.tab === 'today')
    expect(today.querySelector('.desk-gate__due').textContent).toBe('99+')
    expect(today.getAttribute('aria-label')).toMatch(/312/)
  })

  // ── 定期券 — the learner's card at its foot (plans 127, 173, 370) ──
  // The card, small and in its own material, over the two figures it
  // holds: the HUD's three doors and their guide anchors.
  const pass = () => rail().querySelector('.desk-pass')
  const card = () => pass().querySelector('[data-guide="hud.level"]')
  const purse = () => pass().querySelector('[data-guide="hud.pass"]')
  const stub = () => pass().querySelector('[data-guide="hud.status"]')
  const CONTRACT = {
    goalLevel: 'N4', goalTargetDate: '2027-03-14', goalSetAt: '2026-09-01T00:00:00Z',
    plannedPerDay: 10, itemsTotal: 1000, itemsDone: 100, actual14: 14, days14: 14,
  }
  const PURSE = { balance: 34, cap: 50, dailyRefill: 30, nextCreditAt: null, unlimited: false, plan: 'free' }
  const reads = (el, what) => {
    for (const ground of groundsOf(el)) {
      expect(contrast(over(getComputedStyle(el).color, ground), ground), what).toBeGreaterThanOrEqual(4.5)
    }
  }

  it.each(['dark', 'light'])('says what is due, what is left and how the journey stands in inks that read (%s)', async theme => {
    document.documentElement.setAttribute('data-theme', theme)
    journeyRef.current = CONTRACT
    creditsRef.current = PURSE
    try {
      await mountShell('/learn')
      // A button's ink comes to a new theme over a beat.
      await settle(400)
      reads(rail().querySelector('.desk-gate__due'), 'due')
      const figure = pass().querySelector('.desk-pass__fig b')
      const was = pass().className
      reads(figure, 'balance')
      for (const state of ['low', 'out']) {
        pass().className = `desk-pass desk-pass--free desk-pass--${state}`
        await settle(400)
        reads(figure, state)
      }
      pass().className = was
      for (const status of ['onTime', 'slightlyBehind', 'behind', 'delayed', 'suspended', 'offline']) {
        stub().className = `desk-pass__st desk-pass__st--${status}`
        await settle(20)
        reads(stub(), status)
      }
    } finally {
      document.documentElement.removeAttribute('data-theme')
    }
  })

  it.each(['fr', 'en', 'es', 'id'].flatMap(lang => [[lang, 'alone'], [lang, 'under its days']]))('prints the journey\'s word inside the rail (%s, %s)', async (lang, where) => {
    localStorage.setItem('lang', lang)
    try {
      const alone = where === 'alone'
      // Suspended (nothing done in 14 days) has no days to print, so the
      // stub prints the word: the longest thing the foot holds.
      journeyRef.current = alone ? { ...CONTRACT, actual14: 0 } : CONTRACT
      creditsRef.current = PURSE
      await mountShell()
      await settle()
      expect(stub().classList.contains(`desk-pass__st--${alone ? 'suspended' : 'delayed'}`)).toBe(true)
      expect(stub().textContent.trim().length).toBeGreaterThan(0)
      // In the faces a learner reads it in: without them the machine's own
      // stands in, and DejaVu is 10px wider on "Suspendido" alone.
      await Promise.all(['500 12px "Space Grotesk"', '700 12px "Space Grotesk"', '800 12px "M PLUS Rounded 1c"'].map(f => document.fonts.load(f)))
      const line = stub().querySelector(alone ? '.desk-pass__fig' : '.desk-pass__of').lastChild
      const { hudStatus: { ahead, ...states }, hudOffline } = { en, es, fr, id }[lang]
      // Ahead is told by its days, so its word never stands alone.
      const words = alone ? [hudOffline, ...Object.values(states)] : [ahead, states.slightlyBehind, states.delayed]
      expect(words).toContain(line.data)
      const r = rail().getBoundingClientRect()
      for (const skin of ['station', 'dream']) {
        if (skin === 'dream') document.documentElement.dataset.skin = skin
        for (const word of words) {
          line.data = word
          for (const el of [stub(), purse(), card()]) {
            const what = `${skin}, ${word}: ${el.className}`
            const box = el.getBoundingClientRect()
            expect.soft(el.scrollWidth, what).toBeLessThanOrEqual(el.clientWidth)
            expect.soft(box.left, what).toBeGreaterThanOrEqual(r.left)
            expect.soft(box.right, what).toBeLessThanOrEqual(r.right)
          }
        }
      }
    } finally {
      delete document.documentElement.dataset.skin
      localStorage.removeItem('lang')
    }
  })

  it('stands the learner\'s card at its foot, the HUD\'s three doors on it and under it', async () => {
    journeyRef.current = CONTRACT
    creditsRef.current = PURSE
    await mountShell()
    await settle()
    for (const door of [card(), purse(), stub()]) expect(door.tagName).toBe('BUTTON')
    for (const anchor of ['hud.level', 'hud.pass', 'hud.status']) {
      expect(document.querySelectorAll(`[data-guide="${anchor}"]`), anchor).toHaveLength(1)
    }
    // The climb: 1200 xp between 1000 and 1500, the struck 辻 filled to it.
    expect(card().querySelector('.desk-pass__level').textContent).toBe('12')
    expect(card().querySelector('.desk-pass__mark').style.getPropertyValue('--ofr-xp')).toBe('0.4')
    expect(card().getAttribute('aria-label')).toMatch(/12.*200 \/ 500/)
    // The figures under it, one column down the rail's middle.
    const boxes = [card(), purse(), stub()].map(el => el.getBoundingClientRect())
    expect(boxes[1].top).toBeGreaterThanOrEqual(boxes[0].bottom - 1)
    expect(boxes[2].top).toBeGreaterThanOrEqual(boxes[1].bottom - 1)
    const middle = rail().getBoundingClientRect().left + rail().clientWidth / 2
    for (const box of boxes) expect(Math.abs((box.left + box.right) / 2 - middle)).toBeLessThanOrEqual(1)
    // The journey prints its drift, and says its word with it.
    expect(stub().classList.contains('desk-pass__st--delayed')).toBe(true)
    expect(stub().textContent).toMatch(/\d/)
    expect(stub().querySelector('.desk-pass__of').textContent.length).toBeGreaterThan(0)
    expect(stub().getAttribute('aria-label').length).toBeGreaterThan(stub().textContent.length)
    // At the foot: under the last place, inside the window.
    const foot = rail().querySelector('.desk-rail__foot').getBoundingClientRect()
    expect(foot.top).toBeGreaterThan(places().at(-1).getBoundingClientRect().bottom - 1)
    expect(Math.round(foot.bottom)).toBeLessThanOrEqual(window.innerHeight)
  })

  it('says what the balance counts, in full, to a screen reader and under the pointer', async () => {
    creditsRef.current = PURSE
    await mountShell()
    await settle()
    expect(purse().querySelector('.desk-pass__fig').textContent).toBe('34/50')
    // On the holder too: the word under the figure, and how full the card is.
    expect(purse().querySelector('.desk-pass__of').textContent).toBe('crédits')
    expect(purse().querySelector('.desk-pass__left').style.getPropertyValue('--pass-left')).toBe('0.68')
    expect(purse().getAttribute('aria-label')).toMatch(/34 \/ 50 · crédits/)
    expect(purse().title).toBe(purse().getAttribute('aria-label'))
  })

  it.each([[4, 'low'], [0, 'out']])('warns in the figure\'s ink at %i credits', async (balance, state) => {
    creditsRef.current = PURSE
    const shell = await mountShell()
    await settle()
    const ink = () => getComputedStyle(pass().querySelector('.desk-pass__fig b')).color
    const plain = ink()
    await shell.unmount()
    // Spent, it names the hour the refill lands its next credit (plan
    // 141) -- on the learner's clock, so the expectation is read off it.
    const at = '2026-09-07T14:48:00+00:00'
    creditsRef.current = { ...PURSE, balance, nextCreditAt: at }
    await mountShell()
    await settle()
    const clock = new Intl.DateTimeFormat('fr', { hour: '2-digit', minute: '2-digit' }).format(new Date(at))
    expect(pass().classList.contains(`desk-pass--${state}`)).toBe(true)
    expect(ink()).not.toBe(plain)
    expect(purse().getAttribute('aria-label')).toContain(`+1 à ${clock}`)
  })

  it('draws ∞ on a plan without a ceiling, on the Max card', async () => {
    creditsRef.current = { balance: null, cap: 50, unlimited: true, plan: 'pass' }
    await mountShell()
    await settle()
    expect(pass().classList.contains('desk-pass--max')).toBe(true)
    expect(purse().querySelector('.pinf')).not.toBeNull()
    expect(purse().querySelector('.desk-pass__fig')).toBeNull()
    expect(purse().querySelector('.desk-pass__left')).toBeNull()
  })

  it('prints no figure before the balance arrives, nor a journey with no contract', async () => {
    await mountShell()
    await settle()
    expect(pass().querySelector('.desk-pass__fig')).toBeNull()
    expect(stub()).toBeNull()
  })

  // A laptop's short window (plan 123): the rail never scrolls as one,
  // or the foot -- the level, the status, the pass -- falls under the
  // window's floor. The gates would scroll alone, and the foot stays on
  // the bottom edge.
  it('keeps its foot on the bottom edge of a short window, the gates scrolling alone', async () => {
    await page.viewport(1100, 600)
    try {
      await mountShell('/learn')
      await settle(120)
      const foot = rail().querySelector('.desk-rail__foot')
      expect(Math.round(foot.getBoundingClientRect().bottom)).toBe(window.innerHeight)
      expect(rail().scrollHeight).toBe(rail().clientHeight)
      const list = rail().querySelector('.desk-rail__gates')
      expect(getComputedStyle(list).overflowY).toBe('auto')
    } finally {
      await page.viewport(1100, 800)
    }
  })

  it('wears no line\'s pigment: the rail is chrome', async () => {
    await mountShell('/practice')
    await settle()
    // Every --line-* token, resolved to the colour it paints.
    const names = new Set()
    for (const sheet of document.styleSheets) {
      let rules
      try { rules = sheet.cssRules } catch { continue }
      for (const rule of rules) {
        if (rule.selectorText !== ':root' || !rule.style) continue
        // The pigments, and not --line-height-*, whose colour is the ink's.
        for (const prop of rule.style) {
          if (prop.startsWith('--line-') && CSS.supports('color', rule.style.getPropertyValue(prop).trim())) names.add(prop)
        }
      }
    }
    expect(names.size).toBeGreaterThan(5)
    const probe = document.createElement('span')
    document.body.appendChild(probe)
    const pigments = new Set([...names].map(n => {
      probe.style.color = `var(${n})`
      return getComputedStyle(probe).color
    }))
    // The card (plan 173) is the learner's object, not the rail's: its
    // band is its own --pass-band, whose hex the vocab line's pigment
    // shares (DESIGN.md, "The test is the object, not the hex").
    probe.remove()
    for (const el of [rail(), ...rail().querySelectorAll('*')]) {
      const cs = getComputedStyle(el)
      if (el.closest('.desk-pass__card')) continue
      for (const c of [cs.color, cs.backgroundColor, cs.borderTopColor, cs.borderLeftColor]) {
        expect(pigments.has(c), `${el.className} ${c}`).toBe(false)
      }
    }
  })

  it('leaves the desk on a run, as the phone\'s chrome does', async () => {
    await mountShell('/learn/kana/hiragana/flashcard')
    await settle()
    expect(rail()).toBeNull()
    expect(document.querySelector('.phone').className).toBe('phone phone--stage')
    expect(document.documentElement.dataset.chrome).toBe('stage')
  })
})
