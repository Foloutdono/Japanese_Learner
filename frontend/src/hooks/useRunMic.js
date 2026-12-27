import { useCallback, useEffect, useRef, useState } from 'react'
import { canRecord, openRecorder } from '../lib/audio/recorder'
import { countUse } from '../lib/screenTrail'
import { setSpeakingMic, useSpeakingMic } from '../stores/speakingMic'

// ── The microphone, for a run of Speaking (plans 366, 367) ──────────
// One set of manners for every exercise: asked for once on a device, by
// the learner's own tap; opened again by a tap where a set begins; let go
// with the run; and an answer of no is an answer, kept until they change
// their mind (stores/speakingMic). Every exercise works without it.
//
//   mic        'on', 'off', or null for never asked
//   recorder   a ref to the open one (lib/audio/recorder.js), or null
//   hearing    whether one is open, to draw by
//   trouble    why it is not though it was asked for: 'refused', 'missing'
//   turnOn()   resolves to whether it opened
//   goWithout(), letGo()
export function useRunMic() {
  const choice = useSpeakingMic()
  const mic = canRecord() ? choice : 'off'
  const [trouble, setTrouble] = useState(null)
  const [opening, setOpening] = useState(false)
  const [hearing, setHearing] = useState(false)
  const recorder = useRef(null)
  const live = useRef(true)

  const letGo = useCallback(() => {
    recorder.current?.close()
    recorder.current = null
    setHearing(false)
  }, [])

  useEffect(() => {
    live.current = true
    return () => {
      live.current = false
      recorder.current?.close()
      recorder.current = null
    }
  }, [])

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

  return { mic, recorder, hearing, trouble, opening, turnOn, goWithout, letGo }
}
