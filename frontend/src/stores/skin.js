import { useSyncExternalStore } from 'react'
import { SKINS, DEFAULT_SKIN, chromeColor } from '../domain/skin'

// ── 衣替え — the style, kept (plan 360) ─────────────────────────
// Chosen at the boarding or in Réglages › Affichage, and kept the way
// the language is (lib/langChoice.js has the reasons): on the device,
// which the first paint reads before anything else (index.html), and on
// the account (user_profiles.ui_skin), which a cleared browser or a new
// phone reads back at boot. A write that did not reach the account
// stays pending and wins at the next boot; nothing but the learner's own
// choice ever moves it.
//
// `previewSkin` draws a style without keeping it: the boarding turns the
// whole screen to the style just touched, and the choice is kept there
// and then by `rememberSkin`.

const KEY = 'jp-skin'
const PENDING_KEY = 'jp-skin-pending'

const listeners = new Set()

function get(key) {
  try { return window.localStorage.getItem(key) } catch { return null }
}
function put(key, value) {
  try { window.localStorage.setItem(key, value) } catch { /* private mode: this tab only */ }
}
function drop(key) {
  try { window.localStorage.removeItem(key) } catch { /* nothing to clear */ }
}

/** The style chosen on this device, or null if never. */
export function savedSkin() {
  const saved = typeof window === 'undefined' ? null : get(KEY)
  return SKINS.includes(saved) ? saved : null
}

/** The style on the screen now. */
export function currentSkin() {
  if (typeof document === 'undefined') return DEFAULT_SKIN
  const on = document.documentElement?.getAttribute?.('data-skin')
  return SKINS.includes(on) ? on : DEFAULT_SKIN
}

// The style's faces, fetched only by who wears it (skin/faces.js).
let faces = null
export function loadSkinFaces(skin = currentSkin()) {
  if (skin !== 'dream') return Promise.resolve()
  faces ??= import('../skin/faces').catch(() => { faces = null })
  return faces
}

function apply(skin) {
  const root = document.documentElement
  if (skin === DEFAULT_SKIN) root.removeAttribute('data-skin')
  else root.setAttribute('data-skin', skin)
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', chromeColor(skin, root.getAttribute('data-theme')))
  loadSkinFaces(skin)
  listeners.forEach(fn => fn())
}

function writeAccount(skin, session) {
  return import('../lib/api').then(({ apiJson }) => apiJson('/api/profile/learning', session, {
    method: 'PATCH',
    body: JSON.stringify({ uiSkin: skin }),
  })).then(
    () => { if (get(KEY) === skin) drop(PENDING_KEY) },
    () => { /* stays pending; the next boot's syncSkin writes it again */ },
  )
}

/** Draw a style without keeping it. */
export function previewSkin(skin) {
  if (SKINS.includes(skin)) apply(skin)
}

/**
 * The learner's choice: this device at once, and the account when there
 * is a session to write it with (`session` may be a promise).
 */
export function rememberSkin(skin, session) {
  if (!SKINS.includes(skin)) return
  put(KEY, skin)
  put(PENDING_KEY, '1')
  apply(skin)
  Promise.resolve(session).then(s => { if (s) return writeAccount(skin, s) }).catch(() => {})
}

/**
 * On boot, with the profile's `uiSkin` (undefined from a server older
 * than the style). The account's answer wins, except where this device
 * holds a choice the account has not heard: that one goes up.
 * A learner past the boarding who has never chosen wears the station,
 * whatever the landing page's sign-in was drawn in (index.html); one
 * still boarding is about to be asked.
 */
export function syncSkin(accountSkin, session, { boarding = false } = {}) {
  if (accountSkin !== null && !SKINS.includes(accountSkin)) return
  const local = savedSkin()
  if (accountSkin === null && !local) {
    if (!boarding && currentSkin() !== DEFAULT_SKIN) apply(DEFAULT_SKIN)
    return
  }
  if (local && (accountSkin === null || get(PENDING_KEY) === '1')) {
    if (local !== accountSkin) writeAccount(local, session)
    else drop(PENDING_KEY)
    return
  }
  if (accountSkin && accountSkin !== local) {
    put(KEY, accountSkin)
    apply(accountSkin)
  }
}

function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) }

/** The style on the screen, live. */
export function useSkin() {
  return useSyncExternalStore(subscribe, currentSkin, () => DEFAULT_SKIN)
}
