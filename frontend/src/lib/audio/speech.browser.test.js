import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// ── Saying a Japanese word on a phone ────────────────────────────
// The server's clip says it, and the device where the clip is late or
// cannot be had (plan 358) — speech.js's own header lists the three ways
// a device fails, all of them silent. What is pinned here is which of
// the two is heard, and that no failure of one ends with nothing while
// the other could speak.
//
// The buffer/mixer layer is mocked away: whether a decoded buffer makes
// a noise is lib/audio's business and needs a real audio graph, while
// what this module decides is which of the two paths runs at all.

const mocks = vi.hoisted(() => ({
  getBuffer: vi.fn(() => Promise.resolve('decoded')),
  playBuffer: vi.fn(),
  fadeOutAndStop: vi.fn(),
  whenUnlocked: vi.fn(fn => fn()),
}))

vi.mock('./context', () => ({ getBuffer: mocks.getBuffer, whenUnlocked: mocks.whenUnlocked }))
vi.mock('./mixer', () => ({ playBuffer: mocks.playBuffer, fadeOutAndStop: mocks.fadeOutAndStop }))

const { VOICE_REV } = await import('./speech')

/** The clip URL for `text`: the voice revision rides on every one, so a
 *  new voice is a new URL for the caches in front of the server. */
const clipFor = text => `/api/tts?text=${text}&v=${VOICE_REV}`

const JA_VOICE = { name: 'Kyoko', lang: 'ja-JP', localService: true }

// A real SpeechSynthesisUtterance refuses any `voice` that is not a
// real SpeechSynthesisVoice, and neither can be constructed from a
// test. What is under test is which path speech.js takes and what it
// hands over, so the utterance is a recorder — the browser's own
// behaviour behind it is the browser's business.
class FakeUtterance {
  constructor(text) { this.text = text }
}

/** A speechSynthesis that reports `voices` and does `onSpeak` when asked.
 *  The prime's empty utterance ends at once, as a browser's does, unless
 *  `primeEnds` is false. */
function stubSynth({ voices = [], onSpeak, primeEnds = true } = {}) {
  const synth = {
    speaking: false,
    pending: false,
    getVoices: () => voices,
    cancel: vi.fn(),
    speak: vi.fn(utterance => {
      onSpeak?.(utterance)
      if (primeEnds && !utterance.text.trim()) utterance.onend?.()
    }),
  }
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true })
  Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: FakeUtterance, configurable: true })
  return synth
}

/** speech.js keeps a sticky "the device cannot speak" flag, so every
 *  test gets its own module instance rather than the previous test's
 *  verdict. By a query: vi.resetModules() hands the browser lane back
 *  the instance it already has. The mocks still apply -- they are keyed
 *  on what speech.js imports, not on how it was imported itself. */
let fresh = 0
const loaded = []
async function loadSpeech() {
  const speech = await import(/* @vite-ignore */ `./speech.js?test=${++fresh}`)
  loaded.push(speech)
  return speech
}

/** A server that has no clip: a 404, a 503, or no network. */
const noClip = () => mocks.getBuffer.mockImplementation(() => Promise.reject(new Error('no clip')))

/** The words a synthesiser was asked to say: not the prime's silence,
 *  which every module spends when its gesture comes (mocked here as at
 *  once). */
const wordsSaid = synth => synth.speak.mock.calls.map(([u]) => u.text).filter(text => text.trim())

const realSynth = Object.getOwnPropertyDescriptor(window, 'speechSynthesis')
const realUtterance = Object.getOwnPropertyDescriptor(window, 'SpeechSynthesisUtterance')

beforeEach(() => {
  mocks.getBuffer.mockReset()
  mocks.getBuffer.mockImplementation(() => Promise.resolve('decoded'))
  mocks.playBuffer.mockClear()
})

afterEach(() => {
  // A word a test left on its way must not land in the next test: each
  // module is stopped, which calls off its watchdog.
  loaded.splice(0).forEach(speech => speech.stopSpeaking())
  if (realSynth) Object.defineProperty(window, 'speechSynthesis', realSynth)
  if (realUtterance) Object.defineProperty(window, 'SpeechSynthesisUtterance', realUtterance)
})

/** The /api/tts URL speech.js asked for, or undefined. */
function clipRequest() {
  const call = mocks.getBuffer.mock.calls.at(-1)
  return call && decodeURIComponent(call[0])
}

// ── What gets said ───────────────────────────────────────────────
// The same table as backend/tests/test_word_tts.py's normalization
// tests: the server looks the text up in a catalog built with ITS
// spoken_form, so a change here that is not made there produces a clip
// request the catalog cannot match.

describe('spokenForm', () => {
  it('says one reading, not the packed field the card carries', async () => {
    const { spokenForm } = await loadSpeech()
    // Read whole, a synthesizer says the separator out loud.
    expect(spokenForm('まいげつ/まいつき')).toBe('まいげつ')
    expect(spokenForm('ド・ト・つち')).toBe('ド')
    expect(spokenForm('あ;い')).toBe('あ')
  })

  it('says okurigana as the word it belongs to', async () => {
    const { spokenForm } = await loadSpeech()
    // さ.げる is the word さげる. Cutting at the dot would say "さ".
    expect(spokenForm('さ.げる')).toBe('さげる')
    expect(spokenForm('~くだ.す')).toBe('くだす')
  })

  it('survives a card with nothing to say', async () => {
    const { spokenForm } = await loadSpeech()
    expect(spokenForm(null)).toBe('')
    expect(spokenForm('')).toBe('')
  })
})

// ── A sentence (speak on reveal) ─────────────────────────────────
// A grammar, reading or translation card says its sentence once it is
// revealed. The server first, as for a word: the grammar catalogue's
// reader, since /api/tts declines a sentence.
// The silence watchdog is one path for both (startUtterance), pinned
// with speakJapanese.

const lineFor = text => `/api/grammar/audio?text=${text}&who=reader&v=${VOICE_REV}`

describe('speakSentence', () => {
  it("asks the catalogue's reader for the whole sentence, not /api/tts", async () => {
    const synth = stubSynth({ voices: [JA_VOICE], onSpeak: u => u.onstart?.() })
    const { speakSentence } = await loadSpeech()

    // spokenForm would cut this at its 、 -- a packed reading's separator,
    // a sentence's pause.
    speakSentence('雨なので、家にいます。')

    expect(clipRequest()).toBe(lineFor('雨なので、家にいます。'))
    await vi.waitFor(() => expect(mocks.playBuffer).toHaveBeenCalledWith('decoded', 'tts', '雨なので、家にいます。'))
    expect(wordsSaid(synth)).toEqual([])
  })

  it('is said by the device, commas and all, when the server does not hold it', async () => {
    const synth = stubSynth({ voices: [JA_VOICE], onSpeak: u => u.onstart?.() })
    noClip()
    const { speakSentence } = await loadSpeech()

    speakSentence('雨なので、家にいます。')

    await vi.waitFor(() => expect(wordsSaid(synth)).toEqual(['雨なので、家にいます。']))
  })

  // Feedback 37: Android's voice said 大勢の人 "taisei no hito" on the
  // 大勢 (おおぜい) card. The device is handed the card's word in its
  // reading; the server, which reads it right, the sentence it holds.
  it("hands the device the card's word in its reading", async () => {
    const synth = stubSynth({ voices: [JA_VOICE], onSpeak: u => u.onstart?.() })
    noClip()
    const { speakSentence, deviceText } = await loadSpeech()
    const segments = [
      { text: 'そこ', reading: null }, { text: 'に', reading: null }, { text: 'は', reading: null },
      { text: '大', reading: 'おお', highlight: true }, { text: '勢', reading: 'ぜい', highlight: true },
      { text: 'の', reading: null }, { text: '人', reading: 'ひと' }, { text: 'が', reading: null },
      { text: 'い', reading: null }, { text: 'た', reading: null }, { text: '。', reading: null },
    ]

    expect(deviceText(segments)).toBe('そこにはおおぜいの人がいた。')
    speakSentence('そこには大勢の人がいた。', deviceText(segments))

    await vi.waitFor(() => expect(wordsSaid(synth)).toEqual(['そこにはおおぜいの人がいた。']))
  })

  it('asks the server for the sentence as written, whatever the device was handed', async () => {
    Object.defineProperty(window, 'speechSynthesis', { value: undefined, configurable: true })
    const { speakSentence } = await loadSpeech()

    speakSentence('そこには大勢の人がいた。', 'そこにはおおぜいの人がいた。')

    expect(clipRequest()).toBe(lineFor('そこには大勢の人がいた。'))
  })

  it('leaves a sentence whose word has no reading as it is', async () => {
    const { deviceText } = await loadSpeech()

    expect(deviceText([{ text: 'ママ', reading: null, highlight: true }, { text: 'が来た。', reading: null }])).toBeNull()
    expect(deviceText(undefined)).toBeNull()
  })

  it('says nothing when there is no sentence', async () => {
    stubSynth({ voices: [JA_VOICE] })
    const { speakSentence } = await loadSpeech()

    speakSentence('')
    speakSentence(null)
    speakSentence('  ')

    expect(wordsSaid(window.speechSynthesis)).toEqual([])
    expect(mocks.getBuffer).not.toHaveBeenCalled()
  })
})

// ── Which path runs ──────────────────────────────────────────────

describe('speakJapanese', () => {
  it('plays the server\'s clip, on a device that could speak too', async () => {
    const synth = stubSynth({ voices: [JA_VOICE], onSpeak: u => u.onstart?.() })
    const { speakJapanese } = await loadSpeech()

    speakJapanese('まいげつ/まいつき')

    expect(clipRequest()).toBe(clipFor('まいげつ'))
    await vi.waitFor(() => expect(mocks.playBuffer).toHaveBeenCalledWith('decoded', 'tts', 'まいげつ'))
    expect(wordsSaid(synth)).toEqual([])
  })

  it('sends the word with its kanji, which its accent is read from', async () => {
    stubSynth()
    const { speakJapanese } = await loadSpeech()

    // 橋 and 箸 are both はし, on two pitches.
    speakJapanese('はし', { written: '橋' })
    expect(clipRequest()).toBe(`/api/tts/word?text=はし&written=橋&v=${VOICE_REV}`)
    // Nothing to add: a word in kana, and a lone kana, which is named.
    speakJapanese('コーヒー', { written: 'コーヒー' })
    expect(clipRequest()).toBe(clipFor('コーヒー'))
    speakJapanese('き', { written: '木' })
    expect(clipRequest()).toBe(clipFor('き'))
  })

  it('is said by the device at once when there is no clip', async () => {
    const spoken = []
    stubSynth({
      voices: [{ name: 'Thomas', lang: 'fr-FR' }, JA_VOICE],
      onSpeak: u => { if (u.text.trim()) spoken.push(u); u.onstart?.() },
    })
    noClip()
    const { speakJapanese } = await loadSpeech()

    speakJapanese('まいげつ/まいつき')

    await vi.waitFor(() => expect(spoken).toHaveLength(1))
    // The voice is chosen explicitly: a device that has no Japanese
    // voice reads kana with whatever voice it does have rather than
    // reporting a failure, so `lang` alone is not enough.
    expect(spoken[0].voice).toBe(JA_VOICE)
    expect(spoken[0].text).toBe('まいげつ')
    expect(mocks.playBuffer).not.toHaveBeenCalled()
  })

  it('is said by the device when there is nowhere to play a clip yet', async () => {
    // getBuffer answers null before the first gesture.
    const synth = stubSynth({ voices: [JA_VOICE], onSpeak: u => u.onstart?.() })
    mocks.getBuffer.mockImplementation(() => Promise.resolve(null))
    const { speakJapanese } = await loadSpeech()

    speakJapanese('まいげつ')

    await vi.waitFor(() => expect(wordsSaid(synth)).toEqual(['まいげつ']))
  })

  it('is said once, by the device, when the clip is late', async () => {
    const synth = stubSynth({ voices: [JA_VOICE], onSpeak: u => u.onstart?.() })
    const release = slowClip()
    const { speakJapanese } = await loadSpeech()

    speakJapanese('まいげつ')
    await vi.waitFor(() => expect(wordsSaid(synth)).toEqual(['まいげつ']), { timeout: 3000 })
    release()
    await silence()

    expect(mocks.playBuffer).not.toHaveBeenCalled()
  })

  it('waits for a late clip where no Japanese voice is installed', async () => {
    // Android Chrome on a phone whose TTS engine has French only.
    const synth = stubSynth({ voices: [{ name: 'Amélie', lang: 'fr-FR', localService: true }] })
    const release = slowClip()
    const { speakJapanese } = await loadSpeech()

    speakJapanese('まいげつ')
    await new Promise(r => setTimeout(r, 1500))
    release()

    await vi.waitFor(() => expect(mocks.playBuffer).toHaveBeenCalledWith('decoded', 'tts', 'まいげつ'))
    expect(wordsSaid(synth)).toEqual([])
  })

  it('plays the late clip after all when the device takes the word and stays silent', async () => {
    // iOS refusing a page that has not spent a user gesture: speak()
    // returns, and neither `start` nor `error` ever fires.
    const synth = stubSynth({ voices: [JA_VOICE] })
    slowClip()
    const { speakJapanese } = await loadSpeech()

    speakJapanese('まいげつ')

    await vi.waitFor(() => expect(mocks.playBuffer).toHaveBeenCalledWith('decoded', 'tts', 'まいげつ'), { timeout: 3000 })
    expect(synth.cancel).toHaveBeenCalled()
  })

  it('plays the clip through the mixer, so mute and the sliders reach it', async () => {
    Object.defineProperty(window, 'speechSynthesis', { value: undefined, configurable: true })
    const { speakJapanese } = await loadSpeech()

    speakJapanese('まいげつ')

    await vi.waitFor(() => expect(mocks.playBuffer).toHaveBeenCalledWith('decoded', 'tts', 'まいげつ'))
  })

  it('says nothing at all when there is nothing to say', async () => {
    stubSynth({ voices: [JA_VOICE] })
    const { speakJapanese } = await loadSpeech()

    speakJapanese('')
    speakJapanese(null)

    expect(mocks.getBuffer).not.toHaveBeenCalled()
  })
})

// ── What a learner wrote ─────────────────────────────────────────
// A line in the analyser, a card of a deck of their own: the device
// first, so the text is not sent for a clip the server would decline.

describe("a learner's own text", () => {
  it('is said by the device and never asked of the server', async () => {
    const synth = stubSynth({ voices: [JA_VOICE], onSpeak: u => u.onstart?.() })
    const { speakJapanese, speakSentence } = await loadSpeech()

    speakJapanese('まいげつ', { own: true })
    speakSentence('きのう、映画を見た。', null, { own: true })

    expect(wordsSaid(synth)).toEqual(['まいげつ', 'きのう、映画を見た。'])
    expect(mocks.getBuffer).not.toHaveBeenCalled()
  })

  it('falls back to the server when the device takes it and stays silent', async () => {
    const synth = stubSynth({ voices: [JA_VOICE] })
    const { speakJapanese } = await loadSpeech()

    speakJapanese('まいげつ', { own: true })
    expect(mocks.getBuffer).not.toHaveBeenCalled()
    await vi.waitFor(() => expect(clipRequest()).toBe(clipFor('まいげつ')))
    expect(synth.cancel).toHaveBeenCalled()

    // One silence is not a verdict: a device still waking its engine
    // is slow once. The next card asks it again...
    synth.speak.mockClear()
    speakJapanese('つち', { own: true })
    expect(synth.speak).toHaveBeenCalled()
    await vi.waitFor(() => expect(clipRequest()).toBe(clipFor('つち')))

    // ...and a second silence in a row is one: it does not spend that
    // silence again on the card after.
    synth.speak.mockClear()
    speakJapanese('みず', { own: true })
    expect(synth.speak).not.toHaveBeenCalled()
    expect(clipRequest()).toBe(clipFor('みず'))
  })

  it('keeps the device after a slow first word that it then gets over', async () => {
    // The first utterance outlives the watchdog (an engine waking); the
    // next one starts. The session stays on the device.
    let first = true
    const synth = stubSynth({ voices: [JA_VOICE], onSpeak: u => { if (!first && u.text.trim()) u.onstart?.(); if (u.text.trim()) first = false } })
    const { speakJapanese } = await loadSpeech()

    speakJapanese('まいげつ', { own: true })
    await vi.waitFor(() => expect(clipRequest()).toBe(clipFor('まいげつ')))
    speakJapanese('つち', { own: true })
    mocks.getBuffer.mockClear()
    speakJapanese('みず', { own: true })
    expect(synth.speak.mock.calls.at(-1)[0].text).toBe('みず')
    await new Promise(r => setTimeout(r, 500))
    expect(mocks.getBuffer).not.toHaveBeenCalled()
  })
})

// ── A device slow to start, and no clip ──────────────────────────
// 2026-12-26: a phone's engine that took longer than the watchdog to
// start was cancelled even where nothing else could say the sentence,
// and after two of those was never asked again: silence, on some cards
// and not on others.

describe('a word only the device can say', () => {
  /** A device whose voice starts `ms` after it is asked, unless it is
   *  cancelled first. `heard` is what it got to say. */
  function slowDevice(ms) {
    const heard = []
    const timers = new Set()
    const synth = stubSynth({
      voices: [JA_VOICE],
      onSpeak: u => {
        if (!u.text.trim()) return
        const timer = setTimeout(() => { timers.delete(timer); heard.push(u.text); u.onstart?.() }, ms)
        timers.add(timer)
      },
    })
    synth.cancel.mockImplementation(() => { timers.forEach(clearTimeout); timers.clear() })
    return heard
  }

  it('is heard from a device slower than the watchdog', async () => {
    const heard = slowDevice(700)
    noClip()
    const { speakSentence } = await loadSpeech()

    speakSentence('きのう、映画を見た。')

    await vi.waitFor(() => expect(heard).toEqual(['きのう、映画を見た。']), { timeout: 2000 })
  })

  it('is heard however slow the device was before', async () => {
    const heard = slowDevice(700)
    noClip()
    const { speakSentence } = await loadSpeech()

    for (const line of ['一つ目。', '二つ目。', '三つ目。']) {
      speakSentence(line, null, { own: true })
      await vi.waitFor(() => expect(heard.at(-1)).toBe(line), { timeout: 2500 })
    }
    // Two strikes in: the session no longer waits on this device, and
    // still turns to it for what has no clip.
    speakSentence('四つ目。')
    await vi.waitFor(() => expect(heard.at(-1)).toBe('四つ目。'), { timeout: 2500 })
  })

  it('is not brought back after a stop', async () => {
    const heard = slowDevice(700)
    noClip()
    const { speakSentence, stopSpeaking } = await loadSpeech()

    speakSentence('一つ目。', null, { own: true })
    await silence()
    stopSpeaking()
    await new Promise(r => setTimeout(r, 900))

    expect(heard).toEqual([])
  })
})

// ── What a cancel is not ─────────────────────────────────────────
// The app cancels its own speech: for the next word, and to stop (the
// tour moving on, the tab hidden). None of that is the device failing,
// and none of it may bring back what was cancelled: a cancelled word
// used to switch the session to the server for good and play its clip
// over the next one, and a clip still on its way when its turn passed
// used to be played anyway.

/** A synthesiser that cancels as Chrome does: every utterance it holds
 *  reports `error`, `canceled` if it had not started. */
function cancellingSynth({ starts = () => true } = {}) {
  const held = []
  const synth = stubSynth({
    voices: [JA_VOICE],
    onSpeak: u => { held.push(u); if (u.text.trim() && starts(u)) u.onstart?.() },
  })
  synth.cancel.mockImplementation(() => {
    held.splice(0).forEach(u => u.onerror?.({ error: 'canceled' }))
  })
  return synth
}

const silence = () => new Promise(r => setTimeout(r, 500))

/** A getBuffer answer that waits to be let go, as a clip the engine is
 *  still making does. */
function slowClip() {
  let release
  mocks.getBuffer.mockImplementationOnce(() => new Promise(r => { release = () => r('decoded') }))
  return () => release()
}

describe('a cancel', () => {
  it('for the next word is not a device that failed', async () => {
    // The first word has not started when the second is asked for.
    const synth = cancellingSynth({ starts: u => u.text !== 'まいげつ' })
    const { speakJapanese } = await loadSpeech()

    speakJapanese('まいげつ', { own: true })
    synth.speaking = true
    speakJapanese('つち', { own: true })
    synth.speaking = false
    await silence()

    // No clip of the first word over the second, nothing cancelled
    // under the second by the first's watchdog, and the device kept.
    expect(mocks.getBuffer).not.toHaveBeenCalled()
    expect(synth.cancel).toHaveBeenCalledTimes(1)
    speakJapanese('みず', { own: true })
    expect(synth.speak.mock.calls.at(-1)[0].text).toBe('みず')
    expect(mocks.getBuffer).not.toHaveBeenCalled()
  })

  it('to stop is not a device that failed, and says nothing after', async () => {
    const synth = cancellingSynth({ starts: () => false })
    const { speakJapanese, stopSpeaking } = await loadSpeech()

    speakJapanese('まいげつ', { own: true })
    stopSpeaking()
    await silence()

    expect(mocks.getBuffer).not.toHaveBeenCalled()
    synth.speak.mockClear()
    speakJapanese('つち', { own: true })
    expect(synth.speak).toHaveBeenCalled()
  })

  it('leaves the prime\'s silent utterance to finish under the first word', async () => {
    // cancel() then speak() in one tick is silence on Safari; the tap
    // that primed can be the one that asks for the first word.
    const synth = stubSynth({ voices: [JA_VOICE], primeEnds: false })
    await loadSpeech().then(({ speakJapanese }) => {
      expect(synth.speak.mock.calls[0][0].text).toBe(' ')
      synth.speaking = true
      speakJapanese('まいげつ', { own: true })
    })
    expect(synth.cancel).not.toHaveBeenCalled()
    expect(synth.speak.mock.calls.at(-1)[0].text).toBe('まいげつ')
  })

  it('reaches the device when the next word is a clip', async () => {
    const synth = cancellingSynth()
    const { speakJapanese } = await loadSpeech()

    speakJapanese('まいげつ', { own: true })
    synth.speaking = true
    speakJapanese('つち')

    expect(synth.cancel).toHaveBeenCalledTimes(1)
  })

  it('calls off the wait for a clip, so the device does not say it later', async () => {
    const synth = cancellingSynth()
    slowClip()
    const { speakJapanese, stopSpeaking } = await loadSpeech()

    speakJapanese('まいげつ')
    stopSpeaking()
    await new Promise(r => setTimeout(r, 1500))

    expect(wordsSaid(synth)).toEqual([])
  })
})

describe('a server clip whose turn has passed', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'speechSynthesis', { value: undefined, configurable: true })
  })

  it('is dropped when a stop came while it was on its way', async () => {
    const release = slowClip()
    const { speakJapanese, stopSpeaking } = await loadSpeech()

    speakJapanese('まいげつ')
    stopSpeaking()
    release()
    await silence()

    expect(mocks.playBuffer).not.toHaveBeenCalled()
  })

  it('is dropped when a later word was asked for', async () => {
    const release = slowClip()
    const { speakJapanese } = await loadSpeech()

    speakJapanese('まいげつ')
    speakJapanese('つち')
    await vi.waitFor(() => expect(mocks.playBuffer).toHaveBeenCalledTimes(1))
    release()
    await silence()

    expect(mocks.playBuffer).toHaveBeenCalledTimes(1)
    expect(mocks.playBuffer).toHaveBeenCalledWith('decoded', 'tts', 'つち')
  })

  it('ends a tour\'s line unsaid, so the scene goes no further', async () => {
    const release = slowClip()
    const { speakLine, stopSpeaking } = await loadSpeech()

    const said = speakLine('いらっしゃいませ。', 'them')
    stopSpeaking()
    release()

    expect(await said).toBe(false)
    expect(mocks.playBuffer).not.toHaveBeenCalled()
  })
})

// ── A lone kana (plan 121) ───────────────────────────────────────
// Read as text by a device voice, a lone は is the topic particle, "wa",
// and へ is "e". The server names the syllable instead, so a lone kana
// never goes to the device -- not even a device that can speak.

describe('a lone kana', () => {
  it('skips a working device and asks the server', async () => {
    const synth = stubSynth({ voices: [JA_VOICE], onSpeak: u => u.onstart?.() })
    const { speakJapanese } = await loadSpeech()

    speakJapanese('は')
    expect(wordsSaid(synth)).toEqual([])
    expect(clipRequest()).toBe(clipFor('は'))

    // A kanji's one-mora reading, out of its packed field.
    speakJapanese('ド・ト・つち')
    expect(clipRequest()).toBe(clipFor('ド'))
  })

  // A word still goes to the device first ('speaks on the device when
  // there is a voice for it', above); what counts as a lone kana, and
  // so skips it, is this table.
  it('is one kana, with at most one small kana after it', async () => {
    const { isLoneKana } = await loadSpeech()
    for (const yes of ['は', 'へ', 'を', 'ん', 'きゃ', 'ウォ', 'ファ', 'ヴ', 'ド', 'ぢ']) {
      expect(isLoneKana(yes), yes).toBe(true)
    }
    for (const no of ['まいげつ', 'ああ', 'っ', 'ゃ', 'ー', 'は。', 'a', '', null]) {
      expect(isLoneKana(no), String(no)).toBe(false)
    }
  })
})

describe('voicedUrl', () => {
  it('adds the voice revision to any clip URL', async () => {
    const { voicedUrl } = await loadSpeech()
    expect(voicedUrl('/exam-audio/abc.mp3')).toBe(`/exam-audio/abc.mp3?v=${VOICE_REV}`)
    expect(voicedUrl('/api/tts?text=x')).toBe(`/api/tts?text=x&v=${VOICE_REV}`)
    expect(voicedUrl('')).toBe('')
    expect(voicedUrl(null)).toBe(null)
    // The audio itself rather than a name for it: left exactly as it is.
    expect(voicedUrl('data:audio/wav;base64,UklGRg==')).toBe('data:audio/wav;base64,UklGRg==')
    expect(voicedUrl('blob:https://x/1')).toBe('blob:https://x/1')
  })
})
