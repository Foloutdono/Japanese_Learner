import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { LangProvider } from '../LangContext'
import { StageFrame } from '../components/chrome/Shell'
// The line a shadowing set can hold at its longest, two rows of sounds.
import SET from '../testing/shadowSet.json'
import { LONG_SCENE } from './ConversationRun.fixtures'
import '@fontsource/space-grotesk/latin-700.css'
import '@fontsource/noto-sans-jp/400.css'
import '../index.css'

// ── 発話 — the speaking runs on the desk (plans 371, 372, 375) ───────
// In the frame every run has there (plan 370): the head counts the trip and
// says no share of right answers, since nothing here says one was right;
// the step's buttons stand in the frame's foot; and what a set comes to is
// whole on its page, at the short window (1280×600), the tightest. What the
// runs do is the phone's tests' (SpeakingRun, ShadowRun, ConversationSpeak).

const SENTENCES = ['電車が来ます。', 'ここで写真を撮ってもいいですか。', '母は先生です。', '水を飲みたいです。', '明日は雨でしょう。']
  .map((jp, i) => ({ id: `s${i}`, jp, translation: 'The train is coming.', translation_lang: 'en', parts: [{ text: jp, reading: '' }] }))
// The longest reply the bank asks for (N2, French), at a scene's every turn.
const LONGEST = 'Toutes mes excuses. Il y a le dernier train, et je ne peux pas me permettre d’arriver en retard à mes cours le lendemain matin : je ne peux rester que jusqu’à vingt-deux heures.'
const SCENE = { ...LONG_SCENE, turns: LONG_SCENE.turns.map(turn => ({ ...turn, me: { ...turn.me, translation: LONGEST } })) }
vi.mock('../lib/api', async o => ({
  ...(await o()),
  apiFetch: vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) })),
  apiJson: vi.fn(async path => {
    if (path.startsWith('/api/conversation/scenario/')) return JSON.parse(JSON.stringify(SCENE))
    if (path.startsWith('/api/speaking/shadow/batch')) return { level: 'N5', ...SET }
    if (path.startsWith('/api/speaking/batch')) return { level: 'N5', rounds: [0.12, 0.12, 0.12], sentences: SENTENCES }
    return { xp_earned: 5, rows: [1, 2, 3, 4, 5] }
  }),
}))
const CLIP = { duration: 0.1, sampleRate: 24000, getChannelData: () => new Float32Array(2400) }
vi.mock('../lib/audio', async o => ({
  ...(await o()),
  playUi: vi.fn(), playClick: vi.fn(), playToggle: vi.fn(), stopSpeaking: vi.fn(), speakSentence: vi.fn(),
  speakLine: vi.fn(async () => true), lineClip: vi.fn(async () => CLIP), sentenceLength: vi.fn(async () => 0),
}))
vi.mock('../lib/audio/clipLead', () => ({ clipLead: async () => 0.046 }))
vi.mock('../lib/audio/melody', () => ({
  hear: vi.fn(async () => ({})),
  follow: vi.fn(melody => ({ match: 80, sparse: false, me: melody.pitch.map(p => (p == null ? null : p * 0.8)) })),
}))
vi.mock('../domain/speaking', async o => ({ ...(await o()), standsFor: () => 60 }))
vi.mock('../domain/shadowing', async o => ({ ...(await o()), GAP_MS: 20, turnMs: () => 9000 }))
vi.mock('../lib/audio/recorder', () => ({
  canRecord: () => true,
  openRecorder: vi.fn(async () => ({
    start: () => {},
    // A quiet room, a voice, and quiet again for long enough to be over.
    take: () => Array.from({ length: 220 }, (_, i) => ({ at: i * 20, level: i >= 4 && i < 140 ? 0.2 : 0.002 })),
    level: () => 0.1,
    stop: async () => new Blob(['x'], { type: 'audio/webm' }),
    close: () => {},
  })),
  decoded: vi.fn(async () => CLIP),
  playRecording: vi.fn(async () => true),
  stopRecording: vi.fn(),
}))
globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })

const { default: SpeakingRun } = await import('./SpeakingRun')
const { default: ShadowRun } = await import('./ShadowRun')
const { default: ConversationRun } = await import('./ConversationRun')
const { reloadSpeakingMic } = await import('../stores/speakingMic')

const $ = sel => document.querySelector(sel)
const $$ = sel => [...document.querySelectorAll(sel)]
const box = el => el.getBoundingClientRect()
const seen = sel => vi.waitFor(() => expect($(sel), sel).toBeTruthy(), { timeout: 9000 })
const open = async (Run, lang) => {
  localStorage.setItem('lang', lang)
  const screen = await render(
    <LangProvider>
      <MemoryRouter initialEntries={['/practice/speaking/N5']}>
        <Routes>
          <Route element={<StageFrame />}><Route path="/practice/speaking/:level" element={<Run session={{}} />} /></Route>
        </Routes>
      </MemoryRouter>
    </LangProvider>
  )
  await document.fonts.ready
  await seen('.spk-dial')
  return screen
}
/** The frame about a step: its buttons in the foot, what it came to whole on the page. */
const framed = async what => {
  // The page and its foot at rest.
  await Promise.all(document.getAnimations()
    .filter(a => a.effect?.getComputedTiming().iterations !== Infinity)
    .map(a => a.finished.catch(() => {})))
  const leaf = $('.stage--leaf')
  const foot = $('.desk-run__foot')
  expect($$('.stage .stage__foot'), what).toHaveLength(0)
  expect(foot.querySelectorAll('button').length, what).toBeGreaterThan(0)
  expect(box(foot).top, what).toBeGreaterThanOrEqual(box(leaf).bottom - 1)
  expect(box(foot).bottom, what).toBeLessThanOrEqual(window.innerHeight + 1)
  const whole = $$('.stage--leaf .spk-outcome > *, .stage--leaf .spk-times, .stage--leaf .spk-mel__kana, .stage--leaf .spk-key')
  expect(whole.length, what).toBeGreaterThan(0)
  for (const el of whole) {
    expect(box(el).bottom, `${what} ${el.className}`).toBeLessThanOrEqual(box(leaf).bottom)
    expect(box(el).right, `${what} ${el.className}`).toBeLessThanOrEqual(box(leaf).right)
  }
}

beforeEach(async () => {
  localStorage.clear()
  localStorage.setItem('jp-speaking-mic', 'on')
  reloadSpeakingMic()
  await page.viewport(1280, 600)
})
afterEach(() => localStorage.clear())

describe('the speaking runs in the desk’s frame', () => {
  it('counts quick answer’s fifteen, and has its times whole on the page', async () => {
    for (const lang of ['en', 'fr']) {
      const screen = await open(SpeakingRun, lang)
      expect($('.desk-runhead').textContent).toMatch(/0\D+15/)
      for (let i = 0; i < 300 && !$('.spk-times'); i++) {
        if ($('.spk-ready')) $('.spk-dial').click()
        await new Promise(r => setTimeout(r, 40))
      }
      await seen('.spk-times')
      expect($('.desk-runhead').textContent).toMatch(/15\D+15/)
      expect($('.desk-runhead').textContent).not.toContain('%')
      await framed(`times ${lang}`)
      await screen.unmount()
    }
  }, 40000)

  it('has a line of two rows, its figure and what is listened to whole on the page', async () => {
    for (const lang of ['en', 'fr', 'es', 'id']) {
      const screen = await open(ShadowRun, lang)
      $('.spk-dial').click()
      await seen('.spk-outcome')
      expect($$('.spk-mel__row')).toHaveLength(2)
      await framed(`first ${lang}`)
      // Said again, the caption names the first try too: its longest.
      $$('.desk-run__foot button')[0].click()
      await vi.waitFor(() => expect($('.spk-outcome')).toBeFalsy())
      await seen('.spk-outcome')
      await framed(`again ${lang}`)
      await screen.unmount()
    }
  }, 40000)

  it('keeps a scene’s talk, the longest thing to say and the ring on the page', async () => {
    localStorage.setItem('jp-speaking-mic', 'off')
    reloadSpeakingMic()
    localStorage.setItem('lang', 'fr')
    const screen = await render(
      <LangProvider>
        <MemoryRouter initialEntries={['/practice/conversation/x/speak']}>
          <Routes>
            <Route element={<StageFrame />}><Route path="/practice/conversation/:scenario/:mode" element={<ConversationRun session={{}} />} /></Route>
          </Routes>
        </MemoryRouter>
      </LangProvider>
    )
    await document.fonts.ready
    await seen('.desk-run .btn-primary')
    $('.desk-run .btn-primary').click()
    for (let i = 0; i < 2; i++) {
      await vi.waitFor(() => expect($('.spk-cue')?.textContent).toBe('À toi'), { timeout: 9000 })
      const leaf = box($('.stage--leaf'))
      const say = $('.kaiwa-ask--say')
      expect(say.textContent).toContain(LONGEST.slice(0, 100))
      expect(box(say).top).toBeGreaterThanOrEqual(leaf.top)
      expect(box($('.spk-dial')).top).toBeGreaterThanOrEqual(box(say).bottom)
      expect(box($('.spk-dial')).bottom).toBeLessThanOrEqual(leaf.bottom)
      // The line they answer is whole over it.
      await vi.waitFor(() => {
        const line = box($$('.kaiwa-talk > .tour-line--them').at(-1).querySelector('.tour-line__text'))
        const room = box($('.kaiwa-card > .prompt-card__body'))
        expect(line.bottom).toBeLessThanOrEqual(room.bottom + 1)
        expect(line.top).toBeGreaterThanOrEqual(room.top - 1)
      })
      $('.spk-dial').click()
      await vi.waitFor(() => expect($$('.kaiwa-talk > .tour-line--me')).toHaveLength(i + 1))
    }
    await screen.unmount()
  }, 30000)
})
