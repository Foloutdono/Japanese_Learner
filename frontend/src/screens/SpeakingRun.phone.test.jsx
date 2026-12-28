import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { LangProvider } from '../LangContext'
import { StageFrame } from '../components/chrome/Shell'
import '../index.css'

// ── 即答 — quick answer on the phone (plan 369) ──────────────────────
// What the run is for: a sentence, a ring that empties, the Japanese, the
// next one, three rounds over, and what it came to. The microphone is a
// stand-in that hears a voice at a moment the test chooses; the clocks
// are the run's own, over rounds of a few hundred milliseconds.

const SENTENCES = [
  ['電車が来ます。', 'The train is coming.', [['電車', 'でんしゃ'], ['が', ''], ['来', 'き'], ['ます。', '']]],
  ['ここで写真を撮ってもいいですか。', 'May I take a photo here?', [['ここで', ''], ['写真', 'しゃしん'], ['を', ''], ['撮', 'と'], ['ってもいいですか。', '']]],
  ['母は先生です。', 'My mother is a teacher.', [['母', 'はは'], ['は', ''], ['先生', 'せんせい'], ['です。', '']]],
  ['水を飲みたいです。', 'I want to drink some water.', [['水', 'みず'], ['を', ''], ['飲', 'の'], ['みたいです。', '']]],
  ['明日は雨でしょう。', 'It will probably rain tomorrow.', [['明日', 'あした'], ['は', ''], ['雨', 'あめ'], ['でしょう。', '']]],
].map(([jp, translation, parts], i) => ({ id: `s${i}`, jp, translation, translation_lang: 'en', parts: parts.map(([text, reading]) => ({ text, reading })) }))

const calls = vi.hoisted(() => ({ asked: [], rounds: [0.12, 0.12, 0.12], batch: null, finish: null }))
vi.mock('../lib/api', async o => ({
  ...(await o()),
  apiFetch: vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) })),
  apiJson: vi.fn(async (path, _session, init) => {
    calls.asked.push([path.split('?')[0], init?.body ? JSON.parse(init.body) : null])
    if (path.startsWith('/api/speaking/batch')) return calls.batch()
    if (path === '/api/speaking/finish') return calls.finish()
    return {}
  }),
}))
const said = vi.hoisted(() => [])
vi.mock('../lib/audio', async o => ({
  ...(await o()),
  playUi: vi.fn(), playClick: vi.fn(), playToggle: vi.fn(),
  speakSentence: vi.fn(jp => said.push(jp)),
  sentenceLength: vi.fn(async () => 0),
}))
// The clip's rest after it, cut down with the rounds.
vi.mock('../domain/speaking', async o => ({ ...(await o()), standsFor: () => 60 }))
const mic = vi.hoisted(() => ({ fails: null, voices: [], opened: 0, closed: 0, played: [] }))
vi.mock('../lib/audio/recorder', () => ({
  canRecord: () => true,
  openRecorder: vi.fn(async () => {
    if (mic.fails) throw Object.assign(new Error('no'), { reason: mic.fails })
    mic.opened += 1
    let voice = null
    return {
      start: () => { voice = mic.voices.length ? mic.voices.shift() : 300 },
      // A quiet room, then a voice from the moment chosen on; none if null.
      take: () => Array.from({ length: 60 }, (_, i) => ({ at: i * 20, level: voice != null && i * 20 >= voice && i * 20 <= voice + 120 ? 0.2 : 0.002 })),
      level: () => 0.1,
      stop: async () => new Blob(['x'], { type: 'audio/webm' }),
      close: () => { mic.closed += 1 },
    }
  }),
  playRecording: vi.fn(async blob => { mic.played.push(blob); return true }),
  stopRecording: vi.fn(),
}))
globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })

const { default: SpeakingRun } = await import('./SpeakingRun')
const { reloadSpeakingMic } = await import('../stores/speakingMic')

const $ = sel => document.querySelector(sel)
const $$ = sel => [...document.querySelectorAll(sel)]
const root = document.documentElement
const button = name => $$('button').find(b => (b.getAttribute('aria-label') || b.textContent).trim().startsWith(name))
const press = async name => {
  await vi.waitFor(() => expect(button(name), name).toBeTruthy())
  button(name).click()
}

beforeEach(async () => {
  localStorage.clear()
  localStorage.setItem('lang', 'en')
  reloadSpeakingMic()
  Object.assign(calls, {
    asked: [], rounds: [0.12, 0.12, 0.12],
    batch: () => ({ level: 'N5', rounds: calls.rounds, sentences: SENTENCES }),
    finish: () => ({ xp_earned: 5, rows: [11, 12, 13, 14, 15] }),
  })
  Object.assign(mic, { fails: null, voices: [], opened: 0, closed: 0, played: [] })
  said.length = 0
  await page.viewport(390, 844)
})
afterEach(() => {
  root.removeAttribute('data-skin')
  root.removeAttribute('data-theme')
  localStorage.clear()
})

const LOOKS = [['station', 'dark'], ['station', 'light'], ['dream', 'dark'], ['dream', 'light']]
const open = async ([skin, theme] = LOOKS[0], lang = 'en') => {
  root.setAttribute('data-theme', theme)
  if (skin === 'dream') root.setAttribute('data-skin', 'dream')
  localStorage.setItem('lang', lang)
  await render(
    <LangProvider>
      <MemoryRouter initialEntries={['/practice/speaking/N5']}>
        <Routes>
          <Route element={<StageFrame />}><Route path="/practice/speaking/:level" element={<SpeakingRun session={{}} />} /></Route>
          <Route path="/practice/speaking" element={<p>the station</p>} />
        </Routes>
      </MemoryRouter>
    </LangProvider>
  )
  await document.fonts.ready
}
const shows = text => vi.waitFor(() => expect($('.stage').textContent).toContain(text), { timeout: 4000 })
/** Every round of the set, begun as its ring asks. */
const ride = async () => {
  for (let r = 0; r < 3; r++) {
    await press('Start')
    await vi.waitFor(() => expect(button('Start')).toBeFalsy())
    await vi.waitFor(() => expect(button('Start') || $('.spk-times') || $('.spk-review')).toBeTruthy(), { timeout: 6000 })
  }
}

describe('the microphone', () => {
  it('is asked for once, before anything is said, and says where the recordings go', async () => {
    await open()
    await shows('Your recordings stay on this device')
    expect(mic.opened).toBe(0)
    await press('Use the microphone')
    await shows('Say each sentence in Japanese before the ring empties.')
    expect(mic.opened).toBe(1)
    expect(localStorage.getItem('jp-speaking-mic')).toBe('on')
  })

  it('refused, says so and lets the run go on without it', async () => {
    mic.fails = 'refused'
    await open()
    await press('Use the microphone')
    await shows('The microphone is blocked.')
    await ride()
    // No times to show: the five sentences, and nothing of a recording.
    expect($('.spk-review')).not.toBeNull()
    expect(button('You')).toBeFalsy()
    const [, body] = calls.asked.find(([path]) => path === '/api/speaking/finish')
    expect(body.sentences.every(s => s.heard && s.first_ms === null && s.last_ms === null)).toBe(true)
  })

  it('is let go when the page is put away, and the round waits where it was', async () => {
    calls.rounds = [5, 5, 5]
    await open()
    await press('Use the microphone')
    await press('Start')
    await shows('The train is coming.')
    await press('Done')
    await press('Next sentence')
    await shows('May I take a photo here?')
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    document.dispatchEvent(new Event('visibilitychange'))
    hidden.mockRestore()
    await shows('Ready when you are.')
    expect(mic.closed).toBe(1)
    await press('Start')
    await shows('May I take a photo here?')
    expect(mic.opened).toBe(2)
  })
})

describe('the microphone, later', () => {
  it('can be put away and taken back where a set begins, and never in the middle of one', async () => {
    localStorage.setItem('jp-speaking-mic', 'on')
    reloadSpeakingMic()
    await open()
    await press('Go on without recording')
    expect(localStorage.getItem('jp-speaking-mic')).toBe('off')
    await press('Use the microphone')
    await vi.waitFor(() => expect(mic.opened).toBe(1))
    expect(localStorage.getItem('jp-speaking-mic')).toBe('on')
    await press('Start')
    await vi.waitFor(() => expect(button('Start')).toBeFalsy())
    await vi.waitFor(() => expect(button('Start')).toBeTruthy(), { timeout: 6000 })
    expect($('.spk-mic-on')).toBeNull()
  })
})

describe('the run', () => {
  it('asks the five three times over, says each, and ends on the wait', async () => {
    // Three rounds of five: slow, then quicker, the last sentence never
    // heard in the last round.
    mic.voices = [...Array(5).fill(800), ...Array(5).fill(600), 300, 300, 300, 300, null]
    await open()
    await press('Use the microphone')
    await ride()
    expect(said).toHaveLength(15)
    expect($('.spk-big').textContent).toContain('0.3')
    expect($('.spk-big').textContent).toContain('before you speak, from 0.8s')
    expect($$('.spk-trk__row')).toHaveLength(5)
    expect($$('.spk-axis')[0].querySelectorAll('i')).toHaveLength(3)
    expect($$('.spk-trk__secs')[4].textContent).toBe('—')
    const [, body] = calls.asked.find(([path]) => path === '/api/speaking/finish')
    expect(body.level).toBe('N5')
    expect(body.sentences[0]).toEqual({ id: 's0', first_ms: 800, last_ms: 300, heard: true })
    expect(body.sentences[4]).toEqual({ id: 's4', first_ms: 800, last_ms: null, heard: true })
    // The set is over, so is the microphone.
    expect(mic.closed).toBe(1)
  })

  it('is listened back to beside the app, and keeps the learner’s own mark', async () => {
    await open()
    await press('Use the microphone')
    await ride()
    await press('Listen back')
    await vi.waitFor(() => expect($$('.spk-row')).toHaveLength(5))
    said.length = 0
    $$('.spk-row')[1].querySelectorAll('.spk-chip')[0].click()
    expect(said).toEqual([SENTENCES[1].jp])
    $$('.spk-row')[1].querySelectorAll('.spk-chip')[1].click()
    await vi.waitFor(() => expect(mic.played).toHaveLength(1))
    const missed = $$('.spk-row')[1].querySelector('.spk-mark')
    missed.click()
    await vi.waitFor(() => expect(missed.getAttribute('aria-pressed')).toBe('true'))
    expect(calls.asked.at(-1)).toEqual(['/api/speaking/mark', { row: 12, correct: false }])
    // Pressed again, it is unsaid.
    missed.click()
    await vi.waitFor(() => expect(missed.getAttribute('aria-pressed')).toBe('false'))
    expect(calls.asked.at(-1)).toEqual(['/api/speaking/mark', { row: 12, correct: null }])
  })

  it('says a set that could not be written, and writes it again', async () => {
    let tries = 0
    calls.finish = () => { tries += 1; if (tries === 1) throw new Error('down'); return { xp_earned: 5, rows: [1, 2, 3, 4, 5] } }
    await open()
    await press('Go on without recording')
    await ride()
    await shows('This set was not saved.')
    expect($('.spk-mark').disabled).toBe(true)
    await press('Try again')
    await vi.waitFor(() => expect($('.spk-mark').disabled).toBe(false))
    expect($('.stage').textContent).not.toContain('This set was not saved.')
  })

  it('goes on to five others, and names the ones already said', async () => {
    const { apiJson } = await import('../lib/api')
    await open()
    await press('Go on without recording')
    await ride()
    apiJson.mockClear()
    await press('Next five')
    await vi.waitFor(() => expect(button('Start')).toBeTruthy())
    expect(new URLSearchParams(apiJson.mock.calls[0][0].split('?')[1]).get('exclude')).toBe('s0|s1|s2|s3|s4')
  })
})

describe('the ring', () => {
  it.each(LOOKS)('stands where it stood through every beat, whole on a small phone (%s, %s)', async (skin, theme) => {
    calls.rounds = [5, 5, 5]
    await page.viewport(360, 640)
    await open([skin, theme], 'fr')
    await press('Utiliser le micro')
    await press('Commencer')
    await vi.waitFor(() => expect($('.spk-prompt')).not.toBeNull())
    const seat = () => { const r = $('.spk-foot .spk-dial').getBoundingClientRect(); return [r.x, r.y, r.width].map(Math.round) }
    const saying = seat()
    expect(saying[1] + saying[2]).toBeLessThanOrEqual(640)
    await press('C’est dit')
    await vi.waitFor(() => expect($('.spk-dial--saying')).not.toBeNull())
    expect(seat()).toEqual(saying)
    expect(document.scrollingElement.scrollWidth).toBeLessThanOrEqual(360)
  })
})
