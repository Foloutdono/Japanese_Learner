// ── 発車案内 — the day ahead, as the app says it while closed (plan 156) ──
// The native shells tell the learner about the day's queue twice while
// the app is shut: a daily notification at their hour, and a home or
// lock screen widget. Both are decided while the app is open, so both
// are planned from GET /api/today/ahead -- what the gate WILL hold at
// the instants this module names -- and both are replanned whenever
// the app opens, comes back to the front or a run lands (NativeBridge).
//
// Pure: the instants, the notifications' words and the widget's
// figures. The network and the plugins are lib/platform.js's.
import { isMainLane, laneCount, lineShares } from '../domain/lanes'
import { intlLocale } from './locale'

// One notification a day at most, as the boarding promised ("One a
// day, at your time. Never more."): a dated one for each of the next
// seven days, each with its own figures, rather than one repeating
// notification that can only ever say the same words. Rescheduling
// cancels the lot and plans again.
export const AHEAD_DAYS = 7
export const NUDGE_IDS = [101, 102, 103, 104, 105, 106, 107]
// The repeating reminder plan 076 scheduled under id 1. Cancelled on
// every plan, so an install that updates stops sending it.
export const LEGACY_NUDGE_ID = 1
// Where the widget's day turns over when the learner has no hour: the
// counts are read at a morning train.
export const WIDGET_HOUR = { hour: 9, minute: 0 }
// A notification closer than this is not scheduled: it would fire
// while the app that planned it is still open.
const LEAD_MS = 60_000
// Lines a notification lists, busiest first: Android's inbox style
// shows five; iOS shows four lines of body on the lock screen, the
// summary and three lanes, and cut the rest (plan 293).
const MAX_LINES = { android: 5, ios: 3 }
// The day's train carries Depart (plan 293): its id the shells register
// (lib/native.js) and the action a tap on it is told apart by.
export const TRAIN_ACTIONS = 'train'
export const DEPART_ACTION = 'depart'

/** Midnight at the start of `now`'s day, on the device's clock. */
export function localMidnight(now) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate())
}

export function sameLocalDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

/** The next `days` instants at { hour, minute } on the device's clock,
 *  today's included while it is still ahead. Built from the calendar
 *  date rather than by adding 24 hours, so a change of daylight saving
 *  keeps the hour. */
export function aheadInstants(at, now, days = AHEAD_DAYS) {
  const out = []
  for (let i = 0; out.length < days && i <= days; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, at.hour, at.minute)
    if (d.getTime() - now.getTime() >= LEAD_MS) out.push(d)
  }
  return out
}

/** The query /api/today/ahead is asked with. */
export function aheadQuery(instants, now, lang) {
  const params = new URLSearchParams({
    at: instants.map(d => d.toISOString()).join(','),
    since: localMidnight(now).toISOString(),
    lang,
  })
  return `/api/today/ahead?${params}`
}

/** Minutes a run of `total` takes at the learner's pace, or null
 *  before there is a pace (GET /api/today's seconds_per_review). */
export function minutesFor(total, secondsPerReview) {
  if (!secondsPerReview || !total) return null
  return Math.max(1, Math.round((total * secondsPerReview) / 60))
}

/** A lane in the words the gate uses: its line and level, a kana set's
 *  own name, or the learner's deck. */
export function laneLine(lane, t, kanaSetLabel) {
  if (lane.kind === 'personal') return lane.deck_name
  if (lane.source === 'kana') return kanaSetLabel(t, lane.deck)
  return `${t.nudgeLine[lane.source] ?? lane.source} ${lane.deck}`
}

/**
 * The notifications to schedule: one for each instant whose train
 * carries anything, none on a day with nothing due, and none today
 * once the learner has already ridden. `platform` decides where the
 * lanes go: Android lists them in the expanded notification, under the
 * summary in its header, iOS shows the busiest three under the body.
 * The title leads with the hour, as a departure board's row does
 * (plan 293), and the train carries Depart; the comeback does not, its
 * door being the gate's paces.
 */
export function planNudges({ ahead, time, t, kanaSetLabel, now, platform }) {
  const out = []
  for (const point of ahead?.points ?? []) {
    if (out.length >= NUDGE_IDS.length) break
    const at = new Date(point.at)
    if (at.getTime() - now.getTime() < LEAD_MS) continue
    if (!point.total) continue
    if (ahead.rode_today && sameLocalDay(at, now)) continue
    if (point.comeback) {
      // 回復運転 (plan 217): a backlog past a few days of the learner's
      // load, with no ceiling to share it out. Counting it would be the
      // last reason not to open the app: the notification invites back,
      // and the gate offers the paces (its comeback notice, plan 254).
      out.push({
        id: NUDGE_IDS[out.length],
        at,
        title: t.nudgeComebackTitle(time),
        body: t.nudgeComebackBody,
        summary: t.nudgeComebackBody,
        lines: [],
        extra: { to: '/today' },
      })
      continue
    }
    const minutes = minutesFor(point.total, ahead.seconds_per_review)
    const summary = [minutes && t.nudgeMinutes(minutes), point.new > 0 && t.nudgeNew(point.new)]
      .filter(Boolean).join(' · ') || t.brdNotifText
    const lines = (point.lanes ?? []).slice(0, MAX_LINES[platform] ?? MAX_LINES.android)
      .map(lane => `${laneLine(lane, t, kanaSetLabel)} · ${lane.count}`)
    out.push({
      id: NUDGE_IDS[out.length],
      at,
      title: t.nudgeTitle(time, point.total),
      body: platform === 'ios' && lines.length ? [summary, ...lines].join('\n') : summary,
      summary,
      lines,
      actionType: TRAIN_ACTIONS,
      extra: { to: '/today' },
    })
  }
  return out
}

/**
 * What the widget prints, as JSON the native side reads: the count now
 * and at the turn of each day ahead (read at that day's hour), the
 * lanes of now for its stripe, a word the learner knows, and every word
 * it prints already in the learner's language -- the native side
 * carries no strings of its own.
 *
 * Since plan 293 (the owner's pick C of the canvas "Tsuji — widgets &
 * notifications", with A's lock screen) it carries the learner's hour,
 * which heads the board beside the mark ('' without one: the title
 * stands there instead), and each count's `meta`, the minutes and the
 * new cards under it.
 *
 * Since plan 341 (the owner's ask) it counts the main cards alone by
 * default -- the lanes the gate's 主 filter boards (`isMainLane`), for
 * now, for each day ahead and for the stripe -- so the figure on the
 * board is the run its Depart makes. `main: false` is every mode, as the
 * gate's switch gives when the learner has left the main cards
 * (lib/gateMain.js).
 */
export function widgetPayload({ today, ahead, t, now, time = null, main = true }) {
  const spr = ahead?.seconds_per_review ?? today?.seconds_per_review ?? null
  const point = (from, total, fresh) => {
    const minutes = minutesFor(total, spr)
    return {
      from,
      total,
      unit: t.widgetUnit(total),
      minutes: minutes ? t.widgetMinutes(minutes) : '',
      meta: [minutes && t.widgetMinutes(minutes), fresh > 0 && t.nudgeNew(fresh)].filter(Boolean).join(' · '),
    }
  }
  // The lanes the board counts. A server that sends none (an older one)
  // leaves the figure as it said it.
  const held = lanes => (main ? lanes.filter(isMainLane) : lanes)
  const nowLanes = Array.isArray(today?.lanes) ? held(today.lanes) : null
  // An ahead point's figures: its lanes' `count` (new cards included).
  const figures = p => (main && Array.isArray(p?.lanes)
    ? {
        total: held(p.lanes).reduce((n, l) => n + (l.count ?? 0), 0),
        fresh: held(p.lanes).reduce((n, l) => n + (l.new ?? 0), 0),
      }
    : { total: p?.total ?? 0, fresh: p?.new ?? 0 })
  const first = figures(ahead?.points?.[0])
  const nowTotal = nowLanes && main
    ? nowLanes.reduce((n, l) => n + laneCount(l), 0)
    : today?.total ?? first.total
  const nowNew = nowLanes
    ? nowLanes.reduce((n, lane) => n + (lane.new ?? 0), 0)
    : first.fresh
  const points = [point(now.getTime(), nowTotal, nowNew)]
  const seen = new Set([localMidnight(now).getTime()])
  for (const p of ahead?.points ?? []) {
    const day = localMidnight(new Date(p.at)).getTime()
    if (seen.has(day)) continue
    seen.add(day)
    const { total, fresh } = figures(p)
    points.push(point(day, total, fresh))
  }
  // The stripe is the lines' (DESIGN.md, "The widget"): one bar a line
  // in the lines' order, as the gate's dial has one arc a line. A bar a
  // lane cut it into a dozen pieces, the same pigment again and again
  // and a level of three cards a dot between them.
  const lanes = lineShares(nowLanes ?? today?.lanes)
  return {
    v: 2,
    made: now.getTime(),
    hour: /^\d{2}:\d{2}$/.test(time ?? '') ? time : '',
    labels: { title: t.widgetTitle, clear: t.widgetClear, depart: t.depart },
    points,
    lanes,
    words: (ahead?.words ?? []).map(({ jp, reading, meaning }) => ({ jp, reading, meaning })),
  }
}

/** When a planned notification goes, as its header says it: today,
 *  tomorrow, or the day of the week. */
export function whenLabel(at, now, t, lang) {
  const days = Math.round((localMidnight(at).getTime() - localMidnight(now).getTime()) / 86_400_000)
  if (days === 0) return t.nudgeWhen.today
  if (days === 1) return t.nudgeWhen.tomorrow
  const name = new Intl.DateTimeFormat(intlLocale(lang), { weekday: 'long' }).format(at)
  return name.charAt(0).toUpperCase() + name.slice(1)
}
