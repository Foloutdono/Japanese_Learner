import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { apiJson } from '../lib/api'
import { postResult, resultKey } from '../lib/postResult'
import { useLang } from '../LangContext'
import { lineClip, playUi, speakLine, speakSentence, stopSpeaking, toggleMute, useMuted } from '../lib/audio'
import { quietAfter, roomLevel, stillSpeaking, takeOf } from '../lib/audio/onset'
import { playRecording, stopRecording } from '../lib/audio/recorder'
import { isMuted } from '../lib/audio/settings'
import { welded } from '../locales/frenchSpacing'
import { BASE, stationPath } from '../domain/conversation'
import { GAP_MS, isOver } from '../domain/shadowing'
import { GRACE_MS, standsFor } from '../domain/speaking'
import { barsOf, readingTime, turnMs, voiceOf } from '../domain/spokenScene'
import { startTally, countReview } from '../stores/runTally'
import { usePracticeXp } from '../hooks/usePracticeXp'
import { useRunMic } from '../hooks/useRunMic'
import { useWakeLock } from '../hooks/useWakeLock'
import { useDesk } from '../hooks/useDesk'
import { useReducedMotion } from '../components/dayclear/useReducedMotion'
import { StudyStage } from '../components/study/StudyStage'
import PromptCard from '../components/study/PromptCard'
import { RunFoot } from '../components/study/RunFoot'
import { DeskPane } from '../components/analysis/BreakdownSide'
import { Route, Stub, Ticket } from '../components/conversation/Scene'
import { VoiceLine } from '../components/conversation/VoiceLine'
import { followTalk } from '../components/conversation/followTalk'
import { EnterKey, KeyCap } from '../components/chrome/DeskKeys'
import { Dial, LiveBars } from '../components/speaking/Dial'
import { MicAsk, MicSwitch } from '../components/speaking/Mic'
import { SetReview } from '../components/speaking/SetResult'
import { Loading } from '../components/ui/Loading'
import Empty from '../components/ui/Empty'
import { CheckIcon, MicIcon, PlayIcon, SpeakerIcon, SpeakerOffIcon } from '../components/ui/Icons'

// ── 会話 said out loud (plan 375) ────────────────────────────────────
// Route: /practice/conversation/:scenario/speak, the fourth way to ride a
// scenario (screens/ConversationRun.jsx has the other three). The owner's
// pick C of the canvas "Tsuji: conversation out loud (会話), options": the
// whole scene, then the review. The other person speaks, heard and not
// read; the learner is told what they want to say, in their own language,
// and says it; the scene goes on whatever was said, to its end, as a real
// one does. Then they listen to each reply beside Tsuji's and mark
// themselves.
//
// Nothing here judges the Japanese: no figure, no right or wrong but the
// learner's own. Their voice is Speaking's (hooks/useRunMic): recorded by
// their tap, kept in this component, gone with it, and never sent; what
// the server is told is whether something was heard in each reply.
//
// ── The beats ──
//   ready    the ticket and Start: the gesture a phone wants before it
//            plays or records. Put away in the middle, the talk waits
//            here for a tap
//   them     the other person says their line; a tap goes to the
//            learner's turn. Past the last reply it is the scene's close
//   me       the learner's turn: a silence ends it, or a tap, or the ring
//   again    a line of the talk heard again, at any moment, then the beat
//            it broke into, begun anew
//   over     the replies, to listen back to and to mark
//
// Where a line cannot be heard (the sound off, no network) it is written
// in its bubble; where the learner has no microphone they are taken at
// their word and their bubble says what they were to say.
const COLOR = 'var(--line-kaiwa)'
// From this many characters on, what to say is three lines and more at its
// own size (a third of N1's): it is set smaller, and its place goes to the
// talk while the other person speaks.
const LONG = 80

export default function ConversationSpeak({ session, id }) {
  const { t, lang } = useLang()
  const navigate = useNavigate()
  const desk = useDesk()
  const reduced = useReducedMotion()
  const muted = useMuted()
  const asked = useRunMic()
  const { mic, recorder, hearing, opening, turnOn, letGo } = asked
  const fare = usePracticeXp()
  const { pay } = fare

  const [script, setScript] = useState(null)
  const [fetches, setFetches] = useState(0)
  const [phase, setPhase] = useState('loading')
  // The turn being ridden; past the last one, the scene's close.
  const [at, setAt] = useState(0)
  // The talk so far (VoiceLine's shape, with a key and its turn).
  const [lines, setLines] = useState([])
  // Per reply said, whether something was heard in it.
  const [heard, setHeard] = useState([])
  // Per turn, the learner's recording of it.
  const [recordings, setRecordings] = useState({})
  // The line being heard ({ key, n }, counted so that a line heard twice
  // in a row lights twice), and how long the ring takes to empty.
  const [saying, setSaying] = useState(null)
  const [stands, setStands] = useState(null)
  const [mission, setMission] = useState(false)
  const [justAsked, setJustAsked] = useState(false)
  // The scene's rows once the log has them, false when it could not be
  // written, and the learner's marks on them.
  const [rows, setRows] = useState(null)
  const [marks, setMarks] = useState([])

  const live = useRef(true)
  const said = useRef(0)
  const ring = useRef(null)
  const talk = useRef(null)
  const room = useRef(Infinity)
  // How long the app takes to say each reply, in seconds.
  const lengths = useRef(new Map())
  // The scene being ridden: what a recording or an answer that comes late
  // belongs to. It is the key its result is sent under.
  const scene = useRef(null)

  const turns = script?.turns
  const turn = turns?.[at]
  const inTalk = phase === 'them' || phase === 'me' || phase === 'again'
  // Put away in the middle of it, the talk is what waits, not the ticket.
  const waiting = phase === 'ready' && lines.length > 0

  // ── The scene ──
  useEffect(() => {
    live.current = true
    apiJson(`/api/conversation/scenario/${id}?lang=${lang}`, session)
      .then(body => {
        if (!live.current) return
        setScript(lang === 'fr' ? welded(body) : body)
        setPhase('ready')
      })
      .catch(err => {
        if (!live.current) return
        if (err?.status === 404) navigate(BASE, { replace: true })
        else setPhase('error')
      })
    return () => {
      live.current = false
      stopSpeaking()
      stopRecording()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a run is one scene's in one language (ConversationRun keys it on both)
  }, [fetches])

  // ── Begun, or taken up again where it was put away ──
  // Refused the microphone, the run stays where it is and says so: the
  // next tap begins without.
  async function begin(anew) {
    if (opening) return
    setJustAsked(false)
    stopRecording()
    stopSpeaking()
    if (anew) {
      scene.current = resultKey()
      setAt(0)
      setLines([])
      setHeard([])
      setRecordings({})
      setRows(null)
      setMarks([])
      setMission(false)
    }
    if (mic === 'on' && !recorder.current && !await turnOn()) { setPhase('ready'); return }
    if (anew) startTally(`conversation:${id}:speak`)
    setSaying(null)
    setStands(null)
    setPhase('them')
  }
  const start = () => { playUi('click-mode-selection'); begin(true) }

  const light = key => { said.current += 1; setSaying({ key, n: said.current }) }
  const put = line => setLines(list => (
    list.some(l => l.key === line.key) ? list.map(l => (l.key === line.key ? line : l)) : [...list, line]
  ))

  // ── They say it ──
  const skip = useRef(null)
  useEffect(() => {
    if (phase !== 'them') return undefined
    const now = turn ? turn.them : script.close
    const line = { key: `them-${at}`, who: 'them', jp: now.jp, parts: now.parts }
    let over = false
    let wait = null
    const go = () => {
      if (over) return
      over = true
      clearTimeout(wait)
      setSaying(null)
      if (turn) myTurn()
      else finish()
    }
    skip.current = () => { stopSpeaking(); go() }
    const say = async () => {
      const clip = isMuted() ? null : await lineClip(now.jp, 'them')
      if (over) return
      if (clip) {
        const { take } = takeOf(clip.getChannelData(0), clip.sampleRate)
        put({ ...line, seconds: clip.duration, bars: barsOf(take.map(s => s.level), clip.duration) })
        light(line.key)
        setStands(clip.duration * 1000)
        const heardIt = await speakLine(now.jp, 'them')
        if (over) return
        if (heardIt) { wait = setTimeout(go, GAP_MS); return }
        setSaying(null)
      }
      // Not to be heard: written, said by the device where it can, and
      // given the time it takes to read.
      put(line)
      speakSentence(now.jp)
      const ms = standsFor(now.jp, null)
      setStands(ms)
      wait = setTimeout(go, ms)
    }
    say()
    // What comes next, while this is being said: how long the reply is,
    // and their answer to it.
    if (turn && !lengths.current.has(at)) {
      lineClip(turn.me.jp, 'me').then(clip => { if (clip) lengths.current.set(at, clip.duration) })
      const after = turns[at + 1]?.them ?? script.close
      if (after) lineClip(after.jp, 'them')
    }
    return () => {
      over = true
      clearTimeout(wait)
      skip.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one line's worth: what it calls writes state and reads none
  }, [phase, at, script])

  const secondsOf = i => lengths.current.get(i) ?? readingTime(turns[i].me.jp)
  function myTurn() {
    setStands(turnMs(secondsOf(at)))
    setPhase('me')
  }

  // ── The learner says it ──
  const ending = useRef(null)
  useEffect(() => {
    if (phase !== 'me') return undefined
    const ear = recorder.current
    const mine = scene.current
    const seconds = secondsOf(at)
    const longest = turnMs(seconds)
    const began = performance.now()
    let over = false
    ear?.start()
    const end = () => {
      if (over) return
      over = true
      clearTimeout(clock)
      clearInterval(listening)
      const take = ear?.take() ?? []
      const voice = ear ? voiceOf(take, room.current) : null
      room.current = Math.min(room.current, roomLevel(take) ?? Infinity)
      const last = at + 1 === turns.length
      // The microphone goes with the last reply: what is left of the scene
      // is only to be heard.
      ear?.stop().then(blob => {
        if (last) letGo()
        if (blob && voice && live.current && mine === scene.current) setRecordings(kept => ({ ...kept, [at]: blob }))
      })
      // Without the microphone the learner is taken at their word.
      const spoke = !ear || Boolean(voice)
      countReview({ quality: spoke ? 4 : 1 })
      if (voice) put({ key: `me-${at}`, who: 'me', turn: at, ...voice })
      else if (!ear) put({ key: `me-${at}`, who: 'me', turn: at, said: turn.me.translation })
      const all = [...heard, spoke]
      setHeard(all)
      if (last) keep(all)
      if (last && !script.close) { finish(); return }
      setAt(at + 1)
      setPhase('them')
    }
    // With no ear only the clock ends it, or a tap. With one, a silence;
    // and past the clock, a learner in the middle of a word is heard out.
    const clock = ear ? null : setTimeout(end, longest)
    const listening = ear && setInterval(() => {
      const take = ear.take()
      if (isOver(quietAfter(take, room.current), seconds)) { end(); return }
      const late = performance.now() - began - longest
      if (late >= GRACE_MS || (late >= 0 && !stillSpeaking(take, room.current))) end()
    }, 100)
    ending.current = end
    return () => {
      // Left in the middle, the take is dropped: nothing is recorded while
      // the app speaks.
      if (!over) ear?.stop()
      over = true
      clearTimeout(clock)
      clearInterval(listening)
      ending.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one turn's worth: `heard` is the turns before it, and what it calls writes state
  }, [phase, at, script])

  // ── A line heard again ──
  // Asked for in the learner's turn, the turn begins anew after it; over
  // another line of theirs, that line does.
  const [replayed, setReplayed] = useState(null)
  function hearAgain(line) {
    stopSpeaking()
    stopRecording()
    const back = phase === 'again' ? replayed.back : phase === 'them' && line.key !== `them-${at}` ? 'them' : 'me'
    setReplayed({ line, back })
    light(line.key)
    setStands(line.seconds * 1000)
    setPhase('again')
  }
  useEffect(() => {
    if (phase !== 'again') return undefined
    let over = false
    let wait = null
    const go = () => {
      if (over) return
      over = true
      clearTimeout(wait)
      setSaying(null)
      if (replayed.back === 'them') setPhase('them')
      else if (turn) myTurn()
      else finish()
    }
    skip.current = () => { stopSpeaking(); stopRecording(); go() }
    const after = ms => () => { if (!over) wait = setTimeout(go, ms) }
    const { line } = replayed
    if (line.who === 'them') speakLine(line.jp, 'them').then(after(GAP_MS))
    else playRecording(recordings[line.turn]).then(after(line.seconds * 1000 + GAP_MS))
    return () => {
      over = true
      clearTimeout(wait)
      skip.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one replay's worth
  }, [phase, replayed])

  // ── The scene, kept ──
  // As the last reply is said, so a learner who leaves on the other
  // person's last word has their scene all the same.
  function keep(all) {
    const mine = scene.current
    setRows(null)
    postResult('/api/conversation/spoken', session, { scenario: id, heard: all }, mine).then(({ saved, data }) => {
      if (!live.current) return
      if (saved) pay(data, 4)
      if (mine !== scene.current) return
      setRows(saved && data?.rows ? data.rows : false)
      setMarks(all.map(() => null))
    })
  }
  function finish() {
    stopSpeaking()
    setSaying(null)
    setPhase('over')
  }
  function mark(i, correct) {
    const before = marks[i]
    const write = value => setMarks(list => list.map((m, k) => (k === i ? value : m)))
    write(correct)
    apiJson('/api/conversation/mark', session, { method: 'POST', body: JSON.stringify({ row: rows[i], correct }) })
      .catch(() => { if (live.current) write(before) })
  }

  // ── Put away in the middle ──
  useWakeLock(inTalk)
  useEffect(() => {
    const onHide = () => {
      if (!document.hidden) return
      stopSpeaking()
      stopRecording()
      if (!inTalk) return
      letGo()
      setSaying(null)
      // Past the last reply there is nothing left to say.
      setPhase(at >= turns.length ? 'over' : 'ready')
    }
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
  }, [inTalk, at, turns, letGo])

  // The newest line in view, before it is painted.
  useLayoutEffect(() => {
    const newest = talk.current?.lastElementChild
    if (newest) followTalk(talk.current.parentElement, newest)
  }, [lines.length, phase])

  // On the desk the ring takes Space, or Enter, all through the talk.
  useEffect(() => {
    if (desk && (inTalk || waiting)) ring.current?.focus({ preventScroll: true })
  }, [desk, inTalk, waiting, phase])

  const loudness = useCallback(() => recorder.current?.level() ?? 0, [recorder])
  const sayReply = async ({ jp }) => {
    if (!await speakLine(jp, 'me') && live.current && !await lineClip(jp, 'me')) speakSentence(jp)
  }
  const leave = () => navigate(stationPath(script?.level, 'speak'))

  const asking = phase === 'ready' && mic == null && !lines.length
  const speaking = phase === 'them' || phase === 'again'
  let body
  if (phase === 'loading') body = <Loading />
  else if (phase === 'error') {
    body = (
      <Empty tone="error" message={t.cvsFetchError} action={{ label: t.retry, onClick: () => { setPhase('loading'); setFetches(n => n + 1) } }} />
    )
  } else if (asking) body = <MicAsk asked={asked} onAnswer={() => setJustAsked(true)} />
  else if (phase === 'ready' && !waiting) {
    body = (
      <>
        <div className="kaiwa-stand kaiwa-stand--speak">
          <Ticket script={script} t={t} />
          {muted && (
            <button type="button" className="btn-secondary spk-mic-on" onClick={toggleMute}>
              <SpeakerOffIcon size={18} /> {t.shadowUnmute}
            </button>
          )}
          <MicSwitch asked={asked} canSwitch={!justAsked} />
        </div>
        <RunFoot>
          <button type="button" className="btn-primary" disabled={opening} onClick={start} aria-keyshortcuts={desk ? 'Enter' : undefined}>
            {t.cvsStart}
            <KeyCap>{t.keyEnter}</KeyCap>
          </button>
          <EnterKey onEnter={start} />
        </RunFoot>
      </>
    )
  } else if (phase === 'over') {
    const mine = turns.map((_, i) => recordings[i] ?? null)
    const note = heard.every(h => !h) ? t.speakingSilent : null
    body = (
      <>
        <SetReview
          sentences={turns.map((own, i) => ({ id: i, jp: own.me.jp, translation: own.me.translation, translation_lang: lang }))}
          recordings={mine}
          marks={marks}
          onMark={mark}
          canMark={Boolean(rows)}
          note={note}
          compare={mine.some(Boolean) ? t.cvsCompare : t.cvsCompareAlone}
          say={sayReply}
        />
        <RunFoot>
          {rows === false && (
            <p className="spk-note" role="alert">
              {t.cvsNotSaved} <button type="button" className="spk-retry" onClick={() => keep(heard)}>{t.retry}</button>
            </p>
          )}
          <div className="spk-dock">
            <button type="button" className="btn-secondary spk-go" disabled={opening} onClick={start}>{t.cvsAgain}</button>
            <button type="button" className="btn-primary spk-go" onClick={leave} aria-keyshortcuts={desk ? 'Enter' : undefined}>
              {t.cvsOther}
              <KeyCap>{t.keyEnter}</KeyCap>
            </button>
          </div>
          <EnterKey onEnter={leave} />
        </RunFoot>
      </>
    )
  } else {
    const theirs = phase === 'them' || replayed?.line.who === 'them'
    const cue = phase === 'ready' ? t.speakingResume
      : phase === 'me' ? t.shadowTurn
      : theirs ? script.them : t.speakingYou
    const ask = (turn ?? turns.at(-1)).me.translation
    const long = ask.length > LONG
    body = (
      <>
        <PromptCard page prose className="kaiwa-card">
          <ol className="kaiwa-talk" ref={talk}>
            {lines.map(line => (
              <VoiceLine
                key={line.key}
                line={line}
                name={line.who === 'me' ? t.tourMe : script.them}
                saying={saying?.key === line.key ? saying.n : 0}
                // The learner's own comes a moment after their bubble.
                disabled={waiting || (line.who === 'me' && !recordings[line.turn])}
                onPlay={() => hearAgain(line)}
              />
            ))}
          </ol>
        </PromptCard>
        <div className="kaiwa-turn">
          {/* What to say, in the learner's turn. Its place is kept in the
              other person's, so the talk stands still over it. */}
          {(phase === 'me' || !long) && (
            <p className={`kaiwa-ask kaiwa-ask--say${long ? ' kaiwa-ask--long' : ''}`} style={phase === 'me' ? undefined : { visibility: 'hidden' }}>
              <span className="cap">{t.cvsSay}</span>
              <span className="kaiwa-ask__line" lang={lang}>{ask}</span>
            </p>
          )}
          {waiting && <MicSwitch asked={asked} canSwitch={false} />}
          <div className="spk-foot spk-foot--talk">
            <p className="spk-cue" role="status">{cue}</p>
            <Dial
              ref={ring}
              label={phase === 'ready' ? t.speakingStart : phase === 'me' ? t.speakingDone : turn ? t.shadowSkip : t.cvsFinish}
              onClick={phase === 'ready' ? () => begin(false) : phase === 'me' ? () => ending.current?.() : () => skip.current?.()}
              disabled={opening}
              ms={phase === 'ready' ? null : stands}
              beat={`${phase}-${at}-${saying?.n ?? stands}`}
              saying={speaking}
            >
              {phase === 'ready' && <PlayIcon size={34} />}
              {speaking && <SpeakerIcon size={34} />}
              {phase === 'me' && (!hearing ? <CheckIcon size={34} /> : reduced ? <MicIcon size={40} /> : <LiveBars level={loudness} />)}
            </Dial>
            <KeyCap>{t.keySpace}</KeyCap>
          </div>
        </div>
      </>
    )
  }

  const under = inTalk || waiting
  return (
    <StudyStage
      color={COLOR}
      className={`stage--sentence stage--kaiwa ${under ? 'stage--talk stage--saytalk' : 'stage--speaking'}`}
      onLeave={leave}
      leaveLabel={t.cvsLeave}
      where={script?.title ?? t.conversationTitle}
      sub={script ? `${script.level} · ${t.cvsModes.speak}` : t.cvsModes.speak}
      // The route is the phone's; on the desk the head counts the replies.
      meter={under
        ? (
          <div className="kaiwa-head">
            <Route script={script} marks={heard.map(() => null)} t={t} />
            <Stub steps={script.steps} open={mission} onToggle={() => setMission(o => !o)} t={t} />
          </div>
        )
        : null}
      pass={false}
      toast={fare.toast}
      onToastDone={fare.toastDone}
      records
      trip={turns ? { done: heard.length, of: turns.length, marked: false } : null}
      recordsLabel={t.cvsRepliesRated}
      side={under || phase === 'over'
        ? <DeskPane label={t.cvsGoal} className="desk-pane--kaiwa"><Ticket script={script} t={t} /></DeskPane>
        : phase === 'error' ? null : undefined}
      sideLabel={t.cvsGoal}
    >
      {body}
    </StudyStage>
  )
}
