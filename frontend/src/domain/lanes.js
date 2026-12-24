// ── Lanes — the day's services, as the gate and the run name them ──
// A lane is one (section, level, mode) service due today, or one of the
// learner's own decks under one mode (backend: study/daily_queue.py).
// The gate lists them as switches, the run captions each card with the
// same words, so the words live in one place.

/** What a lane IS, for its pigment: a section, or anyone's own deck. */
export function laneTypeOf(lane) {
  return lane.kind === 'personal' ? 'personal' : lane.source
}

/** The lines in their order, as the gate groups its lanes and the dial
 *  and the widget's stripe lay their pigments: the backend's order
 *  interleaves them, and the pigment is what tells one from another. */
export const LINE_ORDER = Object.freeze(['kana', 'vocab', 'kanji', 'grammar', 'personal'])

/** A day's lanes as one share a line, in LINE_ORDER: [{ line, n }],
 *  the lines with nothing left out. A line ridden at several levels or
 *  in several modes is one share, never a bar or an arc a lane. */
export function lineShares(lanes) {
  const by = new Map()
  for (const lane of lanes ?? []) {
    const n = laneCount(lane)
    if (n > 0) by.set(laneTypeOf(lane), (by.get(laneTypeOf(lane)) ?? 0) + n)
  }
  const rank = line => { const i = LINE_ORDER.indexOf(line); return i < 0 ? LINE_ORDER.length : i }
  return [...by.keys()].sort((a, b) => rank(a) - rank(b)).map(line => ({ line, n: by.get(line) }))
}

/** Where a card came from, in words a person would use: a deck name,
 *  a JLPT level, or a kana set's label rather than its stored slug.
 *  `kanaSetLabel` is passed in rather than imported so this module
 *  stays free of the locale tables. */
export function laneWhere(lane, t, kanaSetLabel) {
  if (!lane) return ''
  if (lane.kind === 'personal') return lane.deck_name
  return lane.source === 'kana' ? kanaSetLabel(t, lane.deck) : lane.deck
}

/** A lane ridden in one of the learner's own modes: its line's main
 *  mode, or a mode added to Today beside it (plan 273). The gate's 主
 *  filter boards these alone. The server says which (`main`, from the
 *  learner's choice); a lane without the flag falls back to the modes
 *  the app always rode -- the recognition card, `<source>.flashcard.f2b`,
 *  and grammar's ladder (plan 187e). */
export function isMainLane(lane) {
  if (typeof lane?.main === 'boolean') return lane.main
  return typeof lane?.mode === 'string' && (lane.mode.endsWith('.flashcard.f2b') || lane.mode === 'grammar.ladder')
}

/** The run's path for a choice: the query carries only a partial
 *  choice — an empty `lanes` already means the whole queue on the
 *  backend, and the run's session key must not churn. */
export function runPathFor(lanes, off, take = null) {
  const chosen = lanes.filter(l => !off.has(l.id))
  // A length shorter than the choice (plan 135): the run carries each
  // lane's share, which names the lanes too.
  if (take != null && take < chosen.reduce((n, l) => n + laneCount(l), 0)) {
    return `/today/run?quota=${encodeURIComponent(quotaParam(splitTake(chosen, take)))}`
  }
  if (chosen.length === lanes.length) return '/today/run'
  return `/today/run?lanes=${encodeURIComponent(chosen.map(l => l.id).join(','))}`
}

/** The main cards the day still waits on (plan 357): the server's count,
 *  the whole queue's from a server that does not say it yet. */
export function mainLeft(today) {
  return today?.main_total ?? today?.total ?? 0
}

/** The day as it reads with its new cards in it or left out (plan 362),
 *  before the server has answered: `new_cards` names their lanes, so the
 *  dial, the badge and the sheet move on the tap. A lane they alone held
 *  comes and goes with them. */
export function withNewCards(today, taken) {
  const choice = today?.new_cards
  if (!choice || choice.taken === taken) return today
  const fresh = new Map((choice.lanes ?? []).map(l => [l.id, l]))
  const held = (today.lanes ?? []).map(l => (fresh.has(l.id) ? { ...l, new: taken ? fresh.get(l.id).new : 0 } : l))
  const lanes = taken
    ? [...held, ...[...fresh.values()].filter(l => !held.some(h => h.id === l.id)).map(l => ({ due: 0, free: false, freeCards: 0, ...l }))]
    : held.filter(l => laneCount(l) > 0)
  return {
    ...today,
    lanes,
    total: lanes.reduce((n, l) => n + laneCount(l), 0),
    main_total: lanes.filter(isMainLane).reduce((n, l) => n + laneCount(l), 0),
    new_cards: { ...choice, taken },
  }
}

/** The run's path for the main cards alone (plan 341): what the gate
 *  boards with 主 on, whatever length it was last set to. Null when no
 *  main lane holds a card -- the caller opens the gate instead, since an
 *  empty `lanes` already means the whole queue. */
export function mainRunPath(lanes) {
  const all = lanes ?? []
  const held = all.filter(l => isMainLane(l) && laneCount(l) > 0)
  if (held.length === 0) return null
  return runPathFor(all, new Set(all.filter(l => !held.includes(l)).map(l => l.id)))
}

// ── 区間 — a run of a chosen length (plan 135) ────────────────
// The desk's gate offers a run of 20, 50 or 100 instead of the whole
// day. The length is dealt over the chosen lanes exactly as the queue
// deals a batch (backend study/daily_queue.interleave): one card from
// each lane in turn, in the queue's own order -- most overdue lane
// first -- so the figure each lane prints is what the run will serve
// from it. The run hands each lane's remainder back as `quota`, and the
// server serves no lane past it.

/** The run lengths offered beside "all". */
export const TAKE_STEPS = [20, 50, 100]

/** What a lane puts in the run: its reviews and its new cards. */
export function laneCount(lane) {
  return (lane?.due ?? 0) + (lane?.new ?? 0)
}

/** `take` dealt round-robin over `lanes` (queue order): id -> cards.
 *  A null take, or one past the total, is every lane whole. */
export function splitTake(lanes, take) {
  const out = new Map(lanes.map(l => [l.id, 0]))
  const total = lanes.reduce((n, l) => n + laneCount(l), 0)
  if (take == null || take >= total) {
    for (const l of lanes) out.set(l.id, laneCount(l))
    return out
  }
  let dealt = 0
  while (dealt < take) {
    let progressed = false
    for (const l of lanes) {
      if (out.get(l.id) < laneCount(l)) {
        out.set(l.id, out.get(l.id) + 1)
        dealt += 1
        progressed = true
        if (dealt >= take) break
      }
    }
    if (!progressed) break
  }
  return out
}

/** "a:3,b:5" -> Map; the lane id is everything before the last ':'. */
export function parseQuota(raw) {
  const out = new Map()
  for (const part of (raw ?? '').split(',')) {
    const i = part.lastIndexOf(':')
    if (i <= 0) continue
    const n = Number.parseInt(part.slice(i + 1), 10)
    if (Number.isFinite(n) && n > 0) out.set(part.slice(0, i), n)
  }
  return out
}

/** Map -> "a:3,b:5", lanes at zero left out, in a stable order. */
export function quotaParam(quota) {
  return [...quota].filter(([, n]) => n > 0).sort(([a], [b]) => a.localeCompare(b)).map(([id, n]) => `${id}:${n}`).join(',')
}

/** "in 3 hours" / "tomorrow", in the UI's language. */
export function untilNext(iso, lang) {
  if (!iso) return null
  const ms = new Date(iso).getTime() - Date.now()
  if (!Number.isFinite(ms)) return null
  const mins = Math.round(ms / 60000)
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' })
  if (mins < 60) return rtf.format(Math.max(1, mins), 'minute')
  const hours = Math.round(mins / 60)
  if (hours < 24) return rtf.format(hours, 'hour')
  return rtf.format(Math.round(hours / 24), 'day')
}

/** Reviews due today per deck id (as a string), from the day's lanes —
 *  the shelf's and a deck page's "n due". */
export function dueByDeck(today) {
  const out = new Map()
  for (const lane of today?.lanes ?? []) {
    if (lane.kind !== 'personal') continue
    out.set(String(lane.deck_id), (out.get(String(lane.deck_id)) ?? 0) + lane.due)
  }
  return out
}
