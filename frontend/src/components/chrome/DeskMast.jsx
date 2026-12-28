import { useLang } from '../../LangContext'
import { Mark } from '../ui/Mark'

// ── 辻 — the desk's masthead (plans 113, 163, 370) ────────────────
// The head of the rail: the mark alone since the rail went slim (plan
// 370), and the app's name with it for a screen reader.
export function DeskMast() {
  const { t } = useLang()
  return (
    <div className="desk-rail__mast">
      <span className="desk-rail__glyph" lang="ja"><Mark label={t.appTitle} /></span>
      <span className="sr-only desk-rail__name">{t.brdAppName}</span>
    </div>
  )
}
