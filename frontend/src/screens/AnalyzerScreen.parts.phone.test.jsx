import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { MemoryRouter } from 'react-router-dom'
import { LangProvider } from '../LangContext'
import '../index.css'

// ── 部品 — every part of a line lights, and opens a card (plan 362) ──
// The owner's rule, on the three lines of a subtitle that broke it:
// 鏡の中のあんたが、 (あんた dark, the 、 alone on a line of its own),
// え、本当に。 (え and に dark) and 良さそうじゃの。 (じゃ and の dark, and
// the そう of 良さそう opening nothing when pressed).

const tok = (surface, start, pos, more = {}) => ({
  surface, start, end: start + surface.length, reading: surface, pos, vocab_match: null, kanji_matches: [], furigana: [{ text: surface }], ...more,
})
const card = (kanji, kana, meaning) => ({
  vocab_match: { level: 'N5', raw_id: `vocab_N5_${kanji}_${kana}`, entry: { kanji, kana, meaning }, stats: { status: 'not_started' } },
})
const point = (pattern, start, end, kind = 'marker') => ({
  raw_id: `grammar_N5_${pattern}`, pattern, level: 'N5', kind, start, end, segments: [[start, end]], meaning: { en: pattern, fr: pattern },
})
const TRACK = [
  { text: '鏡の中のあんたが、', cue_start: 1, cue_end: 3, unknown_count: 0, available: true,
    grammar: [point('の', 1, 2), point('の', 3, 4), point('が', 7, 8)],
    tokens: [
      tok('鏡', 0, 'noun', card('鏡', 'かがみ', 'mirror')), tok('の', 1, 'particle'), tok('中', 2, 'noun', card('中', 'なか', 'inside')),
      tok('の', 3, 'particle'), tok('あんた', 4, 'pronoun', { gloss: { en: 'you, from あなた', fr: 'toi, de あなた', es: 'tú, de あなた' } }),
      tok('が', 7, 'particle'), tok('、', 8, 'symbol'),
    ] },
  { text: '良さそうじゃの。', cue_start: 3, cue_end: 5, unknown_count: 0, available: true,
    grammar: [point('〜そうだ', 2, 4, 'pattern')],
    tokens: [
      tok('良さ', 0, 'adjective', card('良い', 'よい', 'good')), tok('そう', 2, 'other'),
      tok('じゃ', 4, 'auxiliary', { gloss: { en: 'is', fr: 'est : だ', es: 'es' } }),
      tok('の', 6, 'particle', { gloss: { en: 'you know', fr: 'n’est-ce pas', es: 'verdad' } }), tok('。', 7, 'symbol'),
    ] },
  { text: '手をつけて', cue_start: 5, cue_end: 7, unknown_count: 0, available: true, grammar: [point('を', 1, 2)],
    tokens: [
      tok('手', 0, 'noun', card('手', 'て', 'hand')), tok('を', 1, 'particle'),
      tok('つけ', 2, 'verb', { gloss: { en: '付ける, 着ける…', fr: '付ける, 着ける…', es: '付ける, 着ける…' }, broad: true,
        maybe: [card('付ける', 'つける', 'to attach').vocab_match, card('着ける', 'つける', 'to put on').vocab_match] }),
      tok('て', 4, 'particle', { gloss: { en: 'and', fr: 'et', es: 'y' } }),
    ] },
]
const SESSION = {
  status: 'ready', source: 'youtube', sourceRef: 'x', videoId: 'dQw4w9WgXcQ',
  windowCapped: false, truncated: 0, sentences: TRACK,
}
const ROW = { id: 7, sourceRef: 'x', source: 'youtube', createdAt: new Date().toISOString(), sentenceCount: 2, videoId: 'dQw4w9WgXcQ', firstLine: '鏡の中のあんたが、' }

const apiJson = vi.fn()
const apiFetch = vi.fn()
vi.mock('../lib/api', () => ({
  apiJson: (...a) => apiJson(...a),
  apiFetch: (...a) => apiFetch(...a),
  apiUpload: vi.fn(),
  ApiError: class ApiError extends Error {},
}))
vi.mock('../components/analysis/useMining', async importOriginal => ({
  ...(await importOriginal()),
  useMining: () => ({ decks: [], mineApp: vi.fn(), mineCloze: vi.fn(), ensureDeck: vi.fn() }),
}))
vi.mock('../components/video/VideoPlayer', async () => {
  const { forwardRef, useImperativeHandle } = await import('react')
  const handle = {
    play: vi.fn(), pause: vi.fn(), seekTo: vi.fn(), currentTime: () => 0,
    title: () => 'Un film', channel: () => 'Une chaîne',
  }
  return {
    VideoPlayer: forwardRef(function MockVideoPlayer(_p, ref) {
      useImperativeHandle(ref, () => handle)
      return <div className="video-player__frame" />
    }),
  }
})
globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })

const { default: AnalyzerScreen } = await import('./AnalyzerScreen')

const settle = (ms = 60) => new Promise(r => setTimeout(r, ms))

function serve() {
  apiJson.mockReset()
  apiJson.mockImplementation(async url => {
    if (url === '/api/video/session/7') return SESSION
    if (url === '/api/video/session/7/translations') return { start: 0, lines: ['Toi, dans le miroir', 'Ça a l’air bien'] }
    return {}
  })
}

beforeEach(() => {
  serve()
  apiFetch.mockReset()
  apiFetch.mockImplementation(async url => ({
    ok: true, status: 200, json: async () => (url === '/api/video/sessions' ? [ROW] : []),
  }))
})

async function openVideo() {
  const screen = await render(
    <LangProvider>
      <MemoryRouter initialEntries={['/dictionary/analyzer']}>
        <div className="phone">
          <div className="phone__content">
            <AnalyzerScreen session={{}} />
          </div>
        </div>
      </MemoryRouter>
    </LangProvider>
  )
  await vi.waitFor(() => expect(screen.container.querySelector('.anl-row__open')).not.toBeNull())
  screen.container.querySelector('.anl-row__open').click()
  await vi.waitFor(() => expect(screen.container.querySelector('.anl-m__subs .anl-subs__line')).not.toBeNull(), { timeout: 3000 })
  await settle(60)
  return screen
}

const parts = screen => [...screen.container.querySelectorAll('.anl-m__subs .tok')]
const part = (screen, surface) => parts(screen).find(el => el.querySelector('.tok__word').textContent === surface)

// A part is lit by the rule under it or the frame around it.
function lit(el) {
  const rule = getComputedStyle(el).borderBottomColor !== 'rgba(0, 0, 0, 0)'
  const frame = el.closest('.anl-subs__pt')
  return rule || Boolean(frame && getComputedStyle(frame).boxShadow !== 'none')
}

async function pressed(screen, surface) {
  part(screen, surface).click()
  await vi.waitFor(() => expect(document.querySelector('[role="dialog"] .dict-entry')).not.toBeNull())
  return document.querySelector('[role="dialog"]')
}

async function closed() {
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull())
}

describe('every part of a line on a phone', () => {
  it('is lit, and is a button, but for its marks', async () => {
    const screen = await openVideo()
    for (const el of parts(screen)) {
      const mark = el.textContent === '、'
      expect(el.tagName).toBe(mark ? 'SPAN' : 'BUTTON')
      expect(lit(el), el.textContent).toBe(!mark)
    }
    screen.container.querySelector('.anl-m__line--next').click()
    await vi.waitFor(() => expect(part(screen, 'じゃ')).toBeTruthy())
    for (const el of parts(screen)) expect(lit(el), el.textContent).toBe(el.textContent !== '。')
  })

  it('never leaves a mark alone on a line', async () => {
    const screen = await openVideo()
    const line = screen.container.querySelector('.anl-m__subs .anl-subs__line')
    const foot = el => el.querySelector('.tok__word').getBoundingClientRect().bottom
    // Every width the line may be given, whichever word it breaks on.
    for (const width of [340, 300, 260, 220, 180, 140]) {
      line.style.width = `${width}px`
      expect(Math.abs(foot(part(screen, '、')) - foot(part(screen, 'が'))), `${width}px`).toBeLessThan(8)
    }
  })

  it('opens a card on a part no entry and no rule explains', async () => {
    const screen = await openVideo()
    const asked = globalThis.fetch.mock.calls.length + apiFetch.mock.calls.length
    const dialog = await pressed(screen, 'あんた')
    expect(dialog.querySelector('.dict-plate__word').textContent).toBe('あんた')
    expect(dialog.querySelector('.dict-plate__level').textContent).toBe('Pronom')
    expect(dialog.querySelector('.dict-plate__caption').textContent).toBe('toi, de あなた')
    // ... shown where it stands, and nothing asked for: the card is the token.
    expect(dialog.querySelector('.dict-ex__jp').textContent).toBe('鏡の中のあんたが、')
    expect(dialog.querySelector('.dict-ex__hl').textContent).toBe('あんた')
    expect(globalThis.fetch.mock.calls.length + apiFetch.mock.calls.length).toBe(asked)
    await closed()
  })

  it('opens the rule a part is written in, a construction\'s too', async () => {
    const screen = await openVideo()
    screen.container.querySelector('.anl-m__line--next').click()
    await vi.waitFor(() => expect(part(screen, 'そう')).toBeTruthy())
    part(screen, 'そう').click()
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).not.toBeNull())
    expect(apiFetch.mock.calls.some(([url]) => String(url).includes(`id=${encodeURIComponent('grammar_N5_〜そうだ')}`))).toBe(true)
  })

  it('names every word a verb in kana may be, each a door to its own card', async () => {
    const screen = await openVideo()
    for (const next of ['じゃ', 'つけ']) {
      screen.container.querySelector('.anl-m__line--next').click()
      await vi.waitFor(() => expect(part(screen, next)).toBeTruthy())
    }
    const dialog = await pressed(screen, 'つけ')
    const doors = [...dialog.querySelectorAll('section[aria-label="Les mots que cela peut être"] .dict-word')]
    expect(doors.map(el => el.querySelector('.dict-word__jp ruby').firstChild.textContent)).toEqual(['付ける', '着ける'])
    expect(doors[1].querySelector('.dict-word__gloss').textContent).toBe('To put on')
    doors[1].click()
    await vi.waitFor(() => expect(apiFetch.mock.calls.some(([url]) => String(url).includes(encodeURIComponent('着ける')))).toBe(true))
  })
})
