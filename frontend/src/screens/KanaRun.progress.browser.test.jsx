import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { LangProvider } from '../LangContext'

// ── The deck's progress is read after the answer is written ─────
// The run asked for the deck's stats as the review POST left, so the
// server often read them before the answer was saved and the bar showed
// the deck a card behind. The stats are asked once the review has
// landed. Pinned on kana; vocab, kanji and grammar post the same way.

const apiFetch = vi.fn()
vi.mock('../lib/api', () => ({
  api: p => p,
  apiFetch: (...a) => apiFetch(...a),
  apiJson: vi.fn(async () => ({ cards: [{ card_id: 'kana_a', kana: 'あ', romaji: 'a', stage: 'learning', mode: 'kana.flashcard.f2b' }] })),
  apiJsonWithTimeout: vi.fn(),
  apiUpload: vi.fn(),
  ApiError: class ApiError extends Error {},
}))
let landReview = null
const sendReview = vi.fn(() => new Promise(resolve => { landReview = resolve }))
vi.mock('../lib/reviews', async (o) => ({
  ...(await o()),
  postReview: (...a) => sendReview(...a),
  staleCards: async (_s, cards) => cards,
}))
vi.mock('../lib/audio', async (o) => ({
  ...(await o()), playKana: vi.fn(), playClick: vi.fn(), playUi: vi.fn(), speakJapanese: vi.fn(),
}))
globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })

const { default: KanaRun } = await import('./KanaRun')

const settle = (ms = 150) => new Promise(r => setTimeout(r, ms))
const statsAsked = () => apiFetch.mock.calls.filter(([url]) => String(url).startsWith('/api/kana/stats')).length

beforeEach(() => {
  apiFetch.mockReset()
  apiFetch.mockImplementation(async () => ({ ok: true, status: 200, json: async () => ({}) }))
  sendReview.mockClear()
  landReview = null
  localStorage.clear()
})

describe('the kana run', () => {
  it('asks for the deck progress only once the review has landed', async () => {
    const screen = await render(
      <LangProvider>
        <MemoryRouter initialEntries={['/learn/kana/hiragana_basic/kana.flashcard.f2b']}>
          <Routes>
            <Route path="/learn/kana/:set" element={<div>platforms</div>} />
            <Route path="/learn/kana/:set/:mode" element={<KanaRun session={{ access_token: 'tok' }} />} />
          </Routes>
        </MemoryRouter>
      </LangProvider>
    )
    await settle(300)
    const stage = screen.container.querySelector('main.stage')
    expect(stage, `no stage — page: ${screen.container.textContent.slice(0, 300)}`).toBeTruthy()
    const onArrival = statsAsked()
    expect(onArrival).toBe(1)

    stage.querySelector('.flashcard').click()
    await settle()
    const rate = stage.querySelector('.rating-bar button:not([disabled])')
    expect(rate, 'no rating button after the reveal').toBeTruthy()
    rate.click()
    await settle()

    expect(sendReview).toHaveBeenCalledTimes(1)
    expect(statsAsked()).toBe(onArrival)

    landReview({})
    await settle()
    expect(statsAsked()).toBe(onArrival + 1)
  })
})
