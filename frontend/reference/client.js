// ── 辞書 — the reference pages' one script (plan 365) ──
// The pages are whole without it. It sounds a kana that is pressed, the
// app's own clip at the app's own volume, and tells the app which
// language was read here, as the landing page does (landing.js).
const lang = document.documentElement.lang

// The page a missing address is answered by holds the four languages:
// the one the address names is shown alone, else the browser's.
const asked = location.pathname.split('/')[1]
const said = [...document.querySelectorAll('[data-lang]')]
if (said.length) {
  const own = [asked, (navigator.language || '').slice(0, 2), 'en'].find(code => said.some(s => s.dataset.lang === code))
  for (const s of said) s.hidden = s.dataset.lang !== own
  document.documentElement.lang = own
}

// A visitor who read this page in Spanish boards in Spanish, unless they
// have already chosen a language in the app.
for (const link of document.querySelectorAll('[data-board]')) {
  link.addEventListener('click', () => {
    try {
      if (!localStorage.getItem('lang')) localStorage.setItem('lang', lang)
    } catch { /* storage refused: the app follows the device's language */ }
  })
}

const keys = document.querySelectorAll('[data-clip]')
if (keys.length) {
  const tap = document.querySelector('.tap')
  if (tap) tap.hidden = false
  let playing = null
  for (const key of keys) {
    key.addEventListener('click', () => {
      playing?.pause()
      playing = new Audio(`/sounds/kanas/${key.dataset.clip}.mp3?v=KANA_REV`)
      playing.play().catch(() => {})
    })
  }
}

// The language menu closes on a press outside it, and on Escape.
const menu = document.querySelector('.lmenu')
if (menu) {
  document.addEventListener('click', e => { if (!menu.contains(e.target)) menu.open = false })
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !menu.open) return
    menu.open = false
    menu.querySelector('summary').focus()
  })
}
