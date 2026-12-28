import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { LangProvider } from './LangContext'
import cards from './testing/grammarLadder.json'
import './index.css'

// ── 梯子 on the desk (plans 195, 370) ───────────────────────────────
// A Choisir card on its page: the sentence and its hole, the forms as
// tiles under it, two by two however long a form is. Answered, the card
// opens: its page keeps the sentence filled, a wrong pick's note and the
// point's whole walk on one rail, the page beside it is the lesson, and
// the keys under them say when each rating brings the point back.
// Mirrored by ladder.short.test.jsx at 600px.

vi.mock('./lib/audio', async o => ({
  ...(await o()), playKana: vi.fn(), playClick: vi.fn(), playUi: vi.fn(), playFlip: vi.fn(), speakJapanese: vi.fn(),
  speakLine: vi.fn(async () => true), stopSpeaking: vi.fn(),
}))
vi.mock('./stores/credits', async o => ({
  ...(await o()),
  useCredits: () => ({ balance: 24, cap: 50, dailyRefill: 30, nextCreditAt: null, plan: 'free', unlimited: false, enforced: false }),
}))
vi.mock('./lib/reviews', () => ({ postReview: vi.fn(async () => ({})), staleCards: vi.fn(async () => []), reviewsSettled: vi.fn(async () => {}) }))
const apiJson = vi.hoisted(() => vi.fn())
vi.mock('./lib/api', () => ({
  api: p => p,
  apiFetch: vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ total: 10, new: 1, learning: 0, mastered: 0, due_now: 0 }) })),
  apiJson, apiJsonWithTimeout: vi.fn(async () => ({})), apiUpload: vi.fn(),
  ApiError: class ApiError extends Error { constructor(status) { super(); this.status = status } },
}))
globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })
const { default: GrammarRun } = await import('./screens/GrammarRun')

const settle = (ms = 300) => new Promise(r => setTimeout(r, ms))

// 〜ます／〜ません with the longest forms the catalogue has, and a note
// on the form a wrong pick takes that runs to three lines.
const CARD = {
  ...cards.choose,
  grammar: '〜ます／〜ません', meaning: 'Present/future, polite',
  contrast: {
    ...cards.choose.contrast,
    jp: 'おさけは飲＿＿＿。', tr: 'I do not drink alcohol.',
    furigana: [{ text: 'おさけは' }, { text: '飲', reading: 'の' }, { text: 'み' }, { text: '＿＿＿', blank: true }, { text: '。' }],
    choices: ['〜ました／〜ませんでした', '〜ましょう', '〜あまり〜ない', '〜ます／〜ません'],
    answer: '〜ます／〜ません',
    why: { '〜ました／〜ませんでした': 'ます／ません is the present and the future, polite; ました／ませんでした says it already happened, so it cannot be about what you do not drink as a rule.' },
  },
}

beforeEach(() => {
  localStorage.clear(); localStorage.setItem('lang', 'en')
  apiJson.mockReset()
  let batch = 0
  apiJson.mockImplementation(async url => (String(url).startsWith('/api/grammar/cards') ? { cards: ++batch === 1 ? [CARD] : [] } : {}))
})
afterEach(() => { localStorage.removeItem('lang') })

const $ = sel => document.querySelector(sel)
const $$ = sel => [...document.querySelectorAll(sel)]
const box = el => el.getBoundingClientRect()
/** The card's own page holds everything on it: nothing under its edge. */
function whole() {
  const page = $('.stage')
  expect(page.scrollHeight).toBeLessThanOrEqual(page.clientHeight + 1)
  expect(page.scrollWidth).toBeLessThanOrEqual(page.clientWidth + 1)
}
async function pick(choice) {
  $(`.gl-tile[data-choice="${choice}"]`).click()
  await settle(900)
}

async function mount() {
  await render(
    <LangProvider>
      <MemoryRouter initialEntries={['/learn/grammar/N5/grammar.ladder']}>
        <Routes><Route path="/learn/grammar/:level/:mode" element={<GrammarRun session={{ access_token: 'tok' }} />} /></Routes>
      </MemoryRouter>
    </LangProvider>
  )
  await settle(500)
}

describe('the ladder’s Choisir on the desk', () => {
  it('asks on one page, whole, the tiles two by two', async () => {
    await mount()
    whole()
    const tiles = $$('.gl-tile').map(box)
    expect(tiles).toHaveLength(4)
    expect(tiles[0].top).toBe(tiles[1].top)
    expect(tiles[2].top).toBeGreaterThanOrEqual(tiles[0].bottom)
    expect(tiles[3].bottom).toBeLessThanOrEqual(box($('.stage')).bottom)
    // The walk is the answer's to say.
    expect($('.gl-map')).toBeNull()
  })

  it('walks the point on one rail once it is answered, the stop in hand and the end named', async () => {
    await mount()
    await pick(3)
    whole()
    const stops = $$('.gl-map__stop')
    expect(stops.map(s => s.querySelector('.gl-map__name, .sr-only').textContent)).toEqual(['Tutorial', 'Choose 1', 'Choose 2', 'Choose 3', 'Build 1', 'Build 2', 'Build 3', 'Build 4', 'Mastered'])
    expect($$('.gl-map__name').map(n => n.textContent)).toEqual(['Choose 2', 'Mastered'])
    // One rail: every stop at one height, inside the page.
    const dots = $$('.gl-map__dot').map(box)
    expect(Math.max(...dots.map(d => d.top + d.height / 2)) - Math.min(...dots.map(d => d.top + d.height / 2))).toBeLessThanOrEqual(1)
    expect(dots.at(-1).right).toBeLessThanOrEqual(box($('.stage')).right)
  })

  it('says on each key when the point comes back', async () => {
    await mount()
    await pick(3)
    const keys = $$('.desk-run__foot .rating-bar__btn')
    // Choose 2: a miss asks it again, a pass climbs to Choose 3.
    expect(keys.map(k => k.querySelector('.desk-kbd').textContent)).toEqual(['4', '3', '2', '1'])
    expect(keys.map(k => k.querySelector('.desk-when').textContent)).toEqual(['10 min', '10 min', '1 h', '1 h'])
    for (const k of keys) expect(box(k).bottom).toBeLessThanOrEqual(window.innerHeight)
  })

  it('names the trap of a wrong pick, and opens the lesson beside it', async () => {
    await mount()
    await pick(0)
    const why = $('.gl-back__why')
    expect(why).toBeTruthy()
    expect(why.scrollWidth).toBeLessThanOrEqual(why.clientWidth + 1)
    whole()
    expect(getComputedStyle($('.desk-run__side')).display).toBe('flex')
  })
})

// Plan 340: a grammar card that says a sentence takes a question and opens
// its breakdown on the desk too. The asking is a door among the answered
// card's buttons, and its page stands over the run, as a phone has it: the
// page beside the card is the lesson.
describe('the asking and the breakdown on the desk', () => {
  it('opens a question page from the answered card', async () => {
    await mount()
    expect(document.querySelector('.reveal-actions')).toBeNull()
    document.querySelector('.gl-tile[data-choice="3"]').click()
    await settle(800)
    expect(document.querySelector('.reveal-actions [aria-label="Break down the sentence"]')).toBeTruthy()
    expect(document.querySelector('.prompt-card .ask-launch')).toBeNull()
    const door = document.querySelector('.reveal-actions [aria-label="Ask a question"]')
    expect(door).toBeTruthy()
    whole()
    door.click()
    await settle(200)
    const page = document.querySelector('.ask-layer[role="dialog"]')
    expect(page).toBeTruthy()
    expect(page.querySelector('.ask-echo__main').textContent.length).toBeGreaterThan(0)
  }, 30000)
})
