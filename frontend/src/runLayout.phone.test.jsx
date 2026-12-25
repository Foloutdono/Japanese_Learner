import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { LangProvider } from './LangContext'
import ladder from './testing/grammarLadder.json'
import { appFonts } from './testing/appFonts'
import './skin/faces'
import './index.css'

// ── The run on a short phone, in both styles ──────────────────
// Four things a learner's 360×725 phone showed (2026-12-24), and that no
// other test could see: the ladder's ring stuck out of Dream lake's lit
// screen, the answer's two fields lay over the sentence they answer, a
// kanji's choices were cut in their rows and ran under the hint's key,
// and the preferences' Vocab | Kanji control was squashed to a line. The
// reveal's keys on the answer's first word came with them.

const apiJson = vi.hoisted(() => vi.fn())
const CHOSEN = {
  vocab: ['example', 'kanji'], kanji: ['words', 'strokes'],
  choices: { vocab: { question: ['furigana', 'sentence'], answer: ['example', 'kanji', 'meanings', 'pair', 'verb'] }, kanji: { question: [], answer: ['words', 'radical', 'strokes'] } },
}
const EX = { words: [{ kanji: '完成', kana: 'かんせい', meaning: 'achèvement, perfection, accomplissement' }, { kanji: '成人', kana: 'せいじん', meaning: 'adulte' }], strokes: 6 }
vi.mock('./lib/api', () => ({
  api: p => p, apiFetch: vi.fn(async () => ({ ok: true, status: 200, json: async () => CHOSEN })),
  apiJson: (...a) => apiJson(...a), apiJsonWithTimeout: vi.fn(), apiUpload: vi.fn(), ApiError: class extends Error {},
}))
vi.mock('./stores/today', () => ({ useTodaySummary: () => ({ data: { total: 96, lanes: [], next_due: null }, failed: false }), refreshToday: vi.fn(), seedTodaySummary: vi.fn() }))
vi.mock('./stores/credits', async o => ({ ...(await o()), useCredits: () => ({ balance: 84, cap: 120, dailyRefill: 90, nextCreditAt: null, plan: 'free', unlimited: false, enforced: true }) }))
vi.mock('./lib/audio', async o => ({ ...(await o()), playKana: vi.fn(), playCorrect: vi.fn(), playWrong: vi.fn(), playClick: vi.fn(), playUi: vi.fn(), playSfx: vi.fn(), speakJapanese: vi.fn(), speakLine: vi.fn(async () => true), stopSpeaking: vi.fn() }))
vi.mock('./lib/reviews', () => ({ postReview: vi.fn(async () => ({})), staleCards: vi.fn(async () => []), reviewsSettled: vi.fn(async () => {}) }))
vi.mock('./lib/supabase', () => ({ supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'tok' } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } } }))
globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })
const { default: TodayRun } = await import('./screens/TodayRun')
const settle = (ms = 350) => new Promise(r => setTimeout(r, ms))
const lane = (source, deck, mode) => ({ id: `s~${source}~${deck}~${mode}`, kind: 'section', source, deck, mode })
const two = { ...ladder.build, source: 'grammar', lane: lane('grammar', 'N5', 'grammar.ladder'), stage: 'learning', lesson: null,
  step: { step: 3, group: 'build', at: 1, of: 4, relapse: false },
  build: { key: 'ex:9', tr: 'Laquelle est la plus proche, la sortie est ou la sortie ouest ?', pieces: [
    { furigana: [{ text: '東', reading: 'ひがし' }, { text: 'の' }, { text: '出', reading: 'で' }, { text: '口', reading: 'ぐち' }] }, { gap: 0, size: 1 },
    { furigana: [{ text: '西', reading: 'にし' }, { text: 'の' }, { text: '出', reading: 'で' }, { text: '口', reading: 'ぐち' }] }, { gap: 1, size: 5 },
    { furigana: [{ text: 'ちかいですか。' }] }] } }
const M = ['Décédé; feu ...; mon regretté ...; mourir; périr; détruire', "Dire (humble); s'appeler (humble); j'ai l'honneur de; signe de la 9ème branche terrestre; signe du Singe (zodiaque); 15 h à 17 h", 'Règne; être en paix; se calmer; maîtriser; réprimer; gouvernement; guérir; réparer; préserver', "S'évader; s'échapper; fuir; se dérober à; libérer"]
const kanji = { card_id: 'kanji_N3_治', source: 'kanji', lane: lane('kanji', 'N3', 'kanji.flashcard.f2b'), mode: 'kanji.flashcard.f2b', direction: 'f2b', kanji: '治', kana: 'ジ・チ・おさ.める・おさ.まる・なお.る・なお.す', meaning: M[2], stage: 'learning', progress: 0.12, hints: { indice_1: M.map((meaning, i) => ({ kanji: '亡申治逃'[i], meaning })) }, review_preview: {} }
const sei = { ...kanji, card_id: 'kanji_N3_成', kanji: '成', kana: 'セイ・ジョウ・な.る・な.す・-な.す', meaning: "se changer en; devenir; obtenir; croissance; s'écouler; accomplir", stage: 'new', progress: 0, hints: {},
  reading_shares: { total: 22, readings: { 'セイ': 19, 'な.る': 2, 'な.す': 1 } } }
async function mount(cards) {
  let n = 0
  apiJson.mockImplementation(async url => {
    if (String(url).startsWith('/api/today/cards')) return { cards: n++ ? [] : cards }
    if (String(url).startsWith('/api/card-extras')) return { extras: { 'kanji_N3_成': EX }, chosen: CHOSEN }
    if (String(url).includes('card-contents')) return CHOSEN
    return {}
  })
  const s = await render(<LangProvider><MemoryRouter initialEntries={['/today/run']}><Routes><Route path="/today/run" element={<TodayRun session={{ access_token: 'tok' }} />} /></Routes></MemoryRouter></LangProvider>)
  await appFonts(); await settle(); await appFonts(); await settle()
  return s
}

const box = q => (typeof q === 'string' ? document.querySelector(q) : q).getBoundingClientRect()

beforeEach(() => {
  document.documentElement.dataset.chrome = 'stage'
  sessionStorage.clear(); localStorage.clear(); localStorage.setItem('lang', 'fr')
})
afterEach(async () => {
  delete document.documentElement.dataset.skin
  delete document.documentElement.dataset.chrome
  window.scrollTo(0, 0)
  await page.viewport(390, 844)
})

describe.each(['station', 'dream'])('the run at 360×725, %s', skin => {
  beforeEach(async () => {
    await page.viewport(360, 725)
    if (skin === 'dream') document.documentElement.dataset.skin = 'dream'
  })

  it('keeps the ladder ring inside the card face', async () => {
    await mount([two])
    const ring = box('.gl-ring'), face = box('.prompt-card__body')
    expect(ring.top).toBeGreaterThan(face.top)
    expect(ring.right).toBeLessThan(face.right)
  })

  it('stands two fields on one line, on a ground of their own, clear of the translation', async () => {
    await page.viewport(360, 535) // the keyboard up
    await mount([two])
    const [a, b] = document.querySelectorAll('.gl-entry input')
    expect(box(a).top).toBeCloseTo(box(b).top, 0)
    const foot = getComputedStyle(document.querySelector('.stage__foot'))
    expect(foot.backgroundImage !== 'none' || foot.backgroundColor !== 'rgba(0, 0, 0, 0)').toBe(true)
    const range = document.createRange()
    const walk = document.createTreeWalker(document.querySelector('.prompt-card'), NodeFilter.SHOW_TEXT)
    let tr = null
    while (walk.nextNode()) if (walk.currentNode.data.includes('sortie ouest')) tr = walk.currentNode
    range.selectNodeContents(tr)
    expect(range.getBoundingClientRect().bottom).toBeLessThanOrEqual(box(a).top)
  })

  it('prints four short choices whole, the last over the hint key, and the full gloss once answered', async () => {
    await mount([kanji])
    document.querySelector('[data-hint="indice_1"]').click(); await settle()
    const rows = [...document.querySelectorAll('.mcq-row')]
    expect(rows).toHaveLength(4)
    for (const r of rows) expect(r.scrollHeight).toBeLessThanOrEqual(r.clientHeight)
    expect(box(rows[3]).bottom).toBeLessThanOrEqual(box('.rating-bar').top)
    expect(rows[1].textContent).not.toContain('zodiaque')
    rows[1].click(); await settle(900)
    const [, picked, right, other] = document.querySelectorAll('.mcq-row')
    expect(picked.textContent).toContain('zodiaque')
    expect(right.textContent).toContain('préserver')
    for (const r of [picked, right]) expect(r.scrollHeight).toBeLessThanOrEqual(r.clientHeight)
    // A choice nobody made folds away whole, padding and all.
    expect(box(other).height).toBe(0)
  })

  it('keeps the reveal keys off the answer', async () => {
    await mount([sei])
    document.querySelector('.flashcard').click(); await settle(900)
    const range = document.createRange()
    const walk = document.createTreeWalker(document.querySelector('.prompt-card'), NodeFilter.SHOW_TEXT)
    let title = null
    while (!title && walk.nextNode()) if (/se changer en/i.test(walk.currentNode.data)) title = walk.currentNode
    range.selectNodeContents(title)
    // The line's box carries the font's leading over its capitals.
    expect(range.getBoundingClientRect().top + 4).toBeGreaterThanOrEqual(box('.reveal-actions').bottom)
  })

  it('draws the preferences control at its full height', async () => {
    await mount([kanji])
    document.querySelector('[data-action="run-menu"]').click(); await settle()
    document.querySelector('[data-action="personalize"]').click(); await settle(900)
    const seg = document.querySelector('.sheet > .seg')
    expect(seg.scrollHeight).toBeLessThanOrEqual(seg.clientHeight)
    for (const b of seg.querySelectorAll('button')) expect(box(b).height).toBeGreaterThanOrEqual(32)
  })
})
