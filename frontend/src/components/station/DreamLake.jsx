import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useReducedMotion } from '../dayclear/useReducedMotion'
import { dreamArt } from '../../skin/art'
import { LAKE } from './print/dreamLake'
import { APART, FLOOR, arm, carAt, face, mirror, run, side, units } from './print/dreamTrain'
import { loadLake } from './print/loadLake'
import BOXES from './print/lake.json'

// ── 夢の湖 — Dream lake, alive (plan 360) ────────────────────────
// The place in the parts it was rendered in (scripts/dream-lake), one
// over the other, each moved by the compositor alone, so nothing here
// asks the main thread for a frame: the air; the stars, in three hands
// that breathe by turns, and one that falls now and then; the clouds
// crossing behind Fuji; the far shore and its windows; the train, coming
// down the viaduct in the picture's own perspective (print/dreamTrain.js),
// and what the water gives back of it; the viaduct, the platform and the
// lake before it, whose waves are a few moments of the same water, melted
// one into the next. Under reduced motion it is the still picture: the
// train where the canvas drew it, the rest at rest.

function useLake(look, device) {
  const held = loadLake(look, device)
  const [, came] = useState(0)
  useEffect(() => {
    if (held.done) return undefined
    let live = true
    held.all.then(() => { if (live) came(c => c + 1) })
    return () => { live = false }
  }, [held])
  return held.done
}

// A part stands where it was cut out of the frame.
function Part({ name, id, className = '' }) {
  const [x, y, w, h] = BOXES[name][id]
  return (
    <img
      className={`tpr-lake__part ${className}`}
      style={{ left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` }}
      src={dreamArt(`${name}-${id}`)}
      alt=""
      decoding="sync"
      draggable="false"
    />
  )
}

// The round every car is on, kept from one visit to the next: Today opened
// again finds the train where it would be.
const began = typeof performance === 'undefined' ? 0 : performance.now()

// The train, seen through a window on the frame (`box`, in its shares): the
// eye is the frame's wherever the window is. `mirrored` is the height of
// what gives it back, the water or the tiles.
function Line({ time, device, className = '', box: [, top, , tall] = [0, 0, 1, 1], mirrored = null, moving, style }) {
  const { h, hz, line: { depth, k: near, from, to, cars, rest, drawn, opens } } = LAKE[device]
  // Any size is the same train to the eye; a mirrored one is out of focus,
  // and is laid out small.
  const k = mirrored == null ? near : near / 3
  const line = useRef(null)
  const round = useMemo(() => run({ from, to, cars, rest, k, depth }), [from, to, cars, rest, k, depth])
  const art = name => `url('${dreamArt(`car-${name}-${time}`)}')`
  const nose = face(k), reach = arm(k)

  useLayoutEffect(() => {
    const els = [...line.current.querySelectorAll('.tpr-lake__car')]
    if (!moving || !els[0].animate) return undefined
    const going = els.map(el => {
      const a = el.animate(round.frames, { duration: round.round, iterations: Infinity })
      // The lead is `opens` metres up the line when the lake first opens.
      const ago = performance.now() - began + round.when(opens) - Number(el.dataset.car) * round.behind
      a.currentTime = ((ago % round.round) + round.round) % round.round
      return a
    })
    return () => going.forEach(a => a.cancel())
  }, [round, opens, moving])

  const eye = units((hz - top) * h)
  return (
    <span className={`tpr-lake__seen ${className}`} style={{ top: `${top * 100}%`, height: `${tall * 100}%`, perspective: units(depth), perspectiveOrigin: `50% ${eye}`, ...style }}>
      <span className="tpr-lake__line" ref={line} style={{ top: eye, transform: mirrored == null ? undefined : mirror(mirrored, k) }}>
        {Array.from({ length: cars }, (_, i) => cars - 1 - i).map(i => {
          const which = i ? 'side' : 'head'
          const w = side(k, { from: i ? 0.0357 : 0, to: 0.9905 })
          return (
            <span key={i} className="tpr-lake__car" data-car={i} style={{ transform: carAt(drawn + i * APART, k, depth) }}>
              <i style={{ width: units(w.width), height: units(w.height), transform: w.transform, backgroundImage: art(mirrored == null ? which : 'wet'), backgroundSize: w.size, backgroundPosition: '0 100%' }} />
              {/* Two of the cars take the current off the wire. */}
              {(i === 1 || i === 4) && mirrored == null && <i style={{ width: units(reach.width), height: units(reach.height), transform: reach.transform, backgroundImage: art('arm') }} />}
              {i === 0 && nose.cells.map((c, j) => (
                <i
                  key={j}
                  style={{
                    width: units(c.width), height: units(c.height), transform: c.transform,
                    backgroundImage: art('face'), backgroundSize: nose.size,
                    backgroundPosition: `${units(c.x)} ${units(c.y)}`,
                  }}
                />
              ))}
            </span>
          )
        })}
      </span>
    </span>
  )
}

// The ribbons behind every page rest while a lake hides them
// (chrome/DreamFlow.jsx): said on <html>, by as many lakes as there are.
let lakes = 0
function useLakeUp() {
  useLayoutEffect(() => {
    const root = document.documentElement
    root.toggleAttribute('data-lake', ++lakes > 0)
    return () => { root.toggleAttribute('data-lake', --lakes > 0) }
  }, [])
}

export function DreamLake({ look, device, train = true }) {
  const { w, h, name: frame, hz, line, lamp } = LAKE[device]
  const night = look === 'dream-night'
  const time = night ? 'night' : 'day'
  const name = `lake-${time}${frame}`
  const ready = useLake(look, device)
  const moving = !useReducedMotion()
  useLakeUp()
  // The clouds' strip in the frame (sky.cpp's `bank`): a unit of it, and how
  // long the clouds have been coming, kept as the train's round is.
  const u = line.depth / 220
  const [since] = useState(() => (began - performance.now()) / 1000)
  return (
    <div className={`tpr-lake${ready ? ' tpr-lake--in' : ''}${moving ? '' : ' tpr-lake--still'}`} style={{ '--lake-w': w, '--lake-h': h }} data-time={time}>
      <Part name={name} id="air" className="tpr-lake__air" />
      {night && [0, 1, 2].map(i => <Part key={i} name={name} id={`star${i}`} className={`tpr-lake__star tpr-lake__star--${i}`} />)}
      {night && <span className="tpr-lake__falling" />}
      <span
        className="tpr-lake__clouds"
        style={{ '--lake-loop': units(640 * u), '--lake-from': units(w / 2 - 290 * u), top: units(hz * h - 120 * u), height: units(120 * u), animationDelay: `${since}s`, backgroundImage: `url('${dreamArt(`clouds-${time}`)}')` }}
      />
      <Part name={name} id="far" />
      {night && [0, 1, 2].map(i => <Part key={i} name={name} id={`town${i}`} className={`tpr-lake__town tpr-lake__town--${i}`} />)}
      {train && <Line time={time} device={device} moving={moving} />}
      <Part name={name} id="near" />
      {moving && [1, 2, 3, 4, 5].map(i => <Part key={i} name={name} id={`wave${i}`} className={`tpr-lake__wave tpr-lake__wave--${i}`} />)}
      {/* Given back by the water, inside a wave's own outline; and by the
          desk's tiles, which are wide enough to hold it. */}
      {train && <Line className="tpr-lake__wet" box={BOXES[name].wave1} mirrored={0} time={time} device={device} moving={moving} style={{ '--lake-wave': `url('${dreamArt(`${name}-wave1`)}')` }} />}
      {train && device === 'desk' && <Line className="tpr-lake__tiled" box={[0, 0.9, 1, 0.1]} mirrored={FLOOR} time={time} device={device} moving={moving} />}
      {night && <span className="tpr-lake__lamp" style={{ left: `${lamp[0] * 100}%`, top: `${lamp[1] * 100}%` }} />}
    </div>
  )
}
