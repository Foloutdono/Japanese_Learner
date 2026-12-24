import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useReducedMotion } from '../dayclear/useReducedMotion'
import { dreamArt } from '../../skin/art'
import { LAKE } from './print/dreamLake'
import { APART, FLOOR, arm, carAt, face, run, side, units } from './print/dreamTrain'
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

// What comes round, by the Web Animations API and not the sheet's: a CSS
// loop fires an event each time it turns, React listens for all of them,
// and the main thread is woken for each (plan 207, print/liftPrint.js).
const breath = (from, duration, delay = 0) => [[{ opacity: from }, { opacity: 1 }], { duration, delay, direction: 'alternate', easing: 'ease-in-out' }]
// A wave comes in over the one before it, holds while the next does, and
// goes under it; the last melts back into the still water.
const WAVE = 700, WAVES = 6
const wave = i => {
  const step = 1 / WAVES, last = i === WAVES - 1
  return [[
    { opacity: 0, offset: 0 }, { opacity: 1, offset: step },
    ...(last ? [{ opacity: 0, offset: 2 * step }] : [{ opacity: 1, offset: 2 * step }, { opacity: 0, offset: 2 * step + 0.001 }]),
    { opacity: 0, offset: 1 },
  ], { duration: WAVES * WAVE, delay: (i - 1) * WAVE }]
}
const LOOPS = {
  'star--1': breath(0.25, 2900, -2000),
  'star--2': breath(0.25, 4700, -4000),
  'town--0': breath(0.45, 3100),
  'town--1': breath(0.45, 4300, -1700),
  'town--2': breath(0.45, 1900, -800),
  'wave--1': wave(1), 'wave--2': wave(2), 'wave--3': wave(3), 'wave--4': wave(4), 'wave--5': wave(5),
  // The lamp's halo swells and sinks, and flickers once on the way.
  lamp: [[[0, 0.5], [0.38, 1], [0.41, 0.7], [0.44, 1], [0.7, 0.8], [1, 0.5]].map(([offset, opacity]) => ({ offset, opacity })), { duration: 5200, easing: 'linear' }],
  // One star falls: a second of every nineteen.
  falling: [[[0, 0, 0], [0.006, 1, -36], [0.04, 0, -240], [1, 0, -240]].map(([offset, opacity, x]) => ({ offset, opacity, transform: `rotate(152deg) translateX(${x}%)` })), { duration: 19000, delay: 3000 }],
  clouds: [[{ transform: 'translateX(calc(-1 * var(--lake-loop)))' }, { transform: 'translateX(0px)' }], { duration: 280000 }],
}

// The train, seen through a window on the frame (`box`, in its shares): the
// eye is the frame's wherever the window is. `mirrored` is the height of
// what gives it back: the tiles, polished, the train's own pictures, and
// the water (`wet`) its light alone, drawn out long by the ripples.
function Line({ time, device, className = '', box: [, top, , tall] = [0, 0, 1, 1], mirrored = null, wet = false, moving, style }) {
  const { h, hz, line: { depth, k: near, from, to, cars, rest, drawn, opens } } = LAKE[device]
  // Any size is the same train to the eye; a mirrored one is out of focus,
  // and is laid out small.
  const k = mirrored == null ? near : near / 3
  const line = useRef(null)
  const round = useMemo(() => run({ from, to, cars, rest, k, depth, mirrored }), [from, to, cars, rest, k, depth, mirrored])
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

  // The eye is the line's own corner. Each car stands in a space of its own,
  // the far ones drawn first: put in one, the browser sorts them by cutting
  // each along the others' planes, and Chromium lost the tail of a car whose
  // nose had left the frame.
  return (
    <span className={`tpr-lake__seen ${className}`} style={{ top: `${top * 100}%`, height: `${tall * 100}%`, ...style }}>
      <span className="tpr-lake__line" ref={line} style={{ top: units((hz - top) * h), perspective: units(depth) }}>
        {Array.from({ length: cars }, (_, i) => cars - 1 - i).map(i => {
          const which = i ? 'side' : 'head'
          const w = side(k, { from: i ? 0.0357 : 0, to: 0.9905, wet })
          return (
            <span key={i} className="tpr-lake__car" data-car={i} style={{ transform: carAt(drawn + i * APART, k, depth, mirrored) }}>
              <i style={{ width: units(w.width), height: units(w.height), transform: w.transform, backgroundImage: art(wet ? 'wet' : which), backgroundSize: w.size, backgroundPosition: '0 100%' }} />
              {/* Two of the cars take the current off the wire. */}
              {(i === 1 || i === 4) && mirrored == null && <i style={{ width: units(reach.width), height: units(reach.height), transform: reach.transform, backgroundImage: art('arm') }} />}
              {i === 0 && !wet && nose.cells.map((c, j) => (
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
  const lake = useRef(null)
  useLayoutEffect(() => {
    if (!moving || !lake.current.animate) return undefined
    const going = Object.entries(LOOPS).flatMap(([part, [frames, timing]]) => (
      [...lake.current.querySelectorAll(`.tpr-lake__${part}`)].map(el => {
        const a = el.animate(frames, { iterations: Infinity, ...timing })
        if (part === 'clouds') a.currentTime = performance.now() - began
        return a
      })))
    return () => going.forEach(a => a.cancel())
  }, [moving, time, device])
  return (
    <div ref={lake} className={`tpr-lake${ready ? ' tpr-lake--in' : ''}`} style={{ '--lake-w': w, '--lake-h': h }} data-time={time}>
      <Part name={name} id="air" className="tpr-lake__air" />
      {night && [0, 1, 2].map(i => <Part key={i} name={name} id={`star${i}`} className={`tpr-lake__star tpr-lake__star--${i}`} />)}
      {night && <span className="tpr-lake__falling" />}
      <span
        className="tpr-lake__clouds"
        style={{ '--lake-loop': units(640 * u), '--lake-from': units(w / 2 - 290 * u), top: units(hz * h - 120 * u), height: units(120 * u), backgroundImage: `url('${dreamArt(`clouds-${time}`)}')` }}
      />
      <Part name={name} id="far" />
      {night && [0, 1, 2].map(i => <Part key={i} name={name} id={`town${i}`} className={`tpr-lake__town tpr-lake__town--${i}`} />)}
      {train && <Line time={time} device={device} moving={moving} />}
      <Part name={name} id="near" />
      {moving && [1, 2, 3, 4, 5].map(i => <Part key={i} name={name} id={`wave${i}`} className={`tpr-lake__wave tpr-lake__wave--${i}`} />)}
      {/* Given back by the water, inside a wave's own outline; and by the
          desk's tiles, which are wide enough to hold it. */}
      {train && <Line className="tpr-lake__wet" box={BOXES[name].wave1} mirrored={0} wet time={time} device={device} moving={moving} style={{ '--lake-wave': `url('${dreamArt(`${name}-wave1`)}')` }} />}
      {train && device === 'desk' && <Line className="tpr-lake__tiled" box={[0, 0.9, 1, 0.1]} mirrored={FLOOR} time={time} device={device} moving={moving} />}
      {night && <span className="tpr-lake__lamp" style={{ left: `${lamp[0] * 100}%`, top: `${lamp[1] * 100}%` }} />}
    </div>
  )
}
