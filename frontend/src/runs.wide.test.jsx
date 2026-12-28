import { describe, it, expect, vi, afterEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'
import { MemoryRouter } from 'react-router-dom'
import { LangProvider } from './LangContext'
import './index.css'

// ── 机 — the run's card on a wide window (plans 123, 370) ──────────
// The card and the page beside it are one spread, centred in the window
// however wide it is: closed, a page of its own width in the middle; open,
// two pages meeting at the fold, as wide as the spread allows and never
// wider than a line can be read. The level-up is the run's own scene over
// the card, and stands in no column.

vi.mock('./lib/audio', async o => ({
  ...(await o()),
  playUi: vi.fn(), playClick: vi.fn(), playPassClip: vi.fn(), playLevelUp: vi.fn(),
}))
vi.mock('./lib/api', () => ({
  api: p => p,
  apiFetch: vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ results: [] }) })),
  apiJson: vi.fn(async () => ({})),
  apiJsonWithTimeout: vi.fn(async () => ({})),
  apiUpload: vi.fn(),
  ApiError: class extends Error {},
}))
globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })

const { StudyStage } = await import('./components/study/StudyStage')
const { SessionPanel } = await import('./components/study/SessionPanel')
const { default: RatingBar } = await import('./components/study/RatingBar')

const settle = (ms = 150) => new Promise(r => setTimeout(r, ms))
const $ = s => document.querySelector(s)
const box = s => $(s).getBoundingClientRect()

function Run({ toast, open = false }) {
  return (
    <LangProvider>
      <MemoryRouter>
        <StudyStage where="Kanji" onLeave={() => {}} leaveLabel="Kanji" pass={false} records toast={toast} onToastDone={() => {}}
          side={open ? <div className="desk-pane">station</div> : <SessionPanel />} sideLabel="This run">
          <div className="prompt-card"><span>駅</span></div>
          <RatingBar active={open} onRate={() => {}} />
        </StudyStage>
      </MemoryRouter>
    </LangProvider>
  )
}

afterEach(async () => {
  delete document.documentElement.dataset.chrome
  await page.viewport(1440, 900)
})

async function mountAt(w, h, props = {}) {
  await page.viewport(w, h)
  document.documentElement.dataset.chrome = 'stage'
  await render(<Run {...props} />)
  // The card dealt, or its page turned.
  await settle(600)
}

const SIZES = [[1920, 1080], [1440, 900], [1280, 800]]
const middle = b => (b.left + b.right) / 2

describe('the run\'s card, closed and open', () => {
  it.each(SIZES)('is one page in the middle at %d×%d until it is turned', async (w, h) => {
    await mountAt(w, h)
    expect(getComputedStyle($('.desk-run__side')).display).toBe('none')
    const [card, screen, foot] = ['.stage', '.screen', '.desk-run__foot'].map(box)
    expect(Math.abs(middle(card) - middle(screen))).toBeLessThan(1.5)
    expect(card.width).toBeLessThanOrEqual(760)
    expect(foot.bottom).toBeLessThanOrEqual(h + 1)
    expect(card.bottom).toBeLessThanOrEqual(foot.top + 1)
  })

  it.each(SIZES)('opens at %d×%d as two pages meeting at the fold, centred, the ratings across them', async (w, h) => {
    await mountAt(w, h, { open: true })
    const [a, b, screen, keys] = ['.stage', '.desk-run__side', '.screen', '.rating-bar'].map(box)
    expect(Math.abs(b.left - a.right)).toBeLessThanOrEqual(1)
    expect(a.top).toBeCloseTo(b.top, 0)
    expect(a.height).toBeCloseTo(b.height, 0)
    expect(Math.abs((a.left + b.right) / 2 - middle(screen))).toBeLessThan(1.5)
    expect(b.right - a.left).toBeLessThanOrEqual(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--desk-spread-w')) + 1)
    // The keys as wide as what they rate.
    expect(keys.left).toBeCloseTo(a.left, 0)
    expect(keys.right).toBeCloseTo(b.right, 0)
  })
})

describe('the level-up on a run\'s desk (plans 142, 173, 370)', () => {
  it('stands over the card, whole in the window, its print inside its edge', async () => {
    await mountAt(1920, 1080, { toast: { id: 1, amount: 20, leveledUp: true, newLevel: 13 } })
    await Promise.all($('.levelup').getAnimations().map(a => a.finished))
    const card = box('.levelup .pcard')
    expect($('.desk-run__side .levelup')).toBeNull()
    expect(card.left).toBeGreaterThanOrEqual(0)
    expect(card.right).toBeLessThanOrEqual(1920)
    expect(card.bottom).toBeLessThanOrEqual(1080)
    expect(card.height).toBeCloseTo(card.width * 172 / 272, 0)
    for (const el of document.querySelectorAll('.levelup .pcf__row, .levelup .pcf__who')) {
      const r = el.getBoundingClientRect()
      expect(r.left).toBeGreaterThanOrEqual(card.left - 0.5)
      expect(r.right).toBeLessThanOrEqual(card.right + 0.5)
    }
  })
})
