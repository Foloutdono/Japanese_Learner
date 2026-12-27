import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { apiJson } from '../lib/api'
import { useLang } from '../LangContext'
import { useMuted, sentenceLength, speakSentence, stopSpeaking } from '../lib/audio'
import { canRecord, openRecorder, stopRecording } from '../lib/audio/recorder'
import { isMuted } from '../lib/audio/settings'
import { roomLevel, stillSpeaking, voiceIn } from '../lib/audio/onset'
import { countUse } from '../lib/screenTrail'
import { BASE, GRACE_MS, PACES, finishPayload, setFigures, standsFor } from '../domain/speaking'
import { runSource } from '../domain/sentenceSource'
import { startTally, countReview } from '../stores/runTally'
import { setSpeakingMic, useSpeakingMic } from '../stores/speakingMic'
import { usePracticeXp } from '../hooks/usePracticeXp'
import { useWakeLock } from '../hooks/useWakeLock'
import { useDesk } from '../hooks/useDesk'
import { useReducedMotion } from '../components/dayclear/useReducedMotion'
import { StudyStage } from '../components/study/StudyStage'
import { SentenceLead } from '../components/study/PracticeCard'
import SessionError from '../components/study/SessionError'
import { EnterKey, KeyCap } from '../components/chrome/DeskKeys'
import { Dial, LiveBars } from '../components/speaking/Dial'
import { SetReview, SetTimes } from '../components/speaking/SetResult'
import { Loading } from '../components/ui/Loading'
import { ArrowIcon, MicIcon, PlayIcon, SpeakerIcon } from '../components/ui/Icons'

// ── 即答 — quick answer, the Speaking platform's first exercise (plan 365) ──
// Route: /practice/speaking/:level, on the stage. The owner's pick C of
// the canvas "Tsuji — Quick answer": five sentences in the learner's
// language, each said in Japanese before the ring empties, three times
// over -- eight seconds, then five, then three -- and at the end how long
// they were silent before each, from the first round to the last.
//
// What the exercise trains is the wait, so the wait is what it measures,
// and it is all the app measures: no model hears the learner and nothing
// says "right". They hear the sentence said by the app's reader straight
// after their own try, and at the end may listen to both side by side and
// mark the ones they missed, which come back in a later five (ADR 0013).
//
// ── The beats ──
//   ask     once on a device: whether to use the microphone
//   ready   a round waits for a tap: a breath, and the gesture a phone
//           wants before it records or plays
//   say     the sentence is up, the ring empties, the microphone listens;
//           a tap ends it early, and a learner still speaking when the
//           ring is empty is heard out (GRACE_MS)
//   show    the Japanese, said by the app; a tap goes on
//   done    the times; then, a tap away, the five to listen back to
//
// The recordings live in this component's ref and go with it. The
// microphone is open from a round's first tap to the set's end, and is
// let go whenever the page is hidden: the round then waits for a tap
// again, on the sentence it was at.
const COLOR = 'var(--line-hatsuwa)'

export default function SpeakingRun({ session }) {
  const { level } = useParams()
  const route = runSource({ base: BASE, level, levelsOnly: true })
  if (!route) return <Navigate replace to={BASE} />
  return <Session key={route.level} session={session} level={route.level} />
}

const freshTakes = () => ({ waits: [], recordings: [] })

function Session({ session, level }) {
  const { t, lang } = useLang()
  const navigate = useNavigate()
  const desk = useDesk()
  const reduced = useReducedMotion()
  const muted = useMuted()
  const choice = useSpeakingMic()
  const mic = canRecord() ? choice : 'off'
  const fare = usePracticeXp()
  const { pay } = fare

  const [phase, setPhase] = useState('loading')
  const [error, setError] = useState(null)
  const [set, setSet] = useState(null) // { sentences, rounds }
  const [round, setRound] = useState(0)
  const [at, setAt] = useState(0)
  // Why the microphone is not in use though it was asked for: 'refused'
  // or 'missing'.
  const [trouble, setTrouble] = useState(null)
  const [opening, setOpening] = useState(false)
  // Said yes to a moment ago: not offered the way out on the next screen.
  const [justAsked, setJustAsked] = useState(false)
  // The set's end: what it came to, its rows in the log (null while they
  // are on their way, false when they could not be written), the marks.
  const [result, setResult] = useState(null)
  const [rows, setRows] = useState(null)
  const [marks, setMarks] = useState([])
  const [listening, setListening] = useState(false)

  const [hearing, setHearing] = useState(false)
  // How long the sentence being said stands.
  const [stands, setStands] = useState(0)

  const recorder = useRef(null)
  const takes = useRef(freshTakes())
  const room = useRef(Infinity)
  const lengths = useRef(new Map())
  const said = useRef([])
  const live = useRef(true)
  const ring = useRef(null)

  const sentences = set?.sentences
  const sentence = sentences?.[at]
  const count = sentences?.length ?? 0

  const letGo = useCallback(() => {
    recorder.current?.close()
    recorder.current = null
    setHearing(false)
  }, [])

  // ── Five to say ──
  const deal = useCallback(() => {
    const query = new URLSearchParams({ level, lang, exclude: said.current.slice(-100).join('|') })
    apiJson(`/api/speaking/batch?${query}`, session)
      .then(body => {
        if (!live.current) return
        takes.current = freshTakes()
        setSet({ sentences: body.sentences, rounds: body.rounds })
        setRound(0)
        setAt(0)
        setResult(null)
        setRows(null)
        setMarks(body.sentences.map(() => null))
        setListening(false)
        setPhase('ready')
      })
      .catch(err => { if (live.current) { setError(err); setPhase('error') } })
  }, [level, lang, session])
  const load = () => {
    setPhase('loading')
    setError(null)
    deal()
  }

  useEffect(() => {
    live.current = true
    startTally(`speaking:${level}`)
    deal()
    return () => {
      live.current = false
      letGo()
      stopSpeaking()
      stopRecording()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a session is one level's; a language changed on the way is the next five's
  }, [level])

  // The app's voice, asked for ahead of the sentence it says, one clip at
  // a time: a card stands for as long as it is said, and a clip that is
  // late is said by the phone's own voice.
  const warm = useCallback(async list => {
    for (const { jp } of list) {
      if (!live.current) return
      if (lengths.current.get(jp) != null) continue
      lengths.current.set(jp, await sentenceLength(jp))
    }
  }, [])
  useEffect(() => { if (sentences) warm(sentences) }, [sentences, warm])

  // ── A round, begun ──
  async function turnOn() {
    setOpening(true)
    let opened = null
    try {
      opened = await openRecorder()
      setTrouble(null)
      setSpeakingMic('on')
      countUse('speaking', 'take')
    } catch (err) {
      setTrouble(err.reason ?? 'missing')
      setSpeakingMic('off')
    }
    if (!live.current) { opened?.close(); return false }
    recorder.current = opened
    setHearing(Boolean(opened))
    setOpening(false)
    return Boolean(opened)
  }

  // Without it: this set, and the ones after, until it is asked for again.
  function goWithout() {
    countUse('speaking', 'leave')
    letGo()
    setTrouble(null)
    setSpeakingMic('off')
  }

  async function begin() {
    if (opening) return
    setJustAsked(false)
    // A page that has just been touched for the first time could decode
    // nothing before now.
    warm(sentences)
    // Refused, the round stays where it is and says so: the next tap
    // begins without.
    if (mic === 'on' && !recorder.current && !await turnOn()) return
    setPhase('say')
  }

  // ── The sentence against the clock ──
  const ending = useRef(null)
  useEffect(() => {
    if (phase !== 'say') return undefined
    const ear = recorder.current
    const { jp } = set.sentences[at]
    let over = false
    let grace = null
    ear?.start()

    const end = async () => {
      if (over) return
      over = true
      clearTimeout(clock)
      clearInterval(grace)
      const heard = ear?.take() ?? []
      const voice = ear ? voiceIn(heard, room.current) : null
      room.current = Math.min(room.current, roomLevel(heard) ?? Infinity)
      ;(takes.current.waits[round] ??= [])[at] = voice ? Math.round(voice.at) : null
      if (round === set.rounds.length - 1) {
        // The sentence's last round: it is answered now. Without the
        // microphone the learner is taken at their word.
        const heardOnce = takes.current.waits.some(own => own?.[at] != null)
        countReview({ quality: heardOnce || !ear ? 4 : 1 })
      }
      const recording = ear?.stop()
      setStands(standsFor(jp, isMuted() ? null : lengths.current.get(jp)))
      setPhase('show')
      const blob = await recording
      if (voice && blob) takes.current.recordings[at] = blob
    }
    // The clock has run out; a learner in the middle of a word has not.
    const runOut = () => {
      const until = performance.now() + GRACE_MS
      const speaking = () => ear && stillSpeaking(ear.take(), room.current) && performance.now() < until
      if (!speaking()) { end(); return }
      grace = setInterval(() => { if (!speaking()) end() }, 100)
    }
    const clock = setTimeout(runOut, set.rounds[round] * 1000)
    ending.current = end
    return () => {
      over = true
      clearTimeout(clock)
      clearInterval(grace)
      ending.current = null
    }
  }, [phase, round, at, set])

  // ── The sentence, said ──
  const next = () => {
    stopSpeaking()
    if (at + 1 < count) { setAt(at + 1); setPhase('say'); return }
    if (round + 1 < set.rounds.length) { setRound(round + 1); setAt(0); setPhase('ready'); return }
    finish()
  }
  const goOn = useRef(next)
  useEffect(() => { goOn.current = next })
  useEffect(() => {
    if (phase !== 'show') return undefined
    speakSentence(sentence.jp)
    const timer = setTimeout(() => goOn.current(), stands)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one beat's worth: what it reads does not change while it stands
  }, [phase, round, at])

  // ── The set, over ──
  function finish() {
    const recorded = Boolean(recorder.current)
    letGo()
    const figures = setFigures(count, takes.current.waits)
    const recordings = sentences.map((_, i) => takes.current.recordings[i] ?? null)
    const payload = finishPayload(level, sentences, figures.rows, recorded)
    said.current.push(...sentences.map(s => s.id))
    setResult({ ...figures, recorded, recordings, payload })
    // Nothing timed, nothing to say of it: the five themselves.
    setListening(!recorded || figures.silent)
    setPhase('done')
    save(payload)
  }
  function save(payload) {
    setRows(null)
    apiJson('/api/speaking/finish', session, { method: 'POST', body: JSON.stringify(payload) })
      .then(body => {
        if (!live.current) return
        setRows(body.rows)
        pay(body, 4)
      })
      .catch(() => { if (live.current) setRows(false) })
  }
  function mark(i, correct) {
    const before = marks[i]
    const put = value => setMarks(list => list.map((m, k) => (k === i ? value : m)))
    put(correct)
    apiJson('/api/speaking/mark', session, { method: 'POST', body: JSON.stringify({ row: rows[i], correct }) })
      .catch(() => { if (live.current) put(before) })
  }

  // ── Put away in the middle of a round ──
  const running = phase === 'say' || phase === 'show'
  useWakeLock(running)
  useEffect(() => {
    const onHide = () => {
      if (!document.hidden) return
      stopSpeaking()
      stopRecording()
      letGo()
      if (running) setPhase('ready')
    }
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
  }, [running, letGo])

  // On the desk the ring is the run's one key: Space, or Enter.
  useEffect(() => {
    if (desk && phase === 'ready') ring.current?.focus({ preventScroll: true })
  }, [desk, phase, round])

  const loudness = useCallback(() => recorder.current?.level() ?? 0, [])
  const paces = useMemo(() => set?.rounds.map((s, i) => ({ s, name: t.paceName[PACES[i]] })), [set, t])
  const asking = phase === 'ready' && mic == null && round === 0 && at === 0
  const counted = !asking && (running || phase === 'ready')

  let body
  if (phase === 'loading') body = <Loading />
  else if (phase === 'error') body = <SessionError error={error} onRetry={load} session={session} />
  else if (asking) {
    body = (
      <MicAsk
        opening={opening}
        onUse={() => { setJustAsked(true); turnOn() }}
        onSkip={() => { setJustAsked(true); goWithout() }}
      />
    )
  } else if (phase === 'done') {
    const note = result.recorded && result.silent ? t.speakingSilent : null
    body = (
      <>
        {listening
          ? (
            <SetReview
              sentences={sentences}
              recordings={result.recordings}
              marks={marks}
              onMark={mark}
              canMark={Boolean(rows)}
              note={note}
            />
          )
          : <SetTimes sentences={sentences} figures={result} />}
        <div className="stage__foot">
          {rows === false && (
            <p className="spk-note" role="alert">
              {t.speakingNotSaved} <button type="button" className="spk-retry" onClick={() => save(result.payload)}>{t.retry}</button>
            </p>
          )}
          <div className="spk-dock">
            {result.recorded && !result.silent && (
              <button
                type="button"
                className="btn-secondary spk-go"
                onClick={() => {
                  stopSpeaking()
                  stopRecording()
                  if (!listening) countUse('speaking', 'open')
                  setListening(!listening)
                }}
              >
                {listening ? t.speakingTimes : t.speakingListen}
              </button>
            )}
            <button type="button" className="btn-primary spk-go" onClick={load}>
              {t.speakingNext}
              <KeyCap>{t.keyEnter}</KeyCap>
            </button>
          </div>
          <EnterKey onEnter={load} />
        </div>
      </>
    )
  } else {
    const secs = set.rounds[round]
    body = (
      <div className="spk-run">
        <Services paces={paces} on={round} />
        <div className="spk-say" aria-live="polite">
          {phase === 'ready' && (
            <Ready
              round={round}
              at={at}
              secs={secs}
              trouble={trouble}
              mic={mic}
              // A set is begun with it or without: never changed in the
              // middle, where half its times would be missing.
              canSwitch={round === 0 && at === 0 && !justAsked && canRecord()}
              opening={opening}
              onUse={turnOn}
              onSkip={goWithout}
            />
          )}
          {phase === 'say' && <p className="spk-prompt" lang={sentence.translation_lang}>{sentence.translation}</p>}
          {phase === 'show' && (
            <SentenceLead parts={sentence.parts} text={sentence.jp} meaning={sentence.translation} meaningLang={sentence.translation_lang} />
          )}
        </div>
        <div className="spk-foot">
          <Dial
            ref={ring}
            label={phase === 'ready' ? t.speakingStart : phase === 'say' ? t.speakingDone : t.speakingGoOn}
            onClick={phase === 'ready' ? begin : phase === 'say' ? () => ending.current?.() : next}
            disabled={opening}
            ms={phase === 'say' ? secs * 1000 : phase === 'show' ? stands : null}
            beat={`${phase}-${round}-${at}`}
            saying={phase === 'show'}
          >
            {phase === 'ready' && <PlayIcon size={34} />}
            {phase === 'say' && (hearing
              ? (reduced ? <MicIcon size={40} /> : <LiveBars level={loudness} />)
              : <Countdown key={`${round}-${at}`} from={secs} />)}
            {phase === 'show' && (muted ? <ArrowIcon direction="right" size={34} /> : <SpeakerIcon size={34} />)}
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
      onLeave={() => navigate(BASE)}
      leaveLabel={t.leaveLevels}
      where={t.speakingQuick}
      sub={level}
      remaining={counted && count ? `${at + 1} / ${count}` : undefined}
      pass={false}
      toast={fare.toast}
      onToastDone={fare.toastDone}
      records
    >
      {body}
    </StudyStage>
  )
}

/** The three rounds, the one being ridden lit. */
function Services({ paces, on }) {
  const { t } = useLang()
  return (
    <ol className="spk-serv" aria-label={t.speakingRounds}>
      {paces.map(({ s, name }, i) => (
        <li key={name} className={i === on ? 'spk-serv__stop is-on' : 'spk-serv__stop'} aria-current={i === on ? 'step' : undefined}>
          <span className="spk-serv__secs">{t.prefSeconds(s)}</span>{name}
        </li>
      ))}
    </ol>
  )
}

/** What the round about to begin asks, and what became of the microphone. */
function Ready({ round, at, secs, trouble, mic, canSwitch, opening, onUse, onSkip }) {
  const { t } = useLang()
  const line = at > 0 ? t.speakingResume : round === 0 ? t.speakingFirst(secs) : t.speakingAgain(secs)
  return (
    <>
      <p className="spk-ready">{line}</p>
      {trouble && <p className="spk-note" role="status">{trouble === 'refused' ? t.speakingMicRefused : t.speakingMicMissing}</p>}
      {(canSwitch || trouble) && (
        <button type="button" className="btn-secondary spk-mic-on" disabled={opening} onClick={mic === 'on' ? onSkip : onUse}>
          <MicIcon size={18} /> {mic === 'on' ? t.speakingMicSkip : t.speakingMicUse}
        </button>
      )}
    </>
  )
}

/** Without a voice to draw, the ring says how long is left. */
function Countdown({ from }) {
  const [left, setLeft] = useState(from)
  useEffect(() => {
    const timer = setInterval(() => setLeft(n => Math.max(0, n - 1)), 1000)
    return () => clearInterval(timer)
  }, [])
  return <span className="spk-count" aria-hidden="true">{left}</span>
}

/** Asked once on a device, before its first round. */
function MicAsk({ opening, onUse, onSkip }) {
  const { t } = useLang()
  return (
    <>
      <div className="spk-mic">
        <span className="spk-mic__ring" aria-hidden="true"><MicIcon size={48} /></span>
        <h2 className="spk-mic__title">{t.speakingMicTitle}</h2>
        <p className="spk-mic__note">{t.speakingMicNote}</p>
      </div>
      <div className="stage__foot">
        <button type="button" className="btn-primary spk-go" disabled={opening} onClick={onUse}>{t.speakingMicUse}</button>
        <button type="button" className="btn-secondary spk-go" disabled={opening} onClick={onSkip}>{t.speakingMicSkip}</button>
      </div>
    </>
  )
}
