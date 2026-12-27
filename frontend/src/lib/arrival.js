// ── 入口 — where a learner came from (plan 313) ─────────────────────
// The boarding's last event says which door a new learner came in by,
// as one closed class (`boarding_done.source`, events.VALUES): the
// business plan's first question is which channel brings learners who
// stay, and nothing answered it.
//
// What is noted, on this device only, is the first arrival's `?src=`
// (the links the app's own posts carry: /?src=tiktok) and the HOST of
// the page that sent the visitor, never a path. The landing page notes
// it before it forwards anyone (landing/page.mjs, forwardScript), since
// /app is reached from there and its own referrer is always the site;
// the app notes it too, for a link straight into /app. The first note
// wins: a learner who came from TikTok and returned from Google came
// from TikTok. Only the class ever leaves the device.
//
// Beside it, the KIND of page that arrival opened on (plan 365: is it
// the grammar pages that bring learners?), one of PAGES. The page says its
// own kind, written into it when it is built: no address is read, and
// none is kept. An arrival that names no source notes its page alone, and
// gives way to the first one that names one, so the page kept is always
// the one the source led to.

export const ARRIVAL_KEY = 'tsuji.arrival'

export const SOURCES = ['tiktok', 'instagram', 'youtube', 'reddit', 'search', 'assistant', 'store', 'other', 'direct', 'referral']

// home: the landing page. list: the reference's index, levels and lists.
// app: a link straight into the app.
export const PAGES = ['home', 'list', 'grammar', 'kanji', 'kana', 'app']

const SRC = { tiktok: 'tiktok', tt: 'tiktok', instagram: 'instagram', ig: 'instagram', youtube: 'youtube', yt: 'youtube', reddit: 'reddit', referral: 'referral', assistant: 'assistant' }

// An assistant that gave our page as an answer. ChatGPT names itself in the
// link (?utm_source=chatgpt.com), its app often sending no referrer; the
// others are known by their host. No other utm_source is read.
export const ASSISTANT = /(^|\.)(chatgpt\.com|openai\.com|perplexity\.ai|claude\.ai|gemini\.google\.com|copilot\.microsoft\.com|chat\.mistral\.ai|deepseek\.com|grok\.com|meta\.ai|you\.com)$/

const HOSTS = [
  [ASSISTANT, 'assistant'],
  [/(^|\.)tiktok\.com$/, 'tiktok'],
  [/(^|\.)instagram\.com$/, 'instagram'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube'],
  [/(^|\.)reddit\.com$/, 'reddit'],
  // Google's search is its bare host (mail., docs. and the rest are not),
  // or the search app on an Android phone.
  [/^((www\.)?google\.[a-z.]+|com\.google\.android\.googlequicksearchbox)$/, 'search'],
  [/(^|\.)(bing|duckduckgo|qwant|ecosia|yahoo|yandex|startpage|brave)\.[a-z.]+$/, 'search'],
]

// The hosts nobody arrives from: our own (a visitor moving from the
// landing page to /app, or between two of our pages), and a sign-in's
// (accounts.google.com, on its way back to us). Read as a search engine's
// until plan 365, the latter made a search of every direct visitor who
// kept their card with Google.
export const NOT_ARRIVED = /(^|\.)(tsuji\.app|vercel\.app|localhost|supabase\.co|appleid\.apple\.com)$|^accounts\.(google\.[a-z.]+|youtube\.com)$/

export const SRC_SHAPE = /^[a-z0-9_-]{1,20}$/

/** The class of a noted arrival: a known ?src= first, then the host. */
export function classify(note, native = false) {
  const src = typeof note?.src === 'string' ? note.src.toLowerCase() : null
  if (src && SRC[src]) return SRC[src]
  const ref = typeof note?.ref === 'string' ? note.ref.toLowerCase() : null
  if (ref && !NOT_ARRIVED.test(ref)) {
    for (const [pattern, source] of HOSTS) if (pattern.test(ref)) return source
    return 'other'
  }
  if (src) return 'other'
  return native ? 'store' : 'direct'
}

function read(storage) {
  try {
    const raw = storage.getItem(ARRIVAL_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

/**
 * Note this arrival, unless one that names its source is noted already.
 * `search` and `referrer` are the page's own (location.search,
 * document.referrer), `page` its kind (PAGES), or null. The landing page
 * and the reference carry the same steps inline (landing/page.mjs,
 * arrivalScript), held equal by arrival.test.js.
 */
export function noteArrival({ search = '', referrer = '', page = null, storage = globalThis.localStorage } = {}) {
  if (!storage) return
  const kept = read(storage)
  if (kept && (kept.src || (kept.ref && !NOT_ARRIVED.test(kept.ref)))) return
  let src = null
  try {
    const q = new URLSearchParams(search)
    src = q.get('src')?.toLowerCase() ?? (ASSISTANT.test(q.get('utm_source')?.toLowerCase() ?? '') ? 'assistant' : null)
  } catch { /* no query */ }
  if (!src || !SRC_SHAPE.test(src)) src = null
  let ref = null
  try { ref = referrer ? new URL(referrer).hostname : null } catch { /* not a URL */ }
  const within = ref !== null && NOT_ARRIVED.test(ref)
  if (within) ref = null
  if (!src && !ref && (kept || within || !page)) return
  try { storage.setItem(ARRIVAL_KEY, JSON.stringify({ src, ref, page })) } catch { /* private mode */ }
}

/** The class `boarding_done` carries. */
export function arrivalSource({ storage = globalThis.localStorage, native = false } = {}) {
  return classify(storage ? read(storage) : null, native)
}

/** The kind of page the noted arrival opened on, or null: one noted
 *  before pages were, or a store's. */
export function arrivalPage({ storage = globalThis.localStorage } = {}) {
  const page = storage ? read(storage)?.page : null
  return PAGES.includes(page) ? page : null
}

// ── 縁 — a referral link's parrain, as a suggestion (plan 332) ──────────
// /?src=referral&ref=<username> names who invited the learner. The name is
// kept on this device alone, as a suggestion the sheet that asks for a
// parrain fills in, and leaves it only if the learner chooses that parrain
// (POST /api/referral/choose). The first link wins, as the arrival does.
export const REFERRAL_KEY = 'tsuji.referral'
const HANDLE = /^[A-Za-z0-9_]{3,20}$/

/** Note a referral link's username, unless one is noted already. */
export function noteReferral({ search = '', storage = globalThis.localStorage } = {}) {
  if (!storage) return
  let q
  try { q = new URLSearchParams(search) } catch { return }
  if (q.get('src')?.toLowerCase() !== 'referral') return
  const name = q.get('ref')
  if (!name || !HANDLE.test(name)) return
  try { if (!storage.getItem(REFERRAL_KEY)) storage.setItem(REFERRAL_KEY, name) } catch { /* private mode */ }
}

/** The username a referral link suggested, or null. */
export function referralSuggestion({ storage = globalThis.localStorage } = {}) {
  try {
    const name = storage?.getItem(REFERRAL_KEY)
    return name && HANDLE.test(name) ? name : null
  } catch {
    return null
  }
}
