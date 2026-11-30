// ── 増発 — the rush's fortnight and its arrival (plan 343) ──────────
// Pure math for the rush sheet (components/station/RushSheet.jsx), the
// owner's pick A of the canvas: what a figure a day on top of the pace
// draws over the next fortnight, and how much sooner it brings the
// learner to their goal.
//
// The server prices the offer (core/rush.price): for each choice, the
// new cards it brings day by day and the reviews they bring (read off
// the scheduler, a card answered right every time -- a floor), beside
// `base`, what the fortnight already holds (what falls due, and the
// pace's own new cards and theirs). This file only sums and scales, so
// the sheet copies no scheduling.
//
// The arrival is the journey's linear model (domain/journeyProjection,
// domain/goalMath): at the pace, the items left take left / pace days;
// a rush brings `missed` of them sooner, so it saves missed / pace days.
// The same honest straight line the pass draws, never a promise.

const MS_PER_DAY = 86400000

/** The day's cards under `choice`: { base, added, total } a day, the
 *  added the choice's new cards and their reviews. */
export function fortnight(offer, choice) {
  return offer.base.map((base, k) => {
    const added = (choice?.new?.[k] ?? 0) + (choice?.reviews?.[k] ?? 0)
    return { base, added, total: base + added }
  })
}

/** The tallest day under any choice: the one scale every choice is drawn
 *  at, so switching shows the fortnight grow rather than rescale. */
export function scaleOf(offer) {
  const totals = offer.choices.flatMap(c => fortnight(offer, c).map(d => d.total))
  return Math.max(1, ...totals, ...offer.base)
}

/** The busiest day of a fortnight: its cards and the index it falls on. */
export function peakOf(days) {
  return days.reduce((best, d, k) => (d.total > best.cards ? { cards: d.total, day: k } : best), { cards: 0, day: 0 })
}

/** Minutes for `cards` at the learner's seconds a review, rounded up,
 *  at least one: the comeback sheet's arithmetic. */
export function minutesFor(cards, secondsPerReview, fallback = 10) {
  return Math.max(1, Math.ceil((cards * (secondsPerReview || fallback)) / 60))
}

/** What each choice is called, by its figure beside the pace: under it
 *  gently, at it the double, past it full speed. */
export function choiceKind(perDay, pace) {
  if (perDay < pace) return 'gentle'
  if (perDay === pace) return 'double'
  return 'gallop'
}

/**
 * The goal's arrival with and without the rush, from
 * /api/journey/status's facts: { goal, without, with, sooner } or null
 * when there is no goal to arrive at (none set, the kana stop, nothing
 * left) or the facts are not in yet. `pace` is the offer's.
 */
export function arrivals(status, missed, pace, now = new Date()) {
  const goal = status?.goalLevel
  if (!goal || goal === 'novice' || !pace) return null
  const left = Math.max(0, (status.itemsTotal ?? 0) - (status.itemsDone ?? 0))
  if (left <= 0) return null
  const brought = Math.min(missed, left)
  const days = left / pace
  const sooner = Math.round(brought / pace)
  if (sooner < 1) return null
  const at = d => new Date(now.getTime() + Math.round(d) * MS_PER_DAY)
  return { goal, without: at(days), with: at(days - brought / pace), sooner }
}
