import { describe, it, expect, vi, beforeEach } from 'vitest'

// 課金 (plan 354): the store shells' purchase, over a fake RevenueCat SDK.
// The real one is never loaded here: _reset() hands the module a fake.
const apiJson = vi.fn(async () => ({ plan: 'pro', synced: true }))
const refreshCredits = vi.fn()
let native = true

vi.mock('./platform', () => ({ isNative: () => native, nativePlatform: () => 'ios' }))
vi.mock('./api', () => ({ apiJson: (...a) => apiJson(...a) }))
vi.mock('../stores/credits', () => ({ refreshCredits: () => refreshCredits() }))

async function load() {
  vi.resetModules()
  vi.stubEnv('VITE_REVENUECAT_APPLE_KEY', 'appl_test')
  return import('./billing')
}

function fakeSdk(overrides = {}) {
  return {
    configure: vi.fn(async () => {}),
    logIn: vi.fn(async () => ({})),
    logOut: vi.fn(async () => ({})),
    purchasePackage: vi.fn(async () => ({})),
    restorePurchases: vi.fn(async () => ({})),
    getOfferings: vi.fn(async () => ({ current: null })),
    ...overrides,
  }
}

beforeEach(() => {
  native = true
  apiJson.mockClear()
  refreshCredits.mockClear()
})

describe('where a plan can be bought', () => {
  it('needs a store shell and its key', async () => {
    const billing = await load()
    expect(billing.storeKey('ios')).toBe('appl_test')
    expect(billing.storeKey('web')).toBe('')
    expect(billing.storeKey('android', { android: '' })).toBe('')
    expect(billing.canBuy()).toBe(true)
    native = false
    expect(billing.canBuy()).toBe(false)
  })
})

describe('the offering', () => {
  it('reads the four packages by their identifiers and skips the rest', async () => {
    const { readOffering } = await load()
    const pkg = (identifier, price) => ({ identifier, product: { priceString: `${price} €`, price, currencyCode: 'EUR' } })
    const read = readOffering({ availablePackages: [pkg('pro_yearly', 49.99), pkg('max_monthly', 7.99), pkg('$rc_weekly', 1)] })
    expect(read.pro.yearly).toMatchObject({ price: '49.99 €', amount: 49.99, currency: 'EUR' })
    expect(read.max.monthly.amount).toBe(7.99)
    expect(read.pro.monthly).toBeNull()
    expect(readOffering(null)).toEqual({ pro: { yearly: null, monthly: null }, max: { yearly: null, monthly: null } })
  })
})

describe('a purchase', () => {
  it('names the learner to the store, then asks the server to read it', async () => {
    const billing = await load()
    const sdk = fakeSdk()
    billing._reset(sdk)
    expect(await billing.buy('user-1', { token: 't' }, { identifier: 'pro_yearly' })).toBe('bought')
    expect(sdk.configure).toHaveBeenCalledWith({ apiKey: 'appl_test', appUserID: 'user-1' })
    expect(apiJson).toHaveBeenCalledWith('/api/billing/sync', { token: 't' }, { method: 'POST' })
    expect(refreshCredits).toHaveBeenCalled()
  })

  it('tells a closed sheet from a failure and syncs neither', async () => {
    const billing = await load()
    billing._reset(fakeSdk({ purchasePackage: vi.fn(async () => { throw Object.assign(new Error('x'), { userCancelled: true }) }) }))
    expect(await billing.buy('user-1', null, {})).toBe('cancelled')
    billing._reset(fakeSdk({ purchasePackage: vi.fn(async () => { throw new Error('store down') }) }))
    expect(await billing.buy('user-1', null, {})).toBe('failed')
    expect(apiJson).not.toHaveBeenCalled()
  })

  it('logs in the next account rather than buying for the last one', async () => {
    const billing = await load()
    const sdk = fakeSdk()
    billing._reset(sdk)
    await billing.restore('user-1', null)
    await billing.restore('user-2', null)
    expect(sdk.configure).toHaveBeenCalledTimes(1)
    expect(sdk.logIn).toHaveBeenCalledWith({ appUserID: 'user-2' })
  })

  it('sells nothing on the web', async () => {
    const billing = await load()
    native = false
    billing._reset(fakeSdk())
    expect(await billing.buy('user-1', null, {})).toBe('failed')
  })
})
