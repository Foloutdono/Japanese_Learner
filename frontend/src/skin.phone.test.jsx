import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { LangProvider } from './LangContext'
import { pastStyle } from './testing/boardingStyle'
import './index.css'

// ── 衣替え — where the style is chosen, at 390×844 (plan 358) ────
// The boarding asks it first and Réglages › Affichage offers it again.
// Pinned here: that a style touched is on the screen at once, that only
// a pick keeps one, that both answers can be reached and read by a thumb
// and a keyboard, and that the station is what is worn unasked.
const patched = []
vi.mock('./lib/api', () => ({
  api: p => p,
  apiFetch: vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) })),
  apiJson: vi.fn(async (path, _session, init) => {
    if (init?.method === 'PATCH') patched.push([path, JSON.parse(init.body)])
    return {}
  }),
  apiJsonWithTimeout: vi.fn(async () => ({})),
  apiUpload: vi.fn(),
  ApiError: class extends Error {},
}))
vi.mock('./lib/supabase', () => ({
  supabase: { auth: {
    getSession: async () => ({ data: { session: { access_token: 'tok' } } }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    signOut: vi.fn(),
  } },
}))
const heard = vi.hoisted(() => [])
vi.mock('./lib/audio', async o => {
  const wearing = () => document.documentElement.getAttribute('data-skin') ?? 'station'
  return { ...(await o()), playUi: vi.fn(k => heard.push([k, wearing()])), playClick: vi.fn(), playToggle: vi.fn(() => heard.push(['toggle', wearing()])) }
})

const { default: BoardingFlow } = await import('./screens/BoardingFlow')
const { default: SettingsScreen } = await import('./screens/SettingsScreen')
const { default: Welcome } = await import('./components/boarding/Welcome')

// Waited for, never slept on: four lanes on four cores outrun a fixed wait.
const until = fn => vi.waitFor(fn, { timeout: 3000 })
const there = sel => until(() => expect($(sel), sel).not.toBeNull())
const $ = sel => document.querySelector(sel)
const live = sel => $(`.brd__car:not(.brd__car--out) ${sel}`)
const pick = skin => live(`[data-skin-pick="${skin}"]`)
const box = el => el.getBoundingClientRect()
const worn = () => document.documentElement.getAttribute('data-skin') ?? 'station'

beforeEach(() => {
  patched.length = 0
  heard.length = 0
  for (const key of ['jp-skin', 'jp-skin-pending']) window.localStorage.removeItem(key)
  document.documentElement.removeAttribute('data-skin')
})
afterEach(() => { document.documentElement.removeAttribute('data-skin') })

async function board(props = {}) {
  await render(
    <LangProvider>
      <BoardingFlow session={{ access_token: 'tok' }} onComplete={() => {}} {...props} />
    </LangProvider>
  )
  await there('.skn-pic')
}

describe('the boarding asks for the style first', () => {
  it('presents both over their answers, in the station, with nothing chosen and no way on', async () => {
    await board()
    expect($('.brd').dataset.step).toBe('style')
    expect(worn()).toBe('station')
    expect(live('.skn-pic').dataset.at).toBe('intro')
    expect(document.querySelectorAll('.brd__car .skn-pic .skn')).toHaveLength(2)
    expect(['station', 'dream'].map(s => pick(s).getAttribute('aria-pressed'))).toEqual(['false', 'false'])
    expect(live('[data-action="continue"]').disabled).toBe(true)
    // The first question, with nowhere behind it to go back to.
    expect($('button.brd__back')).toBeNull()
    // The answers are there while the picture plays, each under a thumb,
    // whole on the screen.
    for (const skin of ['station', 'dream']) {
      expect(box(pick(skin)).height).toBeGreaterThanOrEqual(56)
      expect(box(pick(skin)).bottom).toBeLessThan(box(live('.brd__foot')).top)
      expect(pick(skin).textContent.length).toBeGreaterThan(10)
    }
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(390)
  })

  it('puts on the style touched at once, says it in its own voice, and keeps it', async () => {
    await board()
    pick('dream').click()
    await until(() => expect(pick('dream').getAttribute('aria-pressed')).toBe('true'))
    expect(worn()).toBe('dream')
    expect(live('.skn-pic').dataset.at).toBe('dream')
    expect(heard).toContainEqual(['click-mode-selection', 'dream'])
    expect(window.localStorage.getItem('jp-skin')).toBe('dream')
    await vi.waitFor(() => expect(patched).toContainEqual(['/api/profile/learning', { uiSkin: 'dream' }]))
    // And back, as freely.
    pick('station').click()
    await until(() => expect(pick('station').getAttribute('aria-pressed')).toBe('true'))
    expect(worn()).toBe('station')
    expect(live('.skn-pic').dataset.at).toBe('station')
    await vi.waitFor(() => expect(patched.at(-1)).toEqual(['/api/profile/learning', { uiSkin: 'station' }]))
  })

  it('goes on in the style picked, which Back still finds chosen', async () => {
    await board()
    await pastStyle('dream')
    expect($('.brd').dataset.step).toBe('kana')
    expect(worn()).toBe('dream')
    $('button.brd__back').click()
    await vi.waitFor(() => expect($('.brd').dataset.step).toBe('style'))
    await vi.waitFor(() => expect($('.brd__car--out')).toBeNull(), { timeout: 3000 })
    expect(pick('dream').getAttribute('aria-pressed')).toBe('true')
    // Presented once: the picture stands on the answer.
    expect(live('.skn-pic').dataset.at).toBe('dream')
  })

  it('keeps nothing of a rehearsal', async () => {
    await board({ dryRun: true })
    pick('dream').click()
    await until(() => expect(pick('dream').getAttribute('aria-pressed')).toBe('true'))
    expect(worn()).toBe('dream')
    expect(window.localStorage.getItem('jp-skin')).toBeNull()
    expect(patched).toEqual([])
  })
})

describe('the Welcome wears the style', () => {
  it('stands 辻 over the lake in Dream lake, both doors under it', async () => {
    document.documentElement.setAttribute('data-skin', 'dream')
    await render(<LangProvider><Welcome onBoard={() => {}} onSignIn={() => {}} /></LangProvider>)
    await there('.brd-lake__mark')
    expect(getComputedStyle($('.brd-lake__mark')).backgroundImage).toContain('/skin/dream/')
    expect($('h1').textContent).toBe('Tsuji')
    for (const door of ['board', 'sign-in']) expect($(`[data-action="${door}"]`)).not.toBeNull()
    expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(844)
  })

  it('is what it always was in the station', async () => {
    await render(<LangProvider><Welcome onBoard={() => {}} onSignIn={() => {}} /></LangProvider>)
    await there('[data-action="board"]')
    expect($('.brd-lake')).toBeNull()
  })
})

describe('Réglages › Affichage offers the style', () => {
  const picks = () => [...document.querySelectorAll('[data-skin-pick]')]
  async function open() {
    await render(
      <LangProvider>
        <MemoryRouter initialEntries={['/profile/settings/display']}>
          <Routes><Route path="/profile/settings/:page" element={<SettingsScreen session={{ access_token: 'tok' }} />} /></Routes>
        </MemoryRouter>
      </LangProvider>
    )
    await there('[data-skin-pick]')
  }

  it('as two radios side by side, each a drawing of itself, the station checked', async () => {
    await open()
    expect(picks().map(b => b.getAttribute('role'))).toEqual(['radio', 'radio'])
    expect(picks().map(b => b.getAttribute('aria-checked'))).toEqual(['true', 'false'])
    const [a, b] = picks().map(box)
    expect(a.right).toBeLessThanOrEqual(b.left)
    expect(Math.abs(a.width - b.width)).toBeLessThan(1)
    expect(document.querySelectorAll('.skin-mini .skn')).toHaveLength(2)
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(390)
  })

  it('and puts the one picked on, heard in itself and kept on the account', async () => {
    await open()
    picks()[1].click()
    await until(() => expect(picks().map(b => b.getAttribute('aria-checked'))).toEqual(['false', 'true']))
    expect(worn()).toBe('dream')
    expect(heard).toContainEqual(['toggle', 'dream'])
    await vi.waitFor(() => expect(patched).toContainEqual(['/api/profile/learning', { uiSkin: 'dream' }]))
    // The same one again is not a second choice.
    picks()[1].click()
    await new Promise(r => setTimeout(r, 200))
    expect(patched).toHaveLength(1)
  })
})
