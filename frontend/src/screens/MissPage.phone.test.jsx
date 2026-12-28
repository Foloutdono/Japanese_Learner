import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, cleanup } from 'vitest-browser-react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { LangProvider } from '../LangContext'
import '../index.css'

// ── 難所 — the page after a miss (plan 367) ───────────────────────
// The owner's pick B: a card missed four times or more, missed again,
// opens its page before the run goes on, once that day, and comes back
// over its sentence.

const speakSentence = vi.hoisted(() => vi.fn())
vi.mock('../lib/audio', async o => ({
  ...(await o()), playUi: vi.fn(), playClick: vi.fn(), playCorrect: vi.fn(), playWrong: vi.fn(),
  playSfx: vi.fn(), speakJapanese: vi.fn(), speakSentence,
}))
const apiJson = vi.hoisted(() => vi.fn())
const apiFetch = vi.hoisted(() => vi.fn())
vi.mock('../lib/api', () => ({
  api: p => p, apiFetch, apiJson,
  apiJsonWithTimeout: vi.fn(async () => ({})), apiUpload: vi.fn(),
  ApiError: class extends Error {},
}))
vi.mock('../stores/credits', async o => ({
  ...(await o()),
  useCredits: () => ({ balance: 24, cap: 50, dailyRefill: 30, nextCreditAt: null, plan: 'free', unlimited: false, enforced: false }),
}))
vi.mock('../components/study/BreakdownSheet', () => ({
  BreakdownSheet: ({ over }) => <div className="test-breakdown" data-over={String(over)} />,
}))
globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })

const { default: TodayRun } = await import('./TodayRun')
const { default: VocabRun } = await import('./VocabRun')
const { default: KanjiRun } = await import('./KanjiRun')
const { forgetCardExtras } = await import('../lib/cardExtras')
const { forgetCardContents } = await import('../stores/cardContents')
const { resetMissedToday } = await import('../stores/missedToday')

const settle = (ms = 150) => new Promise(r => setTimeout(r, ms))
const $ = sel => document.querySelector(sel)
const $$ = sel => [...document.querySelectorAll(sel)]
const session = { access_token: 'tok', user: { id: 'learner' } }

const PREVIEW = Object.fromEntries([0, 1, 2, 3, 4, 5].map(q => [q, { xp_earned: q >= 3 ? 3 : 1, progress: 0.2 }]))
const zasshi = {
  card_id: 'vocab_N5_雑誌_ざっし', mode: 'vocab.flashcard.f2b', direction: 'f2b', source: 'vocab', deck: 'N5',
  kanji: '雑誌', kana: 'ざっし', meaning: 'magazine; revue', stage: 'learning', stuck: true, hints: {}, review_preview: PREVIEW,
}
const inu = {
  card_id: 'vocab_N5_犬_いぬ', mode: 'vocab.flashcard.f2b', direction: 'f2b', source: 'vocab', deck: 'N5',
  kanji: '犬', kana: 'いぬ', meaning: 'chien', stage: 'learning', hints: {}, review_preview: PREVIEW,
}
const HELP = {
  [zasshi.card_id]: {
    example: {
      jp: 'その雑誌はどこで買えますか。',
      segments: [{ text: 'その' }, { text: '雑誌', highlight: true }, { text: 'はどこで買えますか。' }],
      tr: 'Où peut-on acheter ce magazine ?',
    },
    kanji: [{ char: '雑', reading: 'ざっ', meaning: 'divers' }, { char: '誌', reading: 'し', meaning: 'document, dossier' }],
  },
  'kanji_N5_生': { words: [{ kanji: '学生', kana: 'がくせい', meaning: 'étudiant', level: 'N5' }] },
}

let batches
let help
function serve(...lists) {
  batches = lists
  apiJson.mockImplementation(async path => {
    const url = String(path)
    if (url.startsWith('/api/card-extras')) {
      if (!help) return new Promise(() => {})
      return { extras: help }
    }
    if (/\/cards\?/.test(url)) return { cards: batches.shift() ?? [] }
    return { credits: { balance: 23 } }
  })
}
async function run(path, route, element) {
  await render(
    <LangProvider><MemoryRouter initialEntries={[path]}><Routes>
      <Route path={route} element={element} />
      <Route path="*" element={<div className="elsewhere" />} />
    </Routes></MemoryRouter></LangProvider>,
  )
  await settle(300)
}
const today = () => run('/today/run', '/today/run', <TodayRun session={session} />)
const word = () => $('.stage .char-display')?.textContent
async function rate(name) {
  $('.flashcard').click()
  await settle(80)
  $$('.rating-bar__btn').find(b => b.textContent.includes(name)).click()
  await settle(300)
}
const go = async () => { $('[data-action="miss-continue"]').click(); await settle(300) }
const asked = part => apiJson.mock.calls.map(([p]) => String(p)).filter(p => p.startsWith(part))

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  localStorage.setItem('lang', 'fr')
  resetMissedToday()
  forgetCardContents()
  forgetCardExtras()
  help = HELP
  apiJson.mockReset()
  apiFetch.mockReset()
  apiFetch.mockImplementation(async () => ({ ok: true, status: 200, json: async () => ({ vocab: [], kanji: [] }) }))
})
afterEach(async () => { await cleanup() })

describe('the page after a miss', () => {
  it('opens on a stuck card missed, over the run, which goes on when it is shut', async () => {
    serve([zasshi, inu])
    await today()
    await rate('Raté')
    expect($('.miss-page')).toBeTruthy()
    expect($('.miss-page__word').textContent).toBe('雑誌')
    expect($('.miss-page__kana').textContent).toBe('ざっし')
    expect($('.miss-page__meaning').textContent).toBe('Magazine · revue')
    expect($('.miss-page .cstrip__tr').textContent).toBe('Où peut-on acheter ce magazine ?')
    expect($$('.miss-page .cstrip__glyph').map(g => g.textContent)).toEqual(['雑', '誌'])
    // The answer has gone; the next card has not come.
    expect(asked('/api/today/review')).toHaveLength(1)
    expect(word()).not.toBe('犬')
    await go()
    expect($('.miss-page')).toBeNull()
    expect(word()).toBe('犬')
    expect(asked('/api/today/review')).toHaveLength(1)
  })

  it('opens once a day: the card comes back over its sentence, and its next miss says no more', async () => {
    serve([zasshi])
    await today()
    expect($('.cstrip')).toBeNull()
    await rate('Raté')
    await go()
    // The run reloaded, the card due again: the device remembers.
    await cleanup()
    resetMissedToday()
    forgetCardExtras()
    serve([zasshi, inu])
    await today()
    expect(word()).toBe('雑誌')
    expect($('.cstrip__jp').textContent).toBe('その雑誌はどこで買えますか。')
    expect($('.cstrip__tr')).toBeNull()
    await rate('Raté')
    expect($('.miss-page')).toBeNull()
    expect(word()).toBe('犬')
    expect($('.cstrip')).toBeNull()
  })

  it('opens on an Almost, never on a pass', async () => {
    serve([zasshi, inu])
    await today()
    await rate('Correct')
    expect($('.miss-page')).toBeNull()
    expect(word()).toBe('犬')
    await cleanup()
    forgetCardExtras()
    localStorage.clear()
    localStorage.setItem('lang', 'fr')
    serve([zasshi, inu])
    await today()
    await rate('Presque')
    expect($('.miss-page')).toBeTruthy()
  })

  it('asks for nothing and opens nothing on a card that is not stuck', async () => {
    serve([inu, zasshi])
    await today()
    expect(asked('/api/card-extras')).toHaveLength(0)
    await rate('Raté')
    expect($('.miss-page')).toBeNull()
    expect(word()).toBe('雑誌')
    expect(asked('/api/card-extras')).toEqual([expect.stringContaining('help=1')])
  })

  it('is never waited for: what has not arrived opens nothing', async () => {
    help = null
    serve([zasshi, inu])
    await today()
    await rate('Raté')
    expect($('.miss-page')).toBeNull()
    expect(word()).toBe('犬')
  })

  it('holds the run\'s end until it is read', async () => {
    serve([zasshi])
    await today()
    await rate('Raté')
    expect($('.elsewhere')).toBeNull()
    expect($('.miss-page')).toBeTruthy()
    await go()
    expect($('.elsewhere')).toBeTruthy()
  })

  it('goes on however it is shut', async () => {
    serve([zasshi, inu])
    await today()
    await rate('Raté')
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await settle(300)
    expect($('.miss-page')).toBeNull()
    expect(word()).toBe('犬')
  })

  it('says the sentence and takes it apart, over the page', async () => {
    serve([zasshi, inu])
    await today()
    await rate('Raté')
    $('.miss-page [aria-label="Écouter la phrase"]').click()
    expect(speakSentence).toHaveBeenCalledWith('その雑誌はどこで買えますか。', null)
    $('.miss-page [data-action="strip-breakdown"]').click()
    await settle(60)
    expect($('.test-breakdown').dataset.over).toBe('true')
    expect($('.miss-page')).toBeTruthy()
  })

  it('opens in a vocabulary run too', async () => {
    serve([zasshi, inu])
    await run('/learn/vocab/N5/vocab.flashcard.f2b', '/learn/vocab/:level/:mode', <VocabRun session={session} />)
    await rate('Raté')
    expect($('.miss-page__word').textContent).toBe('雑誌')
    await go()
    expect(word()).toBe('犬')
  })

  it('opens on a kanji with its words, and leaves the writing drill its place', async () => {
    const sei = {
      card_id: 'kanji_N5_生', mode: 'kanji.flashcard.f2b', direction: 'f2b', kanji: '生', kana: 'せい',
      meaning: 'vie; naissance', stage: 'learning', stuck: true, hints: {}, review_preview: PREVIEW,
    }
    serve([sei, { ...sei, card_id: 'kanji_N5_火', kanji: '火', stuck: undefined }])
    await run('/learn/kanji/N5/kanji.flashcard.f2b', '/learn/kanji/:level/:mode', <KanjiRun session={session} />)
    await rate('Raté')
    expect($('.miss-page__word').textContent).toBe('生')
    expect($('.miss-page__kana')).toBeNull()
    expect($$('.miss-page .cstrip__glyph').map(g => g.textContent)).toEqual(['学生'])
    await go()
    expect(word()).toBe('火')
    await cleanup()

    localStorage.clear()
    localStorage.setItem('lang', 'fr')
    resetMissedToday()
    serve([{ ...sei, mode: 'kanji.flashcard.b2f', direction: 'b2f' }])
    await run('/learn/kanji/N5/kanji.flashcard.b2f', '/learn/kanji/:level/:mode', <KanjiRun session={session} />)
    await rate('Raté')
    expect($('.drawing-overlay')).toBeTruthy()
    expect($('.miss-page')).toBeNull()
  })

  it('fits a small phone, Continue in reach', async () => {
    serve([zasshi, inu])
    await today()
    await rate('Raté')
    const page = $('.miss-page').getBoundingClientRect()
    const button = $('[data-action="miss-continue"]').getBoundingClientRect()
    expect(button.bottom).toBeLessThanOrEqual(window.innerHeight)
    expect(page.top).toBeGreaterThan(0)
    expect($('.miss-page').scrollWidth).toBeLessThanOrEqual($('.miss-page').clientWidth)
  })
})
