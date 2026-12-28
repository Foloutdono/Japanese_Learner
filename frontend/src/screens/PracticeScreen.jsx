import { useId, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useLang } from '../LangContext'
import { useProfileSummaryState } from '../stores/profileSummary'
import { usePracticeRecord } from '../stores/practiceRecord'
import { DESK_DUELS_PATH, getSections, PRACTICE_GROUPS } from '../config/tabs'
import { beginDeparture } from '../stores/departure'
import { board } from '../stores/boarding'
import { playAnnouncement } from '../lib/audio'
import { Plate } from '../components/station/LinePlate'
import { GateResume } from '../components/station/GateResume'
import { PracticeSheet, RecordLine } from '../components/practice/PracticeSheet'
import { UNIT, platformOf, runAt, lastRide, lastExercise, platformFor } from '../domain/practiceGate'
import { Guide } from '../components/guide/Guide'
import { useGuide } from '../hooks/useGuide'
import { useDesk } from '../hooks/useDesk'
import { DeskHead } from '../components/chrome/DeskHead'
import { GateMission, PlatformLeaves } from '../components/practice/PlatformLeaves'
import { LEVELS } from '../domain/sentenceSource'
import { Console, ConsoleBand } from '../components/chrome/Console'
import { DuelsInsert } from '../components/pvp/DuelsInsert'
import { SoloGames } from '../components/games/SoloGames'
import { GAMES_PATH } from '../domain/games'

// ── 実践 — the Practice gate: seven platforms (plan 068, plates since 094, 作文 since 125, 会話 since 217) ──
// Reading practice, reading comprehension, dictation, translation,
// composition, conversation, the mock exam — the sentence-level
// sections, which schedule words rather than levels and so have no
// line on the map. One station plate per platform, the same plate the
// Learn gate hangs (components/station/LinePlate.jsx), so the two gates
// are one screen twice. On the desk picking one announces it and
// departs through the gate, like any other section; on a phone it
// raises the platform's sheet (plan 290, below).
//
// No bar over the plates. The gate opened on the concourse's bar
// (辻 · Practice · FOUR PLATFORMS) until the owner had the head taken
// off the four gates (2026-09-20, see LearnScreen.jsx): the tab bar
// captions the gate you are on already. The name stays as the
// screen's clipped <h1>.
//
// ── Plan 254: the plates again ──
// The painted platforms (plan 225 on the phone, plan 244 on the desk)
// asked for a grade rolled on a sign, a train chosen on another and a
// departure watched before every run; the owner found them a pain to
// use and wanted the plates back. Of the canvas "Tsuji — Practice, new
// directions" they took B on the phone and A on the desk.
//
// ── On the phone, the plates fold and rise as a sheet (plan 290) ──
// Every run cost a screen of choices before it (two taps at least, four
// for a frequency tier), and seven plates sharing the gate left no room
// for an eighth. The owner took D4 of the canvas "Tsuji — the practice
// gate", improved: each plate folds to one line, its record under its
// name (the grade, what was done there, the share right), the seven in
// three captioned groups (config/tabs.js, PRACTICE_GROUPS); a plate
// raises a sheet whose pages board the runs themselves, and swipe from
// platform to platform (components/practice/PracticeSheet). The gate
// under it never moves. The last grade's ride waits over the groups,
// boarded in one tap, once there is one to resume.
//
// ── Two sides on the phone: the exercises and the games (plan 359) ──
// The owner's pick B of the canvas "Tsuji — où placer les jeux": the gate
// was full to the pixel with eight platforms and the bar has no room for a
// sixth gate, so a band over the plates (S'exercer · Jouer) turns the gate
// to its games. That side is a path of its own (`/practice/games`), so a
// letter, a bookmark and a game's way out lead to it: the duels at its
// head, as the holder draws them, and the six solo games under them
// (components/games/SoloGames). The desk keeps the games in the duels'
// hall, which its rail has a gate for, and sends this path there.
//
// ── On the desk, a folding screen (plan 370) ──
// Each platform is a leaf of one screen and one of them is open, holding
// what the phone's sheet holds and boarding the run itself
// (components/practice/PlatformLeaves, the owner's pick A of the canvas
// "Tsuji: the computer version, redrawn"). It takes the place of eight
// plates each with its specimen (plan 165), which were eight boxes of the
// same weight and one door each, to a station that asked for the run again.
const EXAM = '/practice/exam'

export default function PracticeScreen({ session = null, side = 'practice' }) {
  const { t } = useLang()
  const desk = useDesk()
  const platforms = getSections('practice', t)
  // The learner's own grade, as the stations land on it (StationSplit's
  // LevelRedirect; ExamScreen and ConversationStation the same): a
  // learner with none is at N5. While the profile has not answered the
  // gate prints no grade rather than N5's and swapping it a moment later.
  const { summary, failed } = useProfileSummaryState()
  const own = summary?.jlptLevel
  const grade = LEVELS.includes(own) ? own : summary || failed ? LEVELS[0] : null

  // `to` is where the train actually goes; the section is still what
  // the gate wipes in, as on Learn.
  function depart(section, to = section.path) {
    playAnnouncement(section.clip)
    beginDeparture(to === section.path ? section : { ...section, path: to })
  }

  // 案内 — the plates are drawn from config, so the gate is ready at
  // once (plan 100).
  const guide = useGuide('practice', side === 'practice')

  // The leaf the day's mission asks for, once pressed (the desk's head).
  const [asked, setAsked] = useState(null)

  if (desk && side !== 'games') {
    return (
      <main id="main-content" className="practice practice--desk">
        <DeskHead title={t.tabPractice} note={t.practiceHeadNote}>
          <GateMission sections={platforms} onOpen={open => setAsked({ open })} />
        </DeskHead>
        {guide.open && <Guide gate="practice" onEnd={guide.onEnd} />}
        <PlatformLeaves sections={platforms} grade={grade} session={session} asked={asked} onStation={depart} />
      </main>
    )
  }
  if (side === 'games') return desk ? <Navigate to={DESK_DUELS_PATH} replace /> : <Games />

  return (
    <main id="main-content" className="practice practice--gate">
      <h1 className="sr-only">{t.tabPractice}</h1>
      {guide.open && <Guide gate="practice" onEnd={guide.onEnd} />}
      <Platforms platforms={platforms} grade={grade} session={session} onDepart={depart} />
    </main>
  )
}

/** The gate's two sides, a tap apart (plan 359): never a swipe, which
 *  walks the tab bar's gates from here as from every screen. */
function Sides({ value }) {
  const { t } = useLang()
  const navigate = useNavigate()
  return (
    <Console className="prc-sides">
      <ConsoleBand
        label={t.tabPractice}
        value={value}
        onChange={side => navigate(side === 'games' ? GAMES_PATH : '/practice', { replace: true })}
        options={[{ key: 'practice', label: t.games.practise }, { key: 'games', label: t.games.play }]}
      />
    </Console>
  )
}

/** The phone's other side: the duels, then the solo games. */
function Games() {
  const { t, lang } = useLang()
  const navigate = useNavigate()
  return (
    <main id="main-content" className="practice practice--gate">
      <h1 className="sr-only">{t.games.title}</h1>
      <Sides value="games" />
      <DuelsInsert t={t} lang={lang} navigate={to => navigate(to, { state: { from: GAMES_PATH } })} />
      <SoloGames />
    </main>
  )
}

/** The phone's gate (plan 290): the plates folded in their groups, the
 *  last ride over them, and the sheet a plate raises. */
function Platforms({ platforms, grade, session, onDepart }) {
  const { t } = useLang()
  const uid = useId()
  const navigate = useNavigate()
  // Fails quiet, as Learn's feeds do: the plates hang with the grade
  // alone rather than shouting (the run owns up, where the retry lives).
  const records = usePracticeRecord().data
  const [open, setOpen] = useState(null)
  const groups = PRACTICE_GROUPS
    .map(group => [group, platforms.filter(s => s.group === group)])
    .filter(([, list]) => list.length)
  const ride = records ? lastRide(records) : null
  const rideSection = ride && platforms.find(s => platformOf(s.path) === platformFor(ride.platform))

  // A run is boarded from the gate as from a station; the sheet goes
  // down first, so the boarding is drawn over the gate and not over it.
  function boardRun(path, state) {
    setOpen(null)
    board(() => navigate(path, state ? { state } : undefined))
  }
  function toStation(section, to) {
    setOpen(null)
    onDepart(section, to)
  }

  return (
    <>
      <Sides value="practice" />
      {rideSection && (
        <GateResume
          section={rideSection}
          title={`${ride.platform === 'shadowing' ? t.speakingShadow : rideSection.title} · ${ride.grade}`}
          at={ride.rec.last}
          facts={[t.practiceDone[UNIT[ride.platform]](ride.rec.done)]}
          door={runAt(ride.platform, ride.grade)}
          onClick={() => boardRun(runAt(ride.platform, ride.grade))}
        />
      )}
      {groups.map(([group, list]) => (
        <section key={group} className="prc-group" aria-labelledby={`${uid}-${group}`}>
          <h2 className="prc-group__cap" id={`${uid}-${group}`}>{t.practiceGroups[group]}</h2>
          <div className="plates">
            {list.map(section => {
              const platform = lastExercise(records, platformOf(section.path), grade)
              const first = section === platforms[0]
              const rec = grade && records ? records[platform]?.[grade] ?? null : undefined
              return (
                <Plate
                  key={section.path}
                  section={section}
                  className="plate--fold"
                  popup="dialog"
                  // The guide (plan 100) points at the first plate and
                  // its record, and at the exam, a platform unlike the
                  // others: a paper, not sentences.
                  guide={first ? 'practice.plate' : section.path === EXAM ? 'practice.exam' : undefined}
                  meta={<RecordLine platform={platform} grade={grade} rec={rec} guide={first ? 'practice.stops' : undefined} />}
                  onClick={() => setOpen(section.path)}
                />
              )
            })}
          </div>
        </section>
      ))}
      {open && (
        <PracticeSheet
          sections={platforms}
          start={open}
          grade={grade}
          records={records}
          session={session}
          onClose={() => setOpen(null)}
          onBoard={boardRun}
          onStation={toStation}
        />
      )}
    </>
  )
}
