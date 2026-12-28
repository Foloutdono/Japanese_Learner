import {
  answer, isAssumed, isRepeat, isStuck, ladderPosition, LADDER_MODE, NEW_ROW, PASS_QUALITY, progressOf, reviewXp, stageOf,
} from './schedule'
import { cardFare } from './credits'
import { xpThreshold } from './xpCurve'

// ── 離線 — a day, dealt from the pack (plan 374) ─────────────────────
// The pack is what the server made ahead (backend routes/offline.py):
// every review due over the coming days with its scheduler state, each
// day's new cards, and the figures a gate prints. Everything a day needs
// without the server is worked out here from it and from what was
// answered since: which cards the day holds, how the gate counts them,
// which card comes next and when an answered one comes back, whether the
// day is done and what that pays.
//
// Pure: no network, no storage, no clock (`now` is always handed in).
// The answers have the shapes of the routes they stand for, so the
// screens read them as they read the server's. A day is the server's, a
// UTC one.

const DAY = 86_400_000
export const pairKey = (id, mode) => `${id}|${mode}`
export const dayOf = ms => new Date(ms).toISOString().slice(0, 10)
const startOf = day => Date.parse(`${day}T00:00:00Z`)
const after = (day, n = 1) => dayOf(startOf(day) + n * DAY)

/** The pack as the app holds it, before anything was answered on it. */
export function openPack(index) {
  const issued = Date.parse(index.issued_at)
  return {
    index,
    issued,
    day: dayOf(issued),
    rows: new Map(index.rows.map(r => [pairKey(r.id, r.mode), { ...r, due: Date.parse(r.due) }])),
    fresh: new Map(index.days.flatMap(({ fresh }) => fresh.map(f => [pairKey(f.id, f.mode), f]))),
    answers: [],
    cleared: new Map(),   // day -> what clearing it paid
  }
}

// ── What was done, by day ─────────────────────────────────────────────
const answersOn = (pack, day) => pack.answers.filter(a => a.day === day)
const reviewsOn = (pack, day) => answersOn(pack, day).length + (day === pack.day ? pack.index.reviewed.total : 0)
const studied = (pack, day) => reviewsOn(pack, day) > 0
const xpOf = pack => pack.index.xp + pack.answers.reduce((n, a) => n + a.xp, 0)
  + [...pack.cleared.values()].reduce((n, c) => n + c.bonus + c.jackpot, 0)

function levelAt(xp) {
  let level = 1
  while (xp >= xpThreshold(level + 1)) level += 1
  return level
}

/** Take an answer into the pack. A card the pack does not hold (one of a
 *  section's run) counts for the day and has no row to move. */
export function takeAnswer(pack, { id, mode, quality, at }) {
  const key = pairKey(id, mode)
  const row = pack.rows.get(key)
  const met = !row && pack.fresh.get(key)
  const day = dayOf(at)
  const xp = reviewXp(quality, reviewsOn(pack, day))
  // A card assumed known and missed starts as new, and spends the day's
  // pace as one (srs._NOT_A_KEPT_CHECK).
  const first = Boolean(met) || Boolean(row && quality < PASS_QUALITY && isAssumed(row.s))
  if (row || met) {
    const { row: s, due } = answer(row?.s ?? NEW_ROW, mode, quality)
    pack.rows.set(key, { ...(row ?? met), s, due: at + due * 1000 })
  }
  pack.answers.push({ key, id, mode, quality, at, day, xp, first })
}

// ── The streak ───────────────────────────────────────────────────────
// Walked day by day from the one the pack was made on, as the server will
// read it once the answers land: a day studied counts, a run of missed
// ones is kept by as many rest tickets (srs.bridge_rest_days), and breaks
// it when there are not enough.
function streakOn(pack, day) {
  const { today, longest } = pack.index.streak
  let held = pack.index.streak.held
  let count = studied(pack, pack.day) ? today : today - 1
  let missed = studied(pack, pack.day) || pack.day === day ? 0 : 1
  const states = new Map()
  let waiting = missed ? [pack.day] : []
  for (let d = after(pack.day); d < day; d = after(d)) {
    if (!studied(pack, d)) { missed += 1; waiting.push(d); continue }
    if (missed > held) count = 0
    else { held -= missed; waiting.forEach(w => states.set(w, 'rest')) }
    count += 1
    missed = 0
    waiting = []
    states.set(d, 'studied')
  }
  if (missed > held) count = 0
  else if (missed) { held -= missed; waiting.forEach(w => states.set(w, 'rest')) }
  const here = studied(pack, day)
  if (day === pack.day) count = today - 1
  return {
    today: count + 1, current: here ? count + 1 : count, longest: Math.max(longest, here ? count + 1 : count), held, states,
  }
}

const payOn = (pack, streak) => pack.index.streak.clears[streak] ?? { streak, bonus: 0, jackpot: 0, milestone: null }
const preview = ({ streak, bonus, jackpot, milestone }) => ({ streak, bonus, jackpot, milestone })

const KANJI_DAYS = ['日', '月', '火', '水', '木', '金', '土']
function weekOn(pack, day, count) {
  const known = new Map(pack.index.week.map(d => [d.day, d.state]))
  const { states } = streakOn(pack, day)
  return Array.from({ length: count }, (_, i) => {
    const d = after(day, i - count + 1)
    const state = studied(pack, d) ? 'studied' : states.get(d)
      ?? (d < pack.day ? known.get(d) : null) ?? (d === day ? 'today' : 'missed')
    return { day: d, kanji: KANJI_DAYS[new Date(startOf(d)).getUTCDay()], state }
  })
}

// ── The day's cards ───────────────────────────────────────────────────
// The new cards of the days up to and with `day` that were never met, cut
// to that day's own number: a day missed is not owed, its cards are only
// the first of the next.
function rationOn(pack, day) {
  const n = Math.round((startOf(day) - startOf(pack.day)) / DAY)
  const { days } = pack.index
  if (n < 0 || n >= days.length) return []
  const left = days[n].fresh.length - answersOn(pack, day).filter(a => a.first).length
  if (left <= 0) return []
  return days.flatMap(d => d.fresh).filter(f => !pack.rows.has(pairKey(f.id, f.mode))).slice(0, left)
}

// study/review_cap.rank: the cards still being learned, then the least
// overdue for its interval.
const rank = (row, now) => (row.s[6] ? [0, 0] : [1, Math.max(0, now - row.due) / DAY / Math.max(1, row.s[2])])

// The due rows, the most overdue first, cut to a ceiling's share.
function dueOn(pack, now, { extra = false } = {}) {
  const due = [...pack.rows.entries()].filter(([, r]) => r.due <= now).sort((a, b) => a[1].due - b[1].due)
  const { cap } = pack.index
  if (cap == null || extra) return { due, held: 0 }
  const day = dayOf(now)
  const today = answersOn(pack, day)
  const met = new Set(today.filter(a => a.first).map(a => a.id))
  const seen = new Set(today.map(a => a.key))
  const free = ([key, r]) => seen.has(key) || met.has(r.id) || (day === pack.day && Boolean(r.x))
  const spent = (day === pack.day ? pack.index.spent : 0)
    + [...seen].filter(key => !met.has(pack.rows.get(key)?.id) && !(day === pack.day && pack.rows.get(key)?.x)).length
  const counted = due.filter(e => !free(e))
  const left = Math.max(0, cap - spent)
  if (counted.length <= left) return { due, held: 0 }
  const kept = new Set(counted
    .map(e => ({ e, r: rank(e[1], now) }))
    .sort((a, b) => a.r[0] - b.r[0] || a.r[1] - b.r[1])
    .slice(0, left).map(({ e }) => e[0]))
  return { due: due.filter(e => free(e) || kept.has(e[0])), held: counted.length - left }
}

/** The day's lanes: lane id -> its cards, the due ones before the new.
 *  `ready` says whether a card's contents are on the device; one that is
 *  not is `missing`, and is never dealt. */
export function lanesOn(pack, now, { ready = () => true, extra = false } = {}) {
  const { due, held } = dueOn(pack, now, { extra })
  const lanes = new Map()
  let missing = 0
  const add = (key, { id, mode, lane }, isNew) => {
    if (!ready(key)) { missing += 1; return }
    if (!lanes.has(lane)) lanes.set(lane, [])
    lanes.get(lane).push({ key, id, mode, lane, isNew })
  }
  for (const [key, row] of due) add(key, row, false)
  if (!extra) for (const f of rationOn(pack, dayOf(now))) add(pairKey(f.id, f.mode), f, true)
  return { lanes, held, missing }
}

// study/daily_queue: one from each lane in turn, and a rule never met
// after every three other cards.
const RULE_GAP = 3
function interleave(lanes) {
  const out = []
  const longest = Math.max(0, ...[...lanes.values()].map(l => l.length))
  for (let i = 0; i < longest; i += 1) for (const cards of lanes.values()) if (i < cards.length) out.push(cards[i])
  return out
}
function spaceRules(cards) {
  const isRule = c => c.isNew && c.mode.startsWith('grammar.')
  const rules = cards.filter(isRule)
  if (!rules.length) return cards
  const out = []
  cards.filter(c => !isRule(c)).forEach((card, i) => {
    out.push(card)
    if (rules.length && (i + 1) % RULE_GAP === 0) out.push(rules.shift())
  })
  return [...out, ...rules]
}

/** GET /api/today/cards, from the pack: the next `count` cards, as their
 *  places in it, and how many the queue holds past them. */
export function dealFrom(pack, now, { count = 10, exclude = new Set(), lanes: chosen = null, quota = null, only = '', extra = false, ready } = {}) {
  let lanes
  if (only) {
    lanes = new Map()
    for (const [key, r] of pack.rows) {
      if (r.id === only && r.due <= now && (!ready || ready(key))) lanes.set(key, [{ key, ...r, isNew: false }])
    }
  } else {
    lanes = lanesOn(pack, now, { ready, extra }).lanes
    if (chosen?.size) lanes = new Map([...lanes].filter(([id]) => chosen.has(id)))
  }
  lanes = new Map([...lanes].map(([id, cards]) => [id, cards.filter(c => !exclude.has(c.key))]))
  if (quota?.size && !only) lanes = new Map([...lanes].map(([id, cards]) => [id, cards.slice(0, quota.get(id) ?? 0)]))
  const order = interleave(lanes)
  const picked = spaceRules(order.slice(0, count))
  return { picked, beyond: order.length - picked.length }
}

function paceOn(pack, day) {
  const { pace, days } = pack.index
  if (!pace) return null
  const quota = days[Math.round((startOf(day) - startOf(pack.day)) / DAY)]?.fresh.length ?? 0
  const met = answersOn(pack, day).filter(a => a.first).length
  return { ...pace, newToday: (day === pack.day ? pace.newToday : 0) + met, remaining: Math.max(0, quota - met) }
}

/** A section's own run (GET /api/vocab/cards and its like), from the
 *  pack: a deck in one mode, what is due of it, then the coming days' new
 *  cards, held to the pace unless the learner asked for more. Null for a
 *  deck or a mode the coming days hold nothing of. */
export function sectionFrom(pack, now, { source, deck, mode, count = 10, exclude = new Set(), beyond = false, ready = () => true }) {
  const lane = Object.values(pack.index.lanes).find(l => (
    l.kind === 'section' && l.source === source && l.deck === deck && l.mode === mode))
  if (!lane) return null
  const pace = paceOn(pack, dayOf(now))
  const cardsOf = (entries, isNew) => entries
    .filter(([key, c]) => c.lane === lane.id && ready(key))
    .map(([key, { id }]) => ({ key, id, mode, lane: lane.id, isNew }))
  const due = cardsOf([...pack.rows].filter(([, r]) => r.due <= now).sort((a, b) => a[1].due - b[1].due), false)
  const unmet = cardsOf([...pack.fresh].filter(([key]) => !pack.rows.has(key)), true)
  const waiting = unmet.filter(c => !exclude.has(c.id))
  const room = beyond || !pace ? waiting.length : Math.max(0, pace.remaining - (unmet.length - waiting.length))
  const picked = [...due.filter(c => !exclude.has(c.id)), ...waiting.slice(0, room)].slice(0, count)
  return { picked, pace }
}

/** GET /api/stats as it last was (`last`, kept at `at`), moved by what was
 *  answered since: the cards met, and what each deck is owed now. What a
 *  card's standing adds to a figure is the server's, on the return. */
export function statsFrom(pack, now, last, at) {
  const moved = structuredClone(last)
  const figures = lane => (lane?.kind === 'section' ? moved[lane.source]?.[lane.deck]?.[lane.mode] : null)
  if (!pack.index.more) {
    const due = new Map(Object.keys(pack.index.lanes).map(id => [id, 0]))
    for (const r of pack.rows.values()) if (r.due <= now) due.set(r.lane, (due.get(r.lane) ?? 0) + 1)
    for (const [id, n] of due) {
      const row = figures(pack.index.lanes[id])
      if (row) row.due_now = n
    }
  }
  for (const a of pack.answers) {
    if (!a.first || a.at <= at || !pack.fresh.has(a.key)) continue
    const lane = pack.index.lanes[pack.fresh.get(a.key).lane]
    const row = figures(lane)
    if (!row) continue
    row.new = Math.max(0, row.new - 1)
    row.learning += 1
    const deck = moved.items?.[lane.source]?.[lane.deck]
    if (deck) deck.started += 1
  }
  return moved
}

/** Of a saved queue's cards, the ones the day no longer asks (POST
 *  /api/today/stale). */
export function staleIn(pack, now, cards) {
  return cards.filter(({ card_id: id, mode }) => {
    const row = pack.rows.get(pairKey(id, mode))
    return Boolean(row) && row.due > now
  }).map(({ card_id, mode }) => ({ card_id, mode }))
}

// ── A card, as the run draws it ───────────────────────────────────────
const UP = { 'new>learning': 'learning', 'learning>mastered': 'mastered' }
const DOWN = { 'mastered>learning': 'learning' }

function previewOf(row, mode, given, xp) {
  const stage = stageOf(row)
  const level = levelAt(xp)
  return Object.fromEntries([0, 1, 2, 3, 4, 5].map(quality => {
    const { row: next, due } = answer(row, mode, quality)
    const earned = reviewXp(quality, given)
    const reached = levelAt(xp + earned)
    const move = `${stage}>${stageOf(next)}`
    return [String(quality), {
      xp_earned: earned, leveled_up: reached !== level, new_level: reached,
      stage_up: UP[move] ?? null, stage_down: DOWN[move] ?? null,
      due_in: Math.max(0, due), progress: progressOf(next),
      ...(mode === LADDER_MODE ? { step: ladderPosition(next), passed: quality >= PASS_QUALITY } : null),
    }]
  }))
}

// What a ladder card carries whichever exercise it asks.
const SHARED = ['lesson', 'lane', 'basics', 'tutorial']

/** A kept card as it stands now: its stage, its bar and its forecast from
 *  the pack's own row, and on the ladder the exercise of the step it is
 *  at. `kept` is what POST /api/offline/cards answered for it, and
 *  `ahead` how many cards are dealt before it. */
export function dressCard(pack, now, { id, mode }, kept, ahead = 0) {
  const row = pack.rows.get(pairKey(id, mode))?.s ?? NEW_ROW
  const { steps, ...built } = kept
  let card = built
  if (mode === LADDER_MODE) {
    const at = ladderPosition(row)
    const other = built.step?.step === at.step ? null : steps?.[at.step]
    if (other) card = { ...other, ...Object.fromEntries(SHARED.filter(k => k in built).map(k => [k, built[k]])) }
    card = { ...card, step: at }
  }
  card = { ...card, stage: stageOf(row), progress: progressOf(row), review_preview: previewOf(row, mode, reviewsOn(pack, dayOf(now)) + ahead, xpOf(pack)) }
  if (isStuck(row)) card.stuck = true
  else delete card.stuck
  // Its lesson, or its strokes, are for a first meeting.
  if (row[7] > 0) {
    delete card.glyph_tour
    card.tutorial = false
  }
  return card
}

// ── The gate, and the day's end ───────────────────────────────────────
const minutes = (cards, seconds) => (cards ? Math.max(1, Math.ceil(cards * (seconds ?? 10) / 60)) : 0)

function tomorrowOf(pack, now, held, seconds) {
  const day = after(dayOf(now))
  const [from, to] = [startOf(day), startOf(day) + DAY]
  let due = held + [...pack.rows.values()].filter(r => r.due >= from && r.due < to).length
  if (pack.index.cap != null) due = Math.min(due, pack.index.cap)
  const cards = due + rationOn(pack, day).length
  return { cards, minutes: minutes(cards, seconds) }
}

/** GET /api/today, from the pack. `last` is the server's last answer to
 *  it, for what only the server says (the course, the pace of a review,
 *  the catch-up under way); null when there is none. */
export function gateFrom(pack, now, { ready, last = null } = {}) {
  const day = dayOf(now)
  const { lanes, held } = lanesOn(pack, now, { ready })
  const credits = last?.credits ?? null
  const bySource = {}
  const breakdown = [...lanes].map(([id, cards]) => {
    const label = pack.index.lanes[id]
    const source = label.kind === 'personal' ? 'personal' : label.source
    bySource[source] = (bySource[source] ?? 0) + cards.length
    const free = cards.filter(c => cardFare(credits, c.mode, {
      first: c.isNew, repeat: !c.isNew && isRepeat(pack.rows.get(c.key).s),
    }) === 0).length
    const isNew = cards.filter(c => c.isNew).length
    return { ...label, new: isNew, due: cards.length - isNew, free: cards.length > 0 && free === cards.length, freeCards: free }
  })
  const total = breakdown.reduce((n, l) => n + l.new + l.due, 0)
  const main = breakdown.filter(l => l.main).reduce((n, l) => n + l.new + l.due, 0)
  const seconds = last?.seconds_per_review ?? null
  const figures = streakOn(pack, day)
  const paid = pack.cleared.get(day)
  const done = Boolean(paid) || (day === pack.day && pack.index.cleared)
  const byLine = day === pack.day ? { ...pack.index.reviewed.by_line } : {}
  for (const a of answersOn(pack, day)) byLine[a.mode.split('.')[0]] = (byLine[a.mode.split('.')[0]] ?? 0) + 1
  const next = Math.min(...[...pack.rows.values()].map(r => r.due).filter(due => due > now))
  return {
    ...(main === 0 ? {
      reviewed: { total: reviewsOn(pack, day), by_line: byLine },
      tomorrow: tomorrowOf(pack, now, held, seconds),
    } : null),
    seconds_per_review: total ? seconds : null,
    basics: last?.basics ?? null,
    fare: total - breakdown.reduce((n, l) => n + l.freeCards, 0),
    credits,
    total,
    main_total: main,
    by_source: bySource,
    lanes: breakdown,
    next_due: main > 0 ? null : held ? new Date(startOf(after(day))).toISOString()
      : Number.isFinite(next) ? new Date(next).toISOString() : null,
    pace: paceOn(pack, day),
    // Taking the day's new cards or leaving them is asked of the server.
    new_cards: null,
    day_clear: { done, preview: preview(paid ?? payOn(pack, done ? figures.current : figures.today)) },
    rest: {
      held: figures.held, unseen: [], streak: figures.current,
      next_at: figures.held >= pack.index.streak.held_max ? null : payOn(pack, figures.current || 1).next_rest ?? null,
    },
    review: {
      cap: last?.review?.cap ?? null, held, catchup: last?.review?.catchup ?? null, away: last?.review?.away ?? null,
      comeback: null, rush: { offer: null, running: last?.review?.rush?.running ?? null },
    },
    offline: true,
  }
}

/** POST /api/today/clear, from the pack: the day's own answer, and the
 *  day marked cleared when it is. */
export function clearFrom(pack, now, { ready, last = null } = {}) {
  const day = dayOf(now)
  const { lanes, held, missing } = lanesOn(pack, now, { ready })
  const seconds = last?.seconds_per_review ?? null
  const remaining = missing + [...lanes].filter(([id]) => pack.index.lanes[id].main).reduce((n, [, cards]) => n + cards.length, 0)
  const figures = streakOn(pack, day)
  const before = pack.cleared.get(day)
  const already = Boolean(before) || (day === pack.day && pack.index.cleared)
  if (remaining > 0 || !studied(pack, day)) {
    return { cleared: false, remaining, seconds_per_review: seconds, preview: preview(before ?? payOn(pack, figures.today)) }
  }
  const pay = payOn(pack, figures.current)
  const was = levelAt(xpOf(pack))
  if (!already) pack.cleared.set(day, preview(pay))
  const xp = xpOf(pack)
  const level = levelAt(xp)
  const floor = xpThreshold(level)
  const earned = !already && Boolean(pay.earns_rest) && figures.held < pack.index.streak.held_max
  const heldNow = figures.held + (earned ? 1 : 0)
  return {
    cleared: true, already, day, streak: pay.streak, longest: figures.longest,
    bonus: pay.bonus, jackpot: pay.jackpot, milestone: pay.milestone, tier: pay.tier ?? 'day',
    next_milestone: pay.next_milestone, next_jackpot: pay.next_jackpot,
    rest: { held: heldNow, earned, next_at: heldNow >= pack.index.streak.held_max ? null : pay.next_rest ?? null },
    week: weekOn(pack, day, 7),
    month: pay.tier === 'month' ? weekOn(pack, day, 30) : null,
    xp: { xp_earned: already ? 0 : pay.bonus + pay.jackpot, leveled_up: !already && level > was, new_level: level },
    level: { level, into: xp - floor, span: xpThreshold(level + 1) - floor },
    tomorrow: tomorrowOf(pack, now, held, seconds),
    offline: true,
  }
}

/** The days the pack still covers from now, today with them. */
export const daysLeft = (pack, now) => Math.max(
  0, pack.index.days.length - Math.max(0, Math.round((startOf(dayOf(now)) - startOf(pack.day)) / DAY)))

/** The cards of the pack in the order their contents are wanted: each
 *  day's reviews and new cards, the nearest day first. */
export function wantedCards(pack) {
  const dated = [
    ...[...pack.rows.values()].map(r => ({ id: r.id, mode: r.mode, day: Math.max(0, Math.floor((r.due - startOf(pack.day)) / DAY)) })),
    ...pack.index.days.flatMap(({ fresh }, day) => fresh.map(f => ({ id: f.id, mode: f.mode, day }))),
  ]
  return dated.sort((a, b) => a.day - b.day)
}
