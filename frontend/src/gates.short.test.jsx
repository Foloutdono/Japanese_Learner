import { describe, it, expect, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { MemoryRouter } from 'react-router-dom'
import { LangProvider } from './LangContext'
// The faces the app draws in (main.jsx), so Practice's wells are
// measured as a learner sees them.
import '@fontsource/space-grotesk/latin-700.css'
import '@fontsource/noto-sans-jp/400.css'
import '@fontsource/noto-sans-jp/700.css'
import './index.css'

// ── 低 — the gates on a laptop's short window (plans 169, 370) ──────
// At 1280×600 the two folding screens stand whole in the window: each of
// Learn's four leaves holds its line's five levels and its foot, and
// Practice's open leaf its card, at every grade.

const { default: CARDS } = await import('./testing/practiceCards.json')
vi.mock('./lib/api', () => ({
  api: p => p,
  apiFetch: vi.fn(async path => {
    const line = path.match(/^\/api\/station\/(\w+)\/samples/)?.[1]
    return { ok: true, status: 200, json: async () => (line ? { stops: CARDS[line] } : {}) }
  }),
  apiJson: vi.fn(async () => ({})),
  apiJsonWithTimeout: vi.fn(async () => ({})),
  apiUpload: vi.fn(),
  ApiError: class extends Error {},
}))
vi.mock('./lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: { access_token: 'tok' } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    },
  },
}))
vi.mock('./lib/audio', async o => ({
  ...(await o()), playUi: vi.fn(), playAnnouncement: vi.fn(), playClick: vi.fn(),
}))
vi.mock('./stores/boarding', () => ({ board: commit => commit() }))
// The learner's grade: N4, unless a test walks them all.
const learner = vi.hoisted(() => ({ grade: 'N4' }))
vi.mock('./stores/profileSummary', async (o) => ({
  ...(await o()),
  useProfileSummary: () => ({ jlptLevel: 'N4' }),
  useProfileSummaryState: () => ({ summary: { jlptLevel: learner.grade }, failed: false }),
}))
vi.mock('./stores/departure', async (o) => ({ ...(await o()), beginDeparture: vi.fn() }))
// The distance on each line: kana finished, vocab N5 met but not yet
// learned.
const STATS = {
  items: {
    kana: Object.fromEntries(['hiragana_basic', 'hiragana_combos', 'katakana_basic', 'katakana_combos'].map(k => [k, { total: 40, learned: 40, started: 40, score: 1 }])),
    vocab: { N5: { total: 600, learned: 60, started: 180, score: 0.2 }, N4: { total: 640 }, N3: { total: 1700 }, N2: { total: 1760 }, N1: { total: 3200 } },
  },
}
vi.mock('./stores/stats', async (o) => ({ ...(await o()), useStats: () => ({ data: STATS, failed: false }) }))
globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })

const { default: PracticeScreen } = await import('./screens/PracticeScreen')
const { default: LearnScreen } = await import('./screens/LearnScreen')

const settle = async (ms = 700) => {
  await new Promise(r => setTimeout(r, ms))
  await Promise.all(document.getAnimations()
    .filter(a => a.effect?.getComputedTiming().iterations !== Infinity)
    .map(a => a.finished.catch(() => {})))
}
function framed(path, screen) {
  return render(
    <LangProvider>
      <MemoryRouter initialEntries={[path]}>
        <div className="phone phone--desk">
          <div className="phone__content">{screen}</div>
        </div>
      </MemoryRouter>
    </LangProvider>
  )
}
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)]
const box = el => el.getBoundingClientRect()

describe('the gates on a short window', () => {
  it('holds each of Learn\'s leaves whole, its rows and its foot in the window', async () => {
    await framed('/learn', <LearnScreen session={{ access_token: 'tok' }} />)
    await settle()
    const leaves = $$('.lrn-screen > .byobu__leaf')
    expect(leaves).toHaveLength(4)
    for (const leaf of leaves) {
      const b = box(leaf)
      const name = box(leaf.querySelector('.lrn-leaf__name'))
      expect(name.top).toBeGreaterThanOrEqual(b.top)
      expect(box(leaf.querySelector('.lrn-leaf__go')).bottom).toBeLessThanOrEqual(b.bottom)
    }
    expect(box(document.querySelector('.lrn-decks')).bottom).toBeLessThanOrEqual(window.innerHeight + 1)
    expect(document.scrollingElement.scrollHeight).toBeLessThanOrEqual(window.innerHeight + 1)
  })

  it('stands Practice\'s screen in the window, the open leaf\'s card whole at every grade', async () => {
    try {
      for (const grade of ['N5', 'N4', 'N3', 'N2', 'N1']) {
        learner.grade = grade
        const screen = await framed('/practice', <PracticeScreen />)
        await settle(400)
        await document.fonts.ready
        expect(document.scrollingElement.scrollHeight, grade).toBeLessThanOrEqual(window.innerHeight + 1)
        for (const door of $$('.prc-leaf__door')) {
          door.click()
          await settle(120)
          const leaf = door.closest('.byobu__leaf')
          const paper = leaf.querySelector('.prc-spec')
          const what = `${grade} ${door.textContent}`
          expect(paper.textContent, what).not.toBe('')
          expect(paper.scrollHeight, what).toBeLessThanOrEqual(paper.clientHeight + 1)
          expect(paper.scrollWidth, what).toBeLessThanOrEqual(paper.clientWidth + 1)
          expect(box(leaf.querySelector('.prc-leaf__foot')).bottom, what).toBeLessThanOrEqual(box(leaf).bottom)
        }
        await screen.unmount()
      }
    } finally {
      learner.grade = 'N4'
    }
  }, 40000)
})
