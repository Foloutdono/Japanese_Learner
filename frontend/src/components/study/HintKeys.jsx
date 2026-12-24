import { useLang } from '../../LangContext'
import { ChoicesIcon, MinusIcon, PlusIcon, TextLinesIcon } from '../ui/Icons'

// ── Hints under the thumb (plan 361) ─────────────────────────────────
// The owner's pick of the canvas "Tsuji — the two bars": on a phone the
// hints a card can offer stand in the rating bar's slot until it is
// answered (RatingBar's `hints`), one wide key each, where the thumb
// already is. The desk keeps its pills over the card (HintBar), whose
// comment says what a hint is and why it never forks the SRS.
//
//   available, active, onToggle, disabled — as HintBar takes them
const KEYS = {
  indice_1: { icon: ChoicesIcon, words: t => [t.hintChoicesShow, t.hintChoicesHide] },
  indice_2: { icon: TextLinesIcon, words: t => [t.hintSentencesShow, t.hintSentencesHide] },
  indice_3: { ja: 'ふ', words: t => [t.hintFuriganaShow, t.hintFuriganaHide] },
}

export function HintKey({ icon: Icon, ja, on, children, ...rest }) {
  const Mark = Icon ?? (on ? MinusIcon : PlusIcon)
  return (
    <button type="button" className={`hint-key${on ? ' hint-key--on' : ''}`} aria-pressed={on} {...rest}>
      {ja ? <span className="hint-key__ja" lang="ja" aria-hidden="true">{ja}</span> : <Mark size={18} />}
      {children}
    </button>
  )
}

export function HintKeys({ available, active = [], onToggle, disabled = false }) {
  const { t } = useLang()
  const isOn = key => (active instanceof Set ? active.has(key) : active.includes(key))
  // In their own stated order, whatever order the payload built them in.
  const ordered = [...available].sort()
  return (
    <div className={`hint-keys hint-keys--${ordered.length}`}>
      {ordered.map(key => {
        const on = isOn(key)
        const { words = () => [key, key], ...mark } = KEYS[key] ?? {}
        return (
          <HintKey key={key} {...mark} on={on} disabled={disabled} onClick={() => onToggle(key)} data-hint={key}>
            {words(t)[on ? 1 : 0]}
          </HintKey>
        )
      })}
    </div>
  )
}
