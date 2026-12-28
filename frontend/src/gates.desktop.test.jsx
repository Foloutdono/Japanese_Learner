import { describe, it, expect, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { MemoryRouter } from 'react-router-dom'
import { LangProvider } from './LangContext'
import './index.css'

// ── 机 — the gates laid out for the width (plan 113) ────────────
// Learn stands its four lines as the leaves of one folding screen (屏風,
// plan 370: the owner's pick A of the canvas "Tsuji: the computer version,
// redrawn"), the decks and the library one line under it. Practice stands
// its eight platforms the same way (screens/PracticeScreen.desktop.test.jsx)
// and Today is today.desktop.test.jsx.
// The phone's own column (layout.phone.test, PracticeScreen.phone.test)
// does not move.

vi.mock('./lib/api', () => ({
  api: p => p,
  apiFetch: vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) })),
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
vi.mock('./stores/profileSummary', async (o) => ({
  ...(await o()),
  useProfileSummary: () => ({ jlptLevel: 'N4' }),
  useProfileSummaryState: () => ({ summary: { jlptLevel: 'N4' }, failed: false }),
}))
const beginDeparture = vi.hoisted(() => vi.fn())
vi.mock('./stores/departure', async (o) => ({ ...(await o()), beginDeparture }))
// The distance on each line: kana finished, vocab N5 met and a tenth of
// it learned.
const STATS = {
  items: {
    kana: Object.fromEntries(['hiragana_basic', 'hiragana_combos', 'katakana_basic', 'katakana_combos'].map(k => [k, { total: 40, learned: 40, started: 40, score: 1 }])),
    vocab: { N5: { total: 600, learned: 60, started: 180, score: 0.2 }, N4: { total: 640 }, N3: { total: 1700 }, N2: { total: 1760 }, N1: { total: 3200 } },
  },
}
vi.mock('./stores/stats', async (o) => ({ ...(await o()), useStats: () => ({ data: STATS, failed: false }) }))
globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })

const { default: LearnScreen } = await import('./screens/LearnScreen')

// Past the timer, what still arrives (index.css's `arrive`) is waited
// for by its own end: a slow runner can be finishing it.
const settle = async (ms = 620) => {
  await new Promise(r => setTimeout(r, ms))
  await Promise.all(document.getAnimations()
    .filter(a => a.effect?.getComputedTiming().iterations !== Infinity)
    .map(a => a.finished.catch(() => {})))
}

// The shell's frame without the shell: the content column beside a
// rail's width of nothing, which is what the desk leaves a screen.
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
const press = (key, el = document.activeElement) => el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))

const leaves = () => $$('.lrn-screen > .byobu__leaf')
const leafOf = source => document.getElementById(`leaf-${source}`).closest('.byobu__leaf')

describe('Learn on the desk, one folding screen (plan 370)', () => {
  it('stands the four lines as four leaves side by side, edge to edge, over the decks', async () => {
    await framed('/learn', <LearnScreen />)
    await settle()
    const screen = box(document.querySelector('.lrn-screen'))
    const at = leaves().map(box)
    expect(at).toHaveLength(4)
    expect(Math.abs(at[0].left - screen.left)).toBeLessThanOrEqual(1)
    expect(Math.abs(at[3].right - screen.right)).toBeLessThanOrEqual(1)
    at.slice(1).forEach((b, i) => expect(Math.abs(b.left - at[i].right)).toBeLessThanOrEqual(1))
    expect(Math.max(...at.map(b => b.width)) - Math.min(...at.map(b => b.width))).toBeLessThanOrEqual(1)
    // Tall leaves: the screen takes the window, the decks the line under it.
    for (const b of at) expect(b.height).toBeGreaterThan(b.width)
    const decks = box(document.querySelector('.lrn-decks'))
    expect(decks.top).toBeGreaterThanOrEqual(screen.bottom)
    expect(decks.bottom).toBeLessThanOrEqual(window.innerHeight + 1)
    expect(document.scrollingElement.scrollHeight).toBeLessThanOrEqual(window.innerHeight + 1)
    // The plates, their patterned corners among them, are the phone's.
    expect(document.querySelector('.plate, .learn-desk')).toBeNull()
  })

  // One picture for the whole screen, cut to its zigzag; a leaf paints
  // only its fold on it.
  it('paints one picture across every leaf', async () => {
    await framed('/learn', <LearnScreen />)
    await settle()
    const pictures = $$('.lrn-screen .byobu__picture')
    expect(pictures).toHaveLength(1)
    expect(getComputedStyle(pictures[0]).backgroundImage).toContain('url(')
    expect(getComputedStyle(pictures[0]).clipPath).toMatch(/^polygon/)
    const screen = box(document.querySelector('.lrn-screen'))
    expect(Math.round(box(pictures[0]).width)).toBeGreaterThanOrEqual(Math.round(screen.width))
  })

  it('holds everything a leaf says inside it, at every line', async () => {
    await framed('/learn', <LearnScreen />)
    await settle()
    for (const leaf of leaves()) {
      const b = box(leaf)
      for (const el of $$('.lrn-leaf__name, .lrn-leaf__at, .lrn-row, .lrn-leaf__go > *', leaf)) {
        const e = box(el)
        expect(e.left, el.textContent).toBeGreaterThanOrEqual(b.left)
        expect(e.right, el.textContent).toBeLessThanOrEqual(b.right)
        expect(e.bottom, el.textContent).toBeLessThanOrEqual(b.bottom)
        expect(el.scrollWidth, el.textContent).toBeLessThanOrEqual(el.clientWidth + 1)
      }
    }
  })

  // A leaf is one door, its levels doors of their own over it.
  it('opens the stop a leaf names from anywhere on it, and a level from its row', async () => {
    await framed('/learn', <LearnScreen />)
    await settle()
    beginDeparture.mockClear()
    const vocab = leafOf('vocab')
    const b = box(vocab)
    document.elementFromPoint(b.left + b.width / 2, b.top + b.height * 0.3).click()
    expect(beginDeparture.mock.calls.at(-1)[0].path).toBe('/learn/vocab/N4')
    $$('.lrn-row', vocab)[0].click()
    expect(beginDeparture.mock.calls.at(-1)[0].path).toBe('/learn/vocab/N5')
  })

  it('reads a line as a level a row, the learner\'s own the one tab stop', async () => {
    await framed('/learn', <LearnScreen />)
    await settle()
    const rows = $$('.lrn-row', leafOf('vocab'))
    expect(rows.map(r => r.querySelector('.lrn-row__name').textContent)).toEqual(['N5', 'N4', 'N3', 'N2', 'N1'])
    expect(rows.map(r => r.tabIndex)).toEqual([-1, 0, -1, -1, -1])
    expect(rows[1].getAttribute('aria-current')).toBe('location')
    // Learned in the line's ink over what is met, and the figure in full
    // for a screen reader.
    const share = sel => box(rows[0].querySelector(sel)).width / box(rows[0].querySelector('.desk-line__bar')).width
    expect(share('.desk-line__learned')).toBeCloseTo(0.1, 1)
    expect(share('.desk-line__met')).toBeCloseTo(0.3, 1)
    expect(rows[0].querySelector('.lrn-row__fig').textContent).toBe('60 / 600')
    rows[1].focus()
    press('ArrowDown')
    expect(document.activeElement).toBe(rows[2])
  })
})
