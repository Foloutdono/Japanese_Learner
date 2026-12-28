import { useSyncExternalStore } from 'react'
import { apiJson } from '../lib/api'
import { get, getAll, keysUnder, put, putAll, remove, removeAll, removeUnder, valuesUnder } from '../lib/device/db'
import { keepFile, keptFiles, sweepFiles } from '../lib/device/files'
import { hasBacklog, parkedSince } from '../lib/outbox'
import { isOut } from '../lib/reach'
import { api } from '../lib/origin'
import { filesOfCard, filesOfKaruta } from '../lib/packFiles'
import { levelFor } from '../domain/games'
import { askDeals, dealtLevels, dropDeals, karutaOf, staleDeals, takeDeal } from './gameDeals'
import { peekSummary } from './profileSummary'
import { daysLeft, dealFrom, dressCard, openPack, sectionFrom, pairKey, takeAnswer, wantedCards } from '../domain/pack'

// ── 離線 — the coming days, kept on the device (plan 371) ────────────
// What domain/pack.js deals a day from, and where it is kept: the index
// the server made (GET /api/offline/pack), a row for every answer given
// since, and the cards themselves (POST /api/offline/cards), which stay
// from one index to the next, so a day later only the new ones are asked.
//
// Every answer goes into the pack as it is given, with a connection or
// without (lib/reviews.js): the connection does not say when it will go.
// A new index replaces the old one and the answers it was given, and is
// taken only when nothing moved while the server was making it.
//
// Who asks for it and when, and when the pack answers in the server's
// place, is lib/offline.js.

const CARDS_AT_ONCE = 10          // routes/offline.py's MAX_CARDS
const BETWEEN_FILES_MS = 60
const BETWEEN_MS = 250            // the learner's own requests come first
const CARD_KEEP_MS = 14 * 86_400_000
const FILES_MISSES_MS = 7 * 86_400_000
const FILE_FAILURES = 2

let owner = null
let lang = 'fr'
let pack = null
let since = 0                     // when it was asked for, on this device's own clock
let held = new Map()              // pair key -> when its card was fetched; negative, the server has none
let taken = new Set()             // the answers already in the pack, by their key
let dealt = new Map()             // level -> when its games' deals were fetched (stores/gameDeals.js)
let known = true                  // whether what this learner has here has been read
let moves = 0                     // answers taken, so an index made meanwhile is known for old
let loading = Promise.resolve()
let syncing = null
let snapshot = null
let holds = null
const listeners = new Set()

const cardKey = key => `${owner} ${lang} ${key}`
const heldKey = () => `${owner} cards ${lang}`

function emit() {
  snapshot = null
  holds = null
  listeners.forEach(fn => fn())
}

const ready = key => held.get(key) > 0

function take(entry) {
  if (!pack || taken.has(entry.key) || entry.at <= since) return false
  taken.add(entry.key)
  if (entry.clear) pack.cleared.set(entry.day, entry.clear)
  else takeAnswer(pack, entry)
  return true
}

const answerOf = ({ key, body, at }) => ({ key, id: body.card_id, mode: body.mode, quality: body.quality, at })
const journalKey = ({ at, key }) => `${owner} ${String(at).padStart(15, '0')} ${key}`

/** Whose pack this is, and the language its cards are read in; null when
 *  nobody is here. Reads what the device kept. */
export function ownPack(userId, language = lang) {
  if ((userId ?? null) === owner && language === lang) return loading
  owner = userId ?? null
  lang = language
  pack = null
  held = new Map()
  taken = new Set()
  dealt = new Map()
  known = !owner
  emit()
  if (!owner) return (loading = Promise.resolve())
  const mine = `${owner} ${lang}`
  loading = (async () => {
    const [kept, cards, journal, deals] = await Promise.all([
      get('pack', owner), get('pack', heldKey()), valuesUnder('journal', `${owner} `), dealtLevels(owner, lang)])
    if (`${owner} ${lang}` !== mine) return
    held = new Map(cards?.at ?? [])
    dealt = deals
    known = true
    if (kept?.index) {
      pack = openPack(kept.index)
      since = kept.since
      // The journal is written after the answer, the outbox before it: one
      // the app was closed on is in the second alone.
      const parked = parkedSince(owner, since).filter(e => e.body.card_id).map(answerOf)
      for (const entry of [...journal, ...parked].sort((a, b) => a.at - b.at)) take(entry)
    }
    emit()
  })()
  return loading
}

/** An answer just given, `entry` as the outbox holds it (lib/outbox.js). */
export function noteAnswer(entry) {
  const mine = owner
  moves += 1
  loading.then(() => {
    if (owner !== mine || !pack) return
    const answer = answerOf(entry)
    if (!take(answer)) return
    put('journal', journalKey(answer), answer)
    emit()
  })
}

/** A day the pack found done: kept as paid, so the gate says so after a
 *  restart. `key` names the outbox's own row for it. */
export function noteClear({ key, at, day }) {
  const entry = { key, at, day, clear: pack.cleared.get(day) }
  taken.add(key)
  put('journal', journalKey(entry), entry)
  emit()
}

/** The pack once it is read, null when there is none. */
export const packed = () => loading.then(() => pack)
export const peekPack = () => pack
/** Whether the pack speaks for the day now: the server is out of reach, or
 *  has not heard all the learner did (lib/offline.js). It knows its own
 *  answers, so a queue need not leave them out (hooks/useCardSession). */
export const packSpeaks = () => Boolean(pack) && (isOut() || hasBacklog(owner))
/** The same for a run of one mode: only one the coming days hold. */
export const packDeals = mode => (
  packSpeaks() && (mode == null || Object.values(pack.index.lanes).some(l => l.mode === mode)))
export const isReady = ready

// ── What can be opened on it (hooks/useDoors.js) ─────────────────────

/** { lanes, games }: the stops ridden in the modes the coming days hold,
 *  "vocab N5 vocab.flashcard.f2b", and the levels with games to play.
 *  Null until the device has been read. */
export function packHolds() {
  if (!known) return null
  holds ??= {
    lanes: new Set(Object.values(pack?.index.lanes ?? {})
      .filter(l => l.kind === 'section').map(l => `${l.source} ${l.deck} ${l.mode}`)),
    games: new Set(dealt.keys()),
  }
  return holds
}
export const usePackHolds = () => useSyncExternalStore(subscribe, packHolds, () => null)

/** A game to play, dealt ahead; null when none is here. */
export const dealGame = (game, level) => takeDeal(owner, lang, game, level, dealt)

// ── The cards ─────────────────────────────────────────────────────────

async function cardsOf(picked, now) {
  const kept = await getAll('cards', picked.map(p => cardKey(p.key)))
  const cards = picked.map((p, i) => kept[i]?.card && dressCard(pack, now, p, kept[i].card, i)).filter(Boolean)
  // One the device lost since (the system reclaims storage) is asked again.
  picked.forEach((p, i) => { if (!kept[i]?.card) held.delete(p.key) })
  return cards
}

/** GET /api/today/cards, from the pack. */
export async function dealCards(now, asked) {
  const { picked, beyond } = dealFrom(pack, now, { ...asked, ready })
  return { cards: await cardsOf(picked, now), beyond }
}

/** A section's run, from the pack; null for one it cannot deal. */
export async function dealSection(now, asked) {
  const run = sectionFrom(pack, now, { ...asked, ready })
  return run && { cards: await cardsOf(run.picked, now), pace: run.pace }
}

/** What a card's strip, or the page after a miss, holds: { id: extras }. */
export async function packedExtras(ids, help) {
  const found = {}
  for (const id of ids) {
    const key = [...held.keys()].find(k => ready(k) && k.startsWith(`${id}|`))
    const kept = key && await get('cards', cardKey(key))
    const extras = kept?.[help ? 'help' : 'extras']
    if (extras) found[id] = extras
  }
  return found
}

// Whether a card is the one a lookup asks for (lib/dictionaryLookup.js):
// a point by its id, a word by its form and its reading, a character by
// itself. A card's id spells all three (vocab_N5_水_みず, kanji_N5_水).
function namedBy({ id, term, kana, category }) {
  if (id) return raw => raw === id
  if (category === 'kanji') return raw => /^kanji_[^_]+_/.test(raw) && raw.endsWith(`_${term}`)
  if (category === 'hiragana' || category === 'katakana') return raw => raw === `kana_${term}`
  if (category !== 'vocab') return () => false
  return raw => {
    if (!raw.startsWith('vocab_')) return false
    const [form, readings] = raw.split('_').slice(-2)
    // A word usually written in kana is asked for by its reading alone.
    const read = readings.split('/')
    return (form === term || read.includes(term)) && (!kana || read.includes(kana))
  }
}

/** The dictionary's entry for a card of these days, null for any other. */
export async function packedEntry(asked) {
  const named = namedBy(asked)
  const key = [...held.keys()].find(k => ready(k) && named(k.slice(0, k.lastIndexOf('|'))))
  return (key && (await get('cards', cardKey(key)))?.entry) || null
}

/** A Construire card's packed question, by the point and the sentence. */
export async function packedBuild(rawId, buildKey) {
  for (const key of [...held.keys()].filter(k => ready(k) && k.startsWith(`${rawId}|`))) {
    const { card } = await get('cards', cardKey(key)) ?? {}
    for (const c of [card, ...Object.values(card?.steps ?? {})]) {
      if (c?.build?.key === buildKey && c.build.answers) return c.build
    }
  }
  return null
}

// ── Making it ─────────────────────────────────────────────────────────
const pause = ms => new Promise(resolve => setTimeout(resolve, ms))

/** Ask for the coming days again, then the cards and the files the device
 *  has not got. One at a time; resolves to whether a new index was taken.
 *  `files: false` leaves the clips out (a metered connection); `gates` is
 *  asked before them (lib/offline.js), since they take the longest. */
export function syncPack(session, { files = true, gates } = {}) {
  if (syncing) return syncing
  const mine = owner
  if (!mine || session?.user?.id !== mine) return Promise.resolve(false)
  const here = () => owner === mine && !isOut()
  syncing = (async () => {
    await loading
    const before = moves
    // An answer is dated by this device, so the index is too: a phone some
    // minutes slow would lose what it gives in them.
    const askedAt = Date.now()
    const index = await apiJson('/api/offline/pack', session)
    // An answer given meanwhile may or may not be in it: the next one will say.
    if (!here() || moves !== before || !index?.issued_at) return false
    await put('pack', mine, { index, since: askedAt })
    await removeUnder('journal', `${mine} `)
    if (!here()) return false
    pack = openPack(index)
    since = askedAt
    taken = new Set()
    emit()
    await fetchCards(session, here)
    await fetchDeals(session, here)
    await gates?.(here)
    if (files) await fetchFiles(here)
    return true
  })().catch(() => false).finally(() => { syncing = null; emit() })
  emit()
  return syncing
}

const keepHeld = rev => put('pack', heldKey(), { rev, at: [...held] })

async function fetchCards(session, here) {
  const kept = await get('pack', heldKey())
  const now = Date.now()
  // Cards made by another revision, or too long ago: still good to study
  // from, asked again as if they were not there.
  const good = key => kept?.rev === pack.index.rev && now - Math.abs(held.get(key) ?? 0) < CARD_KEEP_MS
  const wanted = wantedCards(pack)
  const missing = wanted.filter(({ id, mode }) => !good(pairKey(id, mode)))
  for (let i = 0; i < missing.length; i += CARDS_AT_ONCE) {
    if (!here()) return
    const part = missing.slice(i, i + CARDS_AT_ONCE)
    const got = await apiJson('/api/offline/cards', session, {
      method: 'POST', body: JSON.stringify({ lang, cards: part.map(({ id, mode }) => ({ card_id: id, mode })) }),
    })
    if (!here()) return
    const cards = new Map((got?.cards ?? []).map(card => [pairKey(card.card_id, card.mode), card]))
    await putAll('cards', [...cards].map(([key, card]) => [
      cardKey(key), {
        card, extras: got.extras?.[card.card_id], help: got.help?.[card.card_id], entry: got.entries?.[card.card_id],
      }]))
    for (const { id, mode } of part) {
      const key = pairKey(id, mode)
      held.set(key, cards.has(key) ? now : -now)
    }
    // Said to be of this revision only once they all are.
    await keepHeld(i + CARDS_AT_ONCE >= missing.length ? pack.index.rev : kept?.rev)
    emit()
    await pause(BETWEEN_MS)
  }
  // A card the coming days do not hold, made long ago, goes.
  const still = new Set(wanted.map(({ id, mode }) => pairKey(id, mode)))
  const old = [...held.keys()].filter(key => !still.has(key) && now - Math.abs(held.get(key)) >= CARD_KEEP_MS)
  if (old.length) {
    old.forEach(key => held.delete(key))
    await keepHeld(pack.index.rev)
    await removeAll('cards', old.map(cardKey))
  }
  await forgetOtherLanguages()
}

// The cards in a language the app was read in before: this one's are all
// here now.
async function forgetOtherLanguages() {
  const others = (await keysUnder('pack', `${owner} cards `)).filter(key => key !== heldKey())
  for (const key of others) {
    const other = key.slice(`${owner} cards `.length)
    await removeUnder('cards', `${owner} ${other} `)
    await dropDeals(owner, other)
    await remove('pack', key)
  }
}

// The games' deals, the learner's own level first.
async function fetchDeals(session, here) {
  const own = peekSummary()?.jlptLevel
  const levels = staleDeals(dealt, Date.now()).sort((a, b) => Number(b === own) - Number(a === own))
  for (const level of levels) {
    if (!here()) return
    await askDeals(session, owner, lang, level, dealt)
    emit()
    await pause(BETWEEN_MS)
  }
}

const MISS = 'none:'

// The clips and the strokes of those cards, and the words karuta says at
// the level it opens on, one at a time. A file the server has not made yet
// is not asked for again for a week.
async function fetchFiles(here) {
  const wanted = new Set()
  const keys = wantedCards(pack).map(({ id, mode }) => pairKey(id, mode)).filter(ready)
  for (let i = 0; i < keys.length; i += 50) {
    for (const kept of await getAll('cards', keys.slice(i, i + 50).map(cardKey))) {
      if (kept?.card) filesOfCard(kept.card).forEach(name => wanted.add(name))
      // The strokes its entry draws beside it.
      if (kept?.entry?.svg_url) wanted.add(kept.entry.svg_url)
    }
  }
  const karuta = await karutaOf(owner, lang, levelFor('karuta', peekSummary()?.jlptLevel))
  filesOfKaruta(karuta).forEach(name => wanted.add(name))
  if (!here()) return
  const since = await get('pack', `${owner} misses`)
  if (!(Date.now() - (since ?? 0) < FILES_MISSES_MS)) {
    await removeUnder('files', MISS)
    await put('pack', `${owner} misses`, Date.now())
  }
  const missed = new Set((await keysUnder('files', MISS)).map(name => name.slice(MISS.length)))
  const have = await keptFiles()
  let failures = 0
  for (const name of wanted) {
    if (have.has(name) || missed.has(name)) continue
    if (!here() || failures >= FILE_FAILURES) return
    try {
      const clip = name.startsWith('/api/')
      const size = await keepFile(api(name), api(clip ? `${name}&made=1` : name))
      if (!size) await put('files', `${MISS}${name}`, true)
      failures = 0
    } catch {
      failures += 1
    }
    await pause(BETWEEN_FILES_MS)
  }
  await sweepFiles(wanted)
}

// ── What the app says of it ───────────────────────────────────────────

/** { days, cards, wanted, at, syncing }: the days it covers from now, the
 *  cards on the device out of those they hold, when it was made. Null
 *  while there is no pack. */
export function packState() {
  if (snapshot) return snapshot
  if (!pack) return null
  const keys = wantedCards(pack).map(({ id, mode }) => pairKey(id, mode))
  snapshot = {
    days: daysLeft(pack, Date.now()), cards: keys.filter(ready).length,
    wanted: keys.filter(key => !(held.get(key) < 0)).length, at: since, syncing: Boolean(syncing),
  }
  return snapshot
}

/** What these days weigh on the device, in bytes: the clips, the strokes
 *  and the cards. Read a few at a time: it is some megabytes. */
export async function packBytes() {
  await loading
  const names = [...await keptFiles()]
  const cards = [...held.keys()].filter(ready).map(cardKey)
  let total = 0
  const add = async (shelf, keys, size) => {
    for (let i = 0; i < keys.length; i += 50) {
      for (const row of await getAll(shelf, keys.slice(i, i + 50))) total += row ? size(row) : 0
    }
  }
  await add('files', names, row => row.body?.byteLength ?? 0)
  await add('cards', cards, row => JSON.stringify(row).length)
  return total
}

const subscribe = fn => { listeners.add(fn); return () => listeners.delete(fn) }
export const usePackState = () => useSyncExternalStore(subscribe, packState, () => null)

/** Whether there is something to ask the server for: no index yet, one
 *  answered on, another day's, one some hours old, or cards it holds that
 *  are not here (the app closed on them, the language changed), or games
 *  played from since. */
export function packIsOld(now, maxAgeMs) {
  if (!pack) return true
  return pack.answers.length > 0 || pack.cleared.size > 0 || daysLeft(pack, now) < pack.index.days.length
    || now - since > maxAgeMs || wantedCards(pack).some(({ id, mode }) => !held.has(pairKey(id, mode)))
    || staleDeals(dealt, now).length > 0
}

/** What was kept of this learner's days and answers is no longer so: their
 *  history was erased (components/settings/DataSlips). The clips stay. */
export async function dropPack() {
  const [mine, theirs] = [owner, lang]
  forgetPack()
  if (!mine) return
  await Promise.all(['answers', 'journal', 'cards'].map(shelf => removeUnder(shelf, `${mine} `)))
  await remove('pack', mine)
  await removeUnder('pack', `${mine} `)
  await ownPack(mine, theirs)
}

/** The learner has left (stores/account.js). */
export function forgetPack() {
  owner = null
  pack = null
  held = new Map()
  taken = new Set()
  dealt = new Map()
  known = true
  moves += 1
  loading = Promise.resolve()
  emit()
}

/** Tests only. */
export async function resetPack() {
  if (owner) await remove('pack', owner)
  forgetPack()
}
