import { intlLocale } from '../lib/locale'

// ── 回数券 — the economy, as the client knows it (plan 069, 342) ──
// The figures mirror backend/core/credits.py so copy can print them
// before the API has answered ("+1 every 16 min", "7 decks"); the
// server is the truth for the balance itself, and states the learner's
// own plan's prices on every summary (`prices`). Three plans (plan 342):
// Free, Pro and Max, Max riding everything; a `pass` set by hand before
// them reads as Max. src/domain/credits.test.js holds these tables
// equal to the server's.
export const PLANS = ['free', 'pro', 'max']
// 補充 — a plan's card fills through the day (plan 141), one credit every
// REFILL_EVERY_MIN, up to its cap. What has landed waits to be claimed
// (`pending`); see stores/credits.js and components/credits/RefillMoment.jsx.
export const REFILL = { free: 90, pro: 180 }
export const REFILL_CAP = { free: 120, pro: 250 }
export const DAILY_REFILL = REFILL.free
export const REFILL_EVERY_MIN = (24 * 60) / DAILY_REFILL
export const CAP = REFILL_CAP.free
// 開通祝い — what the first ride's end pays an account, once (plan 342:
// it arrives with a full card, and is welcomed when the ride is done).
// Above CAP on purpose: the cap bounds the REFILL, not what a learner
// may hold (backend/core/credits.py).
export const SIGNUP_BONUS = 200
// ── 運賃 — what a card costs, by plan: met (`new`) and back (`due`).
// A learning step's repeat rides free on every plan.
export const CARD_FARES = {
  free: { new: 1, due: 1 },
  pro: { new: 1, due: 0 },
  max: { new: 0, due: 0 },
}
export const COST_PER_REVIEW = CARD_FARES.free.due
// ── 仮名 — a kana card is paid when it is met; its reviews ride free on
// every plan (plan 342: it rode free whole before). Mirrors
// FREE_REVIEW_SOURCES in backend/core/credits.py, which also states it
// on every lane (`lane.free`, `lane.freeCards`) and in the credits
// summary (`prices.freeReviewSources`).
export const FREE_REVIEW_SOURCES = ['kana']
// ── 練習 — what a practice unit costs on Free and Pro (Max rides it, a
// mission that asks for it waives it): a sentence, a text, a scenario,
// a paper.
export const PRACTICE_FARES = {
  reading: 1, dictation: 1, translation: 1, composition: 1,
  comprehension: 2, conversation: 2, exam: 2,
}
export const DECK_LIMITS = { free: 7, pro: 100, max: 100 }
export const CARD_LIMITS = { free: 200, pro: 10000, max: 10000 }
export const FREE_DECKS = DECK_LIMITS.free
export const FREE_CARDS = CARD_LIMITS.free
export const PASS_DECKS = DECK_LIMITS.max
export const PASS_CARDS = CARD_LIMITS.max

// There is no purchase flow yet. While this is false nothing about a
// pass is for sale: the offer screen, the pass tags on Practice and the
// analyzer and every "Go unlimited" stay out of the tree — a control
// that leads nowhere is worse than none (the owner's decision,
// plans/README.md, wave 14). Flipping it is the next wave's, with
// the store.
export const HAS_STORE = false

/**
 * "00:00" -- an instant the server named, as an hour on the learner's
 * clock in their language's format; midnight when it named none. One
 * helper for every place that prints one (the gate, the balance sheet,
 * the pass's balance line, the rail's pass, the asking's allowance),
 * which had a copy each.
 */
export function refillClock(iso, lang) {
  const d = iso ? new Date(iso) : null
  if (!d || !Number.isFinite(d.getTime())) return '00:00'
  return new Intl.DateTimeFormat(intlLocale(lang), { hour: '2-digit', minute: '2-digit' }).format(d)
}

/** Minutes between two credits: the server's figure, the constant until it has answered. */
export function refillMinutes(credits) {
  const s = credits?.refillEvery
  return Number.isFinite(s) && s > 0 ? Math.round(s / 60) : REFILL_EVERY_MIN
}

/**
 * The hour the next credit lands, or null when none is coming -- a
 * pass, a full tank, a welcome still over the cap. The places that
 * used to print "+30 at 00:00" print "+1 at 14:32" from this, and
 * nothing at all rather than an hour that is not true.
 */
export function nextCreditClock(credits, lang) {
  if (!credits || credits.unlimited || !credits.nextCreditAt) return null
  return refillClock(credits.nextCreditAt, lang)
}

/**
 * Whether the cap belongs beside a balance. It bounds the daily refill,
 * not the wallet, so a balance above it — a fresh welcome is, at
 * SIGNUP_BONUS — has no honest denominator: "200/50" reads as a broken
 * fraction, and the figure stands better alone until the welcome has
 * been spent down to where the refill has something to do again.
 */
export function showsCap(balance, cap = CAP) {
  return balance != null && balance <= cap
}

/** The plan a summary names, `free` for one not answered yet or unknown. */
export function planOf(credits) {
  const plan = credits?.plan === 'pass' ? 'max' : credits?.plan
  return PLANS.includes(plan) ? plan : 'free'
}

/** Whether a graduated review on this mode key's line rides free on every plan. */
export function isFreeReviewMode(mode) {
  return typeof mode === 'string' && FREE_REVIEW_SOURCES.includes(mode.split('.')[0])
}

/**
 * One card answer's fare on the summary's plan, as the server prices it
 * (backend/core/credits.card_fare): nothing on a repeat or on Max, a new
 * card's price when it is met (`first`), else a review's -- nothing on
 * Pro, nothing on a line whose reviews ride free. What the HUD takes off
 * the moment a rating lands, before the server's figure replaces it.
 */
export function cardFare(credits, mode, { first = false, repeat = false } = {}) {
  if (repeat || credits?.unlimited) return 0
  const prices = CARD_FARES[planOf(credits)]
  if (first) return prices.new
  return isFreeReviewMode(mode) ? 0 : prices.due
}

/**
 * Whether a lane of the day's queue rides free whole. The server says
 * so on the lane itself; a summary served before it did names no lane
 * free (since plan 342 no line is, but on Max, whose balance is null).
 */
export function isFreeLane(lane) {
  if (!lane) return false
  return lane.free === true
}

/**
 * How many of the `share` cards a run takes from `lane` ride free: all
 * of them on a lane free whole, else the due cards the server counts
 * free (`lane.freeCards`, backend/routes/today.py) -- a learning step's
 * repeat on every line, and a review on a line or a plan that rides
 * them (a kana review, Pro's reviews); a card met is paid
 * (backend/core/credits.py, card_fare). A lane serves its due cards
 * before the day's new ones, most overdue first, and a repeat fell due
 * minutes ago, so the free ones are counted as the last of its due
 * cards: a run cut short never promises one it does not carry.
 */
export function laneFreeShare(lane, share) {
  if (!lane || !(share > 0)) return 0
  if (isFreeLane(lane)) return share
  const due = Math.max(0, lane.due ?? 0)
  const repeats = Math.min(due, Math.max(0, lane.freeCards ?? 0))
  return Math.max(0, Math.min(share, due) - (due - repeats))
}

/** The fare a run of `due` reviews costs, `free` of which ride free. */
export function fareFor(due, free = 0) {
  return Math.max(0, due - Math.max(0, free)) * COST_PER_REVIEW
}

/**
 * How a run of `due` reviews fits a balance: how many ride today and
 * how many wait for the refill. `free` of them cost nothing and ride
 * whatever the balance is (a kana review, a repeat), so an empty
 * balance is no longer the same thing as an empty run. Max (balance
 * null) rides everything.
 */
export function runFit(due, balance, free = 0) {
  if (balance == null) return { rides: due, waits: 0 }
  const paid = Math.max(0, due - Math.max(0, free))
  const rides = (due - paid) + Math.min(paid, Math.max(0, Math.floor(balance / COST_PER_REVIEW)))
  return { rides, waits: due - rides }
}
