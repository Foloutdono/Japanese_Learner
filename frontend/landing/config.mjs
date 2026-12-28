// ── 辻 — the landing page's settings (plan 167) ────────────────
// Everything that will change once the page leaves its preview address
// is here, and only here: `npm run landing` regenerates the pages from
// it (frontend/landing/README.md).
import { readFileSync } from 'node:fs'
import { BOARD_PARAM, SIGNIN_PARAM } from '../src/lib/frontEntry.js'

// The web origin the canonical, hreflang, sitemap and share-card URLs
// are written against: the custom domain, tsuji.app.
export const SITE_ORIGIN = 'https://tsuji.app'

// Where each language's page is served: the French page is the site's
// `/`, the English one `/en`, the Spanish one `/es` (plan 302). The files
// stay under public/landing/ and vercel.json rewrites the addresses to
// them, since a file named public/index.html would stand in the app's way
// in `npm run dev`.
export const PAGES = {
  fr: { lang: 'fr', path: '/', out: 'public/landing/index.html', ogLocale: 'fr_FR', ogImage: '/landing/og-fr.jpg' },
  en: { lang: 'en', path: '/en', out: 'public/landing/en/index.html', ogLocale: 'en_GB', ogImage: '/landing/og-en.jpg' },
  es: { lang: 'es', path: '/es', out: 'public/landing/es/index.html', ogLocale: 'es_ES', ogImage: '/landing/og-es.jpg' },
}
// Each language by its own name, for the phone header's menu and the
// footer's links to the others.
export const LANG_NAMES = { fr: 'Français', en: 'English', es: 'Español' }
// The page a visitor whose language is none of these is sent to by a
// search engine (hreflang's x-default): English (plan 365), as the app
// itself starts for them (src/lib/locale.js). It was French, for no
// better reason than French being the page at `/`.
export const DEFAULT_LANG = 'en'

// The app's front door, now that `/` is this page: Se connecter leads
// there (Embarquer to BOARD_ENTRY, below), and the page sends a
// signed-in visitor and every sign-in's return there before it paints
// (page.mjs's FORWARD). Signed out it shows the Welcome; signed in it
// routes as `/` does in the app, to the first ride when it is due, else
// the day's gate (src/App.jsx).
export const APP_ENTRY = '/app'

// Where Embarquer leads: the app with Board already pressed, so it
// mints the guest pass at once and opens the boarding on its first
// question, the name, rather than on its own Welcome, which would ask
// the visitor to board a second time (src/lib/frontEntry.js). Se
// connecter leads to SIGNIN_ENTRY, below.
export const BOARD_ENTRY = `${APP_ENTRY}?${BOARD_PARAM}`

// Where Se connecter leads: the app with its sign-in form already open,
// not its Welcome, which would ask the visitor to press Se connecter a
// second time (src/lib/frontEntry.js).
export const SIGNIN_ENTRY = `${APP_ENTRY}?${SIGNIN_PARAM}`

// The two store listings. Null draws the badge as "coming soon" and
// links nowhere: a badge that 404s is worse than one that waits.
// The App Store's carries no storefront (/jp/, /fr/): Apple sends each
// visitor to their own country's page.
export const STORES = { appStore: 'https://apps.apple.com/app/tsuji-learn-japanese/id6830429417', googlePlay: 'https://play.google.com/store/apps/details?id=app.tsuji' }

// The contact address for the footer. Null prints no Contact link.
export const CONTACT = 'contact.tsujijapanese@gmail.com'

// The footage lives in a public Supabase Storage bucket, uploaded from
// the dashboard by file name (backend/scripts/sql/landing_media_bucket.sql
// creates it). The project URL is the one the app already signs in with.
export const MEDIA_BUCKET = 'landing'

function supabaseUrl(envFile = new URL('../.env.production', import.meta.url)) {
  const line = readFileSync(envFile, 'utf8').split('\n').find(l => l.startsWith('VITE_SUPABASE_URL='))
  if (!line) throw new Error('VITE_SUPABASE_URL is missing from frontend/.env.production')
  return line.slice('VITE_SUPABASE_URL='.length).trim().replace(/\/$/, '')
}

export function mediaBase(envFile) {
  return `${supabaseUrl(envFile)}/storage/v1/object/public/${MEDIA_BUCKET}`
}

// Where supabase-js keeps a signed-in session in the browser: its
// default key, `sb-<project ref>-auth-token` (src/lib/supabase.js sets
// no key of its own on the web). The page reads it to tell a learner
// from a visitor.
export function sessionKey(envFile) {
  return `sb-${new URL(supabaseUrl(envFile)).hostname.split('.')[0]}-auth-token`
}

// The overview presentation. `uploadDate` stays null until the video is
// in the bucket: only then does the page describe it to search engines
// (a VideoObject for a file that is not there is a broken promise).
export const PRESENTATION = {
  file: 'presentation',
  seconds: 90,
  uploadDate: null,
  // The chapters' starts, in seconds, in the order of the strings'
  // `presentation.chapters`: the player's bar and Google's key moments.
  chapters: [0, 15, 30, 45, 60, 75],
  // The subtitle files in the bucket (presentation.<lang>.vtt). A page
  // whose language has none plays the English (plan 302: no Spanish file
  // yet; add 'es' here once presentation.es.vtt is uploaded).
  captions: ['fr', 'en'],
}

// The features, one by one: one clip slot each, named by its file.
// `line` is the pigment the slot wears (the app's own, tabs.js).
export const CLIPS = [
  { id: 'aujourdhui', glyph: '本日', line: 'today', seconds: 12 },
  { id: 'kana', glyph: 'あ', line: 'kana', seconds: 10 },
  { id: 'vocabulaire', glyph: '語', line: 'vocab', seconds: 12 },
  { id: 'kanji', glyph: '漢', line: 'kanji', seconds: 12 },
  { id: 'grammaire', glyph: '文', line: 'grammar', seconds: 15 },
  { id: 'pratique', glyph: '読', line: 'reading', seconds: 15 },
  { id: 'conversation', glyph: '会', line: 'kaiwa', seconds: 15 },
  { id: 'analyseur', glyph: '解', line: 'kaiseki', seconds: 15 },
  { id: 'bibliotheque', glyph: '映', line: 'kaiseki', seconds: 12 },
  { id: 'examen', glyph: '模', line: 'exam', seconds: 12 },
  { id: 'duels', glyph: '対', line: 'play', seconds: 15 },
  { id: 'jeux', glyph: '遊', line: 'play', seconds: 15 },
]

// The same features in Dream lake, the page's own style (plan 360): the
// app photographed, by night and by day, in the page's language
// (footage/stills.mjs writes public/landing/app/<lang>/<id>[-desk]-<night
// |day>.webp), and filmed the same way (film.mjs --dream), the clip over
// its photograph. Each form plays its clips only while the bucket's show
// the app of today: a clip that shows an older screen is worse than the
// photograph under it, which is committed with the screen it shows. The
// computer's were filmed before the desk was redrawn (plan 370): true
// again once `npm run landing:footage -- --dream --desk` is uploaded.
export const DREAM_CLIPS = { phone: true, desk: false }

// A Dream lake clip's name in the bucket: landing.js spells it the same.
export const dreamClip = (id, { lang, theme, desk = false }) => `${id}-dream-${lang}-${theme === 'light' ? 'day' : 'night'}${desk ? '-desk' : ''}`

// The kana deck: four sets, 238 characters (backend/content/kana_data.py).
// A Python module the generator cannot read, so the figure is written
// here; everything else on the page is counted from the content itself.
export const KANA_COUNT = 238

// The app's own projection (domain/boarding.js): one new item a minute.
export const RHYTHMS = [5, 10, 15, 20]
export const DEFAULT_RHYTHM = 10
