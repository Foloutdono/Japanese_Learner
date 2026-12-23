import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import { LangProvider } from './LangContext'
import { StageFrame } from './components/chrome/Shell'
import './index.css'

// ── 遊び — the solo games on the desk (plan 358) ───────────────────
// The rail's gate of games is the duels' hall, the six under it; the
// phone's path leads there. A game with a keyboard sets its board beside
// it, whole on the shortest desk, and is typed on the computer's own keys.

const deal = { rows: 9, cols: 9, words: [
  { written: 'さくら', kana: 'さくら', cells: 'さくら', meaning: 'cherry', row: 0, col: 0, across: true },
  { written: 'さ', kana: 'さ', cells: 'さしすせそたちつて', meaning: 'tall', row: 0, col: 0, across: false },
] }
vi.mock('./lib/api', async o => ({ ...(await o()), apiJson: vi.fn(async () => deal) }))
vi.mock('./lib/audio', async o => ({ ...(await o()), playClick: vi.fn(), playUi: vi.fn(), playCorrect: vi.fn(), playWrong: vi.fn(), playArrival: vi.fn() }))
vi.mock('./stores/duels', () => ({ useDuels: () => ({ data: null, failed: true }), refreshDuels: vi.fn() }))
vi.mock('./stores/gameRecords', () => ({ useGameRecords: () => null, forgetGameRecords: vi.fn() }))
globalThis.fetch = vi.fn().mockRejectedValue(new Error('no backend'))

const { default: PracticeScreen } = await import('./screens/PracticeScreen')
const { default: DuelsScreen } = await import('./screens/DuelsScreen')
const { default: GameRun } = await import('./screens/GameRun')

const settle = (ms = 200) => new Promise(r => setTimeout(r, ms))
const $$ = sel => [...document.querySelectorAll(sel)]
function Where() {
  return <p className="where">{useLocation().pathname}</p>
}
/** Everything that arrives has arrived. */
const landed = () => Promise.all(document.getAnimations().filter(a => a.effect.getComputedTiming().endTime !== Infinity).map(a => a.finished.catch(() => {})))
async function mount(at) {
  await render(
    <LangProvider>
      <MemoryRouter initialEntries={[at]}>
        <Routes>
          <Route path="/practice/games" element={<PracticeScreen side="games" />} />
          <Route path="/profile/duels" element={<DuelsScreen />} />
          <Route element={<StageFrame />}><Route path="/practice/games/:game/:level" element={<GameRun />} /></Route>
        </Routes>
        <Where />
      </MemoryRouter>
    </LangProvider>
  )
  await settle()
  await landed()
}
beforeEach(() => { localStorage.setItem('lang', 'en') })

describe('the games on the desk', () => {
  it('are in the duels’ hall, three to a row', async () => {
    await mount('/practice/games')
    expect(document.querySelector('.where').textContent).toBe('/profile/duels')
    const tops = $$('.gms-solo .plate').map(p => Math.round(p.getBoundingClientRect().top))
    expect(tops).toHaveLength(6)
    expect(new Set(tops).size).toBe(2)
  })

  it('set the board beside the keys, whole on 1280×600, and take the computer’s keys', async () => {
    await page.viewport(1280, 600)
    await mount('/practice/games/crossword/N5')
    const [grid, dock] = ['.gms-grid', '.gms-dock'].map(s => document.querySelector(s).getBoundingClientRect())
    expect(grid.right).toBeLessThan(dock.left)
    for (const r of [grid, dock]) expect(r.bottom).toBeLessThanOrEqual(600)
    await userEvent.keyboard('sakura')
    await settle()
    expect($$('.gms-cell--right').map(c => c.textContent.replace(/\d/g, ''))).toEqual(['さ', 'く', 'ら'])
  })
})
