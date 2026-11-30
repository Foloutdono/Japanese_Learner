import { DECK_LIMITS, CARD_LIMITS } from './credits'
import { intlLocale } from '../lib/locale'

// ── 定期券 — the offer, as the client knows it ─────────────────
// The pass, shown before it can be bought. This is deliberately a
// SEPARATE flag from domain/credits.js's HAS_STORE, and the split is
// the whole design:
//
//   HAS_STORE   — a purchase can complete. Still false. Everything it
//                 gates (the pass tags on Practice and the analyzer,
//                 the "Go unlimited" controls that would charge) stays
//                 out of the tree exactly as before.
//   HAS_PAYWALL — the offer may be SHOWN, and interest recorded. False
//                 while the plans are being reworked: no door opens an
//                 offer, and the screens, plan table and tier styling
//                 wait in the tree for the new system.
//
// The reason the two are not one flag: the codebase's standing rule is
// that a control leading nowhere is worse than none (domain/credits.js,
// and again in SettingsScreen's "no dead controls"). An offer whose
// button says "prévenez-moi", records that, and says thank you is not
// a dead control — it is a real answer to a real question, and the
// only way to know what a store would be worth before building one.
// A button that silently did nothing would break that rule, and this
// flag would be the wrong way to get there.
//
// When the store lands: flip HAS_STORE, and the offer's foot buys the
// pick instead of recording an interest in it. Nothing else here moves.
export const HAS_PAYWALL = false

// Where an offer can be opened from. The backend's note beside
// offer_view (backend/core/events.py) must name exactly these — every
// funnel query slices on this, so a door added on one side only is a
// silently-missing column in the dashboard. The profile was a door of
// its own until plan 143 made its pass's footer the door to the
// balance sheet, which is where the offer is reached from there now;
// rows recorded before that still carry `where: 'profile'`.
//
// The door decides the screen (offerScreen below, plan 172): a run
// stopped at zero gets the learner's own week; a Pro learner at one
// of the plan's ceilings, or asking from Settings, gets the step up to
// Max; every other door gets the 7-day trial.
export const SOURCES = Object.freeze({
  ONBOARDING: 'onboarding',   // the last boarding screen, under the pass
  BALANCE: 'balance',         // the balance sheet, off the HUD
  SETTINGS: 'settings',       // the settings list
  RUNOUT: 'runout',           // the run stopped at a zero balance
  // 'ride' was the reading ride's pass plate (plan 097) until plan 292.
  LIMIT: 'limit',             // a Pro learner at one of the plan's ceilings
  UPGRADE: 'upgrade',         // a Pro learner's Settings: "Passer à Max"
})

// The three offers (plan 172, the owner's canvas "Tsuji — the three
// offers"). DISCOVER sells Pro yearly's 7-day trial on what practice
// unlocks; WEEK sells Pro yearly on the learner's own week, the days
// the free refill stopped them; MAX sells the step up to Max, told by
// the ceiling the learner hit (LIMITS) or, from Settings, as the pass
// turning over.
export const SCREENS = Object.freeze({ DISCOVER: 'discover', WEEK: 'week', MAX: 'max' })
// The Pro ceilings a learner can hit, each its own Max screen:
// practice's fare, the photos and explanations a day, the new mock
// papers a month. Without one, the Max screen is Settings' upgrade.
export const LIMITS = Object.freeze(['practice', 'photos', 'explains', 'papers'])

/** Which of the three offers a door opens. */
export function offerScreen(source) {
  if (source === SOURCES.RUNOUT) return SCREENS.WEEK
  if (source === SOURCES.LIMIT || source === SOURCES.UPGRADE) return SCREENS.MAX
  return SCREENS.DISCOVER
}

/** The one pick each offer sells: Pro yearly (its trial, on DISCOVER),
 *  or Max yearly. */
export function offerPick(screen) {
  return screen === SCREENS.MAX ? { plan: 'max', billing: 'yearly' } : { plan: 'pro', billing: 'yearly' }
}

// ── The plans, as the owner priced them ────────────────────────
// Two paid plans and the free one (docs/business/tsuji-costs.xlsx, the
// "Pricing" and "Offer review" sheets). The strategy is one sentence:
// sell Pro yearly, and keep Max as the step up for a Pro learner who
// reaches a limit. So the free learner's two offers sell Pro yearly
// alone -- its trial, or "4,17 € a month" against twelve monthly payments
// -- and Max is shown only to a Pro learner (SCREENS above).
//
// Prices are the full-price tier, VAT included, and are what the offer
// prints until a store answers with the learner's own (the store sets a
// price per country, and the regional tiers of the pricing sheet ride
// on that, not on this table). Every one is a store price point (x.99).
//
// The prices are the owner's (docs/business/strategie-monetisation.md,
// "L'offre", plan 342): Pro 4,99 € a month or 49,99 € a year, Max 7,99 €
// or 69,99 €; the founders' first-year discount is the store's offer,
// not this table. Max's deck and card figures are what the server
// enforces (domain/credits.js's DECK_LIMITS and CARD_LIMITS, backend
// core/credits.py). Pro's are the offer as it was drawn, which predates
// plan 342 (the server gives Pro Max's decks and cards): the offer
// screen is redrawn with them when it is built. Nothing is sold before
// the store (HAS_STORE), so nothing here is a promise yet collected on.
//
// The allowances are the owner's decision (the sheet's "Offer review"):
// on Pro practice and the mock exams cost a credit a play, and the AI
// is rationed -- `photos` analysed and `explains` bought a day, `papers`
// newly generated a month; Max doubles the three and practice is
// included (`fare` 0).
export const CURRENCY = 'EUR'
export const PLAN_IDS = Object.freeze(['pro', 'max'])
export const BILLINGS = Object.freeze(['yearly', 'monthly'])
export const PLANS = Object.freeze({
  pro: Object.freeze({ yearly: 49.99, monthly: 4.99, decks: 30, cards: 400, photos: 10, explains: 15, papers: 4, fare: 1 }),
  max: Object.freeze({ yearly: 69.99, monthly: 7.99, decks: DECK_LIMITS.max, cards: CARD_LIMITS.max, photos: 20, explains: 30, papers: 8, fare: 0 }),
})
// Pro yearly's free trial, in days (the DISCOVER offer).
export const TRIAL_DAYS = 7

const cents = v => Math.round(v * 100) / 100

/** What a pick costs per charge: a year's price, or a month's. */
export function price(plan, billing) {
  return PLANS[plan][billing]
}

/** What a pick comes to a month -- a year's price spread over twelve. */
export function perMonth(plan, billing) {
  const p = PLANS[plan]
  return billing === 'yearly' ? cents(p.yearly / 12) : p.monthly
}

/** Pro yearly to Max yearly, a month: the difference the store prorates. */
export function upgradePerMonth() {
  return cents((PLANS.max.yearly - PLANS.pro.yearly) / 12)
}

/** Twelve months paid monthly: the figure the yearly price is set against. */
export function monthsOfYear(plan) {
  return cents(PLANS[plan].monthly * 12)
}

/**
 * The yearly price's saving over twelve monthly ones, in whole percent,
 * rounded DOWN: the tag says 16 % where the arithmetic says 16.5, never
 * more than the learner actually saves.
 */
export function yearlySaving(plan) {
  const p = PLANS[plan]
  return Math.floor((1 - p.yearly / (p.monthly * 12)) * 100 + 1e-9)
}

/**
 * A price in the learner's language: "49,99 €" / "€49.99", and a whole
 * amount without its cents ("5 €", not "5,00 €"). The year's price
 * spread over twelve is rounded to the cent first (perMonth): Pro's
 * 49,99 € a year is the "4,17 € a month" the offer leads with.
 */
export function formatPrice(amount, lang) {
  const whole = Number.isInteger(cents(amount))
  return new Intl.NumberFormat(intlLocale(lang), {
    style: 'currency',
    currency: CURRENCY,
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(amount)
}

/** A whole percent in the learner's language: "16 %" / "16%". */
export function formatPercent(n, lang) {
  return new Intl.NumberFormat(intlLocale(lang), {
    style: 'percent',
    maximumFractionDigits: 0,
  }).format(n / 100)
}

/** Whether the offer may be shown at all. */
export function offerable(credits) {
  if (!HAS_PAYWALL) return false
  // Never offer Max to someone already holding it (a `pass` is Max). A
  // Pro learner is offered the step up (SCREENS.MAX).
  return !(credits?.unlimited || credits?.plan === 'pass' || credits?.plan === 'max')
}
