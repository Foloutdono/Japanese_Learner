import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useReducedMotion } from '../dayclear/useReducedMotion'
import { dreamArt } from '../../skin/art'
import { CLOUDS, LAKE, carPicture, glints, looksUp, mills } from './print/dreamLake'
import { APART, FLOOR, GLARE, WINDOWS, aside, cabin, carAt, ceiling, insideAt, laidAt, lampAt, meltRun, noseCell, noseOn, noseRun, noseStill, run, size, stretch, tiles, units, within } from './print/dreamTrain'
import { loadLake } from './print/loadLake'
import BOXES from './print/lake.json'

// ── 夢の湖 — Dream lake, alive (plan 360) ────────────────────────
// The place in the parts it was rendered in (scripts/dream-lake), one
// over the other, each moved by the compositor alone, so nothing here
// asks the main thread for a frame: the air; the stars, whose brightest
// breathe by turns, and one that falls now and then; the clouds
// crossing behind Fuji as slowly as clouds do, a few moments of the same
// vapour, each growing in over the one that thins out under it; the far
// shore, its windows, its mills and the mist along it, the lake and the beam over it;
// the train, coming down the line in the picture's own perspective
// (print/dreamTrain.js), its people behind their glass, what it lights going
// with it, and what the water gives back of it; and the platform before it.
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

// A picture alone on its layer, laid out with no more points than its file has,
// is kept by the browser at the file's own size, however near it comes. Any
// other layer is drawn again as large as it is ever seen: a car by its glass
// was twenty megabytes, and a phone ran out of textures as the train came. So
// a picture here has no background, mask, border or radius, and is laid out
// small and drawn up: by SMALL at least, more for one that is coarser. Which
// size its file is, is then the only thing that says what it costs
// (scripts/dream-lake/fit.py; screens/TodayScreen.textures.phone.test.jsx).
const SMALL = 2, COARSE = 4, PLAIN = 8

// A part stands where it was cut out of the frame.
function Part({ name, id, className = '', small = SMALL }) {
  const [x, y, w, h] = BOXES[name][id]
  return (
    <img
      className={`tpr-lake__part ${className}`}
      style={{ left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100 / small}%`, height: `${h * 100 / small}%`, scale: small }}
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

// What turns or glides is a box, never an <svg>: Chromium moves an <svg> on the
// main thread, so three mills had the page drawn again at every frame, and
// each time a phone kept its textures twice. The drawing is in the box.
//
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
// that fray. All at one pace, or they would be seen to breathe.
// Three of the six are there at a time; the rest are put aside, and back a
// second before they are seen.
const PUFF = 9000, SOON = 1000 / PUFF
const puff = i => {
  const seen = [[0, 0], [1, 1], [2, 1], [3, 0], [3.001, 0, true], [CLOUDS - SOON - 0.001, 0, true], [CLOUDS - SOON, 0], [CLOUDS, 0]]
  return [seen.map(([at, opacity, away]) => ({ offset: at / CLOUDS, opacity, transform: aside(away) })), { duration: CLOUDS * PUFF, delay: (i - 1) * PUFF }]
}
// The gulls: how far behind the first each is and how low (in the frame's
// units), its size, and its own beat. A few strokes, then it glides.
const GULLS = [[0, 14, 17, 5200], [26, 2, 14, 6100], [40, 24, 12.5, 4700], [71, 9, 10, 5600], [98, 27, 11, 6700]]
const beat = duration => {
  const at = [[0, 1, 0], [0.05, -0.55, -5], [0.1, 1, 0], [0.15, -0.55, -5], [0.2, 1, -2], [0.25, -0.5, -7], [0.31, 0.8, -4], [0.62, 0.62, 14], [0.94, 0.7, 6], [1, 1, 0]]
  return [at.map(([offset, y, up]) => ({ offset, transform: `translateY(${up}%) scaleY(${y})`, easing: 'ease-in-out' })), { duration }]
}
// A mill's blades are three and alike: a third of a turn brings them round.
const mill = (rest, i) => [[0, 120].map(turn => ({ transform: `rotate(${rest + turn}deg)` })), { duration: 3400 + i * 500 }]
// The clouds' strip, in the frame's focal lengths: how long it is, how tall, and
// how far it is carried. What is drawn of it is what is seen of it on the way
// (dreamLake.js, `drift`).
const STRIP = { long: 3.2, tall: 0.42 }, WAY = 0.4
const LOOPS = {
  'town--0': breath(0.45, 3100),
  'town--1': breath(0.45, 4300, -1700),
  'town--2': breath(0.45, 1900, -800),
  // The lamp's halo swells and sinks, and flickers once on the way.
  lamp: [[[0, 0.5], [0.38, 1], [0.41, 0.7], [0.44, 1], [0.7, 0.8], [1, 0.5]].map(([offset, opacity]) => ({ offset, opacity })), { duration: 5200, easing: 'linear' }],
  // The mills' lights come and go together, slowly.
  beacon: [[[0, 0.1], [0.35, 0.1], [0.5, 1], [0.65, 0.1], [1, 0.1]].map(([offset, opacity]) => ({ offset, opacity })), { duration: 3600, easing: 'linear' }],
  // One star falls: a second of every nineteen.
  falling: [[[0, 0, 0], [0.006, 1, -36], [0.04, 0, -240], [1, 0, -240]].map(([offset, opacity, x]) => ({ offset, opacity, transform: `rotate(152deg) translateX(${x}%)` })), { duration: 19000, delay: 3000 }],
  // The gulls take half a minute to go by, and are gone as long.
  gulls: [[[0, 0, -36, 40], [0.01, 1, -34, 36], [0.12, 1, -2, 4], [0.25, 1, 34, 20], [0.38, 1, 70, -14], [0.52, 1, 108, -62], [0.53, 0, 110, -64], [1, 0, 110, -64]].map(([offset, opacity, x, y]) => ({ offset, opacity, transform: `translate(${x}%, ${y}%)` })), { duration: 58000, delay: 2500 }],
  mist: [[{ transform: 'translateX(calc(-1 * var(--lake-loop)))' }, { transform: 'translateX(0px)' }], { duration: 160000 }],
  // Seven minutes from one end of their way to the other, and back: a real
  // one's pace, a third of a pixel a second.
  clouds: [[{ transform: 'translateX(0px)' }, { transform: 'translateX(var(--lake-way))' }], { duration: 450000, direction: 'alternate' }],
}

// Its people look up, or round, and back, in the time a head takes: the
// moment they are in is whole until the next has come in over it.
const LOOKS = 11000
const looks = [
  [[0, 1], [0.03, 1], [0.045, 0], [0.5, 0], [0.515, 1], [1, 1]],
  [[0, 0], [0.03, 1], [0.515, 1], [0.545, 0], [1, 0]],
].map(at => at.map(([offset, opacity]) => ({ offset, opacity })))

// The train, seen through a window on the frame (`box`, in its shares): the
// eye is the frame's wherever the window is. There are four of it: the train
// itself; what the water gives back (`wet`), its light alone, drawn out long
// by the ripples; what the desk's tiles do (`tiled`), polished; and what its
// windows throw on all it goes by (`cast`), seen through a mask of how much
// of that each place takes. The train itself is whole; the others are flat, and laid out
// smaller, as their pictures are: the last's is finer up it than along.
const FLAT = { wet: 16, cast: 16, tiled: 4 }, CAST = 1.539
const MIRROR = { wet: 0, tiled: FLOOR }
// Where the desk's tiles are, in the frame.
const TILED = [0, 0.82, 1, 0.18]

function Line({ as = 'train', time, device, box: [, top, , tall] = [0, 0, 1, 1], moving, style }) {
  const { h, hz, line: { depth, k: near, from, to, cars, rest, drawn, opens, laid, nose } } = LAKE[device]
  // Any size is the same train to the eye.
  const whole = as === 'train', k = whole ? near : near / FLAT[as], mirrored = MIRROR[as] ?? null
  const lit = time === 'night' && (whole || as === 'wet')
  const line = useRef(null)
  const trip = useMemo(() => ({ from, to, cars, rest }), [from, to, cars, rest])
  const eye = useMemo(() => ({ k, depth, mirrored }), [k, depth, mirrored])
  const flat = useMemo(() => ({ x: k, y: k * (as === 'cast' ? CAST : 1) }), [k, as])
  const art = name => dreamArt(`car-${name}`)
  const mine = name => art(`${name}-${time}`)
  const glare = GLARE * k
  // Which window each car is, and who rides in it.
  const stands = i => (as === 'cast' ? 'cast' : !whole ? (i ? 'side' : 'flat') : i === cars - 1 ? 'last' : i ? 'coach' : 'body')
  const riders = i => (i ? 'ab'[i % 2] : 'lead')
  // Of the layings of a car (`of`: a car's, or the nose's), those there are:
  // all, or standing still the one it is seen as.
  const layings = (of, s) => of.flatMap((l, j) => (moving || j === laidAt(of, s) ? [[l, j]] : []))

  useLayoutEffect(() => {
    if (!moving || !line.current.animate) return undefined
    const start = (el, round, frames = round.frames) => {
      const a = el.animate(frames, { duration: round.round, iterations: Infinity })
      // The lead is `opens` metres up the line when the lake first opens.
      const ago = performance.now() - began + round.when(opens) - Number(el.dataset.car) * round.behind
      a.currentTime = ((ago % round.round) + round.round) % round.round
      return a
    }
    const all = sel => [...line.current.querySelectorAll(sel)]
    const round = run(trip, () => ({}))
    // Which laying of what it is: how it is laid out, and the way it has.
    const own = el => {
      const of = el.dataset.window === 'nose' ? nose : laid, j = Number(el.dataset.laid)
      return whole ? { of, j, l: of[j], on: stretch(of, j, trip) } : { l: flat }
    }
    const going = [
      ...all('.tpr-lake__car').flatMap(el => {
        const { of, j, l, on } = own(el)
        return [start(el, run(trip, s => ({ transform: carAt(s, el.dataset.window, { ...eye, l }) }), { on, aside: true })), ...(of?.length > 1 ? [start(el, round, meltRun(round, of, j, trip))] : [])]
      }),
      ...all('.tpr-lake__in').map(el => { const { l, on } = own(el); return start(el, run(trip, s => ({ transform: insideAt(s, el.dataset.depth, el.dataset.window, l) }), { on })) }),
      ...all('.tpr-lake__nose').map(el => start(el, round, noseRun(round, Number(el.dataset.cell)))),
      ...all('.tpr-lake__glare').map(el => start(el, run(trip, s => lampAt(s, Number(el.dataset.hand), eye)))),
      ...all('.tpr-lake__looks').map(el => el.animate(looks[Number(el.dataset.pose)], { duration: LOOKS + Number(el.dataset.car) * 1700, delay: Number(el.dataset.car) * -2300, iterations: Infinity })),
    ]
    return () => going.forEach(a => a.cancel())
  }, [trip, eye, flat, laid, nose, whole, opens, moving])

  const picture = (src, box_, more) => <img src={src} alt="" decoding="sync" draggable="false" style={box_} {...more} />

  // A car, as it is laid out by `l`: its people behind their glass, and its
  // shell.
  const car = (i, [l, j]) => {
    const close = moving && looksUp(j)
    const mine = part => dreamArt(carPicture(part, l, time))
    const w = stands(i), s = drawn + i * APART, who = riders(i)
    const here = { 'data-car': i, 'data-window': w, 'data-laid': j }
    const in_ = depth_ => ({ ...within(depth_, l), transform: insideAt(s, depth_, w, l) })
    return (
      <span key={`${i} ${j}`} className="tpr-lake__car" {...here} style={{ ...size(w, l), transform: carAt(s, w, { ...eye, l }) }}>
        <span className="tpr-lake__cabin" style={cabin(w, l)}>
          {picture(art(`ceiling-${time}`), ceiling(w, l))}
          {picture(mine(`${who}-far`), in_('far'), { className: 'tpr-lake__in', 'data-depth': 'far', ...here })}
          {(close ? [0, 1] : [0]).map(pose => (
            <span key={pose} className={close ? 'tpr-lake__looks' : undefined} data-car={i} data-pose={pose} style={{ opacity: 1 - pose }}>
              {picture(mine(`${who}-near${pose}`), in_('near'), { className: 'tpr-lake__in', 'data-depth': 'near', ...here })}
            </span>
          ))}
        </span>
        {picture(mine(w === 'last' ? 'tail' : i ? 'side' : 'body'), i ? size('coach', l) : { ...size('side', l), left: units((WINDOWS.body.y - WINDOWS.side.y) * l.x) })}
      </span>
    )
  }

  // The eye is the line's own corner. Each car stands in a space of its own,
  // the far ones drawn first: put in one, the browser sorts them by cutting
  // each along the others' planes, and Chromium lost the tail of a car whose
  // nose had left the frame.
  return (
    <span className={`tpr-lake__seen tpr-lake__${as}`} style={{ top: `${top * 100}%`, height: `${tall * 100}%`, ...style }}>
      <span className="tpr-lake__line" ref={line} style={{ top: units((hz - top) * h), perspective: units(depth) }}>
        {Array.from({ length: cars }, (_, i) => cars - 1 - i).map(i => {
          const w = stands(i), s = drawn + i * APART, l = flat
          return whole ? layings(laid, s).map(one => car(i, one)) : (
            <span key={i} className="tpr-lake__car" data-car={i} data-window={w} style={{ ...size(w, l), transform: carAt(s, w, { ...eye, l }) }}>
              {picture(as === 'cast' ? art('throw') : mine(`${as === 'wet' ? 'wet' : 'flat'}${i ? '' : '-lead'}`), size(w, l))}
            </span>
          )
        })}
        {whole && layings(nose, drawn).map(([l, j]) => (
          <span key={`nose ${j}`} className="tpr-lake__car" data-car={0} data-window="nose" data-laid={j} style={{ ...size('nose', l), transform: carAt(drawn, 'nose', { ...eye, l }) }}>
            {(moving ? noseOn(stretch(nose, j, trip)) : [noseStill(drawn)]).map(i => {
              const { hand, style: cell } = noseCell(i)
              return <i key={i} className="tpr-lake__nose" data-cell={i} data-car={0} style={{ ...cell, backgroundImage: `url('${mine(`nose${hand}`)}')` }} />
            })}
          </span>
        ))}
        {/* Its lamps, which look at us as they come. */}
        {lit && [-1, 1].map(hand => (
          <span key={hand} className="tpr-lake__glare" data-car={0} data-hand={hand} style={lampAt(drawn, hand, eye)}>
            {picture(art('glare'), { width: units(glare / SMALL), height: units(glare / SMALL), left: units(-glare / 2), top: units(-glare / 2), scale: SMALL })}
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
  const { w, h, name: frame, hz, line: { depth: f }, lamp, drift } = LAKE[device]
  const night = look === 'dream-night'
  const time = night ? 'night' : 'day'
  const name = `lake-${time}${frame}`
  const ready = useLake(look, device)
  const moving = !useReducedMotion()
  const moments = useLake(look, device, ready && moving && 'later')
  useLakeUp(ready)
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
    // No two stars keep the same time.
    going.push(...[...lake.current.querySelectorAll('.tpr-lake__glint')].map((el, i) => {
      const [frames, timing] = breath(0.1, 2300 + (i * 7 % 18) * 190, i * -1370)
      return el.animate(frames, { iterations: Infinity, ...timing })
    }))
    going.push(...[...lake.current.querySelectorAll('.tpr-lake__rotor')].map((el, i) => {
      const [frames, timing] = mill(mills(device)[i].rest, i)
      return el.animate(frames, { iterations: Infinity, ...timing })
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
      <Part name={name} id="sky" small={PLAIN} />
      {night && glints(name).map(([x, y, bright]) => (
        <span key={`${x} ${y}`} className="tpr-lake__spark" style={{ left: `${x * 100}%`, top: `${y * 100}%`, '--glint': bright }}>
          <img className="tpr-lake__glint" src={dreamArt('glint-night')} alt="" decoding="sync" draggable="false" />
        </span>
      ))}
      {night && <span className="tpr-lake__falling" />}
      <span
        className="tpr-lake__clouds"
        style={{ '--lake-way': units(WAY * f), left: units(w / 2 + drift[0] * STRIP.long * f), width: units((drift[1] - drift[0]) * STRIP.long * f), top: units(hz * h - STRIP.tall * f), height: units(STRIP.tall * f) }}
      >
        {Array.from({ length: moments ? CLOUDS : 1 }, (_, i) => <img key={i} className="tpr-lake__cloud" style={{ width: `${100 / COARSE}%`, height: `${100 / COARSE}%`, scale: COARSE }} src={dreamArt(`drift${i}-${time}${frame}`)} alt="" decoding="sync" draggable="false" />)}
      </span>
      <Part name={name} id="far" />
      {/* The mills' rotors, which turn, and by night the light on each. */}
      {mills(device).map(({ x, up, reach, rest }, i) => (
        <span key={i} className="tpr-lake__mill" style={{ left: units(w / 2 + x - reach), top: units(hz * h - up - reach), width: units(2 * reach), height: units(2 * reach) }}>
          <span className="tpr-lake__rotor" style={{ transform: `rotate(${rest}deg)` }}>
            <svg viewBox="-62 -62 124 124" focusable="false" aria-hidden="true">
              {[0, 120, 240].map(turn => <path key={turn} transform={`rotate(${turn})`} d="M-1.3 0-1.5-7.4-1.2-18.6-.8-43.4-.2-62 .4-62 1.5-43.4 2.9-18.6 3.6-7.4 1.3 0Z" fill={night ? '#c3d8f0' : '#f5fafd'} />)}
            </svg>
          </span>
          {night && <i className="tpr-lake__beacon" />}
        </span>
      ))}
      {night && [0, 1, 2].map(i => <Part key={i} name={name} id={`town${i}`} small={COARSE} className={`tpr-lake__town tpr-lake__town--${i}`} />)}
      <span className="tpr-lake__mist" style={{ '--lake-loop': units(1.6 * w), top: units(hz * h - 0.062 * f), height: units(0.082 * f), backgroundImage: `url('${dreamArt(`mist-${time}`)}')` }} />
      {!night && moving && (
        <span className="tpr-lake__gulls" style={{ top: `${(hz - 0.17) * 100}%` }}>
          {GULLS.map(([back, down, size], i) => (
            <span key={i} className="tpr-lake__gull" style={{ '--gull': size * (device === 'desk' ? 1.7 : 1), right: units(back * (device === 'desk' ? 1.7 : 1)), top: units(down * (device === 'desk' ? 1.7 : 1)) }}>
              <svg viewBox="0 0 32 14" focusable="false" aria-hidden="true">
                <path d="M0 3.4C8 .6 13 2.6 16 7.4 19 2.6 24 .6 32 3.4 25 3.4 20.6 5.4 18.2 9.3 17.4 10.6 14.6 10.6 13.8 9.3 11.4 5.4 7 3.4 0 3.4Z" fill="#fff" />
                <path d="M6 3.2C11 4 13 6.4 14.6 8.9 15.2 9.8 16.8 9.8 17.4 8.9 19 6.4 21 4 26 3.2 21.6 4.2 20 6.4 18.2 9.3 17.4 10.6 14.6 10.6 13.8 9.3 12 6.4 10.4 4.2 6 3.2Z" fill="#7f9fc6" />
                <path d="M0 3.4 4.4 2.2 3.6 3.3ZM32 3.4 27.6 2.2 28.4 3.3Z" fill="#2d4468" />
              </svg>
            </span>
          ))}
        </span>
      )}
      {moments && [1, 2, 3, 4, 5].map(i => <Part key={i} name={name} id={`wave${i}`} small={COARSE} className="tpr-lake__wave" />)}
      {/* What the train lights, and what the water gives back of it on its
          ripples, both behind it; the train; what it goes by behind; and what
          the desk's tiles, wide enough to hold it, give back. */}
      {train && <Line as="wet" box={BOXES[name].ripple} time={time} device={device} moving={moving} style={{ '--lake-wave': `url('${dreamArt(`${name}-ripple`)}')` }} />}
      {train && night && <Line as="cast" box={BOXES[name].cast} time={time} device={device} moving={moving} style={{ '--lake-cast': `url('${dreamArt(`${name}-cast`)}')` }} />}
      {train && <Line time={time} device={device} moving={moving} />}
      <Part name={name} id="near" />
      {train && device === 'desk' && <Line as="tiled" box={TILED} time={time} device={device} moving={moving} style={{ clipPath: tiles(LAKE.desk, TILED[1], TILED[3]) }} />}
      {night && <span className="tpr-lake__lamp" style={{ left: `${lamp[0] * 100}%`, top: `${lamp[1] * 100}%` }} />}
    </div>
  )
}
