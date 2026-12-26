import { memo } from 'react'
import { useSkin } from '../../stores/skin'

// ── 光の帯 — the ribbons behind Dream lake's pages (plan 360) ─────
// Two ribbons of light on the style's ground (index.css, body::before),
// going by at their own pace, one each way, so that where they cross never
// comes round the same. Each is a strip two periods long that slides by one
// and is back where it was: drawn once, in lines, then carried by the
// compositor. They run behind the gates and the boarding, and stop where
// they stand on a stage, where a learner is reading a card, behind Today's
// lake and under reduced motion (the sheet's rules, off <html>).
const PERIOD = 1200, TALL = 500, STEPS = 16, LINES = 33
const TAU = 2 * Math.PI

// A line of the ribbon and its slope: a long wave, a shorter one on it, and
// the twist that sets the lines crossing.
function wave({ ph, amp, turn }, t, u) {
  const at = ph + t * 1.5, w = 2 * u + 0.6 + ph + t * 0.4, lean = (t - 0.5) * turn
  return [
    0.5 + amp * (0.62 * Math.sin(u + at) + 0.24 * Math.sin(2 * u - at * 1.7) + lean * Math.sin(w)),
    amp * (0.62 * Math.cos(u + at) + 0.48 * Math.cos(2 * u - at * 1.7) + 2 * lean * Math.cos(w)),
  ]
}

function path(ribbon, t) {
  const du = TAU / STEPS, dx = PERIOD / STEPS
  const point = i => {
    const [y, slope] = wave(ribbon, t, i * du)
    return [i * dx, y * TALL, slope * TALL * du / 3]
  }
  let d = ''
  for (let i = 0; i <= STEPS * 2; i++) {
    const [x, y, s] = point(i)
    // Smooth curves: each piece's first handle is the last one's, turned.
    if (i === 0) d = `M0 ${y.toFixed(1)}`
    else if (i === 1) { const [, y0, s0] = point(0); d += `C${(dx / 3).toFixed(1)} ${(y0 + s0).toFixed(1)} ${(x - dx / 3).toFixed(1)} ${(y - s).toFixed(1)} ${x} ${y.toFixed(1)}` }
    else d += `S${(x - dx / 3).toFixed(1)} ${(y - s).toFixed(1)} ${x} ${y.toFixed(1)}`
  }
  return d
}

function lines(ribbon) {
  return Array.from({ length: LINES }, (_, i) => {
    const t = i / (LINES - 1), at = t * 4, lead = i % 8 === 0
    const a = Math.min(3, Math.floor(at))
    return { d: path(ribbon, t), lead, ink: `color-mix(in srgb, var(--flow-${a + 1}) ${Math.round((at - a) * 100)}%, var(--flow-${a}))` }
  })
}

const RIBBONS = [
  { id: 'near', drawn: lines({ ph: 0, amp: 0.3, turn: 1.3 }) },
  { id: 'far', drawn: lines({ ph: 2.4, amp: 0.26, turn: 1.1 }) },
]

const Ribbon = memo(function Ribbon({ id, drawn }) {
  return (
    <span className={`dream-flow__band dream-flow__band--${id}`}>
      {/* The strip is a box, not the <svg> itself: Chromium moves an <svg> on
          the main thread, and drew the page again at every frame. */}
      <span className="dream-flow__strip">
        <svg viewBox={`0 0 ${PERIOD * 2} ${TALL}`} preserveAspectRatio="none" focusable="false">
          {drawn.map(({ d, lead, ink }, i) => (
            <g key={i} style={{ stroke: ink }}>
              {lead && <path className="dream-flow__glow" d={d} />}
              {lead && <path className="dream-flow__glow dream-flow__glow--near" d={d} />}
              <path className={lead ? 'dream-flow__lead' : 'dream-flow__line'} d={d} />
            </g>
          ))}
        </svg>
      </span>
    </span>
  )
})

export function DreamFlow() {
  if (useSkin() !== 'dream') return null
  return <div className="dream-flow" aria-hidden="true">{RIBBONS.map(r => <Ribbon key={r.id} {...r} />)}</div>
}
