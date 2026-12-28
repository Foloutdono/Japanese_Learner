import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { LangProvider } from './LangContext'
import './index.css'

// ── 机 — reading comprehension as a workspace (plan 115) ───────────
// On a phone the text and its questions take turns: checking a detail
// is Re-read, then Back to the questions. On the desk the text stands
// beside the questions, whole, the way a paper prints them on one page;
// A–D (or 1–4) pick and Enter commits, with no pointer at all; and the
// result's breakdown stands open beside the rows it explains, a missed
// question opening the sentence it quotes. The phone's side is
// comprehension.phone.

const apiFetch = vi.fn()
vi.mock('./lib/api', () => ({
  api: p => p,
  apiFetch: (...a) => apiFetch(...a),
  apiJson: vi.fn(), apiJsonWithTimeout: vi.fn(), apiUpload: vi.fn(),
  ApiError: class extends Error {},
}))
vi.mock('./lib/audio', async o => ({ ...(await o()), playUi: () => {}, playClick: () => {}, startAmbiance: () => {}, stopAmbiance: () => {} }))
globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })

const { default: ComprehensionRun } = await import('./screens/ComprehensionRun')

const deck = (kanji, kana, meaning) => ({ level: 'N5', raw_id: `vocab_N5_${kanji}_${kana}`, entry: { kanji, kana, meaning }, stats: { status: 'learning' } })
const tok = (surface, reading, match) => ({ surface, reading, pos: match ? 'noun' : 'particle', furigana: [{ text: surface, reading }], vocab_match: match, kanji_matches: [] })
const EXERCISE = {
  text: '駅で友達を待ちました。電車は遅れました。',
  translation: 'I waited for a friend at the station. The train was late.',
  breakdown: [
    { jp: '駅で友達を待ちました。', translation: 'I waited for a friend at the station.', note: '', analysis: { text: '駅で友達を待ちました。', available: true, grammar: [], tokens: [tok('駅', 'えき', deck('駅', 'えき', 'station')), tok('で', 'で'), tok('友達', 'ともだち', deck('友達', 'ともだち', 'friend'))] } },
    { jp: '電車は遅れました。', translation: 'The train was late.', note: '', analysis: { text: '電車は遅れました。', available: true, grammar: [], tokens: [tok('電車', 'でんしゃ', deck('電車', 'でんしゃ', 'train')), tok('は', 'は')] } },
  ],
  grammar_points: [],
  read_seconds: 60,
  questions: [
    { type: 'comprehension', question: 'Where did they wait?', options: ['At home', 'At the station', 'At school', 'At work'], correct: 1 },
    { type: 'vocabulary', question: 'What does 「電車」 mean?', options: ['friend', 'car', 'train', 'bus'], correct: 2 },
  ],
}
const RESULT = {
  score: 1, total: 2,
  results: [
    { question: EXERCISE.questions[0].question, options: EXERCISE.questions[0].options, correct: 1, user_answer: 1, is_correct: true },
    { question: EXERCISE.questions[1].question, options: EXERCISE.questions[1].options, correct: 2, user_answer: 0, is_correct: false },
  ],
}
const ENTRY = { type: 'vocab', kanji: '駅', kana: 'えき', meaning: 'station', level: 'N5', senses: [], examples: [], status: { status: 'new' } }
const ok = body => ({ ok: true, status: 200, json: async () => body })

beforeEach(() => {
  apiFetch.mockReset()
  apiFetch.mockImplementation(async url => {
    const u = String(url)
    if (u.startsWith('/api/reading/comprehension/result')) return ok(RESULT)
    if (u.startsWith('/api/reading/comprehension')) return ok(EXERCISE)
    if (u.startsWith('/api/dictionary?')) return ok({ results: [ENTRY], total: 1 })
    return ok({})
  })
})

const settle = (ms = 80) => new Promise(r => setTimeout(r, ms))
const $ = s => document.querySelector(s)
const $$ = s => [...document.querySelectorAll(s)]
const press = (key, target = window) => target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))

async function mount() {
  await render(
    <LangProvider>
      <MemoryRouter initialEntries={['/practice/comprehension/N5']}>
        <Routes><Route path="/practice/comprehension/:level" element={<ComprehensionRun session={{ access_token: 'tok' }} />} /></Routes>
      </MemoryRouter>
    </LangProvider>
  )
  await settle(150)
}

async function toQuestions() {
  await mount()
  // One tick of the clock first: Enter does not end the reading on the
  // frame the train door is skipped on.
  await settle(1100)
  press('Enter')
  await settle()
}

describe('comprehension on the desk', () => {
  it('never scrolls its column sideways, in either style (plan 360)', async () => {
    await mount()
    // The card has slid in: what follows measures where it rests.
    await settle(700)
    const stage = $('.stage')
    expect($('.pace-chip')).not.toBeNull()
    expect(stage.scrollWidth).toBe(stage.clientWidth)
    document.documentElement.dataset.skin = 'dream'
    try {
      await settle()
      expect(stage.scrollWidth).toBe(stage.clientWidth)
      // The column cuts what is drawn past it, so there it reaches a
      // rung past the card on each side: the card's shadow is whole.
      const column = stage.getBoundingClientRect()
      const card = $('.prompt-card').getBoundingClientRect()
      expect(card.left - column.left).toBeGreaterThanOrEqual(12)
      expect(column.right - card.right).toBeGreaterThanOrEqual(12)
    } finally {
      delete document.documentElement.dataset.skin
    }
  })

  it('stands the text whole beside the questions, with no Re-read', async () => {
    await toQuestions()
    const side = $('.desk-run__side')
    expect(side).not.toBeNull()
    // The card's right page (plan 370): the text is all it holds. Its laid
    // width, not its rect: the page may still be turning.
    expect(side.offsetWidth).toBeGreaterThanOrEqual(300)
    const passage = side.querySelector('.prose__jp--passage')
    expect(passage.textContent).toBe(EXERCISE.text)
    const card = side.querySelector('.prompt-card')
    expect(card.scrollHeight).toBeLessThanOrEqual(card.clientHeight + 1)
    expect($$('.desk-run__foot .stage__foot button').map(b => b.className)).toEqual(['btn-primary'])
    // Next under the two pages, unframed (plan 185), in the window.
    const foot = $('.desk-run__foot .stage__foot')
    expect(getComputedStyle(foot).borderTopStyle).toBe('none')
    expect(getComputedStyle(foot).backgroundColor).toBe('rgba(0, 0, 0, 0)')
    const go = foot.querySelector('.btn-primary').getBoundingClientRect()
    expect(go.top).toBeGreaterThanOrEqual($('.stage').getBoundingClientRect().bottom)
    expect(go.bottom).toBeLessThanOrEqual(window.innerHeight)
    // The question and the text are both in view.
    const q = $('.prompt-card--ask').getBoundingClientRect()
    const p = passage.getBoundingClientRect()
    expect(q.top).toBeLessThan(window.innerHeight)
    expect(p.top).toBeLessThan(window.innerHeight)
  })

  it('answers a whole paper from the keyboard', async () => {
    await toQuestions()
    expect($('.mcq-row').getAttribute('aria-keyshortcuts')).toBe('A 1')
    // The next step prints its key, and Help lists them all.
    expect($('.stage__foot .btn-primary .desk-kbd').textContent).toBe('Entrée')
    expect($('.stage__foot .btn-primary').getAttribute('aria-keyshortcuts')).toBe('Enter')
    expect($('.run-help .desk-keys').textContent).toMatch(/A–D.*Entrée/)
    // No list of the questions asked (2026-11-29).
    expect($('.desk-sentences__list')).toBeNull()
    press('b')
    await settle(40)
    expect($$('.mcq-row')[1].getAttribute('aria-pressed')).toBe('true')
    press('Enter')
    await settle()
    press('1')
    await settle(40)
    press('Enter')
    await settle(200)
    const post = apiFetch.mock.calls.find(([u]) => String(u).startsWith('/api/reading/comprehension/result'))
    expect(JSON.parse(post[2].body).answers).toEqual([1, 0])
  })

  it('stands the breakdown beside the results, a miss opening its sentence, a word in the column', async () => {
    await toQuestions()
    press('a'); await settle(40); press('Enter'); await settle(40)
    press('a'); await settle(40); press('Enter'); await settle(250)
    expect($('.desk-run__side .bkd-passage__item')).not.toBeNull()
    expect($$('.desk-run__side .bkd-passage__item')).toHaveLength(2)
    expect($('.btn-secondary[aria-expanded]')).toBeNull()

    // The review (2026-11-29, the run's lines cut): the questions are the
    // phone's rows, each with its verdict, and the first miss is open on
    // arrival -- its options marked under it, and the sentence it quotes
    // (「電車」) open in the breakdown. The score is the head's figures.
    expect($('.desk-sentences__list')).toBeNull()
    expect($('.stage .result-lattice')).toBeNull()
    const rows = $$('.stage .qrows button.qrow')
    expect(rows).toHaveLength(2)
    expect(rows[0].querySelector('.exam-review-row__mark--ok')).not.toBeNull()
    expect(rows[1].querySelector('.exam-review-row__mark--x')).not.toBeNull()
    expect(rows[1].getAttribute('aria-expanded')).toBe('true')
    expect($('.stage .qrow__detail').textContent).toContain('電車')
    expect($('.stage .mcq-row--correct').textContent).toContain('train')
    expect($('.stage .mcq-row--wrong').textContent).toContain('friend')
    // The quoted sentence stands in the side, not again under the row.
    expect($('.stage .qrow__source')).toBeNull()
    const open = $('.desk-run__side .bkd-passage__item--open')
    expect(open.textContent).toContain('The train was late.')
    // The figures are the paper's: two questions, one right.
    expect($('.desk-runhead__far').textContent).toMatch(/2.*2/)
    expect($('.desk-runhead__figs').textContent).toMatch(/50/)

    // Another question from its row: it opens in the middle.
    rows[0].click()
    await settle()
    expect($('.stage .qrow__detail').textContent).toContain('Where did they wait?')
    expect(rows[0].getAttribute('aria-expanded')).toBe('true')
    rows[1].click()
    await settle()

    // A word in the breakdown opens in the column, not a dialog.
    $('.desk-run__side .bkd-passage__item--open .bkd-tok--door, .desk-run__side .bkd-passage__item--open button.bkd-row').click()
    await settle(150)
    expect($('[role="dialog"]')).toBeNull()
    expect($('.desk-run__side .desk-entry')).not.toBeNull()
  })

  // Plan 301b: a question names the sentence its right option rests on
  // (`at`) and a miss says why in one line, under the options.
  it('opens a miss on the sentence it names, its why under the options', async () => {
    const WHY = 'They met 「駅で」: at the station.'
    const exercise = {
      ...EXERCISE,
      questions: [{ ...EXERCISE.questions[0], at: [0], why: WHY }, { ...EXERCISE.questions[1], why: 'Not shown: answered right.' }],
    }
    const result = {
      score: 1, total: 2,
      results: [
        { ...RESULT.results[0], user_answer: 0, is_correct: false },
        { ...RESULT.results[1], user_answer: 2, is_correct: true },
      ],
    }
    apiFetch.mockImplementation(async url => {
      const u = String(url)
      if (u.startsWith('/api/reading/comprehension/result')) return ok(result)
      if (u.startsWith('/api/reading/comprehension')) return ok(exercise)
      return ok({})
    })
    await toQuestions()
    press('a'); await settle(40); press('Enter'); await settle(40)
    press('c'); await settle(40); press('Enter'); await settle(250)
    // Q1 quotes nothing; its `at` opens the first sentence beside it.
    expect($('.stage .qrow__detail').textContent).toContain('Where did they wait?')
    expect($('.desk-run__side .bkd-passage__item--open').textContent).toContain('I waited for a friend at the station.')
    const why = $('.stage .comp-why')
    expect(why.textContent).toBe(WHY)
    expect($('.stage .mcq-list').compareDocumentPosition(why) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // A right answer says no why.
    $$('.stage .qrows button.qrow')[1].click()
    await settle()
    expect($('.stage .comp-why')).toBeNull()
    expect($('.desk-run__side .bkd-passage__item--open').textContent).toContain('The train was late.')
  })
})
