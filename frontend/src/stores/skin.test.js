// ── The style is kept as the language is (plan 360) ───────────────
//
// What must hold is langChoice.test.js's: a choice reaches the account,
// the account's answer reaches a device that forgot, a choice only this
// device holds goes up instead of being overwritten, and a write that
// failed is not lost. And one more: a style looked at is not a choice.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const apiJson = vi.fn(() => Promise.resolve({}))
vi.mock('../lib/api', () => ({ apiJson }))
vi.mock('../skin/faces', () => ({}))

const store = new Map()
globalThis.window = {
  localStorage: {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k),
  },
}
const attrs = new Map([['data-theme', 'dark']])
const meta = { content: null, setAttribute(_, v) { this.content = v } }
globalThis.document = {
  documentElement: {
    getAttribute: k => attrs.get(k) ?? null,
    setAttribute: (k, v) => attrs.set(k, v),
    removeAttribute: k => attrs.delete(k),
  },
  querySelector: () => meta,
}

const { savedSkin, currentSkin, previewSkin, rememberSkin, syncSkin } = await import('./skin')
const { CHROME_COLOR } = await import('../domain/skin')
const session = { access_token: 't' }
const wrote = skin => expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ uiSkin: skin }) })

beforeEach(() => {
  store.clear()
  attrs.delete('data-skin')
  apiJson.mockReset()
  apiJson.mockImplementation(() => Promise.resolve({}))
})

describe('a style', () => {
  it('is one attribute on the document, and the station is none', () => {
    expect(currentSkin()).toBe('station')
    previewSkin('dream')
    expect(attrs.get('data-skin')).toBe('dream')
    expect(currentSkin()).toBe('dream')
    expect(meta.content).toBe(CHROME_COLOR.dream.dark)
    previewSkin('station')
    expect(attrs.has('data-skin')).toBe(false)
    expect(meta.content).toBe(CHROME_COLOR.station.dark)
  })

  it('looked at is not chosen', async () => {
    previewSkin('dream')
    await Promise.resolve()
    expect(savedSkin()).toBeNull()
    expect(apiJson).not.toHaveBeenCalled()
  })

  it('chosen is worn, kept on the device and written to the account', async () => {
    rememberSkin('dream', session)
    expect(currentSkin()).toBe('dream')
    expect(savedSkin()).toBe('dream')
    await vi.waitFor(() => expect(apiJson).toHaveBeenCalledWith('/api/profile/learning', session, wrote('dream')))
    await vi.waitFor(() => expect(store.has('jp-skin-pending')).toBe(false))
  })

  it('chosen before there is an account waits on the device', async () => {
    rememberSkin('dream', null)
    await Promise.resolve()
    expect(savedSkin()).toBe('dream')
    expect(store.get('jp-skin-pending')).toBe('1')
    expect(apiJson).not.toHaveBeenCalled()
  })

  it('the app does not have is ignored', () => {
    rememberSkin('psp', session)
    previewSkin('psp')
    expect(savedSkin()).toBeNull()
    expect(currentSkin()).toBe('station')
  })
})

describe('the boot', () => {
  it('gives a device that forgot the account\'s style back', () => {
    syncSkin('dream', session)
    expect(currentSkin()).toBe('dream')
    expect(savedSkin()).toBe('dream')
    expect(apiJson).not.toHaveBeenCalled()
  })

  it('follows the account over an older answer of this device', () => {
    store.set('jp-skin', 'dream')
    syncSkin('station', session)
    expect(currentSkin()).toBe('station')
    expect(savedSkin()).toBe('station')
  })

  it('carries up a choice the account has not heard', async () => {
    store.set('jp-skin', 'dream')
    syncSkin(null, session)
    await vi.waitFor(() => expect(apiJson).toHaveBeenCalledWith('/api/profile/learning', session, wrote('dream')))
    expect(savedSkin()).toBe('dream')
  })

  it('tries again a write that failed, rather than losing it to the account\'s old answer', async () => {
    apiJson.mockImplementation(() => Promise.reject(new Error('offline')))
    rememberSkin('dream', session)
    await vi.waitFor(() => expect(apiJson).toHaveBeenCalledTimes(1))
    await Promise.resolve()
    expect(store.get('jp-skin-pending')).toBe('1')
    apiJson.mockImplementation(() => Promise.resolve({}))
    syncSkin('station', session)
    await vi.waitFor(() => expect(apiJson).toHaveBeenCalledTimes(2))
    expect(apiJson).toHaveBeenLastCalledWith('/api/profile/learning', session, wrote('dream'))
    expect(savedSkin()).toBe('dream')
    await vi.waitFor(() => expect(store.has('jp-skin-pending')).toBe(false))
  })

  // The landing page's sign-in opens the app in the page's own style
  // (index.html): nobody chose it, so it is kept nowhere.
  it('gives a learner who never chose the station back, once the boarding is behind them', () => {
    previewSkin('dream')
    syncSkin(null, session, { boarding: true })
    expect(currentSkin()).toBe('dream')
    syncSkin(null, session)
    expect(currentSkin()).toBe('station')
    expect(savedSkin()).toBeNull()
    expect(apiJson).not.toHaveBeenCalled()
  })

  it('leaves the device alone when the server says nothing of it, or something else', () => {
    store.set('jp-skin', 'dream')
    syncSkin(undefined, session)
    syncSkin('a-style-of-another-year', session)
    expect(savedSkin()).toBe('dream')
    expect(apiJson).not.toHaveBeenCalled()
  })
})
