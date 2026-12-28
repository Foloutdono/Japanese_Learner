import { useEffect, useRef } from 'react'

// ── The ring (plan 369) ──
// The clock a sentence is said against, and the button that ends it: the
// arc empties over the round's seconds, and what stands inside says what
// the phone is doing (hearing the learner, or saying the sentence). One
// element for the run's every beat, so the finger and the focus never
// have to look for it.
//
// The arc is drawn by CSS alone (`spk-drain`, a dash's offset over
// --spk-ms); the clock itself is the run's own timer. Under reduced
// motion it steps down a second at a time (index.css).

export function DialRing({ ms = null, left = 1, beat }) {
  return (
    <svg className="spk-dial__ring" viewBox="0 0 176 176" aria-hidden="true">
      <circle className="spk-dial__track" cx="88" cy="88" r="84" />
      {ms != null ? (
        <circle key={beat} className="spk-dial__arc spk-dial__arc--runs" cx="88" cy="88" r="84" pathLength="100" style={{ '--spk-ms': `${ms}ms`, '--spk-steps': Math.max(1, Math.round(ms / 1000)) }} />
      ) : (
        <circle className="spk-dial__arc" cx="88" cy="88" r="84" pathLength="100" style={{ strokeDashoffset: 100 - left * 100 }} />
      )}
    </svg>
  )
}

export function Dial({ label, onClick, ms, left, beat, disabled = false, saying = false, ref, children }) {
  return (
    <button
      type="button"
      ref={ref}
      className={saying ? 'spk-dial spk-dial--saying' : 'spk-dial'}
      aria-label={label}
      aria-disabled={disabled || undefined}
      onClick={disabled ? undefined : onClick}
    >
      <DialRing ms={ms} left={left} beat={beat} />
      <span className="spk-dial__in">{children}</span>
    </button>
  )
}

// The bars of a voice, the same every time: what the station's page draws
// in the ring, where there is no voice to draw.
const VOICE = [18, 30, 52, 74, 46, 88, 62, 96, 70, 54, 84, 40, 66, 48, 28, 36, 16]

export function DrawnBars() {
  return (
    <span className="spk-bars" aria-hidden="true">
      {VOICE.map((h, i) => <i key={i} style={{ transform: `scaleY(${h / 100})` }} />)}
    </span>
  )
}

/** The ring as a station shows it: a picture, not a button. */
export function DrawnDial() {
  return (
    <span className="spk-dial spk-dial--drawn">
      <DialRing left={0.62} />
      <span className="spk-dial__in"><DrawnBars /></span>
    </span>
  )
}

const BARS = VOICE.length
const EVERY_MS = 60
const RESTING = 0.08

/**
 * The learner's voice as it is heard: the last second of it, the newest
 * at the right. `level()` is the recorder's, 0 to 1. Written straight to
 * the bars' transforms: sixty renders a second would be the run's.
 */
export function LiveBars({ level }) {
  const row = useRef(null)
  useEffect(() => {
    const bars = [...row.current.children]
    const heard = Array(BARS).fill(RESTING)
    // As loud as this learner has been so far, so a soft voice fills the
    // ring as a loud one does.
    let loudest = 0.05
    let last = 0
    let frame = requestAnimationFrame(function draw(now) {
      frame = requestAnimationFrame(draw)
      if (now - last < EVERY_MS) return
      last = now
      const v = level()
      loudest = Math.max(loudest, v)
      heard.push(Math.max(RESTING, Math.sqrt(v / loudest)))
      heard.shift()
      bars.forEach((bar, i) => { bar.style.transform = `scaleY(${heard[i].toFixed(3)})` })
    })
    return () => cancelAnimationFrame(frame)
  }, [level])
  return (
    <span className="spk-bars" ref={row} aria-hidden="true">
      {Array.from({ length: BARS }, (_, i) => <i key={i} style={{ transform: `scaleY(${RESTING})` }} />)}
    </span>
  )
}
