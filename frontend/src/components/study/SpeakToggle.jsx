import { useLang } from '../../LangContext'
import { playToggle, toggleSpeakOnReveal, useSpeakOnReveal } from '../../lib/audio'
import { SpeakerIcon, SpeakerOffIcon } from '../ui/Icons'

// ── 音 — speak on reveal ──────────────────────────────────────
// A card says its answer by itself the moment it is revealed: the kana
// or the word on a kana or vocab card, the sentence on a grammar,
// reading or translation one. This is the switch that stops it, one
// setting for every run (lib/audio/reveal.js), kept across visits.
//
// Off silences only the automatic play. The card's own speaker button
// still says the answer on a tap, and mute still silences everything.
//
// It sits in a run's head where the run has nothing else to choose; a run
// with a menu holds it there (RunMenu), a phone's three dots and the desk's
// sliders alike.
export default function SpeakToggle({ disabled = false }) {
  const { t } = useLang()
  const on = useSpeakOnReveal()
  const label = on ? t.speakOnRevealOff : t.speakOnRevealOn
  return (
    <button
      type="button"
      className={`btn-icon-toggle${on ? ' btn-icon-toggle--on' : ''}`}
      onClick={() => { playToggle(); toggleSpeakOnReveal() }}
      disabled={disabled}
      aria-pressed={on}
      title={label}
      aria-label={t.speakOnReveal}
      data-action="speak-on-reveal"
    >
      {on ? <SpeakerIcon size={16} /> : <SpeakerOffIcon size={16} />}
    </button>
  )
}
