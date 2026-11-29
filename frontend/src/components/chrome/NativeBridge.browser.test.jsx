// ── 車両 — the shell's listeners, bound once ──────────────────
// The widget's Depart starts the app on its run. NativeBridge bound the
// openings again whenever the path moved (react-router's `navigate` is
// a new function at every path), each binding read the start's link
// again, and the learner was boarded again on every way out of the run.
// lib/native.js reads that link once a run now; this pins the other
// half: the listeners are bound once, and still read the path and the
// router of the moment.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { MemoryRouter, Routes, Route, useLocation, useNavigate } from 'react-router-dom'

const openings = []
const backButtons = []
const bindOpenings = vi.fn(async fn => { openings.push(fn); return () => {} })
const bindBackButton = vi.fn(async fn => { backButtons.push(fn); return () => {} })
const exitApp = vi.fn()
// The day's lanes as the Today store last answered them.
const peekToday = vi.fn()

vi.mock('../../lib/platform', async importOriginal => ({
  ...(await importOriginal()),
  isNative: () => true,
  nativePlatform: () => 'android',
  bindOpenings: fn => bindOpenings(fn),
  bindBackButton: fn => bindBackButton(fn),
  bindResume: async () => () => {},
  exitApp: () => exitApp(),
  syncNudges: async () => {},
  syncAgenda: async () => {},
  updateWidget: async () => {},
}))
vi.mock('../../stores/profileSummary', () => ({
  useProfileSummaryState: () => ({ summary: { notifications: false, reminderTime: null } }),
}))
vi.mock('../../stores/today', () => ({
  useTodaySummary: () => ({ data: null, at: 0 }),
  refreshToday: async () => {},
  peekToday: () => peekToday(),
}))
vi.mock('../../stores/agenda', () => ({
  useAgenda: () => ({ blocks: null }),
  refreshAgenda: () => {},
}))
vi.mock('../../LangContext', () => ({ useLang: () => ({ t: {}, lang: 'en' }) }))
vi.mock('../../lib/track', () => ({ track: () => {} }))

const { NativeBridge } = await import('./NativeBridge')

function Harness() {
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  return (
    <>
      <NativeBridge />
      <output data-testid="path">{pathname}</output>
      <output data-testid="search">{search}</output>
      <button type="button" onClick={() => navigate('/today')}>leave</button>
      <button type="button" onClick={() => navigate('/practice')}>practice</button>
      <Routes>
        <Route path="*" element={<p>screen</p>} />
      </Routes>
    </>
  )
}

const mount = () => render(
  <MemoryRouter initialEntries={['/today']}>
    <Harness />
  </MemoryRouter>,
)

beforeEach(() => {
  openings.length = 0
  backButtons.length = 0
  bindOpenings.mockClear()
  bindBackButton.mockClear()
  exitApp.mockClear()
  // Every lane a main one: the widget's Depart boards the whole day.
  peekToday.mockReset()
  peekToday.mockReturnValue({ lanes: [{ id: 'a', main: true, due: 2, new: 0 }] })
  localStorage.removeItem('tsuji.gateMain')
})

describe('NativeBridge', () => {
  it('binds the openings once, however often the path moves', async () => {
    const screen = await mount()
    await vi.waitFor(() => expect(openings).toHaveLength(1))

    // The widget's Depart boards the run ...
    openings[0]({ to: '/today/run', via: 'widget' })
    await expect.element(screen.getByTestId('path')).toHaveTextContent('/today/run')

    // ... and the learner can leave it, and go anywhere after.
    await screen.getByRole('button', { name: 'leave' }).click()
    await expect.element(screen.getByTestId('path')).toHaveTextContent(/^\/today$/)
    await screen.getByRole('button', { name: 'practice' }).click()
    await expect.element(screen.getByTestId('path')).toHaveTextContent('/practice')

    expect(bindOpenings).toHaveBeenCalledTimes(1)
  })

  it('binds the back button once, and it reads the path of the moment', async () => {
    const screen = await mount()
    await vi.waitFor(() => expect(backButtons).toHaveLength(1))

    openings[0]({ to: '/today/run', via: 'widget' })
    await expect.element(screen.getByTestId('path')).toHaveTextContent('/today/run')

    // In the run, back steps out of it, to the gate behind.
    backButtons[0]({ canGoBack: true })
    await expect.element(screen.getByTestId('path')).toHaveTextContent(/^\/today$/)
    expect(exitApp).not.toHaveBeenCalled()

    // At the gate's root, back leaves the app. The path reaches the
    // listener in an effect, after the commit the DOM already shows.
    await new Promise(r => setTimeout(r, 50))
    backButtons[0]({ canGoBack: true })
    expect(exitApp).toHaveBeenCalledTimes(1)
    expect(bindBackButton).toHaveBeenCalledTimes(1)
  })

  // Plan 339: the widget counts the main cards, so its Depart boards them.
  it('boards the main cards alone from the widget\u2019s Depart', async () => {
    peekToday.mockReturnValue({ lanes: [
      { id: 'v', main: true, due: 5, new: 1 },
      { id: 'w', main: false, due: 4, new: 0 },
      { id: 'k', main: true, due: 2, new: 0 },
    ] })
    const screen = await mount()
    await vi.waitFor(() => expect(openings).toHaveLength(1))
    openings[0]({ to: '/today/run', via: 'widget' })
    await expect.element(screen.getByTestId('path')).toHaveTextContent('/today/run')
    // The lanes ride in the query; the other mode's lane is not in it.
    await expect.element(screen.getByTestId('search')).toHaveTextContent(`?lanes=${encodeURIComponent('v,k')}`)
  })

  it('boards the whole day from the widget once the learner has left the main cards', async () => {
    localStorage.setItem('tsuji.gateMain', '0')
    peekToday.mockReturnValue({ lanes: [
      { id: 'v', main: true, due: 5, new: 1 },
      { id: 'w', main: false, due: 4, new: 0 },
    ] })
    const screen = await mount()
    await vi.waitFor(() => expect(openings).toHaveLength(1))
    openings[0]({ to: '/today/run', via: 'widget' })
    await expect.element(screen.getByTestId('path')).toHaveTextContent('/today/run')
    await expect.element(screen.getByTestId('search')).toHaveTextContent(/^$/)
  })

  it('opens the gate rather than the whole day when the lanes do not come, or none is a main one', async () => {
    const screen = await mount()
    await vi.waitFor(() => expect(openings).toHaveLength(1))
    peekToday.mockReturnValue(null)
    openings[0]({ to: '/today/run', via: 'widget' })
    await vi.waitFor(() => expect(peekToday).toHaveBeenCalled())
    await expect.element(screen.getByTestId('path')).toHaveTextContent(/^\/today$/)

    peekToday.mockReturnValue({ lanes: [{ id: 'w', main: false, due: 4, new: 0 }] })
    openings[0]({ to: '/today/run', via: 'widget' })
    await expect.element(screen.getByTestId('path')).toHaveTextContent(/^\/today$/)
  })

  it('leaves the other doors as they were', async () => {
    peekToday.mockReturnValue({ lanes: [{ id: 'w', main: false, due: 4, new: 0 }] })
    const screen = await mount()
    await vi.waitFor(() => expect(openings).toHaveLength(1))
    // The notification's Depart is the train's own, not the widget's.
    openings[0]({ to: '/today/run', via: 'depart' })
    await expect.element(screen.getByTestId('path')).toHaveTextContent('/today/run')
  })
})
