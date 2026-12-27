import { describe, it, expect, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { MemoryRouter } from 'react-router-dom'
import { LangProvider } from './LangContext'
// The faces the app draws in (main.jsx), so a leaf's name and its card
// break where a learner sees them break.
import '@fontsource/space-grotesk/latin-700.css'
import '@fontsource/noto-sans-jp/400.css'
import '@fontsource/noto-sans-jp/700.css'
import './index.css'

// ── 机 — the Practice gate on a laptop (plans 165, 254, 370) ─────────
// The `wide` lane: a laptop's 1440×900. The eight platforms are one
// folding screen in the window, one leaf open, and its card is whole at
// every grade, on every platform. The desk's tightest is
// screens/PracticeScreen.desktop.test.jsx, the short window's
// gates.short.test.jsx.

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
const learner = vi.hoisted(() => ({ grade: 'N5' }))
vi.mock('./stores/profileSummary', async (o) => ({
  ...(await o()),
  useProfileSummary: () => ({ jlptLevel: 'N5' }),
  useProfileSummaryState: () => ({ summary: { jlptLevel: learner.grade }, failed: false }),
}))
globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })

const { default: PracticeScreen } = await import('./screens/PracticeScreen')
const LEVELS = ['N5', 'N4', 'N3', 'N2', 'N1']

// Past the timer, what still arrives, waited for by its own end.
const settle = async (ms = 400) => {
  await new Promise(r => setTimeout(r, ms))
  await document.fonts.ready
  await Promise.all(document.getAnimations()
    .filter(a => a.effect?.getComputedTiming().iterations !== Infinity)
    .map(a => a.finished.catch(() => {})))
}
const box = el => el.getBoundingClientRect()
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)]
const gate = () => render(
  <LangProvider>
    <MemoryRouter initialEntries={['/practice']}>
      <div className="phone phone--desk">
        <div className="phone__content"><PracticeScreen /></div>
      </div>
    </MemoryRouter>
  </LangProvider>
)

describe('the Practice gate on a laptop (plan 370)', () => {
  it('stands the eight leaves in the window, every card whole at every grade', async () => {
    try {
      for (const level of LEVELS) {
        learner.grade = level
        const screen = await gate()
        await settle()
        expect(document.scrollingElement.scrollHeight, level).toBeLessThanOrEqual(window.innerHeight + 1)
        const doors = $$('.prc-leaf__door')
        expect(doors).toHaveLength(8)
        for (const door of doors) {
          door.click()
          await settle(120)
          const leaf = door.closest('.byobu__leaf')
          const what = `${level} ${door.textContent}`
          expect($$('.prc-leaf--open'), what).toHaveLength(1)
          const paper = leaf.querySelector('.prc-spec')
          expect(paper.textContent, what).not.toBe('')
          expect(paper.scrollHeight, what).toBeLessThanOrEqual(paper.clientHeight + 1)
          expect(paper.scrollWidth, what).toBeLessThanOrEqual(paper.clientWidth + 1)
          expect(box(leaf.querySelector('.prc-leaf__foot')).bottom, what).toBeLessThanOrEqual(box(leaf).bottom)
        }
        await screen.unmount()
      }
    } finally {
      learner.grade = 'N5'
    }
  }, 40000)
})
