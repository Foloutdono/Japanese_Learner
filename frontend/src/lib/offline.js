import { keepAnswer, lastAnswer, isKept, ownKept, sweepKept } from './device/kept'
import { hasBacklog, hasWaiting, park } from './outbox'
import { heard, isOut, onReach, unheard } from './reach'
import { resendReviews, reviewsSettled } from './reviews'
import { localResponse, setStandIn } from './standIn'
import {
  dealCards, dealSection, isReady, noteClear, ownPack, packed, packedBuild, packedExtras, packIsOld, peekPack, syncPack,
} from '../stores/pack'
import { clearFrom, gateFrom, staleIn, statsFrom } from '../domain/pack'
import { checkBuild } from '../domain/buildCheck'
import { parseQuota } from '../domain/lanes'

// ── 離線 — the app with no connection (plan 369) ─────────────────────
// With a connection nothing here changes what the app does: the server
// answers, and the device keeps a copy. When the server cannot be
// reached, the same requests are answered here, in the same shapes, so no
// screen knows the difference: the day and its cards from the pack
// (stores/pack.js), everything else a gate reads as it last was
// (lib/device/kept.js). What neither holds fails as it always has.
//
// While answers given offline are still on their way up, the server's day
// is behind the learner's: the pack goes on speaking for the day until
// they have landed (hasBacklog).

const OLD_MS = 3 * 3_600_000      // an index is made again past this
const LOOK_EVERY_MS = 60_000
const FIRST_LOOK_MS = 8000        // after the screen has had what it asked for
const RESTED_MS = 45_000          // since the last answer, so a run is not interrupted
const SOON_MS = 10 * 60_000       // the least between two, while a run moves it

const last = async (userId, path) => {
  try { return JSON.parse((await lastAnswer(userId, path))?.text ?? 'null') } catch { return null }
}

const list = value => new Set((value ?? '').split(',').filter(Boolean))

// A deck's run in one mode, for the modes the coming days are in.
const section = (source, deckParam) => ({ params, now }) => dealSection(now, {
  source, deck: params.get(deckParam), mode: params.get('mode'), count: Number(params.get('count')) || 10,
  exclude: list(params.get('exclude')), beyond: params.get('beyond_target') === 'true',
})

// The day: what the pack answers whenever it speaks for the server.
const DAY = {
  'GET /api/today': async ({ userId, now }) => gateFrom(peekPack(), now, { ready: isReady, last: await last(userId, '/api/today') }),
  'GET /api/today/cards': async ({ params, now }) => {
    // A unit of the basics is dealt by the course, on the server.
    if (params.get('unit')) return null
    const quota = params.get('quota')
    return dealCards(now, {
      count: Number(params.get('count')) || 10,
      exclude: list(params.get('exclude')),
      lanes: list(params.get('lanes')),
      quota: quota ? parseQuota(quota) : null,
      only: params.get('only') ?? '',
      extra: params.get('extra') === '1',
    })
  },
  'GET /api/kana/cards': section('kana', 'set_name'),
  'GET /api/vocab/cards': section('vocab', 'level'),
  'GET /api/kanji/cards': section('kanji', 'level'),
  'GET /api/grammar/cards': section('grammar', 'level'),
  'GET /api/stats': async ({ userId, now }) => {
    const kept = await lastAnswer(userId, '/api/stats')
    return kept ? statsFrom(peekPack(), now, JSON.parse(kept.text), kept.at) : null
  },
  'POST /api/today/stale': async ({ body, now }) => ({ stale: staleIn(peekPack(), now, body.cards ?? []) }),
  'POST /api/today/clear': async ({ userId, now }) => {
    const answer = clearFrom(peekPack(), now, { ready: isReady, last: await last(userId, '/api/today') })
    // Told to the server after the answers it rests on, and dated.
    if (answer.cleared && !answer.already) noteClear({ ...park(userId, '/api/today/clear', {}), day: answer.day })
    return answer
  },
}

// A card in hand: only when the server gives no answer.
const CARD = {
  'GET /api/card-extras': async ({ params }) => (
    { extras: await packedExtras(list(params.get('ids')), params.get('help') === '1') }),
  'POST /api/grammar/build/check': async ({ body }) => (
    checkBuild(await packedBuild(body.raw_id, body.key), body.answers ?? [])),
}

const nameOf = (path, method) => `${method} ${path.split('?')[0]}`

async function fromPack(table, path, session, options, method) {
  const answer = table[nameOf(path, method)]
  if (!answer || !await packed()) return null
  const body = options.body ? JSON.parse(options.body) : {}
  const said = await answer({
    params: new URLSearchParams(path.split('?')[1] ?? ''), body, userId: session.user.id, now: Date.now(),
  })
  return said && localResponse(said)
}

const methodOf = options => (options.method ?? 'GET').toUpperCase()
// What the outbox sends is the learner's word for the server, and nobody
// else's to hear.
const isOutbox = options => Boolean(options.headers?.['Idempotency-Key'])

async function instead(path, session, options) {
  const method = methodOf(options)
  if (!session?.user?.id || isOutbox(options)) return null
  try {
    const said = await fromPack({ ...DAY, ...CARD }, path, session, options, method)
    if (said) return said
    if (method !== 'GET' || !isKept(path)) return null
    const kept = await lastAnswer(session.user.id, path)
    return kept ? localResponse(kept.text) : null
  } catch {
    return null
  }
}

const device = {
  covers: (path, method) => (method === 'GET' && isKept(path)) || `${nameOf(path, method)}` in DAY || nameOf(path, method) in CARD,
  before(path, session, options) {
    if (isOut()) return instead(path, session, options)
    const method = methodOf(options)
    if (!(nameOf(path, method) in DAY) || isOutbox(options) || !hasBacklog(session?.user?.id)) return null
    return fromPack(DAY, path, session, options, method).catch(() => null)
  },
  instead,
  heard,
  unheard,
  landed(path, session, method, response) {
    if (method !== 'GET' || response.status !== 200 || !isKept(path) || !session?.user?.id) return
    response.clone().text().then(text => keepAnswer(session.user.id, path, text)).catch(() => {})
  },
}

/** From the first request on (main.jsx). */
export function installOffline() {
  setStandIn(device)
}

/** Whose answers and whose days this device keeps; null for nobody. */
export function ownDevice(userId, lang) {
  ownKept(userId)
  return ownPack(userId, lang)
}

const metered = () => {
  const line = typeof navigator === 'undefined' ? null : navigator.connection
  return Boolean(line?.saveData) || line?.type === 'cellular'
}

/** Make the coming days again now: what Réglages asks for. */
export async function packNow(session, options) {
  await reviewsSettled()
  if (isOut() || hasWaiting(session?.user?.id)) return false
  return syncPack(session, options)
}

/** Keep the coming days on the device for as long as the learner is here
 *  (App.jsx): asked for once the screen has what it needs, again when the
 *  learner rests after answering, and when the app comes back to a day
 *  that has moved. `onBack` when the server answers again, once what
 *  waited has gone up. */
export function watchOffline(sessionOf, langOf, { onBack } = {}) {
  let live = true
  let askedAt = 0
  const look = async () => {
    if (document.visibilityState === 'hidden' || isOut()) return
    const session = await sessionOf()
    const userId = session?.user?.id
    if (!live || !userId) return
    await ownDevice(userId, langOf())
    const now = Date.now()
    const answers = peekPack()?.answers ?? []
    const rested = !answers.length || now - answers[answers.length - 1].at > RESTED_MS
    if (!rested || !packIsOld(now, OLD_MS) || (askedAt && now - askedAt < SOON_MS) || hasWaiting(userId)) return
    askedAt = now
    await reviewsSettled()
    if (live) syncPack(session, { files: !metered() })
  }
  const first = setTimeout(async () => {
    const userId = (await sessionOf())?.user?.id
    if (userId) sweepKept(userId).catch(() => {})
    look()
  }, FIRST_LOOK_MS)
  const timer = setInterval(look, LOOK_EVERY_MS)
  document.addEventListener('visibilitychange', look)
  const stop = onReach(async out => {
    if (out || !live) return
    askedAt = 0
    await resendReviews(await sessionOf())
    if (live) { onBack?.(); look() }
  })
  return () => {
    live = false
    clearTimeout(first)
    clearInterval(timer)
    document.removeEventListener('visibilitychange', look)
    stop()
  }
}
