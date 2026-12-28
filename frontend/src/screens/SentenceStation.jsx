import { Navigate, useNavigate, useLocation, useSearchParams } from 'react-router-dom'
import { useLang } from '../LangContext'
import { board } from '../stores/boarding'
import { Leave } from '../components/chrome/Bar'
import { Seg } from '../components/chrome/Console'
import SelectionScreen from '../components/selection/SelectionScreen'
import LevelSelector from '../components/selection/LevelSelector'
import ModeSelector from '../components/selection/ModeSelector'
import TierSelector from '../components/selection/TierSelector'
import { DEFAULT_TIER_SIZE } from '../domain/tiers'
import { sourcePaths } from '../domain/sentenceSource'
import { EXERCISES, platformOf, runAt } from '../domain/practiceGate'
import ExerciseSeg from '../components/practice/ExerciseSeg'
import { useDesk } from '../hooks/useDesk'
import PracticeStation from '../components/practice/PracticeStation'

// ── 実践 — the station for the sentence platforms ─────────────
// Reading, comprehension and translation were each ONE route that
// began as a picker and became a session, and that route was on the
// stage frame — so choosing a source happened with no HUD and no tab
// bar, on a screen that is a station page like any other. The pickers
// live here now, under the chrome, and the session is its own route on
// the stage: the split the lines have had since plan 071 (a stop, then
// its platforms, then the run).
//
// Reading and translation ask the identical question — which source:
// the JLPT grades, the frequency tiers, or the learner's own cards —
// because they draw from the same bank (backend/routes/translation.py
// delegates to reading.py wholesale). So they ask it with the same
// screen rather than with two copies of it, and comprehension and
// dictation, which have only the level to choose, are the same screen
// with one axis. Dictation's bank is its own (the clips in
// backend/content/listening_clips.py, picked by grade), but the
// QUESTION this screen asks is the same one, so it asks it here.
//
//   /practice/reading            the sources
//   /practice/reading/levels     the JLPT grades
//   /practice/reading/tiers      the word list and its tiers
//   /practice/reading/cards      the learner's own cards (the desk's
//                                page, plan 159; a phone goes back to
//                                the sources)
//   → /practice/reading/level/N4, /tier/3?size=200&domain=jmdict,
//     /mastery — the run, on the stage (screens/ReadingRun.jsx)
//
// Comprehension and dictation have no source list, so their own root
// IS the level list and the run is /practice/comprehension/N4,
// /practice/dictation/N4.
// The title, the roundel and the pigment are the section's own and
// come from the path (SelectionScreen asks the registry), so a station
// only has to say WHICH lists it offers.
export default function SentenceStation({ session, base, levelsOnly = false }) {
  const { t } = useLang()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [sp, setSp] = useSearchParams()

  const desk = useDesk()

  // ── 机 — the station as a line's split, filled (plan 159) ──
  // On the desk the sources, the grades and the tiers stand in one
  // column beside the open stop's page (components/practice/
  // PracticeStation.jsx); what follows is the phone's.
  if (desk) return <PracticeStation session={session} base={base} levelsOnly={levelsOnly} />
  // The learner's own cards are a page of the desk's alone: the phone
  // boards them from the sources, one tap, so their address sends it
  // there.
  if (pathname.endsWith('/cards')) return <Navigate replace to={base} />

  const tierSize = Number(sp.get('size')) || DEFAULT_TIER_SIZE
  const jmdict = sp.get('domain') === 'jmdict'
  const domainQuery = jmdict ? '&domain=jmdict' : ''
  const levelsPage = pathname.endsWith('/levels')
  const tiersPage = pathname.endsWith('/tiers')

  const leavePractice = <Leave to={'/practice'}>{t.tabPractice}</Leave>
  const leaveSources = <Leave to={base}>{t.leaveSources}</Leave>

  // ── The JLPT grades ──
  // The only step for comprehension and dictation, the second one
  // for the other two.
  if (levelsPage || levelsOnly) {
    // Speaking's two exercises share the station (plan 370), and a run
    // left comes back to the one it was.
    const platform = platformOf(base)
    const exercise = EXERCISES[platform]?.find(key => key === sp.get('exercise')) ?? platform
    const run = lvl => navigate(runAt(exercise, lvl))
    return (
      <SelectionScreen aside={levelsOnly ? leavePractice : leaveSources}>
        {EXERCISES[platform] && (
          <ExerciseSeg
            platform={platform}
            value={exercise}
            onChange={key => setSp(key === platform ? {} : { exercise: key }, { replace: true })}
          />
        )}
        {/* The figures on these stops are the level's VOCABULARY: a
            sentence at N4 is built from N4 words (backend's
            reading._pick_words_level), so how many of them the learner
            holds is exactly the readiness the grade is being picked
            for. The sentence sections asked the same question with no
            figures at all, while every SRS station beside them printed
            them. */}
        <LevelSelector source="vocab" onSelect={lvl => board(() => run(lvl))} />
      </SelectionScreen>
    )
  }

  // ── The word list and the tier, on one page ──
  if (tiersPage) {
    return (
      <SelectionScreen aside={leaveSources}>
        <Seg
          full
          label={t.selectDomain}
          value={jmdict ? 'jmdict' : 'vocab'}
          onChange={key => setSp(key === 'jmdict' ? { size: String(tierSize), domain: 'jmdict' } : { size: String(tierSize) }, { replace: true })}
          options={[
            { key: 'vocab', label: t.freqDomainDeck },
            { key: 'jmdict', label: t.freqDomainJmdict },
          ]}
        />
        <TierSelector
          domain={jmdict ? 'vocab_jmdict' : 'vocab'}
          session={session}
          tierSize={tierSize}
          onTierSize={size => setSp(jmdict ? { size: String(size), domain: 'jmdict' } : { size: String(size) }, { replace: true })}
          onSelect={(tr, _label, ts) => board(() => navigate(`${base}/tier/${tr}?size=${ts ?? tierSize}${domainQuery}`))}
        />
      </SelectionScreen>
    )
  }

  // ── The sources ──
  // 'mastery' needs no further choice, so choosing it is the last step
  // and boards straight away; the other two each have one more list.
  const SOURCES = [
    { key: 'level',     label: t.byLevel,     desc: t.byLevelDesc },
    { key: 'frequency', label: t.byFrequency, desc: t.byFrequencyDesc },
    { key: 'mastery',   label: t.byMastery,   desc: t.byMasteryDesc },
  ]
  const NEXT = sourcePaths(base)
  return (
    <SelectionScreen aside={leavePractice}>
      <ModeSelector
        modes={SOURCES}
        onSelect={key => (key === 'mastery'
          ? board(() => navigate(NEXT.mastery))
          : navigate(NEXT[key]))}
      />
    </SelectionScreen>
  )
}

