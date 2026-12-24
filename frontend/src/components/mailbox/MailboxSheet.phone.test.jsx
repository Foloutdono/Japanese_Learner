import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { LangProvider } from '../../LangContext'
import '../../index.css'

// ── 郵便受け — the mailbox on a phone (plan 347) ────────────────────
// The envelope beside the HUD's gear wears the summary's count and
// opens the sheet; the sheet sets the featured letter large, the rest in
// New and Earlier, and a row turns it to the letter, which marks it read.

const summaryRef = { current: { level: 12, xp: 1200, xpPrevLevel: 1000, xpForNext: 1500, username: 'Aiko', mailboxUnread: 2 } }
const refreshSummary = vi.fn()
vi.mock('../../stores/profileSummary', async (o) => ({ ...(await o()),
  useProfileSummary: () => summaryRef.current,
  useProfileSummaryState: () => ({ summary: summaryRef.current, failed: false }),
  refreshSummary: (...a) => refreshSummary(...a),
}))
const letter = (id, kind, date, unread, extra = {}) => ({ id, kind, date, title: `Title ${id}`, lead: `Lead ${id}`, body: `Body ${id}`, unread, ...extra })
const MAILBOX = {
  today: '2026-12-17',
  featured: letter('ev', 'event', '2026-12-10', true, { opens: '2026-12-20', closes: '2026-12-27' }),
  letters: [
    letter('a', 'update', '2026-12-01', true, { action: { to: '/profile', label: 'Go there' } }),
    letter('b', 'news', '2026-11-30', false),
  ],
  unread: 2,
}
const apiJson = vi.fn(async (path) => (path.startsWith('/api/mailbox?') ? MAILBOX : { unread: 1 }))
vi.mock('../../lib/api', () => ({
  api: p => p,
  apiFetch: vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) })),
  apiJson: (...a) => apiJson(...a),
  apiJsonWithTimeout: vi.fn(),
  apiUpload: vi.fn(),
  ApiError: class ApiError extends Error {},
}))
vi.mock('../../lib/supabase', () => ({
  supabase: { auth: {
    getSession: async () => ({ data: { session: { access_token: 'tok' } } }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
  } },
}))
vi.mock('../../stores/journey', () => ({
  useJourneyStatus: () => ({ data: null, failed: false }),
  refreshJourney: vi.fn(),
  seedJourneyStatus: vi.fn(),
  openStatus: vi.fn(),
}))
vi.mock('../../stores/today', () => ({
  useTodaySummary: () => ({ data: { total: 0, by_source: {}, lanes: [], next_due: null }, failed: false }),
  refreshToday: vi.fn(),
  seedTodaySummary: vi.fn(),
}))
vi.mock('../../lib/audio', async (o) => ({ ...(await o()), playClick: vi.fn() }))
globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })

const { Shell } = await import('../chrome/Shell')
const { MailboxSheet } = await import('./MailboxSheet')
const { closeMailbox } = await import('../../stores/mailbox')
const { closePass } = await import('../../stores/passSheet')
const { PassSheet } = await import('../chrome/PassSheet')

const settle = (ms = 80) => new Promise(r => setTimeout(r, ms))
const session = { access_token: 'tok' }

function mount() {
  localStorage.setItem('lang', 'en')
  return render(
    <LangProvider>
      <MemoryRouter initialEntries={['/today']}>
        <Routes>
          <Route element={<Shell />}>
            <Route path="/today" element={<main id="main-content">today</main>} />
            <Route path="/profile" element={<main id="main-content">profile</main>} />
          </Route>
        </Routes>
        <PassSheet />
        <MailboxSheet session={session} />
      </MemoryRouter>
    </LangProvider>,
  )
}

// The pass's door, then its row (plan 361): the pass closes behind it.
async function openFromPass() {
  document.querySelector('.hud__pass').click()
  await settle(300)
  document.querySelector('[data-action="pass-mailbox"]').click()
  await settle(300)
  expect(document.querySelector('.psh')).toBeNull()
}

describe('the mailbox (plan 347)', () => {
  beforeEach(() => { closePass(); closeMailbox(); apiJson.mockClear(); refreshSummary.mockClear() })

  it('waits behind a dot on the pass, counted in its sheet, and asks nothing until opened', async () => {
    mount()
    await settle()
    expect(document.querySelector('.hud__pass .hud__dot')).not.toBeNull()
    expect(document.querySelector('.hud__pass').getAttribute('aria-label')).toContain('2')
    document.querySelector('.hud__pass').click()
    await settle(300)
    expect(document.querySelector('[data-action="pass-mailbox"] .sheet-row__value').textContent).toContain('2')
    expect(apiJson).not.toHaveBeenCalled()
    expect(document.querySelector('.mbx-sheet')).toBeNull()
  })

  it('opens on the featured letter, then New and Earlier', async () => {
    mount()
    await settle()
    await openFromPass()
    expect(apiJson.mock.calls[0][0]).toBe('/api/mailbox?lang=en')
    const sheet = document.querySelector('.mbx-sheet')
    expect(sheet.querySelector('.mbx-feat__title').textContent).toBe('Title ev')
    expect(sheet.querySelector('.mbx-feat__count').textContent).toBe('3 days to go')
    const groups = sheet.querySelectorAll('.mbx-group')
    expect(groups).toHaveLength(2)
    expect(groups[0].querySelectorAll('.mbx-r--new')).toHaveLength(1)
    expect(groups[1].querySelectorAll('.mbx-r--read')).toHaveLength(1)
    // Nothing leaves the phone's width.
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth)
  })

  it('reads a letter, marks it read and follows its door', async () => {
    mount()
    await settle()
    await openFromPass()
    document.querySelector('.mbx-r--new').click()
    await settle(200)
    expect(document.querySelector('.mbx-letter__title').textContent).toBe('Title a')
    const post = apiJson.mock.calls.find(c => c[0] === '/api/mailbox/read')
    expect(JSON.parse(post[2].body)).toEqual({ ids: ['a'] })
    expect(refreshSummary).toHaveBeenCalled()
    document.querySelector('.mbx-acts .btn-primary').click()
    await settle(200)
    expect(document.querySelector('.mbx-sheet')).toBeNull()
    expect(document.querySelector('#main-content').textContent).toBe('profile')
  })
})
