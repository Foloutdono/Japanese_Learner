import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { LangProvider } from '../LangContext'
import { StageFrame } from '../components/chrome/Shell'
import '../index.css'

// ── 練習帳 — a kanji written on the owner's phone (360×725) ───────────
// The board is what the screen is for, so it stands whole on it as the
// kanji opens and as it is written. A kanji of many meanings pushed it
// under the fold: 発 has eight in French, five lines of the card.

const HATSU = {
  char: '発', level: 'N4', words: [],
  meaning: 'départ; décharge; dégagement; publier; émettre; partir de; divulguer; compteur de coups de feu',
  readings: 'ハツ・ホツ・た.つ・あば.く・おこ.る・つか.わす・はな.つ',
  strokes: ['M26,20L48,16', 'M20,34L36,46', 'M78,10L68,22', 'M50,18L14,62'],
}
vi.mock('../lib/api', async o => ({
  ...(await o()),
  apiFetch: vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) })),
  apiJson: vi.fn(async path => (path.startsWith('/api/drill/kanji') ? { kanji: [HATSU], cells: 16, traced: 2 } : {})),
}))
vi.mock('../lib/audio', async o => ({ ...(await o()), playUi: vi.fn(), playClick: vi.fn() }))
globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })

const { default: DrillRun } = await import('./DrillRun')

const $ = sel => document.querySelector(sel)
const box = sel => $(sel).getBoundingClientRect()
const root = document.documentElement

beforeEach(async () => { await page.viewport(360, 725) })
afterEach(async () => {
  root.removeAttribute('data-skin')
  document.scrollingElement.scrollTop = 0
  await page.viewport(390, 844)
})

describe('the drill on a phone', () => {
  it.each(['station', 'dream'])('stands the whole board on the screen under a kanji of many meanings (%s)', async skin => {
    if (skin === 'dream') root.setAttribute('data-skin', 'dream')
    await render(
      <LangProvider>
        <MemoryRouter initialEntries={['/practice/drill/run?k=発']}>
          <Routes><Route element={<StageFrame />}><Route path="/practice/drill/run" element={<DrillRun session={{}} />} /></Route></Routes>
        </MemoryRouter>
      </LangProvider>
    )
    await vi.waitFor(() => expect($('.drl-go')).not.toBeNull())
    await document.fonts.ready
    // The first meanings, whole, on two lines at most.
    const gloss = $('.drl-card__gloss')
    expect([...gloss.querySelectorAll('.gloss__item')].map(el => el.textContent.replace(/^·/, ''))).toEqual(['Départ', 'décharge', 'dégagement'])
    const line = document.createElement('span')
    line.className = 'drl-card__gloss'
    line.textContent = 'a'
    gloss.after(line)
    const one = line.getBoundingClientRect().height
    line.remove()
    expect(gloss.getBoundingClientRect().height).toBeLessThanOrEqual(2 * one + 1)

    const floor = () => box('.lvlbar, .run-floor').top
    expect(box('.gt-board').bottom).toBeLessThanOrEqual(floor())
    $('.drl-go').click()
    await vi.waitFor(() => expect($('.gt-start')).not.toBeNull())
    expect(document.scrollingElement.scrollTop).toBe(0)
    expect(box('.gt-board').bottom).toBeLessThanOrEqual(floor())
  })
})
