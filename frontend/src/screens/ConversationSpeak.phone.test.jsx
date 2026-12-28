import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import { LangProvider } from '../LangContext'
import { StageFrame } from '../components/chrome/Shell'
import { LONG_SCENE } from './ConversationRun.fixtures'
import '../index.css'

// ── 会話 said out loud, on the phone (plan 375) ─────────────────────
// What the run is for: the whole scene, spoken, with nothing stopping it,
// then the replies listened back to and marked by the learner. The
// microphone and the clips are stand-ins; the beats are the run's own.

const calls = vi.hoisted(() => ({ asked: [], spoken: null, mark: null }))
vi.mock('../lib/api', async o => ({
  ...(await o()),
  // A scene's result goes by lib/postResult, which reads the response.
  apiFetch: vi.fn(async (path, _session, init) => {
    if (path !== '/api/conversation/spoken') return { ok: true, status: 200, json: async () => ({}) }
    calls.asked.push([path, JSON.parse(init.body), init.headers['Idempotency-Key']])
    const { status = 200, ...body } = calls.spoken()
    return { ok: status < 400, status, json: async () => body }
  }),
  apiJson: vi.fn(async (path, _session, init) => {
    calls.asked.push([path, init?.body ? JSON.parse(init.body) : null])
    if (path.startsWith('/api/conversation/scenario/')) return JSON.parse(JSON.stringify(LONG_SCENE))
    if (path === '/api/conversation/mark') return calls.mark()
    return {}
  }),
}))
const sound = vi.hoisted(() => ({ said: [], device: [], clip: true, hold: 60 }))
// Long enough to have a shape: half a second of a tone.
const CLIP = { duration: 0.5, sampleRate: 8000, getChannelData: () => Float32Array.from({ length: 4000 }, (_, i) => 0.3 * Math.sin(i / 3)) }
vi.mock('../lib/audio', async o => ({
  ...(await o()),
  playUi: vi.fn(), playClick: vi.fn(), playToggle: vi.fn(), stopSpeaking: vi.fn(),
  speakLine: vi.fn(async (jp, who) => { sound.said.push([jp, who]); await new Promise(r => setTimeout(r, sound.hold)); return sound.clip }),
  speakSentence: vi.fn(jp => sound.device.push(jp)),
  lineClip: vi.fn(async () => (sound.clip ? { ...CLIP, duration: sound.long ?? CLIP.duration } : null)),
}))
vi.mock('../domain/speaking', async o => ({ ...(await o()), standsFor: () => 60, GRACE_MS: 60 }))
vi.mock('../domain/shadowing', async o => ({ ...(await o()), GAP_MS: 20 }))
const mic = vi.hoisted(() => ({ fails: null, silent: false, talking: false, opened: 0, closed: 0, open: false, taking: false, played: 0, turn: 9000 }))
vi.mock('../domain/spokenScene', async o => ({ ...(await o()), turnMs: () => mic.turn }))
vi.mock('../lib/audio/recorder', () => ({
  canRecord: () => true,
  openRecorder: vi.fn(async () => {
    if (mic.fails) throw Object.assign(new Error('no'), { reason: mic.fails })
    mic.opened += 1
    mic.open = true
    return {
      start: () => { mic.taking = true },
      // A quiet room, a voice, and quiet again for long enough to be over;
      // or a learner who has not finished.
      take: () => Array.from({ length: mic.talking ? 140 : 220 }, (_, i) => ({ at: i * 20, level: !mic.silent && i >= 30 && i < 140 ? 0.2 : 0.002 })),
      level: () => 0.1,
      stop: async () => { mic.taking = false; return new Blob(['x'], { type: 'audio/webm' }) },
      close: () => { mic.closed += 1; mic.open = false; mic.taking = false },
    }
  }),
  playRecording: vi.fn(async () => { mic.played += 1; return true }),
  stopRecording: vi.fn(),
}))
globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })

const { default: ConversationRun } = await import('./ConversationRun')
const { reloadSpeakingMic } = await import('../stores/speakingMic')

const TURNS = LONG_SCENE.turns
const OF = TURNS.length
const $ = sel => document.querySelector(sel)
const $$ = sel => [...document.querySelectorAll(sel)]
const root = document.documentElement
const named = el => (el.getAttribute('aria-label') || el.textContent).trim()
const button = name => $$('button').find(b => named(b).startsWith(name))
const press = async name => {
  await vi.waitFor(() => expect(button(name), name).toBeTruthy(), { timeout: 4000 })
  button(name).click()
}
const until = (test, timeout = 6000) => vi.waitFor(() => expect(test()).toBeTruthy(), { timeout, interval: 10 })
const lines = who => $$(who ? `.kaiwa-talk > .tour-line--${who}` : '.kaiwa-talk > li')
const cue = () => $('.spk-cue')?.textContent
const over = () => until(() => $$('.spk-row').length === OF, 12000)
const sent = path => calls.asked.filter(([p]) => p === path)

beforeEach(async () => {
  localStorage.clear()
  localStorage.setItem('lang', 'en')
  localStorage.setItem('jp-speaking-mic', 'on')
  reloadSpeakingMic()
  Object.assign(calls, { asked: [], spoken: () => ({ xp_earned: 36, rows: TURNS.map((_, i) => i + 1) }), mark: () => ({}) })
  Object.assign(sound, { said: [], device: [], clip: true, hold: 60, long: null })
  Object.assign(mic, { fails: null, silent: false, talking: false, opened: 0, closed: 0, open: false, taking: false, played: 0, turn: 9000 })
  await page.viewport(390, 844)
})
afterEach(() => {
  root.removeAttribute('data-skin')
  root.removeAttribute('data-theme')
  localStorage.clear()
})

const here = { path: null }
function Probe() {
  const { pathname, search } = useLocation()
  here.path = pathname + search
  return null
}
const open = async ([skin, theme] = ['station', 'dark'], lang = 'en') => {
  root.setAttribute('data-theme', theme)
  if (skin === 'dream') root.setAttribute('data-skin', 'dream')
  localStorage.setItem('lang', lang)
  await render(
    <LangProvider>
      <MemoryRouter initialEntries={[`/practice/conversation/${LONG_SCENE.id}/speak`]}>
        <Routes>
          <Route element={<StageFrame />}><Route path="/practice/conversation/:scenario/:mode" element={<ConversationRun session={{}} />} /></Route>
          <Route path="/practice/conversation" element={<p>station</p>} />
        </Routes>
        <Probe />
      </MemoryRouter>
    </LangProvider>
  )
  await document.fonts.ready
}

describe('the scene', () => {
  it('goes from their first word to their last with nothing pressed, and is heard, not read', async () => {
    await open()
    await press('Start')
    await until(() => cue() === LONG_SCENE.them && lines().length === 1)
    expect($('.kaiwa-talk').textContent).not.toContain(TURNS[0].them.jp)
    expect($$('.kaiwa-voice__bar').length).toBeGreaterThan(5)
    await over()
    // Their lines in order, their last word among them, and nobody else's.
    expect(sound.said).toEqual([...TURNS.map(turn => [turn.them.jp, 'them']), [LONG_SCENE.close.jp, 'them']])
    expect(sound.device).toEqual([])
  })

  it('says what the learner wants to say in their turn, and never how', async () => {
    mic.talking = true
    await open()
    await press('Start')
    await until(() => cue() === 'Your turn')
    const asked = $('.kaiwa-ask--say')
    expect(asked.textContent).toContain(TURNS[0].me.translation)
    expect(getComputedStyle(asked).visibility).toBe('visible')
    expect($('.stage').textContent).not.toContain(TURNS[0].me.jp)
    // Nothing marks a stop passed right or wrong.
    await press('Done')
    await until(() => $$('.kaiwa-route__stop--said').length === 1)
    expect($$('.kaiwa-route__stop--ok, .kaiwa-route__stop--no')).toHaveLength(0)
    expect(lines('me')).toHaveLength(1)
  })

  it('never records while the app speaks, and lets the microphone go with the last reply', async () => {
    sound.hold = 120
    await open()
    await press('Start')
    const seen = []
    const watch = setInterval(() => { if (cue() === LONG_SCENE.them) seen.push(mic.taking) }, 5)
    await until(() => lines('me').length === OF, 12000)
    await until(() => !mic.open)
    expect(cue()).toBe(LONG_SCENE.them)
    clearInterval(watch)
    expect(seen.length).toBeGreaterThan(10)
    expect(seen.some(Boolean)).toBe(false)
    expect(mic.opened).toBe(1)
  })

  it('waits for a learner who is still looking for the words, and goes on when the time is up', async () => {
    mic.silent = true
    mic.turn = 500
    await open()
    await press('Start')
    await until(() => cue() === 'Your turn')
    await new Promise(r => setTimeout(r, 250))
    expect(cue()).toBe('Your turn')
    await until(() => lines('them').length === 2)
    // Nothing heard: no bubble of theirs, and the scene goes on all the same.
    expect(lines('me')).toHaveLength(0)
    await over()
    expect(sent('/api/conversation/spoken')[0][1].heard).toEqual(TURNS.map(() => false))
    expect($('.stage').textContent).toContain('Nothing was heard this time.')
  })

  it('lets a line be heard again, then begins the turn anew', async () => {
    mic.talking = true
    await open()
    await press('Start')
    await until(() => cue() === 'Your turn')
    sound.said = []
    lines('them')[0].querySelector('.tour-speak').click()
    await until(() => cue() === LONG_SCENE.them)
    expect(mic.taking).toBe(false)
    await until(() => cue() === 'Your turn')
    expect(sound.said).toEqual([[TURNS[0].them.jp, 'them']])
    expect(mic.taking).toBe(true)
    // The learner's own, over the other person's next line, which is then
    // said from its start.
    await press('Done')
    sound.hold = 400
    await until(() => lines('them').length === 2)
    sound.said = []
    lines('me')[0].querySelector('.tour-speak').click()
    await until(() => mic.played === 1)
    await until(() => cue() === 'Your turn')
    expect(sound.said).toEqual([[TURNS[1].them.jp, 'them']])
  })

  it('put away in the middle, lets the microphone go and waits for a tap', async () => {
    mic.talking = true
    await open()
    await press('Start')
    await until(() => cue() === 'Your turn')
    await press('Done')
    await until(() => lines('them').length === 2 && cue() === 'Your turn')
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    document.dispatchEvent(new Event('visibilitychange'))
    hidden.mockRestore()
    await until(() => cue() === 'Ready when you are.')
    expect(mic.open).toBe(false)
    expect(lines()).toHaveLength(3)
    sound.said = []
    await press('Start')
    // From the line it was put away on: what was said is kept.
    await until(() => cue() === 'Your turn')
    expect(sound.said).toEqual([[TURNS[1].them.jp, 'them']])
    expect(mic.opened).toBe(2)
    expect(lines()).toHaveLength(3)
  })
})

describe('without a microphone, or without sound', () => {
  it('asks once, and takes the learner at their word', async () => {
    localStorage.removeItem('jp-speaking-mic')
    reloadSpeakingMic()
    await open()
    await press('Go on without recording')
    await press('Start')
    await until(() => cue() === 'Your turn')
    await press('Done')
    await until(() => lines('me').length === 1)
    expect(lines('me')[0].textContent).toContain(TURNS[0].me.translation)
    expect(lines('me')[0].querySelector('.tour-speak')).toBeNull()
    for (let i = 1; i < OF; i++) { await until(() => cue() === 'Your turn' && lines('them').length === i + 1); await press('Done') }
    await over()
    expect(mic.opened).toBe(0)
    expect(sent('/api/conversation/spoken')[0][1].heard).toEqual(TURNS.map(() => true))
    expect($('.stage').textContent).toContain('Listen to each reply, and mark the ones you missed.')
    expect($$('.spk-chip--me')).toHaveLength(0)
  })

  it('refused, stays where it is and says so, and the next tap begins', async () => {
    mic.fails = 'refused'
    await open()
    await press('Start')
    await until(() => $('.kaiwa-stand--speak .spk-note'))
    expect(lines()).toHaveLength(0)
    await press('Start')
    await until(() => cue() === 'Your turn')
  })

  it('writes a line that cannot be heard', async () => {
    sound.clip = false
    mic.talking = true
    await open()
    await press('Start')
    await until(() => cue() === 'Your turn')
    const line = lines('them')[0].querySelector('.kaiwa-voice__jp').cloneNode(true)
    line.querySelectorAll('rt').forEach(rt => rt.remove())
    expect(line.textContent).toBe(TURNS[0].them.jp)
    expect(sound.device).toEqual([TURNS[0].them.jp])
  })
})

describe('the review', () => {
  it('has every reply with both voices, and the learner’s own mark', async () => {
    await open()
    await press('Start')
    await over()
    expect($$('.spk-row__jp').map(el => el.textContent)).toEqual(TURNS.map(turn => turn.me.jp))
    expect($('.stage').textContent).toContain('Listen to both, and mark the ones you missed.')
    expect($('.stage').textContent).not.toMatch(/\d+\s*%/)
    sound.said = []
    const row = $$('.spk-row')[1]
    row.querySelectorAll('.spk-chip')[0].click()
    // In the voice the learner has in the scene, not the reader's.
    expect(sound.said).toEqual([[TURNS[1].me.jp, 'me']])
    row.querySelectorAll('.spk-chip')[1].click()
    expect(mic.played).toBe(1)
    row.querySelector('.spk-mark').click()
    await until(() => row.querySelector('.spk-mark--no'))
    expect(sent('/api/conversation/mark').map(([, body]) => body)).toEqual([{ row: 2, correct: false }])
    // A mark that did not land is put back.
    calls.mark = () => { throw new Error('offline') }
    $$('.spk-row')[0].querySelectorAll('.spk-mark')[1].click()
    await until(() => sent('/api/conversation/mark').length === 2)
    await until(() => !$$('.spk-row')[0].querySelector('.spk-mark--ok'))
  })

  it('sends the scene once, no sound with it, and the same one again when it did not land', async () => {
    calls.spoken = () => ({ status: 422 })
    await open()
    await press('Start')
    await over()
    await until(() => $('.spk-retry'))
    expect($$('.spk-mark').every(b => b.disabled)).toBe(true)
    calls.spoken = () => ({ xp_earned: 36, rows: TURNS.map((_, i) => i + 1) })
    $('.spk-retry').click()
    await until(() => !$('.spk-retry') && !$('.spk-mark').disabled)
    const [first, second] = sent('/api/conversation/spoken')
    expect(first[1]).toEqual({ scenario: LONG_SCENE.id, heard: TURNS.map(() => true) })
    expect(second).toEqual(first)
    expect(first[2]).toBeTruthy()
  })

  it('goes again from the start, or back to the scenes', async () => {
    await open()
    await press('Start')
    await over()
    const first = sent('/api/conversation/spoken')[0][2]
    await press('Again')
    await until(() => lines().length === 1)
    expect($$('.kaiwa-route__stop--said')).toHaveLength(0)
    await over()
    expect(sent('/api/conversation/spoken')).toHaveLength(2)
    expect(sent('/api/conversation/spoken')[1][2]).not.toBe(first)
    await press('Another scene')
    await until(() => here.path === `/practice/conversation?level=${LONG_SCENE.level}&mode=speak`)
  })
})

describe('on the screen', () => {
  it('keeps the longest line’s bars in its bubble on the narrowest phone, its length on one line', async () => {
    mic.talking = true
    sound.long = 9
    for (const look of [['station', 'dark'], ['dream', 'light']]) {
      await page.viewport(320, 568)
      await open(look)
      await press('Start')
      await until(() => cue() === 'Your turn')
      const bars = $('.kaiwa-voice__bars').getBoundingClientRect()
      const secs = $('.kaiwa-voice__secs').getBoundingClientRect()
      const bubble = $('.tour-line--them .tour-line__text').getBoundingClientRect()
      expect($$('.kaiwa-voice__bar')).toHaveLength(24)
      expect($$('.kaiwa-voice__bar').at(-1).getBoundingClientRect().right).toBeLessThanOrEqual(bars.right + 0.5)
      expect(bars.right).toBeLessThan(secs.left)
      expect(secs.right).toBeLessThan(bubble.right)
      expect(secs.height).toBeLessThan(20)
      expect($('.tour-line--them .tour-speak').getBoundingClientRect().right).toBeLessThanOrEqual(320)
      document.body.innerHTML = ''
    }
  })

  const LOOKS = [['station', 'dark'], ['station', 'light'], ['dream', 'dark'], ['dream', 'light']]
  for (const look of LOOKS) {
    it(`keeps the talk, what to say and the ring on it (${look.join(', ')})`, async () => {
      mic.talking = true
      for (const [w, h] of [[390, 844], [320, 568]]) {
        await page.viewport(w, h)
        await open(look, 'fr')
        await press('Commencer')
        for (let i = 0; i < 3; i++) {
          await until(() => cue() === 'À toi' && lines('them').length === i + 1)
          const ring = $('.spk-dial').getBoundingClientRect()
          const ask = $('.kaiwa-ask--say').getBoundingClientRect()
          const newest = lines('them').at(-1).querySelector('.tour-line__text')
          await vi.waitFor(() => {
            const room = $('.kaiwa-card > .prompt-card__body').getBoundingClientRect()
            const box = newest.getBoundingClientRect()
            expect(box.top, `${w} line ${i}`).toBeGreaterThanOrEqual(room.top - 1)
            expect(box.bottom, `${w} line ${i}`).toBeLessThanOrEqual(room.bottom + 1)
          }, { timeout: 2000 })
          expect(ring.bottom, `${w}`).toBeLessThanOrEqual(window.innerHeight)
          // The voice's bars, inside the ring.
          const bars = $('.spk-dial .spk-bars').getBoundingClientRect()
          expect(bars.left, `${w}`).toBeGreaterThan(ring.left)
          expect(bars.right, `${w}`).toBeLessThan(ring.right)
          expect(ask.bottom).toBeLessThanOrEqual(ring.top)
          expect(root.scrollHeight).toBeLessThanOrEqual(root.clientHeight + 1)
          expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth)
          await press('C’est dit')
        }
        document.body.innerHTML = ''
      }
    }, 30000)
  }

  it('wears no empty frame around the bubbles in the station’s look', async () => {
    mic.talking = true
    await open()
    await press('Start')
    await until(() => cue() === 'Your turn')
    const card = getComputedStyle($('.kaiwa-card'))
    expect(card.outlineStyle === 'none' || card.outlineWidth === '0px').toBe(true)
    expect(card.boxShadow).toBe('none')
  })
})
