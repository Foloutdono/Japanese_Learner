import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import PRINT from './print.json'
import { printHour, printName } from '../../../domain/printHour'
import { LAKE, dreamLook, dreamName } from './dreamLake'
import { loadLake } from './loadLake'

// ── 浮世絵 — the print behind Today's gate (plan 205) ─────────────
// The owner's pick of the canvas "Tsuji — Today, the visit card"
// (round 9): the gate drawn on a print of the hour, the dial its sun or
// its moon; in the season of the canvas "Tsuji — Today, the seasons"
// (plan 261), so the year turns the print as the hour does. The print is
// drawn ahead of time (scripts/today-print, a file per print and frame
// under public/today/print/<rev>/) and laid behind the gate; the dial
// and the lines under it are the app's, live, placed in the print's own
// units so they stand where the canvas put them.

export { PRINT }

// Which print the hour shows: one rule with the ambiance's (plan 219);
// and which the season does, by the month (plan 261).
export { printHour, printName, printSeason } from '../../../domain/printHour'

// A print fetched once a visit: a print's file is a few hundred
// kilobytes, and an hour's turn is the only reason to fetch another.
const scenes = new Map()
const loading = new Map()
const sceneUrl = key => `/today/print/${PRINT.rev}/${key}.json`

function loadScene(key) {
  if (scenes.has(key)) return Promise.resolve(scenes.get(key))
  if (!loading.has(key)) {
    loading.set(key, fetch(sceneUrl(key))
      .then(r => (r.ok ? r.json() : null))
      .then(doc => {
        if (doc?.layers?.sky) scenes.set(key, doc)
        return doc?.layers?.sky ? doc : null
      })
      .catch(() => null)
      .finally(() => loading.delete(key)))
  }
  return loading.get(key)
}

/** The print (`spring-dawn`, domain/printHour's printName) for the
 *  frame, or null until it has come (or when it cannot: the gate stands
 *  on the sky's colours without it). Nothing is fetched before the frame
 *  has said which print it takes. */
export function usePrintScene(name, device) {
  const key = device && !dreamLook(name) ? `${name}-${device}` : null
  const [, setGot] = useState(null)
  // Read as it is drawn: a print that lands before the effect listens is
  // one the effect must still say.
  const doc = key ? scenes.get(key) ?? null : null
  useEffect(() => {
    if (!key || doc) return undefined
    let live = true
    loadScene(key).then(doc => { if (doc && live) setGot(key) })
    return () => { live = false }
  }, [key, doc])
  return doc
}

/** Fetch a print ahead of the moment it is shown: a month's finish
 *  turns the print to night under a veil (plan 250). */
export function preloadPrint(name, device) {
  if (device && dreamLook(name)) { loadLake(name, device); return }
  const key = device ? `${name}-${device}` : null
  if (key && !scenes.has(key)) loadScene(key)
}

// How much of the print's sky a short screen may lose before its foot
// gives way instead: the room above the dial's ring, less a margin.
const LIFT = { phone: 56, desk: 64 }

// The same for a look: Dream lake's rings stand wider than the print's,
// so its dial goes up less far (LAKE's `rise`), or they touch the HUD.
const liftOf = (name, print) => (dreamLook(name) && LAKE[print].rise) || LIFT[print]

// The canvas drew two prints, for a phone's frame and the desk's. A
// frame wider than this to its height (a tablet, a phone on its side)
// takes the desk's print, centred on its dial: the phone's, filled to
// that width, would swell the dial and lose its foreground under the
// gate.
const WIDE = 0.7

/** The print the gate will stand on at this hour, fetched before Today
 *  is opened (lib/warm.js, plan 292) with the two papers laid over it.
 *  Which device's print the frame takes is decided once it is measured;
 *  this guesses it the same way from the window, Today's frame being the
 *  window less the chrome. A wrong guess costs the fetch it would have
 *  made anyway. */
export function preloadHourPrint(desk, now = new Date()) {
  if (typeof window === 'undefined') return
  const device = desk || window.innerWidth / window.innerHeight > WIDE ? 'desk' : 'phone'
  // Dream lake's own view (plan 360): its parts, no print.
  const root = document.documentElement
  if (root.getAttribute('data-skin') === 'dream') {
    loadLake(dreamName(root.getAttribute('data-theme')), device)
    return
  }
  preloadPrint(printName(now, printHour(now)), device)
  for (const paper of ['grain', 'paper']) new Image().src = `/today/print/${PRINT.rev}/${paper}.png`
}

// Where the lines stand under the dial's rings, in the print's units:
// the minutes and the hour they end (or, on a cleared day, what the day
// reviewed), then the legend on a phone, or the week's stamps (plan 206);
// on the finish of a day, the day's fare in the legend's place and the
// week under it (`under`, plan 250).
export const BELOW = { time: 28, keys: 54, week: 64, under: 86 }

/**
 * Which print the frame takes and where it stands: `u` pixels to the
 * print's unit, the print's corner (`x`, `y`) in the frame, and the
 * frame's height (`h`). The
 * print fills the frame's width, centred on the anchor (the frame's
 * middle in the phone's layout, the gate's column on the desk, so the
 * dial stands over the gate) as far as the frame's height lets it grow
 * to: past that it keeps its ground and the dial its side. Its foot
 * sits on the frame's foot: a taller frame shows more sky over it, a
 * shorter one loses sky first, then ground. Null until the frame has
 * been measured.
 */
export function usePrintFrame(layout, anchorRef = null) {
  const ref = useRef(null)
  const [box, setBox] = useState(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return undefined
    const measure = () => {
      const r = el.getBoundingClientRect()
      if (!r.width || !r.height) return
      const print = layout === 'desk' || r.width / r.height > WIDE ? 'desk' : 'phone'
      const frame = PRINT.frames[print]
      const anchor = anchorRef?.current?.getBoundingClientRect()
      const hx = anchor?.width ? anchor.left + anchor.width / 2 - r.left : r.width / 2
      const centred = Math.max(hx / frame.cx, (r.width - hx) / (frame.w - frame.cx))
      const u = Math.max(r.width / frame.w, Math.min(centred, r.height / (frame.h - LIFT[print])))
      const x = Math.min(0, Math.max(r.width - frame.w * u, hx - frame.cx * u))
      const next = { print, u, x, y: Math.max(r.height - frame.h * u, -LIFT[print] * u), h: r.height }
      setBox(prev => (prev && prev.print === next.print && Math.abs(prev.u - next.u) < 1e-4
        && Math.abs(prev.x - next.x) < 0.5 && Math.abs(prev.y - next.y) < 0.5 && Math.abs(prev.h - next.h) < 0.5 ? prev : next))
    }
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    if (anchorRef?.current) ro.observe(anchorRef.current)
    return () => ro.disconnect()
  }, [layout, anchorRef])
  return [ref, box]
}

/** A look's inks, sky and disc: a print's, or Dream lake's (plan 360). */
export const lookOf = name => dreamLook(name) ?? PRINT.prints[name]

/** Where a look's disc and rings stand in a frame: the print's, with
 *  Dream lake's own dial over it (plan 360). */
export const frameOf = (name, print) => (dreamLook(name) ? { ...PRINT.frames[print], ...LAKE[print].dial } : PRINT.frames[print])

/** The print's inks and geometry as the gate's custom properties. */
export function printVars(name, print, box) {
  const look = lookOf(name)
  const frame = frameOf(name, print)
  const { u, x, y: up } = box ?? { u: 1, x: 0, y: 0 }
  const lift = liftOf(name, print)
  const y = Math.max(up, -lift * u)
  return {
    '--tpr-u': `${u}px`,
    // The same scale as a number, for the lifted layers' zoom (TodayPrint).
    '--tpr-zoom': u,
    '--tpr-x': `${x}px`,
    '--tpr-y': `${y}px`,
    // How far the frame lifted the print, before the look's own bound:
    // what Dream lake's picture goes up by (index.css, --lake-top).
    '--tpr-up': `${up}px`,
    '--tpr-w': frame.w,
    '--tpr-h': frame.h,
    // The room the phone's lines take over its foot: down to the lowest
    // (a cleared day's week of stamps, 28px tall), with the sky's lift
    // taken off.
    '--tpr-room': frame.cy + frame.fare + BELOW.week + 14 - lift,
    '--tpr-sky-h': (frame.horizon + 12) / frame.h,
    '--tpr-top': look.band,
    // Its ground, for what stands under the print's foot (plan 250).
    '--tpr-ground': look.ground,
    // The print's own sky and ground, for the moment before it has come.
    '--tpr-sky': `linear-gradient(${look.sky.map(([o, c]) => `${c} ${((o * frame.horizon) / frame.h * 100).toFixed(2)}%`).join(', ')}, ${look.ground} ${(frame.horizon / frame.h * 100).toFixed(2)}%)`,
    '--tpr-ink': look.ink.text,
    '--tpr-soft': look.ink.soft,
    '--tpr-disc-soft': look.ink.discSoft,
    '--tpr-count-a': look.ink.countA,
    '--tpr-count-b': look.ink.countB,
    '--tpr-fare': look.disc.fare,
    '--tpr-grain': `url(/today/print/${PRINT.rev}/grain.png)`,
    '--tpr-paper': `url(/today/print/${PRINT.rev}/paper.png)`,
  }
}

/** A place on the print, in its units, for an element of the gate. */
export function at(x, y) {
  return { '--at-x': x, '--at-y': y }
}
