import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { LangProvider } from './LangContext'
import './index.css'

// ── 余白 — the room at the foot of a phone's screen ─────────────────
// What ends a page stands clear of the tab bar, and what ends a sheet
// clear of the screen's edge, or the last row is the hardest to press.
// The duels' three pages ended on the bar itself, and Today's sheets
// (missions, a feature's news, the referral, a rating) on the edge: their
// class dropped the sheet's own room for a docked foot that only three of
// them carry. Held here on the classes, with content longer than the
// screen, at the owner's 360×725.

vi.mock('./lib/api', async o => ({
  ...(await o()),
  apiFetch: vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) })),
  apiJson: vi.fn(async () => ({})),
}))
vi.mock('./lib/audio', async o => ({ ...(await o()), playUi: vi.fn(), playClick: vi.fn() }))
globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })

const { Shell } = await import('./components/chrome/Shell')
const { Sheet } = await import('./components/chrome/Sheet')

const $ = sel => document.querySelector(sel)
const settle = (ms = 200) => new Promise(r => setTimeout(r, ms))
const token = name => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name))

beforeEach(async () => { await page.viewport(360, 725) })
afterEach(async () => {
  document.scrollingElement.scrollTop = 0
  document.documentElement.removeAttribute('data-skin')
  await page.viewport(390, 844)
})

const mount = children => render(
  <LangProvider>
    <MemoryRouter initialEntries={['/profile/x']}>
      <Routes><Route element={<Shell />}><Route path="/profile/x" element={children} /></Route></Routes>
    </MemoryRouter>
  </LangProvider>
)

describe('a page of the shell', () => {
  it.each([
    ['the duels, their friends and their board', 'pvp'],
    ['the tickets', 'tkb'],
  ])('%s: ends clear of the tab bar', async (_, name) => {
    await mount(<main id="main-content" className={name}><div style={{ height: 1400, flex: 'none' }} /><p className="last" style={{ margin: 0 }}>Fin</p></main>)
    await settle()
    document.scrollingElement.scrollTop = 1e6
    await settle(60)
    const gap = $('.tabbar').getBoundingClientRect().top - $('.last').getBoundingClientRect().bottom
    // The bar's own hairline and its half pixels are the one given away.
    expect(gap).toBeGreaterThanOrEqual(token('--sp-6') - 2)
  })
})

describe('a sheet of Today’s', () => {
  const sheet = foot => mount(
    <Sheet open className="tdy-sheet" title="Missions" onClose={() => {}}>
      <div style={{ height: 1400 }} />
      {foot ? <div className="tdy-sheet__foot"><p className="last">Fin</p></div> : <p className="last" style={{ margin: 0 }}>Fin</p>}
    </Sheet>
  )
  const scrolled = async () => {
    await settle(500)
    const panel = $('[role="dialog"]')
    panel.scrollTop = 1e6
    await settle(60)
    return panel
  }

  for (const skin of ['station', 'dream']) {
    it(`keeps its room under what ends it (${skin})`, async () => {
      if (skin === 'dream') document.documentElement.setAttribute('data-skin', 'dream')
      await sheet(false)
      const panel = await scrolled()
      const gap = panel.getBoundingClientRect().bottom - $('.last').getBoundingClientRect().bottom
      expect(gap).toBeGreaterThanOrEqual(token('--sp-5') - 1)
    })
  }

  it('leaves the room to its docked foot when it has one', async () => {
    await sheet(true)
    const panel = await scrolled()
    expect(getComputedStyle(panel).paddingBottom).toBe('0px')
    expect(panel.getBoundingClientRect().bottom - $('.tdy-sheet__foot').getBoundingClientRect().bottom).toBeLessThanOrEqual(2)
  })
})
