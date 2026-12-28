import views from '../components/chrome/views.json'
import { printSeason } from '../domain/printHour'
import { STATION_REV } from './art'

// 名所 — the view a gate stands on: the river the lines go down, the platform
// practice waits on, the shrine's gate at the learner's own door, and the
// lake for the dictionary and for everything that is behind no gate.
const VIEW_OF = { learn: 'river', practice: 'station', profile: 'torii' }
export const GATES = ['learn', 'practice', 'dictionary', 'profile']

const root = pathname => pathname.split('/')[1] ?? ''

/** The view behind a path, or null where the screen draws its own print. */
export function viewFor(pathname) {
  if (pathname === '/today' || pathname === '/today/') return null
  // A practice run stands on the lake's sky: the platform's own is its roof,
  // which a stage, holding the top of the view close, would be all there is.
  if (/^\/practice\/[^/]+\/./.test(pathname)) return 'lake'
  return VIEW_OF[root(pathname)] ?? 'lake'
}

// ── 間 — what a page stands on, on the desk (plan 370) ──
// The owner's pick A of "Tsuji: the computer version, redrawn": the picture
// is inside the folding screen on Learn and Practice, so what is behind it is
// a room, plain and quiet; the learner's own door and Today keep the print
// whole; and a page of panels, which let the print through in slivers, has it
// as a band behind its name.
const ROOMS = ['/learn', '/practice', '/dictionary']
export function groundFor(pathname) {
  const path = pathname.replace(/\/$/, '')
  if (path === '/today' || path === '/profile') return 'print'
  return ROOMS.includes(path) ? 'room' : 'band'
}

export const viewSrc = (view, season, hour, desk = false) => `/skin/station/${STATION_REV}/${view}-${season}-${hour}${desk ? '-wide' : ''}.webp`

/** What the sheet picks from: the season's view by night and by day, for a
 *  phone and for the desk, and the sky that stands there until it has come. */
export function viewStyle(view, now) {
  const season = printSeason(now)
  const url = (hour, desk) => `url("${viewSrc(view, season, hour, desk)}")`
  return {
    '--view-night': url('night', false), '--view-night-wide': url('night', true), '--sky-night': views.skies[`${season}-night`],
    '--view-day': url('day', false), '--view-day-wide': url('day', true), '--sky-day': views.skies[`${season}-day`],
  }
}

/** The gates' views, fetched before a gate is opened (lib/warm.js). */
export function preloadViews(desk, now = new Date()) {
  if (typeof Image === 'undefined') return
  const hour = document.documentElement.getAttribute('data-theme') === 'light' ? 'day' : 'night'
  for (const gate of GATES) new Image().src = viewSrc(viewFor(`/${gate}`), printSeason(now), hour, desk)
}
