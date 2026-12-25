import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useReducedMotion } from '../dayclear/useReducedMotion'
import { dreamArt } from '../../skin/art'
import { CLOUDS, LAKE } from './print/dreamLake'
import { APART, FLOOR, GLARE, TURN, arm, beam, carAt, cast, face, lampAt, run, shade, side, units, wheels } from './print/dreamTrain'
import { loadLake } from './print/loadLake'
import BOXES from './print/lake.json'

// ── 夢の湖 — Dream lake, alive (plan 360) ────────────────────────
// The place in the parts it was rendered in (scripts/dream-lake), one
// over the other, each moved by the compositor alone, so nothing here
// asks the main thread for a frame: the air; the stars, in three hands
// that breathe by turns, and one that falls now and then; the clouds
// crossing behind Fuji, a few moments of the same vapour, each growing in
// over the one that thins out under it; the far shore, its windows and the mist
// along it; the train, coming down the viaduct in the picture's own perspective
// (print/dreamTrain.js), its wheels turning, what it lights going with it,
// and what the water gives back of it; the viaduct, the platform and the
// lake before it, whose waves are moments of one water as the clouds are.
// Under reduced motion it is the still picture: the train where the canvas
// drew it, the rest at rest.

function useLake(look, device, later) {
  const held = later === false ? null : loadLake(look, device, later === 'later')
  const [, came] = useState(0)
  // As it was drawn, not as it is by the time this listens: the last picture
  // may land between the two, and nobody would be told.
  const up = Boolean(held?.done)
  useEffect(() => {
    if (!held || up) return undefined
    let live = true
    held.all.then(() => { if (live) came(c => c + 1) })
    return () => { live = false }
  }, [held, up])
  return up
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
// A moment of the clouds grows in while the one before it holds, holds while
// the next grows in, and thins away as the one after does: one of them is
// always whole, so no sky comes through their hearts, and it is their edges
// that fray. All at one pace, or they would be seen to breathe. It rises a
// little all the while, as what it is made of does.
const PUFF = 7000
const puff = i => {
  const rise = [[0, 0, 2.4], [1, 1, 0.8], [2, 1, -0.8], [3, 0, -2.4], [CLOUDS, 0, -2.4]]
  return [rise.map(([at, opacity, y]) => ({ offset: at / CLOUDS, opacity, transform: `translateY(${y}%)` })), { duration: CLOUDS * PUFF, delay: (i - 1) * PUFF }]
}
// The gulls: how far behind the first each is and how low (in the frame's
// units), its size, and its own beat. A few strokes, then it glides.
const GULLS = [[0, 14, 17, 5200], [26, 2, 14, 6100], [40, 24, 12.5, 4700], [71, 9, 10, 5600], [98, 27, 11, 6700]]
const beat = duration => {
  const at = [[0, 1, 0], [0.05, -0.55, -5], [0.1, 1, 0], [0.15, -0.55, -5], [0.2, 1, -2], [0.25, -0.5, -7], [0.31, 0.8, -4], [0.62, 0.62, 14], [0.94, 0.7, 6], [1, 1, 0]]
  return [at.map(([offset, y, up]) => ({ offset, transform: `translateY(${up}%) scaleY(${y})`, easing: 'ease-in-out' })), { duration }]
}
const LOOPS = {
  'star--1': breath(0.25, 2900, -2000),
  'star--2': breath(0.25, 4700, -4000),
  'town--0': breath(0.45, 3100),
  'town--1': breath(0.45, 4300, -1700),
  'town--2': breath(0.45, 1900, -800),
  // The lamp's halo swells and sinks, and flickers once on the way.
  lamp: [[[0, 0.5], [0.38, 1], [0.41, 0.7], [0.44, 1], [0.7, 0.8], [1, 0.5]].map(([offset, opacity]) => ({ offset, opacity })), { duration: 5200, easing: 'linear' }],
  // One star falls: a second of every nineteen.
  falling: [[[0, 0, 0], [0.006, 1, -36], [0.04, 0, -240], [1, 0, -240]].map(([offset, opacity, x]) => ({ offset, opacity, transform: `rotate(152deg) translateX(${x}%)` })), { duration: 19000, delay: 3000 }],
  // The gulls take half a minute to go by, and are gone as long.
  gulls: [[[0, 0, -36, 40], [0.01, 1, -34, 36], [0.12, 1, -2, 4], [0.25, 1, 34, 20], [0.38, 1, 70, -14], [0.52, 1, 108, -62], [0.53, 0, 110, -64], [1, 0, 110, -64]].map(([offset, opacity, x, y]) => ({ offset, opacity, transform: `translate(${x}%, ${y}%)` })), { duration: 58000, delay: 2500 }],
  mist: [[{ transform: 'translateX(calc(-1 * var(--lake-loop)))' }, { transform: 'translateX(0px)' }], { duration: 160000 }],
  clouds: [[{ transform: 'scale(var(--lake-soft)) translateX(calc(-1 * var(--lake-loop)))' }, { transform: 'scale(var(--lake-soft)) translateX(0px)' }], { duration: 280000 }],
}

// The train, seen through a window on the frame (`box`, in its shares): the
// eye is the frame's wherever the window is. There are four of it: the train
// itself; what the water gives back (`wet`), its light alone, drawn out long
// by the ripples; what the desk's tiles do (`tiled`), polished, its own
// pictures; and what its windows throw on all it goes by (`cast`), seen
// through a mask of how much of that each place takes.
const MIRROR = { wet: 0, tiled: FLOOR }

function Line({ as = 'train', time, device, box: [, top, , tall] = [0, 0, 1, 1], moving, style }) {
  const { h, hz, line: { depth, k: near, from, to, cars, rest, drawn, opens } } = LAKE[device]
  // Any size is the same train to the eye; one that is out of focus is laid
  // out small.
  const whole = as === 'train', k = whole ? near : near / 3, mirrored = MIRROR[as] ?? null
  const lit = time === 'night' && (whole || as === 'wet')
  const line = useRef(null)
  const trip = useMemo(() => ({ from, to, cars, rest }), [from, to, cars, rest])
  const art = name => `url('${dreamArt(`car-${name}`)}')`
  const mine = name => art(`${name}-${time}`)
  const nose = face(k), reach = arm(k), rolls = wheels(k), throws = cast(k), ahead = beam(k), under = shade(k), glare = GLARE * k
  const flat = (w, image, more) => ({ width: units(w.width), height: units(w.height), transform: w.transform, backgroundImage: image, ...more })

  useLayoutEffect(() => {
    if (!moving || !line.current.animate) return undefined
    const start = (el, round) => {
      const a = el.animate(round.frames, { duration: round.round, iterations: Infinity })
      // The lead is `opens` metres up the line when the lake first opens.
      const ago = performance.now() - began + round.when(opens) - Number(el.dataset.car) * round.behind
      a.currentTime = ((ago % round.round) + round.round) % round.round
      return a
    }
    const all = sel => [...line.current.querySelectorAll(sel)]
    const round = run(trip, s => ({ transform: carAt(s, k, depth, mirrored) }))
    const going = [
      ...all('.tpr-lake__car').map(el => start(el, round)),
      ...all('.tpr-lake__glare').map(el => start(el, run(trip, s => lampAt(s, Number(el.dataset.hand), k, depth, mirrored)))),
      ...all('.tpr-lake__wheel').map(el => {
        const { at } = wheels(k)[Number(el.dataset.axle)]
        return el.animate([{ transform: at(0) }, { transform: at(-360) }], { duration: TURN, iterations: Infinity })
      }),
    ]
    return () => going.forEach(a => a.cancel())
  }, [trip, k, depth, mirrored, opens, moving])

  // The eye is the line's own corner. Each car stands in a space of its own,
  // the far ones drawn first: put in one, the browser sorts them by cutting
  // each along the others' planes, and Chromium lost the tail of a car whose
  // nose had left the frame.
  return (
    <span className={`tpr-lake__seen tpr-lake__${as}`} style={{ top: `${top * 100}%`, height: `${tall * 100}%`, ...style }}>
      <span className="tpr-lake__line" ref={line} style={{ top: units((hz - top) * h), perspective: units(depth) }}>
        {lit && whole && (
          <span className="tpr-lake__car" data-car={0} style={{ transform: carAt(drawn, k, depth) }}><i style={flat(ahead, art('beam'))} /></span>
        )}
        {Array.from({ length: cars }, (_, i) => cars - 1 - i).map(i => {
          const w = side(k, { from: i ? 0.0357 : 0, last: i === cars - 1, wet: as === 'wet' })
          return (
            <span key={i} className="tpr-lake__car" data-car={i} style={{ transform: carAt(drawn + i * APART, k, depth, mirrored) }}>
              {whole && <i style={flat(under, art('shade'))} />}
              {whole && rolls.map((r, j) => <i key={j} className="tpr-lake__wheel" data-axle={j} style={flat({ width: r.size, height: r.size, transform: r.at(0) }, mine('wheel'))} />)}
              {as === 'cast' ? <i style={flat(throws, art('cast'))} /> : (
                <i className="tpr-lake__side" style={flat(w, mine(as === 'wet' ? 'wet' : i ? 'side' : 'head'), { backgroundSize: w.size, backgroundPosition: '0 100%' })} />
              )}
              {/* Two of the cars take the current off the wire. */}
              {(i === 1 || i === 4) && whole && <i style={flat(reach, mine('arm'))} />}
              {i === 0 && (whole || as === 'tiled') && nose.cells.map((c, j) => (
                <i key={j} style={flat(c, mine('face'), { backgroundSize: nose.size, backgroundPosition: `${units(c.x)} ${units(c.y)}` })} />
              ))}
            </span>
          )
        })}
        {/* Its lamps, which look at us as they come. */}
        {lit && [-1, 1].map(hand => (
          <span key={hand} className="tpr-lake__glare" data-car={0} data-hand={hand} style={lampAt(drawn, hand, k, depth, mirrored)}>
            <i style={{ width: units(glare), height: units(glare), left: units(-glare / 2), top: units(-glare / 2), backgroundImage: art('glare') }} />
          </span>
        ))}
      </span>
    </span>
  )
}

// The ribbons behind every page rest while a lake hides them
// (chrome/DreamFlow.jsx): said on <html>, by as many lakes as are up.
let lakes = 0
function useLakeUp(up) {
  useLayoutEffect(() => {
    if (!up) return undefined
    const root = document.documentElement
    root.toggleAttribute('data-lake', ++lakes > 0)
    return () => { root.toggleAttribute('data-lake', --lakes > 0) }
  }, [up])
}

export function DreamLake({ look, device, train = true }) {
  const { w, h, name: frame, hz, line, lamp, soft } = LAKE[device]
  const night = look === 'dream-night'
  const time = night ? 'night' : 'day'
  const name = `lake-${time}${frame}`
  const ready = useLake(look, device)
  const moving = !useReducedMotion()
  const moments = useLake(look, device, ready && moving && 'later')
  useLakeUp(ready)
  // The clouds' strip in the frame (sky.cpp's `bank`): a unit of it, and how
  // long the clouds have been coming, kept as the train's round is.
  // They are laid out small and drawn up (`soft`): vapour has no edge to lose.
  const u = line.depth / 220 / soft
  const lake = useRef(null)
  useLayoutEffect(() => {
    if (!moving || !lake.current.animate) return undefined
    const going = Object.entries(LOOPS).flatMap(([part, [frames, timing]]) => (
      [...lake.current.querySelectorAll(`.tpr-lake__${part}`)].map(el => {
        const a = el.animate(frames, { iterations: Infinity, ...timing })
        if (part === 'clouds') a.currentTime = performance.now() - began
        return a
      })))
    going.push(...[...lake.current.querySelectorAll('.tpr-lake__gull')].map((el, i) => {
      const [frames, timing] = beat(GULLS[i][3])
      return el.animate(frames, { iterations: Infinity, delay: i * -1300, ...timing })
    }))
    return () => going.forEach(a => a.cancel())
  }, [moving, time, device])
  useLayoutEffect(() => {
    if (!moments || !lake.current.animate) return undefined
    const going = [['cloud', puff], ['wave', i => wave(i + 1)]].flatMap(([part, moment]) => (
      [...lake.current.querySelectorAll(`.tpr-lake__${part}`)].map((el, i) => {
        const [frames, timing] = moment(i)
        return el.animate(frames, { iterations: Infinity, ...timing })
      })))
    return () => going.forEach(a => a.cancel())
  }, [moments, time, device])
  return (
    <div ref={lake} className={`tpr-lake${ready ? ' tpr-lake--in' : ''}`} style={{ '--lake-w': w, '--lake-h': h }} data-time={time}>
      <Part name={name} id="air" className="tpr-lake__air" />
      {night && [0, 1, 2].map(i => <Part key={i} name={name} id={`star${i}`} className={`tpr-lake__star tpr-lake__star--${i}`} />)}
      {night && <span className="tpr-lake__falling" />}
      <span
        className="tpr-lake__clouds"
        style={{ '--lake-soft': soft, '--lake-loop': units(640 * u), '--lake-from': units(w / 2 / soft - 290 * u), top: units(hz * h - 120 * u * soft), height: units(120 * u) }}
      >
        {Array.from({ length: moments ? CLOUDS : 1 }, (_, i) => <i key={i} className="tpr-lake__cloud" style={{ backgroundImage: `url('${dreamArt(`clouds${i}-${time}`)}')` }} />)}
      </span>
      <Part name={name} id="far" />
      {night && [0, 1, 2].map(i => <Part key={i} name={name} id={`town${i}`} className={`tpr-lake__town tpr-lake__town--${i}`} />)}
      <span className="tpr-lake__mist" style={{ '--lake-loop': units(1.6 * w), top: units(hz * h - 0.062 * line.depth), height: units(0.082 * line.depth), backgroundImage: `url('${dreamArt(`mist-${time}`)}')` }} />
      {!night && moving && (
        <span className="tpr-lake__gulls" style={{ top: `${(hz - 0.17) * 100}%` }}>
          {GULLS.map(([back, down, size], i) => (
            <svg key={i} className="tpr-lake__gull" viewBox="0 0 32 14" focusable="false" aria-hidden="true" style={{ '--gull': size * (device === 'desk' ? 1.7 : 1), right: units(back * (device === 'desk' ? 1.7 : 1)), top: units(down * (device === 'desk' ? 1.7 : 1)) }}>
              <path d="M0 3.4C8 .6 13 2.6 16 7.4 19 2.6 24 .6 32 3.4 25 3.4 20.6 5.4 18.2 9.3 17.4 10.6 14.6 10.6 13.8 9.3 11.4 5.4 7 3.4 0 3.4Z" fill="#fff" />
              <path d="M6 3.2C11 4 13 6.4 14.6 8.9 15.2 9.8 16.8 9.8 17.4 8.9 19 6.4 21 4 26 3.2 21.6 4.2 20 6.4 18.2 9.3 17.4 10.6 14.6 10.6 13.8 9.3 12 6.4 10.4 4.2 6 3.2Z" fill="#7f9fc6" />
              <path d="M0 3.4 4.4 2.2 3.6 3.3ZM32 3.4 27.6 2.2 28.4 3.3Z" fill="#2d4468" />
            </svg>
          ))}
        </span>
      )}
      {train && <Line time={time} device={device} moving={moving} />}
      <Part name={name} id="near" />
      {moments && [1, 2, 3, 4, 5].map(i => <Part key={i} name={name} id={`wave${i}`} className="tpr-lake__wave" />)}
      {/* Given back by the water, on its ripples; what it lights; and given
          back by the desk's tiles, which are wide enough to hold it. */}
      {train && <Line as="wet" box={BOXES[name].ripple} time={time} device={device} moving={moving} style={{ '--lake-wave': `url('${dreamArt(`${name}-ripple`)}')` }} />}
      {train && night && <Line as="cast" box={BOXES[name].cast} time={time} device={device} moving={moving} style={{ '--lake-cast': `url('${dreamArt(`${name}-cast`)}')` }} />}
      {train && device === 'desk' && <Line as="tiled" box={[0, 0.9, 1, 0.1]} time={time} device={device} moving={moving} />}
      {night && <span className="tpr-lake__lamp" style={{ left: `${lamp[0] * 100}%`, top: `${lamp[1] * 100}%` }} />}
    </div>
  )
}
