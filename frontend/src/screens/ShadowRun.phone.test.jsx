import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import { LangProvider } from '../LangContext'
import { StageFrame } from '../components/chrome/Shell'
// The server's own answer for a scene of N5 (GET /api/speaking/shadow/batch):
// its first line is the longest a set can hold, two rows of sounds.
import SET from '../testing/shadowSet.json'
import '../index.css'

// ── 復唱 — shadowing on the phone (plan 367) ─────────────────────────
// What the run is for: Tsuji says a line, the learner says it back, their
// melody is drawn over Tsuji's, again until it is close, then the next. The
// microphone, the clip and the measuring are stand-ins here (the measuring
// has its own test, lib/audio/melody.test.js); the beats are the run's own.

const calls = vi.hoisted(() => ({ asked: [], finish: null }))
vi.mock('../lib/api', async o => ({
  ...(await o()),
  apiFetch: vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) })),
  apiJson: vi.fn(async (path, _session, init) => {
    calls.asked.push([path, init?.body ? JSON.parse(init.body) : null])
    if (path.startsWith('/api/speaking/shadow/batch')) return { level: 'N5', ...SET }
    if (path === '/api/speaking/shadow/finish') return calls.finish()
    return {}
  }),
}))
const sound = vi.hoisted(() => ({ said: [], device: [], clip: true }))
const CLIP = { duration: 0.1, sampleRate: 24000, getChannelData: () => new Float32Array(2400) }
vi.mock('../lib/audio', async o => ({
  ...(await o()),
  playUi: vi.fn(), playClick: vi.fn(), playToggle: vi.fn(), stopSpeaking: vi.fn(),
  speakLine: vi.fn(async (jp, who) => { sound.said.push([jp, who]); await new Promise(r => setTimeout(r, 60)); return sound.clip }),
  speakSentence: vi.fn(jp => sound.device.push(jp)),
  lineClip: vi.fn(async () => (sound.clip ? CLIP : null)),
}))
vi.mock('../lib/audio/clipLead', () => ({ clipLead: async () => 0.046 }))
vi.mock('../lib/audio/melody', () => ({
  hear: vi.fn(async () => ({})),
  // A try's match is the next one asked for; its line lies that near.
  follow: vi.fn(melody => {
    const match = measured.matches.length ? measured.matches.shift() : 88
    return match == null ? null : { match, sparse: measured.sparse, me: melody.pitch.map(p => (p == null ? null : (p * match) / 100)) }
  }),
}))
const measured = vi.hoisted(() => ({ matches: [], sparse: false }))
vi.mock('../domain/speaking', async o => ({ ...(await o()), standsFor: () => 60 }))
vi.mock('../domain/shadowing', async o => ({ ...(await o()), GAP_MS: 20, turnMs: () => mic.turn }))
const mic = vi.hoisted(() => ({ fails: null, silent: false, opened: 0, closed: 0, played: 0, turn: 9000, plays: true }))
vi.mock('../lib/audio/recorder', () => ({
  canRecord: () => true,
  openRecorder: vi.fn(async () => {
    if (mic.fails) throw Object.assign(new Error('no'), { reason: mic.fails })
    mic.opened += 1
    return {
      start: () => {},
      // A quiet room, a voice, and quiet again for long enough to be over.
      take: () => Array.from({ length: 220 }, (_, i) => ({ at: i * 20, level: !mic.silent && i >= 30 && i < 140 ? 0.2 : 0.002 })),
      level: () => 0.1,
      stop: async () => new Blob(['x'], { type: 'audio/webm' }),
      close: () => { mic.closed += 1 },
    }
  }),
  decoded: vi.fn(async () => CLIP),
  playRecording: vi.fn(async () => { mic.played += 1; return mic.plays }),
  stopRecording: vi.fn(),
}))
globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })

const { default: ShadowRun } = await import('./ShadowRun')
const { reloadSpeakingMic } = await import('../stores/speakingMic')

const $ = sel => document.querySelector(sel)
const $$ = sel => [...document.querySelectorAll(sel)]
const root = document.documentElement
const button = name => $$('button').find(b => (b.getAttribute('aria-label') || b.textContent).trim().startsWith(name))
const press = async name => {
  await vi.waitFor(() => expect(button(name), name).toBeTruthy(), { timeout: 4000 })
  button(name).click()
}
const shows = text => vi.waitFor(() => expect($('.stage').textContent).toContain(text), { timeout: 4000 })
const figure = () => $('.spk-big')?.textContent ?? null

beforeEach(async () => {
  localStorage.clear()
  localStorage.setItem('lang', 'en')
  localStorage.setItem('jp-speaking-mic', 'on')
  reloadSpeakingMic()
  Object.assign(calls, { asked: [], finish: () => ({ xp_earned: 5, rows: [1, 2, 3, 4, 5] }) })
  Object.assign(sound, { said: [], device: [], clip: true })
  Object.assign(measured, { matches: [], sparse: false })
  Object.assign(mic, { fails: null, silent: false, opened: 0, closed: 0, played: 0, turn: 9000, plays: true })
  await page.viewport(390, 844)
})
afterEach(() => {
  root.removeAttribute('data-skin')
  root.removeAttribute('data-theme')
  localStorage.clear()
})

function Station() {
  const { pathname, search } = useLocation()
  return <p data-testid="station">{pathname + search}</p>
}
const LOOKS = [['station', 'dark'], ['station', 'light'], ['dream', 'dark'], ['dream', 'light']]
const open = async ([skin, theme] = LOOKS[0], lang = 'en', level = 'N5') => {
  root.setAttribute('data-theme', theme)
  if (skin === 'dream') root.setAttribute('data-skin', 'dream')
  localStorage.setItem('lang', lang)
  await render(
    <LangProvider>
      <MemoryRouter initialEntries={[`/practice/speaking/shadowing/${level}`]}>
        <Routes>
          <Route element={<StageFrame />}><Route path="/practice/speaking/shadowing/:level" element={<ShadowRun session={{}} />} /></Route>
          <Route path="/practice/speaking" element={<Station />} />
        </Routes>
      </MemoryRouter>
    </LangProvider>
  )
  await document.fonts.ready
}

describe('a line', () => {
  it('is said by who says it, then by the learner, and drawn over Tsuji’s', async () => {
    measured.matches = [32]
    await open()
    await shows('Lunch at the konbini')
    await press('Start')
    await shows('Listen')
    // Tsuji's melody stands before the learner has said a word, theirs does not.
    expect($$('.spk-mel__tsuji')).toHaveLength(2)
    expect($('.spk-mel__me')).toBeNull()
    expect($$('.spk-mel__kana i').map(k => k.textContent)).toEqual(SET.lines[0].melody.sounds)
    await shows('Your turn')
    expect(sound.said).toEqual([[SET.lines[0].jp, SET.lines[0].who]])
    // A silence ends the turn: nothing is pressed.
    await vi.waitFor(() => expect(figure()).toContain('32%'), { timeout: 4000 })
    expect(figure()).toBe('32%of Tsuji’s melody')
    expect($$('.spk-mel__me')).toHaveLength(2)
    expect($('.spk-mel__was')).toBeNull()
  })

  it('is tried again until it is close, the first try kept under it', async () => {
    measured.matches = [32, 90]
    await open()
    await press('Start')
    await vi.waitFor(() => expect(figure()).toContain('32%'), { timeout: 4000 })
    await press('Again')
    await vi.waitFor(() => expect(figure()).toContain('90%'), { timeout: 4000 })
    expect(figure()).toBe('90%of Tsuji’s melody, from 32%')
    expect($('.spk-mel__was')).not.toBeNull()
    // The same line, said again.
    expect(sound.said.map(([jp]) => jp)).toEqual([SET.lines[0].jp, SET.lines[0].jp])
    await press('Next')
    await vi.waitFor(() => expect($('.stage').textContent).toContain('2 / 5'))
  })

  it('is listened to beside Tsuji', async () => {
    await open()
    await press('Start')
    await vi.waitFor(() => expect($$('.spk-chip')).toHaveLength(2), { timeout: 4000 })
    sound.said = []
    $$('.spk-chip')[0].click()
    expect(sound.said).toEqual([[SET.lines[0].jp, SET.lines[0].who]])
    mic.plays = false
    $$('.spk-chip')[1].click()
    // A phone that cannot read back its own recording says so, once.
    await shows('This device could not play the recording back.')
    expect($$('.spk-chip')[1].disabled).toBe(true)
  })

  it('says why there is no figure, or why to doubt one, and never makes one up', async () => {
    // A turn nobody speaks in is ended by its clock.
    mic.silent = true
    mic.turn = 300
    await open()
    await press('Start')
    await shows('Nothing was heard this time.')
    expect(figure()).toBeNull()
    mic.silent = false
    measured.matches = [null]
    await press('Again')
    await shows('Your melody could not be read this time.')
    expect(figure()).toBeNull()
    measured.sparse = true
    measured.matches = [60]
    await press('Again')
    await shows('Part of your voice was not heard.')
    expect(figure()).toContain('60%')
  })
})

describe('the set', () => {
  const ride = async (n = 5) => {
    for (let i = 0; i < n; i++) {
      await vi.waitFor(() => expect($('.spk-dock')).toBeTruthy(), { timeout: 4000 })
      button('Next').click()
      await vi.waitFor(() => expect(button('Again') && !$('.spk-times')).toBeFalsy())
    }
  }

  it('ends on what the five came to, and tells the server that and no more', async () => {
    measured.matches = [30, 90, 70, 80, 60]
    await open()
    await press('Start')
    await vi.waitFor(() => expect(figure()).toContain('30%'), { timeout: 4000 })
    await press('Again')
    await vi.waitFor(() => expect(figure()).toContain('90%'), { timeout: 4000 })
    await ride()
    // 90, 70, 80, 60 and the stand-in's 88; the first tries 30 in place of 90.
    await vi.waitFor(() => expect(figure()).toBe('78%of Tsuji’s melody, from 66%'))
    expect($$('.spk-trk__secs').map(e => e.textContent)).toEqual(['90%', '70%', '80%', '60%', '88%'])
    expect($$('.spk-mel--small')).toHaveLength(5)
    expect($$('.spk-mel__was')).toHaveLength(1)
    const [, body] = calls.asked.find(([path]) => path === '/api/speaking/shadow/finish')
    expect(body.level).toBe('N5')
    expect(body.lines[0]).toEqual({ id: SET.lines[0].id, first_match: 30, best_match: 90, heard: true })
    expect(Object.keys(body.lines[1]).sort()).toEqual(['best_match', 'first_match', 'heard', 'id'])
    // The set is over, so is the microphone.
    expect(mic.closed).toBe(1)
    expect(mic.opened).toBe(1)
  })

  it('is said again, or gone on from, naming the lines already said', async () => {
    await open()
    await press('Start')
    await ride()
    await shows('Next five')
    await press('Again')
    await shows('Tsuji says a line.')
    await press('Start')
    await ride()
    calls.asked = []
    await press('Next five')
    await vi.waitFor(() => expect(button('Start')).toBeTruthy())
    const excluded = new URLSearchParams(calls.asked[0][0].split('?')[1]).get('exclude').split('|')
    expect(excluded.slice(0, 5)).toEqual(SET.lines.map(l => l.id))
  })

  it('says a set that could not be written, and writes it again', async () => {
    let tries = 0
    calls.finish = () => { tries += 1; if (tries === 1) throw new Error('down'); return { xp_earned: 5, rows: [1, 2, 3, 4, 5] } }
    await open()
    await press('Start')
    await ride()
    await shows('This set was not saved.')
    await press('Try again')
    await vi.waitFor(() => expect($('.stage').textContent).not.toContain('This set was not saved.'))
    expect(tries).toBe(2)
  })
})

describe('without a microphone', () => {
  it('is asked for once, and a no is a no: the line is said, and nothing measured', async () => {
    localStorage.removeItem('jp-speaking-mic')
    reloadSpeakingMic()
    await open()
    await shows('Your recordings stay on this device')
    await press('Go on without recording')
    await press('Start')
    await shows('Your turn')
    await press('Done')
    await vi.waitFor(() => expect($('.spk-dock')).toBeTruthy())
    expect(figure()).toBeNull()
    expect($('.spk-note')).toBeNull()
    expect($$('.spk-chip')).toHaveLength(1)
    for (let i = 0; i < 4; i++) {
      await press('Next')
      await shows('Your turn')
      await press('Done')
    }
    await press('Next')
    await shows('5 lines said.')
    const [, body] = calls.asked.find(([path]) => path === '/api/speaking/shadow/finish')
    expect(body.lines.every(l => l.heard && l.first_match === null && l.best_match === null)).toBe(true)
    expect(mic.opened).toBe(0)
  })

  it('refused, stays where it was and says so', async () => {
    mic.fails = 'refused'
    await open()
    await press('Start')
    await shows('The microphone is blocked.')
    expect(sound.said).toEqual([])
    await press('Start')
    await shows('Your turn')
  })

  it('is let go when the page is put away, and the line waits', async () => {
    mic.silent = true
    await open()
    await press('Start')
    await shows('Your turn')
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    document.dispatchEvent(new Event('visibilitychange'))
    hidden.mockRestore()
    await vi.waitFor(() => expect(button('Start')).toBeTruthy())
    expect(mic.closed).toBe(1)
    await press('Start')
    await shows('Your turn')
    expect(mic.opened).toBe(2)
  })
})

describe('without a clip', () => {
  it('has the line said by the device, and no figure', async () => {
    sound.clip = false
    await open()
    await press('Start')
    await shows('Your melody could not be read this time.')
    expect(sound.device).toEqual([SET.lines[0].jp])
    expect(figure()).toBeNull()
  })
})

describe('the way out', () => {
  it('is Speaking’s station, on shadowing, at the grade', async () => {
    await open()
    await vi.waitFor(() => expect(button('Start')).toBeTruthy())
    $('.stage button[aria-label="Levels"], .stage__leave, .stage a, .stage-head button').click()
    await vi.waitFor(() => expect($('[data-testid="station"]')?.textContent).toBe('/practice/speaking?exercise=shadowing&level=N5'))
  })

  it('is where an address with no such grade leads', async () => {
    await open(LOOKS[0], 'en', 'N9')
    await vi.waitFor(() => expect($('[data-testid="station"]')).not.toBeNull())
  })
})

describe('the longest line', () => {
  it.each(LOOKS)('stands whole on a small phone, its ring and its buttons (%s, %s)', async (skin, theme) => {
    measured.matches = [30, 90]
    await page.viewport(360, 640)
    await open([skin, theme], 'fr')
    await press('Commencer')
    await shows('Écoute')
    const seat = () => { const r = $('.spk-foot .spk-dial').getBoundingClientRect(); return [r.x, r.y, r.width].map(Math.round) }
    const listening = seat()
    expect(listening[1] + listening[2]).toBeLessThanOrEqual(640)
    // Every kana inside its own place, the band as wide as the row.
    for (const kana of $$('.spk-mel__kana i')) expect(kana.scrollWidth, kana.textContent).toBeLessThanOrEqual(kana.clientWidth + 4)
    await vi.waitFor(() => expect(figure()).toContain('30'), { timeout: 4000 })
    await press('Encore')
    await vi.waitFor(() => expect(figure()).toContain('90'), { timeout: 4000 })
    // What is listened to stands over the buttons, not under them.
    const foot = $('.stage__foot').getBoundingClientRect().top
    for (const chip of $$('.spk-chip')) expect(chip.getBoundingClientRect().bottom).toBeLessThanOrEqual(foot + 1)
    expect(document.scrollingElement.scrollWidth).toBeLessThanOrEqual(360)
  })
})
