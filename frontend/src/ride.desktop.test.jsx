import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { userEvent } from 'vitest/browser'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { LangProvider } from './LangContext'
import './index.css'

// ── 机 — the first ride at a desk (plans 122, 133) ──────────────────
// The two cards and the reading ride, from the keys alone: Space turns
// a card, a digit rates it, and Enter goes on from the ride's end --
// the key its Continue prints (P8). Since plan 133 both rides stand on
// the runs' three panels (P11, P12). Nothing is walked: the rides light
// only what their notes ask to be pressed (guide/Spot.jsx's Cue), and
// the entry the flip docks and the breakdown the grade opens are left
// to be found. The phone's side is ride.phone.test.jsx.

const apiJson = vi.hoisted(() => vi.fn())
const apiFetch = vi.hoisted(() => vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ results: [] }) })))
vi.mock('./lib/api', () => ({
  api: p => p,
  apiFetch: (...a) => apiFetch(...a),
  apiJson: (...a) => apiJson(...a),
  apiJsonWithTimeout: vi.fn(),
  apiUpload: vi.fn(),
  ApiError: class ApiError extends Error {},
}))
vi.mock('./lib/track', () => ({ track: vi.fn(), flush: vi.fn() }))
const summary = vi.hoisted(() => ({ current: { kanaKnown: 'both', dailyNewTarget: 10 } }))
vi.mock('./stores/profileSummary', async o => ({
  ...(await o()),
  useProfileSummary: () => summary.current,
}))
vi.mock('./stores/credits', async o => ({
  ...(await o()),
  useCredits: () => ({ balance: 200, cap: 50, dailyRefill: 30, nextCreditAt: null, plan: 'free', unlimited: false, enforced: false }),
}))
vi.mock('./lib/audio', async o => ({
  ...(await o()), playKana: vi.fn(), playCorrect: vi.fn(), playWrong: vi.fn(),
  playClick: vi.fn(), playUi: vi.fn(), playSfx: vi.fn(), speakJapanese: vi.fn(),
}))
globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })

const { default: RideRun } = await import('./screens/RideRun')
const { default: RideReading } = await import('./screens/RideReading')

// A new card's forecast, as the ride serves it (plan 133).
const FORECAST = Object.fromEntries([60, 180, 180, 390, 600, 3600].map((due_in, q) => [String(q), { due_in }]))
const KNOWN = {
  card_id: 'vocab_N5__こんにちは', source: 'vocab', mode: 'vocab.flashcard.f2b', direction: 'f2b',
  kanji: '', kana: 'こんにちは', meaning: 'hello', level: 'N5', romaji: 'konnichiwa',
  stage: null, review_preview: FORECAST, hints: {},
}
const UNKNOWN = {
  card_id: 'vocab_N5_駅_えき', source: 'vocab', mode: 'vocab.flashcard.f2b', direction: 'f2b',
  kanji: '駅', kana: 'えき', meaning: 'station', level: 'N5', romaji: 'eki',
  stage: null, review_preview: FORECAST, hints: { indice_3: [{ text: '駅', reading: 'えき' }] },
}
const SENTENCE = {
  phrase: '駅で友だちに会います。', romaji: 'eki de tomodachi ni aimasu.',
  translation: 'I meet a friend at the station.', translation_lang: 'en',
  display_seconds: 0.4, grammar: 'で',
}

const settle = (ms = 150) => new Promise(r => setTimeout(r, ms))
const $ = s => document.querySelector(s)
// After a rating: the next card up, turned face down (its Space hint
// printed), or the done room -- and the rated card gone with its docked
// entry. It comes after the ride's hold (420ms) and the old card's way
// out (220ms), so it is waited for, not guessed: a fixed 650ms left a
// loaded CI runner 10ms, and a Space pressed inside the hold is lost.
const nextCard = () => vi.waitFor(() => {
  expect($('.desk-run__side .desk-entry')).toBeNull()
  expect($('.ride__done') ?? $('.desk-flip .desk-kbd')).not.toBeNull()
}, { timeout: 3000 })
const posts = () => apiJson.mock.calls.filter(([, , init]) => init?.method === 'POST')
const ok = body => ({ ok: true, status: 200, json: async () => body })
const ANALYSIS = {
  text: '駅で友だちに会います。', level: 'N5', available: true, grammar: [], unknown_count: 0, off_deck_count: 0,
  tokens: [{
    surface: '駅', reading: 'えき', meaning: 'station', pos: 'noun', furigana: [{ text: '駅', reading: 'えき' }], kanji_matches: [],
    vocab_match: { level: 'N5', raw_id: 'vocab_N5_駅_えき', entry: { word: '駅', kanji: '駅', kana: 'えき', meaning: 'station' }, stats: { status: 'new' } },
  }],
}

const ENTRIES = {
  こんにちは: { type: 'vocab', kanji: '', kana: 'こんにちは', meaning: 'hello', level: 'N5', senses: [], examples: [] },
  駅: { type: 'vocab', kanji: '駅', kana: 'えき', meaning: 'station', level: 'N5', senses: [], examples: [] },
}
beforeEach(() => {
  summary.current = { kanaKnown: 'both', dailyNewTarget: 10 }
  apiFetch.mockReset()
  apiFetch.mockImplementation(async url => {
    const q = new URLSearchParams(String(url).split('?')[1] ?? '').get('q')
    if (String(url) === '/api/phrase/analyze') return ok(ANALYSIS)
    const e = String(url).startsWith('/api/dictionary') && ENTRIES[q]
    return ok({ results: e ? [e] : [] })
  })
  apiJson.mockReset()
  apiJson.mockImplementation(async (url, _s, init) => {
    if (String(url).startsWith('/api/onboarding/ride?')) return { cards: [KNOWN, UNKNOWN], sentence: SENTENCE }
    if (String(url) === '/api/onboarding/ride/check') return { accuracy: 100, matched: 'romaji' }
    if (String(url) === '/api/onboarding/ride/done') return { tutorialAt: 'x', skipped: JSON.parse(init.body).skipped }
    return {}
  })
  localStorage.clear()
})

function mount(element, at) {
  return render(
    <LangProvider>
      <MemoryRouter initialEntries={[at]}>
        <Routes>
          <Route path="/today" element={<div className="gate-probe">today</div>} />
          <Route path="/ride/reading" element={<div className="reading-probe">reading</div>} />
          <Route path={at} element={element} />
        </Routes>
      </MemoryRouter>
    </LangProvider>
  )
}

/** A walk open over the run, if any: its stop's anchor. */
const walkStop = () => $('.guide')?.dataset.stop ?? null
const $$ = s => [...document.querySelectorAll(s)]

/** Both cards turned and rated from the keys: Space, then '1'. */
async function rideTheCards() {
  for (let i = 0; i < 2; i++) {
    await userEvent.keyboard(' ')
    await settle(120)
    await userEvent.keyboard('1')
    await nextCard()
  }
}

describe('the ride\'s ends on the desk (P8)', () => {
  it('goes on from the cards\' end on Enter, the key printed on Continue', async () => {
    const onNext = vi.fn()
    await mount(<RideRun session={{ access_token: 'tok' }} onNext={onNext} />, '/ride/cards')
    await settle(250)
    await rideTheCards()
    const go = $('.ride__done-foot .btn-depart')
    expect(go, 'the ride reached its end').toBeTruthy()
    expect(go.getAttribute('aria-keyshortcuts')).toBe('Enter')
    expect(go.querySelector('.desk-kbd')).not.toBeNull()
    await userEvent.keyboard('{Enter}')
    await settle()
    expect(onNext).toHaveBeenCalledTimes(1)
  })

  it('enters the station from the graded breakdown on Enter', async () => {
    const onDone = vi.fn()
    await mount(<RideReading session={{ access_token: 'tok' }} onDone={onDone} />, '/ride/reading-run')
    await settle(950)
    $('form.stage__foot input').focus()
    await userEvent.keyboard('eki de tomodachi ni aimasu{Enter}')
    await settle(250)
    await userEvent.keyboard('1')
    await settle(250)
    // Graded: the breakdown's one action enters the station (plan 292:
    // no plate after it), on Enter too.
    const go = $('.stage__foot [data-action="enter"]')
    expect(go, 'the way in is up').toBeTruthy()
    expect(go.getAttribute('aria-keyshortcuts')).toBe('Enter')
    expect($('.ride__plate')).toBeNull()
    await userEvent.keyboard('{Enter}')
    await settle(250)
    expect($('.gate-probe')).not.toBeNull()
    const done = posts().filter(([u]) => u === '/api/onboarding/ride/done')
    expect(done).toHaveLength(1)
    expect(JSON.parse(done[0][2].body)).toEqual({ skipped: false })
    expect(onDone).toHaveBeenCalledTimes(1)
  })
})

// ── P11 — the card ride on the card that opens (plans 133, 370) ──
// The card run's layout: the head over a closed card, the page beside it
// there only once the flip docks the card's entry on it. Nothing is
// walked: the notes teach the card, and the light goes to what they ask
// to be pressed.
const box = el => el.getBoundingClientRect()
/** What the opened page is headed by: the answer. */
const plate = () => $('.desk-run__side .desk-entry .desk-page__title')?.textContent ?? null
const far = () => $('.desk-runhead__far')?.textContent ?? null
const opened = () => getComputedStyle($('.desk-run__side')).display === 'flex'

describe('the card ride on the desk (P11)', () => {
  it('is a closed card, and lights only what a note asks to press', async () => {
    await mount(<RideRun session={{ access_token: 'tok' }} onNext={() => {}} />, '/ride/cards')
    await settle(250)
    expect($('.desk-run--panels')).not.toBeNull()
    expect(opened()).toBe(false)
    expect(far()).toMatch(/^0/)
    // The ride has no choices: no C among the keys.
    expect($$('.run-help .desk-keys .desk-kbd').map(k => k.textContent)).not.toContain('C')
    // No walk: the ride's own note says how.
    await settle(200)
    expect(walkStop()).toBeNull()
    expect($('.guide-callout__text').textContent).toMatch(/Space|Espace/)
    // The note asks for the card to be turned, so the card is lit.
    expect($$('.guide__spot--cue')).toHaveLength(1)
    await vi.waitFor(() => expect(Math.abs(box($('.guide__spot--cue')).top - (box($('[data-guide="ride.card"]')).top - 6))).toBeLessThan(2), { timeout: 2000 })

    await userEvent.keyboard(' ')
    await settle(400)
    expect(plate()).toMatch(/hello/i)
    expect(opened()).toBe(true)
    // The new card's forecast stands on the keys.
    expect($$('.rating-bar__btn .desk-when').map(w => w.textContent).every(Boolean)).toBe(true)
    // The docked entry is not walked: the next press is the grade, and
    // the bar is lit.
    await settle(400)
    expect(walkStop()).toBeNull()
    expect($$('.guide__spot--cue')).toHaveLength(1)
    await vi.waitFor(() => expect(Math.abs(box($('.guide__spot--cue')).top - (box($('[data-guide="ride.rate"] .rating-bar__buttons')).top - 6))).toBeLessThan(2), { timeout: 2000 })

    await userEvent.keyboard('1')
    await nextCard()
    // The grade moves the run on, and the card is closed again.
    expect(far()).toMatch(/^1/)
    expect(opened()).toBe(false)
    await settle(200)
    expect(walkStop()).toBeNull()
    await userEvent.keyboard(' ')
    await settle(400)
    expect(plate()).toMatch(/station/i)
    await userEvent.keyboard('1')
    await nextCard()
    expect($('.ride__done')).not.toBeNull()
    expect($('.desk-run__side')).toBeNull()
  })

  it('docks the entry on the turn, with no 🔍 on the card', async () => {
    await mount(<RideRun session={{ access_token: 'tok' }} onNext={() => {}} />, '/ride/cards')
    await settle(250)
    await userEvent.keyboard(' ')
    await settle(400)
    expect(plate()).toMatch(/hello/i)
    // No 🔍 on the card: the column is where the look-up goes.
    expect($$('.reveal-action-btn').some(b => /dictionar|dictionnaire/i.test(b.title))).toBe(false)
  })

  it('stands the ride\'s notes over the card, not over the window\'s middle', async () => {
    document.documentElement.dataset.chrome = 'stage'
    try {
      await mount(<RideRun session={{ access_token: 'tok' }} onNext={() => {}} />, '/ride/cards')
      await settle(420)
      const note = $('.guide-callout')
      expect(note).not.toBeNull()
      const mid = r => (r.left + r.right) / 2
      expect(Math.abs(mid(box(note)) - mid(box($('.flashcard'))))).toBeLessThan(1.5)
    } finally {
      delete document.documentElement.dataset.chrome
    }
  })
})

// ── P12 — the reading ride on the card that opens (plans 133, 370) ──
// A practice run's layout: the sentence on a closed card, the breakdown
// its right page once graded, left to be read rather than walked. The
// clock runs at once, as on a phone.
describe('the reading ride on the desk (P12)', () => {
  it('runs the clock at once, then opens the breakdown at the grade', async () => {
    await mount(<RideReading session={{ access_token: 'tok' }} onDone={() => {}} />, '/ride/reading-run')
    await vi.waitFor(() => expect($('.desk-run--panels')).not.toBeNull(), { timeout: 3000 })
    expect(opened()).toBe(false)
    expect(walkStop()).toBeNull()
    // The sentence shows, then hides.
    expect($('.sentence').textContent).toBe(SENTENCE.phrase)
    await settle(900)
    expect($('.sentence--covered')).not.toBeNull()

    $('form.stage__foot input').focus()
    await userEvent.keyboard('eki de tomodachi ni aimasu{Enter}')
    await settle(250)
    expect(opened()).toBe(false)
    await userEvent.keyboard('1')
    await settle(250)
    // Graded: the breakdown in the side, not walked; no list of lines.
    expect(walkStop()).toBeNull()
    expect(opened()).toBe(true)
    expect($('.desk-run__side').textContent).toContain('station')
    // The lesson is over at its grade (2026-10-18): stamped now, not on
    // the way out, so a ride left at its breakdown is not begun again.
    const done = posts().filter(([u]) => u === '/api/onboarding/ride/done')
    expect(done).toHaveLength(1)
    expect(JSON.parse(done[0][2].body)).toEqual({ skipped: false })
  })
})
