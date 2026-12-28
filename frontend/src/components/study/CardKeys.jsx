import { useLang } from '../../LangContext'
import { useRegisterRunKeys } from '../../stores/runKeys'

// ── 机 — the keys of a card's run, for the "?" of its head ──────────
// Space turns the card, C shows the choices, Esc leaves; the digits are on
// the rating keys themselves. The readings drill (`keys="readings"`) turns
// nothing: there a comma or a space adds a reading to the box and Enter
// checks (ReadingsInput). The first ride (`keys="ride"`, plan 133) has no
// choices to show, so no C. Drawn by StudyStage on the desk while a card
// is in hand; it prints nothing itself (components/chrome/RunHelp.jsx).
export function CardKeys({ keys = 'card' }) {
  const { t } = useLang()
  useRegisterRunKeys(
    keys === 'readings'
      ? [[[',', t.keySpace], t.deskKeyAddReading], [t.keyEnter, t.deskKeyCheck], [t.keyEscape, t.deskKeyLeave]]
      : [
          [t.keySpace, t.deskKeyTurn],
          ...(keys === 'card' ? [['C', t.deskKeyChoices]] : []),
          [t.keyEscape, t.deskKeyLeave],
        ],
  )
  return null
}
