// ── Audio ─────────────────────────────────────────────────
// The sound system's public surface. Everything in the app imports
// from here and nothing reaches into the internals, so the graph
// underneath can be rebuilt without touching a screen.
//
//   settings.js   mute + per-category volume, persisted. The model.
//   context.js    the AudioContext and the decoded-buffer cache.
//   mixer.js      source → trim → category bus → master → out.
//   synth.js      oscillator and noise primitives.
//   voices.js     every ui/sfx sound, its variants, and the choice.
//   playback.js   one-shots: kana, sfx, ui, announcements.
//   ambiance.js   the looping track, crossfades and tab visibility.
//   duel.js       a duel's music and sounds, on the run's clock (plan 285).
//   speech.js     TTS, which the browser plays outside our graph.
//   reveal.js     whether a card speaks its answer once revealed.
//
// The export list is deliberately only what the app actually calls —
// a barrel that re-exports everything each module happens to define
// is not an API, it's a directory listing. Internals stay importable
// from their own file for anything inside lib/audio.
//
// `import './mixer'` is for its side effect as much as anything: the
// mixer subscribes to settings on load, and that subscription is what
// makes a volume slider move sounds that are already playing.
import './mixer'

export { SOUND_CATEGORIES, DEFAULT_VOLUMES, MAX_VOLUME, toggleMute, useMuted, setVolume, useVolumes } from './settings'
export { isSpeakOnReveal, toggleSpeakOnReveal, useSpeakOnReveal } from './reveal'
export { preload } from './context'
// playClick/playToggle come from chimes, not playback: chimes is the
// station's vocabulary — the names the app calls moments by — and
// each of those names resolves to a chosen voice in voices.js.
export { playKana, preloadKana, kanaSound, playSfx, playUi, playAnnouncement } from './playback'
export {
  playClick, playToggle, playFlip, playCorrect, playWrong,
  playGateChime, playDoorChime, playDoorSlide, playFareTick, FARE_BEAT, playPassClip, playLevelCharge, playLevelBurst, playStamp,
  playArrival, playPlatformChime, playBoardFlap, playDayClear, playMilestone,
} from './chimes'
export { startAmbiance, stopAmbiance, holdAmbianceHour } from './ambiance'
export { loadDuelAudio, releaseDuelAudio, startDuelRace, playDuelResult } from './duel'
export { speakJapanese, speakSentence, deviceText, speakLine, lineClip, sentenceLength, stopSpeaking, voicedUrl } from './speech'
// The palette itself is not part of the app's own surface — nothing
// but the /dev/sounds screen picks a voice, and it imports voices.js
// directly. Only `playVoice` is exported here, for a caller that
// wants an event by name rather than through one of the wrappers.
export { playVoice, hasVoice } from './voices'
