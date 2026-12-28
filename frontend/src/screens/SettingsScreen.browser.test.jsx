import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { LangProvider, useLang } from '../LangContext'
import * as credits from '../stores/credits'
import { PRESETS } from '../domain/studyPrefs'
import { ATTRIBUTIONS } from '../domain/attributions'
import '../index.css'

// ── Settings (plan 074; the pass's contract, plan 139) ────────────
// The pass printed with its contract, the list under it, and the pages
// they open. Pinned here: the parts that fail quietly —
//   1. every door is reachable and prints its value, the pass's fields
//      included, and the addresses of the pages that were split land
//      where their content went;
//   2. the level strip WRITES — through the confirm sheet, whose
//      figures come from the preview — and Stay writes nothing;
//   3. the rating bars write, and name the bar's own words;
//   4. the reset and the deletion are genuinely two-step;
//   5. Destination and Service WRITE the things they claim to — a
//      destination issued, a destination handed back, a service
//      reprinted — and each prices its choices before one is made;
//      the hour reprints on its own page.

const apiJson = vi.fn()
const signOut = vi.fn(async () => {})
const apiFetch = vi.fn()

// The paywall is switched off (domain/paywall.js's HAS_PAYWALL) while the
// plans are reworked; this test covers the offer's doors, which stay.
vi.mock('../domain/paywall', async o => ({
  ...(await o()),
  offerable: credits => !(credits?.unlimited || credits?.plan === 'pass'),
}))

vi.mock('../lib/api', () => ({
  api: p => p,
  apiFetch: (...a) => apiFetch(...a),
  apiJson: (...a) => apiJson(...a),
  apiJsonWithTimeout: vi.fn(),
  apiUpload: vi.fn(),
  ApiError: class ApiError extends Error {},
}))

vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: { access_token: 'tok' } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signOut: (...a) => signOut(...a),
    },
  },
}))

// Real settings store (the presets test needs the live volume model);
// only the players are stubbed. Spread importOriginal — other modules
// in the graph pull further names out of lib/audio.
vi.mock('../lib/audio', async (importOriginal) => ({
  ...(await importOriginal()),
  playClick: vi.fn(),
  playToggle: vi.fn(),
  playUi: vi.fn(),
}))

globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })

const { default: SettingsScreen } = await import('./SettingsScreen')
// The profile summary is a module-level cache with a 30s TTL, so a test
// that changes what /api/profile answers has to force the refetch — the
// mount alone would read the previous test's cached profile.
const { refreshSummary } = await import('../stores/profileSummary')
const { seedJourneyStatus, seedVolumes, refreshJourney } = await import('../stores/journey')

const settle = (ms = 80) => new Promise(r => setTimeout(r, ms))

const SESSION = { access_token: 'tok', user: { email: 'dev@example.com' } }

const PROFILE = {
  username: 'Tester', level: 3, xp: 10, xpPrevLevel: 0, xpForNext: 100,
  jlptLevel: 'N5', dailyNewTarget: 10, streak: 1, week: [],
  // Served, so the grade cards are deterministic here rather than
  // reading whatever this browser's localStorage mirror happens to hold.
  ratingScale: 'simple',
  readingPace: 'standard',
  // This learner reads both syllabaries, so the kana stop is behind
  // them and the counter offers the JLPT stops alone (the case where it
  // is still ahead has its own test below).
  kanaKnown: 'both',
}

// Shapes, not the real content volumes — the page only needs numbers
// that make its arithmetic finite.
const VOLUMES = {
  vocab: { N5: 800, N4: 600, N3: 1800, N2: 1800, N1: 2500 },
  kanji: { N5: 100, N4: 200, N3: 350, N2: 400, N1: 1200 },
  grammar: { N5: 80, N4: 80, N3: 120, N2: 140, N1: 200 },
  kana: 104,
}

const NO_GOAL = {
  goalStartLevel: null, goalLevel: null, goalTargetDate: null, goalSetAt: null,
  dailyDeparture: null, plannedPerDay: 10,
  itemsTotal: 9000, itemsDone: 40, actual14: 14, days14: 14,
}

const WITH_GOAL = {
  ...NO_GOAL,
  goalStartLevel: 'N5', goalLevel: 'N3', goalTargetDate: '2031-01-01',
  goalSetAt: '2026-01-01T00:00:00+00:00', itemsTotal: 3484,
}

// The locale's own strings, read from the provider rather than
// imported, so the cases hold in whichever language the lane runs.
let T
function Probe() {
  T = useLang().t
  return null
}

function mount(path = '/profile/settings') {
  return render(
    <LangProvider>
      <Probe />
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/profile" element={<div className="probe-profile" />} />
          <Route path="/profile/settings" element={<SettingsScreen session={SESSION} />} />
          <Route path="/profile/settings/:page" element={<SettingsScreen session={SESSION} />} />
        </Routes>
      </MemoryRouter>
    </LangProvider>
  )
}

let journey = NO_GOAL
let profile = PROFILE

// A pace picked here is mirrored into this browser's localStorage
// (stores/readingPace), which every later file in the lane shares: the
// first ride's test would read the untimed pace chosen below.
afterEach(() => {
  window.localStorage.removeItem('jl.readingPace')
  window.localStorage.removeItem('tsuji.studyPrefs')
})

beforeEach(async () => {
  journey = NO_GOAL
  profile = PROFILE
  apiJson.mockReset()
  apiFetch.mockReset()
  apiFetch.mockImplementation(async path => ({
    ok: true, status: 200,
    json: async () => {
      const p = String(path)
      if (p.startsWith('/api/journey/status')) return journey
      if (p.startsWith('/api/onboarding/volumes')) return VOLUMES
      if (p.startsWith('/api/profile')) return profile
      return {}
    },
  }))
  apiJson.mockResolvedValue({})
  seedVolumes(VOLUMES)
  seedJourneyStatus(NO_GOAL)
  await Promise.all([refreshSummary(), refreshJourney()])
})

describe('SettingsScreen — the card and the list', () => {
  it('prints the card\'s contract and sixteen rows plus the pass, each printing its value', async () => {
    const screen = await mount()
    await settle()
    const root = screen.container

    // The contract, on the card's back (plan 173): the boarding level and
    // the destination, then the service, the hour and the lines, each a
    // door to its own page.
    expect(root.querySelector('.pcard-slot--settings .pcard').dataset.side).toBe('back')
    const fields = [...root.querySelectorAll('.pcard-slot--settings .stg-door')]
    expect(fields.map(f => f.dataset.page)).toEqual(['level', 'destination', 'service', 'hour', 'lines'])
    expect(fields[0].textContent).toContain('N5')
    expect(fields[1].textContent).toContain(T.settingsGoalNoneShort)
    expect(fields[2].textContent).toContain(`${T.paceName.rapid} · 10`)
    expect(fields[3].textContent).toContain(T.destFlexible)
    // No destination, so no date to be valid until.
    expect(root.querySelector('.pcb__valid')).toBeNull()

    // Sixteen doors to pages, then the pass — which opens the offer sheet
    // rather than navigating, so it is last and is not one of PAGES.
    const rows = [...root.querySelectorAll('.stg-row')]
    expect(rows.map(r => r.dataset.page)).toEqual(['personalize', 'display', 'offline', 'sound', 'agenda', 'reviews', 'modes', 'cards', 'aside', 'rating', 'reading', 'help', 'write', 'account', 'transfer', 'credits', 'pass'])
    const value = i => rows[i].querySelector('.stg-row__value').textContent
    // Personalize (plan 349), first: the preset the learner stands on,
    // the app as it comes until they choose.
    expect(value(0)).toBe(T.prefPreset.balanced)
    // Offline (plan 371): the days kept here, none in a test's browser.
    expect(value(2)).toBe(T.offNone)
    expect(value(4)).toBe(T.agdRowEmpty)
    // The review plan (plan 217): no ceiling, no catch-up, no absence.
    expect(value(5)).toBe(T.rvRowNone)
    // The main modes (plan 273): one per line.
    expect(value(6)).toBe(T.settingsModesValue)
    // Card contents (plan 326): what the cards add, nothing until asked.
    expect(rows[7].querySelector('.stg-row__value')).not.toBeNull()
    // Set aside (plan 328): a door, its value what it is for.
    expect(value(8)).toBe(T.settingsAsideValue)
    expect(value(9)).toBe(T.settingsRatingScaleOption.simple)
    expect(value(10)).toBe(T.readingPaceOption.standard)
    // Nous écrire (plan 222): a door, its value what it is for.
    expect(value(12)).toBe(T.settingsWriteValue)
    expect(value(13)).toBe('dev@…')
    // Anki (plan 243): a door, its value what it is for.
    expect(value(14)).toBe(T.trRowValue)
    expect(value(15)).toBe(T.settingsCreditsCount(ATTRIBUTIONS.length))
    // What can be seen is drawn beside the words: the served bar's dots,
    // and the standard pace's clock, half the slowest one's.
    expect(rows[9].querySelectorAll('.stg-dots__dot')).toHaveLength(4)
    expect(rows[1].querySelector('.stg-swatch')).not.toBeNull()
    expect(rows[10].querySelector('.stg-pace__fill').style.width).toBe('50%')

    // A door navigates, and React Router renders a navigation as a
    // transition: the page arrives when React gets to it, not after a
    // fixed pause, so each arrival is waited for rather than timed (a
    // 30ms settle lost that race on a loaded CI runner).
    const title = () => screen.container.querySelector('h1.bar__title')?.textContent
    rows[13].click()
    await vi.waitFor(() => expect(title()).toBe(T.account))
    // ‹ Settings brings the column back.
    screen.container.querySelector('.stage__leave').click()
    await vi.waitFor(() => expect(screen.container.querySelectorAll('.stg-row')).toHaveLength(17))

    screen.container.querySelector('.pcard-slot--settings .stg-door[data-page="service"]').click()
    await vi.waitFor(() => expect(title()).toBe(T.destService))
  })

  it('prints the destination and its validity when the card has one', async () => {
    journey = WITH_GOAL
    seedJourneyStatus(WITH_GOAL)
    await refreshJourney()
    const screen = await mount()
    await settle()
    const root = screen.container
    expect(root.querySelector('.stg-door[data-page="destination"]').textContent).toContain('N3')
    expect(root.querySelector('.pcb__valid').textContent).toMatch(/2031/)
  })

  it('an unknown page falls back to the list', async () => {
    const screen = await mount('/profile/settings/nothing')
    await settle()
    expect(screen.container.querySelectorAll('.stg-row')).toHaveLength(17)
  })

  // Learning went to the pass's fields and Data into the account page
  // (plan 139): an address kept from before lands where it went.
  it('lands the old Learning address on the level', async () => {
    const screen = await mount('/profile/settings/learning')
    await settle()
    expect(screen.container.querySelector('.lvlstrip')).not.toBeNull()
  })

  it('lands the old Data address on the account, whose second half it is', async () => {
    const screen = await mount('/profile/settings/data')
    await settle()
    expect(screen.container.querySelector('[data-action="reset"]')).not.toBeNull()
    expect(screen.container.querySelector('h1.bar__title').textContent).toBe(T.account)
  })

  // ── The pass row (the paywall's settings door) ──────────────────
  it('opens the offer from the pass row, and records which door it was', async () => {
    const screen = await mount()
    await settle()
    const pass = screen.container.querySelector('.stg-row[data-page="pass"]')
    expect(pass).not.toBeNull()
    expect(credits.peekPaywall()).toBe(null)

    pass.click()
    await settle(30)
    // The source is what the whole funnel slices on, so it is pinned.
    expect(credits.peekPaywall()).toEqual({ source: 'settings', screen: 'discover', limit: null, waiting: null, taken: false })

    credits.closePaywall()
  })

  it('offers no pass to a learner who already holds one', async () => {
    // A pass holder must never be sold a pass; the row leaves the list
    // entirely rather than rendering disabled.
    credits.seedCredits({ balance: null, unlimited: true, plan: 'pass' })
    const screen = await mount()
    await settle()
    expect(screen.container.querySelector('.stg-row[data-page="pass"]')).toBeNull()
    expect(screen.container.querySelectorAll('.stg-row')).toHaveLength(16)

    // The credits store is module state: leave it as the rest of this
    // file expects to find it, or the pass row vanishes from every
    // later describe for no visible reason.
    credits.seedCredits({ balance: 30, unlimited: false, plan: 'free' })
  })
})

describe('SettingsScreen — the level, the bar and the service', () => {
  it('marks the profile level, previews a move and writes it from the sheet', async () => {
    apiJson.mockImplementation(async path => (
      String(path).startsWith('/api/profile/learning/preview')
        ? { direction: 'up', markedKnown: 1318, spreadWeeks: 6 }
        : {}
    ))
    const screen = await mount('/profile/settings/level')
    await settle()
    const root = screen.container

    const checked = root.querySelector('.lvlstrip__stop[aria-checked="true"]')
    expect(checked.textContent.startsWith('N5')).toBe(true)

    const stops = [...root.querySelectorAll('.lvlstrip__stop')]
    stops.find(s => s.textContent.startsWith('N3')).click()
    await settle()

    // The sheet first, with the preview's figures; nothing written yet.
    const sheet = document.querySelector('[role="dialog"].lvl-sheet')
    expect(sheet).not.toBeNull()
    expect(sheet.textContent).toContain('318')
    expect(apiJson.mock.calls.some(c => c[0] === '/api/profile/learning')).toBe(false)

    sheet.querySelector('[data-action="level-confirm"]').click()
    await settle()
    const call = apiJson.mock.calls.find(c => c[0] === '/api/profile/learning')
    expect(call, 'confirming the sheet must PATCH the learning profile').toBeTruthy()
    expect(call[2].method).toBe('PATCH')
    expect(JSON.parse(call[2].body)).toEqual({ jlptLevel: 'N3' })
    expect(document.querySelector('[role="dialog"].lvl-sheet')).toBeNull()
  })

  it('Stay writes nothing', async () => {
    apiJson.mockImplementation(async path => (
      String(path).startsWith('/api/profile/learning/preview')
        ? { direction: 'down', setAside: 224, deleted: 0 }
        : {}
    ))
    profile = { ...PROFILE, jlptLevel: 'N4' }
    await refreshSummary()
    const screen = await mount('/profile/settings/level')
    await settle()
    const stops = [...screen.container.querySelectorAll('.lvlstrip__stop')]
    stops.find(s => s.textContent.startsWith('N5')).click()
    await settle()
    const sheet = document.querySelector('[role="dialog"].lvl-sheet')
    expect(sheet.textContent).toContain('224')
    sheet.querySelector('.btn-secondary').click()
    await settle(30)
    expect(document.querySelector('[role="dialog"].lvl-sheet')).toBeNull()
    expect(apiJson.mock.calls.some(c => c[0] === '/api/profile/learning')).toBe(false)
  })

  it('a move down says how many assumed cards go back to new (plan 224)', async () => {
    apiJson.mockImplementation(async path => (
      String(path).startsWith('/api/profile/learning/preview')
        ? { direction: 'down', setAside: 12, returned: 1347, deleted: 0 }
        : {}
    ))
    // N3 to N4: a level no other test here previews, since a preview is
    // asked once per level (lib/cachedJson).
    profile = { ...PROFILE, jlptLevel: 'N3' }
    await refreshSummary()
    const screen = await mount('/profile/settings/level')
    await settle()
    const stops = [...screen.container.querySelectorAll('.lvlstrip__stop')]
    stops.find(s => s.textContent.startsWith('N4')).click()
    await settle()
    const sheet = document.querySelector('[role="dialog"].lvl-sheet')
    const figs = [...sheet.querySelectorAll('.lvl-sheet__fig')].map(f => f.textContent)
    expect(figs).toHaveLength(2)
    expect(figs[0]).toContain('12')
    expect(figs[1]).toMatch(/1\D?347/)
    expect(figs[1]).toContain('Redevenues nouvelles')
    expect(sheet.querySelector('.lvl-sheet__body').textContent).toContain('nouvelles')
  })

  it('the bars write, and are the bars they offer', async () => {
    const screen = await mount('/profile/settings/rating')
    await settle()
    const root = screen.container

    // 2 / 4 / 6 buttons, shortest first, with the served one marked.
    const cards = [...root.querySelectorAll('.grades .grade')]
    expect(cards).toHaveLength(3)
    expect(cards.map(c => c.getAttribute('aria-checked'))).toEqual(['false', 'true', 'false'])
    // Each is the rating bar itself, drawn: two, four and six tiles.
    expect(cards.map(c => c.querySelectorAll('.rating-bar__btn').length)).toEqual([2, 4, 6])
    expect(cards[0].querySelector('button')).toBeNull()

    // The words of the served scale, worst-first, exactly as the bar
    // draws them — named on the radio, since the drawing is hidden from
    // a screen reader. In French, which is what LangProvider defaults to
    // — spelled out rather than rebuilt from the locale table, because a
    // caption assembled from the same source it is being checked against
    // would pass however wrong the assembly was.
    expect(cards[1].getAttribute('aria-label')).toContain('Raté · Presque · Correct · Facile')
    expect(cards[0].getAttribute('aria-label')).toContain('Raté · Correct')

    cards[2].click()
    await settle(30)
    const call = apiJson.mock.calls.find(c => c[0] === '/api/profile/learning')
    expect(call, 'picking a bar must PATCH the learning profile').toBeTruthy()
    expect(call[2].method).toBe('PATCH')
    expect(JSON.parse(call[2].body)).toEqual({ ratingScale: 'full' })
  })

  it('marks the two-button bar when that is what is served', async () => {
    profile = { ...PROFILE, ratingScale: 'binary' }
    await refreshSummary()
    const screen = await mount('/profile/settings/rating')
    await settle()
    const cards = [...screen.container.querySelectorAll('.grades .grade')]
    expect(cards[0].getAttribute('aria-checked')).toBe('true')
  })

  // ── The reading pace ──────────────────────────────────────────
  it('offers each reading pace as the run\'s clock at that pace, and writes the pick', async () => {
    const screen = await mount('/profile/settings/reading')
    await settle()
    const cards = [...screen.container.querySelectorAll('.paces .pace')]
    expect(cards.map(c => c.dataset.pace)).toEqual(['standard', 'relaxed', 'slow', 'untimed'])
    expect(cards.map(c => c.getAttribute('aria-checked'))).toEqual(['true', 'false', 'false', 'false'])

    // The consequence before the choice: the seconds a short sentence
    // stays up at each pace, on the run's own clock, the slowest timed
    // one filling it -- and no clock at all for the last.
    const label = c => c.querySelector('.timer__label').textContent
    expect(cards.slice(0, 3).map(label)).toEqual([10, 15, 20].map(T.timerSeconds))
    expect(label(cards[3])).toBe(T.readingUntimed)
    expect(cards.map(c => c.querySelector('.timer__fill').style.width)).toEqual(['50%', '75%', '100%', '100%'])
    // Named in words on the radio, since the clock is hidden from a
    // screen reader.
    expect(cards[3].getAttribute('aria-label')).toContain(T.readingPaceOption.untimed)

    cards[3].click()
    await settle(30)
    const call = apiJson.mock.calls.find(c => c[0] === '/api/profile/learning')
    expect(call, 'picking a pace must PATCH the learning profile').toBeTruthy()
    expect(call[2].method).toBe('PATCH')
    expect(JSON.parse(call[2].body)).toEqual({ readingPace: 'untimed' })
  })

  it('without a destination, a service is saved on the spot', async () => {
    const screen = await mount('/profile/settings/service')
    await settle()
    const root = screen.container
    // No stop to ride to, so no lines — the three cards, and the way to
    // choose a destination.
    expect(root.querySelector('.svc-chart')).toBeNull()
    expect(root.querySelector('[data-action="goal-set"]')).not.toBeNull()
    const cards = [...root.querySelectorAll('.svc-grid .svc')]
    expect(cards.map(c => c.getAttribute('aria-checked'))).toEqual(['false', 'true', 'false', 'false'])
    cards[2].click()
    await settle(30)
    const call = apiJson.mock.calls.find(c => c[0] === '/api/profile/learning')
    expect(JSON.parse(call[2].body)).toEqual({ dailyNewTarget: 20 })
  })

  it('without a destination, a pace of one\'s own is dialled, then saved', async () => {
    const screen = await mount('/profile/settings/service')
    await settle()
    const root = screen.container
    expect(root.querySelector('.svc-own')).toBeNull()
    root.querySelector('.svc-grid [data-pace="own"]').click()
    await settle(30)
    expect(root.querySelector('.svc-grid [data-pace="own"]').getAttribute('aria-checked')).toBe('true')
    // A number dialled a step at a time is never saved on the spot.
    root.querySelector('[data-action="pace-more"]').click()
    root.querySelector('[data-action="pace-more"]').click()
    await settle(30)
    expect(root.querySelector('.svc-own__n').textContent).toBe('17')
    expect(apiJson.mock.calls.some(c => c[0] === '/api/profile/learning')).toBe(false)
    root.querySelector('[data-action="pace-save"]').click()
    await settle(30)
    const call = apiJson.mock.calls.find(c => c[0] === '/api/profile/learning')
    expect(JSON.parse(call[2].body)).toEqual({ dailyNewTarget: 17 })
  })
})

describe('SettingsScreen — the lines', () => {
  it('toggles a line through the learning PATCH, and never the last one out', async () => {
    profile = { ...PROFILE, lines: ['vocab', 'kanji'] }
    await refreshSummary()
    const screen = await mount('/profile/settings/lines')
    await settle()
    const toggles = [...screen.container.querySelectorAll('[data-line]')]
    expect(toggles.map(b => b.getAttribute('aria-checked'))).toEqual(['true', 'true', 'false'])
    expect(toggles.map(b => b.disabled)).toEqual([false, false, false])
    toggles[2].click()   // the grammar, on
    await settle(30)
    const call = apiJson.mock.calls.find(c => c[0] === '/api/profile/learning')
    expect(JSON.parse(call[2].body)).toEqual({ lines: ['vocab', 'kanji', 'grammar'] })
  })

  it('the last line on cannot be switched off', async () => {
    profile = { ...PROFILE, lines: ['grammar'] }
    await refreshSummary()
    const screen = await mount('/profile/settings/lines')
    await settle()
    const toggles = [...screen.container.querySelectorAll('[data-line]')]
    expect(toggles.map(b => b.getAttribute('aria-checked'))).toEqual(['false', 'false', 'true'])
    expect(toggles[2].disabled).toBe(true)
    toggles[2].click()
    await settle(30)
    expect(apiJson.mock.calls.find(c => c[0] === '/api/profile/learning')).toBeUndefined()
  })
})

describe('SettingsScreen — Data', () => {
  it('reset fires only after the second, explicit press', async () => {
    const screen = await mount('/profile/settings/account')
    await settle()
    const root = screen.container

    root.querySelector('[data-action="reset"]').click()
    await settle(30)
    expect(root.querySelector('[data-action="reset-confirm"]')).toBeTruthy()
    expect(apiJson.mock.calls.some(c => c[0] === '/api/stats/reset')).toBe(false)

    root.querySelector('[data-action="reset-confirm"]').click()
    await settle(30)
    const call = apiJson.mock.calls.find(c => c[0] === '/api/stats/reset')
    expect(call).toBeTruthy()
    expect(call[2].method).toBe('DELETE')
  })

  it('deleting the account is two-step too, then signs this device out locally', async () => {
    const screen = await mount('/profile/settings/account')
    await settle()
    const root = screen.container

    root.querySelector('[data-action="delete-account"]').click()
    await settle(30)
    expect(root.querySelector('[data-action="delete-account-confirm"]')).toBeTruthy()
    expect(apiJson.mock.calls.some(c => c[0] === '/api/account')).toBe(false)
    // Arming the deletion never touches the reset's own confirm.
    expect(root.querySelector('[data-action="reset"]')).toBeTruthy()

    root.querySelector('[data-action="delete-account-confirm"]').click()
    await settle(30)
    const call = apiJson.mock.calls.find(c => c[0] === '/api/account')
    expect(call).toBeTruthy()
    expect(call[2].method).toBe('DELETE')
    expect(signOut).toHaveBeenCalledWith({ scope: 'local' })
  })
})

describe('SettingsScreen — Sound', () => {
  it('the quiet preset silences exactly the station theatre', async () => {
    const audio = await import('../lib/audio')
    const screen = await mount('/profile/settings/sound')
    await settle()
    const quiet = screen.container.querySelector('[data-preset="quiet"]')
    quiet.click()
    await settle(30)
    expect(quiet.getAttribute('aria-pressed')).toBe('true')

    // The model itself, not just the card: theatre at zero, study
    // channels untouched.
    const vols = JSON.parse(window.localStorage.getItem('jp-app-volumes') ?? '{}')
    expect(vols.ambiance).toBe(0)
    expect(vols.jingle).toBe(0)
    expect(vols.announcement).toBe(0)
    expect(vols.kana ?? audio.DEFAULT_VOLUMES.kana).toBe(audio.DEFAULT_VOLUMES.kana)
  })

  // Muted, the mute stood as a third preset card, lit and reading
  // "Unmute · every channel" beside a lit Full station, and the row
  // printed "Mute": a muted app read as sound on. The row says the state
  // now, beside a crossed speaker; the page heads its switch with the
  // state, and the way back is its one filled action.
  it('says the sound is off in its row, beside a crossed speaker', async () => {
    const { setMuted } = await import('../lib/audio/settings')
    setMuted(true)
    try {
      const screen = await mount()
      await settle()
      const row = screen.container.querySelector('.stg-row[data-page="sound"]')
      expect(row.querySelector('.stg-row__value').textContent).toBe(T.soundOff)
      expect(row.querySelector('.stg-mute')).not.toBeNull()
      expect(row.querySelector('.stg-meter')).toBeNull()
    } finally {
      setMuted(false)
    }
  })

  it('heads the page with the sound off, and turns it back on', async () => {
    const { setMuted } = await import('../lib/audio/settings')
    setMuted(true)
    try {
      const screen = await mount('/profile/settings/sound')
      await settle()
      const root = screen.container
      const power = root.querySelector('.snd-switch')
      expect(power.querySelector('.slip__name').textContent).toBe(T.soundOff)
      expect(power.querySelector('.slip__hint').textContent).toBe(T.soundOffHint)
      const act = power.querySelector('[data-action="mute"]')
      expect(act.textContent).toBe(T.unmute)
      expect(act.classList.contains('btn-primary')).toBe(true)
      // The mute is no preset: the two presets alone are cards.
      expect([...root.querySelectorAll('[data-preset]')].map(b => b.dataset.preset)).toEqual(['quiet', 'full'])

      act.click()
      await settle(30)
      expect(window.localStorage.getItem('jp-app-muted')).toBe('0')
      expect(power.querySelector('.slip__name').textContent).toBe(T.soundOn)
      expect(power.querySelector('.slip__hint')).toBeNull()
      expect(act.textContent).toBe(T.mute)
      expect(act.classList.contains('btn-secondary')).toBe(true)
    } finally {
      setMuted(false)
    }
  })
})

describe('SettingsScreen — Destination', () => {
  it('issues a destination onto a pass that has none, each stop priced', async () => {
    const screen = await mount('/profile/settings/destination')
    await settle()
    const root = screen.container
    // The stops ahead of N5, none chosen; nothing to reprint or hand back yet.
    const chips = [...root.querySelectorAll('.dest')]
    expect(chips.map(c => c.querySelector('.dest__code').textContent)).toEqual(['N4', 'N3', 'N2', 'N1'])
    expect(root.querySelector('[data-action="goal-reprint"]').disabled).toBe(true)
    expect(root.querySelector('[data-action="goal-drop"]').disabled).toBe(true)
    // Every stop says when the pass's service reaches it, before one is
    // chosen, and a further stop is reached later.
    const dates = chips.map(c => c.querySelector('.dest__when').textContent)
    expect(dates.every(d => /\d{4}/.test(d))).toBe(true)
    expect(new Set(dates).size).toBe(4)

    chips[1].click() // N3
    await settle(30)
    expect(root.querySelector('[data-action="goal-reprint"]').disabled).toBe(false)
    // The line the pass will print, from this service's own arithmetic.
    expect(root.querySelector('.dest-line__date')).not.toBeNull()
    // The line is inked as far as the stop chosen.
    expect(chips.map(c => c.classList.contains('dest--ridden'))).toEqual([true, true, false, false])

    root.querySelector('[data-action="goal-reprint"]').click()
    await settle(30)
    const call = apiJson.mock.calls.find(c => c[0] === '/api/journey/goal' && c[2]?.method === 'POST')
    expect(call, 'pressing Reprint on a new stop must issue a contract').toBeTruthy()
    const body = JSON.parse(call[2].body)
    expect(body.goalLevel).toBe('N3')
    // The date is the one THIS configuration promises, measured from
    // now — never a date already spent.
    expect(new Date(body.goalTargetDate).getTime()).toBeGreaterThan(Date.now())
    // The pace travels with the contract: a date nobody can ride to is
    // not a promise.
    expect(body.dailyNewTarget).toBe(10)
  })

  // 手前の駅 — the kana as a destination, for a learner still short of
  // the syllabaries. The counter issues it like any other stop; the
  // office refuses it from any level above the first (routes/journey.py).
  it('offers the kana stop to a learner who cannot read both scripts, and issues it', async () => {
    profile = { ...PROFILE, kanaKnown: 'none' }
    await refreshSummary()
    const screen = await mount('/profile/settings/destination')
    await settle()
    const root = screen.container
    const chips = [...root.querySelectorAll('.dest')]
    expect(chips.map(c => c.querySelector('.dest__code').textContent)).toEqual(['—', 'N4', 'N3', 'N2', 'N1'])
    expect(chips[0].querySelector('.dest__load').textContent).toBe(T.brdNovice)

    chips[0].click()
    await settle(30)
    root.querySelector('[data-action="goal-reprint"]').click()
    await settle(30)
    const call = apiJson.mock.calls.find(c => c[0] === '/api/journey/goal' && c[2]?.method === 'POST')
    expect(call, 'the kana stop must be issuable like any other').toBeTruthy()
    const body = JSON.parse(call[2].body)
    expect(body.goalLevel).toBe('novice')
    // Priced at the syllabary alone: 104 signs at 10 a day is a ride of
    // days, not years, so the date is close rather than distant.
    const days = (new Date(body.goalTargetDate) - Date.now()) / 86400000
    expect(days).toBeGreaterThan(0)
    expect(days).toBeLessThan(30)
  })

  it('opens on the contract already printed, and Hand it back returns it', async () => {
    journey = WITH_GOAL
    seedJourneyStatus(WITH_GOAL)
    await refreshJourney()
    const screen = await mount('/profile/settings/destination')
    await settle()
    const root = screen.container
    // Opening on a fresh suggestion would quietly propose a different
    // promise than the one the pass carries.
    const on = root.querySelector('.dest--on')
    expect(on.querySelector('.dest__code').textContent).toBe('N3')
    expect(on.querySelector('.dest__tag').textContent).toBe(T.destOnPass)
    expect(root.querySelector('.dest-line__date').textContent).toMatch(/2031/)
    expect(root.querySelector('[data-action="goal-reprint"]').disabled).toBe(true)

    root.querySelector('[data-action="goal-drop"]').click()
    await settle(30)
    const call = apiJson.mock.calls.find(c => c[0] === '/api/journey/goal' && c[2]?.method === 'DELETE')
    expect(call, 'Hand it back IS the 払戻').toBeTruthy()
  })
})

describe('SettingsScreen — Service', () => {
  it('draws each service as a line to the destination, the learner\'s own pace dashed', async () => {
    journey = WITH_GOAL
    seedJourneyStatus(WITH_GOAL)
    await refreshJourney()
    const screen = await mount('/profile/settings/service')
    await settle()
    const root = screen.container
    const rows = [...root.querySelectorAll('.svc-row[data-pace]')]
    expect(rows.map(r => r.dataset.pace)).toEqual(['5', '10', '20', 'own'])
    // The faster the service, the shorter its line to the stop.
    const reach = rows.map(r => parseFloat(r.querySelector('.svc-row__rail').style.width))
    expect(reach[0]).toBeGreaterThan(reach[1])
    expect(reach[1]).toBeGreaterThan(reach[2])
    rows.forEach(r => expect(r.querySelector('.svc-row__when').textContent).toMatch(/\d{4}/))
    // The service on the pass says so, and is the one checked.
    expect(rows[1].getAttribute('aria-checked')).toBe('true')
    expect(rows[1].querySelector('.svc-row__tag').textContent).toBe(T.destOnPass)
    // The last fortnight's own pace, a line and not a choice.
    const yours = root.querySelector('.svc-row--yours')
    expect(yours.querySelector('.svc-row__rail--dashed')).not.toBeNull()
    expect(yours.getAttribute('role')).toBeNull()
    expect(root.querySelector('[data-action="pace-reprint"]').disabled).toBe(true)
  })

  it('a changed service is a reprint of the same stop, not a new contract', async () => {
    journey = WITH_GOAL
    seedJourneyStatus(WITH_GOAL)
    await refreshJourney()
    const screen = await mount('/profile/settings/service')
    await settle()
    const root = screen.container
    root.querySelector('.svc-row[data-pace="20"]').click() // Express
    await settle(30)
    expect(apiJson.mock.calls.some(c => c[0] === '/api/journey/reprint')).toBe(false)
    root.querySelector('[data-action="pace-reprint"]').click()
    await settle(30)
    const call = apiJson.mock.calls.find(c => c[0] === '/api/journey/reprint')
    expect(call).toBeTruthy()
    const body = JSON.parse(call[2].body)
    expect(body.dailyNewTarget).toBe(20)
    expect(body.goalLevel).toBeUndefined()
    expect(new Date(body.goalTargetDate).getTime()).toBeGreaterThan(Date.now())
  })

  it('a pace of one\'s own draws its line and is reprinted, held under the ladder\'s ceiling', async () => {
    journey = WITH_GOAL
    seedJourneyStatus(WITH_GOAL)
    await refreshJourney()
    const screen = await mount('/profile/settings/service')
    await settle()
    const root = screen.container
    const own = () => root.querySelector('.svc-row[data-pace="own"]')
    own().click()
    await settle(30)
    expect(own().getAttribute('aria-checked')).toBe('true')
    expect(own().querySelector('.svc-row__when').textContent).toMatch(/\d{4}/)
    for (let i = 0; i < 20; i++) root.querySelector('[data-action="pace-more"]').click()
    await settle(30)
    expect(root.querySelector('.svc-own__n').textContent).toBe('25')
    expect(root.querySelector('[data-action="pace-more"]').disabled).toBe(true)
    root.querySelector('[data-action="pace-reprint"]').click()
    await settle(30)
    const call = apiJson.mock.calls.find(c => c[0] === '/api/journey/reprint')
    expect(JSON.parse(call[2].body).dailyNewTarget).toBe(25)
  })
})

describe('SettingsScreen — the daily ride', () => {
  it('reprints the pass when the daily hour changes', async () => {
    const screen = await mount('/profile/settings/hour')
    await settle()
    screen.container.querySelector('[data-hour="am"]').click()
    await settle(30)
    const call = apiJson.mock.calls.find(c => c[0] === '/api/journey/reprint')
    expect(call, 'the hour is a reprint, not a new contract').toBeTruthy()
    expect(JSON.parse(call[2].body)).toEqual({ dailyDeparture: 'am' })
  })
})

describe('SettingsScreen — personalize (plan 349)', () => {
  it('opens on the presets, folds the switches, and saves a preset in one request', async () => {
    profile = { ...PROFILE, studyPrefs: { stage_before_reveal: true, kanji_tour: false, kana_tour: true } }
    await refreshSummary()
    // The background sound is the ambiance's channel, which the presets
    // above may have left at zero in this browser.
    const { setVolume } = await import('../lib/audio')
    setVolume('ambiance', 1)
    // The server keeps what it was sent, so the refetch after the save
    // reads the switch back as flipped.
    apiJson.mockImplementation(async (path, _s, init) => {
      const sent = JSON.parse(init?.body ?? '{}').studyPrefs
      if (path === '/api/profile/learning' && sent) profile = { ...profile, studyPrefs: { ...profile.studyPrefs, ...sent } }
      return {}
    })
    const screen = await mount('/profile/settings/personalize')
    await settle()
    const root = screen.container
    const presets = () => [...root.querySelectorAll('.prs-card')]
    const patches = () => apiJson.mock.calls.filter(c => c[0] === '/api/profile/learning')

    // One switch off Balanced: that preset alone, marked custom, with
    // what changed; the other two a tap away.
    expect(presets().map(c => c.dataset.preset)).toEqual(['balanced'])
    expect(presets()[0].getAttribute('aria-pressed')).toBe('true')
    expect(presets()[0].querySelector('.prs-card__badge').textContent).toBe(T.prefCustom)
    expect(presets()[0].textContent).toContain(T.prefChanges(1))
    expect(presets()[0].textContent).toContain(T.prefName.kanji_tour)

    // The switches are folded, each group saying how it stands.
    const folds = [...root.querySelectorAll('.prs-fold')]
    expect(folds.map(f => f.dataset.fold)).toEqual(['card', 'meet', 'read', 'sound'])
    const valueOf = f => f.querySelector('.prs-fold__value').textContent
    expect(folds.slice(0, 3).map(valueOf)).toEqual([T.prefAsPreset, T.prefChanges(1), T.prefAsPreset])
    expect(valueOf(folds[3])).toMatch(/%/)
    expect(root.querySelector('[data-pref]')).toBeNull()
    for (const f of folds) f.querySelector('.prs-fold__head').click()
    await vi.waitFor(() => expect(root.querySelectorAll('[data-pref]').length).toBe(8))
    expect(folds.map(f => f.querySelector('.prs-fold__head').getAttribute('aria-expanded'))).toEqual(['true', 'true', 'true', 'true'])

    const rows = [...root.querySelectorAll('[data-pref]')]
    expect(rows.map(r => r.dataset.pref)).toEqual([
      'stage_before_reveal', 'auto_reveal', 'kanji_tour', 'kana_tour', 'tour_trace', 'grammar_tour',
      'breakdown_romaji', 'ambiance',
    ])
    const switches = rows.filter(r => r.dataset.pref !== 'auto_reveal').map(r => r.querySelector('[role="switch"]'))
    // As served, the unsent ones at their defaults: rōmaji off.
    expect(switches.map(b => b.getAttribute('aria-checked'))).toEqual(['true', 'false', 'true', 'true', 'true', 'false', 'true'])
    // The delay, never chosen: off.
    const delay = rows[1].querySelector('[role="radiogroup"]')
    expect(delay.querySelector('[aria-checked="true"]').textContent).toBe(T.prefOff)
    // The volume and the language stand in the last fold.
    expect(root.querySelectorAll('.sound-mixer input[type="range"]')).toHaveLength(2)
    expect(root.querySelector('.lang-picks')).not.toBeNull()

    switches[0].click()   // the progress before the answer, off
    await vi.waitFor(() => expect(switches[0].getAttribute('aria-checked')).toBe('false'))
    expect(JSON.parse(patches()[0][2].body)).toEqual({ studyPrefs: { stage_before_reveal: false } })
    // A delay is a number on the wire.
    delay.querySelectorAll('[role="radio"]')[2].click()
    await vi.waitFor(() => expect(patches()).toHaveLength(2))
    expect(JSON.parse(patches()[1][2].body)).toEqual({ studyPrefs: { auto_reveal: 10 } })

    // The other presets, then Focused: every choice in one request, and
    // the page stands on it, all three offered again.
    root.querySelector('.prs-more').click()
    await vi.waitFor(() => expect(presets().map(c => c.dataset.preset)).toEqual(['guided', 'balanced', 'focused']))
    presets()[2].click()
    await vi.waitFor(() => expect(patches()).toHaveLength(3))
    expect(JSON.parse(patches()[2][2].body)).toEqual({ studyPrefs: { ...PRESETS.focused } })
    await vi.waitFor(() => expect(root.querySelector('.prs-card[aria-pressed="true"]').dataset.preset).toBe('focused'))
    expect(presets()).toHaveLength(3)
    expect(root.querySelector('.prs-card__badge')).toBeNull()
  })
})
