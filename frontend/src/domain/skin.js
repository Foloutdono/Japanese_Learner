// ── 衣替え — the app's two styles (plan 360) ─────────────────────
// The station (sumi, washi, gold: the app as it always was) and Dream
// lake (the owner's pick A of the canvas "Tsuji — Y2K handheld skin":
// smoked and milk plastic, lime gel, an iridescent disc over a lake).
// A style is a look and its sounds, nothing else: the same screens, the
// same words, the same order. Each is drawn by night and by day, so the
// style and the theme (stores/theme.js) are two answers and never one.
//
// <html data-skin="dream"> is the whole switch: the 夢 section of
// index.css reads it, and so do the sounds (lib/audio/voices.js). The
// station carries no attribute, so what is drawn without one is what
// was drawn before. Pure: index.html's first-paint script carries a
// copy, held equal by skin.test.js, and backend/routes/profile.py's
// UI_SKINS is the server's.

export const SKINS = ['station', 'dream']
export const DEFAULT_SKIN = 'station'

/** The browser's own chrome over the app (theme-color, the shells'
 *  status bar), per style and theme: the ground of the screen's head. */
export const CHROME_COLOR = {
  station: { dark: '#0a0c1b', light: '#14294f' },
  dream: { dark: '#0a1e60', light: '#f1faff' },
}

/** Whether that head is dark, and what is written on it light: the
 *  station's is dyed in both themes (plan 369), the lake's by night. */
export const darkChrome = (skin, theme) => !(skin === 'dream' && theme === 'light')

export function chromeColor(skin, theme) {
  const of = CHROME_COLOR[skin] ?? CHROME_COLOR[DEFAULT_SKIN]
  return of[theme] ?? of.dark
}
