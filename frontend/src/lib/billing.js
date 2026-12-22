// ── 課金 — buying a plan in the store shells (plan 354) ────────────
// The App Store and Google Play sell Pro and Max through RevenueCat's
// SDK (@revenuecat/purchases-capacitor, ADR 0024). The learner is known
// to RevenueCat by their Supabase user id, the same id the server keys
// every row on, so RevenueCat's webhook names the learner it is about
// and the server reads their entitlements back (core/store_billing.py).
// Nothing else of the learner is given to it: no name, no address, no
// attribute.
//
// Native only, and only once a store's key is set: the web sells
// nothing yet, and the SDK is imported dynamically once isNative() has
// said yes, so the web bundle never carries it and a web test never
// loads it (lib/platform.js's rule). Nothing in the app offers a
// purchase while domain/credits.js's HAS_STORE is false; this module is
// what it will call.
//
// After a purchase or a restore the server is asked to read the
// entitlements at once (POST /api/billing/sync), so the plan is the
// learner's before the webhook lands, and the credits are read again.
import { isNative, nativePlatform } from './platform'
import { apiJson } from './api'
import { refreshCredits } from '../stores/credits'

// RevenueCat's public SDK keys, one per store: public by design (they
// can list products and make purchases for the device's user, nothing
// more), so they live in .env.native beside the Supabase anon key.
const KEYS = {
  ios: import.meta.env.VITE_REVENUECAT_APPLE_KEY ?? '',
  android: import.meta.env.VITE_REVENUECAT_GOOGLE_KEY ?? '',
}

// The packages of RevenueCat's current offering, by the identifiers set
// on them in its dashboard, and the plan and billing each one is.
export const PACKAGES = Object.freeze({
  pro_yearly: Object.freeze(['pro', 'yearly']),
  pro_monthly: Object.freeze(['pro', 'monthly']),
  max_yearly: Object.freeze(['max', 'yearly']),
  max_monthly: Object.freeze(['max', 'monthly']),
})

/** The store key this shell would use: '' on the web or while unset. */
export function storeKey(platform = nativePlatform(), keys = KEYS) {
  return keys[platform] || ''
}

/** Whether a plan can be bought here: a store shell with its key set. */
export function canBuy() {
  return isNative() && Boolean(storeKey())
}

let sdk = null
let configuredFor = null

async function purchasesFor(userId) {
  if (!userId) throw new Error('billing: no learner')
  if (!canBuy()) throw new Error('billing: no store here')
  if (!sdk) sdk = (await import('@revenuecat/purchases-capacitor')).Purchases
  if (configuredFor === null) {
    await sdk.configure({ apiKey: storeKey(), appUserID: userId })
    configuredFor = userId
  } else if (configuredFor !== userId) {
    // Another account signed in on the same device: its purchases are
    // its own, never the last learner's.
    await sdk.logIn({ appUserID: userId })
    configuredFor = userId
  }
  return sdk
}

/**
 * The plans on sale, as the store prices them for this learner:
 * { pro: { yearly, monthly }, max: { yearly, monthly } }, each
 * { price: "49,99 €", amount: 49.99, currency: "EUR", pkg }, or null
 * for a package the offering lacks. `pkg` is what buy() takes.
 */
export function readOffering(offering) {
  const out = { pro: { yearly: null, monthly: null }, max: { yearly: null, monthly: null } }
  for (const pkg of offering?.availablePackages ?? []) {
    const slot = PACKAGES[pkg?.identifier]
    const product = pkg?.product
    if (!slot || !product) continue
    const [plan, billing] = slot
    out[plan][billing] = {
      price: product.priceString,
      amount: product.price,
      currency: product.currencyCode,
      pkg,
    }
  }
  return out
}

export async function offer(userId) {
  const purchases = await purchasesFor(userId)
  const { current } = await purchases.getOfferings()
  return readOffering(current)
}

async function syncServer(session) {
  let answer = null
  try {
    answer = await apiJson('/api/billing/sync', session, { method: 'POST' })
  } catch {
    // The webhook brings the plan anyway, a minute or so later.
  }
  refreshCredits()
  return answer
}

/** A store's error said the learner closed its sheet. */
export function cancelled(err) {
  return err?.userCancelled === true || err?.code === '1' || err?.code === 1
    || err?.code === 'PURCHASE_CANCELLED_ERROR'
}

/**
 * Buy a package from offer(): 'bought' (the server has been asked to
 * read it), 'cancelled' (the learner closed the store's sheet) or
 * 'failed'. Never throws.
 */
export async function buy(userId, session, pkg) {
  try {
    const purchases = await purchasesFor(userId)
    await purchases.purchasePackage({ aPackage: pkg })
  } catch (err) {
    return cancelled(err) ? 'cancelled' : 'failed'
  }
  await syncServer(session)
  return 'bought'
}

/** The store's "Restore purchases": what this store account bought,
 *  brought back to this learner. 'restored' or 'failed'. */
export async function restore(userId, session) {
  try {
    const purchases = await purchasesFor(userId)
    await purchases.restorePurchases()
  } catch {
    return 'failed'
  }
  await syncServer(session)
  return 'restored'
}

/** Forget the configured learner (a sign-out). */
export async function forgetLearner() {
  if (!sdk || configuredFor === null) return
  try {
    await sdk.logOut()
  } catch {
    // An anonymous RevenueCat user cannot log out; nothing to forget.
  }
  configuredFor = null
}

// Tests only: start from an unconfigured SDK.
export function _reset(fake = null) {
  sdk = fake
  configuredFor = null
}
