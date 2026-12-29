import { getBuffer, whenUnlocked } from './context'
import { countUse } from '../screenTrail'
import { playBuffer, fadeOutAndStop } from './mixer'
import { getVolume, isMuted, trimFor } from './settings'
import { api } from '../origin'

// ── Speech synthesis ──────────────────────────────────────
// Two ways to say a Japanese word, tried in that order (plan 358,
// docs/adr/0024, which turned ADR 0006's order around).
//
// The SERVER's clip: /api/tts for a word and /api/grammar/audio for a
// sentence, made by the voice engine the exam listening section uses
// (backend/study/voice_engine.py, a self-hosted VOICEVOX Nemo). It is
// one voice for every learner, it reads a word's pitch accent from its
// kanji, and it arrives as an mp3 that plays through the mixer like
// every other sound, so mute and the volume sliders reach it. Heard
// once, it is kept (the buffer map, the service worker, the browser).
//
// The DEVICE, when the clip cannot be had or is late (CLIP_WAIT_MS):
// offline, the engine down or busy, a sentence the server does not
// hold. Its voice is whatever the phone or the browser has, good on
// some and poor on others, which is why it is no longer asked first. It
// fails in three ways, each of them silent:
//
//   - Android's WebView -- what the Capacitor shell runs in -- has no
//     Web Speech API at all. `window.speechSynthesis` is undefined.
//   - Android Chrome has the API but a Japanese voice only if the
//     device's TTS engine has Japanese data installed, which on a
//     French-locale phone it usually does not. Setting `lang` without
//     a matching voice gets the default voice reading kana as if it
//     were French, or nothing.
//   - iOS ships Kyoko but refuses to speak unless the page's FIRST
//     speak() happened inside a user gesture -- and answers a refusal
//     with silence, not an error.
//
// What a learner wrote is the one thing still said by the device first
// (`own`): a line in the analyser, a card of a deck of their own. The
// server declines nearly all of it, and asking would send it there.
//
// A lone kana (は, へ, ド, きゃ) is never the device's.
// A device voice reads its text, and read as text a lone は is the
// topic particle, "wa", and へ is "e" -- with no way to tell it
// otherwise. The server names the syllable itself (the engine's kana
// notation), so a lone kana is asked there alone, and is silent rather
// than wrong if the server cannot say it.

// The voice every server clip is made in. Part of every clip URL, so
// that a new voice is a new URL for every cache in front of the server:
// /api/tts answers "immutable, one year", and the service worker keeps
// clips thirty days. Must equal backend/study/voice_engine.VOICE_REV
// (backend/tests/test_kana_audio.py holds the two together).
export const VOICE_REV = 'nemo4'
// And what the voice makes of a line (plan 373): 日本 was said ニッポン
// under にほん, and a browser keeps that clip for a year. Must equal
// backend/study/voice_engine.SAID_REV, held by the same test.
export const SAID_REV = `${VOICE_REV}.yomi2`

/**
 * `url` with the revision of the voice, and of its reading, on it. The exam and dictation players
 * use it too: those clips are remade under the same name when the voice
 * changes (their name is stored in the paper and in dictation_log), so
 * the URL is the only thing that can change for a cache to notice.
 */
export function voicedUrl(url) {
  // A data: or blob: URL is the audio itself, not a name for it: there
  // is no cache in front of it to outwit, and a query would corrupt it.
  if (!url || /^(?:data|blob):/.test(url)) return url
  return `${url}${url.includes('?') ? '&' : '?'}v=${SAID_REV}`
}

// One kana the server says by name: a full-size kana, optionally with a
// small one after it (きゃ, ファ, ウォ). The server's own rule
// (backend/study/voice_engine.lone_kana_notation) is the same shape; っ
// and ー alone are not syllables, and stay with the device.
const LONE_KANA = /^(?:[あいうえおか-ぢつ-もやゆよら-ろわをんゔ]|[アイウエオカ-ヂツ-モヤユヨラ-ロワヲンヴ])[ぁぃぅぇぉゃゅょァィゥェォャュョ]?$/

export function isLoneKana(text) {
  return typeof text === 'string' && LONE_KANA.test(text)
}

// A packed reading field holds every reading a card has -- vocab joins
// them with "/", kanji with "・", both decks sometimes with ";". Handed
// one whole, a synthesizer reads the separators out loud. Say the
// first, which is the data's own primary (see domain/readingPick.js).
const SEPARATORS = /[/・;；、]/

/**
 * The one reading to actually say, out of whatever the card carried.
 * The okurigana dot is removed rather than cut at: さ.げる is the word
 * さげる, of which only さ is written inside the kanji, and "さ" alone
 * is not what a learner pressed the button to hear.
 *
 * backend/study/word_tts.py's spoken_form is the same function -- the
 * server has to agree about what it was asked for to find it in its
 * catalog.
 */
export function spokenForm(text) {
  if (typeof text !== 'string') return ''
  return text.split(SEPARATORS)[0].replace(/^[~～]+/, '').replace(/[.．]/g, '').trim()
}

const KANJI = /[\u3400-\u9fff\uf900-\ufaff々]/

/**
 * The word a reading belongs to, as the server is told it: its kanji,
 * which is where its pitch accent is read from. はし is 橋 (bridge) or
 * 箸 (chopsticks), said on two different pitches, and the kana alone
 * does not say which. '' where there is nothing to add: a word in kana,
 * or a lone kana, which is named and not read.
 *
 * backend/study/word_tts.py's written_form is the same function.
 */
export function writtenForm(written, spoken) {
  const form = spokenForm(written)
  return form && form !== spoken && KANJI.test(form) && !isLoneKana(spoken) ? form : ''
}

function synthOf() {
  return (typeof window !== 'undefined' && window.speechSynthesis) || null
}

/**
 * A real Japanese voice object, or null. Chosen explicitly rather than
 * left to `utterance.lang`: a device with no Japanese voice does not
 * report a failure, it just reads the text with whatever voice it has.
 * Android spells the tag `ja_JP` where everyone else spells `ja-JP`.
 */
function japaneseVoice() {
  const synth = synthOf()
  if (!synth?.getVoices) return null
  const ja = synth.getVoices().filter(v => v.lang?.toLowerCase().replace('_', '-').startsWith('ja'))
  // A device-local voice over a network one: it starts instantly and
  // works offline, which is the whole reason to prefer the device.
  return ja.find(v => v.localService) ?? ja[0] ?? null
}

// Sticky. Once the device has failed to speak twice in a row, this
// session stops asking it: the alternative is paying the watchdog's
// wait on every single card, and a device that keeps refusing refuses
// for a reason that does not change (no gesture credit, no working
// voice, a WebView that only pretends to have the API). The server
// clip is cached in the buffer map after its first fetch, so the
// fallback is instant from the second play of a word onwards anyway.
let deviceSpeechBroken = false

// Twice, not once: the first utterance of a session can take longer
// than SILENCE_MS while the engine wakes (an Android TTS engine being
// bound, iOS loading its voice), and giving up on that one cost the
// session every sentence the server cannot say -- the reading and
// translation runs' and the analyser's, which only the device speaks.
// A device that starts resets the count.
const STRIKES = 2
let strikes = 0

// How long a clip may take before the device says the word instead. A
// clip already made answers well inside it; one the engine is making
// for the first time takes seconds, and is kept for the next time it is
// asked. Only a device that can speak is worth this: without one the
// clip is waited for, however long it takes.
const CLIP_WAIT_MS = 1200

// How long to wait for `start` before deciding nothing is coming. Long
// enough not to trip a slow device that is genuinely about to speak,
// short enough to stay inside the beat between revealing an answer and
// hearing it.
const SILENCE_MS = 400

/**
 * iOS grants a page permission to speak by way of a user gesture, and
 * only the FIRST speak() has to be inside one. This app's first speak
 * is usually not: the card speaks itself when the answer is revealed,
 * which is a state change, not a tap. So spend a silent utterance on
 * the same gesture that unlocks the AudioContext -- context.js runs
 * this synchronously inside the listener, which is exactly the credit
 * iOS is looking for.
 */
// The prime's silent utterance, while the device still holds it. The
// tap that primes can be the tap that asks for the page's first word (a
// speaker as the first thing touched), and cancelling the prime to say
// it would be cancel() then speak() in one tick, which Safari answers
// with silence (startUtterance): the word waits behind it instead.
// Forgotten once anything has been heard or cancelled, so a prime that
// never reports its end cannot keep every later word from replacing
// the one before.
let warming = null

function primeDeviceSpeech() {
  const synth = synthOf()
  if (!synth) return
  try {
    // Also nudges getVoices(): several browsers populate the list
    // lazily and this is the earliest honest moment to ask.
    synth.getVoices?.()
    const warmup = new SpeechSynthesisUtterance(' ')
    warmup.volume = 0
    warmup.onend = warmup.onerror = () => { if (warming === warmup) warming = null }
    warming = warmup
    synth.speak(warmup)
  } catch { /* nothing to prime */ }
}

if (typeof window !== 'undefined') whenUnlocked(primeDeviceSpeech)

// The last server clip, so stopSpeaking() can stop one mid-word the
// way it stops an utterance.
let playing = null

// Every word, sentence or line asked for, and every stop, is a new
// turn. A server clip arrives when the network and the engine have
// made it -- seconds, for a line the engine says for the first time --
// and one whose turn has passed is dropped rather than played over
// whatever came after it. The tour stops its talk when it moves on or
// closes, and that stop used to reach only a clip already playing: a
// line still on its way was heard on the next step, or after the tour.
let turn = 0
// Calls off the watchdog of the utterance on its way (startUtterance),
// or the wait for a clip (sayClipFirst).
let callOff = null

function nextTurn() {
  turn += 1
  callOff?.()
  callOff = null
  if (playing) {
    fadeOutAndStop(playing, 0.05)
    playing = null
  }
  return turn
}

// A word's clip: from /api/tts/word with the word it reads, for its
// accent, or from /api/tts for a reading alone. Two paths, so that a
// server older than this client answers the first with a 404 and never
// with the reading's clip under the word's URL (backend/routes/tts.py).
export function wordClipPath(text, written = '') {
  const said = `text=${encodeURIComponent(text)}`
  return written ? `/api/tts/word?${said}&written=${encodeURIComponent(written)}` : `/api/tts?${said}`
}

// A sentence's clip, from the grammar catalogue's reader (plan 187d):
// the one server voice for a sentence, and only for a sentence the
// catalogue says -- an example, a twist, a Choisir question -- or the
// reading bank does (backend/content/reading_sentences.py), or a line of
// a tour's scene, which Construire asks too, or a Tatoeba
// sentence the app serves (backend/study/grammar_audio.is_corpus_sentence).
export function sentenceClipPath(text) {
  return `/api/grammar/audio?text=${encodeURIComponent(text)}&who=reader`
}

// The device's last word, still being said when a clip is asked for:
// stopped here, since nothing downstream of a clip would. Never the
// prime's silent utterance (`warming`).
function hushDevice() {
  const synth = synthOf()
  if (synth && (synth.speaking || synth.pending) && !warming) synth.cancel()
}

// The clip at `path`, played if it comes while its turn is on. Resolves
// to whether there was one: a word the server has no clip for is an
// answer, not an error.
function playServerClip(text, path, mine) {
  // Same-origin on the web, the Vercel origin in the native shell --
  // api() is the one place that knows (lib/origin.js, ADR 0008).
  return getBuffer(api(voicedUrl(path)))
    .then(buffer => {
      if (!buffer) return false
      if (mine === turn) playing = playBuffer(buffer, 'tts', text)
      return true
    })
    .catch(() => false)
}

// The clip, for a device that took the word and said nothing -- and, if
// there is no clip either, the device again, with all the time it needs:
// nothing else can say it.
function clipOrDevice(text, told, path, mine) {
  playServerClip(text, path, mine).then(had => {
    if (!had && mine === turn) speakOnDevice(told, null, mine)
  })
}

// The server first, the device if it is late or has nothing. `told` is
// what the device is handed (speakSentence's `forDevice`).
function sayClipFirst(text, told, path, mine) {
  hushDevice()
  const canWait = !deviceSpeechBroken && japaneseVoice()
  let settled = false
  // Past the wait the device has the word, and the clip is only kept
  // for next time -- unless the device takes it and says nothing, when
  // the clip, by then here or nearly, says it after all.
  const late = canWait && setTimeout(() => {
    if (settled || mine !== turn) return
    settled = true
    speakOnDevice(told, () => clipOrDevice(text, told, path, mine), mine)
  }, CLIP_WAIT_MS)
  callOff = () => { settled = true; clearTimeout(late) }
  getBuffer(api(voicedUrl(path))).catch(() => null).then(buffer => {
    if (settled || mine !== turn) return
    settled = true
    clearTimeout(late)
    if (buffer) playing = playBuffer(buffer, 'tts', text)
    else speakOnDevice(told, null, mine)
  })
}

// The device first, for what a learner wrote (`own`).
function sayOnDeviceFirst(text, told, path, mine) {
  const clip = () => clipOrDevice(text, told, path, mine)
  if (!deviceSpeechBroken && speakOnDevice(told, clip, mine)) return
  clip()
}

// Whether the device took the word. `onSilence` is what to do if it
// took it and then said nothing; null where nothing else can say it, and
// then the device is given its time (startUtterance), whatever this
// session has seen of it (`deviceSpeechBroken`): a slow voice is better
// than none.
function speakOnDevice(text, onSilence, mine) {
  const synth = synthOf()
  if (!synth) return false
  const voice = japaneseVoice()
  if (!voice) return false

  try {
    return startUtterance(synth, voice, text, onSilence, mine)
  } catch {
    // A speech API that throws while being set up is one to stop
    // asking: a WebView can expose `speechSynthesis` with nothing
    // usable behind it, and a click handler is no place for that to
    // surface as an unhandled error. A watchdog it got as far as
    // starting is called off: the caller plays the clip itself.
    callOff?.()
    callOff = null
    deviceSpeechBroken = true
    return false
  }
}

function startUtterance(synth, voice, text, onSilence, mine) {
  // Cancel only when there is something to cancel. cancel() followed
  // by speak() in the same tick is a documented way to get silence out
  // of Safari, and this used to do it before every single utterance.
  // Never the prime's silent utterance (`warming`): the word queues
  // behind it.
  if ((synth.speaking || synth.pending) && !warming) synth.cancel()
  // A synthesiser left paused queues the utterance and never starts
  // it, which the watchdog would count against a device that works.
  if (synth.paused) synth.resume()

  const utterance = new SpeechSynthesisUtterance(text)
  utterance.voice = voice
  utterance.lang = voice.lang
  utterance.rate = 0.8
  // Master × category × trim, folded together — the buses that do this
  // for every other sound are downstream of an output this never
  // reaches. (The clip above goes through them properly.)
  // The device's voice takes 0 to 1: a slider past full (plan 349) is
  // as loud as it can say it.
  utterance.volume = Math.min(1, getVolume('master') * getVolume('tts') * trimFor('tts', text))

  let settled = false
  const settle = () => { settled = true; clearTimeout(timer) }
  const fallBack = () => {
    if (settled) return
    // Nothing to fall back to: a device slow to start is left to it.
    // Cancelling it here was how a sentence the server does not hold was
    // said by nobody, on a phone whose engine takes longer than
    // SILENCE_MS to wake (2026-12-26). The next word cancels it, if it
    // is still held then.
    if (!onSilence) {
      warming = null
      return
    }
    settle()
    if (++strikes >= STRIKES) deviceSpeechBroken = true
    warming = null
    try { synth.cancel() } catch { /* nothing to stop */ }
    if (mine === turn) onSilence()
  }
  // Neither `start` nor `error` inside the window: the browser took the
  // utterance and did nothing with it, which is how iOS says no. Take
  // the refusal as an answer rather than waiting for a word that is
  // never coming.
  const timer = setTimeout(fallBack, SILENCE_MS)
  // An utterance cancelled by us -- for the next word, or a stop -- is
  // not a device that failed. It used to be read as one: a stop, or a
  // second word asked for before the first had started, set the
  // session to the server for good and played the old word's clip over
  // the new one (and its watchdog, still running, cancelled the new
  // one). nextTurn() calls this one off; Chrome also reports the
  // cancel itself as an error, `canceled` or `interrupted`.
  callOff = settle
  utterance.onstart = () => { settle(); strikes = 0; warming = null }
  utterance.onerror = e => {
    if (e?.error === 'canceled' || e?.error === 'interrupted') settle()
    else fallBack()
  }

  // Synchronously, in the caller's tick: deferring this by even a
  // setTimeout(0) spends the user-gesture credit iOS granted.
  synth.speak(utterance)
  return true
}

/**
 * Say a word. `written` is the word in its kanji, for its accent; `own`
 * says a learner wrote it, so the device is asked first (the header).
 */
export function speakJapanese(text, { written, own = false } = {}) {
  const spoken = spokenForm(text)
  if (!spoken || isMuted()) return
  // 足跡 (plan 218): a reading spoken, counted on the screen it was
  // spoken on -- never the text.
  countUse('speech', 'play')
  const mine = nextTurn()
  const path = wordClipPath(spoken, writtenForm(written, spoken))
  if (isLoneKana(spoken)) {
    hushDevice()
    playServerClip(spoken, path, mine)
  }
  else if (own) sayOnDeviceFirst(spoken, spoken, path, mine)
  else sayClipFirst(spoken, spoken, path, mine)
}

// ── A sentence (on a grammar, reading or translation card) ──────
// The same two ways as a word, in the same order, with one difference:
// the server's clip is the grammar catalogue's reader, not /api/tts,
// which declines a sentence. A sentence neither the server nor the
// device can say (one a model wrote, on a phone with no Japanese voice)
// is silence, as an unknown word is. Not cut at its commas the way
// spokenForm cuts a packed reading: a sentence's 、 is a pause.
//
// `forDevice`, when given, is what the DEVICE is handed instead: the
// same sentence with the card's own word written in its reading
// (deviceText below). A phone's voice reads kanji by its own
// dictionary, and Android's said 大勢の人 "taisei no hito" on the 大勢
// (おおぜい) card (feedback 37), the one word the card is there to
// teach. The server is always asked for `text` itself: it voices only
// the sentences it holds, under their own spelling, and reads them
// with the app's readings.
export function speakSentence(text, forDevice, { own = false } = {}) {
  const spoken = typeof text === 'string' ? text.trim() : ''
  if (!spoken || isMuted()) return
  const told = (typeof forDevice === 'string' && forDevice.trim()) || spoken
  const mine = nextTurn()
  const say = own ? sayOnDeviceFirst : sayClipFirst
  say(spoken, told, sentenceClipPath(spoken), mine)
}

/**
 * A sentence as the device should read it, from its furigana segments
 * ({ text, reading, highlight }): each segment of the marked word in
 * its reading, the rest as written. Only the marked word, the card's:
 * the rest keeps its kanji, which is what lets a voice cut the sentence
 * into words and phrase it. Null when nothing is marked with a reading.
 */
export function deviceText(segments) {
  if (!Array.isArray(segments) || !segments.some(s => s?.highlight && s.reading)) return null
  return segments.map(s => (s?.highlight && s.reading ? s.reading : s?.text ?? '')).join('')
}

/**
 * How long the server's clip of a sentence lasts, in milliseconds, or null
 * where there is none to be had. It asks for the clip and keeps it, so a
 * run that knows its next lines asks for them ahead (plan 371's quick
 * answer, whose card is up for as long as its sentence is being said).
 */
export function sentenceLength(text) {
  const spoken = typeof text === 'string' ? text.trim() : ''
  if (!spoken) return Promise.resolve(null)
  return getBuffer(api(voicedUrl(sentenceClipPath(spoken))))
    .then(buffer => (buffer ? buffer.duration * 1000 : null))
    .catch(() => null)
}

export function stopSpeaking() {
  // The turn first: it calls off the watchdog the cancel would trip.
  nextTurn()
  warming = null
  if (typeof window !== 'undefined') window.speechSynthesis?.cancel()
}

// ── A tour's lines (plan 187d) ───────────────────────────────────
// A grammar point's tour plays its examples and its scene from the
// server, always: the scene is two voices (the other person and the
// learner, backend/study/grammar_audio.py), which the device cannot
// give, and the examples are the catalogue's, which the server holds.
// `who` is reader, them or me. Resolves once the line has been said
// (or silent, when it cannot be: no context yet, muted, no engine on
// the server, a stop while it was on its way) so a scene can be played
// line after line.
export function speakLine(text, who = 'reader') {
  if (!text || isMuted()) return Promise.resolve(false)
  countUse('speech', 'play')
  const mine = nextTurn()
  if (typeof window !== 'undefined') window.speechSynthesis?.cancel()
  return getBuffer(lineUrl(text, who))
    .then(buffer => {
      // A turn gone by (a stop, another line) while this one was on its
      // way resolves as a line that could not be said.
      if (!buffer || mine !== turn) return false
      const handle = playBuffer(buffer, 'tts', text)
      if (!handle) return false
      playing = handle
      return new Promise(resolve => {
        const prev = handle.source.onended
        handle.source.onended = (e) => {
          prev?.(e)
          if (playing === handle) playing = null
          resolve(true)
        }
      })
    })
    .catch(() => false)
}

const lineUrl = (text, who) => api(voicedUrl(`/api/grammar/audio?text=${encodeURIComponent(text)}&who=${who}`))

/** The clip speakLine plays, to be looked at (plan 372): an AudioBuffer,
 *  or null where there is none to be had. Asked for and kept, so a run
 *  that knows its next line asks ahead. */
export function lineClip(text, who = 'reader') {
  return getBuffer(lineUrl(text, who)).catch(() => null)
}
