import { useLang } from '../../LangContext'
import { playToggle } from '../../lib/audio'
import { togglePointHint, usePointHint } from '../../lib/pointHint'
import { LightbulbIcon } from '../ui/Icons'

// ── The point hint's switch ────────────────────────────────────
// Shows the grammar point a translation sentence was written for while
// the learner writes it (lib/pointHint.js). Off by default. It sits in
// the run's head beside the speak switch, so it is a control on chrome:
// one glyph, pressed or not, and the words live in its title.
export default function PointHintToggle() {
  const { t } = useLang()
  const on = usePointHint()
  return (
    <button
      type="button"
      className={`btn-icon-toggle${on ? ' btn-icon-toggle--on' : ''}`}
      onClick={() => { playToggle(); togglePointHint() }}
      aria-pressed={on}
      title={on ? t.pointHintOff : t.pointHintOn}
      aria-label={t.pointHint}
      data-action="point-hint"
    >
      <LightbulbIcon size={16} />
    </button>
  )
}
