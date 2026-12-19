import { useNavigate } from 'react-router-dom'
import { useLang } from '../LangContext'
import { board } from '../stores/boarding'
import { useProfileSummary } from '../stores/profileSummary'
import { Leave } from '../components/chrome/Bar'
import SelectionScreen from '../components/selection/SelectionScreen'
import ModeSelector from '../components/selection/ModeSelector'
import { DrillSpecimen } from '../components/drill/DrillSpecimen'
import { LEVELS } from '../domain/sentenceSource'
import { drillPath } from '../domain/drill'

// ── 練習帳 — the drill's station (plan 353) ─────────────────────────
// Where the desk's plate, the mailbox's letter and a typed address
// lead: the sheet's source, chosen once. The learner's latest kanji
// first, then a grade's (the kanji of it met, the least recently
// drilled first: routes/drill.pick), the learner's own grade first. The run itself is on the stage (screens/DrillRun.jsx). A sheet
// of chosen kanji (after a kanji run, from the dictionary) boards the
// run straight, with no stop here.

export default function DrillStation() {
  const { t } = useLang()
  const navigate = useNavigate()
  const own = useProfileSummary()?.jlptLevel
  // The learner's own grade first among the grades, the rest in order.
  const order = LEVELS.includes(own) ? [own, ...LEVELS.filter(l => l !== own)] : LEVELS
  const modes = [
    { key: 'recent', label: t.drillRecent, desc: t.drillRecentSub },
    ...order.map(level => ({ key: level, label: level, desc: t.drillLevelSub })),
  ]
  return (
    <SelectionScreen aside={<Leave to="/practice">{t.tabPractice}</Leave>}>
      <div className="drl-station__well"><DrillSpecimen /></div>
      <ModeSelector
        modes={modes}
        onSelect={key => board(() => navigate(drillPath(key === 'recent' ? {} : { level: key }), { state: { from: '/practice/drill' } }))}
      />
    </SelectionScreen>
  )
}
