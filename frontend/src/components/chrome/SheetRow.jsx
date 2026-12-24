import { Link } from 'react-router-dom'
import { ChevronIcon } from '../ui/Icons'

// ── A sheet's row (plan 361) ────────────────────────────────────────
// What the two bars put away stands on a sheet as rows a thumb finds:
// the pass's (chrome/PassSheet.jsx) and a run's ⋯ (study/RunMenu.jsx).
// An icon, the words, a value or nothing, and what it does at the end:
// a chevron where it leads somewhere, a switch where it turns something
// on or off. The whole row is the target.
function Body({ icon, label, value, tone, children }) {
  return (
    <>
      <span className="sheet-row__icon" aria-hidden="true">{icon}</span>
      <span className="sheet-row__label">{label}</span>
      {value && <span className={`sheet-row__value${tone ? ` sheet-row__value--${tone}` : ''}`}>{value}</span>}
      {children}
    </>
  )
}

export function SheetRow({ icon, label, value, tone, to, ...rest }) {
  const body = (
    <Body icon={icon} label={label} value={value} tone={tone}>
      <ChevronIcon direction="right" size={16} className="sheet-row__chev" />
    </Body>
  )
  return to
    ? <Link to={to} className="sheet-row" {...rest}>{body}</Link>
    : <button type="button" className="sheet-row" aria-haspopup="dialog" {...rest}>{body}</button>
}

export function SheetSwitch({ icon, label, on, onToggle, ...rest }) {
  return (
    <button type="button" className="sheet-row" role="switch" aria-checked={on} onClick={onToggle} {...rest}>
      <Body icon={icon} label={label}>
        <span className="bz-switch" aria-hidden="true"><span className="bz-switch__knob" /></span>
      </Body>
    </button>
  )
}
