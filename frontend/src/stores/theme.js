import { useEffect, useState } from 'react'
import { track } from '../lib/track'
import { chromeColor } from '../domain/skin'

// ── The theme choice (plan 074) ──────────────────────────────
// Three-valued — dark, light, or auto — while the <html data-theme>
// attribute stays two-valued (the stylesheet only knows light and
// dark). Auto is simply "no saved key": index.html's blocking script
// already falls through to the OS preference when the key is absent,
// so an auto choice needs no new bootstrap — only the control has to
// stop freezing the OS answer into localStorage. Lifted out of the
// retired NavControls' ThemeToggle so Settings › Display draws it on
// the canvas's service cards.
const THEME_KEY = 'jp-theme'

// The browser's own chrome (the installed app's status bar) takes the
// colour of the style's ground in this theme (domain/skin.js).
export function applyThemeAttribute(theme) {
  const root = document.documentElement
  root.setAttribute('data-theme', theme)
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', chromeColor(root.getAttribute('data-skin'), theme))
}

export function osTheme() {
  return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
}

export function getThemeChoice() {
  if (typeof window === 'undefined') return 'auto'
  try {
    const saved = window.localStorage.getItem(THEME_KEY)
    if (saved === 'light' || saved === 'dark') return saved
  } catch { /* private mode — treat as auto */ }
  return 'auto'
}

// Applies a choice, but only for changes made here. The initial value
// is already on <html> (see index.html) — writing it back on mount is
// what used to freeze a detected OS preference into an explicit saved
// choice, so later OS changes stopped being honoured.
export function setThemeChoice(next) {
  track('setting_change', { setting: 'theme', value: next })   // plan 218
  try {
    if (next === 'auto') window.localStorage.removeItem(THEME_KEY)
    else window.localStorage.setItem(THEME_KEY, next)
  } catch { /* private mode — the attribute below still applies */ }
  applyThemeAttribute(next === 'auto' ? osTheme() : next)
}

/** The theme on the screen now, light or dark, live: for what is drawn
 *  from a picture rather than from the sheet's tokens (plan 358). */
export function useShownTheme() {
  const [shown, setShown] = useState(() => document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark')
  useEffect(() => {
    const root = document.documentElement
    const read = () => setShown(root.getAttribute('data-theme') === 'light' ? 'light' : 'dark')
    read()
    const watch = new MutationObserver(read)
    watch.observe(root, { attributes: true, attributeFilter: ['data-theme'] })
    return () => watch.disconnect()
  }, [])
  return shown
}

export function useThemeChoice() {
  const [choice, setChoice] = useState(getThemeChoice)

  // While the choice is auto, a live OS flip must land without a
  // reload — the blocking script only runs at load time.
  useEffect(() => {
    if (choice !== 'auto' || !window.matchMedia) return
    const mq = window.matchMedia('(prefers-color-scheme: light)')
    const follow = () => applyThemeAttribute(osTheme())
    mq.addEventListener('change', follow)
    return () => mq.removeEventListener('change', follow)
  }, [choice])

  return [choice, next => { setThemeChoice(next); setChoice(next) }]
}
