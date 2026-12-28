import { useCallback, useId, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLang } from '../../LangContext'
import { playUi } from '../../lib/audio'
import { useCachedJson } from '../../lib/cachedJson'
import { board } from '../../stores/boarding'
import { useDrillCount } from '../../stores/drillCount'
import { usePracticeRecord } from '../../stores/practiceRecord'
import { useMissions } from '../../stores/missions'
import { useStationSamples } from '../../stores/stationSamples'
import { useBoxSize } from '../../hooks/useBoxWidth'
import { useListWalk } from '../../hooks/useListWalk'
import { shutProps, useDoors } from '../../hooks/useDoors'
import { KIND_ORDER, kindMeta } from '../../exam/examKinds'
import { welded } from '../../locales/frenchSpacing'
import { LEVELS } from '../../domain/sentenceSource'
import { MODES, runPath } from '../../domain/conversation'
import { drillPath } from '../../domain/drill'
import { rewardText } from '../../domain/missions'
import {
  EXERCISES, UNIT, isSourced, lastExercise, lastRide, missionPlatform, nextPaper, nextScene, platformFor, platformOf, runAt,
} from '../../domain/practiceGate'
import { DrillSpecimen } from '../drill/DrillSpecimen'
import { EnterKey, KeyCap } from '../chrome/DeskKeys'
import { Seg } from '../chrome/Console'
import { FoldingScreen, Leaf, LeafSlip } from '../station/FoldingScreen'
import { leavesOf } from '../station/leaves'
import { useLeafGlide } from '../station/useLeafGlide'
import { ChevronIcon } from '../ui/Icons'
import ExerciseSeg from './ExerciseSeg'
import { PracticeSpecimen } from './PracticeSpecimen'
import { RecordLine } from './PracticeSheet'

// ── 屏風 — the Practice gate on the desk (plan 370) ──────────────
// A folding screen of nine leaves, a leaf a platform, one of them open (the
// owner's pick A of the canvas "Tsuji: the computer version, redrawn"). A
// closed leaf is its name; pressed, it opens in place, the others closing
// over the same picture, and holds what the phone's sheet holds: what the
// run asks, the learner's record at the grade, the run's own card on a
// sheet of paper, the grade to ride it at and one filled button, which
// boards the run itself and not the station behind it (plan 290's rule, on
// the desk at last). The station, with its other sources and its misses, is
// the quiet link beside the grades.
//
// It opens on the platform of the last ride, else on the first; what is
// opened is kept for the visit. ←/→ walk the leaves; Enter boards.

const OPEN = 4.4
// The leaf open when the learner left the gate, for the next visit's.
let lastOpen = null
function keepOpen(path) { lastOpen = path }

/** asked   {open: path}, a leaf the page's head asked for (GateMission) */
export function PlatformLeaves({ sections, grade, session, asked = null, onStation }) {
  const { t } = useLang()
  const records = usePracticeRecord().data
  const [chosen, setChosen] = useState(() => {
    const ride = records && lastRide(records)
    return lastOpen ?? (ride ? `/practice/${platformFor(ride.platform)}` : sections[0].path)
  })
  const [heard, setHeard] = useState(asked)
  if (asked !== heard) {
    setHeard(asked)
    setChosen(asked.open)
  }
  const open = Math.max(0, sections.findIndex(s => s.path === chosen))
  const count = sections.length
  const widths = useMemo(() => Array.from({ length: count }, (_, i) => (i === open ? OPEN : 1)), [count, open])
  const leaves = useMemo(() => leavesOf(widths), [widths])
  const glide = useLeafGlide(leaves)
  const onWalk = useListWalk(true, { items: '.prc-leaf__door', across: true })
  const show = path => {
    if (path === chosen) return
    playUi('click-mode-selection')
    keepOpen(path)
    setChosen(path)
  }
  return (
    <FoldingScreen
      ref={glide}
      widths={widths}
      view="station"
      className="prc-screen"
      role="group"
      aria-label={t.tabPractice}
      onKeyDown={onWalk}
    >
      {sections.map((section, i) => (
        <PlatformLeaf
          key={section.path}
          section={section}
          at={leaves[i]}
          index={i}
          open={i === open}
          grade={grade}
          records={records}
          session={session}
          onOpen={() => show(section.path)}
          onStation={onStation}
        />
      ))}
    </FoldingScreen>
  )
}

function PlatformLeaf({ section, at, index, open, grade, records, session, onOpen, onStation }) {
  const { t } = useLang()
  const uid = useId()
  const platform = platformOf(section.path)
  const shut = useDoors()(section.path)
  return (
    <Leaf
      at={at}
      index={index}
      className={`prc-leaf${open ? ' prc-leaf--open' : ''}`}
      style={{ '--line-color': section.color }}
      aria-labelledby={`${uid}-name`}
      data-guide={index === 0 ? 'practice.plate' : platform === 'exam' ? 'practice.exam' : undefined}
    >
      <LeafSlip>{section.icon}</LeafSlip>
      <h2 className="prc-leaf__name" id={`${uid}-name`}>
        <button type="button" className="prc-leaf__door" aria-expanded={open} aria-controls={open ? `${uid}-in` : undefined} {...shutProps(shut, onOpen)}>
          {t.practiceLeaf[platform]}
        </button>
      </h2>
      {open && (
        <OpenLeaf
          id={`${uid}-in`}
          section={section}
          platform={platform}
          own={grade}
          records={records}
          session={session}
          onStation={onStation}
        />
      )}
    </Leaf>
  )
}

// A platform that holds several exercises (Speaking, plan 372) opens on the
// one ridden last, a switch under its name over the rest: what is asked, the
// record, the card and Embarquer are the exercise's, as on the phone's sheet.
function OpenLeaf({ id, section, platform, own, records, session, onStation }) {
  const { t } = useLang()
  const navigate = useNavigate()
  const [picked, setPicked] = useState(null)
  const [turned, setTurned] = useState(null)
  const level = picked ?? own
  const exercise = turned ?? lastExercise(records, platform)
  const run = useNextRun(exercise, level, session)
  const samples = useStationSamples(platform, platform !== 'drill')
  const [boxRef, size] = useBoxSize(true)
  const rec = records ? records[exercise]?.[level] ?? null : undefined
  const sample = level ? samples?.[level]?.card ?? null : null
  const { path, state } = run
  const go = useCallback(() => {
    playUi('click-screen-selection')
    board(() => navigate(path, { state: { from: '/practice', ...state } }))
  }, [navigate, path, state])
  // With no connection the leaf stays open on what it asks, and its run
  // says why it does not leave (plan 374).
  const shut = useDoors()(section.path)
  const leave = shutProps(shut, go)
  const stop = `${section.path}${isSourced(platform) ? '/levels' : ''}?${exercise === platform ? '' : `exercise=${exercise}&`}level=${level}`
  return (
    <div className="prc-leaf__in" id={id} ref={boxRef}>
      <p className="prc-leaf__how">{t.practiceLeafSay[exercise]}</p>
      {UNIT[exercise] && rec && <p className="prc-leaf__record"><RecordLine platform={exercise} grade={level} rec={rec} /></p>}
      {EXERCISES[platform] && <ExerciseSeg className="prc-leaf__turn" platform={platform} value={exercise} onChange={setTurned} />}
      <Paper
        platform={exercise}
        card={exercise === 'shadowing' ? sample?.shadow ?? null : sample}
        scene={run.scene}
        tag={run.name}
        compact={(size?.height ?? Infinity) < TEXT_MIN}
      />
      <div className="prc-leaf__foot">
        <button type="button" className="btn-primary prc-leaf__go" disabled={!shut && !path} aria-keyshortcuts="Enter" {...leave}>
          {t.depart}
          <KeyCap>{t.keyEnter}</KeyCap>
        </button>
        <EnterKey onEnter={leave.onClick} disabled={!shut && !path} />
        {level && (
          <Seg
            className="prc-leaf__grades"
            label={t.examGrade}
            value={level}
            onChange={setPicked}
            options={LEVELS.map(l => ({ key: l, label: l, current: l === own ? 'location' : undefined }))}
          />
        )}
        <button type="button" className="gate-link prc-leaf__more" {...shutProps(shut, () => onStation(section, platform === 'drill' ? section.path : stop))}>
          {MORE[platform] ? t[MORE[platform]] : t.practiceMore}<ChevronIcon direction="right" size={16} />
        </button>
      </div>
    </div>
  )
}

// What the station behind a leaf adds, said in its own words where it has
// some.
const MORE = { exam: 'practiceAllPapers', conversation: 'practiceAllScenes', drill: 'drillChoose' }

/** The run's own card, on a sheet of the page's paper. A short window's
 *  sheet takes the card's compact face (PracticeSpecimen), measured on the
 *  room under the leaf's name. */
const TEXT_MIN = 420
function Paper({ platform, card, scene, tag, compact }) {
  if (platform === 'drill') {
    return (
      <span className="prc-paper" aria-hidden="true">
        <span className={`prc-spec prc-spec--plate${compact ? ' prc-spec--compact' : ''}`}><DrillSpecimen compact={compact} /></span>
      </span>
    )
  }
  const face = platform === 'exam' ? card?.vocab ?? null : platform === 'conversation' ? scene ?? card : card
  return (
    <span className="prc-paper">
      <PracticeSpecimen platform={platform} card={face} plate compact={compact} tag={compact ? undefined : tag} />
    </span>
  )
}

/** The run a leaf boards at a grade: { path, state, name, scene }. The mock
 *  exam's is the grade's next paper and 会話's its next scene, which only the
 *  open leaf asks for. */
function useNextRun(platform, level, session) {
  const { t, lang } = useLang()
  const [count] = useDrillCount()
  const papers = useCachedJson(platform === 'exam' ? '/api/exams' : null, session)
  const talk = useCachedJson(platform === 'conversation' ? `/api/conversation/scenarios?lang=${lang}` : null, session)
  return useMemo(() => {
    if (!level) return {}
    if (platform === 'exam') {
      const next = nextPaper((Array.isArray(papers) ? papers : [])
        .filter(e => e.level === level)
        .sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind)))
      return next ? { path: `/practice/exam/${next.id}`, state: { last: next.last ?? null }, name: kindMeta(t)[next.kind]?.label ?? next.title } : {}
    }
    if (platform === 'conversation') {
      const body = lang === 'fr' && talk ? welded(talk) : talk
      const scene = nextScene((body?.scenarios ?? []).filter(s => s.level === level), body?.record)
      return scene ? { path: runPath(scene.id, MODES[0]), scene } : {}
    }
    if (platform === 'drill') return { path: drillPath({ level, count }) }
    return { path: runAt(platform, level) }
  }, [platform, level, papers, talk, count, t, lang])
}

/** The day's mission that one of these platforms answers, at the head of
 *  the gate: pressed, it opens that leaf. */
export function GateMission({ sections, onOpen }) {
  const { t } = useLang()
  const doors = useDoors()
  const day = useMissions()?.day
  const mission = (day?.missions ?? []).find(m => !m.done && sections.some(s => platformOf(s.path) === missionPlatform(m)))
  if (!mission) return null
  const to = `/practice/${missionPlatform(mission)}`
  return (
    <button type="button" className="prc-mission" {...shutProps(doors(to), () => onOpen(to))}>
      <span className="prc-mission__cap">{t.practiceMission}</span>
      <span className="prc-mission__what">{t.msnLabel[mission.kind]?.(mission)}</span>
      <b className="prc-mission__pays">{rewardText(mission)}</b>
    </button>
  )
}
