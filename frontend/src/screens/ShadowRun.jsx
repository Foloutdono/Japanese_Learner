import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { apiJson } from '../lib/api'
import { useLang } from '../LangContext'
import { lineClip, speakLine, speakSentence, stopSpeaking, toggleMute, useMuted } from '../lib/audio'
import { clipLead } from '../lib/audio/clipLead'
import { follow, hear } from '../lib/audio/melody'
import { quietAfter, roomLevel, voiceIn } from '../lib/audio/onset'
import { decoded, playRecording, stopRecording } from '../lib/audio/recorder'
import { isMuted } from '../lib/audio/settings'
import { BASE as STATION, standsFor } from '../domain/speaking'
import { BASE, GAP_MS, finishPayload, isOver, setFigures, turnMs, withTry } from '../domain/shadowing'
import { runSource } from '../domain/sentenceSource'
import { startTally, countReview } from '../stores/runTally'
import { usePracticeXp } from '../hooks/usePracticeXp'
import { useRunMic } from '../hooks/useRunMic'
import { useWakeLock } from '../hooks/useWakeLock'
import { useDesk } from '../hooks/useDesk'
import { useReducedMotion } from '../components/dayclear/useReducedMotion'
import { StudyStage } from '../components/study/StudyStage'
import { RunFoot } from '../components/study/RunFoot'
import { SentenceLead } from '../components/study/PracticeCard'
import SessionError from '../components/study/SessionError'
import { EnterKey, KeyCap } from '../components/chrome/DeskKeys'
import { Dial, LiveBars } from '../components/speaking/Dial'
import { Melody, MelodyKey } from '../components/speaking/Melody'
import { MicAsk, MicSwitch } from '../components/speaking/Mic'
import { Percent } from '../components/speaking/Percent'
import { SetMelodies } from '../components/speaking/SetMelodies'
import { Loading } from '../components/ui/Loading'
import { CheckIcon, MicIcon, PlayIcon, SpeakerIcon, SpeakerOffIcon } from '../components/ui/Icons'

// ── 復唱 — shadowing, Speaking's second exercise (plan 372) ──────────
// Route: /practice/speaking/shadowing/:level, on the stage. The owner's
// pick A of the canvas "Tsuji: shadowing (復唱), options", one line until it
// matches: Tsuji says a line, the learner says it back, and their voice is
// drawn over Tsuji's, sound by sound. Again until the two meet, then the
// next; five lines, and at the end how close each came.
//
// What is trained is the melody, the part of Japanese a learner's own ear
// lets through, so the melody is all that is measured and all that is said:
// nothing hears whether the words were the right ones, and no figure is
// called good or bad. It is worked out on the device (lib/audio/melody.js).
//
// ── The beats ──
//   ask      once on a device: whether to use the microphone
//   ready    a set waits for a tap: the gesture a phone wants before it
//            plays or records
//   listen   Tsuji says the line; a tap goes to the learner's turn
//   say      the microphone listens; a silence ends it, or a tap
//   weigh    the two melodies are read, a blink on most devices
//   result   the line over the band and the figure; Again, or the next
//   done     the five, and what they came to
//
// The recordings live in this component's ref, the last one of the line
// being said and no other, and go with it. The microphone is open from the
// first tap to the set's end, and is let go whenever the page is hidden.
const COLOR = 'var(--line-hatsuwa)'

export default function ShadowRun({ session }) {
  const { level } = useParams()
  const route = runSource({ base: BASE, level, levelsOnly: true })
  if (!route) return <Navigate replace to={STATION} />
  return <Session key={route.level} session={session} level={route.level} />
}

const stationOf = level => `${STATION}?exercise=shadowing&level=${level}`

function Session({ session, level }) {
  const { t, lang } = useLang()
  const navigate = useNavigate()
  const desk = useDesk()
  const reduced = useReducedMotion()
  const muted = useMuted()
  const asked = useRunMic()
  const { mic, recorder, hearing, opening, turnOn, letGo } = asked
  const fare = usePracticeXp()
  const { pay } = fare

  const [phase, setPhase] = useState('loading')
  const [error, setError] = useState(null)
  const [set, setSet] = useState(null) // { title, lines }
  const [at, setAt] = useState(0)
  // Per line, its tries (domain/shadowing.withTry).
  const [records, setRecords] = useState([])
  const [justAsked, setJustAsked] = useState(false)
  // How long the ring takes to empty, in ms.
  const [stands, setStands] = useState(null)
  // Whether there is a recording to play back, and whether it played.
  const [mine, setMine] = useState(null)
  // The set's end: what it came to, and whether the log has it (null while
  // it is on its way, false when it could not be written).
  const [result, setResult] = useState(null)
  const [saved, setSaved] = useState(null)

  const room = useRef(Infinity)
  const models = useRef(new Map())
  const said = useRef([])
  const live = useRef(true)
  const ring = useRef(null)

  const lines = set?.lines
  const line = lines?.[at]
  const own = records[at] ?? null

  // ── Five to say ──
  const deal = useCallback(() => {
    const query = new URLSearchParams({ level, lang, exclude: said.current.slice(-100).join('|') })
    apiJson(`/api/speaking/shadow/batch?${query}`, session)
      .then(body => {
        if (!live.current) return
        setSet({ title: body.title, lines: body.lines })
        begun()
      })
      .catch(err => { if (live.current) { setError(err); setPhase('error') } })
  }, [level, lang, session])
  function begun() {
    setAt(0)
    setRecords([])
    setResult(null)
    setSaved(null)
    setMine(null)
    setPhase('ready')
  }
  const load = () => {
    setPhase('loading')
    setError(null)
    deal()
  }

  useEffect(() => {
    live.current = true
    startTally(`shadowing:${level}`)
    deal()
    return () => {
      live.current = false
      stopSpeaking()
      stopRecording()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a session is one level's; a language changed on the way is the next five's
  }, [level])

  // The app's clip of a line, and what it is made of: asked for ahead, and
  // read while it is being said. Forgotten when it failed, so the next try
  // asks again.
  const modelOf = useCallback(({ jp, who }) => {
    const kept = models.current.get(jp)
    if (kept) return kept
    const asking = lineClip(jp, who).then(async clip => {
      if (clip) return { seconds: clip.duration, heard: await hear(clip.getChannelData(0), clip.sampleRate) }
      models.current.delete(jp)
      return null
    })
    models.current.set(jp, asking)
    return asking
  }, [])

  // ── A line, begun ──
  // Refused the microphone, the run stays where it is and says so: the next
  // tap begins without.
  async function begin(next = at) {
    if (opening) return
    setJustAsked(false)
    stopRecording()
    stopSpeaking()
    if (mic === 'on' && !recorder.current && !await turnOn()) { setAt(next); setPhase('ready'); return }
    setAt(next)
    setMine(null)
    setStands(null)
    setPhase('listen')
  }

  // ── Tsuji says it ──
  const yourTurn = useRef(null)
  useEffect(() => {
    if (phase !== 'listen') return undefined
    let over = false
    let gap = null
    const now = set.lines[at]
    const turn = () => {
      if (over) return
      over = true
      clearTimeout(gap)
      setStands(turnMs(now.melody.seconds))
      setPhase('say')
    }
    yourTurn.current = () => { stopSpeaking(); turn() }
    const listen = async () => {
      const clip = isMuted() ? null : await lineClip(now.jp, now.who)
      if (over) return
      if (!clip) {
        // No clip to be had: the device's own voice, and no melody to be
        // held to. The line is given the time it takes to read.
        speakSentence(now.jp)
        const wait = standsFor(now.jp, null)
        setStands(wait)
        gap = setTimeout(turn, wait)
        return
      }
      setStands(clip.duration * 1000)
      modelOf(now)
      await speakLine(now.jp, now.who)
      if (!over) gap = setTimeout(turn, GAP_MS)
    }
    listen()
    // The next line's clip, while this one is being said.
    if (set.lines[at + 1]) lineClip(set.lines[at + 1].jp, set.lines[at + 1].who)
    return () => {
      over = true
      clearTimeout(gap)
      yourTurn.current = null
    }
  }, [phase, at, set, modelOf])

  // ── The learner says it ──
  const ending = useRef(null)
  useEffect(() => {
    if (phase !== 'say') return undefined
    const ear = recorder.current
    const now = set.lines[at]
    const longest = turnMs(now.melody.seconds)
    let over = false
    ear?.start()
    const end = () => {
      if (over) return
      over = true
      clearTimeout(clock)
      clearInterval(listening)
      const heard = ear?.take() ?? []
      const voice = ear ? voiceIn(heard, room.current) : null
      room.current = Math.min(room.current, roomLevel(heard) ?? Infinity)
      if (!ear) { keep(null, false); return }
      setPhase('weigh')
      weigh(now, ear.stop(), Boolean(voice))
    }
    const clock = setTimeout(end, longest)
    const listening = ear && setInterval(() => {
      if (isOver(quietAfter(ear.take(), room.current), now.melody.seconds)) end()
    }, 100)
    ending.current = end
    return () => {
      over = true
      clearTimeout(clock)
      clearInterval(listening)
      ending.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one turn's worth: what it calls writes state and reads none
  }, [phase, at, set])

  // ── The two, side by side ──
  // The turn being weighed: one put away or left meanwhile is not kept.
  const weighing = useRef(0)
  async function weigh(now, stopping, spoke) {
    const turn = ++weighing.current
    const blob = await stopping
    let found = null
    if (spoke && blob) {
      const [model, sound, lead] = await Promise.all([modelOf(now), decoded(blob), clipLead()])
      if (model && sound) {
        found = follow(now.melody, model.heard, await hear(sound.getChannelData(0), sound.sampleRate), lead)
      }
    }
    if (!live.current || turn !== weighing.current) return
    setMine(spoke && blob ? { blob, played: true } : null)
    keep(found, spoke)
  }
  function keep(found, spoke) {
    setRecords(list => {
      const next = [...list]
      next[at] = withTry(list[at], found, spoke)
      return next
    })
    setPhase('result')
  }

  function next() {
    // The line is answered now, once, however many times it was said.
    // Without the microphone the learner is taken at their word.
    countReview({ quality: own?.heard || !hearing ? 4 : 1 })
    if (at + 1 < lines.length) { begin(at + 1); return }
    finish()
  }

  // ── The set, over ──
  function finish() {
    const recorded = Boolean(recorder.current)
    stopSpeaking()
    stopRecording()
    letGo()
    const figures = setFigures(lines, records)
    const payload = finishPayload(level, lines, figures.rows, recorded)
    said.current.push(...lines.map(l => l.id))
    setResult({ ...figures, payload })
    setPhase('done')
    save(payload)
  }
  function save(payload) {
    setSaved(null)
    apiJson('/api/speaking/shadow/finish', session, { method: 'POST', body: JSON.stringify(payload) })
      .then(body => {
        if (!live.current) return
        setSaved(true)
        pay(body, 4)
      })
      .catch(() => { if (live.current) setSaved(false) })
  }

  // ── Put away in the middle of a line ──
  const running = phase === 'listen' || phase === 'say' || phase === 'weigh'
  useWakeLock(running || phase === 'result')
  useEffect(() => {
    const onHide = () => {
      if (!document.hidden) return
      stopSpeaking()
      stopRecording()
      letGo()
      weighing.current += 1
      if (running) setPhase('ready')
    }
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
  }, [running, letGo])

  // On the desk the ring takes Space, or Enter.
  useEffect(() => {
    if (desk && phase === 'ready') ring.current?.focus({ preventScroll: true })
  }, [desk, phase])

  const loudness = useCallback(() => recorder.current?.level() ?? 0, [recorder])
  const play = async ({ jp, who }) => {
    stopRecording()
    if (!await speakLine(jp, who) && live.current && !await lineClip(jp, who)) speakSentence(jp)
  }
  const playMine = async () => {
    if (!await playRecording(mine.blob) && live.current) setMine(kept => kept && { ...kept, played: false })
  }

  const asking = phase === 'ready' && mic == null && at === 0 && !records.length

  let body
  if (phase === 'loading') body = <Loading />
  else if (phase === 'error') body = <SessionError error={error} onRetry={load} session={session} />
  else if (asking) body = <MicAsk asked={asked} onAnswer={() => setJustAsked(true)} />
  else if (phase === 'done') {
    body = (
      <>
        <SetMelodies lines={lines} figures={result} onPlay={play} />
        <RunFoot>
          {saved === false && (
            <p className="spk-note" role="alert">
              {t.speakingNotSaved} <button type="button" className="spk-retry" onClick={() => save(result.payload)}>{t.retry}</button>
            </p>
          )}
          <div className="spk-dock">
            <button type="button" className="btn-secondary spk-go" onClick={begun}>{t.shadowAgain}</button>
            <button type="button" className="btn-primary spk-go" onClick={load}>
              {t.speakingNext}
              <KeyCap>{t.keyEnter}</KeyCap>
            </button>
          </div>
          <EnterKey onEnter={load} />
        </RunFoot>
      </>
    )
  } else if (phase === 'result') {
    const { last, first, tries } = own
    const better = tries > 1 && first && first !== last ? first : null
    // Why there is no figure, or why to doubt it.
    const note = !hearing ? null
      : !mine ? t.speakingSilent
      : !mine.played ? t.shadowUnplayable
      : !last ? t.shadowUnread
      : last.sparse ? t.shadowFaint : null
    body = (
      <>
        <div className="spk-run">
          <div className="spk-say spk-say--shadow">
            <Lead line={line} />
            <Melody key={tries} melody={line.melody} me={last?.me} was={last && better?.me} />
            {last && <MelodyKey was={Boolean(better)} />}
            <div className="spk-outcome">
              {last && (
                <p className="spk-big spk-big--line" role="status">
                  <Percent value={last.match} />
                  <span>{better ? t.shadowMatchFrom(better.match) : t.shadowMatch}</span>
                </p>
              )}
              <span className="spk-row__plays">
                <button type="button" className="spk-chip" onClick={() => play(line)}><PlayIcon size={13} /> Tsuji</button>
                {mine && (
                  <button type="button" className="spk-chip spk-chip--me" disabled={!mine.played} onClick={playMine}>
                    <PlayIcon size={13} /> {t.speakingYou}
                  </button>
                )}
              </span>
            </div>
            {note && <p className="spk-note" role="status">{note}</p>}
          </div>
        </div>
        <RunFoot>
          <div className="spk-dock">
            <button type="button" className="btn-secondary spk-go" disabled={opening} onClick={() => begin()}>
              {t.shadowAgain}
              <KeyCap>{t.keySpace}</KeyCap>
            </button>
            <button type="button" className="btn-primary spk-go" disabled={opening} onClick={next}>
              {t.shadowNext}
              <KeyCap>{t.keyEnter}</KeyCap>
            </button>
          </div>
          <EnterKey onEnter={next} />
          <EnterKey press=" " onEnter={() => begin()} />
        </RunFoot>
      </>
    )
  } else {
    body = (
      <div className="spk-run">
        <div className={phase === 'ready' ? 'spk-say' : 'spk-say spk-say--shadow'}>
          {phase === 'ready' ? (
            <>
              {at === 0 && set.title && <p className="spk-scene">{set.title}</p>}
              <p className="spk-ready">{at > 0 || records.length ? t.speakingResume : t.shadowReady}</p>
              {muted && (
                <button type="button" className="btn-secondary spk-mic-on" onClick={toggleMute}>
                  <SpeakerOffIcon size={18} /> {t.shadowUnmute}
                </button>
              )}
              <MicSwitch asked={asked} canSwitch={at === 0 && !records.length && !justAsked} />
            </>
          ) : (
            <>
              <Lead line={line} />
              <Melody melody={line.melody} />
            </>
          )}
        </div>
        <div className="spk-foot">
          {phase !== 'ready' && <p className="spk-cue" role="status">{phase === 'listen' ? t.shadowListen : t.shadowTurn}</p>}
          <Dial
            ref={ring}
            label={phase === 'ready' ? t.speakingStart : phase === 'listen' ? t.shadowSkip : t.speakingDone}
            onClick={phase === 'ready' ? () => begin() : phase === 'listen' ? () => yourTurn.current?.() : () => ending.current?.()}
            disabled={opening || phase === 'weigh'}
            ms={phase === 'listen' || phase === 'say' ? stands : null}
            left={phase === 'weigh' ? 0 : 1}
            beat={`${phase}-${at}-${stands}`}
            saying={phase === 'listen'}
          >
            {phase === 'ready' && <PlayIcon size={34} />}
            {phase === 'listen' && <SpeakerIcon size={34} />}
            {(phase === 'say' || phase === 'weigh') && (!hearing ? <CheckIcon size={34} />
              : phase === 'weigh' || reduced ? <MicIcon size={40} /> : <LiveBars level={loudness} />)}
          </Dial>
          <KeyCap>{t.keySpace}</KeyCap>
        </div>
      </div>
    )
  }

  return (
    <StudyStage
      color={COLOR}
      className="stage--speaking"
      onLeave={() => navigate(stationOf(level))}
      leaveLabel={t.leaveLevels}
      where={t.speakingShadow}
      sub={level}
      remaining={lines && !asking && (running || phase === 'ready' || phase === 'result') ? `${at + 1} / ${lines.length}` : undefined}
      trip={lines ? { done: phase === 'done' ? lines.length : at, of: lines.length, marked: false } : null}
      pass={false}
      toast={fare.toast}
      onToastDone={fare.toastDone}
      records
    >
      {body}
    </StudyStage>
  )
}

const Lead = ({ line }) => (
  <SentenceLead parts={line.parts} text={line.jp} meaning={line.translation} meaningLang={line.translation_lang} />
)
