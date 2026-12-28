import { canRecord } from '../../lib/audio/recorder'
import { useLang } from '../../LangContext'
import { RunFoot } from '../study/RunFoot'
import { MicIcon } from '../ui/Icons'

// ── The microphone, asked for (plan 371) ────────────────────────────
// `asked` is hooks/useRunMic's answer, whole.

/** Asked once on a device, before its first set. `onAnswer` is told that
 *  the learner has said one or the other. */
export function MicAsk({ asked, onAnswer }) {
  const { t } = useLang()
  const { opening, turnOn, goWithout } = asked
  return (
    <>
      <div className="spk-mic">
        <span className="spk-mic__ring" aria-hidden="true"><MicIcon size={48} /></span>
        <h2 className="spk-mic__title">{t.speakingMicTitle}</h2>
        <p className="spk-mic__note">{t.speakingMicNote}</p>
      </div>
      <RunFoot>
        <button type="button" className="btn-primary spk-go" disabled={opening} onClick={() => { onAnswer(); turnOn() }}>{t.speakingMicUse}</button>
        <button type="button" className="btn-secondary spk-go" disabled={opening} onClick={() => { onAnswer(); goWithout() }}>{t.speakingMicSkip}</button>
      </RunFoot>
    </>
  )
}

/** What became of it, and, where a set begins (`canSwitch`), the way to
 *  the other answer. */
export function MicSwitch({ asked, canSwitch }) {
  const { t } = useLang()
  const { mic, trouble, opening, turnOn, goWithout } = asked
  return (
    <>
      {trouble && <p className="spk-note" role="status">{trouble === 'refused' ? t.speakingMicRefused : t.speakingMicMissing}</p>}
      {((canSwitch && canRecord()) || trouble) && (
        <button type="button" className="btn-secondary spk-mic-on" disabled={opening} onClick={mic === 'on' ? goWithout : turnOn}>
          <MicIcon size={18} /> {mic === 'on' ? t.speakingMicSkip : t.speakingMicUse}
        </button>
      )}
    </>
  )
}
