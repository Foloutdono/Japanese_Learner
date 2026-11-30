import { describe, it, expect } from 'vitest'
import {
  PLANS, PLAN_IDS, BILLINGS, SOURCES, SCREENS, LIMITS, TRIAL_DAYS,
  offerScreen, offerPick, upgradePerMonth,
  price, perMonth, monthsOfYear, yearlySaving, formatPrice, formatPercent,
} from './paywall'
import { PASS_DECKS, PASS_CARDS, DECK_LIMITS, CARD_LIMITS } from './credits'

// ── The plans, as the owner priced them ─────────────────────────
// The strategy the offer is drawn to (docs/business/tsuji-costs.xlsx;
// the prices are docs/business/strategie-monetisation.md's, plan 342):
// Pro yearly is the headline at "4,17 € a month" with its saving, Pro
// monthly the anchor, Max the step up a Pro learner is offered at a
// ceiling (plan 172). These pin the arithmetic the screens print, so a
// price changed in one place cannot leave a stale saving or per-month
// figure in another.
const nbsp = s => s.replace(/[\u00a0\u202f]/g, ' ')

describe('the three offers', () => {
  it('opens the screen each door names', () => {
    expect(offerScreen(SOURCES.RUNOUT)).toBe(SCREENS.WEEK)
    expect(offerScreen(SOURCES.LIMIT)).toBe(SCREENS.MAX)
    expect(offerScreen(SOURCES.UPGRADE)).toBe(SCREENS.MAX)
    for (const door of [SOURCES.ONBOARDING, SOURCES.BALANCE, SOURCES.SETTINGS]) {
      expect(offerScreen(door), door).toBe(SCREENS.DISCOVER)
    }
  })

  it('sells Pro yearly to a free learner and Max yearly to a Pro one', () => {
    expect(offerPick(SCREENS.DISCOVER)).toEqual({ plan: 'pro', billing: 'yearly' })
    expect(offerPick(SCREENS.WEEK)).toEqual({ plan: 'pro', billing: 'yearly' })
    expect(offerPick(SCREENS.MAX)).toEqual({ plan: 'max', billing: 'yearly' })
  })

  it("names Pro's four ceilings, each one Max doubles or lifts", () => {
    expect(LIMITS).toEqual(['practice', 'photos', 'explains', 'papers'])
    expect(PLANS.max.photos).toBe(2 * PLANS.pro.photos)
    expect(PLANS.max.explains).toBe(2 * PLANS.pro.explains)
    expect(PLANS.max.papers).toBe(2 * PLANS.pro.papers)
    expect(PLANS.pro.fare).toBe(1)
    expect(PLANS.max.fare).toBe(0)
    expect(TRIAL_DAYS).toBe(7)
  })

  it("prints the step up as the year's difference, a month", () => {
    // (69.99 - 49.99) / 12
    expect(upgradePerMonth()).toBe(1.67)
  })
})

describe('the plans', () => {
  it('prices every plan on a store price point', () => {
    for (const id of PLAN_IDS) {
      for (const billing of BILLINGS) {
        const cents = Math.round(price(id, billing) * 100)
        expect(cents % 100, `${id} ${billing}`).toBe(99)
      }
    }
  })

  it('prints Max with the limits the server enforces for it', () => {
    expect(PLANS.max.decks).toBe(PASS_DECKS)
    expect(PLANS.max.cards).toBe(PASS_CARDS)
    expect(PLANS.max.decks).toBe(DECK_LIMITS.max)
    expect(PLANS.max.cards).toBe(CARD_LIMITS.max)
  })

})

describe('the arithmetic', () => {
  it('spreads a year over twelve months, to the cent', () => {
    expect(perMonth('pro', 'yearly')).toBe(4.17)
    expect(perMonth('max', 'yearly')).toBe(5.83)
    expect(perMonth('pro', 'monthly')).toBe(4.99)
  })

  it('sets the yearly price against twelve monthly ones', () => {
    expect(monthsOfYear('pro')).toBe(59.88)
    expect(monthsOfYear('max')).toBe(95.88)
  })

  it('rounds the saving down, never promising more than it is', () => {
    // 1 - 49.99 / 59.88 = 16.52 %
    expect(yearlySaving('pro')).toBe(16)
    // 1 - 69.99 / 95.88 = 27.00 %
    expect(yearlySaving('max')).toBe(27)
  })
})

describe('formatPrice', () => {
  it('writes a price in the learner\'s language', () => {
    expect(nbsp(formatPrice(49.99, 'fr'))).toBe('49,99 €')
    expect(formatPrice(49.99, 'en')).toBe('€49.99')
    expect(nbsp(formatPrice(perMonth('pro', 'yearly'), 'fr'))).toBe('4,17 €')
  })

  it('drops the cents of a whole amount', () => {
    expect(nbsp(formatPrice(5, 'fr'))).toBe('5 €')
    expect(formatPrice(5, 'en')).toBe('€5')
    expect(formatPrice(5.83, 'en')).toBe('€5.83')
  })

  it('writes the saving as a percent the way each language does', () => {
    expect(nbsp(formatPercent(44, 'fr'))).toBe('44 %')
    expect(formatPercent(44, 'en')).toBe('44%')
  })
})
