import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import { LangProvider } from './LangContext'
import CARDS from './testing/practiceCards.json'
import SET from './testing/shadowSet.json'
import './index.css'

// ── 復唱 at the desk (plan 372) ──────────────────────────────────────
// Speaking's station holds two exercises: the switch over its grades turns
// the page, its records and its departure to the one chosen, and the
// address keeps it. In the run, Space says the line again and Enter goes
// on, as a card's own keys do.

vi.mock('./stores/boarding', () => ({ board: commit => commit() }))
const SUMMARY = { level: 3, jlptLevel: 'N5', streak: 1 }
vi.mock('./stores/profileSummary', async o => ({ ...(await o()),
  useProfileSummary: () => SUMMARY,
  useProfileSummaryState: () => ({ summary: SUMMARY, failed: false }),
}))
vi.mock('./stores/stats', () => ({ useStats: () => ({ data: { items: { vocab: { N5: { total: 730, learned: 12, started: 60, score: 0 } } } }, failed: false }), refreshStats: vi.fn() }))
vi.mock('./stores/stationSamples', () => ({
  useStationSamples: source => Object.fromEntries(Object.entries(CARDS[source] ?? {}).map(([level, own]) => [level, { sample: [own.card.jp], size: 95, ...own }])),
}))
const yesterday = new Date(Date.now() - 86400000).toISOString()
const RECORD = {
  speaking: { N5: { done: 10, right: 0, of: 0, last: yesterday, wait: 1900 } },
  shadowing: { N5: { done: 5, right: 0, of: 0, last: yesterday, match: 73 } },
}
vi.mock('./stores/practiceRecord', () => ({ usePracticeRecord: () => ({ data: RECORD, failed: false }), forgetPracticeRecord: vi.fn() }))
const FAR = { jp: 'お箸はいりますか。', sub: null, score: [41, 100], at: yesterday }
vi.mock('./stores/practiceStop', () => ({
  usePracticeStop: (key, stop) => (RECORD[key]?.[stop] ? { stop, record: RECORD[key][stop], misses: key === 'shadowing' ? [FAR] : [], known: [] } : null),
  forgetPracticeStops: vi.fn(),
}))
vi.mock('./lib/api', async o => ({
  ...(await o()),
  apiFetch: vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) })),
  apiJson: vi.fn(async path => (path.startsWith('/api/speaking/shadow/batch') ? { level: 'N5', ...SET } : {})),
}))
const said = vi.hoisted(() => [])
vi.mock('./lib/audio', async o => ({
  ...(await o()),
  playUi: vi.fn(), playClick: vi.fn(), playToggle: vi.fn(), playAnnouncement: vi.fn(), startAmbiance: vi.fn(), stopAmbiance: vi.fn(), stopSpeaking: vi.fn(),
  speakLine: vi.fn(async jp => { said.push(jp); return true }),
  lineClip: vi.fn(async () => ({ duration: 0.05, sampleRate: 24000, getChannelData: () => new Float32Array(1200) })),
}))
vi.mock('./domain/shadowing', async o => ({ ...(await o()), GAP_MS: 10, turnMs: () => 60 }))
globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })

const { default: SentenceStation } = await import('./screens/SentenceStation')
const { default: ShadowRun } = await import('./screens/ShadowRun')
const { StageFrame } = await import('./components/chrome/Shell')
const { reloadSpeakingMic } = await import('./stores/speakingMic')

const $ = sel => document.querySelector(sel)
const $$ = sel => [...document.querySelectorAll(sel)]
const at = { path: null }
function Probe() {
  const { pathname, search } = useLocation()
  at.path = pathname + search
  return null
}
async function mount(path) {
  await render(
    <LangProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/practice/speaking" element={<SentenceStation session={{}} base="/practice/speaking" levelsOnly />} />
          <Route element={<StageFrame />}><Route path="/practice/speaking/shadowing/:level" element={<ShadowRun session={{}} />} /></Route>
          <Route path="*" element={null} />
        </Routes>
        <Probe />
      </MemoryRouter>
    </LangProvider>
  )
  await document.fonts.ready
}
const choose = name => $$('.prc-sources button, .prc-sources [role="radio"]').find(b => b.textContent.trim() === name).click()
const press = key => (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('lang', 'en')
  // The desk's keys are what is asked here; no microphone is.
  localStorage.setItem('jp-speaking-mic', 'off')
  reloadSpeakingMic()
  said.length = 0
})

describe('Speaking’s station', () => {
  it('turns to the exercise chosen: its page, its records and its departure', async () => {
    await mount('/practice/speaking?level=N5')
    await vi.waitFor(() => expect($('.prc-page')).not.toBeNull())
    expect($('.prc-fig--wait, .prc-page').textContent).toContain('1.9s')
    expect($('.spk-mel')).toBeNull()
    choose('Shadowing')
    await vi.waitFor(() => expect(at.path).toBe('/practice/speaking?exercise=shadowing&level=N5'))
    const page = $('.prc-page')
    expect(page.textContent).toContain('Your melody is drawn over Tsuji’s')
    expect(page.textContent).toContain(`${CARDS.speaking.N5.card.shadow.size} lines to say back.`)
    expect(page.querySelector('.prc-spec__jp').textContent).toBe(CARDS.speaking.N5.card.shadow.jp)
    expect(page.querySelectorAll('.spk-mel__kana i')).toHaveLength(CARDS.speaking.N5.card.shadow.melody.sounds.length)
    expect(page.textContent).toContain('73')
    // The furthest line, by how far: neither right nor wrong.
    expect($('.prc-line__jp').textContent).toBe(FAR.jp)
    expect($('.prc-line__fig').textContent).toBe('41%')
    expect($('.prc-line__mark--miss')).toBeNull()
    // The grades' own records and samples are the exercise's too.
    expect($$('.route-stop')[0].textContent).toContain('73% of the melody')
    $('.prc-head .btn-primary').click()
    await vi.waitFor(() => expect(at.path).toBe('/practice/speaking/shadowing/N5'))
  })

  it('keeps the exercise from one grade to the next', async () => {
    await mount('/practice/speaking?exercise=shadowing&level=N5')
    await vi.waitFor(() => expect($$('.route-stop')).toHaveLength(5))
    const stop = $$('.route-stop')[1]
    ;(stop.matches('a, button') ? stop : stop.querySelector('a, button')).click()
    await vi.waitFor(() => expect(at.path).toBe('/practice/speaking?exercise=shadowing&level=N4'))
    choose('Quick answer')
    await vi.waitFor(() => expect(at.path).toBe('/practice/speaking?level=N4'))
  })

  it('holds the line whole in its well', async () => {
    await mount('/practice/speaking?exercise=shadowing&level=N5')
    await vi.waitFor(() => expect($('.prc-spec .spk-mel')).not.toBeNull())
    const well = $('.prc-spec').getBoundingClientRect()
    const drawn = $('.prc-spec .spk-mel').getBoundingClientRect()
    expect(drawn.bottom).toBeLessThanOrEqual(well.bottom)
    expect(drawn.right).toBeLessThanOrEqual(well.right)
  })
})

describe('the run’s keys', () => {
  it('say the line again on Space, and go on with Enter', async () => {
    await mount('/practice/speaking/shadowing/N5')
    await vi.waitFor(() => expect(document.activeElement?.classList.contains('spk-dial')).toBe(true))
    document.activeElement.click()
    await vi.waitFor(() => expect($('.spk-dock')).not.toBeNull())
    press(' ')
    await vi.waitFor(() => expect(said).toEqual([SET.lines[0].jp, SET.lines[0].jp]))
    await vi.waitFor(() => expect($('.spk-dock')).not.toBeNull())
    press('Enter')
    await vi.waitFor(() => expect(said.at(-1)).toBe(SET.lines[1].jp))
    expect(said).toHaveLength(3)
  })
})
