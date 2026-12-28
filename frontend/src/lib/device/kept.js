import { get, keysUnder, put, removeAll, valuesUnder } from './db'

// ── The last answer of what a gate reads (plan 374) ──────────────────
// Every gate opens on a few GETs (lib/warm.js). Their last answers are
// kept here under the learner they were for, and stand for the server
// when it gives none (lib/offline.js): the pass, the lines, the decks and
// the figures are drawn as they last were, and not as an error.
//
// A closed list, never "every GET": an answer that is a deal (the cards
// of a run), a search or something the learner wrote is not kept.

const EXACT = new Set([
  '/api/profile', '/api/today', '/api/credits', '/api/credits/week', '/api/stats', '/api/stats/report', '/api/journey/status',
  '/api/basics', '/api/practice/record', '/api/agenda', '/api/pvp', '/api/games', '/api/referral',
  '/api/missions', '/api/missions/book', '/api/profile/modes', '/api/profile/card-contents',
  '/api/today/forecast', '/api/decks', '/api/mailbox', '/api/dictionary/radicals',
])
const STARTS = ['/api/leaderboard?', '/api/recap?', '/api/station/', '/api/dictionary?q=&page=0&']

export const isKept = path => EXACT.has(path) || STARTS.some(start => path.startsWith(start))

// The most one answer may weigh, and how long an unread one is kept.
const MAX_CHARS = 400_000
const KEEP_MS = 30 * 86_400_000

const keyOf = (userId, path) => `${userId} ${path}`

let owner = null
/** Whose answers are being kept now (lib/offline.js), null for nobody. */
export function ownKept(userId) {
  owner = userId ?? null
}

/** Keep the body of `path`, as text, for this learner. */
export function keepAnswer(userId, path, text) {
  if (!userId || !text || text.length > MAX_CHARS) return Promise.resolve()
  return put('answers', keyOf(userId, path), { text, at: Date.now() })
}

/** An answer the app has moved itself since (the XP an answer paid, the
 *  streak a cleared day carries), kept as it now stands: with no
 *  connection it is what the next launch opens on. */
export function moveKept(path, body) {
  if (owner && body) keepAnswer(owner, path, JSON.stringify(body))
}

/** The last answer kept: { text, at }, or undefined. */
export const lastAnswer = (userId, path) => (userId ? get('answers', keyOf(userId, path)) : Promise.resolve(undefined))

/** The answers nobody has asked again for a month go. */
export async function sweepKept(userId) {
  const prefix = `${userId} `
  const [keys, rows] = await Promise.all([keysUnder('answers', prefix), valuesUnder('answers', prefix)])
  const old = keys.filter((_, i) => !(Date.now() - (rows[i]?.at ?? 0) < KEEP_MS))
  if (old.length) await removeAll('answers', old)
}
