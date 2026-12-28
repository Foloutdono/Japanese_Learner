import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { guardDom } from './lib/domGuard'
// ── The faces, shipped with the app (plan 065) ──
// Space Grotesk carries every Latin string, Noto Serif JP the names and
// headings (--font-serif), Noto Sans JP the readings and specimens
// (--font-jp). These replace the Google Fonts @import that opened
// index.css, so the app renders the same offline and in the native
// shell. Weight 400 of Space Grotesk must stay: see the html, body,
// #root rule in index.css for what silently happens without it. The
// Noto files are the sliced builds — one @font-face per unicode-range,
// fetched only for glyphs a page actually draws — not the single
// japanese-*.css file, which is the whole font at once.
import '@fontsource/space-grotesk/latin-400.css'
import '@fontsource/space-grotesk/latin-500.css'
// 600: the gate button's word (plan 191's boards set it at 600).
import '@fontsource/space-grotesk/latin-600.css'
import '@fontsource/space-grotesk/latin-700.css'
import '@fontsource/noto-serif-jp/600.css'
import '@fontsource/noto-serif-jp/700.css'
// 900: the day's seal and the milestone tickets' 七日 / 一ヶ月 (plan 191),
// sliced like the others, so only the glyphs a ticket prints are fetched.
import '@fontsource/noto-serif-jp/900.css'
import '@fontsource/noto-sans-jp/400.css'
import '@fontsource/noto-sans-jp/500.css'
import '@fontsource/noto-sans-jp/700.css'
import './index.css'
import { DreamFlow } from './components/chrome/DreamFlow'
import App from './App.jsx'
import NativeReturn from './screens/NativeReturn.jsx'
import { isNativeReturn } from './lib/nativeReturn'
import { registerSW } from 'virtual:pwa-register'
import { swUpdate } from './stores/swUpdate'
import { isNative } from './lib/platform'
import { takeEntry } from './lib/frontEntry'
import { noteArrival, noteReferral } from './lib/arrival'
import { loadSkinFaces } from './stores/skin'
import { installOffline } from './lib/offline'

// The dead-bundle guard in index.html sets this before reloading; that
// this module is running at all is the proof it worked, and clearing it
// lets a later stale load in the same tab get its one retry too.
try { sessionStorage.removeItem('jp-bundle-reload') } catch { /* private mode */ }

// Before the first render: a page a translator or an extension rewrote
// must not take the whole app down on the next change of text.
guardDom()

// With no connection the device answers for the server what it can (plan
// 371), from the first request on.
installOffline()

// The style index.html put on before the first paint (plan 360) asks for
// its faces now rather than when the first screen draws them.
loadSkinFaces()

// 入口 (plan 313): a link straight into the app notes where it came from,
// as the landing page does for everyone it forwards (lib/arrival.js).
noteArrival({ search: window.location.search, referrer: document.referrer, page: isNative() ? null : 'app' })
noteReferral({ search: window.location.search })

// ── The service worker (plan 065) ──
// Web build only. vite-plugin-pwa is disabled for the native mode (a
// custom-scheme WebView has no worker, and the bundle IS the app) and
// for dev, and the virtual module is then a no-op — this guard is the
// belt to that brace.
//
// The worker no longer parks waiting to be let in (pwa.workbox.js): it
// installs and takes over, because the code that used to let it in was
// this file, and a worker serving a document whose bundle 404s is
// holding shut the only door to itself. What the learner still chooses
// is the RELOAD, offered by the ダイヤ改正 note
// (components/ui/UpdateToast.jsx) — a reload behind their back mid-exam
// would race the exam draft.
//
// Two signals, because either can be the one that arrives:
//   onNeedRefresh — a worker is parked, and only a SKIP_WAITING message
//     promotes it, which is what updateSW(true) sends. Ours does not
//     park, but a generation that predates that change can.
//   controllerchange — a new worker has claimed this page, and the
//     running bundle is now the odd one out. A plain reload is the
//     whole fix. Guarded on having been controlled already: the first
//     visit's claim is the app arriving, not an update.
if (import.meta.env.MODE !== 'native' && 'serviceWorker' in navigator) {
  const updateSW = registerSW({
    onNeedRefresh() { swUpdate.offer(() => updateSW(true)) },
    onRegisterError(err) { console.warn('[sw] registration failed', err) },
  })
  const wasControlled = Boolean(navigator.serviceWorker.controller)
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (wasControlled) swUpdate.offer(() => window.location.reload())
  })
}

// ── The shell (plan 076) ──
// Inside the Capacitor WebView the bridge module is loaded -- and only
// there: lib/native.js and every plugin stay out of the web bundle.
// It wires the status bar to the theme; the splash hides once
// screens/AppLoading.jsx has painted.
if (isNative()) {
  import('./lib/native').then(n => n.initNative()).catch(() => {})
}

// ── 改札の戻り (lib/nativeReturn.js) ──
// The shell's Google round trip lands on this origin before going
// home. That load is not the app's to boot: no session check, no
// gate, no boarding in a browser tab that is about to close — just
// the forward to the deep link, and a button for a browser that
// will not follow a custom scheme on its own.
const passingThrough = isNativeReturn(window.location.href)

// ── 正面口 (lib/frontEntry.js) ──
// Board pressed on the landing page: read here, once, before StrictMode
// can call App's initialisers twice, and taken off the address.
const front = passingThrough ? undefined : takeEntry()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {passingThrough ? <NativeReturn /> : <><DreamFlow /><App front={front} /></>}
  </StrictMode>,
)
