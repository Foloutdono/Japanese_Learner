import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { userEvent } from 'vitest/browser'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { LangProvider } from './LangContext'
import './index.css'

// ── 机 — 三面, the practice runs on three panels (plan 129) ─────────────
// Reading, translation, dictation, composition and comprehension stand on
// the card runs' three columns (plan 126): this run's figures over the
// run's panel (the asking and the rhythm) at the left, the exercise in
// the middle with its floor one framed row, and the breakdown, the
// lesson or the text at the right, sealed until the grade. The elements
// print no key caps; Help lists them. The phone's side is
// deskfree.phone.

const apiFetch = vi.hoisted(() => vi.fn())
const apiJson = vi.hoisted(() => vi.fn())
vi.mock('./lib/api', () => ({
  api: p => p,
  apiFetch: (...a) => apiFetch(...a),
  apiJson: (...a) => apiJson(...a),
  apiJsonWithTimeout: vi.fn(),
  apiUpload: vi.fn(),
  ApiError: class ApiError extends Error {},
}))
vi.mock('./lib/audio', async o => ({
  ...(await o()),
  playUi: () => {}, playClick: () => {}, playSfx: () => {}, playCorrect: () => {}, playWrong: () => {},
  startAmbiance: () => {}, stopAmbiance: () => {},
}))
vi.mock('./stores/stats', () => ({
  useStats: () => ({ data: null, failed: false }), refreshStats: vi.fn(), seedStats: vi.fn(),
}))
globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })

const { default: ReadingRun } = await import('./screens/ReadingRun')
const { default: TranslationRun } = await import('./screens/TranslationRun')
const { default: DictationRun } = await import('./screens/DictationRun')
const { seedSummary } = await import('./stores/profileSummary')

const settle = (ms = 150) => new Promise(r => setTimeout(r, ms))
const $ = s => document.querySelector(s)
const $$ = s => [...document.querySelectorAll(s)]
const ok = body => ({ ok: true, status: 200, json: async () => body })

const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAgD4AAAB9AAACABAAZGF0YQAAAAA='
const FIRST = { phrase: '電気をつけましょうか。', romaji: 'denki o tsukemashou ka', translation: 'Shall I turn on the light?', translation_lang: 'en', display_seconds: 30 }
const SECOND = { ...FIRST, phrase: '山へ行きます。', romaji: 'yama e ikimasu', translation: 'I go to the mountain.' }
const THIRD = { ...FIRST, phrase: '駅で会いました。', romaji: 'eki de aimashita', translation: 'We met at the station.' }
const tok = (surface, reading, meaning) => ({
  surface, reading, meaning, pos: 'noun', furigana: [{ text: surface, reading }], kanji_matches: [],
  vocab_match: { level: 'N5', raw_id: `vocab_N5_${surface}_${reading}`, entry: { word: surface, kanji: surface, kana: reading, meaning }, stats: { status: 'learning' } },
})
const analysisOf = phrase => ({
  text: phrase, level: 'N5', available: true, grammar: [], unknown_count: 0, off_deck_count: 0,
  tokens: [tok(phrase.slice(0, 2), 'よみ', `the words of ${phrase}`)],
})
const REVEAL = {
  id: 'clip-one', level: 'N5', jp: FIRST.phrase, kana: 'でんきをつけましょうか。', romaji: FIRST.romaji,
  furigana: [{ text: FIRST.phrase }], translation: FIRST.translation, translation_lang: 'en', accuracy: 90, matched: 'romaji',
}

// Which phrases' breakdowns fail, to commit a line with none.
let failing = new Set()
beforeEach(() => {
  failing = new Set()
  seedSummary({ username: 'Aiko', level: 20, xp: 1076, xpPrevLevel: 1000, xpForNext: 1398 })
  apiFetch.mockReset()
  apiFetch.mockImplementation(async (url, _session, init) => {
    const u = String(url)
    if (u.startsWith('/api/reading/batch') || u.startsWith('/api/translation/batch')) return ok({ phrases: [FIRST, SECOND, THIRD] })
    if (u === '/api/reading/check') return ok({ accuracy: 17, matched: 'romaji' })
    if (u === '/api/reading/result' || u === '/api/translation/result') return ok({ xp_earned: 7 })
    if (u === '/api/translation/analyze') return ok({ review: null, analysis: 'Natural.' })
    if (u.startsWith('/api/dictionary?')) {
      const q = new URLSearchParams(u.split('?')[1]).get('q')
      return ok({ results: [{ type: 'vocab', kanji: q, kana: 'よみ', meaning: q, level: 'N5', status: { status: 'new' }, senses: [], examples: [] }] })
    }
    if (u === '/api/phrase/analyze') {
      const { phrase } = JSON.parse(init.body)
      if (failing.has(phrase)) return { ok: false, status: 503, json: async () => ({}) }
      return ok(analysisOf(phrase))
    }
    return ok({})
  })
  apiJson.mockReset()
  apiJson.mockImplementation(async path => {
    if (path.startsWith('/api/dictation/batch')) {
      return { level: 'N5', max_plays: 2, clips: [{ id: 'clip-one', level: 'N5', audioSrc: SILENCE }, { id: 'clip-two', level: 'N5', audioSrc: `${SILENCE}#2` }] }
    }
    if (path === '/api/dictation/check') return REVEAL
    if (path === '/api/dictation/result') return { xp_earned: 7 }
    return {}
  })
})

function Run({ at, path, element }) {
  return (
    <LangProvider>
      <MemoryRouter initialEntries={[at]}>
        <Routes><Route path={path} element={element} /></Routes>
      </MemoryRouter>
    </LangProvider>
  )
}
const reading = () => render(<Run at="/practice/reading/level/N5" path="/practice/reading/level/:level" element={<ReadingRun session={null} />} />)

// Play, type, Enter, a digit: the sentence on the stage, graded ('1' is
// the best on either scale). Play by its button: the field takes the
// focus as the sentence shows.
async function grade(answer, digit = '1') {
  $('.clip-player__play').click()
  await settle(20)
  await userEvent.keyboard(answer)
  await userEvent.keyboard('{Enter}')
  await settle(250)
  await userEvent.keyboard(digit)
  await settle(300)
}
async function next() {
  await userEvent.keyboard('{Enter}')
  await settle(300)
}

/** WCAG contrast of two colours, their channels 0-255. */
function ratio(a, b) {
  const lum = c => {
    const [r, g, bl] = c.slice(0, 3).map(v => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 })
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl
  }
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

describe('a practice run on its card', () => {
  it('is one closed card in the middle until the sentence is graded', async () => {
    await reading()
    await settle(500)
    expect($('.screen').classList.contains('desk-run--panels')).toBe(true)
    const stage = $('.stage').getBoundingClientRect()
    const screen = $('.screen').getBoundingClientRect()
    expect(Math.abs((stage.left + stage.right) / 2 - (screen.left + screen.right) / 2)).toBeLessThan(2)
    // Before the grade the breakdown is the answer: no page for it.
    expect($('.desk-run__side > .desk-sealed')).not.toBeNull()
    expect(getComputedStyle($('.desk-run__side')).display).toBe('none')
    expect($('.desk-run__side .bkd')).toBeNull()
    // The head says where the learner stands: a run with no end tracks the
    // level, and nothing says how many are left.
    expect($('.desk-runhead__far').textContent).toMatch(/20$/)
    expect($('.desk-runhead__track').getAttribute('role')).toBe('progressbar')
  })

  // Unframed since plan 185 (owner-directed): the floor stands at the
  // foot of the page, on the page's own ground.
  it('stands the floor at the page\'s foot unframed, its keys behind Help', async () => {
    await reading()
    await settle(300)
    const foot = $('form.stage__foot')
    const stage = $('.stage').getBoundingClientRect()
    const box = foot.getBoundingClientRect()
    expect(stage.bottom - box.bottom).toBeGreaterThan(0)
    expect(stage.bottom - box.bottom).toBeLessThanOrEqual(parseFloat(getComputedStyle($('.stage')).paddingBottom) + 1)
    expect(getComputedStyle(foot).borderTopStyle).toBe('none')
    expect(getComputedStyle(foot).backgroundColor).toBe('rgba(0, 0, 0, 0)')
    expect(getComputedStyle(foot).position).toBe('static')
    // The field and Check at the card's own edges.
    const edge = $('.stage .prompt-card').getBoundingClientRect()
    expect(Math.abs(box.left - edge.left)).toBeLessThan(1)
    expect(Math.abs(box.right - edge.right)).toBeLessThan(1)
    // The card grows to what the floor leaves.
    const card = $('.stage .prompt-card').getBoundingClientRect()
    expect(box.top - card.bottom).toBeLessThan(40)
    await grade('denki')
    // Next, unframed too, in the run's foot under the open card, its key
    // printed on it.
    expect(getComputedStyle($('.desk-run__foot .stage__foot')).borderTopStyle).toBe('none')
    expect($('.desk-run__foot .btn-primary .desk-kbd').textContent).toBe('Entrée')
    expect($('.desk-runhead .stage__leave .desk-kbd')).toBeNull()
    const caps = $$('.run-help .desk-keys .desk-kbd').map(k => k.textContent)
    // Space first: it shows the sentence the run's play button holds.
    expect(caps).toEqual(['Espace', 'Entrée', '1–4', 'Échap'])
    // The keys sit behind Help in the head, shut until asked for.
    const pop = $('.desk-runhead .run-help .desk-keys')
    const help = $('.desk-runhead .run-help__btn')
    expect(pop.hidden).toBe(true)
    help.click()
    await settle(40)
    expect(pop.hidden).toBe(false)
    expect(help.getAttribute('aria-expanded')).toBe('true')
    help.click()
    await settle(40)
    expect(pop.hidden).toBe(true)
  })

  // The practice card (plan 185, the owner's pick A): the prompt's short
  // sentence at the display size, the one thing on its card; then the
  // card with no foot strip, the sentence leading and the answer's well
  // under it with the miss marked.
  it('leads with the sentence: the display size on the prompt, the well under it after', async () => {
    await reading()
    await settle(300)
    $('.clip-player__play').click()
    await settle(40)
    const sentence = $('.prompt-card--page .sentence')
    expect(sentence.classList.contains('sentence--lead')).toBe(true)
    expect(getComputedStyle(sentence).fontSize).toBe('40px')
    expect($('.prompt-card__foot')).toBeNull()

    await userEvent.keyboard('denki o tsukemasu ka')
    await userEvent.keyboard('{Enter}')
    await settle(250)
    const card = $('.stage > .prompt-card--page')
    expect($('.prompt-card__foot')).toBeNull()
    const lead = card.querySelector('.pcard-lead__jp')
    expect(lead.textContent).toBe(FIRST.phrase)
    // The heading rung (1.7rem) once there is an answer under it.
    expect(getComputedStyle(lead).fontSize).toBe('27.2px')
    const well = card.querySelector('.pcard-well')
    expect(well.querySelector('.pcard-miss s').textContent).toBe('tsukemasu')
    expect(well.querySelector('.pcard-miss ins').textContent).toBe('tsukemashou')
    expect(well.getBoundingClientRect().top).toBeGreaterThan(lead.getBoundingClientRect().bottom)
    expect(well.getBoundingClientRect().right).toBeLessThanOrEqual(card.getBoundingClientRect().right)
  })

  // The keys stand on the picture under the card (plan 370): an enamel
  // face each, never a glass the night's sky shows through, its word at
  // 4.5:1 on it in either theme, and the digit that presses it.
  it('stands the rating keys under the card, each a face its word reads on in either theme', async () => {
    for (const theme of [null, 'light']) {
      if (theme) document.documentElement.setAttribute('data-theme', theme)
      else document.documentElement.removeAttribute('data-theme')
      document.body.innerHTML = ''
      await reading()
      await settle(300)
      $('.clip-player__play').click()
      await settle(20)
      await userEvent.keyboard('denki')
      await userEvent.keyboard('{Enter}')
      await settle(400)
      const bar = $('.desk-run__foot .rating-bar')
      expect(getComputedStyle(bar).borderTopStyle).toBe('none')
      expect(bar.getBoundingClientRect().top).toBeGreaterThanOrEqual($('.stage').getBoundingClientRect().bottom)
      const keys = [...bar.querySelectorAll('.rating-bar__btn')]
      expect(keys.map(k => k.querySelector('.desk-kbd').textContent)).toEqual(['4', '3', '2', '1'])
      for (const key of keys) {
        const cs = getComputedStyle(key)
        const stops = [
          ...[...cs.backgroundImage.matchAll(/rgba?\(([^)]+)\)/g)].map(m => m[1].split(',').map(Number)),
          ...[...cs.backgroundImage.matchAll(/color\(srgb ([^)]+)\)/g)].map(m => m[1].replace('/', ' ').split(/\s+/).filter(Boolean).map((v, i) => (i < 3 ? Number(v) * 255 : Number(v)))),
        ].filter(c => (c[3] ?? 1) >= 0.99)
        const face = stops.length ? stops : [cs.backgroundColor.match(/[\d.]+/g).map(Number)]
        const ink = getComputedStyle(key.querySelector('.rating-bar__btn-label')).color.match(/[\d.]+/g).map(Number)
        for (const stop of face) expect(ratio(ink, stop), `${theme ?? 'dark'} ${key.textContent}`).toBeGreaterThanOrEqual(4.5)
      }
    }
    document.documentElement.removeAttribute('data-theme')
  })

  it('opens the breakdown as the column\'s panel once graded, and counts the sentence', async () => {
    await reading()
    await settle(300)
    await grade('denki')
    expect($('.desk-run__side > .desk-pane .bkd')).not.toBeNull()
    expect($('.desk-run__side .desk-sealed')).toBeNull()
    // One sentence, good, the fare paid.
    expect($$('.desk-runhead__figs > span b').map(v => v.textContent)).toEqual(['1', '100%', '+7'])
  })
})

describe('the run\'s two pages', () => {
  // The owner cut the list of sentences and the streak's stamp
  // (2026-11-29): the page beside the card keeps the breakdown and the
  // asking alone.
  it('lists no sentence and stamps no streak, however many are passed', async () => {
    await reading()
    await settle(300)
    await grade('denki')
    await next()
    await grade('yama')
    await next()
    expect($('.desk-sentences__list')).toBeNull()
    expect($('.desk-sentence')).toBeNull()
    expect($('.run-streak')).toBeNull()
    // The sentence being written closes the card again.
    expect(getComputedStyle($('.desk-run__side')).display).toBe('none')
  })

  it('opens for translation too', async () => {
    await render(<Run at="/practice/translation/level/N5" path="/practice/translation/level/:level" element={<TranslationRun session={null} />} />)
    await settle(300)
    expect($('.desk-run--panels')).not.toBeNull()
    expect(getComputedStyle($('.desk-run__side')).display).toBe('none')
  })

  it('stands for dictation too, Help listing Space first', async () => {
    await render(<Run at="/practice/dictation/N5" path="/practice/dictation/:level" element={<DictationRun session={null} />} />)
    await settle(300)
    expect($$('.run-help .desk-keys .desk-kbd').map(k => k.textContent)).toEqual(['Espace', 'Entrée', '1–4', 'Échap'])
  })
})
